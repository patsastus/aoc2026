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

type Eq = { coef: Map<string, number>; rhs: Pos };

export function part2(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const [grid, unresolved] = parse(rows);
  if (grid.has("X")) return key(...grid.get("X")!);
  const solved = new Map<string, Eq>();
  for (const r of unresolved) {
    debugger;
    const eq = toEq(r, grid);
    //remove any solved entries from current equation
    for (const [p, row] of solved) {
      const f = eq.coef.get(p);
      if (f) subtract(eq, row, f);
    }
    //choose a pivot among coefficients
    const pivot = eq.coef.keys().next().value;
    if (pivot === undefined) continue;
    normalize(eq, pivot);
    //remove from all solved equations that contain it
    for (const s of solved.values()) {
      const f = s.coef.get(pivot);
      if (f) subtract(s, eq, f);
    }
    solved.set(pivot, eq);
  }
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
