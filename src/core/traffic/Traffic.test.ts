import { describe, expect, it } from "vitest";
import { STRAIGHT } from "../geometry/lineGeometry";
import { distance, type Vec2 } from "../geometry/point";
import { RoadNetwork } from "../network/RoadNetwork";
import { addStraight } from "../testSupport";
import type { Path } from "./path";
import { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/** 100 m toward +x, valid for `network` as it is now. */
function road(network: RoadNetwork): Path {
  return {
    lines: [
      {
        from: vec(0, 0),
        to: vec(100, 0),
        geometry: STRAIGHT,
        length: distance(vec(0, 0), vec(100, 0)),
      },
    ],
    version: network.version,
  };
}

describe("Traffic", () => {
  it("moves every car each step", () => {
    const network = new RoadNetwork();
    const traffic = new Traffic(network);
    const slow = new Vehicle(road(network), 10);
    const fast = new Vehicle(road(network), 20);
    traffic.add(slow);
    traffic.add(fast);

    traffic.step(1);

    expect(slow.position.x).toBeCloseTo(10);
    expect(fast.position.x).toBeCloseTo(20);
  });

  it("removes a car once it has arrived, keeping the others", () => {
    const network = new RoadNetwork();
    const traffic = new Traffic(network);
    const slow = new Vehicle(road(network), 10);
    const fast = new Vehicle(road(network), 60);
    traffic.add(slow);
    traffic.add(fast);

    traffic.step(2);

    expect(traffic.vehicles).toEqual([slow]);
  });

  it("removes every car once the network has changed", () => {
    const network = new RoadNetwork();
    const traffic = new Traffic(network);
    traffic.add(new Vehicle(road(network), 10));
    traffic.add(new Vehicle(road(network), 20));

    addStraight(network, vec(0, 50), vec(100, 50));
    traffic.step(1);

    expect(traffic.vehicles).toEqual([]);
  });
});
