import { unitDirection, type Vec2 } from "../geometry/point";
import type { Meters, MetersPerSecond, Seconds } from "../units";
import { CAR, SpeedProfile, type DrivingParameters } from "./driving";
import {
  advanceAlong,
  directionOnPath,
  pointOnPath,
  type Path,
  type PathProgress,
} from "./path";

/**
 * A car driving a path: from rest, as fast as its speed profile allows, its
 * body turning as a car's does. See `docs/traffic.md`, Vehicle, and
 * `docs/driving.md`, Moving and Turning. The front axle is worked out from
 * its progress; the rear axle is kept, dragged after it.
 */
export class Vehicle {
  private progress: PathProgress = { line: 0, s: 0 };
  private currentSpeed: MetersPerSecond = 0;
  private rear: Vec2;
  private readonly profile: SpeedProfile;

  /**
   * At rest at the path's start, the rear axle `L` straight behind the front.
   * Throws on a path of no lines: there is nowhere to put it.
   */
  constructor(
    readonly path: Path,
    private readonly parameters: DrivingParameters = CAR,
  ) {
    if (path.lines.length === 0) {
      throw new Error("A vehicle on a path of no lines");
    }
    this.profile = new SpeedProfile(path, parameters);
    const front = this.frontAxle;
    const heading = directionOnPath(path, this.progress);
    this.rear = {
      x: front.x - parameters.wheelbase * heading.x,
      z: front.z - parameters.wheelbase * heading.z,
    };
  }

  /** The network version its path was built on; valid only for that one. */
  get version(): number {
    return this.path.version;
  }

  /** How fast it is going. */
  get speed(): MetersPerSecond {
    return this.currentSpeed;
  }

  /** At the end of its path. */
  get arrived(): boolean {
    const { lines } = this.path;
    const last = lines.length - 1;
    return this.progress.line === last && this.progress.s >= lines[last].length;
  }

  /**
   * `dt` seconds on: the speed first, sped up by `a·dt` but no faster than
   * allowed where the car is, then `speed·dt` meters on, then the rear axle
   * dragged after the front. Nothing once arrived.
   */
  step(dt: Seconds): void {
    if (this.arrived) {
      return;
    }
    this.currentSpeed = Math.min(
      this.currentSpeed + this.parameters.acceleration * dt,
      this.profile.allowedAt(this.progress),
    );
    this.progress = advanceAlong(
      this.path,
      this.progress,
      this.currentSpeed * dt,
    );
    this.rear = dragRearAxle(
      this.rear,
      this.frontAxle,
      this.parameters.wheelbase,
    );
  }

  /** Where its front axle is: on the path, as far as it has driven. */
  get frontAxle(): Vec2 {
    return pointOnPath(this.path, this.progress);
  }

  /** Where its rear axle is: `L` behind the front, cutting inside curves. */
  get rearAxle(): Vec2 {
    return this.rear;
  }

  /** Which way it faces, from the rear axle to the front, as a unit vector. */
  get heading(): Vec2 {
    return unitDirection(this.rear, this.frontAxle);
  }
}

/**
 * Where a rear axle ends up once its front axle has moved to `front`:
 * dragged after it, never sideways, until `wheelbase` behind it again. See
 * `docs/driving.md`, Turning.
 *
 * `B` the rear axle, `F'` the front axle's new place, `L` the wheelbase:
 *
 * - the rear wheels neither steer nor slip sideways → the rear moves only
 *   along the body, the line from it to the front
 * - the body taken as it is at the end of the step, `F' − B`; the rear moves
 *   along it until `L` from `F'`:
 *
 *       B' = F' − L·(F' − B)/|F' − B|
 *
 * What follows:
 * - the exact curve (a tractrix) follows the body as it turns during the
 *   step → off by an amount that shrinks with the step; centimeters at
 *   60 steps a second
 * - before the step `|F − B| = L`; a front moving `δ < L` → `|F' − B| ≥
 *   L − δ > 0` → never a division by zero
 * - on a straight the rear stays on the line; on a circle of radius `R` it
 *   settles on radius `√(R² − L²)`, the body tangent to its circle
 */
export function dragRearAxle(rear: Vec2, front: Vec2, wheelbase: Meters): Vec2 {
  const body = unitDirection(rear, front);
  return {
    x: front.x - wheelbase * body.x,
    z: front.z - wheelbase * body.z,
  };
}
