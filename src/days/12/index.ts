// Day 12
import { add, inbds, keyP, unkey, DIRS4, type Pos } from "@/lib/grid";
import { MinHeap } from "@/lib/heap";
import { blocks } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";

type Room = {
  label: string;
  recursive: string[];
  mundane: string[];
  dist: number[][];
};
const N = 0,
  E = 1,
  S = 2,
  W = 3;
type Side = typeof N | typeof E | typeof S | typeof W;

//
function checkRecursiveExits(
  name: string,
  rooms: Map<string, Room>,
): number[][] {
  const g = expand(name, rooms, 1);
  const n = g.length;
  const open = (x: number, y: number) => g[y]?.[x] === ".";

  // openings per side, N E S W
  const idx = [...Array(n).keys()];
  const sides: Pos[][] = [
    idx.map((i): Pos => [i, 0]),
    idx.map((i): Pos => [n - 1, i]),
    idx.map((i): Pos => [i, n - 1]),
    idx.map((i): Pos => [0, i]),
  ].map((s) => s.filter(([x, y]) => open(x, y)));

  const region = new Int32Array(n * n).fill(-1);
  let nextId = 0;
  for (const side of sides) {
    for (const start of side) {
      if (region[start[1] * n + start[0]] !== -1) continue;
      const id = nextId++;
      region[start[1] * n + start[0]] = id;
      const queue = [start];
      for (let i = 0; i < queue.length; i++) {
        for (const d of DIRS4) {
          const [x, y] = add(queue[i]!, d);
          if (!open(x, y) || region[y * n + x] !== -1) continue;
          region[y * n + x] = id;
          queue.push([x, y]);
        }
      }
    }
  }
  //helper
  const regionOf = ([x, y]: Pos) => region[y * n + x]!;
  //for each region, count openings per side, starting at 0
  const perSide = Array.from({ length: nextId }, () => [0, 0, 0, 0]);
  sides.forEach((side, s) => side.forEach(p => perSide[regionOf(p)]![s]!++));
  //middle check helper
  const mid = n >> 1;
  const isCenter = ([x, y]: Pos) => x === mid || y === mid;
  sides.forEach(side => side.forEach(p => {
    const reachesSomething = perSide[regionOf(p)]!.reduce((s, c) => s + c, 0) > 1;
    if (reachesSomething && !isCenter(p)) throw new Error(`${name}: non-center opening ${p} connects`);
  }));

  return sides.map((side, a) => //starting at a
      [N, E, S, W].map(b =>  //going to b
        side.filter(p => perSide[regionOf(p)]![b]! - (a === b ? 1 : 0) > 0).length)); //count openings
}

//make side-to-side distance from mundane input
export function makeDist(s: string[]): number[][] {
  const mid = s.length >> 1;
  const openings: Pos[] = [
    [mid, 0],               //N
    [s.length - 1, mid],    //E
    [mid, s.length - 1],    //S
    [0, mid],               //W
  ];
  const bfs = (start: number): number[] => {
    let dists = new Map([[keyP(openings[start]!), 0]]);
    let queue = [openings[start]!];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i]!;
      const d = dists.get(keyP(node))!;
      let neighbors = DIRS4.map((d) => add(d, node))
        .filter((k) => inbds(k, s) && s[k[1]]![k[0]] === ".")
        .filter((l) => !dists.has(keyP(l)));
      for (const n of neighbors) {
        dists.set(keyP(n), d + 1);
        queue.push(n);
      }
    }
    return openings.map((m: Pos): number =>
      dists.has(keyP(m)) ? dists.get(keyP(m))! : Infinity,
    );
  };
  return [N,E,S,W].map(bfs);
}

//expands a Room, not really usable beyond 2 recursions of example.
function expand(
  name: string,
  rooms: Map<string, Room>,
  recursion: number,
): string[] {
  const start = rooms.get(name)!;
  if (recursion === 0) return start.mundane;
  return start.recursive.flatMap((row) => {
    const tiles = [...row].map((ch) => expand(ch, rooms, recursion - 1));
    const n = tiles[0]!.length;
    const band: string[] = [];
    for (let r = 0; r < n; r++) {
      band.push(tiles.map((t) => t[r]!).join(""));
    }
    return band;
  });
}


const START = "T";

function parse(input: string):  Map<string, Room>{
  const bs = blocks(input);
  const rooms = new Map<string, Room>();
  for (let i = 0; i < bs.length; i += 3) {
    const label = bs[i]![0]!.match(/^Room "(.+)":$/)?.[1]!;
    const recursive = bs[i + 1]!;
    const mundane = bs[i + 2]!;
    rooms.set(label, { label, recursive, mundane, dist: makeDist(mundane) });
  }
  return rooms;
}

//make path distances to the other sides of the recursive representation of the room
function compose(r: Room, childDist: Map<string, number[][]>): number[][] {
  const len = r.recursive.length;
  const mid = len >> 1;
  const openings: Pos[] = [
    [mid, 0],
    [len - 1, mid],
    [mid, len - 1],
    [0, mid],
  ];
  //helpers to move between flat index and row/column/side
  const id = (row: number, col: number, side: Side) => (row * len + col) * 4 + side;
  const side = (id: number) => id % 4;
  const cell = (id: number) => id >> 2;
  const row = (id: number) => Math.floor(cell(id) / len)
  const col = (id: number) => cell(id) % len;

  return openings.map((o, start) => { //Dijkstra, more or less
    const dist = new Array<number>(4 * len * len).fill(Infinity);
    const frontier = new MinHeap<number>();
    const i = id(o[1], o[0], start as Side);
    dist[i] = 0;
    frontier.push(i, 0);
    while (frontier.size > 0) {
      const [curr, d] = frontier.pop()!;
      if (d > dist[curr]!) continue;
      for (let s = 0; s < 4; s++) { //distance to another side of the room
        if (s === side(curr)) continue;
        const n = id(row(curr), col(curr), s as Side);
        const ch = r.recursive[row(curr)]![col(curr)]!;
        const newD = childDist.get(ch)![side(curr)]![s];
        if (newD !== undefined && newD !== Infinity && d + newD < dist[n]!) {
            frontier.push(n, d + newD!);
            dist[n] = d + newD!;
        }
      }
      //distance through the door
      const next = add([col(curr), row(curr)], DIRS4[side(curr)]!);
      const nextID = id(next[1], next[0], (side(curr) + 2) % 4 as Side);
      if (inbds(next, r.recursive) && d + 1 < dist[nextID]!) {
        frontier.push(nextID, d + 1);
        dist[nextID] = d + 1;
      }
    }
    return openings.map((p, s) => dist[id(p[1], p[0], s as Side)]!); // a 4-length array, distances from side
  });
}

export function part1(input: string, viz: Viz = noopViz, depth?: number) {
  const rooms = parse(input);
  const recursion = (depth ? depth: 8);
  let currentDists = new Map([...rooms].map(([key,room]) => [key, room.dist]));
  for (let i = 0; i <= recursion; i++){
    let newDists = new Map([...rooms].map(([key,room]) => [key, compose(room, currentDists)]));
    currentDists = newDists;
  }
  return currentDists.get(START)![W]![E];
}

export function part2(input: string, viz: Viz = noopViz) {
  return undefined;
}
