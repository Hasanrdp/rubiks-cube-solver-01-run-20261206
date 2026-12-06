[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/Hasanrdp/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/Hasanrdp/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

# Rubik's Cube Solver

A program that solves every scrambled 3x3x3 cube of a set, as short as it
can, in the half-turn metric. Built for the make.fun
`rubiks-cube-solver-01-run-20261206` bounty ($150, 50 paid places).

## How it works

`main.ts` reads each instance's `cube.txt` (a 54-letter facelet string) and
writes the solving moves to `solution.txt`. The solver is `twophase.mjs`,
Herbert Kociemba's two-phase algorithm:

- **Phase 1** drives the cube into the subgroup `<U, D, R2, F2, L2, B2>`
  (corner twist 0, edge flip 0, slice edges home), guided by three pruning
  tables at once — slice/flip, slice/twist, and a twist/flip table built
  with a queue breadth-first search.
- **Phase 2** finishes inside that subgroup, guided by two more pruning
  tables (slice/corner and slice/edge, each with corner parity).
- The search is iterative-deepening depth-first, keeps improving the best
  solution until a fixed **node budget** is spent, and never reads the
  clock — so two runs write the same bytes.
- Each cube is solved under **three whole-cube rotations** (one per U/D
  axis) and the shortest solution wins, because the search tree depends on
  which faces are U and D. Every candidate is replayed on the original
  cube before it is accepted.

`cube.mjs` is the cubie model (corner/edge permutation and orientation,
facelet strings, the 18 moves).

## Run

```sh
node main.ts
# reads /input/<id>/cube.txt, writes /output/<id>/solution.txt
```

Node 22, standard library only, nothing installed. One run over the whole
set of 10 cubes takes about 15 seconds on one CPU.

## Local grade (practice set)

Practice score **697,332 / 1,000,000** (all 10 cubes answered), against the
house baseline's 585,405 — every cube solved in 18–20 moves, par 14–16:
i001 19, i002 20, i003 19, i004 20, i005 19, i006 19, i007 20, i008 18,
i009 19, i010 18. Two runs write byte-identical outputs.
