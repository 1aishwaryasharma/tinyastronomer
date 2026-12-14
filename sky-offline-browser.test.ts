// Sky Tonight offline, proved in a real Chrome. "Offline" means the server is
// stopped, so the worker's own requests fail too, as they would on a train.
// Each test serves its own copy of public/ on its own port, which gives it its
// own origin, worker and stores. CI must have a browser: without one these
// tests fail there instead of skipping.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler } from './dev-server.ts';
import { Chrome, findChrome, Page, until } from './tools/chrome.ts';
import { fileFor, offlineFiles, writeOfflineWorker } from './tools/build-sky-offline.ts';
import { stampVersions } from './tools/stamp-module-versions.ts';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const chromePath = findChrome();
const inCi = Boolean(process.env.CI);
const runs = Boolean(chromePath) || inCi;
const TIMEOUT = 60_000;
// The page words its location line by the device's time zone, so the browser
// gets the same one on every machine. Tokyo's clock never matches London's,
// where the manual coordinates in pageWorks are.
const TIME_ZONE = 'Asia/Tokyo';

let chrome: Chrome;
const builds: string[] = [];
const sites: Site[] = [];
const usedPorts = new Set<number>();

beforeAll(async () => {
  if (!runs) return;
  if (!chromePath) throw new Error('No Chrome found. Set CHROME_PATH; CI needs a browser for the offline tests.');
  chrome = await Chrome.launch(chromePath, { TZ: TIME_ZONE });
  // Shows in the CI log that the browser tests really ran, and on what.
  const { product } = await chrome.connection.send('Browser.getVersion');
  console.log(`Sky Tonight offline tests: driving ${product} at ${chromePath}`);
  // A cold Chrome on a CI runner takes longer than Bun's 5 s hook default.
}, TIMEOUT);

afterAll(async () => {
  await chrome?.close();
  for (const site of sites) site.stop();
  for (const dir of builds) rmSync(dir, { recursive: true, force: true });
}, TIMEOUT);

// A deploy directory: the files Sky Tonight stores plus the pages and config
// around it. change() edits it into another build, which is then stamped
// and given its own worker, as an author's one command would.
function build(change?: (dir: string) => void, { offline = true } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'sky-build-'));
  builds.push(dir);
  for (const file of new Set([...offlineFiles(PUBLIC).map(fileFor), '_headers', '_redirects', '404.html', 'index.html', 'robots.txt', 'sw.js'])) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    copyFileSync(join(PUBLIC, file), join(dir, file));
  }
  if (change) {
    change(dir);
    stampVersions(dir);
    writeOfflineWorker(dir, offline);
  }
  return dir;
}

const edit = (dir: string, file: string, from: string | RegExp, to: string) => {
  const source = readFileSync(join(dir, file), 'utf8');
  const next = source.replace(from, to);
  if (next === source) throw new Error(`${file}: nothing to replace`);
  writeFileSync(join(dir, file), next);
};

// A build with a different title, stylesheet and place list, whose stylesheet
// keeps its hand-written ?v= so only the worker can tell the two apart.
function newerBuild(label: string) {
  return build((dir) => {
    edit(dir, 'sky-tonight.html', "<h1 class=\"title\">What's in the Sky Tonight?</h1>", `<h1 class="title">What's in the Sky Tonight? ${label}</h1>`);
    edit(dir, 'common.css', /$/, `\n.build-${label} { color: inherit; }\n`);
    edit(dir, 'sky-places.js', 'export const PLACES = [', `export const PLACES = ["Zzyzx ${label}|CN|31.2|121.5|229",`);
  });
}

const versionOf = (dir: string) => readFileSync(join(dir, 'sw.js'), 'utf8').match(/^const VERSION = '([^']+)';$/m)![1];
const filesOf = (dir: string) => offlineFiles(dir);
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

class Site {
  server?: ReturnType<typeof Bun.serve>;
  port = 0;
  handle: (request: Request) => Response | Promise<Response>;
  // Runs before each request; may answer it instead of the site.
  hook?: (request: Request) => Response | undefined | void;

  constructor(public root: string) {
    this.handle = createHandler(root);
    sites.push(this);
  }

  get origin() { return `http://127.0.0.1:${this.port}`; }

  // A port is an origin, with its own worker and stores, so no two sites may
  // share one, even after one of them has stopped.
  start() {
    const serve = (port: number) => Bun.serve({ hostname: '127.0.0.1', port, fetch: (request) => this.hook?.(request) ?? this.handle(request) });
    if (this.port) this.server = serve(this.port);
    else {
      for (this.server = serve(0); usedPorts.has(this.server.port!); this.server = serve(0)) this.server.stop(true);
      this.port = this.server.port!;
      usedPorts.add(this.port);
    }
    return this;
  }

  stop() {
    this.server?.stop(true);
    this.server = undefined;
  }

  deploy(root: string) {
    this.root = root;
    this.handle = createHandler(root);
  }

  open(path: string) { return chrome.open(this.origin + path, () => this.origin); }
}

// Polled while workers install and fail, so it only lists the stores' names:
// caches.open() would bring back a store the worker had just deleted.
const STATE = `(async () => {
  const registration = await navigator.serviceWorker.getRegistration('/sky-tonight');
  return {
    scope: registration?.scope ?? null,
    active: registration?.active?.state ?? null,
    waiting: registration?.waiting?.state ?? null,
    installing: registration?.installing?.state ?? null,
    controlled: Boolean(navigator.serviceWorker.controller),
    stores: (await caches.keys()).filter((name) => name.startsWith('sky-tonight-')),
  };
})()`;
type State = { scope: string | null; active: string | null; waiting: string | null; installing: string | null; controlled: boolean; stores: string[] };
const state = (page: Page) => page.evaluate<State>(STATE);
const complete = (dir: string) => [...filesOf(dir), '/__sky-offline__/complete'].sort();

// Waits until the worker for this build is active and its store marked
// complete, then checks the store holds this build's files and no others.
async function installed(page: Page, dir: string) {
  const store = `sky-tonight-${versionOf(dir)}`;
  const ready = await until(async () => {
    const now = await state(page);
    return now.active === 'activated' && await page.evaluate(`caches.match('/__sky-offline__/complete', { cacheName: ${JSON.stringify(store)} }).then(Boolean)`) && now;
  }, `the worker for ${dir} to be active with a complete store`, 20_000);
  expect(Object.keys(await storedHashes(page, store)).sort()).toEqual(complete(dir));
  return ready;
}

// The stored bytes, by URL, so a test can show the store holds one build.
const storedHashes = (page: Page, store: string) => page.evaluate<Record<string, string>>(`(async () => {
  const store = await caches.open(${JSON.stringify(store)});
  const hashes = {};
  for (const request of await store.keys()) {
    const url = new URL(request.url);
    const bytes = await (await store.match(request)).arrayBuffer();
    hashes[url.pathname + url.search] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return hashes;
})()`);

function expectStoreIsBuild(hashes: Record<string, string>, dir: string) {
  delete hashes['/__sky-offline__/complete'];
  expect(Object.keys(hashes).sort()).toEqual([...filesOf(dir)].sort());
  for (const url of filesOf(dir)) expect(hashes[url], url).toBe(sha256(readFileSync(join(dir, fileFor(url)))));
}

const text = (page: Page, id: string) => page.evaluate<string>(`document.getElementById(${JSON.stringify(id)})?.textContent ?? ''`);

// The forecast is filled in by the page script, so these are its leaf text.
async function forecastShown(page: Page) {
  await page.waitFor(`/% lit/.test(document.getElementById('moon-summary').textContent)`, 'the Moon line');
  expect(await page.evaluate(`document.querySelectorAll('#sky-list .sky-item, #sky-list .empty-list').length`)).toBeGreaterThan(0);
  expect(await page.evaluate(`document.querySelectorAll('.sky-item').length`)).toBeGreaterThan(0);
  expect(await text(page, 'sunset-time') + await text(page, 'polar-note')).toMatch(/\d:\d\d [ap]m|Sun/);
  expect(await text(page, 'meta-date')).toMatch(/\d{4}/);
}

async function searchTown(page: Page, query: string) {
  await page.evaluate(`document.getElementById('location-change').open = true`);
  await page.evaluate(`(() => { const input = document.getElementById('place-input'); input.value = ${JSON.stringify(query)}; input.dispatchEvent(new Event('input')); })()`);
  return page.waitFor<string>(`document.querySelector('#place-results .place-option strong')?.textContent || (/Could not load|No match/.test(document.getElementById('place-status').textContent) && document.getElementById('place-status').textContent)`, `results for ${query}`);
}

// Criterion A: everything a visitor can do on the page.
async function pageWorks(page: Page) {
  await forecastShown(page);

  const today = await page.evaluate("document.getElementById('date-input').value");
  const clock = await text(page, 'meta-time');
  await page.evaluate("document.getElementById('compare').click()");
  expect(await text(page, 'day-action')).toStartWith('Back to ');
  await page.evaluate("document.getElementById('compare').click()");
  expect(await text(page, 'meta-time')).toBe(clock);
  await page.evaluate("document.getElementById('night-vision').click()");
  expect(await page.evaluate("document.documentElement.classList.contains('night-vision')")).toBe(true);
  await page.evaluate("document.getElementById('night-vision').click()");
  await page.evaluate(`document.getElementById('date-next').click()`);
  await page.waitFor(`document.getElementById('date-input').value !== ${JSON.stringify(today)}`, 'Next day');
  await page.evaluate(`document.getElementById('date-prev').click()`);
  await page.waitFor(`document.getElementById('date-input').value === ${JSON.stringify(today)}`, 'Previous day');

  await page.evaluate(`document.getElementById('view-orbit').click()`);
  await page.waitFor(`document.getElementById('view-orbit').getAttribute('aria-pressed') === 'true'`, 'the orbit view');
  await page.evaluate(`document.getElementById('view-horizon').click()`);
  await page.waitFor(`document.getElementById('view-horizon').getAttribute('aria-pressed') === 'true'`, 'the horizon view');

  await page.evaluate(`document.querySelector('#sky-info-panel [data-guide-open]').click()`);
  await page.waitFor(`document.getElementById('page-guide').open`, 'the guide');
  expect(await text(page, 'guide-title')).toBe('How to find planets, stars and the Moon in tonight’s sky');
  await page.evaluate(`document.querySelector('#page-guide [data-guide-close]').click()`);
  await page.waitFor(`!document.getElementById('page-guide').open`, 'the guide to close');

  expect(await searchTown(page, 'Paris')).toBe('Paris');
  await page.evaluate(`document.querySelector('#place-results .place-option').click()`);
  await page.waitFor(`document.getElementById('location-label').textContent.startsWith('Paris')`, 'Paris as the location');
  await forecastShown(page);

  await page.evaluate(`document.getElementById('location-change').open = true`);
  await page.evaluate(`document.getElementById('latitude').value = '51.5'; document.getElementById('longitude').value = '-0.1'; document.getElementById('set-location').click()`);
  await page.waitFor(`document.getElementById('meta-location').textContent.includes('51.5°N')`, 'the manual location');
  expect(await text(page, 'location-source')).toBe('Manual coordinates · times in London time');
  await forecastShown(page);

  // print() would open a dialog; the card is what the button builds.
  await page.evaluate(`window.print = () => {}; document.getElementById('print-sky').click()`);
  expect(await page.evaluate(`document.querySelector('#sky-print-card h2')?.textContent`)).toBe('My sky tonight');
  expect(await page.evaluate(`document.querySelectorAll('#sky-print-card ol li').length`)).toBeGreaterThan(0);
  expect(await page.evaluate(`document.querySelector('#sky-print-card .print-meta').textContent`)).toContain('51.5°N');
  await page.evaluate(`document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);

  expect(page.failures).toEqual([]);
}

test.skipIf(!runs)('after one online visit, Sky Tonight opens and works with the server stopped', async () => {
  const dir = build();
  const site = new Site(dir).start();
  const page = await site.open('/sky-tonight');
  await forecastShown(page);
  const ready = await installed(page, dir);
  expect(ready.scope).toBe(`${site.origin}/sky-tonight`);
  expect(ready.controlled).toBe(false);
  expectStoreIsBuild(await storedHashes(page, `sky-tonight-${versionOf(dir)}`), dir);

  site.stop();
  await page.reload();
  expect((await state(page)).controlled).toBe(true);
  await pageWorks(page);

  for (const path of ['/sky-tonight', '/sky-tonight?utm_source=x']) {
    const tab = await site.open(path);
    expect(await tab.evaluate('location.pathname + location.search')).toBe(path);
    await forecastShown(tab);
    expect(tab.failures).toEqual([]);
    await tab.close();
  }

  const guide = await site.open('/sky-tonight#guide');
  await guide.waitFor(`document.getElementById('page-guide').open`, 'the guide from #guide');
  await forecastShown(guide);
  expect(guide.failures).toEqual([]);
  await guide.close();

  // Offline, the old addresses redirect as production does, query and all.
  for (const [path, landing] of [['/sky-tonight.html?x=1', '/sky-tonight?x=1'], ['/sky-tonight/', '/sky-tonight']]) {
    const tab = await site.open(path);
    await tab.waitFor(`location.pathname + location.search === ${JSON.stringify(landing)}`, `${path} to redirect`);
    await forecastShown(tab);
    expect(tab.failures).toEqual([]);
    await tab.close();
  }

  // The browser stops an idle worker; the open page loads the place list late.
  const late = await site.open('/sky-tonight');
  await forecastShown(late);
  await late.send('ServiceWorker.enable');
  await late.send('ServiceWorker.stopAllWorkers');
  expect(await searchTown(late, 'Lyon')).toBe('Lyon');
  expect(late.failures).toEqual([]);
  await late.close();

  // Another page in the same origin is never controlled.
  site.start();
  const home = await site.open('/');
  expect(await home.evaluate('Boolean(navigator.serviceWorker.controller)')).toBe(false);
  expect(await home.evaluate(`navigator.serviceWorker.getRegistration('/').then((registration) => registration?.scope ?? null)`)).toBe(null);
  await home.close();
  await page.close();
}, TIMEOUT);

test.skipIf(!runs)('a new build shows at once online, then replaces the old store', async () => {
  const a = build(), b = newerBuild('B');
  const site = new Site(a).start();
  const page = await site.open('/sky-tonight');
  await installed(page, a);
  await page.reload();
  expect((await state(page)).controlled).toBe(true);

  site.deploy(b);
  await page.reload();
  expect(await text(page, 'sky-tonight-header')).toContain('Sky Tonight? B');
  expect(await page.evaluate(`[...document.styleSheets].some((sheet) => [...sheet.cssRules].some((rule) => rule.selectorText === '.build-B'))`)).toBe(true);
  await forecastShown(page);
  expect(page.failures).toEqual([]);
  await until(async () => (await state(page)).waiting === 'installed', 'build B to be installed and waiting');

  // The old page keeps its worker until it closes; then B takes over.
  await page.close();
  const helper = await site.open('/robots.txt');
  const after = await until(async () => {
    const now = await state(helper);
    return now.active === 'activated' && !now.waiting && now.stores.join() === `sky-tonight-${versionOf(b)}` && now;
  }, 'build B to replace build A');
  expect(after.stores).not.toContain(`sky-tonight-${versionOf(a)}`);
  expectStoreIsBuild(await storedHashes(helper, `sky-tonight-${versionOf(b)}`), b);
  await helper.close();

  site.stop();
  const offline = await site.open('/sky-tonight');
  expect(await text(offline, 'sky-tonight-header')).toContain('Sky Tonight? B');
  expect(await offline.evaluate(`[...document.styleSheets].some((sheet) => [...sheet.cssRules].some((rule) => rule.selectorText === '.build-B'))`)).toBe(true);
  await forecastShown(offline);

  // The network comes back with another build and the browser restarts the
  // worker. The page opened from store B still gets B's place list, which
  // alone has "Zzyzx B", although the server now answers its URL with A's.
  site.deploy(a);
  site.start();
  await offline.send('ServiceWorker.enable');
  await offline.send('ServiceWorker.stopAllWorkers');
  expect(await searchTown(offline, 'Zzyzx')).toBe('Zzyzx B');
  expect(offline.failures).toEqual([]);
  await offline.close();
}, TIMEOUT);

test.skipIf(!runs)('a failing network or a deploy during install never leaves a mixed store', async () => {
  const a = build(), b = newerBuild('B'), c = newerBuild('C');
  const site = new Site(a).start();
  // fetch() from the worker; the page's own requests name a destination.
  const fromWorker = (request: Request) => request.headers.get('sec-fetch-dest') === 'empty';

  // One file fails while the first worker installs: nothing is kept.
  let failed = 0;
  site.hook = (request) => {
    if (fromWorker(request) && new URL(request.url).pathname === '/data.js') { failed += 1; return new Response('busy', { status: 503 }); }
  };
  const page = await site.open('/sky-tonight');
  await forecastShown(page);
  await until(() => failed > 0, 'the install to request data.js');
  await until(async () => { const now = await state(page); return !now.active && !now.installing && now.stores.length === 0; }, 'the failed install to leave nothing');

  // The next visit registers again and installs build A.
  site.hook = undefined;
  await page.reload();
  await installed(page, a);

  // Build B is deployed, and build C lands while B's worker is storing files.
  let swapped = false;
  site.deploy(b);
  site.hook = (request) => {
    if (!swapped && fromWorker(request) && new URL(request.url).pathname === '/sky-places.js') { swapped = true; site.deploy(c); }
  };
  await page.reload();
  await until(() => swapped, 'the deploy during install');
  await until(async () => { const now = await state(page); return !now.installing && now; }, 'B to finish installing');
  const kept = await state(page);
  expect(kept.waiting).toBe(null);
  expect(kept.active).toBe('activated');
  expect(kept.stores).toEqual([`sky-tonight-${versionOf(a)}`]);
  expectStoreIsBuild(await storedHashes(page, `sky-tonight-${versionOf(a)}`), a);

  // A later update check finds C and stores all of it.
  site.hook = undefined;
  await page.reload();
  await until(async () => (await state(page)).waiting === 'installed', 'build C to be installed');
  expectStoreIsBuild(await storedHashes(page, `sky-tonight-${versionOf(c)}`), c);
  await page.close();
}, TIMEOUT);

test.skipIf(!runs)('the kill switch removes an installed worker and its stores', async () => {
  const on = build();
  const off = build((dir) => edit(dir, 'sky-tonight.html', /\n\/\/ Offline support[^\n]*\n[^\n]*sky-offline\.js[^\n]*/, ''), { offline: false });
  const site = new Site(on).start();
  const page = await site.open('/sky-tonight');
  await installed(page, on);
  await page.reload();
  expect((await state(page)).controlled).toBe(true);

  site.deploy(off);
  await page.reload();
  await forecastShown(page);
  await until(async () => { const now = await state(page); return !now.scope && now.stores.length === 0; }, 'the worker and its stores to be gone');
  await page.close();

  site.stop();
  const offline = await chrome.open('about:blank', () => site.origin);
  expect(await offline.goto(`${site.origin}/sky-tonight`)).toMatch(/^net::ERR_/);
  await offline.close();
}, TIMEOUT);
