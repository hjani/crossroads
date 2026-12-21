# Lighting

## Scope

- The light the scene is drawn in: where it comes from, what it falls on,
  and the shadows it casts.

## The lights

- Sun: a directional light, the same direction everywhere.
  - Fixed, 50° above the horizon.
  - Its compass direction about 30° off the world axes → a car on a road
    along an axis has its side and its front or back lit differently.
    - At 45°, two sides would be lit alike.
  - Warm white.
- Sky: a hemisphere light, for the light that doesn't come straight from
  the sun.
  - Pale blue from above, warm gray from below (light bounced off the
    ground).
  - A face gets a blend of the two by which way it points → in shade, a
    roof is lighter and bluer than a door.
    - Not a flat ambient light: every face turned from the sun would be
      equally bright → looks flat.
  - Strong enough that faces turned from the sun still show their shape and
    color.
- Strengths set by eye.

## What is lit

- The world is lit: cars, and the road surface with its markings.
  - The road surface: the live one and a plan's alike.
  - Markings are paint on the asphalt → lit with it.
  - The road is level ground → lit as facing straight up, whichever way its
    triangles wind.
- Interface is unlit, drawn in its own colors → reads the same however the
  light falls, in sun or in shade.
  - Overlays (highlights, lanes, arrows) and the grid.
  - Part-state tints (`docs/part-states.md`): laid over the lit road, not
    lit with it.
    - Lit, a selected road in a shadow would look like another state.

## Shadows

- Cast by the sun only.
  - The sky light comes from the whole sky → casts none.
- A shadow takes away the sun's light, not the sky's → shade is lit by the
  sky alone: darker and bluer, alike on the road and on a car's side.
- Who casts and receives:
  - Cars: both → on the road, on each other, on themselves.
  - Road surface: receives only.
    - Flat on the ground → nothing for it to shade.
  - Interface: neither.
- Sharp near the camera, coarser further away, none past a range.
  - Two cascades: the view cut by distance into a near and a far part, each
    with its own shadow map → the near one spreads the same texels over
    less ground.
  - The range scales with the camera's distance from the ground it looks at
    → zoomed in, the shadow maps cover little ground and are sharp; zoomed
    out, they cover more and are coarser.
  - Faded between the cascades and at the end of the range → no visible
    seam.
- Steady: a shadow edge doesn't crawl while the camera moves.
- Edges slightly soft, the same width everywhere.
  - Real sun shadows are nearly sharp: the sun is 0.5° wide → the soft edge
    grows about 1 cm per meter between caster and ground.

## Relationship to other modules

- In `src/render/`: the lights, added to the scene by `main.ts`.
- Each material decides whether it is lit, and each view whether its meshes
  cast and receive shadows → lit and unlit parts share one scene, and no
  view needs to know about the lights.
- The shadow range follows the view → the lights listen for the
  viewport's view changes.
- Drawing the cars: `docs/traffic.md`, Drawing. The road surface:
  `docs/road-surface.md`.
