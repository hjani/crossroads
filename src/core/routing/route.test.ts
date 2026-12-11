import { describe, expect, it } from "vitest";
import type { Vec2 } from "../geometry/point";
import { pointOnLine } from "../geometry/lineGeometry";
import { RoadNetwork } from "../network/RoadNetwork";
import type { Section } from "../network/types";
import { addStraight, TEST_ROAD_PROFILE } from "../testSupport";
import { findRoute } from "./route";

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
    // A half circle from A to B, radius 5, and the straight A–B beside it.
    // Start 1 m from A along the arc, goal 1 m from B: 13.7 m along it,
    // 12 m by the straight.
    const network = new RoadNetwork();
    const arc = network.addSection(
      vec(0, 0),
      vec(10, 0),
      { kind: "arc", via: vec(5, 5) },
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
    expect(route?.length).toBeCloseTo(12);
  });

  it("is stamped with the network version it was found on", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    const route = findRoute(network, vec(10, 0), vec(90, 0));

    expect(route?.version).toBe(network.version);
  });
});
