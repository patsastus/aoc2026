// Day 08
import { lines } from "@/lib/input";
import { DIRS4, type Pos } from "@/lib/grid";
import { cells, grid, lines as segments, noopViz, path, points, text, type Shape, type Viz } from "@/viz";

function step(s: string, n: number): string {
  const addition = s.slice(n - 1, 2 * n - 1);
  return s + [...addition].reverse().join("");
}

export function part1(input: string, viz: Viz = noopViz) {
  const rows = lines(input);
  let seed = rows[0]!.split(" ")[1]!;
  const start = Number(rows[1]!.split(" ")[2]!);
  const len = Number(rows[2]!.split(" ")[2]!);
  let n = 1;
  if (viz.enabled) viz.add(seed.split("").map((ch, i) => letter(ch, i)));
  while (seed.length < start + len) {
    if (viz.enabled) recordStep(seed, n, viz);
    seed = step(seed, n);
    n++;
  }
  if (viz.enabled) recordPassword(seed, start, len, viz);
  return seed.slice(start-1, start+len-1);
}

//returns which seed character the given index maps to
function backToSeed(index: number, seed: string, onHop?: (hop: Hop) => void): string {
  let i = index;
  while (i >= seed.length) {
    let step = 1;
    while (seed.length + step * (step + 1) / 2 <= i) { step++ };
    // the block containing i ends at seed.length + step(step+1)/2 - 1, and has copies from places [2step-2 ... step-1] at the end.
    const end = seed.length + step * (step + 1) / 2 - 1;
    const rel = i - end; // where it sits relative to the end of the block
    const next = step - rel - 1; //this is the index it copied: repeat search for this new index
    onHop?.({ i, step, end, rel, next });
    i = next;
  }
  return seed[i]!;
}

export function part2(input: string, viz: Viz = noopViz) {
  const padding = 100000000000000;
  const rows = lines(input);
  let seed = rows[0]!.split(" ")[1]!;
  const start = Number(rows[1]!.split(" ")[2]!);
  const len = Number(rows[2]!.split(" ")[2]!);
  const result = new Array<string>(len);
  const traces: Trace[] = [];
  for (let i = 0; i < len; i++){
    const hops: Hop[] = [];
    result[i] = backToSeed(padding + start + i - 1, seed, viz.enabled ? (hop) => hops.push(hop) : undefined);
    traces.push({ index: padding + start + i - 1, hops, letter: result[i]! });
  }
  if (viz.enabled) recordTraces(traces, seed, padding + start + len - 1, viz);
  return result.join("");
}

// ---------- visualization: the string growing on a spiral ----------

/** Grid positions spiraling outward from (0, 0): right 1, down 1, left 2, up 2, right 3, ... */
function* spiral(): Generator<Pos> {
  let x = 0, y = 0, d = 1; // DIRS4[1] is right
  yield [x, y];
  for (let len = 1; ; len++) {
    for (let turn = 0; turn < 2; turn++, d = (d + 1) % 4) {
      const [dx, dy] = DIRS4[d]!;
      for (let i = 0; i < len; i++) yield [(x += dx), (y += dy)];
    }
  }
}

/** Spiral position of every string index, filled on demand. */
const spiralPos: Pos[] = [];
const spiralGen = spiral();
function at(i: number): Pos {
  while (spiralPos.length <= i) spiralPos.push(spiralGen.next().value!);
  return spiralPos[i]!;
}

/** One character at string index `i`; letters get the grid's auto colors unless `color` is given. */
function letter(ch: string, i: number, color?: string) {
  const [x, y] = at(i);
  return grid([ch], { x, y, colors: color ? { [ch]: color } : {} });
}

const WHITE = [0xff, 0xff, 0xff];
const GREEN = [0x3f, 0xb9, 0x50];
const DARK = "#0d1117"; // letters on highlighted cells

/** t = 0 gives white, t = 1 green. */
function gradient(t: number): string {
  return "#" + WHITE.map((w, c) => Math.round(w + (GREEN[c]! - w) * t).toString(16).padStart(2, "0")).join("");
}

/**
 * Two frames per step: first the source slice shaded white to green, then the reversed copy
 * at the end shaded green to white, so each copied letter has the same shade as its source.
 * The new letters are then added permanently.
 */
function recordStep(s: string, n: number, viz: Viz) {
  const from = n - 1;
  const copy = [...s.slice(from, from + n)].reverse();
  const t = (k: number) => (n === 1 ? 1 : k / (n - 1));
  viz.frame(
    () => [...s.slice(from, from + n)].flatMap((ch, k) => [cells([at(from + k)], gradient(t(k))), letter(ch, from + k, DARK)]),
    `step ${n}: source ${from}..${from + n - 1}`,
  );
  viz.frame(
    () => copy.flatMap((ch, k) => [cells([at(s.length + k)], gradient(1 - t(k))), letter(ch, s.length + k, DARK)]),
    `step ${n}: reversed copy to ${s.length}..${s.length + n - 1}, length ${s.length + n}`,
  );
  viz.add(copy.map((ch, k) => letter(ch, s.length + k)));
}

/** End state: the password highlighted. */
function recordPassword(s: string, start: number, len: number, viz: Viz) {
  viz.final(() => {
    const shapes = [];
    for (let i = start - 1; i < start - 1 + len; i++) {
      shapes.push(cells([at(i)], "#f0c000"), letter(s[i]!, i, DARK));
    }
    return shapes;
  }, `password: ${s.slice(start - 1, start - 1 + len)} (length ${s.length})`);
}

// ---------- visualization: tracing each password index back to the seed ----------

/** One iteration of backToSeed: index i sits in the block of `step` letters ending at `end`. */
interface Hop { i: number; step: number; end: number; rel: number; next: number }
interface Trace { index: number; hops: Hop[]; letter: string }

const W = 100; // width of every line, in world units
const TOP = 0; // y of the full-string line
const ROW0 = 9, ROW_GAP = 6; // y of the first block row, and the spacing between rows
const BOX = 4, BOX_GAP = 2;
const FONT = 1.2;

const AXIS = "#8b949e", SEED = "#3fb950", DOT = "#f0c000", CARET = "#58a6ff", JUMP = "#f0883e", LABEL = "#e6edf3";
const DIM = "50"; // alpha suffix for rows of hops already done
const PATH = "90"; // alpha suffix for the path through hops already done, kept easier to follow than the rows

/** A caret under the line at (x, y). */
const caret = (x: number, y: number, color: string) =>
  path([[x - 0.5, y + 1.2], [x, y + 0.3], [x + 0.5, y + 1.2]], { color, width: 2 });

/** Approximate width of a label (monospace glyphs are ~0.6 em wide). */
const textWidth = (t: string) => t.length * FONT * 0.6;
/** Shifts a label's left edge so the label stays within [0, W]. */
const fit = (x: number, t: string) => Math.min(Math.max(x, 0), W - textWidth(t));
/** Text with its right edge at x. */
const textRight = (t: string, x: number, y: number, color = LABEL) =>
  text(t, [x - textWidth(t), y], { color, size: FONT, world: true });
const label = (t: string, x: number, y: number, color = LABEL) => text(t, [x, y], { color, size: FONT, world: true });

/**
 * The full string on a log axis at the top, one zoomed row per hop below it, and the
 * password boxes at the bottom. Each password character is traced in turn: dot at its index,
 * carets around its block, the block zoomed into a new row with the index's offset from the
 * block end, and a line back up to the index it was copied from. Repeats until the index
 * lands in the seed, whose letter then fills the box.
 */
function recordTraces(traces: Trace[], seed: string, last: number, viz: Viz) {
  const logMax = Math.log10(last + 1);
  const lx = (i: number) => (W * Math.log10(i + 1)) / logMax;
  const rowY = (h: number) => ROW0 + ROW_GAP * h;
  const boxY = rowY(Math.max(...traces.map((t) => t.hops.length))) + 2;
  const boxX = (k: number) => (W - traces.length * (BOX + BOX_GAP) + BOX_GAP) / 2 + k * (BOX + BOX_GAP);
  /** Position of index j in a block row, stretched to the full width. */
  const bx = (hop: Hop, j: number) => (hop.step === 1 ? W : (W * (j - (hop.end - hop.step + 1))) / (hop.step - 1));

  // static: the axis with a tick at every power of ten, the seed region, the empty boxes
  const ticks: Shape[] = [];
  for (let p = 0; p <= Math.floor(logMax); p++) {
    const x = lx(10 ** p - 1);
    ticks.push(segments([[[x, TOP - 0.6], [x, TOP]]], { color: AXIS }));
    if (p % 2 === 0) ticks.push(label(`1e${p}`, fit(x - textWidth(`1e${p}`) / 2, `1e${p}`), TOP - 2.2, AXIS));
  }
  viz.add([
    segments([[[0, TOP], [W, TOP]]], { color: AXIS, width: 2 }),
    segments([[[0, TOP], [lx(seed.length - 1), TOP]]], { color: SEED, width: 5 }),
    ...ticks,
    ...traces.map((_, k) => box(boxX(k), boxY, AXIS)),
  ]);

  traces.forEach((trace, k) => {
    viz.sync();
    const done: Shape[] = []; // hops already finished, drawn dim
    const char = `char ${k + 1}/${traces.length}`;
    const indexLabel = `index ${trace.index}`;
    const labelX = fit(boxX(k) + BOX / 2 - textWidth(indexLabel) / 2, indexLabel);
    const highlight = [box(boxX(k), boxY, DOT), label(indexLabel, labelX, boxY + BOX + 2.4)];
    const topDot = (i: number, color = DOT) => [
      points([[lx(i), TOP]], { color, size: 6 }),
      label(String(i), fit(lx(i) - textWidth(String(i)) / 2, String(i)), TOP - 4.4, color),
    ];

    // the index on the full string, linked to its box
    const first = trace.hops[0]?.i ?? trace.index;
    const start = segments([[[boxX(k) + BOX / 2, boxY], [lx(first), TOP]]], { color: JUMP, width: 2 });
    viz.frame([...highlight, start, ...topDot(first, JUMP)], `${char}: index ${trace.index}`);
    done.push(segments([[[boxX(k) + BOX / 2, boxY], [lx(first), TOP]]], { color: JUMP + PATH }));

    trace.hops.forEach((hop, h) => {
      const from = hop.end - hop.step + 1;
      const y = rowY(h);
      const now = (...extra: Shape[]) => [...done, ...highlight, ...topDot(hop.i), ...extra];
      const where = `${char}, hop ${h + 1}`;

      // the block zoomed into a new row, its ends linked to where they sit on the full string
      const row = [
        segments([[[0, y], [W, y]]], { color: AXIS, width: 2 }),
        caret(0, y, CARET),
        caret(W, y, CARET),
        label(String(from), 0, y + 1.5),
        textRight(String(hop.end), W, y + 1.5),
        label(`block ${hop.step}`, 0, y - 1.8, CARET),
      ];
      const zoom = segments([[[0, y], [lx(from), TOP]], [[W, y], [lx(hop.end), TOP]]], { color: CARET });
      viz.frame(now(...row, zoom), `${where}: ${hop.i} is in block ${hop.step}, ${from}..${hop.end}`);

      // the index's place in the block, linked to the index on the full string
      const x = bx(hop, hop.i);
      const rel = `rel ${hop.rel}`;
      const relLabel = x > W - textWidth(rel) - 1 ? textRight(rel, x - 0.8, y - 1.8, DOT) : label(rel, x + 0.8, y - 1.8, DOT);
      const down = segments([[[lx(hop.i), TOP], [x, y]]], { color: DOT, width: 2 });
      const rowDot = [down, points([[x, y]], { color: DOT, size: 6 }), relLabel];
      viz.frame(now(...row, zoom, ...rowDot), `${where}: ${-hop.rel} from the block end`);

      // the index it was copied from, back on the full string
      const jump = segments([[[x, y], [lx(hop.next), TOP]]], { color: JUMP, width: 2 });
      viz.frame(
        [...now(...row, ...rowDot, jump), ...topDot(hop.next, JUMP)],
        `${where}: copied from ${hop.step} - (${hop.rel}) - 1 = ${hop.next}`,
      );

      done.push(
        segments([[[0, y], [W, y]]], { color: AXIS + DIM, width: 2 }),
        label(`block ${hop.step}`, 0, y - 1.8, CARET + DIM),
        segments([[[lx(hop.i), TOP], [x, y]]], { color: DOT + PATH }),
        segments([[[x, y], [lx(hop.next), TOP]]], { color: JUMP + PATH }),
        points([[x, y]], { color: DOT + PATH, size: 4 }),
        points([[lx(hop.i), TOP]], { color: DOT + PATH, size: 4 }),
      );
    });

    // landed in the seed: its letter fills the box
    const i = trace.hops.at(-1)?.next ?? trace.index;
    const cx = boxX(k) + BOX / 2;
    viz.frame(
      [...done, ...highlight, ...topDot(i, SEED), segments([[[lx(i), TOP], [cx, boxY]]], { color: SEED, width: 2 }),
        label(`seed[${i}] = ${trace.letter}`, lx(i) + 1, TOP + 1.2, SEED)],
      `${char}: seed[${i}] = ${trace.letter}`,
    );
    const hops = `${trace.hops.length} hop${trace.hops.length === 1 ? "" : "s"}`;
    viz.add([
      text(trace.letter, [cx - 0.9, boxY + 0.6], { color: SEED, size: 3, world: true }),
      label(hops, cx - textWidth(hops) / 2, boxY + BOX + 0.6, AXIS),
    ]);
  });
  // every trace's path at once: box up to its index, then down to each block row and back up
  const rows = Math.max(...traces.map((t) => t.hops.length));
  const all: Shape[] = Array.from({ length: rows }, (_, h) => segments([[[0, rowY(h)], [W, rowY(h)]]], { color: AXIS + DIM, width: 2 }));
  traces.forEach((trace, k) => {
    const first = trace.hops[0]?.i ?? trace.index;
    all.push(segments([[[boxX(k) + BOX / 2, boxY], [lx(first), TOP]]], { color: JUMP + PATH }));
    trace.hops.forEach((hop, h) => {
      const x = bx(hop, hop.i);
      all.push(
        segments([[[lx(hop.i), TOP], [x, rowY(h)]]], { color: DOT + PATH }),
        segments([[[x, rowY(h)], [lx(hop.next), TOP]]], { color: JUMP + PATH }),
      );
    });
  });
  viz.final(all, `password: ${traces.map((t) => t.letter).join("")}`);
}

const box = (x: number, y: number, color: string) =>
  path([[x, y], [x + BOX, y], [x + BOX, y + BOX], [x, y + BOX]], { color, width: 2, closed: true });
