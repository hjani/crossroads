import { lineLength } from "../geometry/lineGeometry";
import type { Connection } from "../lanes/connection";
import type { Lane } from "../lanes/lane";
import type { LaneGraph } from "../lanes/LaneGraph";
import type { Meters, Seconds } from "../units";
import { followingReach, MINIMUM_GAP, stoppingGap } from "./driving";
import type { TrafficQueues } from "./TrafficQueues";
import type { Vehicle } from "./vehicle";
import type { VehicleType } from "./vehicleType";

/** A waiting lane can't end a green before this. */
export const MINIMUM_GREEN: Seconds = 15;

/**
 * A car can be cleared once it is close to the point where it has to start
 * braking for a red light: this many meters before that point.
 *
 * It can't be 0. For a car that stands at a red light, that point is `s0`
 * before the end of its lane, and that is also where it stops. If it stopped
 * a hair too early, it would never count as close enough, and never go.
 */
const CLEARING_MARGIN: Meters = 2;

/** A light that is green. A light that is not in the list of these is red. */
interface Green {
  /** The turn it is green for: the one its lane's first car wants. */
  turn: Connection;
  /**
   * How long it has been green, whatever the turn; if it joined another
   * green, counted from the start of that one (`secondsToStartAt`).
   */
  seconds: number;
}

/** A car the junction controls. */
interface CheckedInCar {
  readonly car: Vehicle;
  /** The turn it takes here. */
  readonly turn: Connection;
  /** Where its lane ends, in meters along its path. */
  readonly laneEnd: Meters;
  /** Whether it may drive in. */
  cleared: boolean;
}

/**
 * Controls one junction: which of the cars checked in may drive in, and when.
 * See `docs/junction-control.md`.
 */
export class JunctionController {
  /**
   * By the lane they come from, until they check out: those already in the
   * junction too. Each list has the car furthest along first; only lanes with
   * cars.
   */
  private readonly checkedIn = new Map<Lane, CheckedInCar[]>();
  private readonly greens = new Map<Lane, Green>();
  /** The longest waiting first: a `Set` keeps the order things were added. */
  private readonly waiting = new Set<Lane>();

  /**
   * `laneGraph`: the one every car's path is built from. `queues`: read only
   * for the cars in the lanes after the junction.
   */
  constructor(
    private readonly laneGraph: LaneGraph,
    private readonly queues: TrafficQueues,
  ) {}

  /**
   * Checks in a car that is going to take `turn`, its lane ending `laneEnd`
   * meters along its path. False if it is still too far away; true if it is
   * checked in now, or was already.
   */
  checkIn(car: Vehicle, turn: Connection, laneEnd: Meters): boolean {
    if (this.find(car, turn) !== undefined) {
      return true;
    }
    const entry: CheckedInCar = { car, turn, laneEnd, cleared: false };
    if (toLaneEnd(entry) > checkInDistance(car.type)) {
      return false;
    }

    let cars = this.checkedIn.get(turn.incoming);
    if (cars === undefined) {
      cars = [];
      this.checkedIn.set(turn.incoming, cars);
    }
    // Usually at the back; a car that has spawned goes in further up.
    let place = cars.length;
    while (place > 0 && toLaneEnd(cars[place - 1]) > toLaneEnd(entry)) {
      place--;
    }
    cars.splice(place, 0, entry);
    return true;
  }

  /** Checks a car out that was to take `turn`; nothing if it isn't here. */
  checkOut(car: Vehicle, turn: Connection): void {
    const cars = this.checkedIn.get(turn.incoming) ?? [];
    const place = cars.findIndex(
      (each) => each.car === car && each.turn === turn,
    );
    if (place >= 0) {
      cars.splice(place, 1);
    }
    if (cars.length === 0) {
      this.checkedIn.delete(turn.incoming);
    }
  }

  /** `dt` seconds on. Call it before any car's speed is set. */
  step(dt: Seconds): void {
    this.turnRed(dt);
    this.turnGreen();
    this.clearCars();
  }

  /**
   * The gap from a car's front bumper to its red light; `Infinity` if nothing
   * stops it there.
   */
  gapToRed(car: Vehicle, turn: Connection): Meters {
    const entry = this.find(car, turn);
    return entry === undefined || entry.cleared ? Infinity : toLaneEnd(entry);
  }

  private turnRed(dt: Seconds): void {
    for (const [lane, green] of this.greens) {
      green.seconds += dt;
      this.followFirstCar(green, lane);
      const canEnd = green.seconds >= MINIMUM_GREEN;
      if (
        !this.isCarLeftIn(lane) ||
        !this.canFirstCarUse(green, lane) ||
        (canEnd && this.blocksLongestWaiting(green))
      ) {
        this.greens.delete(lane);
      }
    }
  }

  /**
   * Changes a green to the turn its lane's first car wants, if it is free. A
   * change to a turn that blocks the held one is a join too, so it never gives
   * the green more time.
   */
  private followFirstCar(green: Green, lane: Lane): void {
    const first = this.firstCarOf(lane);
    if (
      first !== undefined &&
      first.turn !== green.turn &&
      !this.isBlocked(first.turn)
    ) {
      green.seconds = Math.max(
        green.seconds,
        this.secondsToStartAt(first.turn, this.longestWaitingTurn()),
      );
      green.turn = first.turn;
    }
  }

  /**
   * The lane that has waited longest, if it has to go on waiting, holds the
   * turn of its first car: a lane after it gets green for a turn that
   * conflicts only by joining a green the held turn has to wait for anyway.
   * Otherwise a light that just turned red for it could turn green again
   * before the junction is empty.
   *
   * A lane whose first car has no room after the junction holds nothing, but
   * keeps its place.
   */
  private turnGreen(): void {
    this.updateWaitingLanes();
    let held: Connection | undefined;
    for (const lane of this.waiting) {
      const first = this.firstCarWithRoom(lane);
      if (first === undefined) {
        continue;
      }
      if (this.isBlocked(first.turn)) {
        held ??= first.turn;
        continue;
      }
      const seconds = this.secondsToStartAt(first.turn, held);
      if (seconds < MINIMUM_GREEN) {
        this.greens.set(lane, { turn: first.turn, seconds });
        this.waiting.delete(lane);
      }
    }
  }

  /**
   * How long a green for `turn` counts as green already when it starts, so
   * that the `held` turn never waits longer because of it:
   *
   * - no conflict with the held turn: 0
   * - else it joins the newest green that blocks the held turn, the one that
   *   turn has to wait for longest, and takes over its time
   * - no such green: `Infinity`, there is nothing to join
   */
  private secondsToStartAt(
    turn: Connection,
    held: Connection | undefined,
  ): Seconds {
    if (held === undefined) {
      return 0;
    }
    const conflicts = this.laneGraph.conflictsOf(held);
    if (!conflicts.has(turn)) {
      return 0;
    }
    let least = Infinity;
    for (const green of this.greens.values()) {
      if (conflicts.has(green.turn)) {
        least = Math.min(least, green.seconds);
      }
    }
    return least;
  }

  /**
   * Clears the cars that are close enough, have green, and have room after
   * the junction: that room is then taken for the next car looked at. A car
   * behind one that isn't cleared can't be cleared either, and loses it if it
   * was.
   */
  private clearCars(): void {
    for (const [lane, cars] of this.checkedIn) {
      const green = this.greens.get(lane);
      let canDriveIn = true;
      for (const each of cars) {
        canDriveIn &&=
          each.cleared ||
          (green?.turn === each.turn &&
            isCloseToLaneEnd(each) &&
            this.hasRoomAfter(each));
        each.cleared = canDriveIn;
      }
    }
  }

  /** Whether a checked-in car of a lane hasn't driven in yet. */
  private isCarLeftIn(lane: Lane): boolean {
    const last = this.checkedIn.get(lane)?.at(-1);
    return last !== undefined && (!last.cleared || toLaneEnd(last) > 0);
  }

  /** True as well if every car of the lane is cleared. */
  private canFirstCarUse(green: Green, lane: Lane): boolean {
    const first = this.firstCarOf(lane);
    return (
      first === undefined ||
      (green.turn === first.turn && this.hasRoomAfter(first))
    );
  }

  private blocksLongestWaiting(green: Green): boolean {
    const longest = this.longestWaitingTurn();
    return (
      longest !== undefined &&
      this.laneGraph.conflictsOf(longest).has(green.turn)
    );
  }

  /**
   * The turn the first car of the longest waiting lane wants. Leaves out the
   * lanes whose first car has no room after the junction.
   */
  private longestWaitingTurn(): Connection | undefined {
    for (const lane of this.waiting) {
      const first = this.firstCarWithRoom(lane);
      if (first !== undefined) {
        return first.turn;
      }
    }
    return undefined;
  }

  /** A lane that was waiting already keeps its place. */
  private updateWaitingLanes(): void {
    for (const lane of this.waiting) {
      if (!this.isWaiting(lane)) {
        this.waiting.delete(lane);
      }
    }
    for (const lane of this.checkedIn.keys()) {
      if (this.isWaiting(lane)) {
        this.waiting.add(lane);
      }
    }
  }

  /** Whether its first car is close enough to be cleared, but has no green. */
  private isWaiting(lane: Lane): boolean {
    const first = this.firstCarOf(lane);
    return (
      first !== undefined &&
      isCloseToLaneEnd(first) &&
      this.greens.get(lane)?.turn !== first.turn
    );
  }

  /**
   * Whether a conflicting turn has green, or has a car cleared for it: on its
   * way there, or driving on it.
   */
  private isBlocked(turn: Connection): boolean {
    for (const other of this.laneGraph.conflictsOf(turn)) {
      const cars = this.checkedIn.get(other.incoming) ?? [];
      if (
        this.greens.get(other.incoming)?.turn === other ||
        cars.some((each) => each.cleared && each.turn === other)
      ) {
        return true;
      }
    }
    return false;
  }

  /** The car of a lane closest to the junction that isn't cleared yet. */
  private firstCarOf(lane: Lane): CheckedInCar | undefined {
    return this.checkedIn.get(lane)?.find((each) => !each.cleared);
  }

  /** A lane's first car, if there is room for it after the junction. */
  private firstCarWithRoom(lane: Lane): CheckedInCar | undefined {
    const first = this.firstCarOf(lane);
    return first !== undefined && this.hasRoomAfter(first) ? first : undefined;
  }

  /**
   * Whether a car not cleared yet has room in the lane its turn leads to: it
   * would still fit there if the cars in that lane, and those cleared for it,
   * all stood one behind the other. An empty lane always has room.
   */
  private hasRoomAfter({ car, turn }: CheckedInCar): boolean {
    const lane = turn.outgoing;
    // A set: a car on its way out of the junction is in both groups.
    const others = new Set(this.queues.carsOn(lane).map((entry) => entry.car));
    for (const cars of this.checkedIn.values()) {
      for (const each of cars) {
        if (each.cleared && each.turn.outgoing === lane) {
          others.add(each.car);
        }
      }
    }
    if (others.size === 0) {
      return true;
    }

    let needed = standingLength(car.type);
    for (const other of others) {
      needed += standingLength(other.type);
    }
    const { from, to, geometry } = lane.centerline;
    return needed <= lineLength(from, to, geometry);
  }

  /**
   * By its turn too: on a road that leads back to the same junction, a car
   * can check in again before its rear bumper has left.
   */
  private find(car: Vehicle, turn: Connection): CheckedInCar | undefined {
    return this.checkedIn
      .get(turn.incoming)
      ?.find((each) => each.car === car && each.turn === turn);
  }
}

/** From a car's front bumper to the end of its lane; negative once past it. */
function toLaneEnd({ car, laneEnd }: CheckedInCar): Meters {
  return laneEnd - car.frontAlongPath;
}

/** Whether a car would soon have to brake for a red light. */
function isCloseToLaneEnd(entry: CheckedInCar): boolean {
  const { speed, type } = entry.car;
  return toLaneEnd(entry) <= stoppingGap(speed, type) + CLEARING_MARGIN;
}

/**
 * How far from the end of its lane a car checks in: the distance it needs to
 * brake from full speed, and its own length. That is the most there can be
 * from one front bumper to the next in a queue of such cars → the next one
 * has checked in before the car ahead leaves the lane.
 */
function checkInDistance(type: VehicleType): Meters {
  return followingReach(type) + type.length + CLEARING_MARGIN;
}

/** What a car takes up in a standing queue: its body, and `s0` ahead of it. */
function standingLength(type: VehicleType): Meters {
  return type.length + MINIMUM_GAP;
}
