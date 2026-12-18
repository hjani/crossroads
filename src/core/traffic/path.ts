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
import type { Connection } from "../lanes/connection";
import type { Lane } from "../lanes/lane";
import type { Meters } from "../units";
import type { LaneRoute } from "./laneRoute";

/** A line of a path, `from → to` the way the car drives it. */
export interface PathLine extends PrimitiveLine {
  /** Along the line. */
  readonly length: Meters;
  /** Along the path, from the start of the path to the line's `from`. */
  readonly start: Meters;
}

/** A lane or a connection a path runs along: one or more of its lines. */
export interface PathPart {
  readonly laneOrConnection: Lane | Connection;
  /** Along the path, from the start of the path to where it joins the part. */
  readonly start: Meters;
  /**
   * Along the part, from the start of the part to where the path joins it: the path's
   * start on its first lane, else 0.
   */
  readonly offset: Meters;
}

/**
 * What a car drives: lines end to end in driving order, each starting where
 * the one before ends, and the lanes and connections they run along. See
 * `docs/traffic.md`, Path.
 */
export interface Path {
  readonly lines: readonly PathLine[];
  /** In driving order; none on a path not built from a lane route. */
  readonly parts: readonly PathPart[];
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
 * → a zero-length connection adds nothing, not even a part; start and goal
 * at one place → no lines.
 */
export function pathOf(route: LaneRoute): Path {
  const { lanes, connections, start, goal } = route;
  const last = lanes.length - 1;
  const lines: PathLine[] = [];
  const parts: PathPart[] = [];
  lanes.forEach((lane, k) => {
    const { from, to, geometry } = lane.centerline;
    const length = lineLength(from, to, geometry);
    const cutStart = k === 0 ? start : 0;
    let firstLine = lines.length;
    pushCut(
      lines,
      lane.centerline,
      length,
      cutStart,
      k === last ? length - goal : 0,
    );
    pushPart(parts, lines, lane, firstLine, cutStart);
    if (k < last) {
      const connection = connections[k];
      firstLine = lines.length;
      for (const piece of connection.centerline.pieces) {
        pushCut(lines, piece, lineLength(piece.from, piece.to, piece.geometry));
      }
      pushPart(parts, lines, connection, firstLine, 0);
    }
  });
  return { lines, parts, version: route.version };
}

/**
 * A path along `lines` as they are given, on no lane or connection: for a
 * path not built from a lane route, as in tests and pictures.
 */
export function pathAlong(
  lines: readonly PrimitiveLine[],
  version: number,
): Path {
  const pathLines: PathLine[] = [];
  for (const { from, to, geometry } of lines) {
    pathLines.push({
      from,
      to,
      geometry,
      length: lineLength(from, to, geometry),
      start: endOf(pathLines),
    });
  }
  return { lines: pathLines, parts: [], version };
}

/**
 * `laneOrConnection` added to `parts`, if any lines were added for it from
 * `firstLine` on; `offset` where along it the path joins it.
 */
function pushPart(
  parts: PathPart[],
  lines: readonly PathLine[],
  laneOrConnection: Lane | Connection,
  firstLine: number,
  offset: Meters,
): void {
  if (lines.length > firstLine) {
    parts.push({ laneOrConnection, start: lines[firstLine].start, offset });
  }
}

/** Along the path, from its start to the end of its last line so far. */
function endOf(lines: readonly PathLine[]): Meters {
  const last = lines.at(-1);
  return last === undefined ? 0 : last.start + last.length;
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
      lines.push({ ...piece, length: pieceLength, start: endOf(lines) });
    }
  }
}

/** How far along a path a progress has reached, from the path's start. */
export function distanceAlong(path: Path, progress: PathProgress): Meters {
  return lineAt(path, progress).start + progress.s;
}

/**
 * The part a distance along a path is on: the last one starting at or before
 * it; the first for a distance before the path's start. Searched from part
 * `from` on, which must be at or before the answer. −1 on a path of no parts.
 */
export function partIndexAt(path: Path, distance: Meters, from = 0): number {
  const { parts } = path;
  if (parts.length === 0) {
    return -1;
  }
  let index = from;
  while (index + 1 < parts.length && parts[index + 1].start <= distance) {
    index++;
  }
  return index;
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
