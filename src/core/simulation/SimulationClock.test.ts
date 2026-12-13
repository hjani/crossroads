import { describe, expect, it } from "vitest";
import {
  MAX_STEPS_PER_FRAME,
  SimulationClock,
  STEP_SECONDS,
} from "./SimulationClock";

// Fed in fractions well clear of whole steps: 1/60 isn't exact in binary, so
// time adding up to exactly a step may come out a hair either side of it.
const dt = STEP_SECONDS;

/** A clock stepping one component, and the `dt` of every step it took. */
function recordingClock(): { clock: SimulationClock; steps: number[] } {
  const clock = new SimulationClock();
  const steps: number[] = [];
  clock.register({ step: (seconds) => steps.push(seconds) });
  return { clock, steps };
}

describe("SimulationClock", () => {
  it("steps once per whole step of time, each by STEP_SECONDS", () => {
    const { clock, steps } = recordingClock();

    clock.advance(2.4 * dt);

    expect(steps).toEqual([STEP_SECONDS, STEP_SECONDS]);
  });

  it("carries time too short for a step over to the next call", () => {
    const { clock, steps } = recordingClock();

    clock.advance(0.6 * dt);
    expect(steps).toHaveLength(0);
    clock.advance(0.6 * dt);
    expect(steps).toHaveLength(1);
  });

  it("steps components in the order they were registered", () => {
    const clock = new SimulationClock();
    const order: string[] = [];
    clock.register({ step: () => order.push("first") });
    clock.register({ step: () => order.push("second") });

    clock.advance(2.4 * dt);

    expect(order).toEqual(["first", "second", "first", "second"]);
  });

  it("runs at most MAX_STEPS_PER_FRAME steps, dropping the time beyond", () => {
    const { clock, steps } = recordingClock();

    clock.advance(20 * dt);
    expect(steps).toHaveLength(MAX_STEPS_PER_FRAME);
    clock.advance(0.6 * dt);
    expect(steps).toHaveLength(MAX_STEPS_PER_FRAME);
  });
});
