import type { Connection } from "../lanes/connection";
import type { Lane } from "../lanes/lane";
import type { LaneGraph } from "../lanes/LaneGraph";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { NodeId } from "../network/types";
import type { Meters, Seconds } from "../units";
import { JunctionController } from "./JunctionController";
import type { TrafficQueues } from "./TrafficQueues";
import type { Vehicle } from "./vehicle";

/**
 * The controllers of all junctions, each made when the first car comes to its
 * junction. Checks every car in and out where its path leads. See
 * `docs/junction-control.md`.
 *
 * Counts on every car having driven into a junction from a lane: one put on
 * the network inside a junction is seen by no controller.
 */
export class Junctions {
  private readonly controllers = new Map<NodeId, JunctionController>();
  /** For the lanes cars have been in; `null` where one runs into no junction. */
  private readonly atExit = new Map<Lane, JunctionController | null>();
  private knownVersion = -1;

  /** `laneGraph`: the one every car's path is built from. */
  constructor(
    private readonly network: RoadNetwork,
    private readonly laneGraph: LaneGraph,
    private readonly queues: TrafficQueues,
  ) {}

  /**
   * `dt` seconds on: checks in the cars that have come near, then changes the
   * lights. Call it before any car's speed is set, with no car left from
   * before the network last changed.
   */
  step(dt: Seconds): void {
    this.startOverIfNetworkChanged();
    this.checkCarsIn();
    for (const controller of this.controllers.values()) {
      controller.step(dt);
    }
  }

  /**
   * The gap from a car's front bumper to its red light; `Infinity` if nothing
   * stops it there.
   */
  gapToRed(car: Vehicle): Meters {
    let gap = Infinity;
    // The part its front bumper is on too: a car stopped right at the end of
    // its lane counts as on the connection already.
    for (
      let part = car.frontPartIndex;
      part <= car.frontPartIndex + 1;
      part++
    ) {
      const turn = turnAt(car, part);
      if (turn !== undefined) {
        const toRed = this.atExit.get(turn.incoming)?.gapToRed(car, turn);
        gap = Math.min(gap, toRed ?? Infinity);
      }
    }
    return gap;
  }

  /** A car just moved on: out of each junction its rear bumper has left. */
  moved(car: Vehicle): void {
    this.checkOut(car, car.rearPartIndexBefore, car.rearPartIndex - 1);
  }

  /** A car taken off the network: out of each junction it is checked in at. */
  remove(car: Vehicle): void {
    this.checkOut(car, car.rearPartIndex, car.frontPartIndex + 1);
  }

  /** Out of the junctions on parts `first` to `last` of a car's path. */
  private checkOut(car: Vehicle, first: number, last: number): void {
    for (let part = first; part <= last; part++) {
      const turn = turnAt(car, part);
      if (turn !== undefined) {
        this.atExit.get(turn.incoming)?.checkOut(car, turn);
      }
    }
  }

  /**
   * Offers each lane's cars to its junction, from the front, up to the first
   * that is still too far away. Leaves out those that have driven in already,
   * and those that reach their goal before the junction.
   */
  private checkCarsIn(): void {
    for (const lane of this.queues.occupied()) {
      const controller = "incoming" in lane ? null : this.controllerAt(lane);
      if (controller === null) {
        continue;
      }
      for (const { car, part } of this.queues.carsOn(lane)) {
        const turn = turnAt(car, part + 1);
        if (turn === undefined || car.frontPartIndex > part) {
          continue;
        }
        if (!controller.checkIn(car, turn, car.path.parts[part + 1].start)) {
          break;
        }
      }
    }
  }

  /**
   * The controller of the junction a lane runs into, made if there is none
   * yet; `null` where fewer than three roads meet.
   */
  private controllerAt(lane: Lane): JunctionController | null {
    const known = this.atExit.get(lane);
    if (known !== undefined) {
      return known;
    }
    const node = this.laneGraph.nodeAtExit(lane.id);
    let controller = this.controllers.get(node) ?? null;
    if (controller === null && this.network.sectionsAt(node).length >= 3) {
      controller = new JunctionController(this.laneGraph, this.queues);
      this.controllers.set(node, controller);
    }
    this.atExit.set(lane, controller);
    return controller;
  }

  private startOverIfNetworkChanged(): void {
    if (this.network.version === this.knownVersion) {
      return;
    }
    this.controllers.clear();
    this.atExit.clear();
    this.knownVersion = this.network.version;
  }
}

/** The connection that is a car's path's part `part`; none if it is a lane. */
function turnAt(car: Vehicle, part: number): Connection | undefined {
  const at = car.path.parts.at(part)?.laneOrConnection;
  return at !== undefined && "incoming" in at ? at : undefined;
}
