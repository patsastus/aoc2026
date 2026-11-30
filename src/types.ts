import type { Viz } from "./viz/types";

export type Answer = string | number | bigint | undefined | void;
export type Part = (input: string, viz: Viz) => Answer | Promise<Answer>;

/** What each src/days/NN/index.ts exports. */
export interface DayModule {
  part1?: Part;
  part2?: Part;
}
