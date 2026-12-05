// Day 05
import { lines } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";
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

function generate(values: Set<string>, ops: Op[]): Set<string>{
  let next = new Set<string>();
  for (const v of values) for (const o of ops) next.add(o(v));
  return next;
}

export function part1(input: string, viz: Viz = noopViz) {
  const btns = input.trim().split(' ')!;
  const ops: Op[] = parse(btns.map(s => s.slice(1, -1)));
  let v0: Set<string> = new Set<string>(["0"]);
  let v1 = generate(v0, ops);
  let v2 = generate(v1, ops);
  let v3 = generate(v2, ops);
  return [...(v0.union(v1).union(v2).union(v3).values())].reduce((acc,v) => acc + Number(v), 0);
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
  while (true) {
    const next = generate(results, ops);
    if (next.size === results.size) break;
    results = results.union(next);
  }
  return [...(results.values())].reduce((acc,v) => acc + Number(v), 0);
}
