import { distanceBetweenLines } from "../../src/core/geometry/lineGeometry";
import type { Connection } from "../../src/core/lanes/connection";
import { ONE_LANE_PROFILE } from "../../src/input/SectionSettings";
import {
  ARROW,
  connectionsFrom,
  label,
  laneJunction,
  piecesPath,
  surfaceOf,
} from "./laneConnectionShape";
import { LAYOUT_STYLE } from "./layoutParts";
import { HIGHLIGHT, MUTED, picture, zDownPanel } from "./svg";

/**
 * docs/lanes.md, Conflicts: which connections of a cross conflict, asked from
 * the lane graph itself.
 *
 * Drawn with +z down, as the app shows the ground (`zDownPanel`).
 */

const PANEL_PIXELS = 300;
const GAP_PIXELS = 40;

const CONFLICT = "#e8590c";
const FREE = "#2b8a3e";

const STYLE = `${LAYOUT_STYLE}
  .lane { fill: none; stroke: #ffffff; stroke-width: 1px; vector-effect: non-scaling-stroke; marker-end: url(#arrow); }
  .own { fill: none; stroke: ${HIGHLIGHT}; stroke-width: 4px; vector-effect: non-scaling-stroke; }
  .conflict { fill: none; stroke: ${CONFLICT}; stroke-width: 2px; vector-effect: non-scaling-stroke; }
  .free { fill: none; stroke: ${FREE}; stroke-width: 2px; vector-effect: non-scaling-stroke; }`;

export function laneConflicts(): string {
  // S toward +z (down), W toward −x, N toward −z, E toward +x.
  const junction = laneJunction(
    [90, 180, 270, 0].map((degrees) => ({
      degrees,
      profile: ONE_LANE_PROFILE,
    })),
    22,
  );
  const [s, w, n, e] = junction.sections;
  const from = (a: typeof s, b: typeof s): Connection =>
    connectionsFrom(junction, a, b)[0];

  const straightOn = from(w, e);
  const conflicts = junction.graph.conflictsOf(straightOn);
  const others = junction.graph
    .connectionsAt(junction.node)
    .filter((c) => c.incoming !== straightOn.incoming)
    .map((c) => path(c, conflicts.has(c) ? "conflict" : "free"));

  const rightTurns = [from(s, e), from(e, n), from(n, w), from(w, s)];
  const leftTurns = [from(w, n), from(e, s)] as const;

  const panels = [
    {
      title: "Straight on from W to E",
      meters: 18,
      lines: others.join("") + path(straightOn, "own"),
      caption: [
        `Conflicts with ${conflicts.size} others (orange): they cross it,`,
        "or end in the same lane. The green ones don't.",
      ],
    },
    {
      title: "Every right turn",
      meters: 18,
      lines: rightTurns.map((c) => path(c, "free")).join(""),
      caption: ["No conflicts: all four can go at once."],
    },
    {
      title: "Opposite left turns, closer",
      meters: 9,
      lines: leftTurns.map((c) => path(c, "free")).join(""),
      caption: [
        `Only ${gapBetween(...leftTurns).toFixed(1)} m apart in the middle, but they never`,
        "meet: no conflict.",
      ],
    },
  ];

  const left = (i: number) => 20 + i * (PANEL_PIXELS + GAP_PIXELS);
  const top = 40;
  const bottom = top + PANEL_PIXELS;
  const drawn = panels.map(({ title, meters, lines, caption }, i) => {
    const names =
      label({ x: 5.5, z: 8 }, "S", 1.3, "middle", 600) +
      label({ x: -8, z: 5.5 }, "W", 1.3, "middle", 600) +
      label({ x: -5.5, z: -8 }, "N", 1.3, "middle", 600) +
      label({ x: 8, z: -5.5 }, "E", 1.3, "middle", 600);
    const text = caption
      .map(
        (line, l) =>
          `<text x="${left(i)}" y="${bottom + 24 + l * 20}">${line}</text>`,
      )
      .join("");
    return (
      `<text x="${left(i)}" y="${top - 12}" font-weight="600">${title}</text>` +
      zDownPanel(
        left(i),
        top,
        PANEL_PIXELS,
        { x: 0, z: 0 },
        meters,
        surfaceOf(junction) + lines,
        names,
      ) +
      text
    );
  });

  return picture(
    left(panels.length) - GAP_PIXELS + 20,
    bottom + 90,
    STYLE,
    `${ARROW}
${drawn.join("\n")}
<text x="20" y="${bottom + 72}" font-size="12" fill="${MUTED}">Right-hand traffic. Left panel: the other two turns from W are not drawn, they start from the same lane.</text>`,
  );
}

function path(
  { centerline }: Connection,
  cls: "own" | "conflict" | "free",
): string {
  return piecesPath(centerline.pieces, cls);
}

/** The shortest distance between two connections' centerlines, in meters. */
function gapBetween(a: Connection, b: Connection): number {
  return Math.min(
    ...a.centerline.pieces.flatMap((p) =>
      b.centerline.pieces.map((q) =>
        distanceBetweenLines(
          p.from,
          p.to,
          p.geometry,
          q.from,
          q.to,
          q.geometry,
        ),
      ),
    ),
  );
}
