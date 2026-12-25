/**
 * The whole page is one place. Scrolling sets the time, and the time sets everything else, so
 * scrolling back always shows the same picture. Only the water, the light and the drift run on
 * their own clock.
 */
import {
  ACESFilmicToneMapping,
  type InstancedBufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DataTexture,
  Group,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { bubbles, far, shafts, snow } from './deep.ts';
import { EDGES, fog, NOISE, PLACE } from './glsl.ts';
import { grains } from './grains.ts';
import { goldsmith, type Inside, type Kada } from './kada.ts';
import { LEVELS, startLevel } from './levels.ts';
import { rooms } from './light.ts';
import { across, pile } from './piles.ts';
import { clamp, step, track, type Keys } from './timeline.ts';
import { ceiling, surface, type Shared } from './water.ts';

type V3 = readonly [number, number, number];
export type Bulks = Record<'real' | 'brass' | 'hollow' | 'tungsten', number>;
export type Report = { time: number; under: number; lite: boolean };
export type Options = {
  canvas: HTMLCanvasElement;
  bulk: Bulks;
  pieces: ArrayBuffer;
  anchors: () => Iterable<HTMLElement>;
  onFrame: (r: Report) => void;
  onLoad?: (part: number) => void;
};

export const DEEP = -60; // the floor where the grains land
const GAP = 7.4; // between the four bangles
const LEVEL = -3.1; // how deep they hang
const NAMES = ['real', 'brass', 'hollow', 'tungsten'] as const;
const INSIDE: Record<(typeof NAMES)[number], Inside> = {
  real: 'gold',
  brass: 'brass',
  hollow: 'air',
  tungsten: 'tungsten',
};

const RING_Y: Keys<number> = [
  [0, 1.74],
  [0.75, 1.2],
  [1.15, 0.72],
  [1.75, -1.35],
  [2.3, LEVEL],
];
const EYE: Keys<V3> = [
  [0, [0, 0.86, 8.1]],
  [0.8, [0.55, 0.62, 5.6]],
  [1.2, [0.7, 0.34, 4.5]],
  [1.55, [0.5, -0.5, 4.5]],
  [2.0, [-0.5, -2.7, 4.7]],
  [2.35, [-1.3, LEVEL - 0.35, 5.3]],
  [2.85, [1.2, LEVEL + 0.45, 5.4]],
  [3.0, [0.9, LEVEL + 0.28, 5.3]],
];
const LOOK: Keys<V3> = [
  [0, [0, 1.32, 0]],
  [0.8, [0, 1.06, 0]],
  [1.2, [0, 0.55, 0]],
  [1.55, [0, -0.62, 0]],
  [2.0, [0, -1.9, 0]],
  [2.35, [0, LEVEL + 0.1, 0]],
  [3.0, [0, LEVEL + 0.12, 0]],
];

export class World {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(32, 1, 0.05, 200);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private lens: ShaderPass;
  private shared: Shared = { uTime: { value: 0 }, uAbove: { value: 1 }, uDepth: { value: 0 } };
  private fog = fog();
  private water: ReturnType<typeof surface>;
  private roof: Mesh;
  private light: Group;
  private specks: ReturnType<typeof snow>;
  private air: ReturnType<typeof bubbles>;
  private grain: ReturnType<typeof grains>['mesh'];
  private fine: InstancedBufferGeometry;
  private plain: InstancedBufferGeometry;
  private smith: ReturnType<typeof goldsmith>;
  private room: ReturnType<typeof rooms>;
  private rings: { hang: Group; kada: Kada; line: Mesh }[] = [];
  private word: Mesh;
  private time = 0;
  private goal = 0;
  private turn = 0;
  private pointer = new Vector2();
  private lean = new Vector2();
  private frame = 0;
  private last = 0;
  private level = 0;
  private settled = false;
  private before = 0;
  private sum = 0;
  private frames = 0;
  private slow = 0;
  private ratio: number;
  private drawn = 0;
  private narrow = false;
  private width = 1;
  private height = 1;
  private eye = new Vector3();
  private look = new Vector3();
  private spot = new Vector3();

  constructor(
    private o: Options,
    private still: boolean,
  ) {
    const touch = matchMedia('(pointer: coarse)').matches;
    const r = new WebGLRenderer({
      canvas: o.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer = r;
    const gl = r.getContext();
    const card = gl.getExtension('WEBGL_debug_renderer_info');
    const name = card ? String(gl.getParameter(card.UNMASKED_RENDERER_WEBGL)) : '';
    this.level = startLevel(name, touch);
    this.ratio = Math.min(devicePixelRatio, LEVELS[this.level].ratio);
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    this.room = rooms(r);
    o.onLoad?.(0.2);

    this.composer = new EffectComposer(r, new WebGLRenderTarget(1, 1, { type: HalfFloatType }));
    // Only the scene has edges to smooth. The passes after it fill the window.
    this.composer.renderTarget2.samples = LEVELS[this.level].samples;
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.42, 0.6, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.lens = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uTime: this.shared.uTime,
        uAspect: { value: 1 },
        uWet: { value: 0 },
        uPixel: { value: new Vector2() },
        uSmooth: { value: true },
      },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uAspect, uWet; uniform vec2 uPixel; uniform bool uSmooth; varying vec2 vUv; ${NOISE}${EDGES}
        void main() {
          vec2 q = vUv - .5;
          float r = dot(q * vec2(uAspect, 1.), q * vec2(uAspect, 1.));
          vec3 c;
          if (uWet > .002) {
            // The eye is crossing the surface, so the picture swims and its colours part.
            vec2 wob = vec2(noise(vUv * vec2(5. * uAspect, 4.) + uTime * 1.3), noise(vUv * vec2(4. * uAspect, 6.) - uTime * 1.1)) - .5;
            vec2 at = vUv + wob * .055 * uWet;
            vec2 split = wob * .012 * uWet;
            c = vec3(texture2D(tDiffuse, at + split).r, texture2D(tDiffuse, at).g, texture2D(tDiffuse, at - split).b);
          } else c = uSmooth ? smoothed(vUv, uPixel) : texture2D(tDiffuse, vUv).rgb;
          c *= 1. - smoothstep(.12, 1.1, r) * .42;
          float g = hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5;
          c += g * .030;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.composer.addPass(this.lens);

    this.scene.add(far(this.shared, this.fog));
    this.water = surface(this.shared, LEVELS[this.level].mirror);
    this.roof = ceiling(this.shared);
    this.light = shafts(this.shared);
    this.specks = snow(this.shared, touch ? 500 : 1100);
    this.air = bubbles(this.shared, 170);
    this.scene.add(this.water.mirror, this.roof, this.light, this.specks, this.air);

    this.smith = goldsmith(
      this.room.above.texture,
      this.room.below.texture,
      this.shared.uTime,
      touch ? 0.6 : 1,
    );
    o.onLoad?.(0.5);
    const thread = new CylinderGeometry(0.0055, 0.0055, 40, 6);
    thread.translate(0, 20, 0);
    NAMES.forEach((name, i) => {
      const fat = Math.sqrt(o.bulk[name]);
      const kada = this.smith.make(INSIDE[name], Math.round(fat * 100) / 100);
      const hang = new Group();
      const line = new Mesh(thread, new MeshBasicMaterial({ color: '#1a2422' }));
      line.position.y = 1 + 0.1 * fat;
      hang.add(kada, line);
      hang.position.set(i * GAP, LEVEL, 0);
      this.scene.add(hang);
      this.rings.push({ hang, kada, line });
    });

    this.word = this.writeName();
    this.scene.add(this.word);

    const made = grains(
      this.shared,
      pile(o.pieces, touch ? 2 : 1),
      this.room.below.texture,
      touch ? 0 : 1,
    );
    this.grain = made.mesh;
    this.fine = made.fine;
    this.plain = made.plain;
    if (!LEVELS[this.level].fine) this.grain.geometry = this.plain;
    this.grain.position.y = DEEP;
    this.scene.add(this.grain, this.floor());
    o.onLoad?.(0.8);

    this.resize();
    addEventListener('resize', this.resize);
    addEventListener('pointermove', this.point, { passive: true });
    document.addEventListener('visibilitychange', this.wake);
  }

  /**
   * Prepare everything behind the loading screen. Shaders depend on what they draw into, so they are
   * compiled for the composer's own target. Then each chapter is drawn once, which uploads its meshes.
   */
  async ready() {
    const hidden: { visible: boolean }[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) {
        o.visible = true;
        hidden.push(o);
      }
    });
    this.renderer.setRenderTarget(this.composer.renderTarget1);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    hidden.forEach((o) => (o.visible = false));
    this.o.onLoad?.(0.9);
    for (const t of [1.6, 2.5, 3.3, 3.9, 4.1, 4.6, 5.9, 0]) {
      this.time = t;
      this.draw();
      await new Promise((next) => setTimeout(next));
    }
    this.o.onLoad?.(1);
    this.wake();
  }

  /** The name stands in the fog behind the bangle, so the water mirrors it too. */
  private writeName() {
    const c = document.createElement('canvas');
    c.width = 4096;
    c.height = 1024;
    const g = c.getContext('2d')!;
    g.font = '600 820px "Mona Sans Variable", sans-serif';
    g.fontStretch = 'expanded';
    g.letterSpacing = '-34px';
    g.textBaseline = 'alphabetic';
    const m = g.measureText('GoldSense');
    const fit = Math.min(1, 4060 / m.width);
    g.setTransform(fit, 0, 0, fit, 2048 - (m.width * fit) / 2, 800);
    g.fillStyle = '#fff';
    g.fillText('GoldSense', 0, 0);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    const wide = 10.4;
    const plane = new PlaneGeometry(wide, wide / 4);
    plane.translate(0, wide / 4 / 2 - (224 / 1024) * (wide / 4), 0);
    const mesh = new Mesh(
      plane,
      new ShaderMaterial({
        transparent: true,
        uniforms: {
          map: { value: t },
          uFade: { value: 1 },
          uFog: { value: this.fog },
          ...this.shared,
        },
        vertexShader:
          'varying vec2 vUv; varying vec3 vWorld; void main() { vUv = uv; vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }',
        fragmentShader: `uniform sampler2D map, uFog; uniform float uFade; varying vec2 vUv; varying vec3 vWorld; uniform float uTime; ${PLACE}
          void main() {
            // Four sharp looks inside the pixel instead of one soft one: clean outlines, no steps.
            vec2 dx = dFdx(vUv), dy = dFdy(vUv);
            float a = texture2D(map, vUv + dx * .125 + dy * .375, -1.).a + texture2D(map, vUv - dx * .125 - dy * .375, -1.).a
                    + texture2D(map, vUv + dx * .375 - dy * .125, -1.).a + texture2D(map, vUv - dx * .375 + dy * .125, -1.).a;
            a *= .25 * uFade;
            float mist = texture2D(uFog, vec2(vWorld.x * .5 + uTime * .03, vWorld.y * .9) / 8.).r;
            float low = smoothstep(.75, -.05, vWorld.y) * .5;
            vec3 ray = normalize(vWorld - cameraPosition);
            vec3 c = mix(vec3(.018, .030, .032), placeColor(ray), clamp(.03 + low * mist * 1.5, 0., 1.));
            gl_FragColor = vec4(c, a);
          }`,
      }),
    );
    mesh.position.set(0, 0.0, -3.4);
    return mesh;
  }

  /** The ground under the grains, with a line for each density from 8 to 20. */
  private floor() {
    const lines = new Uint8Array(4).fill(255);
    const blank = new DataTexture(lines, 1, 1);
    blank.needsUpdate = true;
    const mesh = new Mesh(
      new PlaneGeometry(120, 80),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...this.shared },
        vertexShader:
          'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }',
        fragmentShader: `varying vec3 vWorld; ${PLACE}
          void main() {
            vec3 ray = vWorld - cameraPosition; float far = length(ray);
            float d = vWorld.x / 1.9 + 14.;
            float w = fwidth(d) * 1.1;
            float line = smoothstep(w, 0., abs(fract(d + .5) - .5)) * step(7.5, d) * step(d, 20.5);
            float reach = smoothstep(4.2, 1.6, abs(vWorld.z - .4));
            vec3 c = vec3(.004, .014, .015) + vec3(.05, .13, .125) * line * reach;
            c += vec3(.030, .020, .006) * exp(-pow((vWorld.x - 7.2) * .25, 2.) - pow(vWorld.z * .35, 2.));
            gl_FragColor = vec4(mix(placeColor(ray / far), c, exp(-pow(far * .030, 2.))), 1.);
          }`,
      }),
    );
    blank.dispose();
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = DEEP - 0.01;
    return mesh;
  }

  resize = () => {
    // The canvas keeps its size when a phone's address bar slides, so nothing is rebuilt then.
    const { clientWidth, clientHeight } = this.o.canvas;
    if (clientWidth === this.width && clientHeight === this.height && this.ratio === this.drawn)
      return;
    this.width = clientWidth || innerWidth;
    this.height = clientHeight || innerHeight;
    this.drawn = this.ratio;
    this.narrow = this.width / this.height < 0.9;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(this.width, this.height);
    const glow = LEVELS[this.level].bloom * this.ratio;
    this.bloom.setSize(this.width * glow, this.height * glow);
    this.camera.aspect = this.width / this.height;
    this.camera.fov = this.narrow ? 46 : 32;
    this.camera.updateProjectionMatrix();
    this.lens.uniforms.uAspect.value = this.camera.aspect;
    this.lens.uniforms.uPixel.value.set(1 / this.o.canvas.width, 1 / this.o.canvas.height);
    this.lens.uniforms.uSmooth.value = LEVELS[this.level].samples === 0;
    const scale = (this.height * this.ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    for (const p of [this.specks, this.air])
      (p.material as ShaderMaterial).uniforms.uScale.value = scale;
    // The name is 10.4 wide and stands 3.4 behind the bangle. Keep it inside the window.
    const away = 3.4 + (this.narrow ? EYE[0][1][2] * 1.12 + 0.5 : EYE[0][1][2]);
    const across = 2 * away * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    this.word.scale.setScalar(Math.min(1, (across * 0.95) / 10.4));
    this.wake();
  };

  private point = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.pointer.set((e.clientX / this.width) * 2 - 1, (e.clientY / this.height) * 2 - 1);
  };

  /** Scene time from the scroll position. */
  seek(time: number) {
    this.goal = time;
    if (this.still) {
      this.time = time;
      this.wake();
    }
  }

  wake = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    } else if (!this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  };

  private tick = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.still) {
      this.shared.uTime.value += dt;
      this.time += (this.goal - this.time) * (1 - Math.exp(-dt * 9));
      this.lean.lerp(this.pointer, 1 - Math.exp(-dt * 2.4));
      this.turn += dt * 0.1;
      this.adapt(dt);
    }
    this.draw();
    this.frame = this.still ? 0 : requestAnimationFrame(this.tick);
  };

  /**
   * Step down when frames stay slow: one bad second is often something else on the computer. Step
   * back if that did not help: then the limit is elsewhere.
   */
  private adapt(dt: number) {
    if (this.settled || dt >= 0.1) return;
    this.sum += dt;
    if (++this.frames < 45) return;
    const mean = this.sum / this.frames;
    this.sum = this.frames = 0;
    if (this.before && mean > this.before * 0.92) {
      this.settled = true;
      this.setLevel(this.level - 1);
    } else if (mean > 1 / 40 && this.level < LEVELS.length - 1) {
      this.before = 0;
      if (++this.slow < 2) return;
      this.slow = 0;
      this.before = mean;
      this.setLevel(this.level + 1);
    } else this.before = this.slow = 0;
  }

  private setLevel(level: number) {
    this.level = level;
    const l = LEVELS[level];
    this.ratio = Math.min(devicePixelRatio, l.ratio);
    this.composer.renderTarget2.samples = l.samples;
    this.composer.renderTarget2.dispose();
    this.water.mirror.getRenderTarget().setSize(l.mirror, l.mirror);
    this.grain.geometry = l.fine ? this.fine : this.plain;
    this.drawn = 0;
    this.resize();
  }

  /** For stills: an exact time, an exact clock, one frame. */
  pose(time: number, clock: number) {
    cancelAnimationFrame(this.frame);
    this.frame = -1;
    this.time = this.goal = time;
    this.shared.uTime.value = clock;
    this.turn = clock * 0.1;
    this.draw();
  }

  private draw() {
    const t = this.time;
    const { camera, shared } = this;
    this.place(t);
    camera.updateMatrixWorld();
    const over = camera.position.y > 0;
    shared.uAbove.value = over ? 1 : 0;
    shared.uDepth.value = step(3.9, 4.3, t);
    this.water.mirror.visible = over;
    this.roof.visible = !over && t < 4.4;
    this.light.visible = !over && t < 4.4;
    this.air.visible = !over && t < 3.1;
    this.specks.visible = !over;
    (this.word.material as ShaderMaterial).uniforms.uFade.value = 1 - step(0.5, 0.85, t);
    this.word.visible = over && t < 0.86;
    this.grain.visible = t > 3.95;
    this.lens.uniforms.uWet.value =
      Math.exp(-(((camera.position.y + 0.06) / 0.17) ** 2)) * (t < 2.5 ? 1 : 0);
    this.bloom.strength = over ? 0.1 : 0.17;
    this.renderer.toneMappingExposure = over
      ? 1.0
      : track(t, [
          [1.4, 1.5],
          [2.0, 1.25],
          [4.0, 1.25],
          [4.4, 1.15],
        ]);
    this.composer.render();
    this.pin();
    const y = this.rings[0].hang.position.y;
    this.o.onFrame({
      time: t,
      lite: this.level > 1,
      under: y >= 1.1 ? 0 : y <= -1.1 ? 1 : Math.acos(y / 1.1) / Math.PI,
    });
  }

  private place(t: number) {
    const { camera, eye, look, narrow } = this;
    const clock = this.shared.uTime.value;

    // The hero bangle, then the row of four.
    const q = clamp((t - 3) * 4.0, 0, 4); // which bangle we are at, 0 to 4
    this.rings.forEach(({ hang, kada, line }, i) => {
      const near = i === 0 ? t < 4.05 || t > 5.3 : t > 2.9 && t < 4.05;
      hang.visible = near;
      if (!near) return;
      hang.position.y =
        i === 0 ? track(t, RING_Y) + (t < 1.1 ? Math.sin(clock * 0.7) * 0.012 : 0) : LEVEL;
      if (t > 5) {
        // The real one ends up on the floor, leaning, among the grains.
        hang.position.set(across(21.6), DEEP + 1.16, 0.2);
        kada.rotation.set(-0.16, 0.86, 0.4);
        kada.peel.value.y = 0;
        line.visible = false;
        kada.open(false);
        return;
      }
      if (i === 0) hang.position.set(0, hang.position.y, 0);
      const swing = Math.sin(clock * 0.5 + i) * 0.05;
      const open = i === 0 ? step(3.05, 3.17, t) : step(i - 0.28, i + 0.26, q);
      kada.rotation.set(
        0.1 + 0.05 * Math.sin(clock * 0.4 + i * 2),
        i === 0
          ? track(t, [
              [0, 0.98],
              [1.2, 1.12],
              [2.2, 0.85],
              [2.7, 0.5],
              [3.1, 0.8],
            ]) + swing
          : 0.8 + swing + (q - i) * 0.35,
        this.turn * (i % 2 ? -1 : 1),
      );
      // The opening stays put while the bangle turns, so it always faces us.
      kada.peel.value.set(Math.PI * 1.1 - kada.rotation.z, open * 1.02);
      kada.open(open > 0.001);
      line.visible = true;
    });
    const hero = this.rings[0].hang.position.y;
    const cut = Math.max(0, 1 - Math.abs(hero) / 1.1);
    const wide = Math.sqrt(Math.max(0, 1.21 - hero * hero)) * Math.cos(0.8);
    this.water.ring.value.set(wide, cut > 0 ? 0.13 * Math.min(1, cut * 5) : 0);
    const air = this.air.material as ShaderMaterial;
    air.uniforms.uLoose.value = step(1.35, 1.6, t) * (1 - step(2.1, 2.9, t) * 0.8);
    air.uniforms.uFrom.value = hero;

    // The camera.
    if (t < 3) {
      eye.fromArray(track(t, EYE));
      look.fromArray(track(t, LOOK));
      if (narrow) {
        const room = step(1.9, 2.3, t); // the words need the lower half
        look.y -= room * 0.62;
        eye.y -= room * 0.3;
        eye.x *= 0.5;
        eye.z = eye.z * 1.12 + 0.5;
      } else {
        // Leave room for the words on one side.
        const side = track(t, [
          [0, 0],
          [0.5, 0],
          [0.95, -0.85],
          [1.35, -0.7],
          [1.7, -0.75],
          [2.2, -0.85],
          [3, -0.85],
        ]);
        look.x += side;
        eye.x += side * 0.55;
      }
    } else if (t < 4.02) {
      const stop = Math.floor(Math.min(3, q));
      const move = Math.min(3, stop + (stop < 3 ? step(0.62, 1, q - stop) : 0));
      const x = move * GAP;
      const pull = Math.sin((move % 1) * Math.PI) * 0.9;
      const side = narrow ? 0 : -0.82;
      eye.set(
        x + side * 0.6 + 0.35,
        LEVEL + 0.28 + Math.sin(q * 1.4) * 0.12,
        (narrow ? 6.0 : 5.3) + pull,
      );
      look.set(x + side, LEVEL + (narrow ? -0.55 : 0.12), 0);
      const fall = step(3.93, 4.02, t);
      eye.y -= fall * fall * 9;
      look.y -= fall * fall * 11;
    } else {
      const g = t - 4;
      const e = track(g, [
        [0.02, [0, 11, 34]],
        [0.3, [0, 5.6, 31]],
        [0.5, [0.6, 5.4, 30.5]],
        [0.6, [across(14.6), 4.4, 24]],
        [0.74, [across(16.4), 3.1, 12]],
        [0.95, [across(16.7), 2.7, 8.2]],
        [1.1, [across(16.7), 2.8, 8.8]],
        [1.45, [across(18.5), 3.4, 12]],
        [1.8, [across(20.6), 1.5, 6.6]],
        [2, [across(20.7), 1.35, 6.2]],
      ] as Keys<V3>);
      const l = track(g, [
        [0.02, [0, 8, 0]],
        [0.3, [0, 4.6, 0]],
        [0.5, [0.4, 4.6, 0]],
        [0.6, [across(14.8), 3.4, 0]],
        [0.74, [across(16.6), 1.7, 0]],
        [0.95, [across(16.5), 1.85, 0]],
        [1.1, [across(16.5), 1.95, 0]],
        [1.45, [across(18.4), 2.6, 0]],
        [1.8, [across(20.75), 0.85, 0]],
        [2, [across(20.8), 0.72, 0]],
      ] as Keys<V3>);
      eye.set(e[0], DEEP + e[1], e[2] * (narrow ? 1.55 : 1));
      look.set(l[0], DEEP + l[1] - (narrow ? 0.2 : 0), l[2]);
      if (narrow) {
        const over = step(0.55, 0.8, g) * 1.75;
        eye.x += over;
        look.x += over;
      }
      const u = (this.grain.material as ShaderMaterial).uniforms;
      u.uSort.value = step(0.07, 0.42, g) * 0.55 + clamp((g - 0.07) / 0.35) * 0.45;
      u.uTell.value = step(0.4, 0.5, g);
      u.uFake.value = step(0.74, 0.88, g);
    }
    const reach = t > 4 ? 0.5 : 0.16;
    eye.x += this.lean.x * reach;
    eye.y -= this.lean.y * reach * 0.5 * (t > 1.2 && t < 1.7 ? 0 : 1);
    camera.position.copy(eye);
    this.light.position.x = look.x;
    camera.lookAt(look);
  }

  /** Move labels to the points they name. data-at is "x y z" from a bangle, or "g density height". */
  private pin() {
    for (const el of this.o.anchors()) {
      const [a, b, c] = el.dataset.at!.split(' ');
      if (a === 'g') this.spot.set(across(Number(b)), DEEP + Number(c), 1.4);
      else this.spot.set(Number(a), Number(b), Number(c)).add(this.rings[0].hang.position);
      this.spot.project(this.camera);
      const x = (this.spot.x * 0.5 + 0.5) * this.width;
      const y = (-this.spot.y * 0.5 + 0.5) * this.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.point);
    document.removeEventListener('visibilitychange', this.wake);
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      for (const x of [m.material].flat()) x?.dispose?.();
    });
    this.fog.dispose();
    this.fine.dispose();
    this.plain.dispose();
    this.water.mirror.dispose();
    this.smith.dispose();
    this.room.above.dispose();
    this.room.below.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
