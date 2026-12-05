// Canvas drawing shared by the browser player and the video export.
import type { Recording, Shape } from "../src/viz/types";

/** The 2D context methods the drawing uses; the browser's and @napi-rs/canvas's both fit. */
export type Ctx = CanvasRenderingContext2D;

/** World -> screen transform: screen = off + world * scale. */
export interface View {
  scale: number;
  offX: number;
  offY: number;
}

/**
 * Fit a recording's bounds into the screen area (x, y, w, h) with a 16px margin,
 * then apply the user's zoom and pan.
 */
export function fitView(
  rec: Recording | undefined,
  area: { x: number; y: number; w: number; h: number },
  zoom = 1,
  panX = 0,
  panY = 0,
): View {
  const { x, y, w, h } = area;
  const b = rec?.bounds ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
  const fit = Math.min((w - 32) / bw, (h - 32) / bh);
  const scale = fit * zoom;
  return {
    scale,
    offX: x + (w - bw * scale) / 2 - b.minX * scale + panX,
    offY: y + (h - bh * scale) / 2 - b.minY * scale + panY,
  };
}

/**
 * Draw frame `index`: everything added with viz.add() up to and including it, then the
 * frame's own shapes. Returns false when there is no such frame.
 */
export function drawFrame(ctx: Ctx, v: View, rec: Recording | undefined, index: number): boolean {
  const frames = rec?.frames ?? [];
  const frame = frames[index];
  if (!frame) return false;
  for (let i = 0; i <= index; i++) drawAdded(ctx, v, rec!, i);
  for (const s of frame.shapes) drawShape(ctx, v, s);
  return true;
}

/** Draw only the shapes added by viz.add() in frame `index`, for callers that keep their own layer. */
export function drawAdded(ctx: Ctx, v: View, rec: Recording, index: number) {
  for (const s of rec.frames[index]?.added ?? []) drawShape(ctx, v, s);
}

const autoColors = new Map<string, string>();
function autoColor(ch: string): string {
  let c = autoColors.get(ch);
  if (!c) {
    if (ch === "#") c = "#8b949e";
    else {
      const hue = (ch.charCodeAt(0) * 137.508) % 360;
      c = `hsl(${hue} 70% 60%)`;
    }
    autoColors.set(ch, c);
  }
  return c;
}

export function drawShape(ctx: Ctx, v: View, s: Shape) {
  const scale = v.scale;
  const sx = (x: number) => v.offX + x * scale;
  const sy = (y: number) => v.offY + y * scale;
  switch (s.kind) {
    case "grid": {
      const cell = scale;
      const showChars = s.chars && cell >= 10;
      const blocks = s.blocks ?? "#";
      ctx.font = `${Math.floor(cell * 0.8)}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let y = 0; y < s.rows.length; y++) {
        const row = s.rows[y]!;
        for (let x = 0; x < row.length; x++) {
          const ch = row[x]!;
          const color = ch in s.colors ? s.colors[ch] : autoColor(ch);
          const px = sx(s.x + x), py = sy(s.y + y);
          if (showChars) {
            if (color && !blocks.includes(ch)) {
              ctx.fillStyle = color;
              ctx.fillText(ch, px + cell / 2, py + cell / 2);
            } else if (color) {
              ctx.fillStyle = color;
              ctx.fillRect(px, py, Math.ceil(cell), Math.ceil(cell));
            }
          } else if (color) {
            ctx.fillStyle = color;
            ctx.fillRect(px, py, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
      break;
    }
    case "cells":
      ctx.fillStyle = s.color;
      for (const [x, y] of s.cells) ctx.fillRect(sx(x), sy(y), Math.ceil(scale), Math.ceil(scale));
      break;
    case "rects":
      ctx.fillStyle = s.color;
      for (const [x, y, w, h] of s.rects) ctx.fillRect(sx(x), sy(y), w * scale, h * scale);
      break;
    case "points":
      ctx.fillStyle = s.color;
      for (const [x, y] of s.points) {
        ctx.beginPath();
        ctx.arc(sx(x), sy(y), s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case "lines":
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of s.segments) {
        ctx.moveTo(sx(x1), sy(y1));
        ctx.lineTo(sx(x2), sy(y2));
      }
      ctx.stroke();
      break;
    case "path": {
      if (!s.points.length) break;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineJoin = "round";
      ctx.beginPath();
      s.points.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
      if (s.closed) ctx.closePath();
      ctx.stroke();
      break;
    }
    case "text": {
      const px = s.world ? s.size * scale : s.size;
      if (px < 4) break; // world-sized text zoomed out too far to read
      ctx.fillStyle = s.color;
      ctx.font = `${px}px ui-monospace, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(s.text, sx(s.x), sy(s.y));
      break;
    }
  }
}
