import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
const read = (name: string) => readFileSync(new URL(`./public/${name}`, import.meta.url), 'utf8');

function launch(deepLink: boolean) {
  const html = read('index.html');
  const source = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)][0][1];
  const window = new EventTarget();
  const imports: string[] = [];
  const document = { body: { classList: { contains: () => deepLink } } };
  new Function('window', 'document', 'importModule', source.replace(/\bimport\(/g, 'importModule('))(
    window, document, (path: string) => { imports.push(path); return new Promise(() => {}); }
  );
  return { imports, open: () => window.dispatchEvent(new Event('light-study-open')) };
}

test('home does not start 3D imports until requested and repeated opens share one startup', () => {
  const h = launch(false);
  expect(h.imports).toEqual([]);
  h.open();
  expect(h.imports).toContain('three');
  const first = [...h.imports];
  h.open();
  expect(h.imports).toEqual(first);
  expect(read('index.html')).not.toContain('rel="modulepreload"');
});

test('a direct Light Study link starts 3D without another click', () => {
  expect(launch(true).imports).toContain('three');
});

test('Scale Walk loads only its day map and reuses pre-rendered planet textures', () => {
  const requests: string[] = [];
  let earthKeys: string[] = [];
  const THREE = {
    LoadingManager: class {},
    TextureLoader: class { load(path: string) { requests.push(path); return {}; } },
    Vector3: class {},
  };
  const source = read('tour-textures.js').replace(/^import .*;$/gm, '').replace('export function', 'function');
  const factory = new Function('THREE', 'SPACE', 'loadEarthTextureSet', 'window',
    source + ';return createTourTextures;')(
    THREE, {}, (_renderer: unknown, _manager: unknown, keys: string[]) => { earthKeys = keys; return { day: {} }; }, {}
  );
  const textures = factory({ capabilities: { getMaxAnisotropy: () => 16 } }, { earthDetails: false });
  expect(earthKeys).toEqual(['day']);
  const first = textures.planetTexture({ key: 'mars', type: 'rock' });
  expect(textures.planetTexture({ key: 'mars', type: 'rock' })).toBe(first);
  expect(requests).toEqual(['assets/teaching-textures/mars.webp']);
});

test('a world no spacecraft has mapped is a plain globe in its catalog colour', () => {
  const requests: string[] = [];
  const THREE = {
    LoadingManager: class {},
    TextureLoader: class { load(path: string) { requests.push(path); return {}; } },
    Vector3: class {},
    MeshStandardMaterial: class { constructor(public options: Record<string, unknown>) {} },
  };
  const source = read('tour-textures.js').replace(/^import .*;$/gm, '').replace('export function', 'function');
  const factory = new Function('THREE', 'SPACE', 'loadEarthTextureSet', 'window',
    source + ';return createTourTextures;')(THREE, {}, () => ({ day: {} }), {});
  const textures = factory({ capabilities: { getMaxAnisotropy: () => 16 } }, { earthDetails: false });

  const haumea = textures.planetMaterial({ key: 'haumea', type: 'rock', surfaceMap: false, dot: '#dcdfe0' });
  expect(haumea.options).toEqual({ color: '#dcdfe0', roughness: 1, metalness: 0 });
  expect(requests).toEqual([]);

  const mars = textures.planetMaterial({ key: 'mars', type: 'rock', dot: '#d0674a' });
  expect(mars.options.map).toBeDefined();
  expect(requests).toEqual(['assets/teaching-textures/mars.webp']);
});

test('every page uses local fonts instead of a third-party stylesheet chain', () => {
  for (const name of ['index', 'solar-system', 'seasons', 'scale-walk', 'sky-tonight', 'missions']) {
    expect(read(name + '.html')).not.toContain('https://fonts.googleapis.com');
    expect(read(name + '.html')).toContain('as="font"');
  }
});

test('model loader code is deferred until selection and shared between requests', async () => {
  const imports: string[] = [];
  const models: string[] = [];
  const source = read('planet-models.js').replace(/^import .*;$/gm, '')
    .replace('export function', 'function').replace(/\bimport\(/g, 'importModule(');
  const decoders: unknown[] = [];
  const MeshoptDecoder = { ready: Promise.resolve() };
  const factory = new Function('THREE', 'importModule', source + ';return createPlanetModelLoader;')({},
    async (path: string) => {
      imports.push(path);
      return {
        GLTFLoader: class {
          load(path: string) { models.push(path); }
          setMeshoptDecoder(decoder: unknown) { decoders.push(decoder); }
        },
        MeshoptDecoder,
      };
    });
  const loader = factory({ capabilities: { getMaxAnisotropy: () => 8 } });
  expect(imports).toEqual([]);
  expect(loader.load('unknown')).toBe(false);
  expect(imports).toEqual([]);
  loader.load('mars');
  loader.load('saturn');
  await new Promise(resolve => setTimeout(resolve, 0));
  // The GLBs require EXT_meshopt_compression, so the decoder ships with the loader.
  expect(imports).toEqual(['three/addons/loaders/GLTFLoader.js', 'three/addons/libs/meshopt_decoder.module.js']);
  expect(decoders).toEqual([MeshoptDecoder]);
  expect(models).toEqual(['/assets/planet-models/mars.glb', '/assets/planet-models/saturn.glb']);
});

test('a failed model loader import is retried by the next planet', async () => {
  const models: string[] = [];
  const errors: unknown[] = [];
  let failNext = true;
  const source = read('planet-models.js').replace(/^import .*;$/gm, '')
    .replace('export function', 'function').replace(/\bimport\(/g, 'importModule(');
  const factory = new Function('THREE', 'importModule', source + ';return createPlanetModelLoader;')({},
    async () => {
      if (failNext) throw new Error('network');
      return {
        GLTFLoader: class {
          load(path: string) { models.push(path); }
          setMeshoptDecoder() {}
        },
        MeshoptDecoder: {},
      };
    });
  const loader = factory({ capabilities: { getMaxAnisotropy: () => 8 } });
  loader.load('mars', () => {}, (error: unknown) => errors.push(error));
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(errors).toHaveLength(1);
  failNext = false;
  loader.load('saturn', () => {}, (error: unknown) => errors.push(error));
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(errors).toHaveLength(1);
  expect(models).toEqual(['/assets/planet-models/saturn.glb']);
});

test('Grand Tour defers Earth detail maps until selection and updates the existing material once', () => {
  const batches: string[][] = [];
  const options: object[] = [];
  const THREE = {
    LoadingManager: class {}, TextureLoader: class {},
    Vector3: class {}, Vector2: class {}, Color: class {},
    MeshPhongMaterial: class { constructor(options: object) { Object.assign(this, options); } },
  };
  const source = read('tour-textures.js').replace(/^import .*;$/gm, '').replace('export function', 'function');
  const visuals = read('earth-visuals.js').replace(/^import .*;$/gm, '').replaceAll('export ', '');
  const createEarthSurface = new Function('THREE', visuals + ';return createEarthSurface;')(THREE);
  const factory = new Function('THREE', 'SPACE', 'loadEarthTextureSet', 'prefersCompactTextures', 'window', 'createEarthSurface',
    source + ';return createTourTextures;')(
    THREE, {}, (_renderer: unknown, _manager: unknown, keys: string[], option: object) => {
      batches.push(keys);
      options.push(option);
      return Object.fromEntries(keys.map(key => [key, { key }]));
    }, () => true, {}, createEarthSurface
  );
  const textures = factory({}, { earthDetails: false });
  const material = textures.planetMaterial({ type: 'earth' });
  expect(batches).toEqual([['day']]);
  const overview = { uniforms: {} };
  material.onBeforeCompile(overview);
  expect(overview.uniforms).toEqual({});
  textures.loadEarthDetails();
  expect(batches).toEqual([['day'], ['normal', 'specular', 'lights']]);
  expect(options[1]).toEqual({ compact: true });
  expect(material.normalMap.key).toBe('normal');
  expect(material.specularMap.key).toBe('specular');
  expect(material.needsUpdate).toBe(true);
  const shader = { uniforms: {}, fragmentShader: '#include <lights_fragment_end>' };
  material.onBeforeCompile(shader);
  expect(shader.uniforms.nightMap.value.key).toBe('lights');
  expect(shader.uniforms.sunDir).toBe(textures.earthSunDir);
  expect(shader.fragmentShader).not.toContain('cloudMap');
  textures.loadEarthDetails();
  expect(batches).toHaveLength(2);
});

test('Saturn upgrades its overview silhouette and tracks the deferred import through completion', async () => {
  const html = read('solar-system.html');
  const start = html.indexOf('  w.loadDetail = () => {');
  const source = html.slice(start, html.indexOf('  // moons orbit', start));
  for (const fail of [false, true]) {
    const events: string[] = [];
    let complete: (value?: object) => void = () => {};
    const fallbackMesh = { visible: true }, fallbackRing = { visible: true };
    const w = { key: 'saturn', mesh: { add: () => events.push('model added') }, loadDetail: () => {} };
    new Function('w', 'hasScientificModel', 'loadingManager', 'planetModels',
      'fallbackMesh', 'fallbackRing', 'console', 'renderer', 'composer', 'camera', 'scene', source)(
      w, true,
      { itemStart: () => events.push('start'), itemEnd: () => events.push('end') },
      { load: (_key: string, onLoad: typeof complete, onError: typeof complete) => {
        events.push('request'); complete = fail ? onError : onLoad;
      } }, fallbackMesh, fallbackRing, { warn: () => {} },
      { getRenderTarget: () => null, setRenderTarget: () => {}, compileAsync: () => Promise.resolve() },
      null, {}, {}
    );
    expect(html).toContain("WORLDS.find(w => w.key === 'saturn').loadDetail();");
    w.loadDetail();
    expect(events).toEqual(['start', 'request']);
    expect(fallbackRing.visible).toBe(true);
    w.loadDetail();
    expect(events).toEqual(['start', 'request']);
    await complete({});
    expect(events).toEqual(fail ? ['start', 'request', 'end'] : ['start', 'request', 'model added', 'end']);
    expect(fallbackMesh.visible).toBe(fail);
    expect(fallbackRing.visible).toBe(fail);
  }
});
