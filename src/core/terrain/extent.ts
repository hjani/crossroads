import type { Vec2 } from "../geometry/point";
import type { Meters } from "../units";

/** The terrain is a square this wide, centered on the origin. */
export const TERRAIN_SIZE: Meters = 16_000;

/** The point on the terrain nearest `point`: `point` itself if on it. */
export function clampToTerrain(point: Vec2): Vec2 {
  const half = TERRAIN_SIZE / 2;
  return {
    x: Math.min(Math.max(point.x, -half), half),
    z: Math.min(Math.max(point.z, -half), half),
  };
}
