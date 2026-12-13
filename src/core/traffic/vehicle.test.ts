import { describe, expect, it } from "vitest";
import { STRAIGHT } from "../geometry/lineGeometry";
import { distance, type Vec2 } from "../geometry/point";
import type { Path, PathLine } from "./path";
import { Vehicle } from "./vehicle";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

function expectAt(point: Vec2, x: number, z: number): void {
  expect(point.x).toBeCloseTo(x);
  expect(point.z).toBeCloseTo(z);
}

function straight(from: Vec2, to: Vec2): PathLine {
  return { from, to, geometry: STRAIGHT, length: distance(from, to) };
}

// 100 m toward +x, then 50 m toward +z.
const corner: Path = {
  lines: [
    straight(vec(0, 0), vec(100, 0)),
    straight(vec(100, 0), vec(100, 50)),
  ],
  version: 0,
};

describe("Vehicle", () => {
  it("drives speed·dt along its path each step", () => {
    const car = new Vehicle(corner, 10);
    expectAt(car.position, 0, 0);

    car.step(0.5);
    car.step(0.5);
    car.step(0.5);

    expectAt(car.position, 15, 0);
    expectAt(car.heading, 1, 0);
    expect(car.arrived).toBe(false);
  });

  it("turns onto the next line, its heading with it", () => {
    const car = new Vehicle(corner, 10);

    car.step(11);

    expectAt(car.position, 100, 10);
    expectAt(car.heading, 0, 1);
  });

  it("arrives at the end of its path, and stays there", () => {
    const car = new Vehicle(corner, 10);

    car.step(14.5);
    expect(car.arrived).toBe(false);
    car.step(1);
    expect(car.arrived).toBe(true);
    expectAt(car.position, 100, 50);
    car.step(1);
    expectAt(car.position, 100, 50);
  });

  it("has arrived from the start on a path of no lines, and is nowhere", () => {
    const car = new Vehicle({ lines: [], version: 0 }, 10);

    expect(car.arrived).toBe(true);
    expect(() => car.position).toThrow();
  });
});
