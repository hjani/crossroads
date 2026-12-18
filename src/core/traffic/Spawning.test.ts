import { describe, expect, it } from "vitest";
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

  it("puts a new car only where it has room", () => {
    // 30 m: room for a few cars per lane, at most.
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(30, 0));
    const { traffic, spawning } = spawningOn(network, 50, 1);

    stepTimes(spawning, 100);

    // All at rest: room means `s0` from every car, ahead and behind.
    expect(traffic.vehicles.length).toBeGreaterThan(1);
    expect(traffic.vehicles.length).toBeLessThan(50);
    for (const car of traffic.vehicles) {
      expect(traffic.gapAhead(car)).toBeGreaterThanOrEqual(MINIMUM_GAP);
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
