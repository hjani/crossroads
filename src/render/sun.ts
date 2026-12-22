import * as THREE from "three";
import type { Radians } from "../core/units";

/** How high the sun stands above the horizon. */
const SUN_ELEVATION: Radians = THREE.MathUtils.degToRad(50);
/**
 * Where the sun stands around the horizon: from +z, turned this far toward
 * −x. Off the axes the roads mostly run along; behind and to the left of the
 * camera at its starting heading, so a tilted view sees the sunlit sides.
 */
const SUN_AZIMUTH: Radians = THREE.MathUtils.degToRad(30);

const SUN_GROUND = Math.cos(SUN_ELEVATION);

/**
 * Which way the sun is, seen from the ground, unit length. Shared by the
 * light it gives and the sky it brightens (`docs/lighting.md`).
 */
export const SUN_DIRECTION: THREE.Vector3Like = {
  x: -SUN_GROUND * Math.sin(SUN_AZIMUTH),
  y: Math.sin(SUN_ELEVATION),
  z: SUN_GROUND * Math.cos(SUN_AZIMUTH),
};

export const SUN_COLOR = 0xfff2e0;
