// Builds public/assets/missions/hubble/trajectory.json from JPL Horizons.
//
//   bun tools/build-hubble-trajectory.ts [--cache DIR] [--until YYYY-MM-DD]
//
// Horizons target -48 is the Hubble Space Telescope. Its trajectory is not a
// reconstruction from tracking, as a deep-space probe's is: Horizons says it
// is "a concatenation of publicly released JSpOC two-line elements", the
// orbit sets the US military's Joint Space Operations Center releases, and that it
// "can be unreliable" during the five Space Shuttle servicing missions. It
// begins on 25 April 1990, the day the telescope was let go.
//
// The page draws two things from it, and this file is both:
//   height    the size of the orbit from 1990 to the day this was built,
//             for the chart: how high the telescope flies, averaged over
//             thirty days at a time
//   orbits    two short stretches of the real path round the Earth, minute
//             by minute: the first laps after the telescope was set free,
//             and a few laps on the day before this was built. With each, where the
//             Sun was and how the Earth was turned.
//
// A telescope that laps the Earth every hour and a half cannot be placed
// from a file for long, so the page never shows where Hubble is "now": the
// recent stretch is dated.
//
// Output (times as days since 1990-04-24 00:00 UTC, the day of launch;
// positions in km from Earth's centre in the ecliptic-of-J2000 frame):
//   height      [day, km]: mean height above Earth's equator (6,378.137 km
//               from the centre), thirty days at a time
//   visits      what each Shuttle visit did to the height
//   orbits      { deploy, recent }: rows of [day, x, y, z], the Sun's
//               direction, Earth's axes at the first row, and the lap time
//   jupiter1994 where Jupiter was in the sky on 22 July 1994, and how far
//   checks      values the tests hold the page's arithmetic to

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DAY_MS } from "../public/mission-orbits.js";
import { dot, horizons, norm, round, speed, utc, type State, type Vec } from "./horizons.ts";

const EPOCH = "1990-04-24T00:00:00Z";
const EPOCH_MS = Date.parse(EPOCH);
const { vectors, stateAt, dayOf } = horizons(EPOCH);
const HST = "-48";
const MU = 398600.4418, R_EQUATOR = 6378.137, R_MEAN = 6371.0;
const untilAt = process.argv.indexOf("--until");
// The last whole day Horizons has: its orbit sets run a little past today.
const UNTIL = untilAt > 0 ? Date.parse(process.argv[untilAt + 1] + "T00:00:00Z") : Math.floor(Date.now() / DAY_MS) * DAY_MS;

const unit = (v: Vec): Vec => { const n = norm(v); return [v[0] / n, v[1] / n, v[2] / n]; };
// The semi-major axis of the orbit a state is on, and the time once round it.
const axisKm = (s: State) => 1 / (2 / norm(s.p) - dot(s.v, s.v) / MU);
const lapMinutes = (a: number) => (2 * Math.PI * Math.sqrt(a ** 3 / MU)) / 60;

// NASA: launched at 8:33:51 a.m. EDT on 24 April 1990, and let go by the
// Shuttle's arm on 25 April (NASA's pages give no time of day). The first
// stretch of path starts at noon UTC on the 26th, by when it was flying free
// whichever clock "25 April" was read from. The Shuttle stayed in a parallel
// orbit nearby for about two days more.
const LAUNCH = Date.UTC(1990, 3, 24, 12, 33, 51), ALONE = utc(1990, 4, 26, 12, 0);
// The five visits, as NASA dates them ("Astronaut Missions to Hubble").
// Horizons' own warning that its path may be unreliable covers the same days,
// ending a day later for visits 1, 3A and 4.
const VISITS = [
  { id: "sm1", name: "1", year: 1993, from: utc(1993, 12, 2), to: utc(1993, 12, 13) },
  { id: "sm2", name: "2", year: 1997, from: utc(1997, 2, 11), to: utc(1997, 2, 21) },
  { id: "sm3a", name: "3A", year: 1999, from: utc(1999, 12, 19), to: utc(1999, 12, 27) },
  { id: "sm3b", name: "3B", year: 2002, from: utc(2002, 3, 1), to: utc(2002, 3, 12) },
  { id: "sm4", name: "4", year: 2009, from: utc(2009, 5, 11), to: utc(2009, 5, 24) },
];

/* ── Two stretches of the real path ── */
// Earth's axes in space, from Horizons: toward longitude 0 on the equator
// and toward the north pole (see tools/build-apollo-11-trajectory.ts).
async function earthAxes(ms: number) {
  const toward = async (lon: number, lat: number) => unit((await stateAt("399", `coord@399#${lon},${lat},0`, ms)).p.map((v) => -v) as Vec);
  return { prime: (await toward(0, 0)).map((v) => round(v, 6)), pole: (await toward(0, 90)).map((v) => round(v, 6)) };
}
async function stretch(from: number, minutes: number) {
  const rows = await vectors(HST, "500@399", from, from + minutes * 60000, "1m");
  const sun = unit((await stateAt("10", "500@399", from + minutes * 30000)).p);
  const a = rows.reduce((sum, s) => sum + axisKm(s), 0) / rows.length;
  const radii = rows.map((s) => norm(s.p));
  // The tilt of the orbit to the equator.
  const axes = await earthAxes(from);
  const h = rows[0], normal = unit([h.p[1] * h.v[2] - h.p[2] * h.v[1], h.p[2] * h.v[0] - h.p[0] * h.v[2], h.p[0] * h.v[1] - h.p[1] * h.v[0]]);
  return {
    utc: new Date(from).toISOString().slice(0, 16) + "Z",
    rows: rows.map((s) => [round(s.t, 6), ...s.p.map((km) => round(km, 1))]),
    sun: sun.map((v) => round(v, 5)),
    earth: { ...axes, radPerDay: round(7.292115e-5 * 86400, 8) },
    meanHeightKm: round(radii.reduce((sum, r) => sum + r, 0) / radii.length - R_EQUATOR, 1),
    axisKm: round(a, 2),
    nodeLapMinutes: round(nodeLap(rows, axes.pole as Vec), 2),
    lowKm: round(Math.min(...radii) - R_EQUATOR, 1), highKm: round(Math.max(...radii) - R_EQUATOR, 1),
    lapMinutes: round(lapMinutes(a), 2),
    kmPerSec: round(rows.reduce((sum, s) => sum + speed(s), 0) / rows.length, 3),
    tiltDeg: round(Math.acos(Math.min(1, Math.abs(dot(normal, axes.pole)))) * 180 / Math.PI, 2),
  };
}
// The time from one northward crossing of the equator to the next, measured
// on the path itself: the check on the lap time worked out from the orbit's
// size.
function nodeLap(rows: State[], pole: Vec) {
  const crossings: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const a = dot(rows[i - 1].p, pole), b = dot(rows[i].p, pole);
    if (a < 0 && b >= 0) crossings.push(rows[i - 1].t + ((rows[i].t - rows[i - 1].t) * -a) / (b - a));
  }
  return ((crossings.at(-1)! - crossings[0]) / (crossings.length - 1)) * 1440;
}
// Four laps on its first day alone, and four on the last day.
const deploy = await stretch(ALONE, 400);
const recent = await stretch(UNTIL - DAY_MS, 400);
// Two things measured on those laps set right what one position and speed
// cannot give. The Earth's bulge makes the semi-major axis worked out from a
// single state read more than the real mean distance from Earth's centre, and
// makes a lap, equator to equator, a little shorter than that axis implies.
// Both differences are the same at the two ends of the mission.
const pair = [deploy, recent];
const AXIS_OVER_KM = pair.reduce((sum, o) => sum + (o.axisKm - R_EQUATOR - o.meanHeightKm), 0) / 2;
const LAP_RATIO = pair.reduce((sum, o) => sum + o.nodeLapMinutes / o.lapMinutes, 0) / 2;

/* ── The height of the orbit, day by day, then thirty days at a time ── */
// One sample a day of the orbit's size (its semi-major axis, from position
// and speed), averaged thirty days at a time and set right by AXIS_OVER_KM.
// The distance from Earth's centre itself is not averaged: it swings by
// several kilometres within each lap, and a sample a day catches that swing
// at too few places to average it away.
const daily: State[] = [];
for (let year = 1990; utc(year, 1, 1) < UNTIL; year++) {
  const from = Math.max(utc(year, 1, 1), utc(1990, 4, 26)), to = Math.min(utc(year + 1, 1, 1), UNTIL);
  const rows = await vectors(HST, "500@399", from, to, "1d");
  daily.push(...rows.filter((s) => !daily.length || s.t > daily.at(-1)!.t + 0.5));
}
const sizes = daily.map((s) => ({ t: s.t, a: axisKm(s) })).filter((s) => s.a > 6700 && s.a < 7100);
const BIN = 30;
const height: [number, number][] = [];
for (let start = Math.floor(sizes[0].t); start < sizes.at(-1)!.t; start += BIN) {
  const bin = sizes.filter((s) => s.t >= start && s.t < start + BIN);
  if (bin.length < 5) continue;
  const mean = bin.reduce((sum, s) => sum + s.a, 0) / bin.length - AXIS_OVER_KM;
  const day = bin.reduce((sum, s) => sum + s.t, 0) / bin.length;
  height.push([round(day, 1), round(mean - R_EQUATOR, 1)]);
}
const heightAt = (ms: number, span = 20) => {
  const day = dayOf(ms), near = sizes.filter((s) => Math.abs(s.t - day) <= span / 2);
  return near.reduce((sum, s) => sum + s.a, 0) / near.length - AXIS_OVER_KM - R_EQUATOR;
};
// Each visit: the mean height over the twenty days before the Shuttle
// launched and the twenty after it landed.
const visits = VISITS.map((v) => {
  const before = heightAt(v.from - 11 * DAY_MS), after = heightAt(v.to + 11 * DAY_MS);
  return { id: v.id, name: v.name, year: v.year, day: round(dayOf(v.from), 2), endDay: round(dayOf(v.to), 2), beforeKm: round(before, 1), afterKm: round(after, 1), liftKm: round(after - before, 1) };
});

// No count of laps is made here. An earlier version summed one from the
// orbit's size; it disagreed with NASA's published count ("> 195,000" orbits
// as of 1 March 2024), so the page quotes NASA's dated figures instead.

/* ── Where Jupiter stood when Hubble photographed the comet's scars ── */
// NASA dates the picture 22 July 1994 without a time; Jupiter moves a
// twentieth of a degree across the sky in a day, so noon UTC serves. The
// direction and the distance are from Earth's centre.
const JUPITER_AT = utc(1994, 7, 22, 12, 0);
const jupiter = await stateAt("599", "500@399", JUPITER_AT);
const jupiterKm = norm(jupiter.p);

const out = {
  source: "NASA/JPL Horizons, target -48 (Hubble Space Telescope): a concatenation of publicly released JSpOC two-line elements; geometric states from Earth's centre, ecliptic of J2000, times in UTC",
  generated: new Date().toISOString().slice(0, 10),
  epoch: EPOCH,
  earthRadiusKm: R_EQUATOR, earthMeanRadiusKm: R_MEAN,
  events: { launch: round(dayOf(LAUNCH), 5), alone: round(dayOf(ALONE), 4) },
  height,
  visits,
  orbits: { deploy, recent },
  jupiter1994: {
    utc: new Date(JUPITER_AT).toISOString().slice(0, 16) + "Z", direction: unit(jupiter.p).map((v) => round(v, 5)),
    km: Math.round(jupiterKm),
  },
  axisOverKm: round(AXIS_OVER_KM, 2), lapRatio: round(LAP_RATIO, 5),
  checks: {
    firstDay: round(sizes[0].t, 1), lastDay: round(sizes.at(-1)!.t, 1), samples: sizes.length, dropped: daily.length - sizes.length,
    highestKm: Math.max(...height.map((row) => row[1])), lowestKm: Math.min(...height.map((row) => row[1])),
    recentUtc: new Date(UNTIL - DAY_MS).toISOString().slice(0, 10),
  },
};

const path = fileURLToPath(new URL("../public/assets/missions/hubble/trajectory.json", import.meta.url));
writeFileSync(path, JSON.stringify(out));
console.log(`wrote ${path}: ${(JSON.stringify(out).length / 1024).toFixed(1)} KB, ${height.length} height rows from ${sizes.length} days (${out.checks.dropped} dropped)`);
console.log(visits);
console.log({ ...deploy, rows: deploy.rows.length }, { ...recent, rows: recent.rows.length });
console.log(out.checks, "first", height.slice(0, 4), "last", height.slice(-4));
