/* Hubble — a scroll-driven story on three 3D sets:
     craft   the telescope itself, in metres
     earth   the Earth at its true size, turning as it did and lit as it
             was, with the real orbit round it, in Earth radii
     sky     the telescope among the real bright stars, turning to the
             place in the sky of each thing it photographed, where the real
             picture hangs, in metres
   Scroll position picks the chapter and its progress (mission-story.js);
   each chapter turns progress into a date and a camera pose. The orbit and
   its height come from trajectory.json (JPL Horizons); the pictures are
   NASA's releases, cut down (pictures/). */
import { SPACE } from '/common.bundle.js?v=20261121-3';
import { clockTime, formatDate, lerp, sampleRows, smooth } from '/mission-orbits.js?v=20261121-2';
import { createMissionKit } from '/mission-scene.js?v=20261127-1';
import { createPartPicker } from '/mission-story.js?v=20261127-1';
import { STAR_CATALOG } from '/assets/stars/catalog.js';
import {
  EARTH_RADIUS_KM, PARTS, TARGETS, TARGET_NAMES, createFlight,
} from '/missions/hubble-mission.js?v=20261130-3';

const ASSETS = '/assets/missions/hubble/';
const $ = (id) => document.getElementById(id);
const whole = (value) => Math.round(value).toLocaleString('en-US');
const compact = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;

SPACE.buildNav('missions');

const data = await (await fetch(ASSETS + 'trajectory.json')).json();
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;

/* ──── The one live figure, years since launch: it runs with or without the
   3D scene. The laps and the distance in the markup are NASA's dated figures
   and are left as they are. ──── */
function tickLive() {
  const now = flight.live(Date.now());
  SPACE.setText($('hero-years'), now.years.toFixed(1));
  SPACE.setText($('now-years'), now.years.toFixed(1));
}
tickLive();
setInterval(tickLive, 60000);
// The markup ships the years for one stated day; this is for this moment.
SPACE.setText($('hero-asof'), 'In orbit, right now');
SPACE.setText($('now-asof'), 'In orbit, right now');

const picker = createPartPicker(PARTS);

// The height of the orbit against the years, traced as far as the story has
// reached, with a mark where each Shuttle visit found it.
function createHeightChart(canvas, rows, visits) {
  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);
  const ink = style.getPropertyValue('--ink-faint').trim(), accent = style.getPropertyValue('--accent').trim();
  const yearOf = (day) => 1970 + flight.msOf(day) / (365.25 * 86400000);
  const y0 = 1990, y1 = Math.ceil(yearOf(rows[rows.length - 1][0])), low = 450, high = 630;
  let lastDrawn = null;
  return function draw(day) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const key = w + ':' + h + ':' + day.toFixed(0);
    if (key === lastDrawn) return;
    lastDrawn = key;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const padL = 30, padB = 18, padT = 14;
    const X = (d) => padL + ((yearOf(d) - y0) / (y1 - y0)) * (w - padL - 6);
    const Y = (v) => padT + (1 - (v - low) / (high - low)) * (h - padT - padB);
    ctx.font = '10px "Fragment Mono", monospace';
    ctx.fillStyle = ink;
    ctx.strokeStyle = 'rgba(232,236,244,0.12)';
    ctx.lineWidth = 1;
    for (let v = 500; v <= 600; v += 50) {
      ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(w - 6, Y(v)); ctx.stroke();
      ctx.fillText(String(v), 4, Y(v) + 3);
    }
    ctx.fillText('km', 4, h - 4);
    ctx.textAlign = 'center';
    for (let year = 1990; year <= y1; year += 10) {
      const x = padL + ((year - y0) / (y1 - y0)) * (w - padL - 6);
      ctx.fillRect(Math.round(x), h - padB + 1, 1, 4);
      ctx.fillText(String(year), Math.max(padL + 12, x), h - 3);
    }
    const trace = (until, color, width) => {
      ctx.beginPath();
      rows.forEach((r, i) => { if (r[0] <= until) ctx[i ? 'lineTo' : 'moveTo'](X(r[0]), Y(r[1])); });
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    trace(Infinity, 'rgba(232,236,244,0.28)', 1);
    trace(day, accent, 2);
    for (const visit of visits) {
      const reached = day >= visit.day;
      ctx.fillStyle = reached ? accent : ink;
      ctx.fillRect(Math.round(X(visit.day)), Y(visit.afterKm) - 12, 1, 7);
      ctx.fillText(visit.name, X(visit.day), Y(visit.afterKm) - 15);
    }
    ctx.textAlign = 'left';
    const now = sampleRows(rows, Math.max(rows[0][0], Math.min(rows[rows.length - 1][0], day)));
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(X(now[0]), Y(now[1]), 3.5, 0, Math.PI * 2); ctx.fill();
  };
}
const HEIGHT_FROM = data.height[0][0], HEIGHT_TO = data.height[data.height.length - 1][0];
const drawHeight = createHeightChart($('chart-height'), data.height, data.visits);
drawHeight(HEIGHT_TO);

/* ──── 3D scene ──── */
const CRAFT_TAG = { cls: 'is-craft', dx: 10, dy: -18 };
// Lets the globe hide what passes behind it.
function occludable(object) {
  object.material.depthTest = true;
  object.renderOrder = 3;
  return object;
}
const when = (day) => { const ms = flight.msOf(day); return formatDate(ms) + ' · ' + clockTime(ms); };

// A body's axes in space (toward longitude 0, toward 90° east, north pole)
// → the turn that sets a globe whose map is centred on longitude 0.
function turnGlobe(kit, mesh, axes, x = new kit.THREE.Vector3(), y = new kit.THREE.Vector3(), z = new kit.THREE.Vector3(), m = new kit.THREE.Matrix4()) {
  kit.E(axes[0], x); kit.E(axes[2], y); z.crossVectors(x, y);
  mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
}

// A thin shell of air round the Earth, glowing where the Sun lights its rim.
function airShell(kit, radius, toSun) {
  const { THREE } = kit;
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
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
      varying vec3 vN; varying vec3 vV; varying vec3 vW;
      uniform vec3 uSun;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(max(0.0, 1.0 - facing), 2.6) * smoothstep(0.0, 0.25, facing);
        float day = smoothstep(-0.25, 0.5, dot(normalize(vW), uSun));
        gl_FragColor = vec4(vec3(0.3, 0.56, 1.0) * rim * day * 1.5, 1.0);
      }`,
  }));
}

/* The Earth at its true size, and two stretches of the real orbit round it:
   the first laps alone in 1990, and three laps on the last day of the data. */
function buildEarth(kit) {
  const { THREE, addGlow, place, pose } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const ORIGIN = new THREE.Vector3();
  const toSun = new THREE.Vector3(1, 0, 0), sunInView = new THREE.Vector3(1, 0, 0);
  // City lights show on the night side only.
  const material = new THREE.MeshStandardMaterial({ color: 0x2a4a7a, roughness: 1, metalness: 0, emissive: 0x000000 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunInView = { value: sunInView };
    shader.fragmentShader = 'uniform vec3 uSunInView;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= 1.0 - smoothstep(-0.12, 0.1, dot(normal, uSunInView));');
  };
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 100), material);
  group.add(earth, airShell(kit, 1.016, toSun));
  let requested = false;
  function load() {
    if (requested) return;
    requested = true;
    const loader = new THREE.TextureLoader();
    const take = (url, apply) => loader.load(url, (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
      apply(map);
      material.needsUpdate = true;
      kit.invalidate();
    }, undefined, () => { requested = false; });
    take(compact ? '/assets/earth/day-2k.webp' : '/assets/earth/day-4k.jpg', (map) => { material.map = map; material.color.set(0xffffff); });
    take(compact ? '/assets/earth/lights-1k.webp' : '/assets/earth/lights-2k.webp', (map) => { material.emissiveMap = map; material.emissive.set(0xffd9a0); material.emissiveIntensity = 1.6; });
  }

  const stretch = (which) => {
    const orbit = flight.orbit(which), track = kit.track(orbit.rows, EARTH_RADIUS_KM);
    const trail = kit.trail(group, track, { width: 2.6, ahead: 0.3 });
    trail.lines.forEach(occludable);
    // Where the first lap goes into the Earth's shadow, and comes out.
    const edges = [];
    for (let i = 1; i < orbit.rows.length && edges.length < 2; i++) {
      const before = flight.inShadow(orbit.rows[i - 1].slice(1, 4), orbit.sun), after = flight.inShadow(orbit.rows[i].slice(1, 4), orbit.sun);
      if (before === after) continue;
      const dot = addGlow(group, 0x6ab0ff, 0.011, 3);
      dot.material.depthTest = true;
      track.point(i, dot.position);
      edges.push({ dot, text: after ? 'Sunset' : 'Sunrise' });
    }
    return { which, orbit, track, trail, edges, first: orbit.rows[0][0], last: orbit.rows[orbit.rows.length - 1][0] };
  };
  const deploy = stretch('deploy'), recent = stretch('recent');
  // The height the orbit began at, as a ring in the plane of the recent
  // path: one lap of that path, drawn that much farther out.
  const lifted = (EARTH_RADIUS_KM + deploy.orbit.meanHeightKm) / (EARTH_RADIUS_KM + recent.orbit.meanHeightKm);
  const lapRows = recent.orbit.rows.filter((row) => row[0] <= recent.first + flight.lap(recent.orbit) * 1.01);
  const startRing = occludable(kit.fatLine(lapRows.flatMap((row) => kit.E(row.slice(1, 4)).multiplyScalar(lifted / EARTH_RADIUS_KM).toArray()), 0x9fc4ff, 1.1, 0.5));
  group.add(startRing);
  const ringMark = kit.E(lapRows[Math.floor(lapRows.length * 0.3)].slice(1, 4)).multiplyScalar(lifted / EARTH_RADIUS_KM);
  const craft = addGlow(group, 0xffe7b0, 0.028, 4);
  craft.material.depthTest = true;
  const pole = new THREE.Vector3(), near = new THREE.Vector3(), wide = new THREE.Vector3(), side = new THREE.Vector3(), ahead = new THREE.Vector3();
  // The six ends of the orbit's reach, for keeping all of it on screen.
  const REACH = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((p) => new THREE.Vector3(...p).multiplyScalar(1.12));

  // Put the Earth, the Sun and the telescope where they were.
  function show(set, day) {
    const { which, orbit } = set;
    const axes = flight.earthAxes(which, day);
    turnGlobe(kit, earth, axes);
    kit.E(axes[2], pole);
    kit.E(orbit.sun, toSun).normalize();
    kit.aimSun(toSun);
    for (const other of [deploy, recent]) {
      for (const line of other.trail.lines) line.visible = other === set;
      for (const edge of other.edges) edge.dot.visible = false;
    }
    startRing.visible = false;
    craft.visible = true;
    craft.position.copy(set.trail.update(day));
    const position = flight.at(which, day);
    return { here: craft.position, km: flight.heightKm(position), dark: flight.inShadow(position, orbit.sun) };
  }
  const light = (dark) => (dark ? 'In the Earth’s shadow' : 'In sunlight');
  // From the sunlit side, a little north, with the whole orbit in view.
  function wideView(turn) {
    side.crossVectors(pole, toSun).normalize();
    wide.copy(toSun).multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn)).addScaledVector(pole, 0.42).normalize().multiplyScalar(4.4);
    return wide;
  }

  return {
    group, load,
    // The Sun's direction as the camera sees it, for the city lights.
    frame() { sunInView.copy(toSun).transformDirection(kit.camera.matrixWorldInverse); },
    chapters: {
      deploy: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.deploy(p), now = show(deploy, day);
          // From just behind the telescope, looking the way it is going
          // over the curve of the Earth, out to a place that sees the whole
          // orbit.
          const back = smooth(0.14, 0.6, p);
          ahead.copy(deploy.track.at(day + 3 / 1440, side)).sub(now.here).normalize();
          near.copy(now.here).multiplyScalar(1.07).addScaledVector(ahead, -0.5);
          pose.position.copy(near).lerp(wideView(0.5), back);
          pose.target.copy(now.here).addScaledVector(ahead, 0.5).multiplyScalar(lerp(0.96, 0, back));
          // Never lose the telescope on the way out.
          kit.fit(back > 0.6 ? REACH : [now.here]);
          kit.setClock(when(day), '<b>' + whole(now.km) + '</b> km up', light(now.dark));
          place('e-craft', 'Hubble', now.here, { ...CRAFT_TAG, rank: 5 });
        },
      },
      above: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.above(p), now = show(deploy, day);
          // Round to where the orbit is seen nearly edge on, hugging the globe.
          pose.position.copy(wideView(lerp(0.5, -0.9, p)));
          pose.target.copy(ORIGIN);
          kit.fit(REACH);
          kit.setClock(when(day), '<b>' + whole(now.km) + '</b> km up', light(now.dark));
          place('e-craft', 'Hubble', now.here, { ...CRAFT_TAG, rank: 5 });
          for (const edge of deploy.edges) {
            edge.dot.visible = true;
            place('e-' + edge.text, edge.text, edge.dot.position, { cls: 'is-event', dx: 10, dy: 8, rank: 2 });
          }
        },
      },
      old: {
        phoneBack: 1.2,
        play(p) {
          const day = chapterDay.old(p), now = show(recent, day);
          startRing.visible = true;
          pose.position.copy(wideView(lerp(-0.7, 0.3, p)));
          pose.target.copy(ORIGIN);
          kit.fit(REACH);
          kit.setClock(when(day), '<b>' + whole(now.km) + '</b> km up', light(now.dark));
          place('e-craft', 'Hubble', now.here, { ...CRAFT_TAG, rank: 5 });
          place('e-ring', 'Its height in 1990', ringMark, { cls: 'is-dim', dx: 10, dy: -14, rank: 2 });
        },
      },
      today: {
        phoneBack: 1.2,
        play(p) {
          // The whole ring, and no telescope on it: see the card.
          show(recent, recent.last);
          craft.visible = false;
          pose.position.copy(wideView(0.3 + p * 0.5 + (kit.reduced ? 0 : Math.sin(kit.time * 0.05) * 0.05)));
          pose.target.copy(ORIGIN);
          kit.fit(REACH);
          const now = flight.live(Date.now());
          kit.setClock(formatDate(Date.now()), '<b>' + now.years.toFixed(1) + '</b> years in orbit', 'Ring: its path on ' + formatDate(flight.msOf(recent.first)));
          place('e-ring', 'Hubble’s orbit', ringMark.clone().multiplyScalar(1 / lifted), { ...CRAFT_TAG, rank: 5 });
        },
      },
    },
  };
}

/* The sky: the real bright stars, the telescope in the middle, and each
   picture hanging at the place in the sky it was taken of. */
function buildSky(kit) {
  const { THREE, place, pose } = kit;
  const group = new THREE.Group();
  kit.scene.add(group);
  const FAR = 900, HUNG = 150, UP = new THREE.Vector3(0, 1, 0);
  const sky = (raHours, decDeg, out = new THREE.Vector3()) => {
    const a = raHours * Math.PI / 12, d = decDeg * Math.PI / 180, e = 23.4392911 * Math.PI / 180;
    const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
    return kit.E([x, y * Math.cos(e) + z * Math.sin(e), -y * Math.sin(e) + z * Math.cos(e)], out);
  };

  // The 925 brightest stars, where they are, in three sizes.
  const dot = kit.canvasTexture(32, 32, (g) => {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  });
  const TIERS = [[1.5, 9, 1], [3, 6, 0.8], [9, 3.6, 0.55]];
  let from = -9;
  for (const [limit, size, opacity] of TIERS) {
    const points = STAR_CATALOG.filter((star) => star[4] > from && star[4] <= limit).flatMap((star) => sky(star[2], star[3]).multiplyScalar(FAR).toArray());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const stars = new THREE.Points(geometry, new THREE.PointsMaterial({ map: dot, size, sizeAttenuation: false, transparent: true, opacity, depthWrite: false, color: 0xe8eeff }));
    stars.frustumCulled = false;
    group.add(stars);
    from = limit;
  }
  const named = STAR_CATALOG.filter((star) => star[1] && star[4] < 1.3).map((star) => ({ name: star[1], toward: sky(star[2], star[3]), at: sky(star[2], star[3]).multiplyScalar(FAR) }));

  // The telescope: a copy of the model, turned to wherever it is looking.
  const scope = new THREE.Group();
  group.add(scope);
  const aim = new THREE.Vector3(0, 0, -1);

  // One picture: a sheet facing the telescope, with soft edges, that can
  // fade between two photographs of the same thing.
  const WIDTH = 78;
  const pictures = Object.fromEntries(TARGET_NAMES.map((name) => {
    const target = TARGETS[name];
    const direction = kit.E(flight.toward(name)).normalize();
    const material = new THREE.ShaderMaterial({
      uniforms: { uA: { value: null }, uB: { value: null }, uMix: { value: 0 }, uShown: { value: 0 }, uReady: { value: 0 } },
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D uA; uniform sampler2D uB; uniform float uMix; uniform float uShown; uniform float uReady;
        varying vec2 vUv;
        void main() {
          vec3 colour = mix(texture2D(uA, vUv).rgb, texture2D(uB, vUv).rgb, uMix);
          vec2 inset = min(vUv, 1.0 - vUv);
          float edge = smoothstep(0.0, 0.035, inset.x) * smoothstep(0.0, 0.035, inset.y);
          gl_FragColor = vec4(colour, edge * uShown * uReady);
          #include <colorspace_fragment>
        }`,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, WIDTH * target.aspect), material);
    sheet.position.copy(direction).multiplyScalar(HUNG);
    sheet.lookAt(0, 0, 0);
    sheet.renderOrder = 1;
    group.add(sheet);
    const across = new THREE.Vector3().crossVectors(direction, UP).normalize(), upward = new THREE.Vector3().crossVectors(across, direction);
    const corner = (sx, sy) => sheet.position.clone().addScaledVector(across, sx * WIDTH / 2).addScaledVector(upward, sy * WIDTH * target.aspect / 2);
    let requested = false;
    return [name, {
      name, target, direction, sheet, material, wanted: 0,
      corners: [corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)], top: corner(-1, 1), foot: corner(0, -1),
      load() {
        if (requested) return;
        requested = true;
        let waiting = target.pictures.length;
        target.pictures.forEach((file, i) => new THREE.TextureLoader().load(ASSETS + 'pictures/' + file + '.jpg', (map) => {
          map.colorSpace = THREE.SRGBColorSpace;
          map.anisotropy = kit.renderer.capabilities.getMaxAnisotropy();
          material.uniforms[i ? 'uB' : 'uA'].value = map;
          if (target.pictures.length === 1) material.uniforms.uB.value = map;
          if (--waiting === 0) { material.uniforms.uReady.value = 1; kit.invalidate(); }
        }, undefined, () => { requested = false; }));
      },
    }];
  }));

  const facing = new THREE.Vector3(), turned = new THREE.Quaternion(), toward = new THREE.Vector3(), light = new THREE.Vector3(), sideways = new THREE.Vector3();
  // Stand behind the telescope, looking past it at a direction in the sky.
  // `beside` is the side of the screen the telescope should stand on: 1 for
  // the right, -1 for the left, 0 for the middle.
  function look(direction, fov, beside) {
    aim.copy(direction);
    sideways.crossVectors(direction, UP).normalize();
    pose.fov = fov;
    pose.position.copy(direction).multiplyScalar(-38).addScaledVector(UP, beside ? 6.5 : 10).addScaledVector(sideways, -11 * beside);
    pose.target.copy(direction).multiplyScalar(HUNG * 0.7);
    // Sunlight from over the reader's shoulder, so the telescope is not a
    // silhouette.
    kit.light({ sunIntensity: 3.4, fill: 0.55, sky: 0.3 });
    kit.aimSun(light.copy(direction).multiplyScalar(-0.5).addScaledVector(UP, 0.7).addScaledVector(sideways, -0.6).normalize());
  }
  // The chapter's picture, opening as the chapter does; the rest put away.
  // The telescope stands on the card's side of the picture, or, on a phone,
  // under it.
  const cardSide = (state) => (kit.wide ? (state.side === 'right' ? 1 : -1) : 0);
  function hang(name, shown, mix, state) {
    for (const picture of Object.values(pictures)) picture.wanted = picture.name === name ? shown : 0;
    const picture = pictures[name];
    picture.material.uniforms.uMix.value = mix;
    look(picture.direction, 35, cardSide(state));
    scope.visible = kit.wide;
    if (kit.wide) kit.fit(picture.corners);
    else {
      // A phone has too little room between the clock and the card for the
      // telescope as well: the picture gets six tenths of the width.
      const halfWidth = Math.tan((pose.fov * Math.PI) / 360) * kit.camera.aspect * 0.62;
      pose.position.copy(picture.direction).multiplyScalar(HUNG - WIDTH / 2 / halfWidth);
      pose.target.copy(picture.sheet.position);
    }
    return picture;
  }
  const monthOf = (day) => new Date(flight.msOf(day)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  // The last chapter turns from each picture to the next, in this order.
  const TOUR = ['pillars', 'jupiter', 'm100', 'deepfield'];
  const TOUR_LABELS = { pillars: 'Eagle Nebula · 2014', jupiter: 'Jupiter · 1994', m100: 'Galaxy M100 · 1993', deepfield: 'Ultra Deep Field · 2004' };

  return {
    group,
    load(names = TARGET_NAMES) { for (const name of names) pictures[name].load(); },
    stand(model) { scope.add(model.clone(true)); },
    // Ease each picture in or out, and turn the telescope to where it looks.
    frame(dt, jump) {
      for (const picture of Object.values(pictures)) {
        const uniform = picture.material.uniforms.uShown;
        uniform.value = jump ? picture.wanted : uniform.value + (picture.wanted - uniform.value) * Math.min(1, dt * 4);
        picture.sheet.visible = uniform.value > 0.004;
      }
      turned.setFromUnitVectors(UP, aim);
      if (jump) scope.quaternion.copy(turned); else scope.quaternion.slerp(turned, Math.min(1, dt * 2.2));
    },
    chapters: {
      flaw: {
        play(p, state) {
          const day = chapterDay.flaw(p), picture = hang('m100', smooth(0.05, 0.3, p), 0, state);
          kit.setClock(formatDate(flight.msOf(day)), 'Galaxy M100 · ' + TARGETS.m100.far, 'Original camera · 27 November 1993');
          if (kit.wide) place('s-m100', 'M100 · before the repair', picture.top, { cls: 'is-event', dx: 12, dy: 12 });
        },
      },
      fix: {
        play(p, state) {
          const day = chapterDay.fix(p), mix = smooth(0.38, 0.62, p), picture = hang('m100', 1, mix, state);
          kit.setClock(formatDate(flight.msOf(day)), 'Galaxy M100 · ' + TARGETS.m100.far, mix < 0.5 ? 'Original camera · 27 November 1993' : 'New camera · 31 December 1993');
          if (kit.wide) place('s-m100', mix < 0.5 ? 'M100 · before the repair' : 'M100 · after the repair', picture.top, { cls: mix < 0.5 ? 'is-event' : 'is-craft', dx: 12, dy: 12 });
        },
      },
      jupiter: {
        play(p, state) {
          const day = chapterDay.jupiter(p), picture = hang('jupiter', smooth(0.1, 0.35, p), 0, state);
          kit.setClock(formatDate(flight.msOf(day)), 'Jupiter · <b>' + whole(data.jupiter1994.km / 1e6) + '</b> million km away on 22 July', 'the day this picture was taken');
          if (kit.wide) place('s-jupiter', 'Jupiter · 22 July 1994', picture.top, { cls: 'is-craft', dx: 12, dy: 12 });
        },
      },
      deepfield: {
        play(p, state) {
          const day = chapterDay.deepfield(p), picture = hang('deepfield', smooth(0.1, 0.35, p), 0, state);
          kit.setClock(monthOf(day), 'A patch a tenth as wide as the full Moon', 'More than eleven days of looking');
          if (kit.wide) place('s-deep', 'Hubble Ultra Deep Field', picture.top, { cls: 'is-craft', dx: 12, dy: 12 });
        },
      },
      pillars: {
        play(p, state) {
          const mix = smooth(0.5, 0.74, p), picture = hang('pillars', smooth(0.1, 0.35, p), mix, state);
          kit.setClock(mix < 0.5 ? 'September 2014' : formatDate(flight.msOf(DAYS.webb)), 'Eagle Nebula · ' + TARGETS.pillars.far, mix < 0.5 ? 'Hubble · visible light' : 'Webb · infrared light');
          if (kit.wide) place('s-pillars', mix < 0.5 ? 'Hubble · 2014' : 'Webb · 2022', picture.top, { cls: mix < 0.5 ? 'is-craft' : 'is-event', dx: 12, dy: 12 });
        },
      },
      taught: {
        clock: false,
        play(p, state) {
          // Leg by leg round the sky, with a pause at each picture.
          const along = Math.min(TOUR.length - 1.0001, p * (TOUR.length - 1)), leg = Math.floor(along);
          const a = pictures[TOUR[leg]].direction, b = pictures[TOUR[leg + 1]].direction;
          const angle = a.angleTo(b), t = smooth(0.12, 0.88, along - leg);
          toward.copy(a).multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle)).normalize();
          for (const picture of Object.values(pictures)) {
            picture.wanted = 1;
            picture.material.uniforms.uMix.value = picture.name === 'm100' ? 1 : 0;
          }
          look(toward, kit.wide ? 50 : 62, cardSide(state));
          scope.visible = true;
          for (const name of TOUR) place('s-tour-' + name, TOUR_LABELS[name], pictures[name].top, { cls: 'is-craft', dx: 12, dy: 12, rank: 4 });
          // Only the stars well inside the frame are named: a name hung on
          // a star at the edge would be cut off.
          kit.camera.getWorldDirection(facing);
          for (const star of named) if (star.toward.dot(facing) > 0.955) place('s-star-' + star.name, star.name, star.at, { cls: 'is-dim', dx: 8, dy: 6, rank: 1 });
        },
      },
    },
  };
}

// What the telescope's foil and metal reflect: black sky with one bright
// quarter and the blue of the Earth below. Nothing here is a perfect
// mirror; it keeps the silver from drawing black.
function spaceSky(kit) {
  const sky = kit.canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#0b0e16'; g.fillRect(0, 0, w, h);
    const sun = g.createRadialGradient(w * 0.3, h * 0.3, 0, w * 0.3, h * 0.3, w * 0.34);
    sun.addColorStop(0, 'rgba(255,250,240,0.95)'); sun.addColorStop(0.4, 'rgba(214,220,236,0.4)'); sun.addColorStop(1, 'rgba(120,130,160,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    const below = g.createLinearGradient(0, h * 0.55, 0, h);
    below.addColorStop(0, 'rgba(50,80,140,0)'); below.addColorStop(1, 'rgba(70,110,190,0.7)');
    g.fillStyle = below; g.fillRect(0, 0, w, h);
  });
  sky.mapping = kit.THREE.EquirectangularReflectionMapping;
  const pmrem = new kit.THREE.PMREMGenerator(kit.renderer);
  const reflected = pmrem.fromEquirectangular(sky).texture;
  pmrem.dispose();
  sky.dispose();
  return (model) => model.traverse((node) => {
    if (!node.isMesh) return;
    const mirror = node.name === 'PrimaryMirror';
    const { metalness, roughness } = node.material;
    Object.assign(node.material, mirror
      ? { envMap: reflected, envMapIntensity: 1.5, metalness: 0.9, roughness: 0.14 }
      : { envMap: reflected, envMapIntensity: 0.8, metalness: Math.min(metalness, 0.5), roughness: Math.max(roughness, 0.5) });
  });
}

const STUDIO = { sun: [-14, 22, 16], target: [0, 0, 0], sunIntensity: 3.0, fill: 0.85, sky: 0.9 };

function buildCraft(kit, sky) {
  const craft = new kit.THREE.Group();
  // The model stands on its tail looking up; lean it across the screen, open
  // end toward the top right, as on the poster.
  craft.rotation.set(0.16, 0, -0.5);
  kit.scene.add(craft);
  craft.updateMatrixWorld();
  const dress = spaceSky(kit);
  kit.loadModel(ASSETS + 'hubble.glb', (gltf) => {
    dress(gltf.scene);
    sky.stand(gltf.scene);
    craft.add(gltf.scene);
    kit.addHotspots(gltf.scene, picker);
  });
  return craft;
}

function craftChapters(kit, craft) {
  const { anchors, orbit, drag, pose } = kit;
  const V = kit.THREE.Vector3;
  const local = (x, y, z) => craft.localToWorld(new V(x, y, z));
  // The model is 16.7 m from the back of the telescope to the tip of its
  // open lid, and 11 m across its solar panels.
  const CENTRE = local(0, 1.3, 0), ENDS = [local(0, 9.9, 1.9), local(0, -7, 0), local(5.6, 0, 0), local(-5.6, 0, 0)];
  const MOUTH = local(0.5, 19, 0.9), at = new V();
  // Opens on the side the poster shows.
  const FRONT = 0.55;
  const turning = (speed) => (kit.reduced ? 0 : kit.time * speed);
  return {
    hero: { phoneBack: 1.1, play(p) { orbit(CENTRE, FRONT + turning(0.05) + drag.yaw, 0.16 + drag.pitch, lerp(46, 42, p)); kit.fit(ENDS); } },
    craft: {
      phoneBack: 1.1,
      play(p) {
        const anchor = anchors.get(picker.selected);
        if (anchor && picker.parts.find((part) => part.key === picker.selected).inside) {
          // The mirrors are inside: look straight down the tube at them.
          anchor.getWorldPosition(at);
          pose.position.copy(MOUTH);
          pose.target.copy(at);
        } else if (anchor) {
          anchor.getWorldPosition(at);
          orbit(at, FRONT + 0.5 + drag.yaw, 0.24 + drag.pitch, 20);
        } else {
          orbit(CENTRE, FRONT + p * 2.6 + drag.yaw, 0.16 + drag.pitch, 44);
          kit.fit(ENDS);
        }
        kit.showHotspots();
      },
    },
    visits: {
      phoneBack: 1.1,
      play(p) {
        orbit(CENTRE, FRONT + 2.2 + p * 1.6 + turning(0.02) + drag.yaw, 0.1 + drag.pitch, 44);
        kit.fit(ENDS);
        drawHeight(lerp(HEIGHT_FROM, HEIGHT_TO, smooth(0.04, 0.85, p)));
      },
    },
    future: { phoneBack: 1.1, play(p) { orbit(CENTRE, FRONT + 3.6 + turning(0.03) + drag.yaw, -0.1, 46 * Math.pow(9, smooth(0.1, 1, p))); } },
  };
}

function startScene(kit) {
  const earth = buildEarth(kit);
  const sky = buildSky(kit);
  const craft = buildCraft(kit, sky);
  // Fetch each world, and each picture, a chapter early so it is there when
  // the cut lands.
  const AHEAD = {
    hero: [() => earth.load()], craft: [() => earth.load()], deploy: [() => earth.load()],
    above: [() => sky.load(['m100'])], flaw: [() => sky.load(['m100', 'jupiter'])], fix: [() => sky.load(['m100', 'jupiter'])],
    jupiter: [() => sky.load(['jupiter', 'deepfield'])], deepfield: [() => sky.load(['deepfield', 'pillars'])], visits: [() => sky.load(['pillars'])],
    pillars: [() => sky.load()], taught: [() => sky.load(), () => earth.load()], old: [() => earth.load()], today: [() => earth.load()],
  };
  let last = 0, lastStage = '';

  kit.run({
    sets: { craft: [craft], earth: [earth.group], sky: [sky.group] },
    chapters: { ...craftChapters(kit, craft), ...earth.chapters, ...sky.chapters },
    studio: STUDIO,
    onChapter(chapter) {
      // Labels and the clock get a dark backing over the pictures and
      // over the Earth.
      document.body.classList.toggle('on-picture', chapter.stage !== 'craft');
      for (const load of AHEAD[chapter.id] ?? []) load();
    },
    frame() {
      const dt = Math.max(0, kit.time - last), cut = kit.stage !== lastStage;
      last = kit.time; lastStage = kit.stage;
      // The sky set has the real stars; the kit's scattered ones stand down.
      kit.stars.points.visible = kit.stage !== 'sky';
      if (kit.stage === 'earth') earth.frame();
      if (kit.stage === 'sky') sky.frame(dt, cut || kit.reduced);
    },
  });
}

const kit = createMissionKit();
if (kit) startScene(kit);
