import { turnAngle } from "../geometry/point";
import { sectionDirectionLeavingNode } from "../network/queries";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { Meters } from "../units";
import type { RouteStep } from "./route";

/** The detour a 90° right turn is worth. */
export const RIGHT_TURN_METERS: Meters = 20;

/** The detour a 90° left turn is worth: dearer, it crosses traffic. */
export const LEFT_TURN_METERS: Meters = 40;

/**
 * What turning from step `into` to step `outOf` costs, as a detour, at the
 * node `into` runs into and `outOf` leaves from (`docs/routing.md`, Turn
 * cost). Never negative.
 *
 * `φ` the turn, positive to the right (`turnAngle`):
 *
 *     cost = |φ| / 90° · (RIGHT_TURN_METERS if φ > 0, else LEFT_TURN_METERS)
 */
export function turnCost(
  network: RoadNetwork,
  into: RouteStep,
  outOf: RouteStep,
): Meters {
  const inSection = network.getSection(into.section);
  const node = into.sign === 1 ? inSection.to : inSection.from;
  const back = sectionDirectionLeavingNode(network, inSection, node);
  const arriving = { x: -back.x, z: -back.z };
  const leaving = sectionDirectionLeavingNode(
    network,
    network.getSection(outOf.section),
    node,
  );

  const turn = turnAngle(arriving, leaving);
  const meters = turn > 0 ? RIGHT_TURN_METERS : LEFT_TURN_METERS;
  return (Math.abs(turn) / (Math.PI / 2)) * meters;
}
