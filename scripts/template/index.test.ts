import { describe, expect, test } from "bun:test";
import { part1, part2 } from ".";

// Paste the puzzle example into example.txt and fill in the expected answers.
const expected: { part1?: string | number; part2?: string | number } = {};

const example = (await Bun.file(`${import.meta.dir}/example.txt`).text().catch(() => "")).trim();

describe.skipIf(!example)("day __DAY__ example", () => {
  test.skipIf(expected.part1 === undefined)("part 1", () => {
    expect(String(part1(example))).toBe(String(expected.part1));
  });
  test.skipIf(expected.part2 === undefined)("part 2", () => {
    expect(String(part2(example))).toBe(String(expected.part2));
  });
});
