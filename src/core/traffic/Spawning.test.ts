import { describe, expect, it } from "vitest";
import { lineLength } from "../geometry/lineGeometry";
import type { Vec2 } from "../geometry/point";
import { LaneGraph } from "../lanes/LaneGraph";
import { RoadLayout } from "../layout/RoadLayout";
import { RoadNetwork } from "../network/RoadNetwork";
import { addStraight } from "../testSupport";
import { MINIMUM_GAP } from "./driving";
import { Spawning } from "./Spawning";
import { Traffic } from "./Traffic";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/** A 100 × 50 ring of four straights. */
function ring(): RoadNetwork {
  const network = new RoadNetwork();
  const ab = addStraight(network, vec(0, 0), vec(100, 0));
  const bc = addStraight(network, ab.to, vec(100, 50));
  const cd = addStraight(network, bc.to, vec(0, 50));
  addStraight(network, cd.to, ab.from);
  return network;
}

/** `Spawning` into a `Traffic`, both on the network's own lane graph. */
function spawningOn(network: RoadNetwork, count: number, seed: number) {
  const laneGraph = new LaneGraph(network, new RoadLayout(network));
  const traffic = new Traffic(network, laneGraph);
  const spawning = new Spawning(network, laneGraph, traffic, count, seed);
  return { traffic, spawning };
}

/** `spawning` stepped `steps` times, nothing else. */
function stepTimes(spawning: Spawning, steps: number): void {
  for (let i = 0; i < steps; i++) {
    spawning.step();
  }
}

describe("Spawning", () => {
  it("adds one car a step until there are count", () => {
    const { traffic, spawning } = spawningOn(ring(), 3, 1);

    stepTimes(spawning, 1);
    expect(traffic.vehicles).toHaveLength(1);
    stepTimes(spawning, 4);
    expect(traffic.vehicles).toHaveLength(3);
  });

  it("makes the same cars from the same seed, others from another", () => {
    const network = ring();
    const pathsFrom = (seed: number) => {
      const { traffic, spawning } = spawningOn(network, 5, seed);
      stepTimes(spawning, 5);
      return traffic.vehicles.map((car) => car.path);
    };

    expect(pathsFrom(1)).toEqual(pathsFrom(1));
    expect(pathsFrom(1)).not.toEqual(pathsFrom(2));
  });

  it("makes no cars on an empty network", () => {
    const { traffic, spawning } = spawningOn(new RoadNetwork(), 3, 1);

    stepTimes(spawning, 3);

    expect(traffic.vehicles).toHaveLength(0);
  });

  it("starts every car with its whole body on its lane", () => {
    const { traffic, spawning } = spawningOn(ring(), 200, 1);
    stepTimes(spawning, 200);

    const cars = [...traffic.vehicles, ...spawning.waiting];
    expect(cars.length).toBeGreaterThan(100);
    for (const car of cars) {
      const { laneOrConnection: lane, offset } = car.path.parts[0];
      if ("incoming" in lane) {
        throw new Error("A car starting on a connection");
      }
      const { from, to, geometry } = lane.centerline;
      const toExit =
        lineLength(from, to, geometry) - offset - car.frontAlongPath;
      expect(offset + car.rearAlongPath).toBeGreaterThan(-1e-9);
      expect(toExit).toBeGreaterThan(MINIMUM_GAP - 1e-9);
    }
  });

  it("makes no car on a lane too short for one", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(5, 0));
    const { traffic, spawning } = spawningOn(network, 3, 1);

    stepTimes(spawning, 50);

    expect(traffic.vehicles).toHaveLength(0);
    expect(spawning.waiting).toHaveLength(0);
  });

  /**
   * 50 cars wanted on 30 m of road, room for a few per lane at most: 100
   * steps of spawning alone.
   */
  function crowded() {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(30, 0));
    const { traffic, spawning } = spawningOn(network, 50, 1);
    stepTimes(spawning, 100);
    return { network, traffic, spawning };
  }

  it("puts a new car only where it has room", () => {
    const { traffic } = crowded();

    // All at rest: room means `s0` from every car, ahead and behind.
    expect(traffic.vehicles.length).toBeGreaterThan(1);
    expect(traffic.vehicles.length).toBeLessThan(50);
    for (const car of traffic.vehicles) {
      expect(traffic.gapAhead(car)).toBeGreaterThanOrEqual(MINIMUM_GAP);
    }
  });

  it("keeps a car with no room waiting, and counts it toward count", () => {
    const { traffic, spawning } = crowded();

    expect(spawning.waiting.length).toBeGreaterThan(0);
    expect(traffic.vehicles.length + spawning.waiting.length).toBe(50);
  });

  it("lets a waiting car in once its place frees up", () => {
    const { traffic, spawning } = crowded();
    const oldest = spawning.waiting[0];

    // The cars driving reach their goals, and others take their places.
    for (let i = 0; i < 6000 && !traffic.vehicles.includes(oldest); i++) {
      traffic.step(1 / 60);
      spawning.step();
    }

    expect(traffic.vehicles).toContain(oldest);
    expect(spawning.waiting).not.toContain(oldest);
  });

  it("drops its waiting cars once the network has changed", () => {
    const { network, traffic, spawning } = crowded();
    const before = spawning.waiting;
    expect(before.length).toBeGreaterThan(0);

    addStraight(network, vec(0, 50), vec(30, 50));
    traffic.step(1 / 60);
    spawning.step();

    for (const car of before) {
      expect(spawning.waiting).not.toContain(car);
      expect(traffic.vehicles).not.toContain(car);
    }
  });

  it("never sends a car between parts that don't connect", () => {
    // Two roads side by side, 50 m apart: each car keeps to one of them.
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));
    addStraight(network, vec(0, 50), vec(100, 50));
    const { traffic, spawning } = spawningOn(network, 20, 1);

    stepTimes(spawning, 40);

    expect(traffic.vehicles.length).toBeGreaterThan(0);
    for (const car of traffic.vehicles) {
      const [first, ...rest] = car.path.lines;
      for (const line of rest) {
        expect(line.from.z).toBe(first.from.z);
      }
      expect(car.path.lines.at(-1)?.to.z).toBe(first.from.z);
    }
  });

  it("replaces a car that has arrived", () => {
    const { traffic, spawning } = spawningOn(ring(), 1, 1);
    spawning.step();
    const first = traffic.vehicles[0];

    // Long enough to arrive anywhere on the ring.
    traffic.step(1000);
    spawning.step();

    expect(traffic.vehicles).toHaveLength(1);
    expect(traffic.vehicles[0]).not.toBe(first);
  });
});
