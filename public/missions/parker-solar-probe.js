/* Parker Solar Probe — a scroll-driven story on six 3D sets:
     craft    the spacecraft itself, in metres, with the Sun dead ahead of
              its shield
     system   the Sun, Mercury, Venus, Earth and the real looping path, in
              astronomical units
     venus    Venus and the path of the seventh flyby, in Venus radii
     corona   the Sun, the edge of its corona and the path of the pass that
              first crossed it, in solar radii
     sun      the Sun and the path of the closest pass, in solar radii
     wind     the Sun and the kinked lines of its magnetic field: a drawing
   Scroll position picks the chapter and its progress (mission-story.js);
   each chapter turns progress into a mission date and a camera pose. Every
   position the spacecraft takes comes from trajectory.json (JPL Horizons).
   The Sun's surface, its corona, the corona's edge and the field lines are
   illustrations, and the page says so. */
import { SPACE } from '/common.bundle.js?v=20261212-4';
import { clockTime, equatorialToEcliptic, formatDate, lerp, sampleRows, smooth } from '/mission-orbits.js?v=20261121-2';
import { createMissionKit } from '/mission-scene.js?v=20261211-3';
import { createChart, createPartPicker } from '/mission-story.js?v=20261201-2';
import { CORONA_EDGE_RADII, INNER, PARTS, SUN, VENUS, createFlight, threeFigures } from '/missions/parker-solar-probe-mission.js?v=20261201-2';

const ASSETS = '/assets/missions/parker-solar-probe/';
const $ = (id) => document.getElementById(id);
const km = (value) => Math.round(value).toLocaleString('en-US');
const millions = (kmValue) => (kmValue / 1e6).toFixed(1);

SPACE.buildNav('missions');

const data = await (await fetch(ASSETS + 'trajectory.json')).json();
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;
const R_SUN = data.sunRadiusKm;

/* ──── Live figures: these run with or without the 3D scene ──── */
const minutes = (seconds) => Math.floor(Math.round(seconds) / 60) + ' min ' + String(Math.round(seconds) % 60).padStart(2, '0') + ' s';
function countdown(days) {
  const hours = Math.max(0, Math.round(days * 24));
  return hours >= 48 ? Math.floor(hours / 24) + ' days' : hours + ' h';
}
function setHtml(el, html) {
  if (el.__html !== html) { el.__html = html; el.innerHTML = html; }
}
function tickLive() {
  const now = flight.live(Date.now());
  for (const id of ['hero-surface-km', 'now-surface-km']) SPACE.setText($(id), threeFigures(now.surfaceKm));
  for (const id of ['hero-speed', 'now-speed']) SPACE.setText($(id), now.kmPerSec.toFixed(1));
  SPACE.setText($('now-earth-km'), threeFigures(now.earthKm));
  SPACE.setText($('now-light'), minutes(now.lightSeconds));
  SPACE.setText($('now-passes'), String(now.passes));
  setHtml($('now-next'), now.next ? formatDate(now.next.ms) + ' <small>· in ' + countdown(now.next.inDays) + '</small>' : 'Not in JPL’s path');
  // JPL's path is fitted to tracking only up to a date its record names.
  // Every figure for a later moment is a forecast, and is called one.
  const trackedTo = formatDate(flight.msOf(flight.predictedFromDay - 1));
  // The markup ships figures dated 1 December 2026; these lines say what
  // the script has put in their place.
  const lastDate = formatDate(flight.msOf(flight.lastDay));
  SPACE.setText($('hero-asof'), now.ended
    ? 'On ' + lastDate + ', where JPL’s planned path ends.'
    : now.predicted ? 'Where JPL predicts it is right now, worked out on your device. JPL’s path was last fitted to tracking of the spacecraft on ' + trackedTo + '.'
      : 'Right now, worked out on your device from JPL’s trajectory.');
  SPACE.setText($('now-asof'), now.ended
    ? 'JPL’s planned path for the spacecraft ends on ' + lastDate + '. These figures are for that day.'
    : (now.predicted
      ? 'A forecast, not a measurement: JPL’s path is fitted to tracking of the real spacecraft up to ' + trackedTo + ' and predicts it from there. '
      : '') + 'Worked out on your device every second, with dates in UTC. On this orbit it slows to ' + now.slowest.toFixed(1)
      + ' km/s at the far end and reaches ' + now.fastest.toFixed(1) + ' at the near end.');
}
tickLive();
setInterval(tickLive, 1000);

const picker = createPartPicker(PARTS);

// How close each orbit came to the Sun's centre, as steps: one after each
// Venus flyby. It stops a month after the first pass at the final distance.
const CHART_END = DAYS.closest + 30;
const stairs = flight.orbits.flatMap((orbit) => [[orbit.from, orbit.perihelionKm / 1e6], [Math.min(orbit.to, CHART_END), orbit.perihelionKm / 1e6]]);
const drawStairs = createChart($('chart-closest'), stairs, {
  unit: '', events: data.venusFlybys.map((flyby) => ({ day: flyby.day, label: String(flyby.n) })),
});
// Whole, for a reader without the 3D scene to play it.
drawStairs(CHART_END);

/* ──── 3D scene ──── */
const CRAFT_TAG = { cls: 'is-craft', dx: 10, dy: -18 };
const NAME = 'Parker Solar Probe';
// Lets a globe hide what passes behind it.
function occludable(object) {
  object.material.depthTest = true;
  object.renderOrder = 3;
  return object;
}

// What silver foil has to reflect: the page has no surroundings, so the
// blankets alone are given a painted sky, dark with the Sun low on one side.
function paintFoilSky(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#22304e'); sky.addColorStop(0.5, '#2c3550'); sky.addColorStop(1, '#0a0d16');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const glow = (x, y, r, color) => {
    const spot = g.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, color); spot.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = spot; g.fillRect(0, 0, w, h);
  };
  glow(w * 0.3, h * 0.42, w * 0.12, 'rgba(255,214,160,0.9)');
  glow(w * 0.3, h * 0.42, w * 0.4, 'rgba(255,170,90,0.35)');
  glow(w * 0.78, h * 0.3, w * 0.34, 'rgba(130,170,255,0.55)');
}

// The way to the Sun in the studio: the shield always faces it.
const SUNWARD = [0.8, 0.26, 0.54];

function buildCraft(kit) {
  const { THREE } = kit;
  const craft = new THREE.Group();
  const sunward = new THREE.Vector3(...SUNWARD).normalize();
  // The model's shield faces +Z.
  craft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunward);
  kit.scene.add(craft);
  kit.loadModel(ASSETS + 'parker-solar-probe.glb', (gltf) => {
    const sky = kit.canvasTexture(256, 128, paintFoilSky);
    sky.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(kit.renderer);
    const reflected = pmrem.fromEquirectangular(sky).texture;
    pmrem.dispose();
    sky.dispose();
    gltf.scene.traverse((node) => {
      if (!node.isMesh || !/^(foil_|base_metal)/.test(node.material.name)) return;
      Object.assign(node.material, { envMap: reflected, envMapIntensity: 1.1, metalness: 0.9, roughness: 0.44 });
    });
    craft.add(gltf.scene);
    kit.addHotspots(gltf.scene, picker);
  });

  // The edge of the shield's shadow: sunlight arrives square to the shield,
  // so the shadow is a tube the width of the shield running straight back.
  const umbra = new THREE.Group();
  const RIM = 1.13, FRONT = 1.65, BACK = -5.4;
  const ring = (z, opacity) => {
    const points = [];
    for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; points.push(new THREE.Vector3(Math.cos(a) * RIM, Math.sin(a) * RIM, z)); }
    umbra.add(kit.thinLoop(points, 0xffc27a, opacity));
  };
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    umbra.add(kit.thinLine([new THREE.Vector3(Math.cos(a) * RIM, Math.sin(a) * RIM, FRONT), new THREE.Vector3(Math.cos(a) * RIM, Math.sin(a) * RIM, BACK)], 0xffc27a, 0.26));
  }
  ring(FRONT, 0.5); ring(-1.6, 0.3); ring(BACK, 0.4);
  umbra.visible = false;
  craft.add(umbra);
  const edgeAt = new THREE.Vector3();
  return {
    group: craft, sunward, umbra,
    // A point on the shadow's edge, for its label.
    edge: () => craft.localToWorld(edgeAt.set(0, RIM, -3.2)),
  };
}

function buildSystem(kit) {
  const { THREE, addGlow, place } = kit;
  const ORIGIN = new THREE.Vector3();
  const group = new THREE.Group();
  kit.scene.add(group);
  const planets = kit.planets(group, INNER, flight.msOf(DAYS.closest));
  const earth = planets.dots.get('earth');
  addGlow(group, 0xffc060, 0.06, 6);
  addGlow(group, 0xfff2cc, 0.026, 9);

  // The path in eight strokes: the fall from Earth, then one for each orbit
  // a Venus flyby set up, cool to hot as they close on the Sun.
  // Two more points between each pair of samples, placed on the curve
  // rather than on the chord between them, so the wide loops draw round.
  const rounded = flight.rows.flatMap((row, i) => {
    const next = flight.rows[i + 1];
    return next ? [row, flight.at(lerp(row[0], next[0], 1 / 3)), flight.at(lerp(row[0], next[0], 2 / 3))] : [row];
  });
  const track = kit.track(rounded);
  const COLORS = [0x86a8f2, 0x86a8f2, 0xa9b8e6, 0xd2c6b4, 0xf0cf84, 0xf4c560, 0xffae4a, 0xfff0d2];
  const ends = [flight.firstDay, ...DAYS.venus, flight.lastDay].map((day) => track.indexAt(day));
  const strokes = COLORS.map((color, k) => kit.trail(group, track, { color, width: k === 7 ? 2.6 : 2, ahead: 0, from: ends[k], to: ends[k + 1] }));
  const probe = new THREE.Vector3();
  const probeDot = addGlow(group, 0xffe7b0, 0.032, 4);
  const flybys = DAYS.venus.map((day, i) => {
    const dot = addGlow(group, 0xe6cf9a, 0.012, 2.4);
    track.at(day, dot.position);
    return { day, n: i + 1, dot };
  });
  const record = addGlow(group, 0x6ab0ff, 0.012, 3);
  track.at(DAYS.record, record.position);
  const pulse = addGlow(group, 0x9fd0ff, 0.03, 5);
  const earthLine = kit.thinLine([ORIGIN, ORIGIN], 0x6ab0ff, 0.5);
  const nextPass = addGlow(group, 0xfff0d2, 0.012, 3);
  group.add(earthLine);
  // Points round a circle in the plane of the planets, for the camera to
  // keep in view.
  const circle = (radius) => [0, 1, 2, 3, 4, 5].map((i) => new THREE.Vector3(Math.cos(i * Math.PI / 3) * radius, 0, Math.sin(i * Math.PI / 3) * radius));

  return {
    group, planets, probe, ORIGIN, circle, flybys, record, track,
    // Put everything where it was on mission day `day`.
    show(day) {
      const orbit = flight.orbitOn(day);
      strokes.forEach((stroke, k) => {
        stroke.update(day);
        const drawn = day >= track.days[ends[k]];
        for (const line of stroke.lines) line.visible = drawn && (line !== stroke.lead || k === orbit);
      });
      track.at(day, probe);
      probeDot.position.copy(probe);
      planets.moveTo(flight.msOf(day));
      for (const flyby of flybys) flyby.dot.visible = day >= flyby.day;
      record.visible = false;
      const row = flight.at(day);
      kit.setClock(formatDate(flight.msOf(day)),
        '<b>' + millions(flight.sunKm(day)) + '</b> million km from the Sun’s centre',
        '<b>' + row[4].toFixed(1) + '</b> km/s');
      return orbit;
    },
    // The orbit being flown stands out from the ones before it.
    dress(state, day) {
      const orbit = flight.orbitOn(day);
      const past = state.id === 'today' ? 0.16 : 0.42;
      strokes.forEach((stroke, k) => { stroke.done.material.opacity = k === orbit ? 1 : past; });
      earthLine.visible = pulse.visible = nextPass.visible = state.id === 'today';
    },
    labelFlyby(day) {
      const latest = [...flybys].reverse().find((flyby) => day >= flyby.day);
      if (latest) place('flyby', 'Venus flyby ' + latest.n, latest.dot.position, { cls: 'is-event', dx: 12, dy: 10, rank: 1 });
    },
    // The radio link, with the light-travel time played in a few seconds:
    // out, then back.
    signal(cycle) {
      earthLine.geometry.setFromPoints([earth.position, probe]);
      pulse.position.lerpVectors(earth.position, probe, cycle < 1 ? cycle : 2 - cycle);
    },
    markNext(day) {
      nextPass.visible = true;
      return track.at(day, nextPass.position);
    },
  };
}

// The Sun, one unit in radius. Its surface and corona are drawn by shaders:
// nothing here is a measurement.
function buildSun(kit) {
  const { THREE } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const axis = kit.E(equatorialToEcliptic(SUN.pole[0], SUN.pole[1])).normalize();
  const tilt = new THREE.Group();
  tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  group.add(tilt);
  const NOISE = `
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }`;
  const surface = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main() {
        vP = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime;
      ${NOISE}
      void main() {
        // Fine boiling cells over slow, broad patches.
        float cells = fbm(vP * 26.0 + vec3(0.0, uTime * 0.22, uTime * 0.13));
        float patches = fbm(vP * 4.2 + vec3(uTime * 0.03, 0.0, 0.0));
        float bright = fbm(vP * 9.0 - vec3(0.0, 0.0, uTime * 0.07));
        float heat = 0.5 + 0.9 * (cells - 0.5) + 0.7 * (patches - 0.5) + 0.5 * smoothstep(0.58, 0.8, bright);
        float facing = max(0.0, dot(normalize(vN), normalize(vV)));
        // The Sun's edge is dimmer and redder than its middle.
        float limb = 0.42 + 0.58 * pow(facing, 0.55);
        vec3 deep = vec3(0.95, 0.24, 0.02), mid = vec3(1.0, 0.56, 0.1), hot = vec3(1.0, 0.9, 0.62);
        vec3 color = mix(deep, mid, smoothstep(0.15, 0.6, heat * limb));
        color = mix(color, hot, smoothstep(0.55, 1.05, heat * limb));
        gl_FragColor = vec4(color * (1.5 + 2.6 * heat) * limb, 1.0);
      }`,
  }));
  tilt.add(surface);

  // The corona: one sheet that always faces the camera, brightest in
  // streamers round the Sun's equator.
  const REACH = 42;
  const coronaUniforms = { uTime: { value: 0 }, uNorth: { value: new THREE.Vector2(0, 1) }, uReach: { value: REACH }, uGain: { value: 1 } };
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(2 * REACH, 2 * REACH), new THREE.ShaderMaterial({
    uniforms: coronaUniforms, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform vec2 uNorth; uniform float uReach; uniform float uGain;
      ${NOISE}
      void main() {
        vec2 q = (vUv - 0.5) * 2.0 * uReach;
        float r = length(q);
        if (r < 0.98 || r > uReach) discard;
        vec2 dir = q / max(r, 0.001);
        // 0 at the poles, 1 at the equator.
        float equator = 1.0 - abs(dot(dir, uNorth));
        float around = atan(dir.y, dir.x);
        vec3 ray = vec3(cos(around), sin(around), 0.0);
        float streamers = fbm(ray * 3.1 + vec3(0.0, 0.0, uTime * 0.012 + r * 0.01));
        float fine = fbm(ray * 13.0 + vec3(uTime * 0.02, 0.0, r * 0.05));
        float beams = smoothstep(0.34, 0.74, streamers) * (0.35 + 0.65 * smoothstep(0.1, 0.75, equator)) * (0.55 + 0.9 * fine);
        float plumes = (1.0 - smoothstep(0.0, 0.5, equator)) * smoothstep(0.42, 0.7, fine) * 0.5;
        float glow = 1.3 * pow(r, -3.4) + (1.5 * beams + plumes) * pow(r, -1.45) + 0.05 * pow(r, -0.9);
        glow *= smoothstep(0.985, 1.06, r) * (1.0 - smoothstep(uReach * 0.55, uReach, r));
        vec3 color = mix(vec3(1.0, 0.72, 0.4), vec3(1.0, 0.93, 0.82), smoothstep(1.0, 5.0, r));
        gl_FragColor = vec4(color * glow * uGain, 1.0);
      }`,
  }));
  corona.renderOrder = 2;
  group.add(corona);
  const north = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  return {
    group, axis, REACH,
    // Call each frame once the camera is final.
    face(gain = 1) {
      corona.quaternion.copy(kit.camera.quaternion);
      right.setFromMatrixColumn(kit.camera.matrixWorld, 0);
      up.setFromMatrixColumn(kit.camera.matrixWorld, 1);
      north.set(axis.dot(right), axis.dot(up), 0);
      if (north.lengthSq() > 1e-6) coronaUniforms.uNorth.value.set(north.x, north.y).normalize();
      coronaUniforms.uTime.value = surface.material.uniforms.uTime.value = kit.time;
      coronaUniforms.uGain.value = gain;
    },
    turnTo(day) { surface.rotation.y = (day / SUN.periodDays) * Math.PI * 2; },
  };
}

// One closest pass, on the Sun set. `view` is the camera's choreography:
// `swing` is how far round the Sun from the point of closest approach it
// sits at the start and end of the chapter, in radians toward the side the
// spacecraft came in from; `lift` how far it rises out of the plane of the
// pass; `far` and `near` its distance in solar radii. `edge` draws the edge
// of the corona.
function buildPass(kit, sun, key, id, view) {
  const { THREE, addGlow, pose, place } = kit;
  const pass = data.passes[key];
  const group = new THREE.Group();
  kit.scene.add(group);
  const path = kit.track(pass.path, R_SUN);
  const flown = kit.trail(group, path, { color: 0xfff0d2, width: 2.8, ahead: 0.24 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffffff, 0.026, 4);
  const closest = path.at(pass.closestDay, new THREE.Vector3()).normalize();
  const cameFrom = path.point(0, new THREE.Vector3()).normalize();
  const normal = cameFrom.clone().cross(path.point(path.count - 1, new THREE.Vector3())).normalize();
  if (normal.y < 0) normal.negate();
  const inward = Math.sign(closest.clone().cross(cameFrom).dot(normal)) || 1;

  let crossing = null;
  if (view.edge) {
    // Where the mission found the edge, 18.8 solar radii above the surface,
    // is measured. The rest of its shape is a guess: three wavy hoops that
    // all pass through that one point.
    const day = DAYS.corona, radius = CORONA_EDGE_RADII + 1;
    const toward = path.at(day, new THREE.Vector3()).normalize();
    const side = normal.clone().cross(toward).normalize();
    const wave = (a) => 0.07 * Math.sin(3 * a) + 0.045 * Math.sin(5 * a + 1.3) + 0.025 * Math.sin(8 * a + 0.4);
    for (const lean of [0, 1.05, -1.05]) {
      const across = side.clone().applyAxisAngle(toward, lean);
      const points = [];
      for (let i = 0; i < 240; i++) {
        const a = (i / 240) * Math.PI * 2, r = radius * (1 + wave(a + lean * 2)) / (1 + wave(lean * 2));
        points.push(toward.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(across, Math.sin(a) * r));
      }
      group.add(kit.thinLoop(points, 0x9fd0ff, lean ? 0.2 : 0.5));
    }
    crossing = { day, dot: addGlow(group, 0x9fd0ff, 0.014, 3), label: toward.clone().multiplyScalar(-radius * 0.72).addScaledVector(side, radius * 0.72) };
    path.at(day, crossing.dot.position);
  }

  const swing = new THREE.Vector3(), centre = new THREE.Vector3();
  return {
    group,
    play(p) {
      const day = chapterDay[id](p), ms = flight.msOf(day);
      const here = flown.update(day);
      marker.position.copy(here);
      sun.turnTo(day);
      swing.copy(closest).applyAxisAngle(normal, inward * lerp(view.swing[0], view.swing[1], p));
      const lift = lerp(view.lift[0], view.lift[1], p);
      const near = 1 - Math.abs(p - 0.5) * 2;
      pose.position.copy(swing).multiplyScalar(Math.cos(lift)).addScaledVector(normal, Math.sin(lift)).normalize()
        .multiplyScalar(lerp(view.far, view.near, smooth(0, 1, near)));
      pose.target.copy(here).multiplyScalar(view.aim ?? 0.3);
      kit.fit([centre, here]);
      const row = sampleRows(pass.path, day);
      kit.setClock(formatDate(ms) + ' · ' + clockTime(ms),
        '<b>' + millions(here.length() * R_SUN - R_SUN) + '</b> million km above the Sun',
        '<b>' + row[4].toFixed(1) + '</b> km/s');
      place(key + '-probe', NAME, here, CRAFT_TAG);
      if (crossing) {
        crossing.dot.visible = day >= crossing.day;
        if (day >= crossing.day) place('crossing', '28 Apr 2021 · crossed the edge', crossing.dot.position, { cls: 'is-event', dx: 12, dy: 10, rank: 1 });
        place('edge', 'Edge of the corona · its shape is a guess', crossing.label, { cls: 'is-dim', dx: 8, dy: 0, rank: 0 });
      }
    },
  };
}

// The seventh Venus flyby.
function buildVenus(kit) {
  const { THREE, addGlow, pose, place } = kit;
  const pass = data.venus;
  const group = new THREE.Group();
  kit.scene.add(group);
  const planet = kit.globe(group, { key: 'venus', color: VENUS.color, pole: VENUS.pole, periodDays: VENUS.periodDays });
  const path = kit.track(pass.path, VENUS.radiusKm);
  const flown = kit.trail(group, path, { width: 2.8, ahead: 0.24 });
  flown.lines.forEach(occludable);
  const marker = addGlow(group, 0xffe7b0, 0.028, 4);
  marker.material.depthTest = true;
  const toSun = kit.E(flight.at(pass.closestDay).slice(1, 4)).normalize().negate();
  // A thin glow at the planet's edge, so the night side has an outline.
  group.add(new THREE.Mesh(new THREE.SphereGeometry(1.035, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uSun: { value: toSun } },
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
      varying vec3 vN; varying vec3 vV; varying vec3 vW; uniform vec3 uSun;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(max(0.0, 1.0 - facing), 2.6) * smoothstep(0.0, 0.22, facing);
        float day = smoothstep(-0.25, 0.45, dot(normalize(vW), uSun));
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * rim * (0.16 + 1.3 * day), 1.0);
      }`,
  })));

  const closest = path.at(pass.closestDay, new THREE.Vector3()).normalize();
  const cameFrom = path.point(0, new THREE.Vector3()).normalize();
  const normal = cameFrom.clone().cross(path.point(path.count - 1, new THREE.Vector3())).normalize();
  if (normal.y < 0) normal.negate();
  const inward = Math.sign(closest.clone().cross(cameFrom).dot(normal)) || 1;
  const swing = new THREE.Vector3(), centre = new THREE.Vector3();
  return {
    group,
    load: planet.load,
    play(p) {
      const day = chapterDay.venus(p), ms = flight.msOf(day);
      const here = flown.update(day);
      marker.position.copy(here);
      planet.turnTo(day);
      kit.aimSun(toSun);
      swing.copy(closest).applyAxisAngle(normal, inward * lerp(0.55, -0.45, p));
      const lift = lerp(0.5, 0.62, p);
      const near = 1 - Math.abs(p - 0.5) * 2;
      // Leaning toward the Sun, so the day side shows as a crescent beyond
      // the dark ground the spacecraft is crossing.
      pose.position.copy(swing).multiplyScalar(Math.cos(lift)).addScaledVector(normal, Math.sin(lift))
        .addScaledVector(toSun, 0.72).normalize().multiplyScalar(lerp(11, 4.6, smooth(0, 1, near)));
      pose.target.copy(here).multiplyScalar(0.35);
      kit.fit([centre, here]);
      kit.setClock(formatDate(ms), clockTime(ms, true), '<b>' + km(Math.max(0, here.length() - 1) * VENUS.radiusKm) + '</b> km above Venus on JPL’s path');
      place('v-probe', NAME, here, CRAFT_TAG);
    },
  };
}

// The Sun's magnetic field carried out by the solar wind, with switchbacks
// travelling along it. A drawing of the idea: no line here is measured.
function buildWind(kit, sun) {
  const { THREE, place } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const LINES = 24, POINTS = 280, REACH = 40, START = 1.04;
  const east = new THREE.Vector3(1, 0, 0).cross(sun.axis).normalize(), around = sun.axis.clone().cross(east).normalize();
  const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const lines = [];
  for (let i = 0; i < LINES; i++) {
    const longitude = (i / LINES) * Math.PI * 2 + 0.3 * Math.sin(i * 12.9898);
    const latitude = 0.5 * Math.sin(i * 78.233);
    const out = east.clone().multiplyScalar(Math.cos(longitude) * Math.cos(latitude)).addScaledVector(around, Math.sin(longitude) * Math.cos(latitude)).addScaledVector(sun.axis, Math.sin(latitude));
    const sideways = sun.axis.clone().cross(out).normalize();
    const positions = new Float32Array(POINTS * 3), colors = new Float32Array(POINTS * 3);
    for (let j = 0; j < POINTS; j++) {
      const fade = Math.pow(1 - j / (POINTS - 1), 1.5) * 0.9 + 0.08;
      colors.set([fade, fade * 0.82, fade * 0.58], j * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    group.add(line);
    lines.push({ out, sideways, positions, geometry, kinks: [0, 1].map((k) => ({ offset: ((i * 0.618 + k * 0.5) % 1) * (REACH - 4), turn: (i + k) % 2 ? 1 : -1 })) });
  }
  const point = new THREE.Vector3(), labelAt = new THREE.Vector3();
  const KINK = 0.6, LEAN = 0.45;
  function shape(time) {
    for (const line of lines) {
      for (let j = 0; j < POINTS; j++) {
        const u = START + (REACH - START) * Math.pow(j / (POINTS - 1), 1.35);
        let r = u, aside = 0;
        for (const kink of line.kinks) {
          const at = 4 + ((time * 1.1 + kink.offset) % (REACH - 4)), width = 0.7 + at * 0.045;
          const x = (u - at) / width;
          if (Math.abs(x) >= 1) continue;
          // The line doubles back on itself and then runs on outward.
          r -= KINK * Math.PI * width * Math.sin(Math.PI * x) * 0.5;
          aside -= kink.turn * LEAN * width * Math.sin(Math.PI * x);
        }
        // The wind carries the field out while the Sun turns under it, so
        // each line trails gently backwards.
        point.copy(line.out).multiplyScalar(r).addScaledVector(line.sideways, aside - 0.004 * r * r);
        point.toArray(line.positions, j * 3);
      }
      line.geometry.attributes.position.needsUpdate = true;
    }
  }
  return {
    group,
    play(p) {
      shape(kit.time);
      sun.turnTo(kit.time * 0.4);
      kit.orbit(point.set(0, 0, 0), 0.5 + p * 0.9 + (kit.reduced ? 0 : Math.sin(kit.time * 0.05) * 0.08), 0.5, lerp(52, 34, smooth(0, 1, p)));
      const first = lines[0], kink = first.kinks[0];
      const at = 4 + ((kit.time * 1.1 + kink.offset) % (REACH - 4));
      labelAt.copy(first.out).multiplyScalar(at).addScaledVector(first.sideways, -0.004 * at * at);
      place('switchback', 'A switchback', labelAt, { cls: 'is-event', dx: 12, dy: -14, alpha: smooth(4, 7, at) * (1 - smooth(REACH * 0.5, REACH * 0.7, at)) });
      // The card covers this corner on a phone; the page's notes say it there.
      if (kit.wide) place('wind-note', 'A drawing, not a measurement', point.copy(sun.axis).multiplyScalar(-9), { cls: 'is-dim', dx: 0, dy: 0 });
    },
  };
}

function craftChapters(kit, craft) {
  const { anchors, orbit, drag, place } = kit;
  const { sunward } = craft;
  // A little behind the shield, where the body is.
  const CENTRE = sunward.clone().multiplyScalar(-0.5), at = new kit.THREE.Vector3();
  const sunAzimuth = Math.atan2(sunward.x, sunward.z);
  return {
    // Opens on the lit face of the shield, with the body in its shadow.
    hero: { phoneBack: 1.25, play(p) { orbit(CENTRE, sunAzimuth - 0.98 - (kit.reduced ? 0 : Math.sin(kit.time * 0.11) * 0.14) + drag.yaw, 0.26 + drag.pitch, lerp(14.5, 12.5, p)); } },
    craft: {
      phoneBack: 1.25,
      play(p) {
        const anchor = anchors.get(picker.selected);
        if (anchor) {
          anchor.getWorldPosition(at);
          // Well to one side of the part, so the shield never squarely
          // hides what is behind it.
          const azimuth = Math.atan2(at.x, at.z) - 1.0 + drag.yaw;
          orbit(at.multiplyScalar(0.85), azimuth, 0.3 + drag.pitch, 7.5 + at.length() * 0.8);
        } else {
          orbit(CENTRE, sunAzimuth - 1.2 - p * 2.3 + drag.yaw, 0.24 + drag.pitch, 12.5);
        }
        kit.showHotspots();
      },
    },
    // From the dark side, looking along the shadow.
    shield: {
      phoneBack: 1.3,
      play(p) {
        craft.umbra.visible = true;
        orbit(at.copy(sunward).multiplyScalar(-1.3), sunAzimuth + 1.72 + p * 0.55 + drag.yaw, 0.2 + drag.pitch, 13.5);
        place('umbra', 'Edge of the shadow · a drawing', craft.edge(), { cls: 'is-dim', dx: 12, dy: -4 });
        place('sunlight', 'Sunlight →', at.copy(sunward).multiplyScalar(3.4), { cls: 'is-event', dx: 10, dy: -6 });
      },
    },
    future: { play(p) { orbit(CENTRE, sunAzimuth - 2.2 + kit.time * 0.04 + drag.yaw, 0.1, 15 * Math.pow(18, smooth(0.1, 1, p))); } },
  };
}

function systemChapters(kit, system) {
  const { orbit, fit, place } = kit;
  const { probe, planets, ORIGIN, circle } = system;
  const dot = (name) => planets.dots.get(name).position;
  const wideView = circle(1.02), venusView = circle(0.76);
  let shown = 0;
  const worlds = (earth) => {
    if (earth) place('earth', 'Earth', dot('earth'), { cls: 'is-home', rank: 3 });
    place('venus', 'Venus', dot('venus'), { rank: 2 });
    place('mercury', 'Mercury', dot('mercury'), { rank: 0 });
    place('sun', 'Sun', ORIGIN, { cls: 'is-dim', dx: 16, dy: 14, rank: -1 });
  };
  // Looking down on the plane of the planets, tipped enough to feel deep.
  const loops = (id, { from, turn, tilt, view, earth }) => ({
    phoneBack: 1.05,
    play(p) {
      const day = shown = chapterDay[id](p);
      system.show(day);
      orbit(ORIGIN, from + p * turn, tilt, 2.4);
      fit(view);
      worlds(earth);
      place('probe', NAME, probe, { ...CRAFT_TAG, rank: 9 });
      system.labelFlyby(day);
      if (id === 'launch' && day >= DAYS.record) {
        system.record.visible = true;
        place('record', '29 Oct 2018 · closest spacecraft ever', system.record.position, { cls: 'is-event', dx: 12, dy: 10, rank: 4 });
      }
      if (id === 'tighter') drawStairs(day);
    },
  });
  return {
    day: () => shown,
    chapters: {
      launch: loops('launch', { from: 0.3, turn: 0.5, tilt: 1.02, view: wideView, earth: true }),
      spiral: loops('spiral', { from: 0.8, turn: 0.9, tilt: 0.98, view: wideView, earth: true }),
      tighter: loops('tighter', { from: 1.7, turn: 0.9, tilt: 0.9, view: venusView, earth: false }),
      today: {
        phoneBack: 1.05,
        play() {
          const day = shown = chapterDay.today();
          system.show(day);
          orbit(ORIGIN, 2.6 + (kit.reduced ? 0 : Math.sin(kit.time * 0.07) * 0.22), 0.86, 2.4);
          fit(wideView);
          worlds(true);
          const now = flight.live(flight.msOf(day));
          place('probe', NAME + (now.predicted ? ' · now, predicted' : ' · now'), probe, { ...CRAFT_TAG, rank: 9 });
          system.signal(kit.reduced ? 0.6 : (kit.time * 0.3) % 2);
          const next = now.next;
          if (next) place('next', 'Next close pass, predicted · ' + formatDate(next.ms).slice(0, -5), system.markNext(next.day), { cls: 'is-event', dx: 12, dy: 12, rank: 5 });
        },
      },
    },
  };
}

function startScene(kit) {
  const craft = buildCraft(kit);
  const system = buildSystem(kit);
  const sun = buildSun(kit);
  const passes = {
    corona: buildPass(kit, sun, 'first', 'corona', { swing: [0.75, -0.5], lift: [0.62, 0.8], far: 96, near: 70, aim: 0.25, edge: true }),
    closest: buildPass(kit, sun, 'closest', 'closest', { swing: [0.8, -0.55], lift: [0.5, 0.74], far: 74, near: 19, aim: 0.42 }),
  };
  const venus = buildVenus(kit);
  const wind = buildWind(kit, sun);
  const wide = systemChapters(kit, system);
  const STUDIO_SUN = new kit.THREE.Color(0xffd2a0), SPACE_SUN = new kit.THREE.Color(0xfff3df);

  kit.run({
    sets: {
      craft: [craft.group], system: [system.group], venus: [venus.group],
      corona: [sun.group, passes.corona.group], sun: [sun.group, passes.closest.group], wind: [sun.group, wind.group],
    },
    chapters: {
      ...craftChapters(kit, craft),
      ...wide.chapters,
      corona: { play: passes.corona.play, phoneBack: 1.1 },
      closest: { play: passes.closest.play, phoneBack: 1.1 },
      venus: { play: venus.play },
      found: { play: wind.play, clock: false, phoneBack: 1.2 },
    },
    // The Sun is dead ahead of the shield, warm and hard; the dark side is
    // left dark enough to read as shadow.
    studio: { sun: craft.sunward.clone().multiplyScalar(40).toArray(), sunIntensity: 3.3, fill: 0.5, sky: 0.42 },
    onChapter(chapter) {
      // Fetch Venus a chapter early so it is there when the cut lands.
      if (chapter.id === 'tighter' || chapter.id === 'venus' || chapter.id === 'corona') venus.load();
      craft.umbra.visible = false;
      kit.sunLight.color.copy(chapter.stage === 'craft' ? STUDIO_SUN : SPACE_SUN);
    },
    frame(state) {
      if (kit.stage === 'system') system.dress(state, wide.day());
      if (kit.stage === 'wind') sun.face(0.6);
      else if (kit.stage === 'sun' || kit.stage === 'corona') sun.face();
    },
  });
}

const kit = createMissionKit();
if (kit) startScene(kit);
