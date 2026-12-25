import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
} from 'three';
import { NOISE, PLACE } from './glsl.ts';
import type { Shared } from './water.ts';

/** Everything far away: fog above, the dark below. Drawn last, so covered pixels cost nothing. */
export function far(shared: Shared, fog: Texture) {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { ...shared, uFog: { value: fog } },
    vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime; uniform sampler2D uFog; ${PLACE}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = placeColor(d);
        float mist = texture2D(uFog, vec2(atan(d.x, -d.z) * 2.4 + uTime * .008, d.y * 7. - uTime * .004) / 8.).r;
        c *= 1. + (mist - .5) * mix(.35, .20, uAbove);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(50, 48, 24), material);
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Shafts of light under the surface: open cones whose sides are streaked by moving noise. The streaks
 * run straight down, so they are worked out at the rim and not for every pixel.
 */
export function shafts(shared: Shared) {
  const group = new Group();
  const layers = [
    [1.2, 5.2, 15, 7, 0.3],
    [2.2, 8.5, 18, 11, 0.24],
  ];
  layers.forEach(([top, bottom, tall, streaks, strength], i) => {
    const g = new CylinderGeometry(top, bottom, tall, 640, 1, true);
    g.translate(0, -tall / 2, 0);
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { ...shared },
      vertexShader: `varying float vS; varying float vY; varying vec3 vN; varying vec3 vV; uniform float uTime; ${NOISE}
        void main() {
          float a = uv.x * ${(streaks * 4).toFixed(1)};
          float s = noise(vec2(a + uTime * .11, uTime * .07 + ${i}.)) * noise(vec2(a * 2.7 - uTime * .09, 4. + uTime * .05));
          vS = pow(s, 1.7) * smoothstep(0., .03, uv.x) * smoothstep(1., .97, uv.x);
          vY = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying float vS; varying float vY; varying vec3 vN; varying vec3 vV;
        void main() {
          float side = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float fall = pow(max(vY, 0.), 1.4) * smoothstep(1., .72, vY);
          gl_FragColor = vec4(vec3(.42, .82, .74) * vS * side * fall * ${strength.toFixed(2)} * 1.5, 1.);
        }`,
    });
    const cone = new Mesh(g, m);
    cone.position.set(0.4, 0.05, -1.2 + i * 0.4);
    cone.rotation.z = 0.16;
    group.add(cone);
  });
  return group;
}

/** Specks in the water. They wrap around the camera, so there are always some near and some far. */
export function snow(shared: Shared, count: number) {
  const g = new BufferGeometry();
  const at = new Float32Array(count * 4).map(() => Math.random());
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('seed', new BufferAttribute(at, 4));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...shared, uScale: { value: 1 } },
    vertexShader: `attribute vec4 seed; uniform float uTime; uniform float uScale; varying float vA;
      void main() {
        const vec3 box = vec3(16., 12., 16.);
        vec3 p = seed.xyz * box + vec3(sin(uTime * .13 + seed.w * 40.) * .4, -uTime * .05 * (.4 + seed.w), cos(uTime * .1 + seed.w * 70.) * .4);
        p = mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition;
        vec4 v = viewMatrix * vec4(p, 1.);
        float d = -v.z;
        float close = smoothstep(2.2, .5, d);
        gl_PointSize = uScale * (.010 + .022 * seed.w * seed.w + .034 * close) / max(d, .2);
        vA = smoothstep(.8, 1.7, d) * smoothstep(9., 3., d) * mix(.55, .10, close) * smoothstep(.02, -.3, p.y);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying float vA;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float a = exp(-r * r * 4.) * smoothstep(1., .7, r);
        gl_FragColor = vec4(vec3(.55, .82, .76) * a * vA, 1.);
      }`,
  });
  const points = new Points(g, material);
  points.frustumCulled = false;
  return points;
}

/** Air carried down by the bangle, let go as it sinks. uLoose runs from 0 to 1 with the scroll. */
export function bubbles(shared: Shared, count: number) {
  const g = new BufferGeometry();
  const seed = new Float32Array(count * 4).map(() => Math.random());
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('seed', new BufferAttribute(seed, 4));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...shared, uScale: { value: 1 }, uLoose: { value: 0 }, uFrom: { value: 0 } },
    vertexShader: `attribute vec4 seed; uniform float uTime, uScale, uLoose, uFrom; varying float vA;
      void main() {
        float a = seed.x * 6.2832;
        float life = fract(seed.y + uTime * (.10 + .10 * seed.w));
        float size = mix(.008, .05, pow(seed.w, 4.));
        vec3 p = vec3(cos(a) * 1.05, uFrom + sin(a) * 1.05, (seed.z - .5) * .6);
        p.y += life * 3.2;
        p.x += sin(uTime * 2.2 + seed.y * 50. + life * 8.) * .05 * life;
        vec4 v = viewMatrix * vec4(p, 1.);
        gl_PointSize = uScale * size * 2. / max(-v.z, .2);
        vA = uLoose * smoothstep(0., .06, life) * smoothstep(1., .6, life) * smoothstep(0., -.08, p.y) * step(seed.z, uLoose);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying float vA;
      void main() {
        vec2 q = (gl_PointCoord - .5) * 2.; float r = length(q);
        if (r > 1.) discard;
        float rim = pow(r, 5.);
        float shine = smoothstep(.34, .0, length(q - vec2(-.35, -.42)));
        float low = smoothstep(.5, .0, length(q - vec2(.2, .55))) * .35;
        gl_FragColor = vec4(vec3(.62, .95, .88) * (rim * .9 + low) + shine * 2.2, (rim * .75 + shine + low * .5 + .05) * vA * smoothstep(1., .93, r));
      }`,
  });
  const points = new Points(g, material);
  points.frustumCulled = false;
  return points;
}
