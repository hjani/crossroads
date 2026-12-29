# Vehicle

## Scope

- Describes what a car is: its type, what it stores, and where its body is on
  its path.
- Described elsewhere:
  - how fast it drives: `docs/driving.md`
  - where it drives, and the other cars around it: `docs/traffic.md`.

## Vehicle type

- All cars of the same kind share one type. There is only one type now, and its
  size comes from the model it is drawn with (`docs/traffic.md`, Drawing).
- The body:
  - `L`: the wheelbase, from the front axle to the rear axle
  - `o_f`: the front overhang, from the front axle to the front bumper
  - `o_r`: the rear overhang, from the rear axle to the rear bumper
  - the length, bumper to bumper: `o_r + L + o_f`. It is stored too, for code
    that needs only the whole length.
  - the width.
- The type has no height, because core only knows the ground plane. The model
  has one.
- How it drives (`docs/driving.md`):
  - `v0`: the cruising speed
  - `a`: the acceleration
  - `b`: the normal braking deceleration
  - `b_max`: the hardest braking, for what the car couldn't plan for
    (`docs/driving.md`, Emergency)
  - `a_lat`: the highest sideways acceleration in a curve.

## Vehicle

- A vehicle stores:
  - its type
  - its path, and its progress along it (`docs/traffic.md`, Path)
  - its speed, and its speed profile (`docs/driving.md`)
  - where its rear axle is.
- It is valid only for the network version of its path.
- The front axle isn't stored. It is the point on the path that the progress
  gives, so it can never leave the path.
- The rear axle has to be stored, because its place depends on how the car got
  there (Turning).
- A path without lines can't have a vehicle, because there is nowhere to put
  it.

### Its body along the path

- With the front axle at distance `p` from the start of the path:

      front bumper = p + o_f
      rear bumper  = p − L − o_r

  - In a curve the rear of the car cuts inside the path, so the rear bumper is
    not exactly there. It is close enough for the queues (`docs/traffic.md`,
    Queues).
- The body covers every part of the path from the one with the rear bumper to
  the one with the front bumper.
  - The rear of a new car can be behind the start of the path. It then counts
    as on the first part.

## Turning

![A car driving a half circle of radius R = 10 around a center O, seen at five places. The front axle stays on the path; the rear axle, L = 6 behind, cuts inside onto a dashed circle of radius √(R² − L²) = 8, and comes back onto the path on the straight after. On the half circle, the triangle O, rear, front, with a right angle at the rear. Beside it, a close-up of that car: its front wheels turned along the path, the angle δ between the body and the path's direction at the front axle, and the same δ at O](images/turning.svg)

- A car turns like a bicycle: it has two axles, `L` apart, and each pair of
  wheels counts as one wheel. This is known as the bicycle model.
- The front axle is always on the path, so the path steers the car.
- The rear axle is pulled along behind the front one. Its wheels don't steer
  and don't slip sideways, so it can only move in the direction of the body.
- The heading of the car is the direction from the rear axle to the front axle.

### In each step

- The front axle moves first, to `F'`. The rear axle then moves from `B` to
  `B'`, straight toward `F'`, until it is `L` behind it again:

      B' = F' − L·(F' − B)/|F' − B|

- This is not exact, because the body also turns during the step. The exact
  curve is called a tractrix. The error is only centimeters, because a step
  (under 0.25 m) is short compared to `L` (about 1.85 m).

### In a curve

- The rear axle cuts inside the curve. On an arc of radius `R`, it settles on a
  smaller circle with the same center:

      r = √(R² − L²)

  - The body is tangent to that circle, so the center, the rear axle and the
    front axle form a right triangle. `R` is its hypotenuse, and `L` is one of
    its other sides.
- The speed of a car is the speed of its front axle, because the speed profile
  is for the path (`docs/driving.md`, Speed profile).
  - The rear axle moves more slowly on its smaller circle, so its sideways
    acceleration is lower than that of the front, and stays under `a_lat`.

### At the start

- A new car has its rear axle `L` behind the front one, in the direction the
  path has at its start.
- The rear can be off the path there, for example behind the start of the lane,
  inside a junction. That only affects how the car is drawn, and nothing checks
  it.

## Steering

- `δ` is the angle of the front wheels: from the heading of the car to the
  direction of the path at the front axle. It is positive to the right.
  - The wheels point along the path, because the front axle moves along it.
- Once the car has settled on an arc of radius `R` (the right panel of the
  picture in Turning):

      sin δ = L/R

- The front wheels never jump to a new angle, because the direction of a path
  never jumps (`docs/lanes.md`). `δ` grows smoothly as the front axle enters a
  curve.
- Both front wheels turn by the same `δ`. On a real car the inner wheel turns
  more (Ackermann steering), but that is left out.
- `δ` is only used for drawing. Nothing in core reads it.

## Relationship to other modules

- The vehicle is in `src/core/traffic/`, next to the path, and reads the path's
  lines.
- It gets its speed from driving (`docs/driving.md`), and its gap from the
  queues (`docs/traffic.md`, Queues).
- `src/render/` draws it (`docs/traffic.md`, Drawing).
