/* Perseverance — a scroll-driven story on five 3D sets:
     craft       the rover itself, in metres, on a plain disc of ground
     system      the Sun, the inner planets and the real path from Earth to
                 Mars, in astronomical units
     mars        Mars turning on its real axis, the real path in to the top
                 of its air, and a drawn line down to the landing site, in
                 Mars radii
     helicopter  Ingenuity, in metres
     jezero      the real ground of Jezero Crater with the rover's real
                 drive and the helicopter's real flights laid on it, in
                 kilometres
   Scroll position picks the chapter and its progress (mission-story.js);
   each chapter turns progress into a mission date, or a sol, and a camera
   pose. The flight comes from trajectory.json (JPL Horizons), and so do the
   drive and the flights (NASA's map of them); the ground is terrain.bin and
   jezero.jpg (USGS). */
import { SPACE } from '/common.bundle.js?v=20261121-3';
import { AU_KM, clockTime, formatDate, lerp, smooth } from '/mission-orbits.js?v=20261121-2';
import { createMissionKit } from '/mission-scene.js?v=20261127-1';
import { mountMissionSound } from '/mission-audio.js?v=20261127-1';
import { createPartPicker } from '/mission-story.js?v=20261127-1';
import { LANDMARKS, MARS, PARTS, PLACES, RECORDINGS, TERRAIN, createFlight, groundAt, marsSurface } from '/missions/perseverance-mission.js?v=20261130-4';

const ASSETS = '/assets/missions/perseverance/';
const $ = (id) => document.getElementById(id);
const whole = (value) => Math.round(value).toLocaleString('en-US');
// 592 s → "9 min 52 s".
const minutes = (seconds) => { const s = Math.round(seconds); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };

SPACE.buildNav('missions');

const data = await (await fetch(ASSETS + 'trajectory.json')).json();
const flight = createFlight(data);
const { DAYS, chapterDay, chapterSol, lastSol } = flight;

/* ──── Live figures: these run with or without the 3D scene ──── */
function tickLive() {
  const now = flight.live(Date.now());
  SPACE.setText($('hero-sol'), whole(now.sol));
  SPACE.setText($('hero-light'), minutes(now.lightSeconds));
  SPACE.setText($('now-sol'), whole(now.sol));
  // In whole millions: the planets' positions are approximate, and are out
  // by tens of thousands of km at times.
  SPACE.setText($('now-earth-km'), whole(now.earthMarsKm / 1e6));
  SPACE.setText($('now-light'), minutes(now.lightSeconds));
}
tickLive();
setInterval(tickLive, 1000);
// The markup ships figures for one stated day; these are for this moment.
SPACE.setText($('hero-asof'), 'On Mars right now');
SPACE.setText($('now-asof'), 'Sol, right now');
const mapped = flight.odometerAt(lastSol);
SPACE.setText($('now-map-sol'), String(lastSol));
SPACE.setText($('now-driven'), mapped[1].toFixed(2));
SPACE.setText($('now-climb'), whole(mapped[2]));

const picker = createPartPicker(PARTS);

mountMissionSound({ recordings: RECORDINGS, assets: ASSETS });

// The climb: height above the landing site against distance driven, traced
// as far as the sol the story has reached.
function createClimbChart(canvas, rows) {
  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);
  const ink = style.getPropertyValue('--ink-faint').trim(), accent = style.getPropertyValue('--accent').trim();
  const reach = Math.ceil(rows[rows.length - 1][1] / 10) * 10, top = 800, floor = -100;
  let lastDrawn = null;
  return function draw(sol) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const key = w + ':' + h + ':' + Math.floor(sol);
    if (key === lastDrawn) return;
    lastDrawn = key;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const padL = 34, padB = 18, padT = 6;
    const X = (km) => padL + (km / reach) * (w - padL - 4);
    const Y = (m) => padT + (1 - (m - floor) / (top - floor)) * (h - padT - padB);
    ctx.font = '10px "Fragment Mono", monospace';
    ctx.fillStyle = ink;
    ctx.strokeStyle = 'rgba(232,236,244,0.12)';
    ctx.lineWidth = 1;
    for (let m = 0; m <= top; m += 200) {
      ctx.beginPath(); ctx.moveTo(padL, Y(m)); ctx.lineTo(w - 4, Y(m)); ctx.stroke();
      ctx.fillText(m + ' m', 2, Y(m) + 3);
    }
    ctx.textAlign = 'center';
    for (let km = 10; km <= reach; km += 10) {
      ctx.fillRect(Math.round(X(km)), h - padB + 1, 1, 4);
      ctx.fillText(km + ' km', X(km), h - 3);
    }
    ctx.textAlign = 'left';
    const trace = (until, color, width) => {
      ctx.beginPath();
      rows.forEach((r, i) => { if (r[0] <= until) ctx[i ? 'lineTo' : 'moveTo'](X(r[1]), Y(r[2])); });
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    trace(Infinity, 'rgba(232,236,244,0.28)', 1);
    trace(sol, accent, 2);
    const now = flight.odometerAt(sol);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(X(now[1]), Y(now[2]), 3.5, 0, Math.PI * 2); ctx.fill();
  };
}
const drawClimb = createClimbChart($('chart-climb'), data.odometer);
drawClimb(lastSol);

/* ──── 3D scene ──── */
const CRAFT_TAG = { cls: 'is-craft', dx: 10, dy: -18 };
const STUDIO = { sun: [-12, 22, 14], target: [0, 0, 0], sunIntensity: 2.7, fill: 0.8, sky: 0.9 };
// Lets solid ground or a globe hide what passes behind it.
function occludable(object) {
  object.material.depthTest = true;
  object.renderOrder = 3;
  return object;
}

// The angle about `axis`, as kit.globe tilts a body, that swings the body's
// +X round to a scene direction.
function turnToward(kit, axis) {
  const { THREE } = kit;
  const back = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis).invert();
  const local = new THREE.Vector3();
  return (direction) => {
    local.copy(direction).applyQuaternion(back);
    return Math.atan2(-local.z, local.x);
  };
}

// A thin shell of air around a globe, glowing where the Sun lights its rim.
function airShell(kit, radius, color, strength, toSun) {
  const { THREE } = kit;
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uSun: { value: toSun } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        vW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      uniform vec3 uColor; uniform float uStrength; uniform vec3 uSun;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(max(0.0, 1.0 - facing), 2.6) * smoothstep(0.0, 0.25, facing);
        float day = smoothstep(-0.25, 0.5, dot(normalize(vW), uSun));
        gl_FragColor = vec4(uColor * rim * day * uStrength, 1.0);
      }`,
  }));
}

// What the rover's and the helicopter's bare metal reflects: a butterscotch
// sky over dark ground, as on Mars. Nothing here is a mirror; it only keeps
// metal from drawing black.
function marsSky(kit) {
  const sky = kit.canvasTexture(256, 128, (g, w, h) => {
    const fill = g.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, '#6f5a48'); fill.addColorStop(0.46, '#d9b48c'); fill.addColorStop(0.54, '#6b3a22'); fill.addColorStop(1, '#1c0f0a');
    g.fillStyle = fill; g.fillRect(0, 0, w, h);
    const sun = g.createRadialGradient(w * 0.3, h * 0.22, 0, w * 0.3, h * 0.22, w * 0.2);
    sun.addColorStop(0, 'rgba(255,240,216,0.6)'); sun.addColorStop(1, 'rgba(255,230,190,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
  });
  sky.mapping = kit.THREE.EquirectangularReflectionMapping;
  const pmrem = new kit.THREE.PMREMGenerator(kit.renderer);
  const reflected = pmrem.fromEquirectangular(sky).texture;
  pmrem.dispose();
  sky.dispose();
  // Bare aluminium is also dulled a little: polished, it throws back a
  // glint brighter than anything else on the page.
  return (model) => model.traverse((node) => {
    if (!node.isMesh) return;
    const { metalness, roughness } = node.material;
    Object.assign(node.material, { envMap: reflected, envMapIntensity: 0.65, metalness: Math.min(metalness, 0.45), roughness: Math.max(roughness, 0.58) });
  });
}

// A plain disc of dust-coloured ground that fades out at its edge, with a
// soft shadow in the middle. It is a stage, not a place.
function dustDisc(kit, radius, shadow) {
  const { THREE } = kit;
  const map = kit.canvasTexture(512, 512, (g, w) => {
    const c = w / 2;
    const dust = g.createRadialGradient(c, c, 0, c, c, c);
    dust.addColorStop(0, 'rgba(98,46,26,1)'); dust.addColorStop(0.4, 'rgba(80,36,20,0.9)');
    dust.addColorStop(0.75, 'rgba(52,22,13,0.4)'); dust.addColorStop(1, 'rgba(34,14,9,0)');
    g.fillStyle = dust; g.fillRect(0, 0, w, w);
    const shade = g.createRadialGradient(c, c, 0, c, c, c * shadow);
    shade.addColorStop(0, 'rgba(20,8,4,0.62)'); shade.addColorStop(0.6, 'rgba(20,8,4,0.34)'); shade.addColorStop(1, 'rgba(20,8,4,0)');
    g.fillStyle = shade; g.fillRect(0, 0, w, w);
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = -1;
  return disc;
}

function buildCraft(kit, dress) {
  const craft = new kit.THREE.Group();
  kit.scene.add(craft);
  craft.add(dustDisc(kit, 6.4, 0.5));
  kit.loadModel(ASSETS + 'perseverance.glb', (gltf) => {
    dress(gltf.scene);
    craft.add(gltf.scene);
    kit.addHotspots(gltf.scene, picker);
  });
  return craft;
}

// Ingenuity, lifting off its disc of ground to the three metres of its first
// flight. Its rotors are drawn turning far slower than the real ones, which
// would be a blur.
function buildHelicopter(kit, dress) {
  const { THREE, orbit } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const disc = dustDisc(kit, 4.2, 0.2);
  group.add(disc);
  const body = new THREE.Group();
  group.add(body);
  let rotors = [], requested = false;
  const CENTRE = new THREE.Vector3(), TOP = new THREE.Vector3();
  const plumb = kit.thinLine([CENTRE, TOP], 0x6ab0ff, 0.6);
  group.add(plumb);
  return {
    group,
    load() {
      if (requested) return;
      requested = true;
      kit.loadModel(ASSETS + 'ingenuity.glb', (gltf) => {
        dress(gltf.scene);
        body.add(gltf.scene);
        rotors = ['rotors_01', 'rotors_02'].map((name) => gltf.scene.getObjectByName(name)).filter(Boolean);
      });
    },
    play(p) {
      kit.light(STUDIO);
      const up = 3 * smooth(0.22, 0.62, p);
      body.position.y = up + (kit.reduced ? 0 : Math.sin(kit.time * 1.3) * 0.03 * Math.min(1, up));
      rotors.forEach((rotor, i) => { rotor.rotation.y = (i ? -1 : 1) * kit.time * (4 + 9 * smooth(0.05, 0.3, p)); });
      orbit(CENTRE.set(0, 0.3 + up * 0.5, 0), 0.7 + p * 1.1 + (kit.reduced ? 0 : kit.time * 0.03), lerp(0.2, 0.16, p), lerp(4.2, 8.6, smooth(0.2, 0.7, p)));
      // A plumb line from the ground, for scale.
      plumb.geometry.setFromPoints([CENTRE.set(0, 0.01, 0), TOP.set(0, Math.max(0.01, up - 0.02), 0)]);
      plumb.visible = up > 0.3;
      if (up > 2.9) kit.place('heli-up', '3 metres up', CENTRE.set(0, up * 0.5, 0), { cls: 'is-event', dx: 12, dy: -6 });
    },
  };
}

function buildSystem(kit) {
  const { THREE, addGlow, place, orbit, fit } = kit;
  const ORIGIN = new THREE.Vector3();
  const group = new THREE.Group();
  kit.scene.add(group);
  const planets = kit.planets(group, ['mercury', 'venus', 'earth', 'mars'], Date.UTC(2020, 10, 1));
  const earth = planets.dots.get('earth').position, mars = planets.dots.get('mars').position;
  addGlow(group, 0xffc060, 0.075, 7);
  addGlow(group, 0xfff2cc, 0.03, 9);
  const track = kit.track(flight.rows);
  const flown = kit.trail(group, track, { width: 2.6, ahead: 0.22 });
  const craft = flown.here;
  const craftDot = addGlow(group, 0xffe7b0, 0.03, 4);
  const pulse = addGlow(group, 0x9fd0ff, 0.035, 5);
  const link = kit.thinLine([ORIGIN, ORIGIN], 0x6ab0ff, 0.55);
  group.add(link);
  // Where Mars was at launch and where Earth was at landing: the two ends
  // the path does not join.
  const ghost = (name, day, color) => {
    const dot = addGlow(group, color, 0.012, 1.2);
    planets.moveTo(flight.msOf(day));
    dot.position.copy(planets.dots.get(name).position);
    return dot;
  };
  const marsAtLaunch = ghost('mars', DAYS.launch, 0xd0674a);
  const focus = new THREE.Vector3();
  // A camera at this azimuth looks along the line from the Sun through the
  // middle of the path, so the curve runs across the screen.
  const mid = flight.at((flight.firstDay + flight.lastDay) / 2);
  const ACROSS = Math.atan2(mid[1], -mid[2]);

  function show(day, sailing) {
    for (const line of flown.lines) line.visible = sailing;
    craftDot.visible = sailing;
    link.visible = pulse.visible = !sailing;
    marsAtLaunch.visible = sailing;
    planets.moveTo(flight.msOf(day));
    if (!sailing) return;
    flown.update(day);
    craftDot.position.copy(craft);
    const row = flight.at(day);
    // Earth's place is approximate, good to a few thousand km here: one
    // decimal of a million km is as fine as this can honestly be read.
    const fromEarth = craft.distanceTo(earth) * AU_KM / 1e6;
    kit.setClock(formatDate(flight.msOf(day)),
      fromEarth < 1 ? 'Less than <b>1</b> million km from Earth' : '<b>' + fromEarth.toFixed(1) + '</b> million km from Earth',
      '<b>' + row[4].toFixed(1) + '</b> km/s round the Sun');
  }
  const flying = (id, elevation, swing) => ({
    phoneBack: 1.1,
    play(p) {
      const day = chapterDay[id](p);
      show(day, true);
      orbit(focus.copy(ORIGIN), ACROSS + lerp(swing[0], swing[1], p), lerp(elevation[0], elevation[1], p), 4.6);
      fit([ORIGIN, earth, mars, craft, marsAtLaunch.position]);
      place('earth', 'Earth', earth, { cls: 'is-home', rank: 2 });
      place('mars', 'Mars', mars, { rank: 3 });
      place('craft', 'Perseverance', craft, { ...CRAFT_TAG, rank: 4 });
      if (id === 'launch') place('mars-then', 'Mars at launch', marsAtLaunch.position, { cls: 'is-dim', dx: 10, dy: 8, rank: 1, alpha: 1 - smooth(0.6, 1, p) });
    },
  });
  return {
    group,
    chapters: {
      launch: flying('launch', [1.25, 1.05], [-0.2, 0.05]),
      cruise: flying('cruise', [1.05, 0.72], [0.05, 0.5]),
      today: {
        phoneBack: 1.1,
        play() {
          const ms = Date.now();
          show(chapterDay.today(), false);
          const now = flight.live(ms);
          link.geometry.setFromPoints([earth, mars]);
          const cycle = kit.reduced ? 0.6 : (kit.time * 0.22) % 2;
          pulse.position.lerpVectors(earth, mars, cycle < 1 ? cycle : 2 - cycle);
          orbit(focus.copy(ORIGIN), Math.atan2(earth.x + mars.x, earth.z + mars.z) + 0.5 + (kit.reduced ? 0 : Math.sin(kit.time * 0.08) * 0.15), 0.85, 4.6);
          fit([ORIGIN, earth, mars]);
          kit.setClock(formatDate(ms), '<b>' + whole(now.earthMarsKm / 1e6) + '</b> million km apart', 'Sol <b>' + whole(now.sol) + '</b> at Jezero');
          place('earth', 'Earth', earth, { cls: 'is-home', rank: 2 });
          place('mars', 'Mars · Perseverance is here', mars, { ...CRAFT_TAG, rank: 3 });
          place('sun', 'Sun', ORIGIN, { cls: 'is-dim', dx: 22, dy: 16 });
        },
      },
    },
  };
}

// Mars turning under the real path in. `LON_ZERO` is the turn that brings
// the planet model's prime meridian to the body's +X, where the page's own
// arithmetic keeps it. The model is a cube blown up into a ball, and its
// picture puts longitude 0 on the ball's -X: measured from where Olympus,
// Elysium, Arsia, Pavonis and Ascraeus Mons fall on it against the USGS
// Gazetteer, 180.4 degrees from +X, give or take two.
const LON_ZERO = Math.PI;
function buildMars(kit) {
  const { THREE, addGlow, place, pose } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const { arrival, landing } = data;
  const R = MARS.radiusKm;
  const toSun = kit.E(arrival.toSun).normalize();
  // periodDays: 1, so turnTo(turns) sets the planet's turn directly.
  const planet = kit.globe(group, { key: 'mars', color: MARS.color, pole: MARS.pole, periodDays: 1 });
  const turn = turnToward(kit, planet.axis);
  group.add(airShell(kit, 1.03, 0xe8b488, 1.1, toSun));
  // The landing site, turning with the ground.
  const tilt = new THREE.Group(), spin = new THREE.Group(), site = new THREE.Object3D();
  tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), planet.axis);
  const lat = landing.lat * Math.PI / 180, lon = landing.lon * Math.PI / 180, siteR = landing.radiusKm / R;
  site.position.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(siteR);
  spin.add(site); tilt.add(spin); group.add(tilt);
  const siteDot = addGlow(group, 0x6ab0ff, 0.014, 3);
  siteDot.material.depthTest = true;

  const path = kit.track(arrival.path, R);
  const flown = kit.trail(group, path, { width: 2.8, ahead: 0.22 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffe7b0, 0.03, 4);
  marker.material.depthTest = true;
  const entry = path.point(path.count - 1, new THREE.Vector3());
  const entryDot = addGlow(group, 0x6ab0ff, 0.011, 3);
  entryDot.position.copy(entry);

  const prime = new THREE.Vector3(), siteAt = new THREE.Vector3();
  function turnTo(ms) {
    const angle = turn(kit.E(marsSurface(0, 0, ms), prime));
    spin.rotation.y = angle;
    planet.turnTo((angle + LON_ZERO) / (Math.PI * 2));
    site.getWorldPosition(siteAt);
    siteDot.position.copy(siteAt);
  }
  // The seven minutes Horizons does not follow: a plain curve from the top
  // of the air to where the rover came to stand.
  group.updateMatrixWorld(true);
  turnTo(flight.msOf(DAYS.touchdown));
  const landed = siteAt.clone();
  const STEPS = 40, descentPoints = [];
  const from = entry.clone().normalize(), to = landed.clone().normalize(), angle = from.angleTo(to);
  for (let i = 0; i <= STEPS; i++) {
    const f = i / STEPS, s = Math.sin(angle);
    const direction = from.clone().multiplyScalar(Math.sin((1 - f) * angle) / s).addScaledVector(to, Math.sin(f * angle) / s);
    // Most of the height is lost early, behind the heat shield.
    descentPoints.push(direction.multiplyScalar(lerp(entry.length(), landed.length(), 1 - Math.pow(1 - f, 2.2))));
  }
  const descent = occludable(kit.fatLine(descentPoints.flatMap((point) => point.toArray()), 0x8fc4ff, 1.6, 0.9));
  group.add(descent);
  const along = (f, out) => {
    const at = Math.min(STEPS - 1, Math.floor(f * STEPS));
    return out.lerpVectors(descentPoints[at], descentPoints[at + 1], f * STEPS - at);
  };

  // Look from the sunlit side, a little north of the path, with the landing
  // site turned toward the reader.
  const cameFrom = path.at(DAYS.entry - 8 / 24, new THREE.Vector3()).normalize();
  const side = new THREE.Vector3().crossVectors(cameFrom, landed).normalize();
  if (side.dot(planet.axis) < 0) side.negate();
  const far = new THREE.Vector3().copy(landed).normalize().multiplyScalar(0.5).addScaledVector(toSun, 0.5).addScaledVector(side, 0.55).addScaledVector(cameFrom, 0.35).normalize();
  const near = new THREE.Vector3().copy(landed).normalize().addScaledVector(side, 0.3).addScaledVector(cameFrom, 0.22).normalize();
  const view = new THREE.Vector3(), here = new THREE.Vector3(), rim = new THREE.Vector3();

  return {
    group,
    load: planet.load,
    play(p) {
      const day = chapterDay.landing(p), ms = flight.msOf(day);
      const falling = day > DAYS.entry;
      turnTo(ms);
      kit.aimSun(toSun);
      const drop = falling ? (day - DAYS.entry) / (DAYS.touchdown - DAYS.entry) : 0;
      if (falling) { flown.update(DAYS.entry); along(drop, here); } else here.copy(flown.update(day));
      marker.position.copy(here);
      descent.geometry.instanceCount = Math.round(drop * STEPS);
      descent.visible = falling;
      const closing = smooth(0.35, 0.8, p);
      view.copy(far).lerp(near, closing).normalize();
      pose.position.copy(view).multiplyScalar(lerp(here.length() * 2.3 + 3.5, 2.3, smooth(0.25, 0.86, p)));
      pose.target.copy(here).multiplyScalar(lerp(0.3, 0.6, closing)).lerp(landed, smooth(0.66, 0.95, p) * 0.85);
      if (p < 0.6) kit.fit([ORIGIN, here, rim.copy(here).multiplyScalar(-0.15)]);
      const speed = path.indexAt(day);
      if (falling) kit.setClock(formatDate(ms), 'Inside the air of Mars', 'About seven minutes down · this line is drawn');
      else kit.setClock(formatDate(ms) + ' · ' + clockTime(ms), '<b>' + whole(here.length() * R - landing.radiusKm) + '</b> km above the ground', '<b>' + arrival.path[speed][4].toFixed(1) + '</b> km/s');
      place('m-craft', 'Perseverance', here, { ...CRAFT_TAG, rank: 5 });
      place('m-site', 'Jezero Crater', siteAt, { cls: 'is-home', dx: 12, dy: 10, rank: 3 });
      if (p > 0.55) place('m-entry', 'Top of the air · ' + Math.round(arrival.entry.altitudeKm) + ' km up', entry, { cls: 'is-event', dx: 12, dy: 12, rank: 2, alpha: smooth(0.55, 0.65, p) });
    },
  };
}

// The real ground of Jezero, the drive and the flights.
function buildJezero(kit, heights) {
  const { THREE, addGlow, place, orbit } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const T = TERRAIN, tall = T.exaggeration, base = data.landing.elevationM;
  // The map's flat frame (metres east and north, height above the areoid) →
  // the scene: kilometres, north into the screen, heights from the landing
  // site and drawn `tall` times too tall. `lift` is in real metres.
  const at = (east, north, lift = 0, out = new THREE.Vector3()) =>
    out.set(east / 1000, ((groundAt(heights, east, north) - base + lift) * tall) / 1000, -north / 1000);

  /* The ground: one vertex a cell of terrain.bin, coloured by jezero.jpg. */
  const spanX = (T.east - T.west) / 1000, spanZ = (T.north - T.south) / 1000;
  const geometry = new THREE.PlaneGeometry(spanX * (1 - 1 / T.width), spanZ * (1 - 1 / T.height), T.width - 1, T.height - 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((T.east + T.west) / 2000, 0, -(T.north + T.south) / 2000);
  const position = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const col = i % T.width, row = (i - col) / T.width;
    position.setY(i, ((heights[i] / 2 - base) * tall) / 1000);
    uv.setXY(i, (col + 0.5) / T.width, 1 - (row + 0.5) / T.height);
  }
  const ground = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: null }, uHasMap: { value: 0 }, uLow: { value: ((T.lowM - base) * tall) / 1000 }, uHigh: { value: ((T.highM - base) * tall) / 1000 } },
    transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    vertexShader: `
      varying vec2 vUv; varying float vHeight;
      void main() { vUv = uv; vHeight = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    // The picture is black-and-white; the rust is added here. Until it has
    // loaded the ground is shaded by height alone.
    fragmentShader: `
      uniform sampler2D uMap; uniform float uHasMap; uniform float uLow; uniform float uHigh;
      varying vec2 vUv; varying float vHeight;
      void main() {
        float lift = clamp((vHeight - uLow) / (uHigh - uLow), 0.0, 1.0);
        float grey = mix(0.32 + lift * 0.36, texture2D(uMap, vUv).r, uHasMap);
        grey = smoothstep(0.02, 0.98, grey);
        vec3 shade = mix(vec3(0.045, 0.016, 0.008), vec3(0.42, 0.17, 0.075), smoothstep(0.0, 0.55, grey));
        shade = mix(shade, vec3(1.0, 0.66, 0.4), smoothstep(0.5, 1.0, grey));
        shade *= 0.92 + lift * 0.3;
        vec2 inset = min(vUv, 1.0 - vUv);
        float edge = smoothstep(0.0, 0.07, inset.x) * smoothstep(0.0, 0.09, inset.y);
        gl_FragColor = vec4(shade * 1.05, edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const land = new THREE.Mesh(geometry, ground);
  land.renderOrder = 1;
  group.add(land);
  let requested = false;
  function load() {
    if (requested) return;
    requested = true;
    const compact = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    new THREE.TextureLoader().load(ASSETS + (compact ? 'jezero-1024.jpg' : 'jezero.jpg'), (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
      ground.uniforms.uMap.value = map;
      ground.uniforms.uHasMap.value = 1;
      kit.invalidate();
    }, undefined, () => { requested = false; });
  }

  /* The drive and the flights, laid on the ground. */
  const draped = (rows, lift) => rows.map(([t, east, north]) => [t, east, north, (groundAt(heights, east, north) - base + lift) * tall]);
  // kit.track reads [t, x, y, z] with z up, as the flight's rows are.
  const road = kit.track(draped(flight.path, 9), 1000);
  const driven = kit.trail(group, road, { width: 3, ahead: 0.34 });
  driven.lines.forEach(occludable);
  const rover = addGlow(group, 0xffe7b0, 0.028, 4);
  const hops = kit.track(draped(flight.flights.flatMap((hop) => hop.path), 16), 1000);
  const flownHops = kit.trail(group, hops, { color: 0x7fd6ff, width: 1.7, ahead: 0 });
  flownHops.lines.forEach(occludable);
  const heli = addGlow(group, 0x9fe0ff, 0.016, 3);

  const spot = (sol, color = 0x6ab0ff) => {
    const dot = addGlow(group, color, 0.012, 3);
    const [, east, north] = flight.roverAt(sol);
    at(east, north, 12, dot.position);
    return dot;
  };
  const landed = spot(0);
  const places = Object.entries(PLACES).map(([id, { sol, name }]) => ({ id, sol, name, dot: spot(sol) }));
  const top = { sol: flight.highest[0], dot: spot(flight.highest[0]) };
  // The lie of the land, for the opening look at it: each word stands where
  // the rover was at the end of a sol on which NASA names the ground.
  const FEATURES = LANDMARKS.map(({ name, sol }) => {
    const [, east, north] = flight.roverAt(sol + 0.9999);
    return { name, at: at(east, north, 30) };
  });

  const focus = new THREE.Vector3();
  function show(sol) {
    rover.position.copy(driven.update(sol));
    flownHops.update(sol);
    const flights = flight.flightsBy(sol);
    heli.visible = flownHops.done.visible = flights > 0;
    heli.position.copy(flownHops.here);
    for (const place of places) place.dot.visible = sol >= place.sol;
    top.dot.visible = sol >= top.sol;
    return flights;
  }
  function clock(sol) {
    const odometer = flight.odometerAt(sol);
    kit.setClock(formatDate(flight.msOf(flight.dayOfSol(Math.floor(sol)))), 'Sol <b>' + whole(Math.floor(sol)) + '</b>',
      sol < 14 ? 'Checking every part' : '<b>' + odometer[1].toFixed(2) + '</b> km driven');
    return odometer;
  }
  function label(sol, flights) {
    place('j-rover', 'Perseverance', rover.position, { ...CRAFT_TAG, rank: 9 });
    if (flights) place('j-heli', flights < flight.flights.length ? 'Ingenuity · flight ' + flights : 'Ingenuity · 72 flights', heli.position, { cls: 'is-event', dx: 10, dy: 8, rank: 5 });
    place('j-landed', 'Landing site', landed.position, { cls: 'is-home', dx: 10, dy: 8, rank: 4 });
    for (const spot of places) if (sol >= spot.sol) place('j-' + spot.id, spot.name, spot.dot.position, { cls: 'is-event', dx: 10, dy: -18, rank: 6 });
    if (sol >= top.sol) place('j-top', 'Highest point · ' + flight.highest[2] + ' m up', top.dot.position, { cls: 'is-event', dx: 10, dy: -18, rank: 7 });
  }
  // A leg of the drive: the camera circles a point between the rover and
  // the middle of the ground the leg covers. `view` gives its bearing
  // (0 looks north, a quarter turn looks west), its height and its distance
  // at the start and the end of the chapter.
  const driving = (id, middle, view, extra) => {
    const centre = at(middle[0], middle[1]);
    return {
      phoneBack: 1.25,
      play(p) {
        const sol = chapterSol[id](p);
        const flights = show(sol);
        const odometer = clock(sol);
        focus.copy(rover.position).lerp(centre, view.hold ?? 0.5);
        orbit(focus, lerp(view.bearing[0], view.bearing[1], p) + (kit.reduced ? 0 : Math.sin(kit.time * 0.07) * 0.03), lerp(view.height[0], view.height[1], p), lerp(view.away[0], view.away[1], p));
        label(sol, flights);
        if (extra) extra(sol, p, odometer);
      },
    };
  };

  return {
    group, load,
    chapters: {
      jezero: {
        phoneBack: 1.3,
        play(p) {
          const sol = chapterSol.jezero(p);
          show(sol);
          clock(sol);
          orbit(focus.set(0.6, 0, -1.2), lerp(-0.5, 0.25, p) + (kit.reduced ? 0 : Math.sin(kit.time * 0.06) * 0.03), lerp(0.95, 0.5, smooth(0, 0.9, p)), lerp(27, 21, p));
          place('j-rover', 'Perseverance', rover.position, { ...CRAFT_TAG, rank: 9 });
          FEATURES.forEach((feature, rank) => place('j-f' + rank, feature.name, feature.at, { cls: 'is-dim', dx: 8, dy: -8, rank, alpha: smooth(0.04 + rank * 0.05, 0.14 + rank * 0.05, p) }));
        },
      },
      floor: driving('floor', [5300, -1500], { bearing: [0.5, -0.2], height: [0.72, 0.58], away: [7.5, 9.5], hold: 0.7 }),
      delta: driving('delta', [3300, 500], { bearing: [-0.25, 0.3], height: [0.66, 0.5], away: [12, 9.5], hold: 0.55 }),
      // Looking west, up the channel and at the rim beyond it.
      river: driving('river', [-1300, 2300], { bearing: [0.85, 1.35], height: [0.55, 0.34], away: [9, 8], hold: 0.45 }),
      rim: driving('rim', [-5200, -200], { bearing: [1.45, 1.0], height: [0.26, 0.62], away: [8.5, 13], hold: 0.5 }, (sol) => drawClimb(sol)),
    },
  };
}

function craftChapters(kit) {
  const { anchors, orbit, drag } = kit;
  const CENTRE = new kit.THREE.Vector3(0.15, 1.0, 0.25), at = new kit.THREE.Vector3();
  // Opens on the side the poster shows: the mast nearest, the arm reaching
  // out to the right.
  const FRONT = -0.68;
  return {
    hero: { phoneBack: 1.3, play(p) { orbit(CENTRE, FRONT + (kit.reduced ? 0 : kit.time * 0.05) + drag.yaw, Math.max(0.06, 0.24 + drag.pitch), lerp(10.2, 9.2, p)); } },
    craft: {
      phoneBack: 1.3,
      play(p) {
        const anchor = anchors.get(picker.selected);
        if (anchor) {
          anchor.getWorldPosition(at);
          const azimuth = Math.atan2(at.x, at.z) + 0.5 + drag.yaw;
          orbit(at.lerp(CENTRE, 0.42), azimuth, Math.max(0.06, 0.28 + drag.pitch), 6.4 + at.distanceTo(CENTRE) * 0.9);
        } else {
          orbit(CENTRE, FRONT + p * 2.8 + drag.yaw, Math.max(0.06, 0.22 + drag.pitch), 9.6);
        }
        kit.showHotspots();
      },
    },
    // Seen from behind and low, as if it were driving off.
    future: { phoneBack: 1.3, play(p) { orbit(CENTRE, 2.5 + (kit.reduced ? 0 : kit.time * 0.03) + drag.yaw, Math.max(0.05, lerp(0.16, 0.1, p) + drag.pitch), lerp(10, 13.5, smooth(0.1, 1, p))); } },
  };
}

function startScene(kit, heights) {
  const dress = marsSky(kit);
  const craft = buildCraft(kit, dress);
  const helicopter = buildHelicopter(kit, dress);
  const system = buildSystem(kit);
  const mars = buildMars(kit);
  const jezero = buildJezero(kit, heights);
  // Fetch each world a chapter early so it is there when the cut lands.
  const AHEAD = {
    launch: [mars], cruise: [mars, jezero], landing: [mars, jezero, helicopter], jezero: [jezero, helicopter], ingenuity: [helicopter, jezero],
    floor: [jezero], delta: [jezero], river: [jezero], rim: [jezero],
  };

  kit.run({
    sets: { craft: [craft], system: [system.group], mars: [mars.group], helicopter: [helicopter.group], jezero: [jezero.group] },
    chapters: {
      ...craftChapters(kit),
      ...system.chapters,
      landing: { play: mars.play, phoneBack: 1.15 },
      ingenuity: { play: helicopter.play, clock: false, phoneBack: 1.25 },
      ...jezero.chapters,
    },
    studio: STUDIO,
    onChapter(chapter) {
      for (const world of AHEAD[chapter.id] ?? []) world.load();
    },
  });
}

const kit = createMissionKit();
if (kit) {
  // The heights the drive is laid on. Without them the ground is flat and
  // the story carries on.
  const heights = await fetch(ASSETS + 'terrain.bin').then((reply) => (reply.ok ? reply.arrayBuffer() : Promise.reject(new Error(String(reply.status)))))
    .then((buffer) => new Int16Array(buffer))
    .catch((error) => { console.warn('Terrain unavailable', error); return new Int16Array(TERRAIN.width * TERRAIN.height).fill(data.landing.elevationM * 2); });
  startScene(kit, heights);
}
