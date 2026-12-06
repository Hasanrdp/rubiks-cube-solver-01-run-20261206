// Kociemba's two-phase solver, written for this entry.
//
// Phase 1 drives a cube into the subgroup <U, D, R2, F2, L2, B2> (twist 0,
// flip 0, slice edges home); phase 2 finishes inside that subgroup. The
// search is iterative-deepening depth-first with pruning tables, and it
// counts nodes, never the clock, so two runs write the same bytes.
//
// Coordinates (all read off a cubie cube):
//   twist  0..2186  corner orientation, base 3 over the first seven corners
//   flip   0..2047  edge orientation, base 2 over the first eleven edges
//   slice  0..494   which four edge slots hold the UD-slice edges
//   FRtoBR 0..11879 the slice edges' slots and order (slice * 24 + order)
//   URFtoDLF 0..20159 the first six corners' slots and order
//   URtoDF 0..20159 the first six edges' slots and order, via a merge table
//   parity 0..1     corner permutation parity
//
// Pruning tables (built once at startup, all deterministic):
//   sliceFlip, sliceTwist: distance to the subgroup from (flip|twist, slice)
//   twistFlip: distance to zero orientation from (twist, flip)
//   sliceCornerParity, sliceEdgeParity: phase-2 distances from
//     (slice order, URFtoDLF|URtoDF, parity)
//
// The entry solves each cube under three whole-cube rotations (one per
// U/D axis) and keeps the shortest solution found, because the search tree
// depends on which faces are U and D.

import { BASIC, Cube, moveName, parseMoves } from './cube.mjs';

// ---------------------------------------------------------------- combinatorics

const Cnk = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};

const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

const rotateLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};

const rotateRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

// A coordinate for a run of cubies: `start..end` of the corners (when
// `corners`) or the edges. The index packs a combination (which slots hold
// them, from the far end when `fromEnd`) and a permutation (Lehmer code
// built from rotations). `get` reads it off a cube, `set` writes it.
function runCoord(corners, start, end, fromEnd = false) {
  const count = end - start; // our cubies are start..end inclusive: count+1 of them
  const maxB = factorial(count + 1);
  const maxAll = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array(count + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= count; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= count; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotateRight(our, 0, j);
          k--;
        }
      }
      let x = count;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) {
          const c = Cnk(maxAll - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[count - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = maxAll; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[name];
      for (let i = 0; i <= count; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(maxAll - j, x + 1);
            our[count - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = count; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotateLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube, twist) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = twist % 3;
        twist = (twist / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube, flip) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = flip % 2;
        flip = (flip / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: runCoord(true, 0, 5),
  URtoUL: runCoord(false, 0, 2),
  UBtoDF: runCoord(false, 3, 5),
  URtoDF: runCoord(false, 0, 5),
  FRtoBR: runCoord(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ---------------------------------------------------------------- table sizes

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495; // combinations of 4 slice slots among 12
const N_SLICE2 = 24; // orders of the 4 slice edges
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;
const N_PARITY = 2;

const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// Moves allowed after a move of face `last` (6 = none yet): no face twice
// running, and opposite faces only in the order U D, R L, F B, so no
// sequence is tried twice with its two halves swapped.
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

const T = {};

// A move table: table[coord * 18 + move] is the coordinate after the move.
function moveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

// A pruning table by breadth-first layers: table[state] is the fewest
// `moves` from state 0. The layer scan revisits every state per depth;
// it is only used for the small tables.
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) {
          table[j] = depth + 1;
          done++;
        }
      }
    }
  }
  return table;
}

// The twist+flip table is the big one (2187 * 2048 states), so it is built
// with a queue: every state is expanded once.
function twistFlipTable() {
  const size = N_TWIST * N_FLIP;
  const table = new Uint8Array(size).fill(255);
  const q = new Int32Array(size);
  let head = 0;
  let tail = 0;
  table[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const i = q[head++];
    const twist = (i / N_FLIP) | 0;
    const flip = i % N_FLIP;
    const d = table[i] + 1;
    const tb = twist * 18;
    const fb = flip * 18;
    for (let m = 0; m < 18; m++) {
      const j = T.twist[tb + m] * N_FLIP + T.flip[fb + m];
      if (table[j] === 255) {
        table[j] = d;
        q[tail++] = j;
      }
    }
  }
  return table;
}

export function initTables() {
  if (T.ready) return;
  T.twist = moveTable(true, 'twist', N_TWIST);
  T.flip = moveTable(false, 'flip', N_FLIP);
  T.FRtoBR = moveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = moveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = moveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = moveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = moveTable(false, 'UBtoDF', N_UBtoDF);
  // Merging the two 3-edge coordinates gives the 6-edge coordinate.
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let clash = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            clash = true;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = clash ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE1 * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE1;
    const twist = (i / N_SLICE1) | 0;
    return T.twist[twist * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = pruningTable(N_SLICE1 * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE1;
    const flip = (i / N_SLICE1) | 0;
    return T.flip[flip * 18 + m] * N_SLICE1 + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceCornerParity = pruningTable(N_SLICE2 * N_URFtoDLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceEdgeParity = pruningTable(N_SLICE2 * N_URtoDF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.twistFlip = twistFlipTable();
  T.ready = true;
}

// ---------------------------------------------------------------- the search

// The shortest solution of `cube` found within `maxLength` moves and
// `nodes` search nodes. {moves, nodes}; moves is null when none fits.
// Phase 1 walks to the subgroup by iterative deepening; every phase-1
// solution found is finished by phase 2 while the total stays under the
// best length so far, so the search keeps improving until the budget ends.
export function solve(cube, { maxLength = 22, nodes = Infinity } = {}) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  // Fewest moves left to the subgroup, from the three tables at once.
  const dist1 = (flip, twist, slice) => {
    const a = T.sliceFlip[N_SLICE1 * flip + slice];
    const b = T.sliceTwist[N_SLICE1 * twist + slice];
    const c = T.twistFlip[twist * N_FLIP + flip];
    return a > b ? (a > c ? a : c) : b > c ? b : c;
  };
  // Fewest phase-2 moves left, from the two phase-2 tables at once.
  const dist2 = (urtodf, urftodlf, frtobr, parity) => {
    const a = T.sliceEdgeParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity];
    const b = T.sliceCornerParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity];
    return a > b ? a : b;
  };

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.URtoDF[urtodf * 18 + m],
          T.URFtoDLF[urftodlf * 18 + m],
          T.FRtoBR[frtobr * 18 + m],
          PARITY_MOVE[parity][m],
          (m / 3) | 0,
        )
      ) {
        return true;
      }
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      frtobr = T.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = T.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      // In the subgroup; skip when the last move already is a phase-2
      // move, since that state was reached with a shorter phase 1.
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0,
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}

// ---------------------------------------------------------------- whole-cube rotations

// A facelet's 3D position (x right, y up, z front), from the facelet
// string's layout: row by row as the face is seen from outside, U up for
// the side faces, F at the bottom of U and at the top of D.
const FACES = 'URFDLB';
function faceletCoord(face, idx) {
  const r = (idx / 3) | 0;
  const c = idx % 3;
  switch (face) {
    case 'U': return [c - 1, 1, r - 1];
    case 'D': return [c - 1, -1, 1 - r];
    case 'F': return [c - 1, 1 - r, 1];
    case 'B': return [1 - c, 1 - r, -1];
    case 'R': return [1, 1 - r, 1 - c];
    case 'L': return [-1, 1 - r, c - 1];
  }
  return [0, 0, 0];
}
const NORMALS = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const faceOfNormal = (n) => {
  for (const f in NORMALS) if (NORMALS[f].join(',') === n.join(',')) return f;
  return 'U';
};
const coordInFace = {};
for (const f of FACES) {
  coordInFace[f] = new Map();
  for (let i = 0; i < 9; i++) coordInFace[f].set(faceletCoord(f, i).join(','), i);
}
const applyMatrix = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];

// A rotation as a 3x3 signed permutation matrix. For a rotation, a
// facelet's sticker moves to the rotated position and its colour is
// renamed by the same rotation, so the centres stay put and the relabelled
// string still names a cube. Moves on the relabelled cube map back by the
// inverse face map.
function makeRotation(M) {
  const P = new Array(54);
  const fwdFace = {};
  const invFace = {};
  for (const f in NORMALS) {
    const nf = faceOfNormal(applyMatrix(M, NORMALS[f]));
    fwdFace[f] = nf;
    invFace[nf] = f;
  }
  for (let fi = 0; fi < 6; fi++) {
    const f = FACES[fi];
    const nf = fwdFace[f];
    for (let i = 0; i < 9; i++) {
      const nc = applyMatrix(M, faceletCoord(f, i));
      P[fi * 9 + i] = FACES.indexOf(nf) * 9 + coordInFace[nf].get(nc.join(','));
    }
  }
  return { P, fwdFace, invFace };
}

function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let p = 0; p < 54; p++) out[rot.P[p]] = rot.fwdFace[s[p]];
  return out.join('');
}

// One rotation per U/D axis: identity (U/D), a quarter turn about the R
// axis (F/B becomes U/D), a quarter turn about the F axis (R/L becomes
// U/D). Each gives the search a different subgroup to aim at.
const ROTATIONS = [
  makeRotation([[1, 0, 0], [0, 1, 0], [0, 0, 1]]),
  makeRotation([[1, 0, 0], [0, 0, -1], [0, 1, 0]]),
  makeRotation([[0, -1, 0], [1, 0, 0], [0, 0, 1]]),
];

// ---------------------------------------------------------------- driver

// Nodes spent on one rotation of one cube. The whole set (10 cubes, 3
// rotations) stays far inside the 60-second wall at this budget, and the
// budget is counted in nodes, never in seconds, so the answers are the
// same on every run.
const NODES_PER_ROTATION = 8000000;

// Solve one cube (facelet string) and return the shortest move string
// found, or '' when nothing was found (the caller still writes an answer).
export function solveCube(facelets) {
  initTables();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return '';
  let best = null;
  for (const rot of ROTATIONS) {
    const turned = Cube.fromFacelets(rotateFacelets(facelets, rot));
    const r = solve(turned, { maxLength: 22, nodes: NODES_PER_ROTATION });
    if (r.moves) {
      const moves = r.moves.map((m) => {
        const name = moveName(m);
        return rot.invFace[name[0]] + name.slice(1);
      });
      // Never trust the relabelling: replay on the original cube.
      if (cube.clone().apply(parseMoves(moves.join(' '))).isSolved()) {
        if (!best || moves.length < best.length) best = moves;
      }
    }
  }
  if (!best) {
    // A fallback pass with a larger budget, so a cube is only left
    // unanswered when the search truly finds nothing.
    const r = solve(cube, { maxLength: 22, nodes: NODES_PER_ROTATION * 4 });
    if (r.moves) best = r.moves.map(moveName);
  }
  return best ? best.join(' ') : '';
}
