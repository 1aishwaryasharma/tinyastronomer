// The portrait uses a unit globe regardless of the tour's distance scale.
// Allow more vertical space for Saturn's oblique rings than for a globe.
export function cinemaDistance(world, fov, aspect, height = Infinity) {
  const rings = world.rings;
  const extent = rings ? 2.4 : world.axesKm ? world.axesKm[0] / world.radiusKm : 1;
  // Reserve 80 px below the globe for the controls on landscape phones.
  const globe = Math.max(0.48, Math.min(0.68, 1 - 160 / height));
  const diameter = Math.min(aspect * (rings ? 0.94 : 0.82), rings ? globe * 1.56 : globe);
  return extent / Math.sin(Math.atan(diameter * Math.tan(fov * Math.PI / 360)));
}

export function createCinemaShot(cam, camera, world, pose) {
  cam.target.copy(world.holder.position);
  cam.azimuth = cam.azimuthTarget = pose.azimuth;
  cam.elevation = cam.elevationTarget = pose.elevation;
  const fittedDistance = () => cinemaDistance(world, camera.fov, camera.aspect, globalThis.innerHeight);
  let fit = fittedDistance();
  cam.distance = cam.distanceTarget = fit;
  let elapsed = 0;
  const arc = t => 1.32 * Math.sin(t * 0.025);

  return (dt) => {
    const nextFit = fittedDistance();
    if (fit !== nextFit) {
      cam.distanceTarget *= nextFit / fit;
      cam.distance *= nextFit / fit;
      fit = nextFit;
    }
    const near = world.rings ? 2.55 : 1.5;
    cam.distanceTarget = Math.min(fit * 3, Math.max(near, cam.distanceTarget));
    cam.distance = Math.max(near, cam.distance);
    if (!dt || cam.interacting) return;

    // Sweep through the sunlit side and back instead of lingering in darkness.
    // Apply just the change in angle so a manual turn stays in the shot.
    const turn = arc(elapsed + dt) - arc(elapsed);
    cam.azimuth += turn;
    cam.azimuthTarget += turn;
    world.mesh.rotation.y += dt * world.spinDir * world.spinVisual * 0.025;
    elapsed += dt;
  };
}

// A quiet sustained chord. Each voice swells on a different, slow cycle.
function ambientSound() {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  for (const [hz, depth, period] of [[110, 0.04, 19], [164.81, 0.03, 13], [220, 0.018, 17], [293.66, 0.012, 23], [329.63, 0.008, 31]]) {
    const voice = context.createOscillator();
    const volume = context.createGain();
    const swell = context.createOscillator();
    const range = context.createGain();
    voice.frequency.value = hz;
    volume.gain.value = range.gain.value = depth;
    swell.frequency.value = 1 / period;
    swell.connect(range).connect(volume.gain);
    voice.connect(volume).connect(master);
    voice.start();
    swell.start();
  }
  master.gain.setTargetAtTime(1, context.currentTime, 0.65);
  return {
    context,
    stop() {
      master.gain.setTargetAtTime(0, context.currentTime, 0.06);
      setTimeout(() => context.close(), 350);
    }
  };
}

export function createCinema({ cam, camera, canvas, showWorld, announce }) {
  const byId = id => document.getElementById(id);
  const launch = byId('btn-cinema');
  const panel = byId('cinema');
  const play = byId('cinema-play');
  const sound = byId('cinema-sound');
  const full = byId('cinema-full');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const classes = document.body.classList;
  let worlds, current, shot, savedCamera, events, idleTimer, music, playing;
  let nextIndex, fade;

  function wake() {
    classes.remove('cinema-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!panel.querySelector('button:focus-visible')) classes.add('cinema-idle');
    }, 3200);
  }

  function setPlaying(on) {
    playing = on;
    play.setAttribute('aria-pressed', String(on));
    play.title = on ? 'Pause motion' : 'Play motion';
  }

  function setSound(on) {
    if (music) music.stop();
    music = null;
    if (on) {
      try {
        music = ambientSound();
        resumeSound();
      } catch {
        announce('Ambient sound is unavailable.');
      }
    }
    sound.setAttribute('aria-pressed', String(!!music));
    sound.querySelector('span').textContent = music ? 'Sound on' : 'Sound off';
  }

  function resumeSound() {
    const active = music;
    active.context.resume().catch(() => {
      if (active !== music) return;
      setSound(false);
      announce('Ambient sound is unavailable.');
    });
  }

  function onVisibility() {
    if (document.hidden) music?.context.suspend();
    else {
      if (music) resumeSound();
      wake();
    }
  }

  function syncFullScreen() {
    full.setAttribute('aria-pressed', String(!!document.fullscreenElement));
    full.title = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
  }

  function frame(world) {
    current = world;
    const pose = showWorld(world);
    shot = createCinemaShot(cam, camera, world, pose);
    byId('cinema-type').textContent = world.dwarf ? 'Dwarf planet' : 'Planet ' + world.num;
    byId('cinema-name').textContent = world.name;
  }

  function step(direction) {
    nextIndex = (nextIndex + direction + worlds.length) % worlds.length;
    fade?.cancel();
    if (reducedMotion.matches) {
      frame(worlds[nextIndex]);
      return;
    }
    fade = canvas.animate([{ opacity: 1 }, { opacity: 0 }], 180);
    fade.onfinish = event => {
      if (event.target !== fade) return;
      frame(worlds[nextIndex]);
      fade = canvas.animate([{ opacity: 0 }, { opacity: 1 }], 420);
    };
  }

  function onKey(event) {
    wake();
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      exit();
    } else if (event.key === ' ' && event.target === canvas) {
      event.preventDefault();
      if (!event.repeat) setPlaying(!playing);
    }
  }

  function enter(collection, selected) {
    worlds = collection;
    nextIndex = worlds.indexOf(selected);
    savedCamera = { ...cam, target: cam.target.clone() };
    classes.add('is-cinematic');
    launch.setAttribute('aria-pressed', 'true');
    panel.hidden = false;
    setPlaying(!reducedMotion.matches);
    frame(selected);
    syncFullScreen();
    canvas.focus({ preventScroll: true });
    announce(selected.name + ' in cinema. Use the arrow keys to turn, Space to pause or play, Escape to exit.');

    events = new AbortController();
    const { signal } = events;
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'focusin']) {
      window.addEventListener(type, wake, { signal, passive: true });
    }
    window.addEventListener('keydown', onKey, { signal, capture: true });
    window.addEventListener('pagehide', exit, { signal });
    document.addEventListener('visibilitychange', onVisibility, { signal });
    document.addEventListener('fullscreenchange', syncFullScreen, { signal });
    reducedMotion.addEventListener('change', () => setPlaying(false), { signal });
    wake();
  }

  function exit() {
    if (!current) return;
    events.abort();
    fade?.cancel();
    fade = null;
    clearTimeout(idleTimer);
    if (document.fullscreenElement === document.body) document.exitFullscreen();
    setSound(false);
    current = null;
    showWorld(null);
    Object.assign(cam, savedCamera);
    classes.remove('is-cinematic', 'cinema-idle');
    panel.hidden = true;
    launch.setAttribute('aria-pressed', 'false');
    launch.focus({ preventScroll: true });
  }

  launch.hidden = false;
  sound.hidden = !window.AudioContext;
  full.hidden = !document.fullscreenEnabled;
  byId('cinema-exit').addEventListener('click', exit);
  byId('cinema-prev').addEventListener('click', () => step(-1));
  byId('cinema-next').addEventListener('click', () => step(1));
  play.addEventListener('click', () => setPlaying(!playing));
  sound.addEventListener('click', () => setSound(!music));
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.body.requestFullscreen();
    } catch {
      announce('Full screen is unavailable.');
    }
  });

  return {
    get active() { return !!current; },
    enter, exit,
    recenter() { frame(current); },
    update(dt) { shot(playing ? dt : 0); }
  };
}
