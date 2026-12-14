import { describe, expect, it } from "vitest";
import { lineLength, STRAIGHT } from "../geometry/lineGeometry";
import type { Vec2 } from "../geometry/point";
import { LaneGraph } from "../lanes/LaneGraph";
import { RoadLayout } from "../layout/RoadLayout";
import { RoadNetwork } from "../network/RoadNetwork";
import type { RoadProfile, Section } from "../network/types";
import { seededRandom } from "../random";
import {
  findRoute,
  findRouteBetweenLocations,
  type RoadNetworkRoute,
} from "../routing/route";
import { addStraight } from "../testSupport";
import { laneRouteOf, type LaneRoute } from "./laneRoute";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/** Two lanes each way, on a road wide enough for them. */
const TWO_LANES: RoadProfile = { width: 16, lanesPerDirection: 2 };

/** Enough seeds that every lane a pick may take is taken. */
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

/** Two straight two-lane roads end to end, along +x through the origin. */
function twoRoads(network: RoadNetwork): { west: Section; east: Section } {
  const west = network.addSection(vec(-100, 0), vec(0, 0), STRAIGHT, TWO_LANES);
  const east = network.addSection(west.to, vec(100, 0), STRAIGHT, TWO_LANES);
  return { west, east };
}

/**
 * The two roads of `twoRoads`, `east` the stem of a T: one-lane arms along
 * ±z at its far end. Heading +x the right is +z → lane 1 alone turns left,
 * toward −z, and lane 2 alone right.
 */
function tee(network: RoadNetwork) {
  const { west, east } = twoRoads(network);
  const right = addStraight(network, east.to, vec(100, 50));
  const left = addStraight(network, east.to, vec(100, -50));
  return { west, east, left, right };
}

/** The route between two free points, which must have one. */
function routeBetween(
  network: RoadNetwork,
  from: Vec2,
  to: Vec2,
): RoadNetworkRoute {
  const route = findRoute(network, from, to);
  if (route === null) {
    throw new Error("expected a route");
  }
  return route;
}

function laneRouteWith(
  network: RoadNetwork,
  route: RoadNetworkRoute,
  seed: number,
): LaneRoute {
  const graph = new LaneGraph(network, new RoadLayout(network));
  return laneRouteOf(network, graph, route, seededRandom(seed));
}

describe("laneRouteOf", () => {
  it("measures start and goal from the lane's entry, the way it runs", () => {
    // A road alone: its lanes run node to node.
    const network = new RoadNetwork();
    network.addSection(vec(0, 0), vec(100, 0), STRAIGHT, TWO_LANES);
    const route = routeBetween(network, vec(70, 0), vec(30, 0));

    const { lanes, connections, start, goal } = laneRouteWith(
      network,
      route,
      1,
    );

    expect(lanes).toHaveLength(1);
    expect(connections).toEqual([]);
    expect(lanes[0].id.index).toBeLessThan(0);
    expect(start).toBeCloseTo(30);
    expect(goal).toBeCloseTo(70);
  });

  it("puts a start inside a junction at its lane's entry", () => {
    const network = new RoadNetwork();
    const { east } = tee(network);
    // 1 m from the T's node, heading back west: inside its junction.
    const route = findRouteBetweenLocations(
      network,
      { section: east.id, s: 99 },
      { section: east.id, s: 10 },
    );
    if (route === null) {
      throw new Error("expected a route");
    }

    const { lanes, start, goal } = laneRouteWith(network, route, 1);

    const { from, to, geometry } = lanes[0].centerline;
    expect(start).toBe(0);
    expect(goal).toBeCloseTo(lineLength(from, to, geometry) - 10);
  });

  it("picks the lane a turn leaves from", () => {
    const network = new RoadNetwork();
    const { east, left, right } = tee(network);
    const toLeft = routeBetween(network, vec(10, 0), vec(100, -40));
    const toRight = routeBetween(network, vec(10, 0), vec(100, 40));

    for (const seed of SEEDS) {
      expect(
        laneRouteWith(network, toLeft, seed).lanes.map(({ id }) => id),
      ).toEqual([
        { section: east.id, index: 1 },
        { section: left.id, index: 1 },
      ]);
      expect(
        laneRouteWith(network, toRight, seed).lanes.map(({ id }) => id),
      ).toEqual([
        { section: east.id, index: 2 },
        { section: right.id, index: 1 },
      ]);
    }
  });

  it("keeps to the lane a turn further on needs, from the start", () => {
    // Straight on into the stem, lane i into lane i, then left.
    const network = new RoadNetwork();
    const { west } = tee(network);
    const route = routeBetween(network, vec(-90, 0), vec(100, -40));

    for (const seed of SEEDS) {
      expect(laneRouteWith(network, route, seed).lanes[0].id).toEqual({
        section: west.id,
        index: 1,
      });
    }
  });

  it("picks at random among lanes that would all do", () => {
    const network = new RoadNetwork();
    twoRoads(network);
    const route = routeBetween(network, vec(-90, 0), vec(90, 0));

    const firstLanes = new Set(
      SEEDS.map(
        (seed) => laneRouteWith(network, route, seed).lanes[0].id.index,
      ),
    );

    expect(firstLanes).toEqual(new Set([1, 2]));
  });

  it("joins each lane to the next by a connection between them", () => {
    // One lane into two: a split, either lane after it will do.
    const network = new RoadNetwork();
    const west = addStraight(network, vec(-100, 0), vec(0, 0));
    network.addSection(west.to, vec(100, 0), STRAIGHT, TWO_LANES);
    const route = routeBetween(network, vec(-90, 0), vec(90, 0));

    const secondLanes = new Set<number>();
    for (const seed of SEEDS) {
      const { lanes, connections } = laneRouteWith(network, route, seed);
      expect(connections).toHaveLength(1);
      expect(connections[0].incoming.id).toEqual(lanes[0].id);
      expect(connections[0].outgoing.id).toEqual(lanes[1].id);
      secondLanes.add(lanes[1].id.index);
    }

    expect(secondLanes).toEqual(new Set([1, 2]));
  });

  it("picks the same lanes for the same seed", () => {
    const network = new RoadNetwork();
    twoRoads(network);
    const route = routeBetween(network, vec(-90, 0), vec(90, 0));

    expect(laneRouteWith(network, route, 7)).toEqual(
      laneRouteWith(network, route, 7),
    );
  });

  it("throws where no lanes connect along the route", () => {
    // Two roads apart, made into a route by hand: routing never would.
    const network = new RoadNetwork();
    const a = addStraight(network, vec(0, 0), vec(100, 0));
    const b = addStraight(network, vec(0, 50), vec(100, 50));
    const route: RoadNetworkRoute = {
      version: network.version,
      start: { section: a.id, s: 10 },
      goal: { section: b.id, s: 90 },
      steps: [
        { section: a.id, sign: 1 },
        { section: b.id, sign: 1 },
      ],
      length: 0,
    };

    expect(() => laneRouteWith(network, route, 1)).toThrow(/No lanes connect/);
  });
});
