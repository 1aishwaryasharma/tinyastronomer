import { expect, test } from 'bun:test';
import { Vector3 } from './public/vendor/three/three.module.min.js';
import { SPACE_DATA } from './public/data.js';
import { planetView, portraitDistance, portraitRate, shortestTurn, startArrival } from './public/tour-camera.js';

test('each arrival shows a sunlit hemisphere and approaches Saturn from the lit side of the rings', () => {
  for (const planet of SPACE_DATA.planets()) {
    const tilt = planet.tiltDeg * Math.PI / 180;
    const pole = new Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
    for (let i = 0; i < 36; i++) {
      const angle = i * Math.PI / 18;
      const sun = new Vector3(-Math.cos(angle), 0, -Math.sin(angle));
      const view = planetView(planet.key, angle);
      const eye = new Vector3().setFromSphericalCoords(1, Math.PI / 2 - view.elevation, view.azimuth);
      expect(eye.dot(sun)).toBeGreaterThan(0.55);
      if (planet.rings) {
        expect(Math.abs(eye.dot(pole))).toBeGreaterThan(0.38);
        expect(eye.dot(pole) * sun.dot(pole)).toBeGreaterThanOrEqual(0);
      }
    }
  }
});

test('portrait framing fits the desktop columns, phone camera pad and guided tour card', () => {
  for (const [width, height, below, available] of [[712, 800, 274, 712], [375, 667, 92, 263]]) {
    for (const {key, rings} of [...SPACE_DATA.planets(), { key: 'sun', rings: false }]) {
      const distance = portraitDistance(key, 1, 45, width, height, below, available);
      const extent = rings ? 2.4 : 1;
      const pixels = height * Math.tan(Math.asin(extent / distance)) / Math.tan(Math.PI / 8);
      expect(pixels).toBeLessThanOrEqual(available + 0.01);
      expect(pixels * (rings ? 0.4 : 0.5)).toBeLessThan(below);
      if (height === 800) expect(pixels).toBeGreaterThan(300);
    }
  }
});

test('a moving target stays centred on approach and arrives at the same pose across frame rates', () => {
  const view = { azimuth: -3.1, elevation: 0.3 };
  const target = new Vector3(12, 0, 4);
  for (const fps of [24, 60, 120, 0]) {
    const cam = { target: new Vector3(), azimuth: 3.1, elevation: 0.5, distance: 42 };
    const advance = startArrival(cam, view, target, !fps);
    let landed = false;
    for (let frame = 1; frame <= (fps * 2 || 1) && !landed; frame++) {
      const t = fps ? frame / fps : 2;
      const position = target.clone().addScalar(t);
      landed = advance(fps ? 1 / fps : 0, position, 7, 0.1);
      if (t >= 1.4) expect(cam.target.distanceTo(position)).toBeLessThan(1e-6);
      expect(cam.azimuth).toBeGreaterThan(3);
      expect(cam.distance).toBeGreaterThanOrEqual(7 - 1e-6);
    }
    expect(landed).toBe(true);
    expect(shortestTurn(cam.azimuth - view.azimuth + 0.1)).toBeCloseTo(0);
    expect(cam.elevation).toBeCloseTo(view.elevation);
    expect(cam.distance).toBeCloseTo(7);
  }
});

test('close-ups leave time to follow even the shortest and retrograde moon orbits', () => {
  for (const planet of SPACE_DATA.planets()) {
    const rate = portraitRate(planet.moonList);
    expect(rate).toBeGreaterThan(0);
    for (const moon of planet.moonList ?? []) expect(Math.abs(moon.period) / rate).toBeGreaterThanOrEqual(5.99);
  }
});

test('the Mars to Saturn crossing clears the Sun even when the camera changes sides of the orbital plane', () => {
  const position = (angle: number, au: number) =>
    new Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(6 + 6 * Math.sqrt(au));
  const mars = position(2.7, SPACE_DATA.BODIES.mars.au);
  const saturn = position(4.5, SPACE_DATA.BODIES.saturn.au);
  const cam = { target: mars, ...planetView('mars', 2.7), distance: portraitDistance('mars', 0.43, 45, 712, 800, 274) };
  const advance = startArrival(cam, planetView('saturn', 4.5), saturn, false);
  const end = portraitDistance('saturn', 1.34, 45, 712, 800, 274);
  for (let frame = 0; frame < 120; frame++) {
    advance(1 / 60, saturn, end, 0);
    const eye = new Vector3().setFromSphericalCoords(cam.distance, Math.PI / 2 - cam.elevation, cam.azimuth);
    expect(eye.add(cam.target).length()).toBeGreaterThan(3.4);
  }
});
