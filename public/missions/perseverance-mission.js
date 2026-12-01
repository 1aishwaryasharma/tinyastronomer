/* Perseverance: what the page knows that needs no DOM and no 3D, so the tests
   can hold it to JPL Horizons, to NASA's map of the drive and to the rover
   model directly. */
import {
  AU_KM, DAY_MS, LIGHT_KM_PER_SEC, lerp, missionCalendar, planetPosition, sampleRows, smooth,
} from '../mission-orbits.js?v=20261121-2';

const RAD = Math.PI / 180;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const OBLIQUITY = 23.4392911 * RAD;

// Mars as the page turns it: the IAU spin axis (right ascension and
// declination, degrees) and prime meridian (degrees at J2000, and degrees a
// day), and the length of its day, a sol, in seconds.
export const MARS = {
  name: 'Mars', radiusKm: 3389.5, pole: [317.68143, 52.8865], meridianDeg: 176.63, spinDegPerDay: 350.89198226,
  solSeconds: 88775.244, color: 0xb5603a,
};

// The three axes of Mars's own frame at a moment, as unit vectors in the
// ecliptic frame: toward longitude 0 on the equator, toward longitude 90
// east, and the north pole. Terrestrial time runs 69.184 s ahead of UTC.
function marsAxes(ms) {
  const d = (ms - J2000_MS) / DAY_MS + 69.184 / 86400;
  const ra = MARS.pole[0] * RAD, dec = MARS.pole[1] * RAD;
  const w = ((MARS.meridianDeg + MARS.spinDegPerDay * d) % 360) * RAD;
  const ecliptic = ([x, y, z]) => [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), -y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY)];
  const north = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  // Where Mars's equator crosses Earth's, and a quarter turn on from there.
  const node = [-Math.sin(ra), Math.cos(ra), 0];
  const on = [north[1] * node[2] - north[2] * node[1], north[2] * node[0] - north[0] * node[2], north[0] * node[1] - north[1] * node[0]];
  const x = node.map((n, i) => n * Math.cos(w) + on[i] * Math.sin(w));
  const y = node.map((n, i) => -n * Math.sin(w) + on[i] * Math.cos(w));
  return [ecliptic(x), ecliptic(y), ecliptic(north)];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// A point given from Mars's centre in the ecliptic frame → the longitude
// (degrees east) and latitude it is over, and its distance from the centre.
export function marsFixed(p, ms) {
  const [x, y, z] = marsAxes(ms);
  const r = Math.hypot(p[0], p[1], p[2]);
  return { lon: (Math.atan2(dot(p, y), dot(p, x)) / RAD + 360) % 360, lat: Math.asin(dot(p, z) / r) / RAD, r };
}
marsFixed.pole = (ms) => marsAxes(ms)[2];
// The other way: the direction, in the ecliptic frame, of a place on Mars.
export function marsSurface(lon, lat, ms) {
  const [x, y, z] = marsAxes(ms);
  const cl = Math.cos(lat * RAD), a = cl * Math.cos(lon * RAD), b = cl * Math.sin(lon * RAD), c = Math.sin(lat * RAD);
  return [0, 1, 2].map((i) => x[i] * a + y[i] * b + z[i] * c);
}

// Mars Sol Date: a running count of sols (Allison & McEwen 2000, as NASA's
// Mars24 uses it). Adding a place's east longitude as a share of a turn gives
// its own count, which ticks over at that place's mean midnight.
const marsSolDate = (ms) => ((ms / DAY_MS + 2440587.5 + 69.184 / 86400) - 2451549.5) / 1.0274912517 + 44796.0 - 0.0009626;

// `key` names a node in perseverance.glb, with a `Hotspot_<key>` anchor
// beside it.
export const PARTS = [
  { key: 'Mast', label: 'Head', title: 'The mast and its cameras',
    text: 'A neck that lifts the rover’s eyes to about the height of a tall person’s. In the two grey boxes under the head are Mastcam-Z, a pair of colour cameras that can zoom. Outside them sit the two navigation cameras, which help it drive.' },
  { key: 'SuperCam', label: 'Laser', title: 'SuperCam',
    text: 'The big round opening in the head of the mast. Through it a laser can zap a rock more than 7 metres away, and the instrument reads the flash to work out what the rock is made of.' },
  { key: 'Microphone', label: 'Microphone', title: 'Ears on Mars',
    text: 'Perseverance carries two microphones: this one on the head of the mast, and one on the side of the body. The recordings further down this page were made with them, and include the first sound recording from Mars.' },
  { key: 'Arm', label: 'Arm', title: 'Robotic arm',
    text: 'It is 2.1 metres long and bends at a shoulder, an elbow and a wrist, much like yours. It carries the heavy toolkit at its end to whichever rock the scientists choose.' },
  { key: 'Turret', label: 'Drill', title: 'The hand: drill and close-up tools',
    text: 'A turning toolkit with a drill that cuts a core of rock about the size of a piece of chalk, two instruments that study what a rock is made of, and a close-up colour camera, which also takes the rover’s selfies.' },
  { key: 'Power', label: 'Power', title: 'Nuclear battery',
    text: 'The box at the back end turns the heat of decaying plutonium into electricity. Its spare heat is carried round the rover in pipes of warm fluid, to keep its electronics warm through the cold nights.' },
  { key: 'Wheels', label: 'Wheels', title: 'Six wheels on rocking legs',
    text: 'Aluminium wheels 52.5 centimetres across with springy titanium spokes, each with its own motor. The legs rock so that the rover can drive over knee-high stones, up to 40 centimetres tall. Top speed: 152 metres an hour.' },
  { key: 'Antennas', label: 'Antennas', title: 'Phoning home',
    text: 'Three antennas on the rover’s deck. It can talk to Earth directly, but it sends large amounts of data up to spacecraft orbiting Mars, at up to 2 megabits a second. They pass it on to Earth.' },
  { key: 'Radar', label: 'Radar', title: 'Ground-seeing radar',
    text: 'Its antenna is low on the back of the rover. It sends radio waves into the ground and listens for the echoes, to see what lies under the rover, 10 metres down or more.' },
  { key: 'Body', label: 'Body', title: 'The body',
    text: 'The rover is 3 metres long, 2.7 wide and 2.2 tall, and weighs 1,025 kilograms. Inside the body are its two computers and an experiment that made oxygen out of Mars’s air: 122 grams of it in all. In its belly are 43 sample tubes and a small second arm that moves each filled tube to be sealed and stored.' },
];

// The recordings each chapter can play, as mission-audio.js takes them:
// `key` names audio/<key>.mp3, `text` is what the card says while it plays,
// `gain` tames the loud ones, and `at` is the scroll progress from which the
// story plays it by itself for a reader with sound on. Every one was made by
// a microphone on the rover, on Mars.
export const RECORDINGS = {
  jezero: [
    { key: 'mars-wind', label: 'Wind', gain: 0.6, at: 0.3,
      text: '<strong>20 February 2021.</strong> Two days after landing, the microphone on the rover’s side picked up a little Martian wind. In this version NASA has turned down the noise of the rover itself.' },
  ],
  ingenuity: [
    { key: 'helicopter', label: 'Helicopter', gain: 0.5, at: 0.35,
      text: '<strong>30 April 2021.</strong> The low hum is Ingenuity on its fourth flight, heard by the rover from 80 metres away. The air is so thin that scientists had to pick the hum out and turn it up.' },
  ],
  floor: [
    { key: 'laser-zaps', label: 'Laser', gain: 0.7, at: 0.12,
      text: '<strong>2 March 2021.</strong> Each tick is the laser hitting a rock about 3 metres away. NASA recorded thirty shots; this clip plays the first twenty-nine. How loud each one is gives scientists clues about the rock, such as how hard it is.' },
    { key: 'wheels', label: 'Driving', gain: 0.5, at: 0.4,
      text: '<strong>7 March 2021.</strong> The bangs, pings and rattles of six metal wheels on a 27-metre drive. NASA has filtered out some of the noise.' },
    { key: 'dust-devil', label: 'Whirlwind', gain: 0.6,
      text: '<strong>27 September 2021.</strong> A dust devil about 25 metres wide passes right over the rover: the first one ever caught by a microphone.' },
  ],
};

// The ground the page drives on, as tools/build-perseverance-terrain.ts cut
// it: a grid of heights `width` by `height`, covering a sheet that runs from
// `west` to `east` and `south` to `north`, in metres on the map's flat frame.
// `exaggeration` is how many times taller than life the page draws it.
export const TERRAIN = {
  width: 304, height: 208, west: -9277, east: 9839, south: -5631, north: 8002,
  lowM: -2650, highM: -1651, exaggeration: 2,
};
// The height of the ground at a point of the map's flat frame, in metres
// above the areoid. `heights` is terrain.bin as an Int16Array.
export function groundAt(heights, east, north) {
  const { width, height } = TERRAIN;
  // Cell centres: the first is half a cell in from the sheet's edge.
  const fx = Math.max(0, Math.min(width - 1, ((east - TERRAIN.west) / (TERRAIN.east - TERRAIN.west)) * width - 0.5));
  const fy = Math.max(0, Math.min(height - 1, ((TERRAIN.north - north) / (TERRAIN.north - TERRAIN.south)) * height - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const top = lerp(heights[y0 * width + x0], heights[y0 * width + x1], fx - x0);
  const bottom = lerp(heights[y1 * width + x0], heights[y1 * width + x1], fx - x0);
  return lerp(top, bottom, fy - y0) / 2;
}

// The stretches of the drive the story is told in, by the sols that bound
// them. Each is a chapter on the map of Jezero.
export const LEGS = {
  jezero: [0, 13],
  floor: [13, 379],
  delta: [379, 780],
  river: [780, 1250],
  rim: [1250, null],
};
// Places the story names, each where NASA's map has the rover on a sol NASA
// names. The depot was laid from 21 December 2022 to 28 January 2023 (sols
// 653 to 690); Cheyava Falls's core was sealed on sol 1215.
export const PLACES = {
  depot: { sol: 660, name: 'Sample depot' },
  cheyava: { sol: 1215, name: 'Cheyava Falls' },
};
// The words on the opening view of the crater, each where the map has the
// rover at the end of a sol on which NASA says what ground it stood on: its
// second sampling site, in the "Crater Floor Fractured Rough" unit (190);
// Wildcat Ridge, on the "Delta Front" (509); Cheyava Falls, in the river
// valley Neretva Vallis (1215); and the top of the crater rim (1354).
export const LANDMARKS = [
  { sol: 509, name: 'The delta' },
  { sol: 1215, name: 'Old river channel' },
  { sol: 1354, name: 'Crater rim' },
  { sol: 190, name: 'Crater floor · the old lake bed' },
];

// `data` is trajectory.json.
export function createFlight(data) {
  const calendar = missionCalendar(data.epoch);
  const { dayOf, dayOn, msOf } = calendar;
  // Each row is [day, x, y, z, speed], heliocentric, in AU and km/s.
  const rows = data.cruise;
  const firstDay = rows[0][0], lastDay = rows[rows.length - 1][0];
  const at = (day) => sampleRows(rows, day);
  const { entry } = data.arrival;
  const lastSol = data.snapshot.sol;
  const DAYS = {
    launch: dayOn(2020, 7, 30, 11, 50),
    entry: entry.day,
    // NASA's "about seven minutes" from the top of the air to the ground.
    touchdown: entry.day + 7 / 1440,
    firstFlight: dayOn(2021, 4, 19),
  };

  // The rover's own calendar. Sol 0 is the sol it landed on, and each sol
  // begins at midnight by the Sun at the landing site.
  const siteSols = (ms) => marsSolDate(ms) + data.landing.lon / 360;
  const SOL_ZERO = Math.floor(siteSols(msOf(entry.day)));
  const solOf = (ms) => Math.floor(siteSols(ms)) - SOL_ZERO;
  // Local noon on a sol (fractions allowed), as a mission day.
  const landedAt = siteSols(msOf(entry.day)) - SOL_ZERO;
  const dayOfSol = (sol) => entry.day + (sol + 0.5 - landedAt) * (MARS.solSeconds / 86400);

  // The drive as one path: rows of [sol, east, north] in metres, where a
  // driving sol's corners are spread across that sol and the rover stands
  // still between drives.
  const path = [[0, data.landing.east, data.landing.north]];
  for (const [sol, , ...flat] of data.drive) {
    const corners = flat.length / 2;
    for (let i = 0; i < corners; i++) path.push([sol + (corners > 1 ? (i / (corners - 1)) * 0.999 : 0), flat[i * 2], flat[i * 2 + 1]]);
  }
  const roverAt = (sol) => sampleRows(path, sol);
  // [sol, km driven, metres above the landing site] at the end of that sol.
  const odometerAt = (sol) => {
    let row = data.odometer[0];
    for (const next of data.odometer) { if (next[0] > sol) break; row = next; }
    return row;
  };
  const highest = data.odometer.reduce((best, row) => (row[2] > best[2] ? row : best));
  // Ingenuity's flights: { n, sol, seconds, heightM, path: [[t, east, north]] }
  // with `t` running from the flight's sol to the next sol.
  const flights = data.flights.map(([n, sol, , seconds, heightM, ...flat]) => {
    const corners = flat.length / 2;
    return { n, sol, seconds, heightM, path: Array.from({ length: corners }, (_, i) => [sol + (i / Math.max(1, corners - 1)) * 0.999, flat[i * 2], flat[i * 2 + 1]]) };
  });
  const lastFlight = flights[flights.length - 1];
  const flightsBy = (sol) => flights.filter((flight) => flight.sol <= sol).length;

  const earthMarsKm = (ms) => {
    const earth = planetPosition('earth', ms), mars = planetPosition('mars', ms);
    return Math.hypot(mars[0] - earth[0], mars[1] - earth[1], mars[2] - earth[2]) * AU_KM;
  };
  // What is true at a wall-clock moment: the sol it is at Jezero, how far
  // away Mars is and how long a radio signal takes. Where the rover is and
  // how far it has driven are as of the map's last update, `snapshot`.
  function live(ms) {
    const km = earthMarsKm(ms);
    return { sol: solOf(ms), earthMarsKm: km, lightSeconds: km / LIGHT_KM_PER_SEC, solsSinceMap: solOf(ms) - lastSol };
  }

  const legSol = (name) => {
    const [from, to] = LEGS[name];
    return (p) => lerp(from, to ?? lastSol, Math.min(1, p));
  };
  // The sol each chapter on the map shows at scroll progress `p`.
  const chapterSol = Object.fromEntries(Object.keys(LEGS).map((name) => [name, legSol(name)]));
  // The mission day each dated chapter shows at scroll progress `p`.
  const chapterDay = {
    // The first reconstructed position is an hour after lift-off. The first
    // weeks play slowest, while the path still hugs Earth's.
    launch: (p) => lerp(firstDay, 60, Math.pow(Math.min(1, p), 1.6)),
    cruise: (p) => lerp(60, entry.day - 0.75, Math.min(1, p)),
    // The last eight hours, slower and slower, then the seven minutes down.
    landing: (p) => (p < 0.72 ? lerp(entry.day - 8 / 24, entry.day, 1 - Math.pow(1 - p / 0.72, 2.2)) : lerp(entry.day, DAYS.touchdown, smooth(0.72, 1, p))),
    // Noon on the chapter's sol; on landing day that is before the landing.
    ...Object.fromEntries(Object.keys(LEGS).map((name) => [name, (p) => Math.max(DAYS.touchdown, dayOfSol(chapterSol[name](p)))])),
    today: () => Math.max(dayOf(Date.now()), dayOfSol(lastSol + 1)),
  };

  return {
    ...calendar, rows, at, firstDay, lastDay, lastSol, DAYS, solOf, dayOfSol, path, roverAt, odometerAt, highest,
    flights, lastFlight, flightsBy, earthMarsKm, live, chapterSol, chapterDay,
  };
}
