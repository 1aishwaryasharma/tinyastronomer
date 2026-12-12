import { expect, test } from 'bun:test';
import { Vector3 } from './public/vendor/three/three.module.min.js';
import { SPACE_DATA } from './public/data.js';
import { cinemaDistance, createCinemaShot } from './public/tour-cinema.js';

function makeShot() {
  const world = {
    holder: { position: new Vector3(12, 0, -4) }, mesh: { rotation: { y: 0 } },
    spinDir: -1, spinVisual: 1,
  };
  const cam = {
    target: new Vector3(), azimuth: 0, azimuthTarget: 0, distance: 42, distanceTarget: 42, interacting: false,
  };
  const camera = { fov: 45, aspect: 16 / 9 };
  const advance = createCinemaShot(cam, camera, world, { azimuth: 0.8, elevation: 0.2 });
  return { cam, camera, world, advance };
}

test('cinema fits rings and elongated dwarf planets across a phone screen', () => {
  const aspect = 390 / 844;
  for (const world of [...SPACE_DATA.planets(), ...SPACE_DATA.dwarfs()]) {
    const extent = world.rings ? 2.4 : Math.max(...SPACE_DATA.globeScale(world));
    const distance = cinemaDistance(world, 45, aspect);
    const width = Math.tan(Math.asin(extent / distance)) / Math.tan(Math.PI / 8) / aspect;
    expect(width).toBeGreaterThan(0.8);
    expect(width).toBeLessThan(0.96);
  }
});

test('a landscape phone leaves the bottom edge clear for the motion controls', () => {
  const height = 360;
  const distance = cinemaDistance(SPACE_DATA.BODIES.earth, 45, 2, height);
  const radius = height * Math.tan(Math.asin(1 / distance)) / (2 * Math.tan(Math.PI / 8));
  expect(height / 2 - radius).toBeGreaterThan(70);
});

test('the orbit and spin keep time across frame rates and stop during a drag or pause', () => {
  const slow = makeShot(), fast = makeShot();
  for (const [shot, fps] of [[slow, 24], [fast, 60]] as const) {
    for (let i = 0; i < fps * 20; i++) shot.advance(1 / fps);
  }
  const { cam, world, advance } = slow;
  expect(cam.target.equals(world.holder.position)).toBe(true);
  expect(cam.azimuth).toBeGreaterThan(0.8);
  expect(cam.azimuth).toBeCloseTo(fast.cam.azimuth, 8);
  expect(world.mesh.rotation.y).toBeLessThan(0);
  expect(world.mesh.rotation.y).toBeCloseTo(fast.world.mesh.rotation.y, 8);
  const before = [cam.azimuth, cam.azimuthTarget, world.mesh.rotation.y];
  advance(0);
  cam.interacting = true;
  advance(0.05);
  expect([cam.azimuth, cam.azimuthTarget, world.mesh.rotation.y]).toEqual(before);
});

test('manual turns and zoom survive automatic motion and a portrait resize', () => {
  const { cam, camera, world, advance } = makeShot();
  cam.azimuthTarget -= 0.4;
  cam.distance = cam.distanceTarget *= 0.8;
  advance(0.05);
  expect(cam.azimuth - cam.azimuthTarget).toBeCloseTo(0.4);
  camera.aspect = 390 / 844;
  advance(0);
  expect(cam.distance).toBeCloseTo(0.8 * cinemaDistance(world, camera.fov, camera.aspect));
  expect(cam.distanceTarget).toBe(cam.distance);
});
