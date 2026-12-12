import * as THREE from 'three';

// WGS 84 reference ellipsoid, expressed relative to Earth's volumetric mean
// radius. Keeping the volume-equivalent radius at 1 lets every scene retain
// its existing display scale while representing Earth's real flattening.
const EQUATORIAL_RADIUS_KM = 6378.137;
const POLAR_RADIUS_KM = 6356.752314245;
const VOLUMETRIC_MEAN_RADIUS_KM = Math.cbrt(
  EQUATORIAL_RADIUS_KM * EQUATORIAL_RADIUS_KM * POLAR_RADIUS_KM
);

export const EARTH_SHAPE = Object.freeze({
  equatorialScale: EQUATORIAL_RADIUS_KM / VOLUMETRIC_MEAN_RADIUS_KM,
  polarScale: POLAR_RADIUS_KM / VOLUMETRIC_MEAN_RADIUS_KM
});

// Two delivery tiers of the same maps (tools/build-texture-variants.py).
// Phones and other coarse-pointer screens take the compact set: the 2K day map
// and 1K detail maps, about a third of the full set's bytes. Laptops keep the
// 4K day map; their normal, specular and cloud maps are WebP re-encodings of
// the bundled sources at the same resolution.
const EARTH_TEXTURE_PATHS = Object.freeze({
  day: 'assets/earth/day-4k.jpg',
  lights: 'assets/earth/lights-2k.webp',
  normal: 'assets/earth/normal-2k.webp',
  specular: 'assets/earth/specular-2k.webp',
  clouds: 'assets/earth/clouds-1k.webp'
});
const COMPACT_EARTH_TEXTURE_PATHS = Object.freeze({
  day: 'assets/earth/day-2k.webp',
  lights: 'assets/earth/lights-1k.webp',
  normal: 'assets/earth/normal-1k.webp',
  specular: 'assets/earth/specular-1k.webp',
  clouds: 'assets/earth/clouds-512.webp'
});
export const MOON_TEXTURE_PATHS = Object.freeze({
  color: 'assets/moon/color-2k.webp',
  bump: 'assets/moon/height-1k.webp'
});
export const COMPACT_MOON_TEXTURE_PATHS = Object.freeze({
  color: 'assets/moon/color-1k.webp',
  bump: 'assets/moon/height-512.webp'
});

// A phone screen shows the whole Earth a few hundred pixels across, where the
// 1K maps are indistinguishable from the 2K ones; a laptop zooms in closer.
export function prefersCompactTextures() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
}

const COLOR_TEXTURES = new Set(['day', 'lights', 'clouds']);

export function createEarthGeometry(meanRadius, widthSegments = 96, heightSegments = 64) {
  const geometry = new THREE.SphereGeometry(meanRadius, widthSegments, heightSegments);
  geometry.scale(EARTH_SHAPE.equatorialScale, EARTH_SHAPE.polarScale, EARTH_SHAPE.equatorialScale);
  return geometry;
}

const CLOUD_HEIGHT = 0.008;
const ATMOSPHERE_RADIUS = 1.045;

// Keep Three's directional lighting and eclipse shadows. Low sunlight loses
// blue first on the longer path through the air, on both clouds and ground.
const sunlight = `
  #include <lights_fragment_end>
  float sunHeight = dot(normalize(vNormal), mat3(viewMatrix) * sunDir);
  vec3 transmission = mix(vec3(1.15, 0.38, 0.12), vec3(1.0), smoothstep(0.0, 0.32, sunHeight));
  reflectedLight.directDiffuse *= transmission;
  reflectedLight.directSpecular *= transmission;
`;

export function createEarthSurface(textures, sunDir, cloudDrift) {
  const material = new THREE.MeshPhongMaterial({
    map: textures.day,
    normalMap: textures.normal ?? null,
    normalScale: new THREE.Vector2(0.22, 0.22),
    specularMap: textures.specular ?? null,
    specular: new THREE.Color(0x17191c),
    shininess: 180
  });
  material.customProgramCacheKey = () => 'earth-surface:' + Boolean(textures.lights) + ':' + Boolean(cloudDrift);
  material.onBeforeCompile = shader => {
    if (!textures.lights) return;
    shader.uniforms.sunDir = sunDir;
    shader.uniforms.nightMap = { value: textures.lights };

    if (cloudDrift) {
      shader.uniforms.cloudDrift = cloudDrift;
      shader.uniforms.cloudMap = { value: textures.clouds };
      // Trace toward the Sun to the drifting cloud shell. Offset longitude
      // relative to the mesh UV so triangles at the date line stay continuous.
      shader.vertexShader = `
        uniform vec3 sunDir;
        uniform float cloudDrift;
        varying vec2 vCloudUv;
      ` + shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vec3 up = normalize(position);
        vec3 toSun = inverseTransformDirection(sunDir, modelMatrix);
        float mu = max(dot(up, toSun), 0.0);
        float travel = sqrt(mu * mu + ${(1 + CLOUD_HEIGHT) ** 2 - 1}) - mu;
        vec3 cloud = normalize(up + toSun * travel);
        float turn = length(up.xz) < 0.001 ? 0.0 : atan(up.z * cloud.x - up.x * cloud.z, dot(up.xz, cloud.xz));
        vCloudUv = vec2(uv.x + (turn - cloudDrift) / (2.0 * PI), 0.5 + asin(clamp(cloud.y, -1.0, 1.0)) / PI);
      `);
    }
    shader.fragmentShader = `
      uniform vec3 sunDir;
      uniform sampler2D nightMap;
      ${cloudDrift ? 'uniform sampler2D cloudMap; varying vec2 vCloudUv;' : ''}
    ` + shader.fragmentShader.replace('#include <lights_fragment_end>', `
      ${sunlight}
      ${cloudDrift ? `
        float shade = 1.0 - 0.62 * texture2D(cloudMap, vCloudUv).a;
        reflectedLight.directDiffuse *= shade;
        reflectedLight.directSpecular *= shade * shade;
      ` : ''}
      float night = 1.0 - smoothstep(-0.12, 0.12, sunHeight);
      totalEmissiveRadiance += texture2D(nightMap, vMapUv).rgb * night * 1.6;
    `);
  };
  return material;
}

// Cloud altitude and opacity are visual aids, not weather data.
export function createEarthClouds(radius, texture, sunDir) {
  const clouds = new THREE.Mesh(
    createEarthGeometry(radius * (1 + CLOUD_HEIGHT), 96, 64),
    new THREE.MeshPhongMaterial({
      map: texture,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      specular: new THREE.Color(0x000000),
      shininess: 1
    })
  );
  clouds.material.onBeforeCompile = shader => {
    shader.uniforms.sunDir = sunDir;
    shader.fragmentShader = 'uniform vec3 sunDir;\n' +
      shader.fragmentShader.replace('#include <lights_fragment_end>', sunlight);
  };
  clouds.receiveShadow = true;
  return clouds;
}

export function createEarthAtmosphere(radius, sunDir) {
  const atmosphere = new THREE.Mesh(
    createEarthGeometry(radius * ATMOSPHERE_RADIUS, 128, 96),
    new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: { sunDir },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }`,
      fragmentShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPosition;
        uniform vec3 sunDir;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPosition);
          vec3 n = normalize(vWorldNormal);
          // Closest point of the sight line to Earth's centre, in Earth radii.
          // Light the ground intersection, or the tangent point above the limb.
          vec3 tangent = ${ATMOSPHERE_RADIUS} * (n - viewDir * dot(n, viewDir));
          float b = length(tangent);
          float facing = sqrt(max(0.0, 1.0 - b * b));
          float sunHeight = dot(tangent + facing * viewDir, sunDir);
          float day = smoothstep(-0.14, 0.38, sunHeight);
          float dusk = exp(-115.0 * sunHeight * sunHeight);
          float altitude = max(b - 1.0, 0.0);
          float density = exp(-altitude * 115.0) * (1.0 - smoothstep(0.025, 0.044, altitude));
          float depth = density * (0.0025 + 0.82 * pow(1.0 - facing, 5.0));
          vec3 sky = vec3(0.075, 0.38, 1.0) * day + vec3(0.004, 0.012, 0.045);
          sky += vec3(0.17, 0.52, 0.92) * day * density;
          vec3 sunset = vec3(1.0, 0.37, 0.09) * dusk;
          gl_FragColor = vec4(sky * depth + sunset * (0.0015 * density + depth * 0.25), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })
  );
  atmosphere.renderOrder = 2;
  return atmosphere;
}

export function loadEarthTextureSet(renderer, loadingManager, keys, { compact = false } = {}) {
  const loader = new THREE.TextureLoader(loadingManager);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  return Object.fromEntries(keys.map(key => {
    const path = (compact ? COMPACT_EARTH_TEXTURE_PATHS : EARTH_TEXTURE_PATHS)[key];
    if (!path) throw new Error(`Unknown Earth texture: ${key}`);
    const texture = loader.load(path);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = anisotropy;
    if (COLOR_TEXTURES.has(key)) texture.colorSpace = THREE.SRGBColorSpace;
    return [key, texture];
  }));
}

// Use the same LOLA elevations for the local slope and the sunward horizon.
// Vertical relief is exaggerated so a crater remains legible at study scale.
export function createMoonSurface(textures, sunDir) {
  const material = new THREE.MeshPhongMaterial({
    map: textures.color, bumpMap: textures.bump,
    specular: new THREE.Color(0x080808), shininess: 1
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.moonSun = sunDir;
    shader.vertexShader = 'varying vec3 eastward;\n' + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      eastward = normalMatrix * vec3(position.z, 0.0, -position.x) / length(position);
    `);
    shader.fragmentShader = `
      uniform vec3 moonSun;
      varying vec3 eastward;
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 up = normalize(vNormal);
      float latitudeScale = max(0.05, length(eastward));
      vec3 east = eastward / latitudeScale;
      vec3 north = cross(up, east);
      vec2 anglePerUV = vec2(2.0 * PI * latitudeScale, PI);
      vec2 duv = max(1.0 / vec2(textureSize(bumpMap, 0)), fwidth(vBumpMapUv));
      const float relief = 0.015;
      vec2 gradient = vec2(
        texture2D(bumpMap, vBumpMapUv + vec2(duv.x, 0.0)).r - texture2D(bumpMap, vBumpMapUv - vec2(duv.x, 0.0)).r,
        texture2D(bumpMap, vBumpMapUv + vec2(0.0, duv.y)).r - texture2D(bumpMap, vBumpMapUv - vec2(0.0, duv.y)).r
      ) * relief / (2.0 * anglePerUV * duv);
      normal = normalize(up - gradient.x * east - gradient.y * north);
    `).replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 sunlight = mat3(viewMatrix) * moonSun;
      float altitude = dot(sunlight, up);
      float start = texture2D(bumpMap, vBumpMapUv).r;
      vec2 towardSun = vec2(dot(sunlight, east), dot(sunlight, north)) / anglePerUV;
      float horizon = -1.0;
      for (int i = 0; i < 4; ++i) {
        float stepSize = max(0.006, PI * duv.y) * exp2(float(i));
        float hill = texture2D(bumpMap, vBumpMapUv + towardSun * stepSize).r;
        horizon = max(horizon, relief * (hill - start) / stepSize - 0.5 * stepSize);
      }
      float light = smoothstep(horizon - 0.025, horizon + 0.025, altitude);
      reflectedLight.directDiffuse *= light;
      reflectedLight.directSpecular *= light;
    `);
  };
  return material;
}
