import { DataTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';

export const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
  return v;
}`;

/** Soft fog in a tile of 8 by 8, worked out once. Reading it costs far less than fbm() per pixel. */
export function fog() {
  const size = 512;
  const cells = 8;
  const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
  const sum = new Float32Array(size * size);
  for (let octave = 0; octave < 4; octave++) {
    const n = cells << octave;
    const grid = new Float32Array(n * n).map(() => Math.random());
    for (let j = 0; j < size; j++) {
      const y = (j / size) * n;
      const y0 = Math.floor(y);
      const fy = smooth(y - y0);
      for (let i = 0; i < size; i++) {
        const x = (i / size) * n;
        const x0 = Math.floor(x);
        const fx = smooth(x - x0);
        const at = (a: number, b: number) => grid[(b % n) * n + (a % n)];
        const low = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
        const high = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
        sum[j * size + i] += (low * (1 - fy) + high * fy) * 0.5 ** (octave + 1);
      }
    }
  }
  const t = new DataTexture(
    Uint8Array.from(sum, (v) => v * 255),
    size,
    size,
    RedFormat,
  );
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Slow swell plus fine ripples. Returns the slope of the surface at a point. */
export const WAVES = /* glsl */ `
float swell(vec2 p, float t) {
  return .55 * noise(p * .55 + vec2(t * .10, t * .06)) + .28 * noise(p * 1.7 - vec2(t * .16, -t * .1))
       + .045 * noise(p * 4.6 + vec2(-t * .3, t * .26)) + .006 * noise(p * 13. + t * .5);
}
vec2 slope(vec2 p, float t) {
  const float e = .03;
  float h = swell(p, t);
  return vec2(swell(p + vec2(e, 0), t) - h, swell(p + vec2(0, e), t) - h) / e;
}`;

export const CAUSTIC = /* glsl */ `
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.2832, 6.2832) - 250.;
  vec2 i = p;
  float c = 1.;
  for (int n = 0; n < 4; n++) {
    float s = t * (1. - 3.5 / float(n + 1));
    i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + s) / .005), p.y / (cos(i.y + s) / .005)));
  }
  c = 1.17 - pow(c / 4., 1.4);
  return clamp(pow(abs(c), 8.), 0., 3.);
}`;

/** The colour of open air and open water in a direction. Everything far away fades into it. */
export const PLACE = /* glsl */ `
uniform float uAbove;
uniform float uDepth;
vec3 placeColor(vec3 d) {
  float up = max(d.y, 0.);
  vec3 air = mix(vec3(.36, .395, .395), vec3(.092, .110, .114), smoothstep(-.04, .46, up));
  vec2 g = (d.xy - vec2(.07, .06)) * vec2(1., 1.5);
  air += vec3(.50, .49, .455) * exp(-dot(g, g) * 15.) * step(d.z, 0.);
  vec3 sea = mix(vec3(.0012, .0075, .0085), vec3(.012, .072, .076), smoothstep(-.55, .95, d.y));
  sea *= mix(1., .16, uDepth);
  return mix(sea, air, uAbove);
}`;

/**
 * Smooth the steps along edges after drawing (FXAA). It follows each edge to both ends and moves the
 * sample towards the other side by how far along it is, so flat areas and fine carving stay as drawn.
 */
export const EDGES = /* glsl */ `
float luma(vec2 at) { return dot(textureLod(tDiffuse, at, 0.).rgb, vec3(.299, .587, .114)); }
vec3 smoothed(vec2 at, vec2 px) {
  vec3 own = textureLod(tDiffuse, at, 0.).rgb;
  float m = dot(own, vec3(.299, .587, .114));
  float n = luma(at + vec2(0., px.y)), s = luma(at - vec2(0., px.y));
  float e = luma(at + vec2(px.x, 0.)), w = luma(at - vec2(px.x, 0.));
  float high = max(m, max(max(n, s), max(e, w))), low = min(m, min(min(n, s), min(e, w)));
  float range = high - low;
  if (range < max(.05, high * .14)) return own;
  float ne = luma(at + px), sw = luma(at - px);
  float nw = luma(at + vec2(-px.x, px.y)), se = luma(at + vec2(px.x, -px.y));
  float across = abs(n + s - 2. * m) * 2. + abs(ne + se - 2. * e) + abs(nw + sw - 2. * w);
  float down = abs(e + w - 2. * m) * 2. + abs(ne + nw - 2. * n) + abs(se + sw - 2. * s);
  bool flat_ = across >= down;
  float a = flat_ ? s : w, b = flat_ ? n : e;
  float ga = abs(a - m), gb = abs(b - m);
  vec2 side = flat_ ? vec2(0., px.y) : vec2(px.x, 0.);
  if (ga >= gb) side = -side;
  float mid = .5 * (m + (ga >= gb ? a : b));
  float stop = max(ga, gb) * .25;
  vec2 along = flat_ ? vec2(px.x, 0.) : vec2(0., px.y);
  vec2 start = at + side * .5;
  float back = 1., ahead = 1., lb = 0., la = 0.;
  bool db = false, da = false;
  for (int i = 0; i < 8; i++) {
    if (!db) { lb = luma(start - along * back) - mid; db = abs(lb) >= stop; }
    if (!da) { la = luma(start + along * ahead) - mid; da = abs(la) >= stop; }
    if (db && da) break;
    float go = i < 3 ? 1. : i < 6 ? 2. : 4.;
    if (!db) back += go;
    if (!da) ahead += go;
  }
  float near = min(back, ahead);
  float end = back < ahead ? lb : la;
  float move = (end < 0.) == (m - mid < 0.) ? 0. : .5 - near / (back + ahead);
  return textureLod(tDiffuse, at + side * move, 0.).rgb;
}`;
