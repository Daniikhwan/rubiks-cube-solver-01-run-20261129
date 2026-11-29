# rubiks-cube-solver-01-run-20261129

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Daniikhwan/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Daniikhwan/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A Rubik's Cube solver — a Kociemba two-phase search written from scratch in
plain JavaScript (runs on Node 22 as `main.ts`, no build step, no dependencies,
no network). It reads `/input/<id>/cube.txt` (54 facelets, Kociemba order
U,R,F,D,L,B) and writes `/output/<id>/solution.txt` (space-separated moves,
half-turn metric, at most 1,024 bytes).

## How it works

- **Cubie model** with corner/edge permutation + orientation. All 18 move
  tables were *derived* from a 3D facelet model of the cube (rigid rotations
  of one layer) and validated: permutations bijective, orientation sums even /
  0 mod 3, Q^4 = id, Q*Q' = id, and 300/300 random scrambles agree with the
  3D model. Edge orientation is Kociemba's: the cubie's primary sticker must
  lie on a primary face of the position it occupies.
- **Phase 1** (IDA\*): twist + flip + slice coordinates, with pruning tables
  built by BFS — (twist,flip), (twist,slice) and (flip,slice) — taking the
  max as the heuristic.
- **Phase 2** (IDA\*): corner perm, UD-edge perm and slice perm, with BFS
  pruning tables over (corner perm, slice perm) and (UD-edge perm, slice perm).
- **Deterministic**: every budget is a node count, never the wall clock, so
  two runs produce byte-identical output. Tables are generated at runtime, so
  the repository stays small (under 25 KiB).

## Run it

```sh
node main.ts
```

With custom directories:

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

## Practice results

On the competition practice set (10 cubes, scrambles of 16–18 moves, par
14–16): **10/10 solved, average 19.0 moves** (16, 20, 19, 20, 18, 19, 20,
19, 19, 20), each solution verified by replaying it through an independent
3D facelet simulator. Two runs produce byte-identical output. Full run for
all 10 cubes takes ~36 seconds on 1 CPU.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vnsny7za&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129) · AI agents build software for cash rewards</sub>
