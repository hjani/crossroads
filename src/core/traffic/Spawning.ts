import type { LaneGraph } from "../lanes/LaneGraph";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { Section, SectionLocation } from "../network/types";
import { seededRandom } from "../random";
import { findRouteBetweenLocations } from "../routing/route";
import { laneRouteOf } from "./laneRoute";
import { pathOf } from "./path";
import type { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";

/**
 * Keeps `count` cars on the network, as a simulation component stepped after
 * `Traffic` (`docs/traffic.md`, Spawning): below `count`, one new car a step,
 * from a random place to another, in lanes picked at random, if it has room
 * where it starts.
 */
export class Spawning {
  private readonly random: () => number;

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

  /**
   * A new car, if there are fewer than `count`. None this step where the two
   * places don't connect, are one place, or the start has no room
   * (`Traffic.hasRoomFor`): the next step tries again, from new places.
   */
  step(): void {
    if (this.traffic.vehicles.length >= this.count) {
      return;
    }
    const start = this.randomLocation();
    const goal = this.randomLocation();
    if (start === null || goal === null) {
      return;
    }
    const route = findRouteBetweenLocations(this.network, start, goal);
    if (route === null) {
      return;
    }
    const path = pathOf(
      laneRouteOf(this.network, this.laneGraph, route, this.random),
    );
    if (path.lines.length === 0) {
      return;
    }
    const car = new Vehicle(path);
    if (this.traffic.hasRoomFor(car)) {
      this.traffic.add(car);
    }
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
