import { applyShadow, eclipseAngle, eclipseStage, moonPhase, ECLIPSE_SECONDS } from './eclipse.js?v=20261211-3';
import { createEclipseSky } from './eclipse-sky.js?v=20261211-3';

export function createEclipseStudy({
  scene, camera, cam, sim, sunDir, stars, earth, clouds, earthGroup, moon, moonRadius,
  canvas, setPlaying, sceneInsets, reducedMotion
}) {
  // With the teaching model's compressed distances, every full Moon
  // would enter Earth's shadow. Only the two replays model eclipses.
  const replay = { value: false };
  applyShadow(earth.material, sunDir, moon.position, moonRadius, replay);
  applyShadow(clouds.material, sunDir, moon.position, moonRadius, replay);
  applyShadow(moon.material, sunDir, earthGroup.position, 1, replay, true);
  const sky = createEclipseSky();
  scene.add(sky.mesh);

  const panel = document.getElementById('eclipse-panel');
  const buttons = panel.querySelectorAll('[data-observer]');
  const phase = document.getElementById('eclipse-stage');
  const progress = document.getElementById('eclipse-progress');
  const originalLabel = canvas.getAttribute('aria-label');
  let observer = 'space';
  let solar = false;
  let phases = false;
  let position = 0;
  let rotation = 0;
  let fittedDistance = null;
  let viewScale = 1;
  let closeDistance = 5.5;

  // Keep the sky clear of the viewer on short phones. Preserve manual
  // zoom when rotating the device or collapsing the information panel.
  function fitView() {
    if (panel.hidden) return;
    const width = window.innerWidth, height = window.innerHeight;
    const { left, right, bottom } = sceneInsets;
    const openWidth = Math.max(1, width - left - right);
    panel.style.setProperty('--eclipse-shift', (left - right) / 2 + 'px');
    panel.style.maxWidth = Math.max(240, openWidth - 16) + 'px';
    const rect = panel.getBoundingClientRect();
    const top = rect.right < width / 2 ? rect.top : rect.bottom;
    const room = Math.max(45, Math.min(height / 2 - top, bottom - height / 2, openWidth / 2) - 14);
    const focalLength = height / (2 * Math.tan(camera.fov * Math.PI / 360));
    if (phases) {
      closeDistance = Math.max(4.2, Math.hypot(1, focalLength / room));
      return;
    }
    closeDistance = Math.max(5.5, 3.2 * height / width, Math.hypot(1, focalLength / room));
    viewScale = Math.min(1, room / (Math.min(width, height) * 0.18));
    // Include both ends of the Moon's path in the initial orbital view.
    const fit = solar ? Math.max(7.5, 5.9 * height / openWidth) : Math.max(8.6, 7.5 * height / openWidth);
    const next = Math.max(fit, (solar ? 1.84 : 1.63) * height / room);
    if (fittedDistance === null || cam.distanceTarget === fittedDistance) {
      cam.distanceTarget = next;
      if (reducedMotion.matches) cam.distance = next;
    }
    fittedDistance = next;
  }
  window.addEventListener('space:scene-metrics', fitView);

  function selectView(name) {
    observer = name;
    const fixed = name !== 'space';
    const onEarth = name === 'earth';
    sky.mesh.visible = fixed && !phases && (onEarth || !solar);
    stars.visible = !sky.mesh.visible;
    earthGroup.visible = !fixed || (solar && !onEarth);
    document.body.classList.toggle('surface-view', fixed);
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.observer === name));
    }
    const description = phases ? 'The Moon seen from Earth'
      : (solar ? 'Solar' : 'Lunar') + ' eclipse seen from ' + (onEarth ? 'Earth' : 'the Moon');
    canvas.setAttribute('aria-label', fixed ? description : originalLabel);
  }

  function selectPreset(name) {
    phases = name === 'phases';
    replay.value = name === 'solar' || name === 'lunar';
    panel.hidden = !phases && !replay.value;
    panel.setAttribute('aria-label', phases ? 'Lunar phases viewer' : 'Eclipse viewer');
    panel.querySelector('[data-observer="moon"]').hidden = phases;
    progress.parentNode.hidden = phases;
    solar = name === 'solar';
    selectView('space');
    if (panel.hidden) return;
    if (phases) { fitView(); return; }

    position = reducedMotion.matches ? 0.5 : 0;
    rotation = sim.earthRotation;
    sim.sunLongitude = Math.PI;
    sim.moonNodeLongitude = 0;
    setPlaying(!reducedMotion.matches);
    cam.azimuthTarget = solar ? -1.33 : -0.73;
    cam.elevationTarget = solar ? 0.36 : 0.24;
    fittedDistance = null;
    fitView();
    cam.target.set(solar ? -2.4 : 1.25, 0, 0);
    if (reducedMotion.matches) {
      cam.azimuth = cam.azimuthTarget;
      cam.elevation = cam.elevationTarget;
    }
  }

  for (const button of buttons) {
    button.addEventListener('click', () => selectView(button.dataset.observer));
  }
  function seek(value) {
    setPlaying(false);
    position = value;
  }
  progress.addEventListener('input', () => seek(progress.valueAsNumber / 1000));
  document.getElementById('eclipse-peak').addEventListener('click', () => seek(0.5));

  function advance(dt) {
    if (sim.playing) {
      if (position >= 1) position = 0;
      position = Math.min(1, position + dt * sim.speed / ECLIPSE_SECONDS);
      if (position === 1) setPlaying(false);
    }
    sim.moonPhaseAngle = -eclipseAngle(solar, position);
    sim.earthRotation = rotation + (position - 0.5) * 0.58;
  }

  function frame() {
    const fixed = observer !== 'space';
    const onEarth = observer === 'earth';
    moon.visible = !fixed || (!solar && onEarth);
    if (phases) {
      if (fixed) aimAtBody(onEarth);
      return;
    }
    const offset = Math.hypot(moon.position.y, moon.position.z);
    const stage = eclipseStage(solar, offset, Math.abs(moon.position.x), moonRadius, observer);
    if (phase.textContent !== stage) phase.textContent = stage;
    const value = Math.round(position * 1000);
    if (progress.valueAsNumber !== value) progress.value = String(value);
    const label = Math.round(position * 100) + '%, ' + stage;
    if (progress.getAttribute('aria-valuetext') !== label) progress.setAttribute('aria-valuetext', label);
    if (!fixed) return;

    if (sky.mesh.visible) sky.update(solar, onEarth, moon.position, moonRadius, viewScale);
    aimAtBody(onEarth);
  }

  function aimAtBody(onEarth) {
    // Magnify the body along the actual line of sight without changing
    // the shared camera's field of view or the visitor's orbital pose.
    const target = onEarth ? moon.position : earthGroup.position;
    const distance = (onEarth ? moonRadius : 1) * closeDistance;
    camera.position.copy(moon.position).setLength(onEarth ? -distance : distance).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  return {
    selectPreset, advance, frame,
    get phaseName() { return moonPhase(moon.position, sunDir.value); },
    get active() { return replay.value; },
    get fixed() { return observer !== 'space'; }
  };
}
