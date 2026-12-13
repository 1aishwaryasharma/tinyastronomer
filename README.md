# Sol · Terra · Luna

An accessible, responsive collection of interactive solar-system experiences:

- **Light Study** — Sun, Earth, and Moon lighting, phases, and eclipses. Save the current view as a wallpaper image.
- **Grand Tour** — the planets, dwarf planets, belts, moons, and a comet
- **Seasons** — Earth's tilt, sunlight, solstices, and equinoxes
- **Scale Walk** — proportional planetary distances and size analogies
- **Sky Tonight** — a private local forecast for stars, the Moon, planets, and where to look
- **Missions** — nine real missions, in launch order, each a 3D story
  - **Voyager 1** (`/missions/voyager-1`), **Voyager 2** (`/missions/voyager-2`), **Cassini** (`/missions/cassini`), **James Webb** (`/missions/webb`), **New Horizons** (`/missions/new-horizons`), **Parker Solar Probe** (`/missions/parker-solar-probe`), **Perseverance** (`/missions/perseverance`), **Apollo 11** (`/missions/apollo-11`) and **Hubble** (`/missions/hubble`) — scroll-driven 3D stories along each mission's real path

## Space quizzes

Open **Quizzes** from the home header or Explore. Each study guide links
to its own round at `/quizzes?topic=light`, `seasons`, `planets`, `scale`,
`missions` or `sky`. The mixed Quick quiz draws five topics. Today’s five
uses the local calendar date to pick the same questions and answer order
for everyone. Topic rounds and model challenges earn Space Passport stamps.
Only the stamps and latest daily completion date are saved, in this browser
under `ta-quiz-passport-v1`. Reset stamps clears both.

**Print passport** previews one illustrated page for Letter or A4 paper.
The optional name is cleared when the preview closes. For a paper activity,
print before playing and have each explorer color a star for every topic
they finish.

The questions live in `public/quiz-bank.js` and `public/quiz-planets.js`.
The Planets study draws one clue per planet. Earth & Moon, Seasons and Scale
Walk use `public/quiz-scene.js` to match a study control to a question’s
target when the link includes `?quiz=1`. Run `bun test quizzes.test.ts
quizzes-browser.test.ts` to check the question bank and play through the
quizzes in Chrome.

## Run locally

```sh
bun dev-server.ts        # http://localhost:8765
```

`dev-server.ts` serves the deployable `public/` directory the way Cloudflare
does, reading the same `wrangler.jsonc`, `_redirects`, and `_headers`. That
matters because the site's URLs are extensionless — a plain static file server
cannot resolve `/seasons` to `seasons.html`, so every cross-page link 404s. It
also applies the production `Content-Security-Policy`, so a missing
inline-script hash shows up locally instead of on the live site.

Pass a port to override the default: `bun dev-server.ts 3000`.

For full fidelity — Workers runtime included — use `bunx wrangler dev` instead.

Three.js (r185, ES modules) is vendored under `vendor/three/`, so the 3D
scenes work fully offline once the site is served. WebGL pages load it
through an import map (`three` → `vendor/three/three.module.min.js`).
Missions, now a page of nine links to the mission stories, imports only `chrome.js`. Sky Tonight adds small local forecast and
location modules plus the vendored Astronomy Engine; neither page loads Three.js.
Its town search uses `sky-places.js`, a GeoNames list of towns of 15,000+ people
with their time zones. The list loads only when someone opens
**Change**, and searching happens on the device. Rebuild it with
`bun tools/build-places.ts`; [the search decision record](docs/search-improvements.md)
explains why it exists.

## Verify

The browser loads `public/common.bundle.js`, generated from `common.js` and
its post-processing helpers. After editing those sources, rebuild with
`bun run build.ts`. Three.js and the early-loading chrome module remain shared
external dependencies.

Sky Tonight's module imports carry content-hash versions. After editing one
of them (listed in `tools/stamp-module-versions.ts`) or any inline script, run
`bun tools/stamp-module-versions.ts`; it also refreshes the CSP hashes. See the
[Sky Tonight forecast ADR](docs/adr/002-sky-tonight-forecast.md).

Sky Tonight opens offline through `public/sw.js`, a service worker generated
by `tools/build-sky-offline.ts` from the files the page loads. The same stamp
command rewrites it, so after editing any file Sky Tonight loads, shared ones
such as `common.css` and `chrome.js` included, run
`bun tools/stamp-module-versions.ts`; `bun test` names that command when
`sw.js` is out of date. `sky-offline-browser.test.ts` proves the offline page
in Chrome, found through `CHROME_PATH` or the usual install paths. Without
Chrome it skips locally and fails in CI. The
[offline ADR](docs/adr/003-sky-tonight-offline.md) has the design and the
kill switch.

Run the repository checks with Bun:

```sh
bun test
```

The Argent flows are the pull-request regression suite. CI replays them in
Electron (`--platform chromium`). On a booted Simulator or emulator, use
agent-device:

```sh
bun dev-server.ts
argent flow run qa-home-open-light-study --platform chromium
.agent-device/run ios
.agent-device/run android
```

See the [browser QA ADR](docs/adr/001-browser-qa.md) for replay policy and
baseline review.

For an additional HTML conformance check:

```sh
bunx html-validate public/index.html public/solar-system.html \
  public/seasons.html public/scale-walk.html public/sky-tonight.html \
  public/missions.html public/quizzes.html
```

## How changes reach main

Merging to `main` deploys the site, so every change goes through a pull
request. A [repository ruleset](.github/rulesets/main.json) blocks direct
pushes, force pushes and deletion of `main`, and holds the merge until the
required checks pass: `test` from Verify and `flows` from Argent QA, which
runs once on the active Node LTS. Behavior review stays advisory. No approval is needed.

The file is applied with `bun tools/branch-rules.ts --apply`, and
`bun tools/branch-rules.ts --check` confirms the live ruleset matches it.
`branch-rules.test.ts` fails if a gate job is renamed or given a matrix
without the ruleset. See the
[main branch rules ADR](docs/adr/004-main-branch-rules.md) for the reasons
and the emergency exit.

## Mission deep dives

A mission page is a scrolling story over one fixed 3D canvas, kept in
`public/missions/`. Scroll position is the timeline: `mission-story.js` turns
it into the active chapter and its progress, and the page's own script
(`missions/voyager-1.js`, `voyager-2.js`, `cassini.js`, `webb.js`,
`new-horizons.js`, `parker-solar-probe.js`, `perseverance.js`, `apollo-11.js`, `hubble.js`) turns that into a mission date and a camera pose. `mission-scene.js` is the 3D kit they share: glow
markers, wide lines, labels, model loading, part markers and the frame loop.
`mission-heliosphere.js` draws the Sun's bubble for the two Voyager pages.
`mission-orbits.js` holds the orbital arithmetic and has no DOM, so
`missions.test.ts` checks it against JPL Horizons directly; each mission has
its own `missions-<name>.test.ts` beside it. `mission-page.css`
is the shared layout.

These pages sit in a folder, so they reference everything by absolute path
(`/common.css`, `/chrome.js`); a relative `./chrome.js` would resolve inside
`/missions/`. They are chapters of the Missions stop, not journey stops, so
the Explore menu does not list them.

Each mission's data and model are rebuilt with its own tools:

```sh
bun tools/build-voyager-trajectory.ts   # JPL Horizons -> trajectory.json
bun tools/build-voyager-2-trajectory.ts
bun tools/build-cassini-trajectory.ts
bun tools/build-webb-trajectory.ts
bun tools/build-new-horizons-trajectory.ts
bun tools/build-parker-solar-probe-trajectory.ts
bun tools/build-perseverance-trajectory.ts   # also NASA's map of the rover's drive
bun tools/build-perseverance-terrain.ts DIR  # Jezero's ground, from USGS maps in DIR
bun tools/build-apollo-11-trajectory.ts      # rebuilt from NASA's mission report; Moon and Sun from Horizons
bun tools/build-apollo-11-terrain.ts FILE    # Tranquility Base, from the LRO terrain model in FILE
bun tools/build-hubble-trajectory.ts         # the orbit and its height since 1990, from Horizons
bun tools/build-hubble-pictures.ts DIR       # the pictures Hubble took, cut from NASA's releases in DIR
# spacecraft models and stills: see public/assets/missions/<name>/README.md
```

The story text is in the HTML and readable without WebGL or JavaScript; the
canvas is decoration over it. Adding a mission means a new page and script in
`public/missions/`, its assets under `public/assets/missions/<name>/`, and
entries in `sitemap.xml`, `_redirects`, and the canonical table in
`site.test.ts`.

## URLs

Every page is served extensionless and without a trailing slash — `/seasons`,
not `/seasons.html` or `/seasons/`. One URL per page, and `<link rel=canonical>`,
`og:url`, and `sitemap.xml` all name that one. Three pieces hold it together:

- `wrangler.jsonc` pins `html_handling: "drop-trailing-slash"`, which is what
  serves `seasons.html` at `/seasons`. Trailing slashes matter beyond tidiness:
  pages import `./chrome.js`, which resolves to `/chrome.js` from `/seasons` but
  to `/seasons/chrome.js` — a 404 — from `/seasons/`.
- `public/_redirects` sends each `.html` URL *and* each trailing-slash URL
  (`/missions.html`, `/missions/`) to its absolute https canonical
  (`https://tinyastronomer.com/`, `https://tinyastronomer.com/missions`, …)
  with a **301**. Cloudflare would redirect them anyway, but only temporarily
  (301 for `.html`, 307 for the slash), which leaves the old URLs sitting in
  Google's index rather than folding them into the canonical.
- `not_found_handling: "404-page"` answers unknown paths with
  `public/404.html` and a real 404 status, instead of a soft 404 serving
  `index.html` with a 200. The page is static (no script, so no CSP hash),
  carries `noindex`, and `_headers` marks its own `/404` address noindex too.
- `public/_headers` marks `*.js`, `*.css`, and `vendor/*` with
  `X-Robots-Tag: noindex`. Google still fetches them to render pages, but no
  longer reports them as pages it "crawled but did not index".

Adding a page means adding it to `sitemap.xml` and `_redirects` too; the checks
in `site.test.ts` fail if you skip either.

The Grand Tour and the Scale Walk put the selection in the URL:
`/solar-system?planet=saturn` and `/scale-walk?stop=mars`. A visitor's choice
pushes a history entry, so Back and Forward step between worlds; Tour steps
and quiz picks replace the entry instead. The older `#saturn` form from
Missions and the guides is still read and is rewritten to the query form in
place. Unknown values fall back to the default view.

## Search and teaching guides

Each page's title and description lead with the question people search for
("Why Do We Have Seasons?", "How Far Apart Are the Planets?") and keep
`| tinyastronomer` at the end. Descriptions open with the answer, not the brand,
and stay within 110–160 characters so search snippets aren't cut short.

Every page also carries a plain-language guide with a **For teachers** box
(ages, time, NGSS / England KS2 links, a class activity, and discussion
questions). The scene pages keep it in a `<dialog id="page-guide">` so their
full-screen layout is untouched; `guide.js` opens it from any
`[data-guide-open]` control or from a `#guide` link (`/seasons#guide`), and
prints it as a clean handout. Missions, which already scrolls, shows the guide
inline at `#guide`. The text is in the HTML either way, so crawlers and screen
readers get it without a click. `site.test.ts` fails if a page loses its guide
or its teacher notes.

## Technology

- Three.js 0.185.1
- WebGL and custom GLSL shaders
- Vanilla HTML, CSS, and JavaScript
- 4K Earth day, 2K night-lights, normal, and specular maps from the
  [three.js example planet textures](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets)
  (three.js is MIT-licensed), derived from NASA's
  [Visible Earth "Blue Marble" planet textures](https://visibleearth.nasa.gov/collection/1484/planet-textures).
  The site serves WebP derivatives in two tiers, 2K for laptops and a 1K
  compact set for phones; see [docs/texture-variants.md](docs/texture-variants.md).
- Earth's clouds use NASA's [Blue Marble composite](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/). Their drift, altitude and fine detail are illustrative.
- Moon color (2K) and elevation (1K) maps from [NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), based on LRO/LROC and LOLA data.
- Grand Tour planet models and surface composites from NASA's
  [3D Resources](https://science.nasa.gov/3d-resources/), prepared by NASA's
  Visualization Technology Applications and Development team. The bundled
  copies preserve topology while using geometry quantization, Meshopt packing
  of the quantized attributes, and 2K WebP texture compression.

## Scientific model

Each study now carries a visible fidelity label that states what its model
preserves, what it changes, and which primary sources support it. The Light
Study is an Earth-centered reference view with compressed display distances;
body spacing and the Sun's visible size are not to scale, which keeps the
complete system legible on one screen. That model uses:

- Earth's 23.4393° obliquity and a 365.256-day year
- Earth's WGS 84 equatorial and polar radii, normalized to its volumetric mean radius
- The Moon's 27.321661-day sidereal period, 5.145° orbital inclination,
  0.0549 eccentricity, synchronous rotation, and 18.6-year node precession
- Solar and lunar eclipse replays with matching shadow geometry in each view.
  Shadows between bodies appear only in these replays because compressed
  distances would otherwise put every full Moon inside Earth's shadow.

The Sun's granules, plasma loops and corona are procedural illustrations.
Saturn's rings and their shadows share the NASA model's opacity map.

Small effects such as lunar libration, nutation, and short-period orbital
perturbations are intentionally omitted from the Light Study. Sky Tonight uses
Astronomy Engine's VSOP87-based, topocentric calculations with standard
refraction to make a location-specific forecast. It still assumes a flat,
unobstructed horizon and clear weather.

Reference values come from [NASA Solar System facts](https://science.nasa.gov/solar-system/),
[NASA Earth facts](https://science.nasa.gov/earth/facts/),
[NASA Moon facts](https://science.nasa.gov/moon/facts/), and
[NASA eclipse orbital data](https://eclipse.gsfc.nasa.gov/SEhelp/moonorbit.html)
(Fred Espenak, NASA Goddard Space Flight Center).

The claim-by-claim review, source matrix, volatile-data policy, and maintenance
checklist are recorded in [the scientific audit](docs/scientific-audit.md).

## Performance

The home deck paints a captured Earth first. A small canvas adds drifting
clouds, auroras and a Moon using the compact study maps. Its orbit and timing
are illustrative. Reduced motion and data saver keep the still preview.
The interactive Light Study loads on demand (including direct `#light-study`
links). Grand Tour loads NASA
models when a planet is selected, except Saturn: its small model loads in the
overview too, preserving its flattened globe and ring geometry. Other overview
globes use neutral fallbacks. Selecting Earth loads its normal, specular, cloud
and night maps and upgrades the day map to 4K on larger screens. Grand Tour
initializes lightweight controls before loading the 3D
modules and precompiles scene shaders before starting animation. Scale Walk uses
pre-rendered illustrative textures. Fonts are hosted
locally under their bundled SIL Open Font Licenses in `public/assets/fonts/`.
Visible 3D animation is capped at 60 fps and decorative 2D animation at 30 fps;
hidden tabs and offscreen canvases suspend their animation callbacks.

Keep local profiling reports, screenshots, and recordings under `artifacts/`
(ignored by Git). Source, tests, reusable QA flows, and asset provenance belong
in the repository; one-off audit notes and personal IDE settings do not.

## Credits

- 3D rendering: [three.js](https://github.com/mrdoob/three.js) (MIT License)
- The 3D sky combines [6,681 HYG stars](public/assets/stars/README.md) with a diffuse Milky Way derived from Ernie Wright’s [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) at NASA’s Scientific Visualization Studio.
- Earth textures: [three.js example planet textures](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets),
  derived from NASA [Visible Earth — Blue Marble](https://visibleearth.nasa.gov/collection/1484/planet-textures),
  with [Blue Marble cloud cover](public/assets/earth/README.md) from NASA Earth Observatory
- Apollo 11 uses [LRO terrain and photographs](public/assets/missions/apollo-11/README.md) from NASA/GSFC/Arizona State University and fine soil texture from NASA frame AS11-40-5876.
- Moon imagery: NASA’s Scientific Visualization Studio, Ernie Wright — [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/). The elevation map drives crater shading and local shadows. The model exaggerates relief while keeping a spherical outline.
- Grand Tour planet models: NASA Visualization Technology Applications and
  Development, via NASA [3D Resources](https://science.nasa.gov/3d-resources/)
- Reference data: NASA [Solar System](https://science.nasa.gov/solar-system/),
  [Earth facts](https://science.nasa.gov/earth/facts/),
  [Moon facts](https://science.nasa.gov/moon/facts/), and
  [eclipse / Moon-orbit data](https://eclipse.gsfc.nasa.gov/SEhelp/moonorbit.html)

## License

Original code (the HTML, CSS, JavaScript, and shaders in this repository) is
released under the [MIT License](LICENSE). Bundled third-party assets in
`assets/` retain the terms of their original sources, noted under Credits and in
the `LICENSE` file.

Sky Tonight's place search uses [GeoNames](https://www.geonames.org/) towns of 15,000+ people (CC BY 4.0), filtered and rounded to 0.1° by `tools/build-places.ts`.

Sky Tonight includes a [925-star HYG subset](public/assets/stars/README.md) by David Nash / Astronexus (CC BY-SA 4.0), computed locally for the selected time and location. See [the research and implementation rationale](docs/sky-tonight-stars-research.md).
