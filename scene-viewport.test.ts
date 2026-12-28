import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import * as REAL_THREE from './public/vendor/three/three.module.min.js';

function loadSpace() {
  const window = Object.assign(new EventTarget(), {
    innerWidth: 400,
    innerHeight: 800,
    devicePixelRatio: 1,
    location: { search: '' },
  });
  const element = () => ({
    style: {} as Record<string, unknown>,
    setAttribute() {},
    appendChild() {},
    addEventListener() {},
  });
  const container = element();
  const document = { getElementById: (id: string) => id === 'canvas-container' ? container : null };
  class WebGLRenderer {
    domElement = element();
    shadowMap = {};
    width = 0;
    height = 0;
    getContext() { return {}; }
    setSize(w: number, h: number) { this.width = w; this.height = h; }
    setPixelRatio() {}
    render() {}
  }
  const THREE = { ...REAL_THREE, WebGLRenderer };
  const source = readFileSync(new URL('./public/common.js', import.meta.url), 'utf8');
  const body = source
    .slice(source.indexOf("'use strict';"))
    .replace(/window\.SPACE = SPACE;[\s\S]*$/, 'return SPACE;');
  const reducedMotion = Object.assign(new EventTarget(), { matches: false });
  const chrome = ['createFrameLoop', 'buildNav', 'clamp', 'initMobileHints', 'initMobileInfoPanels',
    'initSceneAccessibility', 'reducedMotion', 'revealRailButton', 'setText'];
  const SPACE = new Function('window', 'document', 'THREE', ...chrome, body)(
    window, document, THREE, ...chrome.map((name) => name === 'reducedMotion' ? reducedMotion : name === 'clamp'
      ? (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
      : () => {}),
  );
  return { SPACE, THREE, window, reducedMotion, resize() { window.dispatchEvent(new Event('resize')); } };
}

test('labels stay on their objects when a small height change keeps the canvas size', () => {
  const { SPACE, THREE, window, resize } = loadSpace();
  const setup = SPACE.createScene({ composer: false });
  setup.camera.position.set(0, 0, 10);
  setup.camera.lookAt(0, 0, 0);
  setup.camera.updateMatrixWorld();

  // A phone's address bar collapsing grows the viewport by less than 120 px.
  window.innerHeight = 880;
  resize();
  setup.render();
  expect([setup.renderer.width, setup.renderer.height]).toEqual([400, 800]);

  const label = { style: {} as Record<string, unknown> };
  SPACE.projectToScreen(new THREE.Object3D(), label, setup.camera, 0, true);
  expect(label.style.transform).toBe('translate(-50%, -50%) translate(200px, 400px)');

  // A quality change must not slip the skipped size past resize().
  setup.quality.setShadowLight(null);
  expect([setup.renderer.width, setup.renderer.height]).toEqual([400, 800]);
});

test('orbit controls preserve the target object and only restore pose fields', () => {
  const { SPACE, THREE } = loadSpace();
  const canvas = new EventTarget();
  let inputs = 0;
  const cam = SPACE.createOrbitControls(new THREE.PerspectiveCamera(), canvas, { onInput() { inputs++; } });
  const target = cam.target;
  cam.distanceTarget = 20;
  cam.azimuthTarget = 2;
  cam.elevationTarget = 1;
  const pose = cam.pose();
  expect(Object.keys(pose).sort()).toEqual([
    'azimuth', 'azimuthTarget', 'distance', 'distanceTarget', 'elevation', 'elevationTarget', 'target'
  ]);
  cam.target.set(10, 20, 30);
  cam.interacting = true;
  cam.update();
  cam.setPose(pose);
  expect(cam.target).toBe(target);
  expect(cam.target).not.toBe(pose.target);
  expect(cam.target.length()).toBe(0);
  expect(cam.pose()).toEqual(pose);
  expect(cam.interacting).toBe(true);
  expect(inputs).toBe(0);
  canvas.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: 80 }));
  expect(inputs).toBe(1);
});

test('fixed observer views leave orbit shortcuts and camera targets untouched', () => {
  const { SPACE, window } = loadSpace();
  const cam = { azimuthTarget: 0, distanceTarget: 10 };
  let fixed = true;
  SPACE.bindCameraKeys(cam, { enabled: () => !fixed });
  const keydown = (key: string) => window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key }));
  expect(keydown('+')).toBe(true);
  expect(keydown('ArrowRight')).toBe(true);
  expect(cam).toEqual({ azimuthTarget: 0, distanceTarget: 10 });
  fixed = false;
  expect(keydown('+')).toBe(false);
  expect(keydown('ArrowRight')).toBe(false);
  expect(cam.distanceTarget).toBeLessThan(10);
  expect(cam.azimuthTarget).toBeLessThan(0);
});

test('a live motion preference change pauses playback and leaves manual play available', () => {
  const { SPACE, reducedMotion } = loadSpace();
  const sim = { playing: true };
  const button = Object.assign(new EventTarget(), { setAttribute() {} });
  SPACE.wirePlayPause(button, {}, sim);
  expect(SPACE.prefersReducedMotion).toBe(false);
  reducedMotion.matches = true;
  reducedMotion.dispatchEvent(new Event('change'));
  expect(SPACE.prefersReducedMotion).toBe(true);
  expect(sim.playing).toBe(false);
  button.dispatchEvent(new Event('click'));
  expect(sim.playing).toBe(true);
});

test('orbit damping is frame-rate independent and dt = 0 leaves angles unchanged', () => {
  const { SPACE, THREE } = loadSpace();
  const canvas = new EventTarget();
  const cam60 = SPACE.createOrbitControls(new THREE.PerspectiveCamera(), canvas, { azimuth: 0, damping: 0.12 });
  const cam120 = SPACE.createOrbitControls(new THREE.PerspectiveCamera(), canvas, { azimuth: 0, damping: 0.12 });
  cam60.azimuthTarget = cam120.azimuthTarget = 2;

  cam60.update(0);
  expect(cam60.azimuth).toBe(0);

  for (let i = 0; i < 10; i++) cam60.update(1 / 60);
  for (let i = 0; i < 20; i++) cam120.update(1 / 120);
  expect(cam120.azimuth).toBeCloseTo(cam60.azimuth, 8);
});
