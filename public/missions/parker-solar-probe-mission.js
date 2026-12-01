/* Parker Solar Probe: what the page knows that needs no DOM and no 3D, so the
   tests can hold it to JPL Horizons and to the spacecraft model directly. */
import {
  AU_KM, LIGHT_KM_PER_SEC, indexAt, lerp, missionCalendar, planetPosition, smooth,
} from '../mission-orbits.js?v=20261121-2';

// `key` names a node in parker-solar-probe.glb, with a `Hotspot_<key>` anchor
// beside it. Each part here is one that Johns Hopkins APL's two labelled
// pictures of the spacecraft name and place
// (https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsRamFacing080218.jpg
// and …/PSP_InstrumentsAntiRamFacing080218.jpg), and whose anchor in the
// model sits where those pictures put it; the tests hold the anchors to
// that layout. The model also has a `WISPR` node, picked out by position
// alone. The pictures put the camera on the side of the body facing the
// direction of travel, and the dish on the side facing away; the model's
// piece sits beside the dish. That cannot be shown to be the camera, so
// the page does not point at it.
export const PARTS = [
  { key: 'HeatShield', label: 'Heat shield', title: 'The heat shield',
    text: 'A disc of carbon foam between two carbon sheets, more than two metres across and 11.4 centimetres thick, painted white on the side that faces the Sun. For all that it weighs only 73 kilograms.' },
  { key: 'SolarProbeCup', label: 'The cup', title: 'Solar Probe Cup',
    text: 'One of only two instruments that peek over the shield, out in the full glare of the Sun. It catches the solar wind as it arrives, counting the particles and clocking their speed. Its grids are tungsten, the metal that is hardest of all to melt: it stays solid up to 3,422 °C.' },
  { key: 'SolarArrays', label: 'Solar panels', title: 'Two solar panels',
    text: 'Each is about 1.1 metres long. They are drawn here spread out in the light. As the probe swings in towards the Sun they fold back into the shield’s shadow, until only a small part of each still catches the Sun.' },
  { key: 'CoolingSystem', label: 'Cooling system', title: 'The cooling system',
    text: 'The dark cone just behind the shield keeps the solar panels cool. It has pumps, radiators and about a gallon of water, 3.7 litres, to carry the heat away. The water is kept under pressure so that it does not boil.' },
  { key: 'ElectricAntennas', label: 'Whiskers', title: 'Electric field antennas',
    text: 'Four thin rods that stick out past the edge of the shield into full sunlight. They measure the electric field round the spacecraft and the waves that run through the solar wind.' },
  { key: 'MagnetometerBoom', label: 'Boom', title: 'Magnetometer boom',
    text: 'A long arm trailing behind, with three magnetic sensors along it. Their measurements helped to find the sudden flips in the Sun’s magnetic field called switchbacks.' },
  { key: 'HighGainAntenna', label: 'Dish', title: 'High-gain antenna',
    text: 'The dish that sends the science home. Round each close pass the probe is out of touch with Earth for days and works alone. It saves what it measures and sends it home later.' },
  { key: 'Bus', label: 'Body', title: 'The body',
    text: 'About a metre across, with the other instruments fixed to its sides. Small sensors on the body, along the edge of the shield’s shadow, watch for sunlight. If one sees any, the spacecraft turns itself to put it back in the dark without waiting for Earth.' },
];

// The Sun as the page draws it: `pole` is its spin axis (right ascension and
// declination, degrees, IAU) and `periodDays` one turn of its equator.
export const SUN = { name: 'the Sun', radiusKm: 695700, pole: [286.13, 63.87], periodDays: 25.38 };
// Venus turns backwards, once in 243 days.
export const VENUS = { name: 'Venus', radiusKm: 6051.8, pole: [272.76, 67.16], periodDays: -243.0185, color: 0xe6cf9a };
// The planets drawn in the wide views.
export const INNER = ['mercury', 'venus', 'earth'];
// How far above the Sun's surface, in solar radii, the mission found the
// edge of the corona on 28 April 2021 (NASA: "18.8 solar radii (around 8.1
// million miles) above the solar surface"; the discovery paper, Phys. Rev.
// Lett. 127, 255101: "13 million km above the photosphere"). Measured from
// the surface, so 19.8 radii from the Sun's centre.
export const CORONA_EDGE_RADII = 18.8;
// The record the probe broke 78 days after launch: Helios 2, 1976, in km
// from the Sun's surface (26.55 million miles).
export const OLD_RECORD_KM = 42.73e6;

// In millions of km, to three figures. The live figures are read off a
// curve through JPL's samples and, for Earth, off approximate elements:
// against Horizons they are out by up to about 17,000 km, which three
// figures never show (the tests check that).
export const threeFigures = (kmValue) => (kmValue / 1e6).toPrecision(3);

const norm3 = (row) => Math.hypot(row[1], row[2], row[3]);
// The first moment the samples in `rows` (from index `from` on) come within
// `limit` of the origin, in the rows' own units.
function firstWithin(rows, limit, from = 0) {
  for (let i = Math.max(1, from); i < rows.length; i++) {
    const a = norm3(rows[i - 1]), b = norm3(rows[i]);
    if (a > limit && b <= limit) return lerp(rows[i - 1][0], rows[i][0], (a - limit) / (a - b));
  }
  return null;
}

// `data` is trajectory.json.
export function createFlight(data) {
  const calendar = missionCalendar(data.epoch);
  const { dayOf, dayOn } = calendar;
  // Rows of [day, x, y, z, speed], spaced by angle round the Sun.
  const rows = data.path;
  const firstDay = rows[0][0], lastDay = rows[rows.length - 1][0];
  // The path between two samples is drawn as a straight chord, which cuts
  // inside the curve, and far from the Sun two samples can be nine days
  // apart. For figures, the position and speed are read off the smooth curve
  // through the four samples round the moment asked for.
  function at(day) {
    const i = indexAt(rows, day, (r) => r[0]);
    if (day <= rows[i][0] || i + 1 >= rows.length) return rows[i].slice();
    const near = [i - 1, i, i + 1, i + 2].filter((k) => k >= 0 && k < rows.length).map((k) => rows[k]);
    const out = [day, 0, 0, 0, 0];
    for (const row of near) {
      let weight = 1;
      for (const other of near) if (other !== row) weight *= (day - other[0]) / (row[0] - other[0]);
      for (let k = 1; k < 5; k++) out[k] += row[k] * weight;
    }
    return out;
  }
  const sunKm = (day) => norm3(at(day)) * AU_KM;

  const { perihelia, aphelia, venusFlybys, orbits, passes } = data;
  const R = data.sunRadiusKm;
  const predictedFromDay = data.tracking.predictedFromDay;
  const DAYS = {
    launch: data.launch.day,
    record: firstWithin(rows, (OLD_RECORD_KM + R) / AU_KM),
    venus: venusFlybys.map((flyby) => flyby.day),
    perihelia: perihelia.map((p) => p.day),
    // When perihelion 8's path came within 18.8 solar radii of the surface.
    corona: firstWithin(passes.first.path, (CORONA_EDGE_RADII + 1) * R),
    first: passes.first.closestDay,
    lastVenus: data.venus.closestDay,
    closest: passes.closest.closestDay,
  };

  // Which of the seven orbits the spacecraft was on: 0 before the first
  // Venus flyby, then the number of flybys behind it.
  const orbitOn = (day) => DAYS.venus.filter((flyby) => day >= flyby).length;

  // Where Parker Solar Probe is at a wall-clock moment. Its speed swings
  // sixteen-fold over each 88-day orbit, so nothing here stands still for
  // long. `ended` is true once the clock has run past the end of JPL's path,
  // when the figures are for its last day instead. `predicted` is true for
  // any moment after the last day of tracking JPL's path is fitted to: from
  // there on the path is a forecast, not a record of where the probe went.
  function live(ms) {
    const ended = dayOf(ms) > lastDay;
    const predicted = dayOf(ms) >= predictedFromDay;
    const day = Math.max(firstDay, Math.min(dayOf(ms), lastDay));
    const [, x, y, z, kmPerSec] = at(day);
    const earth = planetPosition('earth', calendar.msOf(day));
    const fromSun = Math.hypot(x, y, z) * AU_KM;
    const earthKm = Math.hypot(x - earth[0], y - earth[1], z - earth[2]) * AU_KM;
    const next = perihelia.find((p) => p.day > day) ?? null;
    const last = [...perihelia].reverse().find((p) => p.day <= day) ?? null;
    const far = aphelia.find((a) => last && a.day > last.day) ?? aphelia[aphelia.length - 1];
    return {
      ended, predicted, day, sunKm: fromSun, surfaceKm: fromSun - R, kmPerSec, earthKm, lightSeconds: earthKm / LIGHT_KM_PER_SEC,
      passes: last ? last.n : 0,
      next: next && { n: next.n, day: next.day, ms: calendar.msOf(next.day), inDays: next.day - day },
      // The slowest and fastest it goes on the orbit it is on.
      slowest: far.speed, fastest: (next ?? last).speed,
    };
  }

  // A closest pass plays with the pass itself in the middle of the chapter,
  // slowest there.
  const pass = (closestDay, before, after) => (p) => (p < 0.5
    ? lerp(closestDay - before, closestDay, smooth(0, 1, p * 2) * 0.4 + p * 2 * 0.6)
    : lerp(closestDay, closestDay + after, 1 - (smooth(0, 1, 2 - p * 2) * 0.4 + (2 - p * 2) * 0.6)));
  const HOUR = 1 / 24;
  // The mission day each dated chapter shows at scroll progress `p`.
  const chapterDay = {
    // From the first position JPL has, three quarters of an hour after
    // lift-off, past Venus and round the Sun for the first time.
    launch: (p) => lerp(firstDay, DAYS.perihelia[0] + 8, Math.min(1, p)),
    // Three more flybys and six more passes, up to the day before the corona.
    spiral: (p) => lerp(chapterDay.launch(1), DAYS.corona - 1.5, p),
    corona: pass(DAYS.first, 1.4, 1.1),
    tighter: (p) => lerp(DAYS.first + 1.6, DAYS.lastVenus - 0.4, p),
    venus: pass(DAYS.lastVenus, 1.6 * HOUR, 1.6 * HOUR),
    closest: pass(DAYS.closest, 1.4, 1.4),
    today: () => Math.max(DAYS.closest + 2, Math.min(dayOf(Date.now()), lastDay)),
  };

  return { ...calendar, rows, at, sunKm, firstDay, lastDay, predictedFromDay, DAYS, orbitOn, orbits, live, chapterDay };
}
