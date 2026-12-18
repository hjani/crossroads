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
  private readonly queues = new TrafficQueues();

  constructor(private readonly network: RoadNetwork) {}

  /** The cars driving now. */
  get vehicles(): readonly Vehicle[] {
    return this.cars;
  }

  add(vehicle: Vehicle): void {
    this.cars.push(vehicle);
    this.queues.add(vehicle);
  }

  /**
   * The gap from a car's front bumper to the rear bumper of the car ahead on
   * its path, `Infinity` with none in reach (`TrafficQueues.gapAhead`).
   * Throws for a car not driving here.
   */
  gapAhead(vehicle: Vehicle): Meters {
    return this.queues.gapAhead(vehicle);
  }

  /** `dt` seconds on: every car moved, then those arrived or out of date removed. */
  step(dt: Seconds): void {
    for (const car of this.cars) {
      const rearBefore = car.rearPartIndex;
      const frontBefore = car.frontPartIndex;
      car.step(dt);
      this.queues.moved(car, rearBefore, frontBefore);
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
