/* Voyager 2 — a scroll-driven story on three kinds of 3D set:
     craft    the spacecraft itself, in metres
     system   the Sun, planets, Voyager 2's real path and its twin's, in
              astronomical units
     flyby    Jupiter, Saturn, Uranus or Neptune with its moons, its rings
              and the real path past them, in planet radii: four sets
   Scroll position picks the chapter and its progress (mission-story.js);
   each chapter turns progress into a mission date and a camera pose. Every
   position Voyager 2, its twin or a moon takes comes from trajectory.json
   (JPL Horizons). */
import { SPACE } from '/common.bundle.js?v=20261201-2';
import { AU_KM, PLANETS, clockTime, formatDate, formatLightTime, lerp, smooth } from '/mission-orbits.js?v=20261121-2';
import { createMissionKit } from '/mission-scene.js?v=20261201-2';
import { mountMissionSound } from '/mission-audio.js?v=20261201-2';
import { createChart, createPartPicker } from '/mission-story.js?v=20261201-2';
import { buildHeliosphere } from '/mission-heliosphere.js?v=20261201-2';
import { GIANTS, GIANT_NAMES, PARTS, RECORDINGS, createFlight } from '/missions/voyager-2-mission.js?v=20261201-2';

const ASSETS = '/assets/missions/voyager-2/';
// The twins are the same hardware, so one model serves both pages.
const MODEL = '/assets/missions/voyager-1/voyager.glb';
const $ = (id) => document.getElementById(id);
const km = (value) => Math.round(value).toLocaleString('en-US');

SPACE.buildNav('missions');

const data = await (await fetch(ASSETS + 'trajectory.json')).json();
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;

/* ──── Live figures: these run with or without the 3D scene ──── */
function tickLive() {
  const now = flight.live(Date.now());
  SPACE.setText($('hero-earth-km'), km(now.earthKm));
  SPACE.setText($('hero-light'), formatLightTime(now.lightSeconds));
  SPACE.setText($('now-earth-km'), km(now.earthKm));
  SPACE.setText($('now-sun-km'), km(now.sunKm));
  SPACE.setText($('now-light'), formatLightTime(now.lightSeconds));
  SPACE.setText($('now-speed'), now.kmPerSec.toFixed(1));
  SPACE.setText($('now-south-au'), (now.southKm / AU_KM).toFixed(1));
  SPACE.setText($('now-twin-km'), (now.twinKm / 1e9).toFixed(1));
}
tickLive();
setInterval(tickLive, 1000);

const picker = createPartPicker(PARTS);

mountMissionSound({ recordings: RECORDINGS, assets: ASSETS });

const drawTourChart = createChart($('chart-tour'), data.speed, {
  events: GIANT_NAMES.map((name) => ({ day: DAYS[name], label: GIANTS[name].name[0] })),
});
drawTourChart(data.speed[0][0]);

/* ──── 3D scene ──── */
const CRAFT_TAG = { cls: 'is-craft', dx: 10, dy: -18 };
// Lets a globe hide what passes behind it.
function occludable(object) {
  object.material.depthTest = true;
  object.renderOrder = 3;
  return object;
}

function buildCraft(kit) {
  const craft = new kit.THREE.Group();
  // The model's dish points along +Z; stand it up so the dish faces the
  // light.
  craft.rotation.x = -Math.PI / 2;
  kit.scene.add(craft);
  kit.loadModel(MODEL, (gltf) => {
    craft.add(gltf.scene);
    kit.addHotspots(gltf.scene, picker);
  });
  return craft;
}

function buildSystem(kit) {
  const { THREE, addGlow, place } = kit;
  const ORIGIN = new THREE.Vector3();
  const group = new THREE.Group();
  kit.scene.add(group);
  const planets = kit.planets(group, PLANETS, Date.UTC(1983, 0, 1));
  const earth = planets.dots.get('earth');
  const sun = addGlow(group, 0xffc060, 0.075, 7);
  addGlow(group, 0xfff2cc, 0.03, 9);

  const track = kit.track(flight.rows);
  const flown = kit.trail(group, track, { width: 2.4, ahead: 0.16 });
  const voyager = flown.here;
  const voyagerDot = addGlow(group, 0xffe7b0, 0.03, 4);
  // Voyager 1, which left the planets the other way: north.
  const twinFlown = kit.trail(group, kit.track(data.twin), { color: 0x8fb4ff, width: 1.4, ahead: 0 });
  const twin = twinFlown.here;
  const twinDot = addGlow(group, 0x9fc4ff, 0.018, 3);
  const pulse = addGlow(group, 0x9fd0ff, 0.035, 5);
  const earthLine = kit.thinLine([ORIGIN, ORIGIN], 0x6ab0ff, 0.5);
  // How far below the plane of the planets the path has dropped.
  const drop = kit.thinLine([ORIGIN, ORIGIN, ORIGIN], 0xaebbd0, 0.3);
  const foot = new THREE.Vector3();
  group.add(earthLine, drop);
  const rings = [50, 100, 150].map((radius) => {
    const points = [];
    for (let i = 0; i < 160; i++) { const a = (i / 160) * Math.PI * 2; points.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)); }
    const loop = kit.thinLoop(points, 0xaebbd0, 0.14);
    group.add(loop);
    return { radius, loop, labelAt: new THREE.Vector3(-radius * 0.7, 0, radius * 0.714) };
  });
  const milestones = [
    { day: DAYS.shock, text: '2007 · Solar wind slows' },
    { day: DAYS.pause, text: '2018 · Interstellar space' },
  ].map((m) => {
    const dot = addGlow(group, 0x6ab0ff, 0.012, 3);
    track.at(m.day, dot.position);
    return { ...m, dot };
  });
  const showHeliosphere = buildHeliosphere(kit, group, milestones[0].dot.position, milestones[1].dot.position);
  const INNER = ['mercury', 'venus', 'earth', 'mars'];
  // The longitude, seen from the Sun, of where the path is on a mission day:
  // a camera at that azimuth sees the path run across the screen.
  const longitudeOn = (day) => { const row = flight.at(day); return Math.atan2(row[2], row[1]); };

  return {
    group, planets, voyager, twin, ORIGIN, longitudeOn,
    // Put everything where it was on mission day `day`.
    show(day) {
      flown.update(day);
      voyagerDot.position.copy(voyager);
      twinDot.position.copy(twinFlown.update(day));
      planets.moveTo(flight.msOf(day));
      drop.geometry.setFromPoints([voyager, foot.set(voyager.x, 0, voyager.z), ORIGIN]);
      drop.visible = voyager.length() > 31;
      const sunAu = voyager.length();
      kit.setClock(formatDate(flight.msOf(day)),
        '<b>' + sunAu.toFixed(sunAu < 20 ? 2 : 1) + '</b> AU from the Sun',
        '<b>' + flight.at(day)[4].toFixed(1) + '</b> km/s');
    },
    labelMilestones(shown) {
      milestones.forEach((m, rank) => { if (shown(m)) place('m' + m.day, m.text, m.dot.position, { cls: 'is-event', dx: 12, dy: 6, rank }); });
    },
    // The radio link, and most of a day of light-travel played in a few
    // seconds: out, then back.
    signal(cycle) {
      earthLine.geometry.setFromPoints([earth.position, voyager]);
      pulse.position.lerpVectors(earth.position, voyager, cycle < 1 ? cycle : 2 - cycle);
    },
    // What depends on how far out the camera is.
    dress(state) {
      const reach = kit.camera.position.length();
      const far = smooth(45, 130, reach);
      sun.userData.fraction = lerp(0.075, 0.045, far);
      earthLine.visible = pulse.visible = state.id === 'today';
      showHeliosphere(far);
      // The twin's path would only tangle with this one among the planets,
      // where the two flew the same road; it shows once they have parted.
      const parted = smooth(90, 160, reach);
      twinFlown.done.material.opacity = twinFlown.lead.material.opacity = twinDot.material.opacity = parted;
      twinFlown.done.visible = twinFlown.lead.visible = twinDot.visible = parted > 0.01;
      const outer = 0.34 * lerp(0.5, 1, 1 - smooth(60, 220, reach));
      for (const [name, loop] of planets.loops) {
        loop.material.opacity = INNER.includes(name) ? outer * (1 - smooth(18, 50, reach)) : outer;
        loop.visible = loop.material.opacity > 0.01;
      }
      for (const name of ['mercury', 'venus', 'mars']) planets.dots.get(name).visible = reach < 70;
      for (const ring of rings) {
        ring.loop.material.opacity = 0.16 * far;
        ring.loop.visible = far > 0.01;
        if (far > 0.5) place('ring' + ring.radius, ring.radius + ' AU', ring.labelAt, { cls: 'is-dim', dx: 4, dy: 4, alpha: far * 0.8 });
      }
      for (const m of milestones) m.dot.visible = far > 0.3;
    },
  };
}

// One of the four planets, its moons on their real orbits, its rings, and
// the path past them all. `view` is the camera's choreography: `swing` is
// how far round the planet from the point of closest approach it sits, at
// the start and the end of the chapter, in radians toward the side Voyager
// came in from; `lift` how far it rises out of the plane of the pass; `far`
// and `near` its distance in planet radii; `sunward` leans it toward the
// Sun, for a pass round the night side; `pole` adds the spin axis and names
// the end of it that faced the Sun.
function buildFlyby(kit, key, view) {
  const { THREE, addGlow, pose, place } = kit;
  const cfg = GIANTS[key], pass = data[key];
  const group = new THREE.Group();
  kit.scene.add(group);
  const planet = kit.globe(group, { key, color: cfg.color, pole: cfg.pole, periodDays: cfg.periodDays });
  const path = kit.track(pass.path, cfg.radiusKm);
  const flown = kit.trail(group, path, { width: 2.8, ahead: 0.22 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffe7b0, 0.03, 4);
  marker.material.depthTest = true;

  // Everything that lies in the planet's equator hangs from this.
  const equator = new THREE.Group();
  equator.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), planet.axis);
  group.add(equator);
  for (const radiusKm of cfg.rings) {
    const r = radiusKm / cfg.radiusKm, points = [];
    for (let i = 0; i < 144; i++) { const a = (i / 144) * Math.PI * 2; points.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    equator.add(kit.thinLoop(points, 0xd7e2f2, view.ringOpacity ?? 0.42));
  }

  const moons = Object.entries(cfg.moons).map(([id, moon], rank) => {
    const orbit = kit.track(pass.moons[id].rows, cfg.radiusKm);
    group.add(occludable(kit.fatLine(orbit.points, moon.color, 1, 0.32)));
    const dot = addGlow(group, moon.color, 0.016, 2.2);
    dot.material.depthTest = true;
    return { id, name: moon.name, orbit, dot, rank };
  });

  const toSun = kit.E(flight.at(pass.closestDay).slice(1, 4)).normalize().negate();
  const closest = path.at(pass.closestDay, new THREE.Vector3()).normalize();
  const cameFrom = path.point(0, new THREE.Vector3()).normalize();
  const normal = cameFrom.clone().cross(path.point(path.count - 1, new THREE.Vector3())).normalize();
  // Look from the north, or, for a pass over a pole, from the sunlit side.
  if (Math.abs(normal.y) > 0.5 ? normal.y < 0 : normal.dot(toSun) < 0) normal.negate();
  // Which way round the normal Voyager came from.
  const inward = Math.sign(closest.clone().cross(cameFrom).dot(normal)) || 1;
  let poleEnd = null;
  if (view.pole) {
    poleEnd = planet.axis.clone().multiplyScalar(planet.axis.dot(toSun) > 0 ? 2.6 : -2.6);
    group.add(kit.thinLine([poleEnd, poleEnd.clone().negate()], 0xd7e2f2, 0.5));
  }

  const swing = new THREE.Vector3(), centre = new THREE.Vector3();
  return {
    group,
    load: planet.load,
    play(p) {
      const day = chapterDay[key](p), ms = flight.msOf(day);
      const here = flown.update(day);
      marker.position.copy(here);
      planet.turnTo(day);
      kit.aimSun(toSun);
      swing.copy(closest).applyAxisAngle(normal, inward * lerp(view.swing[0], view.swing[1], p));
      const lift = lerp(view.lift[0], view.lift[1], p);
      const near = 1 - Math.abs(p - 0.5) * 2;
      pose.position.copy(swing).multiplyScalar(Math.cos(lift)).addScaledVector(normal, Math.sin(lift))
        .addScaledVector(toSun, view.sunward ?? 0).normalize()
        .multiplyScalar(lerp(view.far, view.near, smooth(0, 1, near)));
      pose.target.copy(here).multiplyScalar(0.25);
      kit.fit([centre, here]);
      kit.setClock(formatDate(ms), clockTime(ms), '<b>' + km(here.length() * cfg.radiusKm) + '</b> km from ' + cfg.name + '’s centre');
      place(key + '-voyager', 'Voyager 2', here, CRAFT_TAG);
      for (const moon of moons) {
        moon.orbit.at(day, moon.dot.position);
        // The nearest moons crowd the planet: where names would print over
        // each other, the outer one keeps its place.
        place(key + '-' + moon.id, moon.name, moon.dot.position, { rank: moon.rank });
      }
      if (poleEnd) place(key + '-pole', view.pole, poleEnd, { cls: 'is-dim', dx: 10, dy: -14, rank: -1 });
    },
  };
}

function craftChapters(kit) {
  const { anchors, orbit, drag } = kit;
  const CENTRE = new kit.THREE.Vector3(0, 1.2, 0), at = new kit.THREE.Vector3();
  return {
    // Opens on the side the poster shows: the scan platform nearest.
    hero: { play(p) { orbit(CENTRE, 2.45 + kit.time * 0.07 + drag.yaw, 0.3 + drag.pitch, lerp(21, 17, p)); } },
    craft: {
      play(p) {
        const anchor = anchors.get(picker.selected);
        if (anchor) {
          anchor.getWorldPosition(at);
          const azimuth = Math.atan2(at.x, at.z) + 0.5 + drag.yaw;
          orbit(at.multiplyScalar(0.85), azimuth, 0.3 + drag.pitch, 11 + at.length() * 0.8);
        } else {
          orbit(CENTRE, 2.45 + p * 2.4 + drag.yaw, 0.24 + drag.pitch, 18);
        }
        kit.showHotspots();
      },
    },
    future: { play(p) { orbit(CENTRE, 4.2 + kit.time * 0.04 + drag.yaw, -0.12, 22 * Math.pow(26, smooth(0.1, 1, p))); } },
  };
}

function systemChapters(kit, system) {
  const { orbit, fit, place } = kit;
  const { voyager, twin, planets, ORIGIN, longitudeOn } = system;
  const dot = (name) => planets.dots.get(name).position;
  const focus = new kit.THREE.Vector3();
  // A leg between two worlds, seen from the side its far end is on, with
  // both ends named.
  const leg = (id, from, to, elevation) => {
    const azimuth = longitudeOn(DAYS[to]);
    return {
      play(p) {
        const day = chapterDay[id](p);
        system.show(day);
        orbit(focus.copy(voyager).multiplyScalar(0.5), azimuth - 0.25 + p * 0.4, elevation, 4 + voyager.length() * 2);
        fit([ORIGIN, voyager, dot(to)]);
        place(from, GIANTS[from]?.name ?? 'Earth', dot(from), from === 'earth' ? { cls: 'is-home' } : undefined);
        place(to, GIANTS[to].name, dot(to));
        place('voyager', 'Voyager 2', voyager, CRAFT_TAG);
        if (id === 'toneptune') drawTourChart(day);
      },
    };
  };
  // Square to the way the twins left, so one climbs and the other falls.
  const PARTING = -1.55;
  return {
    launch: leg('launch', 'earth', 'jupiter', 0.95),
    tosaturn: leg('tosaturn', 'jupiter', 'saturn', 0.8),
    touranus: leg('touranus', 'saturn', 'uranus', 0.8),
    toneptune: leg('toneptune', 'uranus', 'neptune', 0.8),
    edge: {
      play(p) {
        const day = chapterDay.edge(p);
        system.show(day);
        orbit(focus.copy(voyager).multiplyScalar(0.42), PARTING + 0.5 - p * 0.5, lerp(0.5, 0.12, smooth(0, 0.6, p)), 70 + voyager.length() * 2.5);
        fit([ORIGIN, voyager, twin]);
        place('voyager', 'Voyager 2', voyager, CRAFT_TAG);
        place('twin', 'Voyager 1', twin, { cls: 'is-dim', dx: 10, dy: -18 });
        place('sun', 'Sun & planets', ORIGIN, { cls: 'is-dim', dx: 12, dy: 14 });
        system.labelMilestones((m) => m.day <= day);
      },
    },
    today: {
      play() {
        system.show(chapterDay.today());
        orbit(focus.copy(voyager).multiplyScalar(0.5), PARTING + (kit.reduced ? 0 : Math.sin(kit.time * 0.08) * 0.2), 0.12, voyager.length() * 2.2);
        fit([ORIGIN, voyager, twin]);
        place('voyager', 'Voyager 2 · now', voyager, CRAFT_TAG);
        place('twin', 'Voyager 1', twin, { cls: 'is-dim', dx: 10, dy: -18 });
        place('sun', 'Sun & Earth', ORIGIN, { cls: 'is-home', dx: 12, dy: 14 });
        system.labelMilestones(() => true);
        system.signal(kit.reduced ? 0.6 : (kit.time * 0.16) % 2);
      },
    },
  };
}

function startScene(kit) {
  const craft = buildCraft(kit);
  const system = buildSystem(kit);
  const flybys = {
    jupiter: buildFlyby(kit, 'jupiter', { swing: [0.7, -0.5], lift: [0.52, 0.52], far: 46, near: 30, ringOpacity: 0.14 }),
    saturn: buildFlyby(kit, 'saturn', { swing: [0.7, -0.5], lift: [0.45, 0.6], far: 40, near: 13, sunward: 0.9 }),
    // Starts behind Voyager, looking down its path at the target the moons'
    // orbits make, then comes round to watch it go through.
    uranus: buildFlyby(kit, 'uranus', { swing: [1.5, 0.25], lift: [0.14, 0.55], far: 60, near: 26, pole: 'South pole · facing the Sun' }),
    neptune: buildFlyby(kit, 'neptune', { swing: [0.5, -0.35], lift: [0.75, 0.95], far: 44, near: 12 }),
  };
  // Fetch each planet a chapter early so it is there when the cut lands.
  const AHEAD = {
    launch: ['jupiter'], jupiter: ['jupiter', 'saturn'], tosaturn: ['saturn'], saturn: ['saturn', 'uranus'],
    touranus: ['uranus'], uranus: ['uranus', 'neptune'], toneptune: ['neptune'], neptune: ['neptune'],
  };

  kit.run({
    sets: {
      craft: [craft], system: [system.group],
      ...Object.fromEntries(GIANT_NAMES.map((name) => [name, [flybys[name].group]])),
    },
    chapters: {
      ...craftChapters(kit),
      ...systemChapters(kit, system),
      ...Object.fromEntries(GIANT_NAMES.map((name) => [name, { play: flybys[name].play }])),
    },
    onChapter(chapter) {
      for (const name of AHEAD[chapter.id] ?? []) flybys[name].load();
    },
    frame(state) {
      if (kit.stage === 'system') system.dress(state);
    },
  });
}

const kit = createMissionKit();
if (kit) startScene(kit);
