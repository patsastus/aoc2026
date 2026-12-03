import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { DayModule } from "@/types";

export const ROOT = resolve(import.meta.dir, "../..");
export const YEAR = Number(2026);

export const pad = (day: number) => String(day).padStart(2, "0");
export const dayDir = (day: number) => join(ROOT, "src/days", pad(day));

export function parseDay(arg: string | undefined): number {
  const day = Number(arg);
  if (!arg || !Number.isInteger(day) || day < 1 || day > 25) {
    console.error(`Expected a day number 1-25, got ${arg ?? "nothing"}`);
    process.exit(1);
  }
  return day;
}

export async function loadDay(day: number): Promise<DayModule> {
  const file = join(dayDir(day), "index.ts");
  if (!(await Bun.file(file).exists())) {
    console.error(`No solution at ${file}. Create it with: bun run new ${day}`);
    process.exit(1);
  }
  return import(file);
}

export async function readInput(day: number, example: boolean): Promise<string> {
  const name = example ? "example.txt" : "input.txt";
  const file = Bun.file(join(dayDir(day), name));
  if (!(await file.exists())) {
    const hint = example
      ? "Paste the puzzle's example into it."
      : `Download it with: bun run fetch ${day}`;
    console.error(`Missing ${join("src/days", pad(day), name)}. ${hint}`);
    process.exit(1);
  }
  return file.text();
}

export type Example = { name: string; text: string; /** Only run for this part; undefined = both. */ part?: 1 | 2 };

/** Which part an example file is for: `.01` -> 1, `.02` -> 2, anything else -> both. */
const examplePart = (name: string): 1 | 2 | undefined =>
  name.endsWith(".01") ? 1 : name.endsWith(".02") ? 2 : undefined;

/**
 * Every file in the day's examples/ folder, sorted by name.
 * Falls back to example.txt when there is no examples/ folder.
 */
export async function readExamples(day: number): Promise<Example[]> {
  const dir = join(dayDir(day), "examples");
  const names = await readdir(dir).catch(() => null);
  if (!names) return [{ name: "example.txt", text: await readInput(day, true) }];
  const files = names.filter((n) => !n.startsWith(".")).sort();
  if (files.length === 0) {
    console.error(`${join("src/days", pad(day), "examples")}/ is empty. Paste each puzzle example into its own file there.`);
    process.exit(1);
  }
  return Promise.all(
    files.map(async (name) => ({ name, part: examplePart(name), text: await Bun.file(join(dir, name)).text() })),
  );
}

/**
 * One example: examples/<file> when `file` is given, otherwise example.txt.
 * Errors with the list of example files when the one asked for doesn't exist.
 */
export async function readExample(day: number, file?: string): Promise<Example> {
  if (!file) {
    const names = await readdir(join(dayDir(day), "examples")).catch(() => null);
    const plain = Bun.file(join(dayDir(day), "example.txt"));
    if (names && !(await plain.exists())) missingExample(day, "Pick one with --file <name>", names);
    return { name: "example.txt", text: await readInput(day, true) };
  }
  const dir = join(dayDir(day), "examples");
  const f = Bun.file(join(dir, file));
  if (!(await f.exists())) {
    const names = await readdir(dir).catch(() => []);
    missingExample(day, `No examples/${file}`, names);
  }
  return { name: file, part: examplePart(file), text: await f.text() };
}

function missingExample(day: number, msg: string, names: string[]): never {
  const files = names.filter((n) => !n.startsWith(".")).sort();
  console.error(`${msg}. Files in ${join("src/days", pad(day), "examples")}/: ${files.join(" ") || "(none)"}`);
  process.exit(1);
}

export const fmt = (a: unknown) => (a === undefined ? "(not implemented)" : String(a));
export const ms = (t: number) => (t < 1 ? `${(t * 1000).toFixed(0)}µs` : `${t.toFixed(1)}ms`);
