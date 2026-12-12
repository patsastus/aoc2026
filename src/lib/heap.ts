/** Binary min-heap: pop() returns the item with the smallest priority. */
export class MinHeap<T> {
  private items: T[] = [];
  private prios: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: T, priority: number) {
    this.items.push(item);
    this.prios.push(priority);
    this.up(this.items.length - 1);
  }

  /** Smallest-priority entry as [item, priority], or undefined when empty. */
  pop(): [T, number] | undefined {
    if (this.items.length === 0) return undefined;
    const top: [T, number] = [this.items[0]!, this.prios[0]!];
    const lastItem = this.items.pop()!;
    const lastPrio = this.prios.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.prios[0] = lastPrio;
      this.down(0);
    }
    return top;
  }

  private swap(i: number, j: number) {
    [this.items[i], this.items[j]] = [this.items[j]!, this.items[i]!];
    [this.prios[i], this.prios[j]] = [this.prios[j]!, this.prios[i]!];
  }

  private up(i: number) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.prios[parent]! <= this.prios[i]!) return;
      this.swap(i, parent);
      i = parent;
    }
  }

  private down(i: number) {
    const n = this.prios.length;
    while (true) {
      const l = 2 * i + 1;
      const r = l + 1;
      let min = i;
      if (l < n && this.prios[l]! < this.prios[min]!) min = l;
      if (r < n && this.prios[r]! < this.prios[min]!) min = r;
      if (min === i) return;
      this.swap(i, min);
      i = min;
    }
  }
}
