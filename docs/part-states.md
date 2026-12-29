# Part States

## Scope

- How the road surface shows what a tool says about its parts: for example
  that a road is selected, or that a planned road can't be built.
- How the layout of a plan is shown in place of the live one.
- Described elsewhere:
  - which parts a tool marks, and when: `docs/tools.md`
  - the road surface itself: `docs/road-surface.md`.

## Words used here

- **Part**: a junction (identified by its node) or a roadway (identified by
  its section).
- **State**: what a tool says about a part. There are five:
  - _aimed_: the cursor is over it
  - _selected_: the user picked it
  - _planned_: the edit would build it
  - _refused_: it is the reason why the edit can't be built
  - _hidden_: it isn't drawn, because something else is drawn in its place.
- **Live layout**: the layout of the network as it is now.
- **Speculative layout**: the layout as it would be after the planned edit
  (`docs/intersections.md`).

## One state shown per part

- A part can be in several states at once, but it shows only the highest one:

      hidden > refused > planned > selected > aimed

  - So the order in which a tool sets the states doesn't matter.
  - A plan always wins over aiming and selection.
  - When a state is taken off, the part shows the next highest one it is
    still in.
- A tool sets a state for all parts at once: it lists the parts that are in
  the state, and every other part is taken out of it.
  - Each state can change at its own time. For example, _aimed_ changes as the
    cursor moves, but _selected_ only on a click.
  - Setting a state to the same parts again is not a change, so nothing is
    redrawn.

## Drawn by the surface

- The shader of the road surface paints the state. There is no separate mesh
  over the road for it.
  - Two such meshes could overlap, and their tints would add up. This way a
    part always has one color.
- Every vertex of the surface stores the state of its part.
  - When a state changes, only this value is rewritten. The geometry of the
    surface is rebuilt only when the layout changes.
- A state is shown as a tint: its color (`STATE_COLOR`) is mixed over the
  finished surface, including the markings.
- A _hidden_ part isn't drawn at all.
- Turn arrows are separate meshes (`docs/road-markings.md`), but they show the
  state of their roadway in the same way: the tint is mixed over the finished
  arrow, and the arrow is hidden together with its roadway.
  - An arrow covers the surface under it instead of tinting it, so there is
    still only one tint at any point.
- The live surface keeps its states when it is rebuilt.
  - A state of a part that is no longer in the network has no effect.

## A plan in place of the live layout

- When a plan has a speculative layout, some parts are drawn from that, and
  the rest from the live layout. There are two surfaces:
  - The **plan surface** draws the speculative parts that the edit changes, or
    that break a rule.
  - The **live surface** draws everything else. The parts with the same ids are
    _hidden_ on it, and so are the sections that the edit removes.
- The parts of a layout never overlap and leave no gaps, so the two surfaces
  meet exactly at their edges.
  - They need no height offset or draw order between them, so they also look
    right with a tilted camera.
  - What the user sees is the road as it would be after the click.
- Only the planned road (`plannedRoadNodes`, `plannedRoadSections`) and the
  parts that break a rule are tinted. The other changed parts look like
  ordinary asphalt.
- The cost of drawing a plan depends on the size of the edit, not on the size
  of the network.

### Removed sections

- An edit removes the live sections that it cuts. They have no speculative
  part with the same id, so they have to be found separately:

      removedSections = { s ∈ live.sectionsAt(n) : s ∉ speculative.sectionsAt(n) },  n ∈ changedNodes

- This finds every removed section.
  - A cut section is replaced by new pieces from end to end, so both of its
    ends get a new section. This makes both ends changed nodes.
- An edit never removes a node, because a cut adds the new pieces before it
  removes the old section. So there are no removed nodes to look for.
- A new node isn't in the live network, so `live.sectionsAt(n)` is empty for
  it.

### Without a speculation

- Some plans are refused before a speculative layout is made, so there is
  nothing to show in place of the live one.
- Such a plan is drawn as a translucent band along its centerline, over the
  live surface.

## Relationship to other modules

- The states, their priority and the surface shader are in `src/render/`.
- `removedSections` belongs to the speculation, in `src/core/layout/`.
- The states of the live layout are kept in one shared object
  (`PartStates`). Tools write it, and the live surface reads it. `main.ts`
  creates it and gives it to both.
  - It has a version number that changes with the states, so the surface knows
    when to redraw. The network works the same way.
  - A tool clears it when it is created, so nothing stays marked from the
    previous tool.
- The plan surface has its own `PartStates`, because the same id can be in a
  different state there: _hidden_ on the live surface, and _planned_ on the
  plan surface.
