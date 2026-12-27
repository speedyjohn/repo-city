import * as THREE from "three";
import type { City, CityState } from "../model";
import { Buildings } from "./buildings";
import { CameraRig } from "./camera";
import { Cranes } from "./cranes";
import { clearGroup, unitBox } from "./geometry";
import { Labels } from "./labels";
import { shared, skyMaterial } from "./materials";
import { Postprocessing } from "./postprocessing";
import { Quality, type Graphics } from "./quality";
import { Streets } from "./streets";

const HAZE = "#16203a";
const IDLE_FRAME_MS = 1000 / 30;
const ACTIVE_MS = 250;
const CLICK_TOLERANCE = 6;
const HOVER_INTERVAL_MS = 50;

export class CityScene {
  onPick: (file: number | null) => void = () => undefined;
  onHover: (file: number | null, x: number, y: number) => void = () => undefined;

  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly renderer = createRenderer();
  private readonly scene = new THREE.Scene();
  private readonly moon = createMoon();
  private readonly frame = createSelectionFrame();
  private readonly cranes = new Cranes();
  private readonly world = new THREE.Group();
  private readonly rig: CameraRig;
  private readonly labels: Labels;
  private readonly postprocessing: Postprocessing;
  private readonly quality = new Quality(() => this.resize());

  private city: City | null = null;
  private buildings: Buildings | null = null;
  private streets: Streets | null = null;
  private selected: number | null = null;

  private isGrowing = false;
  private isDirty = true;
  private viewChanged = true;
  private activeUntil = 0;
  private lastTick = performance.now();
  private lastDraw = 0;

  constructor(
    private readonly host: HTMLElement,
    labelHost: HTMLElement,
  ) {
    const canvas = this.renderer.domElement;
    host.append(canvas);
    this.rig = new CameraRig(canvas, this.calm, () => this.keepActive());
    this.labels = new Labels(labelHost, (center, size) => this.rig.flyTo(center, size * 1.5 + 8));
    this.postprocessing = new Postprocessing(this.renderer, this.scene, this.rig.camera);

    const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 20), skyMaterial(HAZE));
    const ambient = new THREE.HemisphereLight("#6d86c9", "#2a2333", 1.25);
    this.scene.add(sky, ambient, this.moon, this.moon.target, this.world, this.cranes.group, this.frame);

    this.listenToPointer(canvas);
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  setCity(city: City): void {
    clearGroup(this.world);
    this.city = city;
    this.streets = new Streets(city);
    this.buildings = new Buildings(city);
    this.world.add(this.streets.group, this.buildings.group);
    this.labels.setCity(city);
    this.scene.fog = new THREE.Fog(HAZE, city.size * 1.1, city.size * 4.2);
    aimMoon(this.moon, city.size);
    this.select(null);
    this.rig.overview(city.size, true);
  }

  /** `alarm` makes the windows glow in the colour of the building. */
  setState(state: CityState, colors: THREE.Color[], options: { instant: boolean; alarm: boolean }): void {
    if (!this.city || !this.buildings || !this.streets) return;
    shared.uAlarm.value = Number(options.alarm);
    this.buildings.setState(state, colors, options.instant || this.calm.matches);
    this.streets.setState(state);
    this.cranes.setState(this.city, state, this.buildings.targetHeights, this.buildings.levels);
    this.isGrowing = true;
  }

  setGraphics(graphics: Graphics): void {
    this.quality.setGraphics(graphics);
  }

  select(file: number | null, fly = false): void {
    this.selected = file;
    this.frame.visible = file !== null;
    this.isDirty = true;
    if (fly && file !== null && this.buildings) {
      this.rig.flyTo(this.buildings.center(file), this.buildings.viewDistance(file));
    }
  }

  overview(): void {
    if (this.city) this.rig.overview(this.city.size, false);
  }

  private tick(time: number): void {
    const seconds = THREE.MathUtils.clamp((time - this.lastTick) / 1000, 0, 0.1);
    this.lastTick = time;
    this.rig.update(seconds);
    if (this.isGrowing && this.buildings) {
      this.isGrowing = this.buildings.grow(seconds);
      this.renderer.shadowMap.needsUpdate = true;
      this.keepActive();
    }

    const isActive = time < this.activeUntil;
    const sinceDraw = time - this.lastDraw;
    if (this.quality.level.ambient && !this.calm.matches) {
      shared.uTime.value += seconds;
      // While the camera is still, only cars and lights move, and 30 frames per second is enough.
      if (isActive || sinceDraw > IDLE_FRAME_MS - 3) this.isDirty = true;
    }
    if (!this.isDirty) return;
    if (isActive && sinceDraw < 150) this.quality.addFrame(sinceDraw / 1000);
    this.lastDraw = time;
    this.draw();
  }

  private draw(): void {
    if (this.selected !== null) this.buildings?.outline(this.selected, this.frame);
    this.postprocessing.render();
    if (this.viewChanged && this.buildings) this.labels.place(this.rig.camera, this.buildings.isBuilt);
    this.isDirty = this.viewChanged = false;
  }

  /** Something is moving: draw at full speed and measure it along the way. */
  private keepActive(): void {
    this.isDirty = this.viewChanged = true;
    this.activeUntil = performance.now() + ACTIVE_MS;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    const { pixelRatio, bloom } = this.quality.level;
    const { camera } = this.rig;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    this.postprocessing.resize(width, height, Math.min(window.devicePixelRatio, pixelRatio), bloom);
    const halfView = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    shared.uScale.value = this.renderer.domElement.height / (2 * halfView);
    this.isDirty = this.viewChanged = true;
  }

  private listenToPointer(canvas: HTMLCanvasElement): void {
    let pressed: { x: number; y: number } | null = null;
    let lastHover = 0;
    canvas.addEventListener("pointerdown", ({ isPrimary, clientX: x, clientY: y }) => {
      pressed = isPrimary ? { x, y } : null;
      this.onHover(null, 0, 0);
    });
    canvas.addEventListener("pointerup", ({ button, clientX: x, clientY: y }) => {
      const isClick = pressed && button === 0 && Math.hypot(x - pressed.x, y - pressed.y) < CLICK_TOLERANCE;
      if (isClick) this.onPick(this.pick(x, y));
      pressed = null;
    });
    canvas.addEventListener("pointermove", ({ pointerType, clientX: x, clientY: y }) => {
      if (pressed || pointerType !== "mouse" || performance.now() - lastHover < HOVER_INTERVAL_MS) return;
      lastHover = performance.now();
      const file = this.pick(x, y);
      canvas.style.cursor = file === null ? "grab" : "pointer";
      this.onHover(file, x, y);
    });
    canvas.addEventListener("pointerleave", () => this.onHover(null, 0, 0));
  }

  private pick(x: number, y: number): number | null {
    const { left, top, width, height } = this.renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(point, this.rig.camera);
    return this.buildings?.pick(raycaster.ray) ?? null;
  }
}

function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute("aria-label", "3D-город из файлов репозитория");
  return renderer;
}

function createMoon(): THREE.DirectionalLight {
  const moon = new THREE.DirectionalLight("#a9c1ff", 1.5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.normalBias = 0.4;
  return moon;
}

function aimMoon(moon: THREE.DirectionalLight, citySize: number): void {
  const reach = citySize * 0.78;
  const { camera } = moon.shadow;
  moon.position.set(-0.75, 0.62, 0.42).multiplyScalar(citySize);
  camera.left = camera.bottom = -reach;
  camera.right = camera.top = reach;
  camera.near = 1;
  camera.far = citySize * 2.4;
  camera.updateProjectionMatrix();
}

function createSelectionFrame(): THREE.LineSegments {
  // Brighter than one, so that the frame is picked up by the bloom.
  const material = new THREE.LineBasicMaterial({ color: new THREE.Color(3, 2.7, 2.1) });
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(unitBox()), material);
  frame.visible = false;
  return frame;
}
