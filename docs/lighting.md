# Lighting

## Scope

- The light the scene is drawn in: where it comes from and what it falls
  on.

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

- Cars: the model's own material.
- Road surface, overlays (highlights, lanes, arrows, the plan preview) and
  the grid: unlit, drawn in their own colors.
  - Overlays and grid are interface → they read the same however the light
    falls.

## Relationship to other modules

- In `src/render/`: the lights, added to the scene by `main.ts`.
- Each material decides whether it is lit → lit and unlit parts share one
  scene, and no view needs to know about the lights.
- Drawing the cars: `docs/traffic.md`, Drawing.
