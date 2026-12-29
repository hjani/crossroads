import { lineLength } from "../geometry/lineGeometry";
import type { Connection } from "../lanes/connection";
import type { Lane } from "../lanes/lane";
import type { LaneGraph } from "../lanes/LaneGraph";
import type { Meters } from "../units";
import { followingReach, MINIMUM_GAP, stoppingGap } from "./driving";
import type { Vehicle } from "./vehicle";

/** A car in one queue, and which of its path's parts the queue is for. */
export interface QueueEntry {
  readonly car: Vehicle;
  /** Index into the car's `path.parts`. */
  readonly part: number;
}

/**
 * The cars on each lane and connection, in driving order: a car is in the
 * queue of every part its body covers. See `docs/traffic.md`, Queues.
 *
 * First in, first out: a car joins at the back as its front bumper enters a
 * part, and leaves at the front as its rear bumper leaves it. No car passes
 * the one ahead → a queue stays in order with no sorting, and changes only
 * when a bumper crosses a border.
 *
 * Keyed by the `Lane` or `Connection` itself: the lane graph hands out the
 * same objects until the network changes, and every car is removed then.
 *
 * A car on a path of no parts is in no queue, and sees no car ahead.
 */
export class TrafficQueues {
  /** Each front first; only queues with cars in them. */
  private readonly queues = new Map<Lane | Connection, QueueEntry[]>();

  /**
   * The longest `followingReach` of any car added: none looks further ahead
   * → a car further back than that can't see one entering.
   */
  private longestReach: Meters = 0;

  /** `laneGraph`: the one every car's path is built from. */
  constructor(private readonly laneGraph: LaneGraph) {}

  /** A car put on the network: into every queue its body covers. */
  add(car: Vehicle): void {
    this.longestReach = Math.max(this.longestReach, followingReach(car.type));
    if (car.path.parts.length === 0) {
      return;
    }
    for (let part = car.rearPartIndex; part <= car.frontPartIndex; part++) {
      this.join(car, part);
    }
  }

  /**
   * A car just moved on (`Vehicle.move`): into the queues its front bumper
   * has entered, out of those its rear bumper has left. A part passed whole
   * in one step is both.
   */
  moved(car: Vehicle): void {
    for (
      let part = car.frontPartIndexBefore + 1;
      part <= car.frontPartIndex;
      part++
    ) {
      this.join(car, part);
    }
    for (let part = car.rearPartIndexBefore; part < car.rearPartIndex; part++) {
      this.leave(car, part);
    }
  }

  /** A car taken off the network: out of every queue it is in. */
  remove(car: Vehicle): void {
    if (car.path.parts.length === 0) {
      return;
    }
    for (let part = car.rearPartIndex; part <= car.frontPartIndex; part++) {
      this.leave(car, part);
    }
  }

  /** The lanes and connections with a car on them, in no particular order. */
  occupied(): Iterable<Lane | Connection> {
    return this.queues.keys();
  }

  /**
   * The cars on a lane or connection, front first, those with only a part of
   * their body on it included; empty with none.
   */
  carsOn(laneOrConnection: Lane | Connection): readonly QueueEntry[] {
    return this.queues.get(laneOrConnection) ?? [];
  }

  /**
   * The gap from a car's front bumper to the rear bumper of the car ahead on
   * its path; negative where the two overlap, `Infinity` with none in reach.
   *
   * The car ahead: the next one ahead in the queue the car's front bumper is
   * on, else the last in each next queue along its path, as far as
   * `followingReach`. Both bumpers are measured on the part it was found on.
   *
   * Throws for a car on a path with parts but in no queue: one never added.
   */
  gapAhead(car: Vehicle): Meters {
    const { parts } = car.path;
    if (parts.length === 0) {
      return Infinity;
    }
    const queue = this.queues.get(parts[car.frontPartIndex].laneOrConnection);
    const place = queue?.findIndex((entry) => entry.car === car) ?? -1;
    if (queue === undefined || place < 0) {
      throw new Error("A car in no queue");
    }
    return this.gapFrom(car, queue, place);
  }

  /**
   * Whether a car not yet added has room to enter where it stands
   * (`docs/traffic.md`, Spawning):
   *
   * - ahead: a gap of at least `s0` (`gapAhead`, as if it were added)
   * - behind: every car that could run into it can still stop `s0` short of
   *   it at `b`, from its own speed (`stoppingGap`)
   *
   * The cars that could run into it: on the part its rear bumper is on,
   * behind its front bumper; then on every lane and connection leading
   * there, and on those leading into them, back as far as `longestReach`.
   * Only those whose path runs onto that part.
   */
  hasRoomFor(car: Vehicle): boolean {
    const { parts } = car.path;
    if (parts.length === 0) {
      return true;
    }
    const front = car.frontPartIndex;
    const queue = this.queues.get(parts[front].laneOrConnection) ?? [];
    const place = placeFor(queue, frontOn(car, front));
    if (this.gapFrom(car, queue, place) < MINIMUM_GAP) {
      return false;
    }

    const rearPart = car.rearPartIndex;
    const target = parts[rearPart].laneOrConnection;
    const rear = rearOn(car, rearPart);
    const frontThere = frontOn(car, rearPart);
    for (const entry of this.queues.get(target) ?? []) {
      if (
        frontOn(entry.car, entry.part) < frontThere &&
        !canStop(entry.car, entry.part, rear)
      ) {
        return false;
      }
    }
    return this.clearLeadingInto(target, target, rear, rear);
  }

  /**
   * The gap from `car`'s front bumper to the car ahead (`gapAhead`), `car`
   * being at `place` in `queue`, the queue of its front bumper's part.
   */
  private gapFrom(
    car: Vehicle,
    queue: readonly QueueEntry[],
    place: number,
  ): Meters {
    const { parts } = car.path;
    const front = car.frontPartIndex;
    if (place > 0) {
      return gap(car, front, queue[place - 1]);
    }

    const reach = car.frontAlongPath + followingReach(car.type);
    for (
      let part = front + 1;
      part < parts.length && parts[part].start <= reach;
      part++
    ) {
      const next = this.queues.get(parts[part].laneOrConnection);
      if (next !== undefined) {
        return gap(car, part, next[next.length - 1]);
      }
    }
    return Infinity;
  }

  /**
   * Whether every car on what leads into `into`, and into that in turn, can
   * stop short of `rear`, a place on `target` (`canStop`). `toRear`: from
   * `into`'s entry to `rear`, the least any of them is behind it → looked no
   * further back once it passes `longestReach`.
   */
  private clearLeadingInto(
    into: Lane | Connection,
    target: Lane | Connection,
    rear: Meters,
    toRear: Meters,
  ): boolean {
    if (toRear >= this.longestReach) {
      return true;
    }
    for (const before of this.leadingInto(into)) {
      for (const { car } of this.queues.get(before) ?? []) {
        const part = indexOfPart(car, target);
        if (part >= 0 && !canStop(car, part, rear)) {
          return false;
        }
      }
      const further = toRear + lengthOf(before);
      if (!this.clearLeadingInto(before, target, rear, further)) {
        return false;
      }
    }
    return true;
  }

  /** The lanes or connections ending where `laneOrConnection` starts. */
  private leadingInto(
    laneOrConnection: Lane | Connection,
  ): readonly (Lane | Connection)[] {
    return "incoming" in laneOrConnection
      ? [laneOrConnection.incoming]
      : this.laneGraph.connectionsEntering(laneOrConnection.id);
  }

  /**
   * `car` into the queue of its path's part `part`, by where its front
   * bumper is. Usually at the back; two cars entering in one step, or a car
   * put on the network mid-lane, go in further up.
   */
  private join(car: Vehicle, part: number): void {
    const key = car.path.parts[part].laneOrConnection;
    let queue = this.queues.get(key);
    if (queue === undefined) {
      queue = [];
      this.queues.set(key, queue);
    }
    queue.splice(placeFor(queue, frontOn(car, part)), 0, { car, part });
  }

  /**
   * `car` out of the queue of its path's part `part`. Usually its front; a
   * car arriving at its goal leaves from where it is.
   */
  private leave(car: Vehicle, part: number): void {
    const key = car.path.parts[part].laneOrConnection;
    const queue = this.queues.get(key);
    if (queue === undefined) {
      return;
    }
    const place = queue.findIndex((entry) => entry.car === car);
    if (place >= 0) {
      queue.splice(place, 1);
    }
    if (queue.length === 0) {
      this.queues.delete(key);
    }
  }
}

/**
 * Where in `queue` a car with its front bumper at `front` goes: behind every
 * car whose front bumper is as far or further. Searched from the back, where
 * a car entering usually goes.
 */
function placeFor(queue: readonly QueueEntry[], front: Meters): number {
  let place = queue.length;
  while (
    place > 0 &&
    frontOn(queue[place - 1].car, queue[place - 1].part) < front
  ) {
    place--;
  }
  return place;
}

/**
 * The gap from `car`'s front bumper to `ahead`'s rear bumper, both on one
 * lane or connection: `car`'s part `part`, `ahead`'s part `ahead.part`.
 */
function gap(car: Vehicle, part: number, ahead: QueueEntry): Meters {
  return rearOn(ahead.car, ahead.part) - frontOn(car, part);
}

/**
 * Whether `car` can stop `s0` short of `rear`, a place on its path's part
 * `part`, braking at `b` from the speed it has now (`stoppingGap`).
 */
function canStop(car: Vehicle, part: number, rear: Meters): boolean {
  return rear - frontOn(car, part) >= stoppingGap(car.speed, car.type);
}

/**
 * Which of `car`'s path's parts runs along `laneOrConnection`, the first
 * ahead of its front bumper; −1 if its path doesn't run onto it again.
 *
 * Not one its body is on: that is the part it is on now, not the one it
 * drives onto — they differ when the walk back has come round a loop.
 */
function indexOfPart(
  car: Vehicle,
  laneOrConnection: Lane | Connection,
): number {
  const { parts } = car.path;
  for (let part = car.frontPartIndex + 1; part < parts.length; part++) {
    if (parts[part].laneOrConnection === laneOrConnection) {
      return part;
    }
  }
  return -1;
}

/** A lane's or a connection's length, entry to exit. */
function lengthOf(laneOrConnection: Lane | Connection): Meters {
  const lines =
    "incoming" in laneOrConnection
      ? laneOrConnection.centerline.pieces
      : [laneOrConnection.centerline];
  let length = 0;
  for (const { from, to, geometry } of lines) {
    length += lineLength(from, to, geometry);
  }
  return length;
}

/**
 * Where a car's front bumper is on its path's part `part`, in meters from the
 * part's start: its distance along the path, less the part's start along it,
 * plus where along the part the path joins it.
 */
function frontOn(car: Vehicle, part: number): Meters {
  const { start, offset } = car.path.parts[part];
  return car.frontAlongPath - start + offset;
}

/** As `frontOn`, for the rear bumper; negative before the part's start. */
function rearOn(car: Vehicle, part: number): Meters {
  const { start, offset } = car.path.parts[part];
  return car.rearAlongPath - start + offset;
}
