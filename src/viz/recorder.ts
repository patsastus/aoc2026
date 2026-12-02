import type { Bounds, Frame, FrameContent, Recording, Shape, Viz } from "./types";

type Content = FrameContent | (() => FrameContent);

/** Passed to solutions when not visualizing. Lazy frame builders are never called. */
export const noopViz: Viz = { enabled: false, frame() {}, final() {}, add() {}, sync() {} };

export class Recorder implements Viz {
  readonly enabled = true;
  readonly frames: Frame[] = [];
  dropped = 0;
  private calls = 0;
  /** shapes from add() waiting for the next recorded frame */
  private pending: Shape[] = [];
  /** current viz.sync() point; undefined until sync() is first called */
  private syncPoint: number | undefined;

  /**
   * @param every     keep every Nth frame() call (final() is always kept)
   * @param maxFrames stop recording after this many frames, so a long run can't fill memory
   */
  constructor(
    private readonly every = 1,
    private readonly maxFrames = 5000,
  ) {}

  frame(content: Content, label?: string): void {
    if (this.calls++ % this.every !== 0) return;
    if (this.frames.length >= this.maxFrames) {
      this.dropped++;
      return;
    }
    this.push(content, label);
  }

  final(content: Content, label?: string): void {
    this.push(content, label);
  }

  sync(): void {
    this.syncPoint = (this.syncPoint ?? 0) + 1;
  }

  add(content: Content): void {
    this.pending.push(...toShapes(content));
  }

  toRecording(name: string, answer?: string): Recording {
    // shapes added after the last frame would otherwise never be shown
    if (this.pending.length) this.push([]);
    return { name, answer, frames: this.frames, bounds: computeBounds(this.frames), dropped: this.dropped };
  }

  private push(content: Content, label?: string) {
    const frame: Frame = { label, shapes: toShapes(content) };
    if (this.syncPoint !== undefined) frame.sync = this.syncPoint;
    if (this.pending.length) {
      frame.added = this.pending;
      this.pending = [];
    }
    this.frames.push(frame);
  }
}

function toShapes(content: Content): Shape[] {
  const c = typeof content === "function" ? content() : content;
  return Array.isArray(c) ? c : [c];
}

function computeBounds(frames: Frame[]): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  const visit = (s: Shape) => {
    switch (s.kind) {
      case "grid": {
        const w = Math.max(0, ...s.rows.map((r) => r.length));
        add(s.x, s.y);
        add(s.x + w, s.y + s.rows.length);
        break;
      }
      case "cells":
        for (const [x, y] of s.cells) {
          add(x, y);
          add(x + 1, y + 1);
        }
        break;
      case "rects":
        for (const [x, y, w, h] of s.rects) {
          add(x, y);
          add(x + w, y + h);
        }
        break;
      case "points":
      case "path":
        for (const [x, y] of s.points) add(x, y);
        break;
      case "lines":
        for (const [x1, y1, x2, y2] of s.segments) {
          add(x1, y1);
          add(x2, y2);
        }
        break;
      case "text":
        add(s.x, s.y);
        break;
    }
  };
  for (const f of frames) for (const s of [...(f.added ?? []), ...f.shapes]) visit(s);
  if (minX === Infinity) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  // avoid a zero-size box (e.g. a single point) so the player can scale it
  if (maxX - minX < 1) (minX -= 0.5), (maxX += 0.5);
  if (maxY - minY < 1) (minY -= 0.5), (maxY += 0.5);
  return { minX, minY, maxX, maxY };
}
