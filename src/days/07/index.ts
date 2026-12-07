// Day 07
import { lines } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";
import { key, type Pos } from "@/lib/grid"

const AT      = /^([A-Z]+) is at (\d+),(\d+)$/;
const FROM    = /^([A-Z]+) is ([+-]\d+),([+-]\d+) from ([A-Z]+)$/;
const BETWEEN = /^([A-Z]+) is between ([A-Z]+) and ([A-Z]+)$/;

function parse(rules: string[]): [Map<string, Pos>, rules: string[]]{
  let result = new Map<string, Pos>();
  let stalled = 0;
  while (rules.length > 0 && stalled < rules.length) {
    const r = rules.shift()!;
    const matchAt = r.match(AT)
    if (matchAt) {
      const [, label, x, y] = matchAt;
      result.set(label!, [Number(x), Number(y)]);
      stalled = 0;
      continue;
    }
    const matchFrom = r.match(FROM)
    if (matchFrom) {
      const [, label, dx, dy, ref] = matchFrom;
      if (!result.has(ref!)) {
        rules.push(r);
        stalled++;
        continue;
      }
      const [x, y] = result.get(ref!)!;
      result.set(label!, [x + Number(dx), y + Number(dy)]);
      stalled = 0;
      continue;
    }
    const matchBetween = r.match(BETWEEN)
    if (matchBetween) {
      const [, label, ref1, ref2] = matchBetween;
      if (!(result.has(ref1!) && result.has(ref2!))) {
        rules.push(r);
        stalled++;
        continue;
      }
      const [x1, y1] = result.get(ref1!)!;
      const [x2, y2] = result.get(ref2!)!;
      result.set(label!, [Math.floor((x1 + x2) / 2), Math.floor((y1 + y2) / 2)]);
      stalled = 0;
    }
  }
  return [result, rules];
}

export function part1(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const [grid,] = parse(rows);
  return key(...grid.get("SHOVEL")!);
}

export function part2(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const [grid, unresolved] = parse(rows);

  return key(...grid.get("X")!);
}
