/** Non-empty-trailing lines of the input (drops the final newline). */
export const lines = (input: string): string[] => input.trimEnd().split("\n");

/** Blank-line separated blocks, each split into lines. */
export const blocks = (input: string): string[][] => input.trimEnd().split(/\n\s*\n/).map(lines);

/** Every integer in the string, including negatives. */
export const ints = (s: string): number[] => (s.match(/-?\d+/g) ?? []).map(Number);
