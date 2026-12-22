import * as THREE from "three/webgpu";
import { LaneGraph } from "./core/lanes/LaneGraph";
import { RoadLayout } from "./core/layout/RoadLayout";
import { RoadNetwork } from "./core/network/RoadNetwork";
import { SimulationClock } from "./core/simulation/SimulationClock";
import { clampToTerrain } from "./core/terrain/extent";
import { Spawning } from "./core/traffic/Spawning";
import { Traffic } from "./core/traffic/Traffic";
import { ArcSectionTool } from "./input/ArcSectionTool";
import { ConnectorTool } from "./input/ConnectorTool";
import { InspectTool } from "./input/InspectTool";
import { OrbitCameraControls } from "./input/OrbitCameraControls";
import { SectionSettings } from "./input/SectionSettings";
import { SmartArcTool } from "./input/SmartArcTool";
import { StraightSectionTool } from "./input/StraightSectionTool";
import { ToolManager } from "./input/ToolManager";
import { Lighting } from "./render/Lighting";
import { LiveRoadLayoutView } from "./render/LiveRoadLayoutView";
//import { NetworkView } from "./render/NetworkView";
import { PartStates } from "./render/PartStates";
import { loadCarModel } from "./render/carModel";
import { makeSkyBackground, makeSkyFog } from "./render/shaders/sky";
import { TerrainView } from "./render/TerrainView";
import { TrafficView } from "./render/TrafficView";
import { Viewport } from "./render/Viewport";
import { buildEuropeanTown } from "./samples/europeanTown";
//import { buildGridTown } from "./samples/gridTown";
import { InspectPanel } from "./ui/InspectPanel";
import { SectionSettingsPanel } from "./ui/SectionSettingsPanel";
import { ToolPalette } from "./ui/ToolPalette";
import { ViewSettings } from "./ui/ViewSettings";
import { ViewSettingsPanel } from "./ui/ViewSettingsPanel";

// Falls back to WebGL 2 where the browser has no WebGPU.
const renderer = new THREE.WebGPURenderer({ antialias: true });
// Off unless asked for; the lights and meshes say who casts and receives.
renderer.shadowMap.enabled = true;
// Draws nothing until the GPU device is ready.
await renderer.init();
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const viewport = new Viewport(renderer.domElement);

function handleResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  viewport.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", handleResize);
handleResize();

scene.add(new Lighting(viewport).sceneObject);
scene.add(new TerrainView().sceneObject);
scene.backgroundNode = makeSkyBackground();
scene.fogNode = makeSkyFog();

const controls = new OrbitCameraControls(
  viewport,
  renderer.domElement,
  window,
  clampToTerrain,
);

const grid = new THREE.GridHelper(1000, 20);
scene.add(grid);

const network = new RoadNetwork();

const layout = new RoadLayout(network);

// Ready-made towns to test against: keep one, or neither to start empty.
buildEuropeanTown(network, layout);
//buildGridTown(network, layout);

const laneGraph = new LaneGraph(network, layout);

// What the tools say about the parts of the layout, and the surface shows.
const partStates = new PartStates();

const liveRoadLayoutView = new LiveRoadLayoutView(
  network,
  layout,
  laneGraph,
  partStates,
);
scene.add(liveRoadLayoutView.sceneObject);

// How many cars drive the roads, and the seed that picks where they go.
const CAR_COUNT = 500;
const TRAFFIC_SEED = 1;

// Moves the cars in fixed steps; the view draws them as of the latest one.
// Spawning after traffic, so it fills the places traffic has just emptied.
const clock = new SimulationClock();
const traffic = new Traffic(network, laneGraph);
clock.register(traffic);
clock.register(
  new Spawning(network, laneGraph, traffic, CAR_COUNT, TRAFFIC_SEED),
);
// Kenney's sports sedan, 1.4 times its size: the size `CAR` is measured at.
const carModel = await loadCarModel({
  url: `${import.meta.env.BASE_URL}models/kenney_car-kit/sedan-sports.glb`,
  scale: 1.4,
});
const trafficView = new TrafficView(traffic, carModel);
scene.add(trafficView.sceneObject);

const viewSettings = new ViewSettings();
new ViewSettingsPanel(document.body, viewSettings).onSettingsChanged(() =>
  liveRoadLayoutView.setLanesVisible(viewSettings.lanesVisible),
);

// const networkView = new NetworkView(network);
// scene.add(networkView.sceneObject);

const tools = new ToolManager(renderer.domElement, window, viewport);
scene.add(tools.sceneObject);

// Global settings for section tools.
const sectionSettings = new SectionSettings();

// Where the layers meet: the palette names the tools, and this is what the
// names do. A tool is built fresh on every activation, since the manager
// disposes the one it replaces and an instance is single-use.
const palette = new ToolPalette(document.body, [
  {
    id: "inspect",
    label: "Inspect",
    activate: () =>
      tools.setActiveTool(
        new InspectTool(
          network,
          layout,
          viewport,
          partStates,
          new InspectPanel(document.body),
        ),
      ),
  },
  {
    id: "straight",
    label: "Straight",
    activate: () =>
      tools.setActiveTool(
        new StraightSectionTool(
          network,
          layout,
          viewport,
          partStates,
          sectionSettings,
          new SectionSettingsPanel(document.body, sectionSettings),
        ),
      ),
  },
  {
    id: "arc",
    label: "Arc (legacy)",
    activate: () =>
      tools.setActiveTool(
        new ArcSectionTool(
          network,
          layout,
          viewport,
          partStates,
          sectionSettings,
          new SectionSettingsPanel(document.body, sectionSettings),
        ),
      ),
  },
  {
    id: "smart-arc",
    label: "Smart Arc",
    activate: () =>
      tools.setActiveTool(
        new SmartArcTool(
          network,
          layout,
          viewport,
          partStates,
          sectionSettings,
          new SectionSettingsPanel(document.body, sectionSettings),
        ),
      ),
  },
  {
    id: "connector",
    label: "Connector",
    activate: () =>
      tools.setActiveTool(
        new ConnectorTool(
          network,
          layout,
          viewport,
          partStates,
          sectionSettings,
          new SectionSettingsPanel(document.body, sectionSettings),
        ),
      ),
  },
]);
palette.select("straight");

const timer = new THREE.Timer();
// Suppresses the huge delta after the tab regains focus.
timer.connect(document);

function renderLoop(timestamp: number) {
  timer.update(timestamp);
  const delta = timer.getDelta();
  controls.update(delta);
  clock.advance(delta);
  liveRoadLayoutView.update();
  trafficView.update();
  //networkView.update();
  renderer.render(scene, viewport.camera);
  requestAnimationFrame(renderLoop);
}
requestAnimationFrame(renderLoop);
