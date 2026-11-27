// Galáxia do site: uma versão leve da Galáxia do Nexus, desenhada com Three.js.
// Cada parte representa algo do app: sistemas (pastas), planetas (notas), rotas de luz ([[links]]),
// luas (anexos), naves do Claude (notas sendo gravadas), cometas e o buraco negro Eclipse.
// As cores vêm das variáveis CSS geradas da paleta do app (tokens.css). Nenhuma cor é definida aqui.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ColorManagement,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import * as S from './shaders.js';

ColorManagement.enabled = false;

const TAU = Math.PI * 2;

/** Os mesmos níveis do app (Configurações → Modo da galáxia), em escala de site. */
export const PROFILES = {
  leve: { stars: 2200, dust: 5000, dpr: 1, fps: 30, ships: 1, comets: 1, moons: 2, post: null },
  original: { stars: 4500, dust: 11000, dpr: 1.5, fps: 60, ships: 2, comets: 2, moons: 3, post: null },
  alta: {
    stars: 6500, dust: 16000, dpr: 1.5, fps: 60, ships: 2, comets: 3, moons: 4,
    post: { strength: 0.55, radius: 0.4, threshold: 0.78, grain: 0.03, aberration: 0, vignette: 0.9 },
  },
  ultra: {
    stars: 11000, dust: 26000, dpr: 2, fps: 60, ships: 3, comets: 3, moons: 5,
    post: { strength: 0.7, radius: 0.5, threshold: 0.72, grain: 0.025, aberration: 0.0016, vignette: 1 },
  },
};
export const LEVELS = ['leve', 'original', 'alta', 'ultra'];
const MAX = PROFILES.ultra;

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readPalette() {
  const css = getComputedStyle(document.documentElement);
  const read = (name) => new Color(css.getPropertyValue(name).trim());
  const galaxy = [];
  for (let i = 0; css.getPropertyValue(`--galaxy-${i}`).trim(); i++) galaxy.push(read(`--galaxy-${i}`));
  return { void: read('--void'), accent: read('--accent'), text: read('--text'), galaxy };
}

function attr(geometry, name, size, count, dynamic = false) {
  const a = new BufferAttribute(new Float32Array(count * size), size);
  if (dynamic) a.setUsage(DynamicDrawUsage);
  geometry.setAttribute(name, a);
  return a;
}

function pointsMaterial(fragmentShader, shared, extra = {}) {
  return new ShaderMaterial({
    uniforms: { uScale: shared.uScale, uTime: shared.uTime, uTwinkle: { value: 0 }, uCore: { value: 1 }, uMax: { value: 4096 }, ...extra },
    vertexShader: S.pointVertex,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}

/**
 * Cria a galáxia num <canvas>. Devolve controles para a página: qualidade, foco da câmera (história da seção
 * "Galáxia"), deslocamento do enquadramento, ponteiro e pausa.
 */
export function createGalaxy(canvas, { reducedMotion = false, onLevel } = {}) {
  const pal = readPalette();
  const rand = mulberry32(20261127);
  const g = (i) => pal.galaxy[i % pal.galaxy.length];

  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(pal.void, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(46, 1, 0.1, 3000);
  const shared = { uScale: { value: 400 }, uTime: { value: 0 } };

  // ---------------------------------------------------------------- dados
  const systems = [];
  for (let i = 0; i < 8; i++) {
    const a = i * 2.39996 + 0.9;
    const r = 16 + i * 3.4 + rand() * 2.5;
    systems.push({
      pos: new Vector3(Math.cos(a) * r, (rand() - 0.5) * 5, Math.sin(a) * r),
      color: g(1 + i),
      tilt: new Quaternion().setFromEuler(new Euler((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5)),
    });
  }

  const planets = [];
  systems.forEach((sys, si) => {
    const n = 3 + Math.floor(rand() * 5);
    for (let j = 0; j < n; j++) {
      const orbit = 2.0 + j * 1.3 + rand() * 0.4;
      const big = j === 1;
      const c1 = sys.color.clone().lerp(g(Math.floor(rand() * 9)), 0.35);
      planets.push({
        sys: si,
        orbit,
        size: big ? 0.6 + rand() * 0.2 : 0.2 + rand() * 0.3,
        type: Math.floor(rand() * 4),
        angle: rand() * TAU,
        speed: 0.35 / Math.pow(orbit, 1.5),
        seed: rand() * 50,
        c1,
        c2: c1.clone().lerp(pal.text, 0.45),
        ring: big && si % 2 === 0,
        moonHost: big,
        pos: new Vector3(),
      });
    }
  });

  const planetPos = (p, t, out) => {
    const a = p.angle + t * p.speed;
    const sys = systems[p.sys];
    return out.set(Math.cos(a) * p.orbit, 0, Math.sin(a) * p.orbit).applyQuaternion(sys.tilt).add(sys.pos);
  };

  const routes = [];
  const bySys = systems.map((_, si) => planets.map((p, i) => (p.sys === si ? i : -1)).filter((i) => i >= 0));
  bySys.forEach((list) => list.slice(0, -1).forEach((a, k) => k % 2 === 0 && routes.push([a, list[k + 1]])));
  systems.forEach((_, si) => {
    for (const step of [1, 3]) {
      const other = (si + step) % systems.length;
      const a = bySys[si][Math.floor(rand() * bySys[si].length)];
      const b = bySys[other][Math.floor(rand() * bySys[other].length)];
      routes.push([a, b]);
    }
  });

  // ---------------------------------------------------------------- céu: nebulosas, estrelas, poeira
  {
    const count = 16;
    const geo = new BufferGeometry();
    const pos = attr(geo, 'position', 3, count);
    const size = attr(geo, 'aSize', 1, count);
    const col = attr(geo, 'aColor', 3, count);
    const alpha = attr(geo, 'aAlpha', 1, count);
    attr(geo, 'aPhase', 1, count);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU;
      const r = 10 + rand() * 45;
      pos.setXYZ(i, Math.cos(a) * r, (rand() - 0.5) * 8, Math.sin(a) * r);
      size.setX(i, 40 + rand() * 60);
      const c = g(1 + Math.floor(rand() * 8));
      col.setXYZ(i, c.r, c.g, c.b);
      alpha.setX(i, 0.05 + rand() * 0.05);
    }
    const nebula = new Points(geo, pointsMaterial(S.softFragment, shared));
    nebula.renderOrder = -2;
    scene.add(nebula);
  }

  const stars = (() => {
    const geo = new BufferGeometry();
    const pos = attr(geo, 'position', 3, MAX.stars);
    const size = attr(geo, 'aSize', 1, MAX.stars);
    const col = attr(geo, 'aColor', 3, MAX.stars);
    const alpha = attr(geo, 'aAlpha', 1, MAX.stars);
    const phase = attr(geo, 'aPhase', 1, MAX.stars);
    const v = new Vector3();
    for (let i = 0; i < MAX.stars; i++) {
      v.randomDirection().multiplyScalar(400 + rand() * 500);
      pos.setXYZ(i, v.x, v.y * 0.7, v.z);
      size.setX(i, 1.2 + Math.pow(rand(), 6) * 6);
      const c = pal.text.clone().lerp(g(Math.floor(rand() * 9)), rand() * 0.5);
      col.setXYZ(i, c.r, c.g, c.b);
      alpha.setX(i, 0.35 + rand() * 0.65);
      phase.setX(i, rand());
    }
    const material = pointsMaterial(S.glowFragment, shared, { uMax: { value: 6 } });
    material.uniforms.uTwinkle.value = 0.5;
    const pts = new Points(geo, material);
    pts.renderOrder = -1;
    scene.add(pts);
    return pts;
  })();

  const dust = (() => {
    const geo = new BufferGeometry();
    const pos = attr(geo, 'position', 3, MAX.dust);
    const size = attr(geo, 'aSize', 1, MAX.dust);
    const col = attr(geo, 'aColor', 3, MAX.dust);
    const alpha = attr(geo, 'aAlpha', 1, MAX.dust);
    attr(geo, 'aPhase', 1, MAX.dust);
    const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;
    for (let i = 0; i < MAX.dust; i++) {
      const t = Math.pow(rand(), 0.8);
      const r = 4 + t * 58;
      const arm = (i % 2) * Math.PI;
      const a = arm + r * 0.15 + gauss() * (0.5 - t * 0.2);
      pos.setXYZ(i, Math.cos(a) * r + gauss() * 2, gauss() * (2.2 - t * 1.4), Math.sin(a) * r + gauss() * 2);
      size.setX(i, 0.15 + rand() * 0.45);
      const c = g(0).clone().lerp(g(1), Math.min(t * 1.8, 1)).lerp(g(2), Math.max(t - 0.55, 0) * 1.6);
      col.setXYZ(i, c.r, c.g, c.b);
      alpha.setX(i, (0.25 + rand() * 0.45) * (1 - t * 0.5));
    }
    const material = pointsMaterial(S.glowFragment, shared, { uMax: { value: 14 } });
    material.uniforms.uCore.value = 0.6;
    const pts = new Points(geo, material);
    scene.add(pts);
    return pts;
  })();

  // ---------------------------------------------------------------- sóis e órbitas
  {
    const geo = new BufferGeometry();
    const pos = attr(geo, 'position', 3, systems.length);
    const size = attr(geo, 'aSize', 1, systems.length);
    const col = attr(geo, 'aColor', 3, systems.length);
    const alpha = attr(geo, 'aAlpha', 1, systems.length);
    attr(geo, 'aPhase', 1, systems.length);
    systems.forEach((s, i) => {
      pos.setXYZ(i, s.pos.x, s.pos.y, s.pos.z);
      size.setX(i, 5.5);
      col.setXYZ(i, s.color.r, s.color.g, s.color.b);
      alpha.setX(i, 1);
    });
    scene.add(new Points(geo, pointsMaterial(S.glowFragment, shared)));
  }

  const orbits = (() => {
    const seg = 72;
    const geo = new BufferGeometry();
    const count = planets.length * seg * 2;
    const pos = attr(geo, 'position', 3, count);
    const col = attr(geo, 'aColor', 3, count);
    const alpha = attr(geo, 'aAlpha', 1, count);
    const v = new Vector3();
    let k = 0;
    planets.forEach((p) => {
      const sys = systems[p.sys];
      for (let i = 0; i < seg; i++) {
        for (const j of [i, i + 1]) {
          const a = (j / seg) * TAU;
          v.set(Math.cos(a) * p.orbit, 0, Math.sin(a) * p.orbit).applyQuaternion(sys.tilt).add(sys.pos);
          pos.setXYZ(k, v.x, v.y, v.z);
          col.setXYZ(k, sys.color.r, sys.color.g, sys.color.b);
          alpha.setX(k, 0.13);
          k++;
        }
      }
    });
    const material = new ShaderMaterial({
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: S.lineVertex,
      fragmentShader: S.lineFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const lines = new LineSegments(geo, material);
    scene.add(lines);
    return lines;
  })();

  // ---------------------------------------------------------------- planetas, anéis e luas
  const planetMaterial = new ShaderMaterial({
    uniforms: { uTime: shared.uTime, uFocus: { value: -1 }, uRim: { value: pal.text.clone() } },
    vertexShader: S.planetVertex,
    fragmentShader: S.planetFragment,
  });

  function instancedSpheres(count, detail) {
    const geo = new SphereGeometry(1, detail, Math.round(detail * 0.66));
    const add = (name, size) => {
      const a = new InstancedBufferAttribute(new Float32Array(count * size), size);
      geo.setAttribute(name, a);
      return a;
    };
    const mesh = new InstancedMesh(geo, planetMaterial, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return { mesh, color: add('aColor', 3), color2: add('aColor2', 3), sun: add('aSun', 3), type: add('aType', 1), seed: add('aSeed', 1), index: add('aIndex', 1) };
  }

  const planetMesh = instancedSpheres(planets.length, 36);
  planets.forEach((p, i) => {
    const sys = systems[p.sys];
    planetMesh.color.setXYZ(i, p.c1.r, p.c1.g, p.c1.b);
    planetMesh.color2.setXYZ(i, p.c2.r, p.c2.g, p.c2.b);
    planetMesh.sun.setXYZ(i, sys.pos.x, sys.pos.y, sys.pos.z);
    planetMesh.type.setX(i, p.type);
    planetMesh.seed.setX(i, p.seed);
    planetMesh.index.setX(i, i);
  });
  scene.add(planetMesh.mesh);

  const ringed = planets.filter((p) => p.ring);
  const rings = (() => {
    const geo = new RingGeometry(1.4, 2.3, 96, 1);
    const color = new InstancedBufferAttribute(new Float32Array(ringed.length * 3), 3);
    geo.setAttribute('aColor', color);
    ringed.forEach((p, i) => color.setXYZ(i, p.c2.r, p.c2.g, p.c2.b));
    const material = new ShaderMaterial({
      vertexShader: S.ringVertex,
      fragmentShader: S.ringFragmentPlanet,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    const mesh = new InstancedMesh(geo, material, ringed.length);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  })();

  const hosts = planets.filter((p) => p.moonHost);
  const moonMesh = instancedSpheres(hosts.length * MAX.moons, 16);
  hosts.forEach((p, h) => {
    const sys = systems[p.sys];
    for (let k = 0; k < MAX.moons; k++) {
      const i = h * MAX.moons + k;
      const c = g(2 + ((h + k) % 7)).clone().lerp(pal.text, 0.5);
      moonMesh.color.setXYZ(i, c.r * 0.7, c.g * 0.7, c.b * 0.7);
      moonMesh.color2.setXYZ(i, c.r, c.g, c.b);
      moonMesh.sun.setXYZ(i, sys.pos.x, sys.pos.y, sys.pos.z);
      moonMesh.type.setX(i, 0);
      moonMesh.seed.setX(i, rand() * 50);
      moonMesh.index.setX(i, -10);
    }
  });
  scene.add(moonMesh.mesh);

  // ---------------------------------------------------------------- rotas de luz
  const ROUTE_SEG = 20;
  const routeLines = (() => {
    const geo = new BufferGeometry();
    const count = routes.length * ROUTE_SEG * 2;
    const pos = attr(geo, 'position', 3, count, true);
    const col = attr(geo, 'aColor', 3, count);
    const t = attr(geo, 'aT', 1, count);
    const phase = attr(geo, 'aPhase', 1, count);
    let k = 0;
    routes.forEach(([a, b]) => {
      const c = systems[planets[a].sys].color.clone().lerp(systems[planets[b].sys].color, 0.5);
      const ph = rand();
      for (let i = 0; i < ROUTE_SEG; i++) {
        for (const j of [i, i + 1]) {
          col.setXYZ(k, c.r, c.g, c.b);
          t.setX(k, j / ROUTE_SEG);
          phase.setX(k, ph);
          k++;
        }
      }
    });
    const material = new ShaderMaterial({
      uniforms: { uTime: shared.uTime, uIntensity: { value: 1 } },
      vertexShader: S.routeVertex,
      fragmentShader: S.routeFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const lines = new LineSegments(geo, material);
    lines.frustumCulled = false;
    scene.add(lines);
    return { lines, pos, material };
  })();

  // ---------------------------------------------------------------- Eclipse: o buraco negro no centro
  const R = 2.1;
  const eclipse = (() => {
    const shadow = new Mesh(new SphereGeometry(R, 48, 32), new MeshBasicMaterial({ color: pal.void }));
    shadow.renderOrder = 1;
    scene.add(shadow);

    const diskMaterial = new ShaderMaterial({
      uniforms: { uTime: shared.uTime, uR: { value: R }, uHot: { value: g(0) }, uMid: { value: g(4) }, uCool: { value: g(6) } },
      vertexShader: S.diskVertex,
      fragmentShader: S.diskFragment,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    const disk = new Mesh(new RingGeometry(R * 1.25, R * 4.4, 192, 4), diskMaterial);
    disk.rotation.set(-Math.PI / 2 + 0.22, 0, 0.12);
    disk.renderOrder = 2;
    scene.add(disk);

    const lensMaterial = new ShaderMaterial({
      uniforms: { uR: { value: R }, uTilt: { value: 0.5 }, uHot: { value: g(0) }, uMid: { value: g(4) } },
      vertexShader: S.lensVertex,
      fragmentShader: S.lensFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const lens = new Mesh(new PlaneGeometry(R * 6, R * 6), lensMaterial);
    lens.renderOrder = 3;
    scene.add(lens);
    return { disk, lens, lensMaterial, normal: new Vector3(0, 0, 1).applyEuler(disk.rotation) };
  })();

  // ---------------------------------------------------------------- naves do Claude e cometas
  const TRAIL = 44;
  function trails(count, length) {
    const geo = new BufferGeometry();
    const n = count * (length - 1) * 2;
    const pos = attr(geo, 'position', 3, n, true);
    const col = attr(geo, 'aColor', 3, n, true);
    const alpha = attr(geo, 'aAlpha', 1, n, true);
    const material = new ShaderMaterial({
      uniforms: { uOpacity: { value: 1 } },
      vertexShader: S.lineVertex,
      fragmentShader: S.lineFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const lines = new LineSegments(geo, material);
    lines.frustumCulled = false;
    scene.add(lines);
    return { pos, col, alpha, length };
  }

  function writeTrail(tr, slot, history, color, strength) {
    const base = slot * (tr.length - 1) * 2;
    for (let i = 0; i < tr.length - 1; i++) {
      const a = history[Math.min(i, history.length - 1)];
      const b = history[Math.min(i + 1, history.length - 1)];
      const fa = Math.pow(1 - i / (tr.length - 1), 1.6) * strength;
      const fb = Math.pow(1 - (i + 1) / (tr.length - 1), 1.6) * strength;
      const k = base + i * 2;
      tr.pos.setXYZ(k, a.x, a.y, a.z);
      tr.pos.setXYZ(k + 1, b.x, b.y, b.z);
      tr.col.setXYZ(k, color.r, color.g, color.b);
      tr.col.setXYZ(k + 1, color.r, color.g, color.b);
      tr.alpha.setX(k, fa);
      tr.alpha.setX(k + 1, fb);
    }
  }

  const movers = (() => {
    const n = MAX.ships + MAX.comets;
    const geo = new BufferGeometry();
    const pos = attr(geo, 'position', 3, n * 2, true); // cabeças + pulsos
    const size = attr(geo, 'aSize', 1, n * 2, true);
    const col = attr(geo, 'aColor', 3, n * 2, true);
    const alpha = attr(geo, 'aAlpha', 1, n * 2, true);
    attr(geo, 'aPhase', 1, n * 2);
    const heads = new Points(geo, pointsMaterial(S.glowFragment, shared));
    heads.frustumCulled = false;
    heads.geometry.setDrawRange(0, n);
    scene.add(heads);
    const pulseGeo = new BufferGeometry();
    for (const name of ['position', 'aSize', 'aColor', 'aAlpha', 'aPhase']) pulseGeo.setAttribute(name, geo.getAttribute(name));
    pulseGeo.setDrawRange(n, n);
    const pulses = new Points(pulseGeo, pointsMaterial(S.ringFragment, shared));
    pulses.frustumCulled = false;
    scene.add(pulses);

    const beamGeo = new BufferGeometry();
    const beamPos = attr(beamGeo, 'position', 3, MAX.ships * 2, true);
    const beamCol = attr(beamGeo, 'aColor', 3, MAX.ships * 2);
    const beamAlpha = attr(beamGeo, 'aAlpha', 1, MAX.ships * 2, true);
    for (let i = 0; i < MAX.ships * 2; i++) beamCol.setXYZ(i, pal.accent.r, pal.accent.g, pal.accent.b);
    const beams = new LineSegments(
      beamGeo,
      new ShaderMaterial({
        uniforms: { uOpacity: { value: 1 } },
        vertexShader: S.lineVertex,
        fragmentShader: S.lineFragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    beams.frustumCulled = false;
    scene.add(beams);
    return { n, pos, size, col, alpha, beamPos, beamAlpha, geo, beamGeo };
  })();

  const trailLines = trails(MAX.ships + MAX.comets, TRAIL);
  const tmp = new Vector3();
  const tmp2 = new Vector3();

  const ships = Array.from({ length: MAX.ships }, (_, i) => ({
    pos: new Vector3(Math.cos(i * 2) * 8, 3, Math.sin(i * 2) * 8),
    from: new Vector3(),
    ctrl: new Vector3(),
    target: 0,
    t: 0,
    dur: 1,
    phase: 'idle',
    timer: 0.4 + i * 1.3,
    pulse: 99,
    pulseAt: new Vector3(),
    pulseSize: 1,
    history: [],
  }));

  function launch(ship, time) {
    let next = ship.target;
    while (next === ship.target) next = Math.floor(rand() * planets.length);
    ship.target = next;
    ship.from.copy(ship.pos);
    planetPos(planets[next], time, tmp);
    const dist = ship.from.distanceTo(tmp);
    ship.ctrl.copy(ship.from).lerp(tmp, 0.5);
    ship.ctrl.y += dist * 0.3;
    ship.dur = Math.min(Math.max(dist / 10, 2.4), 6);
    ship.t = 0;
    ship.phase = 'travel';
  }

  const dock = (ship, time, out) => {
    const p = planets[ship.target];
    planetPos(p, time, out);
    return out.add(tmp2.set(0, p.size * 2.4 + 0.5, 0));
  };

  const comets = Array.from({ length: MAX.comets }, (_, i) => ({
    a: 26 + i * 9 + rand() * 6,
    b: 18 + rand() * 10,
    h: 3 + rand() * 4,
    phase: rand() * TAU,
    speed: 0.05 + rand() * 0.03,
    q: new Quaternion().setFromEuler(new Euler((rand() - 0.5) * 0.6, rand() * TAU, (rand() - 0.5) * 0.4)),
    pos: new Vector3(),
    history: [],
  }));

  // ---------------------------------------------------------------- estado
  const state = {
    level: 'original',
    mode: 'auto',
    profile: PROFILES.original,
    time: 12,
    active: false,
    focus: 'overview',
    frame: 0,
    frameTarget: 0,
    frameY: 0,
    frameYTarget: 0,
    pointer: { x: 0, y: 0, sx: 0, sy: 0 },
    camPos: new Vector3(0, 30, 70),
    camLook: new Vector3(),
    routeBoost: 1,
    post: null,
    postLoading: null,
  };

  const focusPlanet = planets.indexOf(ringed[1] ?? ringed[0]);
  const moonPlanet = planets.indexOf(hosts[3] ?? hosts[0]);
  const focusSystem = systems[5];
  const routeA = systems[0].pos;
  const routeB = systems[3].pos;

  function cameraTarget(time, outPos, outLook) {
    switch (state.focus) {
      case 'systems': {
        outLook.copy(focusSystem.pos);
        const out = tmp.copy(focusSystem.pos).setY(0).normalize();
        outPos.copy(focusSystem.pos).addScaledVector(out, 11).add(tmp2.set(0, 7, 0));
        break;
      }
      case 'planets': {
        planetPos(planets[focusPlanet], time, outLook);
        const s = planets[focusPlanet].size;
        outPos.copy(outLook).add(tmp.set(4.2 * s + 1.8, 1.4 * s + 0.6, 4.8 * s + 2));
        break;
      }
      case 'routes': {
        outLook.copy(routeA).lerp(routeB, 0.5);
        outPos.copy(outLook).add(tmp.set(6, 30, 22));
        break;
      }
      case 'moons': {
        planetPos(planets[moonPlanet], time, outLook);
        outPos.copy(outLook).add(tmp.set(3.4, 1.8, 4.2));
        break;
      }
      case 'ships': {
        const ship = ships[0];
        dock(ship, time, outLook).lerp(ship.pos, 0.5);
        outPos.copy(outLook).add(tmp.set(7, 4, 8));
        break;
      }
      case 'eclipse': {
        const a = 0.6 + time * 0.03;
        outLook.set(0, 0, 0);
        outPos.set(Math.sin(a) * 14, 3.4, Math.cos(a) * 14);
        break;
      }
      default: {
        const a = 0.4 + time * 0.018;
        outLook.set(0, -2, 0);
        outPos.set(Math.sin(a) * 66, 26, Math.cos(a) * 66);
      }
    }
  }

  // ---------------------------------------------------------------- quadro
  const m4 = new Matrix4();
  const q = new Quaternion();
  const scl = new Vector3();
  const wantPos = new Vector3();
  const wantLook = new Vector3();
  const ringTilt = new Quaternion().setFromEuler(new Euler(Math.PI / 2 - 0.45, 0, 0.3));

  function update(dt, snap) {
    const time = state.time;
    shared.uTime.value = time;
    const p = state.profile;

    planets.forEach((pl, i) => {
      planetPos(pl, time, pl.pos);
      m4.compose(pl.pos, q.identity(), scl.setScalar(pl.size));
      planetMesh.mesh.setMatrixAt(i, m4);
    });
    planetMesh.mesh.instanceMatrix.needsUpdate = true;

    ringed.forEach((pl, i) => {
      m4.compose(pl.pos, ringTilt, scl.setScalar(pl.size));
      rings.setMatrixAt(i, m4);
    });
    rings.instanceMatrix.needsUpdate = true;

    let mi = 0;
    hosts.forEach((pl, h) => {
      for (let k = 0; k < p.moons; k++) {
        const a = time * (0.6 - k * 0.07) + k * 2.1 + h;
        const r = pl.size * 2.3 + k * 0.42;
        tmp.set(Math.cos(a) * r, Math.sin(a * 0.7 + k) * 0.25 * r, Math.sin(a) * r).add(pl.pos);
        m4.compose(tmp, q.identity(), scl.setScalar(0.13 + ((k * 37) % 5) * 0.02));
        moonMesh.mesh.setMatrixAt(mi++, m4);
      }
    });
    moonMesh.mesh.count = mi;
    moonMesh.mesh.instanceMatrix.needsUpdate = true;

    // Rotas: arcos que acompanham os planetas
    let k = 0;
    const rp = routeLines.pos;
    routes.forEach(([a, b]) => {
      const A = planets[a].pos;
      const B = planets[b].pos;
      const lift = A.distanceTo(B) * 0.18;
      for (let i = 0; i < ROUTE_SEG; i++) {
        for (const j of [i, i + 1]) {
          const t = j / ROUTE_SEG;
          rp.setXYZ(k++, A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t + Math.sin(t * Math.PI) * lift, A.z + (B.z - A.z) * t);
        }
      }
    });
    rp.needsUpdate = true;
    const boost = state.focus === 'routes' ? 2.6 : 1;
    state.routeBoost += (boost - state.routeBoost) * (snap ? 1 : 1 - Math.exp(-dt * 3));
    routeLines.material.uniforms.uIntensity.value = state.routeBoost;

    // Naves do Claude: voam até uma nota, lançam o feixe enquanto gravam e soltam um pulso ao terminar
    const M = movers;
    ships.forEach((ship, i) => {
      const on = i < p.ships;
      if (on && dt > 0) {
        if (ship.phase === 'travel') {
          ship.t = Math.min(ship.t + dt / ship.dur, 1);
          const e = ship.t < 0.5 ? 4 * ship.t ** 3 : 1 - (-2 * ship.t + 2) ** 3 / 2;
          dock(ship, time, tmp);
          const u = 1 - e;
          ship.pos.set(
            u * u * ship.from.x + 2 * u * e * ship.ctrl.x + e * e * tmp.x,
            u * u * ship.from.y + 2 * u * e * ship.ctrl.y + e * e * tmp.y,
            u * u * ship.from.z + 2 * u * e * ship.ctrl.z + e * e * tmp.z,
          );
          if (ship.t >= 1) {
            ship.phase = 'work';
            ship.timer = 1.8;
          }
        } else if (ship.phase === 'work') {
          dock(ship, time, ship.pos);
          ship.timer -= dt;
          if (ship.timer <= 0) {
            ship.phase = 'idle';
            ship.timer = 0.7;
            ship.pulse = 0;
            ship.pulseSize = planets[ship.target].size;
          }
        } else {
          dock(ship, time, ship.pos);
          ship.timer -= dt;
          if (ship.timer <= 0) launch(ship, time);
        }
        ship.pulse += dt;
        const last = ship.history[0];
        if (!last || last.distanceToSquared(ship.pos) > 0.04) {
          ship.history.unshift(ship.pos.clone());
          if (ship.history.length > TRAIL) ship.history.pop();
        }
      }
      M.pos.setXYZ(i, ship.pos.x, ship.pos.y, ship.pos.z);
      M.size.setX(i, on ? 1.1 : 0);
      M.col.setXYZ(i, pal.accent.r, pal.accent.g, pal.accent.b);
      M.alpha.setX(i, on ? 1 : 0);
      const pulseOn = on && ship.pulse < 1.4;
      const pp = planets[ship.target].pos;
      M.pos.setXYZ(M.n + i, pp.x, pp.y, pp.z);
      M.size.setX(M.n + i, pulseOn ? ship.pulseSize * (2 + ship.pulse * 4.5) : 0);
      M.col.setXYZ(M.n + i, pal.accent.r, pal.accent.g, pal.accent.b);
      M.alpha.setX(M.n + i, pulseOn ? Math.pow(1 - ship.pulse / 1.4, 2) : 0);
      M.beamPos.setXYZ(i * 2, ship.pos.x, ship.pos.y, ship.pos.z);
      M.beamPos.setXYZ(i * 2 + 1, pp.x, pp.y, pp.z);
      const beam = on && ship.phase === 'work' ? 0.55 + 0.35 * Math.sin(time * 38 + i) : 0;
      M.beamAlpha.setX(i * 2, beam);
      M.beamAlpha.setX(i * 2 + 1, beam * 0.5);
      writeTrail(trailLines, i, ship.history.length ? ship.history : [ship.pos], pal.accent, on ? 0.8 : 0);
    });

    comets.forEach((c, j) => {
      const on = j < p.comets;
      const i = MAX.ships + j;
      const a = c.phase + time * c.speed;
      c.pos.set(Math.cos(a) * c.a, Math.sin(a * 2) * c.h, Math.sin(a) * c.b).applyQuaternion(c.q);
      if (dt > 0) {
        const last = c.history[0];
        if (!last || last.distanceToSquared(c.pos) > 0.09) {
          c.history.unshift(c.pos.clone());
          if (c.history.length > TRAIL) c.history.pop();
        }
      }
      const near = 1 + 1.5 * Math.exp(-c.pos.length() / 12);
      M.pos.setXYZ(i, c.pos.x, c.pos.y, c.pos.z);
      M.size.setX(i, on ? 0.9 * near : 0);
      M.col.setXYZ(i, pal.text.r, pal.text.g, pal.text.b);
      M.alpha.setX(i, on ? 1 : 0);
      M.size.setX(M.n + i, 0);
      writeTrail(trailLines, i, c.history.length ? c.history : [c.pos], g(2), on ? 0.6 * near : 0);
    });
    for (const a of [M.pos, M.size, M.col, M.alpha, M.beamPos, M.beamAlpha, trailLines.pos, trailLines.col, trailLines.alpha]) a.needsUpdate = true;

    dust.rotation.y = time * 0.006;

    // Câmera: sempre parte de onde está (interrompível) e chega sem tranco
    cameraTarget(time, wantPos, wantLook);
    // Tela em retrato: o campo de visão horizontal encolhe, então a câmera recua.
    if (camera.aspect < 1) wantPos.sub(wantLook).multiplyScalar(1 + (1 - camera.aspect) * 0.9).add(wantLook);
    const s = state.pointer;
    s.sx += (s.x - s.sx) * (snap ? 1 : 1 - Math.exp(-dt * 2));
    s.sy += (s.y - s.sy) * (snap ? 1 : 1 - Math.exp(-dt * 2));
    const k2 = snap ? 1 : 1 - Math.exp(-dt * 1.6);
    state.camPos.lerp(wantPos, k2);
    state.camLook.lerp(wantLook, k2);
    camera.position.copy(state.camPos);
    camera.lookAt(state.camLook);
    const dist = state.camPos.distanceTo(state.camLook);
    camera.translateX(s.sx * dist * 0.035);
    camera.translateY(-s.sy * dist * 0.02);
    camera.lookAt(state.camLook);

    const kf = snap ? 1 : 1 - Math.exp(-dt * 3);
    state.frame += (state.frameTarget - state.frame) * kf;
    state.frameY += (state.frameYTarget - state.frameY) * kf;
    applyFrame();

    eclipse.lens.quaternion.copy(camera.quaternion);
    const view = tmp.copy(camera.position).normalize();
    eclipse.lensMaterial.uniforms.uTilt.value = 1 - Math.abs(view.dot(eclipse.normal));
  }

  // ---------------------------------------------------------------- tamanho e qualidade
  let width = 1;
  let height = 1;
  function applyFrame() {
    if (Math.abs(state.frame) < 0.001 && Math.abs(state.frameY) < 0.001) camera.clearViewOffset();
    else camera.setViewOffset(width, height, -state.frame * width, state.frameY * height, width, height);
  }

  function resize() {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.profile.dpr));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    applyFrame();
    shared.uScale.value = (height * renderer.getPixelRatio() * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
    state.post?.setSize(width, height, renderer.getPixelRatio());
    requestRender();
  }

  async function applyLevel(level) {
    state.level = level;
    const p = (state.profile = PROFILES[level]);
    stars.geometry.setDrawRange(0, p.stars);
    dust.geometry.setDrawRange(0, p.dust);
    resize();
    if (p.post) {
      if (!state.post) {
        state.postLoading ??= import('./post.js').then((m) => m.createPost(renderer, scene, camera));
        const post = await state.postLoading;
        if (state.profile !== p) return;
        state.post = post;
        resize();
      }
      state.post.setParams(p.post);
    }
    onLevel?.(state.mode, level);
    requestRender();
  }

  /** Automático: começa alto e desce um nível quando o computador não acompanha (abaixo de ~24 qps por 3 s). */
  const monitor = { time: 0, frames: 0, slow: 0 };
  function measure(dtRaw) {
    // Volta de pausa (aba escondida, rolagem fora da galáxia) não conta como lentidão.
    if (state.mode !== 'auto' || dtRaw > 0.25) return;
    monitor.time += dtRaw;
    monitor.frames++;
    if (monitor.time < 1) return;
    const fps = monitor.frames / monitor.time;
    monitor.time = 0;
    monitor.frames = 0;
    const floor = Math.min(state.profile.fps, 60) * 0.42;
    monitor.slow = fps < floor ? monitor.slow + 1 : 0;
    const i = LEVELS.indexOf(state.level);
    if (monitor.slow >= 3 && i > 0) {
      monitor.slow = 0;
      applyLevel(LEVELS[i - 1]);
    }
  }

  function startLevel() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const memory = navigator.deviceMemory ?? 8;
    const cores = navigator.hardwareConcurrency ?? 4;
    if (coarse || memory < 4 || cores < 4) return 'leve';
    if (memory >= 8 && cores >= 8) return 'alta';
    return 'original';
  }

  // ---------------------------------------------------------------- laço
  let raf = 0;
  let last = 0;
  let pending = false;

  function render() {
    if (state.post && state.profile.post) state.post.render(state.time);
    else renderer.render(scene, camera);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dtRaw = last ? (now - last) / 1000 : 0;
    if (last && dtRaw < 1 / state.profile.fps - 0.004) return;
    last = now;
    const dt = Math.min(dtRaw, 0.1);
    state.time += dt;
    update(dt, false);
    render();
    measure(dtRaw);
  }

  /** Movimento reduzido: nada se mexe sozinho. Desenha um quadro só quando algo muda. */
  function requestRender() {
    if (!reducedMotion || pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      update(0, true);
      render();
    });
  }

  function setActive(on) {
    if (on === state.active) return;
    state.active = on;
    if (reducedMotion) return on && requestRender();
    cancelAnimationFrame(raf);
    last = 0;
    monitor.time = 0;
    monitor.frames = 0;
    if (on) raf = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);

  launch(ships[0], state.time);
  update(0, true);
  const initial = startLevel();
  applyLevel(initial);

  return {
    /** 'auto' ou um dos LEVELS. */
    setQuality(mode) {
      state.mode = mode;
      monitor.slow = 0;
      applyLevel(mode === 'auto' ? startLevel() : mode);
    },
    get mode() {
      return state.mode;
    },
    get level() {
      return state.level;
    },
    /** overview | systems | planets | routes | moons | ships | eclipse */
    focus(name) {
      state.focus = name;
      requestRender();
    },
    /** Desloca o centro da imagem (fração da largura e da altura), para dar espaço ao texto. */
    setFrame(fraction, fractionY = 0) {
      state.frameTarget = fraction;
      state.frameYTarget = fractionY;
      if (reducedMotion) {
        state.frame = fraction;
        state.frameY = fractionY;
      }
      requestRender();
    },
    pointer(x, y) {
      if (reducedMotion || !Number.isFinite(x) || !Number.isFinite(y)) return;
      state.pointer.x = x;
      state.pointer.y = y;
    },
    setActive,
    /** Para a captura da imagem de reserva: um quadro fixo, sem depender do relógio. */
    async still(level = 'alta', time = 14) {
      state.mode = level;
      await applyLevel(level);
      state.time = time;
      for (let i = 0; i < 30; i++) update(1 / 30, true);
      render();
    },
  };
}
