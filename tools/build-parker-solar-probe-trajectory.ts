// Builds public/assets/missions/parker-solar-probe/trajectory.json from JPL
// Horizons.
//
//   bun tools/build-parker-solar-probe-trajectory.ts [--cache DIR]
//
// Everything the Parker Solar Probe page draws about where the spacecraft
// was, is, and how fast it moved comes from this file, so the page never
// invents a path. Horizons target -96 is Parker Solar Probe. Its trajectory
// starts at 08:17 TDB on 2018-08-12, three quarters of an hour after
// lift-off; it is fitted to tracking up to the date Horizons names in its
// record (kept in `tracking`), a prediction from there, and the mission's
// reference plan to 2030-01-01, where it ends. Vectors are geometric states in the ecliptic-of-J2000 frame, with
// times in UTC (see tools/horizons.ts). `--cache DIR` keeps the raw replies
// so a second run does not ask again.
//
// Output (distances in AU unless noted, times as days since 2018-08-12 00:00
// UTC):
//   path        heliocentric position and speed from launch to the end of
//               the data. The orbit is a long thin ellipse flown fastest
//               where it bends hardest, so the samples are spaced by angle
//               round the Sun (five degrees), not by time: minutes apart at
//               closest approach, days apart at the far end.
//   perihelia   every closest pass to the Sun: its number, when, how far
//               from the Sun's centre (km) and how fast
//   aphelia     every farthest point: when, how far (AU) and how slow
//   venusFlybys the seven passes of Venus: when, how far from its centre
//               (km), and the orbit's period before and after (days)
//   orbits      the seven orbits the Venus flybys set up, one after each: first and
//               last mission day, period, closest distance and top speed
//   venus       the seventh flyby: the path relative to Venus's centre, km
//   passes      two closest passes relative to the Sun's centre, in km:
//               `first`, perihelion 8, when the spacecraft first flew inside
//               the corona, and `closest`, perihelion 22, the first at the
//               final distance
//   launch      how fast Earth and the spacecraft were moving round the Sun
//               once it was clear of Earth
//   tracking    from Horizons' own record for -96: the last day of tracking
//               the trajectory is fitted to, and when the record was
//               revised. Every position after that day is a prediction, and
//               the page says so.
//   checks      samples the tests hold the page's arithmetic to
//   planetChecks  planet positions the tests hold the Kepler model to

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, DAY_MS } from "../public/mission-orbits.js";
import { closest, dot, horizons, kmRow, norm, round, speed, sub, utc, type State } from "./horizons.ts";

const EPOCH = "2018-08-12T00:00:00Z";
const EPOCH_MS = Date.parse(EPOCH);
const { vectors, stateAt } = horizons(EPOCH);
const PSP = "-96";
const SUN = "500@10";
const VENUS = "500@299";
const HOUR_MS = DAY_MS / 24;
const SUN_RADIUS_KM = 695700;
const VENUS_RADIUS_KM = 6051.8;
const msOf = (day: number) => EPOCH_MS + day * DAY_MS;
const when = (day: number) => new Date(msOf(day)).toISOString().slice(0, 16);

// The first state Horizons has, to the next whole ten minutes, and the last.
const FIRST = utc(2018, 8, 12, 8, 20);
const LAST = utc(2029, 12, 31, 23, 0);

/* ── The whole flight, two-hourly, a year at a time ── */
const coarse: State[] = [];
for (let year = 2018; year <= 2029; year++) {
  const from = year === 2018 ? FIRST : utc(year, 1, 1), to = year === 2029 ? LAST : utc(year + 1, 1, 1);
  const rows = await vectors(PSP, SUN, from, to, "2h");
  coarse.push(...(coarse.length ? rows.slice(1) : rows));
}

/* ── Every turning point of the distance from the Sun ── */
const turning = (sign: 1 | -1) => {
  const found: number[] = [];
  for (let i = 1; i < coarse.length - 1; i++) {
    const [a, b, c] = [coarse[i - 1], coarse[i], coarse[i + 1]].map((s) => norm(s.p) * sign);
    if (b <= a && b < c) found.push(i);
  }
  return found;
};

const perihelia: { n: number; day: number; km: number; speed: number; fine: State[] }[] = [];
for (const i of turning(1)) {
  const at = msOf(coarse[i].t);
  // Two-minute steps for two days either side: at the closest passes the
  // spacecraft swings through a degree of its orbit every ten minutes.
  const fine = await vectors(PSP, SUN, at - 2 * DAY_MS, at + 2 * DAY_MS, "2m");
  const near = closest(fine);
  const top = Math.max(...fine.map(speed));
  perihelia.push({ n: perihelia.length + 1, day: near.day, km: near.km, speed: top, fine });
}
const aphelia = turning(-1).map((i) => ({ day: coarse[i].t, au: norm(coarse[i].p) / AU_KM, speed: speed(coarse[i]) }));

/* ── The path, sampled by angle round the Sun ── */
// Everything there is: two-hourly, and two-minute steps through each
// closest pass.
const dense = coarse.concat(perihelia.flatMap((p) => p.fine)).sort((a, b) => a.t - b.t)
  .filter((s, i, all) => i === 0 || s.t - all[i - 1].t > 1e-6);
const STEP_DEG = 5;
const angleBetween = (a: State, b: State) => Math.acos(Math.min(1, dot(a.p, b.p) / (norm(a.p) * norm(b.p)))) * 180 / Math.PI;
const kept: State[] = [dense[0]];
// Each closest pass keeps its own moment, so the path's lowest points are
// the real ones.
const mustKeep = new Set(perihelia.map((p) => {
  let best = 0;
  dense.forEach((s, i) => { if (Math.abs(s.t - p.day) < Math.abs(dense[best].t - p.day)) best = i; });
  return best;
}));
for (let i = 1; i < dense.length; i++) {
  const last = kept.at(-1)!;
  const next = dense[i + 1];
  if (mustKeep.has(i) || !next || angleBetween(last, next) > STEP_DEG) kept.push(dense[i]);
}
const path = kept.map((s) => [round(s.t, 4), ...s.p.map((km) => round(km / AU_KM, 5)), round(speed(s), 2)]);

/* ── Venus ── */
// The dates the mission gives for the seven flybys.
const VENUS_DATES = [utc(2018, 10, 3, 8, 44), utc(2019, 12, 26, 18, 14), utc(2020, 7, 11, 3, 22), utc(2021, 2, 20, 20, 5),
  utc(2021, 10, 16, 9, 30), utc(2023, 8, 21, 12, 3), utc(2024, 11, 6, 18, 0)];
const periodAt = (day: number, side: -1 | 1) => {
  // The time between the closest passes either side of a day, or, before the
  // first, twice the fall from the far point to the Sun.
  const after = perihelia.findIndex((p) => p.day > day);
  const pair = side < 0 ? [perihelia[after - 2], perihelia[after - 1]] : [perihelia[after], perihelia[after + 1]];
  return pair[0] && pair[1] ? pair[1].day - pair[0].day : null;
};
const venusFlybys = [];
const venusFine: State[][] = [];
for (const [index, at] of VENUS_DATES.entries()) {
  const grid = await vectors(PSP, VENUS, at - DAY_MS, at + DAY_MS, "10m");
  const rough = closest(grid);
  const fine = await vectors(PSP, VENUS, msOf(rough.day) - 3 * HOUR_MS, msOf(rough.day) + 3 * HOUR_MS, "1m");
  const near = closest(fine);
  venusFine.push(fine);
  const before = await stateAt(PSP, SUN, msOf(near.day) - 2 * DAY_MS), after = await stateAt(PSP, SUN, msOf(near.day) + 2 * DAY_MS);
  venusFlybys.push({
    n: index + 1, day: round(near.day, 4), closestKm: Math.round(near.km), altitudeKm: Math.round(near.km - VENUS_RADIUS_KM),
    periodBefore: periodAt(near.day, -1) && round(periodAt(near.day, -1)!, 1), periodAfter: round(periodAt(near.day, 1)!, 1),
    speedBefore: round(speed(before), 2), speedAfter: round(speed(after), 2),
  });
}

// The seventh, drawn: three hours either side, a minute apart for the half
// hour round the pass and five minutes apart beyond it.
const seventh = venusFlybys[6], seventhFine = venusFine[6];
const venus = {
  n: 7, closestDay: seventh.day, closestKm: seventh.closestKm, radiusKm: VENUS_RADIUS_KM,
  speed: round(closest(seventhFine).speed, 2),
  path: seventhFine.filter((s, i) => Math.abs(s.t - seventh.day) < 0.25 / 24 * 2 || i % 5 === 0).map(kmRow),
};

/* ── The families of orbit the flybys separate ── */
const orbits = [];
for (let k = 1; k <= 7; k++) {
  const from = venusFlybys[k - 1].day, to = k === 7 ? dense.at(-1)!.t : venusFlybys[k].day;
  const inside = perihelia.filter((p) => p.day > from && p.day < to);
  orbits.push({
    from: round(from, 4), to: round(to, 4),
    perihelia: [inside[0].n, inside.at(-1)!.n],
    periodDays: venusFlybys[k - 1].periodAfter,
    perihelionKm: Math.round(inside[0].km), perihelionRadii: round(inside[0].km / SUN_RADIUS_KM, 2),
    topSpeed: round(Math.max(...inside.map((p) => p.speed)), 2),
  });
}

/* ── Two closest passes, drawn ── */
// Two days either side, relative to the Sun's centre: ten minutes apart
// within twelve hours of the pass, an hour apart beyond.
function pass(n: number) {
  const p = perihelia[n - 1];
  const rows = p.fine.filter((s, i) => (Math.abs(s.t - p.day) < 0.5 ? i % 5 === 0 : i % 30 === 0));
  return {
    n, closestDay: round(p.day, 4), closestKm: Math.round(p.km), topSpeed: round(p.speed, 2),
    path: rows.map((s) => [...kmRow(s), round(speed(s), 2)]),
  };
}
const passes = { first: pass(8), closest: pass(22) };

/* ── Launch ── */
// Ten days out, clear of Earth's pull: how fast Earth was going round the
// Sun, how fast the spacecraft was, and how fast it had left Earth behind.
const tenDays = utc(2018, 8, 22);
const probe = await stateAt(PSP, SUN, tenDays), earth = await stateAt("399", SUN, tenDays);
const leaving = sub(probe.v, earth.v);
const launch = {
  day: round((utc(2018, 8, 12, 7, 31) - EPOCH_MS) / DAY_MS, 4),
  checkedDay: 10,
  earthSpeed: round(speed(earth), 2), probeSpeed: round(speed(probe), 2), leavingSpeed: round(norm(leaving), 2),
  // 180 would be straight backwards along Earth's own motion.
  leavingAngleDeg: round(Math.acos(dot(leaving, earth.v) / (norm(leaving) * speed(earth))) * 180 / Math.PI, 1),
};

/* ── How far the tracking goes ── */
// Horizons' record says, in words, "Fit to post-launch tracking data through
// 2026-Sep-29. Reference planning trajectory for subsequent times." The date
// moves with every new solution, so it is read from the record, not typed in.
const record = await (await fetch("https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=-96&MAKE_EPHEM=NO")).text();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const recordDate = (pattern: RegExp) => {
  const found = record.match(pattern);
  if (!found) throw new Error(`Horizons' record for -96 no longer matches ${pattern}`);
  const [year, month, day] = pattern.source.startsWith("Revised") ? [found[3], found[1], found[2]] : [found[1], found[2], found[3]];
  return utc(Number(year), MONTHS.indexOf(month) + 1, Number(day));
};
const trackedThrough = recordDate(/tracking data through\s+(\d{4})-([A-Z][a-z]{2})-(\d{2})/);
const tracking = {
  through: new Date(trackedThrough).toISOString().slice(0, 10),
  // The first mission day that is a prediction: the midnight that ends it.
  predictedFromDay: (trackedThrough - EPOCH_MS) / DAY_MS + 1,
  recordRevised: new Date(recordDate(/Revised:\s+([A-Z][a-z]{2})\s+(\d{2}),\s+(\d{4})/)).toISOString().slice(0, 10),
};

/* ── What the tests hold the page to ── */
const checks = [];
for (const at of ["2018-11-06T03:27Z", "2021-04-28T12:00Z", "2024-12-24T11:53Z", "2026-12-01T00:00Z", "2027-03-10T00:00Z", "2027-08-20T06:00Z", "2028-06-01T00:00Z", "2029-11-18T00:00Z"]) {
  const fromSun = await stateAt(PSP, SUN, Date.parse(at)), fromEarth = await stateAt(PSP, "500@399", Date.parse(at));
  checks.push({ utc: at, sunKm: Math.round(norm(fromSun.p)), earthKm: Math.round(norm(fromEarth.p)), speed: round(speed(fromSun), 3) });
}
const planetChecks = [];
for (const [name, id, at] of [
  ["earth", "399", "2018-08-12T08:00Z"],
  ["earth", "399", "2026-12-01T00:00Z"],
  ["venus", "299", "2018-10-03T08:44Z"],
  ["venus", "299", "2024-11-06T18:00Z"],
  ["mercury", "199", "2024-12-24T12:00Z"],
] as const) {
  const state = await stateAt(id, SUN, Date.parse(at));
  planetChecks.push({ name, utc: at, au: state.p.map((km) => round(km / AU_KM, 5)) });
}

const out = {
  source: "NASA/JPL Horizons, target -96 (Parker Solar Probe), geometric states, ecliptic of J2000, times in UTC",
  generated: new Date().toISOString().slice(0, 10),
  epoch: EPOCH,
  auKm: AU_KM,
  sunRadiusKm: SUN_RADIUS_KM,
  stepDeg: STEP_DEG,
  path,
  perihelia: perihelia.map((p) => ({ n: p.n, day: round(p.day, 4), km: Math.round(p.km), speed: round(p.speed, 2) })),
  aphelia: aphelia.map((a) => ({ day: round(a.day, 2), au: round(a.au, 4), speed: round(a.speed, 2) })),
  venusFlybys,
  orbits,
  venus,
  passes,
  launch,
  tracking,
  checks,
  planetChecks,
};

const file = fileURLToPath(new URL("../public/assets/missions/parker-solar-probe/trajectory.json", import.meta.url));
writeFileSync(file, JSON.stringify(out));
console.log(`wrote ${file}: ${(JSON.stringify(out).length / 1024).toFixed(1)} KB, ${path.length} path samples from ${dense.length}`);
for (const p of out.perihelia) console.log("perihelion", p.n, when(p.day), p.km, "km", (p.km / SUN_RADIUS_KM).toFixed(2), "radii", p.speed, "km/s");
console.log(out.aphelia.slice(0, 3), out.aphelia.at(-1));
console.log(venusFlybys.map((v) => ({ ...v, when: when(v.day) })));
console.log(orbits);
console.log(venus.closestKm, venus.speed, venus.path.length, passes.first.path.length, passes.closest.path.length);
console.log(launch, tracking, checks);
