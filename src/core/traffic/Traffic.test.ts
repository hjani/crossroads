import { describe, expect, it } from "vitest";
import { STRAIGHT } from "../geometry/lineGeometry";
import { distance, type Vec2 } from "../geometry/point";
import type { Path } from "./path";
import { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

// 100 m toward +x.
const road: Path = [
  {
    from: vec(0, 0),
    to: vec(100, 0),
    geometry: STRAIGHT,
    length: distance(vec(0, 0), vec(100, 0)),
  },
];

describe("Traffic", () => {
  it("moves every car each step", () => {
    const traffic = new Traffic();
    const slow = new Vehicle(road, 10);
    const fast = new Vehicle(road, 20);
    traffic.add(slow);
    traffic.add(fast);

    traffic.step(1);

    expect(slow.position.x).toBeCloseTo(10);
    expect(fast.position.x).toBeCloseTo(20);
  });

  it("removes a car once it has arrived, keeping the others", () => {
    const traffic = new Traffic();
    const slow = new Vehicle(road, 10);
    const fast = new Vehicle(road, 60);
    traffic.add(slow);
    traffic.add(fast);

    traffic.step(2);

    expect(traffic.vehicles).toEqual([slow]);
  });
});
