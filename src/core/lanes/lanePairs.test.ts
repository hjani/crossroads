import { describe, expect, it } from "vitest";
import { junctionPairs, spreadPairs, type Turn } from "./lanePairs";

describe("spreadPairs", () => {
  it("pairs equal counts lane for lane", () => {
    expect(spreadPairs(2, 2)).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it("merges 3 into 2, the middle lane toward the curb", () => {
    expect(spreadPairs(3, 2)).toEqual([
      [1, 1],
      [2, 2],
      [3, 2],
    ]);
  });

  it("splits 2 into 3 as the mirror of the merge", () => {
    expect(spreadPairs(2, 3)).toEqual([
      [1, 1],
      [2, 2],
      [2, 3],
    ]);
  });

  it("gives each narrower lane an equal share where it divides evenly", () => {
    expect(spreadPairs(4, 2)).toEqual([
      [1, 1],
      [2, 1],
      [3, 2],
      [4, 2],
    ]);
  });

  it("merges every lane into a single one", () => {
    expect(spreadPairs(3, 1)).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
  });

  it("sends a middle on a border toward the curb", () => {
    // Lane 3's middle, 2.5/5 across, is the border between the two.
    expect(spreadPairs(5, 2)).toEqual([
      [1, 1],
      [2, 1],
      [3, 2],
      [4, 2],
      [5, 2],
    ]);
  });
});

const left = (lanes: number): Turn => ({ kind: "left", lanes });
const straight = (lanes: number): Turn => ({ kind: "straight", lanes });
const right = (lanes: number): Turn => ({ kind: "right", lanes });

describe("junctionPairs", () => {
  it("never gives one lane both left and right", () => {
    // A T of 2-lane roads made a cross by a 1-lane road straight on. The
    // straight has no lane of its own: it shares the left turn's.
    expect(junctionPairs(2, [left(2), straight(1), right(2)])).toEqual([
      [
        [1, 1],
        [1, 2],
      ],
      [[1, 1]],
      [
        [2, 1],
        [2, 2],
      ],
    ]);
  });

  it("turns left from the left lanes, right from the right, straight on between", () => {
    // Straight on: 1 own lane, short of 2 → shares lane 1.
    expect(junctionPairs(3, [left(1), straight(2), right(1)])).toEqual([
      [[1, 1]],
      [
        [1, 1],
        [2, 2],
      ],
      [[3, 1]],
    ]);
  });

  it("shares both turns' lanes with a straight short of two", () => {
    expect(junctionPairs(2, [left(1), straight(2), right(1)])).toEqual([
      [[1, 1]],
      [
        [1, 1],
        [2, 2],
      ],
      [[2, 1]],
    ]);
  });

  it("goes straight on from the side with no turn", () => {
    expect(junctionPairs(3, [straight(2), right(2)])).toEqual([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [2, 1],
        [3, 2],
      ],
    ]);
    expect(junctionPairs(3, [left(2), straight(2)])).toEqual([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [2, 1],
        [3, 2],
      ],
    ]);
  });

  it("lets the left turn share a single straight lane both turns want", () => {
    expect(junctionPairs(3, [left(2), straight(1), right(2)])).toEqual([
      [
        [1, 1],
        [2, 2],
      ],
      [[2, 1]],
      [
        [3, 1],
        [3, 2],
      ],
    ]);
  });

  it("gives spare lanes to the turns that can use them", () => {
    expect(junctionPairs(5, [left(3), straight(1), right(1)])).toEqual([
      [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
      [[4, 1]],
      [[5, 1]],
    ]);
  });

  it("gives the odd spare lane to the left", () => {
    expect(junctionPairs(3, [left(2), right(2)])).toEqual([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [3, 1],
        [3, 2],
      ],
    ]);
  });

  it("sizes a group by its widest road, a narrower one on the turn side", () => {
    expect(junctionPairs(3, [left(1), left(2), right(2), right(1)])).toEqual([
      [[1, 1]],
      [
        [1, 1],
        [2, 2],
      ],
      [
        [3, 1],
        [3, 2],
      ],
      [[3, 1]],
    ]);
  });

  it("splits A's lanes over a wider road", () => {
    const split = [
      [1, 1],
      [1, 2],
    ];
    expect(junctionPairs(1, [left(2), right(2)])).toEqual([split, split]);
  });

  it("gives a lane in no window its nearest neighbor's turns, toward the curb on a tie", () => {
    // The 3-lane stem of a T into 1-lane arms: lane 2 between the two.
    expect(junctionPairs(3, [left(1), right(1)])).toEqual([
      [[1, 1]],
      [
        [2, 1],
        [3, 1],
      ],
    ]);
    // Spare lanes no turn wants: lane 3 straight on, 2 and 4 in no window.
    expect(junctionPairs(5, [left(1), straight(1), right(1)])).toEqual([
      [[1, 1]],
      [
        [2, 1],
        [3, 1],
      ],
      [
        [4, 1],
        [5, 1],
      ],
    ]);
  });

  it("gives every lane past the only window that window's turns", () => {
    // A Y, both branches to the left.
    const merged = [
      [1, 1],
      [2, 1],
      [3, 1],
    ];
    expect(junctionPairs(3, [left(1), left(1)])).toEqual([merged, merged]);
  });

  it("never sends a lane further left than a lane to its left", () => {
    // Every mix of left, straight and right roads of 1–3 lanes (0: none),
    // into A of 1–5 lanes. Rank: 0 left, 1 straight, 2 right.
    const kinds = ["left", "straight", "right"] as const;
    for (let n = 1; n <= 5; n++) {
      for (let code = 1; code < 4 ** kinds.length; code++) {
        const roads = kinds.flatMap((kind, rank) => {
          const lanes = Math.floor(code / 4 ** rank) % 4;
          return lanes > 0 ? [{ turn: { kind, lanes }, rank }] : [];
        });
        const pairs = junctionPairs(
          n,
          roads.map(({ turn }) => turn),
        );
        const ranksOf = (lane: number) =>
          roads.flatMap(({ rank }, t) =>
            pairs[t].some(([i]) => i === lane) ? [rank] : [],
          );
        const where = `n = ${n}, ${JSON.stringify(roads.map(({ turn }) => turn))}`;

        for (let i = 1; i < n; i++) {
          expect(Math.max(...ranksOf(i)), where).toBeLessThanOrEqual(
            Math.min(...ranksOf(i + 1)),
          );
        }
        for (let i = 1; n > 1 && i <= n; i++) {
          expect(ranksOf(i).includes(0) && ranksOf(i).includes(2), where).toBe(
            false,
          );
        }
      }
    }
  });
});
