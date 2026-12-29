import { describe, expect, it } from "vitest";
import { STRAIGHT } from "../geometry/lineGeometry";
import { type Vec2 } from "../geometry/point";
import { LaneGraph } from "../lanes/LaneGraph";
import { RoadLayout } from "../layout/RoadLayout";
import { RoadNetwork } from "../network/RoadNetwork";
import { seededRandom } from "../random";
import { findRoute } from "../routing/route";
import { addStraight } from "../testSupport";
import type { Meters, Seconds } from "../units";
import { MINIMUM_GAP } from "./driving";
import { laneRouteOf } from "./laneRoute";
import { pathAlong, pathOf, type Path } from "./path";
import { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";
import type { VehicleType } from "./vehicleType";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/**
 * `length` meters toward +x, valid for `network` as it is now; on no lane, so
 * a car on it sees no car ahead.
 */
function road(network: RoadNetwork, length = 100): Path {
  return pathAlong(
    [{ from: vec(0, 0), to: vec(length, 0), geometry: STRAIGHT }],
    network.version,
  );
}

/**
 * Round answers: a first step of 1 s reaches `a` m/s and drives `a` meters,
 * as long as the road ahead is long enough to brake on (`√(2b·L) ≥ a`).
 */
const TYPE: VehicleType = {
  length: 5,
  width: 2,
  frontOverhang: 1,
  rearOverhang: 1,
  cruiseSpeed: 100,
  acceleration: 10,
  deceleration: 10,
  emergencyDeceleration: 20,
  lateralAcceleration: 1,
  wheelbase: 3,
};

/** A simulation step (`docs/simulation.md`). */
const DT: Seconds = 1 / 60;

/**
 * Cars on `network`, each driving from one free point to another, which must
 * have a route; the lane graph they drive, and a traffic on it. One lane
 * graph for all → cars on one lane share its queue.
 */
function carsOn(network: RoadNetwork) {
  const laneGraph = new LaneGraph(network, new RoadLayout(network));
  const car = (from: Vec2, to: Vec2, type = TYPE): Vehicle => {
    const route = findRoute(network, from, to);
    if (route === null) {
      throw new Error("expected a route");
    }
    const laneRoute = laneRouteOf(network, laneGraph, route, seededRandom(1));
    return new Vehicle(pathOf(laneRoute), type);
  };
  return { laneGraph, car, traffic: new Traffic(network, laneGraph) };
}

/** 100 m toward +x, then 100 m toward +z: a right turn. */
function rightAngleBend(): RoadNetwork {
  const network = new RoadNetwork();
  const ab = addStraight(network, vec(0, 0), vec(100, 0));
  addStraight(network, ab.to, vec(100, 100));
  return network;
}

/**
 * A T: 100 m toward +x into a junction, on 100 m toward +x or right 100 m
 * toward +z; cars on it, and where the lanes into and out of the junction
 * end: the stem's exit, the right branch's entry.
 */
function tJunction() {
  const network = new RoadNetwork();
  const stem = addStraight(network, vec(0, 0), vec(100, 0));
  addStraight(network, stem.to, vec(200, 0));
  const branch = addStraight(network, stem.to, vec(100, 100));
  const { laneGraph, car, traffic } = carsOn(network);
  // Lane +1 first, running `from → to`.
  const [lane] = laneGraph.lanesAlong(stem.id);
  const [branchLane] = laneGraph.lanesAlong(branch.id);
  return {
    car,
    traffic,
    exit: lane.centerline.to.x,
    entry: branchLane.centerline.from.z,
  };
}

/** 300 m toward +x, and cars on it. */
function longRoad() {
  const network = new RoadNetwork();
  addStraight(network, vec(0, 0), vec(300, 0));
  return { network, ...carsOn(network) };
}

describe("Traffic", () => {
  it("moves every car each step", () => {
    const network = new RoadNetwork();
    const { traffic } = carsOn(network);
    const slow = new Vehicle(road(network), TYPE);
    const fast = new Vehicle(road(network), {
      ...TYPE,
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
    const { traffic } = carsOn(network);
    const far = new Vehicle(road(network), TYPE);
    const near = new Vehicle(road(network, 10), TYPE);
    traffic.add(far);
    traffic.add(near);

    traffic.step(1);

    expect(traffic.vehicles).toEqual([far]);
  });

  it("removes every car once the network has changed", () => {
    const network = new RoadNetwork();
    const { traffic } = carsOn(network);
    traffic.add(new Vehicle(road(network), TYPE));
    traffic.add(new Vehicle(road(network), TYPE));

    addStraight(network, vec(0, 50), vec(100, 50));
    traffic.step(1);

    expect(traffic.vehicles).toEqual([]);
  });
});

// `TYPE`: bumpers 1 m ahead of the front axle and 4 m behind it → two cars
// with front axles `d` apart leave a gap of `d − 5`.
describe("Traffic.gapAhead", () => {
  it("is from a car's front bumper to the rear bumper of the car ahead in its lane", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(200, 0));
    const { car, traffic } = carsOn(network);
    const ahead = car(vec(100, 0), vec(190, 0));
    const behind = car(vec(50, 0), vec(190, 0));
    // Added back to front: the one ahead goes in by where it is.
    traffic.add(behind);
    traffic.add(ahead);

    expect(traffic.gapAhead(behind)).toBeCloseTo(45);
    expect(traffic.gapAhead(ahead)).toBe(Infinity);
  });

  it("looks past its own lane, across a junction", () => {
    const network = rightAngleBend();
    const { car, traffic } = carsOn(network);
    const ahead = car(vec(100, 50), vec(100, 90));
    const behind = car(vec(20, 0), vec(100, 90));
    traffic.add(ahead);
    traffic.add(behind);

    // `behind` passes `ahead`'s front axle 40 m before the goal both share.
    const last = behind.path.lines[behind.path.lines.length - 1];
    const toAhead = last.start + last.length - 40;
    expect(traffic.gapAhead(behind)).toBeCloseTo(toAhead - 5);
  });

  it("sees no car further on than its reach", () => {
    const network = rightAngleBend();
    const { car, traffic } = carsOn(network);
    // Reach `s0 + v0²/2b` = 2 + 10²/20 = 7 m: not out of its own lane.
    const slow = { ...TYPE, cruiseSpeed: 10 };
    traffic.add(car(vec(100, 50), vec(100, 90)));
    const behind = car(vec(20, 0), vec(100, 90), slow);
    traffic.add(behind);

    expect(traffic.gapAhead(behind)).toBe(Infinity);
  });

  it("still sees a car turning off while its tail is in the lane", () => {
    const { car, traffic, exit } = tJunction();
    const turning = car(vec(exit - 1, 0), vec(100, 90));
    traffic.add(turning);
    traffic.step(0.5);
    // Its front on the connection, its rear still in the lane.
    expect(turning.frontPartIndex).toBe(1);
    expect(turning.rearPartIndex).toBe(0);

    const straightOn = car(vec(exit - 30, 0), vec(190, 0));
    traffic.add(straightOn);

    // Both bumpers on the straight lane, measured from where each car started.
    const rear = exit - 1 + turning.rearAlongPath;
    const front = exit - 30 + 1;
    expect(traffic.gapAhead(straightOn)).toBeCloseTo(rear - front);
  });

  it("no longer sees it once its tail has left the lane", () => {
    const { car, traffic, exit } = tJunction();
    const turning = car(vec(exit - 1, 0), vec(100, 90));
    traffic.add(turning);
    for (let i = 0; i < 1000 && turning.rearPartIndex === 0; i++) {
      traffic.step(0.1);
    }
    expect(turning.rearPartIndex).toBeGreaterThan(0);

    const straightOn = car(vec(exit - 30, 0), vec(190, 0));
    traffic.add(straightOn);

    expect(traffic.gapAhead(straightOn)).toBe(Infinity);
  });

  it("forgets a car once it has arrived", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(200, 0));
    const { car, traffic } = carsOn(network);
    const ahead = car(vec(100, 0), vec(110, 0));
    const behind = car(vec(50, 0), vec(190, 0));
    traffic.add(ahead);
    traffic.add(behind);

    // Long enough for `ahead` to drive its 10 m.
    traffic.step(2);

    expect(traffic.vehicles).toEqual([behind]);
    expect(traffic.gapAhead(behind)).toBe(Infinity);
  });
});

describe("Traffic.hasRoomFor", () => {
  it("wants s0 to the car ahead", () => {
    const { car, traffic } = longRoad();
    traffic.add(car(vec(100, 0), vec(290, 0)));

    // Its rear bumper at 96: gaps of 1 and 3 m.
    expect(traffic.hasRoomFor(car(vec(94, 0), vec(290, 0)))).toBe(false);
    expect(traffic.hasRoomFor(car(vec(92, 0), vec(290, 0)))).toBe(true);
  });

  it("wants s0 to a stopped car behind", () => {
    const { car, traffic } = longRoad();
    traffic.add(car(vec(100, 0), vec(290, 0)));

    // Its front bumper at 101: gaps of 1 and 3 m.
    expect(traffic.hasRoomFor(car(vec(106, 0), vec(290, 0)))).toBe(false);
    expect(traffic.hasRoomFor(car(vec(108, 0), vec(290, 0)))).toBe(true);
  });

  it("wants a moving car behind to be able to stop at b", () => {
    const { car, traffic } = longRoad();
    const behind = car(vec(100, 0), vec(290, 0), {
      ...TYPE,
      acceleration: 1000,
    });
    traffic.add(behind);
    // To 20 m/s in one step, 0.4 m on: it needs `s0 + 20²/20` = 22 m.
    traffic.step(0.02);
    expect(behind.speed).toBeCloseTo(20);

    // Its front bumper at 101.4: gaps of 20 and 24 m.
    expect(traffic.hasRoomFor(car(vec(125.4, 0), vec(290, 0)))).toBe(false);
    expect(traffic.hasRoomFor(car(vec(129.4, 0), vec(290, 0)))).toBe(true);
  });

  it("sees a car behind on the connection into its lane", () => {
    const { car, traffic, exit, entry } = tJunction();
    const turning = car(vec(exit - 10, 0), vec(100, 90));
    traffic.add(turning);
    // Its front bumper 1 m short of the branch.
    const branch = turning.path.parts[2].start;
    for (let i = 0; i < 1000 && turning.frontAlongPath < branch - 1; i++) {
      traffic.step(DT);
    }
    expect(turning.frontPartIndex).toBe(1);

    // Rear bumpers 0.5 and 3 m into the branch: gaps of 1.5 and 4 m, where
    // slowed for the turn it needs a little over `s0`.
    expect(traffic.hasRoomFor(car(vec(100, entry + 4.5), vec(100, 90)))).toBe(
      false,
    );
    expect(traffic.hasRoomFor(car(vec(100, entry + 7), vec(100, 90)))).toBe(
      true,
    );
  });

  it("counts a car behind only if its path runs onto its lane", () => {
    // Turns as fast as it drives straight on: only the path tells them apart.
    const fast = { ...TYPE, acceleration: 1000, lateralAcceleration: 1000 };
    const withCarAt = (goal: Vec2) => {
      const { car, traffic, exit, entry } = tJunction();
      traffic.add(car(vec(exit - 5, 0), goal, fast));
      // To 20 m/s: it needs 22 m, and is about 10 m from the branch's entry.
      traffic.step(0.02);
      return traffic.hasRoomFor(car(vec(100, entry + 4.5), vec(100, 90)));
    };

    expect(withCarAt(vec(100, 90))).toBe(false);
    expect(withCarAt(vec(190, 0))).toBe(true);
  });
});

describe("Traffic, following", () => {
  it("stops a car s0 behind a stopped one, never closer", () => {
    const { car, traffic } = longRoad();
    // No acceleration: stays where it starts.
    traffic.add(car(vec(150, 0), vec(290, 0), { ...TYPE, acceleration: 0 }));
    const coming = car(vec(20, 0), vec(290, 0));
    traffic.add(coming);

    let closest = Infinity;
    for (let i = 0; i < 60 / DT; i++) {
      traffic.step(DT);
      closest = Math.min(closest, traffic.gapAhead(coming));
    }

    expect(coming.speed).toBe(0);
    expect(traffic.gapAhead(coming)).toBeCloseTo(MINIMUM_GAP, 1);
    // The last step may run past `s0` by under `2b·Δt²`, about 6 mm.
    expect(closest).toBeGreaterThan(MINIMUM_GAP - 0.01);
  });

  it("never brakes harder than b behind a slower car, and takes its speed", () => {
    const { car, traffic } = longRoad();
    traffic.add(car(vec(100, 0), vec(290, 0), { ...TYPE, cruiseSpeed: 5 }));
    const fast = car(vec(20, 0), vec(290, 0));
    traffic.add(fast);

    let hardest = 0;
    for (let i = 0; i < 20 / DT; i++) {
      const before = fast.speed;
      traffic.step(DT);
      hardest = Math.max(hardest, before - fast.speed);
    }

    // Gentler than `b`: the gap shrinks only by the difference in speed.
    expect(hardest).toBeGreaterThan(0);
    expect(hardest).toBeLessThanOrEqual(TYPE.deceleration * DT + 1e-9);
    expect(fast.speed).toBeCloseTo(5);
  });

  it("moves the cars the same whatever order they are kept in", () => {
    const { network, laneGraph, car } = longRoad();
    const run = (reversed: boolean) => {
      const traffic = new Traffic(network, laneGraph);
      const slow = car(vec(100, 0), vec(290, 0), { ...TYPE, cruiseSpeed: 5 });
      const fast = car(vec(20, 0), vec(290, 0));
      for (const each of reversed ? [fast, slow] : [slow, fast]) {
        traffic.add(each);
      }
      for (let i = 0; i < 10 / DT; i++) {
        traffic.step(DT);
      }
      return [slow.frontAxle, fast.frontAxle];
    };

    expect(run(true)).toEqual(run(false));
  });

  /**
   * A car at about 20 m/s, 2 s from rest; and a way to park a car `gap`
   * meters ahead of it, as one turning in or spawned there would appear.
   * Its stopping distance: `s0 + v²/2b` = 22 m at `b`, 12 m at `b_max`.
   */
  function atSpeed() {
    const { car, traffic } = longRoad();
    const coming = car(vec(20, 0), vec(290, 0));
    traffic.add(coming);
    for (let i = 0; i < 2 / DT; i++) {
      traffic.step(DT);
    }
    const parkAhead = (gap: Meters) => {
      const x = coming.frontAxle.x + 5 + gap;
      traffic.add(car(vec(x, 0), vec(290, 0), { ...TYPE, acceleration: 0 }));
    };
    return { traffic, coming, parkAhead };
  }

  it("brakes harder than b, at most b_max, for a car appearing close ahead", () => {
    const { traffic, coming, parkAhead } = atSpeed();
    parkAhead(15);

    let hardest = 0;
    let closest = Infinity;
    for (let i = 0; i < 5 / DT; i++) {
      const before = coming.speed;
      traffic.step(DT);
      hardest = Math.max(hardest, before - coming.speed);
      closest = Math.min(closest, traffic.gapAhead(coming));
    }

    expect(hardest).toBeGreaterThan(TYPE.deceleration * DT);
    expect(hardest).toBeLessThanOrEqual(TYPE.emergencyDeceleration * DT + 1e-9);
    // Slowed enough in time to stop `s0` behind after all.
    expect(closest).toBeGreaterThan(0);
    expect(coming.speed).toBe(0);
    expect(traffic.gapAhead(coming)).toBeCloseTo(MINIMUM_GAP, 1);
  });

  it("stops a car at the bumper ahead when even b_max is not enough", () => {
    const { traffic, coming, parkAhead } = atSpeed();
    parkAhead(3);

    let closest = Infinity;
    for (let i = 0; i < 5 / DT; i++) {
      traffic.step(DT);
      closest = Math.min(closest, traffic.gapAhead(coming));
    }

    expect(closest).toBeGreaterThanOrEqual(-1e-9);
    expect(coming.speed).toBe(0);
    expect(traffic.gapAhead(coming)).toBeCloseTo(0);
  });
});
