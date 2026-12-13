// Each ribbon follows a magnetic loop between two fixed points on the Sun.
// The vertex shader lifts the arch, leaving both ends below the photosphere.
function prominenceGeometry(THREE) {
  const positions = [], sweeps = [], uv = [], indices = [];
  const steps = 40;
  function loop(center, tangent, span) {
    center.normalize();
    tangent.addScaledVector(center, -center.dot(tangent)).setLength(span);
    for (let j = 0; j <= steps; j++) {
      const i = positions.length / 3;
      for (const edge of [0, 1]) {
        positions.push(center.x, center.y, center.z);
        sweeps.push(tangent.x, tangent.y, tangent.z);
        uv.push(j / steps, edge);
      }
      if (j < steps) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
  }
  const V = THREE.Vector3;
  loop(new V(0.60, 0.67, -0.45), new V(-0.75, 0.65, 0.1), 0.16);
  loop(new V(-0.77, 0.49, 0.42), new V(-0.16, -0.78, 0.57), 0.105);
  // Spread smaller loops around the globe so they come into view as you orbit.
  for (let i = 0; i < 18; i++) {
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const center = new V().setFromSphericalCoords(1, Math.acos((i - 8.5) / 9), angle);
    loop(center, new V(Math.cos(angle), Math.sin(3 * angle), -Math.sin(angle)), 0.065 + 0.03 * Math.cos(i));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('sweep', new THREE.Float32BufferAttribute(sweeps, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new V(), 1.35);
  return geometry;
}

export function buildCorona(THREE, radius, uniforms, noise) {
  const plasma = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const corona = new THREE.Mesh(new THREE.SphereGeometry(1.5, 96, 64), new THREE.ShaderMaterial({
    ...plasma,
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vPos, vRay;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPos = position;
        vRay = mv.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: noise + `
      uniform float uTime;
      varying vec3 vPos, vRay;
      void main() {
        // Closest approach of this sightline to the Sun, in solar radii.
        vec3 ray = normalize(vRay);
        vec3 foot = vPos - ray * dot(vPos, ray);
        float h = max(0.0, length(foot) - 1.0);
        vec3 dir = normalize(foot);
        float flow = 0.04 * uTime - h;
        float fan = snoise(4.5 * dir + flow * 0.35);
        float plume = snoise(22.0 * dir + 0.48 * fan + flow);
        float wisps = snoise(84.0 * dir + 0.7 * plume + flow);
        float streams = pow(max(0.0, 0.7 + 0.6 * fan + 0.32 * plume + 0.21 * wisps), 2.0);
        float light = 0.72 * exp(-32.0 * h) + (0.14 + 0.43 * streams) * exp(-10.0 * h);
        light *= 1.0 - smoothstep(0.34, 0.49, h);
        gl_FragColor = vec4(vec3(1.0, 0.27, 0.061) * light, 1.0);
      }`
  }));
  const loops = new THREE.Mesh(prominenceGeometry(THREE), new THREE.ShaderMaterial({
    ...plasma,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float uTime;
      attribute vec3 sweep;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = uTime * 0.36 + dot(position, vec3(13.0, 19.0, 7.0));
        float angle = 3.14159265 * uv.x;
        float arch = sin(angle);
        float rise = 0.89 + 0.21 * sin(vPhase) + 0.09 * sin(3.0 * angle + vPhase);
        float bend = arch * (0.25 * cos(vPhase) + 0.11 * sin(4.0 * angle + vPhase));
        vec3 dir = normalize(position + sweep * (cos(angle) * mix(0.66, 1.2, uv.y) + bend));
        float h = length(sweep) * arch * rise * mix(0.65, 1.3, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * (0.995 + h), 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        float flow = vUv.x * 14.0 - vPhase * 3.5;
        float band = vUv.y + 0.062 * sin(flow + 3.0 * vUv.y) + 0.034 * sin(flow * 3.0 + vUv.y * 8.0);
        float thread = 0.5 + 0.5 * cos(band * 31.0 + sin(band * 14.0 + flow));
        float hot = mix(thread * thread, 0.375, smoothstep(0.06, 0.19, fwidth(band)));
        float veil = sin(vUv.y * 3.14159265) * (0.69 + 0.31 * sin(flow + band * 7.0));
        vec3 light = vec3(0.53, 0.021, 0.002) + hot * vec3(1.9, 0.46, 0.058);
        gl_FragColor = vec4(light * veil, 1.0);
      }`
  }));
  corona.add(loops);
  corona.scale.setScalar(radius);
  return corona;
}
