import { describe, expect, it } from "vitest";
import {
  lineLength,
  STRAIGHT,
  type ArcGeometry,
} from "../geometry/lineGeometry";
import { distance, type Vec2 } from "../geometry/point";
import type { DrivingParameters } from "./driving";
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

function arc(from: Vec2, to: Vec2, via: Vec2): PathLine {
  const geometry: ArcGeometry = { kind: "arc", via };
  return { from, to, geometry, length: lineLength(from, to, geometry) };
}

function pathOfLines(...lines: PathLine[]): Path {
  return { lines, version: 0 };
}

/**
 * Round answers: `a` = 1 m/s² → a step of 1 s adds 1 m/s; an arc of radius
 * `R` is limited to `√R`.
 */
const PARAMETERS: DrivingParameters = {
  cruiseSpeed: 10,
  acceleration: 1,
  deceleration: 2,
  lateralAcceleration: 1,
};

/** A simulation step, in seconds (`docs/simulation.md`). */
const DT = 1 / 60;

// 1 km toward +x: nothing near ahead for a while.
const long = pathOfLines(straight(vec(0, 0), vec(1000, 0)));

// 100 m toward +x, then 50 m toward +z.
const corner = pathOfLines(
  straight(vec(0, 0), vec(100, 0)),
  straight(vec(100, 0), vec(100, 50)),
);

describe("Vehicle", () => {
  it("starts at rest, and speeds up by a·Δt each step", () => {
    const car = new Vehicle(long, PARAMETERS);
    expect(car.speed).toBe(0);

    car.step(1);
    car.step(1);
    car.step(1);

    // Each step drives at the speed it has just reached: 1 + 2 + 3 m.
    expect(car.speed).toBe(3);
    expectAt(car.position, 6, 0);
  });

  it("speeds up no further than the cruise speed", () => {
    const car = new Vehicle(long, PARAMETERS);

    for (let i = 0; i < 20; i++) {
      car.step(1);
    }

    // 1 + 2 + … + 10 m, then 10 steps at 10 m/s.
    expect(car.speed).toBe(10);
    expectAt(car.position, 155, 0);
  });

  it("brakes ahead of an arc, and reaches it at the arc's limit", () => {
    // 100 m toward +x, then a quarter circle of radius 25 around (100, 25):
    // limited to 5.
    const e = 25 * Math.SQRT1_2;
    const car = new Vehicle(
      pathOfLines(
        straight(vec(0, 0), vec(100, 0)),
        arc(vec(100, 0), vec(125, 25), vec(100 + e, 25 - e)),
        straight(vec(125, 25), vec(125, 125)),
      ),
      PARAMETERS,
    );

    let top = 0;
    while (car.position.x < 100) {
      car.step(DT);
      top = Math.max(top, car.speed);
    }

    expect(top).toBe(10);
    // A step's worth over at most: b·Δt ≈ 0.03.
    expect(car.speed).toBeCloseTo(5, 1);
  });

  it("brakes to a stop at its goal, arrives, and stays there", () => {
    const car = new Vehicle(corner, PARAMETERS);

    for (let i = 0; i < 100_000 && !car.arrived; i++) {
      car.step(DT);
    }

    expect(car.arrived).toBe(true);
    expectAt(car.position, 100, 50);
    // The last step starts under 2b·Δt² from the goal, at √(2b·d) < 2b·Δt.
    expect(car.speed).toBeLessThan(2 * PARAMETERS.deceleration * DT);
    car.step(DT);
    expectAt(car.position, 100, 50);
  });

  it("turns onto the next line, its heading with it", () => {
    const car = new Vehicle(corner, PARAMETERS);

    while (car.position.z === 0) {
      car.step(1);
    }

    expect(car.position.x).toBeCloseTo(100);
    expectAt(car.heading, 0, 1);
  });

  it("has arrived from the start on a path of no lines, and is nowhere", () => {
    const car = new Vehicle(pathOfLines(), PARAMETERS);

    expect(car.arrived).toBe(true);
    expect(() => car.position).toThrow();
  });
});
