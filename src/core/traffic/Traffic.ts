import type { Vehicle } from "./vehicle";

/**
 * The cars on the network, as a simulation component (`docs/simulation.md`):
 * each step moves every car and removes those arrived. See
 * `docs/traffic.md`.
 */
export class Traffic {
  private cars: Vehicle[] = [];

  /** The cars driving now. */
  get vehicles(): readonly Vehicle[] {
    return this.cars;
  }

  add(vehicle: Vehicle): void {
    this.cars.push(vehicle);
  }

  /** `dt` seconds on: every car moved, then those arrived removed. */
  step(dt: number): void {
    for (const car of this.cars) {
      car.step(dt);
    }
    this.cars = this.cars.filter((car) => !car.arrived);
  }
}
