import { expect, test } from 'bun:test';
import { eclipseAngle, eclipseStage } from './public/eclipse.js';

test('each replay sweeps forward through exact alignment halfway through', () => {
  for (const solar of [true, false]) {
    const centre = solar ? Math.PI : 0;
    expect(eclipseAngle(solar, 0.5)).toBe(centre);
    for (let i = 1; i <= 100; i++) {
      const angle = eclipseAngle(solar, i / 100);
      expect(angle).toBeGreaterThan(eclipseAngle(solar, (i - 1) / 100));
      expect(angle + eclipseAngle(solar, 1 - i / 100)).toBeCloseTo(2 * centre, 10);
    }
  }
  const solarStep = (t: number) => eclipseAngle(true, t + 0.01) - eclipseAngle(true, t);
  expect(solarStep(0.5)).toBeLessThan(solarStep(0));
});

test('the Moon’s shadow reaches Earth before a central observer sees first contact', () => {
  const stages = (observer: string) => [1.6, 1.2, 0.8, 0.2, 0].map(offset =>
    eclipseStage(true, offset, 4.43, 0.2727, observer));
  expect(stages('space')).toEqual(['Clear', 'Penumbra', 'Umbra', 'Umbra', 'Umbra']);
  expect(stages('moon')).toEqual(stages('space'));
  expect(stages('earth')).toEqual(['Clear', 'Clear', 'Clear', 'Partial', 'Totality']);
});

test('a central lunar observer loses sight of the Sun before the whole Moon turns copper', () => {
  const stages = (observer: string) => [1.6, 1.4, 1.1, 0.9, 0.6, 0].map(offset =>
    eclipseStage(false, offset, 3.97, 0.2727, observer));
  expect(stages('earth')).toEqual(['Clear', 'Penumbral', 'Penumbral', 'Partial', 'Partial', 'Totality']);
  expect(stages('space')).toEqual(stages('earth'));
  expect(stages('moon')).toEqual(['Clear', 'Clear', 'Partial', 'Partial', 'Totality', 'Totality']);
});
