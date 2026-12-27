import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const FLIGHT_SECONDS = 1.1;
const MIN_HEIGHT = 1.5;

interface Flight {
  from: THREE.Vector3;
  to: THREE.Vector3;
  targetFrom: THREE.Vector3;
  targetTo: THREE.Vector3;
  progress: number;
}

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 4000);
  private readonly controls: OrbitControls;
  private readonly keys = new Set<string>();
  private flight: Flight | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly calm: MediaQueryList,
    private readonly onMove: () => void,
  ) {
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.screenSpacePanning = false;
    this.controls.zoomToCursor = true;
    this.controls.maxPolarAngle = 1.5;
    this.controls.minDistance = 4;
    this.controls.addEventListener("change", onMove);
    this.controls.addEventListener("start", () => (this.flight = null));

    window.addEventListener("keydown", (event) => {
      const isTyping = event.target instanceof HTMLInputElement;
      if (!isTyping && !event.ctrlKey && !event.metaKey && !event.altKey) this.keys.add(event.code);
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.code));
    window.addEventListener("blur", () => this.keys.clear());
  }

  /** Shows the whole city, from further away on narrow screens. */
  overview(size: number, instant: boolean): void {
    this.controls.maxDistance = size * 2.2;
    const isWide = this.camera.aspect > 1.2;
    const distance = size * 1.4 * Math.max(1, 0.8 / this.camera.aspect);
    // The left column covers part of a wide screen, so the city is shifted to the right.
    const target = isWide
      ? new THREE.Vector3(-0.05, 0.075, 0.04).multiplyScalar(size)
      : new THREE.Vector3(0, 0, 0.04).multiplyScalar(size);
    const direction = new THREE.Vector3(0.47, isWide ? 0.27 : 0.42, 0.84);
    this.moveTo(direction.multiplyScalar(distance).add(target), target, instant);
  }

  flyTo(target: THREE.Vector3, distance: number): void {
    const direction = this.camera.position.clone().sub(this.controls.target).setY(0).setLength(0.8);
    direction.setY(0.62).normalize();
    this.moveTo(target.clone().addScaledVector(direction, distance), target, false);
  }

  update(seconds: number): void {
    this.continueFlight(seconds);
    this.walk(seconds);
    this.controls.update();
  }

  private moveTo(position: THREE.Vector3, target: THREE.Vector3, instant: boolean): void {
    if (instant || this.calm.matches) {
      this.flight = null;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      this.onMove();
      return;
    }
    this.flight = {
      from: this.camera.position.clone(),
      to: position,
      targetFrom: this.controls.target.clone(),
      targetTo: target,
      progress: 0,
    };
  }

  private continueFlight(seconds: number): void {
    const flight = this.flight;
    if (!flight) return;
    flight.progress = Math.min(1, flight.progress + seconds / FLIGHT_SECONDS);
    const eased = THREE.MathUtils.smootherstep(flight.progress, 0, 1);
    this.camera.position.lerpVectors(flight.from, flight.to, eased);
    this.controls.target.lerpVectors(flight.targetFrom, flight.targetTo, eased);
    if (flight.progress === 1) this.flight = null;
    this.onMove();
  }

  private walk(seconds: number): void {
    const axis = (plus: string, minus: string) => Number(this.keys.has(plus)) - Number(this.keys.has(minus));
    const [forward, right, up] = [axis("KeyW", "KeyS"), axis("KeyD", "KeyA"), axis("KeyE", "KeyQ")];
    if (!forward && !right && !up) return;

    const ahead = this.controls.target.clone().sub(this.camera.position).setY(0).normalize();
    const speed = Math.max(8, this.camera.position.distanceTo(this.controls.target) * 0.9);
    const step = new THREE.Vector3(-ahead.z, 0, ahead.x)
      .multiplyScalar(right)
      .addScaledVector(ahead, forward);
    step.setY(up).multiplyScalar(speed * seconds);
    if (this.camera.position.y + step.y < MIN_HEIGHT) step.y = 0;

    this.flight = null;
    this.camera.position.add(step);
    this.controls.target.add(step);
    this.onMove();
  }
}
