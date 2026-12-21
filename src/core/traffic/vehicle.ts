import { turnAngle, unitDirection, type Vec2 } from "../geometry/point";
import type { Meters, MetersPerSecond, Radians, Seconds } from "../units";
import { followSpeed, SpeedProfile } from "./driving";
import {
  advanceAlong,
  directionOnPath,
  distanceAlong,
  partIndexAt,
  pointOnPath,
  type Path,
  type PathProgress,
} from "./path";
import { CAR, type VehicleType } from "./vehicleType";

/**
 * A car driving a path: from rest, as fast as its speed profile allows, its
 * body turning as a car's does. See `docs/vehicle.md`, and
 * `docs/driving.md`, Moving. The front axle is worked out from its progress;
 * the rear axle is kept, dragged after it.
 */
export class Vehicle {
  private progress: PathProgress = { line: 0, s: 0 };
  private currentSpeed: MetersPerSecond = 0;
  private rear: Vec2;
  private readonly profile: SpeedProfile;
  private frontPart: number;
  private rearPart: number;
  private frontPartBefore: number;
  private rearPartBefore: number;
  private gapAhead: Meters = Infinity;

  /**
   * At rest at the path's start, the rear axle `L` straight behind the front.
   * Throws on a path of no lines: there is nowhere to put it.
   */
  constructor(
    readonly path: Path,
    readonly type: VehicleType = CAR,
  ) {
    if (path.lines.length === 0) {
      throw new Error("A vehicle on a path of no lines");
    }
    this.profile = new SpeedProfile(path, type);
    const front = this.frontAxle;
    const heading = directionOnPath(path, this.progress);
    this.rear = {
      x: front.x - type.wheelbase * heading.x,
      z: front.z - type.wheelbase * heading.z,
    };
    this.frontPart = partIndexAt(path, this.frontAlongPath);
    this.rearPart = partIndexAt(path, this.rearAlongPath);
    this.frontPartBefore = this.frontPart;
    this.rearPartBefore = this.rearPart;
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
   * Its front bumper, in meters along its path from the path's start: `o_f`
   * ahead of the front axle.
   */
  get frontAlongPath(): Meters {
    return distanceAlong(this.path, this.progress) + this.type.frontOverhang;
  }

  /**
   * Its rear bumper, in meters along its path from the path's start:
   * `L + o_r` behind the front axle. Negative while behind the path's start.
   */
  get rearAlongPath(): Meters {
    return (
      distanceAlong(this.path, this.progress) -
      this.type.wheelbase -
      this.type.rearOverhang
    );
  }

  /**
   * The part of its path its front bumper is on, as an index into
   * `path.parts`; −1 on a path of no parts.
   */
  get frontPartIndex(): number {
    return this.frontPart;
  }

  /**
   * The part of its path its rear bumper is on, as an index into
   * `path.parts`: the first while behind the path's start; −1 on a path of
   * no parts. Its body covers this part, `frontPartIndex`, and every one
   * between.
   */
  get rearPartIndex(): number {
    return this.rearPart;
  }

  /** `frontPartIndex` before its last `move`: the borders it crossed then. */
  get frontPartIndexBefore(): number {
    return this.frontPartBefore;
  }

  /** `rearPartIndex` before its last `move`. */
  get rearPartIndexBefore(): number {
    return this.rearPartBefore;
  }

  /** `dt` seconds on, on its own: `updateSpeed`, then `move`. */
  step(dt: Seconds, gapAhead: Meters = Infinity): void {
    this.updateSpeed(dt, gapAhead);
    this.move(dt);
  }

  /**
   * The speed for the next `dt` seconds: sped up by `a·dt`, but no faster
   * than allowed where the car is, nor than the car ahead allows from
   * `gapAhead` (`followSpeed`); and slowed by no more than `b_max·dt`, even
   * if that is still too fast. Moves nothing → changes no other car's gap.
   * Nothing once arrived.
   */
  updateSpeed(dt: Seconds, gapAhead: Meters = Infinity): void {
    this.gapAhead = gapAhead;
    if (this.arrived) {
      return;
    }
    this.currentSpeed = Math.max(
      this.currentSpeed - this.type.emergencyDeceleration * dt,
      Math.min(
        this.currentSpeed + this.type.acceleration * dt,
        this.profile.allowedAt(this.progress),
        followSpeed(gapAhead, this.type),
      ),
    );
  }

  /**
   * `speed·dt` meters on, then the rear axle dragged after the front, and the
   * parts its body covers brought up to date. Never past the rear bumper
   * ahead, the gap given to the last `updateSpeed`: a car that would drive
   * through it stops at it instead, at speed 0; one already overlapping it
   * holds still. Nothing once arrived.
   */
  move(dt: Seconds): void {
    this.frontPartBefore = this.frontPart;
    this.rearPartBefore = this.rearPart;
    if (this.arrived) {
      return;
    }
    let distance = this.currentSpeed * dt;
    if (distance > this.gapAhead) {
      distance = Math.max(0, this.gapAhead);
      this.currentSpeed = 0;
    }
    this.progress = advanceAlong(this.path, this.progress, distance);
    this.rear = dragRearAxle(this.rear, this.frontAxle, this.type.wheelbase);
    this.frontPart = partIndexAt(
      this.path,
      this.frontAlongPath,
      this.frontPart,
    );
    this.rearPart = partIndexAt(this.path, this.rearAlongPath, this.rearPart);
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

  /**
   * The front wheels' angle `δ`: from its heading to its path's direction at
   * the front axle, positive to the right. See `docs/vehicle.md`, Steering.
   *
   * `h` the heading, `t` the path's direction at the front axle:
   *
   * - the front axle moves along the path → its wheels point along `t`
   * - the angle from `h` to `t`:
   *
   *       δ = turnAngle(h, t)
   *
   * What follows:
   * - on a straight, the rear on it behind the front: `t = h` → `δ = 0`
   * - settled on an arc of radius `R`: `sin δ = L/R` (`docs/vehicle.md`,
   *   Turning's picture, right panel)
   * - drawn only: nothing in core reads it
   */
  get steeringAngle(): Radians {
    return turnAngle(this.heading, directionOnPath(this.path, this.progress));
  }
}

/**
 * Where a rear axle ends up once its front axle has moved to `front`:
 * dragged after it, never sideways, until `wheelbase` behind it again. See
 * `docs/vehicle.md`, Turning.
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
