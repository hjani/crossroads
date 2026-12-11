/**
 * A priority queue: items come out lowest priority first, ties in no
 * particular order.
 *
 * A binary heap in an array: the children of `i` at `2i + 1` and `2i + 2`,
 * no child's priority below its parent's → the lowest at `[0]`.
 */
export class MinHeap<T> {
  private readonly items: T[] = [];
  private readonly priorities: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: T, priority: number): void {
    this.items.push(item);
    this.priorities.push(priority);
    this.siftUp(this.items.length - 1);
  }

  /** Takes out the item of lowest priority; undefined when empty. */
  pop(): T | undefined {
    if (this.items.length === 0) {
      return undefined;
    }

    const top = this.items[0];
    this.swap(0, this.items.length - 1);
    this.items.pop();
    this.priorities.pop();
    this.siftDown(0);
    return top;
  }

  /** Moves the item at `i` up past every parent of higher priority. */
  private siftUp(i: number): void {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.priorities[parent] <= this.priorities[i]) {
        return;
      }
      this.swap(i, parent);
      i = parent;
    }
  }

  /** Moves the item at `i` down past every child of lower priority. */
  private siftDown(i: number): void {
    const n = this.items.length;
    for (;;) {
      let lowest = i;
      for (const child of [2 * i + 1, 2 * i + 2]) {
        if (child < n && this.priorities[child] < this.priorities[lowest]) {
          lowest = child;
        }
      }
      if (lowest === i) {
        return;
      }
      this.swap(i, lowest);
      i = lowest;
    }
  }

  private swap(i: number, j: number): void {
    [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
    [this.priorities[i], this.priorities[j]] = [
      this.priorities[j],
      this.priorities[i],
    ];
  }
}
