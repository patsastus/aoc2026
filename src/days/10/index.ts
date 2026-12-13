// Day 10
import { blocks } from "@/lib/input";
import { noopViz, type Viz } from "@/viz";
import { type Pos, Grid, keyP, add, DIRS4 } from "@/lib/grid";

function parse(s: string): Grid[] {
  return blocks(s).map((s) => new Grid(s.join("\n")));
}

function shortest(start: Pos, g: Grid, safe: Set<string>): number {
  let dists = new Map([[keyP(start), 0]]);
  const next = (p: Pos): Pos[] =>
    [...g.neighbors(...p)]
      .filter((c) => g.get(...c) !== "#")
      .filter((v) => !dists.has(keyP(v)));
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    let curr = queue[i]!;
    if (safe.has(keyP(curr))) {
      safe.delete(keyP(curr));
      return dists.get(keyP(curr))!;
    }
    const n = next(curr);
    n.forEach((p) => dists.set(keyP(p), dists.get(keyP(curr))! + 1));
    queue.push(...n);
  }
  return -1;
}

function sumShortest(g: Grid): number {
  const [robots, safes] = [
    g.findAll("@"),
    new Set(g.findAll("S").map((p) => keyP(p))),
  ];
  return robots.reduce((acc, robot) => acc + shortest(robot, g, safes), 0);
}

export function part1(input: string, viz: Viz = noopViz) {
  const grids = parse(input);
  return grids.reduce((acc, g) => acc * sumShortest(g), 1);
}

//returns a an array indexed by row*g.length + col
function distMap(g: Grid): number[] {
  const result = new Array<number>(g.width * g.height).fill(Infinity);
  //array idx helper
  const id = (col: number, row: number) => row * g.width + col;

  const safes = g.findAll("S");
  const next = (p: Pos): Pos[] =>
    [...g.neighbors(...p)]
      .filter((c) => g.get(...c) !== "#")
      .filter((v) => result[id(...v)] === Infinity); //skip visited ones

  for (const s of safes) {
    result[id(...s)] = 0;
    const queue = [s];
    for (let i = 0; i < queue.length; i++) {
      let curr = queue[i]!;
      const d = result[id(...curr)]!;
      const n = next(curr);
      n.forEach((p) => (result[id(...p)] = d + 1));
      queue.push(...n);
    }
  }
  return result;
}

function allSafe(g: Grid, robots: Pos[]): boolean {
  return robots.every((r) => g.get(...r) === "S");
}

function evaluateMove(
  start: number,
  candidate: number,
  distances: number[],
): number {
  const [curr, next] = [distances[start]!, distances[candidate]!];
  return next === Infinity ? 0 : curr - next;
}

function move(robots: Pos[], direction: Pos, g: Grid): Pos[] {
  return robots.map((r) =>
    g.get(...add(r, direction)) !== "#" ? add(r, direction) : r,
  );
}

type Node = { robots: Pos[]; options: Pos[] };

function alreadyHas(candidate: Pos[], list: Node[]) {
  return list.some((node) =>
    node.robots.every(
      (r, i) => r[0] === candidate[i]![0] && r[1] === candidate[i]![1],
    ),
  );
}

function printOrders(path: Node[]) {
  const strings = ["U", "R", "D", "L"];
  const current = path.at(0)!;
  for (let i = 1; i < path.length; i++) {
    let j = 0;
    while (j < current.robots.length) {
      const [x1, y1, x2, y2] = [
        ...current.robots[j]!,
        ...path.at(i)!.robots[j]!,
      ];
      if (x1 !== x2 || y1 !== y2) {
        console.write(
          strings[
            DIRS4.findIndex((d) => d[0] === x2 - x1 && d[1] === y2 - y1)
          ]!,
        );
        break;
      }
    }
  }
}

function minStepsLeft(robots: Pos[], width: number, distances: number[]): number{
  return robots.reduce((acc, r) => (distances[r[1] * width + r[0]]! > acc) ? distances[r[1] * width + r[0]]! : acc, 0);
}

function tryBroadcast(g: Grid, distances: number[]): number {
  let robots = g.findAll("@");
  const id = (col: number, row: number) => row * g.width + col;
  let comms: Node[] = [];
  //helper to list directions in order of improvement
  const orderDirs = () => {
    const evals = DIRS4.map((d) =>
      robots
        .map((r) => evaluateMove(id(...r), id(...add(r, d)), distances))
        .reduce((acc, v) => acc + v, 0),
    );
    return DIRS4.toSorted(
      (a: Pos, b: Pos) => evals[DIRS4.indexOf(b)]! - evals[DIRS4.indexOf(a)]!,
    );
  };
  comms.push({ robots: robots, options: orderDirs() });
  let best = Infinity;
  let visited = new Map<string, number>();
  while (comms.length > 0) {
    if (comms.length === 0) return 0;
    let temp = comms.at(-1)!;
    robots = temp.robots;
    if (temp.options.length > 0) {
      const d = temp.options.shift()!;
      robots = move(robots, d, g);
      const key = robots.map(keyP).join("|");
      if (visited.has(key)) {
        if (visited.get(key)! <= comms.length) {
          robots = temp.robots;
          continue;
        } else {
          comms.push({ robots: robots, options: orderDirs() });
          visited.set(key, comms.length);
        }
      } else {
        comms.push({ robots: robots, options: orderDirs() });
        visited.set(key, comms.length);
      }
      if (comms.length + minStepsLeft(robots, g.width, distances) > best) {
        comms.pop();
      } else if (allSafe(g, robots)) {
        const dist = comms.length - 1;
        best = dist < best ? dist : best;
        console.log(best);
        comms.pop();
      }
    } else {
      comms.pop();
    }
  }
  console.log(" ");
  return best;
}

export function part2(input: string, viz: Viz = noopViz) {
  const grids = parse(input);
  const distances = grids.map((g) => distMap(g));
  let result: number[] = [];
  for (let i = 0; i < grids.length; i++) {
    result.push(tryBroadcast(grids[i]!, distances[i]!));
  }
  return result.reduce((acc, g) => acc * g, 1);
}
