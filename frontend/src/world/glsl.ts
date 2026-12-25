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
