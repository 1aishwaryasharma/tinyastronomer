// Registers the worker that lets Sky Tonight open without a connection
// (docs/adr/003-sky-tonight-offline.md). Where that fails (no support, private
// browsing, no storage), the page carries on exactly as it would without it.
export async function registerOfflineWorker(container = globalThis.navigator?.serviceWorker) {
  if (!container) return null;
  try {
    return await container.register('/sw.js', { scope: '/sky-tonight' });
  } catch {
    return null;
  }
}
