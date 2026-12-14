import { expect, test } from 'bun:test';
import { drawHorizon, figures, moonTilt } from './public/sky-chart.js';
import { Astronomy } from './public/sky-forecast.js';
import { STAR_CATALOG } from './public/assets/stars/catalog.js';

const moon = { key: 'moon', name: 'Moon', azimuth: 90, altitude: 20 };
const star = { key: 'star-1', name: 'Sirius', azimuth: 92, altitude: 18, magnitude: -1.44 };

function scene(altitude: number, width = 402, targets = [moon], projector = false) {
  const compass: { name: string; x: number; y: number; font: string }[] = [];
  const terminators: { radius: number; reverse: boolean }[] = [];
  const colors: string[] = [];
  const gradients = () => ({ addColorStop(_stop: number, color: string) { colors.push(color); } });
  const ctx = new Proxy({
    font: '', createRadialGradient: gradients, createLinearGradient: gradients,
    measureText: () => ({ width: 60 }),
    fillText(name: string, x: number, y: number) { compass.push({ name, x, y, font: this.font }); },
    ellipse(_x: number, _y: number, radius: number, _h: number, _angle: number, _a: number, _b: number, reverse: boolean) {
      terminators.push({ radius, reverse });
    },
  }, { get: (target, key) => key in target ? Reflect.get(target, key) : () => {} });
  return function frame(illumination = .3, selectedKey = 'moon', previous?: typeof moon) {
    compass.length = terminators.length = colors.length = 0;
    const chart = drawHorizon(ctx, {
      width, height: 290, sun: { azimuth: 280, altitude }, stars: [], targets, selectedKey, illumination, projector, previous,
    });
    const alphaOf = (prefix: string) => Number(colors.find(c => c.startsWith(prefix))?.split(', ').at(-1)?.slice(0, -1) ?? 0);
    return {
      ...chart, compass, terminator: terminators[0], colors: [...colors],
      sky: alphaOf('rgba(143, 188, 255'), glow: alphaOf('rgba(255, 210, 143'),
    };
  };
}

test('twilight fades to night continuously, with an opaque sky on every redraw', () => {
  const frame = scene(-17.609425640618596);
  const first = frame();
  expect(first.colors[0]).toBe('#050d20');
  expect(first.sky).toBeGreaterThan(0);
  expect(frame().colors).toEqual(first.colors);
  const night = scene(-18.001)(), almostNight = scene(-17.999)(), sunset = scene(0)();
  expect(night.sky).toBe(0);
  expect(night.glow).toBe(0);
  expect(almostNight.sky).toBeLessThan(.001);
  expect(almostNight.glow).toBeLessThan(.001);
  expect(sunset.sky).toBeGreaterThan(.5);
  expect(sunset.glow).toBeGreaterThan(.5);
});

test('planets and selected stars keep their projected positions on crowded small charts', () => {
  for (const width of [296, 390, 1280]) {
    const draw = scene(-20, width, [moon, star]);
    const { labels } = draw(.3, star.key);
    expect(labels.map(p => p.name)).toEqual(['Moon', 'Sirius']);
    expect(labels[0].x).toBeCloseTo(24 + 90 / 360 * (width - 48));
    expect(labels[0].y).toBeCloseTo(208 - 20 / 90 * (208 - 28));
    expect(labels[0].y).toBeLessThan(labels[1].y);
    if (width < 540) expect(draw().labels.map(p => p.name)).toEqual(['Moon']);
  }
});

test('projector mode enlarges compass and interactive sky labels for the back row', () => {
  const normal = scene(-20, 1280)(), projector = scene(-20, 1280, [moon], true)();
  expect(projector.size).toBeGreaterThan(normal.size);
  expect(parseInt(projector.compass[0].font)).toBeGreaterThan(parseInt(normal.compass[0].font));
});

test('the terminator changes sides at quarter phase and the bright limb follows the Sun', () => {
  const draw = scene(-20);
  expect(draw(.2).terminator).toEqual({ radius: 9, reverse: true });
  expect(draw(.5).terminator.radius).toBe(0);
  expect(draw(.8).terminator.reverse).toBe(false);
  expect(draw(.8).terminator.radius).toBeCloseTo(9);
  expect(draw(1).terminator.radius).toBe(15);
  expect(moonTilt(moon, { altitude: -10, azimuth: 90 })).toBeCloseTo(Math.PI / 2);
  expect(moonTilt(moon, { altitude: -10, azimuth: 120 })).toBeLessThan(Math.PI / 2);
  expect(moonTilt(moon, { altitude: -10, azimuth: 60 })).toBeGreaterThan(Math.PI / 2);
});

test('every outline connects real catalog stars from the same constellation', () => {
  for (const figure of figures) {
    const names = figure.map(name => {
      const row = STAR_CATALOG.find(star => star[1] === name);
      expect(row, name).toBeDefined();
      return Astronomy.Constellation(row[2], row[3]).name;
    });
    expect(new Set(names).size, figure.join(' – ')).toBe(1);
  }
});

test('comparison annotations have room for the entire old marker and never become selectable', () => {
  const draw = scene(-20);
  expect(draw(.3, 'moon', { ...moon, altitude: 10 }).compass.some(p => p.name === 'Before')).toBe(false);
  const far = draw(.3, 'moon', { ...moon, azimuth: 230 });
  expect(far.compass.some(p => p.name === 'Before')).toBe(true);
  expect(far.labels.map(p => p.key)).toEqual(['moon']);
});
