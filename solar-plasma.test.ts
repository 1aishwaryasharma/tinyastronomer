import { expect, test } from 'bun:test';
import * as THREE from './public/vendor/three/three.module.min.js';
import { buildCorona } from './public/solar-plasma.js';

test('solar loops stay tangent to the photosphere at every scene scale and share its clock', () => {
  const clock = { uTime: { value: 0 } };
  const corona = buildCorona(THREE, 3.4, clock, '');
  const [loops] = corona.children;
  const { position, sweep, uv } = loops.geometry.attributes;
  const center = new THREE.Vector3(), tangent = new THREE.Vector3();
  let starts = 0, ends = 0, maxError = 0;
  for (let i = 0; i < position.count; i++) {
    center.fromBufferAttribute(position, i);
    tangent.fromBufferAttribute(sweep, i);
    maxError = Math.max(maxError, Math.abs(center.length() - 1), Math.abs(center.dot(tangent)));
    if (uv.getX(i) === 0) starts++;
    if (uv.getX(i) === 1) ends++;
  }
  expect(maxError).toBeLessThan(1e-6);
  expect(starts).toBeGreaterThan(0);
  expect(starts).toBe(ends);
  expect(loops.getWorldScale(center).toArray()).toEqual([3.4, 3.4, 3.4]);
  clock.uTime.value = 12;
  expect(loops.material.uniforms.uTime.value).toBe(12);
  expect(corona.material.uniforms.uTime.value).toBe(12);
});
