import * as THREE from "three";
import type { Vec2 } from "../core/geometry/point";
import type {
  Meters,
  Pixels,
  PixelsPerSecond,
  Radians,
  Seconds,
} from "../core/units";
import type { ScreenPoint, Viewport } from "../render/Viewport";
import type { CameraControls } from "./CameraControls";

/** Middle button. */
const ORBIT_BUTTON = 1;
/** Right button. */
const PAN_BUTTON = 2;

/** The camera's distance from the pivot: where it starts, and its limits. */
const INITIAL_CAMERA_DISTANCE: Meters = 500;
const MIN_CAMERA_DISTANCE: Meters = 25;
const MAX_CAMERA_DISTANCE: Meters = 5000;

/** The camera's tilt above the horizon: straight down, and the lowest. */
const MAX_TILT: Radians = Math.PI / 2;
const MIN_TILT: Radians = Math.PI / 12;

/** How far a drag or a scroll turns or tilts the camera, per pixel. */
const ORBIT_RADIANS_PER_PIXEL = 0.005;

/**
 * Zoom change per pixel of wheel delta, applied exponentially: 6% a notch.
 */
const WHEEL_ZOOM_SENSITIVITY = 0.0006;
const PINCH_ZOOM_SENSITIVITY = 0.01;

/**
 * A line of wheel delta in pixels. Firefox's 6 lines a notch come out as
 * Chromium's 100 pixels, near enough.
 */
const WHEEL_LINE_PIXELS: Pixels = 16;

/** Wheel events smaller than this are assumed to come from a touchpad. */
const MOUSE_WHEEL_MIN_DELTA: Pixels = 40;

const KEYBOARD_PAN_PIXELS_PER_SECOND: PixelsPerSecond = 600;

/** Exponential zoom rate while a zoom key is held. */
const KEYBOARD_ZOOM_RATE = 1.5;

/** Turn and tilt rates while an orbit key is held, in radians per second. */
const KEYBOARD_TURN_RATE = Math.PI / 2;
const KEYBOARD_TILT_RATE = Math.PI / 3;

const PAN_KEYS: Record<string, { x: number; y: number }> = {
  arrowleft: { x: -1, y: 0 },
  a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  d: { x: 1, y: 0 },
  arrowup: { x: 0, y: -1 },
  w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
  s: { x: 0, y: 1 },
};

/** `=` and `_` are the unshifted forms of `+` and `-`. */
const ZOOM_KEYS: Record<string, number> = {
  "+": 1,
  "=": 1,
  "-": -1,
  _: -1,
};

/**
 * Each key orbits as a middle-drag would: `Q` as a drag to the left, `R` as
 * one downward — toward straight down.
 */
const ORBIT_KEYS: Record<string, { x: number; y: number }> = {
  q: { x: -1, y: 0 },
  e: { x: 1, y: 0 },
  r: { x: 0, y: 1 },
  f: { x: 0, y: -1 },
};

/**
 * The drag in progress, if any: a pan holds the ground point it grabbed, an
 * orbit where the pointer was last.
 */
type Drag =
  | { readonly kind: "pan"; readonly pointerId: number; readonly grabbed: Vec2 }
  | { readonly kind: "orbit"; readonly pointerId: number; last: ScreenPoint };

/**
 * Google-Maps-style navigation for a perspective camera orbiting a pivot on
 * the ground (`docs/camera-controls.md`): right-drag or scroll to pan, wheel
 * or pinch to zoom about the cursor, middle-drag or Shift+scroll to turn and
 * tilt.
 *
 * Owns where the viewport's camera is and where it looks: always at the
 * pivot, from `distance` away, turned by `heading` and tilted by `tilt`.
 */
export class OrbitCameraControls implements CameraControls {
  /** The ground point at the center of the screen, which the camera looks at. */
  private pivot: Vec2 = { x: 0, z: 0 };
  /** How far the camera is from the pivot — zooming changes this alone. */
  private distance: Meters = INITIAL_CAMERA_DISTANCE;
  /** The camera's turn about the vertical; 0 has world −Z at the screen top. */
  private heading: Radians = 0;
  /** The camera's angle above the horizon, seen from the pivot. */
  private tilt: Radians = MAX_TILT;

  private readonly heldKeys = new Set<string>();
  private drag: Drag | null = null;

  /** Reused by `placeCamera`, so a move costs no allocation. */
  private readonly offset = new THREE.Vector3();

  /**
   * Pointer input is taken from `domElement`, keyboard input and focus
   * loss from `window` — keys are not aimed at any particular element.
   * `clampPivot` keeps the pivot where it may be: the allowed point nearest
   * the one given.
   */
  constructor(
    private readonly viewport: Viewport,
    private readonly domElement: HTMLElement,
    private readonly window: Window,
    private readonly clampPivot: (point: Vec2) => Vec2,
  ) {
    this.placeCamera();
    this.viewport.notifyViewChanged();

    this.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.domElement.addEventListener("pointermove", this.onPointerMove);
    this.domElement.addEventListener("pointerup", this.onPointerUp);
    this.domElement.addEventListener("pointercancel", this.onPointerUp);
    this.domElement.addEventListener("mousedown", this.onMouseDown);
    this.domElement.addEventListener("wheel", this.onWheel, { passive: false });
    this.domElement.addEventListener("contextmenu", this.onContextMenu);
    this.window.addEventListener("keydown", this.onKeyDown);
    this.window.addEventListener("keyup", this.onKeyUp);
    this.window.addEventListener("blur", this.onBlur);
  }

  update(dt: Seconds): void {
    this.updateKeyboardPan(dt);
    this.updateKeyboardZoom(dt);
    this.updateKeyboardOrbit(dt);
  }

  private updateKeyboardPan(dt: Seconds): void {
    const { x, y } = this.heldDirection(PAN_KEYS);
    if (x === 0 && y === 0) return;

    const distance = KEYBOARD_PAN_PIXELS_PER_SECOND * dt;
    const length = Math.hypot(x, y);
    this.panByPixels(
      this.screenCenter,
      (x / length) * distance,
      (y / length) * distance,
    );
  }

  private updateKeyboardZoom(dt: Seconds): void {
    let direction = 0;
    for (const key of this.heldKeys) {
      const zoom = ZOOM_KEYS[key];
      if (zoom) direction += zoom;
    }
    if (direction === 0) return;

    // No cursor to anchor to, so the screen center holds still.
    this.zoomBy(
      Math.exp(direction * KEYBOARD_ZOOM_RATE * dt),
      this.screenCenter,
    );
  }

  private updateKeyboardOrbit(dt: Seconds): void {
    const { x, y } = this.heldDirection(ORBIT_KEYS);
    if (x === 0 && y === 0) return;
    this.orbitBy(-x * KEYBOARD_TURN_RATE * dt, y * KEYBOARD_TILT_RATE * dt);
  }

  /** The sum of the directions of the held keys that `keys` names. */
  private heldDirection(keys: Record<string, { x: number; y: number }>): {
    x: number;
    y: number;
  } {
    let x = 0;
    let y = 0;
    for (const key of this.heldKeys) {
      const direction = keys[key];
      if (direction) {
        x += direction.x;
        y += direction.y;
      }
    }
    return { x, y };
  }

  dispose(): void {
    this.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.domElement.removeEventListener("pointercancel", this.onPointerUp);
    this.domElement.removeEventListener("mousedown", this.onMouseDown);
    this.domElement.removeEventListener("wheel", this.onWheel);
    this.domElement.removeEventListener("contextmenu", this.onContextMenu);
    this.window.removeEventListener("keydown", this.onKeyDown);
    this.window.removeEventListener("keyup", this.onKeyUp);
    this.window.removeEventListener("blur", this.onBlur);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.drag !== null) return;
    const point = screenPointOf(event);
    if (event.button === PAN_BUTTON) {
      // Over no ground there is nothing to grab, and the drag does nothing.
      const grabbed = this.viewport.screenToGround(point);
      if (grabbed === null) return;
      this.drag = { kind: "pan", pointerId: event.pointerId, grabbed };
    } else if (event.button === ORBIT_BUTTON) {
      this.drag = { kind: "orbit", pointerId: event.pointerId, last: point };
    } else {
      return;
    }
    this.domElement.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    const point = screenPointOf(event);
    switch (drag.kind) {
      case "pan":
        // The grabbed point stays under the cursor.
        this.bringGroundUnder(drag.grabbed, point);
        this.viewport.notifyViewChanged();
        break;
      case "orbit":
        this.orbitByPixels(point.x - drag.last.x, point.y - drag.last.y);
        drag.last = point;
        break;
    }
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.drag === null || event.pointerId !== this.drag.pointerId) return;
    this.domElement.releasePointerCapture(event.pointerId);
    this.drag = null;
  };

  /**
   * The browser would otherwise start scrolling by itself on the button that
   * orbits. Its default is on the mouse event, not the pointer event.
   */
  private readonly onMouseDown = (event: MouseEvent): void => {
    if (event.button === ORBIT_BUTTON) event.preventDefault();
  };

  /** The browser menu would otherwise open on the button that pans. */
  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (isTouchpadScroll(event)) {
      // Scrolling moves the viewport, the opposite sense to dragging.
      if (event.shiftKey) {
        this.orbitByPixels(-event.deltaX, -event.deltaY);
      } else {
        this.panByPixels(screenPointOf(event), event.deltaX, event.deltaY);
      }
      return;
    }
    const sensitivity = event.ctrlKey
      ? PINCH_ZOOM_SENSITIVITY
      : WHEEL_ZOOM_SENSITIVITY;
    const deltaY = wheelDeltaYPixels(event, this.domElement.clientHeight);
    this.zoomBy(Math.exp(-deltaY * sensitivity), screenPointOf(event));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.heldKeys.add(event.key.toLowerCase());
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.key.toLowerCase());
  };

  /** Keys held while focus is lost never emit keyup, so drop them all. */
  private readonly onBlur = (): void => {
    this.heldKeys.clear();
  };

  /**
   * Move the view by a screen-space offset, as seen at `at`: the ground
   * `(dx, dy)` away from it comes under it. Nothing happens if either point
   * is over no ground.
   */
  private panByPixels(at: ScreenPoint, dx: Pixels, dy: Pixels): void {
    const ground = this.viewport.screenToGround({ x: at.x + dx, y: at.y + dy });
    if (ground === null) return;
    this.bringGroundUnder(ground, at);
    this.viewport.notifyViewChanged();
  }

  /**
   * Turn and tilt by a drag of `(dx, dy)` pixels: the scene follows the hand,
   * as a turntable grabbed near its front edge would.
   */
  private orbitByPixels(dx: Pixels, dy: Pixels): void {
    this.orbitBy(-dx * ORBIT_RADIANS_PER_PIXEL, dy * ORBIT_RADIANS_PER_PIXEL);
  }

  /** Turn and tilt around the pivot; the tilt stops at its limits. */
  private orbitBy(turn: Radians, tilt: Radians): void {
    this.heading += turn;
    this.tilt = Math.min(Math.max(this.tilt + tilt, MIN_TILT), MAX_TILT);
    this.placeCamera();
    this.viewport.notifyViewChanged();
  }

  /**
   * Move the pivot so that `ground` lies under `screen`, keeping distance,
   * heading and tilt. Nothing happens if `screen` is over no ground.
   *
   * Exact at any tilt: moving the camera by `v` along the ground moves every
   * pixel's ray by `v`, and its ground point with it. With `u` under
   * `screen` now, moving by `ground − u` puts `ground` there.
   *
   * Short of that where `clampPivot` stops the pivot: at the edge, `ground`
   * stays off `screen`.
   *
   * The move alone, without announcing it: a zoom moves the pivot as part of
   * anchoring, and the two are one change to the view, not two.
   */
  private bringGroundUnder(ground: Vec2, screen: ScreenPoint): void {
    const under = this.viewport.screenToGround(screen);
    if (under === null) return;
    this.pivot = this.clampPivot({
      x: this.pivot.x + ground.x - under.x,
      z: this.pivot.z + ground.z - under.z,
    });
    this.placeCamera();
  }

  /**
   * Put the camera where the state says: turned and tilted, `distance` back
   * from the pivot along its own view axis, so it looks at the pivot. Keeps
   * its world matrix current, without announcing the move.
   */
  private placeCamera(): void {
    const { camera } = this.viewport;
    // A camera looks along its own −Z, with +Y up. "YXZ" turns it about the
    // world's vertical first, then tilts it about its own sideways axis → it
    // never rolls. Tilted −90° about X, it looks straight down, with world −Z
    // at the top of the screen.
    camera.rotation.set(-this.tilt, this.heading, 0, "YXZ");
    this.offset.set(0, 0, this.distance).applyQuaternion(camera.quaternion);
    camera.position.set(this.pivot.x, 0, this.pivot.z).add(this.offset);
    // The viewport converts screen positions by raycasting through the
    // camera, and several input events can arrive between two frames.
    camera.updateMatrixWorld();
  }

  /**
   * Zoom about a point on screen, keeping the ground under it in place:
   * the camera moves toward or away from the pivot, then the pivot moves
   * to bring the ground under the anchor back.
   *
   * The anchoring is measured rather than derived: where the ground under
   * the anchor ends up is read back after zooming, so hitting a zoom limit
   * shifts the view by exactly as much as the zoom actually changed. Over
   * no ground there is nothing to hold, and the zoom goes toward the pivot.
   */
  private zoomBy(factor: number, anchor: ScreenPoint): void {
    const groundBefore = this.viewport.screenToGround(anchor);

    const distance = this.distance / factor;
    this.distance = Math.min(
      Math.max(distance, MIN_CAMERA_DISTANCE),
      MAX_CAMERA_DISTANCE,
    );
    this.placeCamera();

    if (groundBefore !== null) this.bringGroundUnder(groundBefore, anchor);

    // The zoom itself changed the view, whether or not the anchor could be
    // held: announced once, after both halves of it have happened.
    this.viewport.notifyViewChanged();
  }

  private get screenCenter(): ScreenPoint {
    const rect = this.domElement.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
}

function screenPointOf(event: MouseEvent): ScreenPoint {
  return { x: event.clientX, y: event.clientY };
}

/**
 * Distinguishes a touchpad two-finger scroll from a mouse wheel tick.
 *
 * The browser reports both as `wheel` events, so this is a heuristic: a
 * pinch sets `ctrlKey`, mice report coarse deltas in whole lines or large
 * pixel steps, and only touchpads scroll horizontally.
 */
function isTouchpadScroll(event: WheelEvent): boolean {
  if (event.ctrlKey) return false;
  if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return false;
  if (event.deltaX !== 0) return true;
  return Math.abs(event.deltaY) < MOUSE_WHEEL_MIN_DELTA;
}

/**
 * `deltaY` in pixels, whatever unit the browser reports it in. A page that
 * reads `deltaMode` first, as `isTouchpadScroll` does, gets lines from
 * Firefox (6 a notch) and pixels from Chromium (100 a notch).
 */
function wheelDeltaYPixels(event: WheelEvent, pageHeight: Pixels): Pixels {
  switch (event.deltaMode) {
    case WheelEvent.DOM_DELTA_LINE:
      return event.deltaY * WHEEL_LINE_PIXELS;
    case WheelEvent.DOM_DELTA_PAGE:
      return event.deltaY * pageHeight;
    default:
      return event.deltaY;
  }
}
