# Network Rendering

## Scope

- How the views of the road network follow the model while it is edited.
- How the line of a section is turned into points that can be drawn.
- The wireframe: a simple drawing of the network as lines and points.
- Described elsewhere:
  - the road surface: `docs/road-surface.md`
  - highlights, and the preview of an edit: `docs/tools.md`. They are drawn in
    the same scene, but they belong to the tools.

## Following the model

- A view reads the road network and never edits it. Only the tools edit it.
- The network has a version number that changes with every edit. A view
  remembers the version it has drawn, compares it in every frame, and builds its
  drawing again when the two differ.
  - So the tools don't have to notify the views, and don't have to say what has
    changed.
  - There can be several views of the same network, and none of them has to know
    about the others.
  - While the network doesn't change, a view has almost nothing to do in a
    frame.

## The line of a section

- A straight is drawn as one line between its ends.
- An arc is drawn as a row of short straight pieces. None of them is further
  from the true arc than a fixed tolerance.
  - The tolerance is in meters and not in pixels, so the drawing depends only on
    the network. It doesn't have to be built again when the user zooms.
- A biarc is drawn as its two pieces, each as a straight or an arc, which meet
  at the join `J` (`docs/road-network.md`).
- Everything that draws such a line uses the same code and the same tolerance:
  the wireframe, the lane overlay, and the preview of an edit.
  - Otherwise a line drawn along a road could cut across its curves instead of
    following them.

## The wireframe

- The wireframe is a debug view, and it is switched off at the moment. `main.ts`
  doesn't add it to the scene.
  - The road surface now shows the network. The lines of the wireframe would
    cover its dashed centerline, so they are hidden in the view itself too.
- It draws every section as a line and every node as a point. A node that
  several sections share is one point.
- The lines and points are slightly above the ground. At the same height, they
  would flicker against the reference grid.
- They have a constant size on the screen, so zooming in doesn't make them
  thicker.

## Relationship to other modules

- The views are in `src/render/`. They turn the data of the core into Three.js
  objects, so the core doesn't have to know Three.js.
- `main.ts` owns the scene and the render loop, and updates the views in every
  frame.
- A view owns only its own objects in the scene and the GPU resources behind
  them. It releases these resources when it replaces them.
