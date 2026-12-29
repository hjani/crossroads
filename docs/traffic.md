# Traffic

## Scope

- Cars driving the network, each to a destination of its own; removed on
  arrival, replaced by a new one.
- A car keeps its distance behind the car ahead on its path (Queues,
  `docs/driving.md`, Following).
- Cars drive the lane graph (`docs/lanes.md`): lanes along roadways,
  connections across junctions.
- What a car is: `docs/vehicle.md`. How fast it drives: `docs/driving.md`.
- When a car may drive into a junction: `docs/junction-control.md`.
  - Where only two roads meet, there are no lights. If two lanes merge into
    one there, the cars see each other only once both are in that lane.
- Out of scope for now: lane changes.

## Lane route

- The lanes a car drives along its route (`docs/routing.md`): a lane per
  step, and the connection between each two in a row.
  - Picked per car; routing stays on the network.
- `k`: a step of the route. `V_k`: its viable lanes, from which the rest of
  the route can be driven with no lane change. `l_k`: the lane picked for it.
- Backward, from the goal:
  - `V_last`: every lane of the last step's direction → any of them reaches
    the goal.
  - `V_k`: the lanes of step `k` with a connection into `V_{k+1}`.
- Forward, from the start:
  - `l_0`: random from `V_0`.
  - `l_{k+1}`: random among the connections leaving `l_k` that reach
    `V_{k+1}`.
    - Not from `V_{k+1}` alone: two viable lanes need not be connected.
    - `l_k` is in `V_k` → at least one such connection → never stuck.
- No lane changes → a turn far ahead decides the lane from the start.
- Every two roads meeting at a node connect, and a route never U-turns →
  `V_k` is never empty.
  - Empty: routing and lanes disagree → a bug, throws.
- Start and goal: the point at the route's `s` on the centerline, then the
  nearest place on the lane, in meters from the lane's entry.
  - A lane is its centerline moved sideways → the nearest place is the one
    straight across.
  - A point inside a junction, past a lane's end → that end.
- Stamped with its route's network version.

## Path

- What a car drives: lines end to end, in driving order.
  - Each runs the way the car drives it, `from → to`.
  - Each starts where the one before ends.
  - Each is a straight or an arc: a biarc lane is split at its join.
  - Each knows where it starts, in meters along the path.
- Its parts: the lanes and connections it runs along, in driving order
  (Queues).
  - Each knows where it starts along the path, and its offset: how far into
    the lane or connection the path joins it — the start on the first lane,
    else 0.
  - A part is one or more lines.
  - Driving reads only the lines → how a path is built can change without
    changing how it is driven.
- How far along it (`PathProgress`): a line's index, and `s`, meters along
  that line from its `from`.
  - Only grows as the car drives.
  - The line's start plus `s`: the distance from the path's start.
- Built from a lane route, in driving order:
  - its lanes' centerlines, and between each two the connection's pieces
  - the first lane cut to start at the start, the last to end at the goal
    - one lane → one line, between them
- A line with about zero length is left out: it has no heading.
  - → a zero-length connection adds nothing, not even a part.
  - → a start at a lane's exit heads along the first line that has length.
  - → start and goal at one place → a path of no lines.
- A connection leaves and arrives in its lanes' heading → the heading never
  jumps where two lines meet.
- Stamped with its lane route's network version: its shapes are valid only
  for that one.

## Moving

- Each step: the speed first (`docs/driving.md`), then `s += v·Δt`, at most
  to the car ahead or to a red light, then the rear axle.
- Past its line's end → the rest carried into the next line, as many lines
  as it takes.
  - → a line shorter than one step is passed whole.
- Stops at the last line's end: arrived, removed.

## Queues

- One per lane and per connection: the cars on it, in driving order.
- A car is on every part its body covers (`docs/vehicle.md`, Vehicle) →
  crossing a border, on two.
  - A split: the car ahead turns off onto another connection than mine, its
    tail still in our lane → still ahead of me there.
- First in, first out:
  - joins at the back when its front bumper enters
  - leaves at the front when its rear bumper leaves
  - → no car passes the one ahead (`docs/driving.md`, Emergency) → never
    sorted.
  - Two cars entering in one step: each placed by where it is.
  - A car spawned or arriving: placed or removed wherever it is.
- Changed only when a bumper crosses a border, not every step.
- Positions compared on the lane or connection itself: meters from its
  entry.
  - Each car's: its distance along its own path, less the part's start,
    plus its offset.
  - Negative: a rear not come in yet.
- The car ahead (`docs/driving.md`, Following):
  - the next one ahead in the queue its front bumper is on
  - else the last in each next queue along its path, as far as
    `s0 + v0²/2b` reaches
  - else none.
- The gap: from its front bumper to that car's rear bumper, compared on the
  part it was found on.
- Each step: the lights first (`docs/junction-control.md`), then every car's
  gap, as the cars are at the start of the step; then every car moves.
  - → the result doesn't depend on the order the cars are kept in.
  - Cars only move forward → a gap only grows during the step.

## Spawning

- Keeps `N` cars, on the network or waiting to enter it: below that, a new
  one each step until there are `N` again.
  - Waiting cars count → never more than `N`, however long they wait.
- A new car: a random start and a random goal, the route between them, and
  its lane route.
  - A random place: a section chosen in proportion to its length, then `s`
    uniform along it → spread evenly per meter of road.
  - No route (parts that don't connect) → no car; tried again next step.
  - Start and goal at one place → a path of no lines → no car, the same way.
- Starts with its whole body on its lane, never in a junction: a start too
  close to an end of the lane is moved away from it.
  - Its rear bumper: no further back than the lane's entry.
  - Its front bumper: `s0` before the lane's exit, where a car stops for a
    red light.
  - The lane too short for that, or the goal no longer ahead → no car, the
    same way.
- Enters only where there is room:
  - ahead: a gap of at least `s0`; it starts at rest.
  - behind: every car that could run into it can still stop at `b`:
    `g ≥ s0 + v²/2b`, with that car's own `v` and `b`.
    - Looked for back along the lane, then the connections into it and
      their lanes, as far as `s0 + v0²/2b` reaches.
    - Only cars whose path leads into the lane.
  - → a new car never makes the one behind brake harder than `b`.
- No room → it waits at its start, tried again every step, oldest first.
  - Not drawn: there is no place off the road to draw it.
- Random numbers from a generator of its own, seeded by a number passed in:
  the places and the lanes.
  - → the same seed, the same cars → tests get exact answers.
  - Not `Math.random`: it can't be seeded.
- Empty network → no cars.

## Edits

- A route is valid only for its network version.
- The network changed → every car removed, driving or waiting; spawning
  fills back up.
  - → no car on a section that is gone or has changed shape.
  - Removed at the start of the next step, before the lights change: the
    lights only know the lanes of the new network.
  - Carrying a car's place over onto the new network would need a mapping
    between the two: not needed for cars that are only a display.

## Drawing

- A car model (`public/models/`) per car, on the ground, along its heading.
  - Placed by its axles: the model's wheels on the car's.
  - Model is scaled with a constant factor to the actual size.
- The model's own material, lit by the scene's lights (`docs/lighting.md`).
- Front wheels turned by `δ` about their pivot (`docs/vehicle.md`,
  Steering).
- One instanced mesh for the body, rear wheels included, and one per front
  wheel: all cars in three draw calls, refilled every frame.
- Loaded before the app starts → never drawn half-loaded.

## Relationship to other modules

- In `src/core/traffic/`, after `routing/`: reads the network and the lane
  graph, and finds routes, through their public API.
- Two simulation components (`docs/simulation.md`), in this order:
  - traffic: the lights, the cars and their queues, moving, removing those
    arrived or out of date
  - spawning: filling back up to `N`, letting waiting cars in
- `src/render/` draws the cars.
