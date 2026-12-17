import {
  lineDirectionAt,
  lineLength,
  pointOnLine,
  primitivesOf,
  trimLine,
  type Line,
  type PrimitiveLine,
} from "../geometry/lineGeometry";
import { SAME_POINT_METERS, type Vec2 } from "../geometry/point";
import type { Meters } from "../units";
import type { LaneRoute } from "./laneRoute";

/** A line of a path, `from → to` the way the car drives it. */
export interface PathLine extends PrimitiveLine {
  /** Along the line. */
  readonly length: Meters;
}

/**
 * What a car drives: lines end to end in driving order, each starting where
 * the one before ends. Only shapes, no sections or nodes. See
 * `docs/traffic.md`, Path.
 */
export interface Path {
  readonly lines: readonly PathLine[];
  /** The network version of the route it was built from; valid only for it. */
  readonly version: number;
}

/**
 * How far along a path: the line reached, and `s`, how far along it from its
 * `from`. Only grows as a car drives.
 */
export interface PathProgress {
  readonly line: number;
  readonly s: Meters;
}

/**
 * The path along a lane route, stamped with its version: its lanes'
 * centerlines, and between each two the connection's pieces; the first lane
 * cut to start at `start`, the last to end at `goal`.
 *
 * `L` a lane's length; `start` and `goal` are meters along their lane from
 * its entry:
 *
 * - first lane: `start` cut off its start
 * - last lane: `L − goal` cut off its end
 * - one lane: both cuts, on one line
 *
 * A biarc lane is split at its join into its two pieces.
 *
 * A line shorter than `SAME_POINT_METERS` is left out: it has no heading.
 * → a zero-length connection adds nothing; start and goal at one place → no
 * lines.
 */
export function pathOf(route: LaneRoute): Path {
  const { lanes, connections, start, goal } = route;
  const last = lanes.length - 1;
  const lines: PathLine[] = [];
  lanes.forEach(({ centerline }, k) => {
    const { from, to, geometry } = centerline;
    const length = lineLength(from, to, geometry);
    pushCut(
      lines,
      centerline,
      length,
      k === 0 ? start : 0,
      k === last ? length - goal : 0,
    );
    if (k < last) {
      for (const piece of connections[k].centerline.pieces) {
        pushCut(lines, piece, lineLength(piece.from, piece.to, piece.geometry));
      }
    }
  });
  return { lines, version: route.version };
}

/**
 * `line`, `length` meters long, with `cutStart` and `cutEnd` meters cut off
 * its ends, added to `lines` piece by piece — leaving out what is shorter
 * than `SAME_POINT_METERS`, the whole of it or a piece.
 */
function pushCut(
  lines: PathLine[],
  line: Line,
  length: Meters,
  cutStart: Meters = 0,
  cutEnd: Meters = 0,
): void {
  if (length - cutStart - cutEnd < SAME_POINT_METERS) {
    return;
  }
  // An uncut line is kept as it is: trimming an arc works out both its ends
  // again, a hair off where the next line starts.
  const cut =
    cutStart === 0 && cutEnd === 0
      ? line
      : trimLine(line.from, line.to, line.geometry, cutStart, cutEnd);
  for (const piece of primitivesOf(cut.from, cut.to, cut.geometry)) {
    const pieceLength = lineLength(piece.from, piece.to, piece.geometry);
    if (pieceLength >= SAME_POINT_METERS) {
      lines.push({ ...piece, length: pieceLength });
    }
  }
}

/** The point a progress has reached on a path. */
export function pointOnPath(path: Path, progress: PathProgress): Vec2 {
  const line = lineAt(path, progress);
  return pointOnLine(
    line.from,
    line.to,
    line.geometry,
    progress.s / line.length,
  );
}

/** Which way a path heads at a progress, as a unit vector. */
export function directionOnPath(path: Path, progress: PathProgress): Vec2 {
  const line = lineAt(path, progress);
  return lineDirectionAt(
    line.from,
    line.to,
    line.geometry,
    progress.s / line.length,
  );
}

/**
 * A progress `distance` further along a path. Past its line's end, the rest
 * is carried into the next line, as many as it takes → a line shorter than
 * `distance` is passed whole. Stops at the end of the last line.
 */
export function advanceAlong(
  path: Path,
  progress: PathProgress,
  distance: Meters,
): PathProgress {
  let line = progress.line;
  let s = progress.s + distance;
  let current = lineAt(path, progress);
  while (s > current.length && line < path.lines.length - 1) {
    s -= current.length;
    line++;
    current = path.lines[line];
  }
  return { line, s: Math.min(s, current.length) };
}

/** The line a progress is on; throws for one off the path. */
export function lineAt(path: Path, progress: PathProgress): PathLine {
  const line: PathLine | undefined = path.lines[progress.line];
  if (line === undefined) {
    throw new Error(
      `Progress on line ${progress.line} of a path of ${path.lines.length}`,
    );
  }
  return line;
}
