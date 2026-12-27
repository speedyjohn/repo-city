import * as THREE from "three";
import { exists, type City, type CityState } from "../model";
import { footprint, unitBox, type Footprint } from "./geometry";
import { buildingMaterial, spillMaterial } from "./materials";
import { groundLevels } from "./streets";

const GROWTH_SPEED = 9;
const RUST_FROM_DAYS = 180;
const RUST_FULL_DAYS = 730;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** Height grows as the square root of lines, otherwise one file hides the whole city. */
const heightOf = (lines: number) => (lines >= 0 ? 0.35 + Math.sqrt(lines) * 0.62 : 0);

/** Almost all windows are lit after a change, a quarter after six months, a few after a year. */
const litShare = (idleDays: number) => 0.03 + 0.87 * Math.exp(-idleDays / 130);

const rustShare = (idleDays: number) =>
  THREE.MathUtils.clamp((idleDays - RUST_FROM_DAYS) / (RUST_FULL_DAYS - RUST_FROM_DAYS), 0, 1);

/** All buildings are one draw call, so thousands of files stay fast. */
export class Buildings {
  readonly group = new THREE.Group();
  readonly levels: Float32Array;
  readonly targetHeights: Float32Array;
  private readonly heights: Float32Array;
  private readonly targetColors: Float32Array;
  private readonly footprints: Footprint[];
  private readonly walls: THREE.InstancedMesh;
  private readonly wallColors: THREE.InstancedBufferAttribute;
  private readonly looks: THREE.InstancedBufferAttribute;
  private readonly spill: THREE.InstancedMesh;
  private readonly spillGlow: THREE.InstancedBufferAttribute;
  private state: CityState | null = null;

  constructor(city: City) {
    const count = city.files.length;
    this.levels = groundLevels(city);
    this.footprints = city.files.map(({ rect }) => footprint(rect));
    this.heights = new Float32Array(count);
    this.targetHeights = new Float32Array(count);
    this.targetColors = new Float32Array(count * 3);

    const box = unitBox();
    this.looks = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    box.setAttribute("aLook", this.looks);
    this.wallColors = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    this.walls = new THREE.InstancedMesh(box, buildingMaterial(), count);
    this.walls.instanceColor = this.wallColors;
    this.walls.castShadow = this.walls.receiveShadow = true;

    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.spillGlow = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
    plane.setAttribute("aGlow", this.spillGlow);
    this.spill = new THREE.InstancedMesh(plane, spillMaterial(), count);

    this.walls.frustumCulled = this.spill.frustumCulled = false;
    this.group.add(this.walls, this.spill);
  }

  setState(state: CityState, colors: THREE.Color[], instant: boolean): void {
    this.state = state;
    colors.forEach((color, i) => {
      const idle = state.idleDays[i];
      this.targetHeights[i] = heightOf(state.lines[i]);
      color.toArray(this.targetColors, i * 3);
      this.looks.setXYZ(i, state.lines[i] > 0 ? litShare(idle) : 0, rustShare(idle), (i % 97) / 97);
    });
    this.looks.needsUpdate = true;
    if (instant) {
      this.heights.set(this.targetHeights);
      this.wallColors.copyArray(this.targetColors);
    }
  }

  /** Moves heights and colours towards their targets. Returns false once everything has arrived. */
  grow(seconds: number): boolean {
    const share = 1 - Math.exp(-seconds * GROWTH_SPEED);
    const heightsMoving = approach(this.heights, this.targetHeights, share, 0.01);
    const colorsMoving = approach(this.wallColors.array as Float32Array, this.targetColors, share, 0.004);
    this.writeMatrices();
    this.wallColors.needsUpdate = true;
    return heightsMoving || colorsMoving;
  }

  isBuilt = (file: number): boolean => this.targetHeights[file] > 0;

  center(file: number): THREE.Vector3 {
    const { x, z } = this.footprints[file];
    return new THREE.Vector3(x, this.levels[file] + this.targetHeights[file] * 0.45, z);
  }

  viewDistance(file: number): number {
    const { width, depth } = this.footprints[file];
    return Math.max(18, this.targetHeights[file] * 2.6, Math.max(width, depth) * 4);
  }

  outline(file: number, frame: THREE.Object3D): void {
    const { x, z, width, depth } = this.footprints[file];
    const height = this.heights[file];
    frame.visible = height > 0.02;
    frame.scale.set(width * 1.04, height + 0.1, depth * 1.04);
    frame.position.set(x, this.levels[file], z);
  }

  /** Intersects the ray with boxes directly, which is much faster than testing triangles. */
  pick({ origin, direction }: THREE.Ray): number | null {
    let nearest = Infinity;
    let picked: number | null = null;
    this.footprints.forEach(({ x, z, width, depth }, i) => {
      if (!this.state || !exists(this.state, i)) return;
      const [x1, x2] = slab(x - width / 2, x + width / 2, origin.x, direction.x);
      const [y1, y2] = slab(this.levels[i], this.levels[i] + this.heights[i], origin.y, direction.y);
      const [z1, z2] = slab(z - depth / 2, z + depth / 2, origin.z, direction.z);
      const enter = Math.max(x1, y1, z1);
      const exit = Math.min(x2, y2, z2);
      if (exit < Math.max(enter, 0) || enter >= nearest) return;
      nearest = enter;
      picked = i;
    });
    return picked;
  }

  private writeMatrices(): void {
    const matrix = new THREE.Matrix4();
    this.footprints.forEach(({ x, z, width, depth }, i) => {
      const height = this.heights[i];
      const level = this.levels[i];
      if (height > 0.02) matrix.makeScale(width, height, depth).setPosition(x, level, z);
      this.walls.setMatrixAt(i, height > 0.02 ? matrix : HIDDEN);

      const glow = this.looks.getX(i) * Math.min(1, height / 7);
      const reach = Math.min(7, 1.6 + height * 0.22);
      this.spillGlow.setXY(i, glow, reach);
      if (glow > 0.02) matrix.makeScale(width + reach, 1, depth + reach).setPosition(x, level + 0.07, z);
      this.spill.setMatrixAt(i, glow > 0.02 ? matrix : HIDDEN);
    });
    this.walls.instanceMatrix.needsUpdate = true;
    this.spill.instanceMatrix.needsUpdate = true;
    this.spillGlow.needsUpdate = true;
  }
}

function approach(values: Float32Array, targets: Float32Array, share: number, precision: number): boolean {
  let moving = false;
  for (let i = 0; i < values.length; i++) {
    const distance = targets[i] - values[i];
    if (!distance) continue;
    moving = true;
    values[i] = Math.abs(distance) < precision ? targets[i] : values[i] + distance * share;
  }
  return moving;
}

function slab(from: number, to: number, origin: number, direction: number): [enter: number, exit: number] {
  const a = (from - origin) / direction;
  const b = (to - origin) / direction;
  return a < b ? [a, b] : [b, a];
}
