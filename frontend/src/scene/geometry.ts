import * as THREE from "three";
import type { Rect } from "../model";

/** Высота бордюра одного уровня вложенности. */
export const CURB = 0.28;

/** Куб со стороной 1, стоящий на земле. */
export function unitBox(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0) as THREE.BoxGeometry;
}

export interface Footprint {
  x: number;
  z: number;
  width: number;
  depth: number;
}

/** Пятно застройки. На вытянутом участке дом короче участка, иначе он похож на забор. */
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
