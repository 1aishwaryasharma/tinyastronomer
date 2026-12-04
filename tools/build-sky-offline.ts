// Writes public/sw.js, the worker that lets Sky Tonight open without a
// connection. The files it stores are found by walking what sky-tonight.html
// references, under the exact URLs the page requests, and its version is a
// hash of their bytes, so any content change ships a new worker.
// bun tools/stamp-module-versions.ts runs it after stamping, so that stays the
// one command to run after editing Sky Tonight. Alone: bun tools/build-sky-offline.ts
// See docs/adr/003-sky-tonight-offline.md.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The rollback: set to false, delete the sky-offline.js import from
// sky-tonight.html and run bun tools/stamp-module-versions.ts. sw.js then
// becomes the kill switch, which deletes the stores and unregisters itself.
export const OFFLINE_ENABLED = true;

export const PAGE = '/sky-tonight';
export const PAGE_FILE = 'sky-tonight.html';
export const WORKER_FILE = 'sw.js';
export const WORKER_TEMPLATE = fileURLToPath(new URL('./sky-offline-worker.js', import.meta.url));
export const KILL_SWITCH = fileURLToPath(new URL('./sky-offline-kill-switch.js', import.meta.url));

// Any origin will do: it only turns relative references into paths.
const BASE = 'https://sky-offline.invalid';
const TEXT = /\.(?:css|html|js|json|svg|txt)$/;

// <link> relations the browser fetches for this page. canonical and the like
// name a URL without loading it.
const FETCHED_LINKS = new Set(['apple-touch-icon', 'icon', 'modulepreload', 'preload', 'stylesheet']);

const attribute = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((value) => value !== undefined);

// Static imports, re-exports, side-effect imports and import('…') with a
// string literal; Bun's parser skips comments and strings. A computed
// import() cannot be followed, so it is an error.
const parser = new Bun.Transpiler({ loader: 'js', minifyWhitespace: true, deadCodeElimination: false, treeShaking: false });
export function scriptReferences(source: string): string[] {
  const imports = parser.scanImports(source);
  const dynamic = imports.filter((entry) => entry.kind === 'dynamic-import').length;
  const calls = parser.transformSync(source).match(/\bimport\s*\(/g)?.length ?? 0;
  if (calls !== dynamic) throw new Error('A computed import() cannot be stored for offline use; import a string literal');
  return imports.map((entry) => entry.path);
}

export function styleReferences(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) found.push(match[2].trim());
  for (const match of source.matchAll(/@import\s+(['"])([^'"]+)\1/g)) found.push(match[2]);
  return found;
}

export function pageReferences(html: string): { href: string; kind: 'script' | 'style' | 'file' }[] {
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  const found: { href: string; kind: 'script' | 'style' | 'file' }[] = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = (attribute(tag, 'rel') ?? '').toLowerCase().split(/\s+/);
    const href = attribute(tag, 'href');
    if (!href || !rel.some((value) => FETCHED_LINKS.has(value))) continue;
    found.push({ href, kind: rel.includes('stylesheet') ? 'style' : rel.includes('modulepreload') ? 'script' : 'file' });
  }
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = attribute(`<script ${attributes}>`, 'src');
    if (src) found.push({ href: src, kind: 'script' });
    else if (/\btype\s*=\s*["']?module/i.test(attributes)) for (const href of scriptReferences(body)) found.push({ href, kind: 'script' });
  }
  for (const [, body] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const href of styleReferences(body)) found.push({ href, kind: 'file' });
  }
  return found;
}

// Where a URL's bytes live in the deploy directory.
export function fileFor(url: string): string {
  if (url === PAGE) return PAGE_FILE;
  return decodeURIComponent(new URL(url, BASE).pathname).slice(1);
}

// Every URL Sky Tonight requests, query strings included, page first. A
// reference to another origin, data: URL or missing file is an error, since
// the page could not open offline with it.
export function offlineFiles(dir: string): string[] {
  const seen = new Set<string>([PAGE]);
  const queue: { url: string; kind: 'page' | 'script' | 'style' | 'file' }[] = [{ url: PAGE, kind: 'page' }];
  for (let next; (next = queue.shift());) {
    const path = join(dir, fileFor(next.url));
    if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`${next.url} is referenced by Sky Tonight but ${path} does not exist`);
    if (next.kind === 'file') continue;
    const source = readFileSync(path, 'utf8');
    const references = next.kind === 'page'
      ? pageReferences(source)
      : (next.kind === 'script' ? scriptReferences(source) : styleReferences(source)).map((href) => ({ href, kind: next.kind === 'script' ? 'script' as const : 'file' as const }));
    for (const { href, kind } of references) {
      if (href.startsWith('data:')) continue;
      if (next.kind === 'script' && !/^\.{0,2}\//.test(href)) throw new Error(`${next.url} imports "${href}", which is not a path`);
      const resolved = new URL(href, BASE + next.url);
      if (resolved.origin !== BASE) throw new Error(`${next.url} references ${href} on another origin`);
      const url = resolved.pathname + resolved.search;
      if (seen.has(url)) continue;
      seen.add(url);
      queue.push({ url, kind: /\.css$/.test(resolved.pathname) ? 'style' : kind });
    }
  }
  return [PAGE, ...[...seen].filter((url) => url !== PAGE).sort()];
}

// Git stores text with LF; hash that, so a CRLF checkout stamps what deploys.
const contentHash = (path: string) => {
  const bytes = readFileSync(path);
  return createHash('sha256').update(TEXT.test(path) ? bytes.toString().replaceAll('\r\n', '\n') : bytes).digest('hex');
};

// The worker's logic and the response headers are part of the version: a new
// CSP or a new way of storing must not reuse an old store.
export function offlineVersion(dir: string, files: string[]): string {
  const hash = createHash('sha256');
  hash.update(contentHash(WORKER_TEMPLATE));
  hash.update(existsSync(join(dir, '_headers')) ? contentHash(join(dir, '_headers')) : '');
  for (const url of files) hash.update(`${url}\n${contentHash(join(dir, fileFor(url)))}\n`);
  return hash.digest('hex').slice(0, 16);
}

export function offlineWorker(dir: string, enabled = OFFLINE_ENABLED): string {
  const notice = '// Generated by tools/build-sky-offline.ts. Do not edit; run bun tools/stamp-module-versions.ts\n';
  if (!enabled) return `${notice}// Offline support is switched off (OFFLINE_ENABLED), so this worker removes itself.\n${readFileSync(KILL_SWITCH, 'utf8')}`;
  const files = offlineFiles(dir);
  return `${notice}const VERSION = '${offlineVersion(dir, files)}';\nconst FILES = [\n${files.map((url) => `  ${JSON.stringify(url).replaceAll('"', "'")},\n`).join('')}];\n\n${readFileSync(WORKER_TEMPLATE, 'utf8')}`;
}

export function offlineBytes(dir: string): number {
  return offlineFiles(dir).reduce((sum, url) => sum + statSync(join(dir, fileFor(url))).size, 0);
}

export function writeOfflineWorker(dir: string, enabled = OFFLINE_ENABLED): boolean {
  const path = join(dir, WORKER_FILE), next = offlineWorker(dir, enabled);
  if (existsSync(path) && readFileSync(path, 'utf8') === next) return false;
  writeFileSync(path, next);
  return true;
}

if (import.meta.main) {
  const changed = writeOfflineWorker(fileURLToPath(new URL('../public/', import.meta.url)));
  console.log(changed ? 'Wrote public/sw.js.' : 'public/sw.js is current.');
}
