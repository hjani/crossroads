# Traffic

## Scope

- Cars driving the network, each to a destination of its own; removed on
  arrival, replaced by a new one.
- Every car on its own: no collisions, no following distance, no right of
  way.
- Out of scope for now: lanes, junction rules, speeding up or slowing down.
  - → cars drive along section centerlines; cars driving opposite ways share
    one line.

## Path

- What a car drives: lines end to end, in driving order.
  - Each runs the way the car drives it, `from → to`.
  - Each starts where the one before ends.
  - Knows no sections or nodes, only shapes → how a path is built can change
    without changing how it is driven.
- How far along it (`PathProgress`): a line's index, and `s`, meters along
  that line from its `from`.
  - Only grows as the car drives.
- Built from a route (`docs/routing.md`), a line per step:
  - the step's section centerline, reversed for `−1`
  - the first cut to start at the route's start, the last to end at its goal
    - start and goal on one section → one line, between them
  - → a section location's `s` is already meters along the centerline: no
    conversion.
- A line with about zero length is left out: it has no heading.
  - → a start exactly on a node heads along the first line that has length.
  - → start and goal at one place → a path of no lines.
- Centerlines meet at the node, not always tangent → where two lines meet at
  an angle, the car's heading jumps.
- Stamped with its route's network version: its shapes are valid only for
  that one.

## Vehicle

- Keeps: its path, its progress along it, and its speed.
  - Its network version is its path's.
- Speed: constant, the same for every car.
- Position and heading are not kept: worked out from the progress, as the
  point and the direction along its line there.
  - → they can never disagree with the path.

## Moving

- Each step: `s += v·Δt`.
- Past its line's end → the rest carried into the next line, as many lines
  as it takes.
  - → a line shorter than one step is passed whole.
- Stops at the last line's end: arrived, removed.
- A path of no lines → arrived from the start, nowhere to be drawn.

## Spawning

- Keeps `N` cars on the network: below that, a new one each until there are
  `N` again.
- A new car: a random start and a random goal, and the route between them.
  - A random place: a section chosen in proportion to its length, then `s`
    uniform along it → spread evenly per meter of road.
  - No route (parts that don't connect) → no car; tried again next step.
  - Arrived from the start (start and goal at one place) → no car, the same
    way.
    - → every car on the network can be drawn.
- Random numbers from a generator of its own, seeded by a number passed in.
  - → the same seed, the same cars → tests get exact answers.
  - Not `Math.random`: it can't be seeded.
- Empty network → no cars.

## Edits

- A route is valid only for its network version.
- The network changed → every car removed; spawning fills back up.
  - → no car on a section that is gone or has changed shape.
  - Carrying a car's place over onto the new network would need a mapping
    between the two: not needed for cars that are only a display.

## Drawing

- A box per car, on the ground at its place, the long
  side along its heading.
- A color of its own, not a part state (`docs/part-states.md`): a car is not
  a part of the layout.
- All cars in one draw call (instanced), refilled every frame.

## Relationship to other modules

- In `src/core/traffic/`, after `routing/`: reads the network and finds
  routes through their public API.
- Two simulation components (`docs/simulation.md`), in this order:
  - traffic: the cars, moving, removing those arrived or out of date
  - spawning: filling back up to `N`
- `src/render/` draws the cars.
