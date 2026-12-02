// Day 02
import { lines } from "@/lib/input";
import { DIRS4, type Pos } from "@/lib/grid";
import { cells, noopViz, type Viz } from "@/viz";

const WAYPOINTS = "roygbv"

function distance(current: string, target: string): number {
  const n = WAYPOINTS.length
  const d = (WAYPOINTS.indexOf(target) - WAYPOINTS.indexOf(current) + n) % n;
  return d === 0 ? n : d;
}

export function part1(input: string, viz: Viz = noopViz) {

  const program = Array.from(input.trimEnd());
  let current = "r";
  let sum = 0;
  for (const x of program) {
    sum += distance(current, x);
    current = x;
  }
  if (viz.enabled) recordSpiral(program, viz);
  return sum;
}

export function part2(input: string, viz: Viz = noopViz) {
  let m = new Map<string, number>();
  const program = Array.from(input.trimEnd());
  function use(counts: Map<string, number>, ch: string) {
    const remain = counts.get(ch)! - 1;
    if (remain === 0) counts.delete(ch);
    else counts.set(ch, remain);
  }
  for (const x of program) m.set(x, (m.get(x) ?? 0) + 1);
  let current = "r";
  let sum = 0;
  const route: string[] = []; // stops in the order part 2 picked them, for the visualization
  while (m.size > 0) {
    const next = [...m.keys()].sort((a, b) => distance(current, b) - distance(current, a))[0]!;
    sum += distance(current, next);
    use(m, next);
    route.push(next);
    current = next;
  }
  if (viz.enabled) recordSpiral(route, viz);
  return sum;
}

// ---------- visualization: the route laid out on a spiral ----------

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

const COLORS: Record<string, string> = {
  r: "#f85149", o: "#f0883e", y: "#f0c000", g: "#3fb950", b: "#58a6ff", v: "#bc8cff",
};
const PASSED_ALPHA = "40"; // waypoints passed through are drawn faint, stops at full color

/**
 * Walks `stops` (the order the calling part chose) from "r", placing every waypoint
 * passed on a spiral from the center. Stops are bright, waypoints passed through are faint.
 * One frame per step: each step adds its cell with viz.add(), and the frame itself
 * only carries the white marker for the current position.
 */
function recordSpiral(stops: string[], viz: Viz) {
  const pos = spiral();
  let current = "r";
  let head = pos.next().value!;
  viz.add(cells([head], COLORS[current]!)); // the start

  let steps = 0;
  stops.forEach((next, i) => {
    viz.sync(); // one sync point per stop, so the export lines the parts up stop by stop
    const d = distance(current, next);
    let at = WAYPOINTS.indexOf(current);
    for (let k = 1; k <= d; k++) {
      at = (at + 1) % WAYPOINTS.length;
      head = pos.next().value!;
      const color = COLORS[WAYPOINTS[at]!]!;
      viz.add(cells([head], k === d ? color : color + PASSED_ALPHA));
      steps++;
      viz.frame(cells([head], "#ffffff"), `stop ${i + 1}/${stops.length}, step ${steps}`);
    }
    current = next;
  });
  viz.final(cells([head], "#ffffff"), `${stops.length} stops, ${steps} steps`);
}
