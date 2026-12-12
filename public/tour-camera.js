export const INNER_FRAME_PADDING = 1.75;
export const RELAXED_SYSTEM_RADII = 6.0;

export function advanceTrackedCoordinate(current, desired, previousDesired, blend, focusChanged) {
  const motionCompensated = focusChanged
    ? current
    : current + desired - previousDesired;
  return motionCompensated + (desired - motionCompensated) * blend;
}

export function updatedAutomaticDistance(
  currentDistance,
  previousAutomaticDistance,
  desiredAutomaticDistance,
  tolerance = 0.01
) {
  if (previousAutomaticDistance == null) return null;
  return Math.abs(currentDistance - previousAutomaticDistance) <= tolerance
    ? desiredAutomaticDistance
    : null;
}

export function limitingHalfFov(verticalFovDegrees, aspect) {
  const verticalHalfFov = verticalFovDegrees * Math.PI / 360;
  return Math.atan(Math.tan(verticalHalfFov) * Math.min(aspect, 1));
}

export function fitSphereDistance(radius, verticalFovDegrees, aspect, padding) {
  return radius * padding / Math.sin(limitingHalfFov(verticalFovDegrees, aspect));
}

export function sunAndPlanetFrame({
  aspect,
  planetRadius,
  separation,
  sunRadius,
  verticalFovDegrees
}) {
  const centerFromSun = (separation + planetRadius - sunRadius) * 0.5;
  return {
    distance: fitSphereDistance(
      (separation + planetRadius + sunRadius) * 0.5,
      verticalFovDegrees,
      aspect,
      INNER_FRAME_PADDING
    ),
    targetFraction: Math.max(0, Math.min(centerFromSun / separation, 1))
  };
}

export function relaxedPlanetDistance({
  aspect,
  hasRings,
  moonExtent,
  planetRadius,
  verticalFovDegrees
}) {
  const systemExtent = planetRadius * Math.max(
    RELAXED_SYSTEM_RADII,
    hasRings ? 2.4 : 0,
    moonExtent
  );
  const fitted = fitSphereDistance(systemExtent, verticalFovDegrees, aspect, 1.08);
  return Math.max(7, Math.min(fitted, 80));
}

// Longitude from the Sun, elevation above the orbit and fraction of the
// viewport height. Saturn's frame includes the full span of its rings.
const PORTRAITS = {
  mercury: { longitude: 0.85, elevation: 0.31, height: 0.40 },
  venus:   { longitude: -0.64, elevation: 0.24, height: 0.44 },
  earth:   { longitude: 0.80, elevation: 0.19, height: 0.46 },
  mars:    { longitude: -0.68, elevation: 0.34, height: 0.43 },
  jupiter: { longitude: 0.53, elevation: 0.12, height: 0.49 },
  saturn:  { longitude: 0.58, elevation: 0.20, height: 0.76 },
  uranus:  { longitude: -0.70, elevation: 0.42, height: 0.44 },
  neptune: { longitude: 0.64, elevation: 0.25, height: 0.45 }
};

export function planetView(key, orbitalAngle) {
  const pose = PORTRAITS[key];
  const sun = -Math.PI / 2 - orbitalAngle;
  if (key !== 'saturn') return { azimuth: sun + pose.longitude, elevation: pose.elevation };

  // The ring pole tilts toward -X. Approach the illuminated face and
  // turn away from the line of nodes to keep the gap around Saturn visible.
  const side = Math.cos(orbitalAngle) >= 0 ? 1 : -1;
  const turn = Math.cos(sun) >= 0 ? -side : side;
  return { azimuth: sun + turn * pose.longitude, elevation: side * pose.elevation };
}

export function portraitDistance(key, radius, fov, width, height, roomBelow, maxWidth = width) {
  const rings = key === 'saturn';
  const extent = radius * (rings ? 2.4 : 1);
  const diameter = Math.min(
    height * (key === 'sun' ? 0.59 : PORTRAITS[key].height),
    maxWidth,
    width * (rings ? 0.84 : 0.67),
    Math.max(45, roomBelow - 16) * (rings ? 2.5 : 2)
  );
  const halfAngle = Math.atan(diameter / height * Math.tan(fov * Math.PI / 360));
  return extent / Math.sin(halfAngle);
}

export function shortestTurn(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function ease(t) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

export function startArrival(cam, view, world, reducedMotion) {
  const origin = cam.target.clone();
  const azimuth = cam.azimuth;
  const turn = shortestTurn(view.azimuth - azimuth);
  const elevation = cam.elevation;
  const distance = cam.distance;
  const crossing = origin.distanceTo(world);
  const pullback = Math.max(0, crossing * 0.65 - distance);
  // Stay on the departure side of the orbital plane until the crossing
  // clears the Sun. A short recenter needs no overhead arc.
  const overhead = Math.sign(elevation || 1) * 0.76;
  const lift = ease(crossing / 10);
  let elapsed = 0;
  return (dt, destination, endDistance, orbitTravel) => {
    elapsed += dt;
    const t = reducedMotion ? 1 : Math.min(1, elapsed / 1.9);
    // Acquire the moving planet before the final push in. Logarithmic
    // distance makes the apparent diameter change smoothly across scales.
    const focus = ease(t / 0.72);
    const arc = Math.sin(Math.PI * t) ** 2;
    const approach = ease((t - 0.12) / 0.88);
    cam.target.lerpVectors(origin, destination, focus);
    cam.azimuth = cam.azimuthTarget = azimuth + turn * ease(t) - orbitTravel * focus;
    const pitch = elevation + (view.elevation - elevation) * ease(t);
    const clearance = lift * ease(t / 0.25) * (1 - ease((t - 0.55) / 0.45));
    cam.elevation = cam.elevationTarget = pitch + (overhead - pitch) * clearance;
    cam.distance = cam.distanceTarget = distance * (endDistance / distance) ** approach + pullback * arc;
    return t === 1;
  };
}

// At 1× show at most one simulated day per second and give the fastest
// moon at least six seconds per orbit, including retrograde Triton.
export function portraitRate(moons = []) {
  return moons.reduce((rate, moon) => Math.min(rate, Math.abs(moon.period) / 6), 1);
}
