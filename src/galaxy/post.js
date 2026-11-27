// Pós-processamento das qualidades Alta e Ultra, como no app: brilho (bloom), cor ACES, vinheta e grão.
// A Ultra soma aberração cromática. Carregado só quando uma dessas qualidades é escolhida.
import { Vector2 } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.03 },
    uAberration: { value: 0 },
    uVignette: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uAberration;
    uniform float uVignette;
    varying vec2 vUv;
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = vUv - 0.5;
      vec3 c;
      if (uAberration > 0.0) {
        vec2 o = d * uAberration * 4.0;
        c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      } else {
        c = texture2D(tDiffuse, vUv).rgb;
      }
      c = aces(c * 1.05);
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c += (rnd(vUv * 900.0 + fract(uTime)) - 0.5) * uGrain * smoothstep(0.02, 0.4, lum);
      c *= 1.0 - dot(d, d) * 0.9 * uVignette;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export function createPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.9, 0.5, 0.2);
  composer.addPass(bloom);
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);

  return {
    setParams(p) {
      bloom.strength = p.strength;
      bloom.radius = p.radius;
      bloom.threshold = p.threshold;
      finish.uniforms.uGrain.value = p.grain;
      finish.uniforms.uAberration.value = p.aberration;
      finish.uniforms.uVignette.value = p.vignette;
    },
    setSize(w, h, ratio) {
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
    },
    render(time) {
      finish.uniforms.uTime.value = time;
      composer.render();
    },
  };
}
