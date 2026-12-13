import { expect, test } from 'bun:test';
import { MathUtils, Vector3 } from './public/vendor/three/three.module.min.js';
import { SPACE_DATA } from './public/data.js';
import { teachRadius, teachOrbit } from './public/tour-scale.js';
import { createTourController } from './public/tour-controller.js';
import { createIsolation, pickVisible } from './public/tour-visibility.js';
import { planetView, portraitDistance, portraitRate, shortestTurn, startArrival } from './public/tour-camera.js';

test('each arrival shows a sunlit hemisphere and approaches Saturn from the lit side of the rings', () => {
  for (const planet of SPACE_DATA.planets()) {
    const tilt = planet.tiltDeg * Math.PI / 180;
    const pole = new Vector3(-Math.sin(tilt), Math.cos(tilt), 0);
    for (let i = 0; i < 36; i++) {
      const angle = i * Math.PI / 18;
      const sun = new Vector3(-Math.cos(angle), 0, -Math.sin(angle));
      const view = planetView(planet, () => angle);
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
    for (const world of [...SPACE_DATA.planets(), { key: 'sun', rings: false }]) {
      const { rings } = world;
      const distance = portraitDistance(world, 1, 45, width, height, below, available);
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
    const advance = startArrival(cam, view, target, { matches: !fps });
    let landed = false;
    for (let frame = 1; frame <= (fps * 2 || 1) && !landed; frame++) {
      const t = fps ? frame / fps : 2;
      const position = target.clone().addScalar(t);
      landed = advance(fps ? 1 / fps : 0, position, 7);
      if (t >= 1.4) expect(cam.target.distanceTo(position)).toBeLessThan(1e-6);
      expect(Math.abs(shortestTurn(cam.azimuth - 3.1))).toBeLessThan(0.2);
      expect(cam.distance).toBeGreaterThanOrEqual(7 - 1e-6);
    }
    expect(landed).toBe(true);
    expect(shortestTurn(cam.azimuth - view.azimuth)).toBeCloseTo(0);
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
    new Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(teachOrbit(au));
  const mars = position(2.7, SPACE_DATA.BODIES.mars.au);
  const saturn = position(4.5, SPACE_DATA.BODIES.saturn.au);
  const distance = world => portraitDistance(world, teachRadius(world.radiusKm), 45, 712, 800, 274);
  const cam = { target: mars, ...planetView(SPACE_DATA.BODIES.mars, () => 2.7), distance: distance(SPACE_DATA.BODIES.mars) };
  const advance = startArrival(cam, planetView(SPACE_DATA.BODIES.saturn, () => 4.5), saturn, { matches: false });
  const end = distance(SPACE_DATA.BODIES.saturn);
  for (let frame = 0; frame < 120; frame++) {
    advance(1 / 60, saturn, end);
    const eye = new Vector3().setFromSphericalCoords(cam.distance, Math.PI / 2 - cam.elevation, cam.azimuth);
    expect(eye.add(cam.target).length()).toBeGreaterThan(3.4);
  }
});

function tourScene() {
  const node = () => ({ visible: true });
  const ring = () => ({ ...node(), material: { opacity: 1 } });
  const worlds = SPACE_DATA.planets().concat(SPACE_DATA.dwarfs()).map((world, index) => ({
    ...world, phase0: index * 0.9, holder: { ...node(), position: new Vector3() }, moonGroup: node(), ring: ring()
  }));
  const comet = { nucleus: node(), tail: node(), orbitLine: ring() };
  const belts = [node(), node()];
  const sim = { showLabels: true, showBelts: true, showOrbits: true, timeDays: 0, trueScale: false, selected: '' };
  const cam = {
    target: new Vector3(), azimuth: 0.5, azimuthTarget: 0.5, elevation: 0.5, elevationTarget: 0.5,
    distance: 42, distanceTarget: 42, maxDistance: () => 70
  };
  const controller = createTourController({
    cam, sim, comet, camera: { fov: 45, aspect: 2000 / 880 },
    currentRadius: w => teachRadius(w.radiusKm), currentOrbit: w => teachOrbit(w.au),
    sceneInsets: { left: 350, right: 200, bottom: 740 }, reducedMotion: { matches: false },
    viewport: { innerWidth: 2000, innerHeight: 880, matchMedia: () => ({ matches: false }) }
  });
  const labels = new Set<string>();
  const isolate = createIsolation({
    worlds, comet, sun: node(), belts, sim,
    projectLabel(key: string, _object: object, visible: boolean) {
      if (visible) labels.add(key);
      else labels.delete(key);
    }
  });
  return { isolate, worlds, comet, belts, sim, labels, cam, controller };
}

test('no visible neighbour exceeds a quarter of the portrait diameter over a full synodic lap', () => {
  const { worlds, isolate, sim, cam, controller } = tourScene();
  const position = w => {
    const a = controller.orbitAngle(w);
    return new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(teachOrbit(w.au));
  };
  for (const planet of worlds.filter(w => !w.dwarf)) {
    sim.timeDays = 0;
    sim.selected = planet.key;
    planet.holder.position.copy(position(planet));
    controller.select(planet);
    controller.update(2);
    const radius = teachRadius(planet.radiusKm);
    const size = Math.asin(radius / cam.distance);
    const longitude = cam.azimuth + controller.orbitAngle(planet);
    for (const moon of planet.moonList ?? []) {
      const nearest = cam.distance - radius * moon.orbit;
      const height = Math.tan(Math.asin(radius * moon.size / nearest)) / Math.tan(Math.PI / 8);
      expect(height).toBeLessThan(0.19);
      expect(nearest - radius * moon.size).toBeGreaterThanOrEqual(cam.distance * 0.4 - 1e-6);
    }
    // Venus has no synodic period with itself, so use Earth for her lap.
    const reference = planet.key === 'venus' ? SPACE_DATA.BODIES.earth : SPACE_DATA.BODIES.venus;
    const lap = 1 / Math.abs(1 / planet.periodDays - 1 / reference.periodDays);
    let worst = 0, unhidden = 0;
    for (let i = 0; i <= 360; i++) {
      sim.timeDays = lap * i / 360;
      planet.holder.position.copy(position(planet));
      controller.update(1 / 60);
      expect(cam.azimuth + controller.orbitAngle(planet)).toBeCloseTo(longitude, 8);
      const eye = new Vector3().setFromSphericalCoords(cam.distance, Math.PI / 2 - cam.elevation, cam.azimuth)
        .add(cam.target);
      isolate(controller.portrait, 1 - MathUtils.smoothstep(controller.distanceRatio(), 1.1, 2.3));
      for (const other of worlds) {
        if (other === planet) continue;
        const separation = eye.distanceTo(position(other));
        const ratio = Math.asin(Math.min(1, teachRadius(other.radiusKm) / separation)) / size;
        unhidden = Math.max(unhidden, ratio);
        if (other.holder.visible) worst = Math.max(worst, ratio);
      }
    }
    expect(planet.holder.visible && planet.moonGroup.visible).toBe(true);
    if (planet.key === 'earth') expect(unhidden).toBeGreaterThan(1);
    expect(worst, planet.key).toBeLessThanOrEqual(0.25);
  }
});

test('portrait picks skip hidden targets and Cinema exit and zoom restore the right layers', () => {
  const { worlds, isolate, comet, belts, labels, sim } = tourScene();
  const [mercury, venus, earth] = worlds;
  const meshes = [venus, earth].map(w => ({ parent: w.holder, userData: { key: w.key } }));
  const ray = { intersectObjects: objects => objects.map(object => ({ object })) };
  isolate(mercury, 1, true);
  expect(labels.size).toBe(0);
  expect(mercury.moonGroup.visible).toBe(false);
  isolate(earth, 1);
  expect([...labels]).toEqual(['earth']);
  expect(pickVisible(ray, meshes)).toBe('earth');
  expect(worlds.every(w => !w.ring.visible)).toBe(true);
  expect(belts.some(b => b.visible) || comet.nucleus.visible || comet.tail.visible).toBe(false);
  isolate(earth, 0);
  expect(pickVisible(ray, meshes)).toBe('venus');
  expect(worlds.every(w => w.holder.visible && w.ring.visible && w.moonGroup.visible)).toBe(true);
  expect(belts.every(b => b.visible) && comet.nucleus.visible && comet.tail.visible).toBe(true);
  sim.showBelts = sim.showOrbits = sim.showLabels = false;
  isolate(null, 0);
  expect(labels.size).toBe(0);
  expect(belts.some(b => b.visible) || comet.orbitLine.visible || worlds.some(w => w.ring.visible)).toBe(false);
});

test('slow drags accumulate after arrival and recenter restores sunlit tracking', () => {
  const { worlds, controller, sim, cam } = tourScene();
  const earth = worlds.find(w => w.key === 'earth');
  sim.selected = earth.key;
  controller.select(earth);
  controller.update(2);
  const start = cam.azimuthTarget;
  for (let frame = 1; frame <= 12; frame++) {
    controller.manualInput();
    cam.azimuthTarget -= 0.015;
    controller.update(1 / 60);
    expect(cam.azimuthTarget).toBeCloseTo(start - 0.015 * frame, 8);
    if (frame === 1) expect(controller.hasWandered()).toBe(false);
  }
  expect(controller.hasWandered()).toBe(true);
  controller.select(earth, true);
  controller.update(2);
  sim.timeDays += 1;
  controller.update(1 / 60);
  expect(cam.azimuthTarget).toBeCloseTo(controller.viewFor(earth).azimuth, 8);
  expect(controller.hasWandered()).toBe(false);
});

test('arrival survives programmatic targets, yields to manual zoom, and stays off in Distance View', () => {
  const { worlds, controller, sim, cam } = tourScene();
  const earth = worlds.find(w => w.key === 'earth');
  sim.selected = earth.key;
  controller.select(earth);
  controller.update(0.5);
  cam.distanceTarget = 12;
  controller.update(0.5);
  expect(controller.arriving).toBe(true);
  controller.manualInput();
  cam.distanceTarget = 8;
  controller.update(2);
  expect(controller.arriving).toBe(false);
  expect(cam.distanceTarget).toBe(8);
  sim.trueScale = true;
  controller.select(earth);
  expect(controller.portrait).toBeNull();
  expect(controller.distanceRatio()).toBe(Infinity);
  expect(controller.rate).toBe(18);
});
