/* New Horizons: what the page knows that needs no DOM and no 3D, so the tests
   can hold it to JPL Horizons and to the spacecraft model directly. */
import {
  AU_KM, LIGHT_KM_PER_SEC, lerp, missionCalendar, planetOrbit, planetPosition, sampleRows, smooth,
} from '../mission-orbits.js?v=20261121-2';

// `key` names a node in new-horizons.glb, with a `Hotspot_<key>` anchor
// beside it. Only parts whose place on the spacecraft the mission's own
// labelled drawings confirm are offered (see the README). The model also has
// `DustCounter` and `Thrusters` nodes; no drawing proves which pieces those
// are, so the page does not point at them.
export const PARTS = [
  { key: 'HighGainAntenna', label: 'Big dish', title: 'High-gain antenna',
    text: 'A dish 2.1 metres across that talks to Earth. From Pluto it could send only one or two kilobits each second, so the pictures and measurements from the flyby took fifteen months to come home.' },
  { key: 'RTG', label: 'Power', title: 'Nuclear battery',
    text: 'One generator that turns the heat of decaying plutonium into electricity: about 245 watts at launch, and about three and a half watts less every year. Sunlight where New Horizons met Pluto is about a thousand times weaker than at Earth.' },
  { key: 'LORRI', label: 'Telescope', title: 'LORRI, the long-range camera',
    text: 'A telescope with a black-and-white camera behind it and no moving parts: to aim it, the whole spacecraft turns. NASA says that in its sharpest pictures of Pluto each dot covers about 80 metres of ground.' },
  { key: 'Ralph', label: 'Colour camera', title: 'Ralph',
    text: 'The spacecraft’s main eyes. Ralph made the colour maps of Pluto and Charon, and its infrared sensor mapped the ices on Pluto’s ground: frozen nitrogen, methane, carbon monoxide and water.' },
  { key: 'Alice', label: 'Ultraviolet eye', title: 'Alice',
    text: 'It sees ultraviolet light, which human eyes cannot. Alice watched the Sun set behind Pluto and measured what the sunlight passed through on the way: the gases of Pluto’s air.' },
  { key: 'SWAP', label: 'Solar wind', title: 'SWAP',
    text: 'It catches the solar wind, the stream of fast particles flowing out from the Sun, and measured how that wind flows around Pluto. In July 2026 NASA reported that it was still measuring the wind, far beyond Pluto.' },
  { key: 'PEPSSI', label: 'Particles', title: 'PEPSSI',
    text: 'It weighs just 1.5 kilograms. It counts the fast particles escaping from Pluto’s air and clocks how quickly each one flies.' },
  { key: 'Bus', label: 'Body', title: 'The body',
    text: 'About the size of a grand piano, and 478 kilograms at launch with its fuel. It is wrapped in gold blankets like a vacuum flask, so the warmth of its own electronics keeps it at room temperature. There is no big engine: sixteen small thrusters around the body turn it, spin it and nudge its course.' },
];

// Jupiter and its four big moons as the page draws them: `pole` is the spin
// axis (right ascension and declination, degrees, IAU) and `periodDays` one
// turn about it. `rings` is Jupiter's main ring, in km from its centre
// (https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupringfact.html).
export const JUPITER = {
  name: 'Jupiter', radiusKm: 71492, pole: [268.057, 64.495], periodDays: 0.41354, color: 0xc9a27e,
  rings: [123000, 128940],
  moons: {
    io: { name: 'Io', color: 0xf2d66b }, europa: { name: 'Europa', color: 0xe8dcc0 },
    ganymede: { name: 'Ganymede', color: 0xb9a78f }, callisto: { name: 'Callisto', color: 0x8f8072 },
  },
};

// The Pluto system. Pluto and Charon keep the same faces toward each other
// and spin about the same axis, the IAU pole below, once every 6.3872 days.
// `encounterLongitude` is the middle of the face Pluto turned to the
// spacecraft, opposite Charon, where the heart is. Radii are in km; the four
// small moons are too small to draw as more than dots.
export const PLUTO = {
  name: 'Pluto', radiusKm: 1188.3, pole: [132.993, -6.163], periodDays: 6.3872, color: 0xcbb49a,
  charon: { name: 'Charon', radiusKm: 606, color: 0x9a9a9a },
  moons: {
    styx: { name: 'Styx', color: 0xc9cbd0 }, nix: { name: 'Nix', color: 0xdcdde2 },
    kerberos: { name: 'Kerberos', color: 0xb6b3b0 }, hydra: { name: 'Hydra', color: 0xdfe3ea },
  },
};
export const EARTH = { name: 'Earth', radiusKm: 6371 };
// The planets whose orbits the spacecraft crossed on the way out, in order.
export const CROSSED = ['mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

// `data` is trajectory.json.
export function createFlight(data) {
  const calendar = missionCalendar(data.epoch);
  const { dayOf, dayOn, msOf } = calendar;
  // One lookup over the mission: the cruise rows to 2015, then the thirty-day
  // rows. Each is [day, x, y, z, speed].
  const rows = data.cruise.concat(data.deep.slice(1));
  const firstDay = rows[0][0], lastDay = rows[rows.length - 1][0];
  const at = (day) => sampleRows(rows, day);
  const { encounter } = data;
  const closest = encounter.pluto.closestDay;
  // The end of the day the tracking data stop.
  const trackedToMs = Date.parse(data.trackedTo + 'T00:00:00Z') + 86400000;
  const DAYS = {
    launch: dayOn(2006, 1, 19, 19, 0),
    moonOrbit: data.departure.moonOrbitDay,
    jupiter: data.jupiter.closestDay,
    wake: dayOn(2014, 12, 6),
    pluto: closest,
    charon: encounter.charon.closestDay,
    home: dayOn(2016, 10, 25, 21, 48),
    // 05:33:22 UTC on New Year's Day 2019, from the mission's flyby solution
    // in Horizons (centre @2486958).
    arrokoth: data.arrokoth.meet.day,
  };

  // The day the spacecraft crossed a planet's orbit: when it was as far from
  // the Sun as that orbit is in the direction it was flying.
  function orbitCrossing(name) {
    const orbit = planetOrbit(name, msOf(DAYS.jupiter), 1440).map((p) => [Math.atan2(p[1], p[0]), Math.hypot(p[0], p[1])]);
    const gap = (row) => {
      const longitude = Math.atan2(row[2], row[1]);
      let nearest = orbit[0], least = Infinity;
      for (const point of orbit) {
        const apart = Math.abs(Math.atan2(Math.sin(point[0] - longitude), Math.cos(point[0] - longitude)));
        if (apart < least) { least = apart; nearest = point; }
      }
      return Math.hypot(row[1], row[2]) - nearest[1];
    };
    for (let i = 1; i < rows.length; i++) {
      const before = gap(rows[i - 1]), after = gap(rows[i]);
      if (before < 0 && after >= 0) return lerp(rows[i - 1][0], rows[i][0], before / (before - after));
    }
    return null;
  }
  const crossings = Object.fromEntries(CROSSED.map((name) => [name, orbitCrossing(name)]));

  const plutoAt = (day) => sampleRows(data.pluto.path, day);
  const arrokothAt = (day) => sampleRows(data.arrokoth.path, day);
  const earthRange = (day) => {
    const [, x, y, z] = at(day);
    const earth = planetPosition('earth', msOf(day));
    return Math.hypot(x - earth[0], y - earth[1], z - earth[2]) * AU_KM;
  };

  // Where New Horizons is at a wall-clock moment. The range from Earth swings
  // by about 300 million km over a year as Earth circles the Sun. `plutoKm`
  // is how far it has left Pluto behind. `predicted` is true once the moment
  // is past the last tracking data in JPL's trajectory.
  function live(ms) {
    const day = Math.min(dayOf(ms), lastDay);
    const [, x, y, z, kmPerSec] = at(day);
    const pluto = plutoAt(day);
    const sunKm = Math.hypot(x, y, z) * AU_KM;
    const earthKm = earthRange(day);
    return {
      sunKm, earthKm, lightSeconds: earthKm / LIGHT_KM_PER_SEC, kmPerSec,
      predicted: ms > trackedToMs,
      plutoKm: Math.hypot(x - pluto[1], y - pluto[2], z - pluto[3]) * AU_KM,
    };
  }

  // Whether the spacecraft is in a shadow on mission day `day`.
  const inShadow = (day) => ['pluto', 'charon'].find((name) => day >= encounter.shadows[name][0] && day <= encounter.shadows[name][1]) ?? null;

  const HOUR = 1 / 24;
  // The mission day each dated chapter shows at scroll progress `p`.
  const chapterDay = {
    // The first reconstructed position is fifty minutes after lift-off. The
    // curve away from Earth is slowest to play, where it bends most.
    launch: (p) => lerp(data.departure.path[0][0], 1.75, Math.pow(p, 2.4)),
    tojupiter: (p) => lerp(1.8, DAYS.jupiter - 3, p),
    // Two and a half days either side of closest approach, with the pass in
    // the middle of the chapter.
    jupiter: (p) => lerp(DAYS.jupiter - 2.5, DAYS.jupiter + 2.5, smooth(0, 1, p) * 0.5 + p * 0.5),
    cruise: (p) => lerp(DAYS.jupiter + 3, closest - 1.1, p),
    // The last day of the approach, with Pluto turning ahead.
    pluto: (p) => lerp(closest - 1, closest - 3 * HOUR, p),
    // Three hours in, forty minutes out: closest approach falls late.
    flyby: (p) => lerp(closest - 3 * HOUR, closest + 0.03, p),
    // Behind Pluto, then behind Charon, slowing for each shadow.
    shadow: (p) => (p < 0.5 ? lerp(closest + 0.03, closest + 0.056, p * 2) : lerp(closest + 0.056, closest + 0.112, p * 2 - 1)),
    toarrokoth: (p) => lerp(closest + 2, DAYS.arrokoth - 0.5, p),
    arrokoth: (p) => lerp(DAYS.arrokoth - 0.25, DAYS.arrokoth + 0.25, p),
    today: () => Math.min(Math.max(dayOf(Date.now()), DAYS.arrokoth + 1), lastDay),
  };

  return { ...calendar, rows, at, firstDay, lastDay, DAYS, crossings, plutoAt, arrokothAt, earthRange, live, inShadow, chapterDay };
}
