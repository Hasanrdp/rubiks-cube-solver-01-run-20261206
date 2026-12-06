// Rubik's Cube solver for the make.fun rubiks-cube-solver-01-run-20261206
// bounty. Reads every instance under /input/<id>/cube.txt and writes its
// answer as /output/<id>/solution.txt, creating /output/<id>/ itself.
//
// Node 22, standard library only, nothing installed. The solver is
// twophase.mjs: Kociemba's two-phase algorithm with pruning tables built at
// startup and a fixed node budget per cube, so the run is deterministic:
// two executions write the same bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { solveCube } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const solution = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), solution + '\n');
}
