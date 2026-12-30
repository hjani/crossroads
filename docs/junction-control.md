# Junction control

## Scope

- Decides which cars may drive into a junction, and when.
- The goal: cars go through in groups, so a queue can speed up instead of
  stopping car by car.
- It works by itself. The player has nothing to set.
- It doesn't copy real traffic lights. It knows every car and where that car
  is going, and uses that.

## Words used here

- **Junction**: a node where three or more roads meet. Where only two roads
  meet, there are no lights.
- **Turn**: one of the connections a lane leads to. Going straight on is a
  turn too.
- **Conflict**: two turns conflict if their lines cross, or if they end in
  the same lane. Two turns from the same lane never conflict.
- **Checked in**: the junction controls the car.
- **Cleared**: the car has permission to drive into the junction.
- **First car** of a lane: the checked-in car closest to the junction that
  isn't cleared yet.

## A car's way through a junction

1. It drives freely, and only follows the car ahead.
2. It checks in when it gets near.
3. It is cleared when it may drive in. Until then, it stops at the end of its
   lane.
4. It checks out when it has left the junction.

### Checking in

- A car checks in when the end of its lane is closer than the distance it
  needs to brake from full speed, plus its own length.
  - This distance depends on the type of car. A heavy truck checks in earlier
    than a small car.
  - The length is added so that the next car of a moving queue has checked in
    before the car ahead of it leaves the lane.
- If the car is still too far away, the junction refuses, and the car asks
  again in the next step.
- Cars check in in the order they drive in: never before the car ahead of
  them in the same lane.
  - A new car that spawns between checked-in cars gets its place between
    them, not at the end.
- A car that reaches its goal before the junction never checks in.
- A car that isn't checked in needs no light. It is too far away, or behind a
  car that is checked in.

### Being cleared

- A checked-in car that isn't cleared stops at the end of its lane, as it
  would behind a standing car (`docs/driving.md`, Following).
- A car is cleared when all of these are true:
  - its lane has green for its turn
  - there is room for it after the junction (see below)
  - it is just before the point where it would have to brake.
- A cleared car keeps driving, even if its light turns red. A car that is not
  cleared can always stop in time.
  - In a very short street between two junctions, it may have to brake harder
    than usual.
- The junction waits for cleared cars: no conflicting turn gets green until
  they have checked out.
- If a new car spawns in front of a cleared car, the cleared car loses its
  permission until the new car is cleared too. Otherwise the junction would
  wait for a car that can't move.

### Room after the junction

- A car is cleared only if the lane it drives to has room for it. Otherwise
  it could get stuck in the junction and block everyone else.
- There is room if all of these cars would fit in that lane, standing one
  behind the other: the cars already in it, the cars cleared for it that
  haven't reached it yet, and this car.
  - So a lane full of moving cars can still have room: what counts is whether
    the cars would fit if they all had to stop.
  - An empty lane always has room, even for a very long car.
- The room is reserved when a car is cleared, not when it checks in. A car
  waiting at red must not hold room that others could use.

### Checking out

- A car checks out when its rear bumper has left the junction.
- A car that is removed while it is checked in checks out too. This happens
  if its goal is just after the junction.

## Lights

- Every lane that runs into a junction has a light.
- The light is red, or green for one turn: the one the lane's first car wants.
  - Not for the turns of the cars behind it. They would block other lanes
    seconds before they need the junction.
- Each light changes on its own. There are no phases, and no yellow.
- Two lights are never green for conflicting turns at the same time.

### When a light turns green

- A lane is waiting when its first car is close enough to be cleared, but
  doesn't have green for its turn.
  - The car is still moving when the waiting starts. If the junction is free,
    the light turns green right away, and the car never slows down.
- In every step, the junction goes through its waiting lanes, starting with
  the one that has waited longest.
- It skips a lane whose first car has no room after the junction. Nobody is
  held up for a car that can't go.
  - The lane keeps its place among the waiting lanes. Otherwise, if two lanes
    lead into the same full street, the same one could go first every time.
- The light turns green if the turn its first car wants isn't blocked.
- A turn is blocked if a conflicting turn has green, or if a car is still
  driving on a conflicting turn or is cleared for one.
- So the lane that has waited longest chooses first. Other lanes that don't
  conflict with it can go at the same time, even if they have just arrived.

### When a green changes to another turn

- When the first car is cleared, the car behind it becomes the first car. If
  it wants another turn, the green changes to that turn, unless it is
  blocked.
- It is still the same green: its time goes on. It can only get less time, if
  the new turn is in the way of the lane that has waited longest (see Nobody
  waits forever).

### When a light turns red

- When no checked-in car is left in the lane.
- When the first car can't use the green: the turn it wants is blocked, or it
  has no room after the junction.
- When the light has been green for 15 seconds, and it blocks the lane that
  has waited longest.
  - A waiting lane can't end a green before its 15 seconds are over. So about
    10 cars of a queue can go in one green, even when many lanes are waiting.

### Nobody waits forever

- Without an extra rule, two lanes that don't conflict could keep taking
  turns, and a third lane that conflicts with both would never get green.
- So the lane that has waited longest holds the turn of its first car: no
  other light turns green for a turn that conflicts with it, and no green
  changes to one.
- There is one exception: a light may **join** a green that blocks the held
  turn, until the 15 seconds of that green are over.
  - The held turn has to wait for that green anyway. Without joining, often only
    one of two lanes that go straight on side by side would get green.
  - The 15 seconds of the light that joins count from the start of that green,
    so both are over at the same time. Otherwise two lanes could keep joining
    each other, and the held turn would never get green.
  - If several greens block the held turn, the newest one counts, because the
    held turn has to wait for all of them.
  - A green that changes to a turn that conflicts with the held one joins in
    the same way. If its own 15 seconds are over sooner, it keeps those. If
    there is no green to join, it turns red.
- Only this one lane holds a turn. If every waiting lane did, they would keep
  each other out of a junction that is partly free.
- Every lane that goes on waiting becomes the one that has waited longest.

## Order within a step

1. Cars check out and check in.
2. Lights turn red.
3. Lights turn green.
4. Cars are cleared.
5. Cars set their speed and move (`docs/traffic.md`, Moving).

- A car can get green and be cleared in the same step, before it sets its
  speed. That is why a car that is alone doesn't brake.
- When the network changes, every junction starts over, because all cars are
  removed too (`docs/traffic.md`, Edits).

## Drawing

- The lane overlay (`docs/lanes.md`, Overlay) draws a junction's connections
  in green or red.
- Nothing is drawn on the road itself.

## Relationship to other modules

- It is in `src/core/traffic/`, as a part of the traffic component.
- Every junction has a controller of its own, which knows only the cars that
  are checked in there.
  - Only to see if there is room after the junction, it also looks at the
    cars in the lane there (`docs/traffic.md`, Queues).
- The traffic component checks the cars in and out. The cars themselves know
  nothing about junctions.
- A controller gets the conflicts between its turns from the lane graph
  (`docs/lanes.md`).
- It tells each checked-in car how far away its red light is. The car then
  brakes for the light or for the car ahead, whichever is closer.
