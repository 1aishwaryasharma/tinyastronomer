import { expect, test } from 'bun:test';
import { HOME_VIEW, moonPass, openingView } from './public/home-sky.js';

test('the Moon emerges from behind Earth and remains within the painted sky', () => {
  for (const wide of [true, false]) {
    let hidden = false, emerged = false;
    for (let i = 0; i < 152; i++) {
      const { x, y, z, radius } = moonPass(i / 2, wide);
      const edge = Math.hypot(x, y);
      if (z < 0 && edge + radius < 1) hidden = true;
      if (hidden && z < 0 && edge - radius > 1) emerged = true;
      expect(edge + radius).toBeLessThan(1.55 / (2 * 0.416));
    }
    expect(emerged).toBe(true);
  }
});

test('opening the study matches the captured Earth then smoothly reaches the free view', () => {
  for (const size of [0.2, 0.57]) {
    const start = openingView(0, size);
    expect(start.azimuth).toBe(HOME_VIEW.azimuth);
    expect(start.distance).toBe(HOME_VIEW.distance);
    expect(start.zoom).toBeCloseTo(size);
    let previous = start.zoom / Math.sqrt(start.distance ** 2 - 1);
    for (let i = 1; i <= 60; i++) {
      const { zoom, distance } = openingView(i / 60, size);
      const apparent = zoom / Math.sqrt(distance ** 2 - 1);
      expect(Math.abs(apparent - previous)).toBeLessThan(0.004);
      previous = apparent;
    }
    const end = openingView(1, size);
    expect(end.zoom).toBeCloseTo(1);
    expect(end.distance).toBeCloseTo(8.5);
    expect(end.azimuth).toBeCloseTo(-0.3);
  }
});

test('the study receives the last painted Moon pose even with a fresh sky module', async () => {
  const source = await Bun.file(new URL('./public/home-sky.js', import.meta.url)).text();
  const launch = await Bun.file(new URL('./public/home-launch.js', import.meta.url)).text();
  const study = await Bun.file(new URL('./public/index.html', import.meta.url)).text();
  expect(launch).toContain("new CustomEvent('light-study-open', { detail: { moonPose } })");
  expect(study).toContain('event?.detail?.moonPose');

  const preview = { getBoundingClientRect: () => ({ width: 300, height: 300 }) };
  const document = { querySelector: () => preview, body: { classList: { add() {} } } };
  const open = new Function('window', 'document',
    source.replace(/^import .*;$/gm, '').replaceAll('export ', '') + ';return openObservatory;')(
    new EventTarget(), document
  );
  for (const [time, angle] of [[0, -1.6], [38, -0.7]]) {
    const sim = { moonPhaseAngle: 0 };
    open({}, {}, {}, sim, {}, moonPass(time, true), new EventTarget());
    expect(sim.moonPhaseAngle).toBe(angle);
  }
});
