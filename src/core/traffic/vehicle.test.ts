import { describe, expect, it } from "vitest";
import { STRAIGHT, type PrimitiveLine } from "../geometry/lineGeometry";
import { distance, dot, type Vec2 } from "../geometry/point";
import type { Seconds } from "../units";
import { MINIMUM_GAP } from "./driving";
import { pathAlong, type Path } from "./path";
import { Vehicle } from "./vehicle";
import type { VehicleType } from "./vehicleType";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

function expectAt(point: Vec2, x: number, z: number): void {
  expect(point.x).toBeCloseTo(x);
  expect(point.z).toBeCloseTo(z);
}

function straight(from: Vec2, to: Vec2): PrimitiveLine {
  return { from, to, geometry: STRAIGHT };
}

function arc(from: Vec2, to: Vec2, via: Vec2): PrimitiveLine {
  return { from, to, geometry: { kind: "arc", via } };
}

function pathOfLines(...lines: PrimitiveLine[]): Path {
  return pathAlong(lines, 0);
}

/**
 * Round answers: `a` = 1 m/s² → a step of 1 s adds 1 m/s, and `b_max` = 4
 * takes off at most 4; an arc of radius `R` is limited to `√R`; `L` = 3 → on
 * a circle of radius 5 the rear axle settles on `√(5² − 3²)` = 4.
 */
const TYPE: VehicleType = {
  length: 5,
  width: 2,
  frontOverhang: 1,
  rearOverhang: 1,
  cruiseSpeed: 10,
  acceleration: 1,
  deceleration: 2,
  emergencyDeceleration: 4,
  lateralAcceleration: 1,
  wheelbase: 3,
};

/** A simulation step (`docs/simulation.md`). */
const DT: Seconds = 1 / 60;

// 1 km toward +x: nothing near ahead for a while.
const long = pathOfLines(straight(vec(0, 0), vec(1000, 0)));

// 100 m toward +x, then 50 m toward +z.
const corner = pathOfLines(
  straight(vec(0, 0), vec(100, 0)),
  straight(vec(100, 0), vec(100, 50)),
);

// A full circle of radius 5 around the origin, as two half circles, leaving
// (5, 0) toward +z: the center on its right.
const circle = pathOfLines(
  arc(vec(5, 0), vec(-5, 0), vec(0, 5)),
  arc(vec(-5, 0), vec(5, 0), vec(0, -5)),
);

describe("Vehicle", () => {
  it("starts at rest, and speeds up by a·Δt each step", () => {
    const car = new Vehicle(long, TYPE);
    expect(car.speed).toBe(0);

    car.step(1);
    car.step(1);
    car.step(1);

    // Each step drives at the speed it has just reached: 1 + 2 + 3 m.
    expect(car.speed).toBe(3);
    expectAt(car.frontAxle, 6, 0);
  });

  it("speeds up no further than the cruise speed", () => {
    const car = new Vehicle(long, TYPE);

    for (let i = 0; i < 20; i++) {
      car.step(1);
    }

    // 1 + 2 + … + 10 m, then 10 steps at 10 m/s.
    expect(car.speed).toBe(10);
    expectAt(car.frontAxle, 155, 0);
  });

  it("drives no faster than the car ahead allows", () => {
    const car = new Vehicle(long, TYPE);
    for (let i = 0; i < 5; i++) {
      car.step(1);
    }

    // 4 m to brake in: √(4·4) = 4, down from 5.
    car.step(1, MINIMUM_GAP + 4);
    expect(car.speed).toBeCloseTo(4);

    // At `s0`: stopped where it is.
    const { x } = car.frontAxle;
    car.step(1, MINIMUM_GAP);
    expect(car.speed).toBe(0);
    expect(car.frontAxle.x).toBe(x);
  });

  // Each of the next three: 5 m/s at x = 15 after five steps of 1 s.
  function atFive(): Vehicle {
    const car = new Vehicle(long, TYPE);
    for (let i = 0; i < 5; i++) {
      car.step(1);
    }
    return car;
  }

  it("brakes no harder than b_max, however close the car ahead", () => {
    const car = atFive();

    // At `s0` it should stop; it only can slow to 5 − 4.
    car.step(1, MINIMUM_GAP);

    expect(car.speed).toBe(1);
    expectAt(car.frontAxle, 16, 0);
  });

  it("stops at the rear bumper ahead, rather than drive through it", () => {
    const car = atFive();

    // 1 m to drive at 1 m/s, but 0.5 m of room.
    car.step(1, 0.5);

    expect(car.speed).toBe(0);
    expectAt(car.frontAxle, 15.5, 0);
  });

  it("holds still while overlapping the car ahead", () => {
    const car = atFive();

    car.step(1, -1);

    expect(car.speed).toBe(0);
    expectAt(car.frontAxle, 15, 0);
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
      TYPE,
    );

    let top = 0;
    while (car.frontAxle.x < 100) {
      car.step(DT);
      top = Math.max(top, car.speed);
    }

    expect(top).toBe(10);
    // A step's worth over at most: b·Δt ≈ 0.03.
    expect(car.speed).toBeCloseTo(5, 1);
  });

  it("brakes to a stop at its goal, arrives, and stays there", () => {
    const car = new Vehicle(corner, TYPE);

    for (let i = 0; i < 100_000 && !car.arrived; i++) {
      car.step(DT);
    }

    expect(car.arrived).toBe(true);
    expectAt(car.frontAxle, 100, 50);
    // The last step starts under 2b·Δt² from the goal, at √(2b·d) < 2b·Δt.
    expect(car.speed).toBeLessThan(2 * TYPE.deceleration * DT);
    car.step(DT);
    expectAt(car.frontAxle, 100, 50);
  });

  it("starts with its rear axle a wheelbase straight behind the front", () => {
    const car = new Vehicle(long, TYPE);

    expectAt(car.frontAxle, 0, 0);
    expectAt(car.rearAxle, -3, 0);
    expectAt(car.heading, 1, 0);
  });

  it("drags its rear axle along a straight, a wheelbase behind", () => {
    const car = new Vehicle(long, TYPE);

    car.step(1);
    car.step(1);
    car.step(1);

    expectAt(car.frontAxle, 6, 0);
    expectAt(car.rearAxle, 3, 0);
  });

  it("puts each bumper its own overhang past its axle", () => {
    const car = new Vehicle(long, {
      ...TYPE,
      frontOverhang: 0.5,
      rearOverhang: 1.5,
    });

    car.step(1);
    car.step(1);
    car.step(1);

    // The front axle at 6, the rear at 3.
    expect(car.frontAlongPath).toBeCloseTo(6.5);
    expect(car.rearAlongPath).toBeCloseTo(1.5);
  });

  it("cuts inside on an arc: the rear settles on radius √(R² − L²)", () => {
    const car = new Vehicle(circle, TYPE);

    for (let i = 0; i < 100_000 && !car.arrived; i++) {
      car.step(DT);
    }

    // 31 m round, ten wheelbases: the start, straight behind, is forgotten.
    expect(distance(car.rearAxle, vec(0, 0))).toBeCloseTo(4, 1);
    // The body is tangent to the rear's circle.
    expect(dot(car.heading, car.rearAxle)).toBeCloseTo(0, 1);
  });

  it("steers right by asin(L/R) on an arc turning right", () => {
    const car = new Vehicle(circle, TYPE);

    for (let i = 0; i < 100_000 && !car.arrived; i++) {
      car.step(DT);
    }

    // L = 3, R = 5: the 3-4-5 triangle, sin δ = 3/5.
    expect(car.steeringAngle).toBeCloseTo(Math.asin(3 / 5), 2);
  });

  it("doesn't steer on a straight", () => {
    const car = new Vehicle(long, TYPE);

    car.step(1);
    car.step(1);

    expect(car.steeringAngle).toBeCloseTo(0);
  });

  it("swings round onto the next line, rather than snapping to it", () => {
    const car = new Vehicle(corner, TYPE);

    while (car.frontAxle.z === 0) {
      car.step(DT);
    }

    // The front has just turned the corner; the body still points along
    // the first line.
    expect(car.frontAxle.x).toBeCloseTo(100);
    expect(car.heading.x).toBeGreaterThan(0.99);

    for (let i = 0; i < 100_000 && !car.arrived; i++) {
      car.step(DT);
    }

    // 50 m on, about 17 wheelbases: the rear has come round behind.
    expectAt(car.rearAxle, 100, 47);
    expectAt(car.heading, 0, 1);
  });

  it("can't be put on a path of no lines", () => {
    expect(() => new Vehicle(pathOfLines(), TYPE)).toThrow();
  });
});
