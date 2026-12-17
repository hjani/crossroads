import * as THREE from "three";
import type { Traffic } from "../core/traffic/Traffic";
import type { Meters } from "../core/units";

/** A car's box. */
const CAR_LENGTH: Meters = 4.5;
const CAR_WIDTH: Meters = 1.8;
const CAR_HEIGHT: Meters = 1.5;

/** Clear of every part state and overlay color: a car is not a part. */
const CAR_COLOR = 0x2255dd;

const UP = new THREE.Vector3(0, 1, 0);

type CarMesh = THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;

/**
 * Draws the cars (`docs/traffic.md`, Drawing): a box per car, standing on the
 * ground centered between its axles, the long side along its heading. One
 * mesh, drawn once per car (instanced), written again every frame.
 */
export class TrafficView {
  /** Add this to the scene once; the view keeps its contents up to date. */
  readonly sceneObject = new THREE.Group();

  // Standing on the ground: moved up so its bottom is at `y = 0`.
  private readonly geometry = new THREE.BoxGeometry(
    CAR_LENGTH,
    CAR_HEIGHT,
    CAR_WIDTH,
  ).translate(0, CAR_HEIGHT / 2, 0);
  private readonly material = new THREE.MeshBasicMaterial({
    color: CAR_COLOR,
  });
  private mesh: CarMesh;

  // Reused every frame, so writing the cars allocates nothing.
  private readonly matrix = new THREE.Matrix4();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  constructor(private readonly traffic: Traffic) {
    this.mesh = this.makeMesh(1);
  }

  /** Call once per frame, after the clock has stepped. */
  update(): void {
    const cars = this.traffic.vehicles;
    const capacity = this.mesh.instanceMatrix.count;
    if (cars.length > capacity) {
      this.sceneObject.remove(this.mesh);
      this.mesh.dispose();
      // Doubled, so cars added one at a time remake it only now and then.
      this.mesh = this.makeMesh(Math.max(cars.length, 2 * capacity));
    }

    cars.forEach((car, i) => {
      const { frontAxle: f, rearAxle: r, heading: h } = car;
      // The box's frame: `x` along the heading, `z` to its right, `y` up.
      this.forward.set(h.x, 0, h.z);
      this.right.set(-h.z, 0, h.x);
      this.matrix
        .makeBasis(this.forward, UP, this.right)
        .setPosition((f.x + r.x) / 2, 0, (f.z + r.z) / 2);
      this.mesh.setMatrixAt(i, this.matrix);
    });
    this.mesh.count = cars.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Releases the GPU buffers behind the cars. Unusable after. */
  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  /** An empty mesh with room for `capacity` cars, in the scene. */
  private makeMesh(capacity: number): CarMesh {
    const mesh = new THREE.InstancedMesh(
      this.geometry,
      this.material,
      capacity,
    );
    mesh.count = 0;
    // The cars move every frame: bounds to cull by would need working out
    // again every frame, for a view that mostly shows them anyway.
    mesh.frustumCulled = false;
    this.sceneObject.add(mesh);
    return mesh;
  }
}
