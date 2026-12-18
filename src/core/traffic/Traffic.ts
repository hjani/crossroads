import type { LaneGraph } from "../lanes/LaneGraph";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { Meters, Seconds } from "../units";
import { TrafficQueues } from "./TrafficQueues";
import type { Vehicle } from "./vehicle";

/**
 * The cars on the network, as a simulation component (`docs/simulation.md`):
 * each step moves every car, keeping its queues up to date, then removes
 * those arrived and those whose path the network has changed under. See
 * `docs/traffic.md`.
 */
export class Traffic {
  private cars: Vehicle[] = [];
  private readonly queues: TrafficQueues;

  /**
   * `laneGraph` must be the network's own, and every car's path built from
   * it: cars share a queue only if they share the lane or connection itself.
   */
  constructor(
    private readonly network: RoadNetwork,
    laneGraph: LaneGraph,
  ) {
    this.queues = new TrafficQueues(laneGraph);
  }

  /** The cars driving now. */
  get vehicles(): readonly Vehicle[] {
    return this.cars;
  }

  /** Adds a car, wherever it is: see `hasRoomFor` first. */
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
   * `dt` seconds on: every car moved, then those arrived or out of date
   * removed (`docs/traffic.md`, Queues).
   *
   * Every speed is set from the gaps before any car moves → the result
   * doesn't depend on the order of the cars. The queues follow once every
   * car has moved → a car entering a lane is placed among the others where
   * they are now.
   */
  step(dt: Seconds): void {
    for (const car of this.cars) {
      car.updateSpeed(dt, this.queues.gapAhead(car));
    }
    for (const car of this.cars) {
      car.move(dt);
    }
    for (const car of this.cars) {
      this.queues.moved(car);
    }

    const version = this.network.version;
    const staying: Vehicle[] = [];
    for (const car of this.cars) {
      if (!car.arrived && car.version === version) {
        staying.push(car);
      } else {
        this.queues.remove(car);
      }
    }
    this.cars = staying;
  }
}
