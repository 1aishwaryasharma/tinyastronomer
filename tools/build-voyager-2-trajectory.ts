// Builds public/assets/missions/voyager-2/trajectory.json from JPL Horizons.
//
//   bun tools/build-voyager-2-trajectory.ts [--cache DIR]
//
// Everything the Voyager 2 page draws about where the spacecraft was, is, and
// how fast it moved comes from this file, so the page never invents a path.
// Horizons target -32 is Voyager 2; its reconstructed trajectory starts about
// an hour after launch on 1977-08-20. Vectors are geometric states in the
// ecliptic-of-J2000 frame, with times in UTC (see tools/horizons.ts). `--cache
// DIR` keeps the raw replies so a second run does not ask again.
//
// Output (distances in AU unless noted, times as days since 1977-08-20 00:00
// UTC):
//   cruise      heliocentric position and speed: daily for the tight curve
//               out of Earth's orbit in 1977, then every four days until
//               after Neptune
//   deep        heliocentric position and speed, 1989 to 2040, every 30 days
//   twin        Voyager 1's heliocentric position, every 120 days, for the
//               chapters that show the two leaving in different directions
//   speed       heliocentric speed across the whole Grand Tour, with two-hour
//               steps through each flyby, for the gravity-assist chart
//   jupiter, saturn, uranus, neptune
//               path relative to the planet around closest approach, finest
//               where it bends hardest, and each moon the page draws, in km. A moon's rows run on past
//               the pass until they close its orbit.
//   flybys      what each pass did to the speed and the direction of travel
//   checks      Earth-range samples the tests hold the page's arithmetic to
//   planetChecks  planet positions the tests hold the Kepler model to

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, DAY_MS } from "../public/mission-orbits.js";
import { closest, dot, helioRow, horizons, kmRow, norm, round, speed, sub, utc, type State } from "./horizons.ts";

const EPOCH = "1977-08-20T00:00:00Z";
const { vectors, stateAt } = horizons(EPOCH);
const V2 = "-32";

const daily = await vectors(V2, "500@10", utc(1977, 8, 21), utc(1978, 1, 1), "1d");
const fourDay = await vectors(V2, "500@10", utc(1978, 1, 1), utc(1989, 10, 4), "4d");
const deep = await vectors(V2, "500@10", fourDay.at(-1)!.t * DAY_MS + Date.parse(EPOCH), utc(2040, 1, 1), "30d");
const cruise = daily.concat(fourDay.slice(1));
const twin = await vectors("-31", "500@10", utc(1977, 9, 6), utc(2040, 1, 1), "120d", false);

// Each pass: the planet, its radius, the moment NASA gives for closest
// approach, and the moons drawn with it (Horizons id, orbital period in days).
const PASSES = {
  jupiter: {
    id: "599", at: utc(1979, 7, 9, 22, 29),
    moons: { io: ["501", 1.769], europa: ["502", 3.551], ganymede: ["503", 7.155], callisto: ["504", 16.689] },
  },
  saturn: {
    id: "699", at: utc(1981, 8, 26, 3, 24),
    moons: { enceladus: ["602", 1.370], tethys: ["603", 1.888], titan: ["606", 15.945] },
  },
  uranus: {
    id: "799", at: utc(1986, 1, 24, 17, 59),
    moons: { miranda: ["705", 1.413], ariel: ["701", 2.520], umbriel: ["702", 4.144], titania: ["703", 8.706], oberon: ["704", 13.463] },
  },
  neptune: {
    id: "899", at: utc(1989, 8, 25, 3, 56),
    moons: { proteus: ["808", 1.122], triton: ["801", 5.877] },
  },
} as const;
type Pass = keyof typeof PASSES;

// The page plays a day and a half either side of closest approach; the path
// runs a little past both ends.
const HOUR_MS = DAY_MS / 24;
const HALF_WINDOW = 1.75 * DAY_MS;
const speedRows: State[] = await vectors(V2, "500@10", utc(1977, 8, 21), utc(1990, 1, 1), "10d");
const passes: Record<string, object> = {};
const flybys: Record<string, object> = {};

for (const [name, pass] of Object.entries(PASSES)) {
  const from = pass.at - HALF_WINDOW, to = pass.at + HALF_WINDOW;
  const grid = await vectors(V2, `500@${pass.id}`, from, to, "20m");
  const near = closest(grid);
  // Half-hour steps, and five-minute steps for the four hours either side of
  // closest approach, where the path bends hardest: at Neptune twenty minutes
  // is more than the planet's own radius.
  const tight = await vectors(V2, `500@${pass.id}`, pass.at - 4 * HOUR_MS, pass.at + 4 * HOUR_MS, "5m");
  const path = (await vectors(V2, `500@${pass.id}`, from, to, "30m"))
    .filter((s) => s.t < tight[0].t || s.t > tight.at(-1)!.t).concat(tight).sort((a, b) => a.t - b.t);
  const moons: Record<string, object> = {};
  for (const [moon, [id, period]] of Object.entries(pass.moons)) {
    // Seventy-two samples an orbit, on to the end of the pass or of one whole
    // orbit, whichever is later, so the page can draw the orbit closed.
    const stepMinutes = Math.max(10, Math.round((period * 1440) / 72));
    const until = Math.max(to, from + period * 1.02 * DAY_MS);
    const rows = await vectors(id, `500@${pass.id}`, from, until, `${stepMinutes}m`, false);
    const fine = await vectors(id, `500@${pass.id}`, from, to, "20m", false);
    const moonNear = closest(grid.map((s, i) => ({ ...s, p: sub(s.p, fine[i].p) })));
    moons[moon] = { closestDay: round(moonNear.day, 4), closestKm: Math.round(moonNear.km), rows: rows.map(kmRow) };
  }
  passes[name] = { closestDay: round(near.day, 4), closestKm: Math.round(near.km), path: path.map(kmRow), moons };

  // Speed and heading relative to the Sun thirty days before and after: far
  // enough out that the planet's pull no longer shows.
  const before = await stateAt(V2, "500@10", pass.at - 30 * DAY_MS);
  const after = await stateAt(V2, "500@10", pass.at + 30 * DAY_MS);
  const turn = Math.acos(dot(before.v, after.v) / (speed(before) * speed(after))) * 180 / Math.PI;
  const latitude = (s: State) => Math.asin(s.v[2] / speed(s)) * 180 / Math.PI;
  flybys[name] = {
    day: round(near.day, 4),
    speedBefore: round(speed(before), 2), speedAfter: round(speed(after), 2), peakSpeed: 0,
    turnDeg: round(turn, 1), headingLatBefore: round(latitude(before), 1), headingLatAfter: round(latitude(after), 1),
  };
  const fineSpeed = await vectors(V2, "500@10", pass.at - 3 * DAY_MS, pass.at + 3 * DAY_MS, "2h");
  (flybys[name] as { peakSpeed: number }).peakSpeed = round(Math.max(...fineSpeed.map(speed)), 2);
  speedRows.push(...fineSpeed);
}
speedRows.sort((a, b) => a.t - b.t);

const checks = [];
for (const at of ["2026-11-30T00:00Z", "2027-03-10T00:00Z", "2027-09-01T00:00Z", "2028-06-01T00:00Z", "2029-11-18T00:00Z"]) {
  const fromEarth = await stateAt(V2, "500@399", Date.parse(at));
  const fromSun = await stateAt(V2, "500@10", Date.parse(at));
  const twinFromSun = await stateAt("-31", "500@10", Date.parse(at));
  checks.push({
    utc: at, earthKm: Math.round(norm(fromEarth.p)), sunKm: Math.round(norm(fromSun.p)),
    // How far below the plane of the planets it has gone, and how far from
    // its twin.
    southAu: round(-fromSun.p[2] / AU_KM, 2), twinKm: Math.round(norm(sub(fromSun.p, twinFromSun.p))),
  });
}

// The page places the planets with JPL's approximate Keplerian elements
// rather than shipping an ephemeris. These samples hold that arithmetic to
// Horizons at the moments the story depends on.
const planetChecks = [];
for (const [name, id, at] of [
  ["earth", "399", "1977-08-21T00:00Z"],
  ["earth", "399", "2026-11-30T00:00Z"],
  ["jupiter", "599", "1979-07-09T22:29Z"],
  ["saturn", "699", "1981-08-26T03:24Z"],
  ["uranus", "799", "1986-01-24T17:59Z"],
  ["neptune", "899", "1989-08-25T03:56Z"],
] as const) {
  const state = await stateAt(id, "500@10", Date.parse(at));
  planetChecks.push({ name, utc: at, au: state.p.map((km) => round(km / AU_KM, 5)) });
}

const out = {
  source: "NASA/JPL Horizons, target -32 (Voyager 2), geometric states, ecliptic of J2000, times in UTC",
  generated: new Date().toISOString().slice(0, 10),
  epoch: EPOCH,
  auKm: AU_KM,
  cruise: cruise.map((s) => helioRow(s, 5, 3)),
  deep: deep.map((s) => helioRow(s, 5, 3)),
  twin: twin.map((s) => [round(s.t, 2), ...s.p.map((km) => round(km / AU_KM, 3))]),
  speed: speedRows.filter((s, i) => i === 0 || s.t > speedRows[i - 1].t).map((s) => [round(s.t, 3), round(speed(s), 3)]),
  ...passes,
  flybys,
  checks,
  planetChecks,
};

const path = fileURLToPath(new URL("../public/assets/missions/voyager-2/trajectory.json", import.meta.url));
writeFileSync(path, JSON.stringify(out));
console.log(`wrote ${path}: ${(JSON.stringify(out).length / 1024).toFixed(1)} KB, ${cruise.length} cruise + ${deep.length} deep samples`);
for (const [name, pass] of Object.entries(passes) as [Pass, { closestDay: number; closestKm: number; moons: Record<string, { closestKm: number; closestDay: number }> }][]) {
  const when = (day: number) => new Date(Date.parse(EPOCH) + day * DAY_MS).toISOString().slice(0, 16);
  console.log(name, when(pass.closestDay), pass.closestKm, "km;", Object.entries(pass.moons).map(([moon, m]) => `${moon} ${m.closestKm} km ${when(m.closestDay)}`).join(", "));
}
console.log(flybys);
console.log(checks);
