# Intersections

## Scope

- When a section is added, this finds where it crosses existing sections, cuts
  both at each crossing, and joins them at a shared node.
- It also decides whether the section can be built at all. Roads cover ground, so
  the junctions and roadways must not overlap after the edit, and they must stay
  within practical limits.
- Out of scope: how a junction looks, and how traffic moves through it. Here a
  junction is an ordinary node.

## Words used here

- **Crossing**: a point where the centerlines of two sections meet, and that
  isn't a node of both already.
- **Section plan**: what adding a section would do to the network: which sections
  are cut, and where the junctions are.
- **Speculative network**: a copy of the network with the plan applied to it.
- **Road plan**: the section plan together with the answer whether it can be
  built.
- **Refusal**: a plan that can't be built.

## What a crossing is

- Both sections are cut at the crossing, and the new node there is an ordinary
  node.
- Two sections can cross several times, like a straight across a bend, or two
  curves. Each crossing becomes a junction, and the existing section is cut at
  every one of them.
- Two sections that already share a node don't cross at that node. This is the
  case for roads drawn end to end, or a road started from a node. They can still
  cross somewhere else.
- If two sections lie on top of each other, they don't meet in a single point, so
  that is not a crossing. A road drawn on top of another stays a second road.
- If two sections only touch, they do meet in a single point, so that is a
  crossing. A road is never refused because the angle is too small, only because
  the pieces come out too short (Practical limits).
- Only centerlines count. Two wide roads can overlap without their centerlines
  meeting, and that is not a crossing. So the width of a road never creates a
  junction, but it can be the reason for a refusal.

## Plan, speculate, clear, then apply

- Crossings are looked for only when a section is added, because nothing else can
  create one. The whole network is never searched.
- There are four steps:
  1. **Plan**: work out which sections are cut and where the junctions are, as a
     section plan. This doesn't know how wide roads are, and doesn't change the
     network.
  2. **Speculate**: lay out the network as the plan would leave it (The
     speculative network).
  3. **Clear**: decide whether the plan can be built, from the ground it would
     cover (Clearance, Practical limits). The section plan itself doesn't change.
  4. **Apply**: carry out the plan. Nothing new is decided here.
- Planning is in the network layer. Speculating and clearing are in the layout
  layer, because the width of roads belongs to the layout (`docs/road-layout.md`)
  and crossings don't.
- The layout layer runs the first three steps and returns a road plan. It has:
  - the section plan
  - whether it can be built
  - the speculative network it was checked on, unless it was refused before that
  - every node and section that breaks a rule, not only the first one.

### Refusals

- A road shape that can't have a roadway is refused before speculating. On a road
  of width `w`, that is an arc with a radius `≤ w/2`, because its inner edge
  doesn't exist.
- A refusal still has the whole section, and the junctions it would have made, so
  that it can be shown. But only a plan that can be built is sure to have
  something to build.
  - There is one exception: an arc whose third point is in line with its ends has
    no circle. Its refusal is the straight between the ends, without junctions.
- Either everything in a plan is built, or nothing is. A refusal always comes
  before anything is created, so nothing ever has to be undone.

### Using a plan

- A plan can be made without applying it. So a tool can show a preview while the
  section is still being dragged, and what is built is exactly what was shown.
- A plan is valid only for the network it was made on. If the network has changed
  since, applying the plan is an error, not a refusal, and nothing is built.

## The speculative network

- The speculative network is made by applying the plan to a copy of the real
  network, which is thrown away with the plan.
- Clearance is measured on the layout of this copy, never on the network as it is
  now.
- Because the plan is really applied, it is checked by the same rules that will
  run when it is built. Working out the result separately could give another
  answer.
- It is made once per plan. The clearing step and the preview of the tool both
  read it.
- Only the parts that the edit changes are laid out again. The others are the
  same in both networks, so they are read from the layout that already exists.
- An edit changes:
  - the junction at every point of the plan
  - the junction at both ends of every section it cuts. The cut makes the section
    shorter, so its setback there can change.
  - the roadway of every section that meets one of these junctions.
- A section that is cut no longer exists in the copy. Its pieces are there
  instead, so the new road is measured against those pieces.

## Clearance

- Two parts of the layout must not overlap. There are three kinds of pairs to
  check, where `R` is the radius of a junction's circle and `w` the width of a
  road.
- **Junction and junction.** Each junction is measured as a circle around its
  node, large enough to cover its outline. For nodes `N₁` and `N₂`:

      |N₁ − N₂| ≥ R₁ + R₂

  - The circle can be larger than the junction. So a layout that would just have
    fitted can be refused, but an overlap is never allowed.
- **Junction and roadway.** For a node `N` and the centerline of the roadway:

      distance(N, centerline) ≥ R + w/2

  - The distance is measured to the nearest point of the centerline, so the ends
    of the roadway count as round instead of square. This is on the safe side
    too.
  - It never refuses anything extra: the round end lies inside the circle of the
    junction at that end, and that circle is checked already.
- **Roadway and roadway.** For the two centerlines:

      distance(centerline₁, centerline₂) ≥ w₁/2 + w₂/2

  - For two straights, this adds nothing to the rule above. They are closest at
    an end of one of them, and the circle of the junction there reaches the other
    roadway first.
  - So it only matters where an arc bulges toward another roadway.
- Parts that share a node are not checked against each other, because they are
  meant to meet. The rules for junctions say how (`docs/road-layout.md`).
  - Near the node their roads would overlap, but the setbacks of the junction end
    the roadways before that.
- If any of these rules is broken, the plan can't be built.

![Three panels: two junctions whose circles stay R₁ + R₂ apart; a roadway whose centerline stays R + w/2 from a junction's node; two roadways whose centerlines stay w₁/2 + w₂/2 apart](images/clearance-rules.svg)

## Practical limits

- Some layouts don't overlap, but no real road would look like that. These limits
  are checked in the same step, on the same changed parts:
  - The circle of a junction has a radius of at most 25 m.
  - A junction covers its own node (`docs/road-layout.md`, Joins).
  - A roadway is at least 30 m long.
  - A roadway that is an arc has a radius of at least 10 m. In a biarc, this
    holds for each of its arcs.
- Parts that the edit doesn't change are not measured again.
- If any of these limits is broken, the plan can't be built.

## What a refusal names

- Every rule is checked to the end, so a refusal names every part that breaks
  one.
- The rules are checked in this order:
  1. practical limits
  2. junction and junction
  3. junction and roadway
  4. roadway and roadway.
- A part is named by only one rule. Once it has been named, the rules after that
  leave it out.
- Two roadways aren't checked against each other if each of them ends at a
  junction that is already named. Their conflict comes from those junctions.

## Tolerances

- Tolerances are in meters, never in pixels, because the result must not depend
  on the zoom. The grid has a fixed size for the same reason.
- **Two points within 1 cm are the same place.** So a crossing within 1 cm of a
  node, or of another crossing, is that point:
  - A road that ends on another road makes a T-junction, even if it doesn't end
    exactly on it.
  - A road drawn through a node uses that node.
  - A road across two roads that are 5 mm apart makes one junction that cuts all
    three (6 sections), not two nodes next to each other.
- This also holds for the ends of the new section. An end within 1 cm of a road
  is on that road, and cuts it.
- Points further apart than that are two places. Clearance then checks their
  junctions against each other.
- There is no minimum length here. Practical limits has one, for roadways.

## Splitting

- Both pieces of a cut section have the same kind of shape as before. A straight
  gives two straights, and an arc gives two arcs that follow the original bend.
- The pieces of an arc may not be on exactly the same circle. The node is where
  the tolerances put it, which can be slightly off the road, and each piece is
  the arc through its real ends. If two roads are 5 mm apart, for example, the
  second one gets a 5 mm kink.
  - This is far too small to see on a road section.
  - Moving the node onto the arc was rejected, because then the geometry would
    decide where junctions are.
- A biarc depends on where it is cut:
  - If it is cut on one of its pieces, that piece is split like an arc, and the
    other one stays. The result is an arc and a biarc.
  - If it is cut within 1 cm of `J`, the result is its two pieces, as they are.
  - The half that is still a biarc keeps `J`. If the node is slightly off the
    road, there can be a kink at `J`, just as small as the one above.

## Relationship to other modules

- Finding crossings and splitting are in `src/core/network/`, but outside
  `RoadNetwork`, and use only its public API.
  - One split makes several changes to the model (one node and two sections more,
    one section less), and the model only stores, it doesn't decide.
  - They know nothing about the width of roads.
- Speculating and clearance are in `src/core/layout/`. A tool asks the layout
  layer for a road plan, and if it can be built, applies its section plan.
- The geometry in `src/core/geometry/` knows nothing about the network, only
  about points and distances.
- Editing tools use this instead of adding a section directly. The tool chooses
  the ends and shows refusals, and this decides what happens in the network
  between them.
