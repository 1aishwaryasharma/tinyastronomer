// Lets Sky Tonight open without a connection (docs/adr/003-sky-tonight-offline.md).
// tools/build-sky-offline.ts puts VERSION and FILES above this text.
//
// Network first: while the network answers, the page and its files come from
// it as if this worker were absent. Only a failed connection, never an HTTP
// status, opens the page from the store, and a page opened from the store
// gets every file from that same store, so it is always one build.

const PREFIX = 'sky-tonight-';
const STORE = `${PREFIX}${VERSION}`;
// Pages opened from the store, kept outside memory because the browser may
// stop this worker while such a page is still open.
const SERVED = `${PREFIX}clients`;
const PAGE = '/sky-tonight';
const ALIASES = ['/sky-tonight.html', '/sky-tonight/'];
const COMPLETE = '/__sky-offline__/complete';
const CLIENT = '/__sky-offline__/client/';

const clientModes = new Map();

// What to do with one request:
//   pass     leave it alone, as if there were no worker
//   page     the canonical page: network, or the store when unreachable
//   alias    a redirecting address: network, or the redirect when unreachable
//   store    a file for a page opened from the store
//   unknown  a stored file for a page this worker has no record of in memory
function route({ method, url, mode, range }, origin, clientMode) {
  const target = new URL(url);
  if (method !== 'GET' || range || target.origin !== origin || target.pathname.startsWith('/cdn-cgi/')) return 'pass';
  if (mode === 'navigate') {
    if (target.pathname === PAGE) return 'page';
    return ALIASES.includes(target.pathname) ? 'alias' : 'pass';
  }
  if (!FILES.includes(target.pathname + target.search)) return 'pass';
  if (clientMode === 'store') return 'store';
  return clientMode === 'network' ? 'pass' : 'unknown';
}

self.addEventListener('install', (event) => event.waitUntil(fill()));

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  // Lets the page request start while the worker boots.
  await self.registration.navigationPreload?.enable();
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== STORE) await caches.delete(name);
  }
})()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const decision = route({ method: request.method, url: request.url, mode: request.mode, range: request.headers.has('range') },
    self.location.origin, clientModes.get(event.clientId));
  if (decision === 'pass') {
    if (request.mode === 'navigate' && event.resultingClientId) clientModes.set(event.resultingClientId, 'network');
    return;
  }
  if (decision === 'page') event.respondWith(openPage(event));
  else if (decision === 'alias') event.respondWith(openAlias(event));
  else if (decision === 'store') event.respondWith(fromStore(request));
  else event.respondWith(fromUnknownClient(event));
});

// All or nothing: a store is used only once every file is in it and the site
// still serves this worker's version, so a deploy landing mid-way fails the
// install, and the browser retries with the new worker on a later visit.
async function fill() {
  if (await stored(PAGE)) return;
  await caches.delete(STORE);
  const store = await caches.open(STORE);
  try {
    const results = await Promise.allSettled(FILES.map(async (url) => {
      const response = await fetch(url, { cache: 'no-cache', redirect: 'error' });
      if (!response.ok || response.type !== 'basic') throw new Error(`${url} answered ${response.status}`);
      await store.put(url, response);
    }));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    if (await liveVersion() !== VERSION) throw new Error('The site changed while Sky Tonight was being stored');
    await store.put(COMPLETE, new Response(VERSION));
  } catch (error) {
    await caches.delete(STORE);
    throw error;
  }
}

async function liveVersion() {
  const response = await fetch(self.location.href, { cache: 'no-store' });
  return (await response.text()).match(/^const VERSION = '([^']+)';$/m)?.[1] ?? null;
}

async function stored(url) {
  if (!(await caches.has(STORE))) return undefined;
  const store = await caches.open(STORE);
  if (!(await store.match(COMPLETE))) return undefined;
  return store.match(url, { ignoreVary: true });
}

// The preloaded response if the browser started one, else a fetch. Either
// rejects only when the connection fails.
async function network(event) {
  return (await event.preloadResponse) || fetch(event.request);
}

async function openPage(event) {
  try {
    const response = await network(event);
    if (event.resultingClientId) clientModes.set(event.resultingClientId, 'network');
    return response;
  } catch (error) {
    const page = await stored(PAGE);
    if (!page) throw error;
    const id = event.resultingClientId;
    if (id) {
      clientModes.set(id, 'store');
      await (await caches.open(SERVED)).put(CLIENT + encodeURIComponent(id), new Response(VERSION));
      event.waitUntil(forgetClosedClients(id));
    }
    return page;
  }
}

async function openAlias(event) {
  try {
    return await network(event);
  } catch (error) {
    if (!(await stored(PAGE))) throw error;
    return Response.redirect(new URL(PAGE + new URL(event.request.url).search, self.location.origin).href, 301);
  }
}

async function fromStore(request) {
  return (await stored(request.url)) || fetch(request);
}

// After a restart this worker no longer remembers how a page was opened, and
// Safari can report a page's id differently from its navigation's. A page
// recorded as opened from the store keeps getting the store, even when the
// network is back with a newer build. Any other page gets the network, and
// the stored copy of that exact URL only when the connection fails.
async function fromUnknownClient(event) {
  const { request, clientId } = event;
  if (clientId && await caches.has(SERVED) && await (await caches.open(SERVED)).match(CLIENT + encodeURIComponent(clientId))) {
    clientModes.set(clientId, 'store');
    return fromStore(request);
  }
  try {
    return await fetch(request);
  } catch (error) {
    const response = await stored(request.url);
    if (response) return response;
    throw error;
  }
}

async function forgetClosedClients(keep) {
  const served = await caches.open(SERVED);
  for (const key of await served.keys()) {
    const id = decodeURIComponent(new URL(key.url).pathname.slice(CLIENT.length));
    if (id !== keep && !(await self.clients.get(id))) await served.delete(key);
  }
}
