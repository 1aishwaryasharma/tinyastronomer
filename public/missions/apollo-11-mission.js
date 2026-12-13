/* Apollo 11: what the page knows that needs no DOM and no 3D, so the tests
   can hold it to NASA's published record, to the terrain files and to the
   spacecraft model directly. */
import * as Astronomy from '../vendor/astronomy-engine/astronomy.min.js';
import { AU_KM, DAY_MS, LIGHT_KM_PER_SEC, lerp, missionCalendar, sampleRows, smooth } from '../mission-orbits.js?v=20261121-2';

const RAD = Math.PI / 180;
export const EARTH_RADIUS_KM = 6378.137;
// Mean radii, for the distance light has to cover between the two surfaces.
const EARTH_MEAN_KM = 6371.0;
export const MOON_RADIUS_KM = 1737.4;
// The Sun's distance during the flight (JPL Horizons, 16 to 24 July 1969:
// 152.07 to 151.95 million km), for the small difference between where the
// Sun stands seen from the Earth and seen from the Moon.
const SUN_KM = 1.52e8;
// The live Moon distance is shown to the nearest thousand kilometres: the
// calculation agrees with JPL Horizons to within 60 km (see the tests).
export const LIVE_KM_STEP = 1000;

/* ── Small vector kit, on [x, y, z] ── */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// `key` names a node in apollo.glb, with a `Hotspot_<key>` anchor beside it.
// The first four are the command ship, Columbia; the rest the lander, Eagle.
export const PARTS = [
  { key: 'CommandModule', label: 'Command module', title: 'The command module, Columbia',
    text: 'Home for three people for eight days, and the only part of the whole rocket that came back. It is a cone 3.9 metres across. Its wide, blunt end is a heat shield.' },
  { key: 'ServiceModule', label: 'Service module', title: 'The service module',
    text: 'The command module’s supply room: oxygen, water, electricity and the fuel for the big engine. It was let go 14 minutes before the command module reached the air, and broke up as it fell.' },
  { key: 'Engine', label: 'Main engine', title: 'The engine that had to work',
    text: 'It fired for six minutes to slow the spacecraft into orbit round the Moon, and two and a half days later for two and a half minutes to send it home. There was no spare.' },
  { key: 'Thrusters', label: 'Small jets', title: 'Steering jets',
    text: 'Sixteen small jets in four clusters turned the command ship and nudged it this way and that. Docking with the lander was done with these.' },
  { key: 'AscentStage', label: 'Lander cabin', title: 'Eagle’s cabin',
    text: 'The top half of the lander, where two astronauts flew down to the Moon and stayed for 21 and a half hours. Its windows are above and to either side of the hatch. It has its own engine, which lifted them off the Moon again.' },
  { key: 'Hatch', label: 'Hatch', title: 'The way out',
    text: 'A small square door at the front, below the windows. It opens onto a platform at the top of the ladder. A second hatch, in the roof, is where the lander joined the command ship.' },
  { key: 'Radar', label: 'Dishes', title: 'Radar and radio',
    text: 'The dishes and rods on the roof. One dish kept the lander in touch with Earth. The other was a radar that found the command ship again on the way back up.' },
  { key: 'DescentStage', label: 'Lander base', title: 'The half that stayed',
    text: 'The bottom half of the lander, wrapped in thin gold, orange and black sheets that shield it from heat and from specks of space dust. It holds the landing engine and its fuel. When the cabin flew off it served as the launch pad, and it is still standing on the Moon.' },
  { key: 'LandingEngine', label: 'Landing engine', title: 'The landing engine',
    text: 'An engine whose push could be turned up and down. It burned for twelve and a half minutes on the way down. When Eagle touched the ground there was fuel for 45 more seconds.' },
  { key: 'Legs', label: 'Legs', title: 'Four legs and footpads',
    text: 'Each leg ends in a dish nearly a metre wide, to keep the lander from sinking into the Moon’s dust. They sank only a few centimetres. The footpads on opposite legs of the real lander were 9.4 metres apart; this model’s legs are shorter.' },
  { key: 'Ladder', label: 'Ladder', title: 'Ladder and porch',
    text: 'Fixed to the front leg. At 02:56 UTC on 21 July 1969 the commander stepped off the footpad below it onto the Moon. A plaque on this leg reads: “We came in peace for all mankind.”' },
];
// The parts that stayed on the Moon when the cabin flew back up.
export const LEFT_BEHIND = ['DescentStage', 'LandingEngine', 'Legs', 'Ladder'];

// The recordings each chapter can play, as mission-audio.js takes them:
// `key` names audio/<key>.mp3, `text` is what the card says while it plays,
// `gain` tames the loud ones, and `at` is the scroll progress from which the
// story plays it by itself for a reader with sound on. All three are NASA's
// own excerpts of the mission's radio and launch commentary.
export const RECORDINGS = {
  launch: [
    { key: 'lift-off', label: 'Lift-off', gain: 0.6, at: 0.05,
      text: '<strong>16 July 1969.</strong> The last seconds of the countdown, then the launch commentator: “We have a lift-off, thirty-two minutes past the hour. Lift-off on Apollo 11.” Then: “Tower cleared.”' },
  ],
  touchdown: [
    { key: 'eagle-has-landed', label: 'The Eagle has landed', gain: 0.7, at: 0.8,
      text: '<strong>20 July 1969.</strong> From the Moon: “Houston, Tranquility Base here. The Eagle has landed.” Mission control answers: “Roger, Tranquility. We copy you on the ground. You got a bunch of guys about to turn blue. We’re breathing again. Thanks a lot.”' },
  ],
  surface: [
    { key: 'one-small-step', label: 'One small step', gain: 0.7, at: 0.12,
      text: '<strong>21 July 1969.</strong> The commander, standing on the footpad: “I’m going to step off the LM now.” Then, on the Moon: “That’s one small step for man, one giant leap for mankind.”' },
  ],
};

// The ground the page lands on, as tools/build-apollo-11-terrain.ts cut it
// from the Lunar Reconnaissance Orbiter's terrain model: two grids of
// heights in terrain.bin, one after the other, as 16-bit centimetres above
// the ground under the lander. Each covers `west` to `east` and `south` to
// `north`, in metres from the lander, with posts `step` metres apart.
// `lander` is where the orbiter's picture shows the descent stage standing,
// and `offEastM`, `offNorthM` how far that is from the place in the 1969
// record.
export const TERRAIN = {
  wide: { width: 264, height: 264, west: -1200, east: 912, south: -1056, north: 1056, step: 8, lowM: -39.2, highM: 26.1 },
  near: { width: 192, height: 192, west: -192, east: 192, south: -192, north: 192, step: 2, lowM: -10.5, highM: 5.4 },
  // The last approach looks north-east. Keep the southern foreground in
  // the 50 cm photograph as well as the entire moonwalk.
  detail: { west: -512, east: 512, south: -608, north: 416 },
  // The orbital view uses degrees of longitude and latitude.
  orbital: { west: 0, east: 64, south: -16, north: 48 },
  lander: { lat: 0.67414, lon: 23.4732, offEastM: 6.8, offNorthM: 1.9 },
};
// The two grids out of terrain.bin (an ArrayBuffer).
export function terrainGrids(buffer) {
  const all = new Int16Array(buffer), split = TERRAIN.wide.width * TERRAIN.wide.height;
  return { wide: all.subarray(0, split), near: all.subarray(split, split + TERRAIN.near.width * TERRAIN.near.height) };
}
// The height of the ground at a point, in metres above the ground under the
// lander. `heights` is one of the grids and `grid` its entry in TERRAIN.
export function groundAt(heights, grid, east, north) {
  const { width, height } = grid;
  const fx = Math.max(0, Math.min(width - 1, (east - grid.west) / grid.step - 0.5));
  const fy = Math.max(0, Math.min(height - 1, (grid.north - north) / grid.step - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const top = lerp(heights[y0 * width + x0], heights[y0 * width + x1], fx - x0);
  const bottom = lerp(heights[y1 * width + x0], heights[y1 * width + x1], fx - x0);
  return lerp(top, bottom, fy - y0) / 100;
}
// What the page marks on that ground, in metres east and north of the
// lander, read off the orbiter's 50 cm picture: the big crater Eagle was steered past, the small one the
// commander walked to, and the two instruments left behind, which show in it as a pair of
// bright dots.
export const PLACES = {
  boulders: { name: 'Big crater with boulders', east: 491, north: -89 },
  walkedTo: { name: 'Crater the commander walked to', east: 58, north: 6 },
  instruments: { name: 'Laser reflector and moonquake sensor', east: 1, north: -24 },
};
// The last stretch of the landing, which the page plays over the real
// ground, in seconds.
export const FINAL_SECONDS = 75;
// How far the small crater the commander walked to is from the lander, in
// metres: the farthest anyone went, by Apollo by the Numbers. The ring.
export const FARTHEST_WALK_M = 60;

// `data` is trajectory.json.
export function createFlight(data) {
  const calendar = missionCalendar(data.epoch);
  const { dayOf } = calendar;
  // Every event in the file is in seconds since range zero.
  const DAYS = Object.fromEntries(Object.entries(data.events).map(([name, seconds]) => [name, seconds / 86400]));
  const hours = (h) => h / 24, minutes = (m) => m / 1440;

  /* Where the Moon and the Sun were, from Earth's centre, and how the two
     bodies were turned. */
  const moonAt = (day) => sampleRows(data.moon, day).slice(1);
  const sunDirection = (day) => unit(sampleRows(data.sun, day).slice(1));
  // The same, seen from the Moon's centre: up to 0.15° different.
  const sunFromMoon = (day) => { const sun = sunDirection(day), moon = moonAt(day); return unit([0, 1, 2].map((i) => sun[i] * SUN_KM - moon[i])); };
  // A body's axes: toward longitude 0 on its equator, toward 90° east, and
  // its north pole.
  function moonAxes(day) {
    const row = sampleRows(data.moonAxes, day);
    const x = unit(row.slice(1, 4)), z = unit(row.slice(4, 7));
    return [x, cross(z, x), z];
  }
  function earthAxes(day) {
    const { prime, pole, radPerDay } = data.earth;
    const angle = radPerDay * day, c = Math.cos(angle), s = Math.sin(angle);
    const east = cross(pole, prime);
    const x = prime.map((v, i) => v * c + east[i] * s);
    return [x, cross(pole, x), pole];
  }
  // The direction of a place on a body, from its centre.
  const surface = (axes, lat, lon) => {
    const c = Math.cos(lat * RAD), a = c * Math.cos(lon * RAD), b = c * Math.sin(lon * RAD), z = Math.sin(lat * RAD);
    return [0, 1, 2].map((i) => axes[0][i] * a + axes[1][i] * b + axes[2][i] * z);
  };
  // The direction from Earth's centre of a place given by its latitude on
  // the map, which on the flattened Earth is a little more than its angle
  // from the equator at the centre.
  const onEarth = (day, lat, lon) => surface(earthAxes(day), Math.atan(Math.tan(lat * RAD) * (1 - 1 / 298.257) ** 2) / RAD, lon);
  // The landing site's own compass, in space: east, north and up.
  function siteFrame(day) {
    const axes = moonAxes(day), up = surface(axes, data.sites.landing.lat, data.sites.landing.lon);
    const east = unit(cross(axes[2], up));
    return { east, north: cross(up, east), up };
  }
  // The wide views turn with the Moon, so that it stays put on the right and
  // the path out and back draws its figure of eight. This is that frame at a
  // moment: x from Earth toward the Moon, z square to the Moon's orbit.
  function turning(day) {
    const moon = moonAt(day), ahead = sub(moonAt(day + 0.02), moonAt(day - 0.02));
    const x = unit(moon), z = unit(cross(moon, ahead));
    return [x, cross(z, x), z];
  }
  const inFrame = (frame, p) => [dot(p, frame[0]), dot(p, frame[1]), dot(p, frame[2])];

  /* The flight. `out` and `back` are from Earth's centre, `columbia` and
     `eagle` from the Moon's; each row is [day, x, y, z, km/s]. */
  const { out, back, columbia, eagle } = data;
  // Where the spacecraft with people aboard was, from Earth's centre, and
  // its speed relative to Earth, or to the Moon while in orbit round it.
  function at(day) {
    if (day <= DAYS.loiEnd) { const row = sampleRows(out, day); return { fromEarth: row.slice(1, 4), kmPerSec: row[4], near: 'earth' }; }
    if (day >= DAYS.teiEnd) { const row = sampleRows(back, day); return { fromEarth: row.slice(1, 4), kmPerSec: row[4], near: 'earth' }; }
    const row = sampleRows(columbia, day), moon = moonAt(day);
    return { fromEarth: [row[1] + moon[0], row[2] + moon[1], row[3] + moon[2]], kmPerSec: row[4], near: 'moon' };
  }

  // The trajectory rounds times to six decimals of a day and positions
  // to 10 m. End the drawn approach at the known site and exact event time.
  function finalApproach() {
    const touchdown = Number(DAYS.landing.toFixed(6));
    const rows = eagle.filter(([day]) => day >= DAYS.landing - (FINAL_SECONDS + 30) / 86400 && day < touchdown);
    const approach = rows.map(([day, x, y, z]) => {
      const { east, north, up } = siteFrame(day);
      const delta = [x, y, z].map((v, i) => 1000 * (v - up[i] * data.siteRadiusKm));
      return [day, dot(delta, east), dot(delta, north), Math.max(0, dot(delta, up))];
    });
    approach.push([DAYS.landing, 0, 0, 0]);
    return approach;
  }
  // True while a spacecraft in lunar orbit (a position from the Moon's
  // centre) is behind the Moon as seen from Earth, and out of radio contact.
  function hidden(fromMoon, day) {
    const line = unit(moonAt(day)), beyond = dot(fromMoon, line);
    if (beyond <= 0) return false;
    return norm([fromMoon[0] - line[0] * beyond, fromMoon[1] - line[1] * beyond, fromMoon[2] - line[2] * beyond]) < MOON_RADIUS_KM;
  }

  /* Right now: how far away the Moon is, and how long a flash of laser light
     takes to reach the reflector at Tranquility Base and come back. The
     Moon's distance is centre to centre (Astronomy Engine); the light is
     timed surface to surface with the Moon overhead, so it is a round
     figure. */
  function live(ms) {
    const moon = Astronomy.GeoMoon(new Date(ms));
    const km = Math.hypot(moon.x, moon.y, moon.z) * AU_KM;
    return {
      moonKm: km,
      laserSeconds: (2 * (km - EARTH_MEAN_KM - MOON_RADIUS_KM)) / LIGHT_KM_PER_SEC,
      yearsSince: (ms - calendar.msOf(DAYS.landing)) / (DAY_MS * 365.25),
    };
  }

  const clamp = (p) => Math.min(1, Math.max(0, p));
  // Stretches of a chapter, each [share of the scroll, first day, last day].
  const stages = (...parts) => (p) => {
    let from = 0;
    for (const [share, start, end] of parts) {
      if (p <= from + share) return lerp(start, end, clamp((p - from) / share));
      from += share;
    }
    return parts[parts.length - 1][2];
  };
  // The mission day each dated chapter shows at scroll progress `p`.
  const chapterDay = {
    // Twelve minutes to orbit, two and a half hours round the Earth, then
    // the six-minute burn for the Moon and the first half-hour of the climb.
    launch: (p) => stages([0.3, 0, DAYS.insertion], [0.45, DAYS.insertion, DAYS.ignition], [0.25, DAYS.ignition, DAYS.tli + minutes(35)])(clamp(p)),
    coast: (p) => lerp(DAYS.tli + minutes(35), DAYS.loi - hours(1.5), clamp(p)),
    // In behind the Moon, the braking burn, and once round.
    arrival: (p) => lerp(DAYS.loi - hours(1.5), DAYS.loiEnd + hours(2.2), clamp(p)),
    // Undocking and the long fall to 15 km, then the twelve minutes of the
    // powered descent, up to the last minute and a quarter.
    landing: (p) => stages([0.5, DAYS.undocking, DAYS.pdi], [0.5, DAYS.pdi, DAYS.landing - FINAL_SECONDS / 86400])(clamp(p)),
    touchdown: (p) => lerp(DAYS.landing - FINAL_SECONDS / 86400, DAYS.landing, smooth(0, 0.8, clamp(p))),
    surface: (p) => lerp(DAYS.firstStep - minutes(12), DAYS.hatchClosed, clamp(p)),
    alone: (p) => lerp(DAYS.hatchClosed, DAYS.lunarLiftoff - minutes(4), clamp(p)),
    // Up from the Moon and three and a half hours of catching up, then the
    // burn for home.
    home: (p) => stages([0.55, DAYS.lunarLiftoff - minutes(4), DAYS.redocking], [0.45, DAYS.redocking, DAYS.teiEnd + hours(1.5)])(clamp(p)),
    return: (p) => lerp(DAYS.teiEnd + hours(1.5), DAYS.entry - hours(1), clamp(p)),
    splashdown: (p) => stages([0.6, DAYS.entry - hours(1), DAYS.entry], [0.4, DAYS.entry, DAYS.splashdown])(clamp(p)),
    today: () => dayOf(Date.now()),
  };

  return {
    ...calendar, DAYS, out, back, columbia, eagle, finalApproach, moonAt, sunDirection, sunFromMoon, moonAxes, earthAxes, surface, onEarth, siteFrame, turning, inFrame,
    at, hidden, live, chapterDay,
  };
}

// 195 h 18 min 35 s → "8 days 3 h 18 min 35 s".
export function formatSpan(seconds) {
  const s = Math.round(seconds), pad = (n) => String(n).padStart(2, '0');
  return Math.floor(s / 86400) + ' days ' + Math.floor((s % 86400) / 3600) + ' h ' + pad(Math.floor((s % 3600) / 60)) + ' min ' + pad(s % 60) + ' s';
}
