# Routing

## Scope

- The route between two points on the ground: which sections to drive, and
  which way along the section.
- Found on the network (`docs/road-network.md`), not on the lane graph.
- Out of scope: which lanes to drive, vehicles, spreading searches over
  frames, keeping routes valid across edits.

## Section location

- A place on the network: a section, and `s`, the distance along its
  centerline from its `from` node, in meters.
  - `0 ≤ s ≤` the section's length.

## Ends

- A route is asked for between two free points.
- Each is snapped to the nearest location on any section's centerline: the
  route's start and goal.
  - Always, however far away: whether a point is too far is the caller's to
    decide.
  - Several sections equally near → any one of them.
- Or between two section locations, taken as they are: for a caller that
  already has them, as spawning does (`docs/traffic.md`).
- An empty network → no route.

## The route

- `RoadNetworkRoute`:
  - start and goal: section locations.
  - steps: the sections driven, in order, each with its direction.
    - `+1` runs `from → to`, `−1` runs `to → from`, as lane ids
      (`docs/lanes.md`, Identity).
    - First: the start's section, from the start. Last: the goal's section,
      up to the goal.
    - Each step runs into the node the next one leaves from.
    - Start and goal on one section, driven straight there → one step.
  - length: meters driven from start to goal, along the centerlines.
  - version: the network version it was found on.
- No path between the two (parts of the network that don't connect) → no
  route.
- Valid only for its version. An older route is not an error: what to do
  with it is the caller's.
  - Unlike a plan (`docs/intersections.md`): routes are expected to outlive
    edits.

## Search

- Cheapest by cost: length plus turn costs. Several equally cheap → any one
  of them.
- A*, over sections driven one way, not over nodes.
  - → a cost can depend on how a node was reached, not only on the node.
- Start: both ways along its section, each costing the part up to the node
  ahead: `length − s` toward `to`, `s` toward `from`.
- At a node: on into any other section meeting it.
  - No U-turns: the start is free both ways → a shortest route never needs
    one; it would come back to a node it has passed.
  - A dead end leads nowhere.
- Goal: reached along its section either way, costing the part from the node
  behind it.
  - On the start's section with the goal ahead: also reached directly,
    `|s_goal − s_start|`.
  - Still compared with the routes round → leaving the section and coming
    back in from its other end can be shorter.
- Cost of a section: its length, node to node.
  - → a junction is not measured on its own: it lies within the lengths of
    the sections meeting it.
- Estimate: the straight-line distance to the goal.
  - Never more than the real cost: no section is shorter than the straight
    line between its ends, and no turn costs less than nothing → the route
    found is a cheapest one.
- The route's length is meters driven, without turn costs.

## Turn cost

- Added at each node a route passes: meters of detour a turn is worth.
  - → of routes about equally long, the one with fewer turns wins; in a
    grid, one turn rather than a staircase.
- `φ`: the signed angle from the heading arriving at the node to the
  heading leaving it, positive to the right (as `docs/lanes.md`, Turn).
  - Headings at the node, along the tangent → a smooth join turns 0°.
- Proportional to `|φ|`: 20 m per 90° to the right, 40 m to the left.
  - Left dearer: right-hand traffic, a left turn crosses the oncoming lanes.
- One function decides it; the search only adds what it returns.
- No cost at the start or the goal: no turn is made there.

## Relationship to other modules

- `src/core/routing/`, last of the core layers.
  - Reads only the network, through its public API.
- The section location is in `src/core/network/`.
- Snapping reads the network's nearest-section query.
