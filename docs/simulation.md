# Simulation

## Scope

- Moving the world forward in time: one clock that steps everything that is
  registered with it.
- The clock doesn't know what it steps. Traffic is one example, and anything
  added later is registered in the same way.
- Not covered here: what a component does in a step, drawing, pausing, and
  saving or replaying a run.

## Words used here

- **Step**: one small move forward in time. Every step is equally long.
- **Component**: anything that the clock steps.
- **Simulated time**: the time that has passed in the world, which is the number
  of steps times the length of a step.

## Steps

- Every step has the same length:

      Δt = 1/60 s

  - If a step were as long as a frame, the result would depend on the frame
    rate. With fixed steps, the same inputs always give the same run, so tests
    can expect exact results.
- In every frame, the clock is given the real time that has passed since the
  last one, and runs as many whole steps as fit in it.
  - Time that is too short for a whole step is carried over to the next frame.
  - So simulated time keeps up with real time over many frames, and is never
    behind by a whole step after a frame.
- At most 5 steps run in one frame, which is `5·Δt = 1/12 s`. If there is time
  left for more steps, it is dropped.
  - So when frames are slow, the simulation slows down. Otherwise a slow frame
    would need more steps in the next one, which would make that one even
    slower.
- When the browser tab was hidden, the clock doesn't get the long time that has
  passed, because the frame timer already leaves it out.

## Components

- A component has one function, `step(Δt)`, where `Δt` is in seconds.
- It is registered once, and stays registered as long as the clock exists.
- Every step runs all components, in the order in which they were registered.
  - So a component can rely on the ones registered before it having already made
    the same step.

## Drawing

- The views read the state of the components in every frame, after the steps. The
  clock doesn't notify them.
  - Views read the road network in the same way (`docs/rendering.md`).
- The world is drawn as it is after the latest step, with no smoothing between
  steps. So the picture can be up to one step behind real time.

## Relationship to other modules

- The clock is in `src/core/simulation/`, apart from the other core layers. It
  imports none of them, and none of them imports it.
- It never reads the time itself. The time is passed in, so a test can give it
  any time it needs.
- The render loop in `main.ts` passes the time in.
