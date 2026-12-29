# Editing Tools

## Scope

- Turns pointer input into edits of the road network. This covers the framework
  (which tool is active, and what input it gets) and the tools themselves.
- Described elsewhere:
  - moving the camera, which is always possible, whatever is being edited:
    `docs/camera-controls.md`
  - drawing the network: `docs/rendering.md`. Drawing the preview of an edit is
    part of this note.

## Words used here

- **Start** and **far end** of a section: the end that is placed first, and the
  end that is placed after it.
- **Welding**: placing an end on an existing node or section, so that the roads
  are joined.
- **Snapping**: rounding a position to the grid.
- **Pick radius**: how close the cursor must be to a node or a section, in pixels,
  to catch it.
- **Plan**: what an edit would do (`docs/intersections.md`).
- **Aimed**: what a click would act on.
- **Offered directions**: the directions in which a road would naturally leave a
  place (Placing a smart arc).

## What it does

- Exactly one tool is active at a time. It gets the pointer and key input, decides
  what the user meant, and edits the network. Nothing else edits the network.
- A tool gets presses, moves and releases separately, not as finished clicks. So a
  tool can also react to a drag, and the framework doesn't have to guess what the
  user is doing.
- The tool decides where a click lands. The model gets exactly the positions that
  the tool wants. So welding and snapping are done here, never in the model.

### Pixels and meters

- Input arrives in screen pixels, as the browser reports it. Every tool also gets
  the viewport (the camera and the canvas), which converts between pixels and
  positions on the ground. So this math is written only once.
- A tool uses the unit that fits the decision:
  - The end of a road is a position on the ground.
  - A pick radius or a drag threshold is in pixels, because it must not change with
    the zoom.
- In a tilted view, a pixel far away covers more ground than a pixel nearby. So a
  distance in pixels is converted to meters at the place where it is measured, not
  once for the whole screen.
- In a tilted view, the cursor can also be on the sky, where there is no ground. A
  tool ignores input there.

### Preview

- A tool can draw a preview of its edit, for example the section that is being
  drawn, or a marked node.
  - The preview is made only of scene decoration and part states
    (`docs/part-states.md`). It is thrown away when the edit is built or canceled,
    and never gets into the model.
- The preview shows what a click would do, not only where the cursor is. The tool
  makes the same plan for the preview as for the click. So the two can never
  disagree, and a refused edit is visible before the click.
- The preview draws the part of the network that the edit changes, as it would be
  after the edit (the speculative network, `docs/intersections.md`). It replaces
  the live one there.
  - The new road and every part that breaks a rule are tinted. The new road is its
    roadways, and the junctions at its points.
  - The rest is drawn plain, for example the two halves of a road that is cut.
  - A plan that is refused before speculating has no speculative network. A band as
    wide as the road is drawn along its centerline instead.
- A refused section doesn't disappear. It is still shown, but in another color.

### Marking a junction

- A junction can be very small, or cover no ground at all, so its tint may not be
  visible. That is why a tool also draws a ring around a junction that it marks, or
  around a place where a junction would be made.
- The ring is just outside a circle of radius `r` around the node:
  - for a junction, `r` is the radius of its bounding circle
  - for a place where nothing is built yet, `r = w/2`, where `w` is the width of the
    road.

### Keeping up with the view

- The camera can move at any time, also in the middle of an edit. This changes what
  is under the cursor, although the pointer hasn't moved. Pressing a modifier key
  can change the result too.
- So the framework calls the active tool after every input event, and after every
  change of the view. It tells the tool where the pointer was last seen, and which
  modifier keys are held.
- The framework only says that something has happened. The tool decides what to do,
  which is usually to draw its preview again.

### Switching tools

- When the user switches to another tool, the edit in progress is canceled and its
  preview is removed.
- A tool that isn't active leaves nothing behind, neither state nor geometry.

## Snapping

- The end of a section is placed in one of two ways:
  - **snapped**, which is the normal one
  - **unsnapped**, while the un-snap key is held.

To place an end, the tool first tries to weld it. The first match is used:

1. a node within the pick radius
2. the node of the junction that the cursor is in
3. the section of the roadway that the cursor is in
4. a section within the pick radius.

- An end that is welded to a section is always on its centerline:
  - Snapped: at the nearest place where the section crosses a grid line.
  - Unsnapped: at the nearest point of the section.
  - If that place is inside one of the section's own junctions, the end is welded
    to the node of that junction instead.
- An end that isn't welded is placed:
  - Snapped: at the nearest grid point.
  - Unsnapped: exactly at the cursor.
- The pick radius is in pixels, because it is about how close the cursor looks to a
  node. So a node is equally easy to hit at every zoom, and at every distance in a
  tilted view.
- The grid has a fixed size in meters. If it changed with the zoom, the same click
  would give different results in different views.

### End marks

- The place where a click would land is marked like a junction (Marking a
  junction). So the user sees a snap or a weld before clicking.
- The color of the mark is:
  - aimed, if the end would be welded
  - otherwise the color of the plan: planned or refused. If there is no plan yet, it
    is planned.
- An end that is already placed stays marked, in the color of the plan. It is no
  longer aimed, because there is nothing left to choose.
- The mark has the size of a new node, even on an existing junction. So its size
  doesn't change while the cursor moves. The junction could get another size
  anyway, once the plan is built.
- If a click would do nothing, there is no mark (Refusals).
- The tool draws these marks, not the preview, because the plan doesn't know which
  ends were welded.

### Refusals

- When an edit is refused, nothing is built, and the edit stays in progress. The
  user can click again in a place where it works. There are two kinds.

**The cursor is still at the start.** The tool refuses this itself:

- A section can't start and end in the same place. So while the cursor is within
  the pick radius of the start, there is no plan and no preview. This is how it
  differs from a section that breaks a rule, which is shown as refused.
- The distance is measured from the cursor, not from the place where the end would
  land. Zoomed far out, the pick radius of the start also covers other nodes. The
  end could then be welded to one of them, although the user hasn't aimed anywhere
  yet.
- This is the only length that the tool checks itself.
- Outside the pick radius, the end can still land on the start, for example on the
  same grid point. That section has no length, so there is nothing to build or to
  show either.

**The plan breaks a rule** (`docs/intersections.md`): the road is too short, for
example, or it overlaps another one.

- The preview shows the junctions and roadways that break a rule, in the refused
  color.

## Road width

- All section tools share one settings object. It says which kind of road they
  build: how wide it is, and how many lanes it has.

## Placing an arc

- An arc needs three clicks: its two ends, and then a point that it passes through.
  - The ends come first, so the last click only changes how the road bends. The arc
    goes through that point, so it always runs under the cursor.
- The third point isn't an end of the road:
  - It snaps to the grid like any other point, unless the un-snap key is held.
  - It is never welded, because it only gives the shape.
- Before the third point there is no plan yet, so only the ends are marked. After
  that, the plan is shown like any other.
- Three points in a line are refused, because there is no circle through them.
- Cancel removes the whole arc, not only the last point.

## Placing a smart arc

- An arc through three points meets other roads at whatever angle the points give.
  To get a smooth join, the user has to find the right place by eye.
- A smart arc gets its direction from its start instead. The join is smooth from
  the beginning, and only the far end has to be placed.

![A node where two roads meet, with the directions it offers drawn as rays; the cursor leaves the capture circle, the nearest ray is picked, and the arc leaves the node that way to the far end](images/smart-arc.svg)

### Choosing the direction

- The first click places the start, by the same rules as the end of any section.
- The start offers the directions in which a road would naturally leave it:
  - **At a node**: every road continued past the node, the middle of every gap
    between two roads, and square to every road.
  - **Along a section**: along the road both ways, and square to it.
  - **On open ground**: none.
- The user chooses one with a short, quick movement, a **flick**:
  - There is a capture circle around the start, larger than the pick radius. Where
    the cursor first leaves it, the offered direction nearest to that movement is
    chosen.
  - On open ground, the direction of the movement itself is used, rounded to 15°.
- The choice stays until the cursor is back within the pick radius. So it isn't lost
  if the far end is inside the capture circle, and short roads are possible.

### Building it

- From then on, the cursor is the far end. The road that leaves the start in the
  chosen direction and reaches the far end is planned and shown like any other
  edit.
  - Before a direction is chosen, there is no plan.
  - There is also none if the road would turn more than ¾ of a circle.
- A click builds the road, and its far end is the start of the next one. So a row of
  curves is joined smoothly, without aiming at any join.
- Cancel ends the row, and keeps what is already built.
- A debug view can show the plan for every offered direction, as centerlines only.

## Placing a connector

- A smart arc is a single circle, so it meets the road at its far end at whatever
  angle the circle has there. A connector is smooth at both ends. For that, it has
  to be a biarc instead of a single circle (`docs/road-network.md`, Biarcs).
- They are two tools, so that each has one clear promise:
  - A smart arc is one true circle, and arrives at any angle.
  - A connector is smooth at both ends, and has two arcs.

![Two kinks, each a node where two roads meet: at the start the directions on offer leave the node and the flick out of the capture circle picks one; at the far end the same kind of directions arrive at the node and the cursor's last stretch picks one; the connector is the biarc between them, its join J marked](images/connector.svg)

- The start works like that of a smart arc.
- If the far end is on open ground, there is no road to join, so the result is the
  same arc as a smart arc.
- If the far end is welded to a node or a section, the connector arrives there in
  the **arrival direction**. The next sections say how it is chosen.
- The tool chooses the join `J` of the biarc. The user has no control over it.
- There is no plan if the two arcs together would turn more than ¾ of a circle.
- A click builds the connector, and its far end is the start of the next one, as
  with a smart arc. Cancel works the same way too.

### First weld

- When the far end is first welded, the movement of the cursor chooses the arrival
  direction:
  - `h`: the heading of the cursor over its last stretch of movement.
  - `dᵢ`: the directions offered at the far end. They point away from it, so a road
    that arrives there runs in the direction `−dᵢ`.
  - The arrival direction is the `−dᵢ` nearest to `h`.
- `h` is the movement of the cursor itself, not of the weld point. On a road, the
  weld point slides along with the cursor, so every arrival would seem to be square
  to the road.
- The plan is made at once, so the next click can already build it.

### Sliding along

- While the far end stays welded and slides along, the arrival direction is kept.
  The movement isn't used again, so sliding changes only the place and not the
  angle.
- The angle to the road stays the same on the same section, and on another section
  that meets it at the node where the far end passes. So a square arrival stays
  square, along a curve and across a kink.
  - The angle is measured to one direction along the road, which continues through
    every node. It can't be measured to the `from → to` of each section, because
    that can be reversed from one section to the next.
- If the far end moves to a section that doesn't meet the last one, the offered
  direction nearest to the current arrival direction is used.

### Entering a junction

- When the far end enters a junction, the movement of the cursor chooses the
  direction again, as at a first weld.
- The angle to the last road is still remembered, for the road after the junction.
  So a square arrival is square again on the other side.

### Pulling away

- If the far end is no longer welded, the arrival direction is remembered until the
  cursor is further than the release distance (in pixels) from the last weld. So
  slipping off the road for a moment doesn't change the angle.
- After that it is forgotten, and the next weld is a first weld again.

## Inspect

- Inspect is a tool like the others, but it doesn't build anything. It shows what
  the cursor is on, and measures what is selected. Its only edit is to delete the
  selection.

### What a click selects

The first match is used:

1. a node within the pick radius
2. the part of the layout that the cursor is in: a junction selects its node, and a
   roadway its section
3. a section within the pick radius.

- Normally, the area under the cursor decides. The pick radius is for what has no
  area to click on:
  - A junction can cover no ground, for example where two roads meet in a straight
    line.
  - Zoomed far out, a road is thinner than a pixel.
- The order matters. The centerline of a section continues through the junction to
  its node. If sections were checked by distance first, they would take the clicks
  that are meant for the junction.
- This pick radius is a separate setting from the one for welding.
- What is selected depends on the network and the layout, never on what is drawn.
- What a click would select is marked before the click. The mark and the click use
  the same answer, so they can't disagree.
- A click on nothing clears the selection, and so does cancel.

### Marks

- The area of the marked thing is tinted: the junction of a node, or the roadway of
  a section. So the tint shows where a click selects it.
  - A node also gets a ring (Marking a junction), so it is visible even if its
    junction covers no ground.
- Aimed and selected things are marked in the same way, only in different colors.
- If the cursor is on the thing that is selected already, it isn't marked as aimed.
  - A section that meets the selected node is still marked, because a click there
    would change the selection.
- The selection belongs to the tool, so it is gone after switching tools.

### What the panel says

- For a node: its id, and how many sections meet it.
- For a section: its id, its length, the length of its roadway, and its radius. A
  straight has no radius, and a biarc has two, one for each arc.
- The panel itself is described in `docs/ui.md`. This tool decides what it shows.

### Deleting

- Delete removes the selection, and the nodes that would be left without sections:
  - For a section: the section, and each end node that had no other section.
  - For a node: every section that meets it, and each node at the other end that had
    no other section.
- Nothing else changes. If a junction loses a road and only two are left, its node
  stays, even if there is a kink.
- After that, nothing is selected. The tool checks again what is under the cursor,
  because that can change without the cursor moving.

## Input bindings

- Left button: the active tool.
- Right button: pan. The context menu of the browser is turned off.
- Middle button: orbit (`docs/camera-controls.md`).
- Escape: cancel the edit in progress.
- Delete or Backspace: delete the selection.
- Ctrl, held: place a point unsnapped. Welding still works.
- C: in the smart arc tool, show the plan for every offered direction (debug view).
- The view can be moved in the middle of an edit. For example, start a section, then
  pan, zoom or orbit, and then finish it.

## Relationship to other modules

- The tools are in `src/input/`, next to the camera controls. Both listen to the same
  canvas, and use different mouse buttons, so neither has to know about the other.
- The tools read and edit the core model only through its public API. The model
  doesn't know that there is a grid.
- Previews are Three.js objects. `src/render/` builds them, and the tool that shows
  them owns them.
