/** Two hand-lit rooms for the gold to reflect: a pale studio above the water, a dim one below. */
import {
  BackSide,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type WebGLRenderer,
} from 'three';

const ROOM = /* glsl */ `
varying vec3 vDir;
uniform float uBelow;
float box(vec3 d, float az, float el, vec2 size, float soft) {
  float a = atan(d.x, -d.z) - az;
  a = atan(sin(a), cos(a));
  vec2 q = abs(vec2(a * max(.2, sqrt(1. - d.y * d.y)), asin(d.y) - el)) - size;
  return (1. - smoothstep(0., soft, q.x)) * (1. - smoothstep(0., soft, q.y));
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c;
  if (uBelow < .5) {
    c = mix(vec3(.20, .215, .21), vec3(.045, .055, .06), smoothstep(0., .55, d.y));
    c = mix(c, vec3(.012, .02, .022), smoothstep(.015, -.03, d.y));
    c *= 1. - .93 * box(d, 2.5, .3, vec2(.42, .9), .18);
    c *= 1. - .95 * box(d, -1.9, .2, vec2(.2, .8), .1);
    c *= 1. - .9 * box(d, .55, .2, vec2(.1, .7), .05);
    c += vec3(6.4, 6.0, 5.4) * box(d, 1.05, .42, vec2(.16, .62), .10);
    c += vec3(4.2, 4.3, 4.5) * box(d, -.9, .85, vec2(.42, .12), .10);
    c += vec3(3.4, 3.4, 3.4) * box(d, 2.75, .45, vec2(.06, .75), .05);
    c += vec3(.30, .32, .32) * box(d, 0., -.4, vec2(1.2, .10), .2);
  } else {
    c = mix(vec3(.004, .009, .009), vec3(.028, .048, .046), smoothstep(-.3, .8, d.y));
    c += vec3(3.5, 3.6, 3.2) * smoothstep(.74, .98, d.y);
    c += vec3(3.0, 2.9, 2.3) * box(d, 1.1, .35, vec2(.09, .55), .08);
    c += vec3(1.25, 1.35, 1.25) * box(d, -1.35, .1, vec2(.07, .8), .04);
    c += vec3(.42, .5, .46) * box(d, 3.0, -.1, vec2(.2, .5), .12);
  }
  gl_FragColor = vec4(c, 1.);
}`;

export function rooms(renderer: WebGLRenderer) {
  const maker = new PMREMGenerator(renderer);
  const make = (below: number) => {
    const scene = new Scene();
    const material = new ShaderMaterial({
      side: BackSide,
      uniforms: { uBelow: { value: below } },
      vertexShader:
        'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: ROOM,
    });
    const ball = new Mesh(new SphereGeometry(10, 64, 32), material);
    scene.add(ball);
    const target = maker.fromScene(scene, 0, 0.1, 100);
    ball.geometry.dispose();
    material.dispose();
    return target;
  };
  const above = make(0);
  const below = make(1);
  maker.dispose();
  return { above, below };
}
