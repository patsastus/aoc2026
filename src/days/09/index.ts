// Day 09
import { lines } from "@/lib/input";
import { cells, noopViz, rects, text, type Shape, type Viz } from "@/viz";
import { add, sub,  key, Grid, DIRS4, type Pos, unkey } from "@/lib/grid";

type Junction = [Pos, Pos];
const [N, E, S, W] = DIRS4 as [Pos, Pos, Pos, Pos]
const cardinal = (d: Pos): Pos => DIRS4.find(([x, y]) => x === d[0] && y === d[1])!;
const costs = new Map<string, number>([["|", 2], ["-", 3], ["F", 5], ["7", 7], ["L", 11], ["J", 13]]);
const factors = [1, 1000];
const junctions = new Map<string, Junction>([
  ["|", [N, S]],
  ["-", [E, W]],
  ["F", [E, S]],
  ["7", [S, W]],
  ["L", [N, E]],
  ["J", [N, W]]
]);

function set(map: Grid, x: number, y:number, dirs: Pos[]){
  for (const [key, [a, b]] of junctions) {
    if (dirs.includes(a) && dirs.includes(b)) {
      map.set(x, y, key);
      return;
    }
  }
}

function filterNeighbors(g: Grid, p: Pos): [Pos[], Pos[]] {
  return [
    DIRS4.filter(d => {
      const n = g.get(...add(p, d));
      return (n !== undefined && junctions.has(n) && junctions.get(n)!.some(k => k[0] === -d[0] && k[1] === -d[1]));
    }),
    DIRS4.filter(d => {
      const n = g.get(...add(p, d));
      return (n === ".")
    }),
  ]
}

//returns the list of directions from DIR4 where linked and free nodes are
function getNeihgbors(g: Grid, x:number, y:number): [Pos[], Pos[]]{
  let linked: Array<Pos> = [];
  let free: Array<Pos> = [];
  for (const d of DIRS4) {
    const n = g.get(x + d[0], y + d[1]);
    if (n === undefined || n === "#") continue;
    if (n === ".") {
      free.push(d);
      continue;
    }
    if (junctions.get(n)!.some(p => p[0] === -d[0] && p[1] === -d[1])) {
      linked.push(d);
      continue;
    }
  }
  return [linked, free];
}

/** One row scanned by fill(): which pass it was in and the junctions it placed. */
type FillRow = { pass: number; y: number; placed: Pos[] };

function fill(g: Grid, trace?: (r: FillRow) => void) {
  let unchanged = 0;
  let pass = 0;
  while (unchanged < g.height * g.width) {
    unchanged = 0;
    pass++;
    for (let y = 0; y < g.height; y++) {
      const placed: Pos[] = [];
      for (let x = 0; x < g.width; x++) {
        const c = g.get(x, y)!;
        if (c !== ".") {
          unchanged++;
          continue;
        }
        let [linked, free] = getNeihgbors(g, x, y);
        if (linked.length === 2) {
          set(g, x, y, linked);
          placed.push([x, y]);
        } else if (linked.length + free.length === 2) {
          set(g, x, y, linked.concat(free));
          placed.push([x, y]);
        } else {
          unchanged++;
        }
      }
      trace?.({ pass, y, placed });
    }
  }
}

function calculateCost(g: Grid): number{
  let cost = 0;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const c = costs.get(g.get(x, y)!);
      if (c !== undefined) {
        cost += c * (1 + x * factors[1]! + y * factors[0]!);
      }
    }
  }
  return cost;
}

// ---------- visualization ----------

/**
 * Pass bins and their colors. A one-hue blue ramp (dataviz reference palette, steps 600 -> 100)
 * that is darkest for pass 1, so the bulk of the board recedes on the dark player and the
 * late, hard-won placements are the brightest. 14 separate passes are too many to tell apart
 * in one hue (adjacent steps fail the validator's ordinal ΔL check), hence 6 bins.
 */
const PASS_BINS: { from: number; color: string }[] = [
  { from: 1, color: "#1757ac" },
  { from: 2, color: "#2370cd" },
  { from: 3, color: "#338ced" },
  { from: 4, color: "#6aabf1" },
  { from: 6, color: "#9dc8f7" },
  { from: 9, color: "#cce3fd" },
];
const binOf = (pass: number) => PASS_BINS.findLastIndex((b) => pass >= b.from);
/** The puzzle's own pipes in neutral grey, obstacles barely above the background. */
const BASE_PIPE_COLOR = "#6e7681";
const OBSTACLE_COLOR = "#30363d";
/** Pipe thickness as a fraction of a cell: 1/3 draws each junction on a 3x3 sub-grid. */
const PIPE_WIDTH = 1 / 3;

type Rect = [x: number, y: number, w: number, h: number];

/** A junction at (x, y) as a center square plus one arm towards each of its two directions. */
function pipeRects(x: number, y: number, c: string): Rect[] {
  const w = PIPE_WIDTH;
  const a = (1 - w) / 2; // arm length, and the center square's offset
  const arm = ([dx, dy]: Pos): Rect =>
    dx === 0 ? [x + a, dy < 0 ? y : y + a + w, w, a] : [dx < 0 ? x : x + a + w, y + a, a, w];
  return [[x + a, y + a, w, w], ...junctions.get(c)!.map(arm)];
}

/** The puzzle's obstacles and its own pipes. */
function baseShapes(start: string[]): Shape[] {
  const obstacles: Pos[] = [];
  const basePipes: Rect[] = [];
  start.forEach((r, y) =>
    [...r].forEach((c, x) => {
      if (c === "#") obstacles.push([x, y]);
      else if (junctions.has(c)) basePipes.push(...pipeRects(x, y, c));
    }),
  );
  return [cells(obstacles, OBSTACLE_COLOR), rects(basePipes, BASE_PIPE_COLOR)];
}

const SCAN_COLOR = "#f0c00040";
const TEXT_COLOR = "#e6edf3";

function drawPart1(viz: Viz, start: string[], rows: FillRow[], board: Grid) {
  const width = start[0]!.length;
  const height = start.length;
  const dots = start.reduce((acc, r) => acc + [...r].filter((c) => c === ".").length, 0);
  const lastPass = rows.at(-1)!.pass;

  // placements per pass, then per bin, for the legend
  const perPass = new Map<number, number>();
  for (const r of rows) perPass.set(r.pass, (perPass.get(r.pass) ?? 0) + r.placed.length);
  const lastPlacing = Math.max(...[...perPass].filter(([, n]) => n > 0).map(([p]) => p));
  const perBin = PASS_BINS.map(() => 0);
  for (const [p, n] of perPass) perBin[binOf(p)]! += n;

  // legend to the right of the board, sized relative to it
  const u = Math.max(1, Math.round(height / 35));
  const lx = width + 2 * u;
  const legend: Shape[] = [];
  PASS_BINS.forEach((b, i) => {
    if (b.from > lastPlacing) return;
    const to = Math.min(PASS_BINS[i + 1]?.from ?? Infinity, lastPlacing + 1) - 1;
    const name = to === b.from ? `pass ${b.from}` : `passes ${b.from}–${to}`;
    const y = i * 1.5 * u;
    legend.push(rects([[lx, y, u, u]], b.color));
    legend.push(text(`${name}: ${perBin[i]!.toLocaleString()}`, [lx + 1.5 * u, y], { world: true, size: u, color: TEXT_COLOR }));
  });
  // transparent box: the recorder only counts a text's anchor towards the bounds
  legend.push(rects([[lx, 0, 10 * u, 1]], "#00000000"));
  viz.add([...baseShapes(start), ...legend]);

  let total = 0;
  let thisPass = 0;
  for (const { pass, y, placed } of rows) {
    if (y === 0) {
      viz.sync();
      thisPass = 0;
    }
    if (placed.length > 0) {
      total += placed.length;
      thisPass += placed.length;
      const pipes = placed.flatMap(([x]) => pipeRects(x, y, board.get(x, y)!));
      viz.add(rects(pipes, PASS_BINS[binOf(pass)]!.color));
    }
    const status = pass > lastPlacing ? "nothing placed, stop" : `placed ${thisPass.toLocaleString()} this pass`;
    viz.frame(
      () => rects([[0, y, width, 1]], SCAN_COLOR),
      `pass ${pass}/${lastPass} · row ${y} · ${status} · ${total.toLocaleString()} total · ${(dots - total).toLocaleString()} "." left`,
    );
  }
  viz.final([], `done: ${lastPlacing} passes placed ${total.toLocaleString()} junctions, ${(dots - total).toLocaleString()} "." left for part 2`);
}

export function part1(input: string, viz: Viz = noopViz) {
  const board = new Grid(input);
  const start = board.cells.map((r) => r.join(""));
  const rows: FillRow[] = [];
  fill(board, viz.enabled ? (r) => rows.push(r) : undefined);
  if (viz.enabled) drawPart1(viz, start, rows, board);
  console.log(board.toString());
  console.log("Unfilled: " + board.cells.reduce((acc, v) => acc + v.filter(k => k === ".").length, 0));
  return calculateCost(board);
}

// cells, if given, collects the positions walked (for the visualization)
function loopLength(g: Grid, p: Pos, cells?: Pos[]): number | undefined{
  let d = junctions.get(g.get(p[0], p[1])!)![0]!;
  let len = 1;
  let next = [p[0] + d[0], p[1] + d[1]];
  cells?.push(p);
  while (!(next[0] === p[0] && next[1] === p[1])) {
    cells?.push([next[0]!, next[1]!]);
    let newD = junctions.get(g.get(next[0]!, next[1]!)!)!.filter((k) => !(k[0] === -d[0] && k[1] === -d[1]))[0];
    if (newD === undefined) return undefined;
    d = newD;
    next = [next[0]! + d[0], next[1]! + d[1]];
    len++;
  }
  return len;
}

type Node = [pos: string, back: Pos, options: Pos[]];

/** What the part 2 search is doing, reported to the visualization: a walk step, or why it has to back up. */
type Step =
  | { kind: "step"; head: Pos }
  | { kind: "loop"; at: Pos }
  | { kind: "dead"; at: Pos; why: string }
  | { kind: "stranded"; pos: Pos; head: Pos }
  | { kind: "cutoff"; pos: Pos; head: Pos; empty: number };
type Trace = (s: Step, path: Node[]) => void;

//check cutoff empties every NUM path lengths
const NUM = 5;

// true if placing at p (walk heading to head) can't lead to a full loop
function badPlacement(g: Grid, path: Node[], p: Pos, head: Pos, empties: number, trace?: Trace): boolean {
  if (strandsNeighbor(g, p, head)) {
    trace?.({ kind: "stranded", pos: p, head }, path);
    return true;
  }
  if (path.length % NUM === 0 && cutsOff(g, p, head, empties - path.length)) {
    trace?.({ kind: "cutoff", pos: p, head, empty: empties - path.length }, path);
    return true;
  }
  return false;
}

function backtrack(g: Grid, path: Node[], empty: number, trace?: Trace): [next: Pos, d: Pos] | undefined {
  while (path.length > 0) {
    const [k, back, options] = path.at(-1)!;
    const pos = unkey(k);
    const d = options.pop();
    if (d === undefined) {    //no options left, go back
      g.set(pos[0], pos[1], ".");
      path.pop();
      continue;
    }
    set(g, pos[0], pos[1], [back, d]);
    const next = add(pos, d);
    if (badPlacement(g, path, pos, next, empty, trace)) continue;   // bad option, try the next one
    return [next, d];
  }
  return undefined;
}

//start is a position with one linked and 2-3 free neighbors
function tryFill(g: Grid, start: Pos, nonObstacles: number, trace?: Trace): Node[] {
  let path: Node[] = [];
  const empties = g.findAll(".").length;
  //choose starting direction: from the linked to one of the frees
  let [linked, free] = getNeihgbors(g, start[0], start[1]);
  let d = free.pop()!
  set(g, start[0], start[1], [linked[0]!, d]);
  path.push([key(start[0], start[1]),linked[0]!, free]);
  let next = add(start, d);
  // progress logging
  let it = 0, maxDepth = 0;
  const t0 = performance.now();
  while (true) {
    trace?.({ kind: "step", head: next }, path);
    maxDepth = Math.max(maxDepth, path.length);
    if (++it % 1_000_000 === 0) {
      const open = g.findAll(".");
      const dead = open.filter(([x, y]) => {
        if (x === next[0] && y === next[1]) return false;
        const [l, f] = getNeihgbors(g, x, y);
        return l.length + f.length < 2 || l.length > 2;
      }).length;
      console.log(`${it} iters, ${((performance.now() - t0) / 1000).toFixed(1)}s, depth ${path.length}, max ${maxDepth}, "." left ${open.length}, dead ${dead}, next ${next}`);
    }
    if (key(next[0], next[1]) === key(start[0], start[1])) {
      if (path.length === empties && loopLength(g, start) === nonObstacles) return path;
      trace?.({ kind: "loop", at: start }, path);
      const r = backtrack(g, path, empties, trace);
      if (r === undefined) return [];
      [next, d] = r;
      continue;
    }
    const current = g.get(next[0], next[1])!;
    const back = DIRS4[(DIRS4.indexOf(d) + 2) % 4]!;
    const j = junctions.get(current);
    if (j !== undefined) {
      const out = junctions.get(current)!.filter(k => k != back);
      if (out.length !== 1) {
        trace?.({ kind: "dead", at: next, why: "the pipe there doesn't connect back" }, path);
        const r = backtrack(g, path, empties, trace);
        if (r === undefined) return [];
        [next, d] = r;
        continue;
      }
      d = out[0]!;
      next = add(next, d);
      continue;
    }
    [linked, free] = getNeihgbors(g, next[0], next[1]).map(arr => arr.filter(x => x !== back)) as [Pos[], Pos[]];
    if (linked.length > 1) {
      trace?.({ kind: "dead", at: next, why: "two more pipes already lead into it" }, path);
      const temp = backtrack(g, path, empties, trace);
      if (temp === undefined) return [];
      [next, d] = temp;
    }
    else if (linked.length === 1) {
      d = linked[0]!;
      path.push([key(next[0], next[1]), back, []]);
      set(g, next[0], next[1], [back, d]);
      if (badPlacement(g, path, next, add(next, d), empties, trace)) {
        const temp = backtrack(g, path, empties, trace);
        if (temp === undefined) return [];
        [next, d] = temp;
      } else {
        next = add(next, d);
      }
    }
    else if (free.length > 0) {
      d = free.pop()!;
      path.push([key(next[0], next[1]), back, free]);
      set(g, next[0], next[1], [back, d]);
      if (badPlacement(g, path, next, add(next, d), empties, trace)) {
        const temp = backtrack(g, path, empties, trace);
        if (temp === undefined) return [];
        [next, d] = temp;
      } else {
        next = add(next, d);
      }
    }
    else {
      trace?.({ kind: "dead", at: next, why: "no way out" }, path);
      const temp = backtrack(g, path, empties, trace);
      if (temp === undefined) return [];
      [next, d] = temp;
    }
  }
}

function fillAll(g: Grid, trace?: Trace) {
  const nonObstacles = g.cells.reduce((acc, v) => acc + v.filter(k => k !== "#").length, 0);
  //start from the "." with a single linked neighbor closest to the center
  const [cx, cy] = [(g.width - 1) / 2, (g.height - 1) / 2];
  const dist = ([x, y]: Pos) => (x - cx) ** 2 + (y - cy) ** 2;
  const candidates = g.findAll(".").filter(([x, y]) => getNeihgbors(g, x, y)[0].length === 1);
  const start = candidates.sort((a, b) => dist(a) - dist(b))[0]!;
  tryFill(g, start, nonObstacles, trace);
}

// out, if given, gets the neighbor that can't be filled (for the visualization)
function strandsNeighbor(g: Grid, p: Pos, head: Pos, out?: Pos[]): boolean {
  for (const dd of DIRS4) {
    const [x, y] = add(p, dd);
    if (g.get(x, y) !== "." || (x === head[0] && y === head[1])) continue;
    const [l, f] = getNeihgbors(g, x, y);
    if (l.length + f.length < 2 || l.length > 2) { //impossible to fill
      out?.push([x, y]);
      return true;
    }
  }
  return false;
}
// true if some "." can no longer be reached from head; seen, if given, is left holding what was reached (for the visualization)
function cutsOff(g: Grid, p: Pos, head: Pos, empty: number, seen = new Set<string>()): boolean {
  seen.add(key(p[0], p[1])).add(key(head[0], head[1]));
  const stack: Pos[] = [head];
  let dots = 0;
  while (stack.length > 0) { //loop starting at candidate head, checking how many "." nodes can be reached in a pseudo-flood-fill
    const q = stack.pop()!;
    const c = g.get(q[0], q[1])!;
    if (c === ".") dots++;
    const [linked, free] = getNeihgbors(g, q[0], q[1]);
    let dirs = linked.concat(free);
    if (c !== ".") dirs = dirs.filter(d => junctions.get(c)!.includes(d)); //junctions only include their allowed directions, dots allow all
    for (const d of dirs) {
      const n = add(q, d);
      if (seen.has(key(n[0], n[1]))) continue;
      seen.add(key(n[0], n[1]));
      stack.push(n);
    }
  }
  return dots < empty;
}


// ---------- part 2 visualization ----------

/**
 * Part 2 placements by their step on the path, yellow (first) to purple (last): matplotlib's
 * plasma ramp, cut before its dark blue end so it can't be mistaken for part 1's blues.
 */
const STEP_RAMP = ["#f0f921", "#fdc527", "#f89540", "#e16462", "#cc4778", "#b12a90", "#8f0da4", "#6a00a8"];
/** The player's background: painted over a cell the search took back. */
const BG_COLOR = "#0d1117";
const BAD_COLOR = "#ff3b30cc";
const LOOP_COLOR = "#39d0d8aa";
const HEAD_COLOR = "#ffffffcc";
/** Backtracks shown step by step, each reason held for HOLD frames. */
const DETAIL = 10;
const HOLD = 8;
/** After DETAIL, the gap between drawn backtracks grows by this factor, so a long search stays a few thousand frames. */
const GROWTH = 1;

/** Draws part 1's end board, then returns the trace for the search and a finish() for the end state. */
function drawPart2(viz: Viz, start: string[], rows: FillRow[], board: Grid) {
  const width = start[0]!.length;
  const height = start.length;
  const empties = board.findAll(".").length;
  const nonObstacles = start.reduce((acc, r) => acc + [...r].filter((c) => c !== "#").length, 0);
  const binOfStep = (i: number) => Math.min(STEP_RAMP.length - 1, Math.floor((i * STEP_RAMP.length) / empties));

  // part 1's placements, in their pass colors
  const part1Pipes = PASS_BINS.map((): Rect[] => []);
  for (const { pass, y, placed } of rows) for (const [x] of placed) part1Pipes[binOf(pass)]!.push(...pipeRects(x, y, board.get(x, y)!));

  // legend: the step ramp, then what the highlights mean
  const u = Math.max(1, Math.round(height / 35));
  const lx = width + 2 * u;
  const legend: Shape[] = [];
  const row = (i: number, color: string, label: string) => {
    legend.push(rects([[lx, i * 1.5 * u, u, u]], color));
    legend.push(text(label, [lx + 1.5 * u, i * 1.5 * u], { world: true, size: u, color: TEXT_COLOR }));
  };
  STEP_RAMP.forEach((c, i) => {
    const from = Math.ceil((i * empties) / STEP_RAMP.length) + 1;
    const to = Math.ceil(((i + 1) * empties) / STEP_RAMP.length);
    row(i, c, `steps ${from}–${to}`);
  });
  row(STEP_RAMP.length + 0.5, BAD_COLOR, "dead end / can't be filled / cut off");
  row(STEP_RAMP.length + 1.5, LOOP_COLOR, "closed a loop too early");
  legend.push(rects([[lx, 0, 14 * u, 1]], "#00000000"));
  viz.add([...baseShapes(start), ...part1Pipes.map((rs, i) => rects(rs, PASS_BINS[i]!.color)), ...legend]);

  // what is drawn on each path cell: junction char + ramp bin
  let drawn = new Map<string, string>();
  let path: Node[] = [];
  // bring the drawn path in line with the search's, adding only the cells that changed
  const update = () => {
    const now = new Map<string, string>();
    path.forEach(([k], i) => {
      const [x, y] = unkey(k);
      now.set(k, board.get(x, y)! + binOfStep(i));
    });
    const erase: Pos[] = [];
    const pipes = STEP_RAMP.map((): Rect[] => []);
    for (const [k, v] of drawn) if (now.get(k) !== v) erase.push(unkey(k));
    for (const [k, v] of now) {
      if (drawn.get(k) === v) continue;
      const [x, y] = unkey(k);
      pipes[Number(v.slice(1))]!.push(...pipeRects(x, y, v[0]!));
    }
    drawn = now;
    const shapes = pipes.flatMap((rs, i) => (rs.length > 0 ? [rects(rs, STEP_RAMP[i]!)] : []));
    if (erase.length > 0) shapes.unshift(cells(erase, BG_COLOR));
    if (shapes.length > 0) viz.add(shapes);
  };

  // the highlight for why the search backs up, and its description
  const reason = (s: Exclude<Step, { kind: "step" }>): [Shape[], string] => {
    switch (s.kind) {
      case "loop": {
        const loop: Pos[] = [];
        loopLength(board, s.at, loop);
        return [[cells(loop, LOOP_COLOR)], `closed a loop of ${loop.length.toLocaleString()}, needs ${nonObstacles.toLocaleString()}`];
      }
      case "dead":
        return [[cells([s.at], BAD_COLOR)], `dead end at ${s.at}: ${s.why}`];
      case "stranded": {
        const bad: Pos[] = [];
        strandsNeighbor(board, s.pos, s.head, bad);
        return [[cells(bad, BAD_COLOR), cells([s.head], HEAD_COLOR)], `placing ${s.pos} leaves ${bad[0]} unfillable`];
      }
      case "cutoff": {
        const seen = new Set<string>();
        cutsOff(board, s.pos, s.head, s.empty, seen);
        const dots = board.findAll(".");
        const lost = dots.filter(([x, y]) => !seen.has(key(x, y)));
        return [
          [cells(lost, BAD_COLOR), cells([s.head], HEAD_COLOR)],
          `placing ${s.pos} cuts ${lost.length} "." off from the head`,
        ];
      }
    }
  };

  let backtracks = 0;
  let nextAt = DETAIL + 1;
  const status = () => `path ${path.length.toLocaleString()}/${empties.toLocaleString()} · backtrack ${backtracks.toLocaleString()}`;
  const trace: Trace = (s, p) => {
    path = p;
    if (s.kind === "step") {
      if (backtracks >= DETAIL) return;
      update();
      viz.frame(() => cells([s.head], HEAD_COLOR), status());
      return;
    }
    backtracks++;
    if (backtracks > DETAIL) {
      if (backtracks < nextAt) return;
      nextAt = Math.max(nextAt + 1, Math.floor(nextAt * GROWTH));
    }
    update();
    const [shapes, why] = reason(s);
    const label = `${status()} · ${why}`;
    for (let h = 0; h < (backtracks <= DETAIL ? HOLD : 1); h++) viz.frame(shapes, label);
  };
  const finish = () => {
    update();
    const done = path.length === empties ? `one loop through all ${empties.toLocaleString()} "."` : "no loop found";
    viz.final([], `done after ${backtracks.toLocaleString()} backtracks: ${done}`);
  };
  return { trace, finish };
}

export function part2(input: string, viz: Viz = noopViz) {
  const board = new Grid(input);
  const start = board.cells.map((r) => r.join(""));
  const rows: FillRow[] = [];
  fill(board, viz.enabled ? (r) => rows.push(r) : undefined);
  const draw = viz.enabled ? drawPart2(viz, start, rows, board) : undefined;
  fillAll(board, draw?.trace);
  draw?.finish();
  console.log(board.toString());
  return calculateCost(board);
}
