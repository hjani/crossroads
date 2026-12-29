# Road Surface

## Scope

- Draws the road layout (`docs/road-layout.md`) as asphalt: a ribbon for each
  roadway, and a filled area for each junction.
- Described elsewhere:
  - how the ground is cut into triangles: `docs/road-tessellation.md`
  - what is painted on it: `docs/road-markings.md`
  - how it shows what a tool marks: `docs/part-states.md`.

## Ribbons

- The ribbon of a roadway of width `w` is the strip that reaches `w/2` to each
  side of its centerline.
- A roadway has the same kind of shape as its section. So the same code draws it,
  whether it is set back or not.

## Junctions

- Junctions have the same height and color as the ribbons. The two meet edge to
  edge, without overlapping.
- The arcs in an outline are broken into short straights here, not in the layout.
  The layout keeps the exact shapes.

## Limits

- The surface draws the layout as it is, even if the layout is wrong. That is
  never an error here.
- A roadway of negative length isn't drawn (`docs/road-layout.md`, Roadway).

## Relationship to other modules

- The surface reads the layout, and has no rules of its own for setbacks or
  junctions.
- It is a view of its own in `src/render/`, next to the wireframe
  (`docs/rendering.md`) and not a part of it.
  - The wireframe is switched off, because its lines would cover the dashed
    centerline.
- When the version of the network changes, the whole surface is built again.
  Nothing else makes this necessary: the layout is in meters, not in pixels, so
  zooming doesn't change it.
- It is drawn below all lines, so they stay visible on it.
- Its color is `EXISTING`, an asphalt gray.
