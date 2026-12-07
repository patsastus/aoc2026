// Day 07
import { lines } from "@/lib/input";
import { lines as segments, noopViz, path, points, rects, text, type Shape, type Viz } from "@/viz";
import { key, type Pos } from "@/lib/grid"

const AT      = /^([A-Z]+) is at (\d+),(\d+)$/;
const FROM    = /^([A-Z]+) is ([+-]\d+),([+-]\d+) from ([A-Z]+)$/;
const BETWEEN = /^([A-Z]+) is between ([A-Z]+) and ([A-Z]+)$/;

/** `onCheck` (visualization only) sees every rule taken off the front of the queue, and where it placed its label, if it could. */
function parse(rules: string[], onCheck?: (rule: string, placed?: [label: string, p: Pos]) => void): [Map<string, Pos>, rules: string[]]{
  let result = new Map<string, Pos>();
  let stalled = 0;
  while (rules.length > 0 && stalled < rules.length) {
    const r = rules.shift()!;
    const matchAt = r.match(AT)
    if (matchAt) {
      const [, label, x, y] = matchAt;
      result.set(label!, [Number(x), Number(y)]);
      onCheck?.(r, [label!, result.get(label!)!]);
      stalled = 0;
      continue;
    }
    const matchFrom = r.match(FROM)
    if (matchFrom) {
      const [, label, dx, dy, ref] = matchFrom;
      if (!result.has(ref!)) {
        rules.push(r);
        onCheck?.(r);
        stalled++;
        continue;
      }
      const [x, y] = result.get(ref!)!;
      result.set(label!, [x + Number(dx), y + Number(dy)]);
      onCheck?.(r, [label!, result.get(label!)!]);
      stalled = 0;
      continue;
    }
    const matchBetween = r.match(BETWEEN)
    if (matchBetween) {
      const [, label, ref1, ref2] = matchBetween;
      if (!(result.has(ref1!) && result.has(ref2!))) {
        rules.push(r);
        onCheck?.(r);
        stalled++;
        continue;
      }
      const [x1, y1] = result.get(ref1!)!;
      const [x2, y2] = result.get(ref2!)!;
      result.set(label!, [Math.floor((x1 + x2) / 2), Math.floor((y1 + y2) / 2)]);
      onCheck?.(r, [label!, result.get(label!)!]);
      stalled = 0;
    }
  }
  return [result, rules];
}

export function part1(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const initial = [...rows]; // parse consumes the queue
  const checks: Check[] = [];
  const [grid,] = parse(rows, viz.enabled ? (rule, placed) => checks.push({ rule, placed }) : undefined);
  if (viz.enabled) drawPart1(viz, initial, checks, grid);
  return key(...grid.get("SHOVEL")!);
}

type Eq = { coef: Map<string, number>; rhs: Pos };

export function part2(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const total = rows.length; // parse consumes the queue
  // visualization only: which rule type placed each label, and every elimination step
  const kinds = new Map<string, Kind>();
  const steps: SolveStep[] = [];
  const [grid, unresolved] = parse(rows, viz.enabled ? (rule, placed) => { if (placed) kinds.set(placed[0], kindOf(rule)); } : undefined);
  if (grid.has("X")) return key(...grid.get("X")!);
  const order = [...unresolved]; // the loop below doesn't change it, but keep the viz independent of that
  const solved = new Map<string, Eq>();
  for (const r of unresolved) {
    const eq = toEq(r, grid);
    const step: SolveStep | undefined = viz.enabled ? { rule: r, start: snap(eq), subs: [], back: [] } : undefined;
    //remove any solved entries from current equation
    for (const [p, row] of solved) {
      const f = eq.coef.get(p);
      if (f) {
        subtract(eq, row, f);
        step?.subs.push({ row: p, factor: f, after: snap(eq) });
      }
    }
    //choose a pivot among coefficients
    const pivot = eq.coef.keys().next().value;
    if (pivot === undefined) {
      if (step) steps.push(step);
      continue;
    }
    const div = eq.coef.get(pivot)!;
    normalize(eq, pivot);
    if (step) step.pivot = { label: pivot, div, after: snap(eq) };
    //remove from all solved equations that contain it
    for (const [k, s] of solved) {
      const f = s.coef.get(pivot);
      if (f) {
        subtract(s, eq, f);
        step?.back.push({ row: k, after: snap(s) });
      }
    }
    solved.set(pivot, eq);
    if (step) steps.push(step);
  }
  if (viz.enabled) drawPart2(viz, total, order, grid, kinds, steps);
  const e = solved.get("X");
  if (e && e.coef.size === 1) { //X*c = some position, is what we want
    if (e.coef.get("X") !== 1) normalize(e, "X");
    return key(Math.round(e!.rhs[0]), Math.round(e!.rhs[1]));
  }
  return "Error";
}

//make unresolved rule into an equation
function toEq(r: string, known: Map<string, Pos>): Eq {
  const eq: Eq = { coef: new Map(), rhs: [0, 0] };
  //helper
  const term = (label: string, c: number) => {
    const p = known.get(label);
    if (p) {
      eq.rhs[0] -= c * p[0];
      eq.rhs[1] -= c * p[1];
    }
    else eq.coef.set(label, (eq.coef.get(label) ?? 0) + c);
  };
  //end helper
  const matchFrom = r.match(FROM);
  if (matchFrom) { //FROM rule turns into 'label*1 - ref*1 = (dx,dy)'
    const [, label, dx, dy, ref] = matchFrom;
    term(label!, 1);
    term(ref!, -1);
    eq.rhs[0] += Number(dx);
    eq.rhs[1] += Number(dy);
  } else { //BETWEEN rule turns to 'label*2 - ref1*1 - ref2*1 = (0,0)'
    const matchBetween = r.match(BETWEEN)!;
    const [, label, ref1, ref2] = matchBetween;
    term(label!, 2);
    term(ref1!, -1);
    term(ref2!, -1);
  }
  return eq;
}

//e /= e.coef.get(pivot)
function normalize(e: Eq, pivot: string) {
  const div = e.coef.get(pivot)!;
  for (const [c, value] of e.coef) { e.coef.set(c, value / div) }
  e.rhs = [e.rhs[0] / div, e.rhs[1] / div];
}

//target -= src*factor
function subtract(target: Eq, src: Eq, factor: number) {
  for (const [label, num] of src.coef) {
    target.coef.set(label, (target.coef.get(label) ?? 0) - factor * num)
    if (Math.abs(target.coef.get(label)!) < .00000000000001) target.coef.delete(label);
  }
  target.rhs = [target.rhs[0] - src.rhs[0] * factor, target.rhs[1] - src.rhs[1] * factor];
}

// ---------------------------------------------------------------------------
// Part 1 visualization: the rule queue on the left as a grid of dots in queue order (white AT,
// green FROM, red BETWEEN), the placement grid on the right, empty at first. Each check
// highlights the rule at the front of the queue; it either places its label on the right or
// moves to the back of the queue with a blue outline. A purple bar sits right after the last rule
// that was in the queue at the last success (index rules.length - stalled, as in parse); the rules
// behind it have all stalled since. When the front of the queue reaches it, parse stops. At the
// end SHOVEL is ringed.

type Check = { rule: string; placed?: [label: string, p: Pos] };
type Kind = "at" | "from" | "between";

const KIND_COLOR: Record<Kind, string> = { at: "#e6edf3", from: "#7ee787", between: "#ff9492" };
const STALLED = "#388bfd"; // outline of a rule that has been pushed to the back
const ACTIVE = "#f0c000";  // the rule being checked, and the label it places
const BEST = "#e76624";    // SHOVEL at the end
const BOUND = "#d2a8ff";   // the stall boundary bar and its "stalled" label
const MUTED = "#8b949e";

/** The first SLOW checks get a "checking" and a "result" frame, each held HOLD frames; then BATCH checks per frame. */
const SLOW = 40, HOLD = 3, BATCH = 2;
/** Frames to hold the finished queue before SHOVEL is ringed. */
const DONE_HOLD = 15;

const round2 = (v: number) => Math.round(v * 100) / 100;
const kindOf = (r: string): Kind => (AT.test(r) ? "at" : FROM.test(r) ? "from" : "between");

/**
 * The rule queue in a 100x100 world square, filled row by row (fixed size, as in days 5 and 6, so
 * the example and the real input look alike). Sized by the full rule count, so part 2's leftover
 * queue sits exactly where part 1 left it.
 */
function queueLayout(total: number) {
  const side = Math.ceil(Math.sqrt(total));
  const cell = 100 / Math.max(1, side - 1);
  const slot = (i: number): Pos => [round2((i % side) * cell), round2(Math.floor(i / side) * cell)];
  // dots shrink with the grid: about 4 px for the real input's 29x29, bigger for the example
  const size = Math.max(4, Math.min(10, Math.round(120 / side)));
  return { cell, slot, size, ringR: Math.min(cell * 0.45, 3) };
}

const ring = (p: Pos, color: string, r: number): Shape =>
  path(Array.from({ length: 16 }, (_, i): Pos => [round2(p[0] + r * Math.cos((i * Math.PI) / 8)), round2(p[1] + r * Math.sin((i * Math.PI) / 8))]), { color, width: 2, closed: true });

function drawPart1(viz: Viz, initial: string[], checks: Check[], final: Map<string, Pos>) {
  const { cell, slot, size, ringR } = queueLayout(initial.length);
  const placedSize = Math.max(3, Math.round(size * 0.6));

  // right: puzzle coordinates scaled into a box at most 100 wide and tall, keeping the aspect ratio
  const all = [...final.values()];
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const span = Math.max(1, Math.max(...xs) - x0, Math.max(...ys) - y0);
  const toWorld = ([x, y]: Pos): Pos => [round2(125 + ((x - x0) * 100) / span), round2(((y - y0) * 100) / span)];

  // replayed state; the queue mirrors parse's (same shift/push order), so it needs no ids from it
  type Item = { rule: string; kind: Kind; stalled: boolean };
  const queue: Item[] = initial.map((rule) => ({ rule, kind: kindOf(rule), stalled: false }));
  const placed = new Map<string, { p: Pos; kind: Kind }>(); // keyed by label, like parse's map
  let stalled = 0; // parse's counter: checks since the last rule that resolved

  /** Everything on screen; `head` rings the front of the queue, `extra` is drawn on top. */
  const build = (head: boolean, extra: Shape[] = []): Shape[] => {
    const shapes: Shape[] = [];
    // stalled rules: a bigger blue dot under the rule's own, which reads as an outline
    shapes.push(points(queue.flatMap((it, i) => (it.stalled ? [slot(i)] : [])), { color: STALLED, size: size + 2 }));
    for (const k of ["at", "from", "between"] as Kind[]) {
      shapes.push(points(queue.flatMap((it, i) => (it.kind === k ? [slot(i)] : [])), { color: KIND_COLOR[k], size }));
      shapes.push(points([...placed.values()].filter((v) => v.kind === k).map((v) => toWorld(v.p)), { color: KIND_COLOR[k], size: placedSize }));
    }
    if (head && queue.length > 0) shapes.push(ring(slot(0), ACTIVE, ringR));
    // stall boundary: a bar right of rule number rules.length - stalled (counting from 1), or left
    // of the front once everything has stalled, joined by a line to the label under the grid
    const b = queue.length - stalled;
    const gap = Math.min(cell / 2, ringR + 1), half = ringR + 0.5;
    const [bx, by] = b > 0 ? ((p) => [round2(p[0] + gap), p[1]])(slot(b - 1)) : [round2(-gap), 0];
    const labelAt: Pos = [40, 108];
    shapes.push(
      segments([[[bx, by - half], [bx, by + half]]], { color: BOUND, width: 3 }),
      segments([[[bx, by + half], [labelAt[0] + 2, labelAt[1] - 1]]], { color: BOUND + "80", width: 1 }),
      text(`stalled: ${stalled}`, labelAt, { color: BOUND, size: 14 }),
    );
    shapes.push(
      text(`queue: ${queue.length}`, [0, 108], { color: MUTED, size: 14 }),
      text(`placed: ${placed.size}`, [125, 108], { color: MUTED, size: 14 }),
    );
    return [...shapes, ...extra];
  };
  const apply = (c: Check) => {
    const it = queue.shift()!;
    if (c.placed) {
      placed.set(c.placed[0], { p: c.placed[1], kind: it.kind });
      stalled = 0;
    } else {
      queue.push({ ...it, stalled: true });
      stalled++;
    }
  };
  const hold = (frames: number, shapes: Shape[], label: string) => {
    for (let f = 0; f < frames; f++) viz.frame(shapes, label);
  };

  // static: an invisible box that fixes the camera, and a caption over each half
  viz.add([
    rects([[-6, -14, 237, 132]], "#0000"),
    text("rules", [0, -10], { color: MUTED, size: 14 }),
    text("placement", [125, -10], { color: MUTED, size: 14 }),
  ]);
  hold(HOLD, build(false), `${initial.length} rules`);

  let i = 0;
  for (; i < Math.min(SLOW, checks.length); i++) {
    const c = checks[i]!;
    hold(HOLD, build(true), `checking: ${c.rule}`);
    apply(c);
    if (c.placed) {
      const [label, p] = c.placed;
      hold(HOLD, build(false, [ring(toWorld(p), ACTIVE, 2)]), `placed ${label} at ${key(...p)}`);
    } else {
      hold(HOLD, build(false, [ring(slot(queue.length - 1), ACTIVE, ringR)]), `stalled, to the back: ${c.rule}`);
    }
  }
  while (i < checks.length) {
    const batch = checks.slice(i, i + BATCH);
    batch.forEach(apply);
    i += batch.length;
    const next = checks[i];
    viz.frame(build(next !== undefined), `check ${i}/${checks.length}${next ? `: ${next.rule}` : ""}`);
  }
  const done = `done after ${checks.length} checks: ${placed.size} placed, ${queue.length} stalled`;
  hold(DONE_HOLD, build(false), done);
  const s = toWorld(final.get("SHOVEL")!);
  viz.final(build(false, [
    ring(s, BEST, 3),
    points([s], { color: BEST, size: 5 }),
    text(`SHOVEL: ${key(...final.get("SHOVEL")!)}`, [s[0] + 4, s[1] - 2], { color: BEST, size: 16 }),
  ]), `SHOVEL at ${key(...final.get("SHOVEL")!)}`);
}

// ---------------------------------------------------------------------------
// Part 2 visualization: part 1's leftover queue on the left, the solved rows on the right as a
// sparsity plot (one dot per nonzero coefficient; columns in pivot order, so the pivots form the
// diagonal and the never-pivoted variables sit in a block on the right). Each rule becomes an
// equation (shown under everything), has solved rows subtracted from it, picks a pivot that is
// then eliminated from the other rows, and goes in as a new row. When all rules are in, the queue
// gives way to the placement grid, which fills (purple) with every row that has only its pivot
// left; then X is ringed.

type Snap = { coef: [label: string, c: number][]; rhs: Pos };
type SolveStep = {
  rule: string;
  /** the rule as an equation, with already placed labels moved to the right-hand side */
  start: Snap;
  /** forward elimination: solved rows subtracted from the new equation, in order */
  subs: { row: string; factor: number; after: Snap }[];
  /** absent when the equation reduced to 0 = rhs and was dropped */
  pivot?: { label: string; div: number; after: Snap };
  /** back-substitution: solved rows the new pivot was eliminated from */
  back: { row: string; after: Snap }[];
};
const snap = (e: Eq): Snap => ({ coef: [...e.coef], rhs: [e.rhs[0], e.rhs[1]] });

const PART2 = "#bc8cff";   // positions read off the solved matrix
const POS = "#7ee787";     // positive coefficient
const NEG = "#ff9492";     // negative coefficient
const PIVOT = "#e6edf3";   // a row's own pivot (always 1)
const BACK = "#39c5cf";    // rows back-substitution just changed
const INK = "#e6edf3";

/**
 * Shown in full, a frame per sub-step (equation, each subtraction, pivot, back-substitution, new
 * row), each held HOLD2 frames: the first PLAIN rules, and the first SHOWN rules that subtract or
 * back-substitute anything (on the real input the first such rule is number 24). The rest go
 * BATCH2 rules per frame. The placement grid fills one row at a time for the first FILL_SLOW rows
 * (held HOLD2 frames, with a line from the pivot entry to the position), then FILL_BATCH per frame.
 */
const PLAIN = 3, SHOWN = 10, HOLD2 = 3, BATCH2 = 4, FILL_SLOW = 15, FILL_BATCH = 2;
/** Frames for the rows sliding into two groups (only the pivot left / still has free variables). */
const REGROUP = 30;

/** Up to 3 decimals, no trailing zeros, no "-0". */
const fmt = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? "0" : String(r);
};
function eqText(e: Snap): string {
  const rhs = `(${fmt(e.rhs[0])}, ${fmt(e.rhs[1])})`;
  if (e.coef.length === 0) return `0 = ${rhs}`;
  const terms = e.coef.map(([l, c], i) => {
    const sign = c < 0 ? (i ? " − " : "−") : i ? " + " : "";
    const a = fmt(Math.abs(c));
    return `${sign}${a === "1" ? "" : `${a}·`}${l}`;
  });
  return `${terms.join("")} = ${rhs}`;
}

function drawPart2(viz: Viz, total: number, order: string[], known: Map<string, Pos>, kinds: Map<string, Kind>, steps: SolveStep[]) {
  const { slot, size, ringR } = queueLayout(total);
  const n = steps.length;

  // matrix columns: pivots in the order they were chosen, then variables that never became one.
  // Every variable a row ever holds came in with some rule, so the start equations cover them all.
  const cols = new Map<string, number>();
  for (const s of steps) if (s.pivot) cols.set(s.pivot.label, cols.size);
  for (const s of steps) for (const [l] of s.start.coef) if (!cols.has(l)) cols.set(l, cols.size);
  const nRows = steps.filter((s) => s.pivot).length;
  const MX = 125, MW = 117; // matrix box: x from MX, at most MW wide and 100 tall
  const mc = Math.min(10, MW / Math.max(1, cols.size), 100 / Math.max(1, nRows));
  const at = (r: number, c: number): Pos => [round2(MX + (c + 0.5) * mc), round2((r + 0.5) * mc)];
  const dot = Math.max(1.5, Math.min(8, mc * 2));
  // bands at least 0.8 world units (about 4 px) thick, so a single row of the real input shows
  const bw = Math.max(mc, 0.8);
  const rowBand = (r: number, color: string): Shape => rects([[MX, round2((r + 0.5) * mc - bw / 2), round2(cols.size * mc), bw]], color);
  const colBand = (c: number, color: string): Shape => rects([[round2(MX + (c + 0.5) * mc - bw / 2), 0, bw, round2(nRows * mc)]], color);

  // replayed state
  const queue = order.map(kindOf);                  // part 1's leftovers, all stalled
  const rows = new Map<string, Snap>();             // solved rows by pivot, as in part2
  const rowIdx = new Map<string, number>();         // insertion order = matrix row
  let eq: Snap | undefined;                         // the equation being worked on
  let showQueue = true;
  let placement: Shape[] = [];                      // the left side once the queue is gone
  let move: ((row: string, label: string) => Pos) | undefined; // dot positions while regrouping
  let grouped: { solved: number; divider: Shape } | undefined;  // set once the rows are regrouped

  const matrix = (): Shape[] => {
    const one: Pos[] = [], pos: Pos[] = [], neg: Pos[] = [];
    for (const [p, r] of rows) {
      const ri = rowIdx.get(p)!;
      for (const [l, c] of r.coef) (l === p ? one : c > 0 ? pos : neg).push(move ? move(p, l) : at(ri, cols.get(l)!));
    }
    return [points(pos, { color: POS, size: dot }), points(neg, { color: NEG, size: dot }), points(one, { color: PIVOT, size: dot })];
  };
  /** Everything on screen; `under` (bands) goes below the matrix dots, `over` on top. */
  const build = (head: boolean, under: Shape[] = [], over: Shape[] = []): Shape[] => {
    const shapes: Shape[] = [];
    if (showQueue) {
      shapes.push(points(queue.map((_, i) => slot(i)), { color: STALLED, size: size + 2 }));
      for (const k of ["at", "from", "between"] as Kind[]) {
        shapes.push(points(queue.flatMap((q, i) => (q === k ? [slot(i)] : [])), { color: KIND_COLOR[k], size }));
      }
      if (head && queue.length > 0) shapes.push(ring(slot(0), ACTIVE, ringR));
      shapes.push(
        text("unresolved rules", [0, -10], { color: MUTED, size: 14 }),
        text(`unresolved: ${queue.length}`, [0, 108], { color: MUTED, size: 14 }),
      );
    } else shapes.push(...placement);
    shapes.push(...under, ...matrix());
    if (grouped) {
      shapes.push(grouped.divider, text(`rows: ${rows.size} · ${grouped.solved} solved ↑ · ${rows.size - grouped.solved} with free variables ↓`, [MX, 108], { color: MUTED, size: 14 }));
    } else shapes.push(text(`rows: ${rows.size}`, [MX, 108], { color: MUTED, size: 14 }));
    if (eq) shapes.push(text(eqText(eq), [0, 116], { color: INK, size: 14 }));
    return [...shapes, ...over];
  };
  const hold = (frames: number, shapes: Shape[], label: string) => {
    for (let f = 0; f < frames; f++) viz.frame(shapes, label);
  };
  const insert = (p: { label: string; after: Snap }) => {
    rowIdx.set(p.label, rowIdx.size);
    rows.set(p.label, p.after);
  };

  // static: an invisible box that fixes the camera, and the matrix caption
  viz.add([
    rects([[-6, -14, MX + MW + 12, 140]], "#0000"),
    text("solved rows (nonzero coefficients)", [MX, -10], { color: MUTED, size: 14 }),
  ]);
  hold(HOLD2, build(false), `${n} unresolved rules from part 1`);

  // 1. elimination
  const slow = new Set(steps.slice(0, PLAIN).map((_, i) => i));
  steps.forEach((s, i) => {
    if (slow.size < PLAIN + SHOWN && i >= PLAIN && (s.subs.length > 0 || s.back.length > 0)) slow.add(i);
  });
  let pending: SolveStep[] = [];
  const flush = (upTo: number) => {
    for (const s of pending) {
      queue.shift();
      if (!s.pivot) continue;
      for (const b of s.back) rows.set(b.row, b.after);
      insert(s.pivot);
    }
    const last = pending.findLast((s) => s.pivot);
    pending = [];
    eq = last?.pivot?.after;
    viz.frame(build(upTo < n, last ? [rowBand(rowIdx.get(last.pivot!.label)!, ACTIVE + "60")] : []), `rule ${upTo}/${n}`);
  };
  for (let i = 0; i < n; i++) {
    const s = steps[i]!;
    if (!slow.has(i)) {
      pending.push(s);
      if (pending.length === BATCH2) flush(i + 1);
      continue;
    }
    if (pending.length > 0) flush(i);
    const head = `rule ${i + 1}/${n}`;
    eq = s.start;
    hold(HOLD2, build(true), `${head}: ${s.rule}`);
    for (const sub of s.subs) {
      eq = sub.after;
      hold(HOLD2, build(true, [rowBand(rowIdx.get(sub.row)!, STALLED + "80")]), `${head}: subtract ${fmt(sub.factor)} × row ${sub.row}`);
    }
    queue.shift();
    if (!s.pivot) {
      hold(HOLD2, build(false), `${head}: reduced to 0 = rhs, dropped`);
      continue;
    }
    const pc = cols.get(s.pivot.label)!;
    eq = s.pivot.after;
    hold(HOLD2, build(false, [colBand(pc, ACTIVE + "60")]), `${head}: pivot ${s.pivot.label}, divide by ${fmt(s.pivot.div)}`);
    if (s.back.length > 0) {
      for (const b of s.back) rows.set(b.row, b.after);
      hold(HOLD2, build(false, [colBand(pc, ACTIVE + "60"), ...s.back.map((b) => rowBand(rowIdx.get(b.row)!, BACK + "80"))]),
        `${head}: eliminate ${s.pivot.label} from ${s.back.length} row${s.back.length === 1 ? "" : "s"}: ${s.back.map((b) => b.row).join(", ")}`);
    }
    insert(s.pivot);
    hold(HOLD2, build(false, [rowBand(rowIdx.get(s.pivot.label)!, ACTIVE + "60")]), `${head}: new row ${s.pivot.label}`);
  }
  if (pending.length > 0) flush(n);
  eq = undefined;

  // 2. read positions off rows that have only their pivot left
  const singles = [...rows].filter(([, r]) => r.coef.length === 1).map(([p, r]): [string, Pos] => {
    const c = r.coef[0]![1];
    return [p, [r.rhs[0] / c, r.rhs[1] / c]];
  });
  hold(DONE_HOLD, build(false), `${rows.size} rows, ${singles.length} with only the pivot left`);

  // 3. regroup: rows with only the pivot left to the top (in insertion order), the rest below. Each
  // pivot column moves with its row, so the pivots stay on the diagonal; free columns stay put.
  const solvedSet = new Set(singles.map(([p]) => p));
  const newIdx = new Map<string, number>();
  for (const p of rows.keys()) if (solvedSet.has(p)) newIdx.set(p, newIdx.size);
  for (const p of rows.keys()) if (!solvedSet.has(p)) newIdx.set(p, newIdx.size);
  const oldAt = (p: string, l: string) => at(rowIdx.get(p)!, cols.get(l)!);
  const newAt = (p: string, l: string) => at(newIdx.get(p)!, newIdx.get(l) ?? cols.get(l)!);
  for (let f = 1; f <= REGROUP; f++) {
    const t = f / REGROUP, e = t * t * (3 - 2 * t); // smoothstep
    move = (p, l) => {
      const a = oldAt(p, l), b = newAt(p, l);
      return [round2(a[0] + (b[0] - a[0]) * e), round2(a[1] + (b[1] - a[1]) * e)];
    };
    viz.frame(build(false), "regrouping: rows with only the pivot left to the top");
  }
  move = undefined;
  for (const [p, i] of newIdx) {
    rowIdx.set(p, i);
    cols.set(p, i);
  }
  const yd = round2(singles.length * mc);
  grouped = { solved: singles.length, divider: segments([[[MX - 2, yd], [round2(MX + cols.size * mc + 2), yd]]], { color: MUTED, width: 1 }) };
  hold(DONE_HOLD, build(false), `${singles.length} rows solved (above), ${rows.size - singles.length} still depend on free variables (below)`);

  const all = [...known.values(), ...singles.map(([, p]) => p)];
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const span = Math.max(1, Math.max(...xs) - x0, Math.max(...ys) - y0);
  const toWorld = ([x, y]: Pos): Pos => [round2(((x - x0) * 100) / span), round2(((y - y0) * 100) / span)];
  const placedSize = Math.max(3, Math.round(size * 0.6));
  const knownShapes: Shape[] = [
    text("placement", [0, -10], { color: MUTED, size: 14 }),
    ...(["at", "from", "between"] as Kind[]).map((k) =>
      points([...known].filter(([l]) => kinds.get(l) === k).map(([, p]) => toWorld(p)), { color: KIND_COLOR[k], size: placedSize })),
  ];
  showQueue = false;
  const fill = (k: number, under: Shape[] = []) => {
    placement = [
      ...knownShapes,
      points(singles.slice(0, k).map(([, p]) => toWorld(p)), { color: PART2, size: placedSize }),
      text(`placed: ${known.size} + ${k}`, [0, 108], { color: MUTED, size: 14 }),
    ];
    return build(false, under);
  };
  hold(HOLD2 * 3, fill(0), `placement from part 1: ${known.size} labels`);
  for (let k = 0; k < Math.min(FILL_SLOW, singles.length); k++) {
    const [p, pos] = singles[k]!;
    const from = at(rowIdx.get(p)!, cols.get(p)!), to = toWorld(pos);
    hold(HOLD2, [
      ...fill(k + 1, [rowBand(rowIdx.get(p)!, PART2 + "80")]),
      segments([[from, to]], { color: PART2, width: 1.5 }),
      ring(to, ACTIVE, 2),
    ], `${p} = ${eqText(rows.get(p)!).split(" = ")[1]}`);
  }
  for (let k = Math.min(FILL_SLOW, singles.length); k < singles.length; ) {
    const batch = singles.slice(k, k + FILL_BATCH);
    k += batch.length;
    viz.frame(fill(k, batch.map(([p]) => rowBand(rowIdx.get(p)!, PART2 + "80"))), `reading solved rows: ${k}/${singles.length}`);
  }
  hold(DONE_HOLD, fill(singles.length), `${known.size + singles.length} labels placed`);

  const x = singles.find(([l]) => l === "X");
  if (!x) return viz.final(fill(singles.length), "X has no single-term row");
  const xw = toWorld(x[1]);
  const xs2 = key(Math.round(x[1][0]), Math.round(x[1][1]));
  viz.final([
    ...fill(singles.length, [rowBand(rowIdx.get("X")!, BEST + "a0")]),
    ring(xw, BEST, 3),
    points([xw], { color: BEST, size: 5 }),
    text(`X: ${xs2}`, [xw[0] + 4, xw[1] - 2], { color: BEST, size: 16 }),
  ], `X at ${xs2}`);
}
