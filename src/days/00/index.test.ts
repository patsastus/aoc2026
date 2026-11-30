import { describe, expect, test } from "bun:test";
import { Recorder } from "@/viz/recorder";
import { part1 } from ".";

const example = await Bun.file(`${import.meta.dir}/example.txt`).text();

describe("day 00 demo", () => {
  test("finds the shortest path", () => {
    expect(part1(example)).toBe(54);
  });

  test("records frames when visualizing", () => {
    const rec = new Recorder();
    part1(example, rec);
    expect(rec.frames.length).toBeGreaterThan(1);
    expect(rec.frames.at(-1)?.label).toStartWith("done");
  });
});
