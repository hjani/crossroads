import * as THREE from "three/webgpu";
import { TERRAIN_SIZE } from "../core/terrain/extent";
import { LAYER } from "./layers";

/** Set by eye: darker than the asphalt, and clear of the planned tint. */
// const TERRAIN_COLOR = 0x56603e;
// const TERRAIN_COLOR = 0x6BB344;
//const TERRAIN_COLOR = 0x8CC657;
const TERRAIN_COLOR = 0x4e9a44;
//const TERRAIN_COLOR = 0xA7B848;

/**
 * The terrain, drawn flat (`docs/terrain.md`): lit, and taking shadows.
 */
export class TerrainView {
  /** Add this to the scene once. */
  readonly sceneObject: THREE.Mesh;

  constructor() {
    const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE);
    // From the XY plane, facing +z, onto the ground, facing up.
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshLambertNodeMaterial({
      color: TERRAIN_COLOR,
    });
    this.sceneObject = new THREE.Mesh(geometry, material);
    this.sceneObject.position.y = LAYER.TERRAIN;
    // Flat → nothing for it to cast on.
    this.sceneObject.receiveShadow = true;
  }
}
