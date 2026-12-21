import { arcPolyline } from "../../src/core/geometry/arc";
import {
  STRAIGHT,
  type PrimitiveLine,
} from "../../src/core/geometry/lineGeometry";
import {
  angleOf,
  distance,
  turnAngle,
  unitDirection,
  type Vec2,
} from "../../src/core/geometry/point";
import { STEP_SECONDS } from "../../src/core/simulation/SimulationClock";
import { pathAlong } from "../../src/core/traffic/path";
import { Vehicle } from "../../src/core/traffic/vehicle";
import { CAR } from "../../src/core/traffic/vehicleType";
import {
  dimension,
  EDGE,
  HIGHLIGHT,
  INK,
  legend,
  MUTED,
  panel,
  picture,
  polygon,
  squareAround,
  svgPoint,
} from "./svg";

/**
 * docs/vehicle.md, Turning and Steering: the front axle follows the path, the
 * rear is dragged after it, cuts inside and settles on radius `√(R² − L²)`.
 * A real `Vehicle` driven through a half circle, its wheelbase longer than a
 * car's so the cut shows. Beside it, a close-up of the nearly settled car:
 * its front wheels turned by `δ`, where `sin δ = L/R`.
 */

const FRONT_COLOR = "#2f6fdb";
const REAR_COLOR = "#2b9348";
const TEXT_METERS = 1;
const CLOSE_UP_TEXT_METERS = 0.45;

/** `R` and `L`: a 6-8-10 triangle → the rear settles on radius 8. */
const RADIUS = 10;
const WHEELBASE = 6;
/** The straights before and after the half circle. */
const ENTRY = 6;
const EXIT = 12;

/** A body around its axles: a car's overhang, a bus's width. */
const OVERHANG = 0.9;
const BODY_WIDTH = 2.5;

/** The close-up's wheels: their size, and how far apart a pair stands. */
const WHEEL_LENGTH = 1;
const WHEEL_WIDTH = 0.4;
const TRACK = 1.9;
/** How far the close-up's direction lines reach past the front axle. */
const DIRECTION_LENGTH = 3.5;
/** The radius of the close-up's angle marks. */
const ANGLE_RADIUS = 2.2;

/** Where along the path, in meters, a body is drawn; one more at the goal. */
const BODIES_AT = [3, 14, 24, 40];
/** Where the triangle is drawn: 150° into the half circle, nearly settled. */
const TRIANGLE_AT = ENTRY + (RADIUS * 5 * Math.PI) / 6;

/** Rear track points closer than this to the last one kept are dropped. */
const TRACK_SPACING = 0.2;

interface Axles {
  readonly front: Vec2;
  readonly rear: Vec2;
}

function pathLine(
  from: Vec2,
  to: Vec2,
  via: Vec2 | null = null,
): PrimitiveLine {
  const geometry = via === null ? STRAIGHT : { kind: "arc" as const, via };
  return { from, to, geometry };
}

/** `s` meters from `p` along `d`. */
function along(p: Vec2, d: Vec2, s: number): Vec2 {
  return { x: p.x + d.x * s, z: p.z + d.z * s };
}

function line(a: Vec2, b: Vec2, cls: string): string {
  return `<path class="${cls}" d="M${svgPoint(a)} L${svgPoint(b)}"/>`;
}

/**
 * The angle at `p` from direction `a` to direction `b`: an arc `radius` from
 * `p`, and `text`, `size` meters high, just outside its middle.
 */
function angleMark(
  p: Vec2,
  a: Vec2,
  b: Vec2,
  radius: number,
  text: string,
  size: number,
): string {
  const from = angleOf(a);
  const turn = turnAngle(a, b);
  const at = (share: number, r: number) => {
    const angle = from + share * turn;
    return along(p, { x: Math.cos(angle), z: Math.sin(angle) }, r);
  };
  const arc = Array.from({ length: 17 }, (_, i) => at(i / 16, radius));
  const middle = at(0.5, radius + size);
  return (
    `<polyline class="mark" points="${arc.map(svgPoint).join(" ")}"/>` +
    `<text x="${middle.x}" y="${-middle.z}" font-size="${size}" font-weight="600" ` +
    `text-anchor="middle" dominant-baseline="middle" fill="${HIGHLIGHT}">${text}</text>`
  );
}

export function turning(): string {
  const r = RADIUS;
  const center = { x: 0, z: 0 };
  const settled = Math.sqrt(r * r - WHEELBASE * WHEELBASE);
  const lines = [
    pathLine({ x: r, z: -ENTRY }, { x: r, z: 0 }),
    pathLine({ x: r, z: 0 }, { x: -r, z: 0 }, { x: 0, z: r }),
    pathLine({ x: -r, z: 0 }, { x: -r, z: -EXIT }),
  ];
  const car = new Vehicle(pathAlong(lines, 0), {
    ...CAR,
    wheelbase: WHEELBASE,
  });

  // Driven to the goal; `s` the front's meters along the path.
  const axlesNow = (): Axles => ({ front: car.frontAxle, rear: car.rearAxle });
  const rearTrack = [car.rearAxle];
  const bodies: Axles[] = [];
  let triangle: Axles | null = null;
  let s = 0;
  for (let i = 0; i < 100_000 && !car.arrived; i++) {
    const before = s;
    car.step(STEP_SECONDS);
    s += car.speed * STEP_SECONDS;
    const passed = (at: number) => before < at && at <= s;
    if (BODIES_AT.some(passed)) {
      bodies.push(axlesNow());
    }
    if (passed(TRIANGLE_AT)) {
      triangle = axlesNow();
    }
    if (
      distance(rearTrack[rearTrack.length - 1], car.rearAxle) >= TRACK_SPACING
    ) {
      rearTrack.push(car.rearAxle);
    }
  }
  if (triangle === null) {
    throw new Error("turning picture: the car never reached the triangle");
  }
  bodies.push(axlesNow());
  rearTrack.push(car.rearAxle);

  const polyline = (points: readonly Vec2[], cls: string) =>
    `<polyline class="${cls}" points="${points.map(svgPoint).join(" ")}"/>`;
  const dot = (p: Vec2, color: string, radius = 0.4) =>
    `<circle cx="${p.x}" cy="${-p.z}" r="${radius}" fill="${color}"/>`;
  const label = (p: Vec2, text: string, dz: number, size = TEXT_METERS) =>
    `<text x="${p.x}" y="${-(p.z + dz)}" font-size="${size}" ` +
    `text-anchor="middle" dominant-baseline="middle">${text}</text>`;

  // The box from `OVERHANG` behind the rear axle to as far past the front.
  const box = ({ front, rear }: Axles) => {
    const h = unitDirection(rear, front);
    const n = { x: -h.z, z: h.x };
    const corner = (p: Vec2, alongBody: number, across: number) =>
      along(along(p, h, alongBody), n, across);
    const w = BODY_WIDTH / 2;
    return polygon(
      [
        corner(rear, -OVERHANG, -w),
        corner(front, OVERHANG, -w),
        corner(front, OVERHANG, w),
        corner(rear, -OVERHANG, w),
      ],
      `class="body"`,
    );
  };
  const axles = ({ front, rear }: Axles, radius = 0.4) =>
    line(rear, front, "axles") +
    dot(front, FRONT_COLOR, radius) +
    dot(rear, REAR_COLOR, radius);

  // A right-angle mark at the rear axle, between the body and the radius.
  const { front: f, rear: b } = triangle;
  const square = (() => {
    const u = unitDirection(b, f);
    const v = unitDirection(b, center);
    const m = 0.8;
    return polyline(
      [along(b, u, m), along(along(b, u, m), v, m), along(b, v, m)],
      "mark",
    );
  })();

  const settleLine = polyline(
    arcPolyline(
      { x: settled, z: 0 },
      { x: -settled, z: 0 },
      { x: 0, z: settled },
      0.01,
    ),
    "settle",
  );
  const pathLines = lines
    .map((l) =>
      polyline(
        l.geometry.kind === "arc"
          ? arcPolyline(l.from, l.to, l.geometry.via, 0.01)
          : [l.from, l.to],
        "front",
      ),
    )
    .join("");

  // Boxes under the tracks, axles over them. Each dimension goes the way that
  // puts its label outside the triangle.
  const content =
    bodies.map(box).join("") +
    settleLine +
    pathLines +
    polyline(rearTrack, "rear") +
    bodies.map((body) => axles(body)).join("") +
    dimension(center, f, "R", TEXT_METERS) +
    dimension(b, center, "√(R² − L²)", TEXT_METERS) +
    dimension(f, b, "L", TEXT_METERS) +
    square +
    dot(f, FRONT_COLOR) +
    dot(b, REAR_COLOR) +
    dot(center, INK) +
    label(center, "O", -1.2);

  // The close-up. `h` the heading; `t` the path's direction at the front
  // axle: on the arc, at a right angle to its radius, the way the path runs
  // (from +x toward +z).
  const h = unitDirection(b, f);
  const u = unitDirection(center, f);
  const t = { x: -u.z, z: u.x };
  const across = { x: -h.z, z: h.x };
  const wheel = (axle: Vec2, side: number, d: Vec2) => {
    const c = along(axle, across, (side * TRACK) / 2);
    const n = { x: -d.z, z: d.x };
    const corner = (l: number, w: number) => along(along(c, d, l), n, w);
    const l = WHEEL_LENGTH / 2;
    const w = WHEEL_WIDTH / 2;
    return polygon(
      [corner(-l, -w), corner(l, -w), corner(l, w), corner(-l, w)],
      `class="wheel"`,
    );
  };
  const tip = along(f, t, DIRECTION_LENGTH);
  const headBase = along(tip, t, -0.5);
  const sideways = { x: -t.z, z: t.x };
  const closeUp =
    settleLine +
    pathLines +
    box(triangle) +
    [-1, 1].map((side) => wheel(b, side, h) + wheel(f, side, t)).join("") +
    line(b, center, "radius") +
    dimension(center, f, "R", CLOSE_UP_TEXT_METERS) +
    dimension(f, b, "L", CLOSE_UP_TEXT_METERS) +
    square +
    line(f, along(f, h, DIRECTION_LENGTH), "extension") +
    line(f, headBase, "direction") +
    polygon(
      [tip, along(headBase, sideways, 0.25), along(headBase, sideways, -0.25)],
      `fill="${FRONT_COLOR}"`,
    ) +
    angleMark(f, h, t, ANGLE_RADIUS, "δ", CLOSE_UP_TEXT_METERS) +
    angleMark(center, b, f, ANGLE_RADIUS, "δ", CLOSE_UP_TEXT_METERS) +
    axles(triangle, 0.2) +
    dot(center, INK, 0.2) +
    label(center, "O", -0.6, CLOSE_UP_TEXT_METERS);

  const size = 440;
  const right = size + 40;
  const ground = squareAround(
    [...rearTrack, { x: r, z: r }, { x: -r, z: -EXIT }],
    BODY_WIDTH,
  );
  const closeUpGround = squareAround(
    [center, f, b, tip, along(f, h, DIRECTION_LENGTH)],
    1.5,
  );
  return picture(
    2 * size + 60,
    34 + size + 110,
    `.front { fill: none; stroke: ${FRONT_COLOR}; stroke-width: 3px; vector-effect: non-scaling-stroke; }
     .rear { fill: none; stroke: ${REAR_COLOR}; stroke-width: 2px; vector-effect: non-scaling-stroke; }
     .settle { fill: none; stroke: ${MUTED}; stroke-width: 1px; stroke-dasharray: 5 4; vector-effect: non-scaling-stroke; }
     .body { fill: #e9ecef; fill-opacity: 0.75; stroke: ${EDGE}; stroke-width: 1px; vector-effect: non-scaling-stroke; }
     .wheel { fill: #495057; }
     .axles { fill: none; stroke: ${INK}; stroke-width: 1.5px; vector-effect: non-scaling-stroke; }
     .radius { fill: none; stroke: ${MUTED}; stroke-width: 1px; vector-effect: non-scaling-stroke; }
     .extension { fill: none; stroke: ${INK}; stroke-width: 1px; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }
     .direction { fill: none; stroke: ${FRONT_COLOR}; stroke-width: 2px; vector-effect: non-scaling-stroke; }
     .mark { fill: none; stroke: ${HIGHLIGHT}; stroke-width: 1px; vector-effect: non-scaling-stroke; }`,
    `<text x="20" y="24" font-weight="600">Turning: the rear axle cuts inside, onto radius √(R² − L²)</text>
<text x="${right}" y="24" font-weight="600">Steering: sin δ = L / R</text>
${panel(20, 34, size, ground, content)}
${panel(right, 34, size, closeUpGround, closeUp)}
${legend(20, 34 + size + 30, 220, [
  { fill: FRONT_COLOR, label: "Front axle: on the path" },
  { fill: REAR_COLOR, label: "Rear axle: dragged after it" },
])}
<text x="${right}" y="${34 + size + 30}">δ: from the body to the path's direction at the front axle;</text>
<text x="${right}" y="${34 + size + 52}">the same angle at O, between the radii to the two axles.</text>
<text x="20" y="${34 + size + 80}">R = ${r} m, L = ${WHEELBASE} m: a bus's wheelbase, longer than a car's, so the cut shows.</text>
<text x="20" y="${34 + size + 100}" font-size="12" fill="${MUTED}">Dashed: radius √(R² − L²), where the rear settles, the body tangent to it.</text>`,
  );
}
