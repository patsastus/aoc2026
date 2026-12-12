import { describe, expect, test } from "bun:test";
import { makeDist, part1, part2 } from ".";

// Paste the puzzle example into example.txt and fill in the expected answers.
const expected: { part1?: string | number; part2?: string | number } = {part1: "19472200"};

const example = (await Bun.file(`${import.meta.dir}/example.txt`).text().catch(() => "")).trim();

describe.skipIf(!example)("day 12 example", () => {
  test.skipIf(expected.part1 === undefined)("part 1", () => {
    expect(String(part1(example))).toBe(String(expected.part1));
  });
  test.skipIf(expected.part2 === undefined)("part 2", () => {
    expect(String(part2(example))).toBe(String(expected.part2));
  });
});

// Mundane grids from example.txt; expected[a][b] is the shortest path between
// wall openings a and b, sides ordered N, E, S, W.
const I = Infinity;
const rooms: { name: string; mundane: string[]; expected: number[][] }[] = [
  {
    name: "T",
    mundane: ["##.##", "##..#", "..#..", "#...#", "##.##"],
    expected: [
      [0, 4, 6, 8],
      [4, 0, 4, 6],
      [6, 4, 0, 4],
      [8, 6, 4, 0],
    ],
  },
  {
    name: "t",
    mundane: ["##.##", "##..#", "..#..", "#..##", "##.##"],
    expected: [
      [0, 4, I, I],
      [4, 0, I, I],
      [I, I, 0, 4],
      [I, I, 4, 0],
    ],
  },
  {
    name: "9",
    mundane: ["##.##", "###.#", "..#..", "#.###", "##.##"],
    expected: [
      [0, I, I, I],
      [I, 0, I, I],
      [I, I, 0, I],
      [I, I, I, 0],
    ],
  },
  {
    name: "2",
    mundane: ["##.##", "#..##", "..#..", "##..#", "##.##"],
    expected: [
      [0, I, I, 4],
      [I, 0, 4, I],
      [I, 4, 0, I],
      [4, I, I, 0],
    ],
  },
  {
    // Not from the puzzle: the example rooms all look the same under N<->W, E<->S,
    // so this one pins down which side is which. Only N-E connected.
    name: "corner NE",
    mundane: ["##.##", "##.##", ".#...", "#####", "##.##"],
    expected: [
      [0, 4, I, I],
      [4, 0, I, I],
      [I, I, 0, I],
      [I, I, I, 0],
    ],
  },
];

describe("makeDist", () => {
  test.each(rooms)("room $name", ({ mundane, expected }) => {
    expect(makeDist(mundane)).toEqual(expected);
  });
});
