// Day 12
import { add, inbds, keyP, unkey, DIRS4, type Pos } from "@/lib/grid";
import { MinHeap } from "@/lib/heap";
import { blocks } from "@/lib/input";
import { lines, noopViz, path, points, rects, text, type Shape, type Viz } from "@/viz";

type Room = {
  label: string;
  recursive: string[];
  mundane: string[];
  dist: number[][];
};
const N = 0,
  E = 1,
  S = 2,
  W = 3;
type Side = typeof N | typeof E | typeof S | typeof W;

//
function checkRecursiveExits(
  name: string,
  rooms: Map<string, Room>,
): number[][] {
  const g = expand(name, rooms, 1);
  const n = g.length;
  const open = (x: number, y: number) => g[y]?.[x] === ".";

  // openings per side, N E S W
  const idx = [...Array(n).keys()];
  const sides: Pos[][] = [
    idx.map((i): Pos => [i, 0]),
    idx.map((i): Pos => [n - 1, i]),
    idx.map((i): Pos => [i, n - 1]),
    idx.map((i): Pos => [0, i]),
  ].map((s) => s.filter(([x, y]) => open(x, y)));

  const region = new Int32Array(n * n).fill(-1);
  let nextId = 0;
  for (const side of sides) {
    for (const start of side) {
      if (region[start[1] * n + start[0]] !== -1) continue;
      const id = nextId++;
      region[start[1] * n + start[0]] = id;
      const queue = [start];
      for (let i = 0; i < queue.length; i++) {
        for (const d of DIRS4) {
          const [x, y] = add(queue[i]!, d);
          if (!open(x, y) || region[y * n + x] !== -1) continue;
          region[y * n + x] = id;
          queue.push([x, y]);
        }
      }
    }
  }
  //helper
  const regionOf = ([x, y]: Pos) => region[y * n + x]!;
  //for each region, count openings per side, starting at 0
  const perSide = Array.from({ length: nextId }, () => [0, 0, 0, 0]);
  sides.forEach((side, s) => side.forEach(p => perSide[regionOf(p)]![s]!++));
  //middle check helper
  const mid = n >> 1;
  const isCenter = ([x, y]: Pos) => x === mid || y === mid;
  sides.forEach(side => side.forEach(p => {
    const reachesSomething = perSide[regionOf(p)]!.reduce((s, c) => s + c, 0) > 1;
    if (reachesSomething && !isCenter(p)) throw new Error(`${name}: non-center opening ${p} connects`);
  }));

  return sides.map((side, a) => //starting at a
      [N, E, S, W].map(b =>  //going to b
        side.filter(p => perSide[regionOf(p)]![b]! - (a === b ? 1 : 0) > 0).length)); //count openings
}

//make side-to-side distance from mundane input; onVisit (viz only) sees every dequeued cell
export function makeDist(s: string[], onVisit?: (start: number, p: Pos, d: number) => void): number[][] {
  const mid = s.length >> 1;
  const openings: Pos[] = [
    [mid, 0],               //N
    [s.length - 1, mid],    //E
    [mid, s.length - 1],    //S
    [0, mid],               //W
  ];
  const bfs = (start: number): number[] => {
    let dists = new Map([[keyP(openings[start]!), 0]]);
    let queue = [openings[start]!];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i]!;
      const d = dists.get(keyP(node))!;
      onVisit?.(start, node, d);
      let neighbors = DIRS4.map((d) => add(d, node))
        .filter((k) => inbds(k, s) && s[k[1]]![k[0]] === ".")
        .filter((l) => !dists.has(keyP(l)));
      for (const n of neighbors) {
        dists.set(keyP(n), d + 1);
        queue.push(n);
      }
    }
    return openings.map((m: Pos): number =>
      dists.has(keyP(m)) ? dists.get(keyP(m))! : Infinity,
    );
  };
  return [N,E,S,W].map(bfs);
}

//expands a Room, not really usable beyond 2 recursions of example.
function expand(
  name: string,
  rooms: Map<string, Room>,
  recursion: number,
): string[] {
  const start = rooms.get(name)!;
  if (recursion === 0) return start.mundane;
  return start.recursive.flatMap((row) => {
    const tiles = [...row].map((ch) => expand(ch, rooms, recursion - 1));
    const n = tiles[0]!.length;
    const band: string[] = [];
    for (let r = 0; r < n; r++) {
      band.push(tiles.map((t) => t[r]!).join(""));
    }
    return band;
  });
}


const START = "T";

function parse(input: string):  Map<string, Room>{
  const bs = blocks(input);
  const rooms = new Map<string, Room>();
  for (let i = 0; i < bs.length; i += 3) {
    const label = bs[i]![0]!.match(/^Room "(.+)":$/)?.[1]!;
    const recursive = bs[i + 1]!;
    const mundane = bs[i + 2]!;
    rooms.set(label, { label, recursive, mundane, dist: makeDist(mundane) });
  }
  return rooms;
}

//make path distances to the other sides of the recursive representation of the room
//onSettle (viz only) sees every node when Dijkstra settles it, node id = (row * len + col) * 4 + side
function compose(
  r: Room,
  childDist: Map<string, number[][]>,
  onSettle?: (start: number, node: number, d: number) => void,
): number[][] {
  const len = r.recursive.length;
  const mid = len >> 1;
  const openings: Pos[] = [
    [mid, 0],
    [len - 1, mid],
    [mid, len - 1],
    [0, mid],
  ];
  //helpers to move between flat index and row/column/side
  const id = (row: number, col: number, side: Side) => (row * len + col) * 4 + side;
  const side = (id: number) => id % 4;
  const cell = (id: number) => id >> 2;
  const row = (id: number) => Math.floor(cell(id) / len)
  const col = (id: number) => cell(id) % len;

  return openings.map((o, start) => { //Dijkstra, more or less
    const dist = new Array<number>(4 * len * len).fill(Infinity);
    const frontier = new MinHeap<number>();
    const i = id(o[1], o[0], start as Side);
    dist[i] = 0;
    frontier.push(i, 0);
    while (frontier.size > 0) {
      const [curr, d] = frontier.pop()!;
      if (d > dist[curr]!) continue;
      onSettle?.(start, curr, d);
      for (let s = 0; s < 4; s++) { //distance to another side of the room
        if (s === side(curr)) continue;
        const n = id(row(curr), col(curr), s as Side);
        const ch = r.recursive[row(curr)]![col(curr)]!;
        const newD = childDist.get(ch)![side(curr)]![s];
        if (newD !== undefined && newD !== Infinity && d + newD < dist[n]!) {
            frontier.push(n, d + newD!);
            dist[n] = d + newD!;
        }
      }
      //distance through the door
      const next = add([col(curr), row(curr)], DIRS4[side(curr)]!);
      const nextID = id(next[1], next[0], (side(curr) + 2) % 4 as Side);
      if (inbds(next, r.recursive) && d + 1 < dist[nextID]!) {
        frontier.push(nextID, d + 1);
        dist[nextID] = d + 1;
      }
    }
    return openings.map((p, s) => dist[id(p[1], p[0], s as Side)]!); // a 4-length array, distances from side
  });
}

export function part1(input: string, viz: Viz = noopViz, depth?: number) {
  const rooms = parse(input);
  const recursion = (depth ? depth: 8);
  let currentDists = new Map([...rooms].map(([key,room]) => [key, room.dist]));
  const levels = [currentDists];
  for (let i = 0; i <= recursion; i++){
    let newDists = new Map([...rooms].map(([key,room]) => [key, compose(room, currentDists)]));
    currentDists = newDists;
    if (viz.enabled) levels.push(currentDists);
  }
  if (viz.enabled) drawPart1(viz, rooms, levels);
  return currentDists.get(START)![W]![E];
}

export function part2(input: string, viz: Viz = noopViz) {
  return undefined;
}

// ---------------------------------------------------------------- visualization
//
// Every room's 4x4 door-to-door matrix is drawn as a glyph: a square with a line between
// each pair of connected door centres, coloured by distance (no line = unreachable).
// Left: all rooms as a wall. Right: a detail panel for START, showing how its matrix is made.

type Seg = [Pos, Pos];
type Dists = Map<string, number[][]>;

const SIDE_NAMES = ["N", "E", "S", "W"];
/** the six unordered door pairs; the matrices are symmetric */
const PAIRS: [Side, Side][] = [[N, E], [E, S], [S, W], [W, N], [N, S], [E, W]];
/** Day 5's heat ramp, yellow -> orange -> red -> magenta -> purple, light to dark. */
const RAMP = ["#feed8c", "#fec766", "#fe9d41", "#f86f3c", "#e54151", "#bf2374", "#812794"];
const BINS = 16;          // colours are snapped to this many steps, so lines group into few shapes
const HOLD = 12;          // frames to linger on a finished step
const SETTLE_FRAMES = 120; // Dijkstra animation length per start door, at most
const BG = "#0d1117";     // the player's background, used to wipe earlier layers
const INK = "#e6edf3";
const MUTED = "#8b949e";
const WALL = "#3d444d";
const DIM = "#30363d";
const TS = 2;             // text size, world units
const LEVEL_TS = 6;       // the recursion level label on top
const FAST_EVERY = 5;     // from level 2 on, record only every Nth frame of START's Dijkstra

/** Point at t in [0, 1] along RAMP, snapped to BINS steps. */
function ramp(t: number): string {
  t = Math.round(Math.min(1, Math.max(0, t)) * BINS) / BINS;
  const pos = t * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(pos));
  const f = pos - i;
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [a, b] = [rgb(RAMP[i]!), rgb(RAMP[i + 1]!)];
  return "#" + a.map((c, k) => Math.round(c + (b[k]! - c) * f).toString(16).padStart(2, "0")).join("");
}

const textW = (s: string, size: number) => s.length * 0.6 * size;
const fmt = (v: number) => (v === Infinity ? "∞" : v < 1e6 ? String(v) : v.toExponential(2).replace("e+", "e"));

/** Centre of a door of the square at (x, y) with side s. */
function door(x: number, y: number, s: number, side: number): Pos {
  return [
    [x + s / 2, y],
    [x + s, y + s / 2],
    [x + s / 2, y + s],
    [x, y + s / 2],
  ][side] as Pos;
}

/** Collects segments by colour, so a whole mosaic becomes a handful of shapes. */
class Ink {
  private groups = new Map<string, Seg[]>();
  seg(color: string, s: Seg) {
    const list = this.groups.get(color) ?? [];
    list.push(s);
    this.groups.set(color, list);
  }
  /** a room's glyph: one line per connected door pair */
  glyph(x: number, y: number, s: number, m: number[][], color: (v: number) => string) {
    for (const [a, b] of PAIRS) {
      const v = m[a]![b]!;
      if (v !== Infinity) this.seg(color(v), [door(x, y, s, a), door(x, y, s, b)]);
    }
  }
  shapes(width: number): Shape[] {
    return [...this.groups].map(([c, segs]) => lines(segs, { color: c, width }));
  }
}

/** Per level: distance -> colour, scaled to that level's shortest and longest finite door-to-door distance. */
function levelColors(levels: Dists[]): ((v: number) => string)[] {
  return levels.map((lv) => {
    let lo = Infinity, hi = -Infinity;
    for (const m of lv.values()) for (const [a, b] of PAIRS) {
      const v = m[a]![b]!;
      if (v === Infinity) continue;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return (v: number) => ramp(hi > lo ? (v - lo) / (hi - lo) : 0.5);
  });
}

function drawPart1(viz: Viz, rooms: Map<string, Room>, levels: Dists[]) {
  const labels = [...rooms.keys()];
  const top = rooms.get(START)!;
  const n = top.mundane.length;
  const len = top.recursive.length;
  const colorAt = levelColors(levels);

  // ---- layout: the recursion level on top, the wall of rooms on the left, the detail panel on the right
  const cols = Math.ceil(Math.sqrt(labels.length));
  const wallRows = Math.ceil(labels.length / cols);
  const P = n + 4; // slot pitch: label above, gap below
  const TOP = LEVEL_TS + 2; // band for the level label
  const slot = (i: number): Pos => [(i % cols) * P, Math.floor(i / cols) * P + 3 + TOP];
  const DX = cols * P + 4, DY = 3 + TOP, D = wallRows * P - 4; // detail panel
  const C = D / len; // mosaic cell size
  const INFO_Y = DY + D + 1.5;

  const wipe = (x: number, y: number, w: number, h: number) => rects([[x, y, w, h]], BG);
  const wipePanel = () => viz.add([wipe(DX - 1, TOP, D + 2, D + 4), wipe(DX - 1, INFO_Y - 0.5, D + 2, 3 * TS)]);
  const title = (s: string) => text(s, [DX, TOP + 0.2], { color: INK, size: TS, world: true });
  const info = (s: string, line = 0, color = MUTED) => text(s, [DX, INFO_Y + line * TS * 1.3], { color, size: TS * 0.9, world: true });
  const levelLabel = (lv: number) =>
    viz.add([wipe(0, 0, DX + D, TOP), text(`recursion level ${lv}`, [0, 0.5], { color: INK, size: LEVEL_TS, world: true })]);
  const hold = (label: string, k = HOLD, shapes: Shape[] = []) => {
    for (let i = 0; i < k; i++) viz.frame(shapes, label);
  };
  const outline = (x: number, y: number, s: number, color = DIM) =>
    path([[x, y], [x + s, y], [x + s, y + s], [x, y + s]], { color, width: 1, closed: true });

  /** a wall slot showing room i's glyph at level lv */
  const wallGlyph = (i: number, lv: number): Shape[] => {
    const [x, y] = slot(i);
    const ink = new Ink();
    ink.glyph(x, y, n, levels[lv]!.get(labels[i]!)!, colorAt[lv]!);
    return [wipe(x - 0.5, y - 0.5, n + 1, n + 1), outline(x, y, n), ...ink.shapes(2)];
  };
  /** replace the wall's rooms one by one with their level-lv glyphs */
  const replaceWall = (lv: number, verb: string) => {
    for (let i = 0; i < labels.length; i++) {
      viz.add(wallGlyph(i, lv));
      viz.frame([], `level ${lv} · room ${labels[i]} ${verb}`);
    }
    hold(`level ${lv} done`, 2 * HOLD);
  };

  /** START's glyph filling the panel, with each distance written on its line */
  const bigGlyph = (lv: number): Shape[] => {
    const m = levels[lv]!.get(START)!;
    const s = D * 0.7, x = DX + D * 0.15, y = DY + D * 0.15;
    const ink = new Ink();
    ink.glyph(x, y, s, m, colorAt[lv]!);
    const shapes: Shape[] = [outline(x, y, s), ...ink.shapes(8)];
    // labels at the chords' midpoints; the two crossing lines get theirs off-centre so they don't collide
    const at: Record<string, [number, number]> = { "0,1": [0.75, 0.25], "1,2": [0.75, 0.75], "2,3": [0.25, 0.75], "3,0": [0.25, 0.25], "0,2": [0.5, 0.38], "1,3": [0.62, 0.5] };
    for (const [a, b] of PAIRS) {
      const v = m[a]![b]!;
      if (v === Infinity) continue;
      const [fx, fy] = at[`${a},${b}`]!;
      const t = fmt(v), size = TS * 1.2, w = textW(t, size);
      const [cx, cy] = [x + fx * s, y + fy * s];
      shapes.push(wipe(cx - w / 2 - 0.4, cy - size / 2 - 0.3, w + 0.8, size + 0.6));
      shapes.push(text(t, [cx - w / 2, cy - size / 2], { color: INK, size, world: true }));
    }
    for (let side = 0; side < 4; side++) {
      const [px, py] = door(x - 2, y - 2, s + 4, side);
      shapes.push(text(SIDE_NAMES[side]!, [px - TS / 2, py - TS / 2], { color: MUTED, size: TS, world: true }));
    }
    return shapes;
  };

  // ================= level 0: every mundane maze boils down to a glyph
  levelLabel(0);
  viz.add(labels.flatMap((label, i) => {
    const [x, y] = slot(i);
    return [text(label, [x, y - 2.6], { color: label === START ? INK : MUTED, size: TS, world: true }), walls(rooms.get(label)!.mundane, x, y)];
  }));
  hold(`${labels.length} rooms, ${n}×${n} mazes`);

  // START's maze in the panel, BFS from each door
  const visits: [number, Pos, number][] = [];
  makeDist(top.mundane, (start, p, d) => visits.push([start, p, d]));
  const mazeWalls = () => {
    const rs: [number, number, number, number][] = [];
    top.mundane.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && rs.push([DX + x * (D / n), DY + y * (D / n), D / n, D / n])));
    return rects(rs, WALL);
  };
  const mazeCell = ([x, y]: Pos): [number, number, number, number] => [DX + x * (D / n) + 0.15, DY + y * (D / n) + 0.15, D / n - 0.3, D / n - 0.3];
  for (let start = 0; start < 4; start++) {
    const mine = visits.filter((v) => v[0] === start);
    const maxD = Math.max(1, ...mine.map((v) => v[2]));
    wipePanel();
    viz.add([title(`room ${START}: BFS from the ${SIDE_NAMES[start]} door`), mazeWalls()]);
    for (let d = 0; d <= maxD; d++) {
      const layer = mine.filter((v) => v[2] === d).map((v) => mazeCell(v[1]));
      viz.add(rects(layer, ramp(d / maxD)));
      viz.frame([], `level 0 · ${START} · BFS from ${SIDE_NAMES[start]} · d=${d}`);
    }
    const row = top.dist[start]!;
    viz.add(info(`${SIDE_NAMES[start]} → ` + [0, 1, 2, 3].filter((b) => b !== start).map((b) => `${SIDE_NAMES[b]} ${fmt(row[b]!)}`).join("   "), 0, INK));
    hold(`level 0 · ${START} · BFS from ${SIDE_NAMES[start]} done`);
  }
  wipePanel();
  viz.add([title(`room ${START} as a glyph`), ...bigGlyph(0)]);
  hold(`level 0 · ${START}'s distances as a glyph`, 2 * HOLD);
  replaceWall(0, "→ glyph");

  // ================= level 1 and up: START's layout as a mosaic of the previous level's glyphs
  const mx = (col: number) => DX + col * C, my = (row: number) => DY + row * C;
  /** a room's layout with each cell drawn as that room's glyph from `prev`, cells `cs` wide from (x, y) */
  const roomMosaic = (room: Room, x: number, y: number, cs: number, prev: Dists, color: (v: number) => string, width: number): Shape[] => {
    const ink = new Ink();
    room.recursive.forEach((row, r) => [...row].forEach((ch, c) => ink.glyph(x + c * cs, y + r * cs, cs, prev.get(ch)!, color)));
    return ink.shapes(width);
  };
  const mosaic = (prev: Dists, color: (v: number) => string, width: number) => roomMosaic(top, DX, DY, C, prev, color, width);
  /** every wall slot shows its room's layout as a mosaic of the previous level's glyphs */
  const wallMosaics = (lv: number) =>
    viz.add(labels.flatMap((label, i) => {
      const [x, y] = slot(i);
      return [wipe(x - 0.5, y - 0.5, n + 1, n + 1), ...roomMosaic(rooms.get(label)!, x, y, n / len, levels[lv - 1]!, colorAt[lv - 1]!, 1)];
    }));
  const mid = len >> 1;
  const outer: Pos[] = [[mid, 0], [len - 1, mid], [mid, len - 1], [0, mid]]; // [col, row], N E S W
  const nodeId = (row: number, col: number, side: number) => (row * len + col) * 4 + side;
  const nodePos = (id: number): Pos => door(mx((id >> 2) % len), my(Math.floor((id >> 2) / len)), C, id % 4);

  /** Dijkstra from each outer door over the mosaic; only every `every`-th animation frame is recorded */
  const dijkstra = (lv: number, every: number) => {
    const prev = levels[lv - 1]!;
    const settles: [number, number, number][] = [];
    compose(top, prev, (start, node, d) => settles.push([start, node, d]));
    for (let start = 0; start < 4; start++) {
      const mine = settles.filter((e) => e[0] === start);
      const maxD = Math.max(1, ...mine.map((e) => e[2]));
      const settled = new Float64Array(4 * len * len).fill(Infinity);
      const parent = new Int32Array(4 * len * len).fill(-1);
      wipePanel();
      viz.add([title(`room ${START}: Dijkstra from the ${SIDE_NAMES[start]} door`), ...mosaic(prev, () => DIM, 1)]);
      const batch = Math.max(1, Math.ceil(mine.length / SETTLE_FRAMES));
      let ink = new Ink();
      mine.forEach(([, node, d], k) => {
        settled[node] = d;
        // find the settled neighbour this node was reached from: across the door (cost 1) or through its cell
        const side = node % 4, cell = node >> 2, row = Math.floor(cell / len), col = cell % len;
        const [nc, nr] = add([col, row], DIRS4[side]!);
        if (nr >= 0 && nr < len && nc >= 0 && nc < len) {
          const p = nodeId(nr, nc, (side + 2) % 4);
          if (settled[p]! + 1 === d) parent[node] = p;
        }
        const child = prev.get(top.recursive[row]![col]!)!;
        for (let s = 0; s < 4 && parent[node] === -1; s++) {
          const p = nodeId(row, col, s);
          if (s !== side && settled[p]! + child[s]![side]! === d) parent[node] = p;
        }
        // doors that meet are drawn at the same point, so only moves through a cell show up as lines
        const p = parent[node]!;
        if (p !== -1 && p >> 2 === cell) ink.seg(ramp(d / maxD), [nodePos(p), nodePos(node)]);
        const last = k === mine.length - 1;
        if ((k + 1) % batch === 0 || last) {
          viz.add(ink.shapes(2.5)); // added shapes carry over to the next recorded frame
          ink = new Ink();
          if (((k + 1) / batch) % every === 0 || last) {
            viz.frame([points([nodePos(node)], { color: INK, size: 4 })], `level ${lv} · ${START} · Dijkstra from ${SIDE_NAMES[start]} · d=${fmt(d)}`);
          }
        }
      });
      // shortest paths to the other outer doors
      const routes: Shape[] = [];
      const reached: string[] = [];
      for (let t = 0; t < 4; t++) {
        if (t === start) continue;
        const target = nodeId(outer[t]![1], outer[t]![0], t);
        reached.push(`${SIDE_NAMES[t]} ${fmt(settled[target]!)}`);
        if (settled[target] === Infinity) continue;
        const pts: Pos[] = [];
        for (let v = target; v !== -1; v = parent[v]!) pts.push(nodePos(v));
        routes.push(path(pts, { color: INK, width: 3 }));
      }
      viz.add([...routes, info(`${SIDE_NAMES[start]} → ${reached.join("   ")}`, 0, INK)]);
      hold(`level ${lv} · ${START} · Dijkstra from ${SIDE_NAMES[start]} done`, 2 * HOLD);
    }
  };

  for (let lv = 1; lv < levels.length; lv++) {
    levelLabel(lv);
    wallMosaics(lv);
    hold(`level ${lv} · every room as a mosaic of level-${lv - 1} glyphs`, 2 * HOLD);
    if (lv === 1) {
      wipePanel();
      viz.add([
        title(`room ${START}: its ${len}×${len} layout of rooms`),
        ...top.recursive.flatMap((row, r) => [...row].map((ch, c) =>
          text(ch, [mx(c) + C * 0.25, my(r) + C * 0.05], { color: ch === START ? INK : MUTED, size: C * 0.8, world: true }))),
      ]);
      hold(`level 1 · ${START}'s layout`, 2 * HOLD);
    }
    wipePanel();
    viz.add([title(`room ${START}: each cell drawn as its room's level-${lv - 1} glyph`), ...mosaic(levels[lv - 1]!, colorAt[lv - 1]!, 2)]);
    hold(`level ${lv} · ${START} as a mosaic of level-${lv - 1} glyphs`, 3 * HOLD);
    dijkstra(lv, lv === 1 ? 1 : FAST_EVERY);
    wipePanel();
    viz.add([
      title(`room ${START} as a glyph`),
      ...bigGlyph(lv),
      info(`${START} W → E = ${levels[lv]!.get(START)![W]![E]!}`, 0, INK),
      info("colours scaled to each level's shortest and longest distance", 1),
    ]);
    hold(`level ${lv} · ${START}'s distances as a glyph`, 2 * HOLD);
    replaceWall(lv, "composed");
  }
  viz.final([], `answer: ${START} W→E after ${levels.length - 1} levels = ${levels.at(-1)!.get(START)![W]![E]}`);
}

/** A maze's walls as small squares. */
function walls(rows: string[], x: number, y: number): Shape {
  const rs: [number, number, number, number][] = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch === "#" && rs.push([x + c, y + r, 1, 1])));
  return rects(rs, WALL);
}
