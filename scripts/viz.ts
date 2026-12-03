// bun run viz <day> [--example] [--file <name>] [--part 1|2] [--every N] [--max N] [--port N] [--no-open]
//
// Runs the solution with a recording Viz, then serves the browser player.
// --file <name> plays examples/<name> (implies --example); a .01/.02 file only runs that part.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Recorder } from "@/viz/recorder";
import type { Recording, VizData } from "@/viz/types";
import player from "../viz/player.html";
import { ROOT, YEAR, fmt, loadDay, ms, pad, parseDay, readExample, readInput } from "./lib/day";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    example: { type: "boolean", short: "e", default: false },
    file: { type: "string", short: "f" },
    part: { type: "string", short: "p" },
    every: { type: "string", default: "1" },
    max: { type: "string", default: "5000" },
    port: { type: "string", default: "5173" },
    "no-open": { type: "boolean", default: false },
  },
  allowPositionals: true,
});

const day = parseDay(positionals[0]);
const mod = await loadDay(day);
const example = values.example || values.file ? await readExample(day, values.file) : undefined;
const input = example ? example.text : await readInput(day, false);
const every = Math.max(1, Number(values.every) || 1);
const max = Math.max(1, Number(values.max) || 5000);

const recordings: Recording[] = [];
for (const n of [1, 2] as const) {
  if (values.part && values.part !== String(n)) continue;
  if (example?.part && example.part !== n) continue;
  const fn = mod[`part${n}`];
  if (!fn) continue;
  const rec = new Recorder(every, max);
  const t0 = performance.now();
  const answer = await fn(input, rec);
  const r = rec.toRecording(`Part ${n}`, answer === undefined ? undefined : String(answer));
  console.log(`  Part ${n}: ${fmt(answer)}  ${r.frames.length} frames  \x1b[2m${ms(performance.now() - t0)}\x1b[0m`);
  if (r.dropped) console.log(`    ${r.dropped} frames over the --max ${max} cap were dropped; try --every N`);
  recordings.push(r);
}
if (recordings.length === 0) {
  const why = example?.part ? ` (${example.name} is a part ${example.part} example)` : "";
  console.error(`Nothing to play: no implemented part matched${why}.`);
  process.exit(1);
}

const data: VizData = { year: YEAR, day, source: example ? "example" : "input", recordings };
const json = JSON.stringify(data);
await mkdir(join(ROOT, ".viz"), { recursive: true });
await Bun.write(join(ROOT, ".viz", `day${pad(day)}.json`), json);
console.log(`  ${(json.length / 1e6).toFixed(1)} MB of frame data`);

const serve = (port: number) =>
  Bun.serve({
    port,
    hostname: "127.0.0.1",
    development: true,
    routes: {
      "/": player,
      "/data.json": new Response(json, { headers: { "Content-Type": "application/json" } }),
    },
  });

let server: ReturnType<typeof serve>;
try {
  server = serve(Number(values.port));
} catch {
  // preferred port busy (e.g. another day's player is still open): let the OS pick one
  server = serve(0);
}

const url = server.url.href;
console.log(`\nPlayer at ${url}  (Ctrl+C to stop)`);
if (!values["no-open"]) {
  try {
    Bun.spawn([process.platform === "darwin" ? "open" : "xdg-open", url], { stdout: "ignore", stderr: "ignore" });
  } catch {
    // no opener available; the URL is printed above
  }
}
