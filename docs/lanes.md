# Lanes

## Scope

- Describes where cars drive: lanes along roadways, and connections across
  junctions. Together they are the **lane graph**.
- Also says which connections conflict with each other.
- The lane graph is worked out from the layout (`docs/road-layout.md`), and
  never stored with the network. The layout says what ground a road covers, and
  the lane graph says where on that ground cars drive.
- Routes are found on the network, not on the lane graph. The lane graph is
  what a car drives along its route.
- Out of scope:
  - cars and routing
  - which car goes first at a conflict (`docs/junction-control.md`)
  - crossings
  - lanes set by the player.
- The ideas this came from are in `docs/ideas/lanes.md`.

## Words used here

- **Entry** and **exit** of a lane: the end where it starts, and the end where
  it runs out.
- **Incoming** lane: a lane that runs into the node. **Outgoing** lane: a lane
  that runs out of it.
- **Connection**: the way across a junction from the exit of an incoming lane
  to the entry of an outgoing lane.
- `v`: the width of a lane.
- `n`: the number of lanes of a road, each way.
- `h`: the heading of the incoming lane at its exit.
- `e`: the heading of the outgoing lane at its entry.
- `φ`: the angle from `h` to `e`, in (−180°, 180°], positive to the right. It
  is how far a connection turns.

## Lanes

- The road profile of a section says how many lanes it has each way
  (`docs/road-network.md`).
- Every lane has the same width `v`. It is one constant in core, and the lane
  marks use it too (`docs/road-markings.md`).
- Lanes are counted from 1, from the centerline of the section outward. The
  middle of lane `i` is this far from the centerline:

      d = (i − ½)·v

- On a road of width `w`, a strip of `w/2 − n·v` is left at each curb. It is not
  a lane, but room for parking, trees or a sidewalk.
  - That the lanes fit in the road isn't checked at run time, because profiles
    are presets, and each of them is made to fit.
- Traffic is right-hand. Seen along `from → to`, the lanes that run that way are
  to the right of the centerline, and the lanes that run `to → from` are to the
  left.

### Shape of a lane

- The centerline of a lane is the centerline of its roadway, moved sideways by
  `d`. So it has the same kind of shape:
  - a straight gives a parallel straight
  - an arc of radius `R` gives an arc of radius `R ± d` around the same center
  - a biarc gives a biarc, with each piece moved. Its join `J` is moved square
    to the road, so the two pieces still meet smoothly.
- An arc so tight that the road has no inner edge is refused when the road is
  built (`docs/intersections.md`). Every lane is inside the road, so every lane
  has its arc.
- A lane runs from one end of its roadway to the other. The end of a roadway is
  its border with the junction, so that is where a lane ends too.
  - This is not necessarily where a car stops, because that also depends on
    rules, not only on geometry.

## Connections

- There is at most one connection between two lanes. Which lanes are connected
  is described in Which lanes connect.
- Several connections can leave the same exit (a split) or reach the same entry
  (a merge). They are ordinary connections.
- A connection starts in the heading of its incoming lane, and ends in the
  heading of its outgoing lane. So it is smooth at both ends.
- It is `v` wide, like the lanes.
- The exit and the entry can be the same point. This happens where two roads of
  equal width meet in a straight line. The connection then has zero length.

### Turn

- Every connection goes straight on, turns left, turns right, or makes a U-turn.
- `φ` is measured at the ends of the lanes, not at the node, so it is how far
  the connection itself turns.
  - All lanes of a road have the same heading at the end of the roadway. So all
    connections between two roads turn the same way.

A connection from road A to road B is:

1. **Straight on**, if A and B pick each other.
2. Otherwise a **U-turn**, if A and B are the same road.
3. Otherwise a **right turn** if `φ > 0`, or a **left turn** if `φ < 0`.

- A road picks the outgoing road with the smallest `|φ|`. It picks none if:
  - that `|φ|` is over `STRAIGHT_ON_MAX_TURN_RADIANS`
  - or another road has the same `|φ|`, to within `STRAIGHT_ON_TIE_RADIANS`.
- So a road goes straight on into one road at most.
- If only one of the two roads picks the other, it isn't clear which way is
  straight on, so the connection is a turn.
  - Example: D and B are nearly one road, and A joins at 30° to D. A picks B,
    but B and D pick each other. So D and B go straight on into each other, and
    A into B is a turn.
- The limit gives the same answer in both directions, because at the end of a
  road the exit heading is the opposite of the entry heading:

      φ(B→A) = −φ(A→B)

### Which lanes connect

![Three panels, each showing one road's connections. 1: a 3-lane road meeting a 2-lane road end to end, the lanes spread both ways. 2: a 3-lane road into a cross of 1-, 2- and 1-lane roads: lane 1 turns left and goes straight, lane 2 goes straight, lane 3 turns right. 3: the 3-lane stem of a T into 1-lane arms: the middle lane, in no window, takes the right turn of the lane on its right](images/lane-connections.svg)

- This is decided for each pair of roads: from road A, with `n_A` lanes, into
  road B, with `n_B` lanes.
- Because traffic is right-hand, lane 1 is the leftmost lane in the direction
  of driving, on every road. So the lanes of all roads have the same order from
  left to right.
- Connections between the same two roads never cross, because the order of the
  lanes is kept.
- Connections from one road that turn different ways never cross either
  (Junction).
- Connections from different roads can cross (Conflicts).

How lanes are connected depends on how many roads meet at the node:

- **One road** (a dead end): each lane makes a U-turn into the lane with the
  same number on the other side, `i → i`.
- **Two roads**: the lanes of A are spread over the lanes of B.
  - A section has the same number of lanes everywhere, so the number can change
    only at a node. A road that loses a lane has a merge there.
- **Three or more roads** (a junction): see Junction. There are no U-turns.

#### Spreading

- To spread lanes, the lanes of the road with more lanes are divided evenly over
  the lanes of the other road, in order. Each lane of the wider road gets
  exactly one connection.
- If the middle of a lane falls exactly on the border between two lanes, it goes
  to the one nearer the curb. For example, 3 lanes into 2 gives
  `1→1, 2→2, 3→2`.

#### Junction

- The roads that A can turn into are grouped by turn: left, straight and right.
- Each group gets a **window**: a row of adjacent lanes of A.
- The **demand** `d` of a group is the number of lanes of its widest road. Two
  roads to the left with 1 and 2 lanes give `d = 2`, not 3.
- A lane never turns further left than a lane to its left. Otherwise the two
  would cross, for example if lane 1 turned right and lane 2 turned left.

If A has only one lane, that lane is the window of every group. If A has more,
no lane turns both left and right, so a lane has at most two of the three turns:
left and straight, or straight and right. The windows are then made in these
steps:

1. **Own lanes.** `t` is the number of turn groups A has, not counting straight:
   0, 1 or 2.
   - Each turn group gets 1 lane.
   - Straight gets `min(d, n_A − t)` lanes. This is 0 if A has two lanes and two
     turn groups.
   - The lanes left over go to the turn groups, until each has its `d`. If there
     aren't enough for both, they are divided evenly, and an odd one goes to the
     left.
2. **Places.**
   - The left group starts at lane 1.
   - The right group ends at lane `n_A`.
   - Straight is in the middle of the lanes between them. If there are two
     middles, it takes the one nearer the centerline. The lanes of a narrower
     road also start at the centerline, so the inner lanes line up and cars
     don't have to move sideways.
3. **Shared lanes.** A group that has fewer lanes than its `d` also gets a lane
   of a group next to it.
   - Straight goes first, and takes a lane of the left group. If it still has
     fewer than its `d`, or there is no left group, it takes one of the right
     group.
     - Most cars go straight on. If straight shared only one lane, a road with
       two lanes would send them all through that one, and the other would be
       nearly empty.
     - The price is that a car turning right can be held up by one going
       straight on.
   - A turn group takes one of straight's own lanes, but not if straight already
     shares a lane of that turn group. Otherwise there would be two lanes that
     both go left and straight, and the left turn of one would cross the
     straight of the other.
   - If both turn groups want the same lane, the left one gets it.
   - So a lane is shared only by straight and one turn, never by left and right.
4. **Into the roads.** For each road B of a group, with `g` the size of the
   window:
   - If `g ≤ n_B`, the window is spread over the lanes of B.
   - If `g > n_B`, only `n_B` lanes of the window are used, one for each lane of
     B: the leftmost for a left turn, the rightmost for a right turn. So a turn
     never takes more lanes of A than its road has.
     - This can't happen for straight. That group has only one road, so its
       window is never wider than the road.
5. **No dead lanes.** A lane that is in no window gets the same connections as
   its nearest neighbor that has some. If two are equally near, it follows the
   one nearer the curb.
   - This is the only way that two lanes of the same road merge into one at a
     junction.

Examples, where left, straight and right are the lanes of the roads there:

| `n_A` | left | straight | right | Result | Why |
| --- | --- | --- | --- | --- | --- |
| 2 | 2 | 1 | 2 | 1: left + straight, 2: right | Straight has no own lane, so it shares lane 1. |
| 2 | 1 | 2 | 1 | 1: left + straight, 2: straight + right | Straight has no own lane but wants two, so it shares both. |
| 3 | 1 | 2 | 1 | 1: left + straight, 2: straight, 3: right | Straight has one own lane but wants two, so it shares lane 1. |
| 3 | 2 | 1 | 2 | 1: left, 2: left + straight, 3: right | Both turns want to share lane 2, and left gets it. |
| 3 | 1 | – | 1 | 1: left, 2: right, 3: right | A T. Lane 2 is in no window, so it follows lane 3. |
| 5 | 3 | 1 | 1 | 1–3: left, 4: straight, 5: right | Left gets both lanes left over. |
| 5 | 1 | 1 | 1 | 1: left, 2: straight, 3: straight, 4: right, 5: right | No turn wants the lanes left over, so lane 2 follows lane 3, and lane 4 follows lane 5. |

### Shape

![Six panels, each a small network laid out by the project's code. 1: lane ends set far back by two roads at sharp angles; one curve from exit to entry cuts across the inside corner C, off the road, while straight on, a turn near K and straight on stays on it. 2: the turn close up: tangent to both lane lines, T before and after K, its center M, R − c from M to C. 3: a cross: from S, left round the far corner, right round the near one, and straight on. 4: a turn past a road: the corners on its inside, the side road's mouth between them. 5: two lanes turning side by side, lane 2 being lane 3's turn moved by v round the same M. 6: two lanes into one, lane lines parallel, no corner: lane 2 merges in a biarc](images/lane-connection-shape.svg)

- A connection is a list of straights and arcs, one after the other
  (`ConnectionLine`).
  - The geometry layer can measure these shapes exactly. So whether two
    connections meet can be found exactly too (Conflicts).
- The heading never jumps, neither at the ends nor between two pieces. The
  curvature can.
- The **lane lines** are the straight line that carries on from the exit along
  `h`, and the one that leads to the entry along `e`.
- `K` is the point where the two lane lines cross. The distances to it are:

      a = |K − exit|
      b = |entry − K|

#### Turn at a corner

- If `K` is ahead of both lanes (`a > 0` and `b > 0`), the connection goes
  straight on along `h`, then along an arc, then straight on along `e`.
  - A straight of no length is left out.
- The arc has radius `R` and is tangent to both lane lines. It starts at a
  distance `T` before `K`, and ends at the same distance after it:

      T = R·tan(|φ|/2)

- `R` is the largest radius that fits on the road:
  - The arc must stay between the ends of the lanes, so `T ≤ a` and `T ≤ b`:

        R_cap = min(a, b) / tan(|φ|/2)

  - The connection must stay at least `c` (`CONNECTION_CLEARANCE_METERS`) away
    from the curbs of the junction.
- If the ends of the lanes are far from the node, this gives long straights with
  the turn near `K`. In a small junction, `T` reaches `a` or `b`, so the turn
  starts or ends right at a lane end.

What the connection must stay clear of:

- Every curb piece, and every corner of the junction's outline.
  - Corners have to be checked too, because where two roadway ends meet, there
    is no curb between them.
- The end of a roadway is not a curb, because the road continues there. So a
  turn that passes a side road can cut across its mouth.
- A corner between `K` and the arc also means that the turn doesn't fit, however
  far away it is. The turn has already cut across it, and the distance alone
  would say it is clear again.
  - Curb pieces don't need this rule, because their ends are corners.

How `R` is found:

- `largestFittingRadius` searches between 0 and `R_cap`, to an accuracy of
  `RADIUS_TOLERANCE_METERS`. It halves the range again and again, and keeps the
  largest radius that fits.
- This works because there is one limit: every smaller `R` fits, and every
  larger one doesn't.
  - All turns that are tangent to both lane lines have the same shape, scaled
    around `K`. A larger `R` only reaches further into the inside of the turn.
  - So curbs on the inside only get closer, and curbs on the outside only get
    further away.
- If no radius fits, the lane lines themselves are too close to a curb. `R_cap`
  is then used.
- The search is one function, so a formula can replace it later.

![The search on the long-setback corner, step by step. Left: the corner with the turns tried, R_cap, 9.3 and 7.0 m not clear, 4.7 m clear, the result 4.84 m. Right: the ten tests in order, each R tried, clear or not, and the interval [lo, hi] left, closing in on the limit R* = 4.91 m: R_cap first, then the smallest R, then eight halvings](images/lane-radius-search.svg)

#### No corner ahead

- The lane lines can also be parallel, run in opposite directions, or cross
  behind the end of a lane. This happens when a lane moves sideways, or in a
  U-turn.
- The connection is then a biarc from the exit to the entry.

#### Side by side

- Connections between the same two roads are side by side if their lanes are next
  to each other on both roads: `(i, j)`, `(i + 1, j + 1)`, and so on. Together
  they form a group.
- Only the connection of the inner lane is shaped as described above. The inner
  lane is `i₀`: the rightmost lane of the group in a right turn, and the
  leftmost otherwise.
- Every other connection of the group is that one, moved to its right by:

      (i − i₀)·v

  - It still starts and ends on its own lanes, because the exits are `v` apart,
    and so are the entries.
  - It is still smooth, because moving it doesn't change any heading.
  - The connections of a group stay `v` apart all the way, so they never cross
    or overlap.
- A connection is shaped on its own if it can't be moved:
  - because an arc would be moved past its own center
  - or because the inner connection has no length, so it has no heading, and no
    side to move to.
- The extra connection of a merge or a split isn't next to another one on both
  roads, so it is a group of its own. With 3 lanes into 2, `1→1` and `2→2` are
  side by side, and `3→2` is alone.
- Only the inner lane is checked against the curbs, because the others are
  further from the inside of the turn. The outside of the turn isn't checked.

### Conflicts

![A cross of four one-lane roads, three times. Left: going straight on from W to E conflicts with six connections that cross it or end in the same lane; three others are free. Middle: the four right turns, none in conflict. Right, closer: two opposite left turns, 0.3 m apart in the middle, which never meet](images/lane-conflicts.svg)

- Two connections at a node conflict if their centerlines meet: they cross,
  or they end in the same lane.
- Two connections that start from the same lane never conflict, because
  their cars drive one behind the other.
- A conflict is a yes or no for the two whole connections. Where along them
  they meet is not kept.
- Connections that come close without meeting don't conflict, even if two
  cars don't fit side by side there.
  - These are nearly always two opposite left turns. Their cars can go at
    the same time, and may drive through each other.
- What junctions do about conflicts: `docs/junction-control.md`.

## Identity

- A lane is identified by its section and a signed number: `(section, ±i)`.
  - `+i` runs `from → to`, and `−i` runs `to → from`. Lanes are counted from 1,
    not 0, so the sign always gives the direction.
  - The id depends only on the section, so nothing has to be stored, and the id
    stays the same as long as the section exists.
- A connection is identified by its two lanes: `(A, ±i) × (B, ±j)`.
  - Its node is the one that `(A, ±i)` runs into. That is always clear, because
    a section meets a node only once.
  - It is valid only if `(B, ±j)` runs out of that node. A wrong sign is a bug,
    and doesn't mean another connection.
  - A U-turn is `(A, +i) × (A, −i)`.

## Lane graph

- In the lane graph, a lane leads into the connections that leave its exit, and
  a connection leads into its outgoing lane.
- So a car's way always alternates between lanes and connections. Connections
  of zero length count too.
- A place on the lane graph is a lane or a connection, and `s`, the distance
  from its start in meters. The road markings measure along a roadway in the
  same way (`docs/road-markings.md`).

## `LaneGraph`

- One object answers every question about the lane graph: the lanes along a
  section, the connections at a node, and which others a connection conflicts
  with.
- Each part is worked out when it is first asked for, and then kept. When the
  version of the network changes, all parts are dropped. `RoadLayout` works the
  same way (`docs/road-layout.md`).
  - The lane graph always reads the layout of the same version.
- Each part depends only on the parts it is made from:
  - the lanes of a section, on its roadway
  - the connections at a node, on its junction and the lanes that end there
  - the conflicts at a node, on its connections.

## Overlay

- The overlay is a debug view of the lane graph, drawn over the road surface.
- It can be switched on and off in the view options (`docs/ui.md`), and is off
  at startup.
- Each lane is drawn as a thin line along its centerline, with an arrowhead at
  each end that points the way the lane runs. So the direction can be read at
  either end.
  - Both arrowheads are inside the roadway: the one at the entry has its base on
    the entry point, and the one at the exit has its tip on the exit point.
- Each connection is drawn as a thin line along its shape.
- The size of the arrowheads is in meters (`ARROW_BASE_METERS`,
  `ARROW_LENGTH_METERS`), so they grow when zooming in. The lines are always one
  pixel wide.
- The overlay has a color of its own, not one of the part states
  (`docs/part-states.md`), because the gray of the road wouldn't be visible on
  the road.
- The connections at a junction are green or red instead, showing which turns
  have green (`docs/junction-control.md`).

## Relationship to other modules

- The lane graph is in `src/core/lanes/`, the layer after `layout/`. It uses the
  network and the layout through their public API.
- `src/render/` draws the overlay.
- The lane marks use the same `v`.
