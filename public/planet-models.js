/* NASA Visualization Technology Applications and Development (VTAD)
   planet models. The GLBs retain their original UV layouts, proportions,
   and mission-derived texture composites; they are only transmission-
   compressed for this site: quantized attributes packed with Meshopt
   (EXT_meshopt_compression), decoded by the vendored meshoptimizer module. */
import * as THREE from 'three';

const MODEL_PATHS = Object.freeze({
  mercury: '/assets/planet-models/mercury.glb',
  venus: '/assets/planet-models/venus.glb',
  mars: '/assets/planet-models/mars.glb',
  jupiter: '/assets/planet-models/jupiter.glb',
  saturn: '/assets/planet-models/saturn.glb',
  uranus: '/assets/planet-models/uranus.glb',
  neptune: '/assets/planet-models/neptune.glb',
  ceres: '/assets/planet-models/ceres.glb',
  pluto: '/assets/planet-models/pluto.glb'
});

// The VTAD model stores radial opacity along U, from the inner edge to
// the outer one. Work in equatorial radii so the same shadow fits the
// moving Grand Tour globe and Cassini's equatorial scale.
function lightSaturn(globe, rings) {
  const radius = rings.scale.x / globe.scale.x;
  const positions = rings.geometry.attributes.position;
  let inner = 1;
  for (let i = 0; i < positions.count; i++) {
    inner = Math.min(inner, Math.hypot(positions.getX(i), positions.getZ(i)));
  }
  const polar = globe.geometry.boundingBox.max.y / globe.geometry.boundingBox.max.x;
  const ringShadow = `
    float height = dot(saturnPoint, saturnPole);
    float tilt = dot(saturnSun, saturnPole);
    float t = -height * sign(tilt) / max(abs(tilt), 0.0001);
    float radius = length(saturnPoint + t * saturnSun);
    float u = (radius / ${radius.toFixed(6)} - ${inner.toFixed(6)}) / ${(1-inner).toFixed(6)};
    float width = max(0.001, fwidth(u));
    float band = texture2D(ringOpacity, vec2(clamp(u, 0.0, 1.0), 0.5)).a;
    float inside = smoothstep(-width, width, min(u, 1.0 - u)) * step(0.0, t);
    float light = 1.0 - inside * smoothstep(0.0, 0.01, abs(tilt)) * pow(band, 0.8) * 0.88;
    reflectedLight.directDiffuse *= light;
    reflectedLight.directSpecular *= light;
  `;
  const planetShadow = `
    // Stretch the ray along the pole to intersect the oblate globe as a sphere.
    float tilt = dot(saturnSun, saturnPole);
    vec3 ray = normalize(saturnSun + saturnPole * tilt * ${(1/polar - 1).toFixed(6)});
    float distanceToAxis = length(saturnPoint + ray * max(0.0, -dot(saturnPoint, ray)));
    float edge = max(0.022, fwidth(distanceToAxis));
    float light = smoothstep(1.0 - edge, 1.0 + edge, distanceToAxis);
    // Dust scatters some sunlight through the sheet onto its darker face.
    vec3 scattered = diffuseColor.rgb * vec3(1., 0.91, 0.78) * (0.08 + 0.46 * sqrt(abs(tilt)));
    reflectedLight.directDiffuse = max(reflectedLight.directDiffuse, scattered) * mix(0.045, 1.0, light);
    reflectedLight.directSpecular *= light;
  `;

  for (const mesh of [globe, rings]) {
    const sheet = mesh === rings;
    const varyings = 'varying vec3 saturnPoint; varying vec3 saturnPole;\n';
    mesh.material.customProgramCacheKey = () => sheet ? 'saturn-rings' : 'saturn-globe';
    mesh.material.onBeforeCompile = shader => {
      if (!sheet) shader.uniforms.ringOpacity = { value: rings.material.map };
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        mat3 basis = mat3(modelViewMatrix);
        saturnPoint = basis * position * ${sheet ? radius.toFixed(6) : '1.0'} / length(basis[0]);
        saturnPole = normalize(basis[1]);
      `);
      shader.fragmentShader = varyings + (sheet ? '' : 'uniform sampler2D ringOpacity;\n')
        + shader.fragmentShader.replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          #if NUM_POINT_LIGHTS > 0 || NUM_DIR_LIGHTS > 0
            #if NUM_POINT_LIGHTS > 0
              vec3 saturnSun = normalize(pointLights[0].position + vViewPosition);
            #else
              vec3 saturnSun = directionalLights[0].direction;
            #endif
            ${sheet ? planetShadow : ringShadow}
          #endif
        `);
    };
  }
  rings.material.depthWrite = false;
}

export function createPlanetModelLoader(renderer, loadingManager) {
  let loaderPromise;
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  // One unit is the globe's radius: its volumetric mean radius, or with
  // `radius: 'equatorial'` the radius at its equator.
  function prepare(root, radius) {
    // Saturn's first child is the globe; later children are its rings. Using
    // the globe for normalization preserves NASA's ring-to-planet proportion.
    const body = root.children.find(child => !/ring/i.test(child.name)) || root;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(body);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    // Catalog radii are volumetric mean radii. Normalizing by the geometric
    // mean of the three diameters preserves oblateness while keeping the
    // parent scene's physical radius scale consistent across planets.
    const diameter = radius === 'equatorial' ? size.x : Math.cbrt(size.x * size.y * size.z);
    const modelScale = 2 / (diameter || 1);

    root.scale.setScalar(modelScale);
    root.position.copy(center).multiplyScalar(-modelScale);
    root.traverse(child => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach(material => {
        if (!material) return;
        material.metalness = 0;
        if ('roughness' in material) material.roughness = Math.max(material.roughness, 0.82);
        if (material.map) material.map.anisotropy = anisotropy;
      });
    });
    const rings = root.getObjectByName('RingsTop');
    if (rings) lightSaturn(body, rings);
    return root;
  }

  // Any Meshopt-packed GLB. The overview uses small neutral globes; do not
  // fetch or parse the GLTF loader until a model is actually requested.
  function loadGltf(url, onLoad, onError) {
    loaderPromise ||= Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js')
    ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
      const loader = new GLTFLoader(loadingManager);
      loader.setMeshoptDecoder(MeshoptDecoder);
      return loader;
    }).catch(error => {
      // Let the next planet retry after a dropped connection.
      loaderPromise = undefined;
      throw error;
    });
    loaderPromise.then(loader => {
      loader.load(url, onLoad, undefined, onError);
    }).catch(error => {
      if (onError) onError(error);
      else console.warn('Planet model loader unavailable.', error);
    });
  }

  function load(key, onLoad, onError, { radius = 'mean' } = {}) {
    const path = MODEL_PATHS[key];
    if (!path) return false;
    loadGltf(path, gltf => onLoad(prepare(gltf.scene, radius)), onError);
    return true;
  }

  return { load, loadGltf, paths: MODEL_PATHS };
}
