/* Voyager 2: what the page knows that needs no DOM and no 3D, so the tests
   can hold it to JPL Horizons and to the spacecraft model directly. */
import {
  AU_KM, LIGHT_KM_PER_SEC, lerp, missionCalendar, planetPosition, sampleRows, smooth,
} from '../mission-orbits.js?v=20261121-2';

// The twins are the same hardware, so the page draws Voyager 1's model.
// `key` names a node in voyager.glb, with a `Hotspot_<key>` anchor beside it.
export const PARTS = [
  { key: 'HighGainAntenna', label: 'Big dish', title: 'High-gain antenna',
    text: 'A 3.7-metre dish that always points at Earth. Voyager 2 is now so far south in the sky that only one antenna on Earth can send it commands: a 70-metre dish near Canberra, Australia.' },
  { key: 'ScanPlatform', label: 'Cameras', title: 'Scan platform',
    text: 'A turning mount for two cameras and other light sensors. It jammed just after Saturn, and engineers nursed it back to work in time for Uranus. Its last pictures were of Neptune and Triton in 1989.' },
  { key: 'RTG', label: 'Power', title: 'Nuclear batteries',
    text: 'Three generators turn the heat of decaying plutonium into electricity. At Neptune the Sun is 900 times dimmer than at Earth, so solar panels would have been useless.' },
  { key: 'MagnetometerBoom', label: 'Long boom', title: 'Magnetometer boom',
    text: 'Thirteen metres long, holding magnetic sensors far from the spacecraft. It found that the magnetic fields of Uranus and Neptune are tipped far over and off-centre, unlike any other planet’s.' },
  { key: 'ScienceBoom', label: 'Particle detectors', title: 'Science boom',
    text: 'Voyager 2’s plasma instrument rode here and worked for 47 years; its twin’s failed in 1980. So only Voyager 2 could measure the gas itself on both sides of the edge of the Sun’s bubble. It was switched off in 2024 to save power.' },
  { key: 'PlasmaWaveAntennas', label: 'Whiskers', title: 'Plasma wave antennas',
    text: 'Two 10-metre rods that feel ripples in the thin gas around the spacecraft. The recordings from Jupiter on this page were picked up by them.' },
  { key: 'Bus', label: 'Body', title: 'The bus',
    text: 'A ten-sided box holding the computers, a tape recorder and the fuel tank. In 1978 its main radio receiver failed and the spare was damaged. It has listened through that half-deaf spare ever since.' },
  { key: 'GoldenRecord', label: 'Golden Record', title: 'The Golden Record',
    text: 'The same gold-plated record its twin carries: pictures, music and greetings from Earth, under a cover engraved with instructions for playing it.' },
];

// The four planets it passed, as the page draws them. `pole` is the spin
// axis (right ascension and declination, degrees, IAU) and `periodDays` one
// turn about it, negative for Uranus, which turns backwards. `rings` are
// radii in km from the planet's centre, drawn as hairlines: Jupiter's main
// ring, the ten narrow rings of Uranus (6, 5, 4, alpha, beta, eta, gamma,
// delta, lambda, epsilon) and Neptune's Galle, Le Verrier and Adams rings.
// Saturn's rings are part of its model. `moons` name the rows in
// trajectory.json, nearest the planet first.
export const GIANTS = {
  jupiter: {
    name: 'Jupiter', radiusKm: 71492, pole: [268.057, 64.495], periodDays: 0.41354, color: 0xc9a27e,
    rings: [122500, 129000],
    moons: {
      io: { name: 'Io', color: 0xf2d66b }, europa: { name: 'Europa', color: 0xe8dcc0 },
      ganymede: { name: 'Ganymede', color: 0xb9a78f }, callisto: { name: 'Callisto', color: 0x8f8072 },
    },
  },
  saturn: {
    name: 'Saturn', radiusKm: 60268, pole: [40.589, 83.537], periodDays: 0.44401, color: 0xd8c690,
    rings: [],
    moons: {
      enceladus: { name: 'Enceladus', color: 0xf4f8ff }, tethys: { name: 'Tethys', color: 0xd4dae4 },
      titan: { name: 'Titan', color: 0xe8a04a },
    },
  },
  uranus: {
    name: 'Uranus', radiusKm: 25559, pole: [257.311, -15.175], periodDays: -0.71833, color: 0xa9e0e2,
    rings: [41837, 42234, 42571, 44718, 45661, 47176, 47627, 48300, 50024, 51149],
    moons: {
      miranda: { name: 'Miranda', color: 0xd6dade }, ariel: { name: 'Ariel', color: 0xddd6cc },
      umbriel: { name: 'Umbriel', color: 0x94989e }, titania: { name: 'Titania', color: 0xd2c2b2 },
      oberon: { name: 'Oberon', color: 0xb9a79c },
    },
  },
  neptune: {
    name: 'Neptune', radiusKm: 24764, pole: [299.36, 43.46], periodDays: 0.6713, color: 0x6f8fe8,
    rings: [41900, 53200, 62932],
    moons: { proteus: { name: 'Proteus', color: 0x9a9694 }, triton: { name: 'Triton', color: 0xeac8bc } },
  },
};
export const GIANT_NAMES = Object.keys(GIANTS);

// The recordings each chapter can play, as mission-audio.js takes them:
// `key` names audio/<key>.mp3, `text` is what the card says while it plays,
// `gain` tames the loud ones, and `at` is the scroll progress from which the
// story plays it by itself for a reader with sound on. All three are what
// Voyager 2's own plasma wave antennas picked up as it reached Jupiter's bow
// shock: electric waves, not sound, played through a speaker at their own
// pitch by the University of Iowa team that built the instrument.
export const RECORDINGS = {
  jupiter: [
    { key: 'jupiter-arrival', label: 'Arriving', gain: 0.45, at: 0.12,
      text: '<strong>2 July 1979.</strong> A week before the flyby, Voyager 2 reached the place where the solar wind piles up against Jupiter’s magnetic field. Its antennas felt these chirps in the thin gas there.' },
    { key: 'jupiter-tone', label: 'Sliding tone', gain: 0.4, at: 0.66,
      text: '<strong>2 July 1979.</strong> A tone that slides up and down as the gas around the spacecraft churns, a few minutes on. The steady whine under it is not Jupiter: it is Voyager’s own power supply.' },
    { key: 'jupiter-crackle', label: 'Crackle', gain: 0.35,
      text: '<strong>2 July 1979.</strong> Minutes later the ripples come thick and fast. Nothing here is sped up or slowed down: this is the pitch the waves really had.' },
  ],
};

// `data` is trajectory.json.
export function createFlight(data) {
  const calendar = missionCalendar(data.epoch);
  const { dayOf, dayOn } = calendar;
  // One lookup over the mission: the cruise rows to 1989, then the thirty-day
  // rows. Each is [day, x, y, z, speed].
  const rows = data.cruise.concat(data.deep.slice(1));
  const lastDay = rows[rows.length - 1][0];
  const at = (day) => sampleRows(rows, day);
  const DAYS = {
    jupiter: data.jupiter.closestDay,
    saturn: data.saturn.closestDay,
    uranus: data.uranus.closestDay,
    neptune: data.neptune.closestDay,
    shock: dayOn(2007, 8, 30),
    pause: dayOn(2018, 11, 5),
  };

  // Where Voyager 2 is at a wall-clock moment. The range from Earth swings by
  // about 250 million km over a year as Earth circles the Sun, so for a few
  // months of each year it shrinks. `southKm` is how far below the plane of
  // the planets it has gone, and `twinKm` how far it is from Voyager 1.
  function live(ms) {
    const day = dayOf(ms);
    const [, x, y, z, kmPerSec] = at(day);
    const earth = planetPosition('earth', ms);
    const twin = sampleRows(data.twin, day);
    const sunKm = Math.hypot(x, y, z) * AU_KM;
    const earthKm = Math.hypot(x - earth[0], y - earth[1], z - earth[2]) * AU_KM;
    return {
      sunKm, earthKm, lightSeconds: earthKm / LIGHT_KM_PER_SEC, kmPerSec,
      southKm: -z * AU_KM, twinKm: Math.hypot(x - twin[1], y - twin[2], z - twin[3]) * AU_KM,
    };
  }

  // A day and a half either side of closest approach, so the middle of the
  // chapter is the moment of the pass.
  const flyby = (closestDay) => (p) => lerp(closestDay - 1.5, closestDay + 1.5, smooth(0, 1, p) * 0.5 + p * 0.5);
  // The stretch between two passes, stopping short of each planet, where its
  // own set takes over.
  const leg = (from, to) => (p) => lerp(from + 4, to - 4, p);
  // The mission day each dated chapter shows at scroll progress `p`.
  const chapterDay = {
    launch: (p) => lerp(1, DAYS.jupiter - 4, p),
    jupiter: flyby(DAYS.jupiter),
    tosaturn: leg(DAYS.jupiter, DAYS.saturn),
    saturn: flyby(DAYS.saturn),
    touranus: leg(DAYS.saturn, DAYS.uranus),
    uranus: flyby(DAYS.uranus),
    toneptune: leg(DAYS.uranus, DAYS.neptune),
    neptune: flyby(DAYS.neptune),
    edge: (p) => lerp(DAYS.neptune + 4, DAYS.pause + 420, smooth(0.05, 0.95, p)),
    today: () => Math.min(dayOf(Date.now()), lastDay),
  };

  return { ...calendar, rows, at, lastDay, DAYS, live, chapterDay };
}
