// Day 09
import { lines } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";
import { add,sub,  key, Grid, DIRS4, type Pos, unkey } from "@/lib/grid";

type Junction = [Pos, Pos];
const [N, E, S, W] = DIRS4 as [Pos, Pos, Pos, Pos]
const cardinal = (d: Pos): Pos => DIRS4.find(([x, y]) => x === d[0] && y === d[1])!;
const costs = new Map<string, number>([["|", 2], ["-", 3], ["F", 5], ["7", 7], ["L", 11], ["J", 13]]);
const factors = [1, 1000];
const junctions = new Map<string, Junction>([
  ["|", [N, S]],
  ["-", [E, W]],
  ["F", [E, S]],
  ["7", [S, W]],
  ["L", [N, E]],
  ["J", [N, W]]
]);

function set(map: Grid, x: number, y:number, dirs: Pos[]){
  for (const [key, [a, b]] of junctions) {
    if (dirs.includes(a) && dirs.includes(b)) {
      map.set(x, y, key);
      return;
    }
  }
}

//returns the list of directions from DIR4 where linked and free nodes are
function getNeihgbors(g: Grid, x:number, y:number): [Pos[], Pos[]]{
  let linked: Array<Pos> = [];
  let free: Array<Pos> = [];
  for (const d of DIRS4) {
    const n = g.get(x + d[0], y + d[1]);
    if (n === undefined || n === "#") continue;
    if (n === ".") {
      free.push(d);
      continue;
    }
    if (junctions.get(n)!.some(p => p[0] === -d[0] && p[1] === -d[1])) {
      linked.push(d);
      continue;
    }
  }
  return [linked, free];
}

function fill(g: Grid) {
  let unchanged = 0;
  while (unchanged < g.height * g.width) {
    unchanged = 0;
    for (let y = 0; y < g.height; y++) {
      for (let x = 0; x < g.width; x++) {
        const c = g.get(x, y)!;
        if (c !== ".") {
          unchanged++;
          continue;
        }
        let [linked, free] = getNeihgbors(g, x, y);
        if (linked.length === 2) {
          set(g, x, y, linked);
        } else if (linked.length + free.length === 2) {
          set(g, x, y, linked.concat(free));
        } else {
          unchanged++;
        }
      }
    }
  }
}

function calculateCost(g: Grid): number{
  let cost = 0;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const c = costs.get(g.get(x, y)!);
      if (c !== undefined) {
        cost += c * (1 + x * factors[1]! + y * factors[0]!);
      }
    }
  }
  return cost;
}

export function part1(input: string, viz: Viz = noopViz) {
  const board = new Grid(input);
  fill(board);
  console.log(board.toString());
  console.log("Unfilled: " + board.cells.reduce((acc, v) => acc + v.filter(k => k === ".").length, 0));
  return calculateCost(board);
}

function loopLength(g: Grid, p: Pos): number | undefined{
  let d = junctions.get(g.get(p[0], p[1])!)![0]!;
  let len = 1;
  let next = [p[0] + d[0], p[1] + d[1]];
  while (!(next[0] === p[0] && next[1] === p[1])) {
    let newD = junctions.get(g.get(next[0]!, next[1]!)!)!.filter((k) => !(k[0] === -d[0] && k[1] === -d[1]))[0];
    if (newD === undefined) return undefined;
    d = newD;
    next = [next[0]! + d[0], next[1]! + d[1]];
    len++;
  }
  return len;
}

type Node = [pos: string, back: Pos, options: Pos[]];

//check cutoff empties every NUM path lengths
const NUM = 10;

// true if placing at p (walk heading to head) can't lead to a full loop
function badPlacement(g: Grid, path: Node[], p: Pos, head: Pos, empties: number): boolean {
  return strandsNeighbor(g, p, head) || (path.length % NUM === 0  && cutsOff(g, p, head, empties - path.length));
}

function backtrack(g: Grid, path: Node[], empty: number): [next: Pos, d: Pos] | undefined {
  while (path.length > 0) {
    const [k, back, options] = path.at(-1)!;
    const pos = unkey(k);
    const d = options.pop();
    if (d === undefined) {    //no options left, go back
      g.set(pos[0], pos[1], ".");
      path.pop();
      continue;
    }
    set(g, pos[0], pos[1], [back, d]);
    const next = add(pos, d);
    if (badPlacement(g, path, pos, next, empty)) continue;   // bad option, try the next one
    return [next, d];
  }
  return undefined;
}

//start is a position with one linked and 2-3 free neighbors
function tryFill(g: Grid, start: Pos, nonObstacles: number): Node[] {
  let path: Node[] = [];
  const empties = g.findAll(".").length;
  //choose starting direction: from the linked to one of the frees
  let [linked, free] = getNeihgbors(g, start[0], start[1]);
  let d = free.pop()!
  set(g, start[0], start[1], [linked[0]!, d]);
  path.push([key(start[0], start[1]),linked[0]!, free]);
  let next = add(start, d);
  // progress logging
  let it = 0, maxDepth = 0;
  const t0 = performance.now();
  while (true) {
    maxDepth = Math.max(maxDepth, path.length);
    if (++it % 1_000_000 === 0) {
      const open = g.findAll(".");
      const dead = open.filter(([x, y]) => {
        if (x === next[0] && y === next[1]) return false;
        const [l, f] = getNeihgbors(g, x, y);
        return l.length + f.length < 2 || l.length > 2;
      }).length;
      console.log(`${it} iters, ${((performance.now() - t0) / 1000).toFixed(1)}s, depth ${path.length}, max ${maxDepth}, "." left ${open.length}, dead ${dead}, next ${next}`);
    }
    if (key(next[0], next[1]) === key(start[0], start[1])) {
      if (path.length === empties && loopLength(g, start) === nonObstacles) return path;
      const r = backtrack(g, path, empties);
      if (r === undefined) return [];
      [next, d] = r;
      continue;
    }
    const current = g.get(next[0], next[1])!;
    const back = DIRS4[(DIRS4.indexOf(d) + 2) % 4]!;
    const j = junctions.get(current);
    if (j !== undefined) {
      const out = junctions.get(current)!.filter(k => k != back);
      if (out.length !== 1) {
        const r = backtrack(g, path, empties);
        if (r === undefined) return [];
        [next, d] = r;
        continue;
      }
      d = out[0]!;
      next = add(next, d);
      continue;
    }
    [linked, free] = getNeihgbors(g, next[0], next[1]).map(arr => arr.filter(x => x !== back)) as [Pos[], Pos[]];
    if (linked.length > 1) {
      const temp = backtrack(g, path, empties);
      if (temp === undefined) return [];
      [next, d] = temp;
    }
    else if (linked.length === 1) {
      d = linked[0]!;
      path.push([key(next[0], next[1]), back, []]);
      set(g, next[0], next[1], [back, d]);
      if (badPlacement(g, path, next, add(next, d), empties)) {
        const temp = backtrack(g, path, empties);
        if (temp === undefined) return [];
        [next, d] = temp;
      } else {
        next = add(next, d);
      }
    }
    else if (free.length > 0) {
      d = free.pop()!;
      path.push([key(next[0], next[1]), back, free]);
      set(g, next[0], next[1], [back, d]);
      if (badPlacement(g, path, next, add(next, d), empties)) {
        const temp = backtrack(g, path, empties);
        if (temp === undefined) return [];
        [next, d] = temp;
      } else {
        next = add(next, d);
      }
    }
    else {
      const temp = backtrack(g, path, empties);
      if (temp === undefined) return [];
      [next, d] = temp;
    }
  }
}

function fillAll(g: Grid) {
  const nonObstacles = g.cells.reduce((acc, v) => acc + v.filter(k => k !== "#").length, 0);
  let start: Pos | undefined = undefined;
  let open = g.findAll(".");
  while (start === undefined) {
    start = open.shift()!;
    let [linked, ] = getNeihgbors(g, start[0], start[1]);
    if (linked.length != 1) start = undefined;
  }
  tryFill(g, start, nonObstacles);
}

function strandsNeighbor(g: Grid, p: Pos, head: Pos): boolean {
  for (const dd of DIRS4) {
    const [x, y] = add(p, dd);
    if (g.get(x, y) !== "." || (x === head[0] && y === head[1])) continue;
    const [l, f] = getNeihgbors(g, x, y);
    if (l.length + f.length < 2 || l.length > 2) return true; //impossible to fill
  }
  return false;
}
// true if some "." can no longer be reached from head
function cutsOff(g: Grid, p: Pos, head: Pos, empty: number): boolean {
  const seen = new Set([key(p[0], p[1]), key(head[0], head[1])]);
  const stack: Pos[] = [head];
  let dots = 0;
  while (stack.length > 0) { //loop starting at candidate head, checking how many "." nodes can be reached in a pseudo-flood-fill
    const q = stack.pop()!;
    const c = g.get(q[0], q[1])!;
    if (c === ".") dots++;
    const [linked, free] = getNeihgbors(g, q[0], q[1]);
    let dirs = linked.concat(free);
    if (c !== ".") dirs = dirs.filter(d => junctions.get(c)!.includes(d)); //junctions only include their allowed directions, dots allow all
    for (const d of dirs) {
      const n = add(q, d);
      if (seen.has(key(n[0], n[1]))) continue;
      seen.add(key(n[0], n[1]));
      stack.push(n);
    }
  }
  return dots < empty;
}


export function part2(input: string, viz: Viz = noopViz) {
  const board = new Grid(input);
  fill(board);
  fillAll(board);
  console.log(board.toString());
  return calculateCost(board);
}
