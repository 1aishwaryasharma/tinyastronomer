/* Apollo 11 — a scroll-driven story on six 3D sets:
     craft        the command ship and the lander docked, in metres
     earth        the Earth turning as it did, with the climb to orbit, the
                  parking orbit and the burn for the Moon, and at the end
                  the fall to the sea, in Earth radii
     earthmoon    the Earth, the Moon and the whole path out and back, to
                  scale, in a frame that turns with the Moon, in units of
                  10,000 km
     moon         the Moon turning as it did, with the two craft in orbit
                  round it, in Moon radii
     tranquility  two kilometres of the real ground round the landing site,
                  in metres
     base         the 384 metres round the lander, with the lander on it
                  (body near real size, legs too short), in metres
   Scroll position picks the chapter and its progress (mission-story.js);
   each chapter turns progress into a mission time and a camera pose. The
   flight is trajectory.json, rebuilt from NASA's published record; the
   ground is terrain.bin, tranquility.jpg and approach.webp (Lunar Reconnaissance
   Orbiter). */
import { SPACE } from '/common.bundle.js?v=20261227-1';
import { clockTime, formatDate, lerp, sampleRows, smooth } from '/mission-orbits.js?v=20261121-2';
import { createEarthAtmosphere, createEarthClouds, createEarthSurface, EARTH_SHAPE, loadEarthTextureSet } from '/earth-visuals.js?v=20261212-1';
import { createMissionKit } from '/mission-scene.js?v=20261227-1';
import { mountMissionSound } from '/mission-audio.js?v=20261227-1';
import { createPartPicker } from '/mission-story.js?v=20261227-1';
import {
  EARTH_RADIUS_KM, FARTHEST_WALK_M, LEFT_BEHIND, LIVE_KM_STEP, MOON_RADIUS_KM, PARTS, PLACES, RECORDINGS, TERRAIN,
  createFlight, groundAt, terrainGrids,
} from '/missions/apollo-11-mission.js?v=20261212-1';

const ASSETS = '/assets/missions/apollo-11/';
const $ = (id) => document.getElementById(id);
const whole = (value) => Math.round(value).toLocaleString('en-US');
// The live distance, to as many figures as the calculation is good for.
const liveKm = (km) => whole(Math.round(km / LIVE_KM_STEP) * LIVE_KM_STEP);
const compact = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;

SPACE.buildNav('missions');

const data = await (await fetch(ASSETS + 'trajectory.json')).json();
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;

/* ──── Live figures: these run with or without the 3D scene ──── */
function tickLive() {
  const now = flight.live(Date.now());
  SPACE.setText($('hero-moon-km'), liveKm(now.moonKm));
  SPACE.setText($('now-moon-km'), liveKm(now.moonKm));
  SPACE.setText($('now-laser'), now.laserSeconds.toFixed(1));
  SPACE.setText($('now-years'), now.yearsSince.toFixed(1));
}
tickLive();
setInterval(tickLive, 1000);
// The markup ships figures for one stated day; these are for this moment.
SPACE.setText($('hero-asof'), 'The Moon, right now');
SPACE.setText($('now-asof'), 'The Moon, right now');

const picker = createPartPicker(PARTS);

mountMissionSound({ recordings: RECORDINGS, assets: ASSETS });

// The coast to the Moon: speed relative to Earth against hours since
// lift-off, traced as far as the story has reached.
function createSpeedChart(canvas, rows) {
  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);
  const ink = style.getPropertyValue('--ink-faint').trim(), accent = style.getPropertyValue('--accent').trim();
  const points = rows.map((row) => [row[0] * 24, row[4]]);
  const h0 = 0, h1 = 78, top = 12;
  let lastDrawn = null;
  return function draw(day) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const key = w + ':' + h + ':' + (day * 24).toFixed(1);
    if (key === lastDrawn) return;
    lastDrawn = key;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const padL = 30, padB = 18, padT = 6;
    const X = (hour) => padL + ((hour - h0) / (h1 - h0)) * (w - padL - 4);
    const Y = (v) => padT + (1 - v / top) * (h - padT - padB);
    ctx.font = '10px "Fragment Mono", monospace';
    ctx.fillStyle = ink;
    ctx.strokeStyle = 'rgba(232,236,244,0.12)';
    ctx.lineWidth = 1;
    for (let v = 0; v <= top; v += 4) {
      ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(w - 4, Y(v)); ctx.stroke();
      ctx.fillText(String(v), 4, Y(v) + 3);
    }
    ctx.textAlign = 'center';
    for (let hour = 24; hour <= 72; hour += 24) {
      ctx.fillRect(Math.round(X(hour)), h - padB + 1, 1, 4);
      ctx.fillText(hour + ' h', X(hour), h - 3);
    }
    ctx.textAlign = 'left';
    ctx.fillText('km/s', 4, h - 4);
    const trace = (until, color, width) => {
      ctx.beginPath();
      points.forEach((point, i) => { if (point[0] <= until) ctx[i ? 'lineTo' : 'moveTo'](X(point[0]), Y(point[1])); });
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    trace(Infinity, 'rgba(232,236,244,0.28)', 1);
    trace(day * 24, accent, 2);
    const now = sampleRows(rows, Math.max(rows[0][0], Math.min(rows[rows.length - 1][0], day)));
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(X(now[0] * 24), Y(now[4]), 3.5, 0, Math.PI * 2); ctx.fill();
  };
}
const coasting = flight.out.filter((row) => row[0] >= DAYS.tli && row[0] <= DAYS.loi);
const drawSpeed = createSpeedChart($('chart-speed'), coasting);
drawSpeed(DAYS.loi);

/* ──── 3D scene ──── */
const CRAFT_TAG = { cls: 'is-craft', dx: 10, dy: -18 };
const GOLD = 0xf4c560, BLUE = 0x8fc4ff;
// Lets a globe or the ground hide what passes behind it.
function occludable(object) {
  object.material.depthTest = true;
  object.renderOrder = 3;
  return object;
}
const when = (day, seconds = false) => { const ms = flight.msOf(day); return formatDate(ms) + ' · ' + clockTime(ms, seconds); };
// The line under the clock that says where its figures come from. On a
// coast they are read from the rebuilt path; on a drawn stretch (an engine
// firing, or the fall through the air) the clock shows no figures.
const REBUILT = 'Figures from the rebuilt path', DRAWN = 'Path drawn · no figures';
const noteLine = $('clock-note');
const clockNote = (text) => { if (noteLine && noteLine.textContent !== text) noteLine.textContent = text; };

// A body's axes in space (toward longitude 0, toward 90° east, north pole)
// → the turn that sets a globe whose map is centred on longitude 0.
function turnGlobe(kit, mesh, axes, x = new kit.THREE.Vector3(), y = new kit.THREE.Vector3(), z = new kit.THREE.Vector3(), m = new kit.THREE.Matrix4()) {
  kit.E(axes[0], x); kit.E(axes[2], y); z.crossVectors(x, y);
  mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
}
function deferredMap(kit, url, apply) {
  let requested = false;
  return () => {
    if (requested) return;
    requested = true;
    new kit.THREE.TextureLoader().load(url, (map) => {
      map.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
      apply(map);
      kit.warmTexture(map);
      kit.invalidate();
    }, undefined, () => { requested = false; });
  };
}

function globe(kit, radius, url, color) {
  const { THREE } = kit;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 128, 80), new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 }));
  mesh.userData.load = deferredMap(kit, url, (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    mesh.material.map = map;
    mesh.material.color.set(0xffffff);
    mesh.material.needsUpdate = true;
    kit.warmObject(mesh, { force: true });
  });
  return mesh;
}
const earthGlobe = (kit, radius) => globe(kit, radius, compact ? '/assets/earth/day-2k.webp' : '/assets/earth/day-4k.jpg', 0x2a4a7a);
const moonGlobe = (kit, radius) => globe(kit, radius, compact ? '/assets/moon/color-1k.webp' : '/assets/moon/color-2k.webp', 0x8a8780);

/* The Earth, for the launch and for the splashdown. */
function buildEarth(kit) {
  const { THREE, addGlow, place, pose } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const earth = earthGlobe(kit, 1);
  const toSun = new THREE.Vector3(1, 0, 0);
  // Apollo positions are measured in equatorial radii. Keep the air,
  // clouds and surface on that same ellipsoid, without modern city lights.
  const radius = 1 / EARTH_SHAPE.equatorialScale;
  const sunDir = { value: toSun };
  earth.geometry.scale(1, EARTH_SHAPE.polarScale * radius, 1);
  earth.add(createEarthAtmosphere(radius, sunDir));
  group.add(earth);
  let skyLoaded = false;
  function load() {
    if (!skyLoaded) {
      skyLoaded = true;
      const textures = loadEarthTextureSet(kit.renderer, undefined, ['specular', 'clouds'], {
        compact,
        onLoad: (_key, map) => { kit.warmTexture(map); kit.invalidate(); },
      });
      earth.material = createEarthSurface(textures, sunDir);
      earth.material.color.set(0x2a4a7a);
      earth.add(createEarthClouds(radius, textures.clouds, sunDir));
    }
    earth.userData.load();
  }
  const rise = flight.out.filter((row) => row[0] <= DAYS.tli + 0.06);
  const fallRows = flight.back.filter((row) => row[0] >= DAYS.entry - 0.06);
  const up = kit.trail(group, kit.track(rise, EARTH_RADIUS_KM), { width: 2.8, ahead: 0.2 });
  const down = kit.trail(group, kit.track(fallRows, EARTH_RADIUS_KM), { width: 2.8, ahead: 0.2 });
  [...up.lines, ...down.lines].forEach(occludable);
  const craft = addGlow(group, 0xffe7b0, 0.03, 4);
  craft.material.depthTest = true;
  const spot = (color) => { const dot = addGlow(group, color, 0.013, 3); dot.material.depthTest = true; return dot; };
  const pad = spot(0x6ab0ff), sea = spot(0x6ab0ff), airTop = spot(0x6ab0ff);
  kit.E(sampleRows(flight.back, DAYS.entry).slice(1, 4), airTop.position).multiplyScalar(1 / EARTH_RADIUS_KM);
  const pole = kit.E(data.earth.pole).normalize();
  const { sites } = data;
  const padThen = kit.E(flight.onEarth(0.02, sites.pad.lat, sites.pad.lon)).normalize();
  const seaThen = kit.E(flight.onEarth(DAYS.splashdown, sites.splashdown.lat, sites.splashdown.lon)).normalize();

  function show(day, rising) {
    const axes = flight.earthAxes(day);
    turnGlobe(kit, earth, axes);
    kit.E(flight.sunDirection(day), toSun).normalize();
    kit.aimSun(toSun);
    kit.E(flight.onEarth(day, sites.pad.lat, sites.pad.lon), pad.position);
    kit.E(flight.onEarth(day, sites.splashdown.lat, sites.splashdown.lon), sea.position);
    for (const line of up.lines) line.visible = rising;
    for (const line of down.lines) line.visible = !rising;
    pad.visible = rising; sea.visible = airTop.visible = !rising;
    craft.position.copy((rising ? up : down).update(day));
    return craft.position;
  }
  const near = new THREE.Vector3(), wide = new THREE.Vector3(), aim = new THREE.Vector3();
  const heightKm = (here) => Math.max(0, here.length() * EARTH_RADIUS_KM - 6371);
  return {
    group,
    load,
    chapters: {
      launch: {
        phoneBack: 1.25,
        play(p) {
          const day = chapterDay.launch(p), here = show(day, true);
          // From close beside the climb, out to a place that sees the whole
          // orbit.
          near.copy(here).normalize().addScaledVector(pole, 0.3).addScaledVector(toSun, 0.25).normalize().multiplyScalar(1.5);
          wide.copy(padThen).addScaledVector(toSun, 0.7).addScaledVector(pole, 0.55).normalize().multiplyScalar(4.3);
          const back = smooth(0.2, 0.5, p);
          pose.position.copy(near).lerp(wide, back);
          pose.target.copy(here).multiplyScalar(lerp(1, 0.2, back));
          if (p > 0.7) kit.fit([ORIGIN, here]);
          const row = sampleRows(flight.out, day);
          const climbing = day < DAYS.insertion, burning = day >= DAYS.ignition && day <= DAYS.tli;
          if (climbing || burning) kit.setClock(when(day), climbing ? 'Climbing to orbit' : 'Engine firing · for the Moon', '');
          else kit.setClock(when(day), '<b>' + whole(heightKm(here)) + '</b> km up', '<b>' + row[4].toFixed(1) + '</b> km/s');
          clockNote(climbing || burning ? DRAWN : REBUILT);
          place('e-craft', 'Apollo 11', here, { ...CRAFT_TAG, rank: 5 });
          place('e-pad', 'Kennedy Space Center', pad.position, { cls: 'is-home', dx: 10, dy: 10, rank: 2 });
        },
      },
      splashdown: {
        phoneBack: 1.25,
        play(p) {
          const day = chapterDay.splashdown(p), here = show(day, false);
          const falling = day > DAYS.entry;
          const close = smooth(0.15, 0.9, p);
          wide.copy(seaThen).addScaledVector(toSun, 0.3).addScaledVector(pole, 0.2).normalize();
          near.copy(here).normalize().lerp(wide, 0.6).normalize();
          pose.position.copy(near).multiplyScalar(lerp(here.length() * 1.4 + 3, 1.75, close));
          pose.target.copy(here).multiplyScalar(lerp(0.4, 0.95, close));
          kit.fit(p < 0.5 ? [ORIGIN, here] : [here, sea.position, airTop.position]);
          const row = sampleRows(flight.back, day);
          if (falling) kit.setClock(when(day, true), day >= DAYS.splashdown - 1e-6 ? 'In the Pacific Ocean' : 'Through the air', '');
          else kit.setClock(when(day), '<b>' + whole(heightKm(here)) + '</b> km up', '<b>' + row[4].toFixed(1) + '</b> km/s');
          clockNote(!falling ? REBUILT : day >= DAYS.splashdown - 1e-6 ? '' : DRAWN);
          place('e-craft', falling ? 'Columbia' : 'Apollo 11', here, { ...CRAFT_TAG, rank: 5 });
          place('e-sea', 'Splashdown', sea.position, { cls: 'is-home', dx: 10, dy: 10, rank: 3 });
          if (p > 0.45) place('e-air', 'Top of the air · 122 km up', airTop.position, { cls: 'is-event', dx: 12, dy: -16, rank: 2, alpha: smooth(0.45, 0.55, p) });
        },
      },
    },
  };
}

/* The Earth and the Moon to scale, turning with the Moon, and the whole
   path out and back. */
function buildEarthMoon(kit) {
  const { THREE, addGlow, place, orbit, fit } = kit;
  const UNIT = 10000;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const earth = earthGlobe(kit, EARTH_RADIUS_KM / UNIT), moon = moonGlobe(kit, MOON_RADIUS_KM / UNIT);
  group.add(earth, moon);
  // Both globes are specks at this scale; a dot of light marks each.
  addGlow(group, 0x6ab0ff, 0.014, 1.6);
  const moonDot = addGlow(group, 0xd8d4c8, 0.01, 1.4);
  const turned = (rows) => rows.map((row) => [row[0], ...flight.inFrame(flight.turning(row[0]), row.slice(1, 4))]);
  const outward = kit.trail(group, kit.track(turned(flight.out.filter((row) => row[0] >= DAYS.tli - 0.004)), UNIT), { width: 2.6, ahead: 0.2 });
  const homeward = kit.trail(group, kit.track(turned(flight.back.filter((row) => row[0] <= DAYS.entry)), UNIT), { color: BLUE, width: 2.6, ahead: 0.2 });
  const craft = addGlow(group, 0xffe7b0, 0.03, 4);
  const toSun = new THREE.Vector3(), focus = new THREE.Vector3();

  function show(day, returning) {
    const frame = flight.turning(day), within = (axes) => axes.map((axis) => flight.inFrame(frame, axis));
    turnGlobe(kit, earth, within(flight.earthAxes(day)));
    turnGlobe(kit, moon, within(flight.moonAxes(day)));
    const away = Math.hypot(...flight.moonAt(day)) / UNIT;
    moon.position.set(away, 0, 0);
    moonDot.position.copy(moon.position);
    kit.aimSun(kit.E(flight.inFrame(frame, flight.sunDirection(day)), toSun).normalize());
    outward.update(returning ? Infinity : day);
    for (const line of homeward.lines) line.visible = returning;
    craft.position.copy(returning ? homeward.update(day) : outward.here);
    if (returning) for (const line of [outward.done, outward.lead]) line.material.opacity = 0.35;
    else for (const line of [outward.done, outward.lead]) line.material.opacity = 1;
    return craft.position;
  }
  const flying = (id, returning) => ({
    phoneBack: 1.15,
    play(p) {
      const day = chapterDay[id](p), here = show(day, returning);
      orbit(focus.copy(moon.position).multiplyScalar(0.5), (returning ? 0.25 : -0.25) + p * (returning ? -0.3 : 0.3), 1.05, 60);
      fit([ORIGIN, moon.position, here]);
      const now = flight.at(day), fromEarth = Math.hypot(...now.fromEarth);
      kit.setClock(when(day), '<b>' + whole(Math.round(fromEarth / 100) * 100) + '</b> km from Earth', '<b>' + now.kmPerSec.toFixed(2) + '</b> km/s');
      clockNote(REBUILT);
      place('em-earth', 'Earth', ORIGIN, { cls: 'is-home', dx: 14, dy: 12, rank: 2 });
      place('em-moon', 'Moon', moon.position, { dx: 12, dy: 10, rank: 3 });
      place('em-craft', 'Apollo 11', here, { ...CRAFT_TAG, rank: 5 });
      if (!returning) drawSpeed(day);
    },
  });
  return {
    group,
    load() { earth.userData.load(); moon.userData.load(); },
    chapters: { coast: flying('coast', false), return: flying('return', true) },
  };
}

// The LROC colour and LOLA slope crops share the same geographic bounds.
// Leave the global map in place beyond the crop and while either one loads.
function orbitalDetail(kit, material) {
  const loadSlopes = deferredMap(kit, ASSETS + 'slopes.webp', (slopes) => {
    const { west, east, south, north } = TERRAIN.orbital;
    slopes.repeat.set(360 / (east - west), 180 / (north - south));
    slopes.offset.set(-(180 + west) / (east - west), -(90 + south) / (north - south));
    material.normalMap = slopes;
    material.needsUpdate = true;
  });
  const loadColor = deferredMap(kit, ASSETS + 'mare.webp', (color) => {
    color.colorSpace = kit.THREE.SRGBColorSpace;
    material.onBeforeCompile = shader => {
      if (!material.normalMap || !material.map) return;
      shader.uniforms.mare = { value: color };
      shader.fragmentShader = 'uniform sampler2D mare;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec2 edge = min(vNormalMapUv, 1.0 - vNormalMapUv);
        float blend = smoothstep(0.0, 0.08, min(edge.x, edge.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(mare, vNormalMapUv).rgb, blend);
      `);
    };
    material.needsUpdate = true;
  });
  return () => { loadSlopes(); loadColor(); };
}

/* The Moon, with the two craft in orbit round it. */
function buildMoon(kit) {
  const { THREE, addGlow, place, pose } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const moon = moonGlobe(kit, 1);
  const loadDetail = orbitalDetail(kit, moon.material);
  group.add(moon);
  const columbiaTrack = kit.track(flight.columbia, MOON_RADIUS_KM), eagleTrack = kit.track(flight.eagle, MOON_RADIUS_KM);
  const stretch = (track, from, to, options) => {
    const trail = kit.trail(group, track, { from: track.indexAt(from), to: Math.min(track.count - 1, track.indexAt(to) + 1), ...options });
    trail.lines.forEach(occludable);
    return trail;
  };
  // Each chapter draws its own stretch of each orbit, so thirty turns do not
  // pile up into one ring.
  const paths = {
    arrival: { columbia: stretch(columbiaTrack, 0, DAYS.loiEnd + 0.1, { width: 2.6, ahead: 0.22 }) },
    landing: {
      columbia: stretch(columbiaTrack, DAYS.undocking - 0.085, DAYS.landing, { color: BLUE, width: 1.6, ahead: 0 }),
      eagle: stretch(eagleTrack, 0, DAYS.landing, { width: 2.6, ahead: 0.22 }),
    },
    alone: { columbia: stretch(columbiaTrack, DAYS.landing - 0.085, DAYS.lunarLiftoff, { color: BLUE, width: 2, ahead: 0.16 }) },
    home: {
      columbia: stretch(columbiaTrack, DAYS.lunarLiftoff - 0.085, Infinity, { color: BLUE, width: 2, ahead: 0.16 }),
      eagle: stretch(eagleTrack, DAYS.lunarLiftoff, Infinity, { width: 2.6, ahead: 0.22 }),
    },
  };
  const dot = (color, size) => { const glow = addGlow(group, color, size, 4); glow.material.depthTest = true; return glow; };
  const columbia = dot(0xbfd8ff, 0.022), eagle = dot(0xffe7b0, 0.028), site = dot(0x6ab0ff, 0.012);
  const home = addGlow(group, 0x6ab0ff, 0.016, 2);
  const toSun = new THREE.Vector3(), siteUp = new THREE.Vector3(), pole = new THREE.Vector3(), view = new THREE.Vector3(), far = new THREE.Vector3();
  const SITE_R = data.siteRadiusKm / MOON_RADIUS_KM;

  // Put the Moon, the Sun, Earth and both craft where they were, and say
  // what the clock should.
  function show(id, day) {
    const axes = flight.moonAxes(day);
    turnGlobe(kit, moon, axes);
    kit.E(axes[2], pole);
    kit.aimSun(kit.E(flight.sunFromMoon(day), toSun).normalize());
    kit.E(flight.surface(axes, data.sites.landing.lat, data.sites.landing.lon), siteUp).normalize();
    site.position.copy(siteUp).multiplyScalar(SITE_R);
    kit.E(flight.moonAt(day), far).multiplyScalar(-1 / MOON_RADIUS_KM);
    home.position.copy(far);
    far.normalize().negate();
    for (const [chapter, pair] of Object.entries(paths)) for (const trail of Object.values(pair)) for (const line of trail.lines) line.visible = chapter === id;
    const mine = paths[id];
    columbia.position.copy(mine.columbia.update(day));
    eagle.visible = Boolean(mine.eagle);
    if (mine.eagle) eagle.position.copy(mine.eagle.update(day));
  }
  const kmUp = (rows, day) => { const row = sampleRows(rows, day); return { km: Math.hypot(row[1], row[2], row[3]) - data.siteRadiusKm, row }; };
  const contact = (rows, day) => (flight.hidden(sampleRows(rows, day).slice(1, 4), day) ? 'Behind the Moon · no radio contact' : null);

  return {
    group,
    load() { moon.userData.load(); loadDetail(); },
    chapters: {
      arrival: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.arrival(p);
          show('arrival', day);
          const here = columbia.position;
          // From over the far side, where the burn happened.
          view.copy(far).multiplyScalar(0.75).addScaledVector(pole, 0.75).addScaledVector(toSun, 0.3).normalize();
          pose.position.copy(view).multiplyScalar(lerp(8.5, 5.2, smooth(0, 0.7, p)));
          pose.target.copy(here).multiplyScalar(0.3);
          kit.fit([ORIGIN, here]);
          const { km, row } = kmUp(flight.columbia, day);
          const burning = day >= DAYS.loi && day <= DAYS.loiEnd;
          if (burning) kit.setClock(when(day), 'Engine firing · behind the Moon', '');
          else kit.setClock(when(day), '<b>' + whole(km) + '</b> km above the Moon', contact(flight.columbia, day) ?? '<b>' + row[4].toFixed(2) + '</b> km/s');
          clockNote(burning ? DRAWN : REBUILT);
          place('m-columbia', 'Apollo 11', here, { ...CRAFT_TAG, rank: 5 });
          place('m-earth', 'Earth', home.position, { cls: 'is-home', dx: 12, dy: 10, rank: 1 });
        },
      },
      landing: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.landing(p);
          show('landing', day);
          // Looking down on the landing site, closing in as Eagle does.
          view.copy(siteUp).addScaledVector(pole, 0.5).addScaledVector(toSun, 0.25).normalize();
          const close = smooth(0.5, 1, p);
          pose.position.copy(view).multiplyScalar(lerp(4.6, 1.42, close));
          pose.target.copy(site.position).multiplyScalar(lerp(0.15, 0.96, close));
          const { km, row } = kmUp(flight.eagle, day);
          const descending = day > DAYS.pdi;
          if (descending) kit.setClock(when(day, true), 'Landing engine firing', '');
          else kit.setClock(when(day), '<b>' + (km < 30 ? km.toFixed(1) : whole(km)) + '</b> km above the ground', contact(flight.eagle, day) ?? '<b>' + row[4].toFixed(2) + '</b> km/s');
          clockNote(descending ? DRAWN : REBUILT);
          place('m-eagle', 'Eagle', eagle.position, { ...CRAFT_TAG, rank: 6 });
          place('m-columbia', 'Columbia', columbia.position, { cls: 'is-dim', dx: 10, dy: 8, rank: 4 });
          place('m-site', 'Sea of Tranquility', site.position, { cls: 'is-home', dx: 12, dy: 10, rank: 5 });
        },
      },
      alone: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.alone(p);
          show('alone', day);
          // A slow walk round the Moon, so the far side comes into view.
          view.copy(siteUp).applyAxisAngle(pole, lerp(-0.4, 2.2, p)).addScaledVector(pole, 0.45).normalize();
          pose.position.copy(view).multiplyScalar(4.4);
          pose.target.copy(ORIGIN);
          const { km } = kmUp(flight.columbia, day);
          kit.setClock(when(day), '<b>' + whole(km) + '</b> km above the Moon', contact(flight.columbia, day) ?? 'In touch with Earth');
          clockNote(REBUILT);
          place('m-columbia', 'Columbia', columbia.position, { ...CRAFT_TAG, rank: 6 });
          place('m-site', 'Eagle, on the Moon', site.position, { cls: 'is-home', dx: 12, dy: 10, rank: 5 });
          place('m-earth', 'Earth', home.position, { cls: 'is-home', dx: 12, dy: 10, rank: 1 });
        },
      },
      home: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.home(p);
          show('home', day);
          const docked = day >= DAYS.redocking, leaving = day > DAYS.teiEnd;
          eagle.visible = !docked;
          for (const line of paths.home.eagle.lines) line.visible = !leaving;
          view.copy(siteUp).addScaledVector(pole, 0.5).addScaledVector(toSun, 0.3).normalize();
          pose.position.copy(view).multiplyScalar(lerp(1.5, 5, smooth(0, 0.45, p)));
          pose.target.copy(site.position).multiplyScalar(lerp(0.96, 0, smooth(0, 0.45, p)));
          if (leaving) kit.fit([ORIGIN, columbia.position]);
          const { km, row } = kmUp(flight.columbia, day);
          const burning = day >= DAYS.tei && day <= DAYS.teiEnd;
          const lifting = day >= DAYS.lunarLiftoff && day <= DAYS.orbit;
          const drawn = burning || lifting;
          kit.setClock(when(day), burning ? 'Engine firing · for home' : docked ? '<b>' + whole(km) + '</b> km above the Moon' : lifting ? 'Lifting off' : day < DAYS.lunarLiftoff ? 'Eagle on the Moon' : 'Eagle catching Columbia',
            drawn ? '' : contact(flight.columbia, day) ?? 'Columbia · <b>' + row[4].toFixed(2) + '</b> km/s');
          clockNote(drawn ? DRAWN : REBUILT);
          if (!docked) place('m-eagle', 'Eagle', eagle.position, { ...CRAFT_TAG, rank: 6 });
          place('m-columbia', docked ? 'Columbia, all three aboard' : 'Columbia', columbia.position, docked ? { ...CRAFT_TAG, rank: 6 } : { cls: 'is-dim', dx: 10, dy: 8, rank: 4 });
          place('m-site', 'Tranquility Base', site.position, { cls: 'is-home', dx: 12, dy: 10, rank: 3 });
          if (leaving) place('m-earth', 'Earth', home.position, { cls: 'is-home', dx: 12, dy: 10, rank: 1 });
        },
      },
    },
  };
}

// Both views share the same two photographs, registered in metres from
// Eagle. The wide view remains usable if the close-up fails to load.
function groundPhotos(kit) {
  const uniforms = {
    wideMap: { value: null }, detailMap: { value: null },
    hasWide: { value: false }, hasDetail: { value: false },
    soilMap: { value: null }, hasSoil: { value: false }, showSoil: { value: true },
  };
  const photo = (name, texture, ready) => deferredMap(kit, ASSETS + name, (map) => {
    map.colorSpace = kit.THREE.SRGBColorSpace;
    texture.value = map;
    ready.value = true;
  });
  const wide = photo('tranquility.jpg', uniforms.wideMap, uniforms.hasWide);
  const detail = photo('approach.webp', uniforms.detailMap, uniforms.hasDetail);
  const soil = deferredMap(kit, ASSETS + 'soil.webp', (grain) => {
    grain.wrapS = grain.wrapT = kit.THREE.MirroredRepeatWrapping;
    uniforms.soilMap.value = grain;
    uniforms.hasSoil.value = true;
  });
  return { uniforms, load() { wide(); detail(); soil(); } };
}

function groundSheet(kit, grid, photos) {
  const { THREE } = kit;
  const spanX = grid.east - grid.west, spanZ = grid.north - grid.south;
  const geometry = new THREE.PlaneGeometry(spanX * (1 - 1 / grid.width), spanZ * (1 - 1 / grid.height), grid.width - 1, grid.height - 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((grid.east + grid.west) / 2, 0, -(grid.north + grid.south) / 2);
  const position = geometry.attributes.position;
  const bounds = ({ west, east, south, north }) => new THREE.Vector4(west, south, east - west, north - south);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...photos.uniforms,
      wide: { value: bounds(TERRAIN.wide) },
      detail: { value: bounds(TERRAIN.detail) },
    },
    transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    vertexShader: `
      uniform vec4 wide, detail;
      varying vec2 vUv, wideUv, detailUv;
      void main() {
        vec2 ground = vec2(position.x, -position.z);
        wideUv = (ground - wide.xy) / wide.zw;
        detailUv = (ground - detail.xy) / detail.zw;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D wideMap, detailMap, soilMap;
      uniform bool hasWide, hasDetail, hasSoil, showSoil;
      uniform vec4 detail;
      varying vec2 vUv, wideUv, detailUv;
      float feather(vec2 coord) {
        vec2 inset = min(coord, 1.0 - coord);
        return smoothstep(0.0, 0.08, min(inset.x, inset.y));
      }
      void main() {
        float grey = hasWide ? texture2D(wideMap, wideUv).r : 0.25;
        if (hasDetail) grey = mix(grey, texture2D(detailMap, detailUv).r, feather(detailUv));
        // Below the orbiter's resolution, break up enlarged texels with
        // the fine grain of AS11-40-5876. Keep it fixed to the ground.
        vec2 metres = detailUv * detail.zw;
        float close = 1.0 - smoothstep(0.16, 0.55, min(length(dFdx(metres)), length(dFdy(metres))));
        if (showSoil && hasSoil && hasDetail) {
          float coarse = texture2D(soilMap, metres / 16.0).r;
          float fine = texture2D(soilMap, mat2(0.8, 0.6, -0.6, 0.8) * metres / 6.0).r;
          grey = mix(grey, 0.27, 0.09 * close);
          grey *= max(0.0, 1.0 + close * (coarse + fine - 1.0) * 1.15);
        }
        vec3 shade = vec3(1.0, 0.98, 0.95) * grey * 0.55;
        gl_FragColor = vec4(shade, feather(vUv));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return {
    mesh,
    setHeights(heights) {
      for (let i = 0; i < position.count; i++) position.setY(i, heights[i] / 100);
      position.needsUpdate = true;
      geometry.computeBoundingSphere();
    },
  };
}

/* Two kilometres of Tranquility, and Eagle's last minute and a quarter. */
function buildTranquility(kit, photos) {
  const { THREE, addGlow, place, orbit } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const sheet = groundSheet(kit, TERRAIN.wide, photos);
  group.add(sheet.mesh);
  const flown = kit.trail(group, kit.track(flight.finalApproach()), { width: 2.8, ahead: 0.3 });
  flown.lines.forEach(occludable);
  const eagle = addGlow(group, 0xffe7b0, 0.03, 4);
  const site = addGlow(group, 0x6ab0ff, 0.012, 3), boulders = addGlow(group, 0x6ab0ff, 0.01, 2);
  const at = (heights, east, north, lift, out) => out.set(east, (heights ? groundAt(heights, TERRAIN.wide, east, north) : 0) + lift, -north);
  at(null, 0, 0, 4, site.position);
  at(null, PLACES.boulders.east, PLACES.boulders.north, 30, boulders.position);
  const focus = new THREE.Vector3();
  return {
    group,
    setHeights(heights) {
      sheet.setHeights(heights);
      at(heights, 0, 0, 4, site.position);
      at(heights, PLACES.boulders.east, PLACES.boulders.north, 30, boulders.position);
    },
    chapters: {
      touchdown: {
        phoneBack: 1.3,
        play(p) {
          const day = chapterDay.touchdown(p);
          eagle.position.copy(flown.update(day));
          const down = day >= DAYS.landing - 1e-7;
          site.visible = !down;
          // From the south-west, low, looking back along the way Eagle came.
          focus.copy(eagle.position).multiplyScalar(0.45);
          orbit(focus, lerp(-0.75, -0.35, p) + (kit.reduced ? 0 : Math.sin(kit.time * 0.07) * 0.03), lerp(0.3, 0.42, p), lerp(2300, 760, smooth(0, 0.85, p)));
          const left = Math.max(0, (DAYS.landing - day) * 86400);
          kit.setClock(when(day, true), down ? 'On the Moon' : '<b>' + Math.ceil(left) + '</b> seconds to touchdown', down ? 'Fuel left for 45 seconds' : 'Ground real · path drawn');
          clockNote('');
          place('t-eagle', down ? 'Eagle · Tranquility Base' : 'Eagle', eagle.position, { ...CRAFT_TAG, rank: 6 });
          if (!down) place('t-site', 'Tranquility Base', site.position, { cls: 'is-home', dx: 12, dy: 12, rank: 4 });
          place('t-boulders', PLACES.boulders.name, boulders.position, { cls: 'is-dim', dx: 12, dy: -14, rank: 3 });
        },
      },
    },
  };
}

/* The 384 metres round the lander, with the lander on it. */
function buildBase(kit, photos) {
  const { THREE, addGlow, place, orbit } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const sheet = groundSheet(kit, TERRAIN.near, photos);
  group.add(sheet.mesh);
  // The orbiter saw just the descent stage. Cast the complete lander's
  // silhouette onto the same measured ground for the moonwalk.
  const shadow = new THREE.Mesh(sheet.mesh.geometry, new THREE.ShadowMaterial({ opacity: 0.96, depthWrite: false }));
  shadow.renderOrder = 2;
  shadow.receiveShadow = true;
  group.add(shadow);
  const sunlight = kit.sunLight.shadow;
  Object.assign(sunlight.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 180, far: 250 });
  sunlight.camera.updateProjectionMatrix();
  sunlight.normalBias = 0.025;
  sunlight.autoUpdate = false;
  // Eagle came to rest facing west, turned 13° toward the south. The model's
  // ladder is on its +Z side.
  const lander = new THREE.Group();
  lander.rotation.y = (-90 + 13) * Math.PI / 180;
  group.add(lander);
  let cabin = [];
  const RING = 96, ringPoints = Array.from({ length: RING + 1 }, (_, i) => {
    const a = (i / RING) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * FARTHEST_WALK_M, 0.6, Math.sin(a) * FARTHEST_WALK_M);
  });
  const ring = kit.fatLine(ringPoints.flatMap((point) => point.toArray()), GOLD, 2.2, 0.95);
  // Drawn after the ground, which is see-through at its edges.
  ring.renderOrder = 4;
  group.add(ring);
  const marks = Object.fromEntries(['walkedTo', 'instruments'].map((id) => {
    const dot = addGlow(group, 0x6ab0ff, 0.01, 2);
    dot.position.set(PLACES[id].east, 3, -PLACES[id].north);
    return [id, dot];
  }));
  const top = new THREE.Vector3(0, 6.5, 0), focus = new THREE.Vector3(0, 2.4, 0), ringLabel = new THREE.Vector3(-FARTHEST_WALK_M * 0.7, 2, FARTHEST_WALK_M * 0.714);
  // The Sun as it stands in the orbiter's picture: due west, 27° up (JPL
  // Horizons, from the landing site at 18:56 UTC on 22 January 2011).
  const PICTURE_LIGHT = { sun: [-190, 98, 0], target: [0, 0, 0], sunIntensity: 4.2, fill: 0.45, sky: 0.2 };
  const showCabin = (shown) => { for (const part of cabin) part.visible = shown; };
  return {
    group,
    setHeights(heights) {
      sheet.setHeights(heights);
      const ground = (east, north) => groundAt(heights, TERRAIN.near, east, north);
      ring.geometry.setPositions(ringPoints.flatMap((point) => [point.x, ground(point.x, -point.z) + 0.6, point.z]));
      for (const [id, dot] of Object.entries(marks)) dot.position.y = ground(PLACES[id].east, PLACES[id].north) + 3;
    },
    // The lander alone: the `Eagle` half of the docked model.
    stand(model) {
      const eagle = model.getObjectByName('Eagle').clone(true);
      lander.add(eagle);
      cabin = [];
      eagle.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = node.receiveShadow = true;
        if (!LEFT_BEHIND.includes(node.name)) cabin.push(node);
      });
      sunlight.needsUpdate = true;
      kit.warmObject(group, { shadow: true, delay: 600 });
    },
    chapters: {
      surface: {
        phoneBack: 1.25,
        play(p) {
          kit.light(PICTURE_LIGHT);
          shadow.visible = true;
          showCabin(true);
          ring.visible = true;
          const day = chapterDay.surface(p);
          const wide = smooth(0.4, 0.95, p);
          orbit(focus, lerp(1.1, 2.0, p) + (kit.reduced ? 0 : Math.sin(kit.time * 0.06) * 0.03), lerp(0.3, 0.62, wide), lerp(62, 240, wide));
          const out = day < DAYS.firstStep ? 'Getting ready to go outside' : day < DAYS.secondOut ? 'One astronaut on the Moon' : day < DAYS.hatchClosed - 1e-6 ? 'Two astronauts on the Moon' : 'Back inside, hatch closed';
          kit.setClock(when(day, true), out, 'Ground photographed in 2011');
          clockNote('');
          place('b-eagle', 'Eagle', top, { ...CRAFT_TAG, rank: 6, alpha: smooth(0.3, 0.5, p) });
          place('b-ring', '60 metres from Eagle', ringLabel, { cls: 'is-event', dx: 8, dy: 8, rank: 3, alpha: smooth(0.5, 0.7, p) });
          place('b-crater', PLACES.walkedTo.name, marks.walkedTo.position, { cls: 'is-dim', dx: 10, dy: -14, rank: 4, alpha: smooth(0.6, 0.8, p) });
          place('b-kit', kit.wide ? PLACES.instruments.name : 'Instruments', marks.instruments.position, { cls: 'is-dim', dx: 10, dy: 8, rank: 2, alpha: smooth(0.7, 0.9, p) });
          marks.walkedTo.visible = marks.instruments.visible = p > 0.55;
        },
      },
      today: {
        phoneBack: 1.25,
        play(p) {
          kit.light(PICTURE_LIGHT);
          shadow.visible = false;
          showCabin(false);
          ring.visible = false;
          marks.walkedTo.visible = false; marks.instruments.visible = true;
          const now = flight.live(Date.now());
          orbit(focus, 0.1 + p * 0.3 + (kit.reduced ? 0 : Math.sin(kit.time * 0.05) * 0.04), lerp(1.3, 1.05, p), lerp(300, 210, p));
          kit.setClock(formatDate(Date.now()), 'About <b>' + liveKm(now.moonKm) + '</b> km from Earth', 'Photographed from orbit, 22 Jan 2011');
          clockNote('');
          // A phone has no room for the long names.
          place('b-eagle', kit.wide ? 'Eagle’s base · still standing' : 'Eagle’s base', top, { ...CRAFT_TAG, rank: 6 });
          place('b-kit', kit.wide ? PLACES.instruments.name : 'Instruments', marks.instruments.position, { cls: 'is-event', dx: 10, dy: 8, rank: 2 });
        },
      },
    },
  };
}

// What the spacecraft's metal and foil reflect: black sky with one bright
// quarter, as in space. Nothing here is a mirror; it only keeps metal from
// drawing black.
function spaceSky(kit) {
  const sky = kit.canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#0b0e16'; g.fillRect(0, 0, w, h);
    const sun = g.createRadialGradient(w * 0.3, h * 0.3, 0, w * 0.3, h * 0.3, w * 0.32);
    sun.addColorStop(0, 'rgba(255,248,232,0.95)'); sun.addColorStop(0.4, 'rgba(210,214,230,0.35)'); sun.addColorStop(1, 'rgba(120,130,160,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    const below = g.createLinearGradient(0, h * 0.6, 0, h);
    below.addColorStop(0, 'rgba(60,70,100,0)'); below.addColorStop(1, 'rgba(70,84,120,0.5)');
    g.fillStyle = below; g.fillRect(0, 0, w, h);
  });
  sky.mapping = kit.THREE.EquirectangularReflectionMapping;
  const pmrem = new kit.THREE.PMREMGenerator(kit.renderer);
  const reflected = pmrem.fromEquirectangular(sky).texture;
  pmrem.dispose();
  sky.dispose();
  return (model) => model.traverse((node) => {
    if (!node.isMesh) return;
    const { metalness, roughness } = node.material;
    Object.assign(node.material, { envMap: reflected, envMapIntensity: 0.7, metalness: Math.min(metalness, 0.45), roughness: Math.max(roughness, 0.58) });
  });
}

const STUDIO = { sun: [-14, 22, 16], target: [0, 0, 0], sunIntensity: 3.0, fill: 0.85, sky: 0.9 };

function buildCraft(kit, base) {
  const craft = new kit.THREE.Group();
  // The model stands on the lander's feet; lay it along the screen, lander
  // on the left, as on the poster.
  craft.rotation.z = -Math.PI / 2;
  kit.scene.add(craft);
  const dress = spaceSky(kit);
  kit.loadModel(ASSETS + 'apollo.glb', (gltf) => {
    dress(gltf.scene);
    craft.add(gltf.scene);
    kit.addHotspots(gltf.scene, picker);
    base.stand(gltf.scene);
  });
  return craft;
}

function craftChapters(kit) {
  const { anchors, orbit, drag } = kit;
  const V = kit.THREE.Vector3;
  // The docked pair is 15.5 m from the lander's feet to the engine bell.
  const CENTRE = new V(7.4, 0, 0), FEET = new V(-0.3, 0, 0), BELL = new V(15.8, 0, 0), at = new V();
  // Opens on the side the poster shows: the lander's ladder toward the
  // reader.
  const FRONT = -0.35;
  return {
    hero: { phoneBack: 1.15, play(p) { orbit(CENTRE, FRONT + (kit.reduced ? 0 : kit.time * 0.05) + drag.yaw, 0.2 + drag.pitch, lerp(30, 27, p)); kit.fit([at.set(kit.wide ? -3 : -0.3, 0, 0), BELL]); } },
    craft: {
      phoneBack: 1.15,
      play(p) {
        const anchor = anchors.get(picker.selected);
        if (anchor) {
          anchor.getWorldPosition(at);
          orbit(at, FRONT + 0.25 + drag.yaw, 0.22 + drag.pitch, 14);
        } else {
          orbit(CENTRE, FRONT + p * 2.6 + drag.yaw, 0.2 + drag.pitch, 30);
          kit.fit([FEET, BELL]);
        }
        kit.showHotspots();
      },
    },
    future: { phoneBack: 1.15, play(p) { orbit(CENTRE, 2.6 + (kit.reduced ? 0 : kit.time * 0.03) + drag.yaw, 0.12, 34 * Math.pow(9, smooth(0.1, 1, p))); } },
  };
}

function startScene(kit) {
  const earth = buildEarth(kit);
  const earthMoon = buildEarthMoon(kit);
  const moon = buildMoon(kit);
  const photos = groundPhotos(kit);
  const tranquility = buildTranquility(kit, photos);
  const base = buildBase(kit, photos);
  const craft = buildCraft(kit, base);
  // The heights of the ground, fetched once, when the Moon comes near.
  let asked = false;
  const ground = {
    load() {
      photos.load();
      if (asked) return;
      asked = true;
      fetch(ASSETS + 'terrain.bin').then((reply) => (reply.ok ? reply.arrayBuffer() : Promise.reject(new Error(String(reply.status)))))
        .then((buffer) => { const grids = terrainGrids(buffer); tranquility.setHeights(grids.wide); base.setHeights(grids.near); kit.invalidate(); })
        .catch((error) => { console.warn('Terrain unavailable', error); asked = false; });
    },
  };
  // Fetch each world a chapter early so it is there when the cut lands.
  const AHEAD = {
    hero: [earth], craft: [earth], launch: [earth, earthMoon], coast: [earthMoon, moon], arrival: [moon, ground], landing: [moon, ground],
    touchdown: [ground, moon], surface: [ground, moon], alone: [moon], home: [moon, earthMoon], return: [earthMoon, earth], splashdown: [earth, ground], today: [ground],
  };

  kit.run({
    sets: {
      craft: [craft], earth: [earth.group], earthmoon: [earthMoon.group], moon: [moon.group], tranquility: [tranquility.group], base: [base.group],
    },
    chapters: {
      ...craftChapters(kit), ...earth.chapters, ...earthMoon.chapters, ...moon.chapters, ...tranquility.chapters, ...base.chapters,
    },
    studio: STUDIO,
    onChapter(chapter) {
      photos.uniforms.showSoil.value = chapter.id !== 'today';
      kit.sunLight.castShadow = chapter.id === 'surface';
      if (kit.sunLight.castShadow) kit.sunLight.shadow.needsUpdate = true;
      // Labels and the clock get a dark backing over the bright ground.
      document.body.classList.toggle('on-ground', chapter.stage === 'tranquility' || chapter.stage === 'base');
      for (const world of AHEAD[chapter.id] ?? []) world.load();
    },
  });
}

const kit = createMissionKit({ shadowMap: true });
if (kit) startScene(kit);
