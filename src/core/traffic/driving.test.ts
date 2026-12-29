import { describe, expect, it } from "vitest";
import { STRAIGHT, type PrimitiveLine } from "../geometry/lineGeometry";
import { type Vec2 } from "../geometry/point";
import {
  followingReach,
  followSpeed,
  MINIMUM_GAP,
  SpeedProfile,
  speedLimit,
  stoppingGap,
} from "./driving";
import { pathAlong, type Path } from "./path";
import type { VehicleType } from "./vehicleType";

function vec(x: number, z: number): Vec2 {
  return { x, z };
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
 * Round answers: an arc of radius `R` is limited to `√R`, and `d` meters
 * before a place allowing `x` the speed is `√(x² + 4d)`.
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

/**
 * A quarter circle of radius 25 around (100, 25), from (100, 0) leaving
 * toward +x to (125, 25), leaving toward +z: limited to 5.
 */
const e = 25 * Math.SQRT1_2;
const bend = arc(vec(100, 0), vec(125, 25), vec(100 + e, 25 - e));

describe("speedLimit", () => {
  it("is the cruise speed on a straight", () => {
    expect(speedLimit(straight(vec(0, 0), vec(100, 0)), TYPE)).toBe(10);
  });

  it("is √(a_lat·R) on an arc", () => {
    expect(speedLimit(bend, TYPE)).toBeCloseTo(5);
  });

  it("is never above the cruise speed, however wide the arc", () => {
    // Radius 400 → √400 = 20.
    const f = 400 * Math.SQRT1_2;
    const wide = arc(vec(0, 0), vec(400, 400), vec(f, 400 - f));

    expect(speedLimit(wide, TYPE)).toBe(10);
  });

  it("takes an arc with its via in line with its ends for a straight", () => {
    const flat: PrimitiveLine = {
      from: vec(0, 0),
      to: vec(100, 0),
      geometry: { kind: "arc", via: vec(50, 0) },
    };

    expect(speedLimit(flat, TYPE)).toBe(10);
  });
});

describe("followSpeed", () => {
  it("is the speed from which braking at b stops s0 short of the car ahead", () => {
    // 9 m to brake in: √(4·9) = 6.
    expect(followSpeed(MINIMUM_GAP + 9, TYPE)).toBeCloseTo(6);
  });

  it("is 0 at s0 or closer", () => {
    expect(followSpeed(MINIMUM_GAP, TYPE)).toBe(0);
    expect(followSpeed(-1, TYPE)).toBe(0);
  });

  it("sets no limit with no car ahead", () => {
    expect(followSpeed(Infinity, TYPE)).toBe(Infinity);
  });
});

describe("stoppingGap", () => {
  it("is the gap from which braking at b stops s0 short of a stopped car", () => {
    // s0 + 6²/4.
    expect(stoppingGap(6, TYPE)).toBeCloseTo(MINIMUM_GAP + 9);
    expect(followSpeed(stoppingGap(6, TYPE), TYPE)).toBeCloseTo(6);
  });

  it("is s0 at rest", () => {
    expect(stoppingGap(0, TYPE)).toBe(MINIMUM_GAP);
  });
});

describe("followingReach", () => {
  it("is where the car ahead no longer holds a car below its cruise speed", () => {
    // s0 + 10²/4.
    expect(followingReach(TYPE)).toBeCloseTo(MINIMUM_GAP + 25);
    expect(followSpeed(followingReach(TYPE), TYPE)).toBeCloseTo(10);
  });
});

describe("SpeedProfile", () => {
  // 100 m toward +x, `bend`, then 100 m toward +z to the goal.
  const road = pathOfLines(
    straight(vec(0, 0), vec(100, 0)),
    bend,
    straight(vec(125, 25), vec(125, 125)),
  );
  const profile = new SpeedProfile(road, TYPE);

  it("allows the cruise speed with nothing near ahead", () => {
    expect(profile.allowedAt({ line: 0, s: 0 })).toBe(10);
  });

  it("brakes ahead of an arc, down to its limit at its start", () => {
    // 6 m before: √(5² + 4·6) = 7.
    expect(profile.allowedAt({ line: 0, s: 94 })).toBeCloseTo(7);
    expect(profile.allowedAt({ line: 0, s: 100 })).toBeCloseTo(5);
  });

  it("holds an arc's limit all along it", () => {
    expect(profile.allowedAt({ line: 1, s: 0 })).toBeCloseTo(5);
    expect(profile.allowedAt({ line: 1, s: road.lines[1].length })).toBeCloseTo(
      5,
    );
  });

  it("brakes to a stop at the goal", () => {
    // 9 m before: √(4·9) = 6.
    expect(profile.allowedAt({ line: 2, s: 91 })).toBeCloseTo(6);
    expect(profile.allowedAt({ line: 2, s: 100 })).toBe(0);
  });

  it("brakes for an arc lines ahead as for one right ahead", () => {
    // `road`, with the last 4 m before the arc in two lines of their own.
    const cut = pathOfLines(
      straight(vec(0, 0), vec(96, 0)),
      straight(vec(96, 0), vec(98, 0)),
      straight(vec(98, 0), vec(100, 0)),
      bend,
      straight(vec(125, 25), vec(125, 125)),
    );

    // 6 m before the arc, as in `road`.
    expect(
      new SpeedProfile(cut, TYPE).allowedAt({ line: 0, s: 94 }),
    ).toBeCloseTo(7);
  });

  it("has nothing to tell on a path of no lines", () => {
    const empty = new SpeedProfile(pathOfLines(), TYPE);

    expect(() => empty.allowedAt({ line: 0, s: 0 })).toThrow();
  });
});
