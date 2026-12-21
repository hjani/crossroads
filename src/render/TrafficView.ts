import * as THREE from "three";
import type { Traffic } from "../core/traffic/Traffic";
import type { CarModel } from "./carModel";

const UP = new THREE.Vector3(0, 1, 0);

type PartMesh = THREE.InstancedMesh<
  THREE.BufferGeometry,
  THREE.MeshStandardMaterial
>;

/**
 * Draws the cars (`docs/traffic.md`, Drawing): the car model per car,
 * standing on the ground along its heading, placed by its origin, which
 * the model has midway between its axles, its front wheels turned by its
 * steering angle. One mesh for the body and one per front wheel, each drawn
 * once per car (instanced), written again every frame.
 */
export class TrafficView {
  /** Add this to the scene once; the view keeps its contents up to date. */
  readonly sceneObject = new THREE.Group();

  /**
   * The body's, then one per front wheel in the model's order; as many cars
   * each.
   */
  private meshes: PartMesh[];
  /** Per front wheel: from its own frame to the model's, at its pivot. */
  private readonly wheelToModel: THREE.Matrix4[];

  // Reused every frame, so writing the cars allocates nothing.
  private readonly modelToWorld = new THREE.Matrix4();
  private readonly steer = new THREE.Matrix4();
  private readonly wheelToWorld = new THREE.Matrix4();
  private readonly forward = new THREE.Vector3();
  private readonly left = new THREE.Vector3();

  /** `model` stays the caller's: the view draws it, and never disposes it. */
  constructor(
    private readonly traffic: Traffic,
    private readonly model: CarModel,
  ) {
    this.wheelToModel = model.frontWheels.map((wheel) =>
      new THREE.Matrix4().makeTranslation(wheel.pivot),
    );
    this.meshes = this.makeMeshes(1);
  }

  /** Call once per frame, after the clock has stepped. */
  update(): void {
    const cars = this.traffic.vehicles;
    const capacity = this.meshes[0].instanceMatrix.count;
    if (cars.length > capacity) {
      this.removeMeshes();
      // Doubled, so cars added one at a time remake them only now and then.
      this.meshes = this.makeMeshes(Math.max(cars.length, 2 * capacity));
    }

    const [body, ...wheels] = this.meshes;
    cars.forEach((car, i) => {
      const { frontAxle: f, rearAxle: r, heading: h } = car;
      // The model's frame: `z` along the heading, `x` to its left, `y` up,
      // its origin midway between the axles.
      this.forward.set(h.x, 0, h.z);
      this.left.set(h.z, 0, -h.x);
      this.modelToWorld
        .makeBasis(this.left, UP, this.forward)
        .setPosition((f.x + r.x) / 2, 0, (f.z + r.z) / 2);
      body.setMatrixAt(i, this.modelToWorld);
      // Turned about the pivot's vertical. Negated: `δ` is positive to the
      // right, a positive turn about +y goes from +z (ahead) toward +x (left).
      this.steer.makeRotationY(-car.steeringAngle);
      wheels.forEach((mesh, w) => {
        this.wheelToWorld
          .multiplyMatrices(this.modelToWorld, this.wheelToModel[w])
          .multiply(this.steer);
        mesh.setMatrixAt(i, this.wheelToWorld);
      });
    });
    for (const mesh of this.meshes) {
      mesh.count = cars.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Releases the GPU buffers behind the cars, but not the model's. */
  dispose(): void {
    this.removeMeshes();
  }

  /** Empty meshes with room for `capacity` cars, in the scene. */
  private makeMeshes(capacity: number): PartMesh[] {
    const geometries = [
      this.model.body,
      ...this.model.frontWheels.map((wheel) => wheel.geometry),
    ];
    return geometries.map((geometry) => {
      const mesh = new THREE.InstancedMesh(
        geometry,
        this.model.material,
        capacity,
      );
      mesh.count = 0;
      // The cars move every frame: bounds to cull by would need working out
      // again every frame, for a view that mostly shows them anyway.
      mesh.frustumCulled = false;
      // Onto the road, each other, and themselves.
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.sceneObject.add(mesh);
      return mesh;
    });
  }

  /** Takes the meshes out of the scene and releases their instance buffers. */
  private removeMeshes(): void {
    for (const mesh of this.meshes) {
      this.sceneObject.remove(mesh);
      mesh.dispose();
    }
  }
}
