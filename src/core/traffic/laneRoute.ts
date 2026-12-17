import {
  lineFractionAt,
  lineLength,
  pointOnLine,
} from "../geometry/lineGeometry";
import type { Connection } from "../lanes/connection";
import type { Lane, LaneId } from "../lanes/lane";
import type { LaneGraph } from "../lanes/LaneGraph";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { SectionLocation } from "../network/types";
import type { RoadNetworkRoute, RouteStep } from "../routing/route";
import type { Meters } from "../units";

/**
 * The lanes a car drives along a route: one per step, and the connection
 * between each two in a row. See `docs/traffic.md`, Lane route.
 */
export interface LaneRoute {
  /** The network version of its route; valid only for that one. */
  readonly version: number;
  /** One per route step, in driving order. */
  readonly lanes: readonly Lane[];
  /** `connections[k]` runs from `lanes[k]` to `lanes[k + 1]`. */
  readonly connections: readonly Connection[];
  /** Along the first lane, from its entry. */
  readonly start: Meters;
  /** Along the last lane, from its entry. */
  readonly goal: Meters;
}

/**
 * Lanes along a route that need no lane change, picked at random where
 * several would do (`docs/traffic.md`, Lane route).
 *
 * `k` a step, `V_k` its viable lanes, `l_k` the one picked:
 *
 * - backward: `V_last` every lane of the last step; `V_k` those with a
 *   connection into `V_{k+1}`
 * - forward: `l_0` from `V_0`; `l_{k+1}` the outgoing lane of a connection
 *   leaving `l_k` into `V_{k+1}`
 *   - `l_k ∈ V_k` → there always is one
 * - an empty `V_k` empties every `V` before it → only `V_0` is checked
 *
 * Start and goal: the place on their lane nearest the route's.
 *
 * Throws where no lanes connect along the route: routing and the lane graph
 * disagree on which roads lead where.
 */
export function laneRouteOf(
  network: RoadNetwork,
  laneGraph: LaneGraph,
  route: RoadNetworkRoute,
  random: () => number,
): LaneRoute {
  const { steps } = route;
  const last = steps.length - 1;

  const viable: (readonly Lane[])[] = [];
  viable[last] = lanesOfStep(laneGraph, steps[last]);
  for (let k = last - 1; k >= 0; k--) {
    const next = viable[k + 1];
    viable[k] = lanesOfStep(laneGraph, steps[k]).filter(
      (lane) => connectionsInto(laneGraph, lane, next).length > 0,
    );
  }
  if (viable[0].length === 0) {
    throw new Error(
      `No lanes connect along the route from section ${steps[0].section}`,
    );
  }

  const lanes = [pick(viable[0], random)];
  const connections: Connection[] = [];
  for (let k = 0; k < last; k++) {
    const connection = pick(
      connectionsInto(laneGraph, lanes[k], viable[k + 1]),
      random,
    );
    connections.push(connection);
    lanes.push(connection.outgoing);
  }

  return {
    version: route.version,
    lanes,
    connections,
    start: placeOnLane(network, route.start, lanes[0]),
    goal: placeOnLane(network, route.goal, lanes[last]),
  };
}

/** A step's lanes: its section's, running its way. */
function lanesOfStep(
  laneGraph: LaneGraph,
  { section, sign }: RouteStep,
): readonly Lane[] {
  return laneGraph
    .lanesAlong(section)
    .filter(({ id }) => Math.sign(id.index) === sign);
}

/** The connections leaving `lane` into one of `lanes`. */
function connectionsInto(
  laneGraph: LaneGraph,
  lane: Lane,
  lanes: readonly Lane[],
): Connection[] {
  return laneGraph
    .connectionsLeaving(lane.id)
    .filter(({ outgoing }) =>
      lanes.some(({ id }) => sameLane(id, outgoing.id)),
    );
}

function sameLane(a: LaneId, b: LaneId): boolean {
  return a.section === b.section && a.index === b.index;
}

/** One of `items`, at random. */
function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

/**
 * The distance along `lane`, from its entry, to the place nearest a section
 * location: straight across from it, a lane being its centerline moved
 * sideways. A location past either end of the lane gives that end.
 */
function placeOnLane(
  network: RoadNetwork,
  { section: id, s }: SectionLocation,
  lane: Lane,
): Meters {
  const section = network.getSection(id);
  const point = pointOnLine(
    network.getNode(section.from).position,
    network.getNode(section.to).position,
    section.centerlineGeometry,
    s / section.length,
  );
  const { from, to, geometry } = lane.centerline;
  return (
    lineFractionAt(from, to, geometry, point) * lineLength(from, to, geometry)
  );
}
