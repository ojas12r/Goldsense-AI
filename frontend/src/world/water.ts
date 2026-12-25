import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, type IUniform } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { NOISE, PLACE, WAVES } from './glsl.ts';

export type Shared = {
  uTime: IUniform<number>;
  uAbove: IUniform<number>;
  uDepth: IUniform<number>;
};

/** The surface from above: a black mirror. uRing is where the bangle cuts it and how hard. */
export function surface(shared: Shared, size: number) {
  const ring: IUniform<Vector2> = { value: new Vector2(0, 0) };
  const mirror = new Reflector(new PlaneGeometry(160, 160), {
    textureWidth: size,
    textureHeight: size,
    clipBias: 0.002,
    multisample: 0,
    color: new Color('#ffffff'),
    shader: {
      name: 'Surface',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
      },
      vertexShader: `
        uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
        void main() {
          vUv = textureMatrix * vec4(position, 1.);
          vWorld = (modelMatrix * vec4(position, 1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec3 color; uniform float uTime; uniform vec2 uRing;
        varying vec4 vUv; varying vec3 vWorld;
        ${NOISE}${WAVES}${PLACE}
        vec2 rings(vec2 p, float at) {
          vec2 q = p - vec2(at, 0.); float r = length(q) + 1e-4;
          float w = cos(r * 21. - uTime * 5.) * exp(-r * 1.15) * smoothstep(0., .25, r);
          return q / r * w * uRing.y;
        }
        void main() {
          vec3 ray = vWorld - cameraPosition; float far = length(ray); ray /= far;
          vec2 s = slope(vWorld.xz * 1.15, uTime) * .11;
          s += rings(vWorld.xz, uRing.x) + rings(vWorld.xz, -uRing.x);
          s *= mix(1., .22, smoothstep(2., 26., far));
          vec3 n = normalize(vec3(-s.x, 1., -s.y));
          vec2 uv = vUv.xy / vUv.w + s * vec2(.30, .55) / (1. + far * .05);
          vec3 image = texture2D(tDiffuse, uv).rgb;
          float facing = max(dot(-ray, n), 0.);
          float fresnel = .03 + .97 * pow(1. - facing, 4.2);
          vec3 deep = vec3(.0025, .0085, .0095);
          vec3 c = mix(deep, image, clamp(fresnel * 1.12, 0., 1.)) * color;
          vec3 h = normalize(-ray + normalize(vec3(.55, .5, -.75)));
          c += vec3(1., .97, .9) * pow(max(dot(n, h), 0.), 420.) * 2.4;
          c = mix(c, placeColor(vec3(ray.x, 0., ray.z)), 1. - exp(-pow(far * .030, 2.1)));
          gl_FragColor = vec4(c, 1.);
        }`,
    },
  });
  mirror.rotation.x = -Math.PI / 2;
  const m = mirror.material as ShaderMaterial;
  Object.assign(m.uniforms, shared, { uRing: ring });
  return { mirror, ring };
}

/** The surface from below. Past a steep angle water lets no light in, so the sky is a round window. */
export function ceiling(shared: Shared) {
  const material = new ShaderMaterial({
    uniforms: { ...shared },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vWorld;
      ${NOISE}${WAVES}${PLACE}
      void main() {
        vec3 ray = vWorld - cameraPosition; float far = length(ray); ray /= far;
        vec2 s = slope(vWorld.xz * 1.5, uTime * 1.5);
        vec3 n = normalize(vec3(s.x * .42, 1., s.y * .42));
        float up = dot(ray, n);
        float window = smoothstep(.60, .80, up);
        vec3 c = mix(vec3(.006, .040, .044), vec3(.80, 1.02, .96) * 1.5, window);
        c += vec3(.10, .34, .32) * pow(smoothstep(.30, .66, up), 3.) * (1. - window);
        c += vec3(.5, .8, .74) * pow(max(noise(vWorld.xz * 2.6 + s * 2.), 0.), 9.) * smoothstep(.2, .7, up);
        c = mix(c, placeColor(ray), 1. - exp(-far * .085));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(160, 160), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = -0.002;
  mesh.renderOrder = -5; // everything see-through is in front of it
  return mesh;
}
