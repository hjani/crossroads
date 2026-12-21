import * as THREE from "three/webgpu";
import { SunLight } from "three/addons/lights/SunLight.js";
import { SunLightNode } from "three/addons/lights/SunLightNode.js";
import type { Meters, Radians } from "../core/units";
import type { Viewport } from "./Viewport";

// The renderer shades a light by the node class registered for its type.
SunLight.registerNode(SunLightNode);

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

/** Texels along each side of a cascade's shadow map. */
const SHADOW_MAP_SIZE = 2048;
/**
 * How far from the camera shadows reach, per meter from the camera to the
 * ground point the view is centered on. Larger reaches further toward the
 * horizon in a tilted view, and spreads the same texels over more ground.
 */
const SHADOW_RANGE_PER_DISTANCE = 3;
/**
 * How far a shadow lookup is moved off its surface, along the normal, per
 * meter of shadow range: about a texel of the near cascade, whose texels
 * grow with the range. Keeps a face from shading itself in stripes; too
 * much, and a shadow parts from what casts it.
 */
const NORMAL_BIAS_PER_RANGE = 0.0005;

/**
 * The scene's lights (`docs/lighting.md`): the sun, which casts shadows in two
 * cascades out to a range that follows the view, and the sky. Only lit
 * materials answer to them, and only meshes that cast or receive take part in
 * the shadows. Lives as long as the scene: the sun's shadow map is never
 * released, and the viewport is watched for good.
 */
export class Lighting {
  /** Add this to the scene once. */
  readonly sceneObject = new THREE.Group();

  private readonly sun = new SunLight(SUN_COLOR, SUN_INTENSITY);

  constructor(private readonly viewport: Viewport) {
    // Shines from its position toward the origin: only the direction counts,
    // not the distance.
    const ground = Math.cos(SUN_ELEVATION);
    this.sun.position.set(
      -ground * Math.sin(SUN_AZIMUTH),
      Math.sin(SUN_ELEVATION),
      ground * Math.cos(SUN_AZIMUTH),
    );
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    const sky = new THREE.HemisphereLight(
      SKY_COLOR,
      GROUND_COLOR,
      SKY_INTENSITY,
    );
    this.sceneObject.add(this.sun, sky);

    this.fitShadowRange();
    viewport.onViewChanged(() => this.fitShadowRange());
  }

  /**
   * Scales the shadow range, and the bias with it, to the camera's distance
   * from what it looks at. Keeps the range it has while the camera sees no
   * ground.
   */
  private fitShadowRange(): void {
    const distance = this.viewport.centerGroundDistance();
    if (distance === null) return;
    const range: Meters = SHADOW_RANGE_PER_DISTANCE * distance;
    // Measured from the camera; the cascades are refitted to it every frame.
    this.sun.shadow.camera.far = range;
    this.sun.shadow.normalBias = NORMAL_BIAS_PER_RANGE * range;
  }
}
