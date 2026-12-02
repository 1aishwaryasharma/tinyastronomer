/* The heliosphere, for the mission pages that fly out of it. Its real shape
   is not known; this is a blunt nose toward the incoming interstellar wind
   and a longer tail, sized so each surface passes through the point where
   the page's spacecraft actually crossed it.

     const show = buildHeliosphere(kit, parent, shockPoint, pausePoint)
     show(opacity)     every frame: 0 hides it

   `shockPoint` and `pausePoint` are scene positions, in AU from the Sun, of
   the termination shock and heliopause crossings. */
import { SPACE } from './common.bundle.js?v=20261201-2';

export function buildHeliosphere(kit, parent, shockPoint, pausePoint) {
  const { THREE } = kit;
  const noseLon = 255.4 * Math.PI / 180, noseLat = 5.2 * Math.PI / 180;
  const nose = kit.E([Math.cos(noseLat) * Math.cos(noseLon), Math.cos(noseLat) * Math.sin(noseLon), Math.sin(noseLat)]).normalize();
  const stretch = (cosNose) => Math.min(2.4, Math.pow(2 / (1 + cosNose + 1e-4), 0.6));
  const STRETCH_GLSL = 'float stretch(float c) { return min(2.4, pow(2.0 / (1.0 + c + 0.0001), 0.6)); }';
  const radiusThrough = (point) => point.length() / stretch(point.clone().normalize().dot(nose));
  const shockR = radiusThrough(shockPoint), pauseR = radiusThrough(pausePoint);

  function bubble(radius, color, strength) {
    const geometry = new THREE.SphereGeometry(1, 72, 48);
    const position = geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).normalize();
      v.multiplyScalar(radius * stretch(v.dot(nose)));
      position.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uStrength: { value: strength }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: SPACE.GLSL_NOISE + `
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        uniform vec3 uColor; uniform float uOpacity; uniform float uStrength; uniform float uTime;
        void main() {
          // Added in linear light, where a little goes a long way: keep the
          // face of the bubble almost clear and let only its edge glow.
          float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 3.4);
          float shimmer = 0.75 + 0.25 * fbm(vP * 0.035 + vec3(uTime * 0.05));
          gl_FragColor = vec4(uColor * (0.004 + rim * shimmer * 0.4) * uStrength * uOpacity, 1.0);
        }`,
    }));
    parent.add(mesh);
    return mesh;
  }
  const bubbles = [bubble(shockR, 0xf4a24a, 0.6), bubble(pauseR, 0x6ab0ff, 1.5)];

  const windUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uNose: { value: nose }, uShock: { value: shockR }, uPause: { value: pauseR }, uPixel: { value: 1 } };
  function particles(count, color, vertexShader) {
    const geometry = new THREE.BufferGeometry();
    const dir = new Float32Array(count * 3), seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      dir.set([r * Math.cos(a), z, r * Math.sin(a)], i * 3);
      seed.set([Math.random(), 0.5 + Math.random()], i * 2);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(dir, 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
    const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms: { ...windUniforms, uColor: { value: new THREE.Color(color) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader,
      fragmentShader: `
        uniform vec3 uColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(uColor * vAlpha * (1.0 - smoothstep(0.1, 0.5, d)), 1.0);
        }`,
    }));
    points.frustumCulled = false;
    parent.add(points);
  }
  // Solar wind streaming out to the shock.
  particles(1500, 0xffb860, `
    attribute vec2 seed; uniform float uTime; uniform float uOpacity; uniform vec3 uNose; uniform float uShock; uniform float uPixel;
    varying float vAlpha; ${STRETCH_GLSL}
    void main() {
      float f = fract(seed.x + uTime * 0.035 * seed.y);
      vec3 p = position * f * uShock * stretch(dot(position, uNose));
      vAlpha = uOpacity * smoothstep(0.02, 0.2, f) * (1.0 - smoothstep(0.82, 1.0, f)) * 0.9;
      gl_PointSize = 2.6 * uPixel;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`);
  // Interstellar gas flowing past the outside of the bubble.
  particles(1700, 0x7fb4ff, `
    attribute vec2 seed; uniform float uTime; uniform float uOpacity; uniform vec3 uNose; uniform float uPause; uniform float uPixel;
    varying float vAlpha; ${STRETCH_GLSL}
    void main() {
      // A box of gas drifting from the nose side toward the tail, wrapped.
      vec3 side = normalize(cross(uNose, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(side, uNose);
      float along = (fract(seed.x - uTime * 0.012 * seed.y) - 0.5) * 900.0;
      vec3 p = uNose * along + side * position.x * 420.0 + up * position.z * 420.0;
      float r = length(p);
      float inside = uPause * stretch(dot(p / max(r, 0.001), uNose));
      vAlpha = uOpacity * smoothstep(inside * 1.02, inside * 1.25, r) * 0.55;
      gl_PointSize = 2.2 * uPixel;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`);

  return function show(opacity) {
    for (const mesh of bubbles) {
      mesh.material.uniforms.uOpacity.value = opacity;
      mesh.material.uniforms.uTime.value = kit.time;
      mesh.visible = opacity > 0.01;
    }
    windUniforms.uOpacity.value = opacity;
    windUniforms.uTime.value = kit.time;
    windUniforms.uPixel.value = kit.renderer.getPixelRatio();
  };
}
