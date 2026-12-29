import { distanceBetweenLines } from "../geometry/lineGeometry";
import { SAME_POINT_METERS } from "../geometry/point";
import type { Connection } from "./connection";

/**
 * Which connections at one node conflict: for each of `connections`, the
 * others its centerline meets, by crossing or by ending in the same lane.
 * Connections leaving the same lane never conflict. See `docs/lanes.md`,
 * Conflicts.
 */
export function conflictsAmong(
  connections: readonly Connection[],
): Map<Connection, ReadonlySet<Connection>> {
  const conflicts = new Map<Connection, Set<Connection>>();
  for (const connection of connections) {
    conflicts.set(connection, new Set());
  }
  for (const [a, conflictsOfA] of conflicts) {
    for (const [b, conflictsOfB] of conflicts) {
      if (a === b) {
        // Each pair once: the rest are tested against `a` on their own turn.
        break;
      }
      if (a.incoming !== b.incoming && centerlinesMeet(a, b)) {
        conflictsOfA.add(b);
        conflictsOfB.add(a);
      }
    }
  }
  return conflicts;
}

/** Two lines ending in the same lane meet too: at its entry. */
function centerlinesMeet(a: Connection, b: Connection): boolean {
  return a.centerline.pieces.some((p) =>
    b.centerline.pieces.some(
      (q) =>
        distanceBetweenLines(
          p.from,
          p.to,
          p.geometry,
          q.from,
          q.to,
          q.geometry,
        ) <= SAME_POINT_METERS,
    ),
  );
}
