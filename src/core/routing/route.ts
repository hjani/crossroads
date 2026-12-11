import { distance, type Vec2 } from "../geometry/point";
import {
  nearestPointOnSection,
  nearestSection,
  sectionFractionAt,
} from "../network/queries";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { NodeId, SectionId, SectionLocation } from "../network/types";
import { MinHeap } from "./minHeap";

/**
 * A section driven one way: `+1` runs `from → to`, `−1` runs `to → from`,
 * as lane ids (`docs/lanes.md`, Identity).
 */
export interface RouteStep {
  readonly section: SectionId;
  readonly sign: 1 | -1;
}

/** The way between two places on the network. See `docs/routing.md`. */
export interface RoadNetworkRoute {
  /** The network version it was found on; valid only for that one. */
  readonly version: number;
  readonly start: SectionLocation;
  readonly goal: SectionLocation;
  /**
   * In order: the first on the start's section, from the start; the last on
   * the goal's, up to the goal. Each runs into the node the next leaves from.
   */
  readonly steps: readonly RouteStep[];
  /** Meters driven from start to goal, along the centerlines. */
  readonly length: number;
}

/**
 * The shortest route between two free points, each snapped to the nearest
 * location on any section, however far away. Null on an empty network, or
 * when the two lie on parts of it that don't connect.
 *
 * A* over sections driven one way (`docs/routing.md`, Search):
 *
 * - a state: a step, costing the meters from the start to the node it runs
 *   into
 * - start: both ways along its section, `length − s` toward `to`, `s` toward
 *   `from`
 * - from a node: into every other section meeting it, costing its length →
 *   never a U-turn
 * - the goal: an entry of its own, reached along its section from the node
 *   behind it — or from the start, when it lies ahead on the same section
 * - estimate: the straight line from the node ahead to the goal; no section
 *   is shorter than the line between its ends → never more than the real
 *   cost → the goal taken off the heap first is reached shortest
 */
export function findRoute(
  network: RoadNetwork,
  from: Vec2,
  to: Vec2,
): RoadNetworkRoute | null {
  const start = nearestLocation(network, from);
  const goal = nearestLocation(network, to);
  if (start === null || goal === null) {
    return null;
  }
  const goalSection = network.getSection(goal.section);
  const goalPoint = nearestPointOnSection(network, goalSection, to);

  const heap = new MinHeap<Arrival>();
  const settled = new Set<number>();
  const reach = (arrival: Arrival): void => {
    const estimate = arrival.atGoal
      ? 0
      : distance(
          network.getNode(nodeAhead(network, arrival.step)).position,
          goalPoint,
        );
    heap.push(arrival, arrival.cost + estimate);
  };

  const startSection = network.getSection(start.section);
  for (const sign of [1, -1] as const) {
    const step = { section: start.section, sign };
    reach({
      step,
      cost: sign === 1 ? startSection.length - start.s : start.s,
      previous: null,
      atGoal: false,
    });
    const toGoal = sign * (goal.s - start.s);
    if (start.section === goal.section && toGoal >= 0) {
      reach({ step, cost: toGoal, previous: null, atGoal: true });
    }
  }

  for (let arrival = heap.pop(); arrival !== undefined; arrival = heap.pop()) {
    if (arrival.atGoal) {
      return {
        version: network.version,
        start,
        goal,
        steps: stepsTo(arrival),
        length: arrival.cost,
      };
    }
    const key = keyOf(arrival.step);
    if (settled.has(key)) {
      continue;
    }
    settled.add(key);

    const node = nodeAhead(network, arrival.step);
    for (const next of network.sectionsAt(node)) {
      if (next === arrival.step.section) {
        continue;
      }
      const section = network.getSection(next);
      const sign = section.from === node ? 1 : -1;
      const step = { section: next, sign } as const;
      // Before the settled check: the start's own steps are settled from the
      // start, not from this node, so the goal on the start's section would
      // otherwise never be reached by coming back round.
      if (next === goal.section) {
        reach({
          step,
          cost: arrival.cost + (sign === 1 ? goal.s : section.length - goal.s),
          previous: arrival,
          atGoal: true,
        });
      }
      if (!settled.has(keyOf(step))) {
        reach({
          step,
          cost: arrival.cost + section.length,
          previous: arrival,
          atGoal: false,
        });
      }
    }
  }
  return null;
}

/** A step reached by the search, and how. */
interface Arrival {
  readonly step: RouteStep;
  /**
   * Meters from the start to the node the step runs into, or to the goal
   * when `atGoal`.
   */
  readonly cost: number;
  /** The arrival this one came from; null for a step from the start. */
  readonly previous: Arrival | null;
  /** Ends at the goal rather than at the node ahead. */
  readonly atGoal: boolean;
}

/** The nearest location on any section; null on an empty network. */
function nearestLocation(
  network: RoadNetwork,
  point: Vec2,
): SectionLocation | null {
  const section = nearestSection(network, point, Infinity);
  if (section === null) {
    return null;
  }
  return {
    section: section.id,
    s: sectionFractionAt(network, section, point) * section.length,
  };
}

/** The node a step runs into. */
function nodeAhead(network: RoadNetwork, step: RouteStep): NodeId {
  const section = network.getSection(step.section);
  return step.sign === 1 ? section.to : section.from;
}

/** One number per section driven one way. */
function keyOf({ section, sign }: RouteStep): number {
  return 2 * section + (sign === 1 ? 0 : 1);
}

/** The steps from the start to an arrival, in driving order. */
function stepsTo(arrival: Arrival): RouteStep[] {
  const steps: RouteStep[] = [];
  for (let at: Arrival | null = arrival; at !== null; at = at.previous) {
    steps.push(at.step);
  }
  return steps.reverse();
}
