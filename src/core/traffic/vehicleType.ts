import type { Meters, MetersPerSecond, MetersPerSecondSquared } from "../units";

/**
 * A kind of vehicle, shared by every car of the kind: its body, and how it
 * drives. See `docs/vehicle.md`, Vehicle type.
 */
export interface VehicleType {
  /** Bumper to bumper: `o_r + L + o_f`. */
  readonly length: Meters;
  readonly width: Meters;
  /** `o_f`: front axle to front bumper. */
  readonly frontOverhang: Meters;
  /** `o_r`: rear axle to rear bumper. */
  readonly rearOverhang: Meters;
  /** `L`: front axle to rear axle. */
  readonly wheelbase: Meters;
  /** `v0`: on a straight, nothing ahead. */
  readonly cruiseSpeed: MetersPerSecond;
  /** `a`: while speeding up. */
  readonly acceleration: MetersPerSecondSquared;
  /** `b`: while braking, planned. */
  readonly deceleration: MetersPerSecondSquared;
  /**
   * `b_max`: the most it can brake, for what could not be planned for: a car
   * appearing inside its stopping distance.
   */
  readonly emergencyDeceleration: MetersPerSecondSquared;
  /** `a_lat`: kept, in a curve. */
  readonly lateralAcceleration: MetersPerSecondSquared;
}

/**
 * A compact car's size and wheelbase, driven at a town's 50 km/h,
 * comfortable rather than sporty; full braking as on dry asphalt.
 */
export const CAR: VehicleType = {
  length: 3.57,
  width: 1.82,
  frontOverhang: 0.826,
  rearOverhang: 0.896,
  wheelbase: 1.848,
  cruiseSpeed: 14,
  acceleration: 3,
  deceleration: 4,
  emergencyDeceleration: 8,
  lateralAcceleration: 2.5,
};
