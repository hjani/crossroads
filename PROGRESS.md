# CrossRoads — Progress

Quick status for picking up where we left.

## Milestones

### M0 — Scaffold
- [x] `package.json` created
- [x] `npm install` (vite, typescript, three, @types/three)
- [x] `tsconfig.json`
- [x] `index.html` + Vite entry
- [x] `src/main.ts` — hello Three.js scene (renderer, orthographic camera, render loop, resize handling)
- [x] `npm run dev` verified in browser
- [x] `CLAUDE.md` written
- [x] git repo initialized
- [x] `docs/camera-controls.md` design note
- [x] camera pan/zoom (mouse, touchpad, keyboard)

### M1 — Straight sections
- [x] `docs/road-network.md` design note
- [x] core data model (nodes/edges)
- [x] click-to-place straight sections
- [x] snap to existing nodes, so sections can be joined (input layer, independent of grid snapping)
- [x] `docs/rendering.md` design note
- [x] wireframe rendering
- [x] grid snapping, with Ctrl held to place a point unsnapped (input
      layer, not baked into model)

### M2 — Intersections
- [x] `docs/intersections.md` design note
- [x] line–line crossing detection
- [x] split sections / insert shared node
- [x] render intersection points — a junction is an ordinary node, so
      `NetworkView` already draws it
- [x] split the edit in two: one call plans it, another applies a plan.
      The plan is immutable and says whether it can be built, so applying
      one implements it rather than re-deciding it — and the tool can ask
      the same question a move earlier, to show what a click would do
- [x] mark every junction the section in progress would create, so the
      whole edit is visible before it is committed — in a color that
      separates a node about to be made from one already there
- [x] show an unfeasible edit in the preview (rubber band in red), so a
      refused section says why nothing happened instead of being silent.
      A refused plan carries its chain, so the preview draws the section
      that was turned down rather than going blank

### M3 — Editing UI
- [x] `docs/ui.md` design note — the controls around the view are a layer
      the project does not have yet: DOM over the canvas rather than
      widgets in the scene, in its own `src/ui/`, so `src/render/` stays
      about the network
- [x] tool palette: a panel of buttons over the canvas, one per tool,
      marking the one that is selected. An entry whose tool does not exist
      yet shows its place and refuses to be picked
- [x] hand the palette the tools: clicking an entry is
      `ToolManager.setActiveTool`, and the palette picks the tool at
      startup, where `main.ts` used to hardcode the one tool there is
- [x] selection tool: click a section to select it, highlighting it and
      the nodes at either end
- [x] click a node to select that instead, highlighting it and every
      section meeting it — but not the nodes at those sections' far ends,
      which are not part of what is selected
- [x] Delete removes the selection: a section on its own, or a node
      together with every section meeting it. Removing the sections is
      the whole of it either way, since `RoadNetwork` discards a node the
      moment its last section leaves

### M4 — Curved sections
- [x] circular-arc section type
- [x] render arc sections, before there is any way to place one by hand —
      an arc is tessellated to a polyline fine enough that no piece strays
      further from the curve than a tolerance in meters, and `main.ts`
      seeds a few so there is something to look at until a tool can place
      one
- [x] select an arc — picking measures against the arc's circle rather than
      the chords it is drawn with, and the marks follow the same shape the
      section is drawn in
- [x] arcs that cross: line–arc and arc–arc intersections, and a cut that
      leaves two arcs rather than two straights
- [x] interactive placement / curvature control

### M5 — Section placement usability

Place sections with less aiming: start one anywhere on the network, and
let the tool work out the curve.

- [x] start or end a section on an existing road, not only on a node. An
      end within a centimeter of a road cuts it; the tools weld onto a road
      within the pick radius, rounded to where it crosses a grid line
- [x] `docs/tools.md` — design note for the smart arc tool (reasoning in
      `docs/ideas/smart-arc.md`), written once the workflow had settled
- [x] smart arc tool: click a node and mark the natural directions a road
      could leave it by, one per section meeting it. No plan yet
- [x] add bisector directions, for branching into the gap between two
      roads
- [x] add perpendicular directions: a pair per section meeting the node,
      so a road can branch off any junction at a right angle
- [x] directions at a start placed on a road rather than a node: the
      road's heading there forward and back, plus the two perpendiculars
- [x] core: the arc through a point, a direction there, and a second point
- [x] place the second point and plan a section per direction, dropping
      the ones that turn further than three quarters of a circle. Full
      `SectionPlan`s, drawn with their junction marks and refusals, but
      passive — nothing is built yet
- [x] choose the direction with a flick: where the cursor first leaves a
      capture circle around the start, wider than the pick radius, locks
      the direction aimed most nearly that way. Only that one is planned
      from then on, out to the cursor, and it plans nothing where it would
      turn too far. The lock is released back inside the pick radius, not
      the capture circle, so a short section keeps its flick. Every
      direction's plan is still there as a debug view, toggled with C
- [x] click to build the planned arc, instead of fixing the far end. It
      chains like the straight tool: the far end starts the next arc, whose
      continuing direction is the tangent of the one just built
- [x] start on open ground, which offers no direction: the flick keeps its
      own heading, rounded to 15°. Replaces fitting the arc to the cursor
      path

### M6 — Backlog cleanup

Deferred cleanups the ribbons would make worse — more layers, more colors,
more drawn on every pointer move — plus the plan version check.

- [x] one named set of ground-plane layer offsets (`src/render/layers.ts`),
      replacing the heights each drawable picked for itself
- [x] the same for the colors (`src/render/colors.ts`). **Color says what
      state something is in; shape, size and layer say what kind of thing
      it is**, so the network's nodes and sections share one color. Five
      states:
      - `EXISTING` `0xdddddd` — the network as it is
      - `AIMED` `0xffdd44` — hovered: what a click would interact with
      - `SELECTED` `0x66ccff` — the selection of an existing item
      - `PLANNED` `0x66ee88` — what the edit would create
      - `REFUSED` `0xff5555` — what it would create, and will not

      The arc tool's chord and control-point marks were dropped rather than
      kept in an in-progress color of their own. Scene colors only —
      `src/ui/toolPalette.css` is a different layer in a different medium
- [x] hover the road an end would weld onto, in every section tool. Each
      tool tells a `SectionHighlight` what to mark, since selecting and
      welding pick by different rules
- [x] stamp `network.version` on a plan and check it before applying, so a
      plan made against a network that has since changed is caught rather
      than half-built. Nothing plans further ahead than the click that
      applies it today; the moment something does — undo, a plan held
      across a tool switch, anything else editing the network — the ids in
      an old plan are already someone else's. A mismatch is a caller bug,
      so it throws rather than refusing: the plan said it was buildable
- [x] stop re-tessellating and rebuilding the aimed mark on every pointer
      move, when it is usually the same section as the move before.
      `SectionHighlight` keeps what it last drew and skips the rebuild for
      the same ids on the same `network.version`

### M7 — Two-lane visuals (stretch)

Roads as single-color ribbons, 8 m wide (a global constant), set back at
junctions and joined there by junction polygons. Visuals only — edits are
still planned as if roads had no width. Geometry:
`docs/ideas/junction-polygon.md`.

- [x] `docs/road-surface.md` design note: how ribbons, setbacks and junction
      polygons fit the architecture. The geometry is linked, not repeated
- [x] rename `tessellate` / `polylineBetween` to `centerline` /
      `centerlineBetween` — a ribbon is a second way to draw a section, not a
      replacement for the line
- [x] draw straight sections as ribbons, overlapping at nodes; arcs not drawn
      yet. The whole mesh is rebuilt when `network.version` changes.
      `EXISTING` becomes an asphalt gray
- [x] draw arcs as ribbons, tessellated along the outer edge; the inner edge
      reuses its angles. `tessellate.ts` cuts every section into slices
      across the road, and the view only fills triangles between them. The
      surface is double-sided, so triangle winding doesn't matter
- [x] `docs/road-layout.md` design note: the network on the ground, a
      junction per node and a roadway per section, derived from the network
      and cached by `RoadLayout`. `docs/road-surface.md` now only draws it
- [x] set straight sections back at junctions, as if no arc were there. The
      setbacks are core geometry, with tests
- [x] set back at junctions with arcs too. Every gap goes through one path:
      cross the two gap-side edges, taken whole (lines, or circles around an
      arc's center). Legs leaving the same way are ordered by curvature.
      Where a network can't be drawn right, the reason is logged
- [x] junction polygon over gaps under 180°. A `Junction` keeps its gaps,
      each with the corner point its edges cross at, and walks them into a
      closed ring of outline pieces; `RoadSurfaceView` fans that from the
      node. A wider gap is closed by a straight between the two corners,
      until the round join replaces it
- [x] round join over gaps wider than 180°
- [x] `RoadLayout` (`docs/road-layout.md`); `RoadSurfaceView` reads through it.
      A junction is worked out once per edit rather than once per reader, and
      the roadways are cut by the very junctions drawn beside them

### M8 — Inspect tool

Roads cover ground now, so picking them by their centerline aims at
something that is no longer what the user sees. Picking goes by the area a
road covers, says so with an outline rather than a wireframe, and the tool
becomes Inspect, with a panel saying what the selected thing is.

- [x] rename the selection tool to Inspect, its class and its palette entry
- [x] `docs/ui.md`: the inspect panel, a second DOM panel, shown while
      Inspect is active
- [x] the panel itself: holding placeholder content. `.panel` in
      `src/ui/panel.css` carries the look both panels share; each panel's
      own stylesheet keeps where it sits and how it lays its contents out
- [x] a selected section in the panel: its id, its length from node to node,
      its roadway's length, and the radius
- [x] a selected node: its id and how many sections meet it
- [x] pick by area: a click inside a roadway picks that section, a click
      inside a junction picks that node
- [x] keep current logic that within some pixel distance of a road wireframe
      or junction point, they can be always selected, even when zoomed out
- [x] outline what is selected instead of marking its centerline: a section's
      roadway, a node's junction. Hovered and selected alike. Whether a
      translucent fill goes inside the outline is open, and so is whether a
      selected junction still reaches out to the sections meeting it, as the
      wireframe mark does today
- [x] `docs/tools.md`: rewrite `## Selection` as `## Inspect` — the tool's
      name, picking by area, outlines instead of centerline marks. Left to
      the end, since every step above changes what the section says

### M9 — Planning using road width

Edits account for road width, and refuse what M7 can only draw wrong — such
as a road too short for the setbacks at its two ends.

- [x] minimum arc radius of 10 m, global. Fits the 8 m road; once width can
      vary, `max(10 m, w/2)`
- [x] section tools weld by area, in Inspect's order: a node within the pick
      radius, then the part containing the click (a junction welds to its
      node, a roadway onto its section), then a section within the radius. A
      weld onto a roadway still lands on its centerline
- [x] draw a planned section as a band `w` wide rather than a thin line, so
      the preview covers the ground the road will
- [x] `docs/intersections.md` rewritten for width: the three pairings
      (junction–junction, junction–roadway, roadway–roadway), the circle a
      junction is measured by, why parts sharing a node or a section are
      exempt, and the verdict composed in the layout layer.
      `docs/road-layout.md` loses its "planned as if roads had no width" line
- [x] the clearing step, measured on the speculative network. First rule:
      a section too short for the setbacks at its two ends is refused. The
      1 m minimum goes
- [x] a junction's bounding circle, and two junctions may not overlap. Only the changed parts are laid out speculatively — the
      plan's points, the far ends of the sections it cuts, and the roadways
      meeting them; the rest comes from the live layout
- [x] a roadway may not run into a junction it does not meet
- [x] two roadways may not overlap: centerlines at least `w` apart, straight
      or curved — segment–segment, segment–arc, arc–arc (core geometry, with
      tests)
- [x] add more clearance rules for real-life practical limits:
        - max setback length to limit junction sizes (or max junction radius 25m)
        - min roadway length: 30m
- [x] preview from the speculative layout instead of the band: the junctions
      and roadways the edit would really make
- [x] the parts a refusal is about: the road plan lists the node and section ids
      taking part in a violation.
- [x] the preview tints only the parts that are either part of the new road
      (its own pieces and the junctions at its points) or in violation — not
      every part the speculation changed
- [x] the reported number violations should be limited: one problematic part
      should be reported only once

### M10 — Road markings

Solid 10 cm lines along both edges of the road, set in from the edge by
their own width, and a dashed centerline: 1 m dash, 1 m gap.

- [x] `docs/road-markings.md` design note: what is marked, the values each
      vertex carries (`u` across the road, `t` along it), and why the lines
      follow the chords rather than the true arc
- [x] swap `RoadSurfaceView`'s `MeshBasicMaterial` for a `ShaderMaterial`
      that paints the same flat color. Nothing changes on screen; the point
      is a vertex and a fragment shader of our own, and a color passed in as
      a uniform
- [x] `u`, the signed distance from the centerline, as a vertex attribute:
      `±w/2` at every roadway vertex. Shown for now as a color gradient
      across the road, to see the interpolation at work
- [x] solid edge lines on roadways: `0.1 < w/2 − |u| < 0.2`, a 10 cm gap
      and then the 10 cm line. Junctions stay unmarked, so the lines stop at
      the roadway ends
- [x] smooth line edges over `fwidth(u)`, and fade a line out once it is
      thinner than a pixel, so zooming out doesn't make it shimmer
- [x] core: dashes per roadway, with tests. A whole number of periods,
      `n = round(L / 2 m)`, stretched to fit exactly, with half a gap at
      each end so two roadways meeting at a 180° join continue the pattern.
      No dashes on a roadway too short for one
- [x] the dashed centerline: `t = s / P'` as a vertex attribute, computed on
      the CPU, and the shader draws the middle half of each period
- [x] edge lines around junctions: an outline piece says whether it is curb
      or the opening a roadway attaches to, and each fan triangle carries
      `e`, its distance to its own curb chord. Same inset: `0.1 < e < 0.2`

### M11 — Part states

One state per part (aimed, selected, planned, refused), painted by the
surface itself instead of stacked overlays, and a plan shown as the road
after the click.

- [x] `docs/part-states.md` design note: one state per part, painted by the
      surface shader, and a plan's changed region swapped in for the live one
- [x] the surface shows part states: hover, selection and weld target tint
      the live surface instead of overlays, the plan outranks them → no more
      lime where a hovered junction is also planned
- [x] the plan swaps its changed region in: the speculative parts drawn in
      place of the live ones (`removedSections` in core, with tests), no
      overlap between the two surfaces
- [ ] one overlay for dots and lines: `NodeHighlight` merged into
      `RoadNetworkHighlight`, with a mark for a place that has no node

### M12 — Lanes

Roads know how many lanes run each way, and are marked to match. Visuals
only for now.

- [x] `docs/road-network.md`, `docs/road-markings.md`: road profile, lane
      marks by lane count
- [x] `RoadProfile` replaces `width` on `Section`, the plan and
      `SectionSettings`, shared by the pieces of a cut
- [x] "two lanes" builds 2×2 lanes, marked by a fragment shader per lane
      layout; `state` becomes a `flat varying`

### M13 — Connector

A road that meets roads smoothly at both ends: a biarc, two arcs tangent at
their join `J`, as one section.

- [x] design notes: `road-network.md`, `road-layout.md`,
      `intersections.md`, `tools.md`
- [x] core: the biarc through two points and their directions, with tests
  - `J` chosen automatically
  - new picture: `biarc.svg`
- [x] biarc section type, laid out and drawn
  - stored as `J` + two `LineGeometry`s, validated when added
  - length, nearest points, crossing detection
  - junction legs, setbacks, ribbon, dashes
  - seeded in `main.ts`
  - picture: biarc panel in `roadway-tessellation.svg`
- [x] inspect a biarc: picking, both radii in the panel
  - `sectionRadius` replaced by `sectionRadii`, one per arc
- [x] cutting a biarc: arc + biarc, or two arcs at `J`
  - `subLineGeometry` for biarcs → `planSection` can plan a biarc at all
  - lifts `planSection`'s refusal to cut one
- [x] Connector tool: plan on weld, nothing built
  - palette entry
  - arrival direction recorded when the far end welds
  - new picture: `connector.svg`
- [x] Connector tool: a click builds, the run continues

### M14 — Lane graph

Lanes along roadways and connections across junctions, derived from the
layout and drawn as a debug overlay. No cars, conflicts or routing;
crossings ignored. Ideas: `docs/ideas/lanes.md`.

- [x] `docs/lanes.md` design note: lanes, their ids, connections, and the
      rule for which lanes connect
- [x] core: a roadway's lanes by its profile — its centerline offset
      (straight, arc, biarc), ids `(section, ±i)`. The inner lane width
      moves to core; the lane marks shader reads it from there. With tests
- [x] lane overlay: lanes drawn over the surface, their ends marked to show
      direction. Live network only
- [x] view options panel (`docs/ui.md`): one checkbox, show lanes
- [x] core: which lanes connect at a junction, drawn as straight chords.
      Every incoming lane to every outgoing one, each connection classified
      as straight on, left, right or U-turn. With tests
- [x] fewer connections: which lanes of one road connect to which lanes of
      another, instead of every one to every one. Rules decided when planned
- [x] connection shape, split further when planned
- [x] experiment with lane direction arrows at the end of the lanes
- [x] pictures for `docs/lanes.md`, drawn by `scripts/docs-images/`

### M15 — Traffic

Cars driving to random destinations, without handling junction conflicts.

- [x] `docs/routing.md` design note: the route between two points on the
      network, found by A* over sections driven one way
- [x] core: `SectionLocation`, `RoadNetworkRoute`, and the pathfinder: two
      free points → the shortest route. With tests
- [x] turn penalty: of equally short routes, the one with fewer turns wins.
      Proportional to the angle at the node, left dearer than right
- [x] `docs/simulation.md`, `docs/traffic.md` design notes: a fixed-step
      clock that steps registered components; cars on paths along section
      centerlines, respawned on arrival, cleared on an edit
- [x] core: a route's path along the section centerlines, and a car moving
      along it. With tests
- [x] one car on screen: the clock in `main.ts`, cars drawn as instanced
      boxes
- [x] `N` cars with random destinations, replaced on arrival, all cleared
      on an edit. Seeded generator
- [x] lanes: cars drive the lane graph instead of the centerlines, lanes
      picked backward from the goal so no lane change is needed
- [x] driving (`docs/driving.md`): cars start from rest, slow for curves in
      time and stop at the goal. A speed limit per line from sideways
      acceleration, and a speed profile per path
- [x] more realistic turning (bicycle model): the front axle follows
      the path, the rear trails a wheelbase behind and cuts inside in curves.
      The rear axle is kept and moved each step → `traffic.md`'s "position
      and heading are not kept" goes
- [x] design notes: `vehicle.md`, new (the vehicle type; the vehicle and
      turning, moved there), `driving.md` (following, emergency braking),
      `traffic.md` (path parts, queues, waiting to enter)
- [x] vehicle type: `DrivingParameters` becomes `VehicleType`, with the
      body's length and width; each car drawn at its type's size
- [x] core: the gap ahead of each car, from a queue per lane and per
      connection, changed only when a bumper crosses a border. With tests
- [x] car following: a car keeps its distance behind the car ahead on its
      path, slowing and stopping instead of driving through it. Paths that
      cross or merge are left out
- [x] emergency braking: the speed falls at most at `b_max`, and a car never
      drives through the one ahead — snapped to its bumper instead
- [x] spawn only into free space: room ahead, and every car behind can still
      stop at `b`
- [x] a new car with no room waits at its start, tried again every step;
      waiting cars count toward `N`

### M16 — Graphics revamp

The scene seen from any angle, in perspective, lit and shadowed.

- [x] new camera system: an orbital perspective camera instead of the
      orthographic one, and the tools updated to work with it
- [x] 3D models, for the cars for now (instanced boxes today)
  - [x] the model drawn instead of the box: Kenney's sedan-sports
  - [x] front wheels steer
- [x] lighting: a sun and a sky light (`docs/lighting.md`); the cars lit by
      their model's own material, the road still unlit
- [x] switch from WebGLRenderer to WebGPURenderer
- [x] shadows
- [x] terrain: a flat 16 km square, lit and taking the cars' shadows
      (`docs/terrain.md`)
- [x] camera kept over the terrain
- [x] sky: a gradient background, hazy at the horizon, brighter toward the
      sun (`docs/lighting.md`)
- [x] haze: a fog layer near the ground, in the sky's color
      (`docs/lighting.md`)

### M17 — Junction control

Junctions let cars through in groups, so queues can speed up and cars no
longer drive through each other.

- [x] design notes: `junction-control.md`, new; conflicts in `lanes.md`
- [x] core: which connections conflict. With tests
  - new picture: `lane-conflicts.svg`
- [x] lights: green for the turns a lane's first cars want, red when no more
      cars are coming, or after 8 s if another lane is waiting. With tests
- [x] one controller per junction: cars check in when they get near, and out
      when they have left. With tests
  - new cars start with their whole body on their lane, never in a junction
- [x] room after the junction: a car drives in only if the lane it drives to
      has room for it. With tests
- [x] lights, simpler: green only for the turn a lane's first car wants, 15 s
      instead of 8, and only the longest-waiting lane holds others up. With
      tests
- [ ] lane overlay: a junction's connections in green or red

## Backlog

Wanted, but not part of a milestone yet.

- [ ] lanes: several roads of one turn at a junction (a Y, two lefts at
      different angles) can still cross. Split the group's window by
      angle, the sharper turn on the outer lanes
- [ ] rebuild only what changed in the road surface, and decide how the view
      learns what that is.
- [ ] level of detail for arc tessellation
- [ ] refuse a straight drawn between two points on the same straight road:
      both ends cut the road, and the new section lies on top of the piece
      between them. An arc does the same only if its control point lands on
      the road's own circle
- [ ] straight tool: offer the smart arc tool's directions at the start, and
      pull the section onto one when the cursor is close to it. Unlike an
      arc's, the far end then moves off the cursor, so it needs a guide drawn
      along the direction to show why
- [ ] evaluate a UI framework for `src/ui/`. The panels are hand-written
      DOM, which is fine while they issue commands and starts to hurt when
      one has to reflect model state that changes elsewhere — the first
      panel that displays a selection is when to look. Signal-based ones
      first (Solid, Svelte, or Preact signals): they track which values a
      piece of UI read and update only that, which is the nearest thing on
      the web to a WPF binding. The layer knows nothing of the network,
      Three.js or the tools, so the change would be confined to `src/ui/`
      and a few lines of `main.ts`
- [ ] the speculative network as an overlay over the real one, behind a
      storage seam inside `RoadNetwork`: nothing copied per plan, and it
      knows what the edit changed instead of the clearing step working it
      out. The seam is what keeps the write rules in one place — a
      hand-written second model could drift from `RoadNetwork`, and preview
      and commit would stop agreeing
- [ ] clearance on large networks: a bounding-box test before each pair's
      exact one, with the boxes cached per part in `RoadLayout`
- [ ] a refusal reason on `UnbuildableSectionPlan`, so a preview can say what
      the section conflicts with
- [ ] `planSection`: plan an arc within 1 cm of its chord as a straight.
- [ ] smart arc tool: an arc drawn from a junction welds onto another arc
      leaving that junction
- [ ] clearance: refuse roadways overlapping further out though their
      sections share a node
- [ ] a junction that fails to build fails the plan, and is displayed as
      something not random, if possible. E.g. an arc crossing a straight
      shallowly: on the gap just under 180°, the arc's curb bends away and
      never crosses the straight's, and a round join starts only at 180° →
      "never cross" logged, the gap left unjoined

## Deferred, probably to be dropped

Written down so the decision is not made again from scratch.

- empty now

## Deferred cleanups

Not blocking anything; do them when they start to bite.

- [ ] weigh a `SectionEndPlacer` class over `sectionPointPlacement.ts`'s
      functions: network, layout and viewport are threaded through every
      call. `toolHelpers.ts` wants a real home in the same pass
- [x] weigh `crossing.ts` owning where two shapes meet, not just the
      `Crossing` it already holds, instead of each pairing sitting in the
      module whose shape it names — segment–segment in `segment.ts`, the two
      involving an arc in `arc.ts`, and the dispatch between them in
      `queries.ts`. The cost is that `arc.ts` would have to publish `arcRun`
      and the angular helpers it keeps private, so the question is whether
      that representation is worth being part of the module's face
- [ ] decide how shallow a crossing is still a crossing — near-parallel
      sections currently cross like any other, and the junction they make
      moves a long way for a small change in either road
- [ ] stop rebuilding `SectionPlanView`'s geometry on every pointer move.
      Three buffers are disposed and reallocated each time the cursor
      moves, where `NodeHighlight` writes into a preallocated attribute and
      sets `needsUpdate`. The point count is not what costs — the per-move
      churn is, and a fixed-capacity attribute with `setDrawRange` would
      match the neighbors. It bites when a second thing starts redrawing
      per move, or on a machine where this one is already felt
- [ ] say "from +x toward +z" for angles and "right/left of `d`" for sides,
      instead of "counterclockwise" / "clockwise" (60 uses, 16 files). On
      screen +z points down, so the turn called counterclockwise shows
      clockwise, and `(−d.z, d.x)` is the right of `d` — `offsetLine` and
      `lanesOf` already call it that
