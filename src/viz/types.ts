// Data model shared by the recorder (Bun side) and the player (browser side).
// Everything here must stay JSON-serialisable.

export type Vec = readonly [x: number, y: number];
export type Segment = readonly [x1: number, y1: number, x2: number, y2: number];
export type Rect = readonly [x: number, y: number, w: number, h: number];

/**
 * World coordinates: x grows right, y grows DOWN (same as AoC grids, row = y).
 * A grid cell (x, y) covers the square [x, x+1) × [y, y+1).
 */
export type Shape =
  | {
      kind: "grid";
      rows: string[];
      x: number;
      y: number;
      /** char -> CSS color; null = don't fill. Unlisted chars get an auto color. */
      colors: Record<string, string | null>;
      /** draw the characters when cells are big enough */
      chars: boolean;
      /** chars drawn as solid blocks even when `chars` is on; undefined = "#" */
      blocks?: string;
    }
  | { kind: "cells"; cells: Vec[]; color: string }
  | { kind: "rects"; rects: Rect[]; color: string }
  | { kind: "points"; points: Vec[]; color: string; size: number }
  | { kind: "lines"; segments: Segment[]; color: string; width: number }
  | { kind: "path"; points: Vec[]; color: string; width: number; closed: boolean }
  | {
      kind: "text";
      text: string;
      x: number;
      y: number;
      color: string;
      /** screen pixels, or world units when `world` is set */
      size: number;
      /** size the text in world units, so it scales with zoom like the shapes around it */
      world?: boolean;
    };

export interface Frame {
  label?: string;
  /** drawn on this frame only */
  shapes: Shape[];
  /** added by viz.add() since the previous frame; drawn on this and every later frame, under `shapes` */
  added?: Shape[];
  /** sync point from viz.sync() this frame was recorded in; lets exports line parts up by it */
  sync?: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Recording {
  name: string;
  answer?: string;
  frames: Frame[];
  /** union of all frames, so the camera stays put during playback */
  bounds: Bounds;
  /** frames discarded after hitting the frame cap */
  dropped: number;
}

export interface VizData {
  year: number;
  day: number;
  source: "input" | "example";
  recordings: Recording[];
}

export type FrameContent = Shape | Shape[];

export interface Viz {
  /** false when not visualizing: skip building expensive frame data */
  readonly enabled: boolean;
  /**
   * Record a frame. Pass a function to build the shapes lazily, so it costs
   * nothing when visualization is off or the frame is skipped by `--every`.
   */
  frame(content: FrameContent | (() => FrameContent), label?: string): void;
  /** Like frame(), but never skipped by `--every` or the frame cap. Use for the end state. */
  final(content: FrameContent | (() => FrameContent), label?: string): void;
  /**
   * Add shapes that stay on screen from the next recorded frame onward, so a frame only
   * has to carry what changed. Unlike frame(), this is never skipped: shapes added
   * between frames that `--every` drops are carried into the next frame that is kept.
   */
  add(content: FrameContent | (() => FrameContent)): void;
  /**
   * Start the next sync point, e.g. once per stop or per round. Frames recorded after it are
   * tagged with it, so `bun run export` can line up parts by sync point instead of by frame.
   */
  sync(): void;
}
