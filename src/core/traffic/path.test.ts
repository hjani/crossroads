import { describe, expect, it } from "vitest";
import { pointOnLine, STRAIGHT } from "../geometry/lineGeometry";
import { distance, type Vec2 } from "../geometry/point";
import { sectionDirectionAt } from "../network/queries";
import { RoadNetwork } from "../network/RoadNetwork";
import type { Section } from "../network/types";
import { findRoute, type RoadNetworkRoute } from "../routing/route";
import { addStraight, TEST_ROAD_PROFILE } from "../testSupport";
import {
  advanceAlong,
  directionOnPath,
  pathOf,
  pointOnPath,
  type Path,
  type PathLine,
} from "./path";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

function expectAt(point: Vec2, x: number, z: number): void {
  expect(point.x).toBeCloseTo(x);
  expect(point.z).toBeCloseTo(z);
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

/** The path of the route between two free points, which must have one. */
function pathBetween(network: RoadNetwork, from: Vec2, to: Vec2): Path {
  const route = findRoute(network, from, to);
  if (route === null) {
    throw new Error("expected a route");
  }
  return pathOf(network, route);
}

function straight(from: Vec2, to: Vec2): PathLine {
  return { from, to, geometry: STRAIGHT, length: distance(from, to) };
}

// 100 m toward +x, a 0.5 m jog toward +z, then 50 m on toward +z.
const bend: Path = {
  lines: [
    straight(vec(0, 0), vec(100, 0)),
    straight(vec(100, 0), vec(100, 0.5)),
    straight(vec(100, 0.5), vec(100, 50.5)),
  ],
  version: 0,
};

describe("pathOf", () => {
  it("drives the sections end to end, cut at the start and the goal", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    addStraight(network, ab.to, vec(200, 0));

    const { lines } = pathBetween(network, vec(10, 0), vec(150, 0));

    expect(lines).toHaveLength(2);
    expectAt(lines[0].from, 10, 0);
    expectAt(lines[0].to, 100, 0);
    expect(lines[0].length).toBeCloseTo(90);
    expectAt(lines[1].from, 100, 0);
    expectAt(lines[1].to, 150, 0);
    expect(lines[1].length).toBeCloseTo(50);
  });

  it("runs a section driven to → from the other way", () => {
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    addStraight(network, ab.to, vec(200, 0));

    const { lines } = pathBetween(network, vec(150, 0), vec(10, 0));

    expect(lines).toHaveLength(2);
    expectAt(lines[0].from, 150, 0);
    expectAt(lines[0].to, 100, 0);
    expectAt(lines[1].from, 100, 0);
    expectAt(lines[1].to, 10, 0);
  });

  it("gives one line between start and goal on one section", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    const ahead = pathBetween(network, vec(20, 0), vec(70, 0)).lines;
    const behind = pathBetween(network, vec(70, 0), vec(20, 0)).lines;

    expect(ahead).toHaveLength(1);
    expectAt(ahead[0].from, 20, 0);
    expectAt(ahead[0].to, 70, 0);
    expect(ahead[0].length).toBeCloseTo(50);
    expect(behind).toHaveLength(1);
    expectAt(behind[0].from, 70, 0);
    expectAt(behind[0].to, 20, 0);
    expect(behind[0].length).toBeCloseTo(50);
  });

  it("cuts the first and last line from either end of one arc", () => {
    // The half circle and the straight of `route.test.ts`: off the arc at A,
    // along the straight, back onto the arc at B.
    const network = new RoadNetwork();
    const arc = network.addSection(
      vec(0, 0),
      vec(100, 0),
      { kind: "arc", via: vec(50, 50) },
      TEST_ROAD_PROFILE,
    );
    addStraight(network, arc.from, arc.to);
    const start = pointAlong(network, arc, 1);
    const goal = pointAlong(network, arc, arc.length - 1);

    const { lines } = pathBetween(network, start, goal);

    expect(lines).toHaveLength(3);
    const [off, straight, on] = lines;
    expect(off.geometry.kind).toBe("arc");
    expectAt(off.from, start.x, start.z);
    expectAt(off.to, 0, 0);
    expect(off.length).toBeCloseTo(1);
    expect(straight.length).toBeCloseTo(100);
    expect(on.geometry.kind).toBe("arc");
    expectAt(on.from, 100, 0);
    expectAt(on.to, goal.x, goal.z);
    expect(on.length).toBeCloseTo(1);
  });

  it("leaves out a line with no length", () => {
    // Started exactly on B at the end of AB: AB's line runs from B to B.
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    const bc = addStraight(network, ab.to, vec(200, 0));
    const route: RoadNetworkRoute = {
      version: network.version,
      start: { section: ab.id, s: 100 },
      goal: { section: bc.id, s: 50 },
      steps: [
        { section: ab.id, sign: 1 },
        { section: bc.id, sign: 1 },
      ],
      length: 50,
    };

    const { lines } = pathOf(network, route);

    expect(lines).toHaveLength(1);
    expectAt(lines[0].from, 100, 0);
    expectAt(lines[0].to, 150, 0);
  });

  it("gives no lines when start and goal are the same place", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    expect(pathBetween(network, vec(30, 0), vec(30, 0)).lines).toEqual([]);
  });

  it("is stamped with the network version of its route", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    const path = pathBetween(network, vec(10, 0), vec(90, 0));

    expect(path.version).toBe(network.version);
  });
});

describe("advanceAlong", () => {
  it("moves along its line", () => {
    expect(advanceAlong(bend, { line: 0, s: 10 }, 30)).toEqual({
      line: 0,
      s: 40,
    });
  });

  it("carries the rest into the next line", () => {
    expect(advanceAlong(bend, { line: 0, s: 99.75 }, 0.5)).toEqual({
      line: 1,
      s: 0.25,
    });
  });

  it("passes a line shorter than the meters whole", () => {
    expect(advanceAlong(bend, { line: 0, s: 99 }, 3)).toEqual({
      line: 2,
      s: 1.5,
    });
  });

  it("stops at the end of the last line", () => {
    expect(advanceAlong(bend, { line: 2, s: 40 }, 30)).toEqual({
      line: 2,
      s: 50,
    });
  });
});

describe("pointOnPath, directionOnPath", () => {
  it("read the line the progress is on", () => {
    const progress = { line: 2, s: 20 };

    expectAt(pointOnPath(bend, progress), 100, 20.5);
    expectAt(directionOnPath(bend, progress), 0, 1);
  });

  it("head against a section driven to → from", () => {
    const network = new RoadNetwork();
    const arc = network.addSection(
      vec(0, 0),
      vec(100, 0),
      { kind: "arc", via: vec(50, 50) },
      TEST_ROAD_PROFILE,
    );
    const path = pathBetween(
      network,
      pointAlong(network, arc, 60),
      pointAlong(network, arc, 20),
    );

    const forward = sectionDirectionAt(network, arc, 60 / arc.length);
    expectAt(directionOnPath(path, { line: 0, s: 0 }), -forward.x, -forward.z);
  });
});
