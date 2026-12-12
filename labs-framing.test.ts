import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as THREE from './public/vendor/three/three.module.min.js';
import { captureSceneView } from './public/capture.js';
import { layoutSkyLabels } from './public/sky-labels.js';

const read = (file: string) => readFileSync(new URL('./public/' + file, import.meta.url), 'utf8');
const chrome = read('chrome.js');
const LABS = ['seasons.html', 'solar-system.html', 'scale-walk.html', 'index.html'];
const PAGES = [...LABS, 'sky-tonight.html'];

// Lift the free-band helpers out of chrome.js and run them against a fake window.
function framingKit(opts: { phone?: boolean; projector?: boolean; reduced?: boolean } = {}) {
  const source = chrome.slice(chrome.indexOf('const PHONE_LAYOUT_QUERY'), chrome.indexOf('function initSceneMetrics'));
  const window = { innerWidth: 1280, innerHeight: 800, matchMedia: () => ({ matches: Boolean(opts.phone) }) };
  const document = { documentElement: { classList: { contains: () => Boolean(opts.projector) } } };
  const sceneInsets = { top: 0, bottom: 0, left: 0, right: 0 };
  const kit = new Function('window', 'document', 'sceneInsets', 'PROJECTOR_CLASS', 'reducedMotion',
    source + ';return { sideInsets, createViewFraming };')(window, document, sceneInsets, 'is-projector-mode', { matches: Boolean(opts.reduced) });
  return { ...kit, window, sceneInsets };
}
const box = (left: number, width: number, classes: string[] = []) => ({
  offsetLeft: left, offsetWidth: width,
  getClientRects: () => [1],
  classList: { contains: (name: string) => classes.includes(name) },
});

test('the free band is the sky between the open desktop panel and the rail', () => {
  const { sideInsets } = framingKit();
  expect(sideInsets(box(24, 330), box(1066, 190))).toEqual({ left: 354, right: 214 });
  // Hide info slides the panel aside: its column opens to the scene.
  expect(sideInsets(box(24, 330, ['is-collapsed']), box(1066, 190))).toEqual({ left: 0, right: 214 });
  // A page with no rail (Sky Tonight) reserves only the panel.
  expect(sideInsets(box(24, 380), null)).toEqual({ left: 404, right: 0 });
  // Projector mode hides the panel; phones stack the chrome instead.
  expect(framingKit({ projector: true }).sideInsets(box(24, 330), box(1066, 190))).toEqual({ left: 0, right: 214 });
  expect(framingKit({ phone: true }).sideInsets(box(24, 330), box(1066, 190))).toEqual({ left: 0, right: 0 });
});

test('view framing puts the subject at the centre of the free band, then re-centres when the panel goes', () => {
  const { createViewFraming, sceneInsets } = framingKit();
  const camera = new THREE.PerspectiveCamera(45, 1280 / 800, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const screenX = () => (new THREE.Vector3(0, 0, 0).project(camera).x * 0.5 + 0.5) * 1280;
  const frame = createViewFraming(camera);

  Object.assign(sceneInsets, { left: 354, right: 214 });
  frame(1 / 60);
  // The first frame lands on the band; nothing slides in from the middle.
  expect(screenX()).toBeCloseTo((354 + (1280 - 214)) / 2, 3);
  expect(camera.view.offsetX).toBeCloseTo(-70, 6);

  // Hide info: the subject eases back toward the middle of the whole canvas.
  Object.assign(sceneInsets, { left: 0, right: 214 });
  frame(1 / 60);
  const midway = screenX();
  expect(midway).toBeLessThan(710);
  expect(midway).toBeGreaterThan((1280 - 214) / 2);
  for (let i = 0; i < 240; i++) frame(1 / 60);
  expect(screenX()).toBeCloseTo((1280 - 214) / 2, 3);

  // `active: false` (the home deck, a phone) clears the offset outright.
  frame(1 / 60, false);
  expect(camera.view?.enabled ?? false).toBe(false);
  expect(screenX()).toBeCloseTo(640, 3);
});

test('reduced motion jumps straight to the new framing', () => {
  const { createViewFraming, sceneInsets } = framingKit({ reduced: true });
  const camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 100);
  const frame = createViewFraming(camera);
  Object.assign(sceneInsets, { left: 354, right: 214 });
  frame(1 / 60);
  Object.assign(sceneInsets, { left: 0, right: 0 });
  frame(1 / 60);
  expect(camera.view?.enabled ?? false).toBe(false);
});

test('chrome republishes the band when the panel collapses, appears, or projector mode toggles', () => {
  expect(chrome).toContain('const sceneInsets = { top: 0, bottom: 0, left: 0, right: 0 };');
  expect(chrome).toContain('Object.assign(sceneInsets, sideInsets(panel, rail));');
  expect(chrome).toContain('if (panel) new ResizeObserver(sync).observe(panel);');
  const toggle = chrome.slice(chrome.indexOf('function initDesktopInfoPanels'), chrome.indexOf('const sceneInsets'));
  expect(toggle).toContain('syncSceneMetrics();');
  const projector = chrome.slice(chrome.indexOf('function buildProjectorToggle'), chrome.indexOf('function initMobileInfoPanels'));
  expect(projector).toContain('syncSceneMetrics();');
  expect(chrome).toMatch(/export \{[^}]*createViewFraming/);
});

test('every lab frames its camera after the orbit update and before labels are projected', () => {
  const chromeUrl = read('common.bundle.js').match(/chrome\.js\?v=[\w-]+/)![0];
  for (const page of LABS) {
    const html = read(page);
    expect(html, page).toMatch(new RegExp(`createViewFraming\\b[^\\n]*from '\\./${chromeUrl.replace(/[.?]/g, '\\$&')}'|import\\('\\./${chromeUrl.replace(/[.?]/g, '\\$&')}'\\)`));
    expect(html, page).toContain('const frameView = createViewFraming(camera);');
    const animate = html.slice(html.indexOf('function animate('));
    const update = animate.indexOf('cam.update();');
    const framed = animate.indexOf('frameView(rawDt');
    expect(update, page).toBeGreaterThan(-1);
    expect(framed, page).toBeGreaterThan(update);
    // Scale Walk projects its labels through place().
    const labels = Math.min(...['SPACE.projectToScreen', 'place('].map(call => animate.indexOf(call)).filter(at => at > -1));
    expect(framed, page).toBeLessThan(labels);
    expect(framed, page).toBeLessThan(animate.indexOf('setup.render()'));
  }
  // The home deck frames its own Earth, so the Light Study offset waits for the study.
  expect(read('index.html')).toContain('frameView(rawDt, !homeVisible);');
});

test('a wallpaper is captured centred, and the live framing comes back afterwards', () => {
  const camera = new THREE.PerspectiveCamera(45, 1280 / 800, 0.1, 100);
  camera.setViewOffset(1280, 800, -70, 0, 1280, 800);
  const canvas = { width: 1280, height: 800, style: { width: '1280px', height: '800px' } };
  let pr = 1;
  const renderer = {
    domElement: canvas,
    getPixelRatio: () => pr,
    setPixelRatio(value: number) { pr = value; },
    setSize(w: number, h: number) { canvas.width = Math.round(w * pr); canvas.height = Math.round(h * pr); },
    getContext: () => ({
      get drawingBufferWidth() { return canvas.width; },
      get drawingBufferHeight() { return canvas.height; },
      getParameter: () => 8192,
      isContextLost: () => false,
    }),
  };
  const offsets: boolean[] = [];
  const setup = { renderer, composer: null, camera, bloomPass: null, render() { offsets.push(Boolean(camera.view?.enabled)); } };
  const documentLike = {
    documentElement: { classList: { add() {}, remove() {} }, offsetHeight: 1 },
    createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }),
  };
  captureSceneView(setup, { observation: 'Lunar Phases', window: { innerWidth: 1280, innerHeight: 800 }, document: documentLike });
  // The capture pass renders with no offset; the live frame after it keeps the band.
  expect(offsets[0]).toBe(false);
  expect(offsets.at(-1)).toBe(true);
  expect(camera.view.offsetX).toBe(-70);
  expect(camera.aspect).toBeCloseTo(1280 / 800, 6);
});

// ── Sky Tonight ──
const sky = read('sky-tonight.html');
function horizonLabels(width: number, sceneInsets: Record<string, number>) {
  const renderer = sky.slice(sky.indexOf('function horizonX('), sky.indexOf('const listEl ='));
  const labels: { name: string; x: number; y: number }[] = [];
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy({
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    measureText: () => ({ width: 60 }),
    fillText(name: string, x: number, y: number) { labels.push({ name, x, y }); },
  }, { get: (target, key) => key in target ? Reflect.get(target, key) : () => {} });
  const draw = runInNewContext(renderer + '; drawHorizon', {
    ctx, width, height: 800, HORIZON_GUTTER: 56, layoutSkyLabels,
    currentHorizonPositions: [
      { key: 'moon', name: 'Moon', dot: '#fff', azimuth: 60, altitude: 25 },
      { key: 'jupiter', name: 'Jupiter', dot: '#fff', azimuth: 95, altitude: 40 },
    ],
    stars: [], currentStars: [], featuredStars: [], highlightedBody: null,
    clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
    SPACE: { prefersReducedMotion: true, sceneInsets },
  });
  draw(0);
  return labels;
}

test('the desktop sky chart draws the whole horizon clear of the open panel', () => {
  const panelRight = 404;
  const labels = horizonLabels(1280, { bottom: 700, left: panelRight });
  const compass = labels.filter(label => ['N', 'E', 'S', 'W'].includes(label.name));
  expect(compass.map(label => label.name)).toEqual(['N', 'E', 'S', 'W', 'N']);
  expect(compass[0].x).toBe(panelRight + 28);
  for (const label of labels) expect(label.x, label.name).toBeGreaterThanOrEqual(panelRight + 28);
  expect(compass.at(-1)!.x).toBeLessThanOrEqual(1280 - 26);
  // North and East, where the Moon and Jupiter are, are no longer under the panel.
  expect(labels.find(label => label.name === 'Moon')!.x).toBeGreaterThan(panelRight + 28);

  // Hide info or projector mode reports no column: the chart takes the full width.
  const full = horizonLabels(1280, { bottom: 700, left: 0 });
  expect(full.find(label => label.name === 'N')!.x).toBeCloseTo(51.2, 6);
});

test('the orbit view centres the Sun in the open sky beside the panel', () => {
  const source = sky.slice(sky.indexOf('function orbitRadiusPx('), sky.indexOf('function horizonX('));
  const arcs: { x: number; r: number }[] = [];
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop() {} }),
    arc(x: number, _y: number, r: number) { arcs.push({ x, r }); },
  }, { get: (target, key) => key in target ? Reflect.get(target, key) : () => {} });
  const centreFor = (left: number) => {
    arcs.length = 0;
    runInNewContext(source + '; drawOrbit', {
      ctx, width: 1280, height: 800, stars: [], BODIES: [], currentOrbitPositions: {},
      SPACE: { sceneInsets: { left } },
    })(0);
    return arcs.find(arc => arc.r === 7)!.x;
  };
  expect(centreFor(404)).toBe(404 + (1280 - 404) / 2);
  expect(centreFor(0)).toBe(640);
});

test('Print sky card is the first action in the panel, with a thin-line printer', () => {
  expect(sky.match(/id="print-sky"/g)).toHaveLength(1);
  const button = sky.match(/<button[^>]*id="print-sky"[^>]*>[\s\S]*?<\/button>/)![0];
  expect(button).toContain('class="sky-print-btn"');
  expect(button).toContain('<rect x="4" y="9" width="16" height="7" rx="1.5"/>');
  expect(button).toContain('Print sky card');
  const at = sky.indexOf('id="print-sky"');
  expect(at).toBeGreaterThan(sky.indexOf('id="sky-headline"'));
  expect(at).toBeLessThan(sky.indexOf('class="location-card"'));
  expect(sky).toMatch(/\.sky-print-btn \{[^}]*background: var\(--accent\)/);
});

test('Sky Tonight chrome uses the observatory radii and type', () => {
  const style = sky.slice(sky.indexOf('<style>'), sky.indexOf('@media print'));
  expect(style).not.toContain('border-radius: 2px');
  expect(style).not.toMatch(/font-family:\s*'(?:Newsreader|Fragment Mono)'/);
  expect(style).toMatch(/\.location-card, \.night-card \{[^}]*border-radius: var\(--radius-card\)/);
  expect(style).toMatch(/\.small-btn, \.location-change summary \{[^}]*border-radius: var\(--radius-pill\)[^}]*font-family: var\(--font-ui\)/);
  expect(style).toMatch(/\.step-btn \{[^}]*border-radius: var\(--radius-pill\)/);
  expect(style).toMatch(/\.date-input \{[^}]*border-radius: var\(--radius-control\)[^}]*font-family: var\(--font-mono\)/);
  expect(style).toMatch(/\.date-controls \{[^}]*border-radius: var\(--radius-card\)[^}]*box-shadow: var\(--shadow-panel\)/);
  expect(style).toMatch(/\.highlights \{[^}]*border-radius: var\(--radius-card\)/);
});

// ── Scale Walk ──
test('Scale Walk carries a true-distance ruler and a bold Travel action', () => {
  const walk = read('scale-walk.html');
  const controls = walk.slice(walk.indexOf('<div class="walk-controls">'), walk.indexOf('<div class="hint">'));
  for (const id of ['prev', 'progress', 'next', 'walk-ruler', 'walk-reading']) expect(controls).toContain(`id="${id}"`);
  expect(controls).toMatch(/class="walk-btn walk-primary" id="next">Travel<svg/);
  expect(walk).toMatch(/\.walk-btn\.walk-primary \{[^}]*background: var\(--accent\); border-color: var\(--accent\); color: var\(--bg\); font-weight: 600;/);
  expect(walk).toMatch(/\.walk-controls \{[^}]*border-radius: var\(--radius-card\)[^}]*box-shadow: var\(--shadow-panel\)/);
  expect(walk).toMatch(/\.walk-btn \{[^}]*border-radius: var\(--radius-pill\)[^}]*font-family: var\(--font-ui\)/);
  // The label backing is dark enough to read over the Sun itself.
  const label = walk.match(/\.label-3d \{[^}]*\}/)![0];
  const alpha = Number(label.match(/background: rgba\([^)]*,\s*([\d.]+)\)/)![1]);
  expect(alpha).toBeGreaterThanOrEqual(0.8);

  // The readout uses the same basketball model as the analogy.
  const model = walk.slice(walk.indexOf('const BASKETBALL_M'), walk.indexOf('function analogyFor'));
  const metres = new Function(model + ';return modelMetres;')() as (au: number) => number;
  const walkDistance = new Function('return ' + walk.match(/const walkDistance = (m => [^;]+);/)![1])() as (m: number) => string;
  expect(walkDistance(metres(0))).toBe('0 m');
  expect(walkDistance(metres(1))).toBe('26 m');
  expect(walkDistance(metres(30.07))).toBe('776 m');
  expect(walk).toContain("reading.textContent = (s.sun ? 'Sun' : s.p.name) + ' · ' + walkDistance(s.metres);");
  expect(walk).toContain("s.tick.style.left = (s.metres / walkEnd) * 100 + '%';");
});

// ── Solar System ──
test('Guided Tour and Planet Quiz are promoted pills that keep one line', () => {
  const tour = read('solar-system.html');
  for (const id of ['btn-tour', 'btn-quiz']) {
    const button = tour.match(new RegExp(`<button[^>]*id="${id}"[^>]*>[\\s\\S]*?</button>`))![0];
    expect(button, id).toContain('class="toggle-btn mode-btn"');
    expect(button, id).toContain('<svg class="ui-icon"');
  }
  expect(tour).toContain('<span class="mode-long">Guided tour</span><span class="mode-short">Tour</span>');
  expect(tour).toContain('<span class="mode-long">Planet quiz</span><span class="mode-short">Quiz</span>');
  expect(tour).toMatch(/#btn-tour \{[^}]*color: var\(--accent\)/);
  expect(tour).toMatch(/#btn-quiz \{[^}]*color: var\(--accent-cool\)/);
  expect(tour).toMatch(/\.controls \.mode-btn \{[^}]*border-radius: var\(--radius-pill\)/);
  // .toggle-btn keeps white-space: nowrap from common.css.
  expect(read('common.css')).toMatch(/\.toggle-btn \{[^}]*white-space: nowrap/);
});

test('the Grand Tour dock tightens between 821 and 1120 px instead of overflowing', () => {
  const tour = read('solar-system.html');
  expect(tour).toContain('html, body { overflow-x: clip; }');
  const after = (query: string) => tour.slice(tour.indexOf(query) + query.length);
  const laptop = after('@media (min-width: 821px) and (max-width: 1120px) {');
  expect(laptop).toMatch(/^[^@]*\.controls \{ gap: 12px; padding: 10px 14px; \}/);
  expect(laptop).toMatch(/^[^@]*\.controls \.speed-slider \{ width: 84px; \}/);
  const narrow = after('@media (min-width: 821px) and (max-width: 960px) {');
  expect(narrow).toMatch(/^[^@]*\.controls \.speed-label \{ display: none; \}/);
});

test('the Tour and Quiz stage is observatory glass with thin-line actions', () => {
  const tour = read('solar-system.html');
  expect(tour).toMatch(/\.stage \{[^}]*border-radius: var\(--radius-card\)[^}]*box-shadow: var\(--shadow-panel\)/);
  expect(tour).toMatch(/\.scale-note \{[^}]*font-family: var\(--font-ui\)[^}]*border-radius: var\(--radius-card\)/);
  expect(tour).toMatch(/\.stage-text \{[^}]*font-family: var\(--font-ui\)/);
  expect(tour).toMatch(/\.stage-btn \{[^}]*border-radius: var\(--radius-pill\)/);
  expect(tour).toMatch(/id="stage-next"><span>Next<\/span><svg/);
  expect(tour).toMatch(/id="stage-stop"><svg[^>]*>[^<]*<path[^>]*\/><path[^>]*\/><\/svg>End<\/button>/);
  expect(tour).toContain('<div class="fact-callout" id="info-wow" style="display:none">');
  expect(tour).toMatch(/<span class="fact-tag"><svg class="ui-icon"[^>]*>.*?<\/svg>Wow!<\/span>\s*<span id="info-wow-text"><\/span>/);
});

// ── All five pages ──
test('the labs, Sky Tonight, data catalog and runtime controls draw thin-line icons, never emoji or dingbats', () => {
  for (const page of PAGES) {
    const html = read(page);
    expect(html, page).not.toMatch(/[✦✕✔✓▶›‹⌖☀☄◦◎]/);
    // Code comments may use typographic arrows; the shipped text may not.
    const shipped = html.replace(/^\s*\/\/.*$/gm, '').replace(/©/g, '');
    expect(shipped, page).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const svg of html.match(/<svg class="ui-icon[^"]*"[^>]*>/g) ?? []) {
      expect(svg, page).toContain('fill="none"');
      expect(svg, page).toContain('stroke="currentColor"');
      expect(svg, page).toContain('stroke-width="1.6"');
      expect(svg, page).toContain('aria-hidden="true"');
    }
  }
  const dataJs = read('data.js');
  expect(dataJs).not.toMatch(/[☀☄◦◎]/);
  expect(dataJs).not.toMatch(/\p{Extended_Pictographic}/u);
  const commonJs = read('common.js');
  const commonCss = read('common.css');
  expect(commonJs).not.toMatch(/['"][‹›⌖]['"]/);
  expect(chrome).not.toMatch(/['"][‹›⌖]['"]/);
  expect(commonCss).not.toMatch(/\.guide-open::after[\s\S]*content:\s*['"]→['"]/);
});

test('Seasons and Light Study fact tags and stat cards use the observatory tokens', () => {
  const seasons = read('seasons.html');
  const style = seasons.slice(seasons.indexOf('<style>'), seasons.indexOf('</style>'));
  expect(style).not.toContain('border-radius: 2px');
  expect(style).not.toMatch(/font-family:\s*'(?:Newsreader|Fragment Mono)'/);
  expect(style).toMatch(/\.hemi \{[^}]*border-radius: var\(--radius-card\)[^}]*font-family: var\(--font-ui\)/);
  expect(style).toMatch(/\.hemi \.h-season \{[^}]*font-family: var\(--font-display\)/);
  expect(style).toMatch(/\.hemi \.h-label \{[^}]*font-family: var\(--font-mono\)/);
  expect(seasons).toMatch(/<span class="fact-tag"><svg class="ui-icon"[^>]*>.*?<\/svg>The big idea<\/span>/);
  expect(read('index.html')).toMatch(/<span class="fact-tag"><svg class="ui-icon"[^>]*>.*?<\/svg>Did you know\?<\/span>/);
  expect(read('common.css')).toMatch(/\.fact-callout \.fact-tag \.ui-icon \{ width: 14px; height: 14px; \}/);
});
