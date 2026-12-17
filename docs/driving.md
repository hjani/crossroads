# Driving

## Scope

- How a car drives along its path (`docs/traffic.md`, Path): it starts from
  rest, slows for curves in time, and stops at its goal; its body turns as a
  car's does, the rear cutting inside a curve.
- Where the car goes is its path's: the front axle never leaves it.
- Out of scope for now: other cars (following, gaps), junction rules.

## Parameters

- The same for every car:
  - `v0` = cruising speed.
  - `a` = acceleration while speeding up.
  - `b` = deceleration while braking.
  - `a_lat` = lateral acceleration kept, in a curve.
  - `L` = wheelbase, front axle to rear axle.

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

## Moving

- A new car starts at rest: `v = 0`.
- Each step, the speed first, then the distance, then the rear axle:
  - `v = min(v + a·Δt, allowed)`, `allowed` read where the car is at the
    start of the step.
  - `s += v·Δt`, carried into the next lines (`docs/traffic.md`, Moving).
  - the rear axle dragged after the front (Turning).
- The lowest of several speeds: speeding up, and the profile.
  - A later limit (the car ahead) is one more term in the `min`.
- Read at the start of the step → a falling limit can be passed by at most
  `b·Δt` (in the range of 0.05 m/s typically).
- The car does reach its goal: its speed falls toward 0 there, but it never
  stalls short of it.
  - `d` meters left → speed `√(2b·d)` → one step covers `Δt·√(2b·d)`.
  - That is more than `d` once `d < 2b·Δt²` (a few mm) → the last step
    reaches the goal.

## Turning

![A car driving a half circle of radius R = 10 around a center O, seen at five places. The front axle stays on the path; the rear axle, L = 6 behind, cuts inside onto a dashed circle of radius √(R² − L²) = 8, and comes back onto the path on the straight after. On the half circle, the triangle O, rear, front, with a right angle at the rear](images/turning.svg)

- Bicycle model: a car is two axles `L` apart, each pair of wheels as one.
- Front axle: on the path, at the car's progress → the path steers it.
- Rear axle: kept, dragged behind the front.
  - Its wheels don't steer and don't slip sideways → it moves only along
    the body.
- Each step, after the front has moved to `F'`, the rear from `B` to:
  - `B' = F' − L·(F' − B)/|F' − B|`
  - pulled straight toward `F'` until `L` behind it again → along the body
    as it is at the end of the step.
  - A step is short against `L` (under 0.25 m against 2.7 m) → centimeters
    off the exact curve (a tractrix).
- Heading: from the rear axle to the front.
- In a curve the rear cuts inside: on an arc of radius `R`, it settles on a
  circle of radius `√(R² − L²)`.
  - The body is tangent to the rear's circle → a right triangle: center,
    rear, front; `R` the hypotenuse, `L` the body.
- Starts with the rear `L` behind the front, along the path's heading at
  its start.
  - May stand off the path (behind a lane's start, inside a junction):
    drawn only, nothing checks it.
- Speed is the front axle's: the profile is along the path.
  - The rear runs a tighter circle, slower → less sideways acceleration
    than the front's `a_lat`.

## Relationship to other modules

- In `src/core/traffic/`, beside the path: reads only its lines.
- The vehicle keeps its profile, its speed and its rear axle
  (`docs/traffic.md`, Vehicle).
