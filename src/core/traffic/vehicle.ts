import type { Vec2 } from "../geometry/point";
import {
  advanceAlong,
  directionOnPath,
  pointOnPath,
  type Path,
  type PathProgress,
} from "./path";

/** How fast every car drives: about 50 km/h, a town's speed. */
export const CAR_SPEED_METERS_PER_SECOND = 14;

/**
 * A car driving a path at a constant speed. See `docs/traffic.md`, Vehicle.
 * Position and heading are worked out from its progress, never kept.
 */
export class Vehicle {
  private progress: PathProgress = { line: 0, s: 0 };

  /** `speed` in meters per second. */
  constructor(
    readonly path: Path,
    readonly speed: number,
  ) {}

  /** The network version its path was built on; valid only for that one. */
  get version(): number {
    return this.path.version;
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

  /** `speed·dt` meters on, `dt` in seconds. Nothing once arrived. */
  step(dt: number): void {
    if (!this.arrived) {
      this.progress = advanceAlong(this.path, this.progress, this.speed * dt);
    }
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
