# Lighting

## Scope

- The light in the scene: where it comes from, what it falls on, and the shadows
  it makes.
- The sky that is visible behind the scene, and the haze that covers what is far
  away.
- Described elsewhere:
  - drawing the cars: `docs/traffic.md`, Drawing
  - the road surface: `docs/road-surface.md`.

## Words used here

- **Sun light**: the light that comes straight from the sun.
- **Sky light**: the light that comes from everywhere else, from the sky and
  from the ground.
- **Visible sky**: the picture of the sky behind the scene. It gives no light.
- **Interface**: what is drawn in the scene to help the user, such as the
  reference grid, the previews of the tools and the lane overlay.

## The lights

The strength of both lights was set by eye.

### Sun light

- It has the same direction everywhere (a directional light), and the direction
  never changes.
- The sun is 50° above the horizon.
- Seen from above, it is turned about 30° away from the axes of the world.
  - So when a car drives along an axis, its side and its front or back get
    different amounts of light. At 45° they would get the same amount, and the
    edge between them would be hard to see.
- Its color is a warm white.

### Sky light

- It is pale blue from above, and warm gray from below, like light reflected
  from the ground (a hemisphere light).
- Each face gets a mix of the two colors, depending on which way it points. So in
  the shade, a roof is lighter and bluer than a door.
  - With the same light from every direction, all faces turned away from the sun
    would be equally bright, and the car would look flat.
- It is strong enough to show the shape and the color of the faces that are
  turned away from the sun.

## What is lit

- The world is lit: the terrain, the roads and the cars.
- The interface is not lit. It is drawn in its own colors, the same in the sun
  and in the shade.
- The tint of a part state (`docs/part-states.md`) belongs to the interface too.
  The road is lit first, and the tint is mixed over the result.
  - So a tint looks the same in the sun and in the shade.

## Shadows

- Only the sun light makes shadows. The sky light comes from every direction, so
  it makes none.
- In a shadow, only the sun light is missing. The sky light is still there, so
  the shade is darker and bluer, both on the road and on the side of a car.
- What makes shadows, and what they fall on:
  - Cars make shadows. These fall on the ground, on other cars and on the car
    itself.
  - The road and the terrain don't make shadows, because they are flat. Shadows
    only fall on them.
  - The interface does neither.

### Sharpness and range

- Shadows are sharp near the camera and coarser further away. Beyond a certain
  range there are none.
- The range is split by distance into a near and a far part, and each has a
  shadow map of its own (two cascades).
  - Both maps have the same number of texels, but the near one covers less
    ground, so its shadows are sharper.
- The range is proportional to the distance between the camera and the ground
  point at the center of the view.
  - When zoomed in, the maps cover little ground, so the shadows are sharp. When
    zoomed out, they cover more ground and the shadows are coarser.
- The shadows fade from one part to the other, and at the end of the range, so no
  border is visible.

### Edges

- The edge of a shadow stays still while the camera moves. It must not flicker
  or crawl.
- Edges are slightly soft, and equally soft everywhere.
  - Real shadows of the sun are nearly sharp too. The sun is about 0.5° wide, so
    the soft edge is only about 1 cm wide for each meter between the object and
    its shadow.

## The visible sky

- The sky is the background of the scene. Its color depends only on the direction
  in which the camera looks, not on where the camera is.
  - So the sky doesn't move when the camera pans. Any detail in it, such as a
    cloud, would seem to move along with the camera, so it has only smooth
    colors.
- At the horizon the sky is a pale haze, and further up it becomes blue.
  - The color changes fastest just above the horizon. Even at its lowest tilt
    the camera sees only the first 7.5° above the horizon, and the change has to
    be visible there.
- The haze is brighter and warmer toward the sun, because it takes on the color
  of the sun.
  - The direction is the same as that of the sun light, so shadows point away
    from the bright side of the sky.
- The sun itself isn't drawn, because at 50° it is never in view.
- Below the horizon there is only the haze color. It can be seen past the edge
  of the terrain.
- The colors were set by eye.

## Haze

- There is a layer of haze over the ground, 1 km high. The longer the line of
  sight runs through it, the more it hides.
- What is behind the haze fades toward the color of the sky in the same
  direction, including the glow of the sun.
  - So the far ground blends into the sky just above the horizon, and no border
    is visible on any side.

### How much it hides

- Symbols:
  - `d`: the distance from the camera to the point it sees
  - `h`: the height of the camera
  - `p`: the height of the point
  - `H = 1 km`: the height of the layer
  - `L = 15 km`: how quickly the haze gets denser with distance.
- The share of the line of sight that is inside the layer:

      u = (H − p) / (h − p),  limited to 0 … 1

  - When the camera is inside the layer, this is the whole line: `u = 1`.
  - When the camera looks straight down from above the layer, the line inside it
    is never longer than `H`. So the top view stays clear at any zoom.
- The share of the color that the haze replaces:

      a = 1 − e^(−u·d / L)

  - After 15 km of haze, this is about two thirds.
  - It grows gradually with the distance. If it depended on the square of the
    distance, the haze would look like a wall that starts at a certain distance.

### What it covers

- The haze covers everything drawn in the scene, including the interface.
- There are two exceptions:
  - The tint of a part state is mixed in after the haze, so it looks the same at
    any distance.
  - The visible sky already has the color of the haze.

## Relationship to other modules

- The lights, the visible sky and the haze are in `src/render/`. `main.ts` adds
  them to the scene.
- The direction and the color of the sun are defined in one module, which the sun
  light and the visible sky share.
- The color of the sky is calculated by one function, which the visible sky and
  the haze share. So changing the sky changes the haze too.
- The other views don't have to know about the lights or the haze:
  - The haze reaches every material through the scene.
  - Each material decides whether it is lit, and each view decides whether its
    meshes make shadows and whether shadows fall on them. So lit and unlit parts
    can be in the same scene.
- The lights listen to the view changes of `Viewport`, because the range of the
  shadows depends on the view.
