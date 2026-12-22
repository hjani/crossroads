# Terrain

## Scope

- The ground the world stands on: how far it reaches, and how it looks.

## The terrain

- A square, 16 km on a side, centered on the origin.
  - A world has a size → positions on it stay precise in 32-bit floats:
    about 1 mm at the edge.
- Flat, at height zero.

## Drawing

- One flat color
- Lit like the road, and takes the cars' shadows (`docs/lighting.md`).
- Under everything drawn on the ground, the reference grid included.

## Relationship to other modules

- Its size: `src/core/terrain/`, the layer above `geometry/`. Knows
  nothing of the network.
- Drawn by `src/render/`, added to the scene by `main.ts`.
- Keeps the camera over it: `main.ts` gives the controls the terrain's
  clamp (`docs/camera-controls.md`).
