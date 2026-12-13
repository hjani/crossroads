# Simulation

## Scope

- Moves the world forward in time: one clock, stepping whatever registers
  with it.
- Knows nothing of what it steps: traffic is one component, any later one
  registers the same way.
- Out of scope: what a component does in a step, drawing, pausing, saving or
  replaying a run.

## Steps

- Fixed: every step is `Δt = 1/60 s` of simulated time.
  - → the same inputs give the same run, whatever the frame rate →
    deterministic, testable with exact answers.
- Real time is fed in once per frame; cutting it into steps is the clock's
  job.
  - Time too short for a whole step is carried over to the next frame.
  - → over many frames, simulated time keeps up with real time; within one
    frame it lags by less than a step.
- At most 5 steps per frame; time beyond that is dropped.
  - → a slow frame slows the simulation down, instead of making the next
    frame slower still.
  - The jump after the tab was hidden is already cut by the frame timer.

## Components

- Anything with `step(Δt)`, `Δt` in seconds.
- Registered once, for the clock's lifetime.
- Each step runs every component, in the order they were registered.
  - → a component can rely on those registered before it having stepped.

## Drawing

- Views read component state every frame, after the steps; the clock tells
  them nothing.
  - As every view reads the network (`docs/rendering.md`).
- Drawn as of the latest step → up to one step behind real time; no
  smoothing between steps.

## Relationship to other modules

- In `src/core/simulation/`, apart from the other core layers: imports none
  of them, none imports it.
- Never reads a clock itself: real time is passed in → tests feed it by hand.
- Fed from `main.ts`'s render loop.
