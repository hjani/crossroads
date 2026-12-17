import type { Meters } from "../units";

/** Dash + gap along the centerline. See `docs/road-markings.md`. */
export const DASH_PERIOD_METERS: Meters = 4.5;
/** Bar + gap across a crossing. */
export const BAR_PERIOD_METERS: Meters = 1;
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
