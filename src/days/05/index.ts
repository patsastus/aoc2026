// Day 05
import { lines as segments, noopViz, path, rects, text, type Shape, type Viz } from "@/viz";
type Op = (v: string) => string;

function oct(input: string): string {
  return Number(input).toString(8);
}

function replace(input: string, rule:string): string{
  let nums = rule.split("->");
  return input.replaceAll(nums[0]!, nums[1]!)
}

function mult(input: string, multiplier: string): string {
  return (Number(input)*Number(multiplier)).toString()
}

function div(input: string, divisor: string): string{
  return (Math.trunc(Number(input)/Number(divisor))).toString()
}

const norm = (v: string) => (v === "" ? "0" : v);
const wrap = (op: Op): Op => v => norm(op(v)); //change any empty string to a 0 after op

function parse(btns: string[]): Op[] {
  let ops = Array<Op>();
  for (const b of btns) {
    if (b === "bksp") ops.push(v => v.slice(0, -1));
    else if (b === "oct") ops.push(oct);
    else if (b.includes("->")) ops.push(v => replace(v, b));
    else if (b[0] === "*") ops.push(v => mult(v, b.slice(1)));
    else if (b[0] === "/") ops.push(v => div(v, b.slice(1)));
    else ops.push(v => (v === "0" ? b : v + b));
  }
  return ops.map(wrap);
}

/** Reports every (value, button index, result) tried, for the visualizer. */
type Trace = (from: string, op: number, to: string) => void;

function generate(values: Set<string>, ops: Op[], trace?: Trace): Set<string>{
  let next = new Set<string>();
  for (const v of values) for (const [i, o] of ops.entries()) {
    const r = o(v);
    trace?.(v, i, r);
    next.add(r);
  }
  return next;
}

export function part1(input: string, viz: Viz = noopViz) {
  const btns = input.trim().split(' ')!;
  const ops: Op[] = parse(btns.map(s => s.slice(1, -1)));
  const steps: Step[] = [];
  const tracer = (round: number): Trace | undefined =>
    viz.enabled ? (from, op, to) => steps.push({ from, op, to, round }) : undefined;
  let v0: Set<string> = new Set<string>(["0"]);
  let v1 = generate(v0, ops, tracer(1));
  let v2 = generate(v1, ops, tracer(2));
  let v3 = generate(v2, ops, tracer(3));
  const sum = [...(v0.union(v1).union(v2).union(v3).values())].reduce((acc,v) => acc + Number(v), 0);
  if (viz.enabled) drawPart1(viz, btns, steps, sum);
  return sum;
}

//does nothing if result would be > 4 digits long.
const max4 = (op: Op): Op => v => {
  const r = op(v);
  return (r.length > 4) ? v : r;
}

export function part2(input: string, viz: Viz = noopViz) {
  const btns = input.trim().split(' ')!;
  let ops: Op[] = parse(btns.map(s => s.slice(1, -1)));
  ops = ops.map(max4);
  let results = new Set<string>(["0"]);
  const steps: Step[] = [];
  let round = 0;
  // only keep pairs that reach something new: re-trying old values every round adds up to ~1M pairs
  const trace: Trace | undefined = viz.enabled
    ? (from, op, to) => { if (!results.has(to)) steps.push({ from, op, to, round }); }
    : undefined;
  while (true) {
    round++;
    const next = generate(results, ops, trace);
    if (next.size === results.size) break;
    results = results.union(next);
  }
  const sum = [...(results.values())].reduce((acc,v) => acc + Number(v), 0);
  if (viz.enabled) drawPart2(viz, btns, steps, sum);
  return sum;
}

// ---------- visualization ----------

/** One (value, button) pair tried by generate(), and the round (= presses) it happened in. */
type Step = { from: string; op: number; to: string; round: number };

/**
 * Part 2's heat ramp, yellow -> orange -> red -> magenta -> purple, light to dark. Seven anchors
 * with even lightness steps (validated on the player background); ramp() interpolates between
 * them, so every press count gets its own color even though neighbouring counts sit close.
 */
const RAMP = ["#feed8c", "#fec766", "#fe9d41", "#f86f3c", "#e54151", "#bf2374", "#812794"];
/**
 * Part 1's press counts. 0 is only the starting cell, so it gets a neutral; 1-3 are the
 * reference palette's first three dark-mode slots, the most that validate for scattered
 * cells (any fourth hue fails the all-pairs colour-blindness check).
 */
const PART1_COLORS = ["#e6edf3", "#338ced", "#e76624", "#00a888"];
const PART1_LEGEND = ["0 (start)", "1 press", "2 presses", "3 presses"];
/** the pair being tried; white, since orange is a data color in both parts */
const HIGHLIGHT = "#e6edf3";
const REPEAT = "#8b949e";    // a pair that lands on an already reached value
const PANEL = "#161b22";
const INK = "#e6edf3";
const MUTED = "#8b949e";

/** Part 1 frames per new value / per repeat, so the walk is readable at a fixed fps. */
const HOLD_NEW = 6;
const HOLD_REPEAT = 2;
/** Part 2: new values shown one per frame, then this many per frame. */
const WALK_STEPS = 150;
const FILL_BATCH = 8;

/** Point at t in [0, 1] along RAMP, interpolated in RGB between neighbouring steps. */
function ramp(t: number): string {
  const pos = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(pos));
  const f = pos - i;
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [a, b] = [rgb(RAMP[i]!), rgb(RAMP[i + 1]!)];
  return "#" + a.map((c, k) => Math.round(c + (b[k]! - c) * f).toString(16).padStart(2, "0")).join("");
}

/** A rectangle's outline, `pad` world units outside it. */
function outlineRect(x: number, y: number, w: number, h: number, pad: number, color: string): Shape {
  return path([[x - pad, y - pad], [x + w + pad, y - pad], [x + w + pad, y + h + pad], [x - pad, y + h + pad]], { color, width: 2, closed: true });
}

/**
 * Both parts draw the numbers into a 100x100 world square (part 1: 40x25 cells of 2.5,
 * part 2: 100x100 cells of 1) with the buttons in two columns to its right, so a
 * side-by-side export shows them at the same scale.
 */
function layout(cols: number, cell: number, buttons: string[]) {
  // two columns, filled row by row; the column is wide enough for a 6-char label at the export's scale
  const rows = Math.ceil(buttons.length / 2);
  const bh = Math.min(11, 100 / rows);
  const px = 106, bw = 15, gap = 1.5;
  const at = (v: string) => {
    const n = Number(v);
    return [(n % cols) * cell, Math.floor(n / cols) * cell] as const;
  };
  const center = (v: string) => {
    const [x, y] = at(v);
    return [x + cell / 2, y + cell / 2] as const;
  };
  const button = (i: number) => [px + (i % 2) * (bw + gap), Math.floor(i / 2) * bh, bw, bh - 2] as const;
  /** the static part: an invisible box that fixes the camera, and the buttons */
  const base = (): Shape[] => [
    rects([[0, 0, px + 2 * bw + gap, 100]], "#0000"),
    rects(buttons.map((_, i) => button(i)), PANEL),
    ...buttons.map((b, i) => {
      const [bx, by] = button(i);
      return text(b, [bx + 1.5, by + 1.5], { color: INK, size: 14 });
    }),
  ];
  /** a reached value's cell, inset a little so neighbouring cells stay apart, optionally with the number in it */
  const fill = (v: string, color: string, ink?: string): Shape[] => {
    const [x, y] = at(v), g = cell * 0.08;
    const box = rects([[x + g, y + g, cell - 2 * g, cell - 2 * g]], color);
    if (!ink) return [box];
    // monospace digits are ~0.6 em wide; anchor is top-left, so offset by half the text's size
    const size = cell * 0.45;
    const [cx, cy] = center(v);
    return [box, text(v, [cx - v.length * 0.3 * size, cy - 0.45 * size], { color: ink, size, world: true })];
  };
  /** the pair being tried: outline both cells and route a line through the button used */
  const pair = (s: Step, color: string): Shape[] => {
    const [bx, by, w, h] = button(s.op);
    // reach the button through the gap under its row, so the line never crosses the other column
    const lane = by + h + 1;
    const route = [[px - gap, lane], [bx + w / 2, lane], [bx + w / 2, by + h]] as const;
    const outline = (v: string) => {
      const [x, y] = at(v);
      return outlineRect(x, y, cell, cell, Math.max(0.6, cell * 0.25), color);
    };
    return [
      rects([button(s.op)], color),
      text(buttons[s.op]!, [bx + 2, by + 1.5], { color: "#0b0b0b", size: 14 }),
      path([center(s.from), ...route, ...route.toReversed().slice(1), center(s.to)], { color, width: 2 }),
      outline(s.from),
      outline(s.to),
    ];
  };
  /** counters in the free space under the buttons: values reached so far, and the smallest one not reached */
  const counter = (reached: number, missing: number): Shape[] => {
    const y = rows * bh + 2;
    return [
      text("values reached", [px, y], { color: MUTED, size: 14 }),
      text(String(reached), [px, y + 4], { color: INK, size: 32 }),
      text("lowest missing", [px, y + 14], { color: MUTED, size: 14 }),
      text(String(missing), [px, y + 18], { color: INK, size: 32 }),
    ];
  };
  return { base, fill, pair, counter };
}

/** The smallest non-negative number not added yet; it only ever moves up, so adding is cheap overall. */
function smallestMissing() {
  const nums = new Set<number>();
  let m = 0;
  return {
    add(v: string) {
      nums.add(Number(v));
      while (nums.has(m)) m++;
    },
    get value() { return m; },
  };
}

/** Swatches with their labels in a row under part 1's grid (which ends at y = 62.5). */
const LEGEND_Y = 67, LEGEND_STEP = 25, SWATCH = 3;
function legend(): Shape[] {
  return PART1_COLORS.flatMap((c, i) => [
    rects([[i * LEGEND_STEP, LEGEND_Y, SWATCH, SWATCH]], c),
    text(PART1_LEGEND[i]!, [i * LEGEND_STEP + 4.5, LEGEND_Y], { color: INK, size: 14 }),
  ]);
}
/** Marks the legend swatch of the press count being shown. */
const legendMark = (presses: number) => outlineRect(presses * LEGEND_STEP, LEGEND_Y, SWATCH, SWATCH, 0.6, HIGHLIGHT);

function drawPart1(viz: Viz, buttons: string[], steps: Step[], sum: number) {
  const L = layout(40, 2.5, buttons);
  // labels go white on the data colors, dark on the near-white start cell
  const fill = (v: string, presses: number) => L.fill(v, PART1_COLORS[presses]!, presses === 0 ? "#0b0b0b" : "#ffffff");
  viz.add([...L.base(), ...legend()]);
  const seen = new Set(["0"]);
  viz.add(fill("0", 0));
  const missing = smallestMissing();
  missing.add("0");
  let round = 0;
  for (const s of steps) {
    if (s.round !== round) (round = s.round), viz.sync();
    const isNew = !seen.has(s.to);
    const label = `presses ${s.round}  ${s.from} ${buttons[s.op]} → ${s.to}${isNew ? "" : " (already reached)"}  reached ${seen.size + (isNew ? 1 : 0)}`;
    if (isNew) {
      seen.add(s.to);
      missing.add(s.to);
      viz.add(fill(s.to, s.round));
    }
    const shapes = [...L.pair(s, isNew ? HIGHLIGHT : REPEAT), legendMark(s.round), ...L.counter(seen.size, missing.value)];
    for (let f = 0; f < (isNew ? HOLD_NEW : HOLD_REPEAT); f++) viz.frame(shapes, label);
  }
  viz.final(L.counter(seen.size, missing.value), `${seen.size} numbers in at most 3 presses  sum ${sum}`);
}

/** One swatch per press count in a bar under part 2's grid, numbered underneath. */
const SCALE_Y = 103, SCALE_H = 3;
function scale(maxDepth: number): Shape[] {
  const w = 100 / (maxDepth + 1);
  return [
    ...Array.from({ length: maxDepth + 1 }, (_, d) => [
      rects([[d * w, SCALE_Y, w, SCALE_H]], ramp(d / maxDepth)),
      text(String(d), [d * w + w / 2 - 0.8, 107], { color: INK, size: 12 }),
    ]).flat(),
    text("button presses needed", [0, 111], { color: INK, size: 14 }),
  ];
}
/** Short ticks every 10 cells on all four sides of part 2's 100x100 grid, drawn under the cells. */
function ticks(): Shape {
  const len = 1.5, gap = 0.3;
  const at = Array.from({ length: 11 }, (_, i) => i * 10);
  return segments(
    at.flatMap((t) => [
      [[t, -gap], [t, -gap - len]],
      [[t, 100 + gap], [t, 100 + gap + len]],
      [[-gap, t], [-gap - len, t]],
      [[100 + gap, t], [100 + gap + len, t]],
    ] as const),
    { color: "#6e7681", width: 1 },
  );
}

/** Marks the scale swatch of the press count being shown. */
function scaleMark(presses: number, maxDepth: number): Shape {
  const w = 100 / (maxDepth + 1);
  return outlineRect(presses * w, SCALE_Y, w, SCALE_H, 0.4, HIGHLIGHT);
}

function drawPart2(viz: Viz, buttons: string[], steps: Step[], sum: number) {
  const L = layout(100, 1, buttons);
  const maxDepth = Math.max(1, ...steps.map((s) => s.round));
  viz.add([...L.base(), ticks(), ...scale(maxDepth)]);
  const seen = new Set(["0"]);
  viz.add(L.fill("0", ramp(0)));
  const missing = smallestMissing();
  missing.add("0");
  const show = (s: Step, reached: number, smallest: number) =>
    viz.frame(() => [...L.pair(s, HIGHLIGHT), scaleMark(s.round, maxDepth), ...L.counter(reached, smallest)], `presses ${s.round}/${maxDepth}  ${s.from} ${buttons[s.op]} → ${s.to}  reached ${reached}`);
  // the latest new value not shown in a frame yet; shown when its round ends, so every round gets a frame
  let unshown: { s: Step; reached: number; smallest: number } | undefined;
  let round = 0;
  for (const s of steps) {
    if (seen.has(s.to)) continue; // reached twice in the same round
    if (s.round !== round) {
      if (unshown) show(unshown.s, unshown.reached, unshown.smallest), (unshown = undefined);
      round = s.round;
      viz.sync();
    }
    seen.add(s.to);
    missing.add(s.to);
    viz.add(L.fill(s.to, ramp(s.round / maxDepth)));
    const n = seen.size - 1;
    if (n <= WALK_STEPS || n % FILL_BATCH === 0) show(s, seen.size, missing.value), (unshown = undefined);
    else unshown = { s, reached: seen.size, smallest: missing.value };
  }
  if (unshown) show(unshown.s, unshown.reached, unshown.smallest);
  viz.final(L.counter(seen.size, missing.value), `${seen.size} numbers, at most ${maxDepth} presses  sum ${sum}`);
}
