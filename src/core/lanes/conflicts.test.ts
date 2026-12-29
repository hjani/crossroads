import { describe, expect, it } from "vitest";
import { STRAIGHT } from "../geometry/lineGeometry";
import type { Vec2 } from "../geometry/point";
import { RoadLayout } from "../layout/RoadLayout";
import { RoadNetwork } from "../network/RoadNetwork";
import type { RoadProfile, SectionId } from "../network/types";
import { TEST_ROAD_PROFILE } from "../testSupport";
import { conflictsAmong } from "./conflicts";
import type { Connection } from "./connection";
import { LaneGraph } from "./LaneGraph";

const TWO_LANES: RoadProfile = { width: 14, lanesPerDirection: 2 };

/** North is −z, east +x, as the app shows the ground. */
const DIRECTIONS = {
  north: { x: 0, z: -40 },
  east: { x: 40, z: 0 },
  south: { x: 0, z: 40 },
  west: { x: -40, z: 0 },
} satisfies Record<string, Vec2>;

type Direction = keyof typeof DIRECTIONS;

/**
 * Four roads meeting at right angles, and the conflicts between their
 * connections. `from("west", "east")` is the connection from the west road's
 * lane 1 into the east road's lane 1; a third argument picks another lane.
 */
function cross(profile: RoadProfile = TEST_ROAD_PROFILE) {
  const network = new RoadNetwork();
  const { north, east, south, west } = DIRECTIONS;
  const first = network.addSection({ x: 0, z: 0 }, north, STRAIGHT, profile);
  const center = first.from;
  const roadTo = (end: Vec2): SectionId =>
    network.addSection(center, end, STRAIGHT, profile).id;
  const roads: Record<Direction, SectionId> = {
    north: first.id,
    east: roadTo(east),
    south: roadTo(south),
    west: roadTo(west),
  };

  const graph = new LaneGraph(network, new RoadLayout(network));
  const connections = graph.connectionsAt(center);
  const from = (a: Direction, b: Direction, lane = 1): Connection => {
    const found = connections.find(
      ({ incoming, outgoing }) =>
        incoming.id.section === roads[a] &&
        outgoing.id.section === roads[b] &&
        Math.abs(incoming.id.index) === lane &&
        Math.abs(outgoing.id.index) === lane,
    );
    if (found === undefined) {
      throw new Error(`No connection from ${a} to ${b} in lane ${lane}`);
    }
    return found;
  };

  const conflicts = conflictsAmong(connections);
  const conflict = (a: Connection, b: Connection): boolean =>
    conflicts.get(a)!.has(b);
  return { connections, from, conflicts, conflict };
}

describe("conflictsAmong", () => {
  it("finds connections that cross", () => {
    const { from, conflict } = cross();

    expect(conflict(from("west", "east"), from("south", "north"))).toBe(true);
  });

  it("finds connections that end in the same lane", () => {
    const { from, conflict } = cross();

    // Straight on and a right turn, side by side until the lane they share.
    expect(conflict(from("west", "east"), from("south", "east"))).toBe(true);
  });

  it("leaves out connections that start from the same lane", () => {
    const { from, conflict } = cross();

    expect(conflict(from("west", "east"), from("west", "south"))).toBe(false);
  });

  it("leaves out opposite directions of one road", () => {
    const { from, conflict } = cross();

    expect(conflict(from("west", "east"), from("east", "west"))).toBe(false);
  });

  it("leaves out lanes side by side", () => {
    const { from, conflict } = cross(TWO_LANES);

    expect(conflict(from("west", "east", 1), from("west", "south", 2))).toBe(
      false,
    );
  });

  it("lets every road turn right at once", () => {
    const { from, conflict } = cross();
    const rightTurns = [
      from("west", "south"),
      from("south", "east"),
      from("east", "north"),
      from("north", "west"),
    ];

    for (const a of rightTurns) {
      expect(rightTurns.filter((b) => conflict(a, b))).toEqual([]);
    }
  });

  it("leaves out opposite left turns that pass close without meeting", () => {
    const { from, conflict } = cross();

    expect(conflict(from("west", "north"), from("east", "south"))).toBe(false);
  });

  it("gives every connection its conflicts, both ways", () => {
    const { connections, conflicts } = cross();

    expect([...conflicts.keys()]).toEqual(connections);
    for (const [a, others] of conflicts) {
      for (const b of others) {
        expect(conflicts.get(b)!.has(a)).toBe(true);
      }
    }
  });
});
