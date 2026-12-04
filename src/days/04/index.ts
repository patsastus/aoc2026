// Day 04
import { lines } from "@/lib/input";
import { grid, lines as segments, noopViz, path, rects, text, type Shape, type Viz } from "@/viz";

const colors = "roygbv"

/** What shortest() is doing, reported to the visualizer. */
type Step =
  | { kind: "try"; p: number }
  | { kind: "check"; j: number; k: number; pattern: readonly string[]; conflict: boolean }
  | { kind: "match"; pattern: readonly string[] };

//start at length 1, try to build a matching pattern
function shortest(line: string, trace?: (s: Step) => void): string[]{
  let pattern: string[] = [];
  for (let i = 1; i <= line.length; i++){
    pattern = Array<string>(i).fill("?"); //all positions free to start
    trace?.({ kind: "try", p: i });
    for (let j = 0; j < line.length; j++) {
      const c = line[j]!;
      const k = j % i;
      if (c === '?') { //no new requirement
        trace?.({ kind: "check", j, k, pattern, conflict: false });
        continue;
      }
      if (pattern[k] === '?') pattern[k] = c; //new requirement set
      else if (pattern[k] !== c) { //requirement not met, next size up
        trace?.({ kind: "check", j, k, pattern, conflict: true });
        pattern = [];
        break;
      }
      //current c matches requirement, continue
      trace?.({ kind: "check", j, k, pattern, conflict: false });
    }
    if (pattern.length === i) break; //if pattern isn't empty, it's a match
  }
  trace?.({ kind: "match", pattern });
  return pattern;
}

// ---------- visualization ----------

const COLORS: Record<string, string> = {
  r: "#f85149", o: "#f0883e", y: "#e3b341", g: "#3fb950", b: "#58a6ff", v: "#a371f7", "?": "#e6edf3",
};
/** Barcodes whose check is shown step by step; the rest are only added to the top. */
const WALK_LINES = 20;
/** Recorded copies of each walk step, so the walk is slower than the fill in a fixed-fps export. */
const HOLD = 8;
/** Frames the red conflict flash and the green match stay up. */
const FLASH = 16;
/** Barcodes added to the top per frame once the walk is over. */
const FILL_BATCH = 10;
/** Width / height of the export's drawing area (1280x720 minus its 56px header). */
const ASPECT = 1280 / 664;

type Layout = ReturnType<typeof layout>;

/**
 * World size, the mosaic of found tiles, and the active area (bottom 25%). The mosaic fills the
 * whole height: the walked barcodes' tiles all sit in its first row, above the active area, and
 * the active area is gone by the time the fill reaches it.
 */
function layout(rows: string[]) {
  const n = rows.length;
  const maxLen = Math.max(...rows.map((r) => r.length));
  const W = 1000, H = W / ASPECT, topH = H * 0.75, activeH = H - topH;
  // a tile is the target over its pattern, plus a cell of gap right and below
  const tileW = maxLen + 1, tileH = 3;
  let cols = 1, u = 0;
  for (let c = 1; c <= n; c++) {
    const size = Math.min(W / (c * tileW), H / (Math.ceil(n / c) * tileH));
    if (size > u) (cols = c), (u = size);
  }
  // the repeated pattern is at most 2 * maxLen - 1 long
  const S = Math.min(activeH / 3.5, W / (2 * maxLen + 1));
  const targetY = topH + (activeH - 2.5 * S) / 2;
  return {
    W, H, topH, cols, u, tileW, tileH, S, targetY,
    patternY: targetY + 1.5 * S,
    x0: (W - (2 * maxLen - 1) * S) / 2,
    topX: (W - cols * tileW * u) / 2,
  };
}

/**
 * A row of colored squares, one rects shape per color. Squares are `size` big and `pitch` apart,
 * each centered in its pitch-wide column, so a row of smaller squares can line up with a bigger one.
 */
function strip(chars: Iterable<string>, x: number, y: number, size: number, pitch = size): Shape[] {
  const gap = size * 0.1;
  const inset = (pitch - size) / 2;
  const byColor = new Map<string, [number, number, number, number][]>();
  let i = 0;
  for (const ch of chars) {
    const list = byColor.get(ch) ?? [];
    list.push([x + i++ * pitch + inset + gap / 2, y + inset + gap / 2, size - gap, size - gap]);
    byColor.set(ch, list);
  }
  return [...byColor].map(([ch, rs]) => rects(rs, COLORS[ch] ?? "#8b949e"));
}

const box = (x: number, y: number, w: number, h: number, color: string, width: number) =>
  path([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { color, width, closed: true });

/** Size of the repeated copies of the pattern, relative to the first copy. */
const REPEAT_SCALE = 0.75;

/** The active area: the target, the pattern with smaller repeats after it, and what is being checked. */
function active(
  L: Layout, line: string, pattern: readonly string[],
  at?: { j: number; k: number }, mode: "walk" | "conflict" | "match" = "walk",
): Shape[] {
  const { S, x0, targetY, patternY } = L;
  const p = pattern.length;
  // full copies after the first one until the target is covered
  const repeats = Math.ceil(line.length / p) - 1;
  const s = S * REPEAT_SCALE;
  const width = (repeats + 1) * p * S;
  const pad = S * 0.25;
  const all = [x0 - pad, targetY - pad, width + 2 * pad, patternY + S - targetY + 2 * pad] as const;
  // the red wash goes under the cells so their colors stay readable
  // the line splitting the mosaic from the active area only shows while the active area does
  const shapes = [segments([[[0, L.topH], [L.W, L.topH]]], { color: "#30363d" })];
  if (mode === "conflict") shapes.push(rects([all], "#f8514966"));
  shapes.push(...strip(line, x0, targetY, S), ...strip(pattern, x0, patternY, S));
  for (let r = 0; r < repeats; r++) {
    shapes.push(...strip(pattern, x0 + (r + 1) * p * S, patternY, s, S));
  }
  if (at) {
    // the target cell, and the slot of the (first) pattern it has to match
    const hl = mode === "conflict" ? "#ff4040" : "#f0c000";
    shapes.push(box(x0 + at.j * S, targetY, S, S, hl, 4), box(x0 + at.k * S, patternY, S, S, hl, 4));
  }
  if (mode === "conflict") shapes.push(box(...all, "#ff4040", 4));
  if (mode === "match") shapes.push(box(...all, "#7ee787", 4));
  shapes.push(...lengthCounter(L.W * 0.86, L.topH + (L.H - L.topH) * 0.1, 18, p, mode));
  return shapes;
}

/**
 * The pattern length being tried, big, with a caption at (x, y). Text sizes are screen pixels,
 * so `drop` (caption to number, in world units) depends on the part's world scale.
 */
function lengthCounter(x: number, y: number, drop: number, p: number, mode: "walk" | "conflict" | "match"): Shape[] {
  const color = mode === "conflict" ? "#ff4040" : mode === "match" ? "#7ee787" : "#e6edf3";
  return [
    text("pattern length", [x, y], { color: "#8b949e", size: 16 }),
    text(String(p), [x, y + drop], { color, size: 96 }),
  ];
}

/** Barcode i's small tile in the top mosaic: the target over the pattern found for it. */
function tile(L: Layout, i: number, line: string, pattern: readonly string[]): Shape[] {
  const x = L.topX + (i % L.cols) * L.tileW * L.u;
  const y = Math.floor(i / L.cols) * L.tileH * L.u;
  return [...strip(line, x, y, L.u), ...strip(pattern, x, y + L.u, L.u)];
}

/** A trace for shortest() that records each step of barcode i in the active area. */
function walker(viz: Viz, L: Layout, line: string, i: number, n: number): (s: Step) => void {
  let p = 0;
  const label = (what: string) => `barcode ${i + 1}/${n} ${line}  length ${p}  ${what}`;
  const hold = (frames: number, shapes: Shape[], text: string) => {
    for (let f = 0; f < frames; f++) viz.frame(shapes, text);
  };
  return (s) => {
    switch (s.kind) {
      case "try":
        p = s.p;
        hold(HOLD, active(L, line, Array<string>(p).fill("?")), label("try"));
        break;
      case "check":
        if (s.conflict) hold(FLASH, active(L, line, s.pattern, s, "conflict"), label(`conflict at ${s.j}`));
        else hold(HOLD, active(L, line, s.pattern, s), label(`index ${s.j} -> slot ${s.k}`));
        break;
      case "match":
        hold(FLASH, active(L, line, s.pattern, undefined, "match"), label("match"));
        break;
    }
  };
}

export function part1(input: string, viz: Viz = noopViz) {
  const rows = lines(input);
  const L = viz.enabled ? layout(rows) : undefined;
  // an invisible box over the whole world fixes the camera
  if (L) viz.add(rects([[0, 0, L.W, L.H]], "#0000"));
  let sum = 0;
  for (const [i, l] of rows.entries()) {
    const walk = L && i < WALK_LINES;
    const pattern = shortest(l, walk ? walker(viz, L, l, i, rows.length) : undefined);
    sum += pattern.length;
    if (!L) continue;
    viz.add(tile(L, i, l, pattern));
    const last = i === rows.length - 1;
    if (walk || last || (i - WALK_LINES + 1) % FILL_BATCH === 0) viz.frame([], `${i + 1}/${rows.length} barcodes  total ${sum}`);
  }
  viz.final([], `${rows.length} barcodes  total ${sum}`);
  return sum;
}

// ---------- part 2 visualization ----------

/** Pattern lengths whose check is shown index by index; later lengths get one frame each. */
const FULL_WALK_LENGTHS = 3;
/** During the final (matching) length, record every Nth index. */
const FINAL_EVERY = 20;
const MARKER = "#ff7bdb";

type Layout2 = ReturnType<typeof layout2>;

/**
 * The whole target as a grid of 1x1 world cells filling the image, and an overlay over the
 * bottom quarter holding one copy of the pattern (same cell size) and the length counter.
 */
function layout2(n: number, maxP: number) {
  let C = Math.ceil(Math.sqrt(n * ASPECT));
  while (Math.ceil(n / C) > C / ASPECT) C++;
  const W = C, H = C / ASPECT;
  const overlayY = H * 0.75, overlayH = H - overlayY;
  const counterX = W * 0.8; // leaves room for a 4-digit counter
  const pc = Math.floor(counterX - 2); // pattern columns, 1 cell of margin each side
  const prows = Math.ceil(maxP / pc);
  if (prows > overlayH) console.warn(`day 04 viz: a ${maxP}-long pattern needs ${prows} rows, overlay has ${overlayH.toFixed(1)}`);
  return { W, H, C, overlayY, overlayH, counterX, pc, px: 1, py: overlayY + Math.max(0, (overlayH - prows) / 2) };
}

/** An outline around a cell with a cell of room on each side, so it shows at ~6px per cell. */
const cellBox = (x: number, y: number, color: string) => box(x - 1, y - 1, 3, 3, color, 3);

const chunk = (s: string, w: number) => Array.from({ length: Math.ceil(s.length / w) }, (_, i) => s.slice(i * w, (i + 1) * w));

/** One frame's shapes: the pattern in the overlay, highlights, the longest-conflict marker, the counter. */
function overlay2(
  L: Layout2, pattern: readonly string[], p: number, best: { j: number; p: number } | undefined,
  at?: { j: number; k: number }, mode: "walk" | "conflict" | "match" = "walk",
): Shape[] {
  const shapes: Shape[] = [
    grid(chunk(pattern.join(""), L.pc), { x: L.px, y: L.py, colors: COLORS, chars: false, blocks: "" }),
  ];
  if (best) {
    const x = best.j % L.C, y = Math.floor(best.j / L.C);
    // label on a dark backing above the marker (below it on the top rows), kept inside the image.
    // Sizes assume ~6px per cell, as in the 1280x720 export: a 16px character is ~1.6 cells wide.
    const label = `p=${best.p}`;
    const w = label.length * 1.6 + 0.6, h = 3.1;
    const lx = Math.min(Math.max(0, x - w / 2), L.W - w), ly = y >= 5 ? y - 2 - h : y + 3;
    shapes.push(
      cellBox(x, y, MARKER),
      rects([[lx, ly, w, h]], "#0d1117dd"),
      text(label, [lx + 0.3, ly + 0.3], { color: MARKER, size: 16 }),
    );
  }
  if (at) {
    const hl = mode === "conflict" ? "#ff4040" : "#f0c000";
    shapes.push(
      cellBox(at.j % L.C, Math.floor(at.j / L.C), hl),
      cellBox(L.px + (at.k % L.pc), L.py + Math.floor(at.k / L.pc), hl),
    );
  }
  shapes.push(...lengthCounter(L.counterX, L.overlayY + L.overlayH * 0.1, 3, p, mode));
  return shapes;
}

/**
 * A trace for shortest() on the whole input: full walks, one frame per length, then the final walk.
 * `best()` is the longest conflict so far, for the closing frame.
 */
function walker2(viz: Viz, L: Layout2, answer: number) {
  let p = 0;
  let best: { j: number; p: number } | undefined;
  const hold = (frames: number, shapes: Shape[], label: string) => {
    for (let f = 0; f < frames; f++) viz.frame(shapes, label);
  };
  const trace = (s: Step) => {
    const full = p <= FULL_WALK_LENGTHS;
    switch (s.kind) {
      case "try":
        p = s.p;
        if (p <= FULL_WALK_LENGTHS) hold(HOLD, overlay2(L, Array<string>(p).fill("?"), p, best), `length ${p}  try`);
        break;
      case "check":
        if (s.conflict) {
          if (!best || s.j > best.j) best = { j: s.j, p };
          hold(full ? FLASH : 1, overlay2(L, s.pattern, p, best, s, "conflict"), `length ${p}  conflict at ${s.j}`);
        } else if (full || (p === answer && s.j % FINAL_EVERY === 0)) {
          hold(full ? HOLD : 1, overlay2(L, s.pattern, p, best, s), `length ${p}  index ${s.j} -> slot ${s.k}`);
        }
        break;
      case "match":
        hold(FLASH, overlay2(L, s.pattern, p, best, undefined, "match"), `length ${p}  match`);
        break;
    }
  };
  return { trace, best: () => best };
}

export function part2(input: string, viz: Viz = noopViz) {
  const line = lines(input).join('');
  if (!viz.enabled) return shortest(line).length;
  // viz only: solve once up front, to size the overlay and to know which length to walk at the end
  const answer = shortest(line).length;
  const L = layout2(line.length, answer);
  viz.add([
    rects([[0, 0, L.W, L.H]], "#0000"), // fixes the camera
    grid(chunk(line, L.C), { colors: COLORS, chars: false, blocks: "" }),
    rects([[0, L.overlayY, L.W, L.overlayH]], "#0d1117cc"),
  ]);
  const w = walker2(viz, L, answer);
  const pattern = shortest(line, w.trace);
  viz.final(overlay2(L, pattern, pattern.length, w.best(), undefined, "match"), `pattern length ${pattern.length}`);
  return pattern.length;
}
