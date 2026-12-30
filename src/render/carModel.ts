import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Where a car model is, and how it is scaled to meters. */
export interface CarModelSpec {
  /** A glTF binary (`.glb`); the files it names are found beside it. */
  readonly url: string;
  /** Model units to meters, the same along every axis. */
  readonly scale: number;
}

/** A front wheel of a car model, drawn on its own so it can steer. */
export interface CarWheel {
  /** Around its pivot: the pivot at the origin. */
  readonly geometry: THREE.BufferGeometry;
  /** Where the pivot is in the model: on the wheel's axle. */
  readonly pivot: THREE.Vector3;
}

/** The front wheels' node names in the model. */
const FRONT_WHEEL_NAMES = ["wheel-front-left", "wheel-front-right"];

/**
 * A car model in meters, ready to draw instanced (`docs/traffic.md`,
 * Drawing): the body, everything but the front wheels, as one geometry, and
 * each front wheel as its own. In glTF's frame: facing +z, its left toward
 * +x, up +y. Owns its geometries, material and texture.
 */
export class CarModel {
  constructor(
    readonly body: THREE.BufferGeometry,
    readonly frontWheels: readonly CarWheel[],
    readonly material: THREE.MeshLambertMaterial,
  ) {}

  /** Releases the GPU buffers and the texture. Unusable after. */
  dispose(): void {
    this.body.dispose();
    this.frontWheels.forEach((wheel) => wheel.geometry.dispose());
    this.material.map?.dispose();
    this.material.dispose();
  }
}

/**
 * Loads `spec`'s model. Throws if a front wheel is missing, or if the model
 * has more than one material.
 */
export async function loadCarModel(spec: CarModelSpec): Promise<CarModel> {
  const { scene } = await new GLTFLoader().loadAsync(spec.url);
  scene.updateMatrixWorld(true);
  const scale = new THREE.Matrix4().makeScale(
    spec.scale,
    spec.scale,
    spec.scale,
  );

  const wheelNodes = FRONT_WHEEL_NAMES.map((name) => {
    const node = scene.getObjectByName(name);
    if (node === undefined) {
      throw new Error(`Car model ${spec.url} has no ${name}`);
    }
    return node;
  });

  const body = merged(meshesUnder(scene, wheelNodes), scale);
  const frontWheels = wheelNodes.map((node) => {
    const pivot = node
      .getWorldPosition(new THREE.Vector3())
      .applyMatrix4(scale);
    const aroundPivot = new THREE.Matrix4()
      .makeTranslation(pivot.clone().negate())
      .multiply(scale);
    return { geometry: merged(meshesUnder(node), aroundPivot), pivot };
  });

  const meshes = meshesUnder(scene);
  const loaded = meshes[0].material;
  if (
    !(loaded instanceof THREE.MeshStandardMaterial) ||
    meshes.some((mesh) => mesh.material !== loaded)
  ) {
    throw new Error(`Car model ${spec.url} should have one material`);
  }
  // glTF has no matte material, only a physically based one: more shading
  // work, for metal and gloss the cars don't have.
  const material = new THREE.MeshLambertMaterial({
    color: loaded.color,
    map: loaded.map,
    side: loaded.side,
    // Kenney's models are double-sided, and a double-sided material casts
    // with both sides: a face turned to the sun then shades itself in
    // stripes. Cast with the back faces only: the far side of the body.
    shadowSide: THREE.BackSide,
  });
  // Copied into the merged geometries and the matte material, which takes
  // over the texture.
  loaded.dispose();
  for (const mesh of meshes) {
    mesh.geometry.dispose();
  }

  return new CarModel(body, frontWheels, material);
}

/** The meshes under `root`, `root` included, leaving out `skip`'s subtrees. */
function meshesUnder(
  root: THREE.Object3D,
  skip: readonly THREE.Object3D[] = [],
): THREE.Mesh[] {
  if (skip.includes(root)) {
    return [];
  }
  const own = root instanceof THREE.Mesh ? [root] : [];
  return [
    ...own,
    ...root.children.flatMap((child) => meshesUnder(child, skip)),
  ];
}

/**
 * The meshes' geometries as one, each moved by its `matrixWorld` and then
 * `transform`. Without tangents: nothing reads them.
 */
function merged(
  meshes: readonly THREE.Mesh[],
  transform: THREE.Matrix4,
): THREE.BufferGeometry {
  const geometries = meshes.map((mesh) => {
    const geometry = mesh.geometry
      .clone()
      .applyMatrix4(
        new THREE.Matrix4().multiplyMatrices(transform, mesh.matrixWorld),
      );
    geometry.deleteAttribute("tangent");
    return geometry;
  });
  const result = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  if (result === null) {
    throw new Error("Car model meshes with different attributes");
  }
  return result;
}
