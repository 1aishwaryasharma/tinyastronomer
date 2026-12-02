/* New Horizons — a scroll-driven story on six 3D sets:
     craft     the spacecraft itself, in metres
     earth     the first day and a half: Earth, the Moon's orbit and the path
               away, in Earth radii
     system    the Sun, planets, Pluto, Arrokoth and the real path, in
               astronomical units
     jupiter   Jupiter, its four big moons and the path past them, in
               Jupiter radii
     pluto     Pluto, Charon and the four small moons circling their balance
               point, and the path through them, in Pluto radii
     arrokoth  a portrait of Arrokoth, in kilometres
   Scroll position picks the chapter and its progress (mission-story.js);
   each chapter turns progress into a mission date and a camera pose. Every
   position New Horizons, a planet's moon, Pluto or Arrokoth takes comes from
   trajectory.json (JPL Horizons). */
import { SPACE } from '/common.bundle.js?v=20261201-2';
import { AU_KM, DAY_MS, PLANETS, clockTime, equatorialToEcliptic, formatDate, formatLightTime, lerp, smooth } from '/mission-orbits.js?v=20261121-2';
import { createMissionKit } from '/mission-scene.js?v=20261201-2';
import { createChart, createPartPicker } from '/mission-story.js?v=20261201-2';
import { CROSSED, EARTH, JUPITER, PARTS, PLUTO, createFlight } from '/missions/new-horizons-mission.js?v=20261201-2';

const ASSETS = '/assets/missions/new-horizons/';
const EARTH_MAP = '/assets/earth/day-2k.webp';
const $ = (id) => document.getElementById(id);
const km = (value) => Math.round(value).toLocaleString('en-US');
// To the nearest ten thousand: worked out between thirty-day samples and from
// approximate elements for Earth, the live range is within a few thousand km
// of Horizons' own, and past the last tracking data it is a prediction.
const roundKm = (value) => km(Math.round(value / 10000) * 10000);

SPACE.buildNav('missions');

const data = await (await fetch(ASSETS + 'trajectory.json')).json();
const flight = createFlight(data);
const { DAYS, chapterDay, crossings } = flight;

/* ──── Live figures: these run with or without the 3D scene ──── */
function tickLive() {
  const now = flight.live(Date.now());
  SPACE.setText($('hero-earth-km'), roundKm(now.earthKm));
  SPACE.setText($('hero-light'), formatLightTime(now.lightSeconds));
  SPACE.setText($('now-earth-km'), roundKm(now.earthKm));
  SPACE.setText($('now-sun-au'), (now.sunKm / AU_KM).toFixed(1));
  SPACE.setText($('now-light'), formatLightTime(now.lightSeconds));
  SPACE.setText($('now-speed'), now.kmPerSec.toFixed(1));
  SPACE.setText($('now-pluto-km'), (now.plutoKm / 1e9).toFixed(1));
}
tickLive();
setInterval(tickLive, 1000);

const picker = createPartPicker(PARTS);

const drawSpeedChart = createChart($('chart-speed'), data.speed, {
  events: [...CROSSED.map((name) => ({ day: crossings[name], label: name[0].toUpperCase() })), { day: DAYS.pluto, label: 'P' }],
});
drawSpeedChart(data.speed[0][0]);

/* ──── 3D scene ──── */
const CRAFT_TAG = { cls: 'is-craft', dx: 10, dy: -18 };
const J2000_MS = Date.UTC(2000, 0, 1, 12);
// Lets a globe hide what passes behind it.
function occludable(object) {
  object.material.depthTest = true;
  object.renderOrder = 3;
  return object;
}

// A body's own frame: `tilt` stands its +Y on the spin axis, and `spin`
// inside it turns about that axis. `face(direction, longitude)` turns the
// body until the given longitude of it (radians east of its +X) points
// along a scene direction.
function poleFrame(kit, parent, pole) {
  const { THREE } = kit;
  const tilt = new THREE.Group(), spin = new THREE.Group();
  const axis = kit.E(equatorialToEcliptic(pole[0], pole[1])).normalize();
  tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  tilt.add(spin);
  parent.add(tilt);
  return { tilt, spin, axis, turn: turnToward(kit, axis) };
}
// The angle about `axis`, as kit.globe and poleFrame tilt a body, that
// swings the body's +X round to a scene direction.
function turnToward(kit, axis) {
  const { THREE } = kit;
  const back = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis).invert();
  const local = new THREE.Vector3();
  return (direction) => {
    local.copy(direction).applyQuaternion(back);
    return Math.atan2(-local.z, local.x);
  };
}

// A thin shell of air around a globe. `lit` is how brightly its sunlit rim
// glows; `backlit` how brightly the whole rim glows when the Sun is behind
// the globe, as haze does.
function airShell(kit, radius, color, { lit = 0, backlit = 0, power = 2.4 }, toSun) {
  const { THREE } = kit;
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uLit: { value: lit }, uBacklit: { value: backlit }, uPower: { value: power }, uSun: { value: toSun } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vToEye;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * world;
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        vW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
        vToEye = normalize(cameraPosition - world.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vW; varying vec3 vToEye;
      uniform vec3 uColor; uniform float uLit; uniform float uBacklit; uniform float uPower; uniform vec3 uSun;
      void main() {
        // Seen from inside-out (back faces): brightest where the line of
        // sight grazes the shell.
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(max(0.0, 1.0 - facing), uPower) * smoothstep(0.0, 0.25, facing);
        float day = smoothstep(-0.3, 0.5, dot(normalize(vW), uSun));
        // Haze scatters light forward: it is brightest looking toward the Sun.
        float toward = pow(max(0.0, dot(-normalize(vToEye), uSun)), 6.0);
        gl_FragColor = vec4(uColor * rim * (day * uLit + toward * uBacklit), 1.0);
      }`,
  }));
}

function paintFoilSky(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1b2740'); sky.addColorStop(0.45, '#3a3340'); sky.addColorStop(0.55, '#2a1f18'); sky.addColorStop(1, '#0b0906');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const glow = (x, y, r, color) => {
    const spot = g.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, color); spot.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = spot; g.fillRect(0, 0, w, h);
  };
  glow(w * 0.3, h * 0.28, w * 0.16, 'rgba(255,240,206,0.85)');
  glow(w * 0.3, h * 0.28, w * 0.45, 'rgba(255,208,140,0.4)');
  glow(w * 0.8, h * 0.4, w * 0.3, 'rgba(120,160,255,0.5)');
  glow(w * 0.05, h * 0.6, w * 0.25, 'rgba(255,190,120,0.35)');
}

function buildCraft(kit) {
  const craft = new kit.THREE.Group();
  // The model's dish points along +Z; stand it up so the dish faces the
  // light.
  craft.rotation.x = -Math.PI / 2;
  kit.scene.add(craft);
  kit.loadModel(ASSETS + 'new-horizons.glb', (gltf) => {
    // The blankets are crinkled foil, which shows as gold only in what it
    // reflects. The page has no surroundings to reflect, so the foil alone
    // is given a painted sky: dark, with a warm Sun and a cool glow.
    const sky = kit.canvasTexture(256, 128, paintFoilSky);
    sky.mapping = kit.THREE.EquirectangularReflectionMapping;
    const pmrem = new kit.THREE.PMREMGenerator(kit.renderer);
    const reflected = pmrem.fromEquirectangular(sky).texture;
    pmrem.dispose();
    sky.dispose();
    gltf.scene.traverse((node) => {
      if (!node.isMesh || node.material.name !== 'foil_gold') return;
      Object.assign(node.material, { envMap: reflected, envMapIntensity: 1, metalness: 0.88, roughness: 0.48 });
    });
    craft.add(gltf.scene);
    kit.addHotspots(gltf.scene, picker);
  });
  return craft;
}

// The first day and a half: out past the Moon's orbit.
function buildDeparture(kit) {
  const { THREE, addGlow, place, orbit, fit } = kit;
  const leg = data.departure, R = EARTH.radiusKm;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const toSun = kit.E(leg.toSun).normalize();

  const frame = poleFrame(kit, group, [0, 90]);
  const surface = new THREE.MeshStandardMaterial({ color: 0x2a4d7a, roughness: 1, metalness: 0 });
  frame.spin.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), surface));
  group.add(airShell(kit, 1.035, 0x6aa8ff, { lit: 1.5, power: 2.2 }, toSun));
  let requested = false;
  function load() {
    if (requested) return;
    requested = true;
    new THREE.TextureLoader().load(EARTH_MAP, (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
      surface.map = map;
      surface.color.set(0xffffff);
      surface.needsUpdate = true;
      kit.invalidate();
    }, undefined, () => { requested = false; });
  }
  const path = kit.track(leg.path, R);
  const flown = kit.trail(group, path, { width: 2.8, ahead: 0.22 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffe7b0, 0.03, 4);
  marker.material.depthTest = true;
  const moonPath = kit.track(leg.moon, R);
  group.add(occludable(kit.fatLine(moonPath.points, 0xc9c5b8, 1.1, 0.36)));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1737.4 / R, 32, 20), new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: 1, metalness: 0 }));
  const moonGlow = addGlow(group, 0xc9c5b8, 0.012, 1.6);
  moonGlow.material.depthTest = true;
  group.add(moon);
  const crossing = addGlow(group, 0x6ab0ff, 0.012, 3);
  path.at(DAYS.moonOrbit, crossing.position);

  // Look from the sunlit side, square to the way the path leaves.
  const away = path.point(path.count - 1, new THREE.Vector3()).normalize();
  const side = new THREE.Vector3().crossVectors(away, new THREE.Vector3(0, 1, 0)).normalize();
  if (side.dot(toSun) < 0) side.negate();
  const azimuth = Math.atan2(side.x + away.x * 0.25, side.z + away.z * 0.25);
  const focus = new THREE.Vector3(), greenwich = new THREE.Vector3(), edge = new THREE.Vector3();

  return {
    group, load,
    play(p) {
      const day = chapterDay.launch(p), ms = flight.msOf(day);
      const here = flown.update(day);
      marker.position.copy(here);
      moonPath.at(day, moon.position);
      moonGlow.position.copy(moon.position);
      // Greenwich sidereal time: which way the prime meridian faces. The
      // map is centred on Greenwich, which the sphere puts on its +X.
      const gmst = 280.46061837 + 360.98564736629 * ((ms - J2000_MS) / DAY_MS);
      frame.spin.rotation.y = frame.turn(kit.E(equatorialToEcliptic(gmst, 0), greenwich));
      kit.aimSun(toSun);
      const out = smooth(0.08, 0.7, p);
      orbit(focus.copy(here).multiplyScalar(0.5 * out), azimuth - 0.5 + p * 0.5, lerp(0.42, 0.62, out), 6 + here.length() * 1.5);
      fit(p > 0.62 ? [ORIGIN, edge.copy(here).multiplyScalar(1.12), moon.position] : [ORIGIN, edge.copy(here).multiplyScalar(1.12)]);
      kit.setClock(formatDate(ms), clockTime(ms), '<b>' + km(here.length() * R) + '</b> km from Earth');
      place('nh', 'New Horizons', here, CRAFT_TAG);
      const moonShown = smooth(0.5, 0.7, p);
      place('moon', 'The Moon', moon.position, { alpha: moonShown, rank: 1 });
      crossing.visible = day >= DAYS.moonOrbit;
      if (crossing.visible) place('crossing', 'As far as the Moon · 9 hours', crossing.position, { cls: 'is-event', dx: 12, dy: 8, rank: 0 });
      // The launch site, while it is on the side of Earth facing the reader.
    },
  };
}

// A sprinkle of dots where the Kuiper Belt lies. They are not real objects:
// the numbers come from a fixed seed, most of them between 39 and 48 AU where
// the belt is thickest, thinning out beyond 50.
function buildBelt(kit, group) {
  const { THREE } = kit;
  let seed = 20150714;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const COUNT = 2600;
  const positions = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const pick = random();
    const r = pick < 0.62 ? 39 + random() * 9 : pick < 0.86 ? 30 + random() * 20 : 48 + 40 * random() * random();
    const a = random() * Math.PI * 2;
    // A puffed-up disc: most dots near the plane, a few well off it.
    const tilt = (random() + random() + random() - 1.5) * (pick < 0.62 ? 0.14 : 0.42);
    positions.set([Math.cos(a) * r, Math.sin(tilt) * r * Math.sin(random() * Math.PI * 2), Math.sin(a) * r], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0x9fb4d8, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  group.add(points);
  return (alpha) => {
    points.material.opacity = 0.6 * alpha;
    points.visible = alpha > 0.01;
  };
}

function buildSystem(kit) {
  const { THREE, addGlow, place } = kit;
  const ORIGIN = new THREE.Vector3();
  const group = new THREE.Group();
  kit.scene.add(group);
  const planets = kit.planets(group, PLANETS, Date.UTC(2010, 0, 1));
  const earth = planets.dots.get('earth');
  const sun = addGlow(group, 0xffc060, 0.075, 7);
  addGlow(group, 0xfff2cc, 0.03, 9);

  // Pluto and Arrokoth, each on one whole turn of its real orbit.
  const world = (rows, color, opacity) => {
    const loop = kit.thinLoop(rows.orbit.map((p) => kit.E(p)), color, opacity);
    group.add(loop);
    return { loop, dot: addGlow(group, color, 0.016, 1.8), opacity };
  };
  const pluto = world(data.pluto, 0xd9b99a, 0.42);
  const arrokoth = world(data.arrokoth, 0xd0805c, 0.3);
  const showBelt = buildBelt(kit, group);

  const track = kit.track(flight.rows);
  const flown = kit.trail(group, track, { width: 2.4, ahead: 0.16 });
  const craft = flown.here;
  const craftDot = addGlow(group, 0xffe7b0, 0.03, 4);
  const pulse = addGlow(group, 0x9fd0ff, 0.035, 5);
  const earthLine = kit.thinLine([ORIGIN, ORIGIN], 0x6ab0ff, 0.5);
  group.add(earthLine);
  // Where the path crossed each planet's orbit, and met its two worlds.
  const milestones = [
    ...['saturn', 'uranus', 'neptune'].map((name) => ({ day: crossings[name], text: name[0].toUpperCase() + name.slice(1) + '’s orbit · ' + new Date(flight.msOf(crossings[name])).getUTCFullYear() })),
    { day: DAYS.pluto, text: 'Pluto · 2015' },
    { day: DAYS.arrokoth, text: 'Arrokoth · 2019' },
  ].map((m) => {
    const dot = addGlow(group, 0x6ab0ff, 0.012, 3);
    track.at(m.day, dot.position);
    return { ...m, dot };
  });
  const INNER = ['mercury', 'venus', 'earth', 'mars'];
  // The longitude, seen from the Sun, of where the path is on a mission day:
  // a camera at that azimuth sees the path run across the screen.
  const longitudeOn = (day) => { const row = flight.at(day); return Math.atan2(row[2], row[1]); };

  return {
    group, planets, craft, ORIGIN, longitudeOn, pluto: pluto.dot.position, arrokoth: arrokoth.dot.position,
    // Put everything where it was on mission day `day`.
    show(day) {
      flown.update(day);
      craftDot.position.copy(craft);
      planets.moveTo(flight.msOf(day));
      kit.E(flight.plutoAt(day).slice(1), pluto.dot.position);
      kit.E(flight.arrokothAt(day).slice(1), arrokoth.dot.position);
      const sunAu = craft.length();
      kit.setClock(formatDate(flight.msOf(day)),
        '<b>' + sunAu.toFixed(sunAu < 20 ? 2 : 1) + '</b> AU from the Sun',
        '<b>' + flight.at(day)[4].toFixed(1) + '</b> km/s');
    },
    labelMilestones(shown, dy = 8) {
      milestones.forEach((m, rank) => {
        m.dot.visible = shown(m);
        if (m.dot.visible) place('m' + rank, m.text, m.dot.position, { cls: 'is-event', dx: 12, dy, rank });
      });
    },
    // The radio link, and nine hours of light-travel played in a few
    // seconds: out, then back.
    signal(cycle) {
      earthLine.geometry.setFromPoints([earth.position, craft]);
      pulse.position.lerpVectors(earth.position, craft, cycle < 1 ? cycle : 2 - cycle);
    },
    // What depends on how far out the camera is, and on the chapter.
    dress(state) {
      const reach = kit.camera.position.length();
      const far = smooth(40, 110, reach);
      sun.userData.fraction = lerp(0.075, 0.045, far);
      earthLine.visible = pulse.visible = state.id === 'today';
      const beyond = state.id === 'toarrokoth' || state.id === 'today';
      showBelt(beyond ? 1 : smooth(60, 120, reach) * 0.7);
      arrokoth.loop.material.opacity = arrokoth.dot.material.opacity = beyond ? arrokoth.opacity : 0;
      arrokoth.loop.visible = arrokoth.dot.visible = beyond;
      pluto.loop.material.opacity = pluto.opacity * smooth(14, 40, reach);
      const outer = 0.34 * lerp(0.6, 1, 1 - smooth(60, 220, reach));
      for (const [name, loop] of planets.loops) {
        loop.material.opacity = INNER.includes(name) ? outer * (1 - smooth(18, 50, reach)) : outer;
        loop.visible = loop.material.opacity > 0.01;
      }
      for (const name of ['mercury', 'venus', 'mars']) planets.dots.get(name).visible = reach < 70;
    },
  };
}

// Jupiter, its four big moons on their real orbits, its ring, and the path
// past them, which stays outside them all.
function buildJupiter(kit) {
  const { THREE, addGlow, pose, place } = kit;
  const cfg = JUPITER, pass = data.jupiter;
  const group = new THREE.Group();
  kit.scene.add(group);
  const planet = kit.globe(group, { key: 'jupiter', color: cfg.color, pole: cfg.pole, periodDays: cfg.periodDays });
  const path = kit.track(pass.path, cfg.radiusKm);
  const flown = kit.trail(group, path, { width: 2.8, ahead: 0.22 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffe7b0, 0.03, 4);
  marker.material.depthTest = true;

  const equator = new THREE.Group();
  equator.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), planet.axis);
  group.add(equator);
  for (const radiusKm of cfg.rings) {
    const r = radiusKm / cfg.radiusKm, points = [];
    for (let i = 0; i < 144; i++) { const a = (i / 144) * Math.PI * 2; points.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
    equator.add(kit.thinLoop(points, 0xd7e2f2, 0.14));
  }
  const moons = Object.entries(cfg.moons).map(([id, moon], rank) => {
    const orbit = kit.track(pass.moons[id].rows, cfg.radiusKm);
    group.add(occludable(kit.fatLine(orbit.points, moon.color, 1, 0.34)));
    const dot = addGlow(group, moon.color, 0.016, 2.2);
    dot.material.depthTest = true;
    return { id, name: moon.name, orbit, dot, rank };
  });

  const toSun = kit.E(flight.at(pass.closestDay).slice(1, 4)).normalize().negate();
  const closest = path.at(pass.closestDay, new THREE.Vector3()).normalize();
  const cameFrom = path.point(0, new THREE.Vector3()).normalize();
  const normal = cameFrom.clone().cross(path.point(path.count - 1, new THREE.Vector3())).normalize();
  if (normal.y < 0) normal.negate();
  // Which way round the normal the spacecraft came from.
  const inward = Math.sign(closest.clone().cross(cameFrom).dot(normal)) || 1;
  const swing = new THREE.Vector3(), centre = new THREE.Vector3();
  return {
    group,
    load: planet.load,
    play(p) {
      const day = chapterDay.jupiter(p), ms = flight.msOf(day);
      const here = flown.update(day);
      marker.position.copy(here);
      planet.turnTo(day);
      kit.aimSun(toSun);
      swing.copy(closest).applyAxisAngle(normal, inward * lerp(0.55, -0.45, p));
      const lift = lerp(0.62, 0.74, p);
      const near = 1 - Math.abs(p - 0.5) * 2;
      pose.position.copy(swing).multiplyScalar(Math.cos(lift)).addScaledVector(normal, Math.sin(lift)).normalize()
        .multiplyScalar(lerp(150, 105, smooth(0, 1, near)));
      pose.target.copy(here).multiplyScalar(0.3);
      kit.fit([centre, here]);
      kit.setClock(formatDate(ms), clockTime(ms), '<b>' + km(here.length() * cfg.radiusKm) + '</b> km from Jupiter’s centre');
      place('j-nh', 'New Horizons', here, CRAFT_TAG);
      for (const moon of moons) {
        moon.orbit.at(day, moon.dot.position);
        place('j-' + moon.id, moon.name, moon.dot.position, { rank: moon.rank });
      }
    },
  };
}

// Which longitude of Pluto's model faces Charon, in radians east of the
// model's +X. Pluto's longitude zero is the point under Charon, which is the
// middle of NASA's map of it, and the heart is on the far side of Pluto from
// Charon. Read off the model's texture coordinates.
const FACING = { pluto: Math.PI / 2 };

// The Pluto system, about the point Pluto and Charon both circle.
function buildPluto(kit) {
  const { THREE, addGlow, pose, place } = kit;
  const enc = data.encounter, R = PLUTO.radiusKm, charonR = PLUTO.charon.radiusKm / R;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const toSun = kit.E(enc.toSun).normalize();
  const antiSun = toSun.clone().negate();

  const plutoAt = new THREE.Group(), charonAt = new THREE.Group();
  group.add(plutoAt, charonAt);
  // `periodDays: 1` makes turnTo take whole turns, so the page can point
  // the globe where it likes.
  const globe = kit.globe(plutoAt, { key: 'pluto', color: PLUTO.color, pole: PLUTO.pole, periodDays: 1 });
  const turnPluto = turnToward(kit, globe.axis);
  // Pluto's haze reaches about 200 km up; drawn brighter than life.
  plutoAt.add(airShell(kit, 1.018, 0x7db2ff, { lit: 0.3, backlit: 4.6, power: 3.4 }, toSun),
    airShell(kit, 1.065, 0x3f6fe0, { lit: 0.05, backlit: 0.9, power: 3 }, toSun));
  // Charon is a plain grey ball of its true size. NASA's model of it is not
  // used: its map could not be proved to be wrapped and turned correctly.
  charonAt.add(new THREE.Mesh(new THREE.SphereGeometry(charonR, 48, 32), new THREE.MeshStandardMaterial({ color: PLUTO.charon.color, roughness: 1, metalness: 0 })));
  const load = () => globe.load();

  const tracks = { pluto: kit.track(enc.pluto.rows, R), charon: kit.track(enc.charon.rows, R) };
  group.add(occludable(kit.fatLine(tracks.pluto.points, 0xd9b99a, 1, 0.3)), occludable(kit.fatLine(tracks.charon.points, 0xb9b2ac, 1, 0.34)));
  const centre = addGlow(group, 0xaebbd0, 0.008, 2);
  centre.material.depthTest = true;
  const moons = Object.entries(PLUTO.moons).map(([id, moon], rank) => {
    const orbit = kit.track(enc[id].rows, R);
    const loop = occludable(kit.fatLine(orbit.points, moon.color, 1, 0.26));
    group.add(loop);
    const dot = addGlow(group, moon.color, 0.014, 2.2);
    dot.material.depthTest = true;
    return { id, name: moon.name, orbit, dot, loop, rank };
  });

  const path = kit.track(enc.path, R);
  const flown = kit.trail(group, path, { width: 2.8, ahead: 0.22 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffe7b0, 0.03, 4);
  marker.material.depthTest = true;

  // A shadow in space is a tube the width of the body, pointing away from
  // the Sun. Nothing shows from outside, so each is drawn as a faint tube
  // that fades with distance.
  const SHADOW_OPACITY = 0.05;
  function shadowTube(parent, radius, length) {
    // A little narrower than the body, and starting just behind it, so the
    // two surfaces never meet.
    const geometry = new THREE.CylinderGeometry(radius * 0.985, radius * 0.985, length, 48, 1, true);
    geometry.translate(0, length / 2 + radius * 0.2, 0);
    // Brightest at the body, gone by the far end.
    const fade = [];
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      const along = Math.max(0, 1 - geometry.attributes.position.getY(i) / length);
      fade.push(0.42 * along * along, 0.54 * along * along, 0.8 * along * along);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
    const tube = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), antiSun);
    parent.add(tube);
    return tube;
  }
  const tubes = [shadowTube(plutoAt, 1, 90), shadowTube(charonAt, charonR, 150)];
  // The Sun, 33 times as far away as it is from Earth: a star, but still far
  // the brightest. It hides behind whatever is in front of it.
  const sunDot = addGlow(group, 0xfff1d0, 0.05, 10);
  sunDot.material.depthTest = true;
  const sunCore = addGlow(group, 0xffffff, 0.014, 14);
  sunCore.material.depthTest = true;

  const cameFrom = path.point(0, new THREE.Vector3()).normalize();
  const heading = path.point(path.count - 1, new THREE.Vector3()).sub(path.point(0, new THREE.Vector3())).normalize();
  // Square to the flight, tipped toward the system's north pole so that the
  // moons' orbits open out, and on the sunlit side.
  const up = globe.axis.clone().addScaledVector(heading, -globe.axis.dot(heading)).normalize();
  const side = new THREE.Vector3().crossVectors(heading, up).normalize();
  if (side.dot(toSun) < 0) side.negate();
  const toCharon = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), lookAt = new THREE.Vector3();

  // Put every body where it was on mission day `day`; returns the
  // spacecraft's position.
  function show(day) {
    // Pluto's north is up, as in the pictures New Horizons sent home.
    kit.camera.up.copy(globe.axis);
    const here = flown.update(day);
    marker.position.copy(here);
    tracks.pluto.at(day, plutoAt.position);
    tracks.charon.at(day, charonAt.position);
    toCharon.subVectors(charonAt.position, plutoAt.position).normalize();
    globe.turnTo((turnPluto(toCharon) - FACING.pluto) / (Math.PI * 2));
    for (const moon of moons) moon.orbit.at(day, moon.dot.position);
    kit.aimSun(toSun);
    return here;
  }
  function label(here) {
    place('p-nh', 'New Horizons', here, CRAFT_TAG);
    place('p-pluto', 'Pluto', plutoAt.position, { dx: 14, dy: 14, rank: 9 });
    place('p-charon', 'Charon', charonAt.position, { dx: 12, dy: 10, rank: 8 });
    for (const moon of moons) place('p-' + moon.id, moon.name, moon.dot.position, { rank: moon.rank });
  }
  // `shadows` is how strongly the shadow tubes show, 0 to 1.
  const dress = ({ shadows, sun, trail, small = true }) => {
    for (const tube of tubes) { tube.visible = shadows > 0.01; tube.material.opacity = SHADOW_OPACITY * shadows; }
    for (const moon of moons) moon.loop.visible = moon.dot.visible = small;
    sunDot.visible = sunCore.visible = sun;
    for (const line of flown.lines) line.visible = trail;
    marker.visible = trail;
  };
  const above = (here) => '<b>' + km((here.distanceTo(plutoAt.position) - 1) * R) + '</b> km above Pluto';

  return {
    group, load,
    chapters: {
      // The last day of the approach: both worlds, then Pluto alone.
      pluto: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.pluto(p), ms = flight.msOf(day);
          const here = show(day);
          dress({ shadows: 0, sun: false, trail: false, small: false });
          const close = smooth(0.18, 0.78, p);
          lookAt.lerpVectors(ORIGIN, plutoAt.position, close);
          eye.copy(cameFrom).applyAxisAngle(up, lerp(-0.62, 0.2, p)).addScaledVector(up, lerp(0.95, 0.16, close)).normalize();
          pose.target.copy(lookAt);
          pose.position.copy(lookAt).addScaledVector(eye, lerp(kit.wide ? 62 : 92, 6.4, close));
          kit.setClock(formatDate(ms), clockTime(ms), '<b>' + km((here.distanceTo(plutoAt.position) - 1) * R) + '</b> km to go');
          place('p-pluto', 'Pluto', plutoAt.position, { dx: 16, dy: -26, alpha: 1 - smooth(0.3, 0.5, p) });
          place('p-charon', 'Charon', charonAt.position, { dx: 12, dy: 10 });
          place('p-centre', 'Balance point', ORIGIN, { cls: 'is-dim', dx: 12, dy: 20, alpha: 1 - smooth(0.25, 0.45, p) });
        },
      },
      // Straight through the family of moons.
      flyby: {
        phoneBack: 1.25,
        play(p) {
          const day = chapterDay.flyby(p), ms = flight.msOf(day);
          const here = show(day);
          // Wide for the run in, then close on Pluto for the pass.
          const close = smooth(0.3, 0.8, p);
          dress({ shadows: 1 - smooth(0.2, 0.7, close), sun: false, trail: true });
          const tip = lerp(0.95, 0.62, p);
          eye.copy(side).multiplyScalar(Math.cos(tip)).addScaledVector(up, Math.sin(tip)).applyAxisAngle(up, lerp(0.5, -0.25, p));
          pose.target.copy(here).multiplyScalar(0.3).lerp(lookAt.addVectors(plutoAt.position, here).multiplyScalar(0.5), close);
          pose.position.copy(pose.target).addScaledVector(eye, lerp(175, 24, close));
          kit.fit(close > 0.5 ? [plutoAt.position, here] : [ORIGIN, here]);
          kit.setClock(formatDate(ms), clockTime(ms, true), above(here));
          label(here);
          place('p-shade', 'Pluto’s shadow', lookAt.copy(plutoAt.position).addScaledVector(antiSun, 26), { cls: 'is-dim', dx: 14, dy: 4, rank: 1, alpha: 1 - smooth(0.1, 0.5, close) });
        },
      },
      // Riding with the spacecraft, looking back through a long lens.
      shadow: {
        play(p) {
          const day = chapterDay.shadow(p), ms = flight.msOf(day);
          const here = show(day);
          dress({ shadows: 0, sun: true, trail: false });
          const onCharon = smooth(0.5, 0.62, p);
          aim.lerpVectors(plutoAt.position, charonAt.position, onCharon);
          pose.position.copy(here);
          pose.target.copy(aim);
          sunDot.position.copy(here).addScaledVector(toSun, 3000);
          sunCore.position.copy(sunDot.position);
          const hidden = flight.inShadow(day);
          // How far the spacecraft is from the edge of the shadow, in body
          // radii: the Sun's glare goes as its disc slips behind the edge.
          const body = p < 0.5 ? plutoAt.position : charonAt.position, radius = p < 0.5 ? 1 : charonR;
          const along = eye.subVectors(here, body).dot(antiSun);
          const clear = (Math.sqrt(Math.max(0, eye.lengthSq() - along * along)) - radius) / radius;
          sunDot.material.opacity = smooth(-0.1, 0.5, clear);
          // A lens long enough to hold the body at one size on screen, opened
          // out while the Sun is still well to one side so both are in view.
          const degrees = 180 / Math.PI;
          const apart = Math.acos(Math.min(1, eye.subVectors(aim, here).normalize().dot(toSun))) * degrees;
          const size = lerp(1, charonR, onCharon);
          pose.fov = Math.min(32, Math.max((2 * Math.atan(size / here.distanceTo(aim)) * degrees) / (kit.wide ? 0.24 : 0.2), apart * (kit.wide ? 3.2 : 4.2)));
          kit.setClock(formatDate(ms), clockTime(ms, true),
            hidden ? '<b>In ' + (hidden === 'pluto' ? 'Pluto' : 'Charon') + '’s shadow</b>' : '<b>' + km(here.distanceTo(plutoAt.position) * R) + '</b> km behind Pluto');
          if (onCharon < 0.5) place('p-pluto', 'Pluto', plutoAt.position, { dx: 14, dy: 14, alpha: 1 - onCharon * 2 });
          else place('p-charon', 'Charon', charonAt.position, { dx: 12, dy: 10, alpha: onCharon * 2 - 1 });
          if (!hidden) place('p-sun', 'The Sun', sunDot.position, { cls: 'is-dim', dx: 30, dy: -44 });
        },
      },
    },
  };
}

// Arrokoth by itself. NASA's model is of its shape and its markings in black
// and white; the page tints it the red-brown New Horizons saw. How it was
// turned to the Sun is not drawn: the camera moves round a still model in a
// light chosen to show its shape.
function buildArrokoth(kit) {
  const { THREE, orbit } = kit;
  const LENGTH_KM = 35;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const stand = new THREE.Mesh(new THREE.SphereGeometry(8, 32, 20), new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 1, metalness: 0 }));
  stand.scale.set(1, 2, 0.6);
  stand.rotation.z = -0.95;
  group.add(stand);
  let requested = false;
  const light = new THREE.Vector3(-0.72, 0.42, 0.55).normalize();
  return {
    group,
    load() {
      if (requested) return;
      requested = true;
      kit.loadModel(ASSETS + 'arrokoth.glb', (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3());
        gltf.scene.position.copy(box.getCenter(new THREE.Vector3())).negate();
        const holder = new THREE.Group();
        holder.add(gltf.scene);
        holder.scale.setScalar(LENGTH_KM / Math.max(size.x, size.y, size.z));
        // Lean the long axis over, the way its portraits show it.
        holder.rotation.z = -0.95;
        gltf.scene.traverse((node) => { if (node.isMesh) { node.material.metalness = 0; node.material.roughness = 1; node.material.color.set(0xd29a7c); } });
        group.remove(stand);
        group.add(holder);
      });
    },
    play(p) {
      const day = chapterDay.arrokoth(p), ms = flight.msOf(day);
      kit.aimSun(light);
      orbit(ORIGIN, lerp(-0.55, 0.6, p) + (kit.reduced ? 0 : Math.sin(kit.time * 0.12) * 0.05), lerp(0.3, 0.08, p), lerp(120, 92, smooth(0, 1, p)));
      const row = flight.at(day);
      kit.setClock(formatDate(ms), '<b>' + Math.hypot(row[1], row[2], row[3]).toFixed(1) + '</b> AU from the Sun', '<b>' + row[4].toFixed(1) + '</b> km/s relative to the Sun');
    },
  };
}

function craftChapters(kit) {
  const { anchors, orbit, drag } = kit;
  const CENTRE = new kit.THREE.Vector3(0, 0.45, 0), at = new kit.THREE.Vector3();
  return {
    // Opens on the side the poster shows: the cameras nearest.
    hero: { phoneBack: 1.3, play(p) { orbit(CENTRE, 0.63 + kit.time * 0.07 + drag.yaw, 0.38 + drag.pitch, lerp(9.2, 8, p)); } },
    craft: {
      phoneBack: 1.3,
      play(p) {
        const anchor = anchors.get(picker.selected);
        if (anchor) {
          anchor.getWorldPosition(at);
          const azimuth = Math.atan2(at.x, at.z) + 0.45 + drag.yaw;
          orbit(at.multiplyScalar(0.8), azimuth, (at.y < 0 ? -0.3 : 0.3) + drag.pitch, 4.6 + at.length() * 0.8);
        } else {
          orbit(CENTRE, 0.63 + p * 2.6 + drag.yaw, 0.26 + drag.pitch, 7.6);
        }
        kit.showHotspots();
      },
    },
    future: { play(p) { orbit(CENTRE, 3.4 + kit.time * 0.04 + drag.yaw, -0.1, 9 * Math.pow(26, smooth(0.3, 1, p))); } },
  };
}

function systemChapters(kit, system) {
  const { orbit, fit, place } = kit;
  const { craft, planets, ORIGIN, longitudeOn } = system;
  const dot = (name) => planets.dots.get(name).position;
  const name = (planet) => planet[0].toUpperCase() + planet.slice(1);
  const focus = new kit.THREE.Vector3();
  const OUTWARD = longitudeOn(DAYS.pluto);
  return {
    tojupiter: {
      play(p) {
        const day = chapterDay.tojupiter(p);
        system.show(day);
        orbit(focus.copy(craft).multiplyScalar(0.5), longitudeOn(DAYS.jupiter) - 0.25 + p * 0.4, 0.95, 4 + craft.length() * 2);
        fit([ORIGIN, craft, dot('jupiter')]);
        place('earth', 'Earth', dot('earth'), { cls: 'is-home', rank: 1 });
        place('mars', 'Mars', dot('mars'), { rank: 0 });
        place('jupiter', 'Jupiter', dot('jupiter'));
        place('nh', 'New Horizons', craft, CRAFT_TAG);
        system.labelMilestones(() => false);
      },
    },
    cruise: {
      phoneBack: 1.15,
      play(p) {
        const day = chapterDay.cruise(p);
        system.show(day);
        orbit(focus.copy(craft).multiplyScalar(0.5), OUTWARD - 0.5 + p * 0.45, 0.85, 8 + craft.length() * 2);
        fit([ORIGIN, craft, system.pluto]);
        for (const planet of ['jupiter', 'saturn', 'uranus', 'neptune']) place(planet, name(planet), dot(planet), { rank: -1 });
        place('pluto', 'Pluto', system.pluto, { rank: 5 });
        place('nh', 'New Horizons', craft, CRAFT_TAG);
        system.labelMilestones((m) => m.day <= day && m.day < DAYS.pluto);
        drawSpeedChart(day);
      },
    },
    toarrokoth: {
      phoneBack: 1.15,
      play(p) {
        const day = chapterDay.toarrokoth(p);
        system.show(day);
        orbit(focus.copy(craft).multiplyScalar(0.55), OUTWARD + 0.1 + p * 0.3, lerp(0.7, 0.5, p), 30 + craft.length() * 1.9);
        fit([ORIGIN, craft, system.arrokoth, system.pluto]);
        place('neptune', 'Neptune', dot('neptune'), { rank: -1 });
        place('pluto', 'Pluto', system.pluto, { dx: 10, dy: 10, rank: 2 });
        place('arrokoth', 'Arrokoth', system.arrokoth, { dx: 10, dy: 10, rank: 3 });
        place('sun', 'Sun', ORIGIN, { cls: 'is-dim', dx: 26, dy: 22 });
        place('nh', 'New Horizons', craft, { ...CRAFT_TAG, rank: 9 });
        system.labelMilestones(() => false);
      },
    },
    today: {
      phoneBack: 1.1,
      play() {
        system.show(chapterDay.today());
        orbit(focus.copy(craft).multiplyScalar(0.5), OUTWARD + 0.45 + (kit.reduced ? 0 : Math.sin(kit.time * 0.08) * 0.18), 0.48, craft.length() * 2.3);
        fit([ORIGIN, craft]);
        place('nh', 'New Horizons · now', craft, CRAFT_TAG);
        place('sun', 'Sun & Earth', ORIGIN, { cls: 'is-home', dx: 12, dy: 14 });
        place('neptune', 'Neptune', dot('neptune'), { cls: 'is-dim', rank: -1 });
        system.labelMilestones((m) => m.day >= DAYS.pluto, -24);
        system.signal(kit.reduced ? 0.6 : (kit.time * 0.16) % 2);
      },
    },
  };
}

function startScene(kit) {
  const craft = buildCraft(kit);
  const departure = buildDeparture(kit);
  const system = buildSystem(kit);
  const jupiter = buildJupiter(kit);
  const pluto = buildPluto(kit);
  const arrokoth = buildArrokoth(kit);
  // Fetch each world a chapter early so it is there when the cut lands.
  const AHEAD = {
    hero: [departure], craft: [departure], launch: [departure, jupiter], tojupiter: [jupiter], jupiter: [jupiter],
    cruise: [pluto], pluto: [pluto], flyby: [pluto], shadow: [pluto], toarrokoth: [arrokoth], arrokoth: [arrokoth],
  };

  kit.run({
    sets: {
      craft: [craft], earth: [departure.group], system: [system.group],
      jupiter: [jupiter.group], pluto: [pluto.group], arrokoth: [arrokoth.group],
    },
    chapters: {
      ...craftChapters(kit),
      ...systemChapters(kit, system),
      launch: { play: departure.play, phoneBack: 1.3 },
      jupiter: { play: jupiter.play },
      ...pluto.chapters,
      arrokoth: { play: arrokoth.play, phoneBack: 1.7 },
    },
    // Softer than the kit's studio Sun: foil throws back far more of it.
    studio: { sun: [10, 20, 12], sunIntensity: 2.6, fill: 0.7 },
    onChapter(chapter) {
      for (const world of AHEAD[chapter.id] ?? []) world.load();
      // Only the Pluto set turns the camera to its own north.
      if (chapter.stage !== 'pluto') kit.camera.up.set(0, 1, 0);
    },
    frame(state) {
      if (kit.stage === 'system') system.dress(state);
    },
  });
}

const kit = createMissionKit();
if (kit) startScene(kit);
