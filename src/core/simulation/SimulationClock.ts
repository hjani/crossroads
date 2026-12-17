import type { Seconds } from "../units";

/** Anything the clock steps. See `docs/simulation.md`, Components. */
export interface SimulationComponent {
  /** Moves on by `dt` seconds of simulated time. */
  step(dt: Seconds): void;
}

/** Simulated time per step: `Δt`. */
export const STEP_SECONDS: Seconds = 1 / 60;

/** The most steps one call runs; time beyond them is dropped. */
export const MAX_STEPS_PER_FRAME = 5;

/**
 * Moves the world forward in fixed steps of `STEP_SECONDS`, fed real time
 * once per frame. Never reads a clock itself. See `docs/simulation.md`.
 */
export class SimulationClock {
  private readonly components: SimulationComponent[] = [];
  /** Real time fed in and not stepped yet: under one step, between calls. */
  private carried: Seconds = 0;

  /** Steps `component` from now on, after those registered before it. */
  register(component: SimulationComponent): void {
    this.components.push(component);
  }

  /**
   * Feeds `realSeconds` of real time: a step per whole `STEP_SECONDS` of it
   * and what was carried, every component in each, the rest carried to the
   * next call. At most `MAX_STEPS_PER_FRAME` steps: time beyond is dropped.
   */
  advance(realSeconds: Seconds): void {
    this.carried += realSeconds;
    for (let steps = 0; this.carried >= STEP_SECONDS; steps++) {
      if (steps === MAX_STEPS_PER_FRAME) {
        this.carried = 0;
        return;
      }
      for (const component of this.components) {
        component.step(STEP_SECONDS);
      }
      this.carried -= STEP_SECONDS;
    }
  }
}
