import * as THREE from "three/webgpu";
import {
  abs,
  attribute,
  cameraViewMatrix,
  color,
  float,
  fract,
  fwidth,
  max,
  min,
  mix,
  output,
  select,
  smoothstep,
  transformNormalByViewMatrix,
  uniformArray,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import {
  EDGE_LINE_INNER_METERS,
  EDGE_LINE_INSET_METERS,
} from "../../core/layout/markings";
import { CROSSING_DEPTH_METERS } from "../../core/layout/roadway";
import { HIGHLIGHT_OPACITY, STATE_COLOR } from "../colors";
import { PART_STATE } from "../PartStates";
import { STATE_TINTS } from "../stateTints";
import type { LaneMarks } from "./laneMarks";
import { ramp } from "./roadSurfaceUtils";

/** Half a crossing bar, in periods: as much bar as gap. */
const BAR_HALF = 0.25;
const MARKING_COLOR = 0xffffff;

/**
 * Lit asphalt, with the markings painted on it, and each part's tint laid
 * over the lit result (`docs/lighting.md`, `docs/road-markings.md`,
 * `docs/part-states.md`). The lane marks are `laneMarks`'s; edge lines and
 * crossings are every layout's.
 */
export function makeRoadSurfaceMaterial(
  laneMarks: LaneMarks,
): THREE.MeshLambertNodeMaterial {
  const halfWidth = attribute("halfWidth", "float");
  // Signed distance from the centerline, in meters. Worked out per vertex:
  // the product of two interpolated values isn't the interpolated product.
  const u = varying(attribute("side", "float").mul(halfWidth));
  // Distance along the dashed stretch, in dash periods.
  const t = attribute("periodsAlong", "float");
  // Distance across, from one edge line's inner edge, in bar periods.
  const k = attribute("periodsAcross", "float");
  // Distance from the start and from the end, in meters.
  const fromStart = attribute("fromStart", "float");
  const fromEnd = attribute("fromEnd", "float");
  // The part's `PART_STATE`, the same at every vertex of a part. An integer
  // varying is never interpolated: taken from one vertex.
  const state = varying(attribute("state", "float").toInt());
  // Indexed by state.
  const stateColors = uniformArray<"color">(
    Object.values(PART_STATE).map(
      (state) => new THREE.Color(STATE_TINTS[state]),
    ),
    "color",
  );

  // Pixel sizes: meters, dash periods and bar periods to a pixel. `px` is
  // taken of `u`, not `d`: `abs` kinks at the centerline.
  const px = fwidth(u);
  const tPx = fwidth(t);
  const kPx = fwidth(k);
  // Distance in from the nearer curb.
  const d = halfWidth.sub(abs(u));
  // Past the line's inner edge but not its outer one. Thinner than a pixel
  // → never reaches 1 → the line fades instead of flickering.
  const edgeLine = ramp(d.sub(EDGE_LINE_INSET_METERS), px).sub(
    ramp(d.sub(EDGE_LINE_INNER_METERS), px),
  );
  // Within a crossing's depth of an end that has one. `px` measured across
  // the road stands in for along it: both are meters.
  const crossing = ramp(
    float(CROSSING_DEPTH_METERS).sub(min(fromStart, fromEnd)),
    px,
  );
  // Never on a crossing.
  const lanes = laneMarks(u, t, px, tPx).mul(float(1).sub(crossing));
  // Crossing bar: the middle half of each period, between the edge lines.
  // Between them, not just in a gap: the half gap at the edge is narrower
  // than the strip out to the curb.
  // Fades out as a bar narrows from two pixels to one: any narrower, and the
  // bars and gaps blur into one pale band.
  const barsFade = float(1).sub(smoothstep(0.25, 0.5, kPx));
  const bar = crossing
    .mul(ramp(float(BAR_HALF).sub(abs(fract(k).sub(0.5))), kPx))
    .mul(ramp(d.sub(EDGE_LINE_INNER_METERS), px))
    .mul(barsFade);
  const surface = mix(
    color(STATE_COLOR.EXISTING),
    color(MARKING_COLOR),
    max(edgeLine, lanes, bar),
  );
  // No state → no tint.
  const tint = select(state.equal(PART_STATE.NONE), 0, HIGHLIGHT_OPACITY);

  const material = new THREE.MeshLambertNodeMaterial({
    // Seen only from above, so which way a triangle winds doesn't matter.
    side: THREE.DoubleSide,
  });
  material.colorNode = surface;
  // Level ground faces straight up. Given here rather than per vertex: a
  // vertex normal is flipped on a triangle seen from behind, and the winding
  // is not kept consistent.
  material.normalNode = transformNormalByViewMatrix(
    vec3(0, 1, 0),
    cameraViewMatrix,
  );
  // The tint is interface: mixed into the lit color, so it reads the same in
  // sun and in shade.
  material.outputNode = vec4(
    mix(output.rgb, stateColors.element(state), tint),
    output.a,
  );
  // Not drawn where false.
  material.maskNode = state.notEqual(PART_STATE.HIDDEN);
  return material;
}
