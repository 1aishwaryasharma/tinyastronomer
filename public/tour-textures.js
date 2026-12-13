/* ─────────────────────────────────────────────────────────
   Shared teaching planet textures and Earth lighting.
   Isolated from solar-system.html so the page script stays
   scene orchestration, not canvas paint routines.
   ───────────────────────────────────────────────────────── */
import * as THREE from 'three';
import { SPACE } from './common.bundle.js?v=20261212-4';
import { createEarthSurface, createEarthClouds, createEarthAtmosphere, loadEarthTextureSet, prefersCompactTextures } from './earth-visuals.js?v=20261212-1';

export function createTourTextures(renderer) {
  const clamp = SPACE.clamp;
  const seededRandom = SPACE.seededRandom;

  const loadingManager = new THREE.LoadingManager();
  const earthTextures = loadEarthTextureSet(renderer, loadingManager, ['day'], { compact: true });
  let detailsLoaded = false;
  const earthSunDir = { value: new THREE.Vector3(1, 0, 0) };

  const textureLoader = new THREE.TextureLoader(loadingManager);
  const planetTextures = new Map();
  function planetTexture(p) {
    if (p.type === 'earth') return earthTextures.day;
    if (!planetTextures.has(p.key)) {
      const tex = textureLoader.load(`assets/teaching-textures/${p.key}.webp`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      planetTextures.set(p.key, tex);
    }
    return planetTextures.get(p.key);
  }

  // A featureless globe in the catalog colour.
  function plainGlobeMaterial(p) {
    return new THREE.MeshStandardMaterial({ color: p.dot, roughness: 1, metalness: 0 });
  }

  function planetMaterial(p) {
    // No spacecraft has mapped this world, so nothing is painted on it.
    if (p.surfaceMap === false) return plainGlobeMaterial(p);
    if (p.type !== 'earth') {
      return new THREE.MeshStandardMaterial({ map: planetTexture(p), roughness: 1, metalness: 0 });
    }

    return createEarthSurface(earthTextures, earthSunDir);
  }

  function loadEarthDetails(globe) {
    if (detailsLoaded) return;
    detailsLoaded = true;
    const compact = prefersCompactTextures();
    const keys = ['normal', 'specular', 'lights', 'clouds'];
    if (!compact) keys.push('day');
    const material = globe.material;
    // Keep the overview visible until each higher resolution map is ready.
    function onLoad(key, map) {
      if (key === 'day') material.map = map;
      if (key === 'normal') {
        material.normalMap = map;
        material.needsUpdate = true;
      }
    }
    Object.assign(earthTextures, loadEarthTextureSet(renderer, loadingManager, keys, { compact, onLoad }));
    material.specularMap = earthTextures.specular;
    material.needsUpdate = true;
    globe.add(createEarthClouds(1, earthTextures.clouds, earthSunDir), createEarthAtmosphere(1, earthSunDir));
  }

  function makeRingTexture() {
    const W = 512;
    const H = 16;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const rand = seededRandom(2024);
    for (let x = 0; x < W; x++) {
      const t = x / W;
      let a = 0.55 + 0.35 * Math.sin(t * 40) * 0.4;
      if (t > 0.62 && t < 0.68) a *= 0.15;
      if (t < 0.06 || t > 0.98) a *= 0.2;
      a = clamp(a + (rand() - 0.5) * 0.15, 0, 0.85);
      const shade = 200 + Math.floor(rand() * 40);
      ctx.fillStyle = 'rgba(' + shade + ',' + (shade - 20) + ',' + (shade - 60) + ',' + a + ')';
      ctx.fillRect(x, 0, 1, H);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  return { loadingManager, loadEarthDetails, makeRingTexture, plainGlobeMaterial, planetMaterial, planetTexture, earthSunDir };
}

window.createTourTextures = createTourTextures;
