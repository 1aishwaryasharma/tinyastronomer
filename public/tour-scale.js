import { SPACE_DATA } from './data.js';

const EARTH_R_KM = SPACE_DATA.BODIES.earth.radiusKm;
export const SUN_DISPLAY_R = 3.4;

export function teachRadius(km) {
  return Math.max(0.30, Math.min(0.55 * (km / EARTH_R_KM) ** 0.4, 1.55));
}

export function teachOrbit(au) { return 6 + 6 * Math.sqrt(au); }
export function trueRadius(km) { return 0.5 * (km / EARTH_R_KM); }
export function trueOrbit(au) { return 14 * au; }
