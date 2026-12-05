# November 2026 audit notes

The audit examined commit `a7e6950`. All five implementation plans shipped
in [the November UX fixes](https://github.com/1aishwaryasharma/tinyastronomer/pull/46).
The findings below describe the audited revision. That pull request also
addressed several findings outside the five plans.

### Sky Tonight

- **Date label is a day off in Samoa, Tonga, Wallis.**
  `public/sky-forecast.js:58-62` (`localNoon`) derives noon from longitude,
  not the place's clock; at UTC+13 with longitude −172° the "night of" a date
  is the following evening. The Today fix chooses the right night. Correcting the label also requires a
  change to `localNoon`. See the [forecast ADR](../docs/adr/002-sky-tonight-forecast.md).
- **A stored device location keeps the device's current clock after travel.**
  `public/sky-location.js:128,147-151,296`: no zone is saved with a `geo`
  fix. S.
- **"Use my location" can stay disabled if the permission prompt is never
  answered.** `public/sky-tonight.html:949-952`,
  `public/sky-location.js:138-158`. Browser-dependent; investigate first. S.
- **Manual "Set" awaits the 952 KB place list with no feedback and reads the
  inputs after the wait.** `public/sky-tonight.html:961-966`. S.
- **"times in <zone>" note compares offsets at the current moment, not on
  the chosen date.** `public/sky-tonight.html:577-579`. S.
- **No way to clear the saved location** (`localStorage['sky.location']`),
  which matters on shared school devices. `public/sky-location.js:31-37`. S.

### 3D scenes

- **Presets ignore reduced motion.** `public/index.html:1035,1054` call
  `setPlaying(true)`; siblings at `:1072,1125` use
  `setPlaying(!SPACE.prefersReducedMotion)`. S — a two-line fix.
- **Quality governor measures drag frames on three pages.**
  `solar-system.html:857`, `seasons.html:310`, `scale-walk.html:377` call
  `quality.frame(rawDt)` without `cam.interacting` (compare
  `index.html:1231`). S.
- **Grand Tour loads laptop-size Earth detail maps on phones.**
  `public/tour-textures.js:82-83` omits `{ compact }`; about 658 KB instead
  of about 143 KB. S.
- **Grand Tour auto-advance keeps running in a hidden tab** and downloads
  every remaining model. `public/solar-system.html:983`. S.
- **One failed model-loader import disables detailed planets until reload.**
  `public/planet-models.js:60-67`, `public/solar-system.html:330-331`. S.
- **"Save view" revokes the blob URL after 4 s and announces success before
  the save.** `public/capture.js:115,263-264`. Not reproduced on a device. S.
- **Resize/pixel-ratio drift**: height-only resizes under 120 px are skipped
  while label and pick maths use live window size
  (`public/common.js:845,713-714,599-602`). M, MED risk.
- **No message on a WebGL context that is lost and not restored.** S.
- **Guide links like `#mercury` are not rewritten to `?planet=`**
  (`public/solar-system.html:807-810,1078-1085`). S.

### CI and security (repository is public)

- **PR comment upsert does not check the comment's author.**
  `.github/scripts/upsert-pr-comment.sh:21-22` matches on a public marker
  string only, so someone else's comment can become "the" QA report. S.
- **Behavior review reruns (and cancels a running review) when any label is
  added** to a PR touching `public/`. `.github/workflows/behavior-review.yml:9,69,20-22`.
  This costs model spend. S.
- **CSP still allows Google Fonts hosts** though fonts are local
  (`public/_headers:5`; `startup.test.ts:54` already forbids the references). S.
- **Argent CLI installed with `npm install -g` (no lockfile) in jobs that
  hold an API key.** `.github/actions/argent-shell/action.yml:71-75`. S.
- **Electron 33 QA shell is end-of-life and has no navigation guard.**
  `.argent/electron/package.json:4`, `.argent/electron/main.js:82-87`. M;
  visual baselines may need regenerating.
- **Review report text from the model is posted without neutralizing
  mentions/links.** `tools/behavior-review-report.ts:204-214`. S.
- **`pull-requests: write` is workflow-wide in Argent QA.**
  `.github/workflows/argent-qa.yml:21-23`. S.
- **Dev server binds all interfaces.** `dev-server.ts:207-210` passes no
  `hostname`. Read-only static files; low impact. S.
- **Data generators download unpinned "latest" sources.**
  `tools/build-tz-coords.ts`, `tools/build-places.ts`. S.

### Tests, tooling, docs

- **`site.test.ts` is mostly source-text matching**: 76 of 104 tests only
  read files and match substrings (e.g. `:458-480`, `:1598-1613`, the
  tautology at `:1615-1621`). L, incremental.
- **Inline scripts of 800–1,100 lines cannot be imported by tests**
  (`index.html:303-1383`, `solar-system.html:174-1105`,
  `sky-tonight.html:252-1066`); every edit also changes a CSP hash. L.
- **Hand-written `?v=` strings disagree**: `tour-textures.js` is
  `20260908-1` in `scale-walk.html:121` and `20260909-2` in
  `solar-system.html:185`; `data.js` has none in the audited revision; the one-URL test (`site.test.ts:1267`) misses `import()` calls. S.
- **No read-only "is everything built and stamped" command**; no
  `AGENTS.md`/`CLAUDE.md` though agents do most of the work here. S each.
- **Stale docs**: `README.md:29-31,214` name `vendor/three/` and `assets/`
  without `public/`. S.

### Direction (options for the owner, not defects)

- Teacher hub page at `public/teachers.html`.
- Deep links for Light Study presets and Seasons stops. Grand Tour and Scale
  Walk already have them.
- Installable Sky Tonight: it already opens offline (see the
  [offline ADR](../docs/adr/003-sky-tonight-offline.md)); a web app manifest
  and icons would let visitors install it. The CSP already declares
  `manifest-src`.
- "Save view" on the other 3D pages (`capture.js` is already parameterized).

## Findings considered and rejected

- **`'wasm-unsafe-eval'` in the CSP**: by design; the Meshopt decoder needs
  WebAssembly (documented in `public/_headers`).
- **Hash-versioning `chrome.js` / `frame-loop.js` / `data.js`**: see the
  [forecast ADR](../docs/adr/002-sky-tonight-forecast.md).
- **Tour "skips" stops**: the 8-second auto-advance is intended; only its
  running while the tab is hidden is listed.
- **HTML injection through URL parameters, place search or stored
  location**: checked; all such values are validated against fixed lists or
  written with `textContent`.
- **Committed secrets**: none found in tracked files or history.
- **`pull_request_target` / script injection in workflows**: not present;
  third-party actions are pinned to commit SHAs.
- **Vendored Three.js r185 and Astronomy Engine 2.1.19**: no concrete cost
  to staying on them.
- **Stale `?v=` strings serving old files to returning visitors**: not
  confirmed. `public/_headers` sets no `Cache-Control`, so Cloudflare's
  default revalidation applies; treat as tidiness unless a stale-asset
  report appears.

## Not audited

- `public/vendor/` (third-party code), binary assets, and the catalogue
  values in `public/data.js` (the science itself is covered by
  `docs/scientific-audit.md`).
- Markup and `<head>` blocks of the pages were searched, not read line by
  line; `public/missions.html` and `public/404.html` were only skimmed.
- Nothing was run in a real browser or on a device: every UI finding comes
  from reading code, and three forecast findings from read-only script runs.
