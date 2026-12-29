# Terrain

## Scope

- The ground that the world stands on: how far it reaches, and how it looks.

## The terrain

- It is a square, 16 km on each side, with the origin at its center.
  - The size is limited because the graphics card stores positions as 32-bit
    floats, which get less precise further from the origin. At the edge of the
    terrain they are still precise to about 1 mm.
- It is flat, at height zero.

## Drawing

- The terrain has one flat color.
- It is lit in the same way as the road, and the shadows of the cars fall on it
  (`docs/lighting.md`).
- It is drawn below everything else on the ground, including the reference grid.

## Relationship to other modules

- Its size is defined in `src/core/terrain/`, the layer after `geometry/`. This
  layer knows nothing of the road network.
- `src/render/` draws it, and `main.ts` adds it to the scene.
- The camera has to stay over the terrain. For this, `main.ts` gives the camera
  controls a function that moves a point to the nearest point on the terrain
  (`docs/camera-controls.md`).
