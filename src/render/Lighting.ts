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

const SUN_COLOR = 0xfff2e0;
const SKY_COLOR = 0xbfd8ff;
/** The sky light from below: light bounced off the ground. */
const GROUND_COLOR = 0x8c8070;

// Set by eye. three.js divides a matte surface's light by π: at intensity π,
// a face turned straight at the light is drawn in its own color.
const SUN_INTENSITY = 2.7;
const SKY_INTENSITY = 1.1;

/**
 * The scene's lights (`docs/lighting.md`): the sun and the sky. Only lit
 * materials answer to them. Holds no GPU resources: nothing to dispose.
 */
export class Lighting {
  /** Add this to the scene once. */
  readonly sceneObject = new THREE.Group();

  constructor() {
    const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
    // Shines from its position toward its target, which stays at the origin:
    // only the direction counts, not the distance.
    const ground = Math.cos(SUN_ELEVATION);
    sun.position.set(
      -ground * Math.sin(SUN_AZIMUTH),
      Math.sin(SUN_ELEVATION),
      ground * Math.cos(SUN_AZIMUTH),
    );
    const sky = new THREE.HemisphereLight(
      SKY_COLOR,
      GROUND_COLOR,
      SKY_INTENSITY,
    );
    this.sceneObject.add(sun, sky);
  }
}
