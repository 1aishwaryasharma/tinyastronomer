// Turns Sky Tonight's offline support off for every browser that has it
// (docs/adr/003-sky-tonight-offline.md). A browser fetches this as an update
// to the old worker, deletes the stores and unregisters. With no fetch
// handler, pages still open under it go to the network.

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('sky-tonight-')) await caches.delete(name);
  }
  await self.registration.unregister();
})()));
