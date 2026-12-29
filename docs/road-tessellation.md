# Road Tessellation

## Scope

- Describes how the road surface (`docs/road-surface.md`) cuts the outlines of
  the layout into triangles. The layout says what ground a part covers, and this
  says how that ground is cut up.
- The markings are drawn from values that the triangles carry
  (`docs/road-markings.md`). So the shape of the triangles decides where a
  marking can be drawn correctly.

## Roadways

- A roadway is cut into slices, square to the road. Between every two neighboring
  slices there is a quad, made of two triangles.
- **Straight**: it has a slice at each end, so it is one quad.
- **Arc**: both edges are circles around the center of the arc, and both are cut
  at the same angles. So each quad is symmetric about its middle.
  - The number of slices depends on the outer edge. With the same angle between
    slices, that is the edge where the straight pieces are furthest from the real
    curve.
- **Biarc**: each of its two pieces is cut like a straight or an arc. They share
  the slice at `J`.
  - Each arc has its own number of slices, so the quads of the two pieces can
    have different sizes.
- The two ends of a slice stay on the same curbs all along the road. Otherwise
  the ribbon would be twisted where they swap.
  - This is why the ends aren't called inner and outer. In an S-shaped biarc,
    those two swap sides at `J`.

![A straight roadway as one quad, an arc roadway as quads between slices along its radii, and an S-shaped biarc roadway as its two arcs' quads, sharing the slice at J](images/roadway-tessellation.svg)

## Junctions

- A junction has two parts:
  - The **strip** runs along the whole outline, and is `d₀` wide. The edge line is
    drawn in it.
  - The **fill** is the rest. No line is drawn in it.
- `d₀` reaches further in than the edge line does, so the whole line is in the
  strip.

![A junction as a thin strip along its outline, curb pieces and roadway ends colored apart, around an earcut fill](images/junction-tessellation.svg)

### Strip

- Every corner of the outline is moved inward along its bisector, until it is
  `d₀` from both lines that meet there.
  - At the end of a roadway, the line that counts is the edge of the road, not the
    cut across it. So the edge lines of the road continue straight into the
    junction.
- Between each piece of the outline and its moved copy there is one quad.
- Neighboring quads share the edge from a corner to its moved copy. That edge is
  the bisector, so their lines meet cleanly at any corner. The edge line is then
  exactly the outline, moved inward.
- If a piece is too short, its moved copy would run backward. The copy is then
  dropped: the moved lines of its neighbors meet directly, and the quad becomes a
  triangle.
  - This happens only next to a corner where the outline turns inward, for
    example where a narrower road meets a round join.

### Fill

- The moved outline is cut into triangles by earcut, the algorithm in Three.js.
- These triangles can be very thin. That does no harm, because no line is drawn
  in them.

### Not a fan from the node

- A simpler way would be a triangle from the node to each piece of the outline.
  It was rejected, because it draws the edge line wrong:
  - A triangle draws its piece of the line relative to its own base. If the
    triangle is very thin, that piece ends up far from the base.
  - Seen from the node, the inner curb of an arc is nearly edge-on, so the
    triangles there are very thin. The pieces of the line then don't meet.
  - Further along the arc, the triangles even flip, and cover grass.
