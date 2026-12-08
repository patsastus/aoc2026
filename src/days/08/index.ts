// Day 08
import { lines } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";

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
  while (seed.length < start + len) {
    seed = step(seed, n);
    n++;
  }
  return seed.slice(start-1, start+len-1);
}

//returns which seed character the given index maps to
function backToSeed(index: number, seed: string): string {
  let i = index;
  while (i >= seed.length) {
    let step = 1;
    while (seed.length + step * (step + 1) / 2 <= i) { step++ };
    // the block containing i ends at seed.length + step(step+1)/2 - 1, and has copies from places [2step-2 ... step-1] at the end.
    const end = seed.length + step * (step + 1) / 2 - 1;
    const rel = i - end; // where it sits relative to the end of the block
    i = step - rel - 1; //this is the index it copied: repeat search for this new index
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
  for (let i = 0; i < len; i++){
    result[i] = backToSeed(padding + start + i - 1, seed);
  }
  return result.join("");
}
