// Both layers are directions at infinity. Keep camera rotation and off-axis
// framing, but ignore translation even on the long flights in Scale Walk.
const project = `
  vec4 skyPosition(vec3 direction) {
    vec3 ray = mat3(modelViewMatrix) * direction;
    return (projectionMatrix * vec4(ray, 1.0)).xyww;
  }
`;

function loadStars(THREE, geometry) {
  geometry.setDrawRange(0, 0);
  new THREE.FileLoader().setResponseType('arraybuffer').load('/assets/stars/field.bin', buffer => {
    const data = new DataView(buffer);
    const count = data.byteLength / 6;
    if (!Number.isInteger(count)) return;
    const positions = new Float32Array(count * 3);
    const photometry = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const offset = i * 6;
      const ra = data.getUint16(offset, true) * (2 * Math.PI / 65536);
      const dec = (data.getUint16(offset + 2, true) / 65535 - 0.5) * Math.PI;
      positions[i * 3] = Math.cos(dec) * Math.cos(ra);
      positions[i * 3 + 1] = Math.sin(dec);
      positions[i * 3 + 2] = -Math.cos(dec) * Math.sin(ra);
      photometry[i * 2] = data.getInt8(offset + 4) / 20;
      photometry[i * 2 + 1] = data.getUint8(offset + 5) / 64 - 0.5;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('photometry', new THREE.BufferAttribute(photometry, 2));
    geometry.setDrawRange(0, count);
  });
}

function milkyWay(THREE, uExposure, random) {
  const light = new THREE.TextureLoader().load('/assets/stars/milky-way.webp');
  light.wrapS = THREE.RepeatWrapping;
  // Give the unresolved light some fine structure, fixed to the chart.
  // Mipmaps keep it from sparkling as the camera moves.
  const pixels = new Uint8Array(256 * 256);
  for (let i = 0; i < pixels.length; i++) pixels[i] = 255 * random() ** 6;
  const grain = new THREE.DataTexture(pixels, 256, 256, THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.generateMipmaps = true;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.magFilter = THREE.LinearFilter;
  grain.needsUpdate = true;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { light: { value: light }, grain: { value: grain }, uExposure },
    vertexShader: project + `
      varying vec2 chart;
      void main() {
        // The SVS map is centred on RA 0h, with RA increasing to the left.
        chart = vec2(1.0 - uv.x, uv.y);
        gl_Position = skyPosition(position);
      }`,
    fragmentShader: `
      varying vec2 chart;
      uniform sampler2D light;
      uniform sampler2D grain;
      uniform float uExposure;
      void main() {
        float density = texture2D(light, chart).r;
        vec3 tint = mix(vec3(0.45, 0.65, 1.0), vec3(1.0, 0.84, 0.72), density);
        float fine = texture2D(grain, chart * vec2(48.0, 24.0)).r;
        float glow = density * (0.070 - 0.036 * density + 0.052 * fine);
        gl_FragColor = vec4(tint * glow * uExposure, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

export function buildStarfield(THREE, sun, random) {
  const uExposure = { value: 1 };
  const uScale = { value: 1 };
  const geometry = new THREE.BufferGeometry();
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uExposure, uScale },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: project + `
      attribute vec2 photometry;
      uniform float uScale;
      varying vec3 tint;
      varying float size, brightness, rays;
      void main() {
        // Compress the visual magnitude range for screen contrast. B-V sets
        // the hue, from hot blue-white through neutral to cool amber.
        float mag = photometry.x, bv = photometry.y;
        tint = mix(vec3(0.54, 0.74, 1.0), vec3(1.0), smoothstep(-0.25, 0.5, bv));
        tint = mix(tint, vec3(1.0, 0.54, 0.27), smoothstep(0.5, 1.8, bv));
        brightness = exp2(1.38 - 0.72 * mag);
        rays = 1.0 - smoothstep(0.0, 1.8, mag);
        size = 3.6 + 9.4 * (1.0 - smoothstep(1.0, 5.2, mag)) + 18.0 * rays;
        gl_PointSize = size * uScale;
        gl_Position = skyPosition(position);
      }`,
    fragmentShader: `
      uniform float uExposure;
      varying vec3 tint;
      varying float size, brightness, rays;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5) * size;
        float r2 = dot(p, p);
        if (rays < 0.005 && r2 > 18.0) discard;
        float core = exp(-r2 / (0.77 + 0.39 * brightness));
        float halo = 0.023 * exp(-r2 / 11.0);
        float spikes = rays > 0.005 ? 0.095 * rays * exp(-3.8 * min(p.x, p.y) - 0.29 * sqrt(r2)) : 0.0;
        gl_FragColor = vec4(tint * brightness * uExposure * (core + halo + spikes), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  points.name = 'Stars';
  points.frustumCulled = false;
  points.renderOrder = -2;
  // J2000 equatorial coordinates to the scenes' Y-up ecliptic frame.
  points.rotation.x = -THREE.MathUtils.degToRad(23.4392911);
  points.add(milkyWay(THREE, uExposure, random));
  loadStars(THREE, geometry);

  const centre = new THREE.Vector3(), toSun = new THREE.Vector3();
  // Meter the centre of the actual viewport, including any panel offset.
  // Only the sky responds, leaving the foreground lighting unchanged.
  points.onBeforeRender = (renderer, scene, camera) => {
    uScale.value = renderer.getPixelRatio();
    centre.set(0, 0, 0).unproject(camera).sub(camera.position).normalize();
    toSun.subVectors(sun.position, sun.isDirectionalLight ? sun.target.position : camera.position).normalize();
    const glare = sun.visible ? THREE.MathUtils.smoothstep(centre.dot(toSun), 0.42, 0.99) : 0;
    uExposure.value = 1 - 0.70 * glare;
  };
  return { points };
}
