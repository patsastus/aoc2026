// Day 06
import { lines } from "@/lib/input";
import { lines as segments, noopViz, path, points, rects, text, type Shape, type Viz } from "@/viz";
import { key, Grid, type Pos } from "@/lib/grid";

function parse(lines: string[]): Map<number, Set<number>>{
  let result = new Map<number, Set<number>>();
  const link = (a: number, b: number) => {
    if (!result.has(a)) result.set(a, new Set<number>());
    result.get(a)!.add(b);
    if (!result.has(b)) result.set(b, new Set<number>());
    result.get(b)!.add(a);
  }
  for (const l of lines) {
    const [lhs, rhs] = l.split("-");
    const from = Number(lhs);
    const tos = rhs!.split(",").map(Number);
    for (const t of tos) link(from, t);
  }
  return result;
}

function maxDist(n: number, g: Map<number, Set<number>>): number {
  let d = new Map<number, number>([[n, 0]]);
  let dist = 0;
  let maxKey = 0;
  let current = new Set([n]);
  while (current.size > 0) {
    let next = new Set<number>();
    for (const c of current) {
      for (const neighbor of g.get(c)!) {
        if (d.has(neighbor)) continue;
        d.set(neighbor, dist + 1);
        next.add(neighbor);
        maxKey = neighbor;
      }
    }
    dist++;
    current = next;
  }
  return dist - 1;
}

export function part1(input: string, viz: Viz = noopViz) {
  const conns = parse(lines(input));
  let minMaxDist = Infinity;
  let minMaxKey = 0;
  const eccs: [id: number, ecc: number][] = [];
  for (const c of conns.keys()) {
    let d = maxDist(c, conns);
    if (viz.enabled) eccs.push([c, d]);
    [minMaxDist, minMaxKey] = (d < minMaxDist) ? [d, c] : [minMaxDist, minMaxKey];
  }
  if (viz.enabled) drawPart1(viz, conns, eccs);
  return minMaxKey;
}

type Placement = { anchors: Map<number, Pos>; target: number };

//given example
export const examplePlacement: Placement = {
  anchors: new Map([[1, [11, 20]], [2, [10, 22]], [3, [12, 20]]]),
  target: 7,
};
export const examplePart2 = "12,22";

export const inputPlacement: Placement = {
  anchors: new Map([[1, [47, 30]], [2, [29, 59]], [3, [56, 35]]]),
  target: 2026,
};

//generates the distance from an anchor to every other node
function distance(anchor: number, map: Map<number, Set<number>>): Map<number,number>{
  let result = new Map<number, number>([[anchor,0]]);
  let dist = 0;
  let current = new Set([anchor]);
  while (current.size > 0) {
    let next = new Set<number>();
    for (const c of current) {
      for (const neighbor of map.get(c)!) {
        if (result.has(neighbor)) continue;
        result.set(neighbor, dist + 1);
        next.add(neighbor);
      }
    }
    dist++;
    current = next;
  }
  return result;
}

const manhattanD = (a: Pos, b: Pos) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

//all Positions distance n from p
function diamond(p: Pos, n: number): Pos[]{
  if (n === 0) return [p];
  const pts: Pos[] = [];
  for (let i = 0; i < n; i++){
    pts.push([p[0] + i, p[1] + n - i]);
    pts.push([p[0] + n - i, p[1] - i]);
    pts.push([p[0] - i, p[1] - (n - i)]);
    pts.push([p[0] - (n - i), p[1] + i]);
  }
  return pts;
}

/** `onNode` (visualization only) sees each node's distances to the anchors and its candidate list. */
function makeCandidates(
  map: Map<number, Set<number>>,
  pl: Placement,
  onNode?: (id: number, dists: number[], cands: Pos[]) => void,
): Map<number, Pos[]>{
  let candidates = new Map<number, Pos[]>();
  const anchors = [...pl.anchors];
  const ds = anchors.map(([id]) => distance(id, map));
  for (const c of map.keys()) {
    const distToC = ds.map(d => d.get(c))
    const [, first] = anchors[0]!;
    candidates.set(c, diamond(first, distToC[0]!).filter(p => anchors.every(([, a], i) => manhattanD(p,a) === distToC[i])));
    onNode?.(c, distToC as number[], candidates.get(c)!);
  }
  return candidates;
}

export function part2(input: string, viz: Viz = noopViz) {
  const conns = parse(lines(input));
  // only the real input has the real target; the solve/viz scripts can't pass a placement in
  const pl = conns.has(inputPlacement.target) ? inputPlacement : examplePlacement;
  // visualization only: each node's candidate generation, and each placement with the lists it changed
  const gen: GenStep[] = [];
  const placed: PlaceStep[] = [];
  const candidates = makeCandidates(conns, pl, viz.enabled ? (id, dists, cands) => gen.push({ id, dists, cands }) : undefined);
  let grid = new Map<number, Pos>;
  //helpers
  const queue =  [...candidates.keys()].filter(id => !pl.anchors.has(id) && candidates.get(id)!.length === 1);
  const place = (p: Pos, id: number) => {
    grid.set(id, p);
    const changed: [number, Pos[]][] = [];
    //update candidate list based on placement: if it's a neighbor to id, places >1 away get removed, others have p removed if it's in candidates
    for (const [other, places] of candidates) {
      if (grid.has(other)) continue;
      const narrowed = conns.get(id)!.has(other) ? places.filter(q => manhattanD(p, q) === 1) : places.filter(q => q[0] !== p[0] || q[1] !== p[1]);
      candidates.set(other, narrowed);
      if (viz.enabled && narrowed.length !== places.length) changed.push([other, narrowed]);
      //if this made other fully constrained (1 possible Pos), add to queue
      if (narrowed.length === 1 && places.length > 1) queue.push(other);
    }
    if (viz.enabled) placed.push({ id, p, changed });
  }
  //end helpers
  for (const [id, p] of pl.anchors) place(p, id);
  while(queue.length > 0) {
    const id = queue.shift()!;
    place(candidates.get(id)![0]!, id);
  }
  if (viz.enabled) drawPart2(viz, conns, pl, gen, placed);
  return key(...(grid.get(pl.target)!));
}

// ---------------------------------------------------------------------------
// Part 1 visualization: nodes wait on the left in input order with faint edges; once a
// node's eccentricity is known it grows, then moves to the right side, onto rings around
// the current minimum (one ring per eccentricity step). The rings recentre on every new minimum.

const EDGE = "#8b949e40";  // faint edges between nodes still on the left
const WAITING = "#8b949e"; // not processed yet
const PLACED = "#338ced";  // eccentricity known, sitting on its ring
const ACTIVE = "#e6edf3";  // just processed, grown to its size, about to move right
const BEST = "#e76624";    // the current minimum, in the middle of the rings
const INK = "#e6edf3";
const MUTED = "#8b949e";

/** The first WALK nodes are shown one at a time, each for HOLD frames; after that BATCH nodes per frame. */
const WALK = 40, HOLD = 4, BATCH = 6;

const round2 = (v: number) => Math.round(v * 100) / 100;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/**
 * Slot k of n, reordered so a ring that is only partly filled is still spread all the way
 * round: step by about 0.618 n (the golden ratio), nudged until it is coprime with n, so
 * every slot is still used exactly once.
 */
function spread(k: number, n: number): number {
  let step = Math.max(1, Math.round(n * 0.618));
  while (gcd(step, n) !== 1) step++;
  return (k * step) % n;
}

function drawPart1(viz: Viz, g: Map<number, Set<number>>, eccs: [id: number, ecc: number][]) {
  const n = eccs.length;
  // left: a 100x100 world square, filled row by row in input order (a fixed world size, as in
  // day 5, so the example and the real input look alike and the captions never overlap)
  const side = Math.ceil(Math.sqrt(n));
  const cell = 100 / Math.max(1, side - 1);
  const left = new Map(eccs.map(([id], i): [number, Pos] => [id, [round2((i % side) * cell), round2(Math.floor(i / side) * cell)]]));

  // dot radius 2..8 px from eccentricity
  const values = eccs.map(([, e]) => e);
  const lo = Math.min(...values), hi = Math.max(...values);
  const size = (e: number) => (hi === lo ? 5 : round2(2 + (6 * (e - lo)) / (hi - lo)));

  // right: a disc as wide as the left square, with a gap between them
  const R = 50, cx = 125 + R, cy = 50;
  // the outermost ring sits at R once the final minimum is in the middle
  const ring = R / (hi - lo + 1);

  // precomputed angle slots: the k-th node with eccentricity e gets slot k of count(e) on e's ring
  const count = new Map<number, number>(), slot = new Map<number, number>();
  for (const [id, e] of eccs) {
    slot.set(id, count.get(e) ?? 0);
    count.set(e, (count.get(e) ?? 0) + 1);
  }
  const onRing = (id: number, e: number, min: number): Pos => {
    const r = (e - min + 1) * ring;
    const c = count.get(e)!;
    // each ring starts at a different angle, so the first node of every ring doesn't line up in a spoke
    const a = 2 * Math.PI * (spread(slot.get(id)!, c) / c + e * 0.618);
    return [round2(cx + r * Math.cos(a)), round2(cy + r * Math.sin(a))];
  };

  // best[k]: index of the minimum among the first k + 1 nodes (first one wins ties, as in part1)
  const best: number[] = [];
  for (let k = 0, b = 0; k < n; k++) {
    if (values[k]! < values[b]!) b = k;
    best.push(b);
  }

  // the minimum has the smallest dot, so ring it to make it findable
  const halo = path(
    Array.from({ length: 32 }, (_, i): Pos => [round2(cx + 3 * Math.cos((i * Math.PI) / 16)), round2(cy + 3 * Math.sin((i * Math.PI) / 16))]),
    { color: BEST, width: 1.5, closed: true },
  );

  /** `done` nodes are on the right; with `active`, node `done` is shown grown on the left. */
  const build = (done: number, active: boolean): Shape[] => {
    const onLeft = new Set(eccs.slice(done).map(([id]) => id));
    const edges: [Pos, Pos][] = [];
    for (const id of onLeft) {
      for (const nb of g.get(id)!) if (id < nb && onLeft.has(nb)) edges.push([left.get(id)!, left.get(nb)!]);
    }
    const shapes: Shape[] = [
      segments(edges, { color: EDGE, width: 0.5 }),
      points(eccs.slice(done + (active ? 1 : 0)).map(([id]) => left.get(id)!), { color: WAITING, size: 2 }),
    ];
    if (done > 0) {
      const [bid, be] = eccs[best[done - 1]!]!;
      // one points shape per eccentricity, since a shape has a single dot size
      const byEcc = new Map<number, Pos[]>();
      for (const [id, e] of eccs.slice(0, done)) {
        if (id === bid) continue;
        if (!byEcc.has(e)) byEcc.set(e, []);
        byEcc.get(e)!.push(onRing(id, e, be));
      }
      for (const [e, ps] of byEcc) shapes.push(points(ps, { color: PLACED, size: size(e) }));
      shapes.push(points([[cx, cy]], { color: BEST, size: size(be) }));
      shapes.push(halo);
      // two shapes: the player draws text with fillText, which doesn't break lines at \n
      shapes.push(
        text(`candidate center: ${bid}`, [cx - R, 103], { color: BEST, size: 32 }),
        text(`max distance: ${be}`, [cx - R, 110], { color: BEST, size: 32 }),
      );
    }
    if (active) {
      const [id, e] = eccs[done]!;
      shapes.push(points([left.get(id)!], { color: ACTIVE, size: size(e) }));
    }
    return shapes;
  };

  // static: an invisible box that fixes the camera, and a caption under each half
  viz.add([
    rects([[-4, -4, cx + R + 8, 120]], "#0000"),
    text("waiting, in input order", [0, 104], { color: MUTED, size: 14 }),
  ]);

  for (let k = 0; k < n; k = Math.min(n, k + (k < WALK ? 1 : BATCH))) {
    const [id, e] = eccs[k]!;
    const label = `node ${id} (${k + 1}/${n})  eccentricity ${e}`;
    const shapes = build(k, true);
    for (let h = 0; h < (k < WALK ? HOLD : 1); h++) viz.frame(shapes, label);
  }
  const [bid, be] = eccs[best[n - 1]!]!;
  viz.final(build(n, false), `centre: node ${bid}, eccentricity ${be}`);
}

// ---------------------------------------------------------------------------
// Part 2 visualization: the grid area on the left with the anchors already in place, the
// other nodes waiting on the right in input order. First each node's candidates are built
// from the anchors' diamonds (yellow on one diamond, orange on two, green on all three) and
// joined to the node by faded lines coloured by list size; then nodes are placed one by one
// and the lists they narrow redraw, until every node sits on the grid.

type GenStep = { id: number; dists: number[]; cands: Pos[] };
type PlaceStep = { id: number; p: Pos; changed: [id: number, cands: Pos[]][] };

const ON_ONE = "#d4a72c";   // on one anchor's diamond
const ON_TWO = "#e76624";   // on two diamonds
const ON_ALL = "#3fb950";   // on all three: a candidate position
const BOX = "#30363d";      // the clip box: everywhere the grid could be
const GRID_EDGE = "#58a6ff"; // a connection whose both ends are on the grid

/**
 * First SLOW_GEN nodes: one frame per diamond, held GEN_HOLD frames; the next MID_GEN nodes: one
 * frame each, all three diamonds at once; then GEN_BATCH nodes per frame.
 */
const SLOW_GEN = 10, GEN_HOLD = 3, MID_GEN = 20, GEN_BATCH = 8;
/** Frames to hold the finished candidate lists before placing starts. */
const DONE_HOLD = 20;
/**
 * First SLOW_PLACE placements: before/after frames, each held PLACE_HOLD frames, or NOOP_HOLD for
 * placements that narrow no other list; then PLACE_BATCH placements per frame.
 */
const SLOW_PLACE = 30, PLACE_HOLD = 4, NOOP_HOLD = 2, PLACE_BATCH = 10;

/** One decimal is about half a pixel at the default view; part 2 has ~9500 line endpoints per frame. */
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Colour between two hex colours, t in [0, 1]. */
function mix(a: string, b: string, t: number): string {
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((c, i) => Math.round(c + (y[i]! - c) * t).toString(16).padStart(2, "0")).join("");
}

function drawPart2(viz: Viz, g: Map<number, Set<number>>, pl: Placement, gen: GenStep[], placed: PlaceStep[]) {
  const anchors = [...pl.anchors];
  const n = gen.length;
  const maxCount = Math.max(3, ...gen.map((s) => s.cands.length));
  /** line colour by list size: 1 green, 2 yellow, 3..max orange to red */
  // lines are faded (except lists the current step changes), more so the more of them there are:
  // about 50% opacity for the example's dozen lines, 9% for the real input's ~9500
  const total = gen.reduce((t, s) => t + s.cands.length, 0);
  const fade = Math.round(255 * Math.min(0.5, 0.95 * total ** -0.25)).toString(16).padStart(2, "0");
  const countColor = (c: number) => (c <= 1 ? ON_ALL : c === 2 ? ON_ONE : mix("#f0883e", "#da3633", (c - 3) / Math.max(1, maxCount - 3)));

  // left: clip box = every cell a side x side grid holding all three anchors could cover, plus a margin
  const side = Math.ceil(Math.sqrt(n));
  const xs = anchors.map(([, a]) => a[0]), ys = anchors.map(([, a]) => a[1]);
  const margin = Math.ceil(side * 0.1);
  const x0 = Math.max(...xs) - (side - 1) - margin, x1 = Math.min(...xs) + (side - 1) + margin;
  const y0 = Math.max(...ys) - (side - 1) - margin, y1 = Math.min(...ys) + (side - 1) + margin;
  const cell = 100 / Math.max(x1 - x0, y1 - y0);
  const inBox = ([x, y]: Pos) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const toWorld = ([x, y]: Pos): Pos => [round1((x - x0) * cell), round1((y - y0) * cell)];

  // right: the non-anchor nodes in input order, in a square like part 1's
  const waiting = gen.filter((s) => !pl.anchors.has(s.id));
  const rside = Math.ceil(Math.sqrt(waiting.length));
  const rcell = 100 / Math.max(1, rside - 1);
  const right = new Map(waiting.map((s, i): [number, Pos] => [s.id, [round1(125 + (i % rside) * rcell), round1(Math.floor(i / rside) * rcell)]]));

  // state while replaying
  const lists = new Map<number, Pos[]>();                // candidate lists shown so far (unplaced nodes)
  const onGrid = new Map<number, Pos>(pl.anchors);       // placed nodes, anchors from the start
  // the queue exists once the candidate lists are done; it holds exactly the unplaced nodes with one
  // candidate left (those start in it, and a node joins when narrowed to one), so it needs no hook
  let queueOn = false;
  const inQueue = (id: number) => queueOn && lists.get(id)?.length === 1;

  /** Everything on screen; `emph` lists are drawn at full strength, `extra` on top. */
  const build = (emph: Set<number> = new Set(), extra: Shape[] = []): Shape[] => {
    const faded = new Map<number, [Pos, Pos][]>(), strong = new Map<number, [Pos, Pos][]>();
    for (const [id, cs] of lists) {
      const into = emph.has(id) ? strong : faded;
      if (!into.has(cs.length)) into.set(cs.length, []);
      const from = right.get(id)!;
      for (const c of cs) if (inBox(c)) into.get(cs.length)!.push([from, toWorld(c)]);
    }
    const shapes: Shape[] = [];
    for (const [c, segs] of faded) shapes.push(segments(segs, { color: countColor(c) + fade, width: 0.5 }));
    const unplaced = [...right].filter(([id]) => !onGrid.has(id));
    shapes.push(points(unplaced.filter(([id]) => !inQueue(id)).map(([, p]) => p), { color: WAITING, size: 2 }));
    shapes.push(points(unplaced.filter(([id]) => inQueue(id)).map(([, p]) => p), { color: ON_ALL, size: 3 }));
    shapes.push(points([...onGrid].filter(([id]) => !pl.anchors.has(id)).map(([, p]) => toWorld(p)), { color: PLACED, size: 3 }));
    shapes.push(points(anchors.map(([, a]) => toWorld(a)), { color: ACTIVE, size: 6 }));
    for (const [c, segs] of strong) shapes.push(segments(segs, { color: countColor(c), width: 1.5 }));
    if (queueOn) {
      // tracker under the right side; its colours double as the legend for queued and placed dots
      shapes.push(
        text(`only one legal position: ${unplaced.filter(([id]) => inQueue(id)).length}`, [125, 108], { color: ON_ALL, size: 32 }),
        text(`placed: ${onGrid.size}/${n}`, [125, 115], { color: PLACED, size: 32 }),
      );
    }
    return [...shapes, ...extra];
  };

  /** Lattice points on the first `upTo` anchors' diamonds for this node, coloured by how many they're on. */
  const diamonds = (s: GenStep, upTo: number): Shape[] => {
    const hits = new Map<string, [Pos, number]>();
    anchors.slice(0, upTo).forEach(([, a], i) => {
      for (const p of diamond(a, s.dists[i]!)) {
        if (!inBox(p)) continue;
        const h = hits.get(key(...p));
        if (h) h[1]++;
        else hits.set(key(...p), [p, 1]);
      }
    });
    const by: Pos[][] = [[], [], [], []];
    for (const [p, c] of hits.values()) by[c]!.push(toWorld(p));
    return [
      points(by[1]!, { color: ON_ONE, size: 1.5 }),
      points(by[2]!, { color: ON_TWO, size: 3 }),
      points(by[3]!, { color: ON_ALL, size: 4 }),
    ];
  };
  const marker = (p: Pos, color = ACTIVE): Shape =>
    path(Array.from({ length: 16 }, (_, i): Pos => [round2(p[0] + 2 * Math.cos((i * Math.PI) / 8)), round2(p[1] + 2 * Math.sin((i * Math.PI) / 8))]), { color, width: 1.5, closed: true });
  const hold = (frames: number, shapes: Shape[], label: string) => {
    for (let f = 0; f < frames; f++) viz.frame(shapes, label);
  };

  viz.add([
    rects([[-4, -4, 237, 132]], "#0000"),
    path([[0, 0], [(x1 - x0) * cell, 0], [(x1 - x0) * cell, (y1 - y0) * cell], [0, (y1 - y0) * cell]], { color: BOX, width: 1, closed: true }),
    text("where the grid could be (diamonds clipped to it)", [0, 104], { color: MUTED, size: 14 }),
    text("waiting, in input order", [125, 104], { color: MUTED, size: 14 }),
  ]);

  // 1. candidate generation
  for (let k = 0; k < waiting.length; ) {
    if (k < SLOW_GEN) {
      const s = waiting[k]!;
      const me = marker(right.get(s.id)!);
      anchors.forEach(([aid], i) =>
        hold(GEN_HOLD, build(new Set(), [...diamonds(s, i + 1), me]), `node ${s.id}: diamond ${i + 1}, distance ${s.dists[i]} from anchor ${aid}`));
      lists.set(s.id, s.cands);
      hold(GEN_HOLD, build(new Set([s.id]), [...diamonds(s, anchors.length), me]), `node ${s.id}: ${s.cands.length} candidate${s.cands.length === 1 ? "" : "s"}`);
      k++;
    } else if (k < SLOW_GEN + MID_GEN) {
      const s = waiting[k]!;
      lists.set(s.id, s.cands);
      k++;
      viz.frame(build(new Set([s.id]), [...diamonds(s, anchors.length), marker(right.get(s.id)!)]),
        `node ${s.id}: ${s.cands.length} candidate${s.cands.length === 1 ? "" : "s"}`);
    } else {
      const batch = waiting.slice(k, k + GEN_BATCH);
      for (const s of batch) lists.set(s.id, s.cands);
      const last = batch.at(-1)!;
      k += batch.length;
      viz.frame(build(new Set(), [...diamonds(last, anchors.length), marker(right.get(last.id)!)]), `candidates ${k}/${waiting.length}`);
    }
  }
  const sizes = [...lists.values()].map((c) => c.length);
  const summary = `${sizes.filter((c) => c === 1).length} single, ${sizes.filter((c) => c === 2).length} double, ${sizes.filter((c) => c > 2).length} with 3-${maxCount}`;
  queueOn = true;
  hold(DONE_HOLD, build(), `candidate lists done: ${summary}`);

  // 2. placement
  // nodes whose connections are drawn; not onGrid, which holds the anchors from the start, so two
  // adjacent anchors would otherwise both draw the edge between them
  const linked = new Set<number>();
  const apply = (s: PlaceStep) => {
    // connections to neighbours already on the grid; placed nodes never move, so viz.add keeps
    // them on screen from the next frame on without repeating them in every frame
    const links = [...g.get(s.id)!].filter((o) => linked.has(o)).map((o): [Pos, Pos] => [toWorld(s.p), toWorld(onGrid.get(o)!)]);
    if (links.length > 0) viz.add(segments(links, { color: GRID_EDGE, width: 1 }));
    linked.add(s.id);
    onGrid.set(s.id, s.p);
    lists.delete(s.id);
    for (const [o, cs] of s.changed) if (lists.has(o)) lists.set(o, cs);
  };
  // anchors are on the grid from the start, and placing one never narrows a list (every candidate
  // already matches the anchors' distances), so apply those steps without showing them
  const steps = placed.filter((s) => !pl.anchors.has(s.id));
  placed.filter((s) => pl.anchors.has(s.id)).forEach(apply);
  // slow part: the first SLOW_PLACE placements in queue order, no-ops included (a node that
  // already had one candidate and leaves no other list narrower), which get shorter holds
  let i = 0;
  for (; i < Math.min(SLOW_PLACE, steps.length); i++) {
    const s = steps[i]!;
    const touched = new Set(s.changed.map(([o]) => o));
    const frames = s.changed.length > 0 ? PLACE_HOLD : NOOP_HOLD;
    const from = right.get(s.id)!;
    const where = `node ${s.id} → ${key(...s.p)}`;
    const effect = s.changed.length === 0 ? "no other list changes" : `${s.changed.length} list${s.changed.length === 1 ? "" : "s"} narrow`;
    hold(frames, build(touched, [marker(from), marker(toWorld(s.p)), segments([[from, toWorld(s.p)]], { color: ACTIVE, width: 2 })]),
      `place ${where}: ${effect}`);
    apply(s);
    hold(frames, build(touched, [marker(toWorld(s.p))]), `placed ${where}: ${effect}`);
  }
  // fast-forward
  while (i < steps.length) {
    const batch = steps.slice(i, i + PLACE_BATCH);
    batch.forEach(apply);
    i += batch.length;
    viz.frame(build(), `placed ${onGrid.size}/${n}`);
  }
  const t = onGrid.get(pl.target)!;
  viz.final(build(new Set(), [
    marker(toWorld(t), BEST),
    text(`light ${pl.target}: ${key(...t)}`, [125, 40], { color: BEST, size: 32 }),
  ]), `light ${pl.target} at ${key(...t)}`);
}
