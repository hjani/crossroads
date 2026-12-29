# Road Markings

## Scope

- Describes the paint on the road surface (`docs/road-surface.md`):
  - an **edge line** along every curb
  - **lane marks**, which depend on the number of lanes
  - **crossings** (zebra crossings) and **turn arrows** at junctions.
- Every marking is white.
- Out of scope: stop lines.

## Symbols

- `w`: the width of the road.
- `ℓ`: the width of a line.
- `e`: the distance from the curb to the edge line.
- `v`: the width of a lane (`docs/lanes.md`).
- `D`: the depth of a crossing, along the road.
- `A`: the length of a turn arrow.
- `g`: the gap between a turn arrow and the crossing ahead of it.

![A roadway's end at a junction, to scale: edge lines e in from the curb, centerline dashes with period P′ and half a gap at the end, and a crossing D deep with bars across W](images/road-markings.svg)

## Edge lines

- An edge line is solid. It runs along every curb: on both sides of every roadway,
  and through the junctions.
- It is a distance `e` away from the curb, so that it isn't cut off by the edge of
  the mesh.

## Lane marks

- The lane marks of a roadway depend on the number of lanes each way in its road
  profile. Junctions have none.
- **1 lane each way**: a dashed centerline.
- **2 lanes each way**: a solid centerline, and a dashed divider on each side of
  it.
  - Every lane is `v` wide, so divider `i` is `i·v` from the centerline. This is
    measured between the middles of the lines.
  - The rest of the width, at the curb, isn't a lane but room for parking, for
    example. There is no line between it and the outer lane.
- **More lanes**: no lane marks, only edge lines and crossings.

## Fitted pattern

- A fitted pattern is a mark and a gap, repeated along a stretch. It is stretched
  a little, so that a whole number of periods fits exactly.
- `L` is the length of the stretch, and `P` the wanted period (a mark and a gap).
  The number of periods `n` and the real period `P'` are:

      n  = round(L / P)
      P' = L / n

- The more periods there are, the closer `P'` is to `P`:

      |P'/P − 1| ≤ 1/(2n)

- The mark is in the middle of its period, so there is half a gap at each end of
  the stretch.
- If `n = 0`, the stretch is too short, and there are no marks.

## Dash pattern

- The dashes of a lane mark are a fitted pattern along the roadway. `L` is the
  length of the roadway without its crossings.
- A dash is a fixed share `δ` of the period, so it is stretched with it.
- All dashed marks of a roadway use the same pattern, so the dashes of its
  dividers are side by side.
- The half gap at each end has two effects:
  - Where two roadways meet in a straight line, the two halves make one gap. So
    the pattern continues across the node.
  - Before a junction or a crossing, there is half a gap.

## Junction ends

- A **junction end** is an end of a roadway at a node where 3 or more sections
  meet. A dead end isn't one, and neither is a node where only two roads meet.
- Every junction end has a crossing and turn arrows, one after the other, if the
  roadway is long enough for them.
- This is decided for each end, so a roadway can have them at both ends, at one,
  or at none.

## Crossings

- A crossing starts exactly at the end of the roadway, and is `D` deep.
- There are no lane marks on it.
- A roadway shorter than `2D` has no crossings. Otherwise two crossings could
  overlap.
- The bars of a crossing run along the road. They are a fitted pattern across the
  road, between the two edge lines. The length of that stretch is:

      W = w − 2(e + ℓ)

- A bar is half of its period, so the bars are as wide as the gaps.

## Turn arrows

- A turn arrow shows which turns a lane can take at the junction ahead.
- Every lane that runs into a junction end has one. Every road is two-way, so
  every junction end has such lanes.
- The arrow shows the turns of the connections that leave its lane
  (`docs/lanes.md`): any of left, straight and right. That gives 7 different
  arrows.
  - An arrow is never empty, because every lane at a junction has a connection.
  - It never shows a U-turn, because a junction has none.

### Where they are

- The tip of the arrow is `g` before the crossing, and the arrow is `A` long.
- A roadway shorter than this has no turn arrows:

      2D + 2g + A

  - This leaves room for both crossings, and for the arrows at both ends. The
    arrows of the two ends are in opposite lanes, so they can be side by side,
    and `A` counts only once.
  - So an arrow always has a crossing ahead of it, and stays `g` away from both
    crossings.
- The arrows of neighboring lanes are on a line square to the road, like the edge
  of the crossing. To find the tip, take the centerline of the roadway at `D + g`
  from its end, and go sideways from there to the lane.
  - This is exact on arcs and biarcs too.
- An arrow is in the middle of its lane, and narrower than the lane. So it never
  touches the lane marks, and the dashes don't have to make room for it.

### Shape

![Four lanes, each with an arrow: straight; right, the shaft curving into a head pointing right; straight with a branch to the right; straight with a branch to each side. Dashed: the envelope each arrow fits in, A long](images/turn-arrows.svg)

- An arrow has a shaft that gets narrower from its tail, and a head for each turn.
- It is long along the road, like real road arrows, because drivers see it at a
  low angle.
- **Straight**: a head at the end of the shaft.
- **Turns only**: the end of the shaft curves into a head for each turn. That head
  is the straight one, turned by 90°. So it is long along the road, and short in
  the direction it points.
- **Straight and turns**: each turn is a branch with a smaller head. It leaves the
  shaft partway up, already at an angle.
- A left turn is a right turn mirrored.

### Drawn as meshes

- Turn arrows are not drawn by the shader of the surface, because they are single
  shapes, not a pattern along the road.
- There is one mesh for each kind of arrow, and it is drawn once for each arrow of
  that kind (instancing).
- The arrows have the same height as the surface. A depth offset draws them on top
  of it. A small difference in height wouldn't work when the camera is tilted.
- An arrow shows the state of its roadway (`docs/part-states.md`).

## Drawn in the shader

- All other markings have no geometry of their own. The fragment shader decides
  the color of every pixel of the surface, from values that the vertices carry.
  Between the vertices, these values are interpolated.

### What the vertices carry

- `side`: which edge of the roadway the vertex is on, `+1` or `−1`.
- `halfWidth`: `w/2`, the same for all vertices of a roadway. The width is only in
  this value, so roads can have different widths.
- `t`: the distance along the dashed stretch, in dash periods. `s` is the distance
  from the start of the roadway, and `c` is `D` if there is a crossing at the
  start, and otherwise 0:

      t = (s − c) / P'

- `k`: the distance across the road from the inner side of an edge line, in bar
  periods:

      k = (u + W/2) / P'

- `a`, `b`: the distances from the start and from the end of the roadway. If there
  is no crossing at that end, the value is very large. In a junction, both are
  very large.

The vertex shader works out one more value, the signed distance from the
centerline:

    u = side · halfWidth

- `k` depends linearly on `u`, so both are interpolated exactly.

### Which pixels are painted

    edge line:        e < halfWidth − |u| < e + ℓ
    on a crossing:    min(a, b) < D
    dashed:           |fract(t) − 0.5| < δ/2
    crossing bar:     on a crossing  and  |fract(k) − 0.5| < 1/4
                      and  halfWidth − |u| > e + ℓ

The lane marks depend on the number of lanes, and are never on a crossing:

    1 lane:   centerline dash   |u| < ℓ/2  and  dashed
    2 lanes:  centerline        |u| < ℓ/2
              divider dash      ||u| − v| < ℓ/2  and  dashed

- The period `P'` of a roadway is already in `t` and `k`, and its crossings are in
  `a` and `b`. So the only thing the shader has to know about a roadway is which
  lane marks it has.

## A program per lane marking

- There is one fragment shader for each kind of lane marks. Edge lines, crossings
  and part states are code that they share.
  - One shader for all of them would need a new branch for every new kind of road,
    like one-way roads or parking.
- Road profiles with the same marks share a shader, and so also a mesh.
- The vertices carry the same values for every kind of marks. So there is only one
  tessellation and one vertex shader.
- Junctions use the shader without lane marks.

## Follows the chords, not the arc

- An arc is drawn as a row of quads, so its edges are short straights (chords), not
  a real curve. The markings follow these chords.
- Values are linear inside a triangle, so a line of constant `u` is straight there.
  A quad on an arc is a symmetric trapezoid, so its two chords are parallel, and
  the lines of constant `u` are parallel to them. They have no kink at the
  diagonal of the quad.
- So a line always keeps exactly the same distance from the edge that is drawn.
  - If it followed the real arc instead, its distance from the drawn edge would
    change, by up to the tolerance of the tessellation.
- This has two costs. Both are far under a millimeter:
  - The lines are thinner by a factor `cos(α/2)`, where `α` is the angle that one
    quad covers. The reason is that the two chords are only `w·cos(α/2)` apart.
  - The end of a dash inside a quad is slightly slanted.

## Through junctions

- A junction is drawn as a strip of quads along its outline, `d₀` wide, and a fill
  (`docs/road-tessellation.md`).
- Each quad of the strip is drawn as if it were a slice of a road. Its vertices
  carry `side` and `halfWidth`, like those of a roadway, so the same rule draws the
  edge line. The values depend on what the outline piece `ab` borders:
  - **The end of a roadway**: `side · halfWidth` is the distance across that road,
    as if the road continued. So its edge lines cross the border without a break,
    and meet the lines along the curbs at the corners.
  - **A curb**: the quad is half of a road whose centerline is the piece moved
    inward by `d₀`:

        halfWidth = d₀
        side      = 1 on ab, 0 on the moved piece

    - An arc has one quad for each chord, so its line follows the chords, as on a
      roadway.
- `halfWidth` is the same at all vertices of a quad, so `u` is still a distance in
  meters. So `fwidth(u)` still gives the size of a pixel.
- In the fill, `side = 0` and `halfWidth = d₀`. So `halfWidth − |u|` is `d₀`
  everywhere, and there is no line.
  - `u` doesn't change there, so `fwidth(u)` is 0. The same is true for `fwidth(k)`
    in every junction. In WGSL the result of `x / 0` is undefined, so the shader
    never takes a pixel to be smaller than `10⁻⁶`.

## Zoom

- The edge of a line is smoothed over one pixel.
- A line that is thinner than a pixel fades out. Otherwise it would flicker.

## Relationship to other modules

- The road surface draws the markings in its own meshes, in `src/render/`. There is
  one mesh for each kind of lane marks, and one for the junctions.
- The dash pattern is worked out in `src/core/layout/`, from the length of the
  roadway.
- Turn arrows are placed in `src/core/lanes/`, from the connections of the lane
  graph. They are drawn in `src/render/`, next to the road surface.
  - `g` and `A` are in `src/core/layout/`, because they decide whether a roadway is
    long enough for arrows.
