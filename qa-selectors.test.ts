import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('./public', import.meta.url)));

const pages = (readdirSync('.', { recursive: true }) as string[])
  .filter((file) => file.endsWith('.html') && !file.startsWith('vendor'));

const requiredIds: Record<string, string[]> = {
  '404.html': ['not-found-title', 'not-found-home'],
  'index.html': [
    'launch-grand-tour',
    'launch-deep-dives',
    'launch-light-study',
    'launch-missions',
    'launch-scale-walk',
    'launch-seasons',
    'launch-sky-tonight',
    'launch-quizzes',
    'launch-title',
    'light-study-header',
    'light-info-panel',
    'presets',
    'info-title',
    'play-btn',
    'save-view-btn',
  ],
  'missions.html': ['missions-header', 'dive-voyager-km', 'deep-dives', 'dive-voyager', 'dive-voyager-2', 'dive-cassini', 'dive-webb', 'dive-new-horizons', 'dive-parker-solar-probe', 'dive-perseverance', 'dive-apollo-11', 'dive-hubble'],
  'missions/cassini.html': ['mission-header', 'story', 'parts', 'hero-signal', 'guide'],
  'missions/webb.html': ['mission-header', 'story', 'parts', 'hero-asof', 'guide'],
  'missions/voyager-1.html': ['mission-header', 'story', 'parts', 'chart-jupiter', 'ld-earth-km', 'ld-light', 'hello-btn', 'guide'],
  'missions/voyager-2.html': ['mission-header', 'story', 'parts', 'chart-tour', 'now-earth-km', 'now-light', 'now-twin-km', 'guide'],
  'missions/new-horizons.html': ['mission-header', 'story', 'parts', 'chart-speed', 'now-earth-km', 'now-light', 'now-pluto-km', 'guide'],
  'missions/parker-solar-probe.html': ['mission-header', 'story', 'parts', 'chart-closest', 'hero-asof', 'now-surface-km', 'now-speed', 'now-next', 'guide'],
  'missions/apollo-11.html': ['mission-header', 'story', 'parts', 'chart-speed', 'hero-moon-km', 'now-moon-km', 'now-laser', 'now-years', 'guide'],
  'missions/hubble.html': ['mission-header', 'story', 'parts', 'chart-height', 'hero-asof', 'hero-years', 'hero-laps', 'now-years', 'now-laps', 'guide'],
  'missions/perseverance.html': ['mission-header', 'story', 'parts', 'chart-climb', 'hero-sol', 'now-sol', 'now-earth-km', 'now-light', 'now-driven', 'guide'],
  'quizzes.html': ['quizzes-header', 'quick', 'daily', 'passport', 'choices', 'next'],
  'scale-walk.html': ['scale-walk-header', 'stops'],
  'seasons.html': ['seasons-header', 'picker', 'seasons-controls'],
  'sky-tonight.html': [
    'sky-tonight-header',
    'use-location',
    'sky-list',
    'latitude',
    'longitude',
    'set-location',
    'meta-location',
    'location-source',
    'moon-summary',
    'sunset-time',
    'dark-time',
    'sunrise-time',
    'night-window',
    'date-input',
    'date-next',
    'meta-date',
  ],
  'solar-system.html': ['grand-tour-header', 'info-title'],
};

test('every observatory path keeps its QA ids', () => {
  expect(
    [...pages].sort(),
    'requiredIds must name every HTML page',
  ).toEqual(Object.keys(requiredIds).sort());
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((match) => match[1]);
    for (const id of requiredIds[file]) {
      expect(ids, `${file} is missing ${id}`).toContain(id);
    }
  }
  const chrome = readFileSync('chrome.js', 'utf8');
  expect(chrome).toContain("btn.id = 'scene-nav-btn'");
  expect(chrome).toContain("a.id = 'scene-link-' + s.key");
  expect(chrome).toContain("nextLink.id = 'scene-next'");
});

test('SPACE does not special-case the Electron QA shell by user-agent', () => {
  const common = readFileSync('common.js', 'utf8');
  expect(common).not.toMatch(/Electron/i);
});

test('Light Study opens from the #light-study hash', () => {
  const launchJs = readFileSync('home-launch.js', 'utf8');
  expect(launchJs).toContain('function showLightStudy()');
  expect(launchJs).toContain("addEventListener('hashchange'");
});
