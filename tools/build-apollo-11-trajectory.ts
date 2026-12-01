// Builds public/assets/missions/apollo-11/trajectory.json.
//
//   bun tools/build-apollo-11-trajectory.ts [--cache DIR]
//
// JPL Horizons has no trajectory for the Apollo 11 spacecraft (only one for
// its spent third stage, from a day after launch). So this file rebuilds the
// flight from the record NASA published after it:
//
//   - The Apollo 11 Mission Report (MSC-00171, NASA Manned Spacecraft Center,
//     1969), table 7-II: where the spacecraft was, and how fast and which way
//     it was going, at each engine firing, from the tracking network's
//     best-estimate trajectory. Table 7-VII: the same at the top of the air.
//   - Apollo by the Numbers (NASA SP-2000-4029): the climb to orbit, the
//     landing and the splashdown.
//
// Between two published positions the spacecraft was coasting, so its path
// there is the one that leaves the first at its published time and reaches
// the second at its published time under the gravity of Earth (with its
// equatorial bulge), the Moon and the Sun. The Moon and the Sun are where
// Horizons says they were, and Horizons also turns the published latitudes
// and longitudes into directions in space. That fixes each coast completely;
// the published speeds and headings are not used to make it, only to check
// it (`nodes` in the output; the tests hold the two to each other).
//
// While an engine was firing there is no coast to compute. The climb to
// orbit runs through the six published points of the ascent. The other
// firings (the burn for the Moon, braking into lunar orbit, the landing, the
// lift-off from the Moon, the burn for home) and the fall through the air to
// the sea are smooth curves that leave one published end at the right speed
// and arrive at the other at the right speed. The page says which is which.
//
// Output: positions in km in the ecliptic-of-J2000 frame, times as days
// since range zero, 1969-07-16 13:32:00 UTC.
//   earth       how Earth was turned, for placing the pad and the splashdown
//   moon        the Moon from Earth's centre, every 30 minutes
//   moonAxes    which way the Moon was turned, every 2 hours
//   sun         direction to the Sun, daily, and at the end
//   out, back   the spacecraft from Earth's centre: launch to lunar orbit,
//               and lunar orbit to the sea; each row [day, x, y, z, km/s]
//   columbia    the command ship from the Moon's centre, in lunar orbit
//   eagle       the lander from the Moon's centre, undocking to docking
//   events      the published times the story is told by
//   nodes       published against rebuilt speed and heading at each node
//   checks      figures the tests hold the page's sentences to

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { horizons, round, type State, type Vec } from "./horizons.ts";

const EPOCH = "1969-07-16T13:32:00Z";
const EPOCH_MS = Date.parse(EPOCH);
const { vectors, stateAt } = horizons(EPOCH);

const NMI = 1.852, FT = 0.0003048, RAD = Math.PI / 180;
const MU_E = 398600.4418, MU_M = 4902.8, MU_S = 1.32712440018e11;
const J2 = 1.08263e-3, R_E = 6378.137, FLAT = 1 / 298.257;
// The Moon's radius at Tranquility Base (Davies and Colvin, 2000), which is
// what the mission report measures lunar altitudes from.
const R_SITE = 1735.472;
const R_MOON = 1737.4;
const SITE = { lat: 0.67408, lon: 23.47297 };
const PAD = { lat: 28.608, lon: -80.6041 };
const SPLASH = { lat: 13.30, lon: -169.15 };

// Ground elapsed time → seconds, and seconds → days.
const get = (h: number, m: number, s: number) => h * 3600 + m * 60 + s;
const days = (seconds: number) => seconds / 86400;
const msOf = (seconds: number) => EPOCH_MS + seconds * 1000;

/* ── Small vector kit ── */
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec) => mul(a, 1 / len(a));
// Turn `v` about the unit vector `k` by `angle`.
const turn = (v: Vec, k: Vec, angle: number): Vec => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
};

/* ── Where the Moon and the Sun were, and how Earth and the Moon were turned ── */
const FROM = EPOCH_MS - 2 * 3600e3, TO = EPOCH_MS + 197 * 3600e3;
const moonStates = await vectors("301", "500@399", FROM, TO, "10m");
const sunStates = await vectors("10", "500@399", FROM, TO, "2h");
// Hermite interpolation of states `t` days apart.
function ephemeris(states: State[]) {
  const t0 = states[0].t, step = states[1].t - states[0].t;
  return (seconds: number): Vec => {
    const f = (days(seconds) - t0) / step;
    const i = Math.max(0, Math.min(states.length - 2, Math.floor(f))), u = f - i;
    const a = states[i], b = states[i + 1], h = step * 86400;
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
    return [0, 1, 2].map((k) => h00 * a.p[k] + h10 * h * a.v[k] + h01 * b.p[k] + h11 * h * b.v[k]) as Vec;
  };
}
const moonAt = ephemeris(moonStates), sunAt = ephemeris(sunStates);
const moonVelocityAt = (seconds: number) => mul(sub(moonAt(seconds + 1), moonAt(seconds - 1)), 0.5);

// A body's axes in space, from Horizons: the directions of its prime meridian
// on the equator, of 90° east, and of its north pole. Horizons gives the
// body's centre as seen from a place on its surface; the place is the other
// way.
async function axesAt(body: string, ms: number) {
  const toward = async (lon: number, lat: number) => unit(mul((await stateAt(body, `coord@${body}#${lon},${lat},0`, ms)).p, -1));
  return [await toward(0, 0), await toward(90, 0), await toward(0, 90)] as [Vec, Vec, Vec];
}
// Earth turns evenly, so one fix and the rate serve the whole flight (the
// second fix, eight days on, is the check).
const EARTH_RATE = 7.292115e-5;
const earth0 = await axesAt("399", EPOCH_MS);
const earthAxes = (seconds: number) => {
  const angle = EARTH_RATE * seconds;
  return [turn(earth0[0], earth0[2], angle), turn(earth0[1], earth0[2], angle), earth0[2]] as [Vec, Vec, Vec];
};
const earthLate = await axesAt("399", EPOCH_MS + 195 * 3600e3);
const earthDriftDeg = Math.acos(Math.min(1, dot(earthAxes(195 * 3600)[0], earthLate[0]))) / RAD;

// The Moon turns slowly and wobbles, so its axes are sampled every hour.
const moonX = await vectors("301", "coord@301#0,0,0", FROM, TO, "1h", false);
const moonZ = await vectors("301", "coord@301#0,90,0", FROM, TO, "1h", false);
function moonAxes(seconds: number) {
  const f = (days(seconds) - moonX[0].t) / (moonX[1].t - moonX[0].t);
  const i = Math.max(0, Math.min(moonX.length - 2, Math.floor(f))), u = f - i;
  const blend = (rows: State[]) => unit(mul(add(mul(rows[i].p, 1 - u), mul(rows[i + 1].p, u)), -1));
  const x = blend(moonX), z = blend(moonZ);
  return [x, cross(z, x), z] as [Vec, Vec, Vec];
}

/* ── Published places → positions in space, from Earth's centre ── */
const along = (axes: [Vec, Vec, Vec], x: number, y: number, z: number): Vec =>
  add(add(mul(axes[0], x), mul(axes[1], y)), mul(axes[2], z));
// A geodetic latitude, longitude and height above Earth's ellipsoid.
function earthPlace(seconds: number, lat: number, lon: number, heightKm: number): Vec {
  const e2 = FLAT * (2 - FLAT), sin = Math.sin(lat * RAD), cos = Math.cos(lat * RAD);
  const n = R_E / Math.sqrt(1 - e2 * sin * sin);
  return along(earthAxes(seconds), (n + heightKm) * cos * Math.cos(lon * RAD), (n + heightKm) * cos * Math.sin(lon * RAD), (n * (1 - e2) + heightKm) * sin);
}
// A latitude and longitude on the Moon, and a height above the landing
// site's radius.
function moonPlace(seconds: number, lat: number, lon: number, heightKm: number): Vec {
  const r = R_SITE + heightKm, cos = Math.cos(lat * RAD);
  return add(moonAt(seconds), along(moonAxes(seconds), r * cos * Math.cos(lon * RAD), r * cos * Math.sin(lon * RAD), r * Math.sin(lat * RAD)));
}

/* ── Gravity, and a coast under it ── */
function gravity(seconds: number, r: Vec): Vec {
  const d = len(r), k = earth0[2], z = dot(r, k);
  let a = mul(r, -MU_E / d ** 3);
  const bulge = -1.5 * J2 * MU_E * R_E ** 2 / d ** 5;
  a = add(a, add(mul(r, bulge * (1 - 5 * z * z / (d * d))), mul(k, bulge * 2 * z)));
  for (const [mu, body] of [[MU_M, moonAt(seconds)], [MU_S, sunAt(seconds)]] as const) {
    const to = sub(body, r);
    a = add(a, sub(mul(to, mu / len(to) ** 3), mul(body, mu / len(body) ** 3)));
  }
  return a;
}
type Point = { t: number; p: Vec; v: Vec };
// Fourth-order Runge-Kutta, stepping a fiftieth of a radian of whichever
// orbit, round Earth or round the Moon, is the tighter.
function coast(from: Point, until: number, record?: Point[]): Point {
  let { t, p, v } = from;
  record?.push({ t, p, v });
  while (t < until - 1e-9) {
    const toMoon = len(sub(moonAt(t), p));
    const pace = Math.min(Math.sqrt(len(p) ** 3 / MU_E), Math.sqrt(toMoon ** 3 / MU_M));
    const h = Math.min(until - t, Math.max(0.5, Math.min(300, pace * 0.02)));
    const k1v = gravity(t, p), k1p = v;
    const k2v = gravity(t + h / 2, add(p, mul(k1p, h / 2))), k2p = add(v, mul(k1v, h / 2));
    const k3v = gravity(t + h / 2, add(p, mul(k2p, h / 2))), k3p = add(v, mul(k2v, h / 2));
    const k4v = gravity(t + h, add(p, mul(k3p, h))), k4p = add(v, mul(k3v, h));
    p = add(p, mul(add(add(k1p, mul(add(k2p, k3p), 2)), k4p), h / 6));
    v = add(v, mul(add(add(k1v, mul(add(k2v, k3v), 2)), k4v), h / 6));
    t += h;
    record?.push({ t, p, v });
  }
  return { t, p, v };
}
function solve3(m: number[][], b: Vec): Vec {
  const det = (a: number[][]) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  return [0, 1, 2].map((col) => det(m.map((row, i) => row.map((value, j) => (j === col ? b[i] : value)))) / d) as Vec;
}
// The velocity that leaves `from` at its time and reaches `to` at its time.
function aim(from: { t: number; p: Vec }, to: { t: number; p: Vec }, guess: Vec, label: string): Vec {
  let v = guess, miss = Infinity;
  for (let pass = 0; pass < 60; pass++) {
    const end = coast({ ...from, v }, to.t).p;
    const off = sub(to.p, end);
    miss = len(off);
    if (miss < 0.02) return v;
    const columns = [0, 1, 2].map((k) => {
      const nudged: Vec = [...v]; nudged[k] += 1e-5;
      return mul(sub(coast({ ...from, v: nudged }, to.t).p, end), 1e5);
    });
    const step = solve3([0, 1, 2].map((i) => columns.map((column) => column[i])), off);
    // Long coasts are far from linear: take the step in parts when it is big.
    const scale = Math.min(1, 0.02 / len(step));
    v = add(v, mul(step, scale));
  }
  throw new Error(`${label}: no coast found, still ${miss.toFixed(1)} km off`);
}

// The same for a coast half-way round the Moon, where the two ends and the
// Moon's centre lie almost in a line and so do not fix the plane of the
// orbit: the plane is kept as published, and only the speed along the
// heading and the climb are found. What is left sideways is returned.
function aimInPlane(from: { t: number; p: Vec }, to: { t: number; p: Vec }, guess: Vec, about: (t: number) => Vec) {
  let v = guess;
  const up = unit(sub(from.p, about(from.t)));
  const forward = unit(sub(guess, mul(up, dot(guess, up))));
  for (let pass = 0; pass < 40; pass++) {
    const end = coast({ ...from, v }, to.t).p, off = sub(to.p, end);
    const columns = [forward, up].map((axis) => mul(sub(coast({ ...from, v: add(v, mul(axis, 1e-5)) }, to.t).p, end), 1e5));
    // Least squares in two unknowns.
    const a = dot(columns[0], columns[0]), b = dot(columns[0], columns[1]), d = dot(columns[1], columns[1]);
    const e = dot(columns[0], off), f = dot(columns[1], off), det = a * d - b * b;
    const step: [number, number] = [(e * d - b * f) / det, (a * f - b * e) / det];
    const size = Math.hypot(step[0], step[1]);
    v = add(v, add(mul(forward, step[0] * Math.min(1, 0.02 / size)), mul(up, step[1] * Math.min(1, 0.02 / size))));
    if (size < 1e-7) break;
  }
  return v;
}

/* ── The published record ── */
// Speed, climb angle and compass heading → a velocity, from the centre of
// `body`, at a place whose position from that centre is `r`.
function velocityFrom(r: Vec, pole: Vec, speed: number, climbDeg: number, headingDeg: number): Vec {
  const up = unit(r), east = unit(cross(pole, up)), north = cross(up, east);
  const c = Math.cos(climbDeg * RAD), h = headingDeg * RAD;
  return mul(add(add(mul(north, c * Math.cos(h)), mul(east, c * Math.sin(h))), mul(up, Math.sin(climbDeg * RAD))), speed);
}
function describe(r: Vec, v: Vec, pole: Vec) {
  const up = unit(r), east = unit(cross(pole, up)), north = cross(up, east), speed = len(v);
  return { speed, climb: Math.asin(dot(v, up) / speed) / RAD, heading: Math.atan2(dot(v, east), dot(v, north)) / RAD };
}
type Node = { name: string; body: "earth" | "moon"; t: number; lat: number; lon: number; alt: number; ftPerSec: number; climb: number; heading: number };
const node = (name: string, body: Node["body"], t: number, lat: number, lon: number, altNmi: number, ftPerSec: number, climb: number, heading: number): Node =>
  ({ name, body, t, lat, lon, alt: altNmi * NMI, ftPerSec, climb, heading });
// Mission report table 7-II (south and west negative; altitude in nautical
// miles). The spacecraft/S-IVB ejection row (4:16:59.1) is left out: its
// altitude as printed, 3,506.5 miles, is below the row before it.
const N = {
  insertion: node("Earth orbit insertion", "earth", 709.33, 32.672, -52.6941, 626909 * FT / NMI, 25567.9, 0.012, 88.848),
  ignition: node("Third stage relights", "earth", get(2, 44, 16.2), -5.03, 172.55, 105.8, 25562, 0.02, 57.78),
  tli: node("Translunar injection", "earth", get(2, 50, 13.2), 9.98, -164.84, 180.6, 35546, 7.37, 60.07),
  separation: node("Command ship leaves the third stage", "earth", get(3, 17, 4.6), 31.16, -88.76, 4110.9, 24456.8, 46.24, 95.10),
  docking: node("Docking with the lander", "earth", get(3, 24, 3.1), 30.18, -81.71, 5317.6, 22662.5, 44.94, 99.57),
  evasive: node("Leaving the third stage behind", "earth", get(4, 40, 1.8), 21.16, -68.46, 16620.8, 14680.0, 64.30, 113.73),
  midcourse: node("Midcourse correction", "earth", get(26, 44, 58.7), 5.99, -11.16, 109475.3, 5025.0, 77.05, 120.88),
  loi: node("Lunar orbit insertion, start", "moon", get(75, 49, 50.4), -1.57, -169.58, 86.7, 8250.0, -9.99, -62.80),
  loiEnd: node("Lunar orbit insertion, end", "moon", get(75, 55, 48.0), 0.16, 167.13, 60.1, 5479.0, -0.20, -66.89),
  circular: node("Circularization", "moon", get(80, 11, 36.8), -0.02, 170.09, 61.8, 5477.3, -0.49, -66.55),
  undocking: node("Undocking", "moon", get(100, 12, 0), 1.11, 116.21, 62.9, 5333.8, 0.16, -89.13),
  parting: node("Command ship moves away", "moon", get(100, 39, 52.9), 0.99, 31.86, 62.7, 5332.7, -0.13, -106.89),
  doi: node("Descent orbit insertion", "moon", get(101, 36, 14.0), -1.12, -140.20, 56.4, 5364.9, 0.10, -75.70),
  pdi: node("Powered descent starts", "moon", get(102, 33, 5), 1.02, 39.39, 6.4, 5564.9, 0.03, -104.23),
  orbit: node("Lander back in orbit", "moon", get(124, 29, 15.7), 0.73, 12.99, 10.0, 5537.9, 0.28, -108.15),
  csi: node("Coelliptic sequence initiation", "moon", get(125, 19, 35.0), -0.98, -147.12, 47.4, 5328.1, 0.11, -77.98),
  tpi: node("Terminal phase initiation", "moon", get(127, 3, 51.8), -1.17, -110.28, 44.1, 5391.5, -0.16, -93.16),
  tpf: node("Terminal phase finalization", "moon", get(127, 46, 9.8), 0.80, 118.61, 7.6, 5339.7, 0.42, -70.45),
  redocking: node("Docking in lunar orbit", "moon", get(128, 3, 0), 1.18, 67.31, 60.6, 5341.5, 0.16, -87.63),
  jettison: node("Lander let go", "moon", get(130, 9, 31.2), 1.10, 41.85, 61.6, 5335.9, 0.15, -97.81),
  parted: node("Final separation", "moon", get(130, 30, 1.0), 0.08, -20.19, 62.7, 5330.1, -0.05, -52.86),
  tei: node("Transearth injection, start", "moon", get(135, 23, 42.3), -0.16, 164.02, 52.4, 5376.0, -0.03, -62.77),
  teiEnd: node("Transearth injection, end", "moon", get(135, 26, 13.7), 0.50, 154.02, 58.1, 8589.0, 5.13, -62.60),
  homeward: node("Midcourse correction, homeward", "earth", get(150, 29, 57.4), -13.16, -37.79, 169087.2, 4075.0, -80.34, 129.30),
  cmSm: node("Command module leaves the service module", "earth", get(194, 49, 12.7), -35.09, 122.54, 1778.3, 29615.5, -35.26, 69.27),
  // Table 7-VII: the top of the air, 400,000 feet up.
  entry: node("Entry interface", "earth", get(195, 3, 5.7), -3.19, 171.96, 65.8, 36194.4, -6.48, 50.18),
};
// The terminal phase finalization row's altitude as printed, 7.6 miles, is
// lower than the lander was a quarter of an hour before docking at 60.6; it
// is not used as a place, and the lander coasts from terminal phase
// initiation to docking.
const where = (n: Node) => (n.body === "earth" ? earthPlace(n.t, n.lat, n.lon, n.alt) : moonPlace(n.t, n.lat, n.lon, n.alt));
const pole = (n: Node) => (n.body === "earth" ? earth0[2] : moonAxes(n.t)[2]);
const centreVelocity = (n: Node): Vec => (n.body === "earth" ? [0, 0, 0] : moonVelocityAt(n.t));
const centre = (n: Node): Vec => (n.body === "earth" ? [0, 0, 0] : moonAt(n.t));
// The published velocity at a node, from Earth's centre.
const published = (n: Node) => add(velocityFrom(sub(where(n), centre(n)), pole(n), n.ftPerSec * FT, n.climb, n.heading), centreVelocity(n));
const at = (n: Node) => ({ t: n.t, p: where(n) });

/* ── The coasts ── */
type Leg = { from: Node; to: Node; leave: Vec; arrive: Vec; points: Point[] };
function leg(from: Node, to: Node, guess = published(from)): Leg {
  const leave = aim(at(from), at(to), guess, `${from.name} → ${to.name}`);
  const points: Point[] = [];
  const end = coast({ ...at(from), v: leave }, to.t, points);
  return { from, to, leave, arrive: end.v, points };
}
// A firing, or a fall through air: a smooth curve from one state to another.
function drawn(from: Point, to: Point, steps: number): Point[] {
  const span = to.t - from.t, out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
    const d00 = (6 * u ** 2 - 6 * u) / span, d10 = 3 * u ** 2 - 4 * u + 1, d01 = -d00, d11 = 3 * u ** 2 - 2 * u;
    out.push({
      t: from.t + span * u,
      p: [0, 1, 2].map((k) => h00 * from.p[k] + h10 * span * from.v[k] + h01 * to.p[k] + h11 * span * to.v[k]) as Vec,
      v: [0, 1, 2].map((k) => d00 * from.p[k] + d10 * from.v[k] + d01 * to.p[k] + d11 * to.v[k]) as Vec,
    });
  }
  return out;
}
// The same, but drawn in a frame fixed to a turning body, so that a curve
// that ends on the ground ends at rest on it. `place(t, lat, lon, heightKm)`
// is that body's map; the curve runs over the ground from one place to the
// other while its height follows `height(u)`.
function overGround(place: typeof earthPlace, from: { t: number; lat: number; lon: number }, to: { t: number; lat: number; lon: number },
  height: (u: number) => number, ease: (u: number) => number, steps: number): Point[] {
  const out: Point[] = [];
  const a = [Math.cos(from.lat * RAD) * Math.cos(from.lon * RAD), Math.cos(from.lat * RAD) * Math.sin(from.lon * RAD), Math.sin(from.lat * RAD)] as Vec;
  const b = [Math.cos(to.lat * RAD) * Math.cos(to.lon * RAD), Math.cos(to.lat * RAD) * Math.sin(to.lon * RAD), Math.sin(to.lat * RAD)] as Vec;
  const arc = Math.acos(dot(a, b));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, f = ease(u);
    const d = add(mul(a, Math.sin((1 - f) * arc) / Math.sin(arc)), mul(b, Math.sin(f * arc) / Math.sin(arc)));
    const t = from.t + (to.t - from.t) * u;
    out.push({ t, p: place(t, Math.asin(d[2]) / RAD, Math.atan2(d[1], d[0]) / RAD, height(u)), v: [0, 0, 0] });
  }
  for (let i = 0; i < out.length; i++) {
    const before = out[Math.max(0, i - 1)], after = out[Math.min(out.length - 1, i + 1)];
    out[i].v = mul(sub(after.p, before.p), 1 / (after.t - before.t));
  }
  return out;
}

// The climb to orbit: Apollo by the Numbers, "Apollo 11 ascent phase":
// seconds, altitude (n mi), geocentric latitude, longitude.
const ASCENT: [number, number, number, number][] = [
  [0.63, 0.032, 28.4470, -80.6041], [135.20, 23.761, 28.5739, -80.1517], [161.63, 35.701, 28.7007, -79.6908],
  [460.62, 97.280, 30.9513, -69.4309], [548.22, 101.142, 31.7089, -64.1983], [709.33, 103.176, 32.5027, -52.6941],
];
// Geocentric latitude → geodetic, on the ground.
const geodetic = (lat: number) => Math.atan(Math.tan(lat * RAD) / (1 - FLAT) ** 2) / RAD;
// A smooth curve through the six: each of height, latitude and longitude
// against time, by monotone cubic interpolation.
function through(xs: number[], ys: number[]) {
  const n = xs.length, d: number[] = [], m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x: number) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h;
    return (2 * u ** 3 - 3 * u ** 2 + 1) * ys[i] + (u ** 3 - 2 * u ** 2 + u) * h * m[i] + (-2 * u ** 3 + 3 * u ** 2) * ys[i + 1] + (u ** 3 - u ** 2) * h * m[i + 1];
  };
}
const ascentTimes = ASCENT.map((row) => row[0]);
const ascentHeight = through(ascentTimes, ASCENT.map((row) => row[1] * NMI));
const ascentLat = through(ascentTimes, ASCENT.map((row) => geodetic(row[2])));
const ascentLon = through(ascentTimes, ASCENT.map((row) => row[3]));
const ascent: Point[] = [];
for (let t = 0; t < 709.33; t += 10) ascent.push({ t, p: earthPlace(t, ascentLat(Math.max(0.63, t)), ascentLon(Math.max(0.63, t)), ascentHeight(Math.max(0.63, t))), v: [0, 0, 0] });
ascent.forEach((point, i) => {
  const before = ascent[Math.max(0, i - 1)], after = ascent[Math.min(ascent.length - 1, i + 1)];
  point.v = mul(sub(after.p, before.p), 1 / (after.t - before.t));
});

// Out: one and a half times round Earth, the burn, and the coast to the Moon.
const parking = leg(N.insertion, N.ignition);
const toEvasive = leg(N.tli, N.evasive);
const toMidcourse = leg(N.evasive, N.midcourse);
const toMoon = leg(N.midcourse, N.loi);
const burnOut = drawn({ ...at(N.ignition), v: parking.arrive }, { ...at(N.tli), v: toEvasive.leave }, 24);

// Round the Moon. The report's headings there are not measured from the
// Moon's own north (they range from -53° to -108° on an orbit that never
// strays more than 1.3° from the equator), so a first guess for each coast
// takes its plane from the coast before it, and only its speed and climb
// from the report: after the firing, where there was one.
const inPlaneOf = (before: Leg, n: Node, ftPerSec: number, climbDeg: number): Vec => {
  const end = before.points[before.points.length - 1];
  const normal = unit(cross(sub(end.p, moonAt(end.t)), sub(end.v, moonVelocityAt(end.t))));
  const up = unit(sub(where(n), moonAt(n.t))), forward = unit(cross(normal, up));
  return add(mul(add(mul(forward, Math.cos(climbDeg * RAD)), mul(up, Math.sin(climbDeg * RAD))), ftPerSec * FT), moonVelocityAt(n.t));
};
const firstOrbits = leg(N.loiEnd, N.circular, inPlaneOf(toMoon, N.loiEnd, 5479.0, -0.20));
const braking = drawn({ ...at(N.loi), v: toMoon.arrive }, { ...at(N.loiEnd), v: firstOrbits.leave }, 24);
const toUndocking = leg(N.circular, N.undocking, inPlaneOf(firstOrbits, N.circular, 5338.3, 0.32));
const toParting = leg(N.undocking, N.parting, inPlaneOf(toUndocking, N.undocking, 5333.8, 0.16));
const alone = leg(N.parting, N.redocking, inPlaneOf(toParting, N.parting, 5332.2, -0.16));
const toJettison = leg(N.redocking, N.jettison, inPlaneOf(alone, N.redocking, 5341.5, 0.16));
const toParted = leg(N.jettison, N.parted, inPlaneOf(toJettison, N.jettison, 5335.9, 0.15));
const toTei = leg(N.parted, N.tei, inPlaneOf(toParted, N.parted, 5326.9, -0.02));

// Round the Moon: the lander. Down: a coast to the low point, then the
// landing drawn from there to the ground. Up: drawn from the ground to
// orbit, then three coasts to the command ship.
const LANDING = get(102, 45, 39.9), LIFTOFF = get(124, 22, 0.8);
const toDoi = leg(N.parting, N.doi, inPlaneOf(toParting, N.parting, 5332.7, -0.13));
// The descent orbit is that half-way coast. It ends where it ends, a little
// to one side of the published place, and the landing is drawn from there.
const toPdi: Leg = (() => {
  const leave = aimInPlane(at(N.doi), at(N.pdi), inPlaneOf(toDoi, N.doi, 5284.9, -0.06), moonAt);
  const points: Point[] = [];
  const end = coast({ ...at(N.doi), v: leave }, N.pdi.t, points);
  return { from: N.doi, to: N.pdi, leave, arrive: end.v, points };
})();
const pdiMissKm = len(sub(toPdi.points[toPdi.points.length - 1].p, where(N.pdi)));
const siteAt = (t: number, heightKm = 0) => moonPlace(t, SITE.lat, SITE.lon, heightKm);
const siteVelocity = (t: number) => mul(sub(siteAt(t + 1), siteAt(t - 1)), 0.5);
const landing = drawn({ t: N.pdi.t, p: toPdi.points[toPdi.points.length - 1].p, v: toPdi.arrive }, { t: LANDING, p: siteAt(LANDING), v: siteVelocity(LANDING) }, 60);
const toCsi = leg(N.orbit, N.csi, inPlaneOf(alone, N.orbit, 5537.9, 0.28));
const toTpi = leg(N.csi, N.tpi, inPlaneOf(toCsi, N.csi, 5376.6, 0.09));
const toRedocking = leg(N.tpi, N.redocking, inPlaneOf(toTpi, N.tpi, 5413.2, -0.03));
const liftoff = drawn({ t: LIFTOFF, p: siteAt(LIFTOFF), v: siteVelocity(LIFTOFF) }, { ...at(N.orbit), v: toCsi.leave }, 40);
const onMoon: Point[] = [];
for (let t = LANDING; t <= LIFTOFF; t += 1800) onMoon.push({ t, p: siteAt(t), v: siteVelocity(t) });

// Back: the burn for home, the coast, and the fall through the air.
const toHomeward = leg(N.teiEnd, N.homeward, inPlaneOf(toTei, N.teiEnd, 8589.0, 5.13));
// The coast home runs straight to the top of the air, 400,000 feet up: the
// one place on the way in that the report fixes to a height. The row before
// it, where the command module left the service module a quarter of an hour
// earlier, is passed without being used, and compared.
const toEntry = leg(N.homeward, N.entry);
const entryPoint = toEntry.points[toEntry.points.length - 1];
const heightKm = (p: Vec) => {
  const sin = dot(unit(p), earth0[2]);
  return len(p) - R_E * (1 - FLAT) / Math.sqrt(1 - FLAT * (2 - FLAT) * (1 - sin * sin));
};
const burnHome = drawn({ ...at(N.tei), v: toTei.arrive }, { ...at(N.teiEnd), v: toHomeward.leave }, 16);
const SPLASHDOWN = get(195, 18, 35);
// Most of the speed and the height are lost in the first minutes.
const fall = overGround(earthPlace, { t: N.entry.t, lat: N.entry.lat, lon: N.entry.lon }, { t: SPLASHDOWN, lat: SPLASH.lat, lon: SPLASH.lon },
  (u) => N.entry.alt * (1 - u) ** 2.4, (u) => 1 - (1 - u) ** 2.6, 40);

/* ── Thinning: keep a sample wherever the path has turned or time has passed ── */
function thin(points: Point[], centreAt: (t: number) => Vec, maxTurnDeg: number, maxSeconds: number): Point[] {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const last = out[out.length - 1], here = points[i];
    const a = unit(sub(last.p, centreAt(last.t))), b = unit(sub(here.p, centreAt(here.t)));
    const swept = Math.acos(Math.min(1, dot(a, b))) / RAD;
    const turned = Math.acos(Math.min(1, dot(unit(last.v), unit(here.v)))) / RAD;
    if (Math.max(swept, turned) >= maxTurnDeg || here.t - last.t >= maxSeconds) out.push(here);
  }
  out.push(points[points.length - 1]);
  return out;
}
const join = (...parts: Point[][]) => parts.flat().filter((point, i, all) => i === 0 || point.t > all[i - 1].t + 1e-6);
const ORIGIN = (): Vec => [0, 0, 0];

const outPoints = join(ascent, thin(parking.points, ORIGIN, 3, 600), burnOut, thin(toEvasive.points, ORIGIN, 2, 900), thin(toMidcourse.points, ORIGIN, 1.5, 3600), thin(toMoon.points, moonAt, 3, 3600), braking, thin(firstOrbits.points, moonAt, 5, 3600).slice(0, 8));
const backPoints = join(thin(toTei.points, moonAt, 5, 3600).slice(-8), burnHome, thin(toHomeward.points, moonAt, 3, 3600), thin(toEntry.points, ORIGIN, 1.5, 3600), fall);
const columbiaPoints = join(thin(toMoon.points, moonAt, 3, 3600).slice(-14), braking, ...[firstOrbits, toUndocking, toParting, alone, toJettison, toParted, toTei].map((l) => thin(l.points, moonAt, 5, 3600)), burnHome, thin(toHomeward.points, moonAt, 3, 3600).slice(0, 14));
const eaglePoints = join(thin(toParting.points, moonAt, 5, 3600), thin(toDoi.points, moonAt, 5, 3600), thin(toPdi.points, moonAt, 4, 3600), landing, onMoon, liftoff,
  ...[toCsi, toTpi, toRedocking].map((l) => thin(l.points, moonAt, 5, 3600)));

const geoRow = (point: Point) => [round(days(point.t), 6), ...point.p.map((km) => round(km, len(point.p) < 20000 ? 1 : 0)), round(len(point.v), 3)];
// From the Moon's centre, with the speed relative to the Moon.
const moonRow = (point: Point) => {
  const p = sub(point.p, moonAt(point.t)), v = sub(point.v, moonVelocityAt(point.t));
  return [round(days(point.t), 6), ...p.map((km) => round(km, len(p) < 1800 ? 2 : 1)), round(len(v), 3)];
};

/* ── What the rebuilt path says, against the record ── */
const compare = (n: Node, v: Vec) => {
  const got = describe(sub(where(n), centre(n)), sub(v, centreVelocity(n)), pole(n));
  return { kmPerSec: round(got.speed, 4), climb: round(got.climb, 2), heading: round(got.heading, 2) };
};
const legs = [parking, toEvasive, toMidcourse, toMoon, firstOrbits, toUndocking, toParting, alone, toJettison, toParted, toTei,
  toDoi, toPdi, toCsi, toTpi, toRedocking, toHomeward, toEntry];
const nodes = Object.entries(N).map(([key, n]) => {
  const arriving = legs.find((l) => l.to === n), leaving = legs.find((l) => l.from === n);
  return {
    key, name: n.name, body: n.body, get: round(n.t, 1),
    published: { kmPerSec: round(n.ftPerSec * FT, 4), climb: n.climb, heading: n.heading },
    ...(arriving ? { arriving: compare(n, arriving.arrive) } : {}),
    ...(leaving ? { leaving: compare(n, leaving.leave) } : {}),
  };
});
// The docking row the coast to the evasive manoeuvre passes without using.
const passing = (n: Node) => { const p = coast({ ...at(N.tli), v: toEvasive.leave }, n.t); return { km: round(len(sub(p.p, where(n))), 1), ...compare(n, p.v) }; };
const dockingMissKm = passing(N.docking).km;

// The whole flight as one list, for searching.
const everything = join(parking.points, burnOut, toEvasive.points, toMidcourse.points, toMoon.points);
const homeward = join(toHomeward.points, toEntry.points);
const toMoonKm = (point: Point) => len(sub(point.p, moonAt(point.t)));
// Where the Moon's pull on the spacecraft overtakes Earth's. NASA's
// "equigravisphere" (61:39:55) is an earlier line, drawn another way: see
// the README.
const pullRatio = (point: Point) => (MU_M / toMoonKm(point) ** 2) / (MU_E / len(point.p) ** 2);
const crossing = toMoon.points.find((point) => pullRatio(point) >= 1)!;
const slowest = everything.reduce((best, point) => (len(point.v) < len(best.v) ? point : best));
const lunarOrbit = join(...[firstOrbits, toUndocking, toParting, alone, toJettison, toParted, toTei].map((l) => l.points));
const farthest = lunarOrbit.reduce((best, point) => (len(point.p) > len(best.p) ? point : best));
// Passes behind the Moon as seen from Earth's centre: out of radio contact.
const hidden = (point: Point) => {
  const moon = moonAt(point.t), toCraft = sub(point.p, moon), line = unit(moon);
  const beyond = dot(toCraft, line);
  return beyond > 0 && len(sub(toCraft, mul(line, beyond))) < R_MOON;
};
const blackouts: [number, number][] = [];
for (const [i, point] of join(toMoon.points, braking, lunarOrbit, burnHome, toHomeward.points.slice(0, 400)).entries()) {
  const dark = hidden(point);
  if (dark && (!blackouts.length || blackouts[blackouts.length - 1][1] > 0) && i > 0) blackouts.push([point.t, -1]);
  if (!dark && blackouts.length && blackouts[blackouts.length - 1][1] < 0) blackouts[blackouts.length - 1][1] = point.t;
}
// Times round the Moon: each pass over the longitude of lunar orbit insertion.
let turns = 0, lastAngle = 0, sweep = 0;
lunarOrbit.forEach((point, i) => {
  const axes = moonAxes(point.t), p = sub(point.p, moonAt(point.t));
  const angle = Math.atan2(dot(p, axes[1]), dot(p, axes[0]));
  if (i) { let step = angle - lastAngle; if (step > Math.PI) step -= 2 * Math.PI; if (step < -Math.PI) step += 2 * Math.PI; sweep += Math.abs(step); }
  lastAngle = angle;
});
turns = sweep / (2 * Math.PI);
const lowestKm = (points: Point[]) => Math.min(...points.map((point) => toMoonKm(point) - R_SITE));
const pathKm = (points: Point[]) => points.slice(1).reduce((sum, point, i) => sum + len(sub(point.p, points[i].p)), 0);

const checks = {
  earthTurnDriftDeg: round(earthDriftDeg, 4),
  dockingMissKm: round(dockingMissKm, 1),
  pdiMissKm: round(pdiMissKm, 1),
  equigravisphere: { get: round(crossing.t, 0), fromEarthKm: Math.round(len(crossing.p)), fromMoonKm: Math.round(toMoonKm(crossing)) },
  slowest: { get: round(slowest.t, 0), kmPerSec: round(len(slowest.v), 3), fromEarthKm: Math.round(len(slowest.p)) },
  atNasaEquigravisphere: (() => { const point = toMoon.points.reduce((best, here) => (Math.abs(here.t - get(61, 39, 55)) < Math.abs(best.t - get(61, 39, 55)) ? here : best)); return { fromEarthKm: Math.round(len(point.p)), fromMoonKm: Math.round(toMoonKm(point)) }; })(),
  tliKmPerSec: round(len(toEvasive.leave), 3),
  arrivalKmPerSec: round(len(sub(toMoon.arrive, moonVelocityAt(N.loi.t))), 3),
  farthestFromEarthKm: Math.round(len(farthest.p)),
  moonAtLandingKm: Math.round(len(moonAt(LANDING))),
  lunarOrbits: round(turns, 2),
  firstOrbitKm: [round(lowestKm(firstOrbits.points), 1), round(Math.max(...firstOrbits.points.map((point) => toMoonKm(point) - R_SITE)), 1)],
  descentOrbitLowKm: round(lowestKm(toPdi.points), 1),
  blackouts: blackouts.map(([from, to]) => [round(from, 0), round(to, 0)]),
  entryKmPerSec: round(len(entryPoint.v), 3),
  parkingKm: [round(Math.min(...parking.points.map((point) => heightKm(point.p))), 1), round(Math.max(...parking.points.map((point) => heightKm(point.p))), 1)],
  passing: { separation: passing(N.separation), docking: passing(N.docking), cmSm: (() => { const p = coast({ ...at(N.homeward), v: toEntry.leave }, N.cmSm.t); return { km: round(len(sub(p.p, where(N.cmSm))), 1), ...compare(N.cmSm, p.v) }; })() },
  outKm: Math.round(pathKm(everything)),
  backKm: Math.round(pathKm(homeward)),
  sunAtSiteDeg: round(90 - Math.acos(dot(unit(sub(siteAt(LANDING), moonAt(LANDING))), unit(sub(sunAt(LANDING), moonAt(LANDING))))) / RAD, 1),
};

/* ── Output ── */
const hourly = <T,>(rows: T[], every: number) => rows.filter((_, i) => i % every === 0);
const out = {
  source: "Rebuilt from NASA's published record: Apollo 11 Mission Report (MSC-00171) tables 7-II and 7-VII and Apollo by the Numbers (SP-2000-4029), coasting between published positions under the gravity of Earth, Moon and Sun; the Moon, the Sun and both bodies' orientation from NASA/JPL Horizons. Ecliptic of J2000, km, times in UTC.",
  generated: new Date().toISOString().slice(0, 10),
  epoch: EPOCH,
  earth: { prime: earth0[0].map((v) => round(v, 6)), pole: earth0[2].map((v) => round(v, 6)), radPerDay: round(EARTH_RATE * 86400, 8), radiusKm: R_E },
  moonRadiusKm: R_MOON, siteRadiusKm: R_SITE,
  sites: { pad: PAD, landing: SITE, splashdown: SPLASH },
  moon: hourly(moonStates, 3).map((s) => [round(s.t, 5), ...s.p.map((km) => Math.round(km))]),
  moonAxes: hourly(moonX, 2).map((s) => { const axes = moonAxes((s.t) * 86400); return [round(s.t, 5), ...axes[0].map((v) => round(v, 5)), ...axes[2].map((v) => round(v, 5))]; }),
  // Daily, and the last state too, so the Sun is not held still through the
  // last hours of the flight.
  sun: [...hourly(sunStates, 12), sunStates[sunStates.length - 1]].map((s) => [round(s.t, 4), ...unit(s.p).map((v) => round(v, 5))]),
  out: outPoints.map(geoRow),
  back: backPoints.map(geoRow),
  columbia: columbiaPoints.map(moonRow),
  eagle: eaglePoints.map(moonRow),
  events: {
    liftoff: 0.63, insertion: N.insertion.t, ignition: N.ignition.t, tli: N.tli.t, docking: N.docking.t, midcourse: N.midcourse.t,
    equigravisphere: get(61, 39, 55), loi: N.loi.t, loiEnd: N.loiEnd.t, undocking: N.undocking.t, doi: N.doi.t, pdi: N.pdi.t,
    landing: LANDING, hatch: get(109, 7, 33), firstStep: get(109, 24, 15), secondOut: get(109, 43, 16), hatchClosed: get(111, 39, 13),
    lunarLiftoff: LIFTOFF, orbit: N.orbit.t, redocking: N.redocking.t, jettison: N.jettison.t, tei: N.tei.t, teiEnd: N.teiEnd.t,
    cmSm: N.cmSm.t, entry: N.entry.t, splashdown: SPLASHDOWN,
  },
  drawn: [[0, N.insertion.t], [N.ignition.t, N.tli.t], [N.loi.t, N.loiEnd.t], [N.pdi.t, LANDING], [LIFTOFF, N.orbit.t], [N.tei.t, N.teiEnd.t], [N.entry.t, SPLASHDOWN]],
  nodes,
  checks,
};
const path = fileURLToPath(new URL("../public/assets/missions/apollo-11/trajectory.json", import.meta.url));
writeFileSync(path, JSON.stringify(out));
console.log(`wrote ${path}: ${(JSON.stringify(out).length / 1024).toFixed(1)} KB; out ${outPoints.length}, back ${backPoints.length}, columbia ${columbiaPoints.length}, eagle ${eaglePoints.length}`);
for (const n of nodes) console.log(n.name.padEnd(42), JSON.stringify(n.published), "arr", JSON.stringify(n.arriving ?? null), "dep", JSON.stringify(n.leaving ?? null));
console.log(checks);
