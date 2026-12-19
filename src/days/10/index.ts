// Day 10
import { blocks } from "@/lib/input";
import { lines, noopViz, path, points, rects, text, type Shape, type Viz } from "@/viz";
import { type Pos, Grid, keyP, add, DIRS4, sub } from "@/lib/grid";

function parse(s: string): Grid[] {
  return blocks(s).map((s) => new Grid(s.join("\n")));
}

function shortest(start: Pos, g: Grid, safe: Set<string>): [number, Pos|undefined] {
  let dists = new Map([[keyP(start), 0]]);
  const next = (p: Pos): Pos[] =>
    [...g.neighbors(...p)]
      .filter((c) => g.get(...c) !== "#")
      .filter((v) => !dists.has(keyP(v)));
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    let curr = queue[i]!;
    if (safe.has(keyP(curr))) {
      safe.delete(keyP(curr));
      return [dists.get(keyP(curr))!, curr];
    }
    const n = next(curr);
    n.forEach((p) => dists.set(keyP(p), dists.get(keyP(curr))! + 1));
    queue.push(...n);
  }
  return [-1, undefined];
}

function sumShortest(g: Grid): number {
  const [robots, safes] = [
    g.findAll("@"),
    new Set(g.findAll("S").map((p) => keyP(p))),
  ];
  return robots.reduce((acc, robot) => acc + shortest(robot, g, safes)[0], 0);
}

export function part1(input: string, viz: Viz = noopViz) {
  const grids = parse(input);
  return grids.reduce((acc, g) => acc * sumShortest(g), 1);
}

//returns a an array indexed by row*g.length + col
function distMap(g: Grid): number[] {
  const result = new Array<number>(g.width * g.height).fill(Infinity);
  //array idx helper
  const id = (col: number, row: number) => row * g.width + col;

  const safes = g.findAll("S");
  const next = (p: Pos): Pos[] =>
    [...g.neighbors(...p)]
      .filter((c) => g.get(...c) !== "#")
      .filter((v) => result[id(...v)] === Infinity); //skip visited ones

  for (const s of safes) {
    result[id(...s)] = 0;
    const queue = [s];
    for (let i = 0; i < queue.length; i++) {
      let curr = queue[i]!;
      const d = result[id(...curr)]!;
      const n = next(curr);
      n.forEach((p) => (result[id(...p)] = d + 1));
      queue.push(...n);
    }
  }
  return result;
}

function allSafe(g: Grid, robots: Pos[]): boolean {
  return robots.every((r) => g.get(...r) === "S");
}

function evaluateMove(
  start: number,
  candidate: number,
  distances: number[],
): number {
  const [curr, next] = [distances[start]!, distances[candidate]!];
  return next === Infinity ? 0 : curr - next;
}

function move(robots: Pos[], direction: Pos, g: Grid): Pos[] {
  return robots.map((r) =>
    g.get(...add(r, direction)) !== "#" ? add(r, direction) : r,
  );
}

type Node = { robots: Pos[]; options: Pos[] };

function alreadyHas(candidate: Pos[], list: Node[]) {
  return list.some((node) =>
    node.robots.every(
      (r, i) => r[0] === candidate[i]![0] && r[1] === candidate[i]![1],
    ),
  );
}

function printOrders(path: Node[]) {
  const strings = ["U", "R", "D", "L"];
  const current = path.at(0)!;
  for (let i = 1; i < path.length; i++) {
    let j = 0;
    while (j < current.robots.length) {
      const [x1, y1, x2, y2] = [
        ...current.robots[j]!,
        ...path.at(i)!.robots[j]!,
      ];
      if (x1 !== x2 || y1 !== y2) {
        console.write(
          strings[
            DIRS4.findIndex((d) => d[0] === x2 - x1 && d[1] === y2 - y1)
          ]!,
        );
        break;
      }
    }
  }
}

function minStepsLeft(
  robots: Pos[],
  width: number,
  distances: number[],
): number {
  return robots.reduce(
    (acc, r) =>
      distances[r[1] * width + r[0]]! > acc
        ? distances[r[1] * width + r[0]]!
        : acc,
    0,
  );
}

function prevStep(g: Grid, pos: Pos, dir: Pos): Pos[]{
  let result: Pos[] = [];
  const [prev, next] = [sub(pos, dir), add(pos,dir)];
  if (g.get(...prev) !== "#") result.push(prev); //got here by moving from prev to pos
  if (g.get(...next) === "#") result.push(pos); //stayed here by running into wall at next
  return result;
}

function pairTable(g: Grid, safeA: Pos, safeB: Pos): Map<number, number>{
  let result = new Map<number, number>();
  let idx = g.pairID(safeA, safeB);
  result.set(idx, 0);
  let queue = [idx];
  for (let i = 0; i < queue.length; i++){
    const c = queue[i]!;
    const dist = result.get(c)!;
    const [pA, pB] = g.unPair(c);
    for (const d of DIRS4) {
      const [prevA, prevB] = [prevStep(g, pA, d), prevStep(g, pB, d)];
      if (prevA.length === 0 || prevB.length === 0) continue;
      const newPairs = prevA.flatMap(one => prevB.map(two => g.pairID(one, two))).filter(p => !result.has(p));
      newPairs.forEach(p => {
        result.set(p, dist + 1);
        queue.push(p);
      });
    }
  }
  return result;
}

type PairTable = { i: number, j: number, dists: Map<number, number> };

function minPairSteps(robots: Pos[], pairTable: PairTable[], g: Grid): number {
  let best = 0;
  for (const pair of pairTable) {
    const key = g.pairID(robots[pair.i]!, robots[pair.j]!);
    if (!pair.dists.has(key)) return Infinity;
    const d = pair.dists.get(key)!;
    best = (d > best) ? d : best;
  }
  return best;
}

function buildPairs(g: Grid, safes: Pos[]): PairTable[]{
  let result: PairTable[] = [];
  for (let i = 0; i < safes.length; i++){
    for (let j = i + 1; j < safes.length; j++){
      result.push({ i: i, j: j, dists: pairTable(g, safes[i]!, safes[j]!) });
    }
  }
  return result;
}

function tryBroadcast(g: Grid, distances: number[], viz: Viz = noopViz, gridNo = 0): number {
  let robots = g.findAll("@");
  const s = new Set(g.findAll("S").map(keyP));
  let safes = robots.map(r => shortest(r, g, s)[1]);
  if (safes.some(p => p === undefined)) return Infinity;
  let pairs: PairTable[] = buildPairs(g, safes.filter(p => p !== undefined));
  let limit = minPairSteps(robots, pairs, g);
  const rounds: Round[] = []; //viz only: limit tried and states pushed in each IDA* round
  const log: SearchEvent[] | undefined = viz.enabled ? [] : undefined; //viz only: every step of the search
  const dirIdx = (ds: Pos[]) => ds.map((d) => DIRS4.indexOf(d));
  //helper to list directions in order of improvement
  const orderDirs = () => {
    const evals = DIRS4.map((d) =>
      robots
        .map((r) => evaluateMove(g.id(r), g.id(add(r, d)), distances))
        .reduce((acc, v) => acc + v, 0),
    );
    return DIRS4.toSorted(
      (a: Pos, b: Pos) => evals[DIRS4.indexOf(b)]! - evals[DIRS4.indexOf(a)]!,
    );
  };
  while (true) {
    console.log(limit);
    let comms: Node[] = [];
    robots = g.findAll("@");
    comms.push({ robots: robots, options: orderDirs() });
    let visited = new Map<string, number>([[robots.map(keyP).join("|"), 1]]);
    let nextLimit = Infinity; //what was the smallest path + minMovesLeft seen, that's the next attempt
    rounds.push({ limit, states: 1 });
    log?.push({ kind: "round", limit, order: dirIdx(comms[0]!.options) });
    while (comms.length > 0) {
      let temp = comms.at(-1)!;
      robots = temp.robots;
      if (temp.options.length > 0) {
        const d = temp.options.shift()!;
        robots = move(robots, d, g);
        const key = robots.map(keyP).join("|");
        const cond = visited.has(key);
        if (!cond || visited.get(key)! > comms.length) {
          comms.push({ robots: robots, options: orderDirs() });
          visited.set(key, comms.length);
          rounds.at(-1)!.states++;
        } else if (cond && visited.get(key)! <= comms.length) {
          log?.push({ kind: "try", dir: DIRS4.indexOf(d), result: "repeat", robots, size: comms.length + 1 });
          robots = temp.robots;
          continue;
        }
        const minSteps = minPairSteps(robots, pairs, g);
        if (log) {
          const result = comms.length + minSteps > limit ? "prune" : allSafe(g, robots) ? "goal" : "push";
          log.push({ kind: "try", dir: DIRS4.indexOf(d), result, robots, size: comms.length, h: minSteps, order: dirIdx(comms.at(-1)!.options) });
        }
        if (comms.length + minSteps > limit) {
          nextLimit =
            comms.length + minSteps < nextLimit
              ? comms.length + minSteps
              : nextLimit;
          comms.pop();
        } else if (allSafe(g, robots)) {
          if (log) drawSearch(viz, gridNo, g, distances, safes as Pos[], pairs, log);
          return comms.length - 1;
        }
      } else {
        comms.pop();
        log?.push({ kind: "pop" });
      }
    }
    limit = nextLimit;
  }
  return 0;
}

export function part2(input: string, viz: Viz = noopViz) {
  const grids = parse(input);
  const distances = grids.map((g) => distMap(g));
  let result: number[] = [];
  for (let i = 0; i < grids.length; i++) {
    result.push(tryBroadcast(grids[i]!, distances[i]!, viz, i));
    console.log("");
  }
  return result.reduce((acc, g) => acc * g, 1);
}

// ---------- visualization: the search ----------
//
// Per grid: the two bounds, then every step of each IDA* round.
// - grid: the robots at the node on top of the stack (the full state), trails along the stack;
//   a try that is rejected shows its state as ghosts, a prune also the pair that set h
// - stack: `comms` as it is, one row per node: its commands in orderDirs order, each marked
//   with what happened to it, and size + h (the number compared with the limit)
// - plot: stack size over the round's events, the limit as a line, prunes as red dots at size + h

type Try = "push" | "repeat" | "prune" | "goal";
type SearchEvent =
  | { kind: "round"; limit: number; order: number[] }
  | { kind: "try"; dir: number; result: Try; robots: Pos[]; size: number; h?: number; order?: number[] }
  | { kind: "pop" };
type Mark = Try | "done";
type StackRow = { robots: Pos[]; order: number[]; marks: Map<number, Mark>; size: number; h: number; dir: number };

const DIR_NAMES = ["U", "R", "D", "L"];
const RED = "#f85149";
const GREY = "#6e7681";
const GOAL = "#3fb950";
const MARK_FILL: Record<Mark, string> = { push: "#e6edf3", goal: GOAL, prune: RED, repeat: GREY, done: "#30363d" };
// layout, world units (the grid box GW × GH and MX come from the pair table section below)
const PLOT_H = 20;                  // depth plot under the grid, GW wide
const ROWS = 15;                    // stack rows shown, the top of the stack last
const ROUND_FRAMES = 300;           // a round longer than this gets several events per frame

function drawSearch(viz: Viz, gridNo: number, g: Grid, distances: number[], safes: Pos[], pairs: PairTable[], log: SearchEvent[]) {
  const PLOT_Y = GH + 5;
  const start = g.findAll("@");
  const naive = Math.max(...start.map((r) => distances[g.id(r)]!));
  const pairBound = minPairSteps(start, pairs, g);
  const p0 = pairs[bindingPair(start, pairs, g)]!;

  // ---- grid placement
  const cs = Math.min(GW / g.width, GH / g.height);
  const center = (c: Pos): Pos => [(c[0] + 0.5) * cs, (c[1] + 0.5) * cs];
  const t = (s: string, x: number, y: number, color = INK, size = TS) => text(s, [x, y], { color, size, world: true });
  const wallRuns = runs(g.width, g.height, (x, y) => (g.get(x, y) === "#" ? WALL : undefined), (x, y, w): Rect => [x * cs, y * cs, w * cs, cs]);
  const safeOutlines = safes.map((sp) => {
    const [x, y, w] = [sp[0] * cs + cs * 0.06, sp[1] * cs + cs * 0.06, cs * 0.88];
    return path([[x, y], [x + w, y], [x + w, y + w], [x, y + w]], { color: INK, width: 2, closed: true });
  });
  const robotDots = (robots: Pos[], color = INK, size = 6) => points(robots.map(center), { color, size });
  const pairLine = (robots: Pos[], color: string) => {
    const p = pairs[bindingPair(robots, pairs, g)];
    return p ? [lines([[center(robots[p.i]!), center(robots[p.j]!)]], { color, width: 2 })] : [];
  };
  const box: Rect = [-1, -5, MX + MS + 2, PLOT_Y + PLOT_H + 9];
  const frameBox = rects([box], "#00000000");

  // ---- depth plot: x = event in the round, y = stack size (bigger is higher)
  const roundLens: number[] = [];
  let maxY = 1;
  for (const e of log) {
    if (e.kind === "round") { roundLens.push(0); maxY = Math.max(maxY, e.limit + 1); }
    else roundLens[roundLens.length - 1]!++;
    if (e.kind === "try" && e.h !== undefined) maxY = Math.max(maxY, e.size + e.h);
  }
  const py = (v: number) => PLOT_Y + PLOT_H - (v / maxY) * PLOT_H;
  let roundNo = -1, x = 0, len = 1;
  const px = (i: number) => (i / len) * GW;
  const plotFrame = (limit: number): Shape[] => [
    rects([[-0.5, PLOT_Y - 1, GW + 1, PLOT_H + 2]], BG),
    lines([[[0, py(0)], [GW, py(0)]]], { color: GREY, width: 1 }),
    lines([[[0, py(limit)], [GW, py(limit)]]], { color: "#d29922", width: 1.5 }),
    t(`limit ${limit}`, 0.3, py(limit) + 0.3, "#d29922", 1.1), // under the line, where the wipe above covers it
    t(`stack size over the round (${maxY} at the top)`, 0, PLOT_Y + PLOT_H + 1, MUTED, 1.1),
  ];

  // ---- stack view
  const stackShapes = (stack: StackRow[]): Shape[] => {
    const shown = stack.slice(-ROWS);
    const shapes: Shape[] = [t("stack: commands in the order tried", MX, -2.4, MUTED, 1.1)];
    if (stack.length > ROWS) shapes.push(t(`rows 1–${stack.length - ROWS} not shown`, MX, -0.9, MUTED, 1.0));
    const items: [Rect, string][] = [];
    shown.forEach((row, k) => {
      const y = 0.6 + k * LH;
      shapes.push(t(String(row.size).padStart(3), MX, y, MUTED, 1.2));
      row.order.forEach((d, n) => {
        const m = row.marks.get(d);
        const bx = MX + 4 + n * 2.2;
        items.push([[bx, y - 0.1, 1.9, 1.6], m ? MARK_FILL[m] : "#161b22"]);
        shapes.push(t(DIR_NAMES[d]!, bx + 0.55, y + 0.1, m === "push" || m === "goal" ? DARK_INK : m ? INK : MUTED, 1.2));
      });
      shapes.push(t(`${row.size} + ${row.h} = ${row.size + row.h}`, MX + 14, y, INK, 1.2));
    });
    return [...byColor(items), ...shapes];
  };
  const legend: Shape[] = (
    [["on the stack", "push"], ["pruned", "prune"], ["seen before", "repeat"], ["explored, popped", "done"]] as [string, Mark][]
  ).flatMap(([label, m], k) => [
    rects([[MX + (k % 2) * 18, ROWS * LH + 2 + Math.floor(k / 2) * LH, 1.6, 1.3]], MARK_FILL[m]),
    t(label, MX + (k % 2) * 18 + 2.2, ROWS * LH + 2 + Math.floor(k / 2) * LH, MUTED, 1.1),
  ]);
  const statusY = ROWS * LH + 2 + 2.5 * LH;

  viz.sync();
  viz.add([rects([box], BG), ...wallRuns, ...safeOutlines,
    t(`grid ${gridNo + 1} · ${start.length} robots, ${pairs.length} pairs`, 0, -2.4, INK, 1.6), ...legend]);
  const show = (shapes: Shape[], label: string, n = 1) => {
    for (let f = 0; f < n; f++) viz.frame(() => [...shapes, frameBox], label);
  };
  const status = (lines: [string, string?][]) => lines.map(([s, c], k) => t(s, MX, statusY + k * LH, c ?? INK, 1.2));

  // intro: where the first limit comes from
  show(
    [robotDots(start), ...pairLine(start, INK), ...status([
      [`naive bound: ${naive}, the farthest robot alone`, MUTED],
      [`pair bound: ${pairBound}, robots ${p0.i + 1} & ${p0.j + 1} together`],
      [`first limit: ${pairBound}`],
    ])],
    `grid ${gridNo + 1}: naive bound ${naive}, pair bound ${pairBound} (robots ${p0.i + 1} & ${p0.j + 1}) is the first limit`,
    3 * HOLD,
  );

  let stack: StackRow[] = [];
  let limit = 0;
  let pending: Shape[] = []; // plot pieces waiting for the next frame
  let perFrame = 1, sinceFrame = 0;
  let ghost: Shape[] = [];
  let what = "";
  let pushes = 0;
  const trails = () =>
    stack.length < 2 ? [] : start.map((_, k) => path(stack.map((r) => center(r.robots[k]!)), { color: "#e6edf366", width: 2 }));
  const current = (extra: Shape[] = []): Shape[] => [
    ...trails(), robotDots(stack.at(-1)?.robots ?? start), ...ghost, ...stackShapes(stack),
    ...status([
      [`round ${roundNo + 1}, limit ${limit}: ${pushes} pushed`],
      [what, what.startsWith("pruned") ? RED : what.startsWith("seen") ? GREY : INK],
    ]),
    ...extra,
  ];
  const flush = (label: string, n = 1) => {
    if (pending.length) viz.add(pending);
    pending = [];
    show(current(), label, n);
    sinceFrame = 0;
  };
  const plotTo = (size: number) => {
    const prev: Pos = [px(x), py(stack.length ? stack.at(-1)!.size : size)];
    x++;
    pending.push(lines([[prev, [px(x), py(size)]]], { color: INK, width: 1.5 }));
  };

  for (const e of log) {
    if (e.kind === "round") {
      if (roundNo >= 0) flush(`grid ${gridNo + 1}: round ${roundNo + 1} over, nothing within ${limit}`, HOLD);
      roundNo++;
      limit = e.limit;
      len = Math.max(1, roundLens[roundNo]!);
      perFrame = Math.ceil(len / ROUND_FRAMES);
      x = 0;
      pushes = 1;
      stack = [{ robots: start, order: e.order, marks: new Map(), size: 1, h: pairBound, dir: -1 }];
      ghost = [];
      what = `root: stack size 1 + h ${pairBound}`;
      pending = [...plotFrame(limit)];
      flush(`grid ${gridNo + 1}: round ${roundNo + 1}, limit ${limit}`, HOLD);
      continue;
    }
    const top = stack.at(-1)!;
    ghost = [];
    if (e.kind === "pop") {
      const done = stack.pop()!;
      stack.at(-1)?.marks.set(done.dir, "done");
      plotTo(done.size - 1);
      what = `${DIR_NAMES[done.dir]} fully explored, back to stack size ${done.size - 1}`;
    } else {
      const name = DIR_NAMES[e.dir]!;
      top.marks.set(e.dir, e.result);
      if (e.result === "repeat") {
        ghost = [robotDots(e.robots, GREY, 4)];
        plotTo(top.size);
        pending.push(points([[px(x), py(e.size)]], { color: GREY, size: 2 }));
        what = `seen ${name}: that state is already on record at this size or less`;
      } else if (e.result === "prune") {
        ghost = [robotDots(e.robots, RED, 4), ...pairLine(e.robots, RED)];
        plotTo(top.size);
        pending.push(points([[px(x), py(e.size + e.h!)]], { color: RED, size: 3 }));
        what = `pruned ${name}: ${e.size} + ${e.h} = ${e.size + e.h!} > ${limit} (red line: pair setting h)`;
      } else {
        pushes++;
        stack.push({ robots: e.robots, order: e.order!, marks: new Map(), size: e.size, h: e.h!, dir: e.dir });
        plotTo(e.size);
        what = `${name}: ${e.size} + ${e.h} = ${e.size + e.h!} ≤ ${limit}, pushed`;
        if (e.result === "goal") {
          what = `${name}: all robots safe after ${e.size - 1} moves`;
          flush(`grid ${gridNo + 1}: all safe after ${e.size - 1} moves (round ${roundNo + 1}, limit ${limit})`, 4 * HOLD);
          continue;
        }
      }
    }
    if (++sinceFrame >= perFrame) flush(`grid ${gridNo + 1}: round ${roundNo + 1}, limit ${limit}, ${pushes} pushed`);
  }
}

// ---------- visualization ----------
//
// Per grid, everything for the pair that sets the starting bound (robots A & B):
// (1) the single-robot distance map and the naive bound,
// (2) the backward BFS that builds the pair table, drawn as a matrix: x = A's cell,
//     y = B's cell, both sorted by their distance to S, colour = moves until both are safe,
// (3) where in the matrix sharing commands costs extra (pair distance > max of the singles),
// (4) the solution replayed: robots on the grid, the (A, B) state walking through the matrix.
//
// Layout is in fixed world units, each grid scaled to fit, so the camera stays put
// across grids of very different sizes.

type Round = { limit: number; states: number };

/** Day 5's heat ramp, yellow -> orange -> red -> magenta -> purple, light to dark. */
const RAMP = ["#feed8c", "#fec766", "#fe9d41", "#f86f3c", "#e54151", "#bf2374", "#812794"];
const BINS = 16;
const HOLD = 12;
const BG = "#0d1117"; // the player's background, used to wipe the previous grid's layers
const INK = "#e6edf3";
const DARK_INK = "#0b0b0b";
const MUTED = "#8b949e";
const WALL = "#3d444d";
const NO_EXTRA = "#30363d";
const PROBE = "#3fb950";
const ANCHOR = "#58a6ff";
// layout, world units
const GW = 80, GH = 30;  // box the grid is scaled into
const MX = GW + 4, MS = 36; // matrix x and side
const MAX_BLOCKS = 160;  // larger pair tables are downsampled to this many blocks per side
const BFS_FRAMES = 60;   // BFS animation length, at most
const MAX_MOVE_FRAMES = 200; // replay length, at most
const TS = 1.3, LH = 1.9; // text size and line pitch

/** Point at t in [0, 1] along RAMP, interpolated in RGB between neighbouring steps. */
function ramp(t: number): string {
  const pos = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(pos));
  const f = pos - i;
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [a, b] = [rgb(RAMP[i]!), rgb(RAMP[i + 1]!)];
  return "#" + a.map((c, k) => Math.round(c + (b[k]! - c) * f).toString(16).padStart(2, "0")).join("");
}

/** Index of the pair with the largest joint distance, i.e. the one setting the bound. */
function bindingPair(robots: Pos[], pairs: PairTable[], g: Grid): number {
  let best = 0, bestD = -1;
  pairs.forEach((p, k) => {
    const d = p.dists.get(g.pairID(robots[p.i]!, robots[p.j]!)) ?? Infinity;
    if (d > bestD) [best, bestD] = [k, d];
  });
  return best;
}

/** Group rects by colour, one shape per colour. */
function byColor(items: [Rect, string][]): Shape[] {
  const groups = new Map<string, Rect[]>();
  for (const [r, c] of items) {
    const list = groups.get(c) ?? [];
    list.push(r);
    groups.set(c, list);
  }
  return [...groups].map(([c, rs]) => rects(rs, c));
}
type Rect = [number, number, number, number];

/** Rects for a w×h raster where `color` gives each cell's colour, runs of one colour along a row merged. */
function runs(
  w: number,
  h: number,
  color: (x: number, y: number) => string | undefined,
  rect: (x: number, y: number, len: number) => Rect,
): Shape[] {
  const items: [Rect, string][] = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const c = color(x, y);
      let end = x + 1;
      while (c && end < w && color(end, y) === c) end++;
      if (c) items.push([rect(x, y, end - x), c]);
      x = end;
    }
  }
  return byColor(items);
}

function drawGrid(
  viz: Viz,
  gridNo: number,
  g: Grid,
  distances: number[],
  safes: Pos[],
  pairs: PairTable[],
  route: Pos[][],
  rounds: Round[],
) {
  const start = route[0]!;
  const steps = route.length - 1;
  const naive = Math.max(...start.map((r) => distances[g.id(r)]!));
  const pairBound = minPairSteps(start, pairs, g);
  const p0 = pairs[bindingPair(start, pairs, g)]!;
  const [A, B] = [p0.i, p0.j];

  // ---- grid placement
  const cs = Math.min(GW / g.width, GH / g.height);
  const cellRect = (c: Pos, inset = 0): Rect => [c[0] * cs + inset, c[1] * cs + inset, cs - 2 * inset, cs - 2 * inset];
  const center = (c: Pos): Pos => [(c[0] + 0.5) * cs, (c[1] + 0.5) * cs];
  const open: Pos[] = [];
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (g.get(x, y) !== "#") open.push([x, y]);

  // ---- matrix: A's cells on x, B's on y, sorted by own distance to S
  const keys: number[] = [], depth: number[] = [];
  const aIds = new Set<number>(), bIds = new Set<number>();
  for (const [k, d] of p0.dists) {
    keys.push(k);
    depth.push(d);
    const [a, b] = g.unPair(k);
    aIds.add(g.id(a));
    bIds.add(g.id(b));
  }
  const ranks = (ids: Set<number>) =>
    new Map([...ids].sort((u, v) => distances[u]! - distances[v]! || u - v).map((id, r) => [id, r] as const));
  const [rankA, rankB] = [ranks(aIds), ranks(bIds)];
  const [bx, by] = [Math.min(aIds.size, MAX_BLOCKS), Math.min(bIds.size, MAX_BLOCKS)];
  const unit = MS / Math.max(bx, by);
  const blockX = (p: Pos) => Math.floor((rankA.get(g.id(p))! * bx) / aIds.size);
  const blockY = (p: Pos) => Math.floor((rankB.get(g.id(p))! * by) / bIds.size);
  const maxDepth = depth.at(-1)!; // BFS order: depths never decrease
  // per block: first depth reached, and the most extra any state in it needs
  const bDepth = new Array<number>(bx * by).fill(Infinity);
  const bExtra = new Array<number>(bx * by).fill(-1);
  keys.forEach((k, n) => {
    const [a, b] = g.unPair(k);
    const blk = blockY(b) * bx + blockX(a);
    const d = depth[n]!;
    if (d < bDepth[blk]!) bDepth[blk] = d;
    const extra = d - Math.max(distances[g.id(a)]!, distances[g.id(b)]!);
    if (extra > bExtra[blk]!) bExtra[blk] = extra;
  });
  const maxExtra = Math.max(1, ...bExtra);
  const scaleMax = Math.max(maxDepth, ...open.map((c) => distances[g.id(c)]!).filter((d) => d < Infinity));
  const heatColor = (v: number) => ramp((Math.min(BINS - 1, Math.floor((v / scaleMax) * BINS)) + 0.5) / BINS);

  /** matrix blocks where `color` returns a colour */
  const matrix = (color: (blk: number) => string | undefined): Shape[] =>
    runs(bx, by, (x, y) => color(y * bx + x), (x, y, w): Rect => [MX + x * unit, y * unit, w * unit, unit]);
  /** grid cells where `color` returns a colour */
  const gridHeat = (color: (c: Pos) => string | undefined): Shape[] =>
    runs(g.width, g.height, (x, y) => (g.get(x, y) === "#" ? undefined : color([x, y])), (x, y, w): Rect => [x * cs, y * cs, w * cs, cs]);
  const matrixPoint = (robots: Pos[]): Pos => [MX + (blockX(robots[A]!) + 0.5) * unit, (blockY(robots[B]!) + 0.5) * unit];
  const crosshair = (robots: Pos[]): Shape[] => {
    const [x, y] = matrixPoint(robots);
    return [
      lines([[[MX, y], [x, y]], [[x, 0], [x, y]]], { color: "#e6edf388", width: 1 }),
      points([[x, y]], { color: INK, size: 5 }),
    ];
  };

  // ---- shapes
  const t = (s: string, x: number, y: number, color = INK, size = TS) => text(s, [x, y], { color, size, world: true });
  const wallRuns: Rect[] = [];
  for (let y = 0; y < g.height; y++) {
    let x = 0;
    while (x < g.width) {
      if (g.get(x, y) !== "#") { x++; continue; }
      let end = x;
      while (end < g.width && g.get(end, y) === "#") end++;
      wallRuns.push([x * cs, y * cs, (end - x) * cs, cs]);
      x = end;
    }
  }
  const safeOutlines = safes.map((s) => {
    const [x, y, w] = cellRect(s, cs * 0.06);
    return path([[x, y], [x + w, y], [x + w, y + w], [x, y + w]], { color: INK, width: 2, closed: true });
  });
  const panelY = GH + 3;
  const panel = (lines: [string, string?][]): Shape[] => lines.map(([s, c], k) => t(s, 0, panelY + k * LH, c ?? INK));
  const legend = (): Shape[] => {
    const y = MS + 1.5, w = MS / 48;
    return [
      ...Array.from({ length: 48 }, (_, i) => rects([[MX + i * w, y, w + 0.02, 1]], ramp(i / 47))),
      t("0", MX, y + 1.4, MUTED, 1.1),
      t(`${scaleMax} moves`, MX + MS - 0.62 * `${scaleMax} moves`.length, y + 1.4, MUTED, 1.1),
    ];
  };
  const matrixLabels = (title: string): Shape[] => [
    t(title, MX, -2.2, INK, 1.1),
    t(`→ robot ${A + 1}'s cell (green), by its distance to S`, MX, MS + 4.6, PROBE, 1.1),
    t(`↓ robot ${B + 1}'s cell (blue), by its distance to S`, MX, MS + 6.4, ANCHOR, 1.1),
  ];
  const robotShapes = (robots: Pos[], bind?: PairTable): Shape[] => {
    const others = robots.filter((_, k) => k !== A && k !== B);
    const shapes: Shape[] = [];
    if (bind) shapes.push(lines([[center(robots[bind.i]!), center(robots[bind.j]!)]], { color: INK, width: 1.5 }));
    shapes.push(
      points(others.map(center), { color: INK, size: 5 }),
      points([center(robots[B]!)], { color: ANCHOR, size: 7 }),
      points([center(robots[A]!)], { color: PROBE, size: 7 }),
    );
    return shapes;
  };
  const header = t(`grid ${gridNo + 1} · ${start.length} robots, ${pairs.length} pairs`, 0, -2.4, INK, 1.6);
  // bounds only see a text's anchor; this keeps the camera the same for every grid
  const box: Rect = [-1, -5, MX + MS + 2, GH + 3 + 7 * LH + 5];
  const frameBox = rects([box], "#00000000");

  viz.sync();
  viz.add([rects([box], BG), rects(wallRuns, WALL), ...safeOutlines, header]);
  const show = (shapes: Shape[], label: string, n = HOLD) => {
    for (let f = 0; f < n; f++) viz.frame(() => [...shapes, frameBox], label);
  };
  const singleHeat = () => gridHeat((c) => (distances[g.id(c)]! < Infinity ? heatColor(distances[g.id(c)]!) : undefined));

  // 1. single-robot distances, the naive bound
  show(
    [...singleHeat(), ...robotShapes(start), ...panel([
      ["colour: moves one robot needs on its own"],
      [`naive bound (max single): ${naive}`],
    ])],
    `grid ${gridNo + 1}: single-robot distance to S; naive bound = ${naive}`,
    2 * HOLD,
  );
  show(
    [...singleHeat(), ...robotShapes(start), ...panel([
      ["colour: moves one robot needs on its own"],
      [`naive bound (max single): ${naive}`, MUTED],
      [`worst pair: robots ${A + 1} & ${B + 1}, ${pairBound} moves together`],
      ["building their table: backward BFS from both S at once"],
    ])],
    `grid ${gridNo + 1}: robots ${A + 1} & ${B + 1} set the bound; their table comes from a BFS backwards from (S, S)`,
    2 * HOLD,
  );

  // 2. the backward BFS, layer by layer
  viz.add(matrixLabels(`pair table, robots ${A + 1} & ${B + 1}: moves until both are safe`));
  viz.add(legend());
  const stride = Math.max(1, Math.ceil(maxDepth / BFS_FRAMES));
  let prev = -1, n = 0, reached = false;
  for (let D: number = 0; ; D = Math.min(D + stride, maxDepth)) {
    viz.add(matrix((blk) => (bDepth[blk]! > prev && bDepth[blk]! <= D ? heatColor(bDepth[blk]!) : undefined)));
    const frontA = new Set<number>(), frontB = new Set<number>();
    const from = n;
    while (n < keys.length && depth[n]! <= D) n++;
    for (let m = from; m < n; m++) {
      const [a, b] = g.unPair(keys[m]!);
      frontA.add(g.id(a));
      frontB.add(g.id(b));
    }
    const tint = (ids: Set<number>, c: string, inset: number) =>
      rects([...ids].map((id) => cellRect(g.unID(id), inset)), c);
    const justReached: boolean = !reached && D >= pairBound;
    reached ||= justReached;
    show(
      [tint(frontA, "#3fb950aa", 0), tint(frontB, "#58a6ffaa", cs * 0.2), ...robotShapes(start),
        ...(reached ? crosshair(start) : []),
        ...panel([
          [`BFS depth ${D} / ${maxDepth}: ${n} of ${keys.length} states`],
          ["green / blue cells: where robot " + `${A + 1} / ${B + 1} can be in this layer`, MUTED],
          ["each state is one (green cell, blue cell) pair: one matrix entry", MUTED],
          ...(reached ? [[`start state reached at depth ${pairBound}: that's the bound`] as [string]] : []),
        ])],
      justReached
        ? `grid ${gridNo + 1}: the robots' start state is reached at depth ${pairBound}, the starting limit`
        : `grid ${gridNo + 1}: backward BFS from both S, depth ${D}`,
      justReached ? 3 * HOLD : 1,
    );
    prev = D;
    if (D === maxDepth) break;
  }

  // 3. where sharing commands costs extra
  const wipeMatrix = rects([[MX - 0.1, -0.1, MS + 0.2, MS + 0.2]], BG);
  viz.add([wipeMatrix, ...matrix((blk) => (bExtra[blk]! < 0 ? undefined : bExtra[blk] === 0 ? NO_EXTRA : ramp(bExtra[blk]! / maxExtra)))]);
  show(
    [...robotShapes(start), ...crosshair(start), ...panel([
      ["matrix: extra moves vs the worse single robot"],
      ["grey: none, the pair is as fast as its slower robot", MUTED],
      [`coloured: 1 to ${maxExtra} extra (legend stretched to that), same commands for both`, MUTED],
      [`start: ${pairBound} together vs ${Math.max(distances[g.id(start[A]!)]!, distances[g.id(start[B]!)]!)} for the slower alone`],
    ])],
    `grid ${gridNo + 1}: where in the table sharing commands costs extra moves`,
    4 * HOLD,
  );
  viz.add([wipeMatrix, ...matrix((blk) => (bDepth[blk]! < Infinity ? heatColor(bDepth[blk]!) : undefined))]);

  // 4. replay: robots on the grid, the state walking through the matrix
  const slice = (robots: Pos[], c: Pos) => p0.dists.get(g.pairID(c, robots[B]!)) ?? Infinity;
  const statePath: Pos[] = [];
  // long routes: draw every moveStride-th move only, to keep the frame data small
  const moveStride = Math.ceil(steps / MAX_MOVE_FRAMES);
  for (let s = 0; s <= steps; s++) {
    const robots = route[s]!;
    statePath.push(matrixPoint(robots));
    if (s % moveStride !== 0 && s !== steps) continue;
    const bind = pairs[bindingPair(robots, pairs, g)]!;
    const h = minPairSteps(robots, pairs, g);
    const hPair = p0.dists.get(g.pairID(robots[A]!, robots[B]!))!;
    const done = s === steps;
    const sliceHeat = gridHeat((c) => {
      const v = slice(robots, c);
      return v < Infinity ? heatColor(v) : undefined;
    });
    show(
      [...sliceHeat,
        ...robots.map((_, k) => path(route.slice(0, s + 1).map((rs) => center(rs[k]!)), { color: "#e6edf366", width: 2 })),
        ...robotShapes(robots, bind),
        path(statePath, { color: INK, width: 1.5 }), ...crosshair(robots),
        ...panel([
          [`move ${s} / ${steps}`],
          [`grid colour: robot ${A + 1} moved to the cell, robot ${B + 1} stays (one matrix row)`, MUTED],
          [`robots ${A + 1} & ${B + 1}: ${hPair} moves left (matrix point)`],
          [`bound now: ${h}, from robots ${bind.i + 1} & ${bind.j + 1} (white line)`],
          [`g + h = ${s} + ${h} = ${s + h}`, s + h < steps ? MUTED : INK],
          [`IDA* limits tried: ${rounds.map((r) => r.limit).join(", ")}`, MUTED],
        ])],
      done
        ? `grid ${gridNo + 1}: all safe after ${steps} moves (start bound ${pairBound}, ${rounds.length} IDA* rounds)`
        : `grid ${gridNo + 1}: move ${s}/${steps}`,
      done ? 3 * HOLD : s === 0 ? HOLD : moveStride > 1 ? 1 : 2,
    );
  }
}
