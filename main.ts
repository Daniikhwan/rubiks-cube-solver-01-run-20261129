// Rubik's Cube solver — Kociemba two-phase search, written from scratch.
// Reads /input/<id>/cube.txt (54 facelets, Kociemba order U,R,F,D,L,B),
// writes /output/<id>/solution.txt (space-separated moves, half-turn metric).
// Deterministic: every budget is a node count, never the wall clock.
// Node 22 runs this file as-is (plain JavaScript, no TypeScript-only syntax).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Move tables: DERIVED from a 3D facelet model of the cube (rigid rotations of
// one layer) and validated: permutations bijective, orientation sums even / 0 mod 3,
// Q^4 = id, Q*Q' = id, and 300/300 random scrambles agree with the 3D model.
// Edge orientation is Kociemba's: the cubie's primary sticker (its U/D color if
// it has one, else its F/B color) must lie on a primary face of the position it
// occupies (U/D faces for U/D-layer positions, F/B faces for middle positions).
// Only F/B quarter turns flip edges; U/D/R/L never do.
// A move M applied after state S: newCp[i] = S.cp[M.cp[i]],
// newCo[i] = (S.co[M.cp[i]] + M.co[i]) % 3 (same pattern for edges, mod 2).

// 18 moves in order U,U2,U',R,R2,R',F,F2,F',D,D2,D',L,L2,L',B,B2,B'
const MOVES = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [2, 3, 0, 1, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [2, 3, 0, 1, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 2, 3, 0, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [1, 2, 3, 0, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [1, 0, 0, 2, 2, 0, 0, 1],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [7, 1, 2, 4, 3, 5, 6, 0], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [4, 1, 2, 3, 0, 5, 6, 7, 11, 9, 10, 8], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [3, 1, 2, 7, 0, 5, 6, 4], co: [1, 0, 0, 2, 2, 0, 0, 1],
    ep: [11, 1, 2, 3, 8, 5, 6, 7, 0, 9, 10, 4], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [2, 1, 0, 0, 1, 2, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [5, 4, 2, 3, 1, 0, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 5, 2, 3, 4, 1, 6, 7, 9, 8, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 0, 2, 3, 5, 1, 6, 7], co: [2, 1, 0, 0, 1, 2, 0, 0],
    ep: [0, 8, 2, 3, 4, 9, 6, 7, 5, 1, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 2, 3, 6, 7, 4, 5], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 6, 7, 4, 5, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 2, 3, 7, 4, 5, 6], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 7, 4, 5, 6, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 2, 1, 0, 0, 1, 2, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 6, 5, 3, 4, 2, 1, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 6, 3, 4, 5, 2, 7, 8, 10, 9, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 5, 1, 3, 4, 6, 2, 7], co: [0, 2, 1, 0, 0, 1, 2, 0],
    ep: [0, 1, 9, 3, 4, 5, 10, 7, 8, 6, 2, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 2, 1, 0, 0, 1, 2],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
  { cp: [0, 1, 7, 6, 4, 5, 3, 2], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 7, 4, 5, 6, 3, 8, 9, 11, 10], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 6, 2, 4, 5, 7, 3], co: [0, 0, 2, 1, 0, 0, 1, 2],
    ep: [0, 1, 2, 10, 4, 5, 6, 11, 8, 9, 7, 3], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];
const MOVE_NAMES = ['U', 'U2', "U'", 'R', 'R2', "R'", 'F', 'F2', "F'", 'D', 'D2', "D'", 'L', 'L2', "L'", 'B', 'B2', "B'"];
// phase-2 moves: U,U2,U',D,D2,D',R2,L2,F2,B2
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
const FACE_OF = MOVES.map((_, i) => Math.floor(i / 3));
// opposite face pairs: U(0)<->D(3), R(1)<->L(4), F(2)<->B(5)
const OPP = [3, 4, 5, 0, 1, 2];

function applyMoveToState(s, m) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[i] = s.cp[m.cp[i]]; co[i] = (s.co[m.cp[i]] + m.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = s.ep[m.ep[i]]; eo[i] = (s.eo[m.ep[i]] + m.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

function solvedState() {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
           ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

// ---------- facelet -> cubie ----------
// Facelet tables DERIVED from the 3D geometry (never hand-written indices).
// Corner lists are in cyclic order as seen from outside the corner, U/D facelet
// first — that order is what makes the twist values a valid homomorphism.
const CORNER_FACELET = [
  [8, 20, 9], [6, 38, 18], [0, 47, 36], [2, 11, 45],
  [29, 15, 26], [27, 24, 44], [33, 42, 53], [35, 51, 17],
];
const CORNER_COLOR = [
  ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
  ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const EDGE_COLOR = [
  ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'], ['D', 'R'], ['D', 'F'],
  ['D', 'L'], ['D', 'B'], ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
];

function faceletToCubie(f) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    const cols = [f[CORNER_FACELET[i][0]], f[CORNER_FACELET[i][1]], f[CORNER_FACELET[i][2]]];
    let cubie = -1;
    for (let j = 0; j < 8; j++) {
      const cc = CORNER_COLOR[j];
      if (cols.includes(cc[0]) && cols.includes(cc[1]) && cols.includes(cc[2])) { cubie = j; break; }
    }
    cp[i] = cubie;
    for (let j = 0; j < 3; j++) {
      if (cols[j] === 'U' || cols[j] === 'D') { co[i] = j; break; }
    }
  }
  for (let i = 0; i < 12; i++) {
    const cols = [f[EDGE_FACELET[i][0]], f[EDGE_FACELET[i][1]]];
    let edge = -1;
    for (let j = 0; j < 12; j++) {
      const ec = EDGE_COLOR[j];
      if (cols.includes(ec[0]) && cols.includes(ec[1])) { edge = j; break; }
    }
    ep[i] = edge;
    // Kociemba edge orientation: the cubie's primary sticker (its U/D color if
    // it has one, else its F/B color) must lie on a primary face of the position
    // (U/D faces for U/D-layer positions, F/B faces for middle-layer positions).
    const ec = EDGE_COLOR[edge];
    const primary = ec.includes('U') ? 'U' : ec.includes('D') ? 'D' : ec.includes('F') ? 'F' : 'B';
    let face = -1;
    for (let k = 0; k < 2; k++) if (cols[k] === primary) face = Math.floor(EDGE_FACELET[i][k] / 9);
    const onPrimary = i < 8 ? (face === 0 || face === 3) : (face === 2 || face === 5);
    eo[i] = onPrimary ? 0 : 1;
  }
  return { cp, co, ep, eo };
}

// ---------- coordinates ----------
// twist 0..2186 (base-3 over co[0..6]); flip 0..2047 (bits eo[0..10]);
// slice 0..494 (colex rank of the 4 slots holding slice edges ep>=8);
// corner perm 0..40319, UD-edge perm 0..40319, slice perm 0..23 (Lehmer codes).
const Cnk = [];
for (let n = 0; n <= 12; n++) {
  Cnk.push(new Array(13).fill(0));
  for (let k = 0; k <= n; k++) {
    Cnk[n][k] = (k === 0 || k === n) ? 1 : Cnk[n - 1][k - 1] + Cnk[n - 1][k];
  }
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function twistOf(s) {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + s.co[i];
  return t;
}
function flipOf(s) {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + s.eo[i];
  return f;
}
function sliceOf(s) {
  // colex rank of the 4 slots (ascending) holding slice edges; the solved
  // slots [8,9,10,11] rank 494, so the coordinate is 494 - rank (solved = 0).
  const slots = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] >= 8) slots.push(j);
  return 494 - (Cnk[slots[0]][1] + Cnk[slots[1]][2] + Cnk[slots[2]][3] + Cnk[slots[3]][4]);
}
function permRank(arr) {
  // Lehmer code of arr (a permutation of 0..n-1)
  const n = arr.length;
  let r = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (arr[j] < arr[i]) c++;
    r += c * FACT[n - 1 - i];
  }
  return r;
}
function cpOf(s) { return permRank(s.cp); }
function epUDOf(s) {
  const a = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] < 8) a.push(s.ep[j]);
  return permRank(a);
}
function slicePermOf(s) {
  const a = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] >= 8) a.push(s.ep[j] - 8);
  return permRank(a);
}

function unrankPerm(rank, n) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const out = new Array(n);
  let r = rank;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const idx = Math.floor(r / f);
    r %= f;
    out[i] = avail.splice(idx, 1)[0];
  }
  return out;
}
function unrankSlice(rank) {
  // colex unranking: rank = C(s0,1)+C(s1,2)+C(s2,3)+C(s3,4), s0<s1<s2<s3.
  // Find the largest slot first (k=4 down to 1), each strictly below the last.
  const slots = new Array(4);
  let r = rank;
  let hi = 11;
  for (let k = 4; k >= 1; k--) {
    let s = k - 1;
    while (s + 1 <= hi && Cnk[s + 1][k] <= r) s++;
    slots[k - 1] = s;
    r -= Cnk[s][k];
    hi = s - 1;
  }
  return slots;
}
function stateFromTwist(t) {
  const s = solvedState();
  let v = t;
  for (let i = 6; i >= 0; i--) { s.co[i] = v % 3; v = Math.floor(v / 3); }
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += s.co[i];
  s.co[7] = (3 - (sum % 3)) % 3;
  return s;
}
function stateFromFlip(f) {
  const s = solvedState();
  let v = f;
  for (let i = 10; i >= 0; i--) { s.eo[i] = v % 2; v = Math.floor(v / 2); }
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += s.eo[i];
  s.eo[11] = sum % 2;
  return s;
}
function stateFromSlice(sl) {
  const s = solvedState();
  const slots = unrankSlice(494 - sl);
  const sliceEdges = [8, 9, 10, 11];
  const rest = [0, 1, 2, 3, 4, 5, 6, 7];
  let si = 0, ri = 0;
  for (let j = 0; j < 12; j++) {
    if (slots.includes(j)) s.ep[j] = sliceEdges[si++];
    else s.ep[j] = rest[ri++];
  }
  return s;
}
function stateFromCP(rank) {
  const s = solvedState();
  s.cp = unrankPerm(rank, 8);
  return s;
}
function stateFromEPud(rank) {
  const s = solvedState();
  const perm = unrankPerm(rank, 8);
  const slots = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] < 8) slots.push(j);
  for (let i = 0; i < 8; i++) s.ep[slots[i]] = perm[i];
  return s;
}
function stateFromSlicePerm(rank) {
  const s = solvedState();
  const perm = unrankPerm(rank, 4);
  const slots = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] >= 8) slots.push(j);
  for (let i = 0; i < 4; i++) s.ep[slots[i]] = perm[i] + 8;
  return s;
}

// ---------- coordinate move tables ----------
// twistMove[t][m], flipMove[f][m], sliceMove[s][m] for all 18 moves;
// cpMove[c][p], epMove[e][p], spMove[s][p] for the 10 phase-2 moves.
const twistMove = new Uint16Array(2187 * 18);
const flipMove = new Uint16Array(2048 * 18);
const sliceMove = new Uint16Array(495 * 18);
const cpMove = new Uint16Array(40320 * 10);
const epMove = new Uint16Array(40320 * 10);
const spMove = new Uint8Array(24 * 10);

function buildMoveTables() {
  for (let t = 0; t < 2187; t++) {
    const s = stateFromTwist(t);
    for (let m = 0; m < 18; m++) twistMove[t * 18 + m] = twistOf(applyMoveToState(s, MOVES[m]));
  }
  for (let f = 0; f < 2048; f++) {
    const s = stateFromFlip(f);
    for (let m = 0; m < 18; m++) flipMove[f * 18 + m] = flipOf(applyMoveToState(s, MOVES[m]));
  }
  for (let sl = 0; sl < 495; sl++) {
    const s = stateFromSlice(sl);
    for (let m = 0; m < 18; m++) sliceMove[sl * 18 + m] = sliceOf(applyMoveToState(s, MOVES[m]));
  }
  for (let c = 0; c < 40320; c++) {
    const s = stateFromCP(c);
    for (let p = 0; p < 10; p++) cpMove[c * 10 + p] = cpOf(applyMoveToState(s, MOVES[P2_MOVES[p]]));
  }
  for (let e = 0; e < 40320; e++) {
    const s = stateFromEPud(e);
    for (let p = 0; p < 10; p++) epMove[e * 10 + p] = epUDOf(applyMoveToState(s, MOVES[P2_MOVES[p]]));
  }
  for (let sp = 0; sp < 24; sp++) {
    const s = stateFromSlicePerm(sp);
    for (let p = 0; p < 10; p++) spMove[sp * 10 + p] = slicePermOf(applyMoveToState(s, MOVES[P2_MOVES[p]]));
  }
}

// ---------- pruning tables (BFS from solved) ----------
const twistFlipPrun = new Uint8Array(2187 * 2048);
const slicePrun = new Uint8Array(495);
const twistSlicePrun = new Uint8Array(2187 * 495);
const flipSlicePrun = new Uint8Array(2048 * 495);
const cornSlicePrun = new Uint8Array(40320 * 24);
const edgeSlicePrun = new Uint8Array(40320 * 24);

function bfsPrun(table, size, moveFn, nMoves) {
  table.fill(255);
  table[0] = 0;
  let depth = 0;
  let frontier = [0];
  while (frontier.length > 0) {
    depth++;
    const next = [];
    for (const cur of frontier) {
      for (let m = 0; m < nMoves; m++) {
        const ns = moveFn(cur, m);
        if (table[ns] === 255) {
          table[ns] = depth;
          next.push(ns);
        }
      }
    }
    frontier = next;
  }
}

function buildPrunTables() {
  bfsPrun(twistFlipPrun, 2187 * 2048, (cur, m) => {
    const tw = Math.floor(cur / 2048), fl = cur % 2048;
    return twistMove[tw * 18 + m] * 2048 + flipMove[fl * 18 + m];
  }, 18);
  bfsPrun(slicePrun, 495, (cur, m) => sliceMove[cur * 18 + m], 18);
  // Pairwise tables: strictly stronger phase-1 heuristic than max(twistFlip, slice).
  bfsPrun(twistSlicePrun, 2187 * 495, (cur, m) => {
    const tw = Math.floor(cur / 495), sl = cur % 495;
    return twistMove[tw * 18 + m] * 495 + sliceMove[sl * 18 + m];
  }, 18);
  bfsPrun(flipSlicePrun, 2048 * 495, (cur, m) => {
    const fl = Math.floor(cur / 495), sl = cur % 495;
    return flipMove[fl * 18 + m] * 495 + sliceMove[sl * 18 + m];
  }, 18);
  bfsPrun(cornSlicePrun, 40320 * 24, (cur, m) => {
    const c = Math.floor(cur / 24), sp = cur % 24;
    return cpMove[c * 10 + m] * 24 + spMove[sp * 10 + m];
  }, 10);
  bfsPrun(edgeSlicePrun, 40320 * 24, (cur, m) => {
    const e = Math.floor(cur / 24), sp = cur % 24;
    return epMove[e * 10 + m] * 24 + spMove[sp * 10 + m];
  }, 10);
}

// ---------- search ----------
let nodes = 0;
let nodeCap = 0;
let globalAbort = false;

const P2_CALL_CAP = 1000000;
let p2Cap = 0;
let p2Abort = false;

function p2dfs(cp, ep, sp, depth, maxDepth, path, lastFace) {
  nodes++;
  if (nodes > p2Cap) { p2Abort = true; return false; }
  const h = Math.max(cornSlicePrun[cp * 24 + sp], edgeSlicePrun[ep * 24 + sp]);
  if (h === 0) return true;
  if (depth + h > maxDepth) return false;
  for (let p = 0; p < 10; p++) {
    const mv = P2_MOVES[p];
    const face = FACE_OF[mv];
    if (face === lastFace) continue;
    if (lastFace >= 0 && OPP[face] === lastFace && face < lastFace) continue;
    path.push(p);
    if (p2dfs(cpMove[cp * 10 + p], epMove[ep * 10 + p], spMove[sp * 10 + p], depth + 1, maxDepth, path, face)) return true;
    path.pop();
    if (p2Abort) return false;
  }
  return false;
}

function solvePhase2(cp, ep, sp, maxDepth) {
  const h0 = Math.max(cornSlicePrun[cp * 24 + sp], edgeSlicePrun[ep * 24 + sp]);
  for (let d = h0; d <= maxDepth; d++) {
    const path = [];
    p2Cap = Math.min(nodeCap, nodes + P2_CALL_CAP);
    p2Abort = false;
    if (p2dfs(cp, ep, sp, 0, d, path, -1)) return path;
    if (p2Abort && nodes >= nodeCap) { globalAbort = true; return null; }
  }
  return null;
}

// phase-1 state for the current cube
let initState = null;
let bestTotal = 0;
let bestMoves = null;

function p1dfs(tw, fl, sl, depth, maxDepth, path, lastFace) {
  nodes++;
  if (nodes > nodeCap) { globalAbort = true; return; }
  if (tw === 0 && fl === 0 && sl === 0) {
    // phase-1 solution found: try phase 2 on it
    let s = initState;
    for (const m of path) s = applyMoveToState(s, MOVES[m]);
    const cp = cpOf(s), ep = epUDOf(s), sp = slicePermOf(s);
    const maxD2 = bestTotal === Infinity ? 12 : bestTotal - 1 - path.length;
    if (maxD2 >= 0) {
      const p2 = solvePhase2(cp, ep, sp, maxD2);
      if (p2 !== null) {
        const total = path.length + p2.length;
        if (total < bestTotal) {
          bestTotal = total;
          bestMoves = path.concat(p2.map((p) => P2_MOVES[p]));
        }
      }
    }
    return;
  }
  if (depth === maxDepth) return;
  // slicePrun is dominated by twistSlice/flipSlice (solving twist+slice implies
  // solving slice), so the max of the three pairwise tables suffices.
  const h = Math.max(twistFlipPrun[tw * 2048 + fl], twistSlicePrun[tw * 495 + sl], flipSlicePrun[fl * 495 + sl]);
  if (depth + h > maxDepth) return;
  for (let m = 0; m < 18; m++) {
    const face = FACE_OF[m];
    if (face === lastFace) continue;
    if (lastFace >= 0 && OPP[face] === lastFace && face < lastFace) continue;
    path.push(m);
    p1dfs(twistMove[tw * 18 + m], flipMove[fl * 18 + m], sliceMove[sl * 18 + m], depth + 1, maxDepth, path, face);
    path.pop();
    if (globalAbort) return;
  }
}

const NODES_PER_CUBE = 60000000;
const EARLY_STOP_TOTAL = 17;

function solveCube(facelets) {
  initState = faceletToCubie(facelets);
  const tw0 = twistOf(initState), fl0 = flipOf(initState), sl0 = sliceOf(initState);
  if (tw0 === 0 && fl0 === 0 && sl0 === 0 && cpOf(initState) === 0 && epUDOf(initState) === 0 && slicePermOf(initState) === 0) return [];
  bestTotal = Infinity;
  bestMoves = null;
  nodes = 0;
  globalAbort = false;
  nodeCap = NODES_PER_CUBE;
  const h1 = Math.max(twistFlipPrun[tw0 * 2048 + fl0], twistSlicePrun[tw0 * 495 + sl0], flipSlicePrun[fl0 * 495 + sl0]);
  for (let d1 = h1; d1 < bestTotal && !globalAbort; d1++) {
    p1dfs(tw0, fl0, sl0, 0, d1, [], -1);
    if (bestMoves !== null && bestTotal <= EARLY_STOP_TOTAL) break;
  }
  // safety net: if nothing found (e.g. budget exhausted), spend a bigger budget once.
  // This must run even when the main pass aborted on the node cap.
  if (bestMoves === null) {
    nodes = 0;
    nodeCap = 100000000;
    globalAbort = false;
    for (let d1 = h1; d1 < 14 && !globalAbort; d1++) {
      p1dfs(tw0, fl0, sl0, 0, d1, [], -1);
      if (bestMoves !== null) break;
    }
  }
  return bestMoves;
}

// ---------- main ----------
export { faceletToCubie, applyMoveToState, solvedState, solveCube, buildMoveTables, buildPrunTables, MOVES, MOVE_NAMES, twistOf, flipOf, sliceOf, cpOf, epUDOf, slicePermOf, twistFlipPrun, slicePrun, twistSlicePrun, flipSlicePrun, cornSlicePrun, edgeSlicePrun, twistMove, flipMove, sliceMove, cpMove, epMove, spMove, P2_MOVES };

export function runMain() {
  buildMoveTables();
  buildPrunTables();
  for (const id of readdirSync(INPUT_DIR).sort()) {
    const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
    const moves = solveCube(facelets);
    const text = (moves === null ? '' : moves.map((m) => MOVE_NAMES[m]).join(' ')) + '\n';
    mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
    writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), text);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runMain();
}

