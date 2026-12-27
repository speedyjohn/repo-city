import * as THREE from "three";
import type { City, District } from "../model";
import { fileName } from "../model";
import { el } from "../ui/dom";

const MAX_LABELS = 26;
const ENOUGH_LABELS = 14;
const WIDE_SCREEN = 760;

interface Label {
  button: HTMLButtonElement;
  position: THREE.Vector3;
  halfWidth: number;
  files: number[];
}

export class Labels {
  private labels: Label[] = [];

  constructor(
    private readonly host: HTMLElement,
    private readonly onClick: (center: THREE.Vector3, size: number) => void,
  ) {}

  setCity(city: City): void {
    this.labels = pickDistricts(city.districts).map((district) => {
      const [x, z, width, depth] = district.rect;
      const position = new THREE.Vector3(x + width / 2, 0, z + depth / 2);
      const name = fileName(district.path);
      const button = el("button", { className: "plate", type: "button", title: district.path }, name);
      button.onclick = () => this.onClick(position, Math.max(width, depth));
      const files = [...city.files.keys()].filter((i) => city.files[i].path.startsWith(`${district.path}/`));
      return { button, position, halfWidth: name.length * 4.6 + 14, files };
    });
    this.host.replaceChildren(...this.labels.map(({ button }) => button));
  }

  /** Крупные районы идут первыми, поэтому при наложении прячутся мелкие. */
  place(camera: THREE.Camera, isBuilt: (file: number) => boolean): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    const isWide = width > WIDE_SCREEN;
    const [left, top, bottom] = isWide ? [250, 80, 150] : [30, 170, 230];
    const taken: { x: number; y: number; halfWidth: number }[] = [];
    const point = new THREE.Vector3();

    for (const { button, position, halfWidth, files } of this.labels) {
      point.copy(position).project(camera);
      const x = (point.x + 1) * 0.5 * width;
      const y = (1 - point.y) * 0.5 * height;
      const isVisible =
        point.z < 1 &&
        x > left &&
        x < width &&
        y > top &&
        y < height - bottom &&
        !taken.some(
          (other) => Math.abs(other.x - x) < other.halfWidth + halfWidth && Math.abs(other.y - y) < 30,
        ) &&
        files.some(isBuilt);
      button.style.visibility = isVisible ? "visible" : "hidden";
      if (!isVisible) continue;
      button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      taken.push({ x, y, halfWidth });
    }
  }
}

/** Начинает с верхних папок и раскрывает самые большие, пока подписей не станет достаточно. */
function pickDistricts(districts: District[]): District[] {
  const area = ({ rect }: District) => rect[2] * rect[3];
  const children = (parent: District) =>
    districts.filter(({ depth, path }) => depth === parent.depth + 1 && path.startsWith(`${parent.path}/`));

  let picked = districts.filter(({ depth }) => depth === 1);
  while (picked.length < ENOUGH_LABELS) {
    picked.sort((a, b) => area(b) - area(a));
    const parent = picked.find((district) => children(district).length > 1);
    if (!parent) break;
    picked = picked.filter((district) => district !== parent).concat(children(parent));
  }
  return picked.sort((a, b) => area(b) - area(a)).slice(0, MAX_LABELS);
}
