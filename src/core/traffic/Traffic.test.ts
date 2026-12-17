import { describe, expect, it } from "vitest";
import { STRAIGHT } from "../geometry/lineGeometry";
import { type Vec2 } from "../geometry/point";
import { RoadNetwork } from "../network/RoadNetwork";
import { addStraight } from "../testSupport";
import type { DrivingParameters } from "./driving";
import type { Path } from "./path";
import { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/** `length` meters toward +x, valid for `network` as it is now. */
function road(network: RoadNetwork, length = 100): Path {
  return {
    lines: [
      { from: vec(0, 0), to: vec(length, 0), geometry: STRAIGHT, length },
    ],
    version: network.version,
  };
}

/**
 * Round answers: a first step of 1 s reaches `a` m/s and drives `a` meters,
 * as long as the road ahead is long enough to brake on (`√(2b·L) ≥ a`).
 */
const PARAMETERS: DrivingParameters = {
  cruiseSpeed: 100,
  acceleration: 10,
  deceleration: 10,
  lateralAcceleration: 1,
  wheelbase: 3,
};

describe("Traffic", () => {
  it("moves every car each step", () => {
    const network = new RoadNetwork();
    const traffic = new Traffic(network);
    const slow = new Vehicle(road(network), PARAMETERS);
    const fast = new Vehicle(road(network), {
      ...PARAMETERS,
      acceleration: 20,
    });
    traffic.add(slow);
    traffic.add(fast);

    traffic.step(1);

    expect(slow.frontAxle.x).toBeCloseTo(10);
    expect(fast.frontAxle.x).toBeCloseTo(20);
  });

  it("removes a car once it has arrived, keeping the others", () => {
    const network = new RoadNetwork();
    const traffic = new Traffic(network);
    const far = new Vehicle(road(network), PARAMETERS);
    const near = new Vehicle(road(network, 10), PARAMETERS);
    traffic.add(far);
    traffic.add(near);

    traffic.step(1);

    expect(traffic.vehicles).toEqual([far]);
  });

  it("removes every car once the network has changed", () => {
    const network = new RoadNetwork();
    const traffic = new Traffic(network);
    traffic.add(new Vehicle(road(network), PARAMETERS));
    traffic.add(new Vehicle(road(network), PARAMETERS));

    addStraight(network, vec(0, 50), vec(100, 50));
    traffic.step(1);

    expect(traffic.vehicles).toEqual([]);
  });
});
