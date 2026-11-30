// bun run new <day>  — create src/days/NN from the template and try to fetch the input
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { ROOT, dayDir, pad, parseDay } from "./lib/day";
import { fetchInput } from "./fetch";

const day = parseDay(Bun.argv[2]);
const dir = dayDir(day);

if (await Bun.file(join(dir, "index.ts")).exists()) {
  console.log(`src/days/${pad(day)} already exists, leaving it alone.`);
} else {
  await mkdir(dir, { recursive: true });
  for (const name of ["index.ts", "index.test.ts"]) {
    const tpl = await Bun.file(join(ROOT, "scripts/template", name)).text();
    await Bun.write(join(dir, name), tpl.replaceAll("__DAY__", pad(day)));
  }
  await Bun.write(join(dir, "example.txt"), "");
  console.log(`Created src/days/${pad(day)}/ (index.ts, index.test.ts, example.txt)`);
}

await fetchInput(day);
