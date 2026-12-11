// Day 11
import { lines } from "@/lib/input";
import { lines as segments, noopViz, path, rects, text, type Shape, type Viz } from "@/viz";

const SENTINEL = 10n ** 15n;
const START = 2026n;
const REGEX = /^acc = (?:acc \+ (?<add>-?\d+)|(?<sub>-?\d+) - acc)(?: if acc (?<cmp>[<>]) (?<limit>-?\d+))?$/;
type Op = {
  kind: "+" | "-";
  n: number;
  cond?: { cmp: "<" | ">"; limit: number };
}

function parse(line: string): Op {
  const m = line.match(REGEX);
  if (!m?.groups) throw new Error("bad line");
  const { add, sub, cmp, limit } = m.groups;
  return {
    kind: add !== undefined ? "+" : "-",
    n: Number(add ?? sub),
    cond: cmp ? {cmp: cmp as "<" | ">", limit: Number(limit)} : undefined,
  }
}

export function part1(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const ops: Op[] = rows.map(p => parse(p));
  let acc = 2026;
  for (const o of ops) {
    if (o.cond) {
      if (o.cond.cmp === ">" && acc <= o.cond.limit) continue;
      if (o.cond.cmp === "<" && acc >= o.cond.limit) continue;
    }
    acc = (o.kind === "+") ? acc + o.n : o.n - acc;
  }
  return acc;
}

//lo inclusive, hi exclusive
type Range = { lo: bigint; hi: bigint; count: bigint };

//applies an op to a Range of numbers: "+" shifts by op.n, "-" flips hi and lo around op.n
function applyOp(r: Range, op: Op){
  if (op.kind === "+") {
    r.lo += BigInt(op.n);
    r.hi += BigInt(op.n);
  } else {
    const [low, high] = [r.lo, r.hi];
    r.lo = BigInt(op.n) - high + 1n;
    r.hi = BigInt(op.n) - low + 1n;
  }
}

//splits a range at the conditional into [pass, fail]
function splitRange(r: Range, cond: Op["cond"]): [Range | undefined, Range | undefined]{
  const l = BigInt(cond!.limit)
  if (cond!.cmp === ">") {
    if (l < r.lo) return [r, undefined];
    if (l >= r.lo && l < r.hi - 1n) {
      return [
        {lo: l+1n, hi: r.hi, count: r.count},//pass
        {lo: r.lo, hi: l+1n, count: r.count} //fail
      ]
    }
    return [undefined, r];
  } else {
    if (l >= r.hi) return [r, undefined];
    if (l < r.hi && l > r.lo) {
      return [
        {lo: r.lo, hi: l, count: r.count}, //pass
        {lo: l, hi: r.hi, count: r.count} //fail
      ]
    }
    return [undefined, r];
  }
}

//return non-overlapping ranges, covering everything in the input. updates counts when merging
function mergeRanges(ranges: Range[]): Range[]{
  type Event = { pos: bigint, delta: bigint };
  let events: Event[] = [];
  for (const r of ranges) {
    events.push({ pos: r.lo, delta: r.count });
    events.push({ pos: r.hi, delta: -r.count });
  }
  events.sort((a, b) => a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : 0);
  let result: Range[] = [];
  let val = 0n;
  let prev: bigint |undefined;
  for (const e of events) {
    if (prev !== undefined && e.pos !== prev && val > 0n) {
      result.push({lo: prev, hi: e.pos, count: val})
    }
    prev = e.pos;
    val += e.delta;
  }
  return result;
}

export function part2(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const ops: Op[] = rows.map(p => parse(p));
  let r: Range[] = [{ lo: -SENTINEL, hi: SENTINEL, count: 1n }];
  // snapshots for the visualizer: applyOp mutates ranges in place
  const history: Range[][] = viz.enabled ? [r.map((x) => ({ ...x }))] : [];
  for (const o of ops) {
    let newR: Range[] = []
    for (const range of r){
      if (o.cond !== undefined) {
        const [pass, fail] = splitRange(range, o.cond);
        if (pass !== undefined) {
          applyOp(pass, o);
          newR.push(pass);
        }
        if (fail !== undefined) newR.push(fail);
      } else {
        applyOp(range, o);
        newR.push(range);
      }
    }
    r = newR;
    r = mergeRanges(r);
    if (viz.enabled) history.push(r.map((x) => ({ ...x })));
  }
  const result = r.find(p => p.lo <= START && p.hi > START)?.count;
  if (viz.enabled) drawPart2(viz, rows, ops, history, COUNT_SCALE);
  return result;
}

// ---------- visualization ----------

/**
 * How counts map onto the color ramp. The example's counts only reach 40, so "linear" reads
 * fine; the real input's reach ~1e14 and need "log" to tell the small ones apart.
 */
type CountScale = "linear" | "log";
const COUNT_SCALE: CountScale = "log";

/** Day 5's heat ramp, yellow -> orange -> red -> magenta -> purple, light to dark. */
const RAMP = ["#feed8c", "#fec766", "#fe9d41", "#f86f3c", "#e54151", "#bf2374", "#812794"];
const HIGHLIGHT = "#e6edf3";
const INK = "#e6edf3";
const DARK_INK = "#0b0b0b";
const MUTED = "#8b949e";
const GUIDE = "#6e7681";

/** Point at t in [0, 1] along RAMP, interpolated in RGB between neighbouring steps. */
function ramp(t: number): string {
  const pos = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(pos));
  const f = pos - i;
  const rgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [a, b] = [rgb(RAMP[i]!), rgb(RAMP[i + 1]!)];
  return "#" + a.map((c, k) => Math.round(c + (b[k]! - c) * f).toString(16).padStart(2, "0")).join("");
}

// Layout, in world units. Text is world-sized too, so the code can tell what fits inside a bar.
const W = 1000;             // width of the number line
/** Narrowest a gap between neighbouring range edges may be on the symlog axis, see makeAxis. */
const MIN_GAP = 4;
const TOP = 44;             // y of the first line's slot; the axis sits above it
const SLOT = 52;            // vertical pitch of the lines
const BAR_OFF = 15;         // bar's offset under its line label
const BAR = 24;
const LANE = 15, LANE_H = 11; // pitch and height of the work lanes holding the pieces
const LABEL = 11;           // text size
const VISIBLE = 6;          // lines kept on screen
const DETAILED = 5;         // ops shown step by step; at most VISIBLE - 1, so they never scroll
/** Frames per still beat, per animated move, and per slide. */
const HOLD = 10, ANIM = 16, SLIDE = 8;

/** Reference ticks on the axis, the only numbers it shows. */
const AXIS_TICKS: [bigint, string][] = [
  [-(10n ** 20n), "-10²⁰"], [-(10n ** 10n), "-10¹⁰"], [-1000n, "-1000"],
  [1000n, "1000"], [10n ** 10n, "10¹⁰"], [10n ** 20n, "10²⁰"],
];
const slotY = (i: number) => TOP + i * SLOT;
/** monospace digits are ~0.6 em wide */
const textW = (s: string, size: number) => s.length * 0.6 * size;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const cmpBig = (a: bigint, b: bigint) => (a < b ? -1 : a > b ? 1 : 0);

/** A piece of a source range after the split: `before` where it was, `after` where the op puts it. */
type Piece = { before: Range; after: Range; moved: boolean; src: number; lane: number };
type Step = { op: Op; text: string; source: Range[]; pieces: Piece[]; lanes: number; merged: Range[] };

/** Redo each op on copies of the ranges, keeping the pieces part2 throws away. */
function traceSteps(rows: string[], ops: Op[], history: Range[][]): Step[] {
  return ops.map((op, i) => {
    const source = history[i]!;
    const pieces: Piece[] = [];
    source.forEach((s, src) => {
      const copy = { ...s };
      const [pass, fail] = op.cond ? splitRange(copy, op.cond) : [copy, undefined];
      if (pass) {
        const before = { ...pass };
        applyOp(pass, op);
        pieces.push({ before, after: pass, moved: true, src, lane: 0 });
      }
      if (fail) pieces.push({ before: { ...fail }, after: fail, moved: false, src, lane: 0 });
    });
    // each piece gets the first lane where neither its slide nor its end position hits a placed piece
    const lanes: Range[][] = [];
    for (const p of pieces) {
      const lo = p.before.lo < p.after.lo ? p.before.lo : p.after.lo;
      const hi = p.before.hi > p.after.hi ? p.before.hi : p.after.hi;
      let l = lanes.findIndex((lane) => lane.every((q) => hi <= q.lo || q.hi <= lo));
      if (l < 0) l = lanes.push([]) - 1;
      lanes[l]!.push(p.after);
      p.lane = l;
    }
    return { op, text: rows[i]!, source, pieces, lanes: lanes.length, merged: history[i + 1]! };
  });
}

/** sign(x)·log10(1 + |x|): log-like on both sides of zero, and linear-ish through it */
const symlog = (v: bigint) => {
  const n = Number(v);
  return Math.sign(n) * Math.log10(1 + Math.abs(n));
};

/**
 * Symlog number line, with a floor: every range edge (over the whole run) is a breakpoint, and each
 * gap between neighbouring breakpoints is as wide as symlog makes it, but at least `minGap`. Without
 * the floor, ranges near ±1e20 or a few apart around 2000 would be zero-width. The floor is MIN_GAP,
 * shrunk when there are so many gaps that padding them would take over half the line.
 */
function makeAxis(values: bigint[]) {
  const pts = [...new Set(values)].sort(cmpBig);
  const S = pts.map(symlog);
  const span = S.at(-1)! - S[0]!;
  const minGap = Math.min(MIN_GAP, (0.5 * W) / (pts.length - 1));
  const pos = [0];
  for (let i = 1; i < pts.length; i++) pos.push(pos[i - 1]! + Math.max(((S[i]! - S[i - 1]!) / span) * W, minGap));
  const k = W / pos.at(-1)!;
  const P = pos.map((p) => p * k);
  const X = (v: bigint): number => {
    if (v <= pts[0]!) return 0;
    if (v >= pts.at(-1)!) return W;
    let a = 0, b = pts.length - 1; // pts[a] <= v < pts[b]
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (pts[m]! <= v) a = m;
      else b = m;
    }
    // symlog inside the gap; near ±1e20 doubles can't tell the ends apart, so fall back to linear there
    const ds = S[b]! - S[a]!;
    const f = ds > 1e-9 ? (symlog(v) - S[a]!) / ds : Number(v - pts[a]!) / Number(pts[b]! - pts[a]!);
    return P[a]! + (P[b]! - P[a]!) * f;
  };
  return { pts, X, minGap };
}

/** A rectangle's outline, `pad` world units outside it. */
function outline(x: number, y: number, w: number, h: number, pad = 2, color = HIGHLIGHT): Shape {
  return path([[x - pad, y - pad], [x + w + pad, y - pad], [x + w + pad, y + h + pad], [x - pad, y + h + pad]], { color, width: 2, closed: true });
}

function drawPart2(viz: Viz, rows: string[], ops: Op[], history: Range[][], scale: CountScale) {
  const LO = history[0]![0]!.lo, HI = history[0]![0]!.hi;
  const steps = traceSteps(rows, ops, history);
  const detailed = Math.min(DETAILED, VISIBLE - 1, steps.length);
  const target = BigInt(START);

  const edges: bigint[] = [target, target + 1n];
  for (const s of steps) for (const p of s.pieces) edges.push(p.before.lo, p.before.hi, p.after.lo, p.after.hi);
  const { X, minGap } = makeAxis(edges);

  // ---- counts -> colors
  let maxCount = 1n;
  for (const h of history) for (const r of h) if (r.count > maxCount) maxCount = r.count;
  const tOf = (c: bigint | number) => {
    const n = Number(c), m = Number(maxCount);
    if (m <= 1) return 0;
    return scale === "log" ? Math.log10(n) / Math.log10(m) : (n - 1) / (m - 1);
  };
  const color = (c: bigint) => ramp(tOf(c));
  const ink = (c: bigint) => (tOf(c) < 0.55 ? DARK_INK : INK);

  // ---- value formatting: the far ends are written relative to lo and hi
  const near = (a: bigint, b: bigint) => (a > b ? a - b : b - a) * 1000n < HI - LO;
  const fmtV = (v: bigint) =>
    v === LO ? "lo" : v === HI ? "hi"
      : near(v, LO) ? `lo${v > LO ? "+" : "-"}${v > LO ? v - LO : LO - v}`
      : near(v, HI) ? `hi${v > HI ? "+" : "-"}${v > HI ? v - HI : HI - v}`
      : String(v);
  const fmtR = (r: Range) => `[${fmtV(r.lo)}, ${fmtV(r.hi)}) ×${r.count}`;

  // ---- bars
  /** A range drawn between screen edges x0 and x1 (either order), with its count inside if it fits. */
  const bar = (r: Range, x0: number, x1: number, y: number, h: number, label = true): Shape[] => {
    const l = Math.min(x0, x1), w = Math.abs(x1 - x0);
    const g = Math.min(0.5, w / 4); // a hairline gap so neighbouring ranges stay apart
    const shapes = [rects([[l + g, y, Math.max(0, w - 2 * g), h]], color(r.count))];
    const t = `×${r.count}`, size = Math.min(LABEL, h * 0.8);
    if (label && w - 2 >= textW(t, size)) {
      shapes.push(text(t, [l + w / 2 - textW(t, size) / 2, y + (h - size) / 2], { color: ink(r.count), size, world: true }));
    }
    return shapes;
  };
  const row = (rs: Range[], y: number, h = BAR) => rs.flatMap((r) => bar(r, X(r.lo), X(r.hi), y, h));
  const box = (r: Range, y: number, h: number) => outline(X(r.lo), y, X(r.hi) - X(r.lo), h);
  /** a label right-aligned at the end of the line, clear of the line labels on the left */
  const rightText = (t: string, y: number, c: string) => text(t, [W - textW(t, LABEL), y], { color: c, size: LABEL, world: true });
  const vline = (x: number, y0: number, y1: number, c = GUIDE) => segments([[[x, y0], [x, y1]]], { color: c, width: 1.5 });

  type Line = { label: string; ranges: Range[] };
  const lineShapes = (e: Line, y: number): Shape[] => [
    text(e.label, [0, y], { color: MUTED, size: LABEL, world: true }),
    ...row(e.ranges, y + BAR_OFF),
  ];
  const opLine = (i: number): Line => ({ label: `op ${i + 1}: ${steps[i]!.text}  (${steps[i]!.merged.length} ranges)`, ranges: steps[i]!.merged });

  // ---- static parts: the axis on top, the color legend at the bottom
  let bottom = slotY(VISIBLE);
  for (let k = 0; k < detailed; k++) {
    const mergedY = slotY(k + 1) + BAR_OFF + steps[k]!.lanes * LANE + 8;
    bottom = Math.max(bottom, mergedY + BAR_OFF + BAR + 8);
  }
  viz.add([...axisShapes(), ...legendShapes(bottom + 8)]);
  // a line at 2026 over everything, on every frame
  const marker: Shape[] = [
    vline(X(target), -16, bottom + 50, "#e6edf3aa"),
    text(String(START), [X(target) + 3, bottom + 8], { color: HIGHLIGHT, size: LABEL, world: true }),
  ];
  const show = (shapes: Shape[], label: string) => viz.frame([...shapes, ...marker], label);

  function axisShapes(): Shape[] {
    const y = 0, size = 9;
    return [
      text(`number line: symlog, sign(x)·log10(1+|x|), each gap between range edges at least ${+minGap.toFixed(2)} wide`, [0, y - 16], { color: MUTED, size: LABEL, world: true }),
      segments([[[0, y], [W, y]]], { color: GUIDE, width: 1 }),
      segments(AXIS_TICKS.map(([v]) => [[X(v), y - 3], [X(v), y + 3]] as const), { color: MUTED, width: 1 }),
      ...AXIS_TICKS.map(([v, s]) => text(s, [Math.min(W - textW(s, size), Math.max(0, X(v) - textW(s, size) / 2)), y + 5], { color: MUTED, size, world: true })),
    ];
  }

  function legendShapes(y: number): Shape[] {
    const lw = 320, x0 = W - lw, h = 10, n = 64;
    const title = `count: starting values landing on each number (${scale})`;
    const shapes: Shape[] = [
      text(title, [W - textW(title, LABEL), y], { color: MUTED, size: LABEL, world: true }),
      ...Array.from({ length: n }, (_, i) => rects([[x0 + (i * lw) / n, y + 15, lw / n + 0.3, h]], ramp(i / (n - 1)))),
    ];
    const m = Number(maxCount);
    let ticks: number[];
    if (scale === "log") {
      ticks = [];
      for (let p = 1; p <= m; p *= 10) ticks.push(p);
    } else {
      ticks = m <= 10 ? Array.from({ length: m }, (_, i) => i + 1) : [1, ...[1, 2, 3].map((q) => Math.round(1 + ((m - 1) * q) / 4))];
    }
    if (!ticks.includes(m)) ticks.push(m);
    // place the max first so it always shows, then the rest where they fit
    const placed: [number, number][] = [];
    for (const c of [m, ...ticks.filter((c) => c !== m)]) {
      const s = String(c), w = textW(s, 9);
      const cx = x0 + tOf(c) * lw;
      const x = Math.min(W - w, Math.max(x0, cx - w / 2));
      if (placed.some(([a, b]) => x < b + 4 && a < x + w + 4)) continue;
      placed.push([x, x + w]);
      shapes.push(vline(cx, y + 15 + h, y + 15 + h + 3, MUTED), text(s, [x, y + 15 + h + 5], { color: MUTED, size: 9, world: true }));
    }
    return shapes;
  }

  // ---- playback
  let visible: Line[] = [{ label: `start: every acc in [lo, hi) once`, ranges: history[0]! }];
  const linesAt = () => visible.flatMap((e, j) => lineShapes(e, slotY(j)));

  for (let k = 0; k < detailed; k++) showDetailed(k);
  for (let k = detailed; k < steps.length; k++) showScroll(k);
  showAnswer();

  function showDetailed(k: number) {
    const s = steps[k]!, op = s.op;
    const head = `op ${k + 1}/${steps.length}  ${s.text}`;
    const srcSlot = visible.length - 1;
    const srcY = slotY(srcSlot) + BAR_OFF;
    const workY = slotY(srcSlot + 1);
    const laneY = (l: number) => workY + BAR_OFF + l * LANE;
    const lanesEnd = laneY(s.lanes);
    const mergedY = lanesEnd + 8;
    const n = BigInt(op.n);

    // the split point: values > limit pass, i.e. from limit+1 on; values < limit pass, i.e. below limit
    const split: Shape[] = [];
    if (op.cond) {
      const b = BigInt(op.cond.limit) + (op.cond.cmp === ">" ? 1n : 0n);
      split.push(vline(X(b), srcY - 4, lanesEnd, HIGHLIGHT), rightText(`split: acc ${op.cond.cmp} ${op.cond.limit}`, workY, HIGHLIGHT));
    }
    const workLabel = text("pieces after the op", [0, workY], { color: MUTED, size: LABEL, world: true });
    // "-" mirrors acc around n/2: [lo, hi) becomes [n-hi+1, n-lo+1)
    const mirror: Shape[] = op.kind === "-"
      ? [vline(X(n / 2n), srcY - 4, lanesEnd, "#58a6ff"), rightText(`mirror at ${op.n / 2}`, slotY(srcSlot), "#58a6ff")]
      : [];
    const done: Shape[] = [];
    const frame = (extra: Shape[], label: string, count = HOLD) => {
      const shapes = [...linesAt(), workLabel, ...done, ...extra, ...split];
      for (let f = 0; f < count; f++) show(shapes, label);
    };

    frame([], `${head}`);
    s.source.forEach((src, si) => {
      const mine = s.pieces.filter((p) => p.src === si);
      const pass = mine.find((p) => p.moved), fail = mine.find((p) => !p.moved);
      const where = `${head}  ·  range ${si + 1}/${s.source.length} ${fmtR(src)}`;
      const hl = box(src, srcY, BAR);
      frame([hl], where);
      const failShapes = fail ? bar(fail.after, X(fail.after.lo), X(fail.after.hi), laneY(fail.lane), LANE_H) : [];
      if (op.cond) {
        const what = pass && fail ? `split: ${fmtR(pass.before)} passes, ${fmtR(fail.before)} stays`
          : pass ? "all of it passes" : "none of it passes, it stays";
        const passShapes = pass ? [...row([pass.before], laneY(pass.lane), LANE_H), box(pass.before, laneY(pass.lane), LANE_H)] : [];
        frame([hl, ...passShapes, ...failShapes], `${where}  ·  ${what}`);
      }
      if (pass) {
        const b = pass.before, a = pass.after;
        const [toLo, toHi] = op.kind === "+" ? [X(a.lo), X(a.hi)] : [X(a.hi), X(a.lo)];
        const what = `${op.kind === "+" ? `acc + ${op.n}` : `${op.n} - acc`}: ${fmtR(b)} → ${fmtR(a)}`;
        for (let f = 1; f <= ANIM; f++) {
          const t = ease(f / ANIM);
          const moving = bar(b, lerp(X(b.lo), toLo, t), lerp(X(b.hi), toHi, t), laneY(pass.lane), LANE_H, f === ANIM);
          show([...linesAt(), workLabel, ...done, hl, ...mirror, ...moving, ...failShapes, ...split], `${where}  ·  ${what}`);
        }
        done.push(...row([a], laneY(pass.lane), LANE_H));
      }
      done.push(...failShapes);
    });

    // merge: overlapping pieces add their counts
    const guides = segments(s.merged.flatMap((r) => [r.lo, r.hi]).map((v) => [[X(v), laneY(0)], [X(v), mergedY + BAR_OFF]] as const), { color: GUIDE, width: 1 });
    const merged = (y: number) => lineShapes({ label: `merged: overlapping pieces add up (${s.merged.length} ranges)`, ranges: s.merged }, y);
    frame([guides, ...merged(mergedY)], `${head}  ·  merge: ${s.merged.map(fmtR).join("  ")}`, 2 * HOLD);
    // drop the work, move the merged line up into the next slot
    for (let f = 1; f <= SLIDE; f++) {
      show([...linesAt(), ...merged(lerp(mergedY, workY, ease(f / SLIDE)))], head);
    }
    visible.push(opLine(k));
    for (let f = 0; f < HOLD; f++) show(linesAt(), head);
  }

  function showScroll(k: number) {
    const head = `op ${k + 1}/${steps.length}  ${steps[k]!.text}  ·  ${steps[k]!.merged.map(fmtR).join("  ")}`;
    if (visible.length === VISIBLE) {
      visible = visible.slice(1);
      for (let f = 1; f <= SLIDE; f++) {
        const off = SLOT * (1 - ease(f / SLIDE));
        show(visible.flatMap((e, j) => lineShapes(e, slotY(j) + off)), head);
      }
    }
    visible.push(opLine(k));
    for (let f = 0; f < HOLD; f++) show(linesAt(), head);
  }

  function showAnswer() {
    const last = visible.length - 1;
    const r = visible[last]!.ranges.find((p) => p.lo <= target && p.hi > target);
    const y = slotY(last) + BAR_OFF;
    const shapes = [
      ...linesAt(),
      ...(r ? [box(r, y, BAR)] : []),
    ];
    const label = r ? `${r.count} starting values end on ${START}, in ${fmtR(r)}` : `nothing ends on ${START}`;
    for (let f = 0; f < 3 * HOLD; f++) show(shapes, label);
    viz.final([...shapes, ...marker], label);
  }
}
