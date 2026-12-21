import * as THREE from "three/webgpu";
import type { RoadProfile } from "../core/network/types";
import { NO_LANE_MARKS, ONE_LANE, TWO_LANES } from "./shaders/laneMarks";
import { makeRoadSurfaceMaterial } from "./shaders/roadSurface";

/**
 * The road surface's materials: one per kind of lane marking, each its own
 * program (`docs/road-markings.md`).
 *
 * Profiles marked alike get the same instance, so a material stands for its
 * marking: parts drawn in the same one can share a mesh.
 *
 * Owns its materials: they live until `dispose`.
 */
export class RoadSurfaceMaterials {
  private readonly oneLane = makeRoadSurfaceMaterial(ONE_LANE);
  private readonly twoLanes = makeRoadSurfaceMaterial(TWO_LANES);
  private readonly unmarked = makeRoadSurfaceMaterial(NO_LANE_MARKS);

  /** What a roadway with this profile is drawn in. */
  forRoadway(profile: RoadProfile): THREE.MeshLambertNodeMaterial {
    switch (profile.lanesPerDirection) {
      case 1:
        return this.oneLane;
      case 2:
        return this.twoLanes;
      default:
        return this.unmarked;
    }
  }

  /** What every junction is drawn in: no lane marks. */
  forJunctions(): THREE.MeshLambertNodeMaterial {
    return this.unmarked;
  }

  /** Releases the materials. Unusable after. */
  dispose(): void {
    this.oneLane.dispose();
    this.twoLanes.dispose();
    this.unmarked.dispose();
  }
}
