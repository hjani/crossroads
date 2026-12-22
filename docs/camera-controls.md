# Camera Controls

## Scope

- Viewport navigation only: panning, zooming and orbiting the view of the
  ground.
- **Not** in scope: anything that acts on the road network (placing
  sections, selecting, dragging nodes). That is the tool layer, even though
  it shares the same pointer input.

## Architecture

- In `src/input/`. Knows nothing of the road network; only touches the
  camera.
- Behind a `CameraControls` abstraction that `main.ts` drives once per frame.
  - `main.ts` doesn't know which kind it holds → another navigation style
    (trackball, free 3D) can replace it with no changes outside
    `src/input/`.
- The camera is a perspective one.
  - Where it is and where it looks → the controls.
  - What it shows: field of view, aspect ratio, clip range → `Viewport`.
- Aspect ratio and canvas resizing stay with `main.ts`, not the controls.

## The camera's state

- A pivot on the ground, and the camera's distance, heading and tilt from
  it. Nothing else.
  - → it always looks at the pivot, which sits at the center of the screen
  - → it never rolls: the horizon, when shown, stays level
- Tilt: from straight down to a lowest angle above the horizon.
  - straight down is reachable → the plain top-down view stays available
    for editing
  - the horizon can show → a pixel may be over no ground; a gesture that
    needs a ground point there does nothing
- Heading: any; it wraps around.
- Pivot: on the terrain (`docs/terrain.md`) → the view can't be lost off
  the map.
  - Which points are allowed is given to the controls → they know nothing
    of the terrain.

## Behavior

Overall feel: Google Maps, with its 3D view: pan and zoom over the ground,
turn and tilt on demand.

**Pan**

- Moves the pivot over the ground; distance, heading and tilt stay.
- The point grabbed stays under the cursor for the whole drag, at any zoom,
  heading and tilt.
  - Except at the terrain's edge: the pivot stops there, and the view with
    it. A zoom about the cursor stops the same way.
- Mouse: right-drag.
- Touchpad: two-finger scroll.
- Keyboard: arrow keys and WASD, along the screen's directions: up moves
  toward what is at the top of the screen. Continuous while held; speed
  doesn't depend on frame rate.

**Zoom**

- Moves the camera toward or away from the pivot; the field of view never
  changes.
  - The camera's position sets how strong the perspective is. A narrower
    field of view only enlarges the picture → zoomed in from far away, the
    view would look flat.
- Mouse: wheel. Touchpad: pinch.
  - Toward the point under the cursor: that point stays under it.
  - Over no ground → toward the pivot.
- Keyboard: `+` and `-`, toward the pivot. Continuous while held, like
  keyboard pan.
- Clamped to a minimum and maximum distance → the view can't be lost.
- Each step is the same proportional change at any distance.
- A wheel notch is the same step in every browser, whether it reports the
  wheel in pixels or in lines.

**Orbit**

- Turns and tilts the camera around the pivot; the pivot and the distance
  stay.
- Mouse: middle-drag. Horizontal turns, vertical tilts; the scene follows
  the hand.
  - The browser's middle-click autoscroll is suppressed.
- Touchpad: Shift + two-finger scroll, as a middle-drag.
  - A touchpad has no middle button, and scroll and pinch are taken → a
    modifier picks orbit.
- Keyboard: `Q` and `E` turn, `R` and `F` tilt (`R` toward straight down).
  Continuous while held.
