import * as THREE from "three";
import type { City, CityState } from "../model";
import { clearGroup, footprint, unitBox } from "./geometry";
import { beaconMaterial } from "./materials";

const TOWERS_WITH_BEACON = 6;

/** Cranes next to the busiest files, red lights on cranes and skyscrapers. */
export class Cranes {
  readonly group = new THREE.Group();

  setState(city: City, state: CityState, heights: Float32Array, levels: Float32Array): void {
    clearGroup(this.group);
    const beacons: THREE.Vector3[] = [];

    const tallest = [...state.lines.keys()].sort((a, b) => state.lines[b] - state.lines[a]);
    for (const file of tallest.slice(0, TOWERS_WITH_BEACON)) {
      if (state.lines[file] <= 0) continue;
      const { x, z } = footprint(city.files[file].rect);
      beacons.push(new THREE.Vector3(x, levels[file] + heights[file] + 0.4, z));
    }

    state.busiest.forEach((file, i) => {
      const { x, z, width, depth } = footprint(city.files[file].rect);
      const { crane, top } = createCrane(heights[file], Math.max(width, depth));
      crane.position.set(x + width * 0.56, levels[file], z + depth * 0.56);
      crane.rotation.y = Math.PI * 0.75 + ((i % 3) - 1) * 0.5;
      beacons.push(crane.position.clone().setY(levels[file] + top + 0.3));
      this.group.add(crane);
    });

    const lights = new THREE.Points(new THREE.BufferGeometry().setFromPoints(beacons), beaconMaterial());
    lights.frustumCulled = false;
    this.group.add(lights);
  }
}

function createCrane(buildingHeight: number, buildingWidth: number): { crane: THREE.Group; top: number } {
  const height = buildingHeight * 1.18 + 3;
  const beam = 0.14 + height * 0.009;
  const jib = Math.max(5, buildingWidth * 1.2 + height * 0.2);
  const cable = height * 0.16 + 1;

  const yellow = new THREE.MeshLambertMaterial({ color: "#ffc53a", emissive: "#3a2400" });
  const grey = new THREE.MeshLambertMaterial({ color: "#45465f" });
  const red = new THREE.MeshLambertMaterial({ color: "#d9694f" });
  const part = (size: [number, number, number], x: number, y: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(unitBox(), material);
    mesh.scale.set(...size);
    mesh.position.set(x, y, 0);
    mesh.castShadow = true;
    return mesh;
  };

  const top = height + beam * 5;
  const crane = new THREE.Group();
  crane.add(
    part([beam, top, beam], 0, 0, yellow),
    part([jib, beam * 0.8, beam * 0.8], jib * 0.38, height, yellow),
    part([beam * 3, beam * 2.4, beam * 2], jib * -0.1, height - beam * 1.8, grey),
    part([beam * 0.3, cable, beam * 0.3], jib * 0.7, height - cable, yellow),
    part([beam * 1.6, beam * 1.6, beam * 1.6], jib * 0.7, height - cable - beam * 1.4, red),
  );
  return { crane, top };
}
