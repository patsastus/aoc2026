// bun run export <day> [--example] [--part 1|2] [--every N] [--max N] [--fps N] [--size WxH] [--hold S] [--out file.mp4]
//
// Runs both parts (or just --part N) with recording on and renders them side by side into an MP4 (H.264),
// using the player's drawing code and ffmpeg. Both halves share one scale and position.
// Parts are lined up by viz.sync() point when the solution uses it: each sync point lasts
// as many video frames as the part with the most frames there, and the other part holds
// its last frame until both move on. Otherwise frame i of the video is frame i of each part.
import { createCanvas } from "@napi-rs/canvas";
import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { Recorder } from "@/viz/recorder";
import type { Bounds, Recording } from "@/viz/types";
import { type Ctx, type View, drawAdded, drawShape, fitView } from "../viz/draw";
import { ROOT, fmt, loadDay, pad, parseDay, readInput } from "./lib/day";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    example: { type: "boolean", short: "e", default: false },
    part: { type: "string", short: "p" },
    every: { type: "string", default: "1" },
    max: { type: "string", default: "20000" },
    fps: { type: "string", default: "60" },
    size: { type: "string", default: "1280x720" },
    hold: { type: "string", default: "2" },
    out: { type: "string" },
  },
  allowPositionals: true,
});

const day = parseDay(positionals[0]);
const mod = await loadDay(day);
const input = await readInput(day, values.example);
const every = Math.max(1, Number(values.every) || 1);
const max = Math.max(1, Number(values.max) || 20000);
const fps = Math.max(1, Number(values.fps) || 60);
const holdFrames = Math.round(Math.max(0, Number(values.hold) || 0) * fps);
const out = resolve(values.out ?? join(ROOT, ".viz", `day${pad(day)}${values.example ? "-example" : ""}${values.part ? `-part${values.part}` : ""}.mp4`));

const sizeMatch = /^(\d+)x(\d+)$/.exec(values.size);
if (!sizeMatch) {
  console.error(`--size must look like 1280x720, got ${values.size}`);
  process.exit(1);
}
// H.264 with yuv420p needs even dimensions
const W = Number(sizeMatch[1]) & ~1;
const H = Number(sizeMatch[2]) & ~1;

// ---------- record ----------
const recordings: Recording[] = [];
for (const n of [1, 2] as const) {
  if (values.part && values.part !== String(n)) continue;
  const fn = mod[`part${n}`];
  if (!fn) continue;
  const rec = new Recorder(every, max);
  const answer = await fn(input, rec);
  const r = rec.toRecording(`Part ${n}`, answer === undefined ? undefined : String(answer));
  console.log(`  Part ${n}: ${fmt(answer)}  ${r.frames.length} frames`);
  if (r.dropped) console.log(`    ${r.dropped} frames over the --max ${max} cap were dropped; try --every N`);
  if (r.frames.length) recordings.push(r);
}
if (!recordings.length) {
  console.error("No frames recorded. Call viz.frame(...) in your solution.");
  process.exit(1);
}

// ---------- layout ----------
const BG = "#0d1117", FG = "#e6edf3", MUTED = "#8b949e", BORDER = "#30363d";
const HEADER = 56; // px at the top of each panel for the part name and frame label
const panelW = Math.floor(W / recordings.length);

// One box around every part, so both halves get the same scale and the same origin.
const shared: Bounds = {
  minX: Math.min(...recordings.map((r) => r.bounds.minX)),
  minY: Math.min(...recordings.map((r) => r.bounds.minY)),
  maxX: Math.max(...recordings.map((r) => r.bounds.maxX)),
  maxY: Math.max(...recordings.map((r) => r.bounds.maxY)),
};

// Each panel keeps a layer with everything viz.add() has drawn so far, so a frame only
// draws what it added instead of replaying the whole history.
const panels = recordings.map((rec, j) => {
  const layer = createCanvas(panelW, H);
  const layerCtx = layer.getContext("2d") as unknown as Ctx;
  const view = fitView({ ...rec, bounds: shared }, { x: 0, y: HEADER, w: panelW, h: H - HEADER });
  return { rec, layer, layerCtx, view, x: j * panelW, drawnUpTo: -1 };
});

const canvas = createCanvas(W, H);
const ctx = canvas.getContext("2d") as unknown as Ctx;

/** For each video frame, the frame index to show from each part. */
function buildTimeline(): number[][] {
  const synced = recordings.every((r) => r.frames.some((f) => f.sync !== undefined));
  if (!synced) {
    const n = Math.max(...recordings.map((r) => r.frames.length));
    return Array.from({ length: n }, (_, i) => recordings.map((r) => Math.min(i, r.frames.length - 1)));
  }
  // frame indices per sync point, per part (frames before the first sync() count as point 0)
  const byPoint = recordings.map((r) => {
    const m = new Map<number, number[]>();
    r.frames.forEach((f, i) => {
      const k = f.sync ?? 0;
      const list = m.get(k) ?? [];
      list.push(i);
      m.set(k, list);
    });
    return m;
  });
  const points = [...new Set(byPoint.flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
  const shown = recordings.map(() => 0);
  const timeline: number[][] = [];
  for (const k of points) {
    const len = Math.max(...byPoint.map((m) => m.get(k)?.length ?? 0));
    for (let step = 0; step < len; step++) {
      byPoint.forEach((m, j) => {
        const list = m.get(k);
        // a part with fewer frames at this point holds its last one
        if (list) shown[j] = list[Math.min(step, list.length - 1)]!;
      });
      timeline.push([...shown]);
    }
  }
  return timeline;
}

function compose(indices: number[]) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  for (const [j, p] of panels.entries()) {
    const index = indices[j]!;
    while (p.drawnUpTo < index) drawAdded(p.layerCtx, p.view, p.rec, ++p.drawnUpTo);
    ctx.drawImage(p.layer as unknown as CanvasImageSource, p.x, 0);

    // this frame's own shapes, clipped to the panel
    const shifted: View = { ...p.view, offX: p.view.offX + p.x };
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x, 0, panelW, H);
    ctx.clip();
    for (const s of p.rec.frames[index]!.shapes) drawShape(ctx, shifted, s);
    ctx.restore();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = FG;
    ctx.font = "bold 18px monospace";
    const answer = p.rec.answer ? `  answer ${p.rec.answer}` : "";
    ctx.fillText(`${p.rec.name}${answer}`, p.x + 16, 10);
    ctx.fillStyle = MUTED;
    ctx.font = "14px monospace";
    ctx.fillText(p.rec.frames[index]!.label ?? "", p.x + 16, 34);
    if (p.x > 0) {
      ctx.fillStyle = BORDER;
      ctx.fillRect(p.x, 0, 1, H);
    }
  }
}

// ---------- encode ----------
await mkdir(dirname(out), { recursive: true });
function startFfmpeg() {
  try {
    // raw RGBA frames on stdin -> H.264 MP4 that plays inline on Discord and in browsers
    return Bun.spawn(
      [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(fps), "-i", "-",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        out,
      ],
      { stdin: "pipe", stdout: "ignore", stderr: "inherit" },
    );
  } catch {
    console.error("Could not start ffmpeg. Is it installed and on PATH?");
    process.exit(1);
  }
}
const ffmpeg = startFfmpeg();

const timeline = buildTimeline();
const frameCount = timeline.length;
const total = frameCount + holdFrames;
let lastPct = -1;
for (let i = 0; i < total; i++) {
  // after the last frame, keep writing the final picture for --hold seconds
  if (i < frameCount) compose(timeline[i]!);
  ffmpeg.stdin.write(ctx.getImageData(0, 0, W, H).data);
  await ffmpeg.stdin.flush();
  const pct = Math.floor(((i + 1) / total) * 100);
  if (pct % 10 === 0 && pct !== lastPct) {
    lastPct = pct;
    process.stdout.write(`\r  encoding ${pct}%`);
  }
}
ffmpeg.stdin.end();
const code = await ffmpeg.exited;
process.stdout.write("\n");
if (code !== 0) {
  console.error(`ffmpeg exited with code ${code}`);
  process.exit(1);
}

const mb = (Bun.file(out).size / 1e6).toFixed(1);
const seconds = (total / fps).toFixed(1);
console.log(`  wrote ${out}  (${W}x${H}, ${total} frames at ${fps} fps = ${seconds}s, ${mb} MB)`);
