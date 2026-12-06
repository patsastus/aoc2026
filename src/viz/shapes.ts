// Builders for frame shapes. They always COPY their input, so a solution can
// keep mutating its state after recording a frame.
import type { Rect, Segment, Shape, Vec } from "./types";

type Pt = readonly [number, number] | { x: number; y: number };
const vec = (p: Pt): Vec => ("x" in p ? [p.x, p.y] : [p[0], p[1]]);

/** A character grid, e.g. the puzzle map. Rows may be strings or char arrays. */
export function grid(
  rows: Iterable<string | readonly string[]>,
  opts: { x?: number; y?: number; colors?: Record<string, string | null>; chars?: boolean; blocks?: string } = {},
): Shape {
  return {
    kind: "grid",
    rows: Array.from(rows, (r) => (typeof r === "string" ? r : r.join(""))),
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    colors: { ".": null, " ": null, ...opts.colors },
    chars: opts.chars ?? true,
    blocks: opts.blocks ?? "#",
  };
}

/** Fill whole grid cells, e.g. a BFS frontier or the visited set. */
export function cells(cs: Iterable<Pt>, color = "#f8514999"): Shape {
  return { kind: "cells", cells: Array.from(cs, vec), color };
}

/** Filled rectangles [x, y, w, h] in world coordinates, e.g. bars of a chart. */
export function rects(rs: Iterable<Rect>, color = "#58a6ff"): Shape {
  return { kind: "rects", rects: Array.from(rs, ([x, y, w, h]): Rect => [x, y, w, h]), color };
}

/** Dots at world coordinates. `size` is a radius in screen pixels. */
export function points(ps: Iterable<Pt>, opts: { color?: string; size?: number } = {}): Shape {
  return { kind: "points", points: Array.from(ps, vec), color: opts.color ?? "#f0c000", size: opts.size ?? 3 };
}

/** Independent line segments, each [from, to]. `width` is in screen pixels. */
export function lines(
  segs: Iterable<readonly [Pt, Pt]>,
  opts: { color?: string; width?: number } = {},
): Shape {
  const segments = Array.from(segs, ([a, b]): Segment => [...vec(a), ...vec(b)]);
  return { kind: "lines", segments, color: opts.color ?? "#58a6ff", width: opts.width ?? 1.5 };
}

/** A connected polyline through the points. Add 0.5 to x/y to run through grid-cell centers. */
export function path(
  ps: Iterable<Pt>,
  opts: { color?: string; width?: number; closed?: boolean } = {},
): Shape {
  return {
    kind: "path",
    points: Array.from(ps, vec),
    color: opts.color ?? "#3fb950",
    width: opts.width ?? 2,
    closed: opts.closed ?? false,
  };
}

/**
 * A text label anchored (top-left) at world coordinates. `size` is in screen pixels,
 * or in world units with `world: true`, e.g. numbers that have to fit inside cells.
 */
export function text(t: string, at: Pt, opts: { color?: string; size?: number; world?: boolean } = {}): Shape {
  const [x, y] = vec(at);
  const s: Shape = { kind: "text", text: t, x, y, color: opts.color ?? "#e6edf3", size: opts.size ?? 12 };
  if (opts.world) s.world = true;
  return s;
}
