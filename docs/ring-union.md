# Ring union

## Scope

- Takes several shapes, and gives the ground that any of them covers as one
  outline.
- It is made for junctions, whose ground is put together from overlapping shapes
  (`docs/road-layout.md`, Three or more roads).
- It is pure geometry, and knows nothing about roads.

## Rings

![Four panels on three rings A, B and C. 1: the rings, each running counterclockwise; B overlaps A and shares part of its bottom edge, C sits left of A and shares its left edge. 2: the points where the pieces are cut. 3: which parts are kept and which dropped. 4: the chained result](images/ring-union.svg)

- A **ring** is a closed line around an area, given as a list of pieces.
- A **piece** says where it ends, and how it gets there: straight, or along an arc
  through a given point (its `via`).
  - It doesn't say where it starts, because that is always the end of the piece
    before it. The first piece starts at the end of the last one. So a ring is
    always closed.
- A ring runs counterclockwise, so the area is on the left when you walk along it.
- A ring doesn't cross itself.
- Every piece has a **tag** that says what it borders. The union passes tags on,
  and never looks at what they mean.
  - The outline of a junction, for example, is a ring whose tags say curb or
    roadway end (`docs/road-layout.md`, Outline).

## The union

- The result is one ring around all the ground that at least one of the input
  rings covers.
- Every piece of it is a part of an input piece, and has the tag of that piece.
- Where two rings share a stretch, the caller's merge rule chooses the tag.
- An arc stays an arc on the same circle, and is never broken into straights.
  - The exception is an arc that is nowhere further than `SAME_POINT_METERS` from
    the straight between its ends. It is treated as that straight.
  - The circle through three points that are nearly in line isn't accurate. Two
    copies of the same curb would become two different circles, and would cross
    each other at random places.
- Two points within `SAME_POINT_METERS` are the same place, as everywhere in the
  geometry.
- The result has only one outer ring. If that isn't enough, it is logged:
  - A hole that no ring covers is filled.
  - If the ground is in separate pieces, only the largest one is returned.

## How

The picture above shows these steps for the rings `A`, `B` and `C`.

1. **Split.** Each piece is cut wherever a piece of another ring crosses it or
   ends on it.
   - Ends are needed too, not only crossings. Without them, a stretch that two
     rings share wouldn't give the same part in both.
   - An arc is cut into arcs on the same circle, each with its `via` in the
     middle.
2. **Keep or drop.** Each part is compared with every other ring:
   - If the other ring has the same part, the two rings share this stretch. Every
     ring runs counterclockwise, so the direction says on which side the areas
     are:
     - Same direction: both areas are on the same side, so this is part of the
       outline. One of the two parts is kept.
     - Opposite directions: the two areas meet here, so this is a seam between
       them. Both parts are dropped.
   - Two parts are the same only if their ends and their middles are the same. It
     isn't enough that they are close, because next to a crossing, a short part
     is always close to the other ring.
   - Otherwise the middle of the part decides: it is dropped if it is inside
     another ring, and kept if it is outside all of them.
3. **Chain.** Starting from any part, the kept parts are put one after the other,
   until the ring is closed.
   - Normally, exactly one part starts where another one ends.
   - If two rings only touch at a point, several parts start there. The one that
     turns furthest to the right is used, because it stays on the outside.

- Whether a point is inside a ring is decided by counting how often a ray from it
  crosses the ring (the even–odd rule). Arcs count with their real circle.
  Picking a junction with the cursor works the same way.
- Every piece is compared with every other one. That is fast enough, because a
  junction has only a few.

## Relationship to other modules

- The ring union is in `src/core/geometry/`. It doesn't use the network, the
  layout or Three.js.
- The caller makes the rings, and provides the merge rule.
