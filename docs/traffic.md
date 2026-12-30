# Traffic

## Scope

- Cars drive around the network, each to a destination of its own. A car that
  arrives is removed, and a new one replaces it.
- Cars drive on the lane graph (`docs/lanes.md`): lanes along roadways, and
  connections across junctions.
- A car keeps its distance from the car ahead of it (Queues, and
  `docs/driving.md`, Following).
- Described elsewhere:
  - what a car is: `docs/vehicle.md`
  - how fast it drives: `docs/driving.md`
  - when it may drive into a junction: `docs/junction-control.md`.
- Where only two roads meet, there are no lights. If two lanes merge into one
  there, the cars see each other only once both are in that lane.
- Cars don't change lanes.

## Words used here

- **Route**: which sections to drive, and which way (`docs/routing.md`). Each
  section on it is a **step** of the route.
- **Lane route**: the lanes and connections a car takes along its route.
- **Path**: the exact line a car drives, made from its lane route.
- **Line**: one piece of a path, either a straight or an arc.
- **Part**: one lane or connection that a path runs along. It can be made of
  several lines.
- **Queue**: the cars on one lane or connection, in driving order.
- `s0`, `v0`, `b`: the gap left to a stopped car ahead, the cruising speed,
  and the normal braking deceleration (`docs/driving.md`, Parameters).

## Lane route

- A lane route has one lane for each step of the route, and the connection
  between each two lanes in a row.
- Every car picks its own lanes. Routing only knows sections, not lanes.
- Because cars don't change lanes, a turn far ahead can decide which lane a
  car must start in. So the lanes are worked out in two passes: backward to
  find the lanes that work, then forward to pick from them.

### Backward: which lanes work

- A lane is viable if the rest of the route can be driven from it. `V_k` is
  the set of viable lanes of step `k`:
  - `V_last` = every lane in the last step's direction, because the goal can
    be reached from any of them
  - `V_k` = the lanes of step `k` that have a connection into `V_{k+1}`.
- `V_k` is never empty, because every two roads that meet at a node are
  connected, and a route never makes a U-turn.
  - If it is empty anyway, routing and lanes disagree. That is a bug, so it
    throws.

### Forward: which lane is picked

- `l_k` is the lane picked for step `k`:
  - `l_0` = a random lane of `V_0`
  - `l_{k+1}` = the lane that a random connection leads to, out of those that
    go from `l_k` into `V_{k+1}`.
- Picking any lane of `V_{k+1}` would not be enough, because it may not be
  connected to `l_k`.
- There is always a connection to pick, because `l_k` is in `V_k`.

### Start and goal

- A route gives its start and goal as points on a section's centerline. Each
  is moved to the nearest place on the car's lane, and stored in meters from
  the lane's entry.
  - A lane is the centerline moved sideways, so the nearest place is the one
    straight across.
  - If the point is inside a junction, beyond the end of the lane, that end of
    the lane is used.
- A lane route is valid only for the network version of its route, so it
  stores that version.

## Path

- A path is a list of lines in driving order. Each line starts where the one
  before it ends.
  - A line runs the way the car drives it.
  - A biarc lane is split into its two arcs.
  - Each line stores where it starts, in meters along the path.
- The heading never jumps between two lines, because a connection leaves one
  lane and arrives in the next in the direction of that lane.
- A path is valid only for the network version of its lane route, so it stores
  that version too.

### Building it

- The lines come from the lane route, in driving order: the centerline of each
  lane, and the pieces of the connection between each two lanes.
- The first lane is cut to begin at the start, and the last lane to end at the
  goal. If they are the same lane, the path is the one stretch between them.
- A line of about zero length is left out, because it has no heading.
  - A connection of zero length adds nothing to the path, not even a part.
  - A car that starts at the very end of a lane takes its heading from the
    first line that has a length.
  - If the start and the goal are the same place, the path has no lines.

### Parts

- A path also lists its parts, because the queues need to know which lanes and
  connections a car is on.
- Each part stores:
  - where it starts, in meters along the path
  - its offset: how far into the lane or connection the path joins it. This is
    the car's start on the first lane, and 0 everywhere else.
- Driving uses only the lines. So the way a path is built can change without
  changing how it is driven.

### Progress

- A car's place on its path (`PathProgress`) is the index of a line, and `s`,
  the meters driven along that line.
- Its distance from the start of the path:

      distance = line's start + s

- This distance never gets smaller.

## Moving

- In each step, a car does three things in this order:
  1. It sets its speed `v` (`docs/driving.md`).
  2. It moves forward: `s += v·Δt`, but never past the car ahead or a red
     light.
  3. Its rear axle follows (`docs/vehicle.md`, Turning).
- If the car passes the end of its line, the rest of the distance is carried
  over into the next line. One step can pass several short lines this way.
- At the end of its last line, the car has arrived and is removed.

## Queues

- Every lane and every connection has a queue.
- A car is in the queue of every part its body covers (`docs/vehicle.md`,
  Vehicle). While it crosses from one part to the next, it is in both queues.
  - This matters where lanes split. If the car ahead turns off onto another
    connection, its rear can still be in our lane, and then it is still the
    car ahead.

### Joining and leaving

- A car joins at the back of a queue when its front bumper enters the part. It
  leaves at the front when its rear bumper leaves the part.
  - So a queue changes only when a bumper crosses a border, not in every step.
- A queue never has to be sorted, because no car passes the one ahead of it
  (`docs/driving.md`, Emergency).
- There are two exceptions, where a car isn't simply added at the back or
  removed from the front:
  - Two cars that enter in the same step are placed by their positions.
  - A car that spawns or arrives is added or removed wherever it is in the
    queue.

### Comparing positions

- Cars in a queue have different paths, so their distances along those paths
  can't be compared. Their positions on the shared part can, in meters from
  its entry:

      position = distance along the path − part's start + part's offset

- The position of a rear bumper is negative while it hasn't entered the part
  yet.

### The car ahead

- To find the car ahead (`docs/driving.md`, Following):
  1. Look in the queue of the part the front bumper is on, and take the next
     car ahead.
  2. If there is none, go through the next parts of the path, and take the
     last car of the first queue that isn't empty.
  3. Stop looking after `s0 + v0²/2b` meters. A car further away than that
     has no effect.
- The gap is the distance from the car's front bumper to the rear bumper of
  the car ahead, measured on the part where that car was found.

### Order within a step

1. The lights change (`docs/junction-control.md`).
2. The gap of every car is measured.
3. Every car moves.

- All gaps are measured before any car moves, so the result doesn't depend on
  the order in which the cars are stored.
- This is safe, because cars only move forward: the car ahead can only make
  the gap larger during the step.

## Spawning

- Spawning keeps `N` cars. While there are fewer, it adds one new car in each
  step.
  - Cars that are waiting to enter the network count too. Otherwise there
    could be more than `N` cars once they all get in.

### A new car

- A new car gets a random start, a random goal, the route between them, and a
  lane route.
- To pick a random place, a section is chosen with a chance proportional to
  its length, and then a random point along it. So every meter of road is
  equally likely.
- The whole body of a new car must be on its lane, not in a junction. If its
  start is too close to an end of the lane, the start is moved:
  - its rear bumper is at the lane's entry or further in
  - its front bumper is at least `s0` before the lane's exit, which is where a
    car stops at a red light.
- Sometimes no car can be made. Then spawning tries again in the next step,
  with new random places. This happens when:
  - there is no route, because the two places are not connected
  - the start and the goal are the same place, so the path has no lines
  - the lane is too short for the car
  - the goal is no longer ahead of the car after its start was moved.
- An empty network has no cars.

### Entering the network

- A new car starts at rest, and enters only if there is room for it:
  - Ahead of it, the gap must be at least `s0`.
  - Behind it, every car that could run into it must still be able to stop
    with normal braking. For a car with speed `v` and deceleration `b`, at a
    gap `g`:

        g ≥ s0 + v²/2b

- So a new car never makes the cars behind it brake harder than `b`.
- The cars behind are searched for back along the lane, then along the
  connections that lead into it and the lanes before those, as far as
  `s0 + v0²/2b`.
  - Only cars whose path leads into the new car's lane count.
- If there is no room, the car waits and tries again in every step. The car
  that has waited longest tries first.
  - A waiting car isn't drawn, because there is no place beside the road to
    draw it.

### Random numbers

- Places and lanes are picked with a random generator that belongs to
  spawning. Its seed is passed in.
- The same seed always gives the same cars, so tests can expect exact results.
  `Math.random` can't be used, because it can't be seeded.

## Edits

- A route is valid only for the network version it was made on.
- When the network changes, every car is removed, including the waiting ones.
  Spawning then fills the network up again.
  - Otherwise a car could be on a section that is gone or has another shape.
  - Moving the cars over to the new network would need a mapping between the
    old one and the new one. That isn't worth it for cars that are only there
    to be looked at.
- The cars are removed at the start of the next step, before the lights
  change, because the lights only know the lanes of the new network.

## Drawing

- Every car is drawn as a car model (`public/models/`), standing on the ground
  and turned to its heading.
  - The model is scaled by a constant factor to its real size.
  - It is placed so that its wheels are on the car's axles.
- The cars are matte, like the roads and the ground: only the texture comes
  from the model. The lights of the scene light them (`docs/lighting.md`).
- The front wheels turn by the steering angle `δ` around their pivot
  (`docs/vehicle.md`, Steering).
- All cars together take three draw calls, using instanced meshes: one for the
  body with the rear wheels, and one for each front wheel. The instances are
  filled in again in every frame.
- The model is loaded before the app starts, so a car is never drawn half
  loaded.

## Relationship to other modules

- Traffic is in `src/core/traffic/`, the layer after `routing/`. It reads the
  network and the lane graph, and finds routes, through their public API.
- It has two simulation components (`docs/simulation.md`), which run in this
  order:
  1. **Traffic** runs the lights, moves the cars and keeps their queues. It
     removes cars that have arrived or are out of date.
  2. **Spawning** adds new cars up to `N`, and lets waiting cars in.
- `src/render/` draws the cars.
