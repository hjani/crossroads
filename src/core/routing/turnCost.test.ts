import { describe, expect, it } from "vitest";
import type { Vec2 } from "../geometry/point";
import { RoadNetwork } from "../network/RoadNetwork";
import { addStraight, TEST_ROAD_PROFILE } from "../testSupport";
import { LEFT_TURN_METERS, RIGHT_TURN_METERS, turnCost } from "./turnCost";

function vec(x: number, z: number): Vec2 {
  return { x, z };
}

/**
 * A road running east (+x) into a node at the origin. The right of east is
 * +z (`turnAngle`).
 */
function eastbound() {
  const network = new RoadNetwork();
  const into = addStraight(network, vec(-100, 0), vec(0, 0));
  return {
    network,
    into: { section: into.id, sign: 1 } as const,
    node: into.to,
  };
}

describe("turnCost", () => {
  it("costs nothing straight on", () => {
    const { network, into, node } = eastbound();
    const out = addStraight(network, node, vec(100, 0));

    expect(turnCost(network, into, { section: out.id, sign: 1 })).toBeCloseTo(
      0,
    );
  });

  it("costs RIGHT_TURN_METERS for a right angle to the right", () => {
    const { network, into, node } = eastbound();
    const out = addStraight(network, node, vec(0, 100));

    expect(turnCost(network, into, { section: out.id, sign: 1 })).toBeCloseTo(
      RIGHT_TURN_METERS,
    );
  });

  it("costs LEFT_TURN_METERS for a right angle to the left, more than right", () => {
    const { network, into, node } = eastbound();
    const out = addStraight(network, node, vec(0, -100));

    expect(turnCost(network, into, { section: out.id, sign: 1 })).toBeCloseTo(
      LEFT_TURN_METERS,
    );
    expect(LEFT_TURN_METERS).toBeGreaterThan(RIGHT_TURN_METERS);
  });

  it("grows with the angle", () => {
    const { network, into, node } = eastbound();
    const out = addStraight(network, node, vec(100, 100));

    expect(turnCost(network, into, { section: out.id, sign: 1 })).toBeCloseTo(
      RIGHT_TURN_METERS / 2,
    );
  });

  it("reads the heading of a section driven to → from", () => {
    const { network, into, node } = eastbound();
    // Built toward the node, driven away from it.
    const out = addStraight(network, vec(0, 100), node);

    expect(turnCost(network, into, { section: out.id, sign: -1 })).toBeCloseTo(
      RIGHT_TURN_METERS,
    );
  });

  it("costs nothing at a smooth join onto an arc", () => {
    // An arc leaving east, tangent to the road, bending right round (0, 50).
    const { network, into, node } = eastbound();
    const r = 50;
    const arc = network.addSection(
      node,
      vec(r, r),
      { kind: "arc", via: vec(r * Math.SQRT1_2, r - r * Math.SQRT1_2) },
      TEST_ROAD_PROFILE,
    );

    expect(turnCost(network, into, { section: arc.id, sign: 1 })).toBeCloseTo(
      0,
    );
  });
});
