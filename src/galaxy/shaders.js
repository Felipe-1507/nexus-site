// Shaders da galáxia. Tudo é calculado na placa de vídeo, sem texturas.

const noise = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

/** Pontos com tamanho em unidades do mundo: estrelas, poeira, sóis, nebulosas, naves e pulsos. */
export const pointVertex = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aPhase;
  uniform float uScale;
  uniform float uTime;
  uniform float uTwinkle;
  uniform float uMax;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uScale / -mv.z, 1.0, uMax);
    float tw = 1.0 - uTwinkle + uTwinkle * (0.55 + 0.45 * sin(uTime * (0.6 + aPhase) + aPhase * 40.0));
    vColor = aColor;
    vAlpha = aAlpha * tw * clamp(gl_PointSize * 0.7, 0.0, 1.0);
  }
`;

/** Estrela ou partícula: núcleo e halo. */
export const glowFragment = /* glsl */ `
  uniform float uCore;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = smoothstep(0.28, 0.0, d) * uCore;
    float halo = exp(-d * d * 5.0) * 0.6;
    gl_FragColor = vec4(vColor * (core + halo), (core + halo) * vAlpha);
  }
`;

/** Nuvem macia (nebulosa). */
export const softFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = exp(-d * d * 3.5) * (1.0 - d);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`;

/** Anel que se expande: o pulso quando o Claude termina de gravar uma nota. */
export const ringFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float ring = exp(-pow((d - 0.82) / 0.07, 2.0));
    gl_FragColor = vec4(vColor, ring * vAlpha);
  }
`;

/** Linhas com cor e opacidade por vértice (órbitas, feixes, rastros). */
export const lineVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const lineFragment = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() { gl_FragColor = vec4(vColor, vAlpha * uOpacity); }
`;

/** Rotas de luz: arco com pulsos de luz correndo no sentido do link. */
export const routeVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aT;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vT;
  varying float vPhase;
  void main() {
    vColor = aColor; vT = aT; vPhase = aPhase;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const routeFragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vColor;
  varying float vT;
  varying float vPhase;
  void main() {
    float f = fract(vT * 1.5 - uTime * 0.22 + vPhase);
    float flow = smoothstep(0.82, 0.98, f) * smoothstep(1.0, 0.98, f);
    float ends = smoothstep(0.0, 0.08, vT) * smoothstep(1.0, 0.92, vT);
    float a = (0.09 + 0.75 * flow) * ends * uIntensity;
    gl_FragColor = vec4(mix(vColor, vec3(1.0), flow * 0.4), a);
  }
`;

/** Planetas e luas: superfície por ruído, terminador suave, luz do sol do sistema e atmosfera na borda. */
export const planetVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute vec3 aColor2;
  attribute vec3 aSun;
  attribute float aType;
  attribute float aSeed;
  attribute float aIndex;
  uniform float uTime;
  uniform float uFocus;
  varying vec3 vColor;
  varying vec3 vColor2;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vObj;
  varying vec3 vSun;
  varying float vType;
  varying float vSeed;
  varying float vFocus;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 world = m * vec4(position, 1.0);
    float spin = uTime * (0.05 + fract(aSeed) * 0.08);
    float c = cos(spin), s = sin(spin);
    vObj = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z);
    vNormal = normalize(mat3(m) * normal);
    vWorld = world.xyz;
    vSun = aSun;
    vColor = aColor; vColor2 = aColor2; vType = aType; vSeed = aSeed;
    vFocus = 1.0 - step(0.5, abs(aIndex - uFocus));
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const planetFragment = /* glsl */ `
  ${noise}
  uniform vec3 uRim;
  varying vec3 vColor;
  varying vec3 vColor2;
  varying vec3 vNormal;
  varying vec3 vWorld;
  varying vec3 vObj;
  varying vec3 vSun;
  varying float vType;
  varying float vSeed;
  varying float vFocus;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(cameraPosition - vWorld);
    vec3 l = normalize(vSun - vWorld);
    vec3 p = vObj * 2.2 + vSeed;
    float surface;
    if (vType < 0.5) {            // rochoso
      surface = fbm(p * 1.6);
    } else if (vType < 1.5) {     // gasoso: faixas
      surface = 0.5 + 0.5 * sin(vObj.y * 14.0 + fbm(p) * 4.0);
    } else if (vType < 2.5) {     // oceano com nuvens
      surface = smoothstep(0.45, 0.6, fbm(p * 1.3)) * 0.8;
    } else {                      // metálico: muito código na nota
      surface = step(0.5, fract(vObj.y * 6.0)) * 0.25 + fbm(p * 3.0) * 0.4;
    }
    vec3 albedo = mix(vColor, vColor2, surface);
    float diff = smoothstep(-0.2, 0.7, dot(n, l));
    float spec = vType > 2.5 ? pow(max(dot(reflect(-l, n), v), 0.0), 24.0) * 0.8 : 0.0;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 col = albedo * (0.05 + diff * 1.05) + spec + mix(vColor2, uRim, 0.3) * rim * (0.25 + diff * 0.6);
    col += vFocus * rim * uRim * 0.9;
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Anéis finos e translúcidos, com uma divisão escura. */
export const ringVertex = /* glsl */ `
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vR;
  void main() {
    vColor = aColor;
    vR = length(position.xy);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

export const ringFragmentPlanet = /* glsl */ `
  varying vec3 vColor;
  varying float vR;
  void main() {
    float bands = 0.45 + 0.35 * sin(vR * 40.0) * sin(vR * 13.0);
    float edge = smoothstep(1.4, 1.5, vR) * smoothstep(2.3, 2.15, vR);
    float gap = 1.0 - 0.9 * exp(-pow((vR - 1.85) / 0.035, 2.0));
    gl_FragColor = vec4(vColor, bands * edge * gap * 0.55);
  }
`;

/** Disco de acreção do Eclipse: perfil, rotação diferencial, faixas e Doppler (o lado que vem é mais claro). */
export const diskVertex = /* glsl */ `
  varying vec2 vLocal;
  varying vec3 vWorld;
  varying vec3 vTangent;
  void main() {
    vLocal = position.xy;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vTangent = normalize(mat3(modelMatrix) * vec3(-position.y, position.x, 0.0));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const diskFragment = /* glsl */ `
  ${noise}
  uniform float uTime;
  uniform float uR;
  uniform vec3 uHot;
  uniform vec3 uMid;
  uniform vec3 uCool;
  varying vec2 vLocal;
  varying vec3 vWorld;
  varying vec3 vTangent;
  void main() {
    float r = length(vLocal) / uR;
    float ang = atan(vLocal.y, vLocal.x);
    float profile = smoothstep(1.3, 1.55, r) * exp(-pow((r - 1.9) / 1.05, 2.0));
    float swirl = ang + uTime * 0.9 / (r * r);
    float bands = 0.55 + 0.45 * fbm(vec3(r * 5.0, cos(swirl) * 2.5, sin(swirl) * 2.5));
    float doppler = 1.0 + 0.75 * dot(vTangent, normalize(cameraPosition - vWorld));
    vec3 col = mix(uHot, mix(uMid, uCool, smoothstep(1.9, 3.4, r)), smoothstep(1.4, 2.2, r));
    float a = profile * bands * doppler;
    gl_FragColor = vec4(col * (0.6 + doppler * 0.6), a);
  }
`;

/** Imagem da lente ao redor da sombra: anel de fótons e o disco de trás, dobrado por cima e por baixo. */
export const lensVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const lensFragment = /* glsl */ `
  uniform float uR;
  uniform float uTilt;
  uniform vec3 uHot;
  uniform vec3 uMid;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv / uR;
    float d = length(p);
    if (d < 1.0) discard;
    float photon = exp(-pow((d - 1.03) / 0.014, 2.0)) * 0.75;
    float up = smoothstep(-0.3, 0.7, p.y / d);
    float down = smoothstep(-0.2, 0.8, -p.y / d);
    float back = exp(-pow((d - 1.32) / (0.16 + 0.12 * uTilt), 2.0)) * up * (0.45 + 0.4 * uTilt);
    float under = exp(-pow((d - 1.12) / 0.06, 2.0)) * down * 0.35;
    vec3 col = uHot * photon + mix(uHot, uMid, 0.5) * (back + under);
    gl_FragColor = vec4(col, clamp(photon + back + under, 0.0, 1.0));
  }
`;
