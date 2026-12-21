import * as THREE from "three/webgpu";
import type { Vec2 } from "../core/geometry/point";
import type { Junction } from "../core/layout/junction";
import {
  BAR_PERIOD_METERS,
  DASH_PERIOD_METERS,
  EDGE_LINE_INNER_METERS,
  fittedPeriodOf,
} from "../core/layout/markings";
import { CROSSING_DEPTH_METERS, type Roadway } from "../core/layout/roadway";
import type { NodeId, SectionId } from "../core/network/types";
import type { Meters } from "../core/units";
import { LAYER } from "./layers";
import { PART_STATE, type PartState, type PartStates } from "./PartStates";
import { RoadSurfaceMaterials } from "./RoadSurfaceMaterials";
import { tessellateJunction, tessellateRoadway } from "./tessellate";

type SurfaceMesh = THREE.Mesh<
  THREE.BufferGeometry,
  THREE.MeshLambertNodeMaterial
>;

/** Distance from an end without a crossing: far past any crossing. */
const FAR_METERS: Meters = 1e6;

/** A part's vertices: the mesh they are in, the first one's index, and how many. */
interface VertexRange {
  readonly mesh: SurfaceMesh;
  readonly start: number;
  readonly count: number;
}

/**
 * Draws roadways and junctions as asphalt, with their markings tinted
 * according to the state each part is in (`docs/part-states.md`).
 *
 * Draws exactly the parts it is given: which ones, and from which layout, is
 * its owner's to decide. Junctions are one mesh; roadways are one mesh per
 * material, so each is drawn with its own lane marks.
 */
export class RoadSurface {
  readonly sceneObject = new THREE.Group();

  private readonly materials = new RoadSurfaceMaterials();
  /** Made the first time a roadway needs one, kept after, empty or not. */
  private readonly roadwayMeshes = new Map<
    THREE.MeshLambertNodeMaterial,
    SurfaceMesh
  >();
  private readonly junctionMesh: SurfaceMesh;
  /** Where each part's vertices are, from the last `setParts`. */
  private roadwayRanges = new Map<SectionId, VertexRange>();
  private junctionRanges = new Map<NodeId, VertexRange>();
  private drawnStatesVersion = -1;

  constructor(private readonly partStates: PartStates) {
    this.junctionMesh = emptySurfaceMesh(this.materials.forJunctions());
    this.sceneObject.add(this.junctionMesh);
  }

  /** Discards the geometry and builds it again from exactly these parts. */
  setParts(
    junctions: Iterable<[NodeId, Junction]>,
    roadways: Iterable<[SectionId, Roadway]>,
  ): void {
    this.buildRoadways(roadways);
    this.buildJunctions(junctions);
    // The new buffers carry no states yet.
    this.drawnStatesVersion = -1;
  }

  /** Call once per frame. Cheap unless the states changed. */
  update(): void {
    if (this.partStates.version === this.drawnStatesVersion) return;

    writeStates(
      this.roadwayMeshes.values(),
      this.roadwayRanges,
      this.partStates.roadways(),
    );
    writeStates(
      [this.junctionMesh],
      this.junctionRanges,
      this.partStates.junctions(),
    );
    this.drawnStatesVersion = this.partStates.version;
  }

  /** Releases the GPU buffers behind the surface. Unusable after. */
  dispose(): void {
    for (const mesh of [...this.roadwayMeshes.values(), this.junctionMesh]) {
      mesh.geometry.dispose();
    }
    this.materials.dispose();
  }

  private buildRoadways(roadways: Iterable<[SectionId, Roadway]>): void {
    const verticesByMesh = new Map<SurfaceMesh, SurfaceVertices>();
    const ranges = new Map<SectionId, VertexRange>();
    for (const [id, roadway] of roadways) {
      // Negative may happen when junction setbacks overlap:
      // it shouldn't have been built, but just skip rendering for it
      if (roadway.length >= 0) {
        const mesh = this.roadwayMeshFor(roadway);
        let vertices = verticesByMesh.get(mesh);
        if (vertices === undefined) {
          vertices = new SurfaceVertices();
          verticesByMesh.set(mesh, vertices);
        }
        const start = vertices.count;
        const { length, crossings } = roadway;
        const halfWidth = roadway.outline.width / 2;
        // The dashed stretch: what the crossings leave of the roadway.
        const dashStart = crossings.from ? CROSSING_DEPTH_METERS : 0;
        const dashEnd = crossings.to ? length - CROSSING_DEPTH_METERS : length;
        const dashPeriod = fittedPeriodOf(
          dashEnd - dashStart,
          DASH_PERIOD_METERS,
        );
        // Between the edge lines' inner edges.
        const barsWidth = 2 * (halfWidth - EDGE_LINE_INNER_METERS);
        const barPeriod = fittedPeriodOf(barsWidth, BAR_PERIOD_METERS);
        for (const { point, side, along } of tessellateRoadway(
          roadway.outline,
        )) {
          const s = along * length;
          vertices.push({
            point,
            side,
            halfWidth,
            // No dashes or bars: 0 everywhere is the start of a period, in
            // its gap.
            periodsAlong:
              dashPeriod === null ? 0 : (s - dashStart) / dashPeriod,
            periodsAcross:
              barPeriod === null
                ? 0
                : (side * halfWidth + barsWidth / 2) / barPeriod,
            fromStart: crossings.from ? s : FAR_METERS,
            fromEnd: crossings.to ? length - s : FAR_METERS,
          });
        }
        ranges.set(id, { mesh, start, count: vertices.count - start });
      }
    }

    // A mesh no roadway uses this time is emptied, not removed.
    for (const mesh of this.roadwayMeshes.values()) {
      const vertices = verticesByMesh.get(mesh) ?? new SurfaceVertices();
      replaceGeometry(mesh, vertices.toGeometry());
    }
    this.roadwayRanges = ranges;
  }

  /** The mesh drawn in the roadway's material, made if there is none yet. */
  private roadwayMeshFor(roadway: Roadway): SurfaceMesh {
    const material = this.materials.forRoadway(roadway.profile);
    let mesh = this.roadwayMeshes.get(material);
    if (mesh === undefined) {
      mesh = emptySurfaceMesh(material);
      this.roadwayMeshes.set(material, mesh);
      this.sceneObject.add(mesh);
    }
    return mesh;
  }

  private buildJunctions(junctions: Iterable<[NodeId, Junction]>): void {
    const mesh = this.junctionMesh;
    const vertices = new SurfaceVertices();
    const ranges = new Map<NodeId, VertexRange>();
    for (const [id, junction] of junctions) {
      const start = vertices.count;
      for (const { point, side, halfWidth } of tessellateJunction(
        junction.outline(),
      )) {
        // No lane marks in a junction, so `periodsAlong` goes unread. No
        // crossings either, and 0 across is a bar period's gap.
        vertices.push({
          point,
          side,
          halfWidth,
          periodsAlong: 0,
          periodsAcross: 0,
          fromStart: FAR_METERS,
          fromEnd: FAR_METERS,
        });
      }
      ranges.set(id, { mesh, start, count: vertices.count - start });
    }

    replaceGeometry(mesh, vertices.toGeometry());
    this.junctionRanges = ranges;
  }
}

/**
 * Writes every part's state into its mesh's `state` attribute: all of every
 * mesh, `NONE` first and then each part in a state over its own range.
 *
 * A part with no range isn't drawn — not among the parts, or a roadway too
 * short to draw — so there is nothing to mark.
 */
function writeStates<Id>(
  meshes: Iterable<SurfaceMesh>,
  ranges: ReadonlyMap<Id, VertexRange>,
  states: Iterable<[Id, PartState]>,
): void {
  const attributes = [...meshes].map((mesh) =>
    mesh.geometry.getAttribute("state"),
  );
  for (const attribute of attributes) {
    attribute.array.fill(PART_STATE.NONE);
  }
  for (const [id, state] of states) {
    const range = ranges.get(id);
    if (range !== undefined) {
      range.mesh.geometry
        .getAttribute("state")
        .array.fill(state, range.start, range.start + range.count);
    }
  }
  for (const attribute of attributes) {
    attribute.needsUpdate = true;
  }
}

/** A mesh with no vertices yet, drawn in `material`. */
function emptySurfaceMesh(
  material: THREE.MeshLambertNodeMaterial,
): SurfaceMesh {
  const mesh = new THREE.Mesh(new SurfaceVertices().toGeometry(), material);
  // Takes the cars' shadows. Flat on the ground → nothing for it to cast on.
  mesh.receiveShadow = true;
  return mesh;
}

function replaceGeometry(
  mesh: SurfaceMesh,
  geometry: THREE.BufferGeometry,
): void {
  mesh.geometry.dispose();
  mesh.geometry = geometry;
}

/** A surface vertex, and where it is on its road. */
interface SurfaceVertex {
  readonly point: Vec2;
  readonly side: number;
  readonly halfWidth: Meters;
  /** Distance along its roadway's dashed stretch, in dash periods. */
  readonly periodsAlong: number;
  /** Distance across, from one edge line's inner edge, in bar periods. */
  readonly periodsAcross: number;
  /**
   * Distance from its roadway's start, and from its end — where that end has
   * a crossing. `FAR_METERS` where it has none.
   */
  readonly fromStart: Meters;
  readonly fromEnd: Meters;
}

/**
 * Surface triangles, roadway or junction, collected a vertex at a time with
 * the values its markings are drawn from.
 */
class SurfaceVertices {
  private readonly coordinates: number[] = [];
  private readonly sides: number[] = [];
  private readonly halfWidths: number[] = [];
  private readonly periodsAlong: number[] = [];
  private readonly periodsAcross: number[] = [];
  private readonly fromStart: number[] = [];
  private readonly fromEnd: number[] = [];

  get count(): number {
    return this.sides.length;
  }

  push(vertex: SurfaceVertex): void {
    this.coordinates.push(vertex.point.x, LAYER.ROAD_SURFACE, vertex.point.z);
    this.sides.push(vertex.side);
    this.halfWidths.push(vertex.halfWidth);
    this.periodsAlong.push(vertex.periodsAlong);
    this.periodsAcross.push(vertex.periodsAcross);
    this.fromStart.push(vertex.fromStart);
    this.fromEnd.push(vertex.fromEnd);
  }

  toGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(this.coordinates, 3),
    );
    geometry.setAttribute(
      "side",
      new THREE.Float32BufferAttribute(this.sides, 1),
    );
    geometry.setAttribute(
      "halfWidth",
      new THREE.Float32BufferAttribute(this.halfWidths, 1),
    );
    geometry.setAttribute(
      "periodsAlong",
      new THREE.Float32BufferAttribute(this.periodsAlong, 1),
    );
    geometry.setAttribute(
      "periodsAcross",
      new THREE.Float32BufferAttribute(this.periodsAcross, 1),
    );
    geometry.setAttribute(
      "fromStart",
      new THREE.Float32BufferAttribute(this.fromStart, 1),
    );
    geometry.setAttribute(
      "fromEnd",
      new THREE.Float32BufferAttribute(this.fromEnd, 1),
    );
    // Starts as `NONE` everywhere; rewritten on every change of state, which
    // is far more often than the rest is rebuilt.
    geometry.setAttribute(
      "state",
      new THREE.Float32BufferAttribute(
        new Float32Array(this.count),
        1,
      ).setUsage(THREE.DynamicDrawUsage),
    );
    return geometry;
  }
}
