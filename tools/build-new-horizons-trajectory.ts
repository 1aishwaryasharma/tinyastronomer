// Builds public/assets/missions/new-horizons/trajectory.json from JPL Horizons.
//
//   bun tools/build-new-horizons-trajectory.ts [--cache DIR]
//
// Everything the New Horizons page draws about where the spacecraft, Pluto,
// its moons or Arrokoth were comes from this file, so the page never invents
// a path. Horizons target -98 is New Horizons: the mission's own navigation
// solutions joined end to end. It starts at 19:50 UTC on 2006-01-19, fifty
// minutes after lift-off, and runs to 2050. Its record gives the date the
// tracking data behind it end (20 July 2026 when this was written); every
// position after that is a prediction, and the date is written into the
// output as `trackedTo` so the page can say so. Vectors are geometric states in the
// ecliptic-of-J2000 frame, with times in UTC (see tools/horizons.ts). `--cache
// DIR` keeps the raw replies so a second run does not ask again.
//
// Output (distances in AU unless noted, times as days since 2006-01-19 00:00
// UTC):
//   cruise      heliocentric position and speed: six-hourly for the first
//               days, daily to April 2006, then every four days until after
//               Pluto
//   deep        the same, 2015 to 2049, every 30 days
//   speed       heliocentric speed from launch to after Pluto, with two-hour
//               steps through the Jupiter flyby, for the chart
//   departure   the path away from Earth for the first day and a half, and
//               the Moon's orbit, relative to Earth's centre, in km
//   jupiter     path relative to Jupiter around closest approach and the four
//               big moons, in km. A moon's rows run on until they close its
//               orbit.
//   encounter   the flight through the Pluto system, relative to the point
//               Pluto and Charon both circle (their barycentre), in km: the
//               path, Pluto, Charon and the four small moons, the closest
//               approaches, and when the spacecraft was in the shadows of
//               Pluto and of Charon
//   pluto, arrokoth
//               each world's heliocentric path through the mission and one
//               whole orbit of it; `arrokoth.meet` is the closest approach,
//               from the mission's own flyby solution
//   trackedTo   the last day of tracking data in Horizons' trajectory
//   flybys      what the Jupiter pass did to the speed and direction
//   checks      Earth-range samples the tests hold the page's arithmetic to
//   planetChecks  planet positions the tests hold the Kepler model to

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, DAY_MS } from "../public/mission-orbits.js";
import { closest, dot, helioRow, horizons, kmRow, norm, round, speed, sub, utc, type State, type Vec } from "./horizons.ts";

const EPOCH = "2006-01-19T00:00:00Z";
const EPOCH_MS = Date.parse(EPOCH);
const { vectors, stateAt } = horizons(EPOCH);
const NH = "-98";
const SUN = "500@10";
const HOUR_MS = DAY_MS / 24;
const msOf = (day: number) => EPOCH_MS + day * DAY_MS;
const when = (day: number) => new Date(msOf(day)).toISOString().slice(0, 19);

// The first reconstructed state, to the next whole ten minutes.
const FIRST = utc(2006, 1, 19, 20, 0);

/* ── Heliocentric path ── */
const sixHourly = await vectors(NH, SUN, FIRST, utc(2006, 1, 23), "6h");
const daily = await vectors(NH, SUN, utc(2006, 1, 23), utc(2006, 4, 1), "1d");
const fourDay = await vectors(NH, SUN, utc(2006, 4, 1), utc(2015, 9, 2), "4d");
const deep = await vectors(NH, SUN, msOf(fourDay.at(-1)!.t), utc(2049, 12, 1), "30d");
const cruise = sixHourly.concat(daily.slice(1), fourDay.slice(1));

/* ── Leaving Earth ── */
const EARTH = "500@399";
const awayFine = await vectors(NH, EARTH, FIRST, utc(2006, 1, 20, 2), "10m");
const awayCoarse = await vectors(NH, EARTH, utc(2006, 1, 20, 2), utc(2006, 1, 21, 12), "30m");
const away = awayFine.concat(awayCoarse.slice(1));
const MOON_PERIOD = 27.3217;
const moon = await vectors("301", EARTH, FIRST, FIRST + MOON_PERIOD * 1.02 * DAY_MS, `${Math.round((MOON_PERIOD * 1440) / 72)}m`, false);
// When it was as far from Earth as the Moon was at that moment.
const moonFine = await vectors("301", EARTH, FIRST, utc(2006, 1, 20, 12), "10m", false);
const awayAll = await vectors(NH, EARTH, FIRST, utc(2006, 1, 20, 12), "10m");
let moonOrbitDay = 0, moonOrbitKm = 0;
for (let i = 1; i < awayAll.length; i++) {
  const [a, b] = [norm(awayAll[i - 1].p) - norm(moonFine[i - 1].p), norm(awayAll[i].p) - norm(moonFine[i].p)];
  if (a < 0 && b >= 0) {
    const f = a / (a - b);
    moonOrbitDay = awayAll[i - 1].t + f * (awayAll[i].t - awayAll[i - 1].t);
    moonOrbitKm = norm(moonFine[i - 1].p) + f * (norm(moonFine[i].p) - norm(moonFine[i - 1].p));
  }
}
const earthAtLaunch = await stateAt("399", SUN, utc(2006, 1, 19, 19, 0));

/* ── Jupiter ── */
const JUPITER_AT = utc(2007, 2, 28, 5, 44);
const JUPITER_MOONS = { io: ["501", 1.769], europa: ["502", 3.551], ganymede: ["503", 7.155], callisto: ["504", 16.689] } as const;
const J_HALF = 2.75 * DAY_MS;
const jGrid = await vectors(NH, "500@599", JUPITER_AT - J_HALF, JUPITER_AT + J_HALF, "20m");
const jNear = closest(jGrid);
const jMoons: Record<string, object> = {};
for (const [name, [id, period]] of Object.entries(JUPITER_MOONS)) {
  const stepMinutes = Math.max(10, Math.round((period * 1440) / 72));
  const until = Math.max(JUPITER_AT + J_HALF, JUPITER_AT - J_HALF + period * 1.02 * DAY_MS);
  const rows = await vectors(id, "500@599", JUPITER_AT - J_HALF, until, `${stepMinutes}m`, false);
  const fine = await vectors(id, "500@599", JUPITER_AT - J_HALF, JUPITER_AT + J_HALF, "20m", false);
  const near = closest(jGrid.map((s, i) => ({ ...s, p: sub(s.p, fine[i].p) })));
  jMoons[name] = { closestDay: round(near.day, 4), closestKm: Math.round(near.km), rows: rows.map(kmRow) };
}
const jupiter = {
  closestDay: round(jNear.day, 4), closestKm: Math.round(jNear.km),
  path: (await vectors(NH, "500@599", JUPITER_AT - J_HALF, JUPITER_AT + J_HALF, "1h")).map(kmRow),
  moons: jMoons,
};
// Speed and heading relative to the Sun thirty days before and after: far
// enough out that Jupiter's pull no longer shows.
const jBefore = await stateAt(NH, SUN, JUPITER_AT - 30 * DAY_MS);
const jAfter = await stateAt(NH, SUN, JUPITER_AT + 30 * DAY_MS);
const jFineSpeed = await vectors(NH, SUN, JUPITER_AT - 3 * DAY_MS, JUPITER_AT + 3 * DAY_MS, "2h");
const latitude = (s: State) => Math.asin(s.v[2] / speed(s)) * 180 / Math.PI;
const flybys = {
  jupiter: {
    day: round(jNear.day, 4),
    speedBefore: round(speed(jBefore), 2), speedAfter: round(speed(jAfter), 2),
    peakSpeed: round(Math.max(...jFineSpeed.map(speed)), 2),
    turnDeg: round(Math.acos(dot(jBefore.v, jAfter.v) / (speed(jBefore) * speed(jAfter))) * 180 / Math.PI, 1),
    headingLatBefore: round(latitude(jBefore), 2), headingLatAfter: round(latitude(jAfter), 2),
  },
};

/* ── Speed, for the chart ── */
const speedRows: State[] = (await vectors(NH, SUN, FIRST, utc(2006, 1, 29), "6h"))
  .concat(await vectors(NH, SUN, utc(2006, 1, 29), utc(2015, 9, 6), "10d"), jFineSpeed);
speedRows.sort((a, b) => a.t - b.t);

/* ── The Pluto system ── */
// Everything is relative to the system's barycentre, the point Pluto and
// Charon both circle, so that both of them move as they really do.
const BARY = "500@9";
const PLUTO_AT = utc(2015, 7, 14, 11, 48);
const PLUTO_KM = 1188.3, CHARON_KM = 606.0;
const PLUTO_PERIOD = 6.3872;
const E_FROM = PLUTO_AT - 27 * HOUR_MS, E_TO = PLUTO_AT + 5 * HOUR_MS;
const eOuter = await vectors(NH, BARY, E_FROM, E_TO, "30m");
const eInner = await vectors(NH, BARY, PLUTO_AT - 4 * HOUR_MS, PLUTO_AT + 4 * HOUR_MS, "5m");
const ePath = eOuter.filter((s) => s.t < eInner[0].t || s.t > eInner.at(-1)!.t).concat(eInner).sort((a, b) => a.t - b.t);
// One-minute states of the spacecraft and of each body through the pass, for
// the closest approaches and the shadows.
const FINE_FROM = PLUTO_AT - 2 * HOUR_MS, FINE_TO = PLUTO_AT + 4 * HOUR_MS;
const nhFine = await vectors(NH, BARY, FINE_FROM, FINE_TO, "1m");
const BODIES = {
  pluto: ["999", PLUTO_PERIOD], charon: ["901", PLUTO_PERIOD],
  styx: ["905", 20.1616], nix: ["902", 24.8546], kerberos: ["904", 32.1676], hydra: ["903", 38.2018],
} as const;
const bodies: Record<string, { closestDay: number; closestKm: number; rows: number[][] }> = {};
const bodyFine: Record<string, State[]> = {};
for (const [name, [id, period]] of Object.entries(BODIES)) {
  const stepMinutes = Math.round((period * 1440) / 72);
  const rows = await vectors(id, BARY, E_FROM, E_FROM + Math.max(period * 1.02, 1.4) * DAY_MS, `${stepMinutes}m`, false);
  const fine = await vectors(id, BARY, FINE_FROM, FINE_TO, "1m", false);
  bodyFine[name] = fine;
  const near = closest(nhFine.map((s, i) => ({ ...s, p: sub(s.p, fine[i].p) })));
  bodies[name] = { closestDay: round(near.day, 5), closestKm: Math.round(near.km), rows: rows.map(kmRow) };
}
// The Sun is so far off that its rays are parallel across the system: a body
// of radius R throws a shadow that is a cylinder of radius R, pointing away
// from the Sun. The spacecraft is in it while it is behind the body and
// nearer than R to the cylinder's axis.
const sunFromBary = await vectors("10", BARY, FINE_FROM, FINE_TO, "1m", false);
function shadow(body: State[], radiusKm: number) {
  const inside = (i: number) => {
    const away = sunFromBary[i].p.map((v) => -v / norm(sunFromBary[i].p)) as Vec;
    const rel = sub(nhFine[i].p, body[i].p);
    const along = dot(rel, away);
    return along > 0 ? Math.sqrt(dot(rel, rel) - along * along) - radiusKm : Infinity;
  };
  // Where the gap to the shadow's edge changes sign, between two samples.
  const edges: number[] = [];
  for (let i = 1; i < nhFine.length; i++) {
    const [a, b] = [inside(i - 1), inside(i)];
    if (Number.isFinite(a) && Number.isFinite(b) && (a < 0) !== (b < 0)) edges.push(nhFine[i - 1].t + (a / (a - b)) * (nhFine[i].t - nhFine[i - 1].t));
  }
  return edges.map((day) => round(day, 5));
}
const shadows = { pluto: shadow(bodyFine.pluto, PLUTO_KM), charon: shadow(bodyFine.charon, CHARON_KM) };
const plutoHelio = await stateAt("9", SUN, PLUTO_AT);
const nhAtPluto = await stateAt(NH, SUN, PLUTO_AT);
const encounter = {
  plutoKm: PLUTO_KM, charonKm: CHARON_KM,
  // Unit vector from the system toward the Sun, and how far the Sun is.
  toSun: plutoHelio.p.map((v) => round(-v / norm(plutoHelio.p), 6)), sunAu: round(norm(plutoHelio.p) / AU_KM, 3),
  speed: round(speed(nhFine[Math.round((PLUTO_AT - FINE_FROM) / 60000)]), 2),
  path: ePath.map(kmRow),
  ...bodies,
  shadows,
};

/* ── Pluto and Arrokoth around the Sun ── */
async function world(id: string, periodYears: number, from: number, to: number) {
  const path = await vectors(id, SUN, from, to, "60d", false);
  const stepDays = Math.round((periodYears * 365.25) / 180);
  // One turn, counted forward from launch day.
  const start = utc(2006, 1, 19);
  const orbit = await vectors(id, SUN, start, start + 179 * stepDays * DAY_MS, `${stepDays}d`, false);
  const au = (s: State) => s.p.map((km) => round(km / AU_KM, 4));
  return { path: path.map((s) => [round(s.t, 2), ...au(s)]), orbit: orbit.map(au) };
}
const pluto = await world("9", 247.94, utc(2006, 1, 19), utc(2049, 12, 1));
// Arrokoth, (486958) 2014 MU69. Horizons holds two orbits for it.
//   Target "486958" is JPL's orbit fitted to telescope sightings. It runs for
//   centuries, so it draws Arrokoth's path round the Sun, but near the flyby
//   it is thousands of km from where the spacecraft found Arrokoth.
//   Centre "@2486958" is the mission's own reconstruction of the flyby
//   (NavSBE_2014MU69_od159, 1993 to 2034). Horizons' record for it gives
//   3,537.7 km at 05:33:22 UTC on 1 January 2019, and the closest approach
//   below is found from it.
const ARROKOTH_FLYBY = "500@2486958";
const ARROKOTH_NEAR = utc(2019, 1, 1, 5, 33);
const arrokoth = await world("486958", 297.6, utc(2006, 1, 19), utc(2049, 12, 1));
const aNear = closest(await vectors(NH, ARROKOTH_FLYBY, ARROKOTH_NEAR - 10 * 60000, ARROKOTH_NEAR + 10 * 60000, "1m"));
const ARROKOTH_AT = msOf(aNear.day);
const arrokothThen = await stateAt("486958", SUN, ARROKOTH_AT);
const nhThen = await stateAt(NH, SUN, ARROKOTH_AT);
const arrokothMeet = {
  day: round(aNear.day, 5), closestKm: Math.round(aNear.km), flybySpeed: round(aNear.speed, 2),
  sunAu: round(norm(nhThen.p) / AU_KM, 3), speed: round(speed(nhThen), 2),
  // How far the telescope orbit is from the spacecraft at that moment.
  telescopeOrbitGapKm: Math.round(norm(sub(nhThen.p, arrokothThen.p))),
  toSun: nhThen.p.map((v) => round(-v / norm(nhThen.p), 6)),
};

/* ── Where the tracking ends ── */
// Horizons' record for the spacecraft says when the tracking data behind its
// trajectory stop. Later positions are predicted, not measured.
const record = await (await fetch("https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=%27-98%27&MAKE_EPHEM=%27NO%27")).text();
const cutOff = record.match(/tracking\s+data\s+cut-off\s+(\w+ \d+, \d{4})/)?.[1];
if (!cutOff) throw new Error(`Horizons' record for -98 no longer gives a tracking cut-off:\n${record.slice(0, 1500)}`);
const trackedTo = new Date(`${cutOff} UTC`).toISOString().slice(0, 10);

/* ── What the tests hold the page to ── */
const checks = [];
for (const at of ["2026-12-01T00:00Z", "2027-03-10T00:00Z", "2027-09-01T00:00Z", "2028-06-01T00:00Z", "2029-11-18T00:00Z", "2035-06-01T00:00Z"]) {
  const fromEarth = await stateAt(NH, EARTH, Date.parse(at));
  const fromSun = await stateAt(NH, SUN, Date.parse(at));
  checks.push({ utc: at, earthKm: Math.round(norm(fromEarth.p)), sunKm: Math.round(norm(fromSun.p)), speed: round(speed(fromSun), 3) });
}
const planetChecks = [];
for (const [name, id, at] of [
  ["earth", "399", "2006-01-19T19:00Z"],
  ["earth", "399", "2026-12-01T00:00Z"],
  ["mars", "499", "2006-04-07T00:00Z"],
  ["jupiter", "599", "2007-02-28T05:44Z"],
  ["saturn", "699", "2008-06-08T00:00Z"],
  ["uranus", "799", "2011-03-18T00:00Z"],
  ["neptune", "899", "2014-08-25T00:00Z"],
] as const) {
  const state = await stateAt(id, SUN, Date.parse(at));
  planetChecks.push({ name, utc: at, au: state.p.map((km) => round(km / AU_KM, 5)) });
}

const out = {
  source: "NASA/JPL Horizons, target -98 (New Horizons), geometric states, ecliptic of J2000, times in UTC",
  generated: new Date().toISOString().slice(0, 10),
  trackedTo,
  epoch: EPOCH,
  auKm: AU_KM,
  cruise: cruise.map((s) => helioRow(s, 5, 3)),
  deep: deep.map((s) => helioRow(s, 5, 3)),
  speed: speedRows.filter((s, i) => i === 0 || s.t > speedRows[i - 1].t).map((s) => [round(s.t, 3), round(speed(s), 3)]),
  departure: {
    path: away.map((s) => [...kmRow(s), round(speed(s), 3)]),
    moon: moon.map(kmRow),
    moonOrbitDay: round(moonOrbitDay, 4), moonOrbitKm: Math.round(moonOrbitKm),
    toSun: earthAtLaunch.p.map((v) => round(-v / norm(earthAtLaunch.p), 6)),
  },
  jupiter,
  flybys,
  encounter,
  pluto,
  arrokoth: { ...arrokoth, meet: arrokothMeet },
  checks,
  planetChecks,
};

const path = fileURLToPath(new URL("../public/assets/missions/new-horizons/trajectory.json", import.meta.url));
writeFileSync(path, JSON.stringify(out));
console.log(`wrote ${path}: ${(JSON.stringify(out).length / 1024).toFixed(1)} KB, ${cruise.length} cruise + ${deep.length} deep samples`);
console.log("first state", when(away[0].t), Math.round(norm(away[0].p)), "km from Earth,", speed(away[0]).toFixed(2), "km/s");
console.log("as far as the Moon", when(moonOrbitDay), moonOrbitKm.toFixed(0), "km,", ((moonOrbitDay - 19 / 24) * 24).toFixed(2), "h after lift-off");
console.log("jupiter", when(jupiter.closestDay), jupiter.closestKm, "km;", Object.entries(jMoons).map(([name, m]) => `${name} ${(m as { closestKm: number }).closestKm} km`).join(", "));
console.log(flybys);
for (const [name, body] of Object.entries(bodies)) console.log(name, when(body.closestDay), body.closestKm, "km from centre");
console.log("shadows", Object.fromEntries(Object.entries(shadows).map(([name, days]) => [name, days.map(when)])));
console.log("encounter speed", encounter.speed, "sun", encounter.sunAu, "AU");
console.log("arrokoth", when(arrokothMeet.day), arrokothMeet);
console.log("tracking data end", trackedTo);
console.log(checks);
