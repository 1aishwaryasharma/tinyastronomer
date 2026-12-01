import { expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, LIGHT_KM_PER_SEC, planetPosition } from "./public/mission-orbits.js";
import { LANDMARKS, LEGS, MARS, PARTS, PLACES, RECORDINGS, TERRAIN, createFlight, groundAt, marsFixed, marsSurface } from "./public/missions/perseverance-mission.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const ASSETS = "assets/missions/perseverance/";
const data = JSON.parse(read(ASSETS + "trajectory.json"));
const page = read("missions/perseverance.html");
const script = read("missions/perseverance.js");
// The notes beside the assets, with their line breaks taken out.
const readme = read(ASSETS + "README.md").replace(/\s+/g, " ");
const terrainFile = readFileSync(root + ASSETS + "terrain.bin");
const heights = new Int16Array(terrainFile.buffer, terrainFile.byteOffset, terrainFile.length / 2);
const flight = createFlight(data);
const { DAYS, chapterDay, chapterSol, lastSol } = flight;
const dayOf = (utc: string) => flight.dayOf(Date.parse(utc));
const iso = (day: number) => new Date(flight.msOf(day)).toISOString();
const norm = (p: number[]) => Math.hypot(p[0], p[1], p[2]);
const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
const longDate = (day: number) => new Date(flight.msOf(day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const solDate = (sol: number) => longDate(flight.dayOfSol(sol));
type Drive = number[];
const drives: Drive[] = data.drive;
const corners = (row: number[], skip: number) => Array.from({ length: (row.length - skip) / 2 }, (_, i) => [row[skip + i * 2], row[skip + i * 2 + 1]]);
const length = (points: number[][]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

test("the flight is JPL's, from an hour after lift-off to the top of Mars's air", () => {
  expect(data.source).toContain("JPL Horizons");
  expect(data.source).toContain("-168");
  expect(data.epoch).toBe("2020-07-30T00:00:00Z");
  // Lift-off was at 11:50 UTC; the first position is an hour and ten minutes on.
  expect(iso(DAYS.launch)).toBe("2020-07-30T11:50:00.000Z");
  expect(iso(flight.firstDay).slice(0, 16)).toBe("2020-07-30T13:00");
  expect(page).toContain("which begins an hour after lift-off and is followed here as far as the top of Mars's atmosphere");
  // Daily, and ending at the moment of entry.
  expect(data.cruise[2][0] - data.cruise[1][0]).toBe(1);
  expect(data.cruise.at(-1)[0]).toBeCloseTo(DAYS.entry, 3);
  expect(Math.abs(flight.msOf(DAYS.entry) - Date.parse("2021-02-18T20:36:50Z"))).toBeLessThan(1000);
  for (const rows of [data.cruise, data.arrival.path, data.odometer, flight.path]) {
    for (let i = 1; i < rows.length; i++) expect(rows[i][0]).toBeGreaterThanOrEqual(rows[i - 1][0]);
  }
  // It leaves from Earth's orbit and arrives at Mars's.
  expect(norm(data.cruise[0].slice(1, 4))).toBeCloseTo(1.015, 2);
  const mars = planetPosition("mars", flight.msOf(DAYS.entry));
  expect(norm(sub(data.cruise.at(-1).slice(1, 4), mars)) * AU_KM).toBeLessThan(600000);
  // "Days in flight 203", "Distance flown 471 million km". NASA's landing
  // press kit: "Perseverance requires 203 days to travel about 293 million
  // miles (471 million kilometers) from Earth to Mars", launched "July 30,
  // 2020, 7:50 a.m. EDT" (11:50 UTC).
  // https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/mars_2020_landing_press_kit.pdf
  // Horizons (-168, heliocentric, hourly from 13:00 UTC on launch day to
  // entry), summed on 30 November 2026: 470,712,213 km.
  expect(Math.abs(data.pathKm - 470712213)).toBeLessThan(100000);
  expect(Math.floor(DAYS.entry - DAYS.launch)).toBe(203);
  expect(page).toContain('<span class="stat-label">Days in flight</span><span class="stat-value">203</span>');
  expect(Math.round(data.pathKm / 1e6)).toBe(471);
  // The sum of daily chords agrees with the hourly sum the file carries.
  const chords = data.cruise.slice(1).reduce((sum: number, row: number[], i: number) => sum + norm(sub(row.slice(1, 4), data.cruise[i].slice(1, 4))), 0) * AU_KM;
  expect(Math.abs(chords - data.pathKm) / data.pathKm).toBeLessThan(0.002);
  expect(page).toContain('<span class="stat-value">471 <small>million km</small></span>');
  expect(page).toContain("after a 471-million-kilometre flight");
  expect(readme).toContain("| Distance flown | 470.8 million km | 471 million km (293 million miles), landing press kit |");
  // "Earth and Mars were never more than 205 million km apart on the way.
  // The path is more than twice that long"
  let widest = 0;
  for (let day = DAYS.launch; day <= DAYS.touchdown; day += 1) widest = Math.max(widest, flight.earthMarsKm(flight.msOf(day)));
  expect(widest / 1e6).toBeGreaterThan(200);
  expect(widest / 1e6).toBeLessThan(205);
  expect(data.pathKm / widest).toBeGreaterThan(2);
  // Horizons, Mars from Earth's centre, daily from launch to landing, read
  // on 30 November 2026: widest 204,732,142 km (19 February 2021 00:00).
  expect(widest).toBeLessThanOrEqual(204732142 * 1.0002);
  expect(204732142).toBeLessThan(205e6);
  expect(page).toContain("Earth and Mars were never more than 205 million km apart on the way. The path is more than twice that long because it curves round the Sun.");
  // It went 143 degrees round the Sun, not half way: the page does not say
  // "halfway".
  const [from, to] = [data.cruise[0].slice(1, 4), data.cruise.at(-1).slice(1, 4)];
  const swept = Math.acos(from.reduce((sum: number, v: number, i: number) => sum + v * to[i], 0) / (norm(from) * norm(to))) * 180 / Math.PI;
  expect(Math.round(swept)).toBe(143);
  expect(page).not.toMatch(/halfway round|engines off/i);
  // All of it, the drive included, in one file a phone can afford.
  expect(statSync(root + ASSETS + "trajectory.json").size).toBeLessThan(200 * 1024);
});

test("the launch window comes round every 26 months, and a signal takes 3 to 22 minutes", () => {
  // The time between two line-ups of Earth and Mars, from their years.
  const months = 1 / (1 / 365.256 - 1 / 686.98) / 30.44;
  expect(Math.round(months)).toBe(26);
  // NASA's landing press kit: "Earth laps Mars about once every 26 months.
  // Launch opportunities to Mars occur at the same frequency".
  // https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/mars_2020_landing_press_kit.pdf
  expect(page).toContain("Earth laps Mars about once every 26 months, and that is how often the two line up for this trip.");
  let near = Infinity, far = 0;
  for (let ms = Date.UTC(2020, 0, 1); ms < Date.UTC(2036, 0, 1); ms += 5 * 86400000) {
    const seconds = flight.earthMarsKm(ms) / LIGHT_KM_PER_SEC;
    near = Math.min(near, seconds); far = Math.max(far, seconds);
  }
  expect(Math.floor(near / 60)).toBe(3);
  expect(Math.floor(far / 60)).toBe(22);
  // Horizons, Mars from Earth's centre, daily from 2020 to 2040, read on 30
  // November 2026: light time from 189.8 s (12 September 2035, 56,910,019
  // km) to 1,334.9 s (20 August 2034, 400,191,052 km): 3.2 to 22.2 minutes.
  expect(Math.abs(near - 189.8)).toBeLessThan(1);
  expect(Math.abs(far - 1334.9)).toBeLessThan(1);
  expect([Math.floor(189.8 / 60), Math.floor(1334.9 / 60)]).toEqual([3, 22]);
  expect(page).toContain("a radio signal takes between 3 and 22 minutes to get there");
});

test("it meets the air where NASA says, and the page stops trusting the trajectory there", () => {
  const { entry, path } = data.arrival;
  // "130 kilometres up, moving at about 20,000 kilometres an hour".
  // Horizons (-168 from Mars's centre, 2021-02-18 20:36:50 UTC), read on
  // 30 November 2026: 3,522.2 km out, which is 130.3 km above the landing
  // site's 3,391.937 km, at 5.555 km/s (19,996 km/h).
  // NASA's own figures differ: "about 12,100 mph (19,500 kph)" in the
  // landing press kit and "12,500 mph (20,100 kph)" on 22 February 2021:
  // https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/mars_2020_landing_press_kit.pdf
  // https://www.jpl.nasa.gov/news/nasas-mars-perseverance-rover-provides-front-row-seat-to-landing-first-audio-recording-of-red-planet/
  expect(entry.altitudeKm).toBeCloseTo(130.3, 1);
  expect(entry.speed).toBeCloseTo(5.555, 3);
  expect(Math.round((entry.speed * 3600) / 1000) * 1000).toBe(20000);
  for (const nasa of [19500, 20100]) expect(Math.abs(20000 - nasa) / nasa).toBeLessThan(0.03);
  // The three figures differ, so the page says what all of them support,
  // and gives each in its accuracy note.
  for (const kmh of [19500, 20100, entry.speed * 3600]) expect(kmh).toBeGreaterThan(19000);
  expect(page).toContain("130 kilometres up, moving at more than 19,000 kilometres an hour");
  expect(page).toContain("It hit the atmosphere at more than 19,000 kilometres an hour");
  expect(page).toContain("NASA gave the speed at the top of the air as about 19,500 kilometres an hour before the landing and 20,100 after it; JPL's trajectory gives 20,000.");
  expect(page).not.toMatch(/about 20,000 kilometres|19,200 kilometres/);
  // The parachute and the sky crane, as NASA publishes them. Press kit: "The
  // parachute, which is 70.5 feet (21.5 meters) in diameter, deploys ... at
  // an altitude of about 7 miles (11 kilometers)"; "It slows to 1.7 mph
  // (2.7 kph) by the time it's about 66 feet (20 meters) above the surface",
  // where "nylon cords spool out to lower the rover". JPL, 22 February
  // 2021: the canopy is "the largest ever sent to Mars". It was still
  // sinking at 0.75 m/s, so the page does not say it hovered.
  expect(page).toContain("the largest parachute ever sent to Mars, 21.5 metres across, opened about 11 kilometres up");
  expect(page).toContain("a rocket pack slowed almost to a stop about 20 metres above the ground and <strong>lowered the rover on cables</strong>");
  expect(page).toContain("That platform slowed almost to a stop about 20 metres up and lowered the rover to the ground on cables");
  expect(page).not.toMatch(/hover|heaviest/);
  expect((2.7 / 3.6)).toBeCloseTo(0.75, 2);
  // The path is finest at the end, and its last row is the entry.
  expect(path.at(-1)[0]).toBe(entry.day);
  expect((path.at(-1)[0] - path.at(-2)[0]) * 86400).toBeCloseTo(10, 0);
  expect((path[1][0] - path[0][0]) * 1440).toBeCloseTo(10, 1);
  expect(path[0][0]).toBeLessThan(chapterDay.landing(0));
  expect(norm(path.at(-1).slice(1, 4)) - data.landing.radiusKm).toBeCloseTo(entry.altitudeKm, 0);
  // It falls all the way in: every row is nearer Mars than the one before.
  for (let i = 1; i < path.length; i++) expect(norm(path[i].slice(1, 4))).toBeLessThan(norm(path[i - 1].slice(1, 4)));
  // The page's own turning of Mars puts the entry point where Horizons'
  // observer table does: 293.211 W, which is 66.789 E.
  const over = marsFixed(path.at(-1).slice(1, 4), flight.msOf(entry.day));
  expect(over.lon).toBeCloseTo(66.789, 1);
  expect(over.lon).toBeCloseTo(entry.lon, 2);
  expect(over.lat).toBeCloseTo(entry.lat, 2);
  // And back again: a place on Mars, turned into a direction and read off.
  const jezero = marsFixed(marsSurface(data.landing.lon, data.landing.lat, flight.msOf(DAYS.touchdown)), flight.msOf(DAYS.touchdown));
  expect(jezero.lon).toBeCloseTo(data.landing.lon, 6);
  expect(jezero.lat).toBeCloseTo(data.landing.lat, 6);
  // The entry point is some 600 km short of the landing site, to its west.
  const gap = Math.acos(marsSurface(entry.lon, entry.lat, 0).reduce((sum, v, i) => sum + v * marsSurface(data.landing.lon, data.landing.lat, 0)[i], 0)) * MARS.radiusKm;
  expect(gap).toBeGreaterThan(500);
  expect(gap).toBeLessThan(750);
  expect(entry.lon).toBeLessThan(data.landing.lon);
  // "A radio signal took 11 minutes 22 seconds to reach Earth". Press kit:
  // "One-way light time ... Mars to Earth, on Feb. 18, 2021: about 11
  // minutes, 22 seconds." Horizons, Mars from Earth's centre at 20:44 UTC,
  // read on 30 November 2026: 204,532,438 km, 682.2 s.
  const landingCheck = data.checks[0];
  expect(landingCheck.utc).toBe("2021-02-18T20:44Z");
  expect(landingCheck.earthMarsKm).toBe(204532438);
  expect(Math.round(landingCheck.earthMarsKm / LIGHT_KM_PER_SEC)).toBe(11 * 60 + 22);
  expect(Math.round(landingCheck.earthMarsKm / 1e6)).toBe(205);
  expect(page).toContain("A radio signal took 11 minutes 22 seconds to reach Earth");
  expect(page).toContain("How far away was Mars? (About 205 million kilometres.)");
  // The descent is drawn, and everyone is told.
  expect(Math.round((DAYS.touchdown - DAYS.entry) * 1440)).toBe(7);
  expect(page).toContain("The last seven minutes of the landing are a plain line from where the spacecraft met the air to where the rover touched down");
  expect(script).toContain("'Inside the air of Mars', 'About seven minutes down · this line is drawn'");
  expect(page).toContain("The last seven minutes on screen are a drawn line, not the real path.");
  expect(readme).toContain("reaches the ground at 20:42:00 UTC, nearly two minutes before the real touchdown");
  expect(readme).toContain("That curve is drawn, not measured, and the page says so.");
  // The landing site is the map's first waypoint, in Jezero.
  expect(data.landing.lon).toBeCloseTo(77.4509, 4);
  expect(data.landing.lat).toBeCloseTo(18.4446, 4);
});

test("the rover's calendar: sols from the clock, checked against every drive on NASA's map", () => {
  // Sol 0 is landing day, mid-afternoon at Jezero.
  expect(flight.solOf(flight.msOf(DAYS.entry))).toBe(0);
  expect(flight.solOf(flight.msOf(DAYS.touchdown))).toBe(0);
  expect(flight.solOf(flight.msOf(DAYS.entry) - 86400000)).toBe(-1);
  // A sol is "24 hours 40 minutes".
  expect(Math.round(MARS.solSeconds / 60)).toBe(24 * 60 + 40);
  expect(page).toContain("lasts about 24 hours 40 minutes");
  // Each drive's own clock time falls on the sol the map gives it, but for
  // a handful that carry an earlier sol's start time.
  const agree = drives.filter(([sol, day]) => flight.solOf(flight.msOf(day)) === sol).length;
  expect(drives).toHaveLength(559);
  expect(agree).toBe(548);
  expect(readme).toContain("That puts 548 of the map's 559 drives on the sol the map gives");
  for (const [sol, day] of drives) expect(Math.abs(flight.solOf(flight.msOf(day)) - sol), `sol ${sol}`).toBeLessThanOrEqual(4);
  // Noon on a sol is on that sol, and the dates the page prints follow.
  for (const sol of [0, 13, 379, 1215, lastSol]) expect(flight.solOf(flight.msOf(flight.dayOfSol(sol)))).toBe(sol);
  expect(solDate(0)).toBe("18 February 2021");
  expect(solDate(PLACES.cheyava.sol)).toBe("21 July 2024");
  expect(solDate(lastSol)).toBe("28 October 2026");
  expect(page).toContain("as it stood on sol 2022 (28 October 2026)");
  expect(page).toContain("from NASA's map as it stood on 28 October 2026");
  expect(data.snapshot.sol).toBe(2022);
});

test("the drive is NASA's map of it, whole and in order", () => {
  expect(data.source).toContain("mars.nasa.gov/mmgis-maps/M20");
  for (const [name, layer] of Object.entries(data.snapshot.layers) as [string, { url: string; sha256: string; bytes: number }][]) {
    expect(layer.url).toBe(`https://mars.nasa.gov/mmgis-maps/M20/Layers/json/${name}.json`);
    expect(readme).toContain(layer.sha256);
    expect(readme).toContain(layer.bytes.toLocaleString("en-US"));
  }
  expect(Object.keys(data.snapshot.layers)).toEqual(["M20_traverse", "M20_waypoints", "m20_heli_flight_path", "m20_heli_waypoints"]);
  // One row per driving sol, in order, each starting where the last ended.
  let last = [data.landing.east, data.landing.north];
  let drawn = 0, sol = 0;
  const breaks: number[] = [];
  for (const row of drives) {
    expect(row[0]).toBeGreaterThan(sol);
    sol = row[0];
    const points = corners(row, 2);
    expect(points.length).toBeGreaterThanOrEqual(2);
    const gap = Math.hypot(points[0][0] - last[0], points[0][1] - last[1]);
    if (gap > 12) breaks.push(sol);
    expect(gap, `sol ${sol} starts near where the last drive ended`).toBeLessThan(300);
    // Every corner is on the ground the page draws.
    for (const [east, north] of points) {
      expect(east).toBeGreaterThan(TERRAIN.west + 1500); expect(east).toBeLessThan(TERRAIN.east - 1500);
      expect(north).toBeGreaterThan(TERRAIN.south + 1000); expect(north).toBeLessThan(TERRAIN.north - 1000);
    }
    drawn += length(points);
    last = points.at(-1)!;
  }
  expect(sol).toBe(lastSol);
  // The map itself has five small breaks, the longest 299 metres. The page
  // says so, and does not claim to show every metre.
  expect(breaks).toEqual([351, 352, 359, 381, 1897]);
  expect(page).toContain("NASA's map of the drive has five gaps of 40 to 300 metres, which are joined here with straight lines");
  expect(page).toContain("with its smallest wiggles smoothed out");
  expect(page).not.toContain("every metre");
  expect(readme).toContain("36,661 points become 2,307");
  expect(readme).toContain("Five drives on the map start 40 to 300 metres from where the one before ended (sols 351, 352, 359, 381 and 1897)");
  expect(flight.path).toHaveLength(drives.reduce((sum, row) => sum + (row.length - 2) / 2, 0) + 1);
  // Thinning the corners costs under one part in a hundred of the distance.
  expect(drawn / 1000).toBeCloseTo(data.driveKm, 1);
  const odometer = flight.odometerAt(lastSol);
  expect(Math.abs(drawn / 1000 - odometer[1]) / odometer[1]).toBeLessThan(0.01);
  // The rover is where the story puts it.
  expect(flight.roverAt(0).slice(1)).toEqual([data.landing.east, data.landing.north]);
  expect(flight.roverAt(lastSol + 5).slice(1)).toEqual(last);
  // It stands still between drives: none on sols 17 to 19.
  expect(drives.some((row) => row[0] > 16 && row[0] < 20)).toBe(false);
  expect(flight.roverAt(17).slice(1)).toEqual(flight.roverAt(19.9).slice(1));
});

test("the story's distances, heights and dates are the map's", () => {
  const [, , floorKm] = [0, 0, flight.odometerAt(LEGS.floor[1])[1]];
  // "In its first 13 months the rover drove 5 kilometres": the waypoint
  // layer has 4,984.674 m at sol 379 (14 March 2022).
  expect(floorKm).toBeCloseTo(4.985, 3);
  expect(Math.round((flight.dayOfSol(LEGS.floor[1]) - DAYS.touchdown) / 30.44)).toBe(13);
  expect(page).toContain("In its first 13 months the rover drove 5 kilometres.");
  // The dash. NASA/JPL, 19 April 2022: a "record-breaking, 31-Martian-day
  // (or sol) dash across about 3 miles (5 kilometers)", which "arrived at
  // the doorstep of Jezero Crater's ancient river delta April 13".
  // https://www.jpl.nasa.gov/news/nasas-perseverance-rover-arrives-at-delta-for-new-science-campaign/
  // The map agrees: 13 April 2022 is sol 408, and sols 377 to 408 cover
  // 4.75 km.
  expect(solDate(408)).toBe("13 April 2022");
  const dashKm = flight.odometerAt(408)[1] - flight.odometerAt(408 - 31)[1];
  expect(dashKm).toBeGreaterThan(4.5);
  expect(dashKm).toBeLessThan(5.5);
  expect(solDate(408 - 31)).toContain("March 2022");
  expect(page).toContain("In March and April 2022 the rover made a dash: about 5 kilometres in 31 sols, to the doorstep of the delta.");
  expect(page).not.toMatch(/spring of 2022|flying ahead/);
  // The depot marker. NASA/JPL: the first tube was dropped on "Dec. 21,
  // 2022" at "Three Forks"; "The sample depot was completed Jan. 28, 2023";
  // ten tubes "about 15 to 50 feet (5 to 15 meters) apart" in a zigzag.
  // https://www.jpl.nasa.gov/news/nasas-perseverance-rover-deposits-first-sample-on-mars-surface/
  // https://www.jpl.nasa.gov/news/nasas-perseverance-rover-completes-mars-sample-depot/
  // Between those two days the map keeps the rover inside one patch about
  // 110 m long, and the marker is where it stood on a sol in the middle.
  const depot = flight.roverAt(PLACES.depot.sol).slice(1);
  const [firstDrop, lastDrop] = [flight.solOf(Date.parse("2022-12-21T12:00Z")), flight.solOf(Date.parse("2023-01-28T12:00Z"))];
  expect(PLACES.depot.sol).toBeGreaterThan(firstDrop);
  expect(PLACES.depot.sol).toBeLessThan(lastDrop);
  for (let sol = firstDrop; sol <= lastDrop; sol++) expect(Math.hypot(flight.roverAt(sol + 0.9999)[1] - depot[0], flight.roverAt(sol + 0.9999)[2] - depot[1]), `sol ${sol}`).toBeLessThan(110);
  expect(solDate(653)).toContain("December 2022");
  expect(solDate(686)).toContain("January 2023");
  // It climbed onto the delta after that: about 150 metres up by the end
  // of the chapter.
  expect(flight.odometerAt(LEGS.delta[1])[2]).toBeGreaterThan(120);
  expect(flight.odometerAt(660)[2]).toBeLessThan(40);
  // Cheyava Falls: NASA's catalogue has that core "Sol Sealed: 1215", "Date
  // Sealed: July 21, 2024", and the rover did not drive from sol 1210 to
  // sol 1217, so the marker is where it stood at the rock.
  expect(drives.some((row) => row[0] > 1210 && row[0] <= 1215)).toBe(false);
  expect(flight.roverAt(PLACES.cheyava.sol).slice(1)).toEqual(flight.roverAt(1210.9999).slice(1));
  expect(flight.roverAt(PLACES.cheyava.sol)[1]).toBeLessThan(-2000);
  expect(page).toContain("On 21 July 2024 it drilled into a rock nicknamed <strong>Cheyava Falls</strong>");
  expect(page).toContain('<li><time datetime="2024-07-21">21 July 2024</time>');
  // "In late August 2024 the rover started up the crater's inner wall. It
  // climbed 500 metres in three and a half months, and in December it
  // reached the highest point of its drive so far: 784 metres".
  // NASA/JPL, 12 December 2024: "Taking about 3½ months and ascending 1,640
  // vertical feet (500 vertical meters)"; the first view over the rim was
  // on "Dec. 10, 2024, the 1,354th Martian day".
  // https://www.jpl.nasa.gov/news/nasas-perseverance-rover-reaches-top-of-jezero-crater-rim/
  // NASA's waypoint layer, read on 30 November 2026: highest at sol 1354,
  // 783.9 m above the first waypoint; 272.2 m at sol 1250.
  const [topSol, , topM] = flight.highest;
  expect(topM).toBe(784);
  expect(topSol).toBe(1354);
  expect(solDate(topSol)).toBe("10 December 2024");
  // NASA/JPL, 14 August 2024: the climb was "scheduled to start the week of
  // Aug. 19". https://www.jpl.nasa.gov/news/nasas-perseverance-rover-to-begin-long-climb-up-martian-crater-rim/
  expect(solDate(LEGS.rim[0])).toBe("26 August 2024");
  expect(page).toContain("In August 2024 the rover set off up to the crater's rim.");
  expect(solDate(topSol)).toContain("December 2024");
  const climbed = topM - flight.odometerAt(LEGS.rim[0])[2];
  expect(Math.round(climbed / 100) * 100).toBe(500);
  expect(Math.round(((topSol - LEGS.rim[0]) * MARS.solSeconds) / 86400 / 30.44 * 2) / 2).toBe(3.5);
  expect(page).toContain("It climbed <strong>500 metres in three and a half months</strong>, and in December it reached the highest point of its drive so far: 784 metres above where it landed.");
  expect(script).toContain("'Highest point · ' + flight.highest[2] + ' m up'");
  // The record. NASA, 12 October 2026: on "Oct. 11", "the rover's 2,006th
  // sol", a "299.6 feet (91.31 meters)" drive took the odometer to "28.10
  // miles (45.22 kilometers)", past Opportunity's "28.06 miles (45.16 km)":
  // "Perseverance has driven farther than any vehicle ever has on the
  // surface of another world."
  // https://science.nasa.gov/blogs/perseverance-mars-rover/2026/10/12/nasas-perseverance-sets-off-world-record-for-total-distance-driven/
  const recordSol = flight.solOf(Date.parse("2026-10-11T12:00Z"));
  expect(recordSol).toBe(2006);
  expect(flight.odometerAt(recordSol)[0]).toBe(2006);
  expect(flight.odometerAt(recordSol)[1]).toBeCloseTo(45.22, 2);
  expect(flight.odometerAt(recordSol - 1)[1]).toBeLessThan(45.16);
  expect(flight.odometerAt(recordSol)[1] - flight.odometerAt(recordSol - 1)[1]).toBeCloseTo(0.09131, 3);
  expect(page).toContain("On 11 October 2026 its total reached 45.22 kilometres, passing the 45.16 kilometres of NASA's Opportunity rover: farther than any vehicle has driven on another world.");
  expect(page).toContain('<li><time datetime="2026-10-11">11 October 2026</time>Reaches 45.22 kilometres: the farthest any vehicle has driven on another world.</li>');
  expect(readme).toContain("is the map's own row for sol 2006: 45.217 km, after 91.313 m");
  // What the "Right now" card ships before its script runs.
  const mapped = flight.odometerAt(lastSol);
  const shown = (id: string) => page.match(new RegExp(`id="${id}">([^<]+)<`))![1];
  expect(shown("now-driven")).toBe(mapped[1].toFixed(2));
  expect(shown("now-climb")).toBe(String(mapped[2]));
  expect(shown("now-map-sol")).toBe(String(lastSol));
  // NASA's waypoint layer, read on 30 November 2026, ends on sol 2022 at
  // 45,245.71 m and 633.5 m above the first waypoint.
  // https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json
  expect(mapped[1]).toBeCloseTo(45.246, 3);
  expect(mapped[2]).toBe(634);
  expect(page).toContain("from NASA's map as it stood on 28 October 2026, and it had not been updated by 30 November");
  expect(mapped[1]).toBeGreaterThan(45);
  expect(page).toContain("More than 45 kilometres by late 2026");
  // "On a good day it covers a few hundred metres." NASA, 12 October 2026:
  // "up to 1,351 feet (412 meters) in one sol".
  const best = Math.max(...drives.map((row) => length(corners(row, 2))));
  expect(best).toBeGreaterThan(300);
  expect(best).toBeLessThan(900);
  // The chart is of what its caption says, and its words fit its line.
  expect(script).toContain("const drawClimb = createClimbChart($('chart-climb'), data.odometer);");
  for (const [sol, km, m] of data.odometer) {
    expect(m).toBeGreaterThanOrEqual(-100); expect(m).toBeLessThanOrEqual(800); expect(km).toBeLessThan(50);
    if (km < 10) expect(Math.abs(m), `sol ${sol}`).toBeLessThan(60);
  }
  const at = (km: number) => data.odometer.find((row: number[]) => row[1] >= km)![2];
  expect(at(18)).toBeGreaterThan(100);
  expect(at(28)).toBeGreaterThan(220);
  expect(at(28)).toBeLessThan(320);
  expect(at(32.2)).toBeGreaterThan(740);
  // "a climb of about 120 metres onto the delta between 14 and 18
  // kilometres ... rolling ground between about 590 and 760 metres since"
  expect(at(18) - at(14)).toBeGreaterThan(100);
  expect(at(18) - at(14)).toBeLessThan(140);
  for (const row of data.odometer) if (row[1] > 33) { expect(row[2]).toBeGreaterThanOrEqual(586); expect(row[2]).toBeLessThanOrEqual(760); }
  expect(page).toContain("a climb of about 120 metres onto the delta between 14 and 18 kilometres, then a steep climb from about 270 to 780 metres between 28 and 32 kilometres, and rolling ground between about 590 and 760 metres since");
});

test("Ingenuity's 72 flights are the map's, and the first was three metres up", () => {
  expect(flight.flights).toHaveLength(72);
  expect(flight.flights.map((hop) => hop.n)).toEqual(Array.from({ length: 72 }, (_, i) => i + 1));
  const first = flight.flights[0], last = flight.lastFlight;
  // "The first flight rose 3 metres and lasted 39 seconds", 19 April 2021.
  // NASA/JPL: it "climbed to its prescribed maximum altitude of 10 feet (3
  // meters)" and logged "a total of 39.1 seconds of flight".
  // https://www.jpl.nasa.gov/news/nasas-ingenuity-mars-helicopter-succeeds-in-historic-first-flight/
  // NASA's Ingenuity page: 72 flights, "128.8 flying minutes", "10.5 miles
  // (17.0 kilometers)", "as high as 78.7 feet (24.0 meters)", last flight
  // Jan. 18, 2024, "no more than five test flights", "3.97 pounds (1.8
  // kilograms)", rotors "just under 4 feet (1.2 meters)".
  // https://science.nasa.gov/mission/mars-2020-perseverance/ingenuity-mars-helicopter/
  expect(first.seconds).toBe(39.1);
  expect(page).toContain("Ingenuity was meant to fly no more than five times.");
  // NASA's page says 128.8 minutes and 17.0 km; NASA's map of the flights
  // says 128.9 and 18.1. The page gives the minutes to the whole number both
  // round to, and says whose the kilometres are.
  expect([Math.round(128.8), Math.round(data.flightLog.seconds / 60)]).toEqual([129, 129]);
  expect(page).toContain('<span class="stat-label">Time in the air</span><span class="stat-value">129 <small>minutes</small></span>');
  expect(page).toContain("NASA's mission page counts 17 kilometres flown in all (its map of the flights adds up to 18), as high as 24 metres");
  expect(page).toContain("a helicopter weighing 1.8 kilograms");
  // Rotor speed: "roughly 2,400 rpm" (Ingenuity press kit) and "2,537 rpm"
  // on flight four (the recording's page). The page gives both.
  // https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/ingenuity_landing_press_kit.pdf
  expect(page).toContain("had to spin roughly 2,400 times a minute: 2,537 on the flight you can hear on this page");
  expect(readme).toContain("far slower than the real 2,400 or so turns a minute");
  expect(page).toContain("<h2>The first powered flight on another planet</h2>");
  expect(page).toContain("The Ingenuity helicopter makes the first powered, controlled flight on another planet.");
  expect(first.heightM).toBe(3);
  expect(Math.round(first.seconds)).toBe(39);
  expect(longDate(data.flights[0][2])).toBe("19 April 2021");
  expect(Math.floor(DAYS.firstFlight)).toBe(Math.floor(data.flights[0][2]));
  expect(page).toContain("The first flight rose 3 metres and lasted 39 seconds");
  expect(page).toContain('<div class="card-kicker">19 April 2021 · Ingenuity</div>');
  expect(script).toContain("const up = 3 * smooth(0.22, 0.62, p);");
  // "Its last flight was on 18 January 2024."
  // NASA dates it by California's clock; in UTC it was an hour into the 19th.
  expect(iso(data.flights.at(-1)[2]).slice(0, 13)).toBe("2024-01-19T00");
  expect(readme).toContain("which NASA dates 18 January 2024 by California's clock, is at 00:57 on the 19th here");
  expect(page).toContain("Its last flight was on 18 January 2024.");
  // 72 flights, "as high as 24 metres", 128.8 minutes (the map's log: 128.9)
  expect(Math.max(...flight.flights.map((hop) => hop.heightM))).toBe(24);
  expect(data.flightLog.seconds / 60).toBeCloseTo(128.9, 1);
  expect(page).toContain('<span class="stat-label">Flights</span><span class="stat-value">72</span>');
  // NASA's 17 km against the map's lines: the README says which is used.
  expect(data.flightLog.km).toBeCloseTo(18.14, 2);
  expect(readme).toContain("The map's flight lines add up to 18.14 km. NASA's mission page says 17.0 km (10.5 miles). The page gives NASA's 17 as NASA's, with the map's 18 beside it");
  // Every flight starts where the one before it landed, and it kept up
  // with the rover: it is never far from where the rover then was.
  for (let i = 1; i < flight.flights.length; i++) {
    const from = flight.flights[i].path[0], landed = flight.flights[i - 1].path.at(-1)!;
    expect(Math.hypot(from[1] - landed[1], from[2] - landed[2]), `flight ${i + 1}`).toBeLessThan(30);
  }
  for (const hop of flight.flights) {
    const rover = flight.roverAt(hop.sol);
    expect(Math.hypot(hop.path[0][1] - rover[1], hop.path[0][2] - rover[2]), `flight ${hop.n}`).toBeLessThan(2000);
  }
  expect(flight.flightsBy(57)).toBe(0);
  expect(flight.flightsBy(58)).toBe(1);
  expect(flight.flightsBy(last.sol)).toBe(72);
  // It stopped while the rover was on top of the delta.
  expect(last.sol).toBeGreaterThan(LEGS.river[0]);
  expect(last.sol).toBeLessThan(LEGS.river[1]);
});

test("the ground is the USGS's map of Jezero, cut and shrunk but not reshaped", () => {
  expect(heights).toHaveLength(TERRAIN.width * TERRAIN.height);
  let low = Infinity, high = -Infinity;
  for (const half of heights) { low = Math.min(low, half / 2); high = Math.max(high, half / 2); }
  // Stored to the half metre, so each end may sit half a metre past the
  // whole-metre bounds the builder printed.
  expect(Math.abs(low - TERRAIN.lowM)).toBeLessThanOrEqual(1);
  expect(Math.abs(high - TERRAIN.highM)).toBeLessThanOrEqual(1);
  // The window is 19.1 km by 13.6 km, in cells of about 63 by 66 metres.
  expect((TERRAIN.east - TERRAIN.west) / 1000).toBeCloseTo(19.1, 1);
  expect((TERRAIN.north - TERRAIN.south) / 1000).toBeCloseTo(13.6, 1);
  expect(readme).toContain("19.1 km east to west and 13.6 km north to south");
  // The map's heights and NASA's waypoint heights are separate surveys of
  // the same ground: they agree along the whole drive.
  for (const sol of [0, 100, 379, 420, 660, 780, 1000, 1215, 1300, flight.highest[0], 1700, lastSol]) {
    const [, east, north] = flight.roverAt(sol + 0.9999);
    const mapM = groundAt(heights, east, north) - data.landing.elevationM;
    expect(Math.abs(mapM - flight.odometerAt(sol)[2]), `sol ${sol}`).toBeLessThan(45);
  }
  // The floor is flat, the delta stands above it, and the rim above both.
  const floor = groundAt(heights, 6300, -2600), delta = groundAt(heights, 2100, 2500), rim = groundAt(heights, -5200, -900);
  expect(delta - floor).toBeGreaterThan(40);
  expect(rim - delta).toBeGreaterThan(300);
  // Off the sheet the height is the edge's, not a hole.
  expect(groundAt(heights, TERRAIN.west - 5000, 0)).toBe(groundAt(heights, TERRAIN.west, 0));
  // Drawn twice as tall, and said so.
  expect(TERRAIN.exaggeration).toBe(2);
  expect(page).toContain("The ground is drawn exactly twice as tall as it is, so its hills show, and floats as a cut-out slab");
  expect(page).toContain("The picture of the ground is black-and-white, with the shadows the Sun cast when it was taken; the rusty colour is added.");
  // Twice exactly: every height on the map goes through one line, and so
  // does the ground's own mesh; and each view of the relief says so.
  expect(script).toContain("out.set(east / 1000, ((groundAt(heights, east, north) - base + lift) * tall) / 1000, -north / 1000);");
  expect(script).toContain("position.setY(i, ((heights[i] / 2 - base) * tall) / 1000);");
  expect(script).toContain("const T = TERRAIN, tall = T.exaggeration, base = data.landing.elevationM;");
  expect(page).toContain("follow its real drive across a real map of Jezero Crater, drawn twice as tall as life so the hills show");
  expect(page).toContain("The ground on screen is a real map of Jezero from the U.S. Geological Survey, drawn twice as tall as it is and tinted rust.");
  expect(page).not.toContain("real ground");
  // The pictures are JPEGs of the size the README gives, a phone's smaller.
  for (const [file, width, tall, limit] of [["jezero.jpg", 1792, 1278, 300], ["jezero-1024.jpg", 1024, 730, 130]] as const) {
    const jpeg = readFileSync(root + ASSETS + file);
    expect(jpeg.readUInt16BE(0)).toBe(0xffd8);
    const frame = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
    expect([jpeg.readUInt16BE(frame + 7), jpeg.readUInt16BE(frame + 5)], file).toEqual([width, tall]);
    expect(jpeg.length).toBeLessThan(limit * 1024);
    expect(script).toContain(`'${file}'`);
  }
  expect(terrainFile.length + statSync(root + ASSETS + "jezero.jpg").size).toBeLessThan(600 * 1024);
  expect(script).toContain("window.matchMedia('(max-width: 820px), (pointer: coarse)').matches");
  // Source, hashes and terms are on record, and the builder agrees with them.
  const tool = readFileSync(new URL("./tools/build-perseverance-terrain.ts", import.meta.url), "utf8");
  for (const [file, sha, doi] of [
    ["JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif", "16a1aa66c3f48c1bca252795827db7b417876217aff0f5e1aff18027fab2327b", "https://doi.org/10.5066/P906QQT8"],
    ["JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif", "842b457afee7c2672022b66e3f60be836c6d52e99474015bfd9ced60099b8615", "https://doi.org/10.5066/P9GV1ND3"],
  ]) {
    expect(readme).toContain(file); expect(readme).toContain(sha); expect(readme).toContain(doi);
    expect(tool).toContain(`"${file}"`);
  }
  expect(readme).toContain("USGS Astrogeology Science Center; images NASA/JPL-Caltech/MSSS");
  expect(readme).toContain("Use constraints: please cite authors");
  expect(tool).toContain("const WINDOW = { west: 77.185, east: 77.525, south: 18.365, north: 18.595 };");
  expect(tool).toContain(`const GRID = { width: ${TERRAIN.width}, height: ${TERRAIN.height} };`);
  // Both builders lay their maps on the same flat sheet.
  const drive = readFileSync(new URL("./tools/build-perseverance-trajectory.ts", import.meta.url), "utf8");
  const sheet = "const FRAME = { lon: 77.35, lat: 18.46, radiusM: 3396190 };";
  expect(tool).toContain(sheet);
  expect(drive).toContain(sheet);
  expect(data.frame).toEqual({ lon: 77.35, lat: 18.46, radiusM: 3396190 });
});

const minutes592 = () => Math.floor(592 / 60) + " min " + String(592 % 60).padStart(2, "0") + " s";
test("the live figures are worked out on the device and agree with Horizons", () => {
  for (const check of data.checks) {
    const now = flight.live(Date.parse(check.utc));
    expect(Math.abs(now.earthMarsKm - check.earthMarsKm) / check.earthMarsKm, check.utc).toBeLessThan(2e-4);
    expect(now.lightSeconds).toBeCloseTo(now.earthMarsKm / LIGHT_KM_PER_SEC, 6);
  }
  for (const check of data.planetChecks) {
    const model = planetPosition(check.name, Date.parse(check.utc));
    expect(norm(sub(model, check.au)) / norm(check.au), `${check.name} ${check.utc}`).toBeLessThan(0.001);
  }
  // What the page shows before its script runs is for the day it names.
  // Horizons, Mars from Earth's centre on 2026-11-30 00:00 UTC, read that
  // day: 177,465,478 km, light time 592.0 s. The page's approximate orbits
  // are good to a few tens of thousands of km, so it shows whole millions
  // of km and whole seconds.
  const horizons = data.checks.find((check: { utc: string }) => check.utc === "2026-11-30T00:00Z");
  expect(horizons.earthMarsKm).toBe(177465478);
  const reviewed = flight.live(Date.parse("2026-11-30T00:00Z"));
  expect(Math.abs(reviewed.earthMarsKm - 177465478)).toBeLessThan(50000);
  expect(Math.abs(reviewed.lightSeconds - 592.0)).toBeLessThan(0.5);
  expect(Math.round(177465478 / 1e6)).toBe(177);
  expect(minutes592()).toBe("9 min 52 s");
  const shown = (id: string) => page.match(new RegExp(`id="${id}">([^<]+)<`))![1];
  const minutes = (seconds: number) => Math.floor(Math.round(seconds) / 60) + " min " + String(Math.round(seconds) % 60).padStart(2, "0") + " s";
  expect(shown("hero-asof")).toBe("On Mars, as of 30 Nov 2026");
  expect(shown("now-asof")).toBe("Sol, as of 30 Nov 2026");
  for (const id of ["hero-sol", "now-sol"]) expect(shown(id)).toBe(reviewed.sol.toLocaleString("en-US"));
  for (const id of ["hero-light", "now-light"]) expect(shown(id)).toBe(minutes(reviewed.lightSeconds));
  expect(shown("now-earth-km")).toBe("177");
  expect(Math.round(reviewed.earthMarsKm / 1e6)).toBe(177);
  expect(script).toContain("SPACE.setText($('now-earth-km'), whole(now.earthMarsKm / 1e6));");
  expect(page).toContain('<span id="now-earth-km">177</span> <small>million km</small>');
  // On the way out, the clock's distance from Earth. Horizons (-168 from
  // Earth's centre), read on 30 November 2026, in km.
  for (const [utc, km] of [["2020-08-01T00:00Z", 554536], ["2020-08-14T00:00Z", 4851851], ["2020-09-08T00:00Z", 13281106], ["2020-10-28T00:00Z", 42866672], ["2020-12-17T00:00Z", 102419983], ["2021-02-05T00:00Z", 181680826]] as const) {
    const ms = Date.parse(utc), row = flight.at(flight.dayOf(ms)), earth = planetPosition("earth", ms);
    expect(Math.abs(norm(sub(row.slice(1, 4), earth)) * AU_KM - km), utc).toBeLessThan(5000);
  }
  expect(script).toContain("fromEarth < 1 ? 'Less than <b>1</b> million km from Earth' : '<b>' + fromEarth.toFixed(1) + '</b> million km from Earth'");
  // NASA counts 11 October 2026 as sol 2006 (see the record, above); fifty
  // days on is 48.7 sols on.
  expect(flight.solOf(Date.parse("2026-10-11T12:00Z"))).toBe(2006);
  expect(reviewed.sol).toBe(2054);
  expect(reviewed.solsSinceMap).toBe(32);
  // The script says "right now" once it is the one doing the counting.
  expect(script).toContain("SPACE.setText($('hero-asof'), 'On Mars right now');");
  expect(script).toContain("const minutes = (seconds) => { const s = Math.round(seconds); return Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };");
});

test("every chapter in the markup has a rail link and a known set, and the dated ones a date", () => {
  const chapters = [...page.matchAll(/<section class="chapter[^"]*" id="([^"]+)" data-stage="([^"]+)">/g)];
  expect(chapters.map((m) => m[1])).toEqual([
    "hero", "craft", "launch", "cruise", "landing", "jezero", "ingenuity", "floor", "delta", "river", "rim", "today", "future",
  ]);
  const sets = ["craft", "system", "mars", "helicopter", "jezero"];
  for (const [, id, stage] of chapters) {
    expect(sets, `${id} names an unknown set`).toContain(stage);
    expect(page, `no rail link for ${id}`).toContain(`<a href="#${id}">`);
    expect(script, `no scene for ${id}`).toMatch(new RegExp(`\\b${id}: (\\{|driving\\(|flying\\()`));
  }
  expect(script).toContain("sets: { craft: [craft], system: [system.group], mars: [mars.group], helicopter: [helicopter.group], jezero: [jezero.group] },");
  // The drive's chapters are the legs, in order, and all on the map.
  expect(Object.keys(LEGS)).toEqual(["jezero", "floor", "delta", "river", "rim"]);
  for (const name of Object.keys(LEGS)) expect(chapters.find((m) => m[1] === name)![2]).toBe("jezero");
  const stage = (id: string) => chapters.find((m) => m[1] === id)![2];
  expect([stage("launch"), stage("cruise"), stage("landing"), stage("ingenuity"), stage("today")]).toEqual(["system", "system", "mars", "helicopter", "system"]);
  const dated = chapters.filter((m) => !["craft", "helicopter"].includes(m[2])).map((m) => m[1]);
  expect(Object.keys(chapterDay)).toEqual(dated);
  const kicker = (id: string) => page.slice(page.indexOf(`id="${id}"`)).match(/<div class="card-kicker">([^<]+)</)![1];
  expect(kicker("launch")).toBe(longDate(DAYS.launch));
  expect(kicker("landing")).toBe(`${longDate(DAYS.touchdown)} · Mars`);
  // Each leg's kicker names the years it covers.
  for (const [name, [from, to]] of Object.entries(LEGS).slice(1) as [string, [number, number | null]][]) {
    const years = [from, to ?? lastSol].map((sol) => new Date(flight.msOf(flight.dayOfSol(sol))).getUTCFullYear());
    expect(kicker(name), name).toStartWith(`${years[0]} – ${years[1]} · `);
  }
  // The timeline under the story lists the same dates.
  for (const day of [DAYS.launch, DAYS.touchdown, DAYS.firstFlight, dayOf("2024-01-18T12:00Z"), flight.dayOfSol(PLACES.cheyava.sol), dayOf("2026-10-11T12:00Z")]) {
    expect(page).toContain(`<time datetime="${iso(day).slice(0, 10)}">${longDate(day)}</time>`);
  }
});

test("the story's clock only runs forward, from launch to today", () => {
  let last = 0;
  for (const [id, day] of Object.entries(chapterDay)) {
    for (let p = 0; p <= 1.0001; p += 0.05) {
      expect(day(p), `${id} at ${p.toFixed(2)}`).toBeGreaterThanOrEqual(last);
      last = day(p);
    }
  }
  expect(chapterDay.launch(0)).toBe(flight.firstDay);
  expect(chapterDay.cruise(1)).toBeLessThan(chapterDay.landing(0));
  // The landing chapter ends on the ground, with the entry well before the end.
  expect(chapterDay.landing(0.72)).toBeCloseTo(DAYS.entry, 6);
  expect(chapterDay.landing(1)).toBeCloseTo(DAYS.touchdown, 9);
  // The legs join end to end and finish where the map does.
  const legs = Object.keys(LEGS);
  expect(chapterSol.jezero(0)).toBe(0);
  for (let i = 1; i < legs.length; i++) expect(chapterSol[legs[i]](0)).toBe(chapterSol[legs[i - 1]](1));
  expect(chapterSol.rim(1)).toBe(lastSol);
  expect(chapterDay.today()).toBeGreaterThan(chapterDay.rim(1));
});

test("the rover model has every part the page names, the helicopter its rotors, and both their stills", () => {
  const glb = readFileSync(root + ASSETS + "perseverance.glb");
  expect(glb.toString("utf8", 0, 4)).toBe("glTF");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  const names = json.nodes.map((node: { name?: string }) => node.name);
  // NASA's model names its own meshes, and each part is offered only where
  // its marker sits inside the mesh NASA names for it. Read from NASA's file
  // (SHA-256 484f00aa..., as the README has it) on 30 November 2026, in
  // metres, x across, y up, z forward: [low corner, high corner].
  // https://science.nasa.gov/resource/mars-perseverance-rover-3d-model/
  const nasaMesh: Record<string, [number[], number[]]> = {
    Mast: [[-0.83, 1.76, 0.54], [-0.28, 2.23, 0.85]], // `head`, which holds `Mastcam_Z_cams` and `NavCams`
    SuperCam: [[-0.52, 2.06, 0.73], [-0.37, 2.21, 0.84]], // `lens`, in `head`
    Microphone: [[-0.51, 2.07, 0.82], [-0.50, 2.08, 0.85]], // `microphones.001`, in `head`
    Arm: [[0.19, 0.54, 1.28], [0.36, 1.12, 2.24]], // `arm.002`
    Turret: [[-0.06, 1.73, 1.58], [0.60, 2.03, 2.37]], // `turret_obj`, which holds `corring_drill`, `PIXL`, `WATSON`
    Power: [[-0.57, 0.69, -1.74], [0.57, 1.62, -0.76]], // `rtg`
    Wheels: [[-1.35, 0.0, -1.43], [1.35, 0.53, 1.36]], // `Wheels_objs`
    Antennas: [[0.25, 1.13, -0.67], [0.59, 1.43, -0.12]], // `antenna_hg`
    Radar: [[-0.31, 0.68, -1.25], [0.31, 0.88, -0.86]], // `RIMFAX`
    Body: [[-0.77, 0.67, -1.18], [0.77, 1.50, 0.90]], // `Body`
  };
  expect(PARTS.map((part) => part.key)).toEqual(Object.keys(nasaMesh));
  for (const [key, [low, high]] of Object.entries(nasaMesh)) {
    const at = json.nodes.find((node: { name?: string }) => node.name === `Hotspot_${key}`).translation;
    for (let axis = 0; axis < 3; axis++) {
      expect(at[axis], `${key} marker, axis ${axis}`).toBeGreaterThanOrEqual(low[axis] - 0.02);
      expect(at[axis], `${key} marker, axis ${axis}`).toBeLessThanOrEqual(high[axis] + 0.02);
    }
  }
  // The laser's opening is at the top of the head, above the two camera
  // boxes, and the generator is at the back: as NASA's captions put them
  // ("The mast head contains the SuperCam instrument (its lens is in the
  // large circular opening). In the gray boxes beneath mast head are the
  // two Mastcam-Z imagers. On the exterior sides of those imagers are the
  // rover's two navigation cameras"; the generator at the "aft end"; the
  // radar antenna "on the lower rear").
  // https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/
  expect(nasaMesh.SuperCam[0][1]).toBeGreaterThan(2.03);
  expect(nasaMesh.Power[1][2]).toBeLessThan(nasaMesh.Body[0][2] + 0.5);
  expect(nasaMesh.Radar[1][1]).toBeLessThan(0.9);
  // NASA's mesh `lab`, with pieces the builder grouped with it, is in the
  // model as `SampleLab`. Nothing NASA publishes says that mesh is the
  // sample store, so the page offers no button for it.
  expect(names).toContain("SampleLab");
  expect(PARTS.some((part) => part.key === "SampleLab")).toBe(false);
  const tool = readFileSync(new URL("./tools/build-perseverance-model.py", import.meta.url), "utf8");
  for (const part of PARTS) {
    expect(names, `model has no ${part.key}`).toContain(part.key);
    expect(names, `model has no label anchor for ${part.key}`).toContain(`Hotspot_${part.key}`);
    expect(readme).toContain("| `" + part.key + "` |");
    expect(tool).toContain(`'${part.key}'`);
    expect(part.text.length, part.key).toBeGreaterThan(80);
  }
  expect(names).toHaveLength((PARTS.length + 1) * 2);
  // Meshopt-packed like the planet models. It is the heaviest spacecraft
  // on the site and is held to just over a megabyte.
  expect(json.extensionsRequired).toContain("EXT_meshopt_compression");
  expect(glb.length).toBeLessThan(1100 * 1024);
  expect(readme).toContain("thinned with Blender's collapse decimation, mesh by mesh, to 55,629 triangles".replace("thinned", "**Thinned**"));
  // Nothing in it is a full mirror.
  for (const material of json.materials) expect(material.pbrMetallicRoughness?.metallicFactor ?? 1, material.name).toBeLessThan(0.61);
  // The helicopter, with rotors the page can turn.
  const heli = readFileSync(root + ASSETS + "ingenuity.glb");
  const heliJson = JSON.parse(heli.subarray(20, 20 + heli.readUInt32LE(12)).toString("utf8"));
  const heliNames = heliJson.nodes.map((node: { name?: string }) => node.name);
  for (const rotor of ["rotors_01", "rotors_02"]) { expect(heliNames).toContain(rotor); expect(script).toContain(`'${rotor}'`); }
  expect(heliJson.extensionsRequired).toContain("EXT_meshopt_compression");
  expect(heli.length).toBeLessThan(260 * 1024);
  expect(script).toContain("kit.loadModel(ASSETS + 'ingenuity.glb'");
  expect(page).toContain("the helicopter's rotors turn far slower than the real ones");
  // Source, credit and what was changed are on record.
  for (const [url, sha] of [
    ["https://science.nasa.gov/resource/mars-perseverance-rover-3d-model/", "484f00aa5d3739b127b6d413e77149a2d74ae87b76ae57463c4b91965ffb4990"],
    ["https://science.nasa.gov/resource/mars-ingenuity-helicopter-3d-model/", "d9ebff90d0475d0be0f9dc241e69bb1700d86c702a1f289578c35f4fefc9f19f"],
  ]) {
    expect(readme).toContain(url);
    expect(readme).toContain(sha);
  }
  expect(readme).toContain("NASA Visualization Technology Applications and Development (VTAD)");
  expect(readme).toContain("tools/build-perseverance-model.py");
  // What the cards say about the hardware is NASA's own account.
  expect(page).toContain("Perseverance is 3 metres long and weighs 1,025 kilograms");
  const text = (key: string) => PARTS.find((part) => part.key === key)!.text;
  expect(text("Arm")).toContain("2.1 metres long");
  expect(text("Body")).toContain("In its belly are 43 sample tubes and a small second arm that moves each filled tube to be sealed and stored");
  expect(text("Mast")).toContain("In the two grey boxes under the head are Mastcam-Z");
  expect(text("SuperCam")).toContain("The big round opening in the head of the mast. Through it a laser can zap a rock more than 7 metres away");
  expect(text("Microphone")).toContain("this one on the head of the mast, and one on the side of the body");
  expect(text("Power")).not.toMatch(/dust or no dust/);
  expect(text("Wheels")).toContain("52.5 centimetres across");
  expect(text("Wheels")).toContain("152 metres an hour");
  // NASA's components page gives two sizes of obstacle: "as large as the
  // rover's wheel (20.7 inches, or 52.5 centimeters)" and "knee-high rocks
  // up to 15.75 inches (40 centimeters)". The page uses the smaller. Also
  // there: 10 feet (3 meters) long, 9 feet (2.7 meters) wide, 7 feet (2.2
  // meters) tall, 2,260 pounds / 1,025 kilograms; arm 7 feet (2.1 meters);
  // "just under 0.1 mph (152 meters per hour)"; 43 sample tubes; "up to 2
  // megabits per second on the rover-to-orbiter relay link".
  // https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/
  expect(text("Wheels")).toContain("knee-high stones, up to 40 centimetres tall");
  expect(text("Wheels")).not.toContain("as tall as a wheel");
  expect(text("Antennas")).toContain("up to 2 megabits a second");
  expect(text("Turret")).not.toContain("few centimetres");
  // "about the size of a piece of chalk": the landing press kit's words.
  expect(text("Turret")).toContain("about the size of a piece of chalk");
  expect(text("Body")).toContain("3 metres long, 2.7 wide and 2.2 tall, and weighs 1,025 kilograms");
  // NASA science highlights: MOXIE "ran 16 times, producing about a total
  // of 4 ounces (122 grams) of oxygen".
  // https://science.nasa.gov/mission/mars-2020-perseverance/science-highlights/
  expect(text("Body")).toContain("122 grams");
  // Stills, within the same budgets as the other missions'.
  const cover = readFileSync(root + ASSETS + "og-cover.png");
  expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(cover.length).toBeGreaterThan(10000);
  expect(cover.length).toBeLessThan(500 * 1024);
  for (const [still, limit] of [["poster.webp", 180], ["poster-800.webp", 60]] as const) {
    expect(statSync(root + ASSETS + still).size).toBeGreaterThan(10000);
    expect(statSync(root + ASSETS + still).size).toBeLessThan(limit * 1024);
  }
  expect(page).toContain("--mission-poster: url('/assets/missions/perseverance/poster.webp')");
  expect(page).toContain("--mission-poster: url('/assets/missions/perseverance/poster-800.webp')");
  expect(page).toContain('<meta property="og:image" content="https://tinyastronomer.com/assets/missions/perseverance/og-cover.png">');
});

test("the recordings were made on Mars by the rover, and are credited and sourced", () => {
  expect(Object.keys(RECORDINGS)).toEqual(["jezero", "ingenuity", "floor"]);
  expect(Object.values(RECORDINGS).flat().map((r) => r.key)).toEqual(["mars-wind", "helicopter", "laser-zaps", "wheels", "dust-devil"]);
  expect(readdirSync(root + ASSETS + "audio/").sort()).toEqual(["dust-devil.mp3", "helicopter.mp3", "laser-zaps.mp3", "mars-wind.mp3", "wheels.mp3"]);
  // Each says the day it was recorded, and the days fit the story.
  const dated: Record<string, string> = { "mars-wind": "20 February 2021", helicopter: "30 April 2021", "laser-zaps": "2 March 2021", wheels: "7 March 2021", "dust-devil": "27 September 2021" };
  for (const recording of Object.values(RECORDINGS).flat()) expect(recording.text, recording.key).toStartWith(`<strong>${dated[recording.key]}.</strong>`);
  // What NASA's page for each clip says, read on 30 November 2026.
  // Wind (credit NASA/JPL-Caltech): "recorded by the microphone on the side
  // of NASA's Perseverance Rover on Feb. 20, 2021 ... the sound was filtered
  // to make sounds from Mars more audible. You can hear a little wind";
  // "rover noise has been reduced".
  // Laser (NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero): "from March 2,
  // 2021 ... The sounds of 30 impacts are heard ... Variations in the
  // intensity of the zapping sounds will provide information on the physical
  // structure of the targets, such as its relative hardness ... about 10
  // feet (3.1 m) away."
  // Driving (NASA/JPL-Caltech): "on sol 16 ... processing and editing to
  // filter out some of the noise"; JPL's release: "the bangs, pings, and
  // rattles of the robot's six wheels", a "90-foot (27.3-meter) drive on
  // March 7". https://www.jpl.nasa.gov/news/another-first-perseverance-captures-the-sounds-of-driving-on-mars/
  // Helicopter (NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaéro): "on April 30,
  // 2021 as it flew on Mars for the fourth time ... parked 262 feet (80
  // meters) from the helicopter's takeoff and landing spot ... blades are
  // spinning at 2,537 rpm ... isolating the 84 hertz helicopter blade sound
  // ... and increasing the volume of the remaining signal."
  // Dust devil (NASA/JPL-Caltech/LANL/CNES/CNRS/INTA-CSIC/Space Science
  // Institute/ISAE-Supaero): "the first time any such recording has been
  // made. The dust devil passed directly over Perseverance on Sept. 27,
  // 2021 ... 82 feet (25 meters) wide".
  const said = Object.fromEntries(Object.values(RECORDINGS).flat().map((r) => [r.key, r.text]));
  expect(said["mars-wind"]).toContain("the microphone on the rover’s side picked up a little Martian wind");
  expect(said["mars-wind"]).not.toContain("gust");
  // NASA's file holds thirty shots, the last at 9.71 s; the clip is its
  // first 9.6 s, so it plays twenty-nine, and says so.
  expect(said["laser-zaps"]).toContain("a rock about 3 metres away. NASA recorded thirty shots; this clip plays the first twenty-nine.");
  expect(said["laser-zaps"]).toContain("gives scientists clues about the rock, such as how hard it is");
  expect(said.wheels).toContain("The bangs, pings and rattles of six metal wheels on a 27-metre drive");
  expect(said.helicopter).toContain("Ingenuity on its fourth flight, heard by the rover from 80 metres away");
  expect(said["dust-devil"]).toContain("A dust devil about 25 metres wide passes right over the rover: the first one ever caught by a microphone");
  // JPL, 22 February 2021: "A microphone on the rover also has provided the
  // first audio recording of sounds from Mars."
  expect(page).toContain("The first sound recording ever made on Mars.");
  // "Two days after landing"; the fourth flight; a 27-metre drive on sol 16;
  // all of the floor's sounds from its chapter's sols.
  expect(Math.round(dayOf("2021-02-20T12:00Z") - DAYS.touchdown)).toBe(2);
  expect(longDate(data.flights[3][2])).toBe("30 April 2021");
  const sol16 = drives.find((row) => row[0] === 16)!;
  expect(solDate(16)).toBe("7 March 2021");
  expect(Math.round(length(corners(sol16, 2)))).toBe(27);
  for (const utc of ["2021-03-02T12:00Z", "2021-03-07T12:00Z", "2021-09-27T12:00Z"]) {
    const sol = flight.solOf(Date.parse(utc));
    expect(sol).toBeGreaterThanOrEqual(LEGS.jezero[0]); expect(sol).toBeLessThan(LEGS.floor[1]);
  }
  // Where NASA filtered a recording, the page says so.
  const texts = Object.fromEntries(Object.values(RECORDINGS).flat().map((r) => [r.key, r.text]));
  expect(texts["mars-wind"]).toContain("In this version NASA has turned down the noise of the rover itself");
  expect(texts.wheels).toContain("NASA has filtered out some of the noise");
  expect(texts.helicopter).toContain("scientists had to pick the hum out and turn it up");
  // Credits beside the buttons, as NASA gives them.
  expect(page).toContain('<span class="clip-credit">NASA/JPL-Caltech</span>');
  expect(page).toContain('<span class="clip-credit">NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaéro</span>');
  expect(page).toContain('<span class="clip-credit">NASA/JPL-Caltech/LANL/CNES/CNRS/INTA-CSIC/Space Science Institute/ISAE-Supaero</span>');
  for (const credit of [
    "Wind audio: NASA/JPL-Caltech, shortened here", "Laser audio: NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaero, shortened here",
    "Driving audio: NASA/JPL-Caltech, shortened here", "Helicopter audio: NASA/JPL-Caltech/LANL/CNES/CNRS/ISAE-Supaéro, shortened here",
    "Whirlwind audio: NASA/JPL-Caltech/LANL/CNES/CNRS/INTA-CSIC/Space Science Institute/ISAE-Supaero, shortened here",
  ]) expect(page).toContain(`>${credit}</a>`);
  expect(page).toContain("with Sound on, everything you hear was recorded by the rover on Mars");
  // Each source is linked from the page and hashed in the README, and the
  // builder cuts from the same files.
  const tool = readFileSync(new URL("./tools/build-mission-audio.ts", import.meta.url), "utf8");
  for (const [slug, file, sha] of [
    ["nasas-perseverance-rover-microphone-captures-sounds-from-mars", "45704_1st_Sounds_from_Mars_filters_out_rover_self-noise.wav", "91fa1e9312217bf6da367ea280a8cf9f5e59cfd1be74f3bdab8784fbf51a11fc"],
    ["first-acoustic-recording-of-laser-shots-on-mars", "45831_SCAM_MIC_SOL012_RUN001.mp3", "9666bd9702c1e503c5dccbeb16c2c8b2049bbadda0ea2b79b33f67dbed7ce175"],
    ["sounds-of-perseverance-mars-rover-driving-sol-16-90-second-highlights", "45857_FILTERED_HIGHLIGHTS_-_Sol16RoverDriveHighlights.mp3", "fb95abc9f886f73432af301ea2af2352a35cc5b0122f55d96a5452247c9fb258"],
    ["listen-to-nasas-ingenuity-mars-helicopter-in-flight", "46085_20210507_HelicopterFliesOnMars-640.mp4", "3caf8a5fe34f9764cce1ceebe5d8e38e1e6e3a3bd5c36312da44930b697b8e94"],
    ["nasas-perseverance-records-a-martian-dust-devil", "47821_PIA25657.wav", "0ab0f15fd0d60e00e14068c9d64b77111c5687055e9cdc86af177703834109f8"],
  ]) {
    expect(page).toContain(`<a href="https://science.nasa.gov/resource/${slug}/">`);
    expect(readme).toContain(`https://science.nasa.gov/resource/${slug}/`);
    expect(readme).toContain(file); expect(readme).toContain(sha);
    expect(tool).toContain(file);
  }
  for (const key of Object.keys(dated)) expect(tool).toMatch(new RegExp(`"?${key}"?: \\{ source: "`));
  expect(page).toContain('<a href="https://www.nasa.gov/nasa-brand-center/images-and-media/">NASA media usage guidelines</a>');
  expect(readme).toContain("generally not subject to copyright in the United States");
  expect(readme).toContain("They were not checked by ear.");
  expect(page).toContain("The pieces were picked by how loud they are and matched against NASA's files by computer, not chosen by ear.");
  // Each clip was checked on 30 November 2026 against NASA's file, fetched
  // from the link on the NASA page cited: bytes and SHA-256 as the README
  // has them, and the clip against the stated stretch of the decoded file.
  for (const [key, from, to, match] of [["mars-wind", 3.5, 15, "1.0000"], ["laser-zaps", 0, 9.6, "0.9875"], ["wheels", 33.5, 46.5, "0.9999"], ["helicopter", 40, 53, "1.0000"], ["dust-devil", 7.4, 17.6, "0.9999"]] as const) {
    expect(tool).toMatch(new RegExp(`"?${key}"?: \\{ source: "\\w+", from: ${String(from).replace(".", "\\.")}, to: ${String(to).replace(".", "\\.")}\\b`));
    expect(readme).toContain(`| \`${key}.mp3\` | ${from} to ${to} | ${match} |`);
  }
});

test("the page names no one, and says where its facts come from", () => {
  // Credit goes to organisations, not to people; place names on Mars that
  // are people's names are left out too.
  for (const text of [page, script, ...PARTS.map((part) => part.text), ...Object.values(RECORDINGS).flat().map((r) => r.text)]) {
    expect(text).not.toMatch(/Octavia|Butler|Wright Brothers|Farley|Stack|Aung|Grip|Chen\b|Principal Investigator|project scientist/);
  }
  for (const source of [
    "https://ssd.jpl.nasa.gov/horizons/", "https://ssd.jpl.nasa.gov/planets/approx_pos.html",
    "https://science.nasa.gov/mission/mars-2020-perseverance/", "https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/",
    "https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/", "https://science.nasa.gov/mission/mars-2020-perseverance/science-highlights/",
    "https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/", "https://science.nasa.gov/mission/mars-2020-perseverance/ingenuity-mars-helicopter/",
    "https://science.nasa.gov/planetary-science/programs/mars-exploration/mission-timeline/how-we-land-on-mars/", "https://science.nasa.gov/mission/mars-sample-return/",
    "https://science.nasa.gov/mission/mars-2020-perseverance/location-map/", "https://astrogeology.usgs.gov/search/map/mars_2020_terrain_relative_navigation_ctx_dtm_mosaic",
    "https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/mars_2020_landing_press_kit.pdf", "https://www.nasa.gov/news-release/nasa-says-mars-rover-discovered-potential-biosignature-last-year/",
    "https://science.nasa.gov/blogs/perseverance-mars-rover/2026/10/12/nasas-perseverance-sets-off-world-record-for-total-distance-driven/",
    "https://science.nasa.gov/blogs/mars/2026/11/19/nasas-perseverance-odyssey-teams-investigate-technical-issues/",
  ]) expect(page).toContain(`<a href="${source}">`);
  expect(page).toContain("<span>Reviewed Nov 30, 2026</span>");
  // What is not yet known is said to be not yet known.
  expect(page).toContain("NASA's page, as it stood on 30 November 2026, describes it as a plan that <strong>was</strong> proposed. It names no mission and no date for bringing the samples home.");
  expect(page).not.toMatch(/a lander, a rocket|too big to send/);
  // Cheyava Falls, as strongly as NASA puts it and no more. July 2024: a
  // "possible indicator of ancient life", "the most puzzling, complex, and
  // potentially important rock yet investigated by Perseverance", core
  // "collected on July 21". September 2025, on publication in Nature:
  // "contains potential biosignatures"; abiotic explanations "less likely
  // ... we cannot rule them out".
  // https://www.jpl.nasa.gov/news/nasas-perseverance-rover-scientists-find-intriguing-mars-rock/
  // https://www.nasa.gov/news-release/nasa-says-mars-rover-discovered-potential-biosignature-last-year/
  expect(page).toContain("a <strong>possible sign of ancient life</strong>");
  expect(page).toContain("Scientists call that a <strong>potential biosignature</strong>.");
  expect(page).toContain("it needs more study before anyone can say which it is");
  expect(page).toContain("Scientists call that a potential biosignature: a possible sign of life, not a discovery of it");
  expect(page).toContain("One of the mission's scientists called it the most puzzling, complex and potentially important rock the rover had yet studied.");
  expect(page).not.toContain("Only laboratories on Earth could settle it");
  // The samples, from NASA's catalogue as read on 30 November 2026 (page
  // last updated 20 June 2026): "Samples Collected 30 of 38", "Witness
  // Tubes 3 of 5", "Of the 43 tubes Perseverance brought to Mars, 38 are
  // for collecting samples, and five are witness tubes". Sample 1 is
  // "Atmospheric"; nine samples are at "Sample Depot", and a witness tube
  // "was placed in the rover's backup sample depot": ten tubes. NASA's 12
  // October 2026 post counts "29 rock and regolith samples".
  // https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/
  const samples = { collected: 30, sampleTubes: 38, witnessTubes: 5, air: 1, depotSamples: 9, depotWitness: 1 };
  expect(samples.sampleTubes + samples.witnessTubes).toBe(43);
  expect(samples.collected - samples.air).toBe(29);
  expect(samples.depotSamples + samples.depotWitness).toBe(10);
  expect(page).toContain('<span class="stat-label">Samples collected, by 30 Nov 2026</span><span class="stat-value">30 <small>of 38 tubes</small></span>');
  expect(page).not.toContain("Rock and soil samples");
  expect(page).toContain("The sample count is from NASA's list as it stood on 30 November 2026: 29 samples of rock and soil, and one of Mars's air.");
  expect(page).toContain("It set <strong>ten sample tubes</strong> down on the ground, one by one: nine samples, and one &ldquo;witness&rdquo; tube");
  expect(page).toContain("The rover has collected 30 samples: 29 of rock and soil and one of Mars's air. Nine of them, with one extra tube that checks for dirt from Earth, lie in a depot on the ground as a backup.");
  expect(page).not.toContain("left ten of them");
  expect(PARTS.find((part) => part.key === "Body")!.text).toContain("In its belly are 43 sample tubes");
  // "The first core of Martian rock is sealed in its tube": sample 2, "Rock
  // Core", "Date Sealed: Sept. 6, 2021", in the same catalogue.
  expect(page).toContain('<li><time datetime="2021-09-06">6 September 2021</time>The first core of Martian rock is sealed in its tube.</li>');
  // Where things stand. NASA, 19 November 2026: on "Oct. 30" the primary
  // UHF radio stopped answering and the backup "was transmitting at about
  // half of its expected power"; "science activities are temporarily
  // paused"; "The rover is stable and communicating with the team."
  // https://science.nasa.gov/blogs/mars/2026/11/19/nasas-perseverance-odyssey-teams-investigate-technical-issues/
  expect(page).toContain("NASA's map last showed Perseverance on the rim of Jezero Crater, on 28 October 2026. On 30 October a fault showed up in the radios it uses to send large amounts of data, and its science work was paused while engineers looked into it. As NASA reported on 19 November 2026, the rover was stable and still talking to Earth.");
  // Every figure that is a snapshot says of when.
  expect(page).toContain('<span class="stat-label">Driven, to sol <span id="now-map-sol">2022</span> (28 Oct 2026)</span>');
  expect(page).toContain('<span class="stat-label">Above its landing site, 28 Oct 2026</span>');
  expect(page).toContain('<span class="stat-label">Samples collected, by 30 Nov 2026</span>');
  expect(page).not.toMatch(/still drilling|still driving|keeps driving/i);
  // Mars Sample Return, as NASA's page has it (last updated 17 September
  // 2026): "was a proposed multi-mission campaign by NASA and ESA".
  // https://science.nasa.gov/mission/mars-sample-return/
  // Jezero, on NASA's mission page: "28 miles (45 kilometers) wide"; "More
  // than 3.5 billion years ago, river channels spilled over the crater wall
  // and created a lake."
  // https://science.nasa.gov/mission/mars-2020-perseverance/
  // The USGS Gazetteer gives Jezero a diameter of 47.52 km, so the 45 is
  // said to be NASA's. https://planetarynames.wr.usgs.gov/SearchResults?Target=20_Mars&Feature%20Name=Jezero
  expect(page).toContain("Jezero is a crater that NASA measures as 45 kilometres wide. It held a lake more than 3.5 billion years ago.");
  expect(page).toContain("NASA measures Jezero as 45 kilometres wide; the U.S. Geological Survey's list of names gives 47.5.");
  expect(page).toContain("rivers spilled over the wall of this crater and filled it with a lake");
  // The crater floor, in NASA's science highlights: "many others assumed
  // that all the rocks in Jezero were sedimentary ... lava flows and rock
  // crystallized from a slow-cooling magma". Wildcat Ridge: "evidence for an
  // ancient lake environment ... habitable for ancient microbial life, and
  // this type of rock is ideal for preserving possible signs of ancient
  // life."
  // https://science.nasa.gov/mission/mars-2020-perseverance/science-highlights/
  expect(page).toContain("Many scientists expected the flat floor to be mud and sand from the lake.");
  // The standards, as nextgenscience.org words them, each read on 30
  // November 2026. 4-ESS1-1: "Identify evidence from patterns in rock
  // formations and fossils in rock layers to support an explanation for
  // changes in a landscape over time." MS-ESS1-3: "Analyze and interpret
  // data to determine scale properties of objects in the solar system",
  // with "data from ... spacecraft" and "surface features". MS-ESS2-2:
  // "Construct an explanation based on evidence for how geoscience processes
  // have changed Earth's surface", with "deposition by the movements of
  // water". MS-LS4-1 is about "the fossil record"; the rover has found no
  // fossils, so the page does not claim it.
  // https://www.nextgenscience.org/pe/4-ess1-1-earths-place-universe
  // https://www.nextgenscience.org/pe/ms-ess1-3-earths-place-universe
  // https://www.nextgenscience.org/pe/ms-ess2-2-earths-systems
  expect(page).toContain("<dd>NGSS 4-ESS1-1, MS-ESS1-3, MS-ESS2-2</dd>");
  expect(page).not.toContain("MS-LS4-1");
  expect(page).toContain("At a rock called <strong>Wildcat Ridge</strong> the rover found signs of an ancient lake");
  // The guide and its teacher notes.
  expect(page).toContain('<section class="guide guide-inline" id="guide" aria-labelledby="guide-title">');
  expect(page).toContain('<h3 id="guide-teach-title">For teachers</h3>');
  const description = page.match(/<meta name="description" content="([^"]+)">/)![1];
  expect(description.length).toBeGreaterThanOrEqual(110);
  expect(description.length).toBeLessThanOrEqual(160);
});

test("the page shares the mission modules under one URL each, and is reachable", () => {
  const specifiers = new Map<string, Set<string>>();
  const files = ["missions/perseverance.html", "missions/perseverance.js", "missions/perseverance-mission.js", "missions/voyager-2.js", "missions/new-horizons.js", "mission-scene.js", "mission-story.js", "mission-audio.js"];
  for (const file of files) {
    for (const match of read(file).matchAll(/(?:from\s+|src=)["']((?:\.{0,2}\/)[^"'?]+\.js)(\?[^"']*)?["']/g)) {
      const url = new URL(match[1], "https://site/" + file).pathname;
      if (!specifiers.has(url)) specifiers.set(url, new Set());
      specifiers.get(url)!.add(match[2] ?? "");
    }
  }
  for (const module of ["/mission-orbits.js", "/mission-story.js", "/mission-scene.js", "/mission-audio.js", "/missions/perseverance-mission.js", "/missions/perseverance.js", "/planet-models.js", "/common.bundle.js"]) {
    expect([...specifiers.keys()]).toContain(module);
  }
  for (const [module, versions] of specifiers) expect([...versions], module).toHaveLength(1);
  const chromeUrl = read("common.bundle.js").match(/chrome\.js\?v=[\w-]+/)![0];
  expect(page).toContain(`src="/${chromeUrl}"`);
  // The story reads without the scene, and the page is linked both ways.
  expect(page).toContain('class="loader mission-loader"');
  expect(page).toContain('<div id="canvas-container"></div>');
  expect(page).toContain('<a class="crumb" href="/missions">');
  expect(page).toContain('<a class="foot-next" href="/solar-system?planet=mars">Visit Mars in the Grand Tour →</a>');
  expect(page).toContain('<a class="foot-next" href="/missions/new-horizons">');
  expect(read("missions.html")).toContain('<a class="dive" id="dive-perseverance" href="/missions/perseverance">');
  expect(read("sitemap.xml")).toContain("<loc>https://tinyastronomer.com/missions/perseverance</loc>");
  expect(read("_redirects")).toContain("/missions/perseverance/     https://tinyastronomer.com/missions/perseverance 301");
});

test("every label on the map of Jezero stands where NASA puts the rover on a day NASA names", () => {
  // Metres on the page's flat sheet → degrees, as the builders lay it out.
  const { lon: lon0, lat: lat0, radiusM } = data.frame;
  const degrees = ([east, north]: number[]) => [lon0 + (east / (radiusM * Math.cos((lat0 * Math.PI) / 180))) * (180 / Math.PI), lat0 + (north / radiusM) * (180 / Math.PI)];
  const stood = (sol: number) => degrees(flight.roverAt(sol + 0.9999).slice(1));
  // NASA's waypoint layer, read on 30 November 2026: [sol of the last
  // waypoint on or before the named sol, east longitude, latitude].
  // https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json
  const waypoint: Record<number, number[]> = {
    190: [77.44437, 18.43074], 509: [77.40592, 18.45865], 660: [77.40806, 18.45267], 1215: [77.30519, 18.49748], 1354: [77.26853, 18.45753],
  };
  for (const [sol, [lon, lat]] of Object.entries(waypoint)) {
    const [gotLon, gotLat] = stood(Number(sol));
    // Within 0.0002 degrees: twelve metres.
    expect(Math.abs(gotLon - lon), `sol ${sol}`).toBeLessThan(0.0002);
    expect(Math.abs(gotLat - lat), `sol ${sol}`).toBeLessThan(0.0002);
  }
  // What NASA says of each of those days:
  // 190: the second sampling site, pictured "Sept. 1, 2021 (the 190th sol
  //   ...) in the 'Crater Floor Fractured Rough' geologic unit"
  //   https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/
  // 509: "Feature Name: Wildcat Ridge ... Sol Sealed: 509", campaign "Delta
  //   Front" https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/
  // 1215: Cheyava Falls, "Sol Sealed: 1215", found beside "Neretva Vallis,
  //   an ancient river valley ... carved by water rushing into Jezero"
  //   https://www.nasa.gov/news-release/nasa-says-mars-rover-discovered-potential-biosignature-last-year/
  // 1354: the top of the rim, "Dec. 10, 2024, the 1,354th Martian day"
  //   https://www.jpl.nasa.gov/news/nasas-perseverance-rover-reaches-top-of-jezero-crater-rim/
  expect(LANDMARKS).toEqual([
    { sol: 509, name: "The delta" }, { sol: 1215, name: "Old river channel" }, { sol: 1354, name: "Crater rim" }, { sol: 190, name: "Crater floor · the old lake bed" },
  ]);
  expect(script).toContain("const FEATURES = LANDMARKS.map(({ name, sol }) => {");
  expect(script).toContain("const [, east, north] = flight.roverAt(sol + 0.9999);");
  expect(script).not.toMatch(/\['The delta', 2100, 2500\]/);
  expect(PLACES).toEqual({ depot: { sol: 660, name: "Sample depot" }, cheyava: { sol: 1215, name: "Cheyava Falls" } });
  // The USGS Gazetteer's Neretva Vallis: centre 18.55 N, 77.20 E, 17 km
  // long. The river-channel label is within that length of its centre.
  // https://planetarynames.wr.usgs.gov/Feature/15879
  const [riverLon, riverLat] = stood(1215);
  const kmPerDegree = (Math.PI / 180) * MARS.radiusKm;
  expect(Math.hypot((riverLon - 77.2) * Math.cos((18.55 * Math.PI) / 180), riverLat - 18.55) * kmPerDegree).toBeLessThan(17 / 2);
  // The landing site is the map's first waypoint (77.45088572 E,
  // 18.44462715 N), which the first drive, on sol 14, leaves from; it is
  // inside the Gazetteer's Jezero (18.01 to 18.81 N, 77.27 to 78.11 E).
  expect(data.landing.lon).toBeCloseTo(77.45088572, 7);
  expect(data.landing.lat).toBeCloseTo(18.44462715, 7);
  expect(drives[0][0]).toBe(14);
  expect(corners(drives[0], 2)[0]).toEqual([data.landing.east, data.landing.north]);
  expect(data.landing.lat).toBeGreaterThan(18.01); expect(data.landing.lat).toBeLessThan(18.81);
  expect(data.landing.lon).toBeGreaterThan(77.27); expect(data.landing.lon).toBeLessThan(78.11);
  expect(script).toContain("place('m-site', 'Jezero Crater', siteAt,");
  expect(page).toContain("Every label on the map of Jezero stands where NASA's map puts the rover on a day NASA names");
  expect(readme).not.toContain("placed by eye");
});

test("the Jezero dot on the globe sits over Jezero on the Mars model's own picture", async () => {
  // The Grand Tour's Mars is NASA's model: a cube blown up into a ball, with
  // its picture laid out as the cube's six faces. So where a longitude
  // falls on it has to be measured, by finding for a direction from the
  // centre the triangle it passes through and that triangle's place on the
  // picture.
  const { MeshoptDecoder } = await import("./public/vendor/three/addons/libs/meshopt_decoder.module.js");
  await MeshoptDecoder.ready;
  const glb = readFileSync(root + "assets/planet-models/mars.glb");
  const jsonBytes = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + jsonBytes).toString("utf8")), bin = glb.subarray(20 + jsonBytes + 8);
  // One node, scaled and not turned; one picture, with no transform of its own.
  expect(gltf.nodes).toHaveLength(1);
  expect(Object.keys(gltf.nodes[0]).sort()).toEqual(["mesh", "name", "scale"]);
  expect(gltf.materials[0].pbrMetallicRoughness.baseColorTexture).toEqual({ index: 0 });
  const unpack = (accessor: number) => {
    const packed = gltf.bufferViews[gltf.accessors[accessor].bufferView].extensions.EXT_meshopt_compression;
    const bytes = new Uint8Array(packed.count * packed.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, packed.count, packed.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (packed.byteOffset ?? 0), packed.byteLength), packed.mode, packed.filter);
    return { view: new DataView(bytes.buffer), stride: packed.byteStride, count: gltf.accessors[accessor].count };
  };
  const primitive = gltf.meshes[0].primitives[0];
  const P = unpack(primitive.attributes.POSITION), U = unpack(primitive.attributes.TEXCOORD_0), I = unpack(primitive.indices);
  const pos = (i: number) => [0, 2, 4].map((o) => P.view.getInt16(i * P.stride + o, true) / 32767);
  const uv = (i: number) => [0, 2].map((o) => U.view.getUint16(i * U.stride + o, true) / 65535);
  const corner = (i: number) => (I.stride === 2 ? I.view.getUint16(i * 2, true) : I.view.getUint32(i * 4, true));
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dotOf = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const triangles = Array.from({ length: I.count / 3 }, (_, t) => [0, 1, 2].map((k) => corner(t * 3 + k))).map(([a, b, c]) => ({ a: pos(a), e1: sub(pos(b), pos(a)), e2: sub(pos(c), pos(a)), uv: [uv(a), uv(b), uv(c)] }));
  // `turn` is the angle round the model's own up axis as the page counts it:
  // 0 at +X, growing toward -Z. → [u, v] on the picture, v down from the top.
  const pictureAt = (turn: number, lat: number) => {
    const d = [Math.cos(lat * Math.PI / 180) * Math.cos(turn * Math.PI / 180), Math.sin(lat * Math.PI / 180), -Math.cos(lat * Math.PI / 180) * Math.sin(turn * Math.PI / 180)];
    for (const { a, e1, e2, uv: [ua, ub, uc] } of triangles) {
      const p = cross(d, e2), det = dotOf(e1, p);
      if (Math.abs(det) < 1e-12) continue;
      const s = a.map((v) => -v), u = dotOf(s, p) / det, q = cross(s, e1), v = dotOf(d, q) / det;
      if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9 || dotOf(e2, q) / det <= 0) continue;
      return [0, 1].map((k) => (1 - u - v) * ua[k] + u * ub[k] + v * uc[k]);
    }
    throw new Error("no triangle that way");
  };
  // What the page does. The site's holder turns by `angle`, and the model by
  // `angle + LON_ZERO`, about the same pole, so the dot at east longitude L
  // is over the model's own turn L - LON_ZERO.
  expect(script).toContain("site.position.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(siteR);");
  expect(script).toContain("spin.rotation.y = angle;\n    planet.turnTo((angle + LON_ZERO) / (Math.PI * 2));");
  expect(script).toContain("const planet = kit.globe(group, { key: 'mars', color: MARS.color, pole: MARS.pole, periodDays: 1 });");
  expect(read("mission-scene.js")).toContain("turnTo(day) { spin.rotation.y = (day / periodDays) * Math.PI * 2; }");
  const lonZero = Function(`return ${script.match(/const LON_ZERO = ([^;]+);/)![1]}`)() * 180 / Math.PI;
  expect(lonZero).toBe(180);
  const underDot = data.landing.lon - lonZero;
  // Where the picture's longitudes are, measured on 30 November 2026. Five
  // volcanoes show on it as marks a few degrees wide; each was found on the
  // picture and compared with its place in the USGS Gazetteer
  // (planetarynames.wr.usgs.gov): Olympus Mons 18.65 N 226.20 E, Elysium
  // Mons 25.02 N 147.21 E, Arsia Mons 8.26 S 239.91 E, Pavonis Mons 1.48 N
  // 247.04 E, Ascraeus Mons 11.92 N 255.92 E. East longitude less the
  // model's turn came to 182.3, 181.0, 176.8, 181.0 and 181.1 degrees: 180.4
  // on average. North is up and east is the way the page counts.
  const pictureLonLessTurn = [182.29, 180.96, 176.75, 180.95, 181.09];
  const offset = pictureLonLessTurn.reduce((sum, v) => sum + v, 0) / pictureLonLessTurn.length;
  expect(offset).toBeCloseTo(180.4, 1);
  // So the dot is over the picture's 77.9 E: within two degrees of Jezero's
  // 77.45 E (a degree there is 56 km, and the dot is drawn wider than
  // that). Before this was measured the page turned the model
  // 135 degrees, which put the dot over 123 E, 2,500 km east of Jezero.
  const pictureLon = ((underDot + offset) % 360 + 360) % 360;
  expect(Math.abs(pictureLon - data.landing.lon)).toBeLessThan(2);
  expect(Math.abs(((data.landing.lon - 135 + offset) % 360) - data.landing.lon)).toBeGreaterThan(40);
  // The spot on the picture under the dot, and under the Gazetteer's Jezero
  // (18.41 N, 77.69 E): the same spot to within a hundredth of the picture.
  const spot = pictureAt(underDot, data.landing.lat), jezero = pictureAt(77.69 - 180.4, 18.41);
  expect(spot[0]).toBeCloseTo(0.5942, 3);
  expect(spot[1]).toBeCloseTo(0.4322, 3);
  expect(Math.hypot(spot[0] - jezero[0], spot[1] - jezero[1])).toBeLessThan(0.01);
  // With ffmpeg to hand, read the picture itself: its dark and bright
  // regions are where the Gazetteer puts them only one way round.
  if (!Bun.which("ffmpeg")) return;
  const image = gltf.images[gltf.textures[0].extensions.EXT_texture_webp.source], imageView = gltf.bufferViews[image.bufferView];
  expect(image.name).toBe("mars_diff.jpg");
  const decoded = Bun.spawnSync(["ffmpeg", "-v", "error", "-i", "pipe:0", "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1"], { stdin: bin.subarray(imageView.byteOffset ?? 0, (imageView.byteOffset ?? 0) + imageView.byteLength) });
  const W = 2048, H = 1536, grey = decoded.stdout;
  expect(grey.length).toBe(W * H);
  // Brightness round the model, every two degrees.
  const STEP = 2, across = 360 / STEP, down = 180 / STEP, ball = new Float32Array(across * down);
  for (let row = 0; row < down; row++) for (let col = 0; col < across; col++) {
    const [u, v] = pictureAt(col * STEP + 1, 89 - row * STEP);
    ball[row * across + col] = grey[Math.min(H - 1, Math.floor(v * H)) * W + Math.min(W - 1, Math.floor(u * W))];
  }
  const shade = (turn: number, lat: number) => {
    let sum = 0, n = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const row = Math.round((89 - lat) / STEP) + dr, col = (((Math.round((turn - 1) / STEP) + dc) % across) + across) % across;
      if (row >= 0 && row < down) { sum += ball[row * across + col]; n++; }
    }
    return sum / n;
  };
  // The Gazetteer's classical albedo features, [latitude, east longitude]:
  // the dark seas, bays and lakes, and the bright lands between them.
  const dark = [[9.88, 70], [44.66, 330], [-4.94, 0], [-19.78, 140], [-27.72, 270], [-29.71, 205], [-19.78, 105], [-24.74, 320]]; // Syrtis Major, Mare Acidalium, Sinus Meridiani, Mare Cimmerium, Solis Lacus, Mare Sirenum, Mare Tyrrhenum, Mare Erythraeum
  const bright = [[-39.67, 70], [24.74, 150], [0, 260], [19.78, 30], [0, 220], [13.94, 88.38]]; // Hellas, Elysium, Tharsis, Arabia, Amazonis, Isidis Planitia
  const contrast = (northUp: number, eastward: number, zero: number) => {
    const mean = (list: number[][]) => list.reduce((sum, [lat, lon]) => sum + shade(eastward * (lon - zero), northUp * lat), 0) / list.length;
    return mean(bright) - mean(dark);
  };
  let best = { northUp: 0, eastward: 0, zero: 0, contrast: -Infinity };
  for (const northUp of [1, -1]) for (const eastward of [1, -1]) for (let zero = 0; zero < 360; zero += STEP) {
    const c = contrast(northUp, eastward, zero);
    if (c > best.contrast) best = { northUp, eastward, zero, contrast: c };
  }
  expect([best.northUp, best.eastward]).toEqual([1, 1]);
  expect(Math.abs(best.zero - 180)).toBeLessThanOrEqual(4);
  expect(best.contrast).toBeGreaterThan(35);
  // The page's old 135 degrees does far worse, and so does every mirror.
  expect(contrast(1, 1, 135)).toBeLessThan(best.contrast - 20);
  for (const [northUp, eastward] of [[1, -1], [-1, 1], [-1, -1]]) for (let zero = 0; zero < 360; zero += STEP) expect(contrast(northUp, eastward, zero)).toBeLessThan(best.contrast - 10);
  // Under the dot: darker than Isidis to its east, lighter than the middle
  // of Syrtis Major to its south-west, as the edge between them should be.
  const here = shade(underDot, data.landing.lat);
  expect(here).toBeLessThan(shade(88.38 - 180, 13.94));
  expect(here).toBeGreaterThanOrEqual(shade(67.1 - 180, 9.2) - 3);
});
