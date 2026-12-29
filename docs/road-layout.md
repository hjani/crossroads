# Road Layout

## Scope

- Describes the network as it lies on the ground: a junction at every node, and a
  roadway along every section.
- It is worked out from `RoadNetwork`, and never stored. `RoadNetwork` says what
  is connected to what, and the layout says how that lies on the ground.
- It is pure geometry, not a drawing. The renderer (`docs/road-surface.md`) is
  only one of the modules that read it.
- Out of scope: refusing edits. The layout describes any network it is given,
  even if the roads don't fit.
- Why the shapes are like this: `docs/ideas/junction-polygon.md`.

## Words used here

![The parts of a junction where three roads meet: the node N, each leg and its centerline, a gap between two legs, a leg's setback, a roadway end, corners P, a round join from T to T, and a curb](images/junction-anatomy.svg)

- **Junction**: the ground around a node where its roads meet.
- **Roadway**: the part of a section between its two junctions.
- **Road**, in the rules for a junction: a section that meets the node, seen from
  the node outward. The pictures call it a **leg**.
- **Gap**: the angle between two neighboring roads at a node.
- **Setback** of a road: how far from the node its roadway ends, measured along
  the centerline.
- **Curb**: the edge of a road.
- **Join**: how the outline of a junction gets from one road to the next, across
  a gap. It is a **corner** or **round**.
- `P`: the point where two curbs cross, in a corner.
- `T`, `X`: the points where a round join meets the curbs (Round joins).

## Junction

- Every node has a junction, also a dead end and a place where two roads meet in
  a straight line. So the code that reads the layout never has to treat a node
  differently because of the number of its roads.
- A junction depends only on its node and the sections that meet it.
- Roads of different widths can meet. Each keeps its own width up to the end of
  its roadway.

### Gaps

- A gap is measured between the directions in which two neighboring roads leave
  the node. An arc leaves along its tangent at the node, not toward its other
  end.
- A node with `n` roads has `n` gaps, and together they are 360°. A dead end has
  one gap of 360°.
- Every gap has a join, and the join says how far its two roads are set back.

### Setbacks

- Every road at a node has one setback. If the gaps on its two sides ask for
  different setbacks, the longer one is used.
  - The two can be compared directly, even on an arc, because both are measured
    along the centerline and not along a curb.
- A setback isn't limited by the length of the section. So a junction depends
  only on its own node.
  - The setback grows without limit as a gap gets close to 0°.
- If a setback can't be worked out because of an error, the road isn't set back,
  and the error is logged with its reason.
- Asking for the setback of a section that doesn't meet the node is an error.

### Joins

- The outline of a junction goes around the node, from gap to gap.
- The numbers in parentheses are the panels of this picture:

![Nine numbered junctions. 1: two equal roads, a corner at P and round on the other side. 2: a dead end's round cap. 3: a 90° bend between a 16 m and an 8 m road, the circle slid by s to touch the narrower curb. 4: a 70° bend, the narrower curb running on past the node. 5: a 30° bend and 6: a straight join, the circle rounding off the T–X piece on both sides. 7: a curving narrower road, its T–X piece an arc. 8: a skewed T, a road following its curb back to P. 9: a 120° gap, where P, T and X are one point](images/junction-joins.svg)

- If a road is set back further than one of its gaps asks for, the outline
  follows its curb from the end of the roadway back to the join of that gap. So
  the join can be an inward corner, with grass next to the road (8).

#### Corners

- A gap is joined with a corner if the two curbs on its side cross at a point `P`
  that is ahead of the node on both roads. Both roadways then end square through
  `P` (1).
- Two curbs can cross twice if one is an arc. `P` is then the crossing nearest to
  the node, not counting one that is behind the node on both roads.
  - If this nearest crossing is behind the node on one of the roads, there is no
    corner. The other crossing is never used instead, because it is far around
    the circle.
- Every other gap is joined round.

#### Round joins

- `W` is the width of the wider road, and `w` the width of the narrower one.
- `T` is a point of each road: where its curb touches the circle around the node
  whose radius is half the width of that road. So it is right beside the node,
  square to the road.
- **Equal widths**: the join is an arc of the circle around the node, from the
  `T` of one road to the `T` of the other (1).
- **A dead end**: the same circle gives a round cap (2).
- **Different widths**: that circle has to slide along the wider road, so that it
  meets the curb of the narrower one:

1. `X` is the point where the curb of the narrower road crosses the circle around
   the node with radius `W/2`. If there are several, it is the nearest one ahead
   of the node.
2. The **T–X piece** connects the `T` of the wider road to `X`. It is the curb of
   the narrower road, turned around `X` until it goes through `T`:
   - for a straight road, the straight from `T` to `X` (5, 6)
   - for an arc, an arc with the radius of the curb (7).
3. A circle of radius `W/2` starts at the node, and slides outward along the
   centerline of the wider road until it touches a line:
   - the curb of the narrower road, continued past the node (3, 4), if the gap is
     over 180° and `T` is on that curb or on the road's side of it
   - otherwise the T–X piece (5, 6, 7).
4. The outline follows the curb of the wider road to the circle, then the circle
   to the line it touches, and then that line.
5. The wider road is set back as far as the circle has slid.
6. The narrower road ends square through `X`, or through the point where the
   circle touches its curb, if that is further out.

- The circle can touch the curb of the narrower road behind the node. That curb
  then continues past the node, into the junction (4).
- The setback stays small when the two roads are nearly in line. On two
  straights, the circle then slides less than `W/2` (6).
- The arcs of a round join are real arcs, and are never broken into short
  straights. In the same way, picking a section measures to its circle.

- For two straight roads, each case starts at this gap:

      round instead of a corner:        180° − arccos(w/W)
      curb instead of the T–X piece:    180° + arccos(w/W)

  - With equal widths, both are 180°.

#### No jumps

- Moving a road a little must never make the junction jump. This holds at every
  place where one rule takes over from another:
  - From a corner to a round join: this happens where `P` reaches the `T` of the
    wider road. `P`, `T` and `X` are then the same point, and the circle hasn't
    slid yet (9).
  - From the T–X piece to the curb: the curb goes through `T` there, so the two
    are the same line (9, the other side).
  - With equal widths, the setbacks and the junction's part of the gap shrink to
    nothing as the gap gets close to 180°.
  - In a straight join, both sides follow the same rule (6).

#### The node is covered

- The node is inside its junction, so the centerline of a road never runs over
  grass.
- Only a round join between two different widths can break this, if the bend is so
  sharp that the circle slides past the node. For two straight roads:

      gap − 180° > 180° − arcsin(1 − w/W)

- Such a junction is still drawn, but it says that it doesn't cover its node. The
  clearing step then refuses the network (`docs/intersections.md`, Practical
  limits).

### Three or more roads

![A 16 m road crossed by an 8 m one at 30°. Panels 1 to 6: each pair of the four legs and the junction it makes alone — two neighbors 30° apart cornered far out, each road going on as a straight band, the two bends between widths. Panel 7: all six overlaid. Panel 8: the junction they make together, cut back to the roadways, with four corners](images/junction-pairs.svg)

- With three or more roads, every two of them get the junction they would have if
  they met alone, by the rules above. The junction of the node is everything that
  any of these covers (`docs/ring-union.md`).
  - So a road that continues on the other side of the node keeps its curb, even
    if another road is between its two halves. A crossing is then two bands, with
    corners where their curbs cross.
- The junction of each pair is first made longer than every setback. The outline
  of all of them together then decides where the roadways begin:
  - The setback of a road is where the outline leaves its curb for the last time.
    The two curbs can give different distances, and the longer one is used.
  - In a round join, the narrower road still ends through `X`. So its curb counts
    as part of the join from the point where the circle touches it to `X`.
- If the end of a roadway is missing from the outline, something went wrong. The
  error is logged, and the node is joined gap by gap instead.

### Biarcs

- For a biarc, the junction uses only the piece that meets the node, as if that
  straight or arc continued without end. That is right only as far as the piece
  really goes.
- If the biarc is set back past its join `J`, the junction is worked out a second
  time. The road is then its second piece, continued backward from `J`.
  - Distances are still measured along the road from the node: along the first
    piece to `J`, and then along the second.
  - So the end of the roadway is on the road, exactly where the roadway begins.
  - If the other side of the road has a corner before `J`, that corner is on the
    continued second piece, a little off the real road. The outline still meets
    every roadway exactly.
  - The order of the roads and their gaps stay the same as the first time.

![Two panels on a biarc crossed by a straight before its join J. 1: the junction covers the whole first piece, from the node N to J, and the roadway begins on the second piece. 2: close to N, the second piece continued back from J misses N, and the junction's curb found on it runs off the road's own curb](images/junction-biarc.svg)

## Roadway

- Every section has one roadway: the part of the section between the setbacks at
  its two ends. It has the road profile of its section, and so the same width.
- It has the same kind of shape as its section, but shorter:
  - A straight stays a straight.
  - An arc stays on the same circle.
  - A biarc keeps `J` and its two pieces, and each piece is cut at its own end.
    If a setback goes past `J`, that piece is gone, and the rest of the setback
    is cut from the other one. A straight or an arc is left.
- Both ends are square to the road, whether they are set back or not.
- Junctions and roadways cover the road together, without overlaps and without
  gaps. The end of a roadway is the border between the two.
- For a section of length `L`, with setbacks `s₁` and `s₂`:

      length = L − s₁ − s₂

  - This holds for every shape, because setbacks are measured along the
    centerline.
  - It is negative if the setbacks overlap, so the section is too short for its
    junctions. An edit that would leave such a section is refused
    (`docs/intersections.md`, Practical limits).
  - The outline of such a roadway runs backward. That does no harm, because it
    only happens in the network of a refused plan, and the road surface doesn't
    draw it.
- A roadway knows which of its ends have a crossing (`docs/road-markings.md`).

## Outline

- Every part has an outline that says what ground it covers. It doesn't say how
  to draw or tessellate that ground.
  - The outline of a junction is the ring described in Joins. Each piece of it
    says what it borders: a curb or the end of a roadway.
  - The outline of a roadway is a band: its centerline, and the width of the
    road.
- An outline names the part of the network it belongs to.

## Derivation

- Each part is worked out from the network and from the parts before it, never
  from a part after it:
  1. Each gap at a node gives its two roads a first setback. It comes from the
     sections that meet the node.
  2. The junction is made from these first setbacks. This also gives every road
     its final setback:
     - with one or two roads, the longer of its two first setbacks
     - with three or more, the one read from the finished outline (Three or more
       roads).
  3. A roadway comes from the final setbacks at its two ends.
- Each part depends only on these inputs, and can be worked out without a cache.
  So the edit planner can ask about a network that isn't built yet.
- A node and a section together are enough to say which setback is meant. A
  section connects two different nodes, so it meets a node only once.

## `RoadLayout`

- One object answers every question about the layout: the junction at a node, and
  the roadway along a section. It can also list all of them.
- Nothing is worked out in advance. A part is worked out when it is first asked
  for, and then kept. So nobody pays for parts that nobody reads.
- When the version of the network changes, all parts are dropped.
  - The version is checked at every question, so the network doesn't have to
    notify anyone.
- A junction or roadway belongs to the version it was read at. If it is kept
  after an edit, it still gives its old answers, without a warning. So read a
  part again after an edit, and don't store it.
- Junctions and roadways are in the same cache. A roadway is made from junctions,
  so both must come from the same version.

## Relationship to other modules

- The layout is in `src/core/layout/`, outside `RoadNetwork`, and uses only its
  public API.
- `src/render/` draws it (`docs/road-surface.md`).
- Edits are checked against it by the clearing step (`docs/intersections.md`).
