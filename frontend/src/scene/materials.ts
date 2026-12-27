import * as THREE from "three";

/** Uniforms shared by all materials. */
export const shared = {
  uTime: { value: 0 },
  uScale: { value: 800 },
  uAlarm: { value: 0 },
};

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * .1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    vec2 o = vec2(0., 1.);
    vec4 near = vec4(hash(i), hash(i + o.yxx), hash(i + o.xyx), hash(i + o.yyx));
    vec4 far = vec4(hash(i + o.xxy), hash(i + o.yxy), hash(i + o.xyy), hash(i + o.yyy));
    vec4 slice = mix(near, far, f.z);
    vec2 row = mix(slice.xz, slice.yw, f.x);
    return mix(row.x, row.y, f.y);
  }
`;

const BOX_VARYINGS = /* glsl */ `
  varying vec3 vPoint;
  flat varying vec3 vSize;
  flat varying vec3 vFace;
`;
const BOX_VERTEX = /* glsl */ `
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vPoint = position * vSize;
  vFace = normal;
`;

interface Patch {
  name: string;
  uniforms?: Record<string, THREE.IUniform>;
  vertexHead?: string;
  vertex?: string;
  fragmentHead: string;
  color?: string;
  emissive: string;
}

/** Extends the stock material to keep lights, shadows and fog from three.js. */
function patchLambert({
  name,
  uniforms,
  vertexHead = "",
  vertex = "",
  fragmentHead,
  color = "",
  emissive,
}: Patch) {
  const material = new THREE.MeshLambertMaterial();
  // Without its own key three.js would reuse one shader for all such materials.
  material.customProgramCacheKey = () => name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BOX_VARYINGS}${vertexHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${BOX_VERTEX}${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${BOX_VARYINGS}${fragmentHead}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${emissive}`);
  };
  return material;
}

/** A building: lit windows, rust and a roof edge glowing in the colour of the file. */
export function buildingMaterial(): THREE.MeshLambertMaterial {
  return patchLambert({
    name: "building",
    vertexHead: /* glsl */ `
      uniform float uScale;
      attribute vec3 aLook; // share of lit windows, rust, building number
      flat varying vec3 vLook;
      flat varying float vZoom;
    `,
    vertex: /* glsl */ `
      vLook = aLook;
      // Window size is the same for the whole building, so distance is taken to its middle.
      vec4 middle = modelViewMatrix * instanceMatrix * vec4(0., .5, 0., 1.);
      vZoom = max(0., log2(max(length(middle.xyz) * 4.6 / uScale, 1e-4)) + 1.);
    `,
    fragmentHead: /* glsl */ `
      uniform float uTime, uAlarm;
      flat varying vec3 vLook;
      flat varying float vZoom;
      ${NOISE}

      // rgb: window light, a: share of glass
      vec4 windows(vec2 cell, vec2 blur, float scale, float face, vec3 paint) {
        cell /= scale;
        blur /= scale;
        vec2 f = fract(cell), edge = vec2(.2, .24);
        vec2 glass = smoothstep(edge - blur, edge + blur, f) * smoothstep(edge - blur, edge + blur, 1. - f);
        // At a sharp angle the grid is unreadable, so its average brightness is used.
        glass = mix(glass, vec2(.6, .52), smoothstep(.35, .8, blur));

        vec3 id = vec3(floor(cell), face + scale * 3.);
        float order = hash(id), tone = hash(id + 17.3), mood = hash(id + 41.7);
        float flicker = step(.9, mood) * step(.5, fract(uTime * .035 + tone)) * .5;
        float isLit = step(fract(order + flicker), vLook.x * (scale > 1.5 ? .7 : 1.));

        vec3 light = mix(vec3(1., .5, .16), vec3(1., .78, .46), tone);
        light = mix(light, vec3(.62, .8, 1.), step(.9, tone));
        light = mix(light, paint * 1.3, uAlarm * .85);
        float mask = glass.x * glass.y;
        return vec4(light * mix(.7, 2.6, mood * mood) * mask * isLit, mask);
      }

      vec3 addRust(vec3 color, float rust, float pixel) {
        if (rust <= 0.) return color;
        if (pixel > .3) return mix(color, vec3(.12, .05, .03), rust * .5);
        vec3 p = vPoint * .9 + vLook.z * 7.;
        float stain = noise(p * vec3(1.6, .35, 1.6)) * .65 + noise(p * 3.) * .35;
        float crack = 1. - smoothstep(0., .022, abs(noise(p * 1.3 + 40.) - .5));
        color = mix(color, vec3(.2, .075, .035), smoothstep(.82 - rust * .5, .95 - rust * .3, stain) * .85);
        return color * (1. - .7 * rust * crack);
      }
    `,
    color: /* glsl */ `
      vec3 paint = diffuseColor.rgb, glow = vec3(0.);
      {
        float pixel = max(length(fwidth(vPoint)), .001);
        float rust = vLook.y;
        vec3 wall = mix(vec3(dot(paint, vec3(.3, .5, .2))), paint, .75) * (.34 + .16 * vLook.z);
        diffuseColor.rgb = addRust(wall, rust, pixel);

        float trim = max(.13, pixel * 1.1);
        float trimLight = 1.9 * min(1., .2 / pixel);
        float wear = 1. - .8 * rust;
        // max() is for antialiasing, which can sample a point just outside the face.
        if (abs(vFace.y) < .5) {
          bool isSide = abs(vFace.x) > .5;
          float width = isSide ? vSize.z : vSize.x;
          float across = (isSide ? vPoint.z : vPoint.x) + width * .5;
          vec2 count = max(vec2(1.), floor(vec2(width / .62, vSize.y / .85)));
          vec2 cell = vec2(across / width, vPoint.y / vSize.y) * count, blur = fwidth(cell);
          float face = floor(vLook.z * 97. + .5) * 11. + (isSide ? 5. : 0.) + floor(vFace.x + vFace.z + .5);

          // From afar neighbouring windows merge into one, with a smooth transition.
          float zoom = floor(vZoom), blend = smoothstep(.7, 1., vZoom - zoom);
          vec4 lit = windows(cell, blur, exp2(zoom), face, paint);
          if (blend > 0.) lit = mix(lit, windows(cell, blur, exp2(zoom + 1.), face, paint), blend);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .018, .035), lit.a * .9);

          float top = max(0., vSize.y - vPoint.y);
          glow = lit.rgb + paint * wear * (smoothstep(trim, trim * .6, top) * trimLight + exp(-top * 1.5) * .16);
        } else if (vFace.y > .5) {
          float edge = max(0., min(vSize.x * .5 - abs(vPoint.x), vSize.z * .5 - abs(vPoint.z)));
          glow = paint * wear * (smoothstep(trim, trim * .6, edge) * trimLight + .07 + exp(-edge * 2.4) * .16);
        }
      }
    `,
    emissive: "totalEmissiveRadiance += clamp(glow, 0., 6.);",
  });
}

/** A district slab with pools of light under the lamps. */
export function slabMaterial(lampStep: number): THREE.MeshLambertMaterial {
  return patchLambert({
    name: "slab",
    uniforms: { uStep: { value: lampStep } },
    fragmentHead: "uniform float uStep;",
    emissive: /* glsl */ `
      if (vFace.y > .5 && min(vSize.x, vSize.z) > uStep * 1.2) {
        vec2 edge = vSize.xz * .5 - abs(vPoint.xz) - .3;
        vec2 along = abs(mod(vPoint.xz + uStep * .5, uStep) - uStep * .5);
        float spread = 9. / (uStep * uStep);
        float light = exp(-spread * (along.y * along.y + edge.x * edge.x))
                    + exp(-spread * (along.x * along.x + edge.y * edge.y));
        totalEmissiveRadiance += vec3(1., .55, .2) * light * .3;
      }
    `,
  });
}

/** Light from the windows on the ground around a building. */
export function spillMaterial(): THREE.ShaderMaterial {
  return additive(
    /* glsl */ `
      attribute vec2 aGlow; // brightness and width of the pool
      uniform float uScale;
      varying vec2 vPoint, vInner, vGlow;
      void main() {
        vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
        vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.);
        float centerZ = (modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).z;
        float pixels = aGlow.y * uScale / max(1., -centerZ);
        vPoint = position.xz * size;
        vInner = (size - aGlow.y) * .5;
        vGlow = vec2(aGlow.x * smoothstep(5., 12., pixels), aGlow.y);
        // A pool that is too small is moved off screen to save GPU time.
        gl_Position = pixels < 5. ? vec4(2., 2., 2., 1.) : projectionMatrix * view;
      }
    `,
    /* glsl */ `
      varying vec2 vPoint, vInner, vGlow;
      void main() {
        float distance = length(max(abs(vPoint) - vInner, 0.)) / (vGlow.y * .5);
        float light = pow(clamp(1. - distance, 0., 1.), 2.2) * vGlow.x;
        gl_FragColor = vec4(vec3(1., .56, .22) * light * .5, 1.);
      }
    `,
  );
}

export const lampMaterial = () => pointMaterial("size = .34; vColor = vec3(1., .62, .27) * 2.6;");

export const beaconMaterial = () =>
  pointMaterial(
    "size = .9; vColor = vec3(1., .08, .05) * (1. + 5. * smoothstep(.2, .9, sin(uTime * 2.2 + p.x)));",
  );

/** A car circles a district: headlights one way, red tail lights the other. */
export const carMaterial = () =>
  pointMaterial(
    /* glsl */ `
      float phase = aCar.x, speed = aCar.y, direction = aCar.z, lane = .32 * direction;
      vec2 size2 = aRoad.zw + lane * 2.;
      float loop = 2. * (size2.x + size2.y);
      float path = mod(phase * loop + uTime * speed * direction, loop);
      vec2 spot = path < size2.x ? vec2(path, 0.)
        : path < size2.x + size2.y ? vec2(size2.x, path - size2.x)
        : path < 2. * size2.x + size2.y ? vec2(2. * size2.x + size2.y - path, size2.y)
        : vec2(0., loop - path);
      p = vec3(aRoad.x - lane + spot.x, aCar.w + .45, aRoad.y - lane + spot.y);
      size = .3;
      vColor = direction > 0. ? vec3(1., .93, .8) * 2.8 : vec3(1., .1, .06) * 2.6;
    `,
    "attribute vec4 aRoad, aCar;",
  );

export function skyMaterial(haze: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...shared, uHaze: { value: new THREE.Color(haze) } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDirection;
      uniform vec3 uHaze;
      uniform float uTime;
      ${NOISE}
      void main() {
        vec3 direction = normalize(vDirection);
        float height = max(direction.y, 0.);
        vec3 color = mix(uHaze, vec3(.0035, .006, .018), smoothstep(0., .4, height));
        color += vec3(.035, .018, .012) * exp(-height * 16.) * smoothstep(0., .05, height);

        vec3 grid = direction * 170.;
        float seed = hash(floor(grid));
        float twinkle = .55 + .45 * sin(uTime * (1. + seed * 3.) + seed * 900.);
        float star = step(.993, seed) * smoothstep(.5, .1, length(fract(grid) - .5)) * twinkle;
        color += vec3(.8, .88, 1.) * star * smoothstep(0., .08, height) * 1.8;

        float toMoon = distance(direction, normalize(vec3(-.36, .045, -.92)));
        color += vec3(1., .95, .84) * smoothstep(.034, .031, toMoon) * (.5 + .5 * noise(direction * 60.));
        color += vec3(.2, .27, .45) * exp(-toMoon * 9.) * .35 * smoothstep(0., .04, height);
        gl_FragColor = vec4(color, 1.);
      }
    `,
  });
}

/** A glowing point. `place` sets p, size and vColor. */
function pointMaterial(place: string, attributes = ""): THREE.ShaderMaterial {
  return additive(
    /* glsl */ `
      uniform float uTime, uScale;
      ${attributes}
      varying vec3 vColor;
      void main() {
        vec3 p = position;
        float size;
        ${place}
        vec4 view = modelViewMatrix * vec4(p, 1.);
        float pixels = size * uScale / -view.z;
        vColor *= min(1., pixels / 1.6);
        gl_PointSize = clamp(pixels, 1.6, 40.);
        gl_Position = projectionMatrix * view;
      }
    `,
    /* glsl */ `
      varying vec3 vColor;
      void main() {
        float distance = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(vColor * smoothstep(1., .2, distance), 1.);
      }
    `,
  );
}

function additive(vertexShader: string, fragmentShader: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: shared,
    vertexShader,
    fragmentShader,
  });
}
