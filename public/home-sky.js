import { createFrameLoop } from './frame-loop.js?v=20261227-1';

// The captured globe and the opening camera share their pose. Positions in
// the preview are in apparent Earth radii, with +Y up and +Z toward the eye.
export const HOME_VIEW = { azimuth: -0.85, elevation: 0.2, distance: 3.08 };

export function moonPass(time, wide) {
  const angle = time * Math.PI / 38 - 0.38;
  const lean = wide ? 0.42 : 0.96;
  const major = 1.51 * Math.cos(angle), minor = 0.35 * Math.sin(angle);
  return {
    x: -major * Math.cos(lean) - minor * Math.sin(lean),
    y: major * Math.sin(lean) - minor * Math.cos(lean),
    z: Math.sin(angle) * 1.47,
    radius: 0.17 + 0.022 * Math.sin(angle)
  };
}

function surface(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

async function pixels(path, width) {
  const image = new Image();
  image.fetchPriority = 'low';
  image.src = path;
  await image.decode();
  const ctx = surface(width, width / 2);
  ctx.drawImage(image, 0, 0, width, width / 2);
  return ctx.getImageData(0, 0, width, width / 2).data;
}

// Project the near hemisphere of the lunar map onto a sphere, with light
// from the same side as on the Earth preview.
function lunarDisc(map) {
  const ctx = surface(144);
  const disc = ctx.createImageData(144, 144);
  for (let i = 0; i < 144 * 144; i++) {
    const x = (i % 144 + 0.5) / 72 - 1;
    const y = 1 - (Math.floor(i / 144) + 0.5) / 72;
    const r2 = x*x + y*y;
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2);
    const u = Math.floor(512 * (0.5 + Math.atan2(x, z) / (2 * Math.PI)));
    const v = Math.floor(256 * Math.acos(y) / Math.PI);
    const light = 0.1 + 1.25 * Math.sqrt(Math.max(0, z * 0.74 - x * 0.66 - y * 0.15));
    for (let c = 0; c < 3; c++) disc.data[4*i+c] = map[4*(v*512+u)+c] * light;
    disc.data[4*i+3] = 255;
  }
  ctx.putImageData(disc, 0, 0);
  return ctx.canvas;
}

// Cache the spherical projection once. The wind varies by latitude and
// advects the cloud map at fractional texels without moving the ground.
function cloudLayer(map, size) {
  const ctx = surface(size);
  const frame = ctx.createImageData(size, size);
  const longitude = new Float32Array(size * size);
  const row = new Uint32Array(size * size);
  const opacity = new Float32Array(size * size);
  const speed = new Float32Array(size * size);
  for (let i = 0; i < size*size; i++) {
    const x = (2*(i % size) + 1) / size - 1;
    const y = 1 - (2*Math.floor(i / size) + 1) / size;
    const r2 = x*x + y*y;
    if (r2 >= 1) continue;
    const z = Math.sqrt(1 - r2);
    const light = 0.74*z - 0.66*x - 0.15*y;
    if (light <= 0) continue;
    longitude[i] = 512 * (0.85 + Math.atan2(x, z) / (2 * Math.PI));
    row[i] = Math.floor(256 * Math.acos(y) / Math.PI) * 512;
    speed[i] = 0.48 + 0.3*Math.cos(11*y) + 0.15*Math.sin(23*y);
    opacity[i] = 0.21 * Math.min(1, light * 2) * Math.min(1, z * 5);
    frame.data[4*i] = frame.data[4*i+1] = frame.data[4*i+2] = 255;
  }
  return time => {
    for (let i = 0; i < opacity.length; i++) {
      if (!opacity[i]) continue;
      const x = longitude[i] - speed[i] * time;
      const a = Math.floor(x);
      const left = map[4*(row[i] + (a & 511))];
      const right = map[4*(row[i] + ((a+1) & 511))];
      frame.data[4*i+3] = (left + (right - left) * (x - a)) * opacity[i];
    }
    ctx.putImageData(frame, 0, 0);
    return ctx.canvas;
  };
}

function polarLights(ctx, time) {
  const intensity = Math.max(0, Math.cos((time - 5) * Math.PI / 18));
  if (!intensity) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 160; i++) {
    const f = i / 160;
    const wave = Math.sin(19*f + time*0.4) + 0.35*Math.sin(49*f - time*0.65);
    const base = 0.965 + 0.014*wave;
    const angle = 0.23 + f * 0.58;
    const x = Math.sin(angle), y = -Math.cos(angle);
    const length = 0.095 + 0.026*Math.sin(23*f + time*0.6);
    ctx.globalAlpha = intensity * Math.sin(Math.PI*f) ** 2 * (0.42 + 0.13*wave + 0.08*Math.sin(161*f));
    const ray = ctx.createLinearGradient(x*base, y*base, x*(base+length), y*(base+length));
    ray.addColorStop(0, 'transparent');
    ray.addColorStop(0.24, '#44ffc3');
    ray.addColorStop(0.66, '#5968ac88');
    ray.addColorStop(1, 'transparent');
    ctx.strokeStyle = ray;
    ctx.lineWidth = 0.005;
    ctx.beginPath();
    ctx.moveTo(x*base, y*base);
    ctx.lineTo(x*(base+length), y*(base+length));
    ctx.stroke();
  }
  ctx.restore();
}

export async function animateHome(viewport, signal, reportPose) {
  const [lunar, clouds] = await Promise.all([
    pixels('assets/moon/color-1k.webp', 512),
    pixels('assets/earth/cloud-cover-1k.webp', 512)
  ]);
  if (signal.aborted) return;
  const layer = document.createElement('canvas');
  layer.className = 'home-sky';
  layer.setAttribute('aria-hidden', 'true');
  const ctx = layer.getContext('2d');
  const moon = lunarDisc(lunar);
  const cloudFrame = cloudLayer(clouds, viewport.clientHeight < 300 ? 160 : 320);
  viewport.append(layer);
  let wide, radius, time = 0;
  function resize() {
    const { width, height } = viewport.getBoundingClientRect();
    wide = width > 1.45 * height || window.innerWidth < 960;
    const span = Math.min(width, height);
    layer.style.width = layer.style.height = span * 1.55 + 'px';
    layer.width = layer.height = Math.min(1400, Math.round(span * 1.55 * devicePixelRatio));
    radius = layer.width * 0.416 / 1.55;
  }
  resize();
  const size = new ResizeObserver(resize);
  size.observe(viewport);
  const loop = createFrameLoop((now, dt) => {
    time += dt;
    ctx.setTransform(radius, 0, 0, radius, layer.width/2, layer.height/2);
    ctx.clearRect(-2, -2, 4, 4);
    const moonPose = moonPass(time, wide);
    reportPose(moonPose);
    const { x, y, z, radius: r } = moonPose;
    function drawMoon() { ctx.drawImage(moon, x-r, -y-r, 2*r, 2*r); }
    if (z < 0) {
      drawMoon();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(0, 0, 1.005, 0, 2*Math.PI);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(cloudFrame(time), -1, -1, 2, 2);
    polarLights(ctx, time);
    if (z >= 0) drawMoon();
  }, { fps: 20, element: viewport });
  signal.addEventListener('abort', () => {
    loop.dispose();
    size.disconnect();
  }, { once: true });
}

export function openingView(progress, initialScale) {
  const t = progress * progress * (3 - 2 * progress);
  const distance = HOME_VIEW.distance + (8.5 - HOME_VIEW.distance) * t;
  // Interpolate apparent size, so even a very small phone preview can
  // open into a larger view while the camera pulls away from Earth.
  const start = initialScale / Math.sqrt(HOME_VIEW.distance ** 2 - 1);
  const end = 1 / Math.sqrt(8.5 ** 2 - 1);
  const zoom = (start + (end - start) * t) * Math.sqrt(distance ** 2 - 1);
  return { t, distance, zoom, azimuth: HOME_VIEW.azimuth + (-0.3 - HOME_VIEW.azimuth) * t };
}

export function openObservatory(cam, camera, moon, sim, insets, moonPose, reducedMotion) {
  const preview = document.querySelector('#loader .observatory-viewport:not(.static-preview)');
  if (!preview) return null;
  if (reducedMotion.matches) {
    preview.remove();
    return null;
  }
  const box = preview.getBoundingClientRect();
  const loader = preview.parentNode;
  const events = new AbortController();
  let elapsed = 0, orbit;
  document.body.classList.add('is-arriving');
  // The preview was rendered 25.62 s into the slow rotation on the deck.
  sim.time = 25.62;
  sim.earthRotation = 3.492;
  if (moonPose) sim.moonPhaseAngle = moonPose.x < 0 ? -1.6 : -0.7;

  function finish() {
    events.abort();
    preview.remove();
    camera.zoom = 1;
    camera.clearViewOffset();
    moon.scale.setScalar(1);
    document.body.classList.remove('is-arriving');
    document.body.classList.add('study-arrived');
    setTimeout(() => document.body.classList.remove('study-arrived'), 500);
  }
  for (const type of ['resize', 'pointerdown', 'keydown', 'wheel']) {
    window.addEventListener(type, finish, { signal: events.signal, passive: true });
  }
  reducedMotion.addEventListener('change', finish, { signal: events.signal });

  return {
    get active() { return !events.signal.aborted; },
    frame(dt) {
      if (loader.classList.contains('loader-failed')) { finish(); return; }
      if (loader.classList.contains('hidden')) elapsed += dt;
      const progress = Math.min(1, Math.max(0, (elapsed - 0.28) / 1.45));
      const { t, distance, zoom, azimuth } = openingView(progress, Math.min(box.width, box.height) / innerHeight);
      cam.distance = cam.distanceTarget = distance;
      cam.azimuth = cam.azimuthTarget = azimuth;
      cam.update(dt);
      if (progress === 1) { finish(); return; }

      const x = box.left + box.width / 2 - innerWidth / 2;
      const y = box.top + box.height / 2 - innerHeight / 2;
      camera.zoom = zoom;
      camera.setViewOffset(innerWidth, innerHeight, -x * (1-t) - (insets.left - insets.right) / 2 * t,
        -y * (1-t) - (insets.promptShift || 0) * t, innerWidth, innerHeight);

      if (moonPose) {
        // Match the preview in the initial camera plane, then open the
        // compressed orbit to the study's inclined, eccentric path.
        const {x, y, z, radius} = moonPose;
        const scale = (HOME_VIEW.distance - z) / Math.sqrt(HOME_VIEW.distance ** 2 - 1);
        if (!orbit) {
          // Sweep around the globe even if the Moon starts on the near side.
          const start = moon.position.clone().set(x*scale, y*scale, z).applyQuaternion(camera.quaternion);
          const axis = camera.quaternion.clone().setFromUnitVectors(start.clone().normalize(), moon.position.clone().normalize());
          const turn = axis.clone();
          orbit = fraction => {
            const distance = start.length() + fraction * (moon.position.length() - start.length());
            moon.position.copy(start).applyQuaternion(turn.identity().slerp(axis, fraction)).setLength(distance);
          };
        }
        orbit(t);
        moon.scale.setScalar(1 + (radius*scale / moon.geometry.parameters.radius - 1) * (1-t));
        moon.lookAt(0, 0, 0);
      }
    }
  };
}
