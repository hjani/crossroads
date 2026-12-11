import { describe, expect, it } from "vitest";
import { MinHeap } from "./minHeap";

describe("MinHeap", () => {
  it("is empty to start with", () => {
    const heap = new MinHeap<string>();

    expect(heap.size).toBe(0);
    expect(heap.pop()).toBeUndefined();
  });

  it("gives items back lowest priority first, whatever order they came in", () => {
    const heap = new MinHeap<number>();
    const priorities = [5, 3, 8, 1, 9, 2, 7, 4, 6, 0];
    for (const priority of priorities) {
      heap.push(priority, priority);
    }

    const popped: (number | undefined)[] = [];
    while (heap.size > 0) {
      popped.push(heap.pop());
    }

    expect(popped).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("keeps its order with pushes between pops", () => {
    const heap = new MinHeap<string>();
    heap.push("c", 3);
    heap.push("a", 1);
    expect(heap.pop()).toBe("a");

    heap.push("b", 2);
    heap.push("d", 4);
    expect(heap.pop()).toBe("b");
    expect(heap.pop()).toBe("c");
    expect(heap.pop()).toBe("d");
    expect(heap.size).toBe(0);
  });

  it("gives back every item of equal priority", () => {
    const heap = new MinHeap<string>();
    heap.push("a", 1);
    heap.push("b", 1);
    heap.push("c", 1);

    const popped = [heap.pop(), heap.pop(), heap.pop()];

    expect(popped.sort()).toEqual(["a", "b", "c"]);
  });
});
