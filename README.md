# Advent of Code 2026

TypeScript solutions for [Advent of Code](https://adventofcode.com/), run with [Bun](https://bun.sh), with an optional browser visualizer for any solution. See exported visualizations for most days [here](https://patsastus.github.io/aoc2026/)

## Setup

```sh
bun install
# optional, for automatic input downloads: store your adventofcode.com `session` cookie in the keyring
secret-tool store --label="Advent of Code session" service aoc-session
```

## Daily workflow

```sh
bun run new 3              # src/days/03/{index.ts,index.test.ts,example.txt} + fetch input.txt
# paste the puzzle example into src/days/03/example.txt, set `expected` in index.test.ts
bun test src/days/03       # check against the example
bun run solve 3 --example  # print answers for the example
bun run solve 3            # print answers for your input (with timings)
bun run solve 3 -p 2       # only part 2
bun run viz 3              # run with recording on and open the player
bun run export 3           # render both parts side by side to .viz/day03.mp4 (needs ffmpeg)
```

`bun run fetch <day>` downloads only the input. It won't fetch before the puzzle unlocks and never overwrites an existing `input.txt`. Inputs and examples are gitignored, because AoC asks that they not be published.

## Solutions

Each `src/days/NN/index.ts` exports `part1` and `part2`, which take the raw input string and a `Viz`:

```ts
import { Grid } from "@/lib/grid";
import { cells, grid, noopViz, type Viz } from "@/viz";

export function part1(input: string, viz: Viz = noopViz) {
  const g = new Grid(input);
  // ...
  viz.frame(() => [grid(g.cells), cells(frontier, "#f0c000")], `step ${i}`);
  return answer;
}
```

`src/lib` has small helpers: `lines`, `blocks`, `ints`, and a `Grid` class with `DIRS4`/`DIRS8` and `key()`.

## Visualization

Outside `bun run viz`, solutions get `noopViz`, so all recording calls do nothing. Pass a **function** to `viz.frame(...)` so the shapes are only built when recording; check `viz.enabled` to skip larger blocks of viz-only work.

| Shape | What it draws |
|---|---|
| `grid(rows, {colors, chars})` | a character map; `.` and space are transparent, `#` is gray, other chars get auto colors |
| `cells(positions, color)` | filled grid cells, e.g. a frontier or visited set |
| `rects([[x, y, w, h], ...], color)` | filled rectangles in world coordinates, e.g. chart bars |
| `points(ps, {color, size})` | dots (size in screen px) |
| `lines([[a, b], ...], {color, width})` | separate line segments |
| `path(ps, {color, width, closed})` | a polyline; add 0.5 to run through cell centers |
| `text(str, at, {color, size, world})` | a label in world coordinates; `size` is screen px, or world units with `world: true` (scales with zoom) |

`viz.add(...)` is for drawings that only grow, like a traced path or a flood fill. Shapes passed to it stay on screen from the next frame onward, so each frame only carries what changed instead of a full copy of everything so far. It is never skipped: shapes added between frames that `--every` or the frame cap drop are carried into the next kept frame.

Coordinates: x grows right, **y grows down** (row = y), and cell `(x, y)` covers `[x, x+1) × [y, y+1)`. Shape builders copy their input, so you can keep mutating your state after recording a frame. `viz.final(...)` records a frame that `--every` and the frame cap never drop; use it for the end state.

`bun run viz <day>` options: `--example`/`-e`, `--part`/`-p 1|2`, `--every N` (keep every Nth frame), `--max N` (frame cap, default 5000), `--port N` (default 5173, falls back to a free port), `--no-open`.

Player controls: space play/pause · ←/→ step (shift: ×10) · Home/End · mouse wheel zoom · drag to pan · `0` resets the view · speed slider up to 600 fps (skips frames above the display rate). The frame data is also saved to `.viz/dayNN.json`.

Try it with the demo maze: `bun run viz 0 --example`.
