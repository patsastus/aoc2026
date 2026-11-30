// Day 00: demo of the viz API. Shortest path through a maze with BFS.
// Run: bun run viz 0 --example
import { Grid, key, type Pos } from "@/lib/grid";
import { cells, grid, noopViz, path, points, type Viz } from "@/viz";

/** BFS from S to E. Records the frontier each step when visualizing. */
function bfs(g: Grid, viz: Viz) {
  const start = g.find("S")!;
  const end = g.find("E")!;
  const prev = new Map<string, Pos | null>([[key(...start), null]]);
  let frontier: Pos[] = [start];
  let steps = 0;

  // Lazy frame builder: never called when viz is off.
  const map = grid(g.cells, { colors: { S: "#3fb950", E: "#f85149" } });
  const snapshot = (label: string) =>
    viz.frame(() => [map, cells([...prev.keys()].map((k) => k.split(",").map(Number) as Pos), "#58a6ff33"), cells(frontier, "#f0c000cc")], label);

  while (frontier.length && !prev.has(key(...end))) {
    snapshot(`step ${steps}: frontier ${frontier.length}, visited ${prev.size}`);
    const next: Pos[] = [];
    for (const [x, y] of frontier) {
      for (const [nx, ny] of g.neighbors(x, y)) {
        if (g.get(nx, ny) === "#" || prev.has(key(nx, ny))) continue;
        prev.set(key(nx, ny), [x, y]);
        next.push([nx, ny]);
      }
    }
    frontier = next;
    steps++;
  }

  // Walk back from E to recover the route.
  const route: Pos[] = [];
  for (let p: Pos | null | undefined = end; p; p = prev.get(key(...p))) route.unshift(p);
  const centers = route.map(([x, y]) => [x + 0.5, y + 0.5] as const);
  viz.final(
    [map, path(centers, { color: "#3fb950", width: 3 }), points([centers[0]!, centers.at(-1)!], { size: 5 })],
    `done: ${steps} steps`,
  );
  return { steps, visited: prev.size };
}

export function part1(input: string, viz: Viz = noopViz) {
  return bfs(new Grid(input), viz).steps;
}

export function part2(input: string, viz: Viz = noopViz) {
  return bfs(new Grid(input), viz).visited;
}
