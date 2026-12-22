import * as THREE from "three/webgpu";
import {
  cameraPosition,
  clamp,
  color,
  dot,
  exp,
  float,
  fog,
  max,
  mix,
  normalWorldGeometry,
  positionWorld,
  pow,
  vec3,
} from "three/tsl";
import type { Meters } from "../../core/units";
import { SUN_COLOR, SUN_DIRECTION } from "../sun";

// Set by eye.
const HORIZON_COLOR = 0xd4e8f7;
const SKY_COLOR = 0x74b4ec;
/**
 * How quickly the haze thins upward: at a height (sine of the elevation)
 * this much, a third of it is left. Thins fastest just above the horizon,
 * the only sky a tilted camera sees.
 */
const HAZE_HEIGHT = 0.1;
/** How narrowly the sun's glow gathers on its side of the sky. */
const GLOW_SHARPNESS = 4;
/** How far the haze turns to the sun's color, at most. */
const GLOW_STRENGTH = 0.6;
/** How far through the haze the fog hides two thirds of what lies behind. */
const FOG_DISTANCE: Meters = 15_000;
/** How high the haze reaches: only a ray's part below this fogs. */
const HAZE_LAYER_HEIGHT: Meters = 1_000;
/** The least height difference divided by: WGSL leaves `x / 0` undefined. */
const MIN_HEIGHT_DIFFERENCE: Meters = 1e-3;

/**
 * The sky, for `scene.backgroundNode` (`docs/lighting.md`, The visible sky):
 * the color seen along each view direction.
 */
export function makeSkyBackground(): THREE.Node<"vec3"> {
  // The background is a sphere around the camera: its normal is the
  // direction looked along.
  return skyColor(normalWorldGeometry.normalize());
}

/**
 * The haze between the camera and what it sees, for `scene.fogNode`: a layer
 * near the ground, thicker the longer a ray runs through it, in the sky's
 * color behind each point → the far ground fades into the sky just above the
 * horizon, while the ground seen from high above stays clear.
 */
export function makeSkyFog(): THREE.Node<"vec4"> {
  const toPoint = positionWorld.sub(cameraPosition);
  // The share of the ray under the layer's top, camera at `h`, point at `p`:
  // (H − p) / (h − p), all of it with the camera inside the layer.
  const underTop = clamp(
    float(HAZE_LAYER_HEIGHT)
      .sub(positionWorld.y)
      .div(max(cameraPosition.y.sub(positionWorld.y), MIN_HEIGHT_DIFFERENCE)),
    0,
    1,
  );
  const throughHaze = toPoint.length().mul(underTop);
  // 1 − e^(−r/L): a light haze that deepens slowly with distance.
  const amount = float(1).sub(exp(throughHaze.div(FOG_DISTANCE).negate()));
  return fog(skyColor(toPoint.normalize()), amount);
}

/**
 * The sky's color looking along `direction`, unit length: hazy at the
 * horizon, blue above, the haze warmer and brighter toward the sun.
 */
function skyColor(direction: THREE.Node<"vec3">): THREE.Node<"vec3"> {
  // 1 at and below the horizon, fading out upward.
  const haze = exp(max(direction.y, 0).div(-HAZE_HEIGHT));
  // 1 looking at the sun, 0 looking away from it.
  const towardSun = dot(
    direction,
    vec3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z),
  )
    .mul(0.5)
    .add(0.5);
  const glow = pow(towardSun, GLOW_SHARPNESS).mul(GLOW_STRENGTH);
  const hazeColor = mix(color(HORIZON_COLOR), color(SUN_COLOR), glow);
  return mix(color(SKY_COLOR), hazeColor, haze);
}
