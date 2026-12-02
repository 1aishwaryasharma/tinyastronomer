import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { filterStatus, initMissionFilter, matchesFilter, MISSION_TYPES, visibleTypes } from './public/missions-index.js';

process.chdir(fileURLToPath(new URL('./public', import.meta.url)));

const home = readFileSync('index.html', 'utf8');
const homeCss = readFileSync('home.css', 'utf8');
const missions = readFileSync('missions.html', 'utf8');
const deck = home.slice(home.indexOf('<div class="launch-deck"'), home.indexOf('<footer class="observatory-footer"'));
const rule = (css: string, selector: string) => {
  const at = css.indexOf(selector + ' {');
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
};
const PICTOGRAPHS = /[\p{Extended_Pictographic}←-⇿✀-➿]/u;

test('the home study index uses the friendly names and notes that never clip', () => {
  const rows = [...deck.matchAll(/<a href="([^"]+)" id="(launch-[a-z-]+)"[^>]*>\s*<span class="study-number">(\d\d)<\/span>\s*<span class="study-name"><strong>([^<]+)<\/strong><small>([^<]+)<\/small><\/span>/g)]
    .map((m) => [m[2], m[3], m[4], m[5]]);
  expect(rows).toEqual([
    ['launch-light-study', '01', 'Earth &amp; Moon', 'Day, night, phases, tides &amp; eclipses'],
    ['launch-seasons', '02', 'Seasons', 'Why Earth&rsquo;s tilt makes summer &amp; winter'],
    ['launch-grand-tour', '03', 'Planets', 'Fly to 8 worlds, moons &amp; belts'],
    ['launch-scale-walk', '04', 'Scale Walk', 'If the Sun were a basketball'],
    ['launch-missions', '05', 'Missions', '9 real spacecraft, paths &amp; NASA audio'],
    ['launch-sky-tonight', '06', 'Sky Tonight', 'Find planets &amp; stars outside tonight'],
  ]);
  const small = rule(homeCss, '.study-name small');
  expect(small).toContain('font-family: var(--font-ui)');
  expect(small).not.toMatch(/text-overflow|white-space:\s*nowrap|overflow:\s*hidden/);
  expect(homeCss).not.toContain('text-overflow: ellipsis');
});

test('the home deck offers teachers, tonight and all nine missions from the first screen', () => {
  const nav = deck.slice(deck.indexOf('<header class="observatory-nav"'), deck.indexOf('</header>'));
  expect(nav).toMatch(/<a class="observatory-teach" href="#guide" id="home-guide" data-guide-open aria-label="Guide for kids, parents and teachers">[\s\S]*Guide<\/span><\/a>/);
  expect(home.match(/id="home-guide"/g)).toHaveLength(1);
  const actions = deck.slice(deck.indexOf('<div class="observatory-actions">'), deck.indexOf('</section>'));
  expect(actions.indexOf('id="launch-start"')).toBeLessThan(actions.indexOf('href="/sky-tonight" id="launch-quick-sky"'));
  expect(deck).toContain('<span class="feature-kicker">All 9 real missions</span><span class="feature-line">Apollo 11 to James Webb</span>');
  expect(deck).not.toContain('New · Fly with');
  expect(rule(homeCss, '.launch-deck .observatory-feature')).toContain('border-radius: var(--radius-card)');
  expect(rule(homeCss, '.study-index a')).toContain('border-radius: var(--radius-card)');
  // The sky is a twilight with starlight, not a flat fill.
  expect(rule(homeCss, '.launch-deck::before')).toMatch(/radial-gradient[\s\S]*radial-gradient[\s\S]*var\(--color-space\)/);
});

test('the home deck and missions index draw thin-line icons, never emoji, dingbats or arrow glyphs', () => {
  const main = missions.slice(missions.indexOf('<main class="wrap">'), missions.indexOf('<section class="guide'));
  for (const [name, source] of [['launch deck', deck], ['missions index', main]]) {
    expect(source, name).not.toMatch(PICTOGRAPHS);
  }
  const svgs = [...deck.matchAll(/<svg[^>]*>/g)].map((m) => m[0]);
  expect(svgs.length).toBeGreaterThanOrEqual(9);
  for (const svg of svgs) {
    for (const attr of ['fill="none"', 'stroke="currentColor"', 'stroke-width="1.6"', 'aria-hidden="true"']) expect(svg).toContain(attr);
  }
});

const EXPECTED_TYPES: Record<string, string> = {
  'dive-apollo-11': 'crewed',
  'dive-voyager-2': 'flyby',
  'dive-voyager': 'flyby',
  'dive-hubble': 'telescope',
  'dive-cassini': 'orbiter',
  'dive-new-horizons': 'flyby',
  'dive-parker-solar-probe': 'solar',
  'dive-perseverance': 'rover',
  'dive-webb': 'telescope',
};

test('every mission tile carries its type badge and the chips count them', () => {
  const tiles = [...missions.matchAll(/<a class="dive" id="(dive-[a-z0-9-]+)"[\s\S]*?<span class="dive-type" data-type="([a-z]+)">([^<]+)<\/span><\/span>\s*<\/a>/g)];
  expect(Object.fromEntries(tiles.map((m) => [m[1], m[2]]))).toEqual(EXPECTED_TYPES);
  const chips = [...missions.matchAll(/<button type="button" class="dive-chip" data-filter="([a-z]+)" aria-pressed="(true|false)">([^<]+) <span class="dive-chip-count">(\d+)<\/span><\/button>/g)];
  expect(chips.map((m) => m[3])).toEqual(['All', 'Crewed', 'Flyby', 'Orbiter', 'Rover', 'Telescope', 'Solar probe']);
  expect(chips.map((m) => m[1])).toEqual(['all', ...MISSION_TYPES]);
  expect(chips.map((m) => m[2])).toEqual(['true', 'false', 'false', 'false', 'false', 'false', 'false']);
  const types = Object.values(EXPECTED_TYPES);
  for (const [, key, , , count] of chips) {
    expect(Number(count), key).toBe(key === 'all' ? 9 : types.filter((t) => t === key).length);
  }
  expect(missions).toContain('<div class="dive-filter" id="dive-filter" role="group" aria-label="Show missions by type" hidden>');
  expect(missions).toContain('<script type="module" src="missions-index.js?v=');
  // A hidden tile really leaves the grid; the reserved chip row keeps the posters still.
  expect(missions).toContain('.dive[hidden] { display: none; }');
  expect(missions).toContain('.dive-filter[hidden] { display: flex; visibility: hidden; }');
});

test('the missions hero has one heading and keeps its sources under the posters', () => {
  const section = missions.slice(missions.indexOf('<section class="dives"'), missions.indexOf('<section class="guide'));
  expect(section.match(/<h2\b/g)).toHaveLength(1);
  expect(missions).not.toContain('Mission deep dives');
  expect(missions).not.toContain('class="lede"');
  const row = section.indexOf('<div class="dive-row">');
  expect(section.indexOf('<div class="dive-filter"')).toBeLessThan(row);
  expect(section.indexOf('<details class="science-note">')).toBeGreaterThan(section.indexOf('<p class="dive-note">'));
  expect(section.indexOf('<p class="dive-note">')).toBeGreaterThan(row);
  expect(missions).toMatch(/\.dive \{[^}]*border-radius: var\(--radius-card\)/);
  expect(missions).toMatch(/\.dive-name \{[^}]*font-family: var\(--font-display\)/);
  expect(missions).toMatch(/\.dive-tag \{[^}]*font-family: var\(--font-ui\)/);
  expect(missions).toMatch(/\.dive-year \{[^}]*font-family: var\(--font-mono\)/);
});

test('the mission filter shows only the chosen type and says how many', () => {
  const types = Object.values(EXPECTED_TYPES);
  expect(visibleTypes(types, 'all').every(Boolean)).toBe(true);
  expect(visibleTypes(types, 'flyby').filter(Boolean)).toHaveLength(3);
  expect(matchesFilter('rover', 'telescope')).toBe(false);
  expect(filterStatus('all', 9)).toBe('Showing all 9 missions');
  expect(filterStatus('telescope', 2)).toBe('Showing 2 telescopes');
  expect(filterStatus('crewed', 1)).toBe('Showing 1 crewed mission');
  expect(filterStatus('solar', 1)).toBe('Showing 1 solar probe');

  // A minimal stand-in for the page: nine tiles, the chip bar and the status line.
  const chip = (filter: string) => ({ dataset: { filter }, pressed: '', setAttribute(_: string, v: string) { this.pressed = v; } });
  const chips = ['all', ...MISSION_TYPES].map(chip);
  const tiles = types.map((type) => ({ hidden: false, querySelector: () => ({ dataset: { type } }) }));
  let onClick: (event: unknown) => void = () => {};
  const bar = { hidden: true, querySelectorAll: () => chips, addEventListener: (_: string, fn: typeof onClick) => { onClick = fn; } };
  const status = { textContent: '' };
  const doc = {
    getElementById: (id: string) => (id === 'dive-filter' ? bar : id === 'dive-status' ? status : null),
    querySelectorAll: () => tiles,
  };
  const filter = initMissionFilter(doc as unknown as Document)!;
  expect(bar.hidden).toBe(false);
  filter.apply('telescope');
  expect(tiles.map((t) => !t.hidden)).toEqual(types.map((t) => t === 'telescope'));
  expect(chips.map((c) => c.pressed)).toEqual(['false', 'false', 'false', 'false', 'false', 'true', 'false']);
  expect(status.textContent).toBe('Showing 2 telescopes');
  filter.apply('all');
  expect(tiles.every((t) => !t.hidden)).toBe(true);
});
