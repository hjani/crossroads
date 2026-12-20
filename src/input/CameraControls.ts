import type { Seconds } from "../core/units";

/**
 * A camera navigation scheme: owns where the camera is and where it looks,
 * in response to user input.
 *
 * Implementations are interchangeable — a caller drives one per frame
 * without depending on the navigation style.
 */
export interface CameraControls {
  /** Advance continuous state (held keys, and later inertia). */
  update(dt: Seconds): void;

  /** Detach event listeners. */
  dispose(): void;
}
