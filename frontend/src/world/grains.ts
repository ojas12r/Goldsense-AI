import {
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type Texture,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, PLACE } from './glsl.ts';
import { GRAIN, KIND, VERDICT, type Piles } from './piles.ts';
import type { Shared } from './water.ts';

/** One droplet of metal for each piece. uSort takes them from a drifting cloud to their piles. */
export function grains(shared: Shared, piles: Piles, room: Texture, detail: number) {
  const { count, end, kind, verdict } = piles;
  const seed = new Float32Array(count * 4).map(() => Math.random());
  const look = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // 0 refused, 1 cannot tell, 2 offer on real gold, 3 offer on a fake
    if (verdict[i] === VERDICT.match) look[i] = kind[i] === KIND.solid ? 2 : 3;
    else look[i] = verdict[i] === VERDICT.unsure ? 1 : 0;
  }
  const places = {
    end: new InstancedBufferAttribute(end, 3),
    seed: new InstancedBufferAttribute(seed, 4),
    look: new InstancedBufferAttribute(look, 1),
  };
  const shape = (faces: number) => {
    const ball = new IcosahedronGeometry(1, faces);
    ball.deleteAttribute('uv');
    ball.deleteAttribute('normal');
    const drop = mergeVertices(ball);
    const g = new InstancedBufferGeometry();
    g.index = drop.index;
    g.setAttribute('position', drop.getAttribute('position'));
    for (const [name, attribute] of Object.entries(places)) g.setAttribute(name, attribute);
    g.instanceCount = count;
    return g;
  };
  const fine = shape(detail);
  const plain = shape(0);
  const material = new ShaderMaterial({
    uniforms: {
      ...shared,
      uRoom: { value: room },
      uSort: { value: 0 },
      uTell: { value: 0 },
      uFake: { value: 0 },
    },
    vertexShader: `
      attribute vec3 end; attribute vec4 seed; attribute float look;
      uniform float uTime, uSort, uTell, uFake;
      varying vec3 vColor; varying vec3 vWorld; varying vec3 vN; varying float vGlow; varying float vShade; varying float vMip;
      void main() {
        vec3 cloud = vec3((seed.x - .5) * 40., 1.5 + seed.y * 17., 13. - seed.z * 42.);
        cloud += vec3(sin(uTime * .16 + seed.w * 30.), sin(uTime * .21 + seed.x * 40.), cos(uTime * .13 + seed.y * 30.)) * .5;
        float wait = seed.w * .52 + .10 * seed.y;
        float k = clamp((uSort - wait) / .36, 0., 1.);
        float side = smoothstep(0., .62, k);
        float drop = k * k * k;
        vec3 p = vec3(mix(cloud.x, end.x, side), mix(cloud.y, end.y, drop), mix(cloud.z, end.z, side));
        p.xz += vec2(sin(k * 9. + seed.x * 20.), cos(k * 8. + seed.y * 20.)) * .5 * sin(k * 3.1416);

        vec3 gold = vec3(1.0, .60, .17);
        vec3 told = look < .5 ? vec3(.16, .22, .22) : look < 1.5 ? vec3(.36, .39, .35) : gold;
        vec3 c = mix(gold, told, uTell);
        c = look > 2.5 ? mix(c, vec3(.50, .61, .70), uFake) : c * mix(1., look > 1.5 ? .62 : .55, uFake);
        vColor = c * mix(.8, 1.15, seed.x);
        vGlow = look > 2.5 ? uFake : 0.;
        vMip = look < 1.5 ? mix(1.6, 3.4, uTell) : 1.6;

        // Poured metal sets as drops, a little flat and no two alike.
        vec3 size = ${(GRAIN * 0.62).toFixed(4)} * (.78 + .38 * seed.w) * vec3(1. + .28 * (seed.x - .5), .84 + .22 * (seed.y - .5), 1. + .28 * (seed.z - .5));
        float a = seed.y * 6.2832 + uTime * .6 * (1. - drop) * (seed.x - .5);
        mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
        vec3 q = position; q.xz = r * q.xz; vec3 n = q / size; q *= size;
        float b = (seed.z - .5) * 1.1 + uTime * .5 * (1. - drop) * (seed.w - .5);
        mat2 s = mat2(cos(b), sin(b), -sin(b), cos(b));
        q.xy = s * q.xy; n.xy = s * n.xy;
        vN = normalize(n);
        vec4 w = modelMatrix * vec4(p + q, 1.);
        vWorld = w.xyz;
        vShade = mix(1., .40 + .60 * smoothstep(-.1, 1.1, p.y + q.y * 3.), drop);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform samplerCube uRoom;
      varying vec3 vColor; varying vec3 vWorld; varying vec3 vN; varying float vGlow; varying float vShade; varying float vMip;
      ${NOISE}${PLACE}
      void main() {
        vec3 ray = vWorld - cameraPosition; float far = length(ray); ray /= far;
        vec3 n = normalize(vN);
        vec3 back = reflect(ray, n);
        vec3 light = textureLod(uRoom, back, vMip).rgb * 1.15 + textureLod(uRoom, n, 5.).rgb * .7;
        float edge = pow(1. - max(dot(-ray, n), 0.), 4.);
        // Drops shade each other, most of all from below.
        float hide = smoothstep(-.9, .75, n.y);
        vec3 c = light * mix(vColor, vec3(1.), edge * .35) * hide * vShade;
        c += vColor * vGlow * (.07 + .16 * edge);
        c = mix(placeColor(ray), c, exp(-pow(far * .024, 2.)));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new Mesh<InstancedBufferGeometry, ShaderMaterial>(fine, material);
  mesh.frustumCulled = false;
  return { mesh, fine, plain };
}
