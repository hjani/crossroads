import { describe, expect, it } from "vitest";
import type { Vec2 } from "../geometry/point";
import type { Connection } from "../lanes/connection";
import { LaneGraph } from "../lanes/LaneGraph";
import { RoadLayout } from "../layout/RoadLayout";
import { RoadNetwork } from "../network/RoadNetwork";
import { seededRandom } from "../random";
import { findRoute } from "../routing/route";
import { addStraight } from "../testSupport";
import type { Meters, Seconds } from "../units";
import { MINIMUM_GREEN } from "./JunctionController";
import { laneRouteOf } from "./laneRoute";
import { pathOf } from "./path";
import { Traffic } from "./Traffic";
import { Vehicle } from "./vehicle";
import { CAR } from "./vehicleType";

/** A simulation step (`docs/simulation.md`). */
const DT: Seconds = 1 / 60;

/** Where each road leads, as unit vectors: north is −z, east +x. */
const DIRECTIONS = {
  north: { x: 0, z: -1 },
  east: { x: 1, z: 0 },
  south: { x: 0, z: 1 },
  west: { x: -1, z: 0 },
} satisfies Record<string, Vec2>;

type Direction = keyof typeof DIRECTIONS;

const NAMES = Object.keys(DIRECTIONS) as Direction[];

/**
 * Four one-lane roads, 100 m each, meeting at right angles, their lanes
 * ending 4 m from the middle. `add("west", 30, "east")` puts a car at rest on
 * the west road, its front axle 30 m from the middle, driving to the far end
 * of the east road, or as far as `goal`.
 */
function cross() {
  const network = new RoadNetwork();
  const at = (direction: Direction, meters: Meters): Vec2 => ({
    x: DIRECTIONS[direction].x * meters,
    z: DIRECTIONS[direction].z * meters,
  });
  const first = addStraight(network, { x: 0, z: 0 }, at("north", 100));
  for (const direction of ["east", "south", "west"] as const) {
    addStraight(network, first.from, at(direction, 100));
  }

  const { addBetween, ...rest } = trafficOn(network);
  const add = (
    from: Direction,
    meters: Meters,
    to: Direction,
    type = CAR,
    goal: Meters = 95,
  ): Vehicle => addBetween(at(from, meters), at(to, goal), type);
  /**
   * Fills the last `length` meters of the east road, 96 m long, with one
   * truck that never moves.
   */
  const fillEastRoad = (length: Meters): void => {
    const wheelbase = length - CAR.frontOverhang - CAR.rearOverhang;
    const truck = { ...CAR, length, wheelbase, acceleration: 0 };
    addBetween(at("east", 94), at("east", 95), truck);
  };
  return { network, add, fillEastRoad, ...rest };
}

/** Traffic with no cars yet, and what it takes to add some and run it. */
function trafficOn(network: RoadNetwork) {
  const laneGraph = new LaneGraph(network, new RoadLayout(network));
  const traffic = new Traffic(network, laneGraph);
  const addBetween = (start: Vec2, goal: Vec2, type = CAR): Vehicle => {
    const route = findRoute(network, start, goal);
    if (route === null) {
      throw new Error("expected a route");
    }
    const lanes = laneRouteOf(network, laneGraph, route, seededRandom(1));
    const car = new Vehicle(pathOf(lanes), type);
    traffic.add(car);
    return car;
  };

  /** Steps until `done`, `check`ing after each; throws after `limit`. */
  const runUntil = (
    done: () => boolean,
    limit: Seconds,
    check: () => void = () => {},
  ): void => {
    for (let time = 0; !done(); time += DT) {
      if (time > limit) {
        throw new Error(`Not done after ${limit} s`);
      }
      traffic.step(DT);
      check();
    }
  };
  return { laneGraph, traffic, addBetween, runUntil };
}

/** The connections a car's body is on. */
function turnsUnder(car: Vehicle): Connection[] {
  return car.path.parts
    .slice(car.rearPartIndex, car.frontPartIndex + 1)
    .map(({ laneOrConnection }) => laneOrConnection)
    .filter((each) => "incoming" in each);
}

/** Whether a car's front bumper has left the lane it started in. */
function hasDrivenIn(car: Vehicle): boolean {
  return car.frontPartIndex > 0;
}

describe("JunctionController", () => {
  it("never slows down a car that is alone", () => {
    const { traffic, add, runUntil } = cross();
    const car = add("west", 90, "east");
    // The same drive with nothing in the way: no traffic, no lights.
    const undisturbed = new Vehicle(car.path);

    runUntil(
      () => traffic.vehicles.length === 0,
      60,
      () => {
        undisturbed.step(DT);
        expect(car.speed).toBe(undisturbed.speed);
      },
    );
  });

  it("lets cars go together if their turns don't conflict", () => {
    const { add, runUntil } = cross();
    const cars = [add("west", 50, "east"), add("east", 50, "west")];
    const undisturbed = new Vehicle(cars[0].path);

    runUntil(
      () => cars.every((car) => car.arrived),
      60,
      () => {
        undisturbed.step(DT);
        for (const car of cars) {
          expect(car.speed).toBeCloseTo(undisturbed.speed);
        }
      },
    );
  });

  it("stops a car whose turn conflicts, until the other is through", () => {
    const { add, runUntil } = cross();
    const first = add("west", 30, "east");
    const second = add("south", 32, "north");

    let slowest = Infinity;
    runUntil(
      () => hasDrivenIn(second),
      60,
      () => {
        if (hasDrivenIn(first)) {
          slowest = Math.min(slowest, second.speed);
        }
        expect(turnsUnder(first).length * turnsUnder(second).length).toBe(0);
      },
    );

    expect(hasDrivenIn(first)).toBe(true);
    expect(slowest).toBeLessThan(5);
  });

  it("lets a queue through in one green, but not a long one", () => {
    const { add, runUntil } = cross();
    const queue = Array.from({ length: 15 }, (_, i) =>
      add("west", 8 + 6 * i, "east"),
    );
    // Waits from the second step on, behind the queue's first car.
    let crossing: Vehicle | null = null;
    let sinceGreen = 0;
    runUntil(
      () => crossing !== null && hasDrivenIn(crossing),
      60,
      () => {
        crossing ??= add("south", 8, "north");
        sinceGreen += DT;
      },
    );

    const throughFirst = queue.filter(hasDrivenIn).length;
    expect(throughFirst).toBeGreaterThanOrEqual(8);
    expect(throughFirst).toBeLessThan(15);
    expect(sinceGreen).toBeGreaterThan(MINIMUM_GREEN);
  });

  it("blocks nobody for a turn only a car further back wants", () => {
    const { add, runUntil } = cross();
    add("west", 10, "east");
    // Turns left, across the way of the one coming from the east.
    const left = add("west", 16, "north");
    const oncoming = add("east", 10, "west");
    const undisturbed = new Vehicle(oncoming.path);

    runUntil(
      () => oncoming.arrived,
      60,
      () => {
        undisturbed.step(DT);
        expect(oncoming.speed).toBe(undisturbed.speed);
      },
    );
    runUntil(() => hasDrivenIn(left), 10);
  });

  it("stays green when the next car wants another turn", () => {
    const { add, runUntil } = cross();
    const queue = [add("west", 10, "east"), add("west", 16, "north")];
    const crossing = add("south", 10, "north");

    runUntil(
      () => queue.every(hasDrivenIn),
      30,
      () => expect(hasDrivenIn(crossing)).toBe(false),
    );
    runUntil(() => hasDrivenIn(crossing), 30);
  });

  it("holds others up only for the lane that has waited longest", () => {
    const { traffic, add, runUntil } = cross();
    // So slow that it stays in the junction for the whole test.
    add("west", 5, "east", { ...CAR, cruiseSpeed: 0.1 });
    traffic.step(DT);
    // Both wait for it, the second one's turn crosses the oncoming car's.
    const longest = add("south", 8, "east");
    traffic.step(DT);
    const second = add("north", 8, "south");
    traffic.step(DT);

    const oncoming = add("east", 60, "west");
    const undisturbed = new Vehicle(oncoming.path);
    runUntil(
      () => oncoming.arrived,
      60,
      () => {
        undisturbed.step(DT);
        expect(oncoming.speed).toBe(undisturbed.speed);
      },
    );
    expect([longest, second].some(hasDrivenIn)).toBe(false);
  });

  it("lets a lane join a green that the longest waiting one waits for", () => {
    const { traffic, add, runUntil } = cross();
    for (let i = 0; i < 10; i++) {
      add("west", 8 + 6 * i, "east");
    }
    traffic.step(DT);
    const longest = add("south", 8, "north");
    traffic.step(DT);

    // Conflicts with the longest waiting car's turn, but not with the green.
    const oncoming = add("east", 60, "west");
    const undisturbed = new Vehicle(oncoming.path);
    runUntil(
      () => hasDrivenIn(oncoming),
      30,
      () => {
        undisturbed.step(DT);
        expect(oncoming.speed).toBe(undisturbed.speed);
      },
    );
    expect(hasDrivenIn(longest)).toBe(false);
  });

  // A queue from the west goes east, a car from the south waits for it. After
  // 8 s a queue comes from the east, its cars going west: in the way of the
  // waiting car, but not of the first queue.
  it.each([
    { how: "starting", waitingTo: "north", firstTo: "west" },
    // The first car to the north is in nobody's way: a green of its own, which
    // then changes for the cars behind it.
    { how: "changing its turn", waitingTo: "west", firstTo: "north" },
  ] as const)(
    "ends a green that joins by $how together with the one it joined",
    ({ waitingTo, firstTo }) => {
      const { traffic, add, runUntil } = cross();
      const queue = (from: Direction, targets: Direction[]): Vehicle[] =>
        targets.map((to, i) => add(from, 8 + 6 * i, to));
      queue("west", Array<Direction>(15).fill("east"));
      traffic.step(DT);
      const waiting = add("south", 8, waitingTo);

      let time = 0;
      const count = () => {
        time += DT;
      };
      const joinsAfter = 8;
      runUntil(() => time >= joinsAfter, 30, count);
      const [, ...joining] = queue("east", [
        firstTo,
        ...Array<Direction>(14).fill("west"),
      ]);
      runUntil(() => hasDrivenIn(waiting), 60, count);

      expect(joining.some(hasDrivenIn)).toBe(true);
      expect(joining.every(hasDrivenIn)).toBe(false);
      // With 15 s of its own, the green that joined would last at least this.
      expect(time).toBeLessThan(joinsAfter + MINIMUM_GREEN);
    },
  );

  it("keeps conflicting cars apart in heavy traffic, braking at b", () => {
    const { laneGraph, traffic, add, runUntil } = cross();
    const random = seededRandom(1);
    for (const from of NAMES) {
      const targets = NAMES.filter((to) => to !== from);
      for (let i = 0; i < 10; i++) {
        const to = targets[Math.floor(random() * targets.length)];
        add(from, 8 + 9 * i, to);
      }
    }

    const speeds = new Map<Vehicle, number>();
    let hardest = 0;
    runUntil(
      () => traffic.vehicles.length === 0,
      600,
      () => {
        const inside = traffic.vehicles.flatMap(turnsUnder);
        for (const turn of inside) {
          const conflicts = laneGraph.conflictsOf(turn);
          expect(inside.some((other) => conflicts.has(other))).toBe(false);
        }
        for (const car of traffic.vehicles) {
          // Rounding to whole steps matters only just before standing still.
          if (car.speed > 1) {
            const before = speeds.get(car) ?? 0;
            hardest = Math.max(hardest, (before - car.speed) / DT);
          }
          speeds.set(car, car.speed);
        }
      },
    );

    expect(hardest).toBeLessThan(CAR.deceleration * 1.1);
  });

  it("doesn't wait for a cleared car stopped behind a new one", () => {
    const { add, runUntil } = cross();
    // So slow that it stays in the junction for the whole test.
    add("east", 5, "west", { ...CAR, cruiseSpeed: 0.1 });
    const slow = { ...CAR, cruiseSpeed: 5 };
    // Cleared 7.1 m before the end of its lane, at 5 m/s.
    const cleared = add("west", 40, "east", slow);
    const laneEnd = cleared.path.parts[1].start;
    runUntil(() => laneEnd - cleared.frontAlongPath < 7, 60);

    // Ahead of the cleared car, and can't turn left through the first one.
    const ahead = add("west", 5.5, "north");
    const crossing = add("south", 30, "east");

    runUntil(() => hasDrivenIn(crossing), 30);
    expect(hasDrivenIn(ahead)).toBe(false);
    expect(hasDrivenIn(cleared)).toBe(false);
  });

  it("holds nobody up for a car with no room after the junction", () => {
    const { add, fillEastRoad, runUntil } = cross();
    // A car takes up 5.57 m of a standing queue: none fits.
    fillEastRoad(90);
    const car = add("west", 10, "east");
    // The second comes while the first still blocks the car.
    const crossing = [add("south", 60, "north"), add("north", 70, "south")];
    const undisturbed = crossing.map(({ path }) => new Vehicle(path));

    runUntil(
      () => crossing.every((each) => each.arrived),
      60,
      () => {
        crossing.forEach((each, i) => {
          undisturbed[i].step(DT);
          expect(each.speed).toBe(undisturbed[i].speed);
        });
        expect(hasDrivenIn(car)).toBe(false);
      },
    );
  });

  it("lets in only as many cars as there is room for", () => {
    const { add, fillEastRoad, runUntil } = cross();
    fillEastRoad(84);
    const first = add("west", 10, "east");
    const second = add("west", 16, "east");

    // The room is taken as soon as the first car is cleared for it.
    let time = 0;
    runUntil(
      () => time > 20,
      30,
      () => {
        time += DT;
        expect(hasDrivenIn(second)).toBe(false);
      },
    );
    expect(first.speed).toBe(0);
    expect(first.rearPartIndex).toBe(2);
  });

  it("lets lanes into a full street take turns", () => {
    const { add, fillEastRoad, runUntil } = cross();
    // Room for one car, free again each time one reaches its goal.
    fillEastRoad(84);
    const waiting = new Map<Vehicle, Direction>();
    for (let i = 0; i < 3; i++) {
      for (const from of ["west", "south"] as const) {
        waiting.set(add(from, 10 + 6 * i, "east", CAR, 8), from);
      }
    }

    const order: Direction[] = [];
    runUntil(
      () => waiting.size === 0,
      120,
      () => {
        for (const [car, from] of waiting) {
          if (hasDrivenIn(car)) {
            order.push(from);
            waiting.delete(car);
          }
        }
      },
    );
    expect(order).toEqual(["west", "south", "west", "south", "west", "south"]);
  });

  it("doesn't wait for a car removed with its tail in the junction", () => {
    const { add, runUntil } = cross();
    const first = add("west", 10, "east", CAR, 6);
    const second = add("south", 10, "north");

    runUntil(() => first.arrived, 30);
    expect(turnsUnder(first)).toHaveLength(1);
    expect(hasDrivenIn(second)).toBe(false);

    runUntil(() => hasDrivenIn(second), 30);
  });

  it("stops a car at a red light it has too little room to brake for", () => {
    // Two junctions 18 m apart, the lane between them 10 m long.
    const network = new RoadNetwork();
    const west = addStraight(network, { x: -100, z: 0 }, { x: 0, z: 0 });
    const street = addStraight(network, west.to, { x: 18, z: 0 });
    addStraight(network, street.to, { x: 118, z: 0 });
    addStraight(network, west.to, { x: 0, z: 100 });
    addStraight(network, street.to, { x: 18, z: 100 });
    addStraight(network, street.to, { x: 18, z: -100 });
    const { addBetween, runUntil } = trafficOn(network);

    const slow = { ...CAR, cruiseSpeed: 0.5 };
    const crossing = addBetween({ x: 18, z: 5 }, { x: 18, z: -95 }, slow);
    const car = addBetween({ x: -95, z: 0 }, { x: 113, z: 0 });
    // Its parts: lane, first junction, lane, second junction, lane.
    const laneEnd = car.path.parts[3].start;
    let fastest = 0;
    runUntil(
      () => crossing.rearPartIndex === 2,
      60,
      () => {
        fastest = Math.max(fastest, car.speed);
        expect(car.frontAlongPath).toBeLessThan(laneEnd + 1e-6);
      },
    );
    expect(fastest).toBeCloseTo(CAR.cruiseSpeed);
    expect(car.speed).toBe(0);

    runUntil(() => car.rearPartIndex === 4, 30);
  });

  it("starts over once the network has changed", () => {
    const { network, traffic, add, runUntil } = cross();
    add("west", 8, "east");
    add("south", 8, "north");
    traffic.step(DT);

    addStraight(network, { x: 200, z: 200 }, { x: 300, z: 200 });
    traffic.step(DT);
    expect(traffic.vehicles).toEqual([]);

    // The road that was waiting, and nothing left to wait for.
    const car = add("south", 90, "north");
    const undisturbed = new Vehicle(car.path);
    runUntil(
      () => traffic.vehicles.length === 0,
      60,
      () => {
        undisturbed.step(DT);
        expect(car.speed).toBe(undisturbed.speed);
      },
    );
  });
});
