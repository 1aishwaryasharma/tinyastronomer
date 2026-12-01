/* Hubble: what the page knows that needs no DOM and no 3D, so the tests can
   hold it to JPL Horizons, to NASA's published record and to the telescope
   model directly. */
import { DAY_MS, equatorialToEcliptic, lerp, missionCalendar, sampleRows } from '../mission-orbits.js?v=20261121-2';

export const EARTH_RADIUS_KM = 6378.137;

/* ── Small vector kit, on [x, y, z] ── */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// `key` names a node in hubble.glb, with a `Hotspot_<key>` anchor beside it.
// `inside` marks the two mirrors, which the page looks at down the tube.
export const PARTS = [
  { key: 'ApertureDoor', label: 'Lid', title: 'The aperture door',
    text: 'A lid over the open end of the tube. NASA says it can close, if necessary, to stop sunlight getting in and damaging the telescope or its instruments. Controllers on the ground closed it when astronauts came to work on Hubble.' },
  { key: 'Tube', label: 'Tube', title: 'The light tube',
    text: 'Starlight falls down this tube to the big mirror at the bottom. Keeping the mirrors deep inside helps keep stray specks off them. The skin is layers of insulation that keep the temperature inside steady.' },
  { key: 'PrimaryMirror', label: 'Main mirror', title: 'The main mirror', inside: true,
    text: 'A disc of glass 2.4 metres across, weighing more than 800 kilograms, coated in a very thin layer of aluminium. It gathers 40,000 times as much light as a human eye. This is the mirror that was ground to the wrong shape.' },
  { key: 'SecondaryMirror', label: 'Small mirror', title: 'The second mirror', inside: true,
    text: 'A mirror about 30 centimetres across, held up inside the tube, facing the main mirror. It catches the light from the main mirror and sends it back down, through a hole in the main mirror’s centre, to the cameras behind.' },
  { key: 'SolarArrays', label: 'Solar panels', title: 'Two solar panels',
    text: 'Each is 2.4 metres by 7.5 metres. In sunlight they make more than 5,000 watts and charge six batteries, which keep everything running while Hubble is in the Earth’s shadow. Astronauts fitted this pair in 2002.' },
  { key: 'Antennas', label: 'Dishes', title: 'Two dish antennas',
    text: 'Hubble does not talk to the ground directly. These dishes send its pictures to NASA relay satellites, which pass them down to the ground.' },
  { key: 'EquipmentSection', label: 'Middle ring', title: 'The ring round the middle',
    text: 'The wide band where the tube meets the back of the telescope, at the level of the main mirror. NASA’s diagram marks it “Support systems”: computers, batteries and electronics are kept here. Hubble was the first space observatory designed to be mended in orbit by astronauts, and they came five times.' },
  { key: 'AftShroud', label: 'Instruments', title: 'Where the cameras live',
    text: 'The back of the telescope, a little over 4 metres across, holds the cameras and other instruments behind the main mirror. None of the science instruments Hubble was launched with is still aboard: astronauts took out the last of them in 2002.' },
];

// The five visits by Space Shuttle crews, as NASA dates them, and the first
// thing each is remembered for. `id` names the entry in trajectory.json's
// `visits`, which says what the visit did to the height of the orbit.
export const VISITS = [
  { id: 'sm1', from: [1993, 12, 2], to: [1993, 12, 13], shuttle: 'Endeavour', did: 'A new camera and a box of optics that corrected the flaw.' },
  { id: 'sm2', from: [1997, 2, 11], to: [1997, 2, 21], shuttle: 'Discovery', did: 'Two new instruments, one of them an infrared camera.' },
  { id: 'sm3a', from: [1999, 12, 19], to: [1999, 12, 27], shuttle: 'Discovery', did: 'A rescue: a fourth gyroscope had failed, and Hubble had stopped work.' },
  { id: 'sm3b', from: [2002, 3, 1], to: [2002, 3, 12], shuttle: 'Columbia', did: 'New solar panels and the camera that took the Ultra Deep Field.' },
  { id: 'sm4', from: [2009, 5, 11], to: [2009, 5, 24], shuttle: 'Atlantis', did: 'Two new instruments, and two old ones repaired where they sat.' },
];

// What the page looks at, each at its real place in the sky: right ascension
// in hours and declination in degrees (J2000). The Ultra Deep Field's and
// the Pillars' are from NASA's pages for those pictures. NASA's page for the
// M100 pictures gives none, so M100's is the NASA/IPAC Extragalactic
// Database's (185.72859°, +15.82164°). Jupiter has no fixed place; where it stood on 22 July 1994 comes
// from trajectory.json. `pictures` name files in pictures/ and `aspect` is
// height over width. `far` is shown on the clock. No picture's size on the sky
// is stated: the page says only that each is drawn far larger than life.
export const TARGETS = {
  m100: {
    name: 'Galaxy M100', where: 'Coma Berenices', ra: 12 + 22 / 60 + 54.94 / 3600, dec: 15 + 49 / 60 + 19.49 / 3600,
    pictures: ['m100-before', 'm100-after'], aspect: 1, far: '56 million light-years away',
  },
  jupiter: {
    name: 'Jupiter', pictures: ['jupiter-1994'], aspect: 1,
  },
  deepfield: {
    name: 'Hubble Ultra Deep Field', where: 'Fornax', ra: 3 + 32 / 60 + 39.99 / 3600, dec: -(27 + 48 / 60),
    pictures: ['deep-field'], aspect: 1,
  },
  pillars: {
    name: 'Eagle Nebula', where: 'Serpens', ra: 18 + 18 / 60 + 48.17 / 3600, dec: -(13 + 48 / 60 + 26.03 / 3600),
    // NASA's page for the picture says 6,500 light-years; its Messier 16 page 7,000.
    pictures: ['pillars-hubble', 'pillars-webb'], aspect: 720 / 744, far: '6,500 to 7,000 light-years away',
  },
};
export const TARGET_NAMES = Object.keys(TARGETS);

// `data` is trajectory.json.
export function createFlight(data) {
  const calendar = missionCalendar(data.epoch);
  const { dayOf, dayOn, msOf } = calendar;
  const { deploy, recent } = data.orbits;
  const lap = (orbit) => orbit.nodeLapMinutes / 1440;
  const DAYS = {
    launch: data.events.launch,
    alone: data.events.alone,
    firstPicture: dayOn(1990, 5, 20),
    flawFound: dayOn(1990, 6, 27),
    fixed: dayOn(1994, 1, 13),
    cometFirst: dayOn(1994, 7, 16),
    cometLast: dayOf(Date.parse(data.jupiter1994.utc)),
    deepFrom: dayOn(2003, 9, 24),
    deepTo: dayOn(2004, 1, 16),
    pillars: dayOn(2014, 9, 1),
    webb: dayOn(2022, 8, 14),
    oneGyro: dayOn(2024, 6, 4),
    recent: recent.rows[0][0],
    ...Object.fromEntries(VISITS.map((visit) => [visit.id, dayOn(...visit.from)])),
  };

  /* The two stretches of real path, `which` being 'deploy' or 'recent'. */
  const orbit = (which) => data.orbits[which];
  // Where the telescope was, in km from Earth's centre.
  const at = (which, day) => sampleRows(orbit(which).rows, day).slice(1, 4);
  // Earth's axes at a moment of that stretch: toward longitude 0 on the
  // equator, toward 90° east, and the north pole.
  function earthAxes(which, day) {
    const { prime, pole, radPerDay } = orbit(which).earth;
    const angle = radPerDay * (day - orbit(which).rows[0][0]), c = Math.cos(angle), s = Math.sin(angle);
    const east = cross(pole, prime);
    const x = prime.map((v, i) => v * c + east[i] * s);
    return [x, cross(pole, x), pole];
  }
  // True where the Earth hides the Sun: behind the Earth, inside the
  // straight-sided shadow it throws. `sun` is the direction to the Sun.
  function inShadow(position, sun) {
    const along = dot(position, sun);
    if (along >= 0) return false;
    return Math.hypot(position[0] - sun[0] * along, position[1] - sun[1] * along, position[2] - sun[2] * along) < EARTH_RADIUS_KM;
  }
  const heightKm = (position) => Math.hypot(position[0], position[1], position[2]) - EARTH_RADIUS_KM;
  // The share of one lap of a stretch spent in the Earth's shadow.
  function shadowShare(which) {
    const { rows, sun } = orbit(which), until = rows[0][0] + lap(orbit(which));
    const first = rows.filter((row) => row[0] < until);
    return first.filter((row) => inShadow(row.slice(1, 4), sun)).length / first.length;
  }
  // The first moment of a stretch at which the telescope has been back in
  // sunlight for six minutes, so that a chapter can open over the day side
  // of the Earth.
  function daylight(which) {
    const { rows, sun } = orbit(which);
    const i = rows.findIndex((row, k) => k > 0 && inShadow(rows[k - 1].slice(1, 4), sun) && !inShadow(row.slice(1, 4), sun));
    return rows[i][0] + 6 / 1440;
  }
  // The mean height of the orbit on a mission day, from thirty-day means.
  const heightOn = (day) => sampleRows(data.height, day)[1];

  // Where the two Earth chapters begin.
  DAYS.firstLaps = daylight('deploy');
  DAYS.lastLaps = daylight('recent');

  /* The sky. */
  // The direction of a target from Earth, in the ecliptic frame.
  const toward = (name) => (name === 'jupiter' ? data.jupiter1994.direction : equatorialToEcliptic(TARGETS[name].ra * 15, TARGETS[name].dec));

  /* Right now. Where Hubble is on its orbit cannot be told from a file: it
     goes round in an hour and a half, and its published orbit is updated
     often. What can be told exactly is how long it has been up. The page
     does not count laps or distance: those it quotes from NASA, dated. */
  function live(ms) {
    return { years: (ms - msOf(DAYS.launch)) / (DAY_MS * 365.25) };
  }

  const clamp = (p) => Math.min(1, Math.max(0, p));
  // The mission day each dated chapter shows at scroll progress `p`.
  const chapterDay = {
    // One lap alone, from its first sunrise of the stretch, then two more.
    deploy: (p) => lerp(DAYS.firstLaps, DAYS.firstLaps + lap(deploy), clamp(p)),
    above: (p) => lerp(DAYS.firstLaps + lap(deploy), DAYS.firstLaps + 3 * lap(deploy), clamp(p)),
    // From the day the flaw was announced to the eve of the first visit.
    flaw: (p) => lerp(DAYS.flawFound, DAYS.sm1 - 3, clamp(p)),
    // From the launch of the first visit to the day NASA said it had worked.
    fix: (p) => lerp(DAYS.sm1, DAYS.fixed, clamp(p)),
    // The week the comet's pieces fell.
    jupiter: (p) => lerp(DAYS.cometFirst, DAYS.cometLast, clamp(p)),
    // The four months over which the Ultra Deep Field was exposed.
    deepfield: (p) => lerp(DAYS.deepFrom, DAYS.deepTo, clamp(p)),
    // Hubble's second look, then Webb's.
    pillars: (p) => (clamp(p) < 0.5 ? lerp(DAYS.pillars, DAYS.pillars + 29, clamp(p) * 2) : DAYS.webb),
    // Two laps on the last day of the data.
    old: (p) => lerp(DAYS.lastLaps, DAYS.lastLaps + 2 * lap(recent), clamp(p)),
    today: () => Math.max(dayOf(Date.now()), DAYS.lastLaps + 2 * lap(recent)),
  };

  return { ...calendar, DAYS, orbit, at, earthAxes, inShadow, heightKm, shadowShare, heightOn, toward, live, chapterDay, lap };
}
