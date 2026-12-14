import { lines } from "./input";

export type Pos = [x: number, y: number];

/** Orthogonal steps: up, right, down, left (y grows down). */
export const DIRS4: readonly Pos[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Orthogonal + diagonal steps. */
export const DIRS8: readonly Pos[] = [...DIRS4, [1, -1], [1, 1], [-1, 1], [-1, -1]];

/** String key for Sets/Maps of positions. */
export const key = (x: number, y: number) => `${x},${y}`;
export const keyP = (p: Pos) => `${p[0]},${p[1]}`;
export const unkey = (k: string): Pos => k.split(",").map(Number) as Pos;

//Pos helpers
export const add = (a: Pos, b: Pos): Pos => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Pos, b: Pos): Pos => [a[0] - b[0], a[1] - b[1]];
export const inbds = (a: Pos, g: readonly {length: number}[]): boolean =>
  a[0] >= 0 && a[1] >= 0 && a[0] < g[0]!.length && a[1] < g.length;

export class Grid {
  readonly cells: string[][];
  readonly width: number;
  readonly height: number;

  constructor(input: string) {
    this.cells = lines(input).map((l) => [...l]);
    this.height = this.cells.length;
    this.width = this.cells[0]?.length ?? 0;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** The char at (x, y), or undefined when out of bounds. */
  get(x: number, y: number): string | undefined {
    return this.cells[y]?.[x];
  }

  set(x: number, y: number, c: string) {
    const row = this.cells[y];
    if (row && x >= 0 && x < this.width) row[x] = c;
  }

  /** Position of the first occurrence of `c`. */
  find(c: string): Pos | undefined {
    for (let y = 0; y < this.height; y++) {
      const x = this.cells[y]!.indexOf(c);
      if (x !== -1) return [x, y];
    }
  }

  findAll(c: string): Pos[] {
    let result = new Array<Pos>();
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.cells[y]![x] === c) result.push([x, y]);
      }
    }
    return result;
  }

  *neighbors(x: number, y: number, dirs: readonly Pos[] = DIRS4): Generator<Pos> {
    for (const [dx, dy] of dirs) if (this.inBounds(x + dx, y + dy)) yield [x + dx, y + dy];
  }

  toString(): string {
    return this.cells.map((r) => r.join("")).join("\n");
  }

  id(a: Pos): number{
    return a[1] * this.width + a[0];
  }

  pairID(a: Pos, b: Pos): number {
    return this.id(a) * this.height * this.width + this.id(b);
  }

  unID(id: number): Pos {
    return [id % this.width, Math.floor(id / this.width)];
  }

  unPair(id: number): [Pos, Pos] {
    const N = this.height * this.width;
    return [this.unID(Math.floor(id / N)), this.unID(id % N)];
  }

}
