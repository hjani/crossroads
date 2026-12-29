import type { LaneGraph } from "../lanes/LaneGraph";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { Meters, Seconds } from "../units";
import { Junctions } from "./Junctions";
import { TrafficQueues } from "./TrafficQueues";
import type { Vehicle } from "./vehicle";

/**
 * The cars on the network, as a simulation component (`docs/simulation.md`):
 * each step removes those whose path the network has changed under, changes
 * the lights at junctions, and moves every car, keeping its queues up to
 * date. See `docs/traffic.md`.
 */
export class Traffic {
  private cars: Vehicle[] = [];
  private readonly queues: TrafficQueues;
  private readonly junctions: Junctions;

  /**
   * `laneGraph` must be the network's own, and every car's path built from
   * it: cars share a queue only if they share the lane or connection itself.
   */
  constructor(
    private readonly network: RoadNetwork,
    laneGraph: LaneGraph,
  ) {
    this.queues = new TrafficQueues(laneGraph);
    this.junctions = new Junctions(network, laneGraph, this.queues);
  }

  /** The cars driving now. */
  get vehicles(): readonly Vehicle[] {
    return this.cars;
  }

  /**
   * Adds a car, wherever it is on its first lane: see `hasRoomFor` first. Not
   * with its nose in a junction: the lights there wouldn't know of it.
   */
  add(vehicle: Vehicle): void {
    this.cars.push(vehicle);
    this.queues.add(vehicle);
  }

  /**
   * Whether a car not yet added has room to enter where it stands: no car
   * ahead too close, none behind that couldn't stop for it
   * (`TrafficQueues.hasRoomFor`).
   */
  hasRoomFor(vehicle: Vehicle): boolean {
    return this.queues.hasRoomFor(vehicle);
  }

  /**
   * The gap from a car's front bumper to the rear bumper of the car ahead on
   * its path, `Infinity` with none in reach (`TrafficQueues.gapAhead`).
   * Throws for a car not driving here.
   */
  gapAhead(vehicle: Vehicle): Meters {
    return this.queues.gapAhead(vehicle);
  }

  /**
   * `dt` seconds on: the cars out of date removed, the lights changed, every
   * car moved, then those arrived removed (`docs/traffic.md`, Queues).
   *
   * Every speed is set from the gaps before any car moves → the result
   * doesn't depend on the order of the cars. The queues follow once every
   * car has moved → a car entering a lane is placed among the others where
   * they are now.
   */
  step(dt: Seconds): void {
    const version = this.network.version;
    this.removeCars((car) => car.version !== version);

    this.junctions.step(dt);
    for (const car of this.cars) {
      const gap = Math.min(
        this.queues.gapAhead(car),
        this.junctions.gapToRed(car),
      );
      car.updateSpeed(dt, gap);
    }
    for (const car of this.cars) {
      car.move(dt);
    }
    for (const car of this.cars) {
      this.queues.moved(car);
      this.junctions.moved(car);
    }

    this.removeCars((car) => car.arrived);
  }

  private removeCars(isGone: (car: Vehicle) => boolean): void {
    const staying: Vehicle[] = [];
    for (const car of this.cars) {
      if (isGone(car)) {
        this.queues.remove(car);
        this.junctions.remove(car);
      } else {
        staying.push(car);
      }
    }
    this.cars = staying;
  }
}
