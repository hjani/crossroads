import type * as THREE from "three/webgpu";
import { abs, clamp, float, fract, max } from "three/tsl";
import { MARKING_LINE_WIDTH_METERS } from "../../core/layout/markings";

/** A float in a shader. */
export type FloatNode = THREE.Node<"float">;

/** Half a dash, in periods: 1.5 m of dash to 3 m of gap. */
const DASH_HALF = 1 / 6;
/**
 * The narrowest a pixel is taken to be, in meters or periods. `fwidth` is 0
 * where a value is constant across a triangle (a junction's fill), and WGSL
 * leaves `x / 0` undefined.
 */
const MIN_PIXEL = 1e-6;

/**
 * How much of a pixel lies past an edge `x` behind its center, for a pixel
 * `px` wide: 0 → 1 across one pixel.
 */
export function ramp(x: FloatNode, px: FloatNode): FloatNode {
  return clamp(x.div(max(px, MIN_PIXEL)).add(0.5), 0, 1);
}

/** A marking line, centered where `x` is 0, `x` in meters. */
export function line(x: FloatNode, px: FloatNode): FloatNode {
  const halfWidth = MARKING_LINE_WIDTH_METERS / 2;
  return ramp(x.add(halfWidth), px).sub(ramp(x.sub(halfWidth), px));
}

/**
 * Inside a dash: the middle third of each period of `t`, `tPx` periods to a
 * pixel. `fract` jumps at a period's start, always in the gap, so the jump
 * never shows.
 */
export function dashed(t: FloatNode, tPx: FloatNode): FloatNode {
  return ramp(float(DASH_HALF).sub(abs(fract(t).sub(0.5))), tPx);
}
