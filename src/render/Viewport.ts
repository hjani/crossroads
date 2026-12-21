import * as THREE from "three";
import type { Vec2 } from "../core/geometry/point";
import type { Meters, Pixels, Radians } from "../core/units";

/**
 * A point on the canvas, in the client pixel coordinates that pointer
 * events report: origin at the top-left of the viewport, y growing
 * downwards.
 */
export interface ScreenPoint {
  readonly x: Pixels;
  readonly y: Pixels;
}

/**
 * The angle the canvas spans from its top edge to its bottom edge. The
 * horizontal angle follows from the canvas aspect ratio.
 */
const FIELD_OF_VIEW: Radians = Math.PI / 4;

/**
 * The clip range, in multiples of the camera's height `h` above the ground.
 *
 * - depth error at distance `z`, with near plane `n` and a 24-bit depth
 *   buffer: `Δz ≈ z² / (n · 2²⁴)` → precision is set by `n` alone
 * - every ground point is at least `h` from the camera, at any tilt → `n`
 *   only has to stay below what stands up off the ground
 * - `n = h/2`, looking straight down: `Δz ≈ 2h / 2²⁴ ≈ 0.6 mm` at
 *   `h = 5 km` → layers millimeters apart stay apart
 * - the far plane costs almost no precision while `far ≫ n` → far enough
 *   for the ground a tilted camera sees toward the horizon
 */
const NEAR_PLANE_PER_HEIGHT = 0.5;
const FAR_PLANE_PER_HEIGHT = 1000;

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * The camera and the canvas it draws into, and the relationship between
 * them: which world point a pixel is over, and where a world point lands
 * on screen.
 *
 * Owns what the camera *means* — its projection, and how it maps to the
 * canvas. It does not own where the camera is or where it looks; that
 * belongs to the camera controls, which reach the camera through here.
 *
 * Three coordinate systems meet here. World space is meters, Y up, roads
 * on the XZ plane (`Vec2`). Screen space is client pixels (`ScreenPoint`).
 * Between them sits Three.js's own normalized device space, in which the
 * canvas is the square -1..+1 with y up; it appears only inside this class.
 */
export class Viewport {
  /** Placed and aimed by the camera controls; at the origin until they do. */
  readonly camera = new THREE.PerspectiveCamera(
    THREE.MathUtils.radToDeg(FIELD_OF_VIEW),
  );

  private readonly raycaster = new THREE.Raycaster();

  /** Reused across calls, so a conversion per pointer move costs no allocation. */
  private readonly normalizedPoint = new THREE.Vector2();
  private readonly worldPoint = new THREE.Vector3();
  private readonly viewDirection = new THREE.Vector3();

  private readonly viewChangedListeners = new Set<() => void>();

  constructor(readonly domElement: HTMLElement) {}

  /**
   * Watch for the view changing — the camera moved or zoomed, the canvas
   * resized. Returns the function that stops watching.
   *
   * Anything that answers a question about where the cursor is over the
   * ground has to ask it again when this fires: the camera is nobody's to
   * hold still, and it moves without a pointer event to say so.
   */
  onViewChanged(listener: () => void): () => void {
    this.viewChangedListeners.add(listener);
    return () => this.viewChangedListeners.delete(listener);
  }

  /**
   * Announce that the view has changed, called by whoever changed it.
   *
   * The camera is moved through here rather than by here, so the viewport
   * cannot see a move happen — it is told, by the same code that made it.
   * Told, it first fits the clip range to where the camera now is, then
   * tells the listeners.
   */
  notifyViewChanged(): void {
    this.fitClipRange();
    for (const listener of this.viewChangedListeners) listener();
  }

  /** Match the projection to the canvas. Call whenever the canvas resizes. */
  resize(widthPixels: Pixels, heightPixels: Pixels): void {
    this.camera.aspect = widthPixels / heightPixels;
    this.camera.updateProjectionMatrix();
    this.notifyViewChanged();
  }

  /**
   * Scale the clip range with the camera's height (`NEAR_PLANE_PER_HEIGHT`).
   * A camera on or below the ground — not yet placed — keeps the range it
   * has: there is no height to scale by.
   */
  private fitClipRange(): void {
    const height = this.camera.position.y;
    if (height <= 0) return;
    this.camera.near = height * NEAR_PLANE_PER_HEIGHT;
    this.camera.far = height * FAR_PLANE_PER_HEIGHT;
    this.camera.updateProjectionMatrix();
  }

  /**
   * World meters one pixel spans on the ground at `at`, along the screen's
   * horizontal.
   *
   * - `z`: the depth of `at`, its distance along the camera's view axis
   * - `H`: the canvas height in pixels
   * - a plane square to the view axis at depth `z` spans `2z·tan(fov/2)`
   *   across `H`
   * - the camera never rolls → its sideways axis lies on the ground → a step
   *   along the ground in that direction keeps the depth, and moves on
   *   screen as it would on that plane:
   *
   *       metersPerPixel = 2z · tan(fov/2) / H
   *
   * - toward or away from the camera, a step changes the depth too: the
   *   ground is seen at a slant there, and a pixel spans more of it — not
   *   accounted for
   * - straight down, every ground point has `z = h` → one scale everywhere
   * - pixels are square (the projection keeps the canvas aspect) → `H`
   *   alone, never the width
   * - behind the camera `z` is negative, and so is the answer → `at` should
   *   be in view
   */
  private metersPerPixelAt(at: Vec2): number {
    const toPoint = this.worldPoint
      .set(at.x, 0, at.z)
      .sub(this.camera.position);
    const depth = toPoint.dot(
      this.camera.getWorldDirection(this.viewDirection),
    );
    const { height } = this.domElement.getBoundingClientRect();
    return (2 * depth * Math.tan(FIELD_OF_VIEW / 2)) / height;
  }

  /**
   * How far `pixels` on screen reach on the ground at `at`. Signed: an
   * offset keeps its direction.
   *
   * Where matters: tilted, the ground further up the screen is further from
   * the camera, and a pixel spans more of it.
   */
  pixelsToMeters(pixels: Pixels, at: Vec2): Meters {
    return pixels * this.metersPerPixelAt(at);
  }

  /**
   * How far the camera is from the ground point at the center of the canvas:
   * the point the view is centered on. Null if the view axis never meets the
   * ground.
   *
   * - `h`: the camera's height, `v`: its view direction, unit length
   * - the axis `p + s·v` meets the ground where `h + s·v.y = 0`:
   *
   *       s = h / −v.y
   *
   * - `v` is unit → `s` is the distance itself, not just a parameter
   * - looking level or up (`v.y ≥ 0`), or from on or below the ground → null
   */
  centerGroundDistance(): Meters | null {
    const height = this.camera.position.y;
    const down = -this.camera.getWorldDirection(this.viewDirection).y;
    if (height <= 0 || down <= 0) return null;
    return height / down;
  }

  /**
   * The point on the ground plane under a pixel.
   *
   * Null if the ray never meets the ground — impossible looking straight
   * down, but a tilted camera can point at the horizon or away from it.
   */
  screenToGround(point: ScreenPoint): Vec2 | null {
    const rect = this.domElement.getBoundingClientRect();
    this.normalizedPoint.set(
      ((point.x - rect.left) / rect.width) * 2 - 1,
      -(((point.y - rect.top) / rect.height) * 2 - 1),
    );

    this.raycaster.setFromCamera(this.normalizedPoint, this.camera);
    const hit = this.raycaster.ray.intersectPlane(
      GROUND_PLANE,
      this.worldPoint,
    );
    return hit === null ? null : { x: hit.x, z: hit.z };
  }

  /** Where a point on the ground plane lands on the canvas. */
  groundToScreen(point: Vec2): ScreenPoint {
    this.worldPoint.set(point.x, 0, point.z).project(this.camera);
    const rect = this.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((this.worldPoint.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - this.worldPoint.y) / 2) * rect.height,
    };
  }
}
