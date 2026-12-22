# Lighting

## Scope

- The light the scene is drawn in: where it comes from, what it falls on,
  and the shadows it casts.
- The visible sky behind the scene, and the haze in front of what is far.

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

- The world is lit: terrain, roads, objects, props etc.
- Interface is unlit, drawn in its own colors
  - Overlays, grid, etc. unlit
  - Part-state tints (`docs/part-states.md`): tint applied over the lit road, not light
    applied to the tinted surface.

## Shadows

- Cast by the sun only.
  - The sky light comes from the whole sky → casts none.
- A shadow takes away the sun's light, not the sky's → shade is lit by the
  sky alone: darker and bluer, alike on the road and on a car's side.
- Who casts and receives:
  - Cars: both → on the road, on each other, on themselves.
  - Road surface and terrain: receive only.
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

## The visible sky

- The scene's background: a color for each direction looked along.
  - A direction, not a place → it doesn't move as the camera pans → smooth
    color only, no detail.
- Pale haze at the horizon, thinning upward into blue.
  - Thins fastest just above the horizon → the camera sees at most 7.5°
    above it, at its lowest tilt, and still sees the change.
- The haze is warmer and brighter toward the sun, in the sun's color.
  - Same direction as the sun light → the bright side of the sky is the
    side the shadows point away from.
  - The sun itself, 50° up, is never in view → not drawn.
- Below the horizon: haze only → seen past the terrain's edge.
- Unlit, colors set by eye.

## Haze

- A layer of haze near the ground, 1 km high.
- Fades what lies behind it toward the sky's color in that direction, sun
  glow included → the far ground melts into the sky just above the
  horizon, with no seam on any side.
- Only the part of a view that runs under the layer's top counts.
  - Looking down from above it → little haze → the top-down view stays
    clear at any zoom.
  - From inside it → the whole distance.
- Light, deepening slowly: two thirds hidden after 15 km of haze.
  - Grows with the distance, not its square → no wall of fog at one
    distance.
- Fades everything drawn in the scene, interface included.
  - Part-state tints excepted: laid over after it → they read the same at
    any distance.
  - The sky itself excepted: it is the haze's own color.

## Relationship to other modules

- In `src/render/`: the lights, added to the scene by `main.ts`, and the
  sky, set by it as the scene's background.
- The sun's direction and color: one module, shared by the sun light and
  the sky.
- The sky's color: one function, shared by the sky and the haze → retuning
  the sky retunes the haze with it.
- The haze reaches every material through the scene → no view needs to know
  about it.
- Each material decides whether it is lit, and each view whether its meshes
  cast and receive shadows → lit and unlit parts share one scene, and no
  view needs to know about the lights.
- The shadow range follows the view → the lights listen for the
  viewport's view changes.
- Drawing the cars: `docs/traffic.md`, Drawing. The road surface:
  `docs/road-surface.md`.
