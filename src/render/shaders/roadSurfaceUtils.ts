import * as THREE from "three/webgpu";
import {
  abs,
  cameraViewMatrix,
  clamp,
  float,
  fract,
  max,
  mix,
  output,
  select,
  transformNormalByViewMatrix,
  uniformArray,
  vec3,
  vec4,
} from "three/tsl";
import { MARKING_LINE_WIDTH_METERS } from "../../core/layout/markings";
import { HIGHLIGHT_OPACITY } from "../colors";
import { PART_STATE } from "../PartStates";
import { STATE_TINTS } from "../stateTints";

/** A float in a shader. */
export type FloatNode = THREE.Node<"float">;

/**
 * Level ground faces straight up: its normal in view space, for a material's
 * `normalNode`. Given in the shader rather than per vertex: a vertex normal is
 * flipped on a triangle seen from behind, and the winding of what lies on the
 * ground is not kept consistent.
 */
export const GROUND_NORMAL = transformNormalByViewMatrix(
  vec3(0, 1, 0),
  cameraViewMatrix,
);

/**
 * A material's lit color with the tint of its part's `PART_STATE` mixed over
 * it, for its `outputNode` (`docs/part-states.md`). After lighting: the tint
 * is interface, and reads the same in sun and in shade. No state → no tint.
 */
export function tintedOutput(state: THREE.Node<"int">): THREE.Node<"vec4"> {
  // Indexed by state.
  const stateColors = uniformArray<"color">(
    Object.values(PART_STATE).map(
      (state) => new THREE.Color(STATE_TINTS[state]),
    ),
    "color",
  );
  const tint = select(state.equal(PART_STATE.NONE), 0, HIGHLIGHT_OPACITY);
  return vec4(mix(output.rgb, stateColors.element(state), tint), output.a);
}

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
