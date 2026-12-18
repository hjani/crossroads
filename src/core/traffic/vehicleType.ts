import type { Meters, MetersPerSecond, MetersPerSecondSquared } from "../units";

/**
 * A kind of vehicle, shared by every car of the kind: its body, and how it
 * drives. See `docs/vehicle.md`, Vehicle type.
 */
export interface VehicleType {
  /** Bumper to bumper; the body is centered between the axles. */
  readonly length: Meters;
  readonly width: Meters;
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
 * `o`: from an axle to its bumper, the same at both ends, the body being
 * centered between the axles.
 */
export function overhang({ length, wheelbase }: VehicleType): Meters {
  return (length - wheelbase) / 2;
}

/**
 * A compact car's size and wheelbase, driven at a town's 50 km/h,
 * comfortable rather than sporty; full braking as on dry asphalt.
 */
export const CAR: VehicleType = {
  length: 4.5,
  width: 1.8,
  wheelbase: 2.7,
  cruiseSpeed: 14,
  acceleration: 3,
  deceleration: 4,
  emergencyDeceleration: 8,
  lateralAcceleration: 2.5,
};
