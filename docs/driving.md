# Driving

## Scope

- How fast a car drives along its path (`docs/traffic.md`, Path): it starts
  from rest, slows for curves in time, keeps its distance behind the car
  ahead, and stops at its goal.
- Where the car goes is its path's; how its body turns:
  `docs/vehicle.md`, Turning.
- When it may drive into a junction: `docs/junction-control.md`.

## Parameters

- From the car's type (`docs/vehicle.md`): `v0`, `a`, `b`, `b_max`,
  `a_lat`.
- The same for every car: `s0` = the gap left to the car ahead, stopped.
  - The gap lies between two cars → no one car's type owns it.

## Speed limit

- One per path line: every line is a straight or an arc → one radius each.
- Arc of radius `R`: `lim = min(v0, √(a_lat·R))`.
  - In a curve the sideways acceleration is `v²/R`; kept at or under
    `a_lat`.
- Straight: `lim = v0`.
- The limit jumps where the curvature does (a straight into an arc) → the
  car is already down to the arc's limit at its start.

## Speed profile

- The highest speed allowed at every place along a path, worked out once
  per path.
  - A path never changes → neither does its profile.
- Braking at `b` from `v` down to `x` takes `d` meters: `v² = x² + 2b·d`.
- `x_i`: the highest speed leaving line `i`, from which every limit ahead
  can still be met braking at `b`; `e_i` entering it. Backward, from the
  goal:
  - `x_last = 0`: the car stops at its goal.
  - `e_i = min(lim_i, √(x_i² + 2b·L_i))`, `L_i` the line's length.
  - `x_{i−1} = e_i`: leaving a line is entering the next.
  - → `x_i ≤ lim_{i+1}`: a car leaves a line no faster than the next one
    allows.
- Allowed at `s` on line `i`: `min(e_i, √(x_i² + 2b·(L_i − s)))`.
  - → the entry speed holds along the line until braking for its exit has
    to start.
  - → the same work per step however long the path.
  - → braking starts just in time, and runs at exactly `b`.

## Following

- `g`: the gap, from the car's front bumper to the rear bumper of the car
  ahead, along its path (`docs/traffic.md`, Queues).
  - Along the path, though a rear axle cuts inside curves → off by
    centimeters; `s0` covers it.
- The car ahead taken as if it could stop dead where its rear bumper is now:

      follow = √(2b·max(0, g − s0))

  - The speed profile's braking formula with `x = 0`: braking at `b` from
    `follow` stops exactly `s0` short of it.
- → whatever the car ahead does, the car behind needs no more than `b`: it
  can't stop faster than dead.
  - Not so for a car that wasn't ahead before: one merging in, one spawned
    (Emergency).
- At the limit behind a stopped car: the gap shrinks by `v·Δt` a step →
  `follow` falls by `b·Δt` → braking at exactly `b`.
  - Behind a moving car the gap shrinks only by the difference in speed →
    gentler, `b·(v − v_ahead)/v`.
- Stopped behind the car ahead: `s0` from its bumper.
- At `v0`: `g = s0 + v0²/2b`, about 26 m and 1.9 s at 50 km/h — the gap town
  traffic keeps.
- A car further ahead than `s0 + v0²/2b` can't hold `follow` below `v0` →
  not looked for.
- No car ahead → no limit.
- A red light (`docs/junction-control.md`) works like a car standing at the
  end of the lane: `g` is then the distance to the lane's end.
  - With a car ahead too, the smaller `g` counts.

## Emergency

- A car can appear inside the stopping distance: merging from another lane
  where there are no lights, or spawned (`docs/traffic.md`).
  - → `follow` falls faster than braking at `b` can keep up with.
- The speed falls by at most `b_max·Δt` a step: hard braking, not an instant
  stop.
- Never through the car ahead: a step reaching past its rear bumper ends
  there, at speed 0.
  - A crash, drawn bumper to bumper.
  - → no car passes the one ahead → a queue keeps its order
    (`docs/traffic.md`, Queues).
- Two cars already overlapping (a merge): the one behind holds still until
  the one ahead has moved off.

## Moving

- A new car starts at rest: `v = 0`.
- Each step, the speed first, then the distance, then the rear axle:
  - `v = max(v − b_max·Δt, min(v + a·Δt, allowed, follow))`, `allowed` read
    where the car is, `follow` from the gap, both at the start of the step.
  - `s += v·Δt`, at most to the car ahead (Emergency), carried into the next
    lines (`docs/traffic.md`, Moving).
  - the rear axle dragged after the front (`docs/vehicle.md`, Turning).
- The lowest of several speeds: speeding up, the profile, the car ahead; but
  falling no faster than `b_max`.
- Read at the start of the step → a falling limit can be passed by at most
  `b·Δt` (in the range of 0.05 m/s typically).
- The car does reach its goal: its speed falls toward 0 there, but it never
  stalls short of it.
  - `d` meters left → speed `√(2b·d)` → one step covers `Δt·√(2b·d)`.
  - That is more than `d` once `d < 2b·Δt²` (a few mm) → the last step
    reaches the goal.

## Relationship to other modules

- In `src/core/traffic/`, beside the path: reads its lines, and the gap the
  queues give (`docs/traffic.md`, Queues).
- The vehicle keeps its profile and its speed (`docs/vehicle.md`, Vehicle).
