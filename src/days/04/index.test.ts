import { describe, expect, test } from "bun:test";
import { part1, part2 } from ".";

const read = (name: string) =>
  Bun.file(`${import.meta.dir}/examples/${name}`).text().catch(() => "").then((s) => s.trim());

// examples/NN.01 is a part 1 example, NN.02 a part 2 example.
const cases: { file: string; part: 1 | 2; expected: string | number }[] = [
  { file: "00.01", part: 1, expected: 16 }, // 3 + 2 + 5 + 4 + 1 + 1
  { file: "00.02", part: 2, expected: 16 },
];

describe("day 04 examples", async () => {
  for (const { file, part, expected } of cases) {
    const example = await read(file);
    test.skipIf(!example)(`${file} part ${part}`, () => {
      const solve = part === 1 ? part1 : part2;
      expect(String(solve(example))).toBe(String(expected));
    });
  }
});
