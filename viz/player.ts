import type { Recording, VizData } from "../src/viz/types";
import { drawFrame, fitView } from "./draw";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("canvas");
const ctx = canvas.getContext("2d")!;
const ui = {
  title: $("title"),
  part: $<HTMLSelectElement>("part"),
  play: $<HTMLButtonElement>("play"),
  scrub: $<HTMLInputElement>("scrub"),
  counter: $("counter"),
  fps: $<HTMLInputElement>("fps"),
  fpsLabel: $("fpsLabel"),
  answer: $("answer"),
  label: $("label"),
};

const data: VizData = await (await fetch("/data.json")).json();
ui.title.textContent = `AoC ${data.year} · Day ${String(data.day).padStart(2, "0")}${data.source === "example" ? " (example)" : ""}`;
document.title = ui.title.textContent;
data.recordings.forEach((r, i) => ui.part.add(new Option(r.name, String(i))));
ui.part.hidden = data.recordings.length < 2;

let rec: Recording | undefined;
let index = 0;
let playing = false;
// view = base fit-to-screen transform, adjusted by user zoom/pan
let zoom = 1, panX = 0, panY = 0;

function select(i: number) {
  rec = data.recordings[i];
  index = 0;
  ui.scrub.max = String(Math.max(0, (rec?.frames.length ?? 1) - 1));
  ui.answer.textContent = rec?.answer ? `answer: ${rec.answer}` : "";
  setPlaying(false);
  render();
}

// ---------- coordinate transform ----------
let scale = 1, offX = 0, offY = 0;
function computeTransform() {
  const dpr = devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ({ scale, offX, offY } = fitView(rec, { x: 0, y: 0, w, h }, zoom, panX, panY));
}
const sx = (x: number) => offX + x * scale;
const sy = (y: number) => offY + y * scale;

function render() {
  computeTransform();
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  const frames = rec?.frames ?? [];
  const frame = frames[index];
  if (!drawFrame(ctx, { scale, offX, offY }, rec, index)) {
    ctx.fillStyle = "#8b949e";
    ctx.font = "16px system-ui";
    ctx.fillText("No frames recorded. Call viz.frame(...) in your solution.", 24, 40);
  }
  ui.scrub.value = String(index);
  const dropped = rec?.dropped ? ` (+${rec.dropped} dropped)` : "";
  ui.counter.textContent = `${frames.length ? index + 1 : 0} / ${frames.length}${dropped}`;
  ui.label.textContent = frame?.label ?? "";
}

// ---------- playback ----------
function setPlaying(p: boolean) {
  const n = rec?.frames.length ?? 0;
  if (p && index >= n - 1) index = 0; // restart from the top when at the end
  playing = p && n > 1;
  ui.play.textContent = playing ? "⏸" : "▶";
  if (playing) {
    last = performance.now();
    acc = 0;
    requestAnimationFrame(tick);
  }
}

function go(i: number) {
  const n = rec?.frames.length ?? 0;
  index = Math.max(0, Math.min(n - 1, i));
  render();
}

let last = 0, acc = 0;
function tick(now: number) {
  if (!playing) return;
  acc += now - last;
  last = now;
  const step = 1000 / Number(ui.fps.value);
  if (acc >= step) {
    const advance = Math.floor(acc / step); // >60 fps skips frames to keep up
    acc -= advance * step;
    const n = rec?.frames.length ?? 0;
    index = Math.min(n - 1, index + advance);
    render();
    if (index >= n - 1) return setPlaying(false);
  }
  requestAnimationFrame(tick);
}

// ---------- controls ----------
ui.part.onchange = () => select(Number(ui.part.value));
ui.play.onclick = () => setPlaying(!playing);
$("first").onclick = () => go(0);
$("last").onclick = () => go(Infinity);
$("prev").onclick = () => go(index - 1);
$("next").onclick = () => go(index + 1);
ui.scrub.oninput = () => go(Number(ui.scrub.value));
ui.fps.oninput = () => (ui.fpsLabel.textContent = `${ui.fps.value} fps`);

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
    if (e.key !== " ") return;
  }
  const n = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case " ": setPlaying(!playing); break;
    case "ArrowLeft": go(index - n); break;
    case "ArrowRight": go(index + n); break;
    case "Home": go(0); break;
    case "End": go(Infinity); break;
    case "0": zoom = 1; panX = panY = 0; render(); break;
    default: return;
  }
  e.preventDefault();
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const factor = Math.exp(-e.deltaY * 0.0015);
  const r = canvas.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  // keep the point under the cursor fixed while zooming
  const wx = (mx - offX) / scale, wy = (my - offY) / scale;
  zoom *= factor;
  computeTransform();
  panX += mx - sx(wx);
  panY += my - sy(wy);
  render();
}, { passive: false });

let drag: { x: number; y: number } | undefined;
canvas.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  panX += e.clientX - drag.x;
  panY += e.clientY - drag.y;
  drag = { x: e.clientX, y: e.clientY };
  render();
});
canvas.addEventListener("pointerup", () => {
  drag = undefined;
  canvas.classList.remove("dragging");
});

new ResizeObserver(() => render()).observe(canvas);
select(0);
