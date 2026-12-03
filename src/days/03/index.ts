// Day 03
import { grid as gridShape, noopViz, path, type Viz } from "@/viz";
import { type Pos, Grid } from "@/lib/grid";

function isFilled(p: Pos, g: Grid): boolean{
  return g.get(...p) === "#";
}

function corners(p: Pos, n: number): Pos[]{
  const [x, y] = p;
  return [
    [x + n, y],
    [x + n, y + n],
    [x, y + n],
  ];
}

//starting from top(left) corner, n steps right, m steps down
function corners2(p: Pos, n: number, m: number): Pos[]{
  const [x, y] = p;
  return [
    [x + n, y + m],
    [x + n - m, y + n + m],
    [x - m, y + n],
  ];
}

// ---------- visualization ----------

/** Cell centers of p and its corners, in drawing order. Corners must go around the square. */
const outline = (p: Pos, cs: Pos[]) => [p, ...cs].map(([x, y]) => [x + 0.5, y + 0.5] as const);

/** The map as '#' (white) and '.' (gray) characters, kept on screen under every later frame. */
function showMap(g: Grid, viz: Viz) {
  viz.add(gridShape(g.cells, { colors: { "#": "#e6edf3", ".": "#6e7681" }, blocks: "" }));
  viz.frame([], "map");
}

/** A found square: its top corner (x, y), side n right / m down, and the map size. */
type Hit = { x: number; y: number; n: number; m: number; w: number; h: number };

/** 0..1 -> a green: hue 85 (yellow-green) to 165 (teal-green). Out-of-range values are clamped. */
const green = (t: number) => `hsla(${85 + 80 * Math.min(1, Math.max(0, t))}, 70%, 55%, 0.5)`;

/** Ways to turn a hit into 0..1 for green(). Pick one with COLOR=<name> bun run viz 3 ... */
const colorRules: Record<string, (h: Hit) => number> = {
  x: (h) => h.x / Math.max(1, h.w - 1),
  y: (h) => h.y / Math.max(1, h.h - 1),
  angle: (h) => Math.atan2(h.m, h.n) / (Math.PI / 2), // 0 = upright, near 1 = almost a quarter turn
  size: (h) => Math.hypot(h.n, h.m) / Math.min(h.w, h.h),
  xy: (h) => (h.x / h.w + h.y / h.h) / 2,
};

const ruleName = process.env.COLOR ?? "angle";
if (!(ruleName in colorRules)) {
  console.warn(`Unknown COLOR=${ruleName}, using angle. Rules: ${Object.keys(colorRules).join(" ")}`);
}
const colorRule = colorRules[ruleName] ?? colorRules.angle!;

/**
 * Which checks get a red outline. Pick with CHECKS=<value> bun run viz 3 ...
 * all: every check. A number N: only the checks from the first N trees, then hits only.
 */
const checksEnv = process.env.CHECKS ?? "all";
const checkTrees = checksEnv === "all" ? Infinity : Number(checksEnv);
if (!(checkTrees >= 0)) console.warn(`Unknown CHECKS=${checksEnv}, using all. Use all or a number of trees.`);

/** Whether checks from the `tree`th tree checked (1-based) get a red outline. */
const showsCheck = (tree: number) => !(checkTrees >= 0) || tree <= checkTrees;

/**
 * A faint red outline for the check when `process` is true; a found square flashes,
 * then stays as an outline colored by colorRule.
 */
function showCheck(viz: Viz, g: Grid, p: Pos, n: number, m: number, cs: Pos[], found: boolean, label: string, process: boolean) {
  if (process) viz.frame(() => path(outline(p, cs), { color: "#f8514988", width: 1.5, closed: true }), label);
  if (!found || !viz.enabled) return;
  const o = outline(p, cs);
  viz.final(path(o, { color: "#7ee787", width: 4, closed: true }), `found: ${label}`);
  const color = green(colorRule({ x: p[0], y: p[1], n, m, w: g.width, h: g.height }));
  viz.add(path(o, { color, width: 1.2, closed: true }));
}


export function part1(input: string, viz: Viz = noopViz) {
  const grid = new Grid(input);
  let squares = 0;
  let trees = 0; // viz only: how many trees have had a check so far
  showMap(grid, viz);
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const p: Pos = [x, y];
      if (!isFilled(p, grid)) continue;
      const maxN = Math.min(grid.width - x - 1, grid.height - y - 1)
      if (maxN > 0) trees++;
      for (let n = 1; n <= maxN; n++){
        const cs = corners(p, n);
        const found = cs.every((c) => isFilled(c, grid));
        if (found) squares++;
        showCheck(viz, grid, p, n, 0, cs, found, `(${x},${y}) n=${n}`, showsCheck(trees));
      }
    }
  }
  viz.final([], `${squares} squares`);
  return squares;
}

export function part2(input: string, viz: Viz = noopViz) {
  const grid = new Grid(input);
   let squares = 0;
  let trees = 0; // viz only: how many trees have had a check so far
  showMap(grid, viz);
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const p: Pos = [x, y];
      if (!isFilled(p, grid)) continue;
      const maxN = Math.min(grid.width - x - 1, grid.height - y - 1)
      if (maxN > 0) trees++;
      for (let n = 1; n <= maxN; n++) {
        for (let m = 0; m <= x && n + m <= grid.height - y - 1; m++){
          const cs = corners2(p, n, m);
          const found = cs.every((c) => isFilled(c, grid));
          if (found) squares++;
          showCheck(viz, grid, p, n, m, cs, found, `(${x},${y}) n=${n} m=${m}`, showsCheck(trees));
        }
      }
    }
  }
  viz.final([], `${squares} squares`);
  return squares;
}
