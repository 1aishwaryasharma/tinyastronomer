import { expect, test } from 'bun:test';
import { applyShadow, eclipseAngle, eclipseStage, moonPhase } from './public/eclipse.js';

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

test('phase labels follow the lit side of the Moon through a north-up orbit', () => {
  for (const angle of [0, 1.2, Math.PI, 5.75]) {
    const direction = (a: number) => ({ x: Math.cos(a), z: -Math.sin(a) });
    const sun = direction(angle);
    const cycle = Array.from({ length: 9 }, (_, i) => moonPhase(direction(angle + i * Math.PI / 4), sun));
    expect(cycle).toEqual(['New', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous',
      'Full', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent', 'New']);
  }
});

test('replays can switch shadows off again without losing the lunar terrain shader', () => {
  const replay = { value: false };
  const shader = { uniforms: {} as Record<string, { value: boolean }>, fragmentShader: '#include <opaque_fragment>' };
  const surface = {
    onBeforeCompile(program: typeof shader) { program.fragmentShader = 'terrain\n' + program.fragmentShader; }
  };
  applyShadow(surface, {}, {}, 1, replay, true);
  surface.onBeforeCompile(shader);
  expect(shader.fragmentShader).toContain('terrain');
  for (const enabled of [false, true, false]) {
    replay.value = enabled;
    expect(shader.uniforms.eclipseEnabled.value).toBe(enabled);
  }
});

test('shadow program keys include the underlying surface, blocker radius and lunar shading', () => {
  function key(base: string, radius: number, lunar: boolean) {
    const material = { onBeforeCompile() {}, customProgramCacheKey: () => base };
    applyShadow(material, {}, {}, radius, {}, lunar);
    return material.customProgramCacheKey();
  }
  const earth = key('earth', 0.2727, false);
  expect(key('earth', 0.2727, false)).toBe(earth);
  expect(key('cloud', 0.2727, false)).not.toBe(earth);
  expect(key('earth', 1, false)).not.toBe(earth);
  expect(key('earth', 0.2727, true)).not.toBe(earth);
});
