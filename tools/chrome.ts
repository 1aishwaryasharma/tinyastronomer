// Drives a real Chrome over the DevTools protocol with Bun's built-in
// WebSocket, so browser tests need no dependency. Used by
// sky-offline-browser.test.ts.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

// CHROME_PATH first, then the usual installs: Google Chrome on GitHub's
// Ubuntu image, then Chrome for Testing as Playwright caches it.
export function findChrome(): string | null {
  const playwright = [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')].flatMap((cache) => {
    if (!existsSync(cache)) return [];
    return readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse().flatMap((name) => [
      join(cache, name, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
      join(cache, name, 'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
      join(cache, name, 'chrome-linux64/chrome'),
      join(cache, name, 'chrome-linux/chrome'),
    ]);
  });
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...playwright,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  return candidates.find((path) => path && existsSync(path)) ?? null;
}

export async function until<T>(check: () => T | Promise<T>, what: string, timeout = 15_000): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: unknown;
  for (;;) {
    try {
      const value = await check();
      if (value) return value;
      last = value;
    } catch (error) {
      last = error;
    }
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what} (last: ${last instanceof Error ? last.message : JSON.stringify(last)})`);
    await Bun.sleep(25);
  }
}

type Message = { id?: number; method?: string; params?: any; result?: any; error?: { message: string }; sessionId?: string };

class Connection {
  #socket: WebSocket;
  #next = 1;
  #pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; method: string }>();
  #listeners = new Set<(message: Message) => void>();

  constructor(socket: WebSocket) {
    this.#socket = socket;
    socket.onmessage = (event) => {
      const message: Message = JSON.parse(String(event.data));
      if (message.id !== undefined) {
        const waiting = this.#pending.get(message.id);
        this.#pending.delete(message.id);
        if (message.error) waiting?.reject(new Error(`${waiting.method}: ${message.error.message}`));
        else waiting?.resolve(message.result);
        return;
      }
      for (const listener of this.#listeners) listener(message);
    };
  }

  static async open(url: string) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    return new Connection(socket);
  }

  send(method: string, params: object = {}, sessionId?: string): Promise<any> {
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject, method });
      this.#socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  listen(listener: (message: Message) => void) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  close() { this.#socket.close(); }
}

export class Page {
  // Same-origin requests that failed or answered 4xx/5xx, and page errors.
  failures: string[] = [];
  #requests = new Map<string, string>();

  constructor(readonly connection: Connection, readonly targetId: string, readonly sessionId: string, readonly origin: () => string) {
    connection.listen((message) => {
      if (message.sessionId !== sessionId) return;
      const { method, params } = message;
      if (method === 'Network.requestWillBeSent') this.#requests.set(params.requestId, params.request.url);
      if (method === 'Network.loadingFailed' && params.errorText !== 'net::ERR_ABORTED') {
        const url = this.#requests.get(params.requestId) ?? '';
        if (url.startsWith(this.origin())) this.failures.push(`${url} ${params.errorText}`);
      }
      if (method === 'Network.responseReceived' && params.response.status >= 400 && params.response.url.startsWith(this.origin())) {
        this.failures.push(`${params.response.url} ${params.response.status}`);
      }
      if (method === 'Runtime.exceptionThrown') this.failures.push(`exception: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
      if (method === 'Log.entryAdded' && params.entry.level === 'error' && params.entry.source !== 'network') this.failures.push(`log: ${params.entry.text}`);
    });
  }

  send(method: string, params: object = {}) { return this.connection.send(method, params, this.sessionId); }

  async evaluate<T = any>(expression: string): Promise<T> {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  waitFor<T = any>(expression: string, what = expression, timeout?: number): Promise<T> {
    return until(() => this.evaluate<T>(expression), what, timeout);
  }

  #loaded() {
    return new Promise<void>((resolve) => {
      const stop = this.connection.listen((message) => {
        if (message.sessionId === this.sessionId && message.method === 'Page.loadEventFired') { stop(); resolve(); }
      });
    });
  }

  // Resolves once the new document has loaded, or with Chrome's error text
  // when there was no document to load.
  async goto(url: string): Promise<string | null> {
    const loaded = this.#loaded();
    const { errorText } = await this.send('Page.navigate', { url });
    if (errorText) return errorText;
    await loaded;
    return null;
  }

  async reload() {
    const loaded = this.#loaded();
    await this.send('Page.reload');
    await loaded;
  }

  close() { return this.connection.send('Target.closeTarget', { targetId: this.targetId }); }
}

export class Chrome {
  constructor(readonly connection: Connection, readonly process: ReturnType<typeof Bun.spawn>, readonly profile: string) {}

  // env adds to the browser's environment; TZ there sets its time zone.
  static async launch(path: string, env: Record<string, string> = {}, options: { softwareGL?: boolean } = {}) {
    const profile = mkdtempSync(join(tmpdir(), 'chrome-profile-'));
    const process = Bun.spawn([
      path,
      '--headless=new',
      // Hosted Linux runners have no GPU for the 3D studies.
      ...(options.softwareGL ? ['--use-angle=swiftshader'] : []),
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--metrics-recording-only',
      '--password-store=basic',
      '--use-mock-keychain',
      // GitHub's Ubuntu runners do not allow Chrome's sandbox.
      ...(globalThis.process.platform === 'linux' ? ['--no-sandbox'] : []),
      'about:blank',
    ], { stdout: 'ignore', stderr: 'ignore', env: { ...globalThis.process.env, ...env } });
    const portFile = join(profile, 'DevToolsActivePort');
    const [port, path_] = await until(() => existsSync(portFile) && readFileSync(portFile, 'utf8').trim().split('\n').length === 2 && readFileSync(portFile, 'utf8').trim().split('\n'), 'Chrome to start', 30_000) as string[];
    const connection = await Connection.open(`ws://127.0.0.1:${port}${path_}`);
    return new Chrome(connection, process, profile);
  }

  async open(url: string, origin: () => string): Promise<Page> {
    const { targetId } = await this.connection.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.connection.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this.connection, targetId, sessionId, origin);
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable'].map((method) => page.send(method)));
    if (url !== 'about:blank') await page.goto(url);
    return page;
  }

  async close() {
    this.connection.close();
    this.process.kill();
    await this.process.exited;
    rmSync(this.profile, { recursive: true, force: true });
  }
}
