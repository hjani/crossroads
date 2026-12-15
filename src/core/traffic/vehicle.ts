import type { Vec2 } from "../geometry/point";
import { CAR, SpeedProfile, type DrivingParameters } from "./driving";
import {
  advanceAlong,
  directionOnPath,
  pointOnPath,
  type Path,
  type PathProgress,
} from "./path";

/**
 * A car driving a path: from rest, as fast as its speed profile allows. See
 * `docs/traffic.md`, Vehicle, and `docs/driving.md`, Moving. Position and
 * heading are worked out from its progress, never kept.
 */
export class Vehicle {
  private progress: PathProgress = { line: 0, s: 0 };
  private currentSpeed = 0;
  private readonly profile: SpeedProfile;

  constructor(
    readonly path: Path,
    private readonly parameters: DrivingParameters = CAR,
  ) {
    this.profile = new SpeedProfile(path, parameters);
  }

  /** The network version its path was built on; valid only for that one. */
  get version(): number {
    return this.path.version;
  }

  /** How fast it is going, in m/s. */
  get speed(): number {
    return this.currentSpeed;
  }

  /** At the end of its path; from the start on a path of no lines. */
  get arrived(): boolean {
    const { lines } = this.path;
    const last = lines.length - 1;
    return (
      last < 0 ||
      (this.progress.line === last && this.progress.s >= lines[last].length)
    );
  }

  /**
   * `dt` seconds on, `dt` in seconds: the speed first, sped up by `a·dt` but
   * no faster than allowed where the car is, then `speed·dt` meters on.
   * Nothing once arrived.
   */
  step(dt: number): void {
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
  }

  /** Where it is. Throws on a path of no lines: it is nowhere. */
  get position(): Vec2 {
    return pointOnPath(this.path, this.progress);
  }

  /** Which way it faces, as a unit vector. Throws as `position` does. */
  get heading(): Vec2 {
    return directionOnPath(this.path, this.progress);
  }
}
