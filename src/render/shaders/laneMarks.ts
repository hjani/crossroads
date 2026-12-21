import { abs, float, max } from "three/tsl";
import { LANE_WIDTH_METERS } from "../../core/lanes/lane";
import { dashed, line, type FloatNode } from "./roadSurfaceUtils";

/**
 * A lane layout's marks at signed distance `u` from the centerline and `t`
 * dash periods along: how much of the pixel is marking, 0 → 1. `px` meters
 * and `tPx` dash periods to a pixel.
 *
 * Given the pixel sizes rather than working them out: a derivative is only
 * defined where every pixel runs the same branch, and a layout may branch.
 */
export type LaneMarks = (
  u: FloatNode,
  t: FloatNode,
  px: FloatNode,
  tPx: FloatNode,
) => FloatNode;

/** No lane marks: junctions, and lane counts with no layout of their own. */
export const NO_LANE_MARKS: LaneMarks = () => float(0);

/** One lane each way: a dashed centerline. */
export const ONE_LANE: LaneMarks = (u, t, px, tPx) =>
  line(u, px).mul(dashed(t, tPx));

/**
 * Two lanes each way: a solid centerline, and a dashed divider on each side,
 * a lane's width out.
 */
export const TWO_LANES: LaneMarks = (u, t, px, tPx) => {
  const divider = line(abs(u).sub(LANE_WIDTH_METERS), px).mul(dashed(t, tPx));
  return max(line(u, px), divider);
};
