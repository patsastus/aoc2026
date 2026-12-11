// Day 11
import { lines } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";

const START = 2026;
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
type Range = { lo: bigint; hi: bigint; count: number };

//applies an op to a Range of numbers: "+" shifts by op.n, "-" flips hi and lo around op.n
function applyOp(r: Range, op: Op){
  if (op.kind === "+") {
    r.lo += BigInt(op.n);
    r.hi += BigInt(op.n);
  } else {
    const [low, high] = [r.lo, r.hi];
    r.lo = BigInt(op.n) - high + BigInt(1);
    r.hi = BigInt(op.n) - low + BigInt(1);
  }
}

//splits a range at the conditional into [pass, fail]
function splitRange(r: Range, cond: Op["cond"]): [Range | undefined, Range | undefined]{
  const l = BigInt(cond!.limit)
  if (cond!.cmp === ">") {
    if (l < r.lo) return [r, undefined];
    if (l >= r.lo && l < r.hi - BigInt(1)) {
      return [
        {lo: l+BigInt(1), hi: r.hi, count: r.count},//pass
        {lo: r.lo, hi: l+BigInt(1), count: r.count} //fail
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

}

export function part2(input: string, viz: Viz = noopViz) {
  const rows = lines(input.trim());
  const ops: Op[] = rows.map(p => parse(p));
  let r: Range[] = [{ lo: -(10n ** 20n), hi: 10n ** 20n, count: 1 }];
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
  }
  const result = r.find(p => p.lo >= BigInt(START) && p.hi < BigInt(START))?.count;
  return result;
}
