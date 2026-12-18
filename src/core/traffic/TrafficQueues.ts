import type { Connection } from "../lanes/connection";
import type { Lane } from "../lanes/lane";
import type { Meters } from "../units";
import { followingReach } from "./driving";
import type { Vehicle } from "./vehicle";

/** A car in one queue, and which of its path's parts the queue is for. */
interface QueueEntry {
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

  /** A car put on the network: into every queue its body covers. */
  add(car: Vehicle): void {
    if (car.path.parts.length === 0) {
      return;
    }
    for (let part = car.rearPartIndex; part <= car.frontPartIndex; part++) {
      this.join(car, part);
    }
  }

  /**
   * A car moved on, its bumpers on parts `rearBefore` and `frontBefore`
   * before: into the queues its front bumper has entered, out of those its
   * rear bumper has left. A part passed whole in one step is both.
   */
  moved(car: Vehicle, rearBefore: number, frontBefore: number): void {
    for (let part = frontBefore + 1; part <= car.frontPartIndex; part++) {
      this.join(car, part);
    }
    for (let part = rearBefore; part < car.rearPartIndex; part++) {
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
    const front = car.frontPartIndex;
    const queue = this.queues.get(parts[front].laneOrConnection);
    const place = queue?.findIndex((entry) => entry.car === car) ?? -1;
    if (queue === undefined || place < 0) {
      throw new Error("A car in no queue");
    }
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
    const front = frontOn(car, part);
    let place = queue.length;
    while (
      place > 0 &&
      frontOn(queue[place - 1].car, queue[place - 1].part) < front
    ) {
      place--;
    }
    queue.splice(place, 0, { car, part });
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
 * The gap from `car`'s front bumper to `ahead`'s rear bumper, both on one
 * lane or connection: `car`'s part `part`, `ahead`'s part `ahead.part`.
 */
function gap(car: Vehicle, part: number, ahead: QueueEntry): Meters {
  return rearOn(ahead.car, ahead.part) - frontOn(car, part);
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
