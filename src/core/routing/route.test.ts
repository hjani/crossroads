import { describe, expect, it } from "vitest";
import type { Vec2 } from "../geometry/point";
import { pointOnLine } from "../geometry/lineGeometry";
import { RoadNetwork } from "../network/RoadNetwork";
import type { NodeId, Section } from "../network/types";
import { addStraight, TEST_ROAD_PROFILE } from "../testSupport";
import { findRoute, findRouteBetweenLocations } from "./route";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/** The point `s` meters along a section from its `from` node. */
function pointAlong(network: RoadNetwork, section: Section, s: number): Vec2 {
  return pointOnLine(
    network.getNode(section.from).position,
    network.getNode(section.to).position,
    section.centerlineGeometry,
    s / section.length,
  );
}

/**
 * A grid of straights, `blocks` × `blocks` blocks of 100 m from the origin
 * toward +x and +z, each street built toward +x or +z. Returns its streets
 * by their corners, `"i,j"` at `(100·i, 100·j)`.
 */
function gridOfBlocks(
  network: RoadNetwork,
  blocks: number,
): (from: string, to: string) => Section {
  const corners = new Map<string, NodeId>();
  const streets = new Map<string, Section>();
  const add = (i: number, j: number, di: number, dj: number): void => {
    const from = `${i},${j}`;
    const to = `${i + di},${j + dj}`;
    const street = addStraight(
      network,
      corners.get(from) ?? vec(100 * i, 100 * j),
      corners.get(to) ?? vec(100 * (i + di), 100 * (j + dj)),
    );
    corners.set(from, street.from);
    corners.set(to, street.to);
    streets.set(`${from} ${to}`, street);
  };

  for (let i = 0; i <= blocks; i++) {
    for (let j = 0; j <= blocks; j++) {
      if (i < blocks) add(i, j, 1, 0);
      if (j < blocks) add(i, j, 0, 1);
    }
  }
  return (from, to) => {
    const street = streets.get(`${from} ${to}`);
    if (street === undefined) {
      throw new Error(`No street from ${from} to ${to}`);
    }
    return street;
  };
}

describe("findRoute", () => {
  it("finds no route on an empty network", () => {
    expect(findRoute(new RoadNetwork(), vec(0, 0), vec(10, 0))).toBeNull();
  });

  it("finds no route between parts of the network that don't connect", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));
    addStraight(network, vec(0, 50), vec(100, 50));

    expect(findRoute(network, vec(10, -1), vec(10, 51))).toBeNull();
  });

  it("snaps both points to the nearest section, however far away", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    const bc = addStraight(network, ab.to, vec(200, 0));

    const route = findRoute(network, vec(10, 5), vec(150, -1000));

    expect(route?.start.section).toBe(ab.id);
    expect(route?.start.s).toBeCloseTo(10);
    expect(route?.goal.section).toBe(bc.id);
    expect(route?.goal.s).toBeCloseTo(50);
  });

  it("drives sections from → to, from the start to the goal", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    const bc = addStraight(network, ab.to, vec(200, 0));

    const route = findRoute(network, vec(10, 0), vec(150, 0));

    expect(route?.steps).toEqual([
      { section: ab.id, sign: 1 },
      { section: bc.id, sign: 1 },
    ]);
    expect(route?.length).toBeCloseTo(140);
  });

  it("drives sections to → from when the goal lies that way", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    const bc = addStraight(network, ab.to, vec(200, 0));

    const route = findRoute(network, vec(150, 0), vec(10, 0));

    expect(route?.steps).toEqual([
      { section: bc.id, sign: -1 },
      { section: ab.id, sign: -1 },
    ]);
    expect(route?.length).toBeCloseTo(140);
  });

  it("stays on one section when start and goal are on it", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));

    const ahead = findRoute(network, vec(20, 0), vec(70, 0));
    const behind = findRoute(network, vec(70, 0), vec(20, 0));

    expect(ahead?.steps).toEqual([{ section: ab.id, sign: 1 }]);
    expect(ahead?.length).toBeCloseTo(50);
    expect(behind?.steps).toEqual([{ section: ab.id, sign: -1 }]);
    expect(behind?.length).toBeCloseTo(50);
  });

  it("drives nowhere when start and goal are the same place", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));

    const route = findRoute(network, vec(30, 0), vec(30, 0));

    expect(route?.steps).toHaveLength(1);
    expect(route?.steps[0].section).toBe(ab.id);
    expect(route?.length).toBe(0);
  });

  it("takes the shorter way round a loop", () => {
    // A 100 × 50 ring: start near A on AB, goal near D on CD.
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    const bc = addStraight(network, ab.to, vec(100, 50));
    const cd = addStraight(network, bc.to, vec(0, 50));
    const da = addStraight(network, cd.to, ab.from);

    const route = findRoute(network, vec(10, -1), vec(10, 51));

    expect(route?.steps).toEqual([
      { section: ab.id, sign: -1 },
      { section: da.id, sign: -1 },
      { section: cd.id, sign: -1 },
    ]);
    expect(route?.length).toBeCloseTo(70);
  });

  it("leaves the start's section and comes back when that is shorter", () => {
    // A half circle from A to B, radius 50, and the straight A–B beside it.
    // Start 1 m from A along the arc, goal 1 m from B: 155 m along it, 102 m
    // by the straight — plus two right-angle turns onto and off it.
    const network = new RoadNetwork();
    const arc = network.addSection(
      vec(0, 0),
      vec(100, 0),
      { kind: "arc", via: vec(50, 50) },
      TEST_ROAD_PROFILE,
    );
    const straight = addStraight(network, arc.from, arc.to);

    const route = findRoute(
      network,
      pointAlong(network, arc, 1),
      pointAlong(network, arc, arc.length - 1),
    );

    expect(route?.steps).toEqual([
      { section: arc.id, sign: -1 },
      { section: straight.id, sign: 1 },
      { section: arc.id, sign: -1 },
    ]);
    expect(route?.length).toBeCloseTo(102);
  });

  it("of equally long routes, takes the one with fewer turns", () => {
    // 2 × 2 blocks of 100 m. From the middle of the bottom-left street to
    // the middle of the top-right one: 300 m round the outside, one turn, or
    // 300 m up the staircase, three.
    const network = new RoadNetwork();
    const street = gridOfBlocks(network, 2);

    const route = findRoute(network, vec(50, -1), vec(201, 150));

    expect(route?.steps).toEqual([
      { section: street("0,0", "1,0").id, sign: 1 },
      { section: street("1,0", "2,0").id, sign: 1 },
      { section: street("2,0", "2,1").id, sign: 1 },
      { section: street("2,1", "2,2").id, sign: 1 },
    ]);
    // Meters driven, without the turn's cost.
    expect(route?.length).toBeCloseTo(300);
  });

  it("finds the route between two locations, kept as they are", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    const bc = addStraight(network, ab.to, vec(200, 0));
    const start = { section: ab.id, s: 10 };
    const goal = { section: bc.id, s: 50 };

    const route = findRouteBetweenLocations(network, start, goal);

    expect(route?.start).toEqual(start);
    expect(route?.goal).toEqual(goal);
    expect(route?.steps).toEqual([
      { section: ab.id, sign: 1 },
      { section: bc.id, sign: 1 },
    ]);
    expect(route?.length).toBeCloseTo(140);
  });

  it("is stamped with the network version it was found on", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    const route = findRoute(network, vec(10, 0), vec(90, 0));

    expect(route?.version).toBe(network.version);
  });
});
