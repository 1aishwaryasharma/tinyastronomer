import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { moduleHash, VERSIONED_MODULES } from "./tools/stamp-module-versions.ts";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { handleRequest } from "./dev-server.ts";
import {
  captureAttempts,
  captureSceneView,
  wallpaperFilename,
  wallpaperSize,
} from "./public/capture.js";
import { teachRadius, teachOrbit } from "./public/tour-scale.js";
import {
  advanceTrackedCoordinate,
  relaxedPlanetDistance,
  sunAndPlanetFrame,
  updatedAutomaticDistance
} from "./public/tour-camera.js";

process.chdir(fileURLToPath(new URL("./public", import.meta.url)));

// 404.html is served for unknown paths with a 404 status. It is a page in the
// markup sense (metadata, local assets, the wordmark) but not a stop on the
// journey: no canonical URL, no redirect rules, no guide, and noindex.
// Mission deep dives sit in folders (missions/voyager-1.html). They are pages
// in every sense below except one: they are chapters of the Missions stop, not
// stops on the journey, so the shared navigation does not list them.
const allPages = (readdirSync(".", { recursive: true }) as string[])
  .filter((file) => file.endsWith(".html") && !file.startsWith("vendor"))
  .sort((a, b) => Number(a.includes("/")) - Number(b.includes("/")) || a.localeCompare(b));
const pages = allPages.filter((file) => file !== "404.html");
const stops = pages.filter((file) => !file.includes("/"));

test("only the public directory is deployable", () => {
  const wrangler = JSON.parse(readFileSync("../wrangler.jsonc", "utf8"));
  expect(wrangler.assets.directory).toBe("./public");
  for (const privatePath of [
    '.agent-device',
    '.argent',
    '.git',
    'dev-server.ts',
    'qa-selectors.test.ts',
    'README.md',
    'site.test.ts',
    'wrangler.jsonc',
  ]) {
    expect(existsSync(privatePath), `${privatePath} must not be a public asset`).toBe(false);
  }
});

test("asset routing is pinned rather than inherited from platform defaults", () => {
  const wrangler = JSON.parse(readFileSync("../wrangler.jsonc", "utf8"));

  // Every canonical URL is extensionless AND slashless. "drop-trailing-slash" is
  // what makes `/missions` (not `/missions/`) the served form, which also keeps
  // the pages' relative `./chrome.js` imports resolving to /chrome.js.
  expect(
    wrangler.assets.html_handling,
    "canonical URLs must not depend on a Cloudflare default",
  ).toBe("drop-trailing-slash");

  // "single-page-application" would answer unknown paths with index.html and
  // a 200, which Google files as a soft 404. "404-page" serves public/404.html
  // with a real 404 status, so the branded page keeps the honest code.
  expect(wrangler.assets.not_found_handling, "unknown paths must be a real 404").toBe("404-page");
});

test("unknown paths get the branded page with a 404 status", async () => {
  const response = handleRequest(new Request("https://tinyastronomer.com/doesnotexist"));
  expect(response.status).toBe(404);
  expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
  expect(response.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
  const body = await response.text();
  expect(body).toContain('<a class="brand" href="/"');
  expect(body).toContain('id="not-found-home"');
  expect(body).toMatch(/<a[^>]+href="\/"[^>]*>Back to the first stop<\/a>/);
  expect(body).toContain('href="/#observations"');
  for (const route of ["/seasons", "/solar-system", "/scale-walk", "/missions", "/sky-tonight"]) {
    expect(body).toContain(`href="${route}"`);
  }
  // No inline script: the page needs no CSP hash and works before any JS runs.
  expect(body).not.toMatch(/<script\b/);

  // The page itself must not become an indexable 200 at /404.
  const page = readFileSync("404.html", "utf8");
  expect(page).toContain('<meta name="robots" content="noindex">');
  const direct = handleRequest(new Request("https://tinyastronomer.com/404"));
  expect(direct.status).toBe(200);
  expect(direct.headers.get("X-Robots-Tag")).toBe("noindex");
  expect(readFileSync("sitemap.xml", "utf8")).not.toContain("/404");
});

test("security headers cover every static response and authorize current inline scripts", () => {
  const headers = readFileSync("_headers", "utf8");
  expect(headers).toMatch(/^\/\*$/m);
  for (const name of [
    "Content-Security-Policy",
    "Cross-Origin-Opener-Policy",
    "Permissions-Policy",
    "Referrer-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "X-Frame-Options",
  ]) {
    expect(headers).toContain(`${name}:`);
  }

  const scriptPolicy = headers.match(/^\s*Content-Security-Policy:\s*(.+)$/m)?.[1] || "";
  expect(scriptPolicy).toContain("script-src 'self'");
  expect(scriptPolicy.match(/script-src[^;]*/)?.[0]).not.toContain("'unsafe-inline'");
  expect(scriptPolicy).toContain("frame-ancestors 'none'");
  expect(scriptPolicy).toContain("object-src 'none'");

  const permissionsPolicy = headers.match(/^\s*Permissions-Policy:\s*(.+)$/m)?.[1] || "";
  expect(permissionsPolicy).toBe(
    "accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(self), gyroscope=(), magnetometer=(), microphone=(), payment=(), publickey-credentials-get=(), usb=()",
  );

  const liveHashes = new Set<string>();
  for (const page of allPages) {
    const html = readFileSync(page, "utf8");
    for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc=["']/i.test(match[1] || "")) continue;
      const digest = createHash("sha256").update(match[2]).digest("base64");
      expect(scriptPolicy, `${page}: CSP is missing its inline-script hash`).toContain(
        `'sha256-${digest}'`,
      );
      liveHashes.add(`sha256-${digest}`);
    }
  }

  // Editing an inline script changes its hash, so the old one has to go with it.
  // Without this the policy silently accumulates hashes for scripts that no
  // longer exist, widening script-src for bodies nobody can review.
  const declaredHashes =
    scriptPolicy.match(/script-src[^;]*/)?.[0].match(/sha256-[A-Za-z0-9+/=]+/g) ?? [];
  for (const declared of declaredHashes) {
    expect(liveHashes.has(declared), `CSP lists ${declared}, which no inline script matches`).toBe(
      true,
    );
  }
});

test("dev server answers invalid percent-encoding with 400 and security headers", async () => {
  const response = handleRequest(new Request("http://127.0.0.1/%"));
  expect(response.status).toBe(400);
  expect(await response.text()).toBe("Bad request\n");
  for (const name of [
    "Content-Security-Policy",
    "Cross-Origin-Opener-Policy",
    "Permissions-Policy",
    "Referrer-Policy",
    "Strict-Transport-Security",
    "X-Content-Type-Options",
    "X-Frame-Options",
  ]) {
    expect(response.headers.get(name), `${name} missing on 400`).toBeTruthy();
  }
});

describe.each(allPages)("%s", (file) => {
  const html = readFileSync(file, "utf8");

  test("has core document metadata", () => {
    expect(html).toMatch(/<html\s[^>]*lang=/i);
    expect(html).toMatch(/<meta\s+name=["']viewport["']/i);
    expect(html).toMatch(/<title>[^<]+<\/title>/i);
  });

  test("has unique IDs", () => {
    const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("references existing local files", () => {
    const references = [...html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)]
      .map((match) => match[1])
      .filter((value) => !/^(?:https?:|data:|#|javascript:)/i.test(value))
      .map((value) => value.split(/[?#]/)[0]);

    for (const reference of references) {
      const localPath = reference === "/"
        ? "index.html"
        : reference.startsWith("/")
          ? reference.slice(1)
          : reference;
      const deployablePath = existsSync(localPath) ? localPath : `${localPath}.html`;
      expect(existsSync(deployablePath), `${file}: missing ${reference}`).toBe(true);
    }
  });

  test('scripts are served locally', () => {
    const srcs = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(
      (match) => match[1],
    );
    for (const src of srcs) {
      expect(src).not.toMatch(/^(?:https?:)?\/\//);
    }
    for (const match of html.matchAll(/from\s+["']([^"']+)["']/g)) {
      expect(match[1]).not.toMatch(/^(?:https?:)?\/\//);
    }
  });

  test('inline scripts parse', () => {
    for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
      const attrs = match[1] || '';
      // import maps are JSON, not JS; skip them.
      if (/\btype=["'](?:importmap|application\/ld\+json)["']/i.test(attrs)) continue;
      const source = match[2];
      if (/\btype=["']module["']/i.test(attrs)) {
        // Parse actual module syntax, including imports and top-level await.
        expect(() => new Bun.Transpiler({ loader: 'js' }).transformSync(source)).not.toThrow();
      } else {
        expect(() => new Function(source)).not.toThrow();
      }
    }
  });

  test("range inputs have accessible names", () => {
    const ranges = [...html.matchAll(/<input\b[^>]*type=["']range["'][^>]*>/gi)].map(
      (match) => match[0],
    );
    for (const input of ranges) {
      expect(input).toMatch(/\baria-(?:label|labelledby)=["'][^"']+["']/i);
    }
  });

  test("buttons have explicit types", () => {
    const buttons = [...html.matchAll(/<button\b[^>]*>/gi)].map((match) => match[0]);
    for (const button of buttons) {
      expect(button).toMatch(/\btype=["'](?:button|submit|reset)["']/i);
    }
  });

  test("toggle buttons expose their state", () => {
    const toggles = [...html.matchAll(/<button\b[^>]*class=["'][^"']*\btoggle-btn\b[^"']*["'][^>]*>/gi)]
      .map((match) => match[0])
      .filter((toggle) => !/\bid=["']save-view-btn["']/i.test(toggle));
    for (const toggle of toggles) {
      expect(toggle).toMatch(/\baria-pressed=["'](?:true|false)["']/i);
    }
  });
});

test("shared scene navigation points to every live page", () => {
  const chrome = readFileSync("chrome.js", "utf8");
  for (const page of stops) {
    const route = page === "index.html" ? "/" : `/${page.replace(/\.html$/, "")}`;
    expect(chrome, `navigation does not include ${route}`).toContain(`href: '${route}`);
  }
});

test("shared navigation opens the Light Study instead of the home deck", () => {
  const chrome = readFileSync("chrome.js", "utf8");
  expect(chrome).toContain("href: '/#light-study', key: 'light'");
});

test("the obsolete duplicate page is not shipped", () => {
  expect(existsSync("sun-earth-moon (1).html")).toBe(false);
});

test('shared assets use a consistent cache-busting version', () => {
  const versions = new Set<string>();
  for (const page of allPages) {
    const html = readFileSync(page, 'utf8');
    for (const match of html.matchAll(/common\.css\?v=([^"'&]+)/g)) {
      versions.add(match[1]);
    }
  }
  expect(versions.size).toBe(1);
});

test('interactive scenes expose canvas descriptions and live announcements', () => {
  const common = readFileSync('common.js', 'utf8');
  const chrome = readFileSync('chrome.js', 'utf8');
  expect(common).toContain("renderer.domElement.setAttribute('aria-describedby', description.id)");
  expect(common).toContain('createScene requires canvasDescriptionId to reference a text equivalent');
  expect(chrome).toContain("status.setAttribute('aria-live', 'polite')");
  expect(chrome).toContain("status.setAttribute('aria-atomic', 'true')");
  expect(chrome).toContain('return { announce };');
  expect(chrome).not.toContain('describe(text)');

  for (const page of ['index.html', 'solar-system.html', 'seasons.html', 'scale-walk.html']) {
    const html = readFileSync(page, 'utf8');
    const description = html.match(/<p id="scene-description" class="sr-only">([^<]+)<\/p>/)?.[1];
    expect(description?.length, `${page} needs a real scene-specific text equivalent`).toBeGreaterThan(80);
    expect(html).toContain("canvasDescriptionId: 'scene-description'");
    expect(html, `${page} needs user-triggered scene announcements`).toContain('setup.accessibility.announce(');
  }
  const sky = readFileSync('sky-tonight.html', 'utf8');
  expect(sky).toContain('<canvas id="sky" aria-hidden="true"></canvas>');
  expect(sky).toContain('SPACE.initSceneAccessibility()');
  expect(sky).toContain('accessibility.announce(');
  expect(readFileSync('missions.html', 'utf8')).toContain('<canvas id="bg" aria-hidden="true"></canvas>');
});

test('keyboard focus on an edge-to-edge scene uses a compact cue', () => {
  const commonCss = readFileSync('common.css', 'utf8');

  expect(commonCss).toMatch(
    /canvas:focus-visible\s*\{[^}]*outline:\s*none/
  );
  expect(commonCss).toMatch(
    /#canvas-container:has\(canvas:focus-visible\)::after\s*\{[^}]*content:\s*['"]Keyboard controls active['"]/
  );
});

test('system reduced-motion preference uses play state as the animation policy', () => {
  const common = readFileSync('common.js', 'utf8');
  const chrome = readFileSync('chrome.js', 'utf8');
  expect(readFileSync('motion.js', 'utf8')).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
  for (const file of ['chrome.js', 'home-launch.js', 'home-sky.js', 'tour-cinema.js']) {
    expect(readFileSync(file, 'utf8')).not.toContain("matchMedia('(prefers-reduced-motion: reduce)')");
  }
  expect(chrome).not.toContain('Reduced motion');
  expect(common).toContain('sim.playing = !sim.playing');

  const index = readFileSync('index.html', 'utf8');
  const solar = readFileSync('solar-system.html', 'utf8');
  const seasons = readFileSync('seasons.html', 'utf8');
  for (const page of [index, solar, seasons]) {
    expect(page).toContain('playing: !SPACE.prefersReducedMotion');
    expect(page).toContain('SPACE.wirePlayPause(');
  }
  expect(index).toContain('if (sim.playing) {\n    sim.time +=');
  expect(index).not.toContain('playing && !SPACE.prefersReducedMotion');
  expect(index.match(/setPlaying\(!SPACE\.prefersReducedMotion\)/g)?.length).toBe(4);
  expect(index).not.toContain('setPlaying(true)');
  expect(solar).toContain('if (sim.playing) {\n    sim.timeDays +=');
  expect(seasons).toContain('if (state.playing){\n    state.theta=');
});

test('Three.js is loaded as a local ES module', () => {
  const commonJs = readFileSync('common.js', 'utf8');
  expect(commonJs).toMatch(/from\s+['"]three['"]/);
  expect(commonJs).toContain('three/addons/postprocessing/');
  expect(commonJs).toContain('renderer.shadowMap.type = opts.shadowMapType ?? THREE.PCFShadowMap');
  expect(commonJs).not.toContain('THREE.PCFSoftShadowMap');
  expect(existsSync('vendor/three/three.module.min.js')).toBe(true);
  expect(existsSync('vendor/three/three.core.min.js')).toBe(true);
  for (const page of ['index.html', 'solar-system.html', 'seasons.html', 'scale-walk.html']) {
    const html = readFileSync(page, 'utf8');
    expect(html).toContain('type="importmap"');
    expect(html).toContain('three.module.min.js');
    expect(html).not.toContain('three.min.js');
  }
  for (const page of ['missions.html', 'sky-tonight.html']) {
    const html = readFileSync(page, 'utf8');
    expect(html).toContain("./chrome.js");
    expect(html).not.toContain('type="importmap"');
    expect(html).not.toContain('common.js');
  }
});

test('Sky Tonight loads the vendored Astronomy Engine ES module', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  const forecast = readFileSync('sky-forecast.js', 'utf8');
  expect(existsSync('vendor/astronomy-engine/astronomy.min.js')).toBe(true);
  expect(existsSync('vendor/astronomy-engine/LICENSE')).toBe(true);
  expect(existsSync('vendor/astronomy-engine/VERSION')).toBe(true);
  expect(sky).toContain("./sky-forecast.js");
  expect(forecast).toContain("./vendor/astronomy-engine/astronomy.min.js");
});

test('Grand Tour uses traceable scientific surface assets', () => {
  const tour = readFileSync('solar-system.html', 'utf8');
  const models = readFileSync('planet-models.js', 'utf8');
  const textures = readFileSync('tour-textures.js', 'utf8');
  const earthVisuals = readFileSync('earth-visuals.js', 'utf8');
  const manifest = readFileSync('assets/planet-models/README.md', 'utf8');

  expect(tour).toContain('createPlanetModelLoader');
  expect(textures).toContain('loadEarthTextureSet');
  expect(earthVisuals).toContain('assets/earth/day-4k.jpg');
  expect(earthVisuals).toContain('assets/earth/lights-2k.webp');
  // No spacecraft has mapped these: a plain colour, never an invented surface.
  for (const key of ['eris', 'haumea', 'makemake']) {
    expect(models).not.toContain(`${key}.glb`);
    expect(existsSync(`assets/teaching-textures/${key}.webp`)).toBe(false);
  }
  for (const key of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'ceres', 'pluto']) {
    expect(models).toContain(`assets/planet-models/${key}.glb`);
    expect(existsSync(`assets/planet-models/${key}.glb`)).toBe(true);
    expect(manifest).toContain(`${key}.glb`);
  }
});

test('Earth visuals have one scientifically shaped asset seam', () => {
  const earthVisuals = readFileSync('earth-visuals.js', 'utf8');
  const consumers = ['index.html', 'seasons.html', 'solar-system.html', 'tour-textures.js']
    .map(file => readFileSync(file, 'utf8'));

  expect(earthVisuals).toContain('EQUATORIAL_RADIUS_KM = 6378.137');
  expect(earthVisuals).toContain('POLAR_RADIUS_KM = 6356.752314245');
  expect(earthVisuals).toContain('createEarthGeometry');
  for (const consumer of consumers) {
    expect(consumer).toContain('earth-visuals.js');
    expect(consumer).not.toContain('assets/earth/day-4k.jpg');
    expect(consumer).not.toContain('assets/earth/lights-2k.webp');
  }
});

test('planet lighting and radius normalization retain physical meaning', () => {
  const index = readFileSync('index.html', 'utf8');
  const seasons = readFileSync('seasons.html', 'utf8');
  const tour = readFileSync('solar-system.html', 'utf8');
  const models = readFileSync('planet-models.js', 'utf8');

  for (const scene of [index, seasons, tour]) expect(scene).not.toContain('new THREE.AmbientLight');
  expect(models).toContain('Math.cbrt(size.x * size.y * size.z)');
  expect(models).toContain("root.position.copy(center).multiplyScalar(-modelScale)");
  expect(tour).toContain("w.type === 'earth' ? createEarthGeometry(1, 96, 64) : unitSphere");
});

test('vendored Three.js retains its original MIT notice', () => {
  const notice = readFileSync('vendor/three/LICENSE', 'utf8');
  const projectLicense = readFileSync('../LICENSE', 'utf8');
  expect(notice).toContain('Copyright © 2010-2026 three.js authors');
  expect(notice).toContain('Permission is hereby granted, free of charge');
  expect(projectLicense).toContain('vendor/three/LICENSE');
});

test('project credits appear only on the home screen', () => {
  const home = readFileSync('index.html', 'utf8');
  const chrome = readFileSync('chrome.js', 'utf8');
  const sources = [
    'https://science.nasa.gov/',
    'https://www.jpl.nasa.gov/',
    'https://www.noaa.gov/',
    'https://aa.usno.navy.mil/'
  ];

  expect(home).toContain('aria-label="Project credits"');
  expect(home).toContain('https://threejs.org/');
  expect(home).not.toContain('https://github.com/1aishwaryasharma/tinyastronomer');
  expect(chrome).not.toContain('scene-menu-credits');
  expect(chrome).not.toContain('https://threejs.org/');
  expect(chrome).not.toContain('github.com');
  for (const source of sources) {
    expect(home).toContain(source);
    expect(chrome).not.toContain(source);
  }
});

test('asset documentation does not call quantized geometry lossless', () => {
  const readme = readFileSync('../README.md', 'utf8');
  expect(readme).not.toContain('lossless geometry quantization');
  expect(readme).toContain('preserve topology while using geometry quantization');
});

test('Light Study includes a night-side aurora around the magnetic poles', () => {
  const index = readFileSync('index.html', 'utf8');
  const common = readFileSync('common.js', 'utf8');
  expect(common).toContain('function createAurora');
  expect(common).toContain('uMagNorth');
  expect(index).toContain('SPACE.createAurora');
  expect(index).toContain('data-preset="aurora"');
  expect(index).toContain('id="toggle-aurora"');
});

test('Aurora stays off until its preset selects it', () => {
  const index = readFileSync('index.html', 'utf8');
  expect(index).toMatch(/toggle-aurora[^>]*aria-pressed=["']false["']/);
  expect(index).toContain('showAurora: false');
  expect(index).toContain('AURORA.mesh.visible = false');
  // applyPreset clears it, so only the aurora preset's apply() re-enables it.
  expect(index).toContain('setAuroraVisible(true)');
});

test('Aurora surface stays temporally stable so it cannot flicker over Earth', () => {
  const common = readFileSync('common.js', 'utf8');
  const aurora = common.slice(
    common.indexOf('function createAurora'),
    common.indexOf('// ── Custom orbit-camera controls')
  );
  // Local noise must stay fixed to the rotating Earth. The visible response
  // to a solar storm is one slow, uniform intensity envelope instead.
  expect(aurora).not.toContain('uTime');
  expect(aurora).not.toContain('uOutputScale');
  expect(aurora).toContain('uIntensity');
  expect(aurora).toContain('col * glow * 1.1');
  // The static pattern is baked once into a texture; the fragment shader must
  // not re-run simplex noise per fragment (it made fragment-heavy views like
  // the top-down oval too slow for smooth motion).
  expect(aurora).toContain('texture2D(uPattern');
  expect(aurora).not.toContain('snoise(p');
  expect(aurora).not.toContain('fbm3(p');
  // GLSL smoothstep requires edge0 < edge1. Invert the result rather than
  // reversing its edges, which is undefined and varies between GPU drivers.
  expect(aurora).toContain('1.0 - smoothstep(-0.06, 0.18');
  expect(aurora).not.toContain('smoothstep(0.18, -0.06');
});

test('quality governor backs off after a failed upgrade instead of oscillating', () => {
  const common = readFileSync('common.js', 'utf8');
  const governor = common.slice(
    common.indexOf('function createQualityGovernor'),
    common.indexOf('// ── Keyboard camera control')
  );
  // Every tier change resizes the canvas — a visible flash. A view whose cost
  // sits between two tiers (the aurora oval seen top-down) must settle rather
  // than flap up and down every few seconds.
  expect(governor).toContain('lastUpgradeAt');
  expect(governor).toContain('FLAP_WINDOW_MS');
  expect(governor).toContain('upgradeDwellS = Math.min(upgradeDwellS * 4, MAX_DWELL_S)');
  expect(governor).toContain('headroomTime > upgradeDwellS');
  expect(governor).not.toContain('headroomTime > 6)');
});

test('Polar Lights cannot resize the framebuffer during an orbit drag', () => {
  const common = readFileSync('common.js', 'utf8');
  const index = readFileSync('index.html', 'utf8');
  const controls = common.slice(
    common.indexOf('function createOrbitControls'),
    common.indexOf('// ── Adaptive quality governor')
  );
  const governor = common.slice(
    common.indexOf('function createQualityGovernor'),
    common.indexOf('// ── Keyboard camera control')
  );

  expect(controls).toContain('interacting: false');
  expect(controls).toContain('cam.interacting = true');
  expect(controls).toContain('cam.interacting = false');
  expect(governor).toContain('frame(rawDt, interactionActive = false)');
  expect(governor).toContain('if (interactionActive || now < warmupUntil)');
  expect(governor).toContain('downgradeTime += rawDt');
  expect(governor).toContain('downgradeTime > DOWNGRADE_DWELL_S');
  expect(index).toContain('quality.frame(rawDt, cam.interacting)');

  // Execute the real governor with renderer/composer spies. A sustained drag
  // must never call the resize path that produced the visible Polar flash,
  // while genuinely slow settled frames must still be allowed to adapt.
  let now = 0;
  const resizeCalls: string[] = [];
  const makeSurface = (name: string) => ({
    setPixelRatio(value: number) { resizeCalls.push(`${name}.pixelRatio:${value}`); },
    setSize(width: number, height: number) {
      resizeCalls.push(`${name}.size:${width}x${height}`);
    },
  });
  const createQualityGovernor = new Function(
    'performance',
    'window',
    `${governor}; return createQualityGovernor;`,
  )(
    { now: () => now },
    { devicePixelRatio: 2, innerWidth: 1280, innerHeight: 800 },
  );
  const quality = createQualityGovernor({
    renderer: makeSurface('renderer'),
    composer: makeSurface('composer'),
    bloomPass: { enabled: true },
  });

  for (let frame = 0; frame < 20 * 60; frame++) {
    now += 1000 / 60;
    quality.frame(1 / 60, true);
  }
  expect(quality.tier).toBe(0);
  expect(resizeCalls).toEqual([]);

  for (let frame = 0; frame < 30; frame++) {
    now += 50;
    quality.frame(0.05, false);
  }
  expect(quality.tier).toBe(1);
  expect(resizeCalls.length).toBeGreaterThan(0);
});

test('every orbit-control scene keeps camera drags out of the quality governor', () => {
  for (const page of ['index.html', 'solar-system.html', 'seasons.html', 'scale-walk.html']) {
    const html = readFileSync(page, 'utf8');
    expect(html).toContain('SPACE.createOrbitControls(');
    expect(html.match(/quality\.frame\([^)]*\)/g)).toEqual(['quality.frame(rawDt, cam.interacting)']);
  }
});

test('attaching a shadow light does not clear or reallocate the live canvas', () => {
  const common = readFileSync('common.js', 'utf8');
  const governor = common.slice(common.indexOf('function createQualityGovernor'), common.indexOf('// ── Keyboard camera control'));
  const calls: string[] = [];
  const surface = {
    setPixelRatio() { calls.push('ratio'); },
    setSize() { calls.push('size'); },
  };
  const createGovernor = new Function('performance', 'window', `${governor}; return createQualityGovernor;`)(
    { now: () => 0 }, { devicePixelRatio: 2, innerWidth: 1280, innerHeight: 800 }
  );
  const quality = createGovernor({ renderer: surface, composer: surface });
  quality.setShadowLight({ shadow: { mapSize: { x: 2048 } } });
  expect(calls).toEqual([]);
});

function sceneNoticePage(loaded = true) {
  const common = readFileSync('common.js', 'utf8');
  const source = common.slice(
    common.indexOf('let clearPassingNotice'),
    common.indexOf('function createRenderer')
  );
  const loaderSource = common.slice(
    common.indexOf('function createLoader'),
    common.indexOf('// ── On-screen camera buttons')
  );
  const classes = new Set<string>(loaded ? ['hidden'] : []);
  const attrs: Record<string, string> = loaded ? { role: 'status', 'aria-hidden': 'true' } : { role: 'status' };
  const text = { textContent: 'Charting the planets…', parentNode: null as unknown };
  const bar = { hidden: false, querySelector: () => null, setAttribute() {} };
  const buttons: { textContent: string; removed: boolean; click: () => void }[] = [];
  text.parentNode = { appendChild() {} };
  const loader = {
    classList: {
      contains: (name: string) => classes.has(name),
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
    },
    setAttribute(name: string, value: string) { attrs[name] = value; },
    removeAttribute(name: string) { delete attrs[name]; },
    querySelector: (selector: string) => (selector === '.loader-text' ? text : selector === '.loader-bar' ? bar : null),
  };
  const document = {
    getElementById: (id: string) => (id === 'loader' ? loader : null),
    createElement() {
      const button = {
        textContent: '', removed: false, click: () => {},
        addEventListener(_type: string, fn: () => void) { button.click = fn; },
        remove() { button.removed = true; },
      };
      buttons.push(button);
      return button;
    },
  };
  let pending: (() => void) | null = null;
  let reloads = 0;
  const api = new Function('document', 'location', 'setTimeout', 'clearTimeout', 'console',
    'window', 'clamp',
    `${source}; ${loaderSource}; return { showSceneNotice, failWebGL, watchContextLoss, createLoader };`
  )(document, { reload: () => reloads++ },
    (fn: () => void) => { pending = fn; return 1; }, () => { pending = null; }, { error() {} },
    { setTimeout() {} }, (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)));
  return {
    ...api, classes, attrs, text, bar, buttons,
    runTimer: () => pending!(), hasTimer: () => pending !== null, reloads: () => reloads,
  };
}

test('a WebGL context that stays lost shows a reload alert until it comes back', () => {
  const p = sceneNoticePage();
  const listeners: Record<string, () => void> = {};
  p.watchContextLoss({ addEventListener(type: string, fn: () => void) { listeners[type] = fn; } });

  // A quick restore never shows anything.
  listeners.webglcontextlost();
  listeners.webglcontextrestored();
  expect(p.hasTimer()).toBe(false);
  expect(p.classes.has('hidden')).toBe(true);

  listeners.webglcontextlost();
  p.runTimer();
  expect(p.classes.has('loader-failed')).toBe(true);
  expect(p.attrs.role).toBe('alert');
  expect(p.attrs['aria-hidden']).toBeUndefined();
  expect(p.text.textContent).toContain('3D view stopped');
  expect(p.buttons[0].textContent).toBe('Reload');
  p.buttons[0].click();
  expect(p.reloads()).toBe(1);

  listeners.webglcontextrestored();
  expect(p.buttons[0].removed).toBe(true);
  expect(p.classes.has('hidden')).toBe(true);
  expect(p.classes.has('loader-failed')).toBe(false);
  expect(p.attrs.role).toBe('status');
  expect(p.text.textContent).toBe('Charting the planets…');
});

test('a context lost while loading does not leave the loader up once it returns', () => {
  const p = sceneNoticePage(false);
  const listeners: Record<string, () => void> = {};
  p.watchContextLoss({ addEventListener(type: string, fn: () => void) { listeners[type] = fn; } });
  const hide = p.createLoader(null);
  listeners.webglcontextlost();
  p.runTimer();
  // Loading finishes underneath the notice, which stays readable.
  hide();
  expect(p.classes.has('loader-failed')).toBe(true);
  expect(p.attrs['aria-hidden']).toBeUndefined();
  listeners.webglcontextrestored();
  expect(p.classes.has('hidden')).toBe(true);
  expect(p.classes.has('loader-failed')).toBe(false);
  expect(p.attrs['aria-hidden']).toBe('true');
});

test('the first scene notice stays up when a later failure follows it', () => {
  const p = sceneNoticePage();
  p.failWebGL();
  expect(p.text.textContent).toContain('cannot run the 3D view');
  expect(p.bar.hidden).toBe(true);
  expect(p.showSceneNotice('The 3D view stopped.', { reload: true })).toBeNull();
  expect(p.text.textContent).toContain('cannot run the 3D view');
  expect(p.buttons).toEqual([]);
});

// kit.loadModel from mission-scene.js with a model fetch that always fails.
function failingModelLoad(p: ReturnType<typeof sceneNoticePage>, setTimer: (fn: () => void, ms: number) => void, hideLoader = () => {}) {
  const kit = readFileSync('mission-scene.js', 'utf8');
  const source = kit.slice(kit.indexOf('function loadModel'), kit.indexOf('/* ── Worlds'));
  return new Function('SPACE', 'models', 'renderer', 'container', 'invalidate', 'hideLoader', 'setTimeout', 'console', 'MODEL_NOTICE_MS',
    `${source}; return loadModel;`
  )(
    { showSceneNotice: p.showSceneNotice },
    { loadGltf: (_url: string, _ok: unknown, fail: (error: Error) => void) => fail(new Error('404')) },
    {}, { style: {} }, () => {}, hideLoader, setTimer, { warn() {} }, 10000,
  ) as (url: string, onLoad: () => void) => void;
}

test('a mission model that cannot load says so in the loader chip, briefly, and the page carries on', () => {
  const p = sceneNoticePage(false);
  let hidden = 0, loaded = 0, clear: (() => void) | null = null, wait = 0;
  failingModelLoad(p, (fn, ms) => { clear = fn; wait = ms; }, () => { hidden++; })('/m.glb', () => { loaded++; });
  expect(loaded).toBe(0);
  expect(hidden).toBe(1);
  expect(p.classes.has('loader-failed')).toBe(true);
  expect(p.attrs.role).toBe('alert');
  expect(p.text.textContent).toContain('3D model unavailable');
  expect(p.text.textContent).toContain('story carries on');
  expect(p.bar.hidden).toBe(true);
  expect(p.buttons).toEqual([]);
  // It is not a permanent curtain: the chip goes once it has been read.
  expect(wait).toBe(10000);
  clear!();
  expect(p.classes.has('loader-failed')).toBe(false);
  expect(p.attrs.role).toBe('status');
});

test('a notice that is already up is kept when the model fails too', () => {
  const p = sceneNoticePage(false);
  p.failWebGL();
  let timers = 0;
  failingModelLoad(p, () => { timers++; })('/m.glb', () => {});
  expect(p.text.textContent).toContain('cannot run the 3D view');
  expect(timers).toBe(0);
});

test('a later failure replaces the passing model notice, and the model notice timing out does not take it down', () => {
  const p = sceneNoticePage(false);
  let clear: (() => void) | null = null;
  failingModelLoad(p, (fn) => { clear = fn; })('/m.glb', () => {});
  expect(p.text.textContent).toContain('3D model unavailable');
  expect(p.showSceneNotice('The 3D view stopped.', { reload: true })).not.toBeNull();
  expect(p.text.textContent).toBe('The 3D view stopped.');
  expect(p.buttons).toHaveLength(1);
  clear!();
  expect(p.text.textContent).toBe('The 3D view stopped.');
  expect(p.classes.has('loader-failed')).toBe(true);
});

test('adaptive quality follows the preview container and its expansion into a study', () => {
  const common = readFileSync('common.js', 'utf8');
  const governor = common.slice(
    common.indexOf('function createQualityGovernor'),
    common.indexOf('// ── Keyboard camera control')
  );
  let now = 0;
  let size = { width: 343, height: 272 };
  const sizes: number[][] = [];
  const surface = {
    setPixelRatio() {},
    setSize(width: number, height: number) { sizes.push([width, height]); },
  };
  const createGovernor = new Function('performance', 'window',
    `${governor}; return createQualityGovernor;`
  )({ now: () => now }, { innerWidth: 1280, innerHeight: 800 });
  const quality = createGovernor({
    renderer: surface, composer: surface, getSize: () => size
  });
  for (let frame = 0; frame < 80; frame++) {
    now += 50;
    quality.frame(0.05);
  }
  // DPR 1 tiers share the same resolution: a downgrade must not clear it.
  expect(quality.tier).toBe(1);
  expect(sizes).toEqual([]);
  sizes.length = 0;
  size = { width: 1280, height: 800 };
  for (let frame = 0; frame < 100; frame++) {
    now += 50;
    quality.frame(0.05);
  }
  expect(sizes.length).toBeGreaterThan(0);
  expect(sizes.every(([w, h]) => w === 1280 && h === 800)).toBe(true);
});

test('render diagnostics stay opt-in and cost nothing by default', () => {
  const common = readFileSync('common.js', 'utf8');
  // The overlay is a debugging aid for glitches that only reproduce on real
  // hardware. It must never install itself for ordinary visitors.
  expect(common).toContain('function installDiagnostics');
  expect(common).toContain("/[?&]diag=1\\b/.test(window.location.search)");
  const createScene = common.slice(
    common.indexOf('function createScene'),
    common.indexOf('function installDiagnostics')
  );
  const guard = createScene.match(/if \(\/\[\?&\]diag=1[^\n]*\n/)?.[0] || '';
  expect(guard).toContain('installDiagnostics(setup)');
  // Exactly one call site, and it is the guarded one.
  expect(common.match(/installDiagnostics\(/g)?.length).toBe(2);
});

test('Polar Lights visualizes the solar-eruption-to-aurora chain', () => {
  const index = readFileSync('index.html', 'utf8');
  expect(index).toContain('function createSolarStorm');
  expect(index).toContain('SOLAR_STORM.update');
  expect(index).toContain('start.copy(sunGroup.position)');
  expect(index).toContain('approachPoint.lerp(arrivalPoint, funnel)');
  expect(index).toContain('AURORA.uniforms.uIntensity.value = impact');
});

test('Polar Lights and Ocean Tides leave the orbit camera under user control', () => {
  const index = readFileSync('index.html', 'utf8');
  const solarUpdate = index.slice(
    index.indexOf('function updateSolarStorm'),
    index.indexOf('function updateTides')
  );
  const tideUpdate = index.slice(
    index.indexOf('function updateTides'),
    index.indexOf('// 10. PRESETS')
  );
  for (const update of [solarUpdate, tideUpdate]) {
    expect(update).not.toContain('cam.azimuthTarget');
    expect(update).not.toContain('cam.elevationTarget');
    expect(update).not.toContain('cam.distanceTarget');
    expect(update).not.toContain('cam.target.set');
  }
});

test('Polar Lights suppresses the outer solar corona that flashes at the viewport edge', () => {
  const index = readFileSync('index.html', 'utf8');
  const applyPreset = index.slice(
    index.indexOf('function applyPreset'),
    index.indexOf('presetEls.forEach')
  );
  expect(applyPreset).toContain("sunCorona.visible = name !== 'aurora'");
});

test('Polar Lights holds Earth steady to avoid top-down texture flicker', () => {
  const index = readFileSync('index.html', 'utf8');
  const animate = index.slice(
    index.indexOf('function animate'),
    index.indexOf('SPACE.createLoader')
  );
  expect(animate).toContain("sim.preset === 'aurora' ? 0 : sim.earthSpinSpeed");
  expect(animate).toContain('sim.earthRotation += dt * sim.speed * earthSpinRate');
  expect(animate).toContain('earth.rotation.y = sim.earthRotation');
});

test('Solar-storm particles meet the rotating aurora oval above Earth', () => {
  const index = readFileSync('index.html', 'utf8');
  const storm = index.slice(
    index.indexOf('function createSolarStorm'),
    index.indexOf('// Earth axis helper line')
  );
  expect(storm).toContain('function auroraOvalWorldPoint');
  expect(storm).toContain('AURORA.uniforms.uMagNorth.value');
  expect(storm).toContain('earth.localToWorld(target)');
  expect(storm).toContain('AURORA_ARRIVAL_RADIUS = EARTH_RADIUS * 1.075');
  expect(index).toContain('SPACE.createAurora(EARTH_RADIUS * 1.028)');
  expect(storm).toMatch(/auroraOvalWorldPoint\([\s\S]*?arrivalPoint/);
  expect(storm).toContain('updateFieldGuide(northGuide, nightLongitude)');
  expect(storm).not.toContain('THREE.MathUtils.lerp(positions[o], -0.08');
});

test('Light Study includes an animated ocean-tide model', () => {
  const index = readFileSync('index.html', 'utf8');
  expect(index).toContain('data-preset="tides"');
  expect(index).toContain('function createOceanTide');
  expect(index).toContain('Most coasts experience about two high and two low tides each lunar day');
  expect(index).toContain('spring tides');
  expect(index).toContain('neap tides');
  // The bulge is the P2 (quadrupole) stretch of each pull, so spring and
  // neap alignments fall out of the same shader.
  expect(index).toContain('1.5 * pow(dot(p, uMoonDir), 2.0) - 0.5');
  expect(index).toContain('uMoonAmp');
  expect(index).toContain('uSunAmp');
});

test('Tide overlay stays hidden outside its preset', () => {
  const index = readFileSync('index.html', 'utf8');
  expect(index).toContain('TIDE.shell.visible = false');
  expect(index).toMatch(/if \(sim\.preset !== 'tides'\)/);
  expect(index).not.toContain('Your beach');
  expect(index).not.toContain('TIDE.marker');
});

test('Ocean Tides and Polar Lights do not show guided instruction overlays', () => {
  const index = readFileSync('index.html', 'utf8');
  expect(index).not.toContain('id="aurora-stage"');
  expect(index).not.toContain('id="tide-stage"');
  expect(index).not.toContain('1 / 4');
});

test('scene navigation is one journey with progress and a next stop', () => {
  const chrome = readFileSync('chrome.js', 'utf8');
  expect(chrome).toContain("JOURNEY_KEY = 'ta-journey'");
  expect(chrome).toContain('Your journey');
  expect(chrome).toContain('Next stop');
  expect(chrome).toContain('Journey complete');
});

test('missions link to the worlds they explored', () => {
  const missions = readFileSync('missions.html', 'utf8');
  // Perseverance has a deep dive in place of its card; the way to Mars is there.
  expect(readFileSync('missions/perseverance.html', 'utf8')).toContain('<a class="foot-next" href="/solar-system?planet=mars">');
  // New Horizons has a deep dive in place of its card; the way to Pluto is there.
  expect(readFileSync('missions/new-horizons.html', 'utf8')).toContain('<a class="foot-next" href="/solar-system?planet=pluto">');
  // Parker Solar Probe has one too; the way to the Sun is there.
  expect(readFileSync('missions/parker-solar-probe.html', 'utf8')).toContain('<a class="foot-next" href="/#light-study">');
  // Apollo 11 has one as well; the way to the Moon's phases is there. No
  // card left on the page points at the Light Study.
  expect(readFileSync('missions/apollo-11.html', 'utf8')).toContain('<a class="foot-next" href="/#light-study">Watch the Moon\'s phases in Earth &amp; Moon →</a>');
  expect([...missions.matchAll(/<a class="go" href="([^"]+)">[^<]*Light Study[^<]*<\/a>/g)]).toHaveLength(0);
  // Hubble has one too; the way out to tonight's sky, which its card gave, is there.
  expect(readFileSync('missions/hubble.html', 'utf8')).toContain('<a class="foot-next" href="/sky-tonight">');
  expect(missions).toContain('id="dive-voyager-km"');
  expect(missions).toContain('KM_PER_SEC');
});

test('grand tour honours body deep links', () => {
  const tour = readFileSync('solar-system.html', 'utf8');
  expect(tour).toContain('function applyBodyHash');
  expect(tour).toContain("window.addEventListener('hashchange', applyBodyHash)");
});

test('Grand Tour body framing leaves enough visual breathing room', () => {
  const fov = 45;
  const apparentHeight = (radius: number, distance: number) =>
    (2 * Math.asin(radius / distance)) / (fov * Math.PI / 180);

  const mercuryRadius = teachRadius(2440);
  const mercuryOrbit = teachOrbit(0.387);
  const mercuryFrame = sunAndPlanetFrame({
    aspect: 1.6,
    planetRadius: mercuryRadius,
    separation: mercuryOrbit,
    sunRadius: 3.4,
    verticalFovDegrees: fov
  });
  const jupiterRadius = teachRadius(69911);
  const jupiterDistance = relaxedPlanetDistance({
    aspect: 1.6,
    extent: 3.6 + 0.14,
    planetRadius: jupiterRadius,
    verticalFovDegrees: fov
  });
  expect({
    jupiterFits: apparentHeight(jupiterRadius, jupiterDistance) <= 0.17,
    sunFits: apparentHeight(3.4, mercuryFrame.distance) <= 0.30
  }).toEqual({ jupiterFits: true, sunFits: true });
});

test('Grand Tour tracking carries forward a moving body without camera lag', () => {
  expect(advanceTrackedCoordinate(10, 12, 10, 0.1, false)).toBe(12);
});

test('Grand Tour automatic framing follows viewport changes but preserves manual zoom', () => {
  const landscape = sunAndPlanetFrame({
    aspect: 1.6,
    planetRadius: teachRadius(2440),
    separation: teachOrbit(0.387),
    sunRadius: 3.4,
    verticalFovDegrees: 45
  }).distance;
  const portrait = sunAndPlanetFrame({
    aspect: 390 / 844,
    planetRadius: teachRadius(2440),
    separation: teachOrbit(0.387),
    sunRadius: 3.4,
    verticalFovDegrees: 45
  }).distance;

  expect(updatedAutomaticDistance(landscape, landscape, portrait)).toBe(portrait);
  expect(updatedAutomaticDistance(landscape + 2, landscape, portrait)).toBeNull();
});

test('Grand Tour uses the shared world-space Earth night shader and current map UV', () => {
  const surface = readFileSync('earth-visuals.js', 'utf8');
  expect(surface).toContain('texture2D(nightMap, vMapUv)');
  expect(surface).not.toContain('texture2D(nightMap, vUv)');
  const tour = readFileSync('tour-textures.js', 'utf8');
  expect(tour).toContain('createEarthSurface(earthTextures, earthSunDir)');
  expect(tour).not.toContain('onBeforeCompile');
});

test('WebGL scenes preserve their pre-upgrade lighting levels', () => {
  const common = readFileSync('common.js', 'utf8');
  const index = readFileSync('index.html', 'utf8');
  const scaleWalk = readFileSync('scale-walk.html', 'utf8');
  const seasons = readFileSync('seasons.html', 'utf8');
  const solarSystem = readFileSync('solar-system.html', 'utf8');

  expect(common).toContain('b.threshold != null ? b.threshold : 1.35 * Math.PI');
  expect(common).toContain('col * 1.45 * uOutputScale');
  expect(common).toContain('renderer.toneMappingExposure = 1.1');
  for (const scene of [index, scaleWalk, seasons, solarSystem]) {
    expect(scene).toContain('uOutputScale.value = setup.bloomPass && setup.bloomPass.enabled');
  }
  expect(index).toContain('new THREE.DirectionalLight(0xffeacc, 2.2 * Math.PI)');
  expect(scaleWalk).toContain('new THREE.PointLight(0xfff2e0, 2.6 * Math.PI, 0, 0)');
  expect(seasons).toContain('new THREE.PointLight(0xfff2e0, 2.4 * Math.PI, 0, 0)');
  expect(solarSystem).toContain('new THREE.PointLight(0xfff2e0, 2.6 * Math.PI, 0, 0)');
});

test("interactive info panels use the shared mobile drawer", () => {
  const chromeJs = readFileSync("chrome.js", "utf8");
  const commonCss = readFileSync("common.css", "utf8");
  expect(chromeJs).toContain("initMobileInfoPanels");
  expect(chromeJs).toContain("aria-expanded");
  expect(commonCss).toContain(".info-panel.mobile-info-panel:not(.is-expanded)");
});

test('mobile drawer scrolls as one box and pins Close', () => {
  // The panel is the overflow box a finger actually pans. Close is the
  // first child and sticky so it stays on screen after the list scrolls.
  const chromeJs = readFileSync('chrome.js', 'utf8');
  const commonCss = readFileSync('common.css', 'utf8');
  expect(chromeJs).toContain('panel.insertBefore(toggle, panel.firstChild)');
  expect(chromeJs).not.toContain('mobile-info-scroll');
  expect(commonCss).toMatch(
    /\.info-panel\.mobile-info-panel\s*\{[\s\S]*?overflow:\s*auto/
  );
  expect(commonCss).toMatch(
    /\.mobile-info-toggle\s*\{[\s\S]*?position:\s*sticky/
  );
});

test('mobile drawer restores its heading after it closes', () => {
  const chromeJs = readFileSync('chrome.js', 'utf8');
  expect(chromeJs).toMatch(
    /if\s*\(!expanded\)\s*\{\s*panel\.scrollTop\s*=\s*0;\s*\}/
  );
});

test('every browser can hit-test the narrow launch-deck scroller', () => {
  const launchJs = readFileSync('home-launch.js', 'utf8');
  const homeCss = readFileSync('home.css', 'utf8');

  expect(launchJs).not.toContain('navigator.vendor');
  expect(launchJs).not.toContain('is-apple-webkit');
  expect(homeCss).toMatch(
    /@media not all and \(min-width: 60rem\)\s*\{[\s\S]*?\.launch-deck\s*\{[\s\S]*?pointer-events:\s*auto/
  );
  expect(homeCss).not.toContain('is-apple-webkit');
  const narrowRule = homeCss.indexOf('@media not all and (min-width: 60rem)');
  expect(homeCss.indexOf('pointer-events: auto', narrowRule)).toBeGreaterThan(
    homeCss.indexOf('pointer-events: none', homeCss.indexOf('.launch-deck {'))
  );
});

test('mobile drawer opens without relayout or a native tap flash', () => {
  const commonCss = readFileSync('common.css', 'utf8');
  const drawerRule = commonCss.match(
    /\.info-panel\.mobile-info-panel\s*\{([\s\S]*?)\n\s*\}/
  );
  expect(drawerRule).not.toBeNull();
  expect(drawerRule![1]).toMatch(/padding:\s*12px 16px/);
  expect(drawerRule![1]).toMatch(/transition:[^;]*transform[^;]*clip-path/);
  expect(drawerRule![1]).not.toMatch(/transition:[^;]*max-height/);
  expect(drawerRule![1]).toMatch(/backdrop-filter:\s*none/);
  expect(commonCss).toMatch(
    /\.info-panel\.mobile-info-panel:not\(\.is-expanded\)\s*\{[^}]*transform:\s*translate3d\(0,\s*calc\(100% - 64px\),\s*0\)[^}]*clip-path:/
  );
  expect(commonCss).not.toMatch(
    /\.info-panel\.mobile-info-panel:not\(\.is-expanded\)\s*>[^\{]+\{[^}]*display:\s*none/
  );
  expect(commonCss).toMatch(
    /\.info-panel\.mobile-info-panel:not\(\.is-expanded\)\s*>[^\{]+\{[^}]*visibility:\s*hidden[^}]*transition-delay:\s*0\.32s/
  );
  expect(commonCss).not.toMatch(
    /\.info-panel\.mobile-info-panel\.is-expanded\s*\{[^}]*padding-right/
  );
  const toggleRule = commonCss.match(
    /\.mobile-info-toggle\s*\{\s*display:\s*inline-flex;([\s\S]*?)\n\s*\}/
  );
  expect(toggleRule).not.toBeNull();
  expect(toggleRule![1]).toMatch(/appearance:\s*none/);
  expect(toggleRule![1]).toMatch(/-webkit-tap-highlight-color:\s*transparent/);
  expect(toggleRule![1]).toMatch(/width:\s*52px/);
});

test('every page carries the wordmark and links it home', () => {
  const commonCss = readFileSync('common.css', 'utf8');
  for (const file of allPages) {
    const html = readFileSync(file, 'utf8');
    const brand = html.match(/<a class="brand"[^>]*>[\s\S]*?<\/a>/);
    expect(brand, `${file}: missing the brand wordmark`).not.toBeNull();
    expect(brand![0]).toContain('href="/"');
    expect(brand![0].replace(/<[^>]+>/g, '')).toBe('tinyastronomer');
    // Keep the visible name as one token; <em> can split it for crawlers.
    expect(brand![0]).not.toMatch(/<em>/i);
    // It sits inside the fixed header, which is pointer-events: none.
    expect(html.indexOf(brand![0])).toBeGreaterThan(html.indexOf('<header class="header"'));
  }
  expect(commonCss).toMatch(/\.brand\s*\{[\s\S]*?pointer-events:\s*auto/);
  // "tiny" and "astronomer" are separate flex items; a gap between them read
  // as a space. The mark carries the spacing instead.
  expect(commonCss).toMatch(/\.brand\s*\{[^}]*gap:\s*0;/);
  expect(commonCss).toMatch(/\.brand-mark\s*\{[^}]*margin-right:\s*10px/);
});

test('pages name tinyastronomer in the signals Google uses for brand search', () => {
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    expect(html, `${file}: title`).toMatch(/<title>[^<]*tinyastronomer[^<]*<\/title>/);
    // The brand closes the title; the words people search for open it.
    expect(html, `${file}: title leads with the topic`).toMatch(/<title>[^<]+ \| tinyastronomer<\/title>/);
    // Snippets are cut near 160 characters, so the description leads with the
    // answer rather than spending its opening words on the brand.
    const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1] ?? '';
    expect(description, `${file}: description`).not.toMatch(/^tinyastronomer/i);
    expect(description.length, `${file}: description length`).toBeGreaterThanOrEqual(110);
    expect(description.length, `${file}: description length`).toBeLessThanOrEqual(160);
    expect(html).toContain(`<meta property="og:description" content="${description}">`);
    expect(html).toContain(`<meta name="twitter:description" content="${description}">`);
    expect(html, `${file}: og:site_name`).toMatch(
      /<meta\s+property=["']og:site_name["']\s+content=["']tinyastronomer["']/
    );
    expect(html, `${file}: og:title`).toMatch(
      /<meta\s+property=["']og:title["']\s+content="[^"]*tinyastronomer[^"]*"/
    );
    expect(html, `${file}: twitter:title`).toMatch(
      /<meta\s+name=["']twitter:title["']\s+content="[^"]*tinyastronomer[^"]*"/
    );
  }

  const home = readFileSync('index.html', 'utf8');
  const jsonLd = home.match(
    /<script type=["']application\/ld\+json["']>\s*([\s\S]*?)<\/script>/
  );
  expect(jsonLd, 'homepage WebSite JSON-LD').not.toBeNull();
  const site = JSON.parse(jsonLd![1]);
  expect(site['@context']).toBe('https://schema.org');
  expect(site['@type']).toBe('WebSite');
  expect(site.name).toBe('tinyastronomer');
  expect(site.url).toBe('https://tinyastronomer.com/');
  expect(site.alternateName).toEqual(['tiny astronomer', 'tinyastronomer.com']);
  expect(home).toContain('tinyastronomer is free, ad-free astronomy for curious kids.');

  const sitemap = readFileSync('sitemap.xml', 'utf8');
  expect(sitemap).toContain('<lastmod>2026-09-27</lastmod>');
  expect(sitemap).not.toContain('2026-07-27');
});

test('every page ships a readable guide and teacher notes in its HTML', () => {
  const words = (markup: string) =>
    markup.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    // Search engines and screen readers get the guide from the markup, so it
    // must be there before any script runs — not built on click.
    const open = html.match(
      /<(dialog|section) class="(?:page-guide|guide guide-inline)" id="(?:page-guide|guide)"/
    );
    expect(open, `${file}: guide`).not.toBeNull();
    // The inline guide nests its teacher <section>, so find the matching close.
    const tag = new RegExp(`<(/?)${open![1]}\\b`, 'g');
    tag.lastIndex = open!.index!;
    let depth = 0;
    let end = -1;
    for (let match; (match = tag.exec(html));) {
      depth += match[1] ? -1 : 1;
      if (depth === 0) { end = html.indexOf('>', match.index) + 1; break; }
    }
    const guide = html.slice(open!.index!, end);
    expect(guide).toContain('<h2 id="guide-title">');
    expect(guide).toContain('<h3 id="guide-teach-title">For teachers</h3>');
    expect(guide).toContain('class="science-sources"');
    expect(words(guide!), `${file}: guide length`).toBeGreaterThan(450);

    if (guide!.startsWith('<dialog')) {
      expect(html, `${file}: guide trigger`).toMatch(/\sdata-guide-open[\s>]/);
      expect(html, `${file}: guide script`).toMatch(/<script type="module" src="guide\.js\?v=[^"]+"><\/script>/);
    }
  }

  // The home deck loads no other script until a study opens, and it inerts
  // every other body child while it is up.
  expect(readFileSync('guide.js', 'utf8')).not.toMatch(/^\s*import\b/m);
  expect(readFileSync('home-launch.js', 'utf8')).toContain("node.tagName !== 'DIALOG'");
});

test('indexing signals use directly served canonical URLs', () => {
  const canonicalUrls: Record<string, string> = {
    'index.html': 'https://tinyastronomer.com/',
    'solar-system.html': 'https://tinyastronomer.com/solar-system',
    'seasons.html': 'https://tinyastronomer.com/seasons',
    'scale-walk.html': 'https://tinyastronomer.com/scale-walk',
    'sky-tonight.html': 'https://tinyastronomer.com/sky-tonight',
    'quizzes.html': 'https://tinyastronomer.com/quizzes',
    'missions.html': 'https://tinyastronomer.com/missions',
    'missions/voyager-1.html': 'https://tinyastronomer.com/missions/voyager-1',
    'missions/voyager-2.html': 'https://tinyastronomer.com/missions/voyager-2',
    'missions/cassini.html': 'https://tinyastronomer.com/missions/cassini',
    'missions/webb.html': 'https://tinyastronomer.com/missions/webb',
    'missions/new-horizons.html': 'https://tinyastronomer.com/missions/new-horizons',
    'missions/parker-solar-probe.html': 'https://tinyastronomer.com/missions/parker-solar-probe',
    'missions/perseverance.html': 'https://tinyastronomer.com/missions/perseverance',
    'missions/apollo-11.html': 'https://tinyastronomer.com/missions/apollo-11',
    'missions/hubble.html': 'https://tinyastronomer.com/missions/hubble',
  };
  expect(Object.keys(canonicalUrls).sort(), 'every page needs a canonical URL').toEqual([...pages].sort());

  for (const [file, canonicalUrl] of Object.entries(canonicalUrls)) {
    const html = readFileSync(file, 'utf8');
    expect(html, `${file}: canonical URL`).toContain(
      `<link rel="canonical" href="${canonicalUrl}">`,
    );
    expect(html, `${file}: Open Graph URL`).toContain(
      `<meta property="og:url" content="${canonicalUrl}">`,
    );
    // Any path shape, not just a single leading slash: `./missions.html` and
    // `../missions.html` redirect exactly like `/missions.html` does, so they
    // reintroduce the same split indexing signal.
    expect(html, `${file}: navigation must not advertise redirecting .html URLs`).not.toMatch(
      /href=["'][^"']*(?:index|missions|scale-walk|seasons|sky-tonight|solar-system)\.html(?:[?#][^"']*)?["']/i,
    );
  }

  const sitemap = readFileSync('sitemap.xml', 'utf8');
  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  expect(sitemapUrls).toEqual(Object.values(canonicalUrls));
  expect(sitemap, 'sitemap must not list index.html').not.toMatch(/index\.html/);
  expect(
    sitemapUrls.some((url) => url.startsWith('http://')),
    'sitemap must not list http:// loc URLs',
  ).toBe(false);

  const chrome = readFileSync('chrome.js', 'utf8');
  expect(chrome, 'shared navigation must not advertise redirecting .html URLs').not.toMatch(
    /href:\s*["'][^"']*\.html(?:[?#][^"']*)?["']/i,
  );
});

test('every .html URL permanently redirects to its canonical', () => {
  // Cloudflare's own html_handling redirect is temporary, so Google keeps the
  // .html URL in the index instead of folding it into the canonical. These
  // explicit 301s are what actually consolidate the two. Absolute https
  // destinations keep Location the canonical URL itself, not a relative `/`.
  const rules = new Map(
    readFileSync('_redirects', 'utf8')
      .split('\n')
      .map((line) => line.replace(/#.*$/, '').trim())
      .filter(Boolean)
      .map((line) => {
        const [from, to, status] = line.split(/\s+/);
        return [from, { to, status }] as const;
      }),
  );

  for (const page of pages) {
    const canonical =
      page === 'index.html'
        ? 'https://tinyastronomer.com/'
        : `https://tinyastronomer.com/${page.slice(0, -'.html'.length)}`;
    const rule = rules.get(`/${page}`);
    expect(rule, `/${page} has no redirect rule`).toBeDefined();
    expect(rule!.to, `/${page} must redirect to its absolute canonical`).toBe(canonical);
    expect(rule!.status, `/${page} must redirect permanently, not temporarily`).toBe('301');

    // The trailing-slash form is Cloudflare's other temporary redirect: with
    // drop-trailing-slash it answers /missions/ with a 307, which Google reads
    // as "the slashed URL is still the real one". A 301 of our own retires it.
    const variants = page === 'index.html' ? [`/${page}`] : [`/${page}`, `/${page.slice(0, -'.html'.length)}/`];
    for (const from of variants) {
      const rule = rules.get(from);
      expect(rule, `${from} has no redirect rule`).toBeDefined();
      expect(rule!.to, `${from} must redirect to its absolute canonical`).toBe(canonical);
      expect(rule!.status, `${from} must redirect permanently, not temporarily`).toBe('301');

      // handleRequest already applies _redirects before html_handling, so
      // these are not untested Cloudflare-only paths.
      for (const origin of ['https://tinyastronomer.com', 'http://tinyastronomer.com']) {
        const response = handleRequest(new Request(`${origin}${from}`));
        expect(response.status, `GET ${origin}${from} must 301, not 307 or 200`).toBe(301);
        expect(response.headers.get('Location'), `GET ${origin}${from} Location`).toBe(canonical);
      }
    }
  }

  expect(handleRequest(new Request('https://tinyastronomer.com/')).status).toBe(200);

  for (const from of rules.keys()) {
    const page = from.endsWith('/') ? `${from.slice(1, -1)}.html` : from.slice(1);
    expect(pages, `${from} redirects from a page that no longer exists`).toContain(page);
  }
});

test('scripts and stylesheets are marked noindex, pages are not', () => {
  // Google fetches every script it needs to render a page and then lists the
  // ones it kept as "Crawled - currently not indexed". X-Robots-Tag tells it
  // they were never candidates. It must not leak onto the HTML responses.
  const headers = readFileSync('_headers', 'utf8');
  for (const pattern of ['/*.js', '/*.css', '/vendor/*']) {
    expect(headers, `${pattern} block must exist`).toMatch(
      new RegExp(`^${pattern.replace(/[.*]/g, '\\$&')}\\n\\s+X-Robots-Tag: noindex`, 'm'),
    );
  }

  for (const path of ['/common.js', '/common.js?v=1', '/common.css', '/vendor/three/three.module.js']) {
    const response = handleRequest(new Request(`https://tinyastronomer.com${path}`));
    expect(response.headers.get('X-Robots-Tag'), `${path} must be noindex`).toBe('noindex');
  }
  for (const path of ['/', '/missions', '/sitemap.xml', '/robots.txt', '/assets/og-cover.png']) {
    const response = handleRequest(new Request(`https://tinyastronomer.com${path}`));
    expect(response.status, `${path} must serve`).toBe(200);
    expect(response.headers.get('X-Robots-Tag'), `${path} must stay indexable`).toBeNull();
  }
});

test('small-screen chrome keeps menus and controls inside the viewport', () => {
  const commonCss = readFileSync('common.css', 'utf8');
  expect(commonCss).toContain('@media (max-width: 1024px)');
  expect(commonCss).toContain('@media (max-width: 820px)');
  expect(commonCss).toMatch(/\.subtitle\s*\{[\s\S]*?display:\s*none\s*!important/);
  expect(commonCss).toMatch(/\.header-meta\s*\{[\s\S]*?position:\s*fixed/);
  expect(commonCss).toMatch(/\.scene-menu[\s\S]*?right:\s*0/);
  expect(commonCss).toMatch(/\.side-rail[\s\S]*?flex-direction:\s*row/);
  expect(commonCss).toMatch(/\.label-3d[\s\S]*?display:\s*none\s*!important/);
  expect(commonCss).toMatch(/\.controls,[\s\S]*?flex-wrap:\s*wrap\s*!important/);
  expect(commonCss).toContain('100svh');
  expect(commonCss).toContain('@media (pointer: coarse)');
  expect(commonCss).toMatch(/\.scene-nav-btn\s*\{[\s\S]*?color:\s*var\(--accent\)/);
});

test('horizontal chip rails scroll the selected stop into view', () => {
  const chromeJs = readFileSync('chrome.js', 'utf8');
  const commonJs = readFileSync('common.js', 'utf8');
  expect(chromeJs).toContain('function revealRailButton');
  expect(chromeJs).toContain("inline: 'center'");
  expect(commonJs).toContain('revealRailButton');
  for (const file of ['index.html', 'seasons.html', 'solar-system.html', 'scale-walk.html']) {
    expect(readFileSync(file, 'utf8')).toContain('SPACE.revealRailButton');
  }
});

test('mobile interaction hint is shown only once across pages', () => {
  const chromeJs = readFileSync('chrome.js', 'utf8');
  expect(chromeJs).toContain("MOBILE_HINT_KEY = 'ta-mobile-hint-seen'");
  expect(chromeJs).toContain('window.localStorage.getItem(MOBILE_HINT_KEY)');
  expect(chromeJs).toContain("window.localStorage.setItem(MOBILE_HINT_KEY, '1')");
  expect(chromeJs).toContain("h.classList.add('is-dismissed')");
});

test('phone landing offers a first action above the fold and no drag hint', () => {
  const home = readFileSync('index.html', 'utf8');
  const homeCss = readFileSync('home.css', 'utf8');
  // The primary action launches the first study in place. It is the only
  // highlighted Light Study control: row 01 is not a second accent, and the
  // Earth preview is not a launcher.
  expect(home).toMatch(/<a class="observatory-cta" href="#light-study" id="launch-start" data-launch-study>/);
  expect(home).not.toContain('All six studies');
  expect(home).not.toContain('observatory-scroll');
  expect(home).not.toContain('observatory-kicker');
  expect(home).not.toContain('map-legend');
  expect(home).not.toContain('is-current');
  expect(home).not.toMatch(/id="home-earth-viewport"[^>]*data-launch-study/);
  expect(home).not.toMatch(/class="earth-preview"[^>]*data-launch-study/);
  expect(home).not.toContain('Open a study to explore in 3D');
  const narrow = homeCss.slice(
    homeCss.indexOf('@media not all and (min-width: 60rem)'),
    homeCss.indexOf('@media (max-width: 39.999rem)')
  );
  expect(narrow).toMatch(/\.observatory-actions\s*\{\s*display:\s*flex/);
  // The Earth preview stays near a fifth of the fold so study row 02 fits.
  expect(narrow).toMatch(/\.observatory-viewport\s*\{\s*height:\s*clamp\([^)]*20svh/);
  // The primary action is hidden until a breakpoint turns it on, including wide screens.
  expect(homeCss).toMatch(/\.observatory-actions\s*\{\s*display:\s*none/);
  const wide = homeCss.slice(homeCss.indexOf('@media (min-width: 60rem)'));
  expect(wide).toMatch(/\.observatory-actions\s*\{\s*display:\s*flex/);
  expect(wide).toMatch(/\.observatory-intro h1\s*\{[^}]*max-width:\s*16ch/);
  expect(wide).not.toMatch(/\.observatory-footer\s*\{[^}]*position:\s*fixed/);
});

test('phones fold display toggles behind one Display button', () => {
  const chrome = readFileSync('chrome.js', 'utf8');
  const commonCss = readFileSync('common.css', 'utf8');
  expect(chrome).toContain('function initDisplayMenus');
  expect(chrome).toContain(".toggle-group[data-display-menu]");
  expect(chrome).toContain("btn.setAttribute('aria-expanded', String(open))");
  expect(readFileSync('index.html', 'utf8')).toContain('<div class="toggle-group" data-display-menu>');
  expect(readFileSync('solar-system.html', 'utf8')).toContain('<div class="toggle-group" data-display-menu>');
  // Seasons has two toggles and a one-row dock already; folding them would
  // only add a tap.
  expect(readFileSync('seasons.html', 'utf8')).not.toContain('data-display-menu');
  expect(commonCss).toMatch(/\.display-menu-btn\s*\{\s*display:\s*none/);
  // Every phone, not only short ones: the dock drops a row and the scene
  // keeps about 60% of a 390×844 screen.
  const short = commonCss.slice(
    commonCss.indexOf('@media (max-width: 820px), (max-height: 520px) and (orientation: landscape) {\n  .display-menu-btn'),
    commonCss.indexOf('@media (max-height: 520px) and (orientation: landscape) {\n  .header')
  );
  expect(short).toMatch(/\.display-menu-btn\s*\{\s*display:\s*inline-flex/);
  expect(short).toMatch(/\.toggle-group\.display-menu\s*\{\s*display:\s*none;\s*position:\s*absolute/);
  expect(short).toMatch(/\.toggle-group\.display-menu\.is-open\s*\{\s*display:\s*flex/);
});

test('scrollable chip rails fade the edge that still has stops', () => {
  const chrome = readFileSync('chrome.js', 'utf8');
  const commonCss = readFileSync('common.css', 'utf8');
  expect(chrome).toContain('function initRailOverflow');
  expect(chrome).toContain("rail.style.setProperty('--rail-fade-end'");
  expect(chrome).toContain("observe(rail, { childList: true })");
  expect(commonCss).toMatch(/\.side-rail\s*\{\s*--rail-fade-start:\s*0px/);
  expect(commonCss).toContain('mask-image: linear-gradient(to right, transparent, #000 var(--rail-fade-start)');
  expect(commonCss).toContain('mask-image: linear-gradient(to bottom, transparent, #000 var(--rail-fade-top)');
});

test('sky tonight can step the date by a day and pick one natively', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  expect(sky).toContain('id="date-prev" aria-label="Previous day"');
  expect(sky).toContain('id="date-next" aria-label="Next day"');
  expect(sky).toMatch(/<input type="date" class="date-input" id="date-input" aria-label="[^"]+">/);
  expect(sky).toContain('prevBtn.onclick = () => setOffset(offset - 1)');
  expect(sky).toContain('nextBtn.onclick = () => setOffset(offset + 1)');
  // Local calendar dates, not toISOString, so the picker never drifts a day.
  expect(sky).toContain('function isoLocal');
  expect(sky).not.toContain('.toISOString(');
  expect(sky).toContain('dateInput.min = isoLocal(dateAt(0))');
  expect(sky).toContain('dateInput.max = isoLocal(dateAt(MAX_OFFSET))');
  // Phones hide the slider; WebKit date pickers often fire `input` without `change`.
  expect(sky).toContain('function applyDateInput');
  expect(sky).toContain('dateInput.oninput = () => applyDateInput(false)');
  expect(sky).toContain('dateInput.onchange = () => applyDateInput(true)');
  expect(sky).toContain('if (announce) commitDate()');
  // Date steps remap the existing time-within-window; they must not reset the slider.
  expect(sky).toContain('time = timeInNight(activeWindow, timeSlider.value)');
  expect(sky).toContain('else selectTime(defaultTime())');
  expect(sky).toContain('function selectTime');
});

test('sky tonight builds a private local forecast before requesting precise location', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  for (const id of [
    'use-location',
    'location-form',
    'night-window',
    'sky-list',
    'sky-hidden-list',
    'sky-summary',
  ]) {
    expect(sky).toContain(`id="${id}"`);
  }
  expect(sky).toContain('Used only on this device. Nothing is sent anywhere.');
  expect(sky.indexOf('requestDeviceLocation()')).toBeGreaterThan(sky.indexOf('useLocationButton.onclick'));
  // Lead with the answer: what is up comes before the observing-window detail.
  // Argent Chromium omits off-viewport ids, so the location card, sky-list and
  // night-window (whose times a flow asserts) must stay inside the 1280×800 panel.
  expect(sky.indexOf('id="use-location"')).toBeLessThan(sky.indexOf('id="sky-list"'));
  expect(sky.indexOf('id="sky-list"')).toBeLessThan(sky.indexOf('id="night-window"'));
  expect(sky.indexOf('id="night-window"')).toBeLessThan(sky.indexOf('id="later-list"'));
  expect(sky.indexOf('id="sky-list"')).toBeLessThan(sky.indexOf('id="star-list"'));
});

test('each local module is imported under one URL', () => {
  // Two spellings (with and without ?v=) are two module instances: the file is
  // fetched and run twice, and the unversioned copy escapes cache-busting.
  const specifiers = new Map<string, Set<string>>();
  for (const file of readdirSync('.').filter((name) => /\.(?:html|js)$/.test(name) && name !== 'common.bundle.js')) {
    for (const match of readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"](\.\/[^'"?]+)(\?[^'"]*)?['"]/g)) {
      if (!specifiers.has(match[1])) specifiers.set(match[1], new Set());
      specifiers.get(match[1])!.add(match[0].replace(/^from\s+/, ''));
    }
  }
  for (const [module, urls] of specifiers) expect([...urls], module).toHaveLength(1);
});

test('Sky Tonight module versions are content hashes', () => {
  // Hand-bumped dates were missed twice: sky-stars.js changed without a new
  // ?v=, so a cached copy imported an older sky-forecast.js and the page ran
  // two instances. A version that is the file's hash cannot be forgotten, and
  // because each importer contains its imports' hashes, a change ripples up.
  const modules = VERSIONED_MODULES;
  // Modules only Sky Tonight imports are versioned too.
  expect(modules).toContain('sky-labels.js');
  const hash = (file: string) => moduleHash(readFileSync(file));
  for (const file of readdirSync('.').filter((name) => /\.(?:html|js)$/.test(name))) {
    // import('./…') too: the place list loads lazily.
    for (const match of readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\()['"]\.\/([\w-]+\.js)(?:\?v=([^'"]*))?['"]/g)) {
      if (!modules.includes(match[1])) continue;
      expect(match[2], `${file} imports ${match[1]}: run bun tools/stamp-module-versions.ts`).toBe(hash(match[1]));
    }
  }
});

test('inline-script CSP hashes ignore CRLF line endings', async () => {
  // The browser hashes the LF bytes git serves, not a Windows checkout's CRLF.
  const { inlineScriptHash } = await import('./tools/stamp-module-versions.ts');
  expect(inlineScriptHash('a\r\nb\r\n')).toBe(inlineScriptHash('a\nb\n'));
  expect(inlineScriptHash('a\nb\n')).toBe(`'sha256-${createHash('sha256').update('a\nb\n').digest('base64')}'`);
});

test('the CSP refresh adds hashes to an empty list and keeps pages in folders', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync: write } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { stampVersions, inlineScriptHash } = await import('./tools/stamp-module-versions.ts');
  const dir = mkdtempSync(join(tmpdir(), 'csp-'));
  mkdirSync(join(dir, 'guides'));
  write(join(dir, '_headers'), "/*\n  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'\n");
  write(join(dir, 'a.html'), '<script>one()</script>');
  write(join(dir, 'guides', 'b.html'), '<script>two()</script>');
  stampVersions(dir);
  const policy = readFileSync(join(dir, '_headers'), 'utf8');
  expect(policy).toContain(inlineScriptHash('one()'));
  expect(policy).toContain(inlineScriptHash('two()'));
  expect(policy).toContain("; style-src 'self'");
});

test('stamping versions dynamic imports as well as static ones', async () => {
  const { mkdtempSync, writeFileSync: write } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { stampVersions } = await import('./tools/stamp-module-versions.ts');
  const dir = mkdtempSync(join(tmpdir(), 'stamp-dynamic-'));
  write(join(dir, '_headers'), "/*\n  Content-Security-Policy: script-src 'self'\n");
  write(join(dir, 'sky-places.js'), 'export const PLACES = [];\n');
  write(join(dir, 'loader.js'), "export const load = () => import('./sky-places.js?v=0');\n");
  stampVersions(dir);
  expect(readFileSync(join(dir, 'loader.js'), 'utf8')).toContain(`import('./sky-places.js?v=${moduleHash('export const PLACES = [];\n')}')`);
});

test('module hashes ignore CRLF line endings', () => {
  // A Windows checkout with autocrlf stamps CRLF bytes; git, CI and the
  // deploy see LF. The same text must hash the same either way.
  expect(moduleHash('a\r\nb\r\n')).toBe(moduleHash('a\nb\n'));
});

test('stamping module versions also refreshes the inline-script CSP hashes', async () => {
  // Stamping rewrites ?v= inside sky-tonight.html's inline module, which
  // changes that script's hash in public/_headers.
  const { mkdtempSync, cpSync, writeFileSync: write } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { stampVersions } = await import('./tools/stamp-module-versions.ts');
  const dir = mkdtempSync(join(tmpdir(), 'stamp-'));
  cpSync('.', dir, { recursive: true, filter: (src) => !src.includes('/assets/') && !src.includes('/vendor/') });
  write(join(dir, 'sky-forecast.js'), readFileSync('sky-forecast.js', 'utf8') + '\n// edited\n');
  stampVersions(dir);
  const policy = readFileSync(join(dir, '_headers'), 'utf8');
  const html = readFileSync(join(dir, 'sky-tonight.html'), 'utf8');
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc=/.test(match[1] || '')) continue;
    expect(policy).toContain(`'sha256-${createHash('sha256').update(match[2]).digest('base64')}'`);
  }
});

function cssMediaBlock(css: string, needle: string) {
  const at = css.indexOf(needle);
  const start = css.lastIndexOf('@media', at);
  let depth = 0;
  for (let index = css.indexOf('{', start); index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    else if (css[index] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, index + 1);
    }
  }
  throw new Error(`unclosed media block around ${needle}`);
}

test('sky tonight keeps one set of 3D links and drops the repeated row detail', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  const chrome = readFileSync('chrome.js', 'utf8');
  const commonCss = readFileSync('common.css', 'utf8');
  // Fists stay on the first line. The degree and the per-row constellation
  // line do not. The same links live in the existing explore box.
  expect(sky).toContain('copy.append(` · ${whereToLook(item.position)}`)');
  expect(sky).toContain('rowLine(copy, \'detail\', `${item.brightness} · ${setsText(item)}`)');
  expect(sky).not.toContain('° up ·');
  expect(sky).not.toContain('In ${item.constellation}');
  expect(sky).not.toContain('sky-3d-links');
  expect(sky).toContain('id="sky-explore-links"');
  expect(sky).toContain('class="fact-callout framed sky-explore"');
  expect(sky).toContain("report.key === 'moon' ? 'Why the Moon changes shape →'");
  expect(sky).toContain("report.key === 'moon' ? '/#light-study' : `/solar-system#${report.key}`");
  expect(sky).not.toContain('.sky-item-copy .tag a');
  // The preview line is hidden until the drawer layout, and that show rule
  // sits in the drawer's own block rather than a second width query.
  const panels = chrome.slice(chrome.indexOf('function initMobileInfoPanels'), chrome.indexOf('function initDesktopInfoPanels'));
  expect(panels).not.toContain('matchMedia');
  expect(panels).not.toContain('peek.hidden');
  expect(commonCss).toMatch(/(?:^|\n)\.mobile-peek-line\s*\{[^}]*display:\s*none/);
  const drawer = cssMediaBlock(commonCss, '.info-panel.mobile-info-panel {');
  expect(drawer).toMatch(/\.info-panel\.mobile-info-panel > \.mobile-peek-line\s*\{[^}]*display:\s*block/);
  expect(commonCss.slice(0, commonCss.indexOf(drawer))).toMatch(/\.mobile-peek-line\s*\{[^}]*display:\s*none/);
});

test('sky tonight speaks to children: fists, words, and no telescope-only planets up front', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  expect(sky).toContain('id="sky-headline"');
  expect(sky).toContain('id="up-now-heading"');
  expect(sky).toContain('whereToLook(item.position)');
  // Uranus and Neptune leave the chart and the lists unless the reader asks.
  expect(sky).toContain('id="telescope-planets"');
  expect(sky).toContain("telescopeDetails.open || !TELESCOPE_BODIES.has(body.key)");
  expect(sky).toContain('currentLists.up[0]?.position ?? featuredStars[0]');
  expect(readFileSync('sky-guide.js', 'utf8')).toContain('observingDirections(target)');
  // Which body is "up now" is decided by sortSkyLists (tested with real
  // astronomy in sky-forecast.test.ts), not by a rule copied into the page.
  expect(sky).toContain('sortSkyLists(currentReports, positions, selectedTime, activeWindow)');
  // Going stale relabels "now" without rebuilding rows under the reader.
  expect(sky).toContain('if (listsSayNow && !selectedIsNow()) renderNowWording()');
  // Crawlers and failed script loads see the searched question, not a placeholder.
  expect(sky).toContain('<h2 class="info-title" id="sky-headline">What\'s in the sky tonight?</h2>');
  // New exports must not meet a cached module without them.
  expect(sky).toContain("from './sky-forecast.js?v=");
  expect(sky).toContain("from './sky-location.js?v=");
  expect(readFileSync('sky-location.js', 'utf8')).toContain("from './tz-coords.js?v=");
  expect(sky).not.toContain('End of the journey');
  expect(sky).toContain('Go out with a grown-up, and never look at the Sun.');
  expect(sky).toContain('id="print-sky"');
  // No timer decides whether the card prints: one request per print, dropped
  // by the next interaction, so a stale card never replaces a later print.
  expect(readFileSync('sky-tonight.css', 'utf8')).toContain('body.printing-sky > :not(.sky-print-card)');
  expect(sky).toContain("addEventListener('pointerdown', dropPrintCard, true)");
  expect(sky).toContain("removeEventListener('pointerdown', dropPrintCard, true)");
  expect(sky).not.toContain('printCardRequestedAt');
  expect(readFileSync('index.html', 'utf8')).toContain('href="/sky-tonight" id="launch-sky-tonight"');
  expect(readFileSync('index.html', 'utf8')).not.toContain('id="home-sky-tonight"');
});

test('sky tonight searches towns on the device and loads the list only on demand', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  const location = readFileSync('sky-location.js', 'utf8');
  // Search sits inside Change, before the coordinates it replaces for most people.
  const change = sky.slice(sky.indexOf('id="location-change"'), sky.indexOf('</details>', sky.indexOf('id="location-change"')));
  expect(change.indexOf('id="place-input"')).toBeGreaterThan(-1);
  expect(change.indexOf('id="place-input"')).toBeLessThan(change.indexOf('id="location-form"'));
  expect(sky).toMatch(/<input type="search"[^>]*id="place-input"[^>]*role="combobox"[^>]*aria-expanded="false"[^>]*aria-controls="place-results"/);
  expect(sky).toContain('<ul class="place-results" id="place-results" role="listbox"');
  expect(sky).toContain("placeInput.setAttribute('aria-activedescendant', option.id)");
  // About 300 KB compressed: never part of the page load, only a search.
  expect(sky).not.toContain('sky-places.js');
  expect(location).not.toMatch(/from\s+['"]\.\/sky-places\.js/);
  expect(location).toContain("import('./sky-places.js?v=");
  expect(sky).toContain("locationChange.addEventListener('toggle', () => { if (locationChange.open) loadPlaces().catch(() => {}); });");
  // The list is searched locally; the page makes no other requests for it.
  expect(sky).not.toMatch(/fetch\(/);
  expect(location).not.toMatch(/fetch\(/);
  // CC BY 4.0 attribution, and the guide names the new way to set a place.
  expect(sky).toContain('<a href="https://www.geonames.org/">Places · GeoNames</a>');
  expect(sky).toContain('search for your town or city');
  expect(readFileSync('sky-places.js', 'utf8')).toContain('CC BY 4.0');
});

// Lift the Set handler out of the page and run it against stubs, so a slow
// place list can be held open while the visitor edits a field.
function manualSetHandler(loadPlaces: () => Promise<unknown>) {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  const slice = (from: string, to: string) => {
    const start = sky.indexOf(from);
    return sky.slice(start, sky.indexOf(to, start) + to.length);
  };
  const source = slice('async function whileBusy(', '\n}\n') + slice('locationForm.onsubmit = ', '\n};\n');
  const page = {
    latitudeInput: { value: '51.5' }, longitudeInput: { value: '-0.1' },
    setLocationButton: { disabled: false }, locationStatus: { textContent: '' },
    locationForm: {} as { onsubmit?: (event: unknown) => Promise<void> },
    applied: [] as unknown[],
  };
  new Function('page', 'loadPlaces', 'setManualLocation', 'applyLocation',
    `const { latitudeInput, longitudeInput, setLocationButton, locationStatus, locationForm } = page; ${source}`)(
    page, loadPlaces,
    (latitude: string, longitude: string, _global: unknown, nearby: unknown) => {
      if (latitude === 'bad') throw new Error('Latitude must be between -90 and 90.');
      return { latitude, longitude, nearby };
    },
    (next: unknown) => page.applied.push(next));
  return { ...page, submit: () => page.locationForm.onsubmit!({ preventDefault() {} }) };
}

test('manual Set shows it is working and applies the coordinates pressed, not later edits', async () => {
  let finish!: (list: unknown) => void;
  const page = manualSetHandler(() => new Promise((resolve) => { finish = resolve; }));
  const done = page.submit();
  expect(page.setLocationButton.disabled).toBe(true);
  expect(page.locationStatus.textContent).not.toBe('');
  page.latitudeInput.value = '10'; page.longitudeInput.value = '20';
  finish(['places']);
  await done;
  expect(page.applied).toEqual([{ latitude: '51.5', longitude: '-0.1', nearby: ['places'] }]);
  expect(page.setLocationButton.disabled).toBe(false);
});

test('manual Set comes back when the place list fails or the coordinates are refused', async () => {
  const offline = manualSetHandler(() => Promise.reject(new Error('offline')));
  await offline.submit();
  expect(offline.applied).toEqual([{ latitude: '51.5', longitude: '-0.1', nearby: null }]);
  expect(offline.setLocationButton.disabled).toBe(false);
  const refused = manualSetHandler(() => Promise.resolve([]));
  refused.latitudeInput.value = 'bad';
  await refused.submit();
  expect(refused.applied).toEqual([]);
  expect(refused.locationStatus.textContent).toBe('Latitude must be between -90 and 90.');
  expect(refused.setLocationButton.disabled).toBe(false);
});

test('sky tonight accepts coordinates pasted from a map', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  // A 0.1 step makes the browser refuse 40.7128 before the form submits;
  // setManualLocation rounds instead.
  for (const id of ['latitude', 'longitude']) {
    expect(sky).toMatch(new RegExp(`<input type="number" id="${id}"[^>]*step="any"`));
  }
});

test('sky tonight offers one horizon canvas with time and orbit controls', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  expect(sky.match(/<canvas\b/g)?.length).toBe(1);
  expect(sky).toContain('id="time-slider"');
  expect(sky).toContain('id="now-btn"');
  expect(sky).toContain('id="view-horizon" aria-pressed="true"');
  expect(sky).toContain('id="view-orbit" aria-pressed="false"');
  expect(sky).toContain("localStorage.setItem('sky.view', viewMode)");
  expect(sky).toContain("drawOrbit(ctx, orbitChart, stars, time)");
  expect(sky).toContain('drawHorizon(ctx, {');
  // Today lands on now during the night, and Now turns on once the night
  // starts on a page left open.
  expect(sky).toContain("document.getElementById('today-btn').onclick = () => { syncBaseDate(); setOffset(0, { time: null }); };");
  expect(sky).toMatch(/setInterval\(\(\) => \{[^\n]*updateNowButton\(\); \}, 60000\)/);
});

test('the missions page is nine tiles that need no script, with no cards left to fold', () => {
  const missions = readFileSync('missions.html', 'utf8');
  // Every mission card became a deep dive, so the cards, their phone fold
  // and its script are gone.
  expect(missions).not.toMatch(/<article class="card"|class="more"|has-card-fold|more-btn|Read more/);
  // Each tile is a plain link with its name, its launch year and its poster,
  // all in the markup: nothing waits for JavaScript.
  const tiles = [...missions.matchAll(/<a class="dive" id="dive-[a-z0-9-]+" href="\/missions\/[a-z0-9-]+">\s*<img src="assets\/missions\/[a-z0-9-]+\/poster-800\.webp" alt="" width="800" height="500">\s*<span class="dive-year">\d{4}<\/span>\s*<span class="dive-text"><span class="dive-name">[^<]+<\/span><span class="dive-tag">.+<\/span><\/span>\s*<\/a>/g)];
  expect(tiles).toHaveLength(9);
  expect(missions.match(/<a class="dive"/g)).toHaveLength(9);
  // The motion on a tile is a hover nicety and stands down when asked to.
  expect(missions).toContain('@media (prefers-reduced-motion: reduce) { .dive, .dive img { transition: none; }');
  expect(missions).toContain('Each story lists its NASA sources');
});

test('sky tonight keeps the guide and location above the chart with the full forecast below on phones', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  const chromeJs = readFileSync('chrome.js', 'utf8');
  const commonCss = readFileSync('common.css', 'utf8');
  expect(sky).not.toContain('data-keep-open');
  expect(chromeJs).not.toContain('data-keep-open');
  expect(commonCss).not.toContain('[data-keep-open]');
  expect(sky).toContain('class="forecast-panel"');
  expect(sky).not.toContain('class="info-panel"');
  for (const id of ['choose-location', 'target-title', 'target-direction']) {
    expect(sky.indexOf('id="' + id + '"')).toBeGreaterThan(0);
    expect(sky.indexOf('id="' + id + '"')).toBeLessThan(sky.indexOf('id="sky"'));
  }
  expect(sky.indexOf('id="sky-info-panel"')).toBeGreaterThan(sky.indexOf('id="sky"'));
  expect(chromeJs).toContain('initMobileInfoPanels');
});

test('the mobile drawer clears whatever dock the page actually renders', () => {
  const commonCss = readFileSync('common.css', 'utf8');
  const chromeJs = readFileSync('chrome.js', 'utf8');
  // Docks differ per page — one row on solar system, two on sky tonight — so the
  // drawer offset is measured at runtime instead of being tuned to the tallest.
  expect(chromeJs).toContain('function initSceneMetrics');
  expect(chromeJs).toContain("root.style.setProperty('--dock-height'");
  expect(commonCss).toMatch(
    /\.info-panel\.mobile-info-panel\s*\{[^}]*bottom:\s*calc\(var\(--dock-height,\s*132px\)\s*\+\s*20px/
  );
  // A dock that wraps to a second row has to carry the drawer with it.
  expect(chromeJs).toContain('new ResizeObserver(sync).observe(dock)');
  // The old single literal was tuned for the tallest dock and left up to 80px of
  // dead space under every shorter one.
  expect(commonCss).not.toContain('152px');
});

test('the scene band is read from the resolved offset, not the sliding rect', () => {
  const chromeJs = readFileSync('chrome.js', 'utf8');
  // The panel's rect animates while the drawer opens. Reading it there makes the
  // scene reflow mid-transition, so the peek is derived from computed `bottom`.
  expect(chromeJs).toContain('const style = getComputedStyle(panel)');
  expect(chromeJs).toContain('parseFloat(style.bottom)');
  expect(chromeJs).toContain('fullPeek ? panel.offsetHeight : 64 + extraPeek');
  expect(chromeJs).toContain('window.innerHeight - offset - peekHeight');
  expect(chromeJs).toContain("root.style.setProperty('--scene-bottom'");
  expect(chromeJs).toContain("new CustomEvent('space:scene-metrics'");
});

test('sky tonight sizes its chart from the space available inside the guide', () => {
  const sky = readFileSync('sky-tonight.html', 'utf8');
  expect(sky).toContain('width = canvas.clientWidth; height = canvas.clientHeight;');
  expect(sky).toContain('new ResizeObserver(');
  expect(sky).not.toContain('SPACE.sceneInsets');
  expect(readFileSync('sky-tonight.css', 'utf8')).toContain('.sky-field { flex: 1; position: relative;');
});

test('landscape phones get the drawer or the desktop toggle, never both', () => {
  const commonCss = readFileSync('common.css', 'utf8');
  // Phones wider than 820px in landscape (844, 915, 932) matched the desktop
  // rule and rendered a "Hide info" button on top of the mobile drawer.
  expect(commonCss).toContain('@media (min-width: 821px) and (min-height: 521px)');
  expect(commonCss).not.toMatch(/@media \(min-width: 821px\)\s*\{/);
});

test("current mission figures remain current", () => {
  // Hubble's count, NASA’s figure as of 1 March 2024, is on its own page now.
  const hubble = readFileSync("missions/hubble.html", "utf8");
  expect(hubble).toContain('<span class="stat-label">Observations made</span><span class="stat-value"><small>over</small> 1.7 <small>million</small></span>');
});

test("volatile moon counts are dated to their current NASA review", () => {
  const data = readFileSync("data.js", "utf8");
  expect(data).toContain("<strong>115 moons</strong>");
  expect(data).toContain("<strong>293 moons</strong>");
  expect(data).toContain("<strong>29 known moons</strong>");
  expect(data).toContain("<strong>16 known moons</strong>");
  expect(data.match(/August 2026/g)?.length).toBeGreaterThanOrEqual(4);
});

test('every study explains its scientific fidelity and cites primary sources', () => {
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    expect(html, `${file}: fidelity disclosure`).toContain('class="science-note"');
    expect(html, `${file}: fidelity classification`).toContain('class="science-kind"');
    expect(html, `${file}: primary source`).toMatch(/href="https:\/\/(?:science\.nasa\.gov|www\.nasa\.gov|ssd\.jpl\.nasa\.gov|oceanservice\.noaa\.gov)\//);
  }
});

test('model labels do not overclaim simulation fidelity', () => {
  const tour = readFileSync('solar-system.html', 'utf8');
  const scale = readFileSync('scale-walk.html', 'utf8');
  const sky = readFileSync('sky-tonight.html', 'utf8');
  const data = readFileSync('data.js', 'utf8');

  expect(tour).not.toContain('True&nbsp;Scale');
  expect(tour).not.toContain("'True scale'");
  expect(tour).toContain('Distance&nbsp;View');
  expect(scale).toContain('average distance');
  expect(sky).toContain('<span class="science-kind">Local forecast</span>');
  expect(sky).toContain('topocentric with standard atmospheric refraction');
  expect(data).not.toContain('30&nbsp;kg kid would weigh');
  expect(tour).toContain("row('Gravity', f.gravity)");
});

test('Earth and planet spin stay eastward (+Y in Three.js)', () => {
  // Right-hand +rotation.y is CCW from above the north pole = geographic east.
  // A previous "fix" negated these signs after misreading that convention.
  const index = readFileSync('index.html', 'utf8');
  const seasons = readFileSync('seasons.html', 'utf8');
  const tour = readFileSync('solar-system.html', 'utf8');

  expect(index).toMatch(/sim\.earthRotation\s*\+=\s*dt\s*\*\s*sim\.speed\s*\*\s*earthSpinRate\s*;/);
  expect(index).toMatch(/earth\.rotation\.y\s*=\s*sim\.earthRotation\s*;/);
  expect(index).not.toMatch(/sim\.earthRotation\s*-=|earth\.rotation\.y\s*=\s*-\s*sim\.earthRotation/);

  expect(seasons).toMatch(/earth\.rotation\.y\s*=\s*motionTime\s*\*\s*0\.6\s*;/);
  expect(seasons).not.toMatch(/earth\.rotation\.y\s*=\s*-\s*motionTime/);

  expect(tour).toMatch(/w\.spinDir\s*=\s*w\.retro\s*\?\s*-1\s*:\s*1\s*;/);
});

test('Three.js +Y carries the near face toward geographic east', () => {
  // makeRotationY(+θ): (x,y,z) -> (c*x + s*z, y, -s*x + c*z)
  // Front equator point (0,0,1) moves to +X; at +Z, east is +X.
  const theta = 0.2;
  const x = Math.sin(theta);
  expect(x).toBeGreaterThan(0);
});

test('Light Study can save the current view as a wallpaper image', () => {
  const index = readFileSync('index.html', 'utf8');
  const common = readFileSync('common.js', 'utf8');
  const commonCss = readFileSync('common.css', 'utf8');
  const capture = readFileSync('capture.js', 'utf8');
  const homeCss = readFileSync('home.css', 'utf8');

  expect(index).toContain('id="save-view-btn"');
  expect(index).toContain('aria-label="Save this view as a wallpaper image"');
  expect(index).toContain('Save view');
  expect(index).not.toContain('Set wallpaper');
  expect(index).not.toContain('set wallpaper');
  expect(index).toContain("import('./capture.js");
  expect(index).toContain('bindSaveViewControl(setup');
  expect(index).toContain('getObservation: () => infoTitle.textContent');
  expect(index).toContain('html.is-capturing-view .header');
  expect(index).toContain('html.is-capturing-view .scene-nav');

  expect(common).toContain('preserveDrawingBuffer: Boolean(globalThis.taQa)');
  expect(common).not.toContain('preserveDrawingBuffer: true');
  expect(common).not.toContain('function captureSceneView');
  expect(common).not.toContain('applyCaptureQuality');
  expect(common).not.toContain('snapshotQuality');
  expect(common).not.toContain('setup.captureView');

  expect(capture).toContain("toBlob((blob) => {");
  expect(capture).toContain("'image/png'");
  expect(capture).toContain('Refusing to save the on-screen buffer as a wallpaper');

  expect(commonCss).not.toContain('.save-view-btn');
  expect(commonCss).not.toContain('is-capturing-view');
  expect(homeCss).toContain('#save-view-btn');

  for (const file of ['seasons.html', 'solar-system.html', 'scale-walk.html', 'missions.html', 'sky-tonight.html']) {
    expect(readFileSync(file, 'utf8'), `${file} should not grow a Save view control`).not.toContain('save-view-btn');
    expect(readFileSync(file, 'utf8'), `${file} should not import capture.js`).not.toContain('capture.js');
  }
});

// Three.js r185: setPixelRatio immediately setSizes using the CURRENT logical
// size, so a mock that only stores PR and waits for setSize hides restore OOMs.
function threeLikeSurface(logicalW: number, logicalH: number, pixelRatio: number) {
  let width = logicalW;
  let height = logicalH;
  let pr = pixelRatio;
  const canvas = {
    width: Math.round(logicalW * pixelRatio),
    height: Math.round(logicalH * pixelRatio),
    style: { width: `${logicalW}px`, height: `${logicalH}px` },
  };
  let peakPixels = canvas.width * canvas.height;
  const sizes: string[] = [];

  function applyDrawingBuffer() {
    canvas.width = Math.round(width * pr);
    canvas.height = Math.round(height * pr);
    const px = canvas.width * canvas.height;
    if (px > peakPixels) peakPixels = px;
  }

  const renderer = {
    getPixelRatio() { return pr; },
    setPixelRatio(value: number) {
      pr = value;
      applyDrawingBuffer();
      sizes.push(`renderer.pr:${value} ${canvas.width}x${canvas.height}`);
    },
    setSize(nextWidth: number, nextHeight: number) {
      width = nextWidth;
      height = nextHeight;
      applyDrawingBuffer();
      sizes.push(`renderer:${nextWidth}x${nextHeight}@${pr}`);
    },
    getContext() {
      return {
        drawingBufferWidth: canvas.width,
        drawingBufferHeight: canvas.height,
        MAX_TEXTURE_SIZE: 0x0D33,
        MAX_RENDERBUFFER_SIZE: 0x84E8,
        getParameter() { return 8192; },
        isContextLost() { return false; },
      };
    },
    domElement: canvas,
  };

  const composer = {
    _width: logicalW,
    _height: logicalH,
    _pixelRatio: pixelRatio,
    setPixelRatio(value: number) {
      this._pixelRatio = value;
      this.setSize(this._width, this._height);
    },
    setSize(nextWidth: number, nextHeight: number) {
      this._width = nextWidth;
      this._height = nextHeight;
      sizes.push(`composer:${nextWidth}x${nextHeight}@${this._pixelRatio}`);
    },
  };

  return {
    renderer,
    composer,
    canvas,
    sizes,
    peakPixels: () => peakPixels,
    pixelRatio: () => pr,
  };
}

function capturingDocument() {
  const classes = new Set<string>();
  const copies: Array<{ width: number; height: number }> = [];
  const documentLike = {
    documentElement: {
      classList: {
        add(name: string) { classes.add(name); },
        remove(name: string) { classes.delete(name); },
      },
      offsetHeight: 1,
    },
    createElement(tag: string) {
      expect(tag).toBe('canvas');
      const copy = {
        width: 0,
        height: 0,
        getContext() {
          return { drawImage() {} };
        },
      };
      copies.push(copy);
      return copy;
    },
  };
  return { classes, copies, documentLike };
}

test('wallpaper size keeps the current framing and meets phone wallpaper minima', () => {
  const portrait = wallpaperSize(390, 844);
  expect(portrait.portrait).toBe(true);
  expect(portrait.width).toBeGreaterThanOrEqual(1440);
  expect(portrait.height).toBeGreaterThanOrEqual(2560);
  expect(portrait.width / portrait.height).toBeCloseTo(390 / 844, 3);

  const landscape = wallpaperSize(1280, 800);
  expect(landscape.portrait).toBe(false);
  expect(landscape.width).toBeGreaterThanOrEqual(2560);
  expect(landscape.height).toBeGreaterThanOrEqual(1440);
  expect(landscape.width / landscape.height).toBeCloseTo(1280 / 800, 3);

  const attempts = captureAttempts(390, 844, 8192);
  expect(attempts.length).toBe(2);
  expect(attempts[0].width).toBe(portrait.width);
  expect(attempts[1].width).toBeLessThan(attempts[0].width);
  expect(attempts[1].width).toBeGreaterThanOrEqual(1080);

  expect(wallpaperFilename('light-study', 'Solar Eclipse')).toBe('light-study-solar-eclipse.png');
  expect(wallpaperFilename('light-study', 'Day & Night')).toBe('light-study-day-and-night.png');
  expect(wallpaperFilename('light-study', 'A world half-lit')).toBe('light-study-a-world-half-lit.png');
});

test('wallpaper capture resizes the composer, copies pixels, then restores the live surface', () => {
  const { classes, copies, documentLike } = capturingDocument();
  const windowLike = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2 };
  const target = wallpaperSize(390, 844);
  const surface = threeLikeSurface(390, 844, 2);
  const bloomPass = { enabled: false };
  const quality = { tier: 2, shadowSize: 512 };
  let liveRenders = 0;
  let captureRenders = 0;
  const camera = {
    aspect: 390 / 844,
    updateProjectionMatrix() {},
  };
  const setup = {
    renderer: surface.renderer,
    composer: surface.composer,
    camera,
    bloomPass,
    quality,
    render() {
      if (surface.canvas.width >= target.width * 0.9) captureRenders++;
      else liveRenders++;
    },
  };

  const result = captureSceneView(setup, {
    observation: 'Solar Eclipse',
    window: windowLike,
    document: documentLike,
    prepare() {
      expect(bloomPass.enabled).toBe(true);
      expect(surface.pixelRatio()).toBe(1);
      expect(quality.tier).toBe(2);
      expect(quality.shadowSize).toBe(512);
    },
  });

  expect(result.filename).toBe('light-study-solar-eclipse.png');
  expect(result.width).toBe(target.width);
  expect(result.height).toBe(target.height);
  expect(copies[0]?.width).toBe(target.width);
  expect(copies[0]?.height).toBe(target.height);
  expect(captureRenders).toBe(1);
  expect(liveRenders).toBeGreaterThanOrEqual(1);
  expect(surface.pixelRatio()).toBe(2);
  expect(surface.canvas.width).toBe(780);
  expect(surface.canvas.height).toBe(1688);
  expect(camera.aspect).toBeCloseTo(390 / 844, 5);
  expect(bloomPass.enabled).toBe(false);
  expect(quality.tier).toBe(2);
  expect(quality.shadowSize).toBe(512);
  expect(classes.has('is-capturing-view')).toBe(false);
  expect(surface.sizes.some((entry) => entry === `renderer:${target.width}x${target.height}@1`)).toBe(true);
  expect(surface.peakPixels()).toBe(target.width * target.height);
});

test('wallpaper capture steps down once on GPU memory failure and still saves a sharp image', () => {
  const { copies, documentLike } = capturingDocument();
  const windowLike = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2 };
  const attempts = captureAttempts(390, 844, 8192);
  expect(attempts.length).toBe(2);

  const surface = threeLikeSurface(390, 844, 2);
  let failFirst = true;
  const setSize = surface.renderer.setSize.bind(surface.renderer);
  surface.renderer.setSize = (width: number, height: number) => {
    if (failFirst && width === attempts[0].width) {
      failFirst = false;
      throw new Error('GPU memory');
    }
    setSize(width, height);
  };

  const setup = {
    renderer: surface.renderer,
    composer: surface.composer,
    camera: { aspect: 390 / 844, updateProjectionMatrix() {} },
    bloomPass: { enabled: true },
    quality: { tier: 2 },
    render() {},
  };

  const result = captureSceneView(setup, {
    filename: 'light-study-solar-eclipse.png',
    window: windowLike,
    document: documentLike,
  });
  expect(result.width).toBe(attempts[1].width);
  expect(result.height).toBe(attempts[1].height);
  expect(result.width).toBeGreaterThanOrEqual(1080);
  expect(result.height).toBeGreaterThanOrEqual(1920);
  expect(copies.some((copy) => copy.width === 780 && copy.height === 1688)).toBe(false);
  expect(surface.pixelRatio()).toBe(2);
  expect(surface.canvas.width).toBe(780);
});

test('restore sets live size before pixel ratio so wallpaper × live PR is never allocated', () => {
  const { documentLike } = capturingDocument();
  const windowLike = { innerWidth: 390, innerHeight: 844 };
  const target = wallpaperSize(390, 844);
  const surface = threeLikeSurface(390, 844, 2);
  const setup = {
    renderer: surface.renderer,
    composer: surface.composer,
    camera: { aspect: 390 / 844, updateProjectionMatrix() {} },
    bloomPass: { enabled: false },
    render() {},
  };

  captureSceneView(setup, {
    window: windowLike,
    document: documentLike,
  });

  const wallpaperPixels = target.width * target.height;
  const livePixels = 780 * 1688;
  expect(surface.peakPixels()).toBe(wallpaperPixels);
  expect(surface.peakPixels()).toBeLessThan(wallpaperPixels * 2);
  expect(surface.peakPixels()).toBeGreaterThan(livePixels);
  expect(surface.composer._width).toBe(390);
  expect(surface.composer._height).toBe(844);
  expect(surface.composer._pixelRatio).toBe(2);
  const prWhileWallpaper = surface.sizes.find((entry) =>
    entry.startsWith('renderer.pr:2') && !entry.endsWith(' 780x1688')
  );
  expect(prWhileWallpaper).toBeUndefined();
});

test('is-capturing-view is cleared when GPU restore throws', () => {
  const { classes, documentLike } = capturingDocument();
  const windowLike = { innerWidth: 390, innerHeight: 844 };
  const surface = threeLikeSurface(390, 844, 2);
  const setSize = surface.renderer.setSize.bind(surface.renderer);
  surface.renderer.setSize = (width: number, height: number) => {
    if (width === 390 && height === 844) throw new Error('GPU OOM on restore');
    setSize(width, height);
  };
  let restored = false;
  const setup = {
    renderer: surface.renderer,
    composer: surface.composer,
    camera: { aspect: 390 / 844, updateProjectionMatrix() {} },
    bloomPass: { enabled: false },
    render() {},
  };

  let thrown: unknown = null;
  try {
    captureSceneView(setup, {
      window: windowLike,
      document: documentLike,
      restore() { restored = true; },
    });
  } catch (err) {
    thrown = err;
  }

  expect(thrown).toBeInstanceOf(Error);
  expect((thrown as Error).message).toBe('GPU OOM on restore');
  expect(classes.has('is-capturing-view')).toBe(false);
  expect(restored).toBe(true);
  expect(setup.bloomPass.enabled).toBe(false);
});

test('wallpaper capture turns bloom on for one frame without touching the quality governor', () => {
  const { documentLike } = capturingDocument();
  const windowLike = { innerWidth: 390, innerHeight: 844 };
  const surface = threeLikeSurface(390, 844, 2);
  const bloomPass = { enabled: false };
  const quality = {
    tier: 2,
    applyCaptureQuality() {
      throw new Error('quality governor must not grow capture APIs');
    },
    restoreQuality() {
      throw new Error('quality governor must not grow capture APIs');
    },
    snapshotQuality() {
      throw new Error('quality governor must not grow capture APIs');
    },
  };
  let bloomDuringCapture = false;
  const target = wallpaperSize(390, 844);
  const setup = {
    renderer: surface.renderer,
    composer: surface.composer,
    camera: { aspect: 390 / 844, updateProjectionMatrix() {} },
    bloomPass,
    quality,
    render() {
      if (surface.canvas.width >= target.width * 0.9) {
        bloomDuringCapture = bloomPass.enabled;
      }
    },
  };

  captureSceneView(setup, {
    window: windowLike,
    document: documentLike,
    prepare() {
      expect(bloomPass.enabled).toBe(true);
      expect(quality.tier).toBe(2);
    },
  });

  expect(bloomDuringCapture).toBe(true);
  expect(bloomPass.enabled).toBe(false);
  expect(quality.tier).toBe(2);
});

test('3D preloads follow the import map and lightweight pages do not fetch Three.js', () => {
  for (const name of ['seasons', 'scale-walk']) {
    const html = readFileSync(`${name}.html`, 'utf8');
    const importMapEnd = html.indexOf('</script>', html.indexOf('<script type="importmap">'));
    expect(html.indexOf('rel="modulepreload"')).toBeGreaterThan(importMapEnd);
  }
  for (const name of ['index', 'solar-system', 'missions', 'sky-tonight']) {
    expect(readFileSync(`${name}.html`, 'utf8')).not.toContain('rel="modulepreload"');
  }
  const tour = readFileSync('tour-textures.js', 'utf8');
  const scene = readFileSync('solar-system.html', 'utf8');
  expect(tour.match(/from '(\.\/common(?:\.bundle)?\.js[^']+)'/)?.[1]).toBe(
    scene.match(/import\('(\.\/common(?:\.bundle)?\.js[^']+)'\)/)?.[1]
  );
});

test('the lossless night-lights asset is served as WebP', async () => {
  const response = await handleRequest(new Request('http://localhost/assets/earth/lights-2k.webp'));
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('image/webp');
  expect((await response.arrayBuffer()).byteLength).toBeLessThan(410160);
});

describe("scene keyboard shortcuts", () => {
  const common = readFileSync("common.js", "utf8");
  const source = common.match(/function ignoresSceneKeys\(e\) \{[\s\S]*?\n  \}/);
  if (!source) throw new Error("ignoresSceneKeys not found in common.js");
  const ignores = new Function(`${source[0]}; return ignoresSceneKeys;`)() as (e: object) => boolean;
  const within = (...selectors: string[]) => ({
    closest: (list: string) => (selectors.some((s) => list.split(", ").includes(s)) ? {} : null),
  });

  test("plain keys on the scene are handled", () => {
    expect(ignores({ target: within() })).toBe(false);
    expect(ignores({ target: null })).toBe(false);
  });

  test("modifier chords are left to the browser", () => {
    for (const key of ["altKey", "ctrlKey", "metaKey"]) expect(ignores({ [key]: true, target: within() })).toBe(true);
  });

  test("form fields and the open guide keep their own keys", () => {
    expect(ignores({ target: within("input") })).toBe(true);
    expect(ignores({ target: within("dialog[open]") })).toBe(true);
  });

  test("every scene shortcut handler uses the shared guard", () => {
    expect(common.match(/bindCameraKeys[\s\S]*?switch \(e\.key\)/)![0]).toContain("ignoresSceneKeys(e)");
    for (const file of ["solar-system.html", "scale-walk.html"]) {
      const html = readFileSync(file, "utf8");
      for (const handler of html.matchAll(/addEventListener\('keydown', \(?e\)? => \{[\s\S]*?\n\}\);/g)) {
        expect(handler[0], file).toContain("SPACE.ignoresSceneKeys(e)");
      }
    }
    expect(readFileSync("scale-walk.html", "utf8")).not.toContain("plus and minus to zoom");
  });
});

test('Haumea and Makemake join the dwarf planets with sourced values', async () => {
  const { SPACE_DATA } = await import('./public/data.js');
  expect(SPACE_DATA.DWARF_ORDER).toEqual(['ceres', 'pluto', 'haumea', 'makemake', 'eris']);
  const distances = SPACE_DATA.dwarfs().map((body: { au: number }) => body.au);
  expect(distances).toEqual([...distances].sort((a, b) => a - b));

  const { eris, haumea, makemake, pluto } = SPACE_DATA.BODIES;
  for (const body of [haumea, makemake]) {
    // Kepler's third law ties the JPL period to the JPL mean distance.
    expect(Math.abs(body.periodDays / 365.25 - body.au ** 1.5)).toBeLessThan(1.5);
    expect(body.dwarf).toBe(true);
  }
  for (const body of [eris, haumea, makemake]) expect(body.surfaceMap).toBe(false);
  expect(pluto.surfaceMap).toBeUndefined();

  // Makemake's spin axis is not established. Haumea's equator is its ring
  // plane, and its tilt is the angle between Hiʻiaka's orbit pole
  // (Ragozzine & Brown 2009) and Haumea's own (JPL), both J2000 ecliptic.
  // A tilt past 90° is drawn with retrograde spin, as for Pluto.
  expect(makemake.tiltDeg).toBe(0);
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const poles = Math.acos(
    Math.cos(rad(28.2)) * Math.cos(rad(126.356)) +
    Math.sin(rad(28.2)) * Math.sin(rad(126.356)) * Math.cos(rad(122.0 - 206.766))
  );
  expect(Math.abs(poles / rad(1) - haumea.tiltDeg)).toBeLessThan(0.5);
  expect(haumea.retro).toBe(true);
  expect(pluto.retro).toBe(true);

  // Haumea is drawn as its measured ellipsoid at the volume of radiusKm,
  // shortest along the spin axis (Y) and longest along X.
  const [x, y, z] = SPACE_DATA.globeScale(haumea);
  expect(Math.abs(Math.cbrt(x * y * z) - 1)).toBeLessThan(0.002);
  expect(y).toBeLessThan(z);
  expect(z).toBeLessThan(x);
  expect(x / y).toBeCloseTo(1161 / 513, 6);
  expect(SPACE_DATA.globeScale(makemake)).toEqual([1, 1, 1]);
});
