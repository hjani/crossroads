# Road Network Data Model

## Scope

- Describes the graph of nodes and sections that every other module reads or
  edits.
- It is pure logic. It has no rendering, no input handling and no snapping.
- Automatic intersections must fit into it without changing its shape.

## What it holds

- **Node**: an exact position on the ground (the XZ plane). It knows which
  sections meet at it.
- **Section**: an edge between two nodes. It has a geometry, a length along its
  centerline, and a road profile.
- **Geometry**: how the centerline of a section runs between its nodes. It is a
  straight, an arc of a circle, or a biarc.
- **Road profile**: the road across its width. It says how wide the road is, and
  how many lanes it has each way.
  - A profile is read-only, so several sections can share one. When a section is
    cut, for example, its pieces keep the profile it had.
- Nodes and sections have ids that stay the same as long as they exist.

### Arcs

- An arc is stored as its two ends and a third point between them that it passes
  through.
- Three points that aren't in a line have exactly one circle through them. So the
  third point decides:
  - the radius
  - which way the road bends
  - whether it goes the short or the long way around the circle.
- The circle is always worked out from the three points, and never stored.
  Otherwise there would be two descriptions of the same arc, which could
  disagree.
- Many different third points describe the same arc. So to see if two sections
  have the same shape, compare their ends and circles, not their stored points.

### Biarcs

- A biarc is two pieces, one after the other, that meet smoothly at a point `J`,
  the **join**. Each piece is a straight or an arc.
- It is needed for a road that leaves in one direction and arrives in another,
  and is smooth at both ends. One arc can't do that: once its ends are fixed, it
  can only match the direction at one of them.
- A biarc is stored as `J` and the geometry of each piece, `from → J` and
  `J → to`.
  - Each piece is an ordinary straight or arc, so every rule and query for those
    works on it.
  - To reverse a biarc, its two pieces swap places, and nothing else changes.
- The length of a biarc is the length of its two pieces together.
- That the pieces meet smoothly isn't checked. The biarc is made that way, and
  no rule or query depends on it, so a kink at `J` would only look worse.

`J` follows from the two ends and their directions:

- `P0`, `P1`: the ends. `u0`, `u1`: the unit directions in which the road leaves
  `P0` and arrives at `P1`.
- Each piece rounds off a corner, `Q0` or `Q1`. All four stretches between
  these points and `J` have the same length `d`:

      Q0 = P0 + d·u0
      Q1 = P1 − d·u1
      |Q1 − Q0| = 2d
      J  = (Q0 + Q1)/2

- `J` is the same if the road is reversed.

![A biarc from P0 heading east to P1 heading north: the first piece rounds off the corner Q0, the second the corner Q1, and J is the midpoint of Q0–Q1, all four stretches d long](images/biarc.svg)

## Rules

- A section connects two different nodes that exist.
- Two nodes can be connected by more than one section.
- Nothing that is built changes its shape: no node moves, and no section is bent
  again. To change a road, it is removed and built again.
  - So the length of a section can be measured once, when it is created, and
    stored with it.
- The third point of an arc must not be in line with its ends, because then there
  is no circle through them.
- For a biarc:
  - `J` must not be on either end, so that both pieces have a length. If it is on
    an end, only one arc is left, and it is stored as that arc.
  - Each piece must follow the rule for arcs above.

### Removing

- When a section is removed, its end nodes stay, unless it was the last section
  of a node. That node is then removed too. So there is never a node without
  sections.
- A node can't be removed on its own. Removing a node means removing every
  section that meets it.
  - The node at the other end of one of these sections can lose its last section
    this way, and is then removed too.
  - It never goes further than that, because such a node had no other section.

## Relationship to other modules

- The model answers questions and carries out edits, but never decides what to
  edit. Snapping to the grid and joining to nearby nodes, for example, are done
  by the editing tools.
- Every edit raises a version counter, so other modules can see that the network
  has changed.
  - The counter doesn't say what changed, so after any edit, everything worked
    out from the network is out of date. That is enough to know when to rebuild.
- The model only stores the network and keeps it valid. Geometry math, queries,
  and edits that change several nodes and sections are outside it. Otherwise all
  code that touches roads would end up in this one place.
