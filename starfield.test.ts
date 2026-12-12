import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import * as THREE from './public/vendor/three/three.module.min.js';
import { STAR_CATALOG } from './public/assets/stars/catalog.js';
import { equatorialToEcliptic } from './public/mission-orbits.js';
import { buildStarfield } from './public/starfield.js';

function field(sun = new THREE.Group()) {
  class FileLoader {
    setResponseType() { return this; }
    load(path: string, receive: (buffer: ArrayBuffer) => void) {
      const bytes = readFileSync(new URL('./public' + path, import.meta.url));
      receive(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    }
  }
  class TextureLoader {
    load() { return new THREE.Texture(); }
  }
  return buildStarfield({ ...THREE, FileLoader, TextureLoader }, sun, () => 0.5).points;
}

test('the 3D field places the bright chart stars in the same J2000 directions as the missions', () => {
  const points = field();
  const { position, photometry } = points.geometry.attributes;
  expect(position.count).toBe(6681);
  expect(photometry.count).toBe(position.count);
  const directions = Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i).applyQuaternion(points.quaternion));
  for (const [id, name, ra, dec, magnitude] of STAR_CATALOG) {
    const [x, y, z] = equatorialToEcliptic(ra * 15, dec);
    const expected = new THREE.Vector3(x, z, -y);
    // The 16-bit coordinate and 0.05 magnitude steps bound the packing error.
    const match = directions.findIndex((v, i) => v.distanceToSquared(expected) < 0.00006 ** 2
      && Math.abs(photometry.getX(i) - magnitude) <= 0.02501);
    expect(match, name || String(id)).toBeGreaterThanOrEqual(0);
    if (name === 'Betelgeuse') expect(photometry.getY(match)).toBe(1.5);
    if (name === 'Rigel') expect(photometry.getY(match)).toBeCloseTo(-0.03, 2);
  }
});

test('the sky dims toward the local Sun and recovers when it leaves the view', () => {
  const sun = new THREE.Group();
  const points = field(sun);
  const camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 6000);
  camera.position.set(1200, 0, 0);
  const meter = (angle: number) => {
    camera.rotation.y = angle;
    camera.updateMatrixWorld();
    points.onBeforeRender({ getPixelRatio: () => 2 }, null, camera);
    return points.material.uniforms.uExposure.value;
  };
  const sunward = meter(Math.PI / 2);
  const oblique = meter(Math.PI / 4);
  expect(sunward).toBeGreaterThan(0);
  expect(sunward).toBeLessThan(oblique);
  expect(oblique).toBeLessThan(meter(0));
  expect(meter(-Math.PI / 2)).toBe(1);
  sun.visible = false;
  expect(meter(Math.PI / 2)).toBe(1);
});

test('the directional Sun in a mission stays at infinity during a flight', () => {
  const sun = new THREE.DirectionalLight();
  sun.position.set(4, 5, 0);
  sun.target.position.set(4, 5, 1);
  const points = field(sun);
  const camera = new THREE.PerspectiveCamera();
  for (const x of [0, 1200]) {
    camera.position.x = x;
    camera.updateMatrixWorld();
    points.onBeforeRender({ getPixelRatio: () => 1 }, null, camera);
    expect(points.material.uniforms.uExposure.value).toBeLessThan(0.5);
  }
});
