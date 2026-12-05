// The pieces of Sky Tonight's offline support that need no browser: the
// reference walker, the version, the generated worker run in a stand-in
// worker scope, the kill switch, the registration, and guards on the
// committed files. sky-offline-browser.test.ts proves the whole in Chrome.
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fileFor, KILL_SWITCH, OFFLINE_ENABLED, offlineBytes, offlineFiles, offlineVersion, offlineWorker, PAGE, scriptReferences, WORKER_FILE, writeOfflineWorker,
} from './tools/build-sky-offline.ts';
import { moduleHash, VERSIONED_MODULES } from './tools/stamp-module-versions.ts';
import { registerOfflineWorker } from './public/sky-offline.js';

const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const KB = 1024;

function tree(files: Record<string, string | undefined>) {
  const dir = mkdtempSync(join(tmpdir(), 'sky-offline-'));
  for (const [name, text] of Object.entries(files)) {
    if (text === undefined) continue;
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

const PAGE_HTML = `<!DOCTYPE html><html><head>
<link rel="canonical" href="https://example.com/sky-tonight">
<link rel="icon" href="icon.svg?v=1" type="image/svg+xml">
<link rel="preload" href="fonts/a.woff2" as="font" crossorigin>
<link rel="stylesheet" href="site.css?v=2">
<!-- <script src="commented-out.js"></script> -->
<meta property="og:image" content="https://example.com/og.png">
<style>.x { background: url('img/inline.png'); }</style>
</head><body><a href="/elsewhere">elsewhere</a>
<script type="module">
import { a } from './a.js?v=3';
// import('./not-this.js')
const later = () => import('./lazy.js?v=4');
const text = "import x from './not-a-file.js'";
</script>
<script type="module" src="guide.js?v=5"></script>
</body></html>`;

const FAKE_SITE = {
  'sky-tonight.html': PAGE_HTML,
  'icon.svg': '<svg/>',
  'fonts/a.woff2': 'a',
  'fonts/b.woff2': 'b',
  'site.css': "@import 'more.css';\n@font-face { src: url(\"fonts/b.woff2\") format('woff2'); }\n.y { background: url(data:image/png;base64,AA==); }",
  'more.css': '.z { background: url(img/z.png); }',
  'img/inline.png': 'p',
  'img/z.png': 'z',
  'a.js': "import { b } from './lib/b.js';\nexport { c } from './c.js?v=6';\nexport const a = 1;",
  'lib/b.js': "import '../side.js';\nexport const b = 1;",
  'c.js': 'export const c = 1;',
  'side.js': '',
  'lazy.js': 'export default 1;',
  'guide.js': '',
  '_headers': "/*\n  Content-Security-Policy: default-src 'self'\n",
};

describe('the reference walker', () => {
  test('finds every file the page requests, under the URL it requests', () => {
    expect(offlineFiles(tree(FAKE_SITE))).toEqual([
      '/sky-tonight',
      '/a.js?v=3',
      '/c.js?v=6',
      '/fonts/a.woff2',
      '/fonts/b.woff2',
      '/guide.js?v=5',
      '/icon.svg?v=1',
      '/img/inline.png',
      '/img/z.png',
      '/lazy.js?v=4',
      '/lib/b.js',
      '/more.css',
      '/side.js',
      '/site.css?v=2',
    ]);
  });

  test('maps URLs to files', () => {
    expect(fileFor(PAGE)).toBe('sky-tonight.html');
    expect(fileFor('/vendor/x.min.js')).toBe('vendor/x.min.js');
    expect(fileFor('/common.css?v=1')).toBe('common.css');
    expect(fileFor('/assets/a%20b.png')).toBe('assets/a b.png');
  });

  test('refuses what it cannot store', () => {
    expect(() => offlineFiles(tree({ ...FAKE_SITE, 'lazy.js': undefined }))).toThrow('/lazy.js?v=4 is referenced by Sky Tonight');
    expect(() => offlineFiles(tree({ ...FAKE_SITE, 'side.js': "import 'https://cdn.example/x.js';" }))).toThrow('not a path');
    expect(() => offlineFiles(tree({ ...FAKE_SITE, 'more.css': '.z { background: url(https://cdn.example/z.png); }' }))).toThrow('another origin');
    expect(() => scriptReferences('const name = "./x.js"; import(name);')).toThrow('computed import()');
    expect(scriptReferences("import a from './a.js';\nexport * from \"./b.js\";\nimport('./c.js?v=1');")).toEqual(['./a.js', './b.js', './c.js?v=1']);
  });
});

describe('the worker version', () => {
  test('changes with the bytes of any stored file, the headers or the worker code, and nothing else', () => {
    const dir = tree(FAKE_SITE);
    const version = () => offlineVersion(dir, offlineFiles(dir));
    const first = version();
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    writeFileSync(join(dir, 'unrelated.js'), 'changed');
    expect(version()).toBe(first);
    for (const file of ['sky-tonight.html', 'fonts/b.woff2', 'lib/b.js', '_headers']) {
      const original = readFileSync(join(dir, file), 'utf8');
      writeFileSync(join(dir, file), `${original} `);
      expect(version(), file).not.toBe(first);
      writeFileSync(join(dir, file), original);
      expect(version()).toBe(first);
    }
    // A CRLF checkout deploys the same LF bytes, so it is the same version.
    writeFileSync(join(dir, 'a.js'), FAKE_SITE['a.js'].replaceAll('\n', '\r\n'));
    expect(version()).toBe(first);
  });

  test('the generated worker lists the files and the version above the worker code', () => {
    const dir = tree(FAKE_SITE);
    const source = offlineWorker(dir, true);
    expect(source).toContain(`const VERSION = '${offlineVersion(dir, offlineFiles(dir))}';`);
    expect(source).toContain("  '/lazy.js?v=4',\n");
    expect(source).toEndWith(readFileSync(fileURLToPath(new URL('./tools/sky-offline-worker.js', import.meta.url)), 'utf8'));
    expect(writeOfflineWorker(dir, true)).toBe(true);
    expect(writeOfflineWorker(dir, true)).toBe(false);
    expect(readFileSync(join(dir, WORKER_FILE), 'utf8')).toBe(source);
    expect(offlineWorker(dir, false)).toEndWith(readFileSync(KILL_SWITCH, 'utf8'));
    expect(offlineWorker(dir, false)).not.toContain('const VERSION');
  });
});

// A stand-in for the worker scope: an in-memory CacheStorage, a scripted
// network, and events that record what the worker answered.
const ORIGIN = 'https://sky.test';
const FILES = ['/sky-tonight', '/common.css?v=1', '/data.js', '/sky-places.js?v=abc'];

function cacheStorage() {
  const stores = new Map<string, Map<string, { body: ArrayBuffer; init: ResponseInit }>>();
  const key = (input: string | Request) => new URL(typeof input === 'string' ? input : input.url, `${ORIGIN}/sw.js`).href;
  const cache = (entries: Map<string, { body: ArrayBuffer; init: ResponseInit }>) => ({
    async put(input: string | Request, response: Response) {
      entries.set(key(input), { body: await response.arrayBuffer(), init: { status: response.status, headers: response.headers } });
    },
    async match(input: string | Request) {
      const entry = entries.get(key(input));
      return entry && new Response(entry.body.slice(0), entry.init);
    },
    async keys() { return [...entries.keys()].map((url) => new Request(url)); },
    async delete(input: string | Request) { return entries.delete(key(input)); },
  });
  return {
    stores,
    async has(name: string) { return stores.has(name); },
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      return cache(stores.get(name)!);
    },
    async delete(name: string) { return stores.delete(name); },
    async keys() { return [...stores.keys()]; },
  };
}

type Network = (url: string, init?: RequestInit) => Promise<Response>;

function workerScope(source: string, network: Network) {
  const listeners: Record<string, (event: any) => void> = {};
  const caches = cacheStorage();
  const calls = { skipWaiting: 0, unregister: 0, preload: 0 };
  const live = new Set<string>();
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (type: string, listener: (event: any) => void) => { listeners[type] = listener; },
    skipWaiting: async () => { calls.skipWaiting += 1; },
    registration: { navigationPreload: { enable: async () => { calls.preload += 1; } }, unregister: async () => { calls.unregister += 1; return true; } },
    clients: { get: async (id: string) => (live.has(id) ? { id } : undefined) },
  };
  const fetch = (input: string | Request, init?: RequestInit) => network(new URL(typeof input === 'string' ? input : input.url, ORIGIN).href, init);
  const exports = new Function('self', 'caches', 'fetch', `${source}\n;return typeof route === 'function' ? { route } : {};`)(self, caches, fetch);

  async function extendable(type: string) {
    const waits: Promise<unknown>[] = [];
    listeners[type]({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    await Promise.all(waits);
  }

  // Resolves with the worker's answer, or undefined when it left the request alone.
  async function request(url: string, { mode = 'cors', clientId = '', resultingClientId = '', method = 'GET', headers = {} as Record<string, string> } = {}) {
    let answer: Promise<Response> | undefined;
    const waits: Promise<unknown>[] = [];
    listeners.fetch({
      request: new Request(new URL(url, ORIGIN), { method, headers }),
      clientId,
      resultingClientId,
      preloadResponse: Promise.resolve(undefined),
      respondWith: (response: Promise<Response>) => { answer = response; },
      waitUntil: (promise: Promise<unknown>) => waits.push(promise),
    });
    if (answer === undefined) return undefined;
    const response = await answer;
    await Promise.all(waits);
    return response;
  }

  return { ...exports, caches, calls, live, listeners, extendable, request, self };
}

// Request objects cannot carry mode: 'navigate', so the scope reads mode
// from this wrapper instead.
function navigationAware(scope: ReturnType<typeof workerScope>) {
  const fetchListener = scope.listeners.fetch;
  scope.listeners.fetch = (event: any) => {
    const navigate = event.resultingClientId !== '';
    const request = new Proxy(event.request, { get: (target, property) => (property === 'mode' && navigate ? 'navigate' : Reflect.get(target, property, target)) });
    fetchListener({ ...event, request });
  };
  return scope;
}

const workerSource = (files = FILES, version = 'v1') =>
  `const VERSION = '${version}';\nconst FILES = ${JSON.stringify(files)};\n${readFileSync(fileURLToPath(new URL('./tools/sky-offline-worker.js', import.meta.url)), 'utf8')}`;

// The deployed site as the network sees it: every file names its build.
// Setting a path in down makes its connection fail; in status, its answer.
function site(build: string) {
  const network: Network & { build: string; offline: boolean; down: Set<string>; status: Record<string, number>; onFetch: (url: string) => void } = Object.assign(async (url: string) => {
    network.onFetch(url);
    const path = new URL(url).pathname + new URL(url).search;
    if (network.offline || network.down.has(path)) throw new TypeError('Failed to fetch');
    const body = new URL(url).pathname === '/sw.js' ? `const VERSION = '${network.build}';\n` : `${path} from ${network.build}`;
    // A same-origin answer, as the browser types it.
    return Object.defineProperty(new Response(body, { status: network.status[path] ?? 200 }), 'type', { value: 'basic' });
  }, { build, offline: false, down: new Set<string>(), status: {}, onFetch: () => {} });
  return network;
}

async function installedScope(build = 'v1') {
  const network = site(build);
  const scope = navigationAware(workerScope(workerSource(FILES, build), network));
  await scope.extendable('install');
  await scope.extendable('activate');
  return { scope, network };
}

describe('the request routing decision', () => {
  const { route } = workerScope(workerSource(), site('v1'));
  const decide = (url: string, { method = 'GET', mode = 'cors', range = false } = {}, client?: string) => route({ method, url: new URL(url, ORIGIN).href, mode, range }, ORIGIN, client);

  test('opens the canonical page and its two aliases network first', () => {
    expect(decide('/sky-tonight', { mode: 'navigate' })).toBe('page');
    expect(decide('/sky-tonight?utm_source=x', { mode: 'navigate' })).toBe('page');
    expect(decide('/sky-tonight.html', { mode: 'navigate' })).toBe('alias');
    expect(decide('/sky-tonight/', { mode: 'navigate' })).toBe('alias');
  });

  test('leaves every other request alone', () => {
    for (const path of ['/sky-tonight-later', '/sky-tonight/more', '/sky-tonightx']) expect(decide(path, { mode: 'navigate' }), path).toBe('pass');
    expect(decide('/sky-tonight', { mode: 'navigate', method: 'POST' })).toBe('pass');
    expect(decide('/data.js', { method: 'HEAD' }, 'store')).toBe('pass');
    expect(decide('/data.js', { range: true }, 'store')).toBe('pass');
    expect(decide('https://elsewhere.test/data.js', {}, 'store')).toBe('pass');
    expect(decide('/cdn-cgi/scripts/x.js', {}, 'store')).toBe('pass');
    expect(decide('/cdn-cgi/scripts/x.js', { mode: 'navigate' })).toBe('pass');
  });

  test('serves a stored file only under its exact URL', () => {
    expect(decide('/sky-places.js?v=abc', {}, 'store')).toBe('store');
    expect(decide('/sky-places.js?v=other', {}, 'store')).toBe('pass');
    expect(decide('/sky-places.js', {}, 'store')).toBe('pass');
    expect(decide('/common.css?v=1', {}, 'store')).toBe('store');
  });

  test('leaves a page opened from the network alone, and looks up a page it has no record of', () => {
    expect(decide('/data.js', {}, 'network')).toBe('pass');
    expect(decide('/data.js', {}, undefined)).toBe('unknown');
    expect(decide('/not-stored.js', {}, undefined)).toBe('pass');
  });
});

describe('the worker', () => {
  test('stores every file and marks the store complete', async () => {
    const { scope } = await installedScope();
    const store = scope.caches.stores.get('sky-tonight-v1')!;
    expect([...store.keys()].map((url) => url.slice(ORIGIN.length)).sort()).toEqual([...FILES, '/__sky-offline__/complete'].sort());
    expect(scope.calls.preload).toBe(1);
  });

  test('keeps nothing when one file fails, answers an error status, or the site changes during install', async () => {
    const unreachable = site('v1'), failing = site('v1'), deployed = site('v1');
    unreachable.down.add('/data.js');
    failing.status['/data.js'] = 503;
    deployed.onFetch = (url) => { if (url.endsWith('/sky-places.js?v=abc')) deployed.build = 'v2'; };
    for (const [network, reason] of [[unreachable, 'Failed to fetch'], [failing, '/data.js answered 503'], [deployed, 'The site changed']] as const) {
      const scope = workerScope(workerSource(), network);
      await expect(scope.extendable('install')).rejects.toThrow(reason);
      expect([...scope.caches.stores.keys()]).toEqual([]);
    }
  });

  test('a later install of the same build reuses its complete store', async () => {
    const { scope, network } = await installedScope();
    network.offline = true;
    await scope.extendable('install');
    expect(scope.caches.stores.has('sky-tonight-v1')).toBe(true);
  });

  test('fetches without following redirects and without a stale HTTP cache', async () => {
    const seen: RequestInit[] = [];
    const network = site('v1');
    const scope = workerScope(workerSource(), (url, init) => { seen.push(init ?? {}); return network(url); });
    await scope.extendable('install');
    expect(seen.slice(0, FILES.length).every((init) => init.redirect === 'error' && init.cache === 'no-cache')).toBe(true);
    expect(seen.at(-1)!.cache).toBe('no-store');
  });

  test('deletes older stores when it activates, and only its own', async () => {
    const { scope } = await installedScope();
    await scope.caches.open('sky-tonight-old');
    await scope.caches.open('sky-tonight-clients');
    await scope.caches.open('another-feature');
    await scope.extendable('activate');
    expect([...scope.caches.stores.keys()].sort()).toEqual(['another-feature', 'sky-tonight-v1']);
  });

  test('online, the page and its files come from the network', async () => {
    const { scope } = await installedScope();
    const page = await scope.request('/sky-tonight', { resultingClientId: 'tab' });
    expect(await page!.text()).toBe('/sky-tonight from v1');
    expect(await scope.request('/data.js', { clientId: 'tab' })).toBeUndefined();
  });

  test('a network answer is used whatever its status', async () => {
    const { scope, network } = await installedScope();
    network.status['/sky-tonight'] = 503;
    expect((await scope.request('/sky-tonight', { resultingClientId: 'tab' }))!.status).toBe(503);
  });

  test('offline, the page and its files come from the store, even once the network is back', async () => {
    const { scope, network } = await installedScope();
    network.offline = true;
    const page = await scope.request('/sky-tonight?utm_source=x', { resultingClientId: 'tab' });
    expect(await page!.text()).toBe('/sky-tonight from v1');
    network.offline = false;
    network.build = 'v2';
    expect(await (await scope.request('/data.js', { clientId: 'tab' }))!.text()).toBe('/data.js from v1');
    expect(await scope.request('/elsewhere.js', { clientId: 'tab' })).toBeUndefined();
  });

  test('a restarted worker still serves a page opened from the store from that store', async () => {
    const { scope, network } = await installedScope();
    network.offline = true;
    scope.live.add('tab');
    await scope.request('/sky-tonight', { resultingClientId: 'tab' });
    // A new worker instance over the same storage has no memory of the tab.
    const restarted = navigationAware(workerScope(workerSource(), network));
    for (const [name, entries] of scope.caches.stores) restarted.caches.stores.set(name, entries);
    network.offline = false;
    network.build = 'v2';
    expect(await (await restarted.request('/sky-places.js?v=abc', { clientId: 'tab' }))!.text()).toBe('/sky-places.js?v=abc from v1');
    // A page it never opened gets the network, and the store only offline.
    expect(await (await restarted.request('/sky-places.js?v=abc', { clientId: 'other' }))!.text()).toBe('/sky-places.js?v=abc from v2');
    network.offline = true;
    expect(await (await restarted.request('/sky-places.js?v=abc', { clientId: 'other' }))!.text()).toBe('/sky-places.js?v=abc from v1');
  });

  test('forgets pages that have closed', async () => {
    const { scope, network } = await installedScope();
    network.offline = true;
    await scope.request('/sky-tonight', { resultingClientId: 'closed' });
    scope.live.add('open');
    await scope.request('/sky-tonight', { resultingClientId: 'open' });
    expect([...scope.caches.stores.get('sky-tonight-clients')!.keys()].map((url) => url.slice(ORIGIN.length))).toEqual(['/__sky-offline__/client/open']);
  });

  test('offline, the old addresses redirect to the page, keeping the query', async () => {
    const { scope, network } = await installedScope();
    network.offline = true;
    for (const path of ['/sky-tonight.html?x=1', '/sky-tonight/?x=1']) {
      const response = await scope.request(path, { resultingClientId: 'tab' });
      expect(response!.status).toBe(301);
      expect(response!.headers.get('location')).toBe(`${ORIGIN}/sky-tonight?x=1`);
    }
  });

  test('with nothing stored, a failed connection fails as it would without the worker', async () => {
    const network = site('v1');
    network.offline = true;
    const scope = navigationAware(workerScope(workerSource(), network));
    await expect(scope.request('/sky-tonight', { resultingClientId: 'tab' })).rejects.toThrow('Failed to fetch');
    await expect(scope.request('/sky-tonight.html', { resultingClientId: 'tab' })).rejects.toThrow('Failed to fetch');
  });

  test('ignores a store that is not marked complete', async () => {
    const { scope, network } = await installedScope();
    await (await scope.caches.open('sky-tonight-v1')).delete('/__sky-offline__/complete');
    network.offline = true;
    await expect(scope.request('/sky-tonight', { resultingClientId: 'tab' })).rejects.toThrow('Failed to fetch');
  });
});

describe('the kill switch', () => {
  test('takes over at once, deletes only its stores and unregisters', async () => {
    const scope = workerScope(readFileSync(KILL_SWITCH, 'utf8'), site('v1'));
    await scope.caches.open('sky-tonight-abc');
    await scope.caches.open('sky-tonight-clients');
    await scope.caches.open('another-feature');
    scope.listeners.install({});
    expect(scope.calls.skipWaiting).toBe(1);
    await scope.extendable('activate');
    expect([...scope.caches.stores.keys()]).toEqual(['another-feature']);
    expect(scope.calls.unregister).toBe(1);
    expect(scope.listeners.fetch).toBeUndefined();
  });
});

describe('registration', () => {
  test('registers the worker for the Sky Tonight page only', async () => {
    const calls: unknown[][] = [];
    const registration = {};
    expect(await registerOfflineWorker({ register: async (...args: unknown[]) => { calls.push(args); return registration; } } as never)).toBe(registration);
    expect(calls).toEqual([['/sw.js', { scope: '/sky-tonight' }]]);
  });

  test('without support, storage or permission, the page carries on', async () => {
    expect(await registerOfflineWorker(undefined)).toBe(null);
    expect(await registerOfflineWorker({ register: async () => { throw new DOMException('denied', 'SecurityError'); } } as never)).toBe(null);
    expect(await registerOfflineWorker({ register: () => { throw new TypeError('no'); } } as never)).toBe(null);
  });
});

describe('the committed worker', () => {
  test('is generated from the current files', () => {
    const committed = readFileSync(join(PUBLIC, WORKER_FILE), 'utf8');
    expect(committed === offlineWorker(PUBLIC), 'public/sw.js is out of date: run bun tools/stamp-module-versions.ts').toBe(true);
  });

  test('is switched on, and the page registers it after load', () => {
    const page = readFileSync(join(PUBLIC, 'sky-tonight.html'), 'utf8');
    const registers = /addEventListener\('load', \(\) => import\('\.\/sky-offline\.js\?v=[0-9a-f]+'\)\.then\(\(offline\) => offline\.registerOfflineWorker\(\)\)\.catch\(\(\) => \{\}\), \{ once: true \}\);/.test(page);
    expect(registers, 'sky-tonight.html must import sky-offline.js exactly while OFFLINE_ENABLED is true').toBe(OFFLINE_ENABLED);
  });

  test('stores files that exist, never itself, a redirect or another page', () => {
    const files = offlineFiles(PUBLIC);
    expect(files[0]).toBe(PAGE);
    for (const url of files) expect(statSync(join(PUBLIC, fileFor(url))).isFile(), url).toBe(true);
    for (const url of ['/sw.js', '/sky-tonight.html', '/sky-tonight/', '/', '/index.html', '/common.bundle.js']) expect(files).not.toContain(url);
    expect(files).toContain('/sky-places.js?v=' + moduleHash(readFileSync(join(PUBLIC, 'sky-places.js'))));
  });

  test('every lazily imported module carries its content hash', () => {
    const lazy: string[] = [];
    const page = readFileSync(join(PUBLIC, 'sky-tonight.html'), 'utf8');
    const scripts = [...page.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((match) => match[1]);
    for (const url of offlineFiles(PUBLIC).filter((url) => /\.js(?:\?|$)/.test(url))) scripts.push(readFileSync(join(PUBLIC, fileFor(url)), 'utf8'));
    for (const source of scripts) {
      for (const entry of new Bun.Transpiler({ loader: 'js' }).scanImports(source)) if (entry.kind === 'dynamic-import') lazy.push(entry.path);
    }
    expect(lazy.sort()).toEqual([expect.stringMatching(/^\.\/sky-offline\.js\?v=/), expect.stringMatching(/^\.\/sky-places\.js\?v=/)]);
    for (const specifier of lazy) {
      const [file, version] = specifier.slice(2).split('?v=');
      expect(VERSIONED_MODULES, file).toContain(file);
      expect(version, `${specifier}: run bun tools/stamp-module-versions.ts`).toBe(moduleHash(readFileSync(join(PUBLIC, file))));
    }
  });

  // Measured at 1,498 KB in 20 files, the place list (930 KB) being most of
  // it. The ceiling is a budget, so a new import cannot grow every visitor's
  // store unnoticed: raise it on purpose or not at all.
  test('the store stays under 1,700 KB', () => {
    expect(offlineBytes(PUBLIC)).toBeLessThan(1700 * KB);
  });

  test('the policy allows the worker without loosening anything', () => {
    const policy = readFileSync(join(PUBLIC, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)![1];
    expect(policy).toContain("worker-src 'self';");
    expect(policy).toContain("default-src 'self';");
    expect(policy).not.toMatch(/(^|\s)'unsafe-eval'/);
    expect(policy).not.toMatch(/script-src[^;]*(?:'unsafe-inline'|https?:)/);
  });
});
