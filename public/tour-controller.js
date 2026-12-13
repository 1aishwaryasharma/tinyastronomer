import { SPACE_DATA } from './data.js';
import { SUN_DISPLAY_R } from './tour-scale.js?v=20261211-3';
import {
  advanceTrackedCoordinate, planetView, portraitDistance, relaxedPlanetDistance,
  shortestTurn, startArrival, sunAndPlanetFrame, updatedAutomaticDistance, worldExtent
} from './tour-camera.js?v=20261211-3';

export const HOME_VIEW = Object.freeze({ azimuth: 0.5, elevation: 0.5 });
const DAYS_PER_SEC = 18;

export function createTourController({
  cam, camera, sim, comet, currentRadius, currentOrbit, sceneInsets, reducedMotion, viewport = window
}) {
  const pad = viewport.matchMedia('(max-width: 820px), (max-height: 520px) and (orientation: landscape)');
  const target = cam.target.clone();
  const previous = cam.target.clone();
  let stageTop = Infinity;
  let selected, portrait, view, arrival, automaticDistance;
  let followAzimuth = false;
  let focusChanged = true;
  let homeDistance = 42;

  function orbitAngle(world) {
    return world.phase0 + sim.timeDays / world.periodDays * Math.PI * 2;
  }

  function viewFor(world) {
    return planetView(world, () => orbitAngle(world));
  }

  function framedBody() {
    return portrait || sim.selected === 'sun';
  }

  function distanceRatio() {
    return framedBody() ? cam.distance / homeDistance : Infinity;
  }

  function hasWandered() {
    if (arrival) return false;
    const home = view ?? HOME_VIEW;
    return Math.abs(shortestTurn(cam.azimuthTarget - home.azimuth)) > 0.05
      || Math.abs(cam.elevationTarget - home.elevation) > 0.05
      || Math.abs(cam.distanceTarget / homeDistance - 1) > 0.08;
  }

  // Distance View keeps the Sun in the inner planets' frame and the
  // outer planets' moons in view. Dwarfs keep their system framing.
  function selectionFrame() {
    const aspect = camera.aspect, verticalFovDegrees = camera.fov;
    const planetRadius = selected ? currentRadius(selected) : SUN_DISPLAY_R;
    if (framedBody()) {
      const width = viewport.innerWidth - sceneInsets.left - sceneInsets.right;
      const height = viewport.innerHeight;
      const bottom = Math.min(stageTop, sceneInsets.bottom || height);
      // On phones the zoom buttons occupy 52 px along the right edge.
      const maxWidth = pad.matches ? Math.max(100, width - 112) : width;
      return { distance: portraitDistance(selected || SPACE_DATA.OTHER.sun, planetRadius,
        verticalFovDegrees, width, height, bottom - height / 2, maxWidth) };
    }
    if (!selected) return { distance: null };
    if (selected.au <= SPACE_DATA.BODIES.mars.au) {
      return sunAndPlanetFrame({
        aspect, planetRadius, verticalFovDegrees,
        separation: currentOrbit(selected), sunRadius: SUN_DISPLAY_R
      });
    }
    return { distance: relaxedPlanetDistance({
      aspect, planetRadius, verticalFovDegrees, extent: worldExtent(selected).system
    }) };
  }

  function boundedDistance(distance) {
    return distance == null ? null : Math.max(1.5, Math.min(distance, cam.maxDistance()));
  }

  function select(world, recenter = false) {
    const wasPortrait = !!portrait;
    selected = world;
    focusChanged = true;
    portrait = world && !world.dwarf && !sim.trueScale ? world : null;
    view = portrait ? viewFor(portrait) : null;
    followAzimuth = !!portrait;
    automaticDistance = boundedDistance(selectionFrame().distance);
    homeDistance = automaticDistance ?? (sim.selected === 'comet' ? 7 : sim.trueScale ? 640 : 42);
    if (portrait) {
      arrival = startArrival(cam, view, world.holder.position, reducedMotion);
      cam.distanceTarget = cam.distance;
      cam.azimuthTarget = cam.azimuth;
      cam.elevationTarget = cam.elevation;
      return;
    }
    arrival = null;
    cam.distanceTarget = homeDistance;
    if (wasPortrait || recenter) {
      cam.azimuthTarget += shortestTurn(HOME_VIEW.azimuth - cam.azimuthTarget);
      cam.elevationTarget = HOME_VIEW.elevation;
    }
    if (reducedMotion.matches) {
      cam.azimuth = cam.azimuthTarget;
      cam.elevation = cam.elevationTarget;
      cam.distance = cam.distanceTarget;
    }
  }

  function update(dt) {
    const { distance, targetFraction = 1 } = selectionFrame();
    const desired = boundedDistance(distance);
    const object = sim.selected === 'comet' ? comet : selected?.holder;
    if (object) target.copy(object.position).multiplyScalar(targetFraction);
    else target.set(0, 0, 0);

    if (arrival) {
      if (arrival(dt, target, desired)) {
        homeDistance = automaticDistance = desired;
        arrival = null;
      }
    } else {
      if (desired !== null) {
        homeDistance = desired;
        automaticDistance = updatedAutomaticDistance(cam.distanceTarget, automaticDistance, desired);
        if (automaticDistance != null) cam.distanceTarget = automaticDistance;
      }
      if (followAzimuth) cam.azimuth = cam.azimuthTarget = view.azimuth;
      const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 12);
      for (const axis of ['x', 'y', 'z']) {
        cam.target[axis] = advanceTrackedCoordinate(cam.target[axis], target[axis], previous[axis], blend, focusChanged);
      }
    }
    previous.copy(target);
    focusChanged = false;
  }

  return {
    select, update, hasWandered, orbitAngle, viewFor,
    setStageTop(top) { stageTop = top; },
    manualInput() {
      followAzimuth = false;
      if (!arrival) return;
      arrival = null;
      automaticDistance = null;
    },
    get portrait() { return portrait; },
    get arriving() { return !!arrival; },
    distanceRatio,
    get rate() {
      const isClose = distanceRatio() < 1.7;
      return portrait && (arrival || isClose) ? portrait.portraitRate : DAYS_PER_SEC;
    }
  };
}
