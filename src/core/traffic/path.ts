import {
  lineDirectionAt,
  pointOnLine,
  reverseLine,
  trimLine,
  type Line,
} from "../geometry/lineGeometry";
import { SAME_POINT_METERS, type Vec2 } from "../geometry/point";
import type { RoadNetwork } from "../network/RoadNetwork";
import type { RoadNetworkRoute } from "../routing/route";

/** A line of a path, `from → to` the way the car drives it. */
export interface PathLine extends Line {
  /** In meters, along the line. */
  readonly length: number;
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
 * How far along a path: the line reached, and `s`, meters along it from its
 * `from`. Only grows as a car drives.
 */
export interface PathProgress {
  readonly line: number;
  readonly s: number;
}

/**
 * The path along a route, stamped with its version: a line per step, the
 * step's section centerline the way it is driven, the first cut to start at
 * the route's start and the last to end at its goal.
 *
 * `L` a step's section length, `a(s)` a section location's `s` measured along
 * the driven line: `s` for `+1`, `L − s` for `−1`.
 *
 * - first step: `a(s_start)` cut off its start
 * - last step: `L − a(s_goal)` cut off its end
 * - one step: both cuts, on one line
 * - its length: `L` less the cuts → no line measured again
 *
 * A line shorter than `SAME_POINT_METERS` is left out: it has no heading.
 * → start and goal at one place → no lines.
 */
export function pathOf(network: RoadNetwork, route: RoadNetworkRoute): Path {
  const last = route.steps.length - 1;
  const lines: PathLine[] = [];
  route.steps.forEach(({ section: id, sign }, i) => {
    const section = network.getSection(id);
    const from = network.getNode(section.from).position;
    const to = network.getNode(section.to).position;
    const driven: Line =
      sign === 1
        ? { from, to, geometry: section.centerlineGeometry }
        : reverseLine(from, to, section.centerlineGeometry);

    const along = (s: number): number => (sign === 1 ? s : section.length - s);
    const cutStart = i === 0 ? along(route.start.s) : 0;
    const cutEnd = i === last ? section.length - along(route.goal.s) : 0;
    const length = section.length - cutStart - cutEnd;
    if (length < SAME_POINT_METERS) {
      return;
    }
    // An uncut line is kept as it is: trimming an arc works out both its
    // ends again, a hair off the node positions.
    const line =
      cutStart === 0 && cutEnd === 0
        ? driven
        : trimLine(driven.from, driven.to, driven.geometry, cutStart, cutEnd);
    lines.push({ ...line, length });
  });
  return { lines, version: route.version };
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
 * A progress `meters` further along a path. Past its line's end, the rest is
 * carried into the next line, as many as it takes → a line shorter than
 * `meters` is passed whole. Stops at the end of the last line.
 */
export function advanceAlong(
  path: Path,
  progress: PathProgress,
  meters: number,
): PathProgress {
  let line = progress.line;
  let s = progress.s + meters;
  let current = lineAt(path, progress);
  while (s > current.length && line < path.lines.length - 1) {
    s -= current.length;
    line++;
    current = path.lines[line];
  }
  return { line, s: Math.min(s, current.length) };
}

/** The line a progress is on; throws for one off the path. */
function lineAt(path: Path, progress: PathProgress): PathLine {
  const line: PathLine | undefined = path.lines[progress.line];
  if (line === undefined) {
    throw new Error(
      `Progress on line ${progress.line} of a path of ${path.lines.length}`,
    );
  }
  return line;
}
