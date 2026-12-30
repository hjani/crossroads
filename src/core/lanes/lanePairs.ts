import type { TurnKind } from "./connection";

/**
 * Which lanes connect, worked out on numbers alone: no geometry, no ids. A
 * lane is its number `i`, counted from 1 out from the centerline (the `i` of
 * lane `(section, ±i)`); a road is its count of lanes. See `docs/lanes.md`,
 * Which lanes connect.
 */

/** Lane `incoming` of the road in connects to lane `outgoing` of the road out. */
export type LanePair = readonly [incoming: number, outgoing: number];

/**
 * A turn from road A to road B at a junction: which way, and how many lanes
 * the B has.
 */
export interface Turn {
  /** Never a U-turn: a junction has none. */
  readonly kind: TurnKind;
  readonly lanes: number;
}

/**
 * Lanes `1…m` in to lanes `1…n` out, the side with more lanes spread evenly
 * over the other, in order: each of its lanes in exactly one pair. In the
 * wider side's lane order.
 *
 * `M = max(m, n)`, `m' = min(m, n)`; lane `k + 1` of the wider side,
 * `k = 0…M − 1`, pairs with lane `j + 1` of the narrower:
 *
 * - each side spans the road as `[0, 1]`: wider lanes `1/M` across,
 *   narrower lanes `1/m'`
 * - the middle of wider lane `k + 1`: `(k + ½) / M`
 * - it lies in narrower lane `j + 1` for `j = ⌊(k + ½) / M · m'⌋`;
 *   times `2/2`, integers only:
 *
 *       j = ⌊(2k + 1)·m' / 2M⌋
 *
 * - exact: a whole quotient comes out whole, any other is at least `1/2M`
 *   off one
 * - a middle on a border (`2M` divides `(2k + 1)·m'`) lands on the higher
 *   lane → toward the curb: 3 into 2 → `1→1, 2→2, 3→2`
 * - `m = n` → `j = ⌊k + ½⌋ = k`: lane for lane
 * - `2k + 1 < 2M` → `j < m'`: always a lane
 * - `j` never falls as `k` grows → no two pairs cross
 */
export function spreadPairs(m: number, n: number): LanePair[] {
  const wide = Math.max(m, n);
  const narrow = Math.min(m, n);
  const pairs: LanePair[] = [];
  for (let k = 0; k < wide; k++) {
    const j = Math.floor(((2 * k + 1) * narrow) / (2 * wide));
    pairs.push(m >= n ? [k + 1, j + 1] : [j + 1, k + 1]);
  }
  return pairs;
}

/**
 * At a junction, the lane pairs of each turn road A can make, A having `n`
 * lanes in: one list per turn, in the order of `turns`. See `docs/lanes.md`,
 * Junction.
 *
 * - group: A's turns of one kind — left, straight or right
 * - its demand: the lanes of its widest road
 * - its window: A's lanes `s + 1…s + g` (`groupWindows`)
 * - a turn into road B, `n_B` lanes:
 *   - `g ≤ n_B` → `spreadPairs(g, n_B)`, A's lanes moved up by `s`
 *   - `g > n_B` → `n_B` window lanes, one to one, on the turn side: the
 *     first `n_B` turning left, the last `n_B` turning right
 *   - never straight on: a window is never wider than its demand, and the
 *     straight group has one road
 * - a lane of A in no window → no dead lane (`fillDeadLanes`)
 */
export function junctionPairs(n: number, turns: readonly Turn[]): LanePair[][] {
  const demand = new Map<TurnKind, number>();
  for (const { kind, lanes } of turns) {
    demand.set(kind, Math.max(demand.get(kind) ?? 0, lanes));
  }
  const windows = groupWindows(
    n,
    demand.get("left") ?? 0,
    demand.get("straight") ?? 0,
    demand.get("right") ?? 0,
  );

  const pairs = turns.map(({ kind, lanes }) => {
    if (kind === "uTurn") {
      throw new Error("A junction has no U-turns");
    }
    const { start: s, size: g } = windows[kind];
    if (g <= lanes) {
      return spreadPairs(g, lanes).map(([i, j]): LanePair => [s + i, j]);
    }
    const first = kind === "right" ? s + g - lanes : s;
    return Array.from({ length: lanes }, (_, j): LanePair => [
      first + j + 1,
      j + 1,
    ]);
  });
  return fillDeadLanes(n, pairs);
}

/**
 * `pairs`, one list per turn, with every lane of A, `1…n`, in at least one:
 * a lane in none takes the pairs of its nearest lane in some, a tie toward
 * the curb (the higher number). Each list in lane order.
 */
function fillDeadLanes(n: number, pairs: readonly LanePair[][]): LanePair[][] {
  const used = new Set(pairs.flat().map(([i]) => i));
  const nearestUsed = (i: number): number => {
    for (let d = 1; d < n; d++) {
      if (used.has(i + d)) {
        return i + d;
      }
      if (used.has(i - d)) {
        return i - d;
      }
    }
    throw new Error("A junction where road A makes no turn");
  };

  return pairs.map((list) => {
    const filled = [...list];
    for (let i = 1; i <= n; i++) {
      if (used.has(i)) {
        continue;
      }
      const donor = nearestUsed(i);
      for (const [from, to] of list) {
        if (from === donor) {
          filled.push([i, to]);
        }
      }
    }
    return filled.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  });
}

/** A group's window: A's lanes `start + 1…start + size`. */
interface Window {
  readonly start: number;
  readonly size: number;
}

/**
 * Each group's window among A's `n` lanes, given each group's demand: `d_L`,
 * `d_S`, `d_R`, 0 for a group A doesn't have. See `docs/lanes.md`, Junction.
 *
 * `n = 1` → lane 1 for every group. Else, `t` the number of turn groups:
 *
 * - own lanes: each turn 1, the straight `c = min(d_S, n − t)`
 * - spare `r = n − t − c` to the turns, up to `w = d − 1` more each; one at
 *   a time, left first, a turn dropping out at its `w`:
 *   - left gets `⌈r/2⌉`, or more where right drops out early: `r − w_R`
 *
 *         x_L = min(w_L, max(⌈r/2⌉, r − w_R)),   x_R = min(w_R, r − x_L)
 *
 *   - `r ≥ w_L + w_R` → each its `w`; what's left over stays in no window
 * - left from lane 1, right ending on lane `n`, the straight in the middle
 *   of the lanes between, a tie toward the centerline
 * - a window short of its `d` shares lanes next to it:
 *   - the straight: the left turn's lane, then the right turn's if still short
 *   - a turn: the straight's own lane on its side, if it has one and isn't
 *     sharing this turn's; a single own lane wanted by both → left
 *     - both ways → each lane left and straight: one's left crosses the
 *       other's straight
 *   - short → every spare lane taken → no lane between it and the lane it
 *     shares
 *   - a lane is shared by the straight and one turn only → never left and
 *     right on one lane
 */
function groupWindows(
  n: number,
  dLeft: number,
  dStraight: number,
  dRight: number,
): Record<"left" | "straight" | "right", Window> {
  if (n === 1) {
    const lane1 = { start: 0, size: 1 };
    return { left: lane1, straight: lane1, right: lane1 };
  }
  const hasLeft = dLeft > 0;
  const hasRight = dRight > 0;
  const t = (hasLeft ? 1 : 0) + (hasRight ? 1 : 0);
  const c = Math.min(dStraight, n - t);
  const r = n - t - c;
  const wLeft = Math.max(dLeft - 1, 0);
  const wRight = Math.max(dRight - 1, 0);
  const xLeft = Math.min(wLeft, Math.max(Math.ceil(r / 2), r - wRight));
  const xRight = Math.min(wRight, r - xLeft);

  const ownLeft = (hasLeft ? 1 : 0) + xLeft;
  const ownRight = (hasRight ? 1 : 0) + xRight;
  const straightStart = ownLeft + Math.floor((n - ownLeft - ownRight - c) / 2);

  const straightShort = dStraight - c;
  const straightSharesLeft = hasLeft && straightShort >= 1;
  const straightSharesRight = hasRight && straightShort >= (hasLeft ? 2 : 1);
  const leftShares = ownLeft < dLeft && c > 0 && !straightSharesLeft;
  const rightShares =
    ownRight < dRight &&
    c > 0 &&
    !straightSharesRight &&
    !(leftShares && c === 1);

  const plusOne = (shares: boolean) => (shares ? 1 : 0);
  return {
    left: { start: 0, size: ownLeft + plusOne(leftShares) },
    straight: {
      start: straightStart - plusOne(straightSharesLeft),
      size: c + plusOne(straightSharesLeft) + plusOne(straightSharesRight),
    },
    right: {
      start: n - ownRight - plusOne(rightShares),
      size: ownRight + plusOne(rightShares),
    },
  };
}
