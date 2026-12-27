import * as THREE from "three";
import type { City, CityState, Rect } from "../model";
import { CURB, unitBox } from "./geometry";
import { carMaterial, lampMaterial, slabMaterial } from "./materials";

const MAX_CARS = 700;
const LAMP_HEIGHT = 0.9;
const LAMP_INSET = 0.3;

type Road = [...Rect, height: number];

/** Плиты районов, фонари по их краям и машины на дорогах. */
export class Streets {
  readonly group = new THREE.Group();
  private readonly cars: THREE.Points;

  constructor(city: City) {
    const lampStep = Math.max(4, city.size / 42);
    this.cars = createCars(city, lampStep);
    this.group.add(
      createGround(),
      createSlabs(city, lampStep),
      createLots(city),
      createLamps(city, lampStep),
      this.cars,
    );
  }

  setState(state: CityState): void {
    const changes = state.recentCommits.reduce((sum, count) => sum + count, 0);
    this.cars.geometry.setDrawRange(0, Math.min(MAX_CARS, changes));
  }
}

/** Высота земли под каждым файлом: чем глубже папка, тем выше бордюр. */
export function groundLevels(city: City): Float32Array {
  const depths = new Map(city.districts.map(({ path, depth }) => [path, depth]));
  return Float32Array.from(city.files, ({ path }) => {
    let folder = path;
    while (folder.includes("/")) {
      folder = folder.slice(0, folder.lastIndexOf("/"));
      const depth = depths.get(folder);
      if (depth) return (depth + 1) * CURB;
    }
    return CURB;
  });
}

function createGround(): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(2900, 48).rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: "#1b2238" }));
  ground.receiveShadow = true;
  return ground;
}

function createSlabs({ size, districts }: City, lampStep: number): THREE.InstancedMesh {
  const slabs = new THREE.InstancedMesh(unitBox(), slabMaterial(lampStep), districts.length + 1);
  const matrix = new THREE.Matrix4();
  const [shallow, deep] = [new THREE.Color("#2a3352"), new THREE.Color("#4a5474")];
  slabs.setMatrixAt(0, matrix.makeScale(size, CURB, size));
  slabs.setColorAt(0, new THREE.Color("#232b45"));
  districts.forEach(({ rect: [x, z, width, length], depth }, i) => {
    matrix.makeScale(width, CURB, length).setPosition(x + width / 2, depth * CURB, z + length / 2);
    slabs.setMatrixAt(i + 1, matrix);
    slabs.setColorAt(i + 1, shallow.clone().lerp(deep, Math.min(1, (depth - 1) / 5)));
  });
  slabs.receiveShadow = true;
  return slabs;
}

/** Участки видны и без домов: по ним заметно, где файлы ещё не появились или уже удалены. */
function createLots(city: City): THREE.InstancedMesh {
  const material = new THREE.MeshLambertMaterial({ color: "#1a2036" });
  const lots = new THREE.InstancedMesh(unitBox(), material, city.files.length);
  const levels = groundLevels(city);
  const matrix = new THREE.Matrix4();
  city.files.forEach(({ rect: [x, z, width, depth] }, i) => {
    matrix.makeScale(width * 0.9, 0.04, depth * 0.9).setPosition(x + width / 2, levels[i], z + depth / 2);
    lots.setMatrixAt(i, matrix);
  });
  lots.receiveShadow = true;
  return lots;
}

function createLamps({ districts }: City, step: number): THREE.Points {
  const positions: number[] = [];
  for (const { rect, depth: level } of districts) {
    const [x, z, width, depth] = rect;
    if (Math.min(width, depth) < step * 1.2) continue;
    const y = (level + 1) * CURB + LAMP_HEIGHT;
    for (const offset of lampOffsets(width, step)) {
      for (const edge of [LAMP_INSET, depth - LAMP_INSET])
        positions.push(x + width / 2 + offset, y, z + edge);
    }
    for (const offset of lampOffsets(depth, step)) {
      for (const edge of [LAMP_INSET, width - LAMP_INSET])
        positions.push(x + edge, y, z + depth / 2 + offset);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return alwaysDrawn(new THREE.Points(geometry, lampMaterial()));
}

function lampOffsets(length: number, step: number): number[] {
  const perSide = Math.floor(length / 2 / step);
  return Array.from({ length: perSide * 2 + 1 }, (_, i) => (i - perSide) * step);
}

/** Машины ездят по кругу вдоль крупных районов, их положение считает шейдер. */
function createCars({ size, districts }: City, lampStep: number): THREE.Points {
  const roads: Road[] = [
    [-size / 2, -size / 2, size, size, CURB],
    ...districts
      .filter(({ depth, rect }) => depth <= 3 && Math.min(rect[2], rect[3]) > lampStep * 1.6)
      .map(({ depth, rect }): Road => [...rect, depth * CURB]),
  ];
  const total = roads.reduce((sum, road) => sum + road[2] + road[3], 0);
  const roadData: number[] = [];
  const carData: number[] = [];
  for (let i = 0; i < MAX_CARS; i++) {
    const road = roadAt(roads, fraction(i * 0.618034) * total);
    const phase = fraction(i * 0.754877);
    const speed = 1.6 + fraction(i * 0.5698) * 1.8;
    const direction = i % 2 ? 1 : -1;
    roadData.push(...road.slice(0, 4));
    carData.push(phase, speed, direction, road[4]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(MAX_CARS * 3), 3));
  geometry.setAttribute("aRoad", new THREE.Float32BufferAttribute(roadData, 4));
  geometry.setAttribute("aCar", new THREE.Float32BufferAttribute(carData, 4));
  return alwaysDrawn(new THREE.Points(geometry, carMaterial()));
}

/** Длинной дороге достаётся больше машин. */
function roadAt(roads: Road[], distance: number): Road {
  for (const road of roads) {
    distance -= road[2] + road[3];
    if (distance < 0) return road;
  }
  return roads[0];
}

const fraction = (value: number) => value % 1;

function alwaysDrawn(points: THREE.Points): THREE.Points {
  points.frustumCulled = false;
  return points;
}
