import { lineLength } from "../geometry/lineGeometry";
import type { Lane } from "../lanes/lane";
import type { LaneGraph } from "../lanes/LaneGraph";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { Section, SectionLocation } from "../network/types";
import { seededRandom } from "../random";
import { findRouteBetweenLocations } from "../routing/route";
import type { Meters } from "../units";
import { MINIMUM_GAP } from "./driving";
import { laneRouteOf } from "./laneRoute";
import { pathOf } from "./path";
import type { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";
import { CAR, type VehicleType } from "./vehicleType";

/**
 * Keeps `count` cars on the network or waiting to enter it, as a simulation
 * component stepped after `Traffic` (`docs/traffic.md`, Spawning): below
 * `count`, one new car a step, from a random place to another, in lanes
 * picked at random. One with no room where it starts waits there.
 */
export class Spawning {
  private readonly random: () => number;
  private waitingCars: Vehicle[] = [];

  /**
   * The same `seed` on the same network → the same cars. `laneGraph` must be
   * the network's own, the one `traffic` was given.
   */
  constructor(
    private readonly network: RoadNetwork,
    private readonly laneGraph: LaneGraph,
    private readonly traffic: Traffic,
    private readonly count: number,
    seed: number,
  ) {
    this.random = seededRandom(seed);
  }

  /** The cars made that have had no room where they start, oldest first. */
  get waiting(): readonly Vehicle[] {
    return this.waitingCars;
  }

  /**
   * The waiting cars made for an older network version dropped; a new car
   * made, if fewer than `count` are driving and waiting; then each waiting
   * car let in, oldest first, if it has room where it starts
   * (`Traffic.hasRoomFor`). One let in is on the network before the next is
   * tried → two never take one place.
   */
  step(): void {
    const version = this.network.version;
    this.waitingCars = this.waitingCars.filter(
      (car) => car.version === version,
    );
    if (this.traffic.vehicles.length + this.waitingCars.length < this.count) {
      const car = this.newCar();
      if (car !== null) {
        this.waitingCars.push(car);
      }
    }

    const stillWaiting: Vehicle[] = [];
    for (const car of this.waitingCars) {
      if (this.traffic.hasRoomFor(car)) {
        this.traffic.add(car);
      } else {
        stillWaiting.push(car);
      }
    }
    this.waitingCars = stillWaiting;
  }

  /**
   * A car from a random place to another, its start moved to where its whole
   * body is on its lane (`startOnLane`). Null where there is no such place,
   * the two don't connect, or the goal isn't ahead of the start: the next
   * step tries again, from new places.
   */
  private newCar(): Vehicle | null {
    const start = this.randomLocation();
    const goal = this.randomLocation();
    if (start === null || goal === null) {
      return null;
    }
    const route = findRouteBetweenLocations(this.network, start, goal);
    if (route === null) {
      return null;
    }
    const laneRoute = laneRouteOf(
      this.network,
      this.laneGraph,
      route,
      this.random,
    );
    const laneStart = startOnLane(laneRoute.lanes[0], laneRoute.start, CAR);
    if (laneStart === null) {
      return null;
    }
    const path = pathOf({ ...laneRoute, start: laneStart });
    return path.lines.length === 0 ? null : new Vehicle(path, CAR);
  }

  /**
   * A random place on the network, spread evenly per meter of road; null on
   * an empty network.
   *
   * One number does both draws: `r` uniform over the sections' lengths laid
   * end to end, in network order. The section it falls in is chosen in
   * proportion to its length, and how far into it, `s`, is uniform along it.
   */
  private randomLocation(): SectionLocation | null {
    let total = 0;
    for (const section of this.network.allSections()) {
      total += section.length;
    }
    let r = this.random() * total;
    let last: Section | null = null;
    for (const section of this.network.allSections()) {
      if (r < section.length) {
        return { section: section.id, s: r };
      }
      r -= section.length;
      last = section;
    }
    // Rounding in the subtractions can leave `r` a hair past the last end.
    return last === null ? null : { section: last.id, s: last.length };
  }
}

/**
 * The place nearest `start` where a car has its whole body on `lane`, and its
 * front bumper at least `s0` before the exit; null on a lane too short for
 * that. Both places are the front axle's, in meters from the lane's entry.
 */
function startOnLane(
  lane: Lane,
  start: Meters,
  type: VehicleType,
): Meters | null {
  const { from, to, geometry } = lane.centerline;
  const length = lineLength(from, to, geometry);
  const first = type.wheelbase + type.rearOverhang;
  const last = length - MINIMUM_GAP - type.frontOverhang;
  return first > last ? null : Math.min(Math.max(start, first), last);
}
