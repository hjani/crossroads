# Driving

## Scope

- Decides how fast a car drives along its path (`docs/traffic.md`, Path). The
  car starts from rest, slows down in time for curves, keeps its distance from
  the car ahead, and stops at its goal.
- Described elsewhere:
  - where the car goes: `docs/traffic.md`
  - how its body turns: `docs/vehicle.md`, Turning
  - when it may drive into a junction: `docs/junction-control.md`.

## Parameters

- These come from the type of the car (`docs/vehicle.md`, Vehicle type):
  - `v0`: the cruising speed
  - `a`: the acceleration
  - `b`: the normal braking deceleration
  - `b_max`: the hardest braking, for emergencies
  - `a_lat`: the highest sideways acceleration in a curve.
- `s0` is the gap a car leaves to a stopped car ahead. It is the same for every
  car, because the gap is between two cars and belongs to neither type.

## Speed limit

- Every line of a path has one speed limit, because a line is a straight or an
  arc, so its radius is the same everywhere.
- On a straight:

      lim = v0

- On an arc of radius `R`, the sideways acceleration is `v²/R`, and it must not
  be more than `a_lat`:

      lim = min(v0, √(a_lat·R))

- Where a straight meets an arc, the limit drops at once. The car must have
  slowed down to the arc's limit by the time it gets there. The speed profile
  takes care of that.

## Speed profile

- The speed profile gives the highest speed allowed at every place along a
  path. It is worked out only once, because a path never changes.
- It is built on one formula. A car that brakes at `b` from speed `v` to speed
  `x` over `d` meters:

      v² = x² + 2b·d

### Working it out

- For line `i`, with speed limit `lim_i` and length `L_i`:
  - `e_i`: the highest speed at which a car may enter the line
  - `x_i`: the highest speed at which it may leave the line, and still meet
    every limit ahead by braking at `b`.
- They are worked out backward from the goal, where the car stops:

      x_last  = 0
      e_i     = min(lim_i, √(x_i² + 2b·L_i))
      x_{i−1} = e_i

- The last formula holds because leaving a line is the same moment as entering
  the next one. So a car never leaves a line faster than the next one allows.

### Reading it

- The speed allowed at `s` meters along line `i`:

      allowed = min(e_i, √(x_i² + 2b·(L_i − s)))

- So the car can keep its entry speed until it has to brake for the end of the
  line. It starts to brake just in time, and brakes at exactly `b`.
- Only the line the car is on has to be read, because `x_i` already includes
  every limit ahead. So a long path costs no more per step than a short one.

## Following

- `g` is the gap: the distance along the path from the car's front bumper to
  the rear bumper of the car ahead (`docs/traffic.md`, Queues).
  - In a curve the rear of a car cuts inside the path, so the gap is wrong by a
    few centimeters. `s0` is large enough to cover that.
- A car drives as if the car ahead could stop dead at any moment. Its highest
  speed is the one from which it can still stop `s0` behind that car, braking
  at `b`:

      follow = √(2b·max(0, g − s0))

  - This is the braking formula of the speed profile, with `x = 0` and
    `d = g − s0`.
- So whatever the car ahead does, the car behind never has to brake harder than
  `b`, because no car can stop faster than dead.
  - This doesn't hold for a car that suddenly appears ahead (Emergency).
- If there is no car ahead, there is no limit.

### What it looks like

- Behind a stopped car, the car brakes at exactly `b`, and stops with a gap of
  `s0`.
  - The gap shrinks by `v·Δt` in a step, which lowers `follow` by `b·Δt`.
- Behind a moving car, it brakes more gently, because the gap shrinks only by
  the difference between the two speeds:

      deceleration = b·(v − v_ahead)/v

- At cruising speed, the gap is:

      g = s0 + v0²/2b

  - At 50 km/h this is about 26 m, or 1.9 s, which is what cars keep in real
    town traffic.
  - A car further ahead than this can't slow the car down, so it isn't looked
    for.

### Red lights

- A red light (`docs/junction-control.md`) works like a car standing at the end
  of the lane. `g` is then the distance to the end of the lane.
- If there is a car ahead too, the smaller `g` counts.

## Emergency

- Sometimes a car appears so close ahead that braking at `b` isn't enough. It
  can merge from another lane where there are no lights, or it can spawn there
  (`docs/traffic.md`).
- The car then brakes harder, but never harder than `b_max`. So it brakes hard,
  but doesn't stop in an instant.
- If even that isn't enough, the car stops at the rear bumper of the car ahead,
  with speed 0. This is a crash, drawn bumper to bumper.
  - So no car ever passes the one ahead of it, and a queue keeps its order
    (`docs/traffic.md`, Queues).
- After a merge, two cars can already overlap. The one behind then stands still
  until the one ahead has moved away.

## Moving

- A new car starts at rest: `v = 0`.
- In each step, a car does three things in this order:
  1. It sets its speed:

         v = max(v − b_max·Δt, min(v + a·Δt, allowed, follow))

  2. It moves forward by `v·Δt` (`docs/traffic.md`, Moving), but never past the
     car ahead (Emergency).
  3. Its rear axle follows the front one (`docs/vehicle.md`, Turning).
- So the speed is the lowest of three: what the car can speed up to, what the
  profile allows, and what the car ahead allows. The outer `max` keeps it from
  braking harder than `b_max`.
- `allowed` and `follow` are read where the car is at the start of the step. So
  when a limit is falling, the car can be too fast by at most `b·Δt`, which is
  less than 0.1 m/s.

### Reaching the goal

- The speed falls toward 0 at the goal, but the car doesn't get stuck just
  before it:
  - With `d` meters left, the allowed speed is `√(2b·d)`, so one step covers
    `Δt·√(2b·d)`.
  - One step is enough to reach the goal when that is at least `d`:

        d ≤ 2b·Δt²

  - That is a few millimeters.

## Relationship to other modules

- Driving is in `src/core/traffic/`, next to the path. It reads the path's
  lines, and the gap that the queues give it (`docs/traffic.md`, Queues).
- The vehicle stores its own speed profile and speed (`docs/vehicle.md`,
  Vehicle).
