// Comportamento da página. Sem bibliotecas: a galáxia (Three.js) só é carregada depois que a página abriu.

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const desktop = matchMedia('(min-width: 861px)');
const params = new URLSearchParams(location.search);

let galaxy = null;
const pending = { mode: 'auto', focus: 'overview', frame: 0, frameY: 0, active: true };

// ------------------------------------------------------------------ cabeçalho
const header = document.querySelector('[data-header]');
const hero = document.getElementById('topo');
new IntersectionObserver(([e]) => header.classList.toggle('is-solid', !e.isIntersecting), {
  rootMargin: '-64px 0px 0px 0px',
}).observe(hero);

const navLinks = [...document.querySelectorAll('.site-header nav a')];
const navTargets = navLinks.map((a) => document.querySelector(a.getAttribute('href')));
{
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        navLinks.forEach((a, i) => {
          if (navTargets[i] === e.target) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  navTargets.forEach((t) => t && io.observe(t));
}

// ------------------------------------------------------------------ galáxia: quando desenhar e para onde olhar
const sky = document.querySelector('.sky');
const canvas = document.querySelector('.sky-canvas');
const skySections = [...document.querySelectorAll('[data-sky]')];
const visibleSky = new Set();

function setActive() {
  pending.active = visibleSky.size > 0 && !document.hidden;
  galaxy?.setActive(pending.active);
}
{
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? visibleSky.add(e.target) : visibleSky.delete(e.target);
    setActive();
  });
  skySections.forEach((s) => io.observe(s));
}
document.addEventListener('visibilitychange', setActive);

function focus(name) {
  pending.focus = name;
  galaxy?.focus(name);
}
function frame() {
  // Na seção Galáxia, no computador, o centro da imagem vai para a direita, deixando o texto à esquerda livre.
  const inGalaxy = document.getElementById('galaxia').getBoundingClientRect().top < innerHeight * 0.5;
  // No celular o texto fica embaixo: a imagem sobe um pouco nos passos da história.
  pending.frameY = !desktop.matches && inGalaxy && pending.focus !== 'overview' ? 0.2 : 0;
  if (!desktop.matches) pending.frame = 0;
  else if (!inGalaxy) pending.frame = 0.24; // abertura: o centro da galáxia sai de trás do título
  else pending.frame = pending.focus === 'overview' ? 0.12 : 0.2;
  galaxy?.setFrame(pending.frame, pending.frameY);
}

// A história: cada passo (e a abertura) diz à câmera o que mostrar.
const steps = [...document.querySelectorAll('[data-focus]')];
{
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        steps.forEach((s) => s.classList.toggle('is-active', s === e.target));
        focus(e.target.dataset.focus);
        frame();
      }
    },
    { rootMargin: '-48% 0px -48% 0px' },
  );
  steps.forEach((s) => io.observe(s));
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      focus('overview');
      frame();
    }
  }).observe(hero);
}
desktop.addEventListener('change', frame);

if (finePointer && !reduced) {
  addEventListener(
    'pointermove',
    (e) => galaxy?.pointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1),
    { passive: true },
  );
}

// ------------------------------------------------------------------ seletor de modo (controle segmentado)
const seg = document.querySelector('[data-seg]');
const buttons = [...seg.querySelectorAll('button[data-mode]')];
const activeTrack = seg.querySelector('.seg-active');
const descs = [...document.querySelectorAll('[data-desc]')];
const now = document.querySelector('[data-mode-now]');
const LEVEL_NAMES = { leve: 'Leve', original: 'Original', alta: 'Alta', ultra: 'Ultra' };

function placeIndicator(btn) {
  const track = btn.parentElement.getBoundingClientRect();
  const r = btn.getBoundingClientRect();
  const left = r.left - track.left;
  const right = track.right - r.right;
  activeTrack.style.clipPath = `inset(4px ${right}px 4px ${left}px round 999px)`;
}

function choose(mode, { instant = false, focusButton = false } = {}) {
  seg.classList.toggle('is-instant', instant);
  buttons.forEach((b) => {
    const on = b.dataset.mode === mode;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on) {
      placeIndicator(b);
      if (focusButton) b.focus();
    }
  });
  descs.forEach((d) => (d.hidden = d.dataset.desc !== mode));
  pending.mode = mode;
  galaxy?.setQuality(mode);
  updateNow();
}

function updateNow(mode = pending.mode, level = galaxy?.level) {
  const show = mode === 'auto' && level;
  now.hidden = !show;
  if (show) now.textContent = `Agora, nesta página: ${LEVEL_NAMES[level]}`;
}

buttons.forEach((b) => b.addEventListener('click', (e) => choose(b.dataset.mode, { instant: e.detail === 0 })));
seg.addEventListener('keydown', (e) => {
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  let i = buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true');
  if (e.key in keys) i = (i + keys[e.key] + buttons.length) % buttons.length;
  else if (e.key === 'Home') i = 0;
  else if (e.key === 'End') i = buttons.length - 1;
  else return;
  e.preventDefault();
  // Pelo teclado a troca é imediata: animação em ação repetida só atrapalha.
  choose(buttons[i].dataset.mode, { instant: true, focusButton: true });
});
addEventListener('resize', () => {
  const on = buttons.find((b) => b.getAttribute('aria-checked') === 'true');
  seg.classList.add('is-instant');
  placeIndicator(on);
});
document.fonts?.ready.then(() => choose(pending.mode, { instant: true }));
choose('auto', { instant: true });

// ------------------------------------------------------------------ barra de contexto: enche uma vez, ao aparecer
{
  const card = document.querySelector('.card-context');
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    card.classList.add('is-in');
    io.disconnect();
  }, { threshold: 0.6 });
  io.observe(card);
}

// ------------------------------------------------------------------ trilho de capturas
{
  const rail = document.querySelector('[data-rail-list]');
  document.querySelectorAll('[data-rail]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const item = rail.querySelector('li');
      const step = item ? item.getBoundingClientRect().width + 20 : rail.clientWidth * 0.8;
      rail.scrollBy({ left: step * Number(btn.dataset.rail), behavior: reduced ? 'auto' : 'smooth' });
    }),
  );
}

// ------------------------------------------------------------------ carregar a galáxia
function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

async function loadGalaxy() {
  if (galaxy || loadGalaxy.started) return;
  loadGalaxy.started = true;
  if (!webglOk() || navigator.connection?.saveData) return;
  try {
    const { createGalaxy } = await import('./galaxy/galaxy.js');
    galaxy = createGalaxy(canvas, {
      reducedMotion: reduced,
      onLevel: (mode, level) => updateNow(mode, level),
    });
    if (pending.mode !== 'auto') galaxy.setQuality(pending.mode);
    galaxy.focus(pending.focus);
    galaxy.setFrame(pending.frame, pending.frameY);
    galaxy.setActive(pending.active);
    requestAnimationFrame(() => requestAnimationFrame(() => sky.classList.add('is-live')));
  } catch (err) {
    console.warn('Galáxia indisponível; fica a imagem.', err);
  }
}

// Captura da imagem de reserva: ?still esconde a página e desenha um quadro fixo.
if (params.has('still')) {
  document.documentElement.classList.add('capture');
  const style = document.createElement('style');
  style.textContent = 'main,header,footer,.skip-link{display:none!important}.sky{background:none!important}.sky-canvas{opacity:1!important;transition:none!important}';
  document.head.append(style);
  import('./galaxy/galaxy.js').then(async ({ createGalaxy }) => {
    const g = createGalaxy(canvas, { reducedMotion: true });
    g.setFrame(Number(params.get('frame') ?? 0));
    await g.still(params.get('still') || 'alta');
    document.title = 'pronto';
  });
} else {
  // A galáxia entra na primeira interação (mexer o mouse, rolar, tocar) ou alguns segundos depois de abrir.
  const start = () => {
    for (const ev of triggers) removeEventListener(ev, start);
    loadGalaxy();
  };
  const triggers = ['pointermove', 'pointerdown', 'scroll', 'keydown', 'wheel', 'touchstart'];
  for (const ev of triggers) addEventListener(ev, start, { passive: true, once: true });
  addEventListener('load', () => setTimeout(start, 3500), { once: true });
}
