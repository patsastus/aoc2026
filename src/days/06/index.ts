// Day 06
import { lines } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";
import { key, Grid, type Pos } from "@/lib/grid";

function parse(lines: string[]): Map<number, Set<number>>{
  let result = new Map<number, Set<number>>();
  const link = (a: number, b: number) => {
    if (!result.has(a)) result.set(a, new Set<number>());
    result.get(a)!.add(b);
    if (!result.has(b)) result.set(b, new Set<number>());
    result.get(b)!.add(a);
  }
  for (const l of lines) {
    const [lhs, rhs] = l.split("-");
    const from = Number(lhs);
    const tos = rhs!.split(",").map(Number);
    for (const t of tos) link(from, t);
  }
  return result;
}

function maxDist(n: number, g: Map<number, Set<number>>): number {
  let d = new Map<number, number>([[n, 0]]);
  let dist = 0;
  let maxKey = 0;
  let current = new Set([n]);
  while (current.size > 0) {
    let next = new Set<number>();
    for (const c of current) {
      for (const neighbor of g.get(c)!) {
        if (d.has(neighbor)) continue;
        d.set(neighbor, dist + 1);
        next.add(neighbor);
        maxKey = neighbor;
      }
    }
    dist++;
    current = next;
  }
  return dist - 1;
}

export function part1(input: string, viz: Viz = noopViz) {
  const conns = parse(lines(input));
  let minMaxDist = Infinity;
  let minMaxKey = 0;
  for (const c of conns.keys()) {
    let d = maxDist(c, conns);
    [minMaxDist, minMaxKey] = (d < minMaxDist) ? [d, c] : [minMaxDist, minMaxKey];
  }
  return minMaxKey;
}

type Placement = { anchors: Map<number, Pos>; target: number };

//given example
export const examplePlacement: Placement = {
  anchors: new Map([[1, [11, 20]], [2, [10, 22]], [3, [12, 20]]]),
  target: 7,
};
export const examplePart2 = "12,22";

export const inputPlacement: Placement = {
  anchors: new Map([[1, [47, 30]], [2, [29, 59]], [3, [56, 35]]]),
  target: 2026,
};

//generates the distance from an anchor to every other node
function distance(anchor: number, map: Map<number, Set<number>>): Map<number,number>{
  let result = new Map<number, number>([[anchor,0]]);
  let dist = 0;
  let current = new Set([anchor]);
  while (current.size > 0) {
    let next = new Set<number>();
    for (const c of current) {
      for (const neighbor of map.get(c)!) {
        if (result.has(neighbor)) continue;
        result.set(neighbor, dist + 1);
        next.add(neighbor);
      }
    }
    dist++;
    current = next;
  }
  return result;
}

const manhattanD = (a: Pos, b: Pos) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

//all Positions distance n from p
function diamond(p: Pos, n: number): Pos[]{
  if (n === 0) return [p];
  const pts: Pos[] = [];
  for (let i = 0; i < n; i++){
    pts.push([p[0] + i, p[1] + n - i]);
    pts.push([p[0] + n - i, p[1] - i]);
    pts.push([p[0] - i, p[1] - (n - i)]);
    pts.push([p[0] - (n - i), p[1] + i]);
  }
  return pts;
}

function makeCandidates(map: Map<number, Set<number>>, pl: Placement): Map<number, Pos[]>{
  let candidates = new Map<number, Pos[]>();
  const anchors = [...pl.anchors];
  const ds = anchors.map(([id]) => distance(id, map));
  for (const c of map.keys()) {
    const distToC = ds.map(d => d.get(c))
    const [, first] = anchors[0]!;
    candidates.set(c, diamond(first, distToC[0]!).filter(p => anchors.every(([, a], i) => manhattanD(p,a) === distToC[i])));
  }
  return candidates;
}

export function part2(input: string, viz: Viz = noopViz) {
  const conns = parse(lines(input));
  const pl = inputPlacement;
  const candidates = makeCandidates(conns, pl);
  let grid = new Map<number, Pos>;
  //helpers
  const queue =  [...candidates.keys()].filter(id => !pl.anchors.has(id) && candidates.get(id)!.length === 1);
  const place = (p: Pos, id: number) => {
    grid.set(id, p);
    //update candidate list based on placement: if it's a neighbor to id, places >1 away get removed, others have p removed if it's in candidates
    for (const [other, places] of candidates) {
      if (grid.has(other)) continue;
      const narrowed = conns.get(id)!.has(other) ? places.filter(q => manhattanD(p, q) === 1) : places.filter(q => q[0] !== p[0] || q[1] !== p[1]);
      candidates.set(other, narrowed);
      //if this made other fully constrained (1 possible Pos), add to queue
      if (narrowed.length === 1 && places.length > 1) queue.push(other);
    }
  }
  //end helpers
  for (const [id, p] of pl.anchors) place(p, id);
  while(queue.length > 0) {
    const id = queue.shift()!;
    place(candidates.get(id)![0]!, id);
  }
  return key(...(grid.get(pl.target)!));
}
