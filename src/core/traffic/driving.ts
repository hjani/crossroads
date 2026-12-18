import { arcCircle } from "../geometry/arc";
import type { PrimitiveLine } from "../geometry/lineGeometry";
import type { Meters, MetersPerSecond, MetersPerSecondSquared } from "../units";
import { lineAt, type Path, type PathProgress } from "./path";
import type { VehicleType } from "./vehicleType";

/**
 * `s0`: the gap a car leaves to the car ahead once stopped, the same for
 * every car (`docs/driving.md`, Parameters).
 */
export const MINIMUM_GAP: Meters = 2;

/**
 * The shortest gap behind a stopped car from which a car going `speed` can
 * still stop `s0` short of it, braking at `b` (`docs/driving.md`,
 * Following).
 *
 * - braking from `v` to 0 at `b` takes `v²/2b`, and `s0` is left over:
 *
 *       gap = s0 + v²/2b
 *
 * What follows:
 * - `followSpeed` turned around: `followSpeed(stoppingGap(v)) = v`
 * - at rest → `s0`
 */
export function stoppingGap(
  speed: MetersPerSecond,
  { deceleration }: VehicleType,
): Meters {
  return MINIMUM_GAP + (speed * speed) / (2 * deceleration);
}

/**
 * How far ahead of a car's front bumper the car ahead can still slow it
 * down; one further away is not looked for (`docs/driving.md`, Following).
 *
 * `g` the gap to the car ahead, `b` the deceleration, `v0` the cruising
 * speed:
 *
 * - the car ahead allows `√(2b·(g − s0))`, taken as if it could stop dead
 * - that is at least `v0` once `2b·(g − s0) ≥ v0²`:
 *
 *       reach = s0 + v0²/2b = stoppingGap(v0)
 *
 * What follows:
 * - past it, the car ahead allows more than the speed profile ever does
 *   (`v0` at most) → it can't slow the car down
 */
export function followingReach(type: VehicleType): Meters {
  return stoppingGap(type.cruiseSpeed, type);
}

/**
 * The highest speed a car can have `gap` behind the car ahead and still stop
 * `s0` short of it braking at `b`, taking the car ahead as if it could stop
 * dead where it is (`docs/driving.md`, Following).
 *
 * `g` the gap, bumper to bumper; `s0` the gap left once stopped; `b` the
 * deceleration:
 *
 * - the car ahead stopping dead → a place `g − s0` ahead allowing 0
 * - `highestSpeedBefore` with `x = 0`, `d = g − s0`:
 *
 *       follow = √(2b·max(0, g − s0))
 *
 * What follows:
 * - nothing the car ahead does stops it faster than dead → the car behind
 *   never has to brake harder than `b`; only a car appearing ahead can make
 *   it
 * - following at the limit behind a stopped car, the gap shrinks by `v·Δt` a
 *   step → `follow` falls by about `b·Δt` → braking at `b`
 * - `g ≤ s0` → 0; `g = Infinity`, no car ahead → no limit
 */
export function followSpeed(
  gap: Meters,
  { deceleration }: VehicleType,
): MetersPerSecond {
  return highestSpeedBefore(0, Math.max(0, gap - MINIMUM_GAP), deceleration);
}

/**
 * The highest speed a line may be driven at: `v0` on a straight, less on an
 * arc tight enough to push a car sideways harder than `a_lat`.
 *
 * `R` the arc's radius, `v` the speed:
 *
 * - going round a circle at `v` accelerates toward its center by `v²/R`
 * - kept at or under `a_lat`: `v²/R ≤ a_lat` → `v ≤ √(a_lat·R)`
 *
 *       lim = min(v0, √(a_lat·R))
 *
 * What follows:
 * - full speed from `R = v0²/a_lat` on
 * - an arc with no circle, its `via` in line with its ends, is a straight
 */
export function speedLimit(
  { from, to, geometry }: PrimitiveLine,
  { cruiseSpeed, lateralAcceleration }: VehicleType,
): MetersPerSecond {
  const circle =
    geometry.kind === "arc" ? arcCircle(from, to, geometry.via) : null;
  return circle === null
    ? cruiseSpeed
    : Math.min(cruiseSpeed, Math.sqrt(lateralAcceleration * circle.radius));
}

/**
 * The highest speed a car can have `distance` before a place allowing
 * `speed`, and still slow down to it by then, at `deceleration`.
 *
 * `x` the speed allowed there, `d` the distance, `b` the deceleration, `v` the
 * speed sought:
 *
 * - constant deceleration, speed against distance (no time):
 *   `v² − x² = 2b·d`
 *
 *       v = √(x² + 2b·d)
 *
 * What follows:
 * - `d = 0` → `x`: the place itself
 * - grows with `d`: the further away, the less braking is needed yet
 */
function highestSpeedBefore(
  speed: MetersPerSecond,
  distance: Meters,
  deceleration: MetersPerSecondSquared,
): MetersPerSecond {
  return Math.sqrt(speed * speed + 2 * deceleration * distance);
}

/**
 * The highest speed allowed at every place along a path, worked out once: a
 * path never changes. See `docs/driving.md`, Speed profile.
 *
 * `L_i` line `i`'s length, `lim_i` its speed limit (`speedLimit`); `e_i` the
 * highest speed entering line `i`, `x_i` leaving it; `√(x² + 2b·d)` the
 * highest speed `d` meters before a place allowing `x`
 * (`highestSpeedBefore`):
 *
 * - backward from the goal, where the car stops; leaving a line is entering
 *   the next:
 *
 *       x_last = 0
 *       e_i = min(lim_i, √(x_i² + 2b·L_i))
 *       x_{i−1} = e_i
 *
 * - at `s` on line `i`, `L_i − s` meters before its end, with
 *   `r(s) = √(x_i² + 2b·(L_i − s))`: `allowed = min(lim_i, r(s))`
 * - `e_i = min(lim_i, r(0))` and `r(s) ≤ r(0)` → `e_i` can stand in for
 *   `lim_i`: `min(e_i, r(s)) = min(lim_i, r(0), r(s)) = min(lim_i, r(s))`
 *
 *       allowed = min(e_i, r(s))
 *
 * What follows:
 * - the entry speed holds along a line until braking for its exit has to
 *   start
 * - `x_i ≤ lim_{i+1}` → a car leaves a line no faster than the next allows
 * - every limit ahead is in `x_i` → one line read per query, however long the
 *   path
 * - a path of no lines has nothing to tell: every query throws
 */
export class SpeedProfile {
  /** `e_i`. */
  private readonly entrySpeeds: MetersPerSecond[] = [];
  /** `x_i`. */
  private readonly exitSpeeds: MetersPerSecond[] = [];
  private readonly deceleration: MetersPerSecondSquared;

  constructor(
    private readonly path: Path,
    type: VehicleType,
  ) {
    this.deceleration = type.deceleration;
    let exit = 0;
    for (let i = path.lines.length - 1; i >= 0; i--) {
      const line = path.lines[i];
      const entry = Math.min(
        speedLimit(line, type),
        highestSpeedBefore(exit, line.length, this.deceleration),
      );
      this.entrySpeeds[i] = entry;
      this.exitSpeeds[i] = exit;
      exit = entry;
    }
  }

  /** The highest speed allowed where a progress has reached. */
  allowedAt(progress: PathProgress): MetersPerSecond {
    const ahead = lineAt(this.path, progress).length - progress.s;
    return Math.min(
      this.entrySpeeds[progress.line],
      highestSpeedBefore(
        this.exitSpeeds[progress.line],
        ahead,
        this.deceleration,
      ),
    );
  }
}
