import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export class Postprocessing {
  private readonly composer: EffectComposer;
  private readonly bloom = new SoftBloomPass();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    const samples = window.devicePixelRatio > 1.3 ? 2 : 4;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  resize(width: number, height: number, pixelRatio: number, bloom: boolean): void {
    this.bloom.enabled = bloom;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
  }

  render(): void {
    this.composer.render();
  }
}

const READ_PIXEL = "vec4 texel = texture2D( tDiffuse, vUv );";

/** Half-resolution bloom with a smooth falloff and protection from broken pixels. */
class SoftBloomPass extends UnrealBloomPass {
  constructor() {
    super(new THREE.Vector2(1, 1), 0.7, 0.5, 0.95);
    this.guardInput();
    this.smoothBlur();
  }

  override setSize(width: number, height: number): void {
    super.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }

  /** A single NaN or infinite pixel would blur across half of the screen. */
  private guardInput(): void {
    const material = this.materialHighPassFilter;
    if (!material.fragmentShader.includes(READ_PIXEL))
      throw new Error("The UnrealBloomPass shader has changed");
    material.fragmentShader = material.fragmentShader
      .replace(
        "void main() {",
        `float safe(float value) { return value > 0. && value < 1000. ? min(value, 8.) : 0.; }
        vec3 read(vec2 uv) {
          vec3 color = texture2D(tDiffuse, uv).rgb;
          return vec3(safe(color.r), safe(color.g), safe(color.b));
        }
        void main() {`,
      )
      .replace(
        READ_PIXEL,
        `vec2 px = 1. / vec2(textureSize(tDiffuse, 0));
        vec3 sum = read(vUv + px) + read(vUv - px) + read(vUv + px * vec2(1., -1.)) + read(vUv + px * vec2(-1., 1.));
        vec4 texel = vec4(sum * .25, 1.);`,
      );
  }

  /** The stock kernel is cut off too early, which leaves squares around bright points. */
  private smoothBlur(): void {
    for (const { uniforms } of this.separableBlurMaterials) {
      const size = uniforms.gaussianCoefficients.value.length;
      const sigma = size / 2.6;
      uniforms.gaussianCoefficients.value = Array.from({ length: size }, (_, i) =>
        Math.exp(-0.5 * (i / sigma) ** 2),
      );
    }
  }
}
