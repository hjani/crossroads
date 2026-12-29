# Camera Controls

## Scope

- Moving the view over the ground: panning, zooming and orbiting.
- Anything that acts on the road network, such as placing or selecting a
  section, belongs to the tools (`docs/tools.md`), even though they use the
  same mouse and keyboard.

## The camera's state

- The camera looks at a point on the ground, the **pivot**. Its position is
  given by four values and nothing else:
  - the pivot
  - the **distance** of the camera from the pivot
  - the **heading**: how far the camera is turned around the vertical
  - the **tilt**: the angle of the camera above the horizon, seen from the
    pivot.
- So the pivot is always at the center of the screen, and the horizon is always
  level.
- The pivot has to stay on the terrain (`docs/terrain.md`), so the user can't
  lose the map.
- The distance has a minimum and a maximum, for the same reason.
- The heading can be anything. After a full turn it starts over.
- The tilt goes from straight down to a lowest angle above the horizon.
  - Straight down is allowed, because a plain top view is useful for editing.
  - With a low tilt the horizon can be visible, so there may be no ground under
    the cursor. A gesture that needs a ground point does nothing there.

## Behavior

The controls should feel like Google Maps with its 3D view: the user pans and
zooms over the ground, and turns or tilts the view when needed.

| | Mouse | Touchpad | Keyboard |
| --- | --- | --- | --- |
| Pan | right-drag | two-finger scroll | arrow keys or WASD |
| Zoom | wheel | pinch | `+` and `-` |
| Orbit | middle-drag | Shift + two-finger scroll | `Q` and `E` turn, `R` and `F` tilt |

- A key works continuously while it is held. Its speed doesn't depend on the
  frame rate.

### Pan

- Panning moves the pivot over the ground. The distance, the heading and the
  tilt don't change.
- While dragging, the ground point that was grabbed stays under the cursor, at
  any zoom, heading and tilt.
  - The exception is the edge of the terrain. The pivot stops there, so the
    view stops too.
- The keys move along the directions of the screen: the up key moves toward
  what is at the top of the screen, whatever the heading is.

### Zoom

- Zooming moves the camera toward the pivot or away from it. The field of view
  never changes.
  - How strong the perspective looks depends on where the camera is. A narrower
    field of view would only enlarge the picture, so a close view would look
    flat.
- The wheel and the pinch zoom toward the cursor: the ground point under it
  stays under it.
  - If there is no ground under the cursor, they zoom toward the pivot.
  - At the edge of the terrain the pivot stops, as with panning, so the point
    can move away from the cursor.
- The keys always zoom toward the pivot.
- Every step changes the distance by the same proportion, so zooming feels the
  same from close and from far away.
- One notch of the wheel is about the same step in every browser.
  - Some browsers report the wheel in pixels and others in lines, so lines are
    converted to pixels first.

### Orbit

- Orbiting turns and tilts the camera around the pivot. The pivot and the
  distance don't change.
- Dragging sideways turns the view, and dragging up or down tilts it. The scene
  follows the hand.
  - Browsers start their own automatic scrolling on a middle click, so this is
    turned off.
- On a touchpad, Shift is needed because there is no middle button, and
  scrolling and pinching already have a meaning.
- `R` tilts toward straight down, and `F` toward the horizon.

## Relationship to other modules

- The controls are in `src/input/`. They change only the camera, and know
  nothing of the road network.
  - They know nothing of the terrain either. `main.ts` gives them a function
    that keeps the pivot in the allowed area.
- `main.ts` updates them once per frame through the `CameraControls` interface.
  - Everything else about them stays inside `src/input/`, so another style of
    navigation can replace them by changing only the line that creates them.
- The controls and `Viewport` share the camera, which is a perspective one:
  - The controls decide where the camera is and where it looks.
  - `Viewport` decides how it shows the world: the field of view, the aspect
    ratio and the clip range.
- When the window is resized, `main.ts` resizes the canvas and tells
  `Viewport` the new size. The controls aren't involved.
