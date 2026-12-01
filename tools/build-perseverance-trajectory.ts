// Builds public/assets/missions/perseverance/trajectory.json: the flight to
// Mars from JPL Horizons, and the rover's drive and the helicopter's flights
// from the map layers behind NASA's "Where is Perseverance?".
//
//   bun tools/build-perseverance-trajectory.ts [--cache DIR]
//
// Horizons target -168 is Mars 2020. Its trajectory starts an hour after
// launch on 2020-07-30 and is the flown path as far as the top of Mars's
// atmosphere. From there on it is not: it falls to the ground with no
// parachute, nearly two minutes early and about 14 km from where the rover really landed.
// So this file stops the flight at atmospheric entry, and the page draws the
// last seven minutes as a plain line to the real landing site and says so.
// Vectors are geometric states in the ecliptic-of-J2000 frame, with times in
// UTC (see tools/horizons.ts). `--cache DIR` keeps the raw replies, and the
// map layers, so a second run does not ask again.
//
// Output (times as days since 2020-07-30 00:00 UTC):
//   cruise      heliocentric position (AU) and speed (km/s), daily, launch
//               to arrival
//   pathKm      the length of that path, summed from hourly steps
//   arrival     the last day, relative to Mars's centre (km), finest at the
//               end; `entry` is where it met the atmosphere
//   landing     where and when the rover first stood, from the map's first
//               waypoint and the published time
//   frame       the flat map the drive is given on: metres east and north of
//               a point in Jezero
//   drive       the rover's path: one stretch per driving sol
//   odometer    [sol, km driven, metres above the landing site] at the end
//               of each drive
//   flights     Ingenuity's 72 flights
//   checks      Earth-Mars ranges the tests hold the page's arithmetic to
//   planetChecks  planet positions the tests hold the Kepler model to

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, DAY_MS } from "../public/mission-orbits.js";
import { MARS, marsFixed } from "../public/missions/perseverance-mission.js";
import { helioRow, horizons, norm, round, speed, sub, utc, type State } from "./horizons.ts";

const EPOCH = "2020-07-30T00:00:00Z";
const EPOCH_MS = Date.parse(EPOCH);
const { vectors, stateAt } = horizons(EPOCH);
const M20 = "-168";
const cacheAt = process.argv.indexOf("--cache");
const cacheDir = cacheAt > 0 ? process.argv[cacheAt + 1] : null;

/* ── The flight ── */
// NASA: the spacecraft met the top of the atmosphere at 20:36:50 UTC, seven
// minutes before touchdown. Horizons has it 130 km up at that moment.
const ENTRY = Date.UTC(2021, 1, 18, 20, 36, 50);
const first = await vectors(M20, "500@10", utc(2020, 7, 30, 13), utc(2020, 7, 30, 13, 1), "1");
const daily = await vectors(M20, "500@10", utc(2020, 7, 31), utc(2021, 2, 18), "1d");
const last = await stateAt(M20, "500@10", ENTRY);
const cruise = [first[0], ...daily, last];
const hourly = await vectors(M20, "500@10", utc(2020, 7, 30, 13), ENTRY, "1h");
let pathKm = 0;
for (let i = 1; i < hourly.length; i++) pathKm += norm(sub(hourly[i].p, hourly[i - 1].p));
pathKm += norm(sub(last.p, hourly.at(-1)!.p));

// The last day at Mars: every ten minutes, every minute for the last hour,
// every ten seconds for the last five minutes (a bare number asks Horizons
// for that many equal steps).
const MINUTE = 60000;
const marsRows = (await vectors(M20, "500@499", ENTRY - DAY_MS, ENTRY - 60 * MINUTE, "10m"))
  .concat((await vectors(M20, "500@499", ENTRY - 60 * MINUTE, ENTRY - 5 * MINUTE, "1m")).slice(1))
  .concat((await vectors(M20, "500@499", ENTRY - 5 * MINUTE, ENTRY, "30")).slice(1));
const entryState = marsRows.at(-1)!;
const entryFixed = marsFixed(entryState.p, ENTRY);
// Speed over the turning ground: the inertial velocity less the ground's own.
const omega = (MARS.spinDegPerDay * Math.PI / 180) / 86400;
const pole = marsFixed.pole(ENTRY);
const ground = [
  omega * (pole[1] * entryState.p[2] - pole[2] * entryState.p[1]),
  omega * (pole[2] * entryState.p[0] - pole[0] * entryState.p[2]),
  omega * (pole[0] * entryState.p[1] - pole[1] * entryState.p[0]),
];
const entrySurfaceSpeed = norm(sub(entryState.v, ground as [number, number, number]));

/* ── The drive ── */
const LAYERS = "https://mars.nasa.gov/mmgis-maps/M20/Layers/json/";
const layers: Record<string, { url: string; bytes: number; sha256: string }> = {};
async function layer(name: string) {
  const url = LAYERS + name + ".json";
  const cached = cacheDir && `${cacheDir}/${name}.json`;
  const text = cached && existsSync(cached) ? readFileSync(cached, "utf8") : await (await fetch(url)).text();
  if (cached && !existsSync(cached)) writeFileSync(cached, text);
  layers[name] = { url, bytes: Buffer.byteLength(text), sha256: createHash("sha256").update(text).digest("hex") };
  return JSON.parse(text).features as { properties: Record<string, number | string>; geometry: { coordinates: number[][] & number[] } }[];
}
const traverse = await layer("M20_traverse");
const waypoints = await layer("M20_waypoints");
const flightPaths = await layer("m20_heli_flight_path");
const flightLog = await layer("m20_heli_waypoints");

// The map is on a sphere of 3,396.19 km. The page works on a flat sheet
// touching it at a point in the middle of the ground the rover has covered:
// metres east and north of that point.
const FRAME = { lon: 77.35, lat: 18.46, radiusM: 3396190 };
const RAD = Math.PI / 180;
const east = (lon: number) => (lon - FRAME.lon) * RAD * FRAME.radiusM * Math.cos(FRAME.lat * RAD);
const north = (lat: number) => (lat - FRAME.lat) * RAD * FRAME.radiusM;
// The spacecraft clock counts seconds of ephemeris time from noon on
// 1 January 2000, which runs 69.184 s ahead of UTC in these years.
const dayOfClock = (seconds: number) => (Date.UTC(2000, 0, 1, 12) + (seconds - 69.184) * 1000 - EPOCH_MS) / DAY_MS;

// Keep the corners of a path and drop what lies within `tolerance` metres of
// the straight line between them.
function simplify(points: number[][], tolerance: number): number[][] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)!];
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  let worst = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const off = length ? Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / length : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (off > worst) { worst = off; at = i; }
  }
  if (worst <= tolerance) return [a, b];
  return simplify(points.slice(0, at + 1), tolerance).slice(0, -1).concat(simplify(points.slice(at), tolerance));
}
const flat = (coordinates: number[][]) => coordinates.map(([lon, lat]) => [east(lon), north(lat)]);
const pathLength = (points: number[][]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

const site = waypoints[0].properties;
const landing = {
  lon: site.lon as number, lat: site.lat as number, elevationM: round(site.elev_geoid as number, 1), radiusKm: round((site.radius as number) / 1000, 3),
  east: Math.round(east(site.lon as number)), north: Math.round(north(site.lat as number)),
};

// One stretch per driving sol: [sol, day it began, x0, y0, x1, y1, …], whole
// metres. A stretch starts where the one before ended.
const drive = traverse.map((feature) => {
  const points = simplify(flat(feature.geometry.coordinates), 2.5);
  return [feature.properties.sol, round(dayOfClock(feature.properties.SCLK_START as number), 2), ...points.flat().map(Math.round)];
});
const drawnM = drive.reduce((sum, row) => {
  const points = [];
  for (let i = 2; i < row.length; i += 2) points.push([row[i] as number, row[i + 1] as number]);
  return sum + pathLength(points);
}, 0);

// The odometer at the end of each drive, from the map's waypoints. A few
// carry no total or no height; those are left out.
const odometer: number[][] = [];
for (const { properties: p } of waypoints) {
  if (p.final !== "y" || !(p.dist_total_m as number > 0) || (p.elev_geoid as number) < -9000 || p.elev_geoid === 0) continue;
  const row = [p.sol as number, round((p.dist_total_m as number) / 1000, 3), Math.round((p.elev_geoid as number) - landing.elevationM)];
  if (odometer.length && row[1] < odometer.at(-1)![1]) continue;
  if (odometer.length && odometer.at(-1)![0] === row[0]) odometer.pop();
  odometer.push(row);
}
odometer.unshift([0, 0, 0]);

// Each flight: [number, sol, day, seconds in the air, highest point in
// metres, x0, y0, …]. Flight 0 in the log is where the rover set it down.
// The layer lists flight 13 before flight 12; they are put in order here.
const flights = flightPaths.toSorted((a, b) => (a.properties.Flight as number) - (b.properties.Flight as number)).map((feature) => {
  const n = feature.properties.Flight as number;
  const log = flightLog.find((f) => f.properties.Flight === n)!.properties;
  const points = simplify(flat(feature.geometry.coordinates), 2.5);
  return [n, feature.properties.Sol, round(dayOfClock(feature.properties.SCLK_START as number), 2), round(log.Duration_s as number, 1), log.Max_Alt_m, ...points.flat().map(Math.round)];
});
const flightSeconds = flightLog.reduce((sum, f) => sum + (f.properties.Duration_s as number), 0);
const flightMetres = flightLog.reduce((sum, f) => sum + (f.properties.Dist_m as number), 0);

/* ── What the tests hold the page to ── */
const checks = [];
for (const at of ["2021-02-18T20:44Z", "2026-11-30T00:00Z", "2027-02-19T00:00Z", "2027-08-01T00:00Z", "2028-06-01T00:00Z", "2030-01-01T00:00Z"]) {
  const mars = await stateAt("499", "500@399", Date.parse(at));
  checks.push({ utc: at, earthMarsKm: Math.round(norm(mars.p)) });
}
const planetChecks = [];
for (const [name, id, at] of [
  ["earth", "399", "2020-07-30T13:00Z"], ["mars", "499", "2020-07-30T13:00Z"],
  ["earth", "399", "2021-02-18T20:44Z"], ["mars", "499", "2021-02-18T20:44Z"],
  ["earth", "399", "2026-11-30T00:00Z"], ["mars", "499", "2026-11-30T00:00Z"],
] as const) {
  const state = await stateAt(id, "500@10", Date.parse(at));
  planetChecks.push({ name, utc: at, au: state.p.map((km) => round(km / AU_KM, 5)) });
}
const marsAtEntry = await stateAt("499", "500@10", ENTRY);
const earthAtLaunch = await stateAt("399", "500@10", utc(2020, 7, 30, 13));
const fromEarth = await stateAt(M20, "500@399", utc(2020, 7, 30, 13));

const lastSol = traverse.at(-1)!.properties.sol as number;
const out = {
  source: "NASA/JPL Horizons, target -168 (Mars 2020), geometric states, ecliptic of J2000, times in UTC; NASA/JPL-Caltech Mars 2020 map layers (mars.nasa.gov/mmgis-maps/M20)",
  generated: new Date().toISOString().slice(0, 10),
  epoch: EPOCH,
  auKm: AU_KM,
  cruise: cruise.map((s) => helioRow(s, 5, 3)),
  pathKm: Math.round(pathKm),
  departure: { day: round(first[0].t, 4), earthKm: Math.round(norm(fromEarth.p)), earthSpeed: round(speed(fromEarth), 2) },
  arrival: {
    // [day, x, y, z] in km from Mars's centre, and the speed past Mars in km/s.
    path: marsRows.map((s: State) => [round(s.t, 5), ...s.p.map((km) => Math.round(km)), round(speed(s), 3)]),
    entry: {
      day: round(entryState.t, 5), altitudeKm: round(norm(entryState.p) - landing.radiusKm, 1),
      speed: round(speed(entryState), 3), surfaceSpeed: round(entrySurfaceSpeed, 3),
      lon: round(entryFixed.lon, 3), lat: round(entryFixed.lat, 3),
    },
    toSun: marsAtEntry.p.map((km) => round(-km / norm(marsAtEntry.p), 5)),
  },
  landing,
  frame: FRAME,
  snapshot: { sol: lastSol, day: round(dayOfClock(traverse.at(-1)!.properties.SCLK_END as number), 2), layers },
  drive,
  driveKm: round(drawnM / 1000, 2),
  odometer,
  flights,
  flightLog: { count: flights.length, seconds: round(flightSeconds, 1), km: round(flightMetres / 1000, 2) },
  checks,
  planetChecks,
};
void earthAtLaunch;

const path = fileURLToPath(new URL("../public/assets/missions/perseverance/trajectory.json", import.meta.url));
writeFileSync(path, JSON.stringify(out));
const points = (rows: (number | string)[][], skip: number) => rows.reduce((sum, row) => sum + (row.length - skip) / 2, 0);
console.log(`wrote ${path}: ${(JSON.stringify(out).length / 1024).toFixed(1)} KB`);
console.log(`cruise ${cruise.length} rows, ${(pathKm / 1e6).toFixed(1)} million km; arrival ${marsRows.length} rows`);
console.log("entry", out.arrival.entry, "landing", landing);
console.log(`drive ${drive.length} sols to sol ${lastSol}, ${points(drive, 2)} points, ${out.driveKm} km drawn; odometer ${odometer.at(-1)}`);
console.log(`flights ${flights.length}, ${points(flights, 5)} points`, out.flightLog);
console.log(checks);
