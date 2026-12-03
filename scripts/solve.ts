// bun run solve <day> [--example] [--part 1|2]
// --example runs every file in src/days/<day>/examples/ (or example.txt if that folder doesn't exist).
// Files ending in .01 run only part 1, .02 only part 2, anything else both.
import { parseArgs } from "node:util";
import { noopViz } from "@/viz/recorder";
import { type Example, fmt, loadDay, ms, pad, parseDay, readExamples, readInput } from "./lib/day";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    example: { type: "boolean", short: "e", default: false },
    part: { type: "string", short: "p" },
  },
  allowPositionals: true,
});

const day = parseDay(positionals[0]);
const mod = await loadDay(day);
const inputs: Example[] = values.example
  ? await readExamples(day)
  : [{ name: "input.txt", text: await readInput(day, false) }];

for (const { name, text, part } of inputs) {
  const parts = ([1, 2] as const).filter((n) => (!part || part === n) && (!values.part || values.part === String(n)));
  if (parts.length === 0) continue;
  console.log(`Day ${pad(day)}${values.example ? ` (${name})` : ""}`);
  for (const n of parts) {
    const fn = mod[`part${n}`];
    const t0 = performance.now();
    const answer = fn ? await fn(text, noopViz) : undefined;
    console.log(`  Part ${n}: ${fmt(answer)}  \x1b[2m${ms(performance.now() - t0)}\x1b[0m`);
  }
}
