import { describe, expect, it } from "vitest";
import {
  lineDirectionAt,
  lineLength,
  pointOnLine,
  STRAIGHT,
  type PrimitiveLine,
} from "../geometry/lineGeometry";
import { distance, type Vec2 } from "../geometry/point";
import { LANE_WIDTH_METERS as v } from "../lanes/lane";
import { LaneGraph } from "../lanes/LaneGraph";
import { RoadLayout } from "../layout/RoadLayout";
import { sectionDirectionAt } from "../network/queries";
import { RoadNetwork } from "../network/RoadNetwork";
import type { Section } from "../network/types";
import { seededRandom } from "../random";
import { findRoute } from "../routing/route";
import { addStraight, TEST_ROAD_PROFILE } from "../testSupport";
import { laneRouteOf, type LaneRoute } from "./laneRoute";
import {
  advanceAlong,
  directionOnPath,
  distanceAlong,
  partIndexAt,
  pathAlong,
  pathOf,
  pointOnPath,
  type Path,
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

/** The lane route between two free points, which must have a route. */
function laneRouteBetween(
  network: RoadNetwork,
  from: Vec2,
  to: Vec2,
): LaneRoute {
  const route = findRoute(network, from, to);
  if (route === null) {
    throw new Error("expected a route");
  }
  const graph = new LaneGraph(network, new RoadLayout(network));
  return laneRouteOf(network, graph, route, seededRandom(1));
}

function pathBetween(network: RoadNetwork, from: Vec2, to: Vec2): Path {
  return pathOf(laneRouteBetween(network, from, to));
}

function straight(from: Vec2, to: Vec2): PrimitiveLine {
  return { from, to, geometry: STRAIGHT };
}

/**
 * A right-angle bend: 100 m toward +x, then 100 m toward +z, a right turn.
 * Lane +1 lies right of the way it runs: toward +z on the first road, toward
 * −x on the second.
 */
function rightAngleBend(): RoadNetwork {
  const network = new RoadNetwork();
  const ab = addStraight(network, vec(0, 0), vec(100, 0));
  addStraight(network, ab.to, vec(100, 100));
  return network;
}

/**
 * One biarc section, an S: a quarter circle around (0, 20) from (0, 0),
 * leaving toward +x, to the join (20, 20); then a quarter circle around
 * (40, 20) to (40, 40), arriving toward +x. Lane +1 lies right of the way it
 * runs: toward +z at the start → inside the first circle, outside the second.
 */
function sCurve(): { network: RoadNetwork; section: Section } {
  const d = 20 * Math.SQRT1_2;
  const network = new RoadNetwork();
  const section = network.addSection(
    vec(0, 0),
    vec(40, 40),
    {
      kind: "biarc",
      biarc: {
        join: vec(20, 20),
        first: { kind: "arc", via: vec(d, 20 - d) },
        second: { kind: "arc", via: vec(40 - d, 20 + d) },
      },
    },
    TEST_ROAD_PROFILE,
  );
  return { network, section };
}

// 100 m toward +x, a 0.5 m jog toward +z, then 50 m on toward +z.
const bend: Path = pathAlong(
  [
    straight(vec(0, 0), vec(100, 0)),
    straight(vec(100, 0), vec(100, 0.5)),
    straight(vec(100, 0.5), vec(100, 50.5)),
  ],
  0,
);

describe("pathOf", () => {
  it("drives lanes and connections end to end, cut at the start and the goal", () => {
    const network = rightAngleBend();
    const laneRoute = laneRouteBetween(network, vec(10, 0), vec(100, 50));

    const { lines } = pathOf(laneRoute);

    const [first, second] = laneRoute.lanes;
    const pieces = laneRoute.connections[0].centerline.pieces;
    const last = lines[lines.length - 1];
    expect(lines).toHaveLength(pieces.length + 2);
    expectAt(lines[0].from, 10, v / 2);
    expectAt(lines[0].to, first.centerline.to.x, first.centerline.to.z);
    expect(lines.slice(1, -1)).toMatchObject(pieces);
    expect(last.from).toEqual(second.centerline.from);
    expectAt(last.to, 100 - v / 2, 50);
  });

  it("starts each line where the one before ends, heading the same way", () => {
    const network = rightAngleBend();
    const right = pathBetween(network, vec(10, 0), vec(100, 50));
    const left = pathBetween(network, vec(100, 50), vec(10, 0));

    for (const { lines } of [right, left]) {
      for (let i = 1; i < lines.length; i++) {
        const before = lines[i - 1];
        const after = lines[i];
        expectAt(after.from, before.to.x, before.to.z);
        const arriving = lineDirectionAt(
          before.from,
          before.to,
          before.geometry,
          1,
        );
        const leaving = lineDirectionAt(
          after.from,
          after.to,
          after.geometry,
          0,
        );
        expectAt(leaving, arriving.x, arriving.z);
      }
    }
  });

  it("gives one line between start and goal on one lane", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    const ahead = pathBetween(network, vec(20, 0), vec(70, 0)).lines;
    const behind = pathBetween(network, vec(70, 0), vec(20, 0)).lines;

    expect(ahead).toHaveLength(1);
    expectAt(ahead[0].from, 20, v / 2);
    expectAt(ahead[0].to, 70, v / 2);
    expect(ahead[0].length).toBeCloseTo(50);
    expect(behind).toHaveLength(1);
    expectAt(behind[0].from, 70, -v / 2);
    expectAt(behind[0].to, 20, -v / 2);
    expect(behind[0].length).toBeCloseTo(50);
  });

  it("measures a lane on an arc by its own length", () => {
    // Half a circle of radius 50 about (50, 0). Leaving (0, 0) toward +z,
    // its right is outward → lane +1 runs at 50 + v/2.
    const network = new RoadNetwork();
    const arc = network.addSection(
      vec(0, 0),
      vec(100, 0),
      { kind: "arc", via: vec(50, 50) },
      TEST_ROAD_PROFILE,
    );

    const { lines } = pathBetween(
      network,
      pointAlong(network, arc, 20),
      pointAlong(network, arc, 60),
    );

    const radius = 50 + v / 2;
    expect(lines).toHaveLength(1);
    const [{ from, to, geometry, length }] = lines;
    expect(geometry.kind).toBe("arc");
    expect(distance(from, vec(50, 0))).toBeCloseTo(radius);
    expect(length).toBeCloseTo((40 * radius) / 50);
    expect(lineLength(from, to, geometry)).toBeCloseTo(length);
  });

  it("splits a biarc lane at its join into two arcs", () => {
    const { network, section } = sCurve();
    const laneRoute = laneRouteBetween(
      network,
      pointAlong(network, section, 5),
      pointAlong(network, section, section.length - 5),
    );

    const { lines } = pathOf(laneRoute);

    expect(lines).toHaveLength(2);
    const [first, second] = lines;
    expect(first.geometry.kind).toBe("arc");
    expect(second.geometry.kind).toBe("arc");
    expect(distance(first.from, vec(0, 20))).toBeCloseTo(20 - v / 2);
    expect(distance(second.to, vec(40, 20))).toBeCloseTo(20 + v / 2);
    expectAt(first.to, 20 - v / 2, 20);
    expect(second.from).toEqual(first.to);
    const arriving = lineDirectionAt(first.from, first.to, first.geometry, 1);
    const leaving = lineDirectionAt(second.from, second.to, second.geometry, 0);
    expectAt(leaving, arriving.x, arriving.z);
    expect(first.length + second.length).toBeCloseTo(
      laneRoute.goal - laneRoute.start,
    );
  });

  it("keeps only the second arc of a biarc lane cut past its join", () => {
    const { network, section } = sCurve();

    const { lines } = pathBetween(
      network,
      pointAlong(network, section, 40),
      pointAlong(network, section, section.length - 5),
    );

    expect(lines).toHaveLength(1);
    expect(lines[0].geometry.kind).toBe("arc");
    expect(distance(lines[0].from, vec(40, 20))).toBeCloseTo(20 + v / 2);
  });

  it("starts each line where the lines before it end, along the path", () => {
    const network = rightAngleBend();

    const { lines } = pathBetween(network, vec(10, 0), vec(100, 50));

    let start = 0;
    for (const line of lines) {
      expect(line.start).toBeCloseTo(start);
      start += line.length;
    }
  });

  it("lists the lanes and connections it runs along, where each starts", () => {
    const network = rightAngleBend();
    const laneRoute = laneRouteBetween(network, vec(10, 0), vec(100, 50));

    const { lines, parts } = pathOf(laneRoute);

    // One line on each lane, the connection's pieces between them.
    const [first, second] = laneRoute.lanes;
    expect(parts).toHaveLength(3);
    expect(parts[0].laneOrConnection).toBe(first);
    expect(parts[1].laneOrConnection).toBe(laneRoute.connections[0]);
    expect(parts[2].laneOrConnection).toBe(second);
    expect(parts.map(({ start }) => start)).toEqual([
      0,
      lines[1].start,
      lines[lines.length - 1].start,
    ]);
    // Joined at the start on the first lane, at the start of the others.
    expect(parts.map(({ offset }) => offset)).toEqual([laneRoute.start, 0, 0]);
  });

  it("leaves out a connection with no length", () => {
    // Equally wide roads end to end: nothing set back at the join → the
    // connection there is a point.
    const network = new RoadNetwork();
    const ab = addStraight(network, vec(0, 0), vec(100, 0));
    addStraight(network, ab.to, vec(200, 0));

    const { lines, parts } = pathBetween(network, vec(10, 0), vec(150, 0));

    expect(lines).toHaveLength(2);
    expectAt(lines[0].to, 100, v / 2);
    expectAt(lines[1].from, 100, v / 2);
    expect(parts).toHaveLength(2);
  });

  it("gives no lines when start and goal are the same place", () => {
    const network = new RoadNetwork();
    addStraight(network, vec(0, 0), vec(100, 0));

    expect(pathBetween(network, vec(30, 0), vec(30, 0)).lines).toEqual([]);
  });

  it("is stamped with the network version of its lane route", () => {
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

describe("distanceAlong", () => {
  it("adds how far along its line a progress is to where the line starts", () => {
    expect(distanceAlong(bend, { line: 2, s: 20 })).toBeCloseTo(120.5);
  });
});

describe("partIndexAt", () => {
  // Three parts: the first lane, the connection, the second lane.
  const path = pathBetween(rightAngleBend(), vec(10, 0), vec(100, 50));
  const [, connection, second] = path.parts;

  it("finds the last part starting at or before a distance", () => {
    expect(partIndexAt(path, connection.start - 0.01)).toBe(0);
    expect(partIndexAt(path, connection.start)).toBe(1);
    expect(partIndexAt(path, second.start + 5)).toBe(2);
  });

  it("gives the first part for a distance before the path's start", () => {
    expect(partIndexAt(path, -3)).toBe(0);
  });

  it("searches on from a part given", () => {
    expect(partIndexAt(path, second.start + 5, 1)).toBe(2);
  });

  it("gives −1 on a path of no parts", () => {
    expect(partIndexAt(bend, 10)).toBe(-1);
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
