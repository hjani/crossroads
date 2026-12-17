import type { RoadNetwork } from "../network/RoadNetwork";
import type { Seconds } from "../units";
import type { Vehicle } from "./vehicle";

/**
 * The cars on the network, as a simulation component (`docs/simulation.md`):
 * each step moves every car, then removes those arrived and those whose path
 * the network has changed under. See `docs/traffic.md`.
 */
export class Traffic {
  private cars: Vehicle[] = [];

  constructor(private readonly network: RoadNetwork) {}

  /** The cars driving now. */
  get vehicles(): readonly Vehicle[] {
    return this.cars;
  }

  add(vehicle: Vehicle): void {
    this.cars.push(vehicle);
  }

  /** `dt` seconds on: every car moved, then those arrived or out of date removed. */
  step(dt: Seconds): void {
    for (const car of this.cars) {
      car.step(dt);
    }
    const version = this.network.version;
    this.cars = this.cars.filter(
      (car) => !car.arrived && car.version === version,
    );
  }
}
