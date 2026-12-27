import * as THREE from "three";
import type { Rect } from "../model";

/** Curb height of one nesting level. */
export const CURB = 0.28;

/** A unit cube standing on the ground. */
export function unitBox(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) as THREE.BoxGeometry;
}

export interface Footprint {
  x: number;
  z: number;
  width: number;
  depth: number;
}

/** On a stretched lot the building is shorter than the lot, otherwise it looks like a fence. */
export function footprint([x, z, width, depth]: Rect): Footprint {
  const longest = Math.min(width, depth) * 2.4;
  return {
    x: x + width / 2,
    z: z + depth / 2,
    width: Math.min(width, longest) * 0.8,
    depth: Math.min(depth, longest) * 0.8,
  };
}

export function clearGroup(group: THREE.Group): void {
  group.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
      object.geometry.dispose();
      object.material.dispose();
    }
  });
  group.clear();
}
