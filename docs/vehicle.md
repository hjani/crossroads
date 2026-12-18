# Vehicle

## Scope

- What a car is: its type, what it keeps, and where its body is on its
  path.
- How fast it drives: `docs/driving.md`. Where it drives, among which other
  cars: `docs/traffic.md`.

## Vehicle type

- Shared by every car of its kind; one for now, a compact car.
- Body:
  - `L` = wheelbase, front axle to rear axle.
  - Length and width, centered between the axles.
    - → `o = (length − L)/2` overhang at each end, axle to bumper.
  - No height: core is the ground plane; the view picks one.
- Driving (`docs/driving.md`):
  - `v0` = cruising speed.
  - `a` = acceleration while speeding up.
  - `b` = deceleration while braking, planned.
  - `b_max` = the most deceleration, for what could not be planned for
    (`docs/driving.md`, Emergency).
  - `a_lat` = lateral acceleration kept, in a curve.

## Vehicle

- Keeps: its type, its path (`docs/traffic.md`, Path), its progress along
  it, its speed, its speed profile, and its rear axle.
  - Its network version is its path's.
- Speed: from rest, changing as it drives (`docs/driving.md`).
- Front axle: not kept, worked out from the progress as the point on its
  line there → it can never leave the path.
- Rear axle and heading: as the car turns (Turning).
- Its body along the path: from `o` ahead of the front axle to `L + o`
  behind it.
  - Along the path, though the rear cuts inside curves: close enough to
    queue by (`docs/traffic.md`, Queues).
- The parts its body covers: from the one its rear bumper is on to the one
  its front bumper is on.
  - A rear behind the path's start (a new car): on the first part.
- A path of no lines → no vehicle: nowhere to put it.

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
- Speed is the front axle's: the profile is along the path
  (`docs/driving.md`, Speed profile).
  - The rear runs a tighter circle, slower → less sideways acceleration
    than the front's `a_lat`.

## Relationship to other modules

- In `src/core/traffic/`, beside the path: reads its lines.
- Its speed from driving (`docs/driving.md`), its gap from the queues
  (`docs/traffic.md`, Queues).
- `src/render/` draws it (`docs/traffic.md`, Drawing).
