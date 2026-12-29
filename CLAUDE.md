# CrossRoads

Sandbox game for designing road networks (straight/curved sections,
automatic intersections, gridless placement).
See `PROGRESS.md` for current milestone status, and `docs/` for per-subsystem
design notes.

## Tech stack

TypeScript 7 + Three.js (`WebGPURenderer`, shaders in TSL) + Vite, running
in the browser.

## Conventions

- TypeScript strict mode (see `tsconfig.json`). Avoid `any`.
- use of globals like `window`
  (`OrbitCameraControls(viewport, domElement, window)`): Don't reach for a
  global from inside a class.
- US English throughout — identifiers, comments and docs (`center`, not
  `centre`).
- Namespace-import Three.js as `THREE` (`import * as THREE from "three"`),
  matching the library's own convention — not a general project rule, just
  matches how all Three.js docs/examples name it.
  - From `three/webgpu` in a file that uses a WebGPU-only class (the
    renderer, node materials), `three` elsewhere. Both share one core
    build → mixing them is safe. TSL functions come from `three/tsl`.
- Directory layout:
  - `src/core/` — pure logic, no Three.js/rendering dependency. The following
    layers, each importing only the ones before it:
    - `geometry/` — plane geometry on the ground: `Vec2`, segments, arcs,
      the shapes a line runs in (`LineGeometry`) and where two of them
      cross. Knows nothing of the network.
    - `terrain/` — the ground the world stands on: how far it reaches
      (`docs/terrain.md`). Knows nothing of the network.
    - `network/` — the road network data model (nodes, sections), and
      the queries and edits on it.
    - `layout/` — the network as it lies on the ground: junctions and
      roadways (`docs/road-layout.md`).
    - `lanes/` — where cars drive: lanes along roadways, connections
      across junctions (`docs/lanes.md`).
    - `routing/` — routes over the network: which sections to drive, and
      which way (`docs/routing.md`).
    - `traffic/` — cars driving the network: the path a route gives, cars
      moving along it (`docs/traffic.md`), and the lights at junctions
      (`docs/junction-control.md`).
    - `simulation/` — apart from the layers above: the fixed-step clock that
      steps them (`docs/simulation.md`). Imports none of them, none imports
      it.
    - `random.ts` — apart too: a seeded generator, for anything that must
      repeat. Imports nothing; any layer may import it.
    - `units.ts` — apart too: the unit types (`Meters`, `MetersPerSecond`,
      …). Imports nothing; any layer may import it.
  - `src/render/` — Three.js scene setup; converts core data into
    renderable geometry.
  - `src/input/` — camera pan/zoom, click/drag handling, tool-mode manager.
  - `src/ui/` — DOM controls layered over the canvas (currently the tool
    palette). Only the DOM ones: anything drawn in the scene belongs to
    `src/render/`, however much it looks like interface.
  - `src/main.ts` — app entry point.
  - `scripts/` — Node scripts run by hand, outside the app (currently the
    documentation pictures).
  - `public/` — static files, served as they are from the site root
    (currently the car model and its texture).
- Coordinate system: Y is up, so the XZ plane is the ground. World units are meters.
- A number with a unit says so in its type (`src/core/units.ts`), not in a
  comment. Types only, no runtime cost: a plain `number` converts to a
  unit and back, so formulas keep their operators; one unit never converts
  to another. Derived units are not checked: `Meters / Seconds` is a plain
  `number`. Plane geometry stays in plain numbers: all of `geometry/`, and
  elsewhere the functions that work out shapes (junctions, connections,
  tessellation, arrow outlines) — lengths in meters, angles in radians,
  one unit each, nothing to mix. The constants and data types around those
  functions still carry their unit.
- Screen positions are client pixels (`ScreenPoint`, as pointer events
  report them; `Pixels`) and never mix with world coordinates. Converting
  between the two is `Viewport`'s job, through names that say which way
  they go — `screenToGround`, `groundToScreen`, `pixelsToMeters`. Where a
  name alone could be read as either, it carries its unit:
  `metersPerPixel`, `widthPixels`.
- Grid snapping is applied at the input layer only — `src/core/` stores
  exact, unsnapped positions.
- Math-heavy functions (a closed-form result, a formula that can't be
  recognized from the code) get a doc comment that derives it in math
  notation — symbols, equations and short bullets, not prose. The math is
  easier to follow than English sentences about it. This is the one place
  where a long comment is preferred over a short one:
  - what it returns, in plain words, and when there is no answer
  - the symbols, named once (`d = to − from`, θ the angle between …)
  - the derivation as short steps, naming any theorem used
  - the final formula on its own indented line, matching the code
  - what follows from it: what is never computed, what input needn't be
    normalized, how the edge cases come out
  `arcViaLeaving` in `src/core/geometry/arc.ts` is the reference example.

## Design notes

Non-trivial subsystems get a short design note in `docs/<subsystem>.md`,
written **before** the implementation. These are requirement-focused: what
the thing must do and how it fits the architecture — not how it is coded.
A design note is not a to-do list: leave planned, deferred and
not-yet-built work out of it, `PROGRESS.md` tracks that. Read the relevant
one before working on a subsystem; update it when requirements change.

Brainstorming notes live in `docs/ideas/`: options explored, not decisions.
They are not specifications. A chosen option is settled as a requirement in
the design note, never in the idea note.

Written as bullets in plain, full sentences, easy to read for someone new to
the subsystem. `docs/junction-control.md` is the reference example, and
`docs/driving.md` for a note with calculations.

- One fact per bullet. A nested bullet gives its reason, exception or
  consequence.
- Use everyday words, and write connections out ("so", "because",
  "otherwise") instead of using `→` or dropping words.
- Say why a rule exists when it isn't obvious, best by what would go wrong
  without it.
- Write a calculation as a formula, never as a story: name the symbols once,
  then give the formula. Sentences around it say why, not how.
- Define the note's own terms once, near the top, then always use the same
  word for the same thing.
- Follow the order things happen in, where there is one. Use a numbered list
  for steps.

Where a picture helps understanding, add an SVG illustration in
`docs/images/` and embed it in the note. A picture of the project's own
geometry (a layout, a tessellation) is drawn by the project's code: one
module per picture in `scripts/docs-images/`, registered in its `main.ts`,
written by `npm run docs:images`. Rerun it after changing what a picture
shows. Until that code exists, draw the picture by hand at the same path;
the module replaces it in the increment that implements the geometry. A
sketch of an idea, with no code behind it, stays hand-drawn.

## Verification

- `npm run dev` — start the Vite dev server.
- `npm run typecheck` — run `tsc --noEmit` as a quick correctness gate,
  once for `src/` and once for `scripts/`, which has its own
  `tsconfig.json`: Node's types there, the browser's in `src/`.
- `npm run format` — Prettier over `src/` and `scripts/`, with its default
  settings. Run it at the end of every increment, before handing it back.
- `npm test` — run the Vitest suite. Tests live next to the code as
  `*.test.ts`, and cover `src/core/` only: logic with exact expected
  answers and no Three.js in the way. Rendering and input are checked by
  running the app. On windows, run it from PowerShell, not Git Bash: Git Bash's
  lowercase `d:/` makes Node load Vitest twice, and every file fails with
  "Cannot read properties of undefined (reading 'config')".
- No linter. `typescript-eslint@8` declares
  `peer typescript ">=4.8.4 <6.1.0"`, so it cannot install on TypeScript 7
  (tried 2026-08-30; `--force` and pinning were judged not worth it).
  It would have gated deprecated API use via
  `@typescript-eslint/no-deprecated` — something `tsc` cannot catch at
  all, so editor strikethrough is currently the only signal.
