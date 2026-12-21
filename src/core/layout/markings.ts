import type { Meters } from "../units";

/** Dash + gap along the centerline. See `docs/road-markings.md`. */
export const DASH_PERIOD_METERS: Meters = 4.5;
/** Bar + gap across a crossing. */
export const BAR_PERIOD_METERS: Meters = 1;
/** A marking line's width: `ℓ`. */
export const MARKING_LINE_WIDTH_METERS: Meters = 0.1;
/** How far an edge line is set in from the curb: `e`. */
export const EDGE_LINE_INSET_METERS: Meters = 0.2;
/** How far in from the curb an edge line's inner side is: `e + ℓ`. */
export const EDGE_LINE_INNER_METERS: Meters =
  EDGE_LINE_INSET_METERS + MARKING_LINE_WIDTH_METERS;
/**
 * How far a turn arrow's tip stays back from its section's crossing ahead:
 * `g`.
 */
export const TURN_ARROW_GAP_METERS: Meters = 1;
/** A turn arrow's length, tail to tip: `A`. */
export const TURN_ARROW_LENGTH_METERS: Meters = 3;

/**
 * The period a pattern is stretched to, so a whole number of them fits its
 * length exactly — or null when it is too short for one.
 *
 * `L = length`, `P = period`:
 *
 * - the nearest whole number of periods, stretched or squeezed to fill `L`:
 *
 *       n  = round(L / P)
 *       P' = L / n
 *
 * - `L / P' = n` → the pattern ends on a period boundary at both ends; a
 *   mark is centered in its period → half a gap at each end
 * - `n ≤ 0` → null: `L < P/2`, and the negative lengths of a refused plan
 */
export function fittedPeriodOf(length: Meters, period: Meters): Meters | null {
  const n = Math.round(length / period);
  return n > 0 ? length / n : null;
}
