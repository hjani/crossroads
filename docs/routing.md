# Routing

## Scope

- Finds the route between two points on the ground: which sections to drive,
  and which way along each.
- Routes are found on the network (`docs/road-network.md`), not on the lane
  graph.
- Out of scope:
  - which lanes to drive
  - vehicles
  - spreading a search over several frames
  - keeping a route valid when the network is edited.

## Section location

- A section location is a place on the network: a section, and `s`, the
  distance in meters along its centerline from its `from` node.
- `s` is between 0 and the length of the section.

## Ends

- A route can be asked for between two free points on the ground. Each point is
  moved to the nearest location on any centerline, and these two locations are
  the start and the goal of the route.
  - This works from any distance. The caller has to decide whether a point is
    too far from the road.
  - If several sections are equally near, any one of them can be used.
- A route can also be asked for between two section locations, which are used as
  they are. This is for callers that already have locations, like spawning
  (`docs/traffic.md`).
- An empty network has no routes.

## The route

- A route (`RoadNetworkRoute`) has:
  - its start and goal, as section locations
  - its steps: the sections to drive, in order, each with a direction
  - its length: the meters driven from start to goal, along the centerlines
  - its version: the network version it was found on.
- The direction of a step is `+1` if it runs `from → to`, and `−1` if it runs
  `to → from`. Lane ids use the same signs (`docs/lanes.md`, Identity).
- Each step ends at the node where the next one starts.
  - The first step is on the section of the start, and is driven only from the
    start on.
  - The last step is on the section of the goal, and is driven only up to the
    goal.
  - If the start and the goal are on the same section, and the car drives
    straight from one to the other, there is only one step.
- If the two places are on parts of the network that aren't connected, there is
  no route.
- A route is valid only for its version, but having an older one is not an
  error. The caller decides what to do with it.
  - This is different from a plan (`docs/intersections.md`), because routes are
    expected to still be around after an edit.

## Search

- The route found is the one with the lowest cost: its length plus the cost of
  its turns. If several cost the same, any one of them can be returned.
- The length stored in the route is only the meters driven, without the turn
  costs.
- The search is A*: it always continues from the most promising place so far,
  which is the one with the lowest cost plus estimate.
- It searches over sections driven one way, not over nodes. So a cost can
  depend on how a node was reached. Turn costs need this.

### From the start to the goal

1. At the start, the search goes both ways along the section. With the start at
   `s` on a section of length `L`, the cost up to the first node is:

       toward `to`:    L − s
       toward `from`:  s

2. At a node, it goes on into every other section that meets there. The cost
   grows by the turn, and by the length of that section.
   - It never makes a U-turn. The start is already free to go both ways, so a
     U-turn would only lead back to a node the route has passed.
   - So a dead end leads nowhere.
3. The goal can be reached from either end of its section. Only the part of the
   section up to the goal is counted.
   - If the goal is on the same section as the start, it can also be reached
     directly, at a cost of `|s_goal − s_start|`.
   - That isn't always the cheapest. On a road that bends back on itself,
     leaving the section and coming in again from its other end can be shorter,
     so both are compared.

- A section is as long as its centerline from node to node. Junctions have no
  cost of their own, because the lengths of their sections already cover them.

### The estimate

- The estimate is the straight-line distance to the goal.
- It is never more than the real cost, because no section is shorter than the
  straight line between its ends, and no turn costs less than 0. That is what
  guarantees that the route found is a cheapest one.

## Turn cost

- Each node a route passes adds a cost for the turn made there. It says how
  many meters of detour avoiding the turn is worth.
  - So if two routes are about equally long, the one with fewer turns wins. In
    a grid, that gives one turn instead of a staircase.
- `φ` is the angle from the heading in which the route arrives at the node to
  the heading in which it leaves, positive to the right (as in
  `docs/lanes.md`, Turn):

      cost = |φ| / 90° · 20 m   to the right
      cost = |φ| / 90° · 40 m   to the left

  - Headings are measured at the node, along the tangent of the road, so a
    smooth join costs nothing.
  - A left turn costs more, because in right-hand traffic it crosses the
    oncoming lanes.
- One function works out this cost, and the search only adds the result. So the
  rule can change without touching the search.
- The start and the goal cost nothing extra, because no turn is made there.

## Relationship to other modules

- Routing is in `src/core/routing/`, the layer before `traffic/`. It reads only
  the network, through its public API.
- The section location is defined in `src/core/network/`, and so is the query
  for the nearest section, which is used to move a free point onto the road.
