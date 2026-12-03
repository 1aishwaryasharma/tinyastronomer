import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('./public', import.meta.url)));

const css = readFileSync('common.css', 'utf8');
const tokens = readFileSync('tokens.css', 'utf8');
const chrome = readFileSync('chrome.js', 'utf8');
const guide = readFileSync('guide.js', 'utf8');
const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')));
const rule = (selector: string) => {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};

test('the observatory tokens are shared by every page', () => {
  for (const [name, value] of [
    ['radius-card', '12px'],
    ['radius-control', '8px'],
    ['radius-pill', '999px'],
    ['shadow-panel', '0 12px 32px rgba(2, 6, 16, 0.45)'],
    ['panel', 'rgba(10, 16, 30, 0.84)'],
    ['line', 'rgba(180, 208, 255, 0.14)'],
    ['font-display', "'Newsreader', Georgia, serif"],
    ['font-ui', "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif"],
    ['font-mono', "'Fragment Mono', ui-monospace, monospace"],
  ]) {
    expect(root, name).toContain(`--${name}: ${value};`);
  }
  // The home deck reads tokens.css; it carries the same scale.
  expect(tokens).toContain('--radius-card: 12px;');
  expect(tokens).toContain('--radius-control: 8px;');
  expect(tokens).toContain('--font-ui: -apple-system');
  expect(tokens).toContain('--font-mono: "Fragment Mono"');
});

test('control edges are opaque so their measured contrast is their real contrast', () => {
  // accessibility.test.ts reads only the RGB channels. A translucent border
  // would pass there and render near 2:1 over the panel.
  expect(root).toMatch(/--control-border:\s*#[0-9a-f]{6};/i);
});

test('mono is kept for numbers and kickers, not for reading or pressing', () => {
  for (const selector of ['.info-body', '.fact-val', '.toggle-btn', '.scene-nav', '.classroom-btn', '.hint', '.guide']) {
    expect(rule(selector), selector).toContain('font-family: var(--font-ui)');
  }
  for (const selector of ['.title', '.info-title', '.guide h2']) {
    expect(rule(selector), selector).toContain('font-family: var(--font-display)');
  }
  for (const selector of ['.header-meta', '.info-label', '.speed-value', '.scene-menu-head']) {
    expect(rule(selector), selector).toContain('font-family: var(--font-mono)');
  }
  // No hard-coded families remain in the shared sheet outside @font-face.
  const body = css.slice(css.indexOf(':root {'));
  expect(body).not.toMatch(/font-family:\s*'(?:Newsreader|Fragment Mono)'/);
});

test('the shared chrome draws thin-line icons, never emoji or dingbats', () => {
  for (const [name, source] of [['chrome.js', chrome], ['guide.js', guide]]) {
    expect(source, name).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(source, name).not.toMatch(/[✦✕↻]/);
    const svgs = [...source.matchAll(/<svg[^>]*>/g)].map((m) => m[0]);
    expect(svgs.length, name).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg).toContain('fill="none"');
      expect(svg).toContain('stroke="currentColor"');
      expect(svg).toContain('stroke-width="1.6"');
      expect(svg).toContain('aria-hidden="true"');
    }
  }
});

test('the floating bar names the six stops for children and keeps one set of links', () => {
  const labels = [...chrome.matchAll(/key: '(\w+)', label: '([^']+)'/g)].map((m) => [m[1], m[2]]);
  expect(labels).toEqual([
    ['light', 'Earth & Moon'],
    ['seasons', 'Seasons'],
    ['tour', 'Planets'],
    ['scale', 'Scale'],
    ['missions', 'Missions'],
    ['sky', 'Sky Tonight'],
  ]);
  // One link per stop, whatever the width: ids stay unique.
  expect(chrome.match(/a\.id = 'scene-link-' \+ s\.key/g)).toHaveLength(1);
  expect(chrome.match(/document\.createElement\('a'\)/g)).toHaveLength(2);
  // `hidden` follows the layout: inline stops never hide, the folded menu does.
  expect(chrome).toContain("const NAV_INLINE_QUERY = '(min-width: 1440px) and (min-height: 521px)'");
  expect(chrome).toContain('menu.hidden = inline.matches ? false : !open;');
  expect(chrome).toContain('journey.hidden = inline.matches ? !open : false;');
  expect(chrome).toContain("inline.addEventListener('change', syncLayout)");
  expect(chrome).toContain("btn.setAttribute('aria-controls', wide ? journey.id : menu.id)");
  // The Electron QA flows tap Explore and Next stop at 1280px; both stay.
  expect(css).not.toMatch(/#scene-nav-btn\s*\{[^}]*display:\s*none/);
  expect(rule('.scene-nav.is-inline .scene-menu')).toContain('flex-direction: row');
  expect(rule('.scene-nav.is-inline .scene-journey')).toContain('position: absolute');
  // Visited progress lives in the Journey meter, not as dots on nav stop links.
  expect(chrome).not.toContain('class="dot"');
  expect(chrome).not.toContain("className = 'visited'");
  expect(css).not.toMatch(/\.scene-menu\b[^{]*\.dot/);
  expect(chrome).toContain("tick.className = 'is-seen'");
});

test('the bar folds to the top-right below the inline width', () => {
  const after = (query: string) => css.slice(css.indexOf(query) + query.length);
  const tablet = after('@media (max-width: 1024px), (max-height: 520px) and (orientation: landscape) {');
  expect(tablet).toMatch(/^\s*\.scene-nav\s*\{[^}]*right:\s*calc\(10px/);
  const narrow = after('@media (max-width: 959px), (max-height: 520px) and (orientation: landscape) {');
  expect(narrow).toMatch(/^[^@]*\.classroom-label\s*\{\s*display:\s*none/);
  expect(css).toMatch(/@media \(max-width: 599px\)\s*\{\s*\.classroom-projector\s*\{\s*display:\s*none/);
  // Long telemetry wraps to a narrow column wherever the stops sit inline.
  expect(css).toMatch(/@media \(min-width: 1440px\) and \(min-height: 521px\)\s*\{\s*\.header-meta\s*\{\s*max-width:\s*260px/);
  // Phones move Teach into the Explore menu, except while projecting.
  expect(chrome).toContain("const NAV_PHONE_QUERY = '(max-width: 599px)'");
  expect(chrome).toContain('const inMenu = phone.matches && !document.documentElement.classList.contains(PROJECTOR_CLASS);');
  expect(chrome).toContain("phone.addEventListener('change', syncLayout)");
});

test('Teach opens the page guide from the shared bar, and only where a guide exists', () => {
  expect(chrome).toContain("teach.id = 'scene-teach-btn'");
  expect(chrome).toContain("document.getElementById('page-guide')");
  expect(chrome).toContain("document.getElementById('guide')");
  expect(chrome).toContain("teach.setAttribute('data-guide-open', '')");
  expect(chrome).toContain("teach.setAttribute('aria-haspopup', 'dialog')");
  expect(chrome).toContain('inlineGuide.scrollIntoView(');
  expect(chrome).toContain('inlineGuide.focus({ preventScroll: true })');
  expect(chrome).toContain('if (!dialog && !inlineGuide && !canProject) return null;');
  // The tools live inside the nav, so every rule that hides the nav (launch
  // deck, wallpaper capture) hides them too.
  expect(chrome).toContain('if (classroom) nav.appendChild(classroom);');
  expect(readFileSync('index.html', 'utf8')).toContain('html.is-capturing-view .scene-nav');
  expect(readFileSync('home.css', 'utf8')).toContain('body:not(.is-study-open) > .scene-nav');
  // 404 has no guide and no scene, so it gets no classroom tools.
  const notFound = readFileSync('404.html', 'utf8');
  expect(notFound).not.toContain('id="page-guide"');
  expect(notFound).not.toContain('buildNav');
});

test('the guide opens from triggers added after it loads and jumps to the teacher notes', () => {
  // Capture phase: the nav stops its clicks bubbling to keep its menu open.
  expect(guide).toMatch(/closest\('\[data-guide-open\]'\)[\s\S]*?\}, true\);/);
  expect(guide).toContain("guide.querySelector('.guide-teach')");
  expect(guide).toContain("jump.className = 'guide-jump'");
  expect(guide).toContain("teach.scrollIntoView({ block: 'start'");
  expect(guide).toContain("teach.focus({ preventScroll: true })");
  // Icon-only on phones, so the bar buttons carry their names.
  expect(guide).toContain("jump.setAttribute('aria-label', 'Teacher notes')");
  expect(guide).toContain("button.setAttribute('aria-label', 'Print the guide')");
  expect(rule('.guide-teach')).toContain('scroll-margin-top');
  expect(css).toMatch(/@media print[\s\S]*\.guide-bar button\s*\{\s*display:\s*none/);
});

test('Projector is a pressed toggle that Escape undoes', () => {
  expect(chrome).toContain("toggle.id = 'scene-projector-btn'");
  expect(chrome).toContain("toggle.setAttribute('aria-pressed', 'false')");
  expect(chrome).toContain("toggle.setAttribute('aria-pressed', String(on))");
  expect(chrome).toContain("const PROJECTOR_CLASS = 'is-projector-mode'");
  expect(chrome).toContain('root.classList.toggle(PROJECTOR_CLASS, on)');
  expect(chrome).toContain("document.querySelector('#canvas-container, canvas#sky, .story')");
  expect(chrome).toMatch(/e\.key !== 'Escape' \|\| e\.defaultPrevented/);
  expect(chrome).toContain("dialog[open], .display-menu.is-open, .scene-nav.open");
  expect(chrome).toContain('announce(on');
  // Hiding the drawer frees the band the scene may use.
  expect(chrome).toContain('!root.classList.contains(PROJECTOR_CLASS)');
  expect(chrome).toContain('syncSceneMetrics = sync;');
});

test('projector mode clears prose and enlarges what the back row reads', () => {
  const hide = css.match(/html\.is-projector-mode :is\(([^)]+)\)\s*\{\s*display:\s*none !important;/);
  expect(hide).not.toBeNull();
  for (const selector of ['.info-panel', '.desktop-info-toggle', '.hint', '.header-meta', '.subtitle', '.site-blurb']) {
    expect(hide![1]).toContain(selector);
  }
  expect(css).toContain('html.is-projector-mode .scene-nav > :not(.classroom-bar)');
  expect(css).toContain('html.is-projector-mode #scene-teach-btn');
  expect(css).toMatch(/html\.is-projector-mode \.classroom-projector\s*\{\s*display:\s*inline-flex !important/);
  expect(css).toMatch(/html\.is-projector-mode \.label-3d\s*\{[^}]*font-size:\s*14px/);
  expect(css).toMatch(/html\.is-projector-mode \.scene-label\s*\{[^}]*font-size:\s*13px/);
  // The controls a teacher drives stay on screen.
  for (const kept of ['.controls', '.walk-controls', '.date-controls', '.side-rail']) {
    expect(hide![1]).not.toContain(kept);
  }
});

test('the collapsed phone drawer does not scroll and dock buttons keep one line', () => {
  expect(css).toMatch(/\.info-panel\.mobile-info-panel:not\(\.is-expanded\)\s*\{[^}]*overflow:\s*hidden/);
  expect(css).toMatch(/\.info-panel\.mobile-info-panel\.is-expanded\s*\{\s*overflow-y:\s*auto/);
  expect(rule('.toggle-btn')).toContain('white-space: nowrap');
  expect(css).toContain('body :is(.controls, .date-controls, .walk-controls) :is(button, .toggle-btn) { white-space: nowrap; }');
});

test('a missing 3D context leaves explanations and controls visible in plain language', () => {
  const commonJs = readFileSync('common.js', 'utf8');
  expect(commonJs).not.toContain('hardware acceleration');
  expect(commonJs).toContain('This device cannot run the 3D view. You can still read every explanation, fact and guide here.');
  const failed = rule('.loader.loader-failed:not(.loader-js-required)');
  expect(failed).toContain('inset: calc(82px + env(safe-area-inset-top, 0px)) auto auto 50%');
  expect(failed).toContain('z-index: 9');
});

test('the journey menu states the current stop number alongside how many stops were explored', () => {
  expect(chrome).toContain("journey.setAttribute('aria-label', 'Your journey')");
  expect(chrome).toContain("'Stop ' + (currentIndex + 1) + ' of ' + SCENES.length + ' · ' + seen + ' explored'");
});

test('visible scene links use Earth & Moon and Planets instead of the old names', () => {
  for (const file of ['sky-tonight.html', 'missions.html', '404.html', 'solar-system.html', 'missions/apollo-11.html', 'missions/new-horizons.html', 'missions/parker-solar-probe.html', 'missions/perseverance.html']) {
    const html = readFileSync(file, 'utf8');
    expect(html, file).not.toContain('Light Study');
    expect(html, file).not.toContain('Grand Tour');
  }
  const indexGuide = readFileSync('index.html', 'utf8').slice(readFileSync('index.html', 'utf8').indexOf('<dialog class="page-guide"'));
  expect(indexGuide).not.toContain('Light Study');
});

test('mission opening heroes stay visible on phones, part taps expand the sheet, and guide print overrides the fixed overlay', () => {
  const missionCss = readFileSync('mission-page.css', 'utf8');
  const stageJs = readFileSync('mission-stage.js', 'utf8');
  // Collapsed phone sheet rules exclude the hero so Begin mission and live readings stay visible.
  expect(missionCss).toContain('html.is-mission-stage .chapter:not(.hero) .card:not(.is-expanded)');
  expect(missionCss).not.toContain('html.is-mission-stage .chapter .card:not(.is-expanded)');
  // Tapping part or recording buttons expands a collapsed phone sheet to reveal its result.
  expect(stageJs).toContain(".parts button, .clip-box button");
  // Print stylesheet overrides the higher-specificity open-guide fixed overlay.
  expect(missionCss).toMatch(/@media print[\s\S]*html\.is-mission-stage\.is-guide-open \.after-story[\s\S]*position:\s*static !important/);
  // Direct #guide entry makes late-mounted .scene-nav inert, and #guide -> #chapter preserves the chapter hash.
  expect(stageJs).toContain('if (guideOpen) nav.inert = true;');
  expect(stageJs).toContain('closeGuide({ restore: false, hash: false })');
});

test('all four 3D labs initialize navigation and explanations before requesting WebGL', () => {
  const commonJs = readFileSync('common.js', 'utf8');
  const bundleJs = readFileSync('common.bundle.js', 'utf8');
  expect(commonJs).toMatch(/return \{[\s\S]*initSceneAccessibility,/);
  expect(bundleJs).toContain('initSceneAccessibility:');
  for (const [file, navCall] of [
    ['index.html', "SPACE.buildNav('light')"],
    ['seasons.html', "SPACE.buildNav('seasons')"],
    ['solar-system.html', "SPACE.buildNav('tour')"],
    ['scale-walk.html', "SPACE.buildNav('scale')"],
  ]) {
    const html = readFileSync(file, 'utf8');
    const navPos = html.indexOf(navCall);
    const scenePos = html.indexOf('SPACE.createScene(');
    expect(navPos, file).toBeGreaterThan(-1);
    expect(navPos, file).toBeLessThan(scenePos);
    expect(html, file).not.toContain("if (!setup) throw new Error('WebGL unavailable')");
  }
  // Seasons must not pass a block-scoped refitCamera before its else-branch declaration.
  const seasons = readFileSync('seasons.html', 'utf8');
  expect(seasons).toContain('onResize: () => onResizeScene()');
  expect(seasons).toContain('onResizeScene = refitCamera;');
});

test('short landscape screens align desktop/mobile panel queries and clear the view pad', () => {
  expect(chrome).toContain('const phoneLayout = window.matchMedia(PHONE_LAYOUT_QUERY);');
  expect(chrome).not.toContain("window.matchMedia('(min-width: 821px)')");
  const sky = readFileSync('sky-tonight.html', 'utf8');
  expect(sky).toContain('phoneLayoutQuery.matches ? panel.querySelector(\'.mobile-info-toggle\')');
  const tour = readFileSync('solar-system.html', 'utf8');
  expect(tour).toContain('@media (max-width: 820px), (max-height: 520px) and (orientation: landscape)');
  expect(css).toContain('body:has(.view-pad) :is(.scale-note, .stage)');
  expect(css).toContain('body:has(> .hint):has(:is(.controls, .walk-controls)) .header-meta');
});

test('Explore closes when Teach activates and focus returns to a visible trigger', () => {
  expect(chrome).toContain('if (navApi.closeMenu) navApi.closeMenu();');
  expect(chrome).toContain('detail: { opener }');
  expect(guide).toContain("opener.closest('.scene-nav') && visible(navBtn)");
});

test('tablet telemetry, short-landscape mission heroes, narrow docks and 3D labels stay clear of overlaps', () => {
  const missionCss = readFileSync('mission-page.css', 'utf8');
  const stageJs = readFileSync('mission-stage.js', 'utf8');
  expect(css).toContain('--tablet-meta-reserve: 52px;');
  expect(readFileSync('sky-tonight.html', 'utf8')).toContain('max-height: calc(100dvh - 112px - var(--dock-height, 64px) - 96px)');
  expect(missionCss).toMatch(/\.hero-actions \{[\s\S]*position:\s*sticky;\s*bottom:\s*0;/);
  expect(missionCss).toContain('@media (max-height: 520px) and (orientation: landscape)');
  expect(missionCss).toContain('@media (max-width: 374px)');
  expect(stageJs).toContain('.scene-nav.open');
  expect(stageJs).not.toContain(', .scene-nav,');
  expect(css).toContain('.label-layer {');
  expect(css).toContain('html.no-webgl .hint { display: none !important; }');
});
