/**
 * The kada: a wide carved bangle. The carving is one repeating cell, worked out as a height field.
 * It moves the points of the mesh for the outline and becomes a normal map for the fine detail.
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  SRGBColorSpace,
  Vector2,
  type IUniform,
  type Texture,
} from 'three';
import { CAUSTIC, NOISE } from './glsl.ts';

const CELLS = 26;
const HALF_WIDTH = 0.3; // along the axis of the ring
const HALF_THICK = 0.1; // towards the centre
const BOX = 3.4; // how square the cross-section is
const CELL = (2 * Math.PI * (1 + HALF_THICK)) / CELLS;

const bend = (n: number) => Math.sign(n) * Math.abs(n) ** (2 / BOX);
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const bump = (x: number, width: number) => Math.exp(-((x / width) ** 2));

/** One leaf, from root (q = 0) to tip (q = 1). `side` is the distance from its midrib. */
function leaf(side: number, q: number) {
  if (q <= 0 || q >= 1) return 0;
  const half = 0.34 * Math.sin(Math.PI * q ** 0.62) ** 0.85;
  const d = 1 - side / half;
  if (d <= 0) return 0;
  const veins =
    0.0035 * Math.sin((q * 1.1 - side * 1.5) * 52) * smooth(0, 0.3, d) * smooth(0.02, 0.07, side);
  return (
    0.046 * Math.min(1, d * 1.7) ** 0.55 * (0.72 + 0.28 * q) - 0.013 * bump(side, 0.022) + veins
  );
}

/** Height of the carving. u goes once across a cell, v once around the cross-section. */
function height(u: number, v: number) {
  const angle = v * 2 * Math.PI;
  const face = smooth(0.12, 0.42, Math.cos(angle));
  if (!face) return 0;
  const s = bend(Math.sin(angle));
  const a = Math.abs(s);
  const bead = CELL / 4;
  const bx = (((u * 4) % 1) - 0.5) * bead;
  const bz = (a - 0.79) * HALF_WIDTH;
  let h = Math.sqrt(Math.max(0, (bead * 0.47) ** 2 - bx * bx - bz * bz)) * 1.05;
  h +=
    0.017 * bump((a - 0.665) * HALF_WIDTH, 0.0085) + 0.017 * bump((a - 0.925) * HALF_WIDTH, 0.0085);
  if (a < 0.64) {
    const up = leaf(Math.abs(u - 0.5), (s + 0.62) / 1.18);
    const down = leaf(Math.min(u, 1 - u), (0.62 - s) / 1.18);
    const dot = (x: number, z: number) =>
      Math.sqrt(Math.max(0, 0.019 ** 2 - (x * CELL) ** 2 - (z * HALF_WIDTH) ** 2)) * 1.3;
    const dots = dot(u - 0.5, s - 0.6) + dot(Math.min(u, 1 - u), s + 0.6);
    h += Math.max(up, down, dots) - 0.012;
  }
  return h * face;
}

const W = 384;
const H = 1024;

function carve() {
  const heights = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) heights[j * W + i] = height(i / W, j / H);
  const at = (i: number, j: number) => heights[((j + H) % H) * W + ((i + W) % W)];
  const place = (j: number) => {
    const a = (j / H) * 2 * Math.PI;
    return [HALF_THICK * bend(Math.cos(a)), HALF_WIDTH * bend(Math.sin(a))];
  };
  const normal = new Uint8Array(W * H * 4);
  const color = new Uint8Array(W * H * 4);
  const rough = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const [ax, ay] = place(j - 1);
    const [bx, by] = place(j + 1);
    const dv = Math.max(1e-4, Math.hypot(bx - ax, by - ay));
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4;
      const dx = ((at(i + 1, j) - at(i - 1, j)) * W) / (2 * CELL);
      const dy = (at(i, j + 1) - at(i, j - 1)) / dv;
      const l = Math.hypot(dx, dy, 1);
      normal.set([127.5 - (127.5 * dx) / l, 127.5 - (127.5 * dy) / l, 127.5 + 127.5 / l, 255], k);
      // Old gold keeps its dirt in the grooves: compare each point with the ground around it.
      const around =
        (at(i + 9, j) +
          at(i - 9, j) +
          at(i, j + 9) +
          at(i, j - 9) +
          at(i + 6, j + 6) +
          at(i - 6, j - 6)) /
        6;
      const hollow = Math.min(1, Math.max(0, (around - at(i, j)) * 110));
      const grain = Math.random();
      color.set([255 - 92 * hollow, 255 - 128 * hollow, 255 - 150 * hollow, 255], k);
      rough.set([255 - 170 * hollow, 150 + 100 * hollow + 26 * (grain - 0.5), 255, 255], k);
    }
  }
  const texture = (data: Uint8Array) => {
    const t = new DataTexture(data as Uint8Array<ArrayBuffer>, W, H, RGBAFormat);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const map = texture(color);
  map.colorSpace = SRGBColorSpace;
  return { normal: texture(normal), map, rough: texture(rough) };
}

/** `fat` scales the cross-section: the same weight of a lighter metal needs a thicker bangle. */
function shell(fat: number, across: number, around: number, carved: boolean, shrink = 1) {
  const n = CELLS * across;
  const points = new Float32Array((n + 1) * (around + 1) * 3);
  const normals = new Float32Array(points.length);
  const uv = new Float32Array((n + 1) * (around + 1) * 2);
  let p = 0;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    for (let j = 0; j <= around; j++, p++) {
      const v = j / around;
      const angle = v * 2 * Math.PI;
      const x = HALF_THICK * fat * shrink * bend(Math.cos(angle));
      const z = HALF_WIDTH * fat * shrink * bend(Math.sin(angle));
      let nx = (Math.sign(x) * Math.abs(x / (HALF_THICK * fat * shrink)) ** (BOX - 1)) / HALF_THICK;
      let nz = (Math.sign(z) * Math.abs(z / (HALF_WIDTH * fat * shrink)) ** (BOX - 1)) / HALF_WIDTH;
      const l = Math.hypot(nx, nz);
      nx /= l;
      nz /= l;
      const h = carved ? height((i / across) % 1, v % 1) * fat : 0;
      const r = 1 + x + nx * h;
      points.set([ca * r, sa * r, z + nz * h], p * 3);
      normals.set([ca * nx, sa * nx, nz], p * 3);
      uv.set([i / across, v], p * 2);
    }
  }
  const index = new Uint32Array(n * around * 6);
  let q = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      index.set([a, b, a + 1, b, b + 1, a + 1], q);
      q += 6;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(points, 3));
  g.setAttribute('normal', new BufferAttribute(normals, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** What the metal inside looks like: brass spots and dulls, tungsten keeps the marks of the grinder. */
const WORN: Record<string, string> = {
  gold: '',
  brass: `float turn = atan(vOwn.y, vOwn.x);
    vec2 skin = vec2(turn, vOwn.z + length(vOwn.xy));
    float spots = fbm(skin * vec2(6., 8.)) + .10 * (noise(skin * 70.) - .5) + .07 * (noise(skin * 160.) - .5);
    float marks = noise(vec2(turn * 5., skin.y * 190.)) * .6 + noise(vec2(turn * 17., skin.y * 380.)) * .4;
    float pits = smoothstep(.84, .97, noise(mat2(.8, .6, -.6, .8) * skin * 88.));
    diffuseColor.rgb *= .66 + .62 * marks;
    diffuseColor.rgb *= mix(vec3(1.), vec3(.40, .47, .34), smoothstep(.47, .55, spots) * .75);
    diffuseColor.rgb *= 1. - .45 * pits;`,
  tungsten: `float marks = noise(vec2(atan(vOwn.y, vOwn.x) * 3., vOwn.z * 210.)) * .6 + noise(vec2(atan(vOwn.y, vOwn.x) * 14., vOwn.z * 420.)) * .4;
    diffuseColor.rgb *= .52 + .72 * marks;`,
};

export type Inside = 'gold' | 'brass' | 'air' | 'tungsten';
export type Kada = Group & { peel: IUniform<Vector2>; open(yes: boolean): void };

export function goldsmith(above: Texture, below: Texture, time: IUniform<number>, detail: number) {
  const carving = carve();
  const dispose: { dispose(): void }[] = [carving.normal, carving.map, carving.rough];
  const shells = new Map<number, BufferGeometry>();

  /** Standard metal, lit by the room above or below the water line, with light playing on it below. */
  const metal = (
    options: ConstructorParameters<typeof MeshStandardMaterial>[0],
    peel?: IUniform<Vector2>,
    worn = '',
  ) => {
    const m = new MeshStandardMaterial({ metalness: 1, envMap: above, ...options });
    m.onBeforeCompile = (s) => {
      s.uniforms.uBelowMap = { value: below };
      s.uniforms.uTime = time;
      if (peel) s.uniforms.uPeel = peel;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying vec3 vOwn;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz;\nvOwn = transformed;',
        );
      const room = ShaderChunk.envmap_physical_pars_fragment.replaceAll(
        'textureLod( envMap,',
        'roomLight(',
      );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWorld;\nvarying vec3 vOwn;\nuniform float uTime;\nuniform samplerCube uBelowMap;\n${peel ? 'uniform vec2 uPeel;' : ''}\nfloat edge = 0.;\n${NOISE}\n${CAUSTIC}`,
        )
        .replace(
          '#include <envmap_physical_pars_fragment>',
          `vec4 roomLight(vec3 d, float mip) {
             float air = smoothstep(-.1, .04, vWorld.y);
             if (air <= 0.) return textureLod(uBelowMap, d, mip);
             if (air >= 1.) return textureLod(envMap, d, mip);
             return mix(textureLod(uBelowMap, d, mip), textureLod(envMap, d, mip), air);
           }\n${room}`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          ${
            peel
              ? `float a = atan(vOwn.y, vOwn.x) - uPeel.x;
          a = abs(atan(sin(a), cos(a)));
          float torn = a - uPeel.y + (noise(vec2(vOwn.z * 16., a * 9.)) - .5) * .10 + (noise(vOwn.xy * 60. + vOwn.z * 40.) - .5) * .025;
          if (torn < 0.) discard;
          edge = 1. - smoothstep(0., .022, torn);`
              : worn
          }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float under = smoothstep(.02, -.25, vWorld.y);
          vec3 up = transformNormalByInverseViewMatrix(normal, viewMatrix);
          float lit = under * smoothstep(-.1, .95, up.y);
          if (lit > 0.) {
            float play = caustic(vWorld.xz * .34 + vWorld.y * .07, uTime * .55) * .75 + caustic(vWorld.zx * .21 - .3, uTime * .4) * .5;
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .98, .86) * play * lit * .55;
          }
          totalEmissiveRadiance += vec3(3.4, 2., .7) * edge;`,
        );
    };
    m.customProgramCacheKey = () => (peel ? 'peel' : worn);
    dispose.push(m);
    return m;
  };

  const make = (inside: Inside, fat: number): Kada => {
    const peel = { value: new Vector2(1.2, 0) };
    if (!shells.has(fat))
      shells.set(fat, shell(fat, Math.round(36 * detail), Math.round(104 * detail), true));
    const gold = {
      color: '#ffb338',
      map: carving.map,
      normalMap: carving.normal,
      normalScale: new Vector2(1, 1),
      aoMap: carving.rough,
      aoMapIntensity: 0.9,
      roughnessMap: carving.rough,
      roughness: 0.42,
    };
    // The far side of the skin shows only through a tear. Drawing it behind a whole one is waste.
    const whole = new Mesh(shells.get(fat)!, metal(gold));
    const torn = new Mesh(shells.get(fat)!, metal(gold, peel));
    const lining = new Mesh(shells.get(fat)!, metal({ ...gold, side: BackSide }, peel));
    lining.renderOrder = 1;
    const opened: Mesh[] = [torn, lining];
    const group = new Group() as Kada;
    group.add(whole, torn, lining);
    if (inside !== 'air') {
      const look = {
        gold: { color: '#ffb93f', roughness: 0.3 },
        brass: { color: '#8f7a45', roughness: 0.66 },
        tungsten: { color: '#7d8790', roughness: 0.46 },
      }[inside];
      const core = shell(fat, 8, 48, false, 0.86);
      dispose.push(core);
      const body = new Mesh(core, metal(look, undefined, WORN[inside]));
      opened.push(body);
      group.add(body);
    }
    group.peel = peel;
    group.open = (yes) => {
      whole.visible = !yes;
      for (const m of opened) m.visible = yes;
    };
    group.open(false);
    return group;
  };
  return {
    make,
    dispose() {
      dispose.forEach((d) => d.dispose());
      shells.forEach((g) => g.dispose());
    },
  };
}
