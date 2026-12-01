import { expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { SphereGeometry } from "./public/vendor/three/three.module.min.js";
import { MeshoptDecoder } from "./public/vendor/three/addons/libs/meshopt_decoder.module.js";
import { fileURLToPath } from "node:url";
import { AU_KM, LIGHT_KM_PER_SEC, equatorialToEcliptic, formatLightTime, planetPosition, sampleRows } from "./public/mission-orbits.js";
import { CROSSED, EARTH, JUPITER, PARTS, PLUTO, createFlight } from "./public/missions/new-horizons-mission.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const ASSETS = "assets/missions/new-horizons/";
const data = JSON.parse(read(ASSETS + "trajectory.json"));
const page = read("missions/new-horizons.html");
const script = read("missions/new-horizons.js");
// The notes beside the assets, with their line breaks taken out.
const readme = read(ASSETS + "README.md").replace(/\s+/g, " ");
const flight = createFlight(data);
const { DAYS, chapterDay, crossings } = flight;
const dayOf = (utc: string) => flight.dayOf(Date.parse(utc));
const iso = (day: number) => new Date(flight.msOf(day)).toISOString();
const norm = (p: number[]) => Math.hypot(p[0], p[1], p[2]);
const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
const sunAu = (day: number) => norm(flight.at(day).slice(1, 4));
const longDate = (day: number) => new Date(flight.msOf(day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const { encounter } = data;
const SMALL = Object.keys(PLUTO.moons);

test("the trajectory is JPL's, sampled finely enough for what the page draws", () => {
  expect(data.source).toContain("JPL Horizons");
  expect(data.source).toContain("-98");
  expect(data.epoch).toBe("2006-01-19T00:00:00Z");
  // Lift-off was at 19:00:00 UT (https://science.nasa.gov/mission/new-horizons/).
  // Horizons' record for -98 lists its first file from 2006-Jan-19 19:52 TDB,
  // which is 19:51 UTC: fifty minutes after lift-off, to the nearest ten. The
  // file's own first sample is the next whole ten minutes, 20:00.
  // https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=-98&MAKE_EPHEM=NO
  expect(iso(DAYS.launch)).toBe("2006-01-19T19:00:00.000Z");
  expect(Math.round((flight.firstDay - DAYS.launch) * 1440)).toBe(60);
  expect(Math.round((data.departure.path[0][0] - DAYS.launch) * 1440)).toBe(60);
  expect(page).toContain("which is built from the mission's own navigation and begins fifty minutes after lift-off");
  expect(readme).toContain("starts at 19:50 UTC, fifty minutes after lift-off");
  // The same record: "tracking data cut-off July 20, 2026 19:11:55 TDB".
  // Everything later is a prediction, and the page must say so wherever it
  // shows a figure for "right now".
  expect(data.trackedTo).toBe("2026-07-20");
  expect(flight.live(Date.parse("2026-07-20T12:00Z")).predicted).toBe(false);
  expect(flight.live(Date.parse("2026-07-21T00:00:01Z")).predicted).toBe(true);
  expect(page).toContain("The tracking data in JPL's trajectory end on 20 July 2026. Every position after that day, and so every \"right now\" figure on this page, is JPL's prediction");
  expect(page).toContain('<span class="stat-label">From Earth right now (predicted)</span>');
  expect(page).toContain("Its tracking data end on 20 July 2026, so today's figures are JPL's prediction, not a fresh measurement.");
  expect(page).toContain("show where JPL predicts it is at this moment");
  expect(page).not.toContain("reconstructed trajectory");
  expect(readme).toContain('reads "tracking data cut-off July 20, 2026"');
  // Only the spacecraft's positions are all JPL's; the planets and the belt
  // are not, so the footer claims no more than that.
  expect(page).toContain("Every position of the spacecraft on this page comes from NASA/JPL's trajectory for New Horizons");
  expect(page).not.toContain("Every position on this page");
  // Six-hourly out of Earth's orbit, then daily, then every four days to
  // past Pluto, then every thirty.
  expect(data.cruise[1][0] - data.cruise[0][0]).toBe(0.25);
  expect(data.cruise.at(-1)[0] - data.cruise.at(-2)[0]).toBe(4);
  expect(data.cruise.at(-1)[0]).toBeGreaterThan(DAYS.pluto + 30);
  expect(data.deep[0]).toEqual(data.cruise.at(-1));
  expect(data.deep[1][0] - data.deep[0][0]).toBe(30);
  // The page's live figures must not run off the end of the data for years.
  expect(data.deep.at(-1)[0]).toBeGreaterThan(dayOf("2049-01-01T00:00Z"));
  for (const rows of [data.cruise, data.deep, data.speed, flight.rows, data.departure.path, data.jupiter.path, encounter.path, data.pluto.path, data.arrokoth.path]) {
    for (let i = 1; i < rows.length; i++) expect(rows[i][0]).toBeGreaterThan(rows[i - 1][0]);
  }
  // All of it in one file a phone can afford.
  expect(statSync(root + ASSETS + "trajectory.json").size).toBeLessThan(200 * 1024);
});

test("the first day: the fastest launch, and as far as the Moon in nine hours", () => {
  const { path, moon, moonOrbitDay, moonOrbitKm } = data.departure;
  // NASA: "It passed the Moon's orbit in just nine hours, nearly 10 times
  // faster than the Apollo astronauts."
  // https://www.nasa.gov/history/15-years-ago-new-horizons-launched-to-pluto-and-beyond/
  // Horizons, queried directly on 30 Nov 2026: the spacecraft was 402,393 km
  // from Earth's centre at 04:20 UTC on 20 January, and the Moon 403,069 km.
  expect(DAYS.moonOrbit).toBe(moonOrbitDay);
  const hours = (moonOrbitDay - DAYS.launch) * 24;
  expect(Math.round(hours)).toBe(9);
  // Between those two samples the gap closes at 04:20:53.
  expect(Math.abs(flight.msOf(moonOrbitDay) - Date.parse("2006-01-20T04:20:53Z"))).toBeLessThan(60000);
  expect(Math.abs(moonOrbitKm - 403069)).toBeLessThan(50);
  expect(page).toContain("New Horizons was as far away as the Moon <strong>nine hours</strong> after lift-off");
  expect(script).toContain("'As far as the Moon · 9 hours'");
  // That moment is where the path and the Moon are the same distance out.
  const there = sampleRows(path, moonOrbitDay), moonThen = sampleRows(moon, moonOrbitDay);
  expect(Math.abs(norm(there.slice(1, 4)) - moonOrbitKm) / moonOrbitKm).toBeLessThan(0.002);
  expect(Math.abs(norm(moonThen.slice(1, 4)) - moonOrbitKm) / moonOrbitKm).toBeLessThan(0.002);
  expect(moonOrbitKm).toBeGreaterThan(356000);
  expect(moonOrbitKm).toBeLessThan(407000);
  // The Moon's rows close its orbit, so the page can draw it whole.
  const sweep = moon.map((row: number[]) => norm(sub(row.slice(1), moon[0].slice(1))));
  expect(Math.max(...sweep) / norm(moon[0].slice(1))).toBeGreaterThan(1.9);
  expect(sweep.at(-1) / norm(moon[0].slice(1))).toBeLessThan(0.12);
  // Still leaving Earth faster than escape speed when the path begins, and
  // the chapter plays inside the stretch of path it has.
  expect(path[0][4]).toBeGreaterThan(13);
  expect(chapterDay.launch(0)).toBe(path[0][0]);
  expect(chapterDay.launch(1)).toBeLessThanOrEqual(path.at(-1)[0]);
  expect(chapterDay.launch(1)).toBeGreaterThan(moonOrbitDay + 0.5);
  // The Sun really is where the page lights Earth from.
  const earth = planetPosition("earth", flight.msOf(DAYS.launch));
  const toSun = earth.map((v) => -v / norm(earth));
  expect(norm(sub(toSun, data.departure.toSun))).toBeLessThan(0.002);
  // Earth is drawn at its real size (Horizons' record: "Vol. Mean Radius
  // (km) = 6371.01"). No NASA page gives the launch pad's coordinates, so
  // there is no dot for it.
  expect(EARTH).toEqual({ name: "Earth", radiusKm: 6371 });
  expect(script).not.toMatch(/launchSite|place\('pad'/);
  // NASA: "a velocity of about 36,400 miles per hour (58,536 kilometers per
  // hour)", "the highest launch velocity attained by a human-made object
  // relative to Earth". https://science.nasa.gov/mission/new-horizons/
  expect(Math.round(58536 / 100) * 100).toBe(58500);
  expect(page).toContain("leaving Earth at about 58,500 kilometres an hour: faster than anything launched before it");
  // The mission: "still the fastest human-made object ever launched from
  // Earth" (https://pluto.jhuapl.edu/News-Center/Fifty-Facts.php).
  expect(page).toContain("NASA says that is nearly ten times faster than the Apollo astronauts.");
  expect(page).not.toContain("three days");
});

test("thirteen months to Jupiter, and the orbit crossings land on the mission's dates", () => {
  expect(Math.round((DAYS.jupiter - DAYS.launch) / 30.44)).toBe(13);
  expect(page).toContain("reached Jupiter in thirteen months");
  // Voyager 2: launched "Aug. 20, 1977 / 14:29:44 UT", "closest encounter
  // to Jupiter was at 22:29 UT July 9, 1979".
  // https://science.nasa.gov/mission/voyager/voyager-2/
  const voyagerYears = (Date.parse("1979-07-09T22:29Z") - Date.parse("1977-08-20T14:29Z")) / 86400000 / 365.25;
  expect(voyagerYears).toBeGreaterThan(1.85);
  expect(voyagerYears).toBeLessThan(2);
  const twin = JSON.parse(read("assets/missions/voyager-2/trajectory.json"));
  expect(page).toContain('<a href="/missions/voyager-2">Voyager 2</a> needed almost two years for the same trip.');
  // The mission: "passed the orbit of Mars on April 7, 2006", "crossed the
  // orbits of Saturn (June 8, 2008), Uranus (March 18, 2011) and Neptune
  // (August 25, 2014)" (https://pluto.jhuapl.edu/Mission/The-Path-to-Pluto-and-Beyond.php).
  // The chart's marks are worked out here from JPL's path and JPL's
  // approximate orbits; the page says they fall within two days of these.
  expect(page).toContain("fall within two days of the dates the mission gives");
  expect(Object.keys(crossings)).toEqual(CROSSED);
  for (const [name, utc, days] of [["mars", "2006-04-07T12:00Z", 1], ["saturn", "2008-06-08T12:00Z", 2], ["uranus", "2011-03-18T12:00Z", 1], ["neptune", "2014-08-25T12:00Z", 1]] as const) {
    expect(Math.abs(crossings[name] - dayOf(utc)), name).toBeLessThan(days);
  }
  expect(iso(crossings.mars).slice(0, 10)).toBe("2006-04-07");
  expect(Math.round((crossings.mars - DAYS.launch) / 7)).toBe(11);
  expect(page).toContain("crossed the orbit of Mars on 7 April 2006, eleven weeks after launch");
  expect(iso(crossings.saturn).slice(0, 4)).toBe("2008");
  expect(iso(crossings.uranus).slice(0, 4)).toBe("2011");
  // The mission: "crossed the orbit of Neptune on August 25, 2014 - exactly
  // 25 years to the day after Voyager 2 made the first (and so far, only)
  // flyby of Neptune" (https://pluto.jhuapl.edu/News-Center/Fifty-Facts.php);
  // NASA's Voyager 2 page: "Aug 25, 1989: Neptune Flyby".
  expect(iso(crossings.neptune).slice(0, 10)).toBe("2014-08-25");
  expect(new Date(Date.parse(twin.epoch) + twin.neptune.closestDay * 86400000).toISOString().slice(0, 10)).toBe("1989-08-25");
  expect(page).toContain("It crossed Saturn's orbit in 2008, Uranus's in 2011, and Neptune's on 25 August 2014: twenty-five years to the day after Voyager 2 flew past Neptune.");
  expect(page).toContain('<time datetime="2014-08-25">25 August 2014</time>Crosses Neptune\'s orbit, 25 years to the day after Voyager 2 passed Neptune.');
  // Each crossing is past the one before, and the page marks them in order.
  const order = CROSSED.map((name) => crossings[name]);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(script).toContain("events: [...CROSSED.map((name) => ({ day: crossings[name], label: name[0].toUpperCase() })), { day: DAYS.pluto, label: 'P' }]");
});

test("the Jupiter pass lands on the published record and stays outside the moons", () => {
  const pass = data.jupiter;
  // NASA: closest approach 28 February 2007 at 05:43:40 UT
  // (https://science.nasa.gov/mission/new-horizons/); Horizons' record for
  // -98: "Jupiter gravity assist (05:43 UTC, 2.3045(10)^6 km)".
  expect(Math.abs(pass.closestKm - 2304500)).toBeLessThan(50);
  expect(Math.abs(pass.closestDay - dayOf("2007-02-28T05:43:40Z")) * 86400).toBeLessThan(30);
  expect(Math.round(pass.closestKm / 1e5) / 10).toBe(2.3);
  expect(DAYS.jupiter).toBe(pass.closestDay);
  expect(page).toContain("passed 2.3 million kilometres from Jupiter's centre, outside the orbits of all four big moons");
  expect(Object.keys(pass.moons)).toEqual(Object.keys(JUPITER.moons));
  const radii: number[] = [];
  for (const [id, moon] of Object.entries(pass.moons) as [string, { rows: number[][]; closestKm: number }][]) {
    const distances = moon.rows.map((row) => norm(row.slice(1)));
    const mean = distances.reduce((sum, d) => sum + d, 0) / distances.length;
    // Outside every orbit, all the way through.
    expect(pass.closestKm, id).toBeGreaterThan(Math.max(...distances));
    // The rows cover the chapter and close the orbit.
    expect(moon.rows[0][0], id).toBeLessThanOrEqual(chapterDay.jupiter(0));
    expect(moon.rows.at(-1)![0], id).toBeGreaterThanOrEqual(chapterDay.jupiter(1));
    const sweep = moon.rows.map((row) => norm(sub(row.slice(1), moon.rows[0].slice(1))));
    expect(Math.max(...sweep) / mean, id).toBeGreaterThan(1.9);
    expect(Math.min(...sweep.slice(Math.floor(sweep.length / 2))) / mean, id).toBeLessThan(0.12);
    expect(moon.rows.length, id).toBeGreaterThanOrEqual(60);
    radii.push(mean);
  }
  expect(radii).toEqual([...radii].sort((a, b) => a - b));
  // The chapter plays inside its path, with the pass in the middle.
  expect(chapterDay.jupiter(0)).toBeGreaterThanOrEqual(pass.path[0][0]);
  expect(chapterDay.jupiter(1)).toBeLessThanOrEqual(pass.path.at(-1)[0]);
  expect(chapterDay.jupiter(0.5)).toBeCloseTo(pass.closestDay, 9);
  expect(Math.min(...pass.path.map((row: number[]) => norm(row.slice(1)))) / pass.closestKm).toBeLessThan(1.001);
  // How far Jupiter bent the path has no single value, so the page claims
  // only what every way of measuring it supports. From Horizons, 30 Nov 2026:
  // headings relative to the Sun 30 days either side differ by 12.9 degrees
  // (14.4 at 60 days: the Sun bends the path too); against the same flight
  // coasting without Jupiter, 11.6 to 11.8; relative to Jupiter, 15.9. The
  // last follows from the pass itself: 21.22 km/s at 2,304,505 km from a
  // planet whose GM is 126,686,534 km3/s2 (https://ssd.jpl.nasa.gov/planets/phys_par.html).
  const flyby = data.flybys.jupiter;
  // (Horizons' record for Jupiter gives GM = 126686531.900 km3/s2.)
  const GM_JUPITER = 126686531.9, passSpeed = 21.22;
  const farSpeedSquared = passSpeed ** 2 - (2 * GM_JUPITER) / pass.closestKm;
  const aboutJupiter = 2 * Math.asin(1 / (1 + (pass.closestKm * farSpeedSquared) / GM_JUPITER)) * 180 / Math.PI;
  expect(aboutJupiter).toBeGreaterThan(15.5);
  expect(aboutJupiter).toBeLessThan(16.5);
  expect(flyby.turnDeg).toBeGreaterThan(10);
  expect(flyby.turnDeg).toBeLessThan(aboutJupiter);
  // The same from this file alone: the heading relative to Jupiter at the
  // start and the end of the five and a half days of path it holds.
  const heading = (a: number[], b: number[]) => { const v = sub(b.slice(1), a.slice(1)); return v.map((x) => x / norm(v)); };
  const [inbound, outbound] = [heading(pass.path[0], pass.path[1]), heading(pass.path.at(-2), pass.path.at(-1))];
  const turned = Math.acos(inbound[0] * outbound[0] + inbound[1] * outbound[1] + inbound[2] * outbound[2]) * 180 / Math.PI;
  expect(turned).toBeGreaterThan(13.5);
  expect(turned).toBeLessThan(14.5);
  expect(page).toContain("bent its path by more than ten degrees");
  expect(page).toContain("our own arithmetic on JPL's path, where the mission's pages give none: how far Jupiter bent the path, the times and lengths of the two shadow crossings");
  expect(page).not.toContain("13 degrees");
  // NASA: "increased the spacecraft's velocity by about 9,000 miles per hour
  // (14,000 kilometers per hour) ... shortening its trip to Pluto by three
  // years." https://science.nasa.gov/mission/new-horizons/ The page gives
  // these as NASA's; the trajectory's own rise, to its peak, is close to it.
  expect(Math.round(((flyby.peakSpeed - flyby.speedBefore) * 3600) / 1000)).toBeGreaterThanOrEqual(13);
  expect(Math.round(((flyby.peakSpeed - flyby.speedBefore) * 3600) / 1000)).toBeLessThanOrEqual(14);
  expect(page).toContain("NASA says the pass added about 14,000 kilometres an hour, and cut <strong>three years</strong> off the trip to Pluto.");
  // The mission: "a spectacular 200-mile-high eruption rising above the
  // volcano Tvashtar": 322 km.
  // https://pluto.jhuapl.edu/Mission/The-Path-to-Pluto-and-Beyond.php
  expect(200 * 1.609344).toBeGreaterThan(300);
  expect(page).toContain("throwing a plume more than 300 km high");
  // "it left Earth at 44 kilometres a second. By Jupiter it was down to under 20."
  expect(Math.round(data.speed[0][1])).toBe(44);
  expect(flyby.speedBefore).toBeLessThan(20);
  expect(flyby.speedBefore).toBeGreaterThan(19);
  expect(page).toContain("it left Earth at 44 kilometres a second. By Jupiter it was down to under 20.");
  // NASA's primer speaks of targets "'high up' in the Sun's gravity well"
  // (https://science.nasa.gov/learn/basics-of-space-flight/primer/); that the
  // spacecraft slowed as it climbed is read off JPL's path, and said to be.
  expect(page).toContain("it was climbing out of what NASA calls the Sun's gravity well, and JPL's path shows it slowing as it climbed");
  expect(page).not.toContain("pulling it back");
  expect(page).not.toContain("The Sun slows the spacecraft");
  for (let i = 1; i < data.cruise.length && data.cruise[i][0] < DAYS.jupiter - 40; i++) expect(data.cruise[i][4]).toBeLessThan(data.cruise[i - 1][4]);
  // Jupiter stands nearly upright.
  expect(Math.acos(equatorialToEcliptic(JUPITER.pole[0], JUPITER.pole[1])[2]) * 180 / Math.PI).toBeLessThan(4);
  // Horizons' record for Jupiter: "Equat. radius (1 bar) = 71492+-4 km",
  // "Sid. rot. period (III)= 9h 55m 29.711 s". NAIF pck00011.tpc: pole RA
  // 268.056595, Dec 64.495303. NASA's ring fact sheet: main ring 123,000 to
  // 128,940 km (https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupringfact.html).
  expect(JUPITER.radiusKm).toBe(71492);
  expect(Math.abs(JUPITER.periodDays - (9 * 3600 + 55 * 60 + 29.711) / 86400)).toBeLessThan(1e-5);
  expect(Math.abs(JUPITER.pole[0] - 268.056595)).toBeLessThan(0.001);
  expect(Math.abs(JUPITER.pole[1] - 64.495303)).toBeLessThan(0.001);
  expect(JUPITER.rings).toEqual([123000, 128940]);
  // The four big moons all orbit inside the pass: checked against the rows above.
});

test("the speed chart shows what its label says", () => {
  const at = (day: number) => sampleRows(data.speed, day)[1];
  expect(data.speed[0][0]).toBe(flight.firstDay);
  expect(data.speed.at(-1)[0]).toBeGreaterThan(DAYS.pluto);
  // Falls all the way, but for one jump at Jupiter.
  expect(Math.round(at(DAYS.jupiter - 30))).toBe(20);
  expect(Math.round(data.flybys.jupiter.peakSpeed)).toBe(23);
  expect(Math.round(at(DAYS.pluto) * 2) / 2).toBe(14.5);
  let rises = 0;
  for (let i = 1; i < data.speed.length; i++) {
    if (data.speed[i][1] > data.speed[i - 1][1] + 0.01) { rises++; expect(Math.abs(data.speed[i][0] - DAYS.jupiter)).toBeLessThan(40); }
  }
  expect(rises).toBeGreaterThan(3);
  expect(page).toContain("It starts at about 44 kilometres per second and falls quickly as the spacecraft climbs away from the Sun, to about 19 at Jupiter. There it jumps to 23, then falls slowly again to about 14.5 at Pluto.");
  expect(Math.floor(data.flybys.jupiter.speedBefore)).toBe(19);
  // The chart's finest steps are at the flyby.
  const near = data.speed.filter((row: number[]) => Math.abs(row[0] - DAYS.jupiter) < 2);
  expect(near.length).toBeGreaterThan(40);
});

test("the Pluto flyby lands on the published record", () => {
  // The mission: "the spacecraft came about 7,750 miles (12,500 kilometers)
  // from Pluto and about 17,900 miles (28,800 kilometers) from its largest
  // moon, Charon" (https://pluto.jhuapl.edu/Mission/The-Path-to-Pluto-and-Beyond.php).
  // Its first paper: "a distance of 13,691 km from Pluto's center"
  // (https://arxiv.org/abs/1510.07704), which is 12,503 km above a 1,188.3 km
  // Pluto. Horizons, queried directly on 30 Nov 2026: 13,682.0 km from the
  // centre at 11:48 and 13,682.9 at 11:49, 29,433.5 km from Charon at 12:02.
  const PUBLISHED = { plutoCentreKm: 13691, plutoAboveKm: 12500, charonKm: 28800 };
  const above = encounter.pluto.closestKm - PLUTO.radiusKm;
  expect(Math.abs(encounter.pluto.closestKm - PUBLISHED.plutoCentreKm)).toBeLessThan(50);
  expect(Math.abs(above - PUBLISHED.plutoAboveKm)).toBeLessThan(50);
  expect(Math.abs(encounter.charon.closestKm - PLUTO.charon.radiusKm - PUBLISHED.charonKm)).toBeLessThan(50);
  // The time. NASA's mission page says "at 11:49 UT"; the path JPL rebuilt
  // after the flyby passes closest at 11:48:28. The page uses the rebuilt
  // path's time and says, in its science note, that NASA's page differs.
  expect(iso(DAYS.pluto).slice(11, 19)).toBe("11:48:28");
  expect(Math.abs(DAYS.pluto - dayOf("2015-07-14T11:49:00Z")) * 1440).toBeLessThan(1);
  expect(page).toContain("NASA's mission page gives the closest pass as 11:49 UTC. JPL's path, rebuilt after the flyby, puts it at 11:48:28, and this page uses that.");
  expect(readme).toContain("The page uses 11:48 and says in its science note that NASA's page says 11:49.");
  expect(iso(DAYS.charon).slice(11, 16)).toBe("12:02");
  expect(Math.round((DAYS.charon - DAYS.pluto) * 1440)).toBe(14);
  // NASA: the signal that it had survived came "about 13 hours later", "just
  // before 9 p.m. EDT", and it was "not communicating with Earth until it
  // was beyond the Pluto system".
  // https://www.nasa.gov/news-release/nasas-new-horizons-phones-home-safe-after-pluto-flyby/
  expect(Math.round((Date.parse("2015-07-15T00:52:00Z") - flight.msOf(DAYS.pluto)) / 3600000)).toBe(13);
  expect(page).toContain("it sent nothing home until it was out the other side. Nobody knew whether it had survived until its signal reached Earth thirteen hours later.");
  // It did carry fuel, 77 kg of it, only nowhere near enough to stop.
  expect(page).toContain("It carried far too little fuel to slow down");
  expect(page).not.toContain("It carried no fuel");
  expect(page).toContain("At 11:48 UTC it passed <strong>12,500 km</strong> above Pluto, and fourteen minutes later 28,800 km above Charon.");
  expect(page).toContain('<time datetime="2015-07-14">14 July 2015</time>The first visit to Pluto and its moons, 12,500 km above the surface.');
  // "flew straight through at 13.8 kilometres a second, and crossed the
  // whole family of moons in under three hours"
  // Horizons, queried directly: 13.7785 km/s relative to Pluto at 11:48.
  expect(Math.abs(encounter.speed - 13.78)).toBeLessThan(0.02);
  expect(Math.round(encounter.speed * 10) / 10).toBe(13.8);
  const widest = Math.max(...encounter.hydra.rows.map((row: number[]) => norm(row.slice(1))));
  const hours = (2 * widest) / encounter.speed / 3600;
  expect(hours).toBeGreaterThan(2);
  expect(hours).toBeLessThan(3);
  expect(page).toContain("flew straight through at 13.8 kilometres a second, and crossed the whole family of moons in under three hours");
  // Nine and a half years, 3,463 days, and a signal home took 4 h 25 min.
  expect(Math.round(DAYS.pluto - DAYS.launch)).toBe(3463);
  expect(Math.round(((DAYS.pluto - DAYS.launch) / 365.25) * 2) / 2).toBe(9.5);
  expect(page).toContain('<span class="stat-label">Days in flight</span><span class="stat-value">3,463</span>');
  // Horizons, queried directly: 4,772,372,602 km from Earth's centre at
  // 11:48 UTC, which light crosses in 15,919 s: 4 h 25 min 19 s.
  expect(Math.abs(flight.earthRange(DAYS.pluto) - 4772372602) / 4772372602).toBeLessThan(2e-5);
  expect(Math.floor(4772372602 / LIGHT_KM_PER_SEC / 60)).toBe(4 * 60 + 25);
  expect(formatLightTime(flight.earthRange(DAYS.pluto) / LIGHT_KM_PER_SEC).slice(0, 10)).toBe("4 h 25 min");
  expect(page).toContain('<span class="stat-label">Signal time to Earth</span><span class="stat-value">4 h 25 min</span>');
  // NASA gives the same light-time for the day it was woken, 6 December 2014.
  expect(formatLightTime(flight.earthRange(DAYS.wake) / LIGHT_KM_PER_SEC).slice(0, 10)).toBe("4 h 25 min");
  // The guide's sums: almost 5 billion km, about 32 times the Sun's distance.
  expect(flight.earthRange(DAYS.pluto) / 1e9).toBeGreaterThan(4.7);
  expect(flight.earthRange(DAYS.pluto) / 1e9).toBeLessThan(5);
  expect(Math.round(flight.earthRange(DAYS.pluto) / AU_KM)).toBe(32);
  expect(page).toContain("Pluto was almost 5 billion kilometres from Earth when New Horizons arrived: about 32 times as far away as the Sun.");
  expect(page).toContain("How many times farther away was it? (About 32 times.)");
  // The sum the teacher's note sets must give the answer it prints: sunlight
  // takes 499 s, 8 min 19 s, to reach Earth, and 4 h 25 min over that is 32.
  expect(Math.round(AU_KM / LIGHT_KM_PER_SEC)).toBe(499);
  expect(Math.round((4 * 60 + 25) / (8 + 20 / 60))).toBe(32);
  expect(page).toContain("light takes about 8 minutes 20 seconds from the Sun to Earth");
  // The heart: "approximately 1,000 miles (1,600 kilometers) across"
  // (https://science.nasa.gov/photojournal/plutos-big-heart-in-color). The
  // mountains: NASA gives "2 to 3 kilometers"
  // (https://science.nasa.gov/dwarf-planets/pluto/facts/), "as high as 11,000
  // feet (3,500 meters)" (https://www.nasa.gov/image-article/icy-mountains-of-pluto/)
  // and "3-6 kilometers" (https://www.nasa.gov/history/15-years-ago-new-horizons-launched-to-pluto-and-beyond/),
  // so the page says only "a few".
  expect(page).toContain("a bright <strong>heart</strong> wider than a thousand kilometres");
  // NASA: "a vast heart-shaped nitrogen glacier ... about 600 miles wide
  // (1,000 kilometers)" (https://science.nasa.gov/mission/new-horizons/);
  // "covered with churning ice 'cells'"
  // (https://www.nasa.gov/solar-system/plutos-heart-like-a-cosmic-lava-lamp/).
  expect(page).toContain("Inside that heart lies a plain of frozen nitrogen about a thousand kilometres wide, whose ice slowly churns.");
  expect(page).not.toContain("Half of that heart");
  // NASA: "During hibernation, most major systems of New Horizons were
  // deactivated and revived only about two months every year"; the mission:
  // "a specially coded, low-energy beacon signal".
  expect(page).toContain("most of it switched off, sending home only a coded beacon to say whether all was well. It was woken for about two months each year.");
  expect(page).not.toContain("To save wear on its parts");
  expect(page).toContain("The mountains on its shore are blocks of water ice a few kilometres tall.");
  expect(page).not.toContain("two to three kilometres");
  // Pluto was found in 1930 and first seen close in 2015.
  expect(2015 - 1930).toBe(85);
  expect(page).toContain("For 85 years Pluto was a faint dot in telescopes.");
  // Sunlight there is about a thousand times weaker than on Earth.
  expect(encounter.sunAu ** 2).toBeGreaterThan(1000);
  expect(encounter.sunAu ** 2).toBeLessThan(1100);
  expect(1 / 900).toBeGreaterThan(1 / encounter.sunAu ** 2);
  // The path is finest where it passes closest, and its lowest point is the
  // closest approach.
  const nearest = encounter.path.findIndex((row: number[]) => row[0] >= DAYS.pluto);
  expect(Math.round((encounter.path[nearest][0] - encounter.path[nearest - 1][0]) * 1440)).toBe(5);
  const gaps = encounter.path.map((row: number[]) => norm(sub(row.slice(1), sampleRows(encounter.pluto.rows, row[0]).slice(1))));
  expect(Math.min(...gaps) / encounter.pluto.closestKm).toBeLessThan(1.02);
});

test("Pluto and Charon circle a point between them, and every moon is on its real orbit", () => {
  // "Charon is half as wide as Pluto"
  expect(PLUTO.radiusKm).toBe(encounter.plutoKm);
  expect(PLUTO.charon.radiusKm).toBe(encounter.charonKm);
  expect(Math.round((PLUTO.charon.radiusKm / PLUTO.radiusKm) * 10) / 10).toBe(0.5);
  // "a balance point in the empty space between them": the barycentre is
  // outside Pluto, and the two are always on opposite sides of it.
  for (const row of encounter.pluto.rows) {
    const offset = norm(row.slice(1));
    expect(offset).toBeGreaterThan(PLUTO.radiusKm * 1.5);
    expect(offset).toBeLessThan(PLUTO.radiusKm * 2);
  }
  for (const day of [DAYS.pluto - 1, DAYS.pluto, DAYS.pluto + 0.1]) {
    const pluto = sampleRows(encounter.pluto.rows, day).slice(1), charon = sampleRows(encounter.charon.rows, day).slice(1);
    const cos = (pluto[0] * charon[0] + pluto[1] * charon[1] + pluto[2] * charon[2]) / (norm(pluto) * norm(charon));
    expect(cos).toBeLessThan(-0.999);
  }
  expect(page).toContain("Its moon <strong>Charon</strong> is half as wide as Pluto. The two circle a balance point in the empty space between them, each always showing the other the same face.");
  expect(readme).toContain("lies 2,132 km from Pluto's centre");
  expect(Math.round(norm(encounter.pluto.rows[0].slice(1)))).toBe(2132);
  // Their orbits lie square to the pole the globes are tilted to.
  const pole = equatorialToEcliptic(PLUTO.pole[0], PLUTO.pole[1]);
  for (const name of ["charon", ...SMALL]) {
    for (const row of encounter[name].rows.filter((_: number[], i: number) => i % 9 === 0)) {
      const p = row.slice(1);
      expect(Math.abs(p[0] * pole[0] + p[1] * pole[1] + p[2] * pole[2]) / norm(p), name).toBeLessThan(0.02);
    }
  }
  // Horizons' records: Pluto "Vol. mean radius (km) = 1188.3+-1.6",
  // "Sidereal rot. period = 153.29335198 h"; Charon "Radius (km, IAU2015) =
  // 606 +- 0.5". NAIF pck00011.tpc: pole RA 132.993, Dec -6.163 for both.
  expect(PLUTO.radiusKm).toBe(1188.3);
  expect(PLUTO.charon.radiusKm).toBe(606);
  expect(Math.abs(PLUTO.periodDays - 153.29335198 / 24)).toBeLessThan(1e-4);
  expect(PLUTO.pole).toEqual([132.993, -6.163]);
  // Pluto lies on its side and then some: its north pole points below the
  // plane of the planets.
  expect(Math.acos(pole[2]) * 180 / Math.PI).toBeGreaterThan(100);
  expect(PLUTO.periodDays).toBe(6.3872);
  // Each body's rows cover all three chapters and close its orbit.
  const radii: number[] = [];
  for (const name of ["pluto", "charon", ...SMALL]) {
    const rows: number[][] = encounter[name].rows;
    expect(rows[0][0], name).toBeLessThanOrEqual(chapterDay.pluto(0));
    expect(rows.at(-1)![0], name).toBeGreaterThanOrEqual(chapterDay.shadow(1));
    const mean = rows.reduce((sum, row) => sum + norm(row.slice(1)), 0) / rows.length;
    const sweep = rows.map((row) => norm(sub(row.slice(1), rows[0].slice(1))));
    expect(Math.max(...sweep) / mean, name).toBeGreaterThan(1.9);
    expect(Math.min(...sweep.slice(Math.floor(sweep.length / 2))) / mean, `${name} comes back`).toBeLessThan(0.12);
    expect(rows.length, name).toBeGreaterThanOrEqual(60);
    if (name !== "pluto") radii.push(mean);
  }
  // Charon, then Styx, Nix, Kerberos and Hydra, nearest first.
  expect(SMALL).toEqual(["styx", "nix", "kerberos", "hydra"]);
  expect(radii).toEqual([...radii].sort((a, b) => a - b));
  // The path covers all three chapters too.
  expect(encounter.path[0][0]).toBeLessThanOrEqual(chapterDay.pluto(0));
  expect(encounter.path.at(-1)[0]).toBeGreaterThanOrEqual(chapterDay.shadow(1));
});

test("the shadows are where the Sun, the bodies and the path put them", () => {
  const toSun: number[] = encounter.toSun, away = toSun.map((v) => -v);
  // The Sun's direction is Pluto's own, from its heliocentric path.
  const pluto = flight.plutoAt(DAYS.pluto).slice(1);
  expect(norm(sub(pluto.map((v) => -v / norm(pluto)), toSun))).toBeLessThan(0.001);
  expect(Math.abs(norm(pluto) - encounter.sunAu)).toBeLessThan(0.01);
  // How far the spacecraft is outside a body's shadow, in km: negative inside.
  const outside = (body: string, radiusKm: number, day: number) => {
    const rel = sub(sampleRows(encounter.path, day).slice(1), sampleRows(encounter[body].rows, day).slice(1));
    const along = rel[0] * away[0] + rel[1] * away[1] + rel[2] * away[2];
    return along > 0 ? Math.sqrt(norm(rel) ** 2 - along ** 2) - radiusKm : Infinity;
  };
  for (const [body, radiusKm] of [["pluto", PLUTO.radiusKm], ["charon", PLUTO.charon.radiusKm]] as const) {
    const [enter, leave] = encounter.shadows[body];
    expect(encounter.shadows[body]).toHaveLength(2);
    expect(outside(body, radiusKm, (enter + leave) / 2), body).toBeLessThan(-radiusKm * 0.15);
    expect(outside(body, radiusKm, enter - 0.002), body).toBeGreaterThan(0);
    expect(outside(body, radiusKm, leave + 0.002), body).toBeGreaterThan(0);
    expect(flight.inShadow((enter + leave) / 2)).toBe(body);
    expect(flight.inShadow(enter - 0.001)).toBe(null);
    // The chapter plays through each shadow, with time to spare either side.
    expect(chapterDay.shadow(0)).toBeLessThan(enter - 0.005);
    expect(chapterDay.shadow(1)).toBeGreaterThan(leave + 0.005);
  }
  // The shadow times have no published counterpart, so they are found again
  // here from the path, the bodies and the Sun's direction in this file,
  // second by second, and must match what the file records to ten seconds.
  for (const [body, radiusKm] of [["pluto", PLUTO.radiusKm], ["charon", PLUTO.charon.radiusKm]] as const) {
    const edges: number[] = [];
    const second = 1 / 86400;
    for (let day = DAYS.pluto; day < DAYS.pluto + 0.12; day += second) {
      if ((outside(body, radiusKm, day) < 0) !== (outside(body, radiusKm, day + second) < 0)) edges.push(day);
    }
    expect(edges, body).toHaveLength(2);
    edges.forEach((edge, i) => expect(Math.abs(edge - encounter.shadows[body][i]) * 86400, body).toBeLessThan(10));
  }
  expect(iso(encounter.shadows.pluto[0]).slice(11, 16)).toBe("12:44");
  expect(iso(encounter.shadows.pluto[1]).slice(11, 16)).toBe("12:55");
  expect(iso(encounter.shadows.charon[0]).slice(11, 16)).toBe("14:14");
  expect(iso(encounter.shadows.charon[1]).slice(11, 16)).toBe("14:17");
  const [inPluto, outPluto] = encounter.shadows.pluto, [inCharon] = encounter.shadows.charon;
  // "An hour after the pass ... For eleven minutes the Sun was hidden"
  expect(Math.round(((inPluto + outPluto) / 2 - DAYS.pluto) * 24)).toBe(1);
  expect(Math.round((outPluto - inPluto) * 1440)).toBe(11);
  expect(page).toContain("An hour after the pass, New Horizons flew through <strong>Pluto's shadow</strong>. For eleven minutes the Sun was hidden");
  // "An hour and a half later it crossed Charon's shadow.", middle to middle.
  const [, outCharon] = encounter.shadows.charon;
  expect(Math.round(((inCharon + outCharon) / 2 - (inPluto + outPluto) / 2) * 48) / 2).toBe(1.5);
  expect(page).toContain("An hour and a half later it crossed Charon's shadow.");
  // Charon: the mission set an upper limit, it did not prove there is no air.
  // "Alice set tight upper limits ... on that of any atmosphere around
  // Pluto's largest moon, Charon" (https://pluto.jhuapl.edu/Mission/Spacecraft.php);
  // "consistent with no atmosphere or an atmosphere far lower in column
  // abundances than Pluto's" (https://arxiv.org/abs/1510.07704).
  expect(page).toContain("New Horizons found no sign of air on Charon. If Charon has any, it is too thin for the instruments to have noticed.");
  expect(page).not.toContain("no air on Charon at all");
  // Each shadow has half the chapter to itself.
  expect(chapterDay.shadow(0.49)).toBeGreaterThan(outPluto);
  expect(chapterDay.shadow(0.51)).toBeLessThan(inCharon);
  // What is drawn and not measured is said to be.
  expect(page).toContain("Pluto's haze is drawn brighter than it is. A shadow in space cannot be seen from outside, so the shadows of Pluto and Charon are drawn as faint tubes.");
  // NASA: the downlink "was officially completed at 21:48 UT on Oct. 25,
  // 2016", at "1-2 kilobits per second". https://science.nasa.gov/mission/new-horizons/
  expect(iso(DAYS.home).slice(0, 16)).toBe("2016-10-25T21:48");
  expect(Math.round((DAYS.home - DAYS.pluto) / 30.44)).toBe(15);
  expect(page).toContain("Sending everything home took fifteen months, at one or two kilobits a second. The last of it arrived on 25 October 2016.");
});

test("Pluto and Arrokoth are on their real orbits, and Arrokoth is drawn honestly", () => {
  for (const [name, turns] of [["pluto", 247.94], ["arrokoth", 297.6]] as const) {
    const { path, orbit } = data[name];
    expect(path[0][0], name).toBeLessThanOrEqual(1);
    expect(path.at(-1)[0], name).toBeGreaterThan(dayOf("2049-01-01T00:00Z"));
    expect(orbit, name).toHaveLength(180);
    // One whole turn: the last point is a step short of the first.
    const step = norm(sub(orbit[1], orbit[0]));
    expect(norm(sub(orbit.at(-1), orbit[0])) / step, name).toBeLessThan(2.5);
    // The path through the mission lies on that orbit.
    const mid = sampleRows(path, DAYS.pluto).slice(1);
    expect(Math.min(...orbit.map((p: number[]) => norm(sub(p, mid)))), name).toBeLessThan(step);
    expect(turns).toBeGreaterThan(200);
  }
  // The spacecraft was at Pluto when the page says it was.
  expect(norm(sub(flight.at(DAYS.pluto).slice(1, 4), flight.plutoAt(DAYS.pluto).slice(1))) * AU_KM).toBeLessThan(60000);
  // Arrokoth. Horizons' record for the mission's flyby solution, 2486958:
  // "the reconstructed 3537.7 km flyby of Arrokoth (2014 MU69) on 2019-Jan-1
  // @ 05:34:31 TDB (05:33:22 UTC)".
  // https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=2486958&MAKE_EPHEM=NO
  // The spacecraft relative to centre @2486958, queried directly on 30 Nov
  // 2026: 3,537.1 km at 05:33:20 and 05:33:25 UTC, passing at 14.435 km/s.
  // The mission: "At 12:33 a.m. (EST) on January 1, 2019, New Horizons flew
  // just 2,200 miles (3,500) kilometers from the object"
  // (https://pluto.jhuapl.edu/Arrokoth/Arrokoth.php).
  const meet = data.arrokoth.meet;
  expect(DAYS.arrokoth).toBe(meet.day);
  expect(Math.abs(flight.msOf(meet.day) - Date.parse("2019-01-01T05:33:22Z"))).toBeLessThan(2000);
  expect(Math.abs(meet.closestKm - 3537.7)).toBeLessThan(2);
  expect(Math.abs(meet.flybySpeed - 14.435)).toBeLessThan(0.01);
  expect(Math.round(meet.closestKm / 100) * 100).toBe(3500);
  expect(page).toContain("At 05:33 UTC on New Year's Day 2019 New Horizons flew about 3,500 kilometres from <strong>Arrokoth</strong>, 43 times as far from the Sun as Earth is");
  expect(page).toContain("The pass by Arrokoth, 05:33 UTC and 3,537 km, is from the mission's own flyby solution, which JPL publishes.");
  // JPL's other orbit for it, fitted to telescope sightings, draws its path
  // round the Sun: the same place at that scale, and tens of thousands of km
  // out at the scale of the flyby.
  expect(norm(sub(flight.at(DAYS.arrokoth).slice(1, 4), flight.arrokothAt(DAYS.arrokoth).slice(1))) * AU_KM).toBeLessThan(100000);
  expect(meet.telescopeOrbitGapKm).toBeGreaterThan(meet.closestKm);
  expect(readme).toContain("At the moment of the flyby it is " + meet.telescopeOrbitGapKm.toLocaleString("en-US") + " km from the spacecraft");
  // No one may say again that JPL has no orbit good enough for the flyby.
  for (const text of [page, readme, script, read("missions/new-horizons-mission.js"), readFileSync(new URL("./tools/build-new-horizons-trajectory.ts", import.meta.url), "utf8")]) {
    expect(text).not.toMatch(/not (yet known well|good) enough/);
  }
  // The chapter is a portrait: no path is drawn, and the page says so.
  expect(script).not.toMatch(/arrokoth[^\n]*kit\.trail/i);
  expect(page).toContain("At Arrokoth the page shows only the model: no flight path is drawn there, the model is not turned or lit as Arrokoth really was, and its red-brown colour is our own tint.");
  expect(readme).toContain("A real close-up path past Arrokoth could therefore be drawn from Horizons.");
  // Horizons, queried directly: 6,474,365,811 km from the Sun at 05:33 UTC,
  // 43.28 AU.
  expect(Math.abs(meet.sunAu - 6474365811 / AU_KM)).toBeLessThan(0.001);
  expect(Math.round(meet.sunAu)).toBe(43);
  expect(Math.abs(sunAu(DAYS.arrokoth) - meet.sunAu)).toBeLessThan(0.01);
  // NASA calls it "the most distant object ever explored up close"
  // (https://science.nasa.gov/mission/new-horizons/): explored by a
  // spacecraft, up close, which is what the page must say each time.
  expect(page).toContain("It went on to Arrokoth, the farthest world any spacecraft has seen up close.");
  expect(page).toContain("<h2>The farthest world ever seen up close</h2>");
  expect(page).toContain("No spacecraft has explored anything farther away up close.");
  expect(page).toContain("Flies past Arrokoth, the farthest world any spacecraft has seen up close.");
  expect(page).not.toMatch(/farthest world (anyone has explored|ever visited)/);
  // "It lay a billion and a half kilometres farther on": along the path.
  let km = 0;
  for (let day = DAYS.pluto; day < DAYS.arrokoth; day += 1) km += flight.at(day)[4] * 86400;
  expect(Math.round(km / 1e8) / 10).toBe(1.6);
  expect(km / 1e9).toBeGreaterThan(1.5);
  expect(page).toContain("It lay a billion and a half kilometres farther on.");
  // The mission: "At 22 miles (35 kilometers) long, the binary consists of a
  // large, flat lobe connected to a smaller, rounder lobe"; the lobes "once
  // orbited each other ... until something brought them together in a
  // 'gentle' merger"; the name "means 'sky' in the Powhatan/Algonquin
  // language"; found with Hubble on 26 June 2014, a year before Pluto.
  // https://pluto.jhuapl.edu/Arrokoth/Arrokoth.php
  expect(page).toContain("two lumps that once circled each other, drifted together and gently stuck");
  expect(page).toContain('The name means "sky" in the Powhatan language. This is NASA\'s 3D model of it; the red-brown colour is our own tint.');
  expect(page).not.toContain("built from New Horizons' own pictures");
  expect(Math.round((DAYS.pluto - dayOf("2014-06-26T00:00Z")) / 365.25)).toBe(1);
  expect(page).toContain("A year before New Horizons reached Pluto, its team used the Hubble Space Telescope to search the sky ahead");
  // The model is scaled to the mission's 35 km, tinted, and not turned.
  expect(script).toContain("const LENGTH_KM = 35;");
  expect(page).toContain("It is 35 kilometres long and shaped like a flattened snowman");
  expect(readme).toContain("the page tints it red-brown");
  expect(readme).toContain("its spin and the direction of the Sun are not drawn");
  // The Kuiper Belt's dots are made up, from a fixed seed, and the page says so.
  expect(script).toContain("let seed = 20150714;");
  expect(script).not.toContain("Math.random");
  expect(page).toContain("The Kuiper Belt is a sprinkle of dots to show where it lies; they are not real objects.");
});

test("the live figures are worked out from the trajectory and agree with Horizons", () => {
  for (const check of data.checks) {
    const now = flight.live(Date.parse(check.utc));
    expect(Math.abs(now.earthKm - check.earthKm) / check.earthKm, check.utc).toBeLessThan(2e-5);
    expect(Math.abs(now.sunKm - check.sunKm) / check.sunKm, check.utc).toBeLessThan(2e-5);
    expect(Math.abs(now.kmPerSec - check.speed), check.utc).toBeLessThan(0.01);
    expect(now.lightSeconds).toBeCloseTo(now.earthKm / LIGHT_KM_PER_SEC, 6);
  }
  for (const check of data.planetChecks) {
    const model = planetPosition(check.name, Date.parse(check.utc));
    expect(norm(sub(model, check.au)) / norm(check.au), `${check.name} ${check.utc}`).toBeLessThan(0.004);
  }
  // What the page shows before its script runs is the figure for 00:00 UTC
  // on 1 December 2026, held here to Horizons queried directly for that
  // moment on 30 Nov 2026: 10,014,980,152 km from Earth's centre,
  // 9,901,782,609 km from the Sun, 13.5732 km/s relative to the Sun, and
  // 5,055,513,558 km from Pluto. It is past the tracking data, so predicted.
  const HORIZONS = { earthKm: 10014980152, sunKm: 9901782609, kmPerSec: 13.5732, plutoKm: 5055513558 };
  const reviewed = flight.live(Date.parse("2026-12-01T00:00Z"));
  expect(reviewed.predicted).toBe(true);
  const shown = (id: string) => page.match(new RegExp(`id="${id}">([^<]+)<`))![1];
  const tenThousands = (value: number) => (Math.round(value / 10000) * 10000).toLocaleString("en-US");
  for (const id of ["hero-earth-km", "now-earth-km"]) {
    expect(shown(id)).toBe(tenThousands(HORIZONS.earthKm));
    expect(shown(id)).toBe(tenThousands(reviewed.earthKm));
  }
  for (const id of ["hero-light", "now-light"]) {
    expect(shown(id)).toBe(formatLightTime(HORIZONS.earthKm / LIGHT_KM_PER_SEC));
    expect(shown(id)).toBe(formatLightTime(reviewed.lightSeconds));
  }
  expect(shown("now-sun-au")).toBe((HORIZONS.sunKm / AU_KM).toFixed(1));
  expect(shown("now-sun-au")).toBe((reviewed.sunKm / AU_KM).toFixed(1));
  expect(shown("now-speed")).toBe(HORIZONS.kmPerSec.toFixed(1));
  expect(shown("now-speed")).toBe(reviewed.kmPerSec.toFixed(1));
  expect(shown("now-pluto-km")).toBe((HORIZONS.plutoKm / 1e9).toFixed(1));
  expect(shown("now-pluto-km")).toBe((reviewed.plutoKm / 1e9).toFixed(1));
  // The live range is shown to the nearest 10,000 km, and it is within half
  // of that of Horizons at every checked date for the next three years.
  for (const check of data.checks.filter((c: { utc: string }) => c.utc < "2030")) {
    expect(Math.abs(flight.live(Date.parse(check.utc)).earthKm - check.earthKm), check.utc).toBeLessThan(5000);
  }
  expect(data.checks[0]).toEqual({ utc: "2026-12-01T00:00Z", earthKm: HORIZONS.earthKm, sunKm: HORIZONS.sunKm, speed: 13.573 });
  // "gets more than 400 million kilometres farther from the Sun every year",
  // for as long as the data runs.
  for (const year of [2027, 2035, 2048]) {
    const gain = flight.live(Date.UTC(year + 1, 0, 1)).sunKm - flight.live(Date.UTC(year, 0, 1)).sunKm;
    expect(gain / 1e6, String(year)).toBeGreaterThan(400);
  }
  expect(page).toContain("gets more than 400 million kilometres farther from the Sun every year");
  // "more than 60 times as far from the Sun as Earth is", "more than nine hours"
  expect(reviewed.sunKm / AU_KM).toBeGreaterThan(60);
  expect(reviewed.lightSeconds / 3600).toBeGreaterThan(9);
  // The range from Earth shrinks for part of each year.
  let shrinks = 0;
  for (let day = dayOf("2027-01-01T00:00Z"); day < dayOf("2028-01-01T00:00Z"); day += 5) if (flight.earthRange(day + 5) < flight.earthRange(day)) shrinks++;
  expect(shrinks).toBeGreaterThan(10);
  expect(shrinks).toBeLessThan(40);
  expect(page).toContain("for a few months each year Earth's own orbit carries us toward New Horizons faster than it flies away");
  // Horizons, queried directly for 00:00 UTC on 1 December 2026: Voyager 1
  // (-31) 25,807,405,036 km from the Sun at 16.918 km/s; Voyager 2 (-32)
  // 21,634,193,439 km at 15.263 km/s; New Horizons 9,901,782,609 km at
  // 13.573 km/s. The mission: "one of only five spacecraft sent on
  // trajectories to escape the solar system. The others are Voyagers 1 and
  // 2, and Pioneers 10 and 11" (https://pluto.jhuapl.edu/News-Center/Fifty-Facts.php).
  for (const voyager of [{ sunKm: 25807405036, kmPerSec: 16.918 }, { sunKm: 21634193439, kmPerSec: 15.263 }]) {
    expect(voyager.sunKm).toBeGreaterThan(HORIZONS.sunKm);
    expect(voyager.kmPerSec).toBeGreaterThan(HORIZONS.kmPerSec);
  }
  // Leaving for good: it moves faster than the Sun's escape speed there.
  expect(HORIZONS.kmPerSec).toBeGreaterThan(Math.sqrt((2 * 1.32712440018e11) / HORIZONS.sunKm) * 2);
  const twin = JSON.parse(read("assets/missions/voyager-2/trajectory.json"));
  const twinDay = (Date.parse("2026-12-01T00:00Z") - Date.parse(twin.epoch)) / 86400000;
  for (const rows of [twin.deep, twin.twin]) {
    const voyager = sampleRows(rows, twinDay), later = sampleRows(rows, twinDay + 365.25);
    expect(norm(voyager.slice(1, 4)) * AU_KM).toBeGreaterThan(reviewed.sunKm);
    const perSecond = (norm(later.slice(1, 4)) - norm(voyager.slice(1, 4))) * AU_KM / (365.25 * 86400);
    expect(perSecond).toBeGreaterThan(reviewed.kmPerSec);
  }
  expect(page).toContain("New Horizons is one of only five spacecraft ever sent on paths that leave the solar system. The others are the two Voyagers and two Pioneers. By JPL's figures for December 2026, both Voyagers are farther out than New Horizons and moving faster.");
  expect(page).not.toContain("never");
  // The page rounds the live distance to what it is good for.
  expect(script).toContain("const roundKm = (value) => km(Math.round(value / 10000) * 10000);");
  // NASA, 7 July 2026: woken on 23 June "from a 321-day hibernation"; while
  // it sleeps, SWAP and PEPSSI "take heliospheric plasma measurements" and
  // the Student Dust Counter "detects space dust".
  // https://science.nasa.gov/missions/new-horizons/nasas-new-horizons-spacecraft-wakes-from-hibernation-in-good-health/
  // "the spacecraft continues gathering and storing data around the clock".
  expect(page).toContain("In June 2026 it woke from a sleep of 321 days, its longest yet, and NASA reported that its dust counter and its two particle detectors had gone on measuring all the while.");
  expect(PARTS.find((part) => part.key === "SWAP")!.text).toContain("In July 2026 NASA reported that it was still measuring the wind");
  // Every figure for "now" carries its date or the word predicted.
  expect(page).toContain("By JPL's prediction, New Horizons gets more than 400 million kilometres farther from the Sun every year.");
  expect(page).toContain("By JPL's prediction for December 2026 it is still flying outward, more than 60 times as far from the Sun as Earth is");
  expect(page).not.toContain("very few spacecraft have reached");
  // NASA, 29 September 2023: "until the spacecraft exits the Kuiper Belt,
  // which is expected in 2028 through 2029". The RTG's output "has decreased
  // by about 3.5 watts per year" (https://pluto.jhuapl.edu/Mission/Spacecraft.php).
  expect(page).toContain("In 2023 NASA said it would keep New Horizons working until it leaves the Kuiper Belt, expected in 2028 or 2029. Its nuclear battery makes about three and a half watts less every year. Already at Arrokoth, the mission says, the instruments had to take turns.");
});

test("every chapter in the markup has a rail link and a known set, and the dated ones a date", () => {
  const chapters = [...page.matchAll(/<section class="chapter[^"]*" id="([^"]+)" data-stage="([^"]+)">/g)];
  expect(chapters.map((m) => m[1])).toEqual([
    "hero", "craft", "launch", "tojupiter", "jupiter", "cruise", "pluto", "flyby", "shadow", "toarrokoth", "arrokoth", "today", "future",
  ]);
  for (const [, id, stage] of chapters) {
    expect(["craft", "earth", "system", "jupiter", "pluto", "arrokoth"], `${id} names an unknown set`).toContain(stage);
    expect(page, `no rail link for ${id}`).toContain(`<a href="#${id}">`);
  }
  // Each close view is its own set, so the cut into and out of it is hidden;
  // the three Pluto chapters share one, so the camera flies between them.
  const stage = (id: string) => chapters.find((m) => m[1] === id)![2];
  expect(["launch", "jupiter", "pluto", "flyby", "shadow", "arrokoth"].map(stage)).toEqual(["earth", "jupiter", "pluto", "pluto", "pluto", "arrokoth"]);
  for (const id of ["tojupiter", "cruise", "toarrokoth", "today"]) expect(stage(id)).toBe("system");
  const dated = chapters.filter((m) => m[2] !== "craft").map((m) => m[1]);
  expect(Object.keys(chapterDay)).toEqual(dated);
  // Each card is dated the day of what it shows.
  const kicker = (id: string) => page.slice(page.indexOf(`id="${id}"`)).match(/<div class="card-kicker">([^<]+)</)![1];
  expect(kicker("launch")).toBe(longDate(DAYS.launch));
  expect(kicker("jupiter")).toBe(`${longDate(DAYS.jupiter)} · Jupiter`);
  expect(kicker("flyby")).toBe(`${longDate(DAYS.pluto)} · Pluto`);
  expect(kicker("shadow")).toBe(`${longDate(DAYS.pluto)} · Behind Pluto`);
  expect(kicker("arrokoth")).toBe(`${longDate(DAYS.arrokoth)} · Arrokoth`);
  expect(kicker("pluto")).toBe("13 – 14 July 2015");
  expect(iso(chapterDay.pluto(0)).slice(0, 10)).toBe("2015-07-13");
  expect(iso(chapterDay.pluto(1)).slice(0, 10)).toBe("2015-07-14");
  // The timeline under the story lists the same dates.
  for (const day of [DAYS.launch, DAYS.jupiter, crossings.neptune, DAYS.pluto, DAYS.home, DAYS.arrokoth]) {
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
  expect(chapterDay.launch(0)).toBe(data.departure.path[0][0]);
  // Each leg stops short of its world, where the world's own set takes over.
  expect(chapterDay.tojupiter(0)).toBeGreaterThan(chapterDay.launch(1));
  expect(chapterDay.tojupiter(1)).toBeLessThan(chapterDay.jupiter(0));
  expect(chapterDay.cruise(0)).toBeGreaterThan(chapterDay.jupiter(1));
  expect(chapterDay.cruise(1)).toBeLessThan(chapterDay.pluto(0));
  // The three Pluto chapters run on from one another without a gap.
  expect(chapterDay.flyby(0)).toBe(chapterDay.pluto(1));
  expect(chapterDay.shadow(0)).toBe(chapterDay.flyby(1));
  expect(chapterDay.flyby(0)).toBeLessThan(DAYS.pluto);
  expect(chapterDay.flyby(1)).toBeGreaterThan(DAYS.charon);
  expect(chapterDay.toarrokoth(0)).toBeGreaterThan(chapterDay.shadow(1));
  expect(chapterDay.toarrokoth(1)).toBeLessThan(chapterDay.arrokoth(0));
  expect(chapterDay.arrokoth(0.5)).toBeCloseTo(DAYS.arrokoth, 9);
  expect(chapterDay.today(0)).toBeGreaterThan(chapterDay.arrokoth(1));
  expect(chapterDay.today(0)).toBeLessThanOrEqual(flight.lastDay);
});

test("the spacecraft model has every part the page names, and its stills", () => {
  const glb = readFileSync(root + ASSETS + "new-horizons.glb");
  expect(glb.toString("utf8", 0, 4)).toBe("glTF");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  const names = json.nodes.map((node: { name?: string }) => node.name);
  // Only parts the mission's labelled drawings confirm are offered:
  // https://pluto.jhuapl.edu/Mission/Spacecraft/images/Payload-FULL.jpg and
  // the drawing per instrument beside it. The model's DustCounter and
  // Thrusters nodes are not proved to be those things, so no button or
  // marker points at them.
  expect(PARTS.map((part) => part.key)).toEqual(["HighGainAntenna", "RTG", "LORRI", "Ralph", "Alice", "SWAP", "PEPSSI", "Bus"]);
  expect(readme).toContain("| `DustCounter` | Two panels side by side on the lower deck | 20 | no: not proved |");
  expect(readme).toContain("| `Thrusters` | The thruster pods at the body's corners | 940 | no: not proved |");
  // Where each marker sits, in metres: +Z the dish's boresight, +X the wall
  // the cameras look out of, -X the generator, and so +Y to the right when
  // facing the camera wall with the dish up. The drawing, seen that way:
  // SWAP on the left flank with PEPSSI on the deck above it, LORRI in the
  // camera wall left of centre, Ralph on the right flank with Alice above
  // it, the dish on top, the generator out of the back.
  const at = (key: string): number[] => json.nodes.find((node: { name?: string }) => node.name === `Hotspot_${key}`).translation;
  const body = json.nodes.find((node: { name?: string }) => node.name === "Bus");
  expect(body.translation.every((v: number) => Math.abs(v) < 0.2)).toBe(true);
  expect(at("RTG")[0]).toBeLessThan(-1.2);
  expect(Math.abs(at("RTG")[1])).toBeLessThan(0.4);
  for (const key of ["LORRI", "Ralph", "Alice", "SWAP", "PEPSSI"]) expect(at(key)[0], key).toBeGreaterThan(0.5);
  expect(at("LORRI")[0]).toBeGreaterThan(1);
  expect(at("LORRI")[1]).toBeLessThan(0);
  expect(at("LORRI")[1]).toBeGreaterThan(-0.9);
  expect(at("SWAP")[1]).toBeLessThan(-1.05);
  expect(at("PEPSSI")[1]).toBeLessThan(-0.6);
  expect(at("PEPSSI")[2]).toBeGreaterThan(at("SWAP")[2] + 0.2);
  expect(at("Ralph")[1]).toBeGreaterThan(1.05);
  expect(at("Alice")[1]).toBeGreaterThan(1.05);
  expect(at("Alice")[2]).toBeGreaterThan(at("Ralph")[2] + 0.2);
  expect(at("HighGainAntenna")[2]).toBeGreaterThan(0.5);
  expect(Math.max(...["LORRI", "Ralph", "Alice", "SWAP", "PEPSSI"].map((key) => at(key)[2]))).toBeLessThan(at("HighGainAntenna")[2]);
  expect(readme).toContain("How each offered part was proved (30 November 2026).");
  for (const part of PARTS) {
    expect(names, `model has no ${part.key}`).toContain(part.key);
    expect(names, `model has no label anchor for ${part.key}`).toContain(`Hotspot_${part.key}`);
    expect(readme).toContain("| `" + part.key + "` |");
    expect(part.text.length, part.key).toBeGreaterThan(80);
  }
  expect(names).toHaveLength(20);
  // Meshopt-packed like the planet models, small enough for a phone.
  expect(json.extensionsRequired).toContain("EXT_meshopt_compression");
  expect(glb.length).toBeLessThan(400 * 1024);
  // The page turns the foil's metalness up and gives it a sky to reflect, by
  // the material's name.
  expect(json.materials.map((material: { name: string }) => material.name)).toContain("foil_gold");
  expect(script).toContain("node.material.name !== 'foil_gold'");
  // Arrokoth is NASA's model. Charon's is kept beside it but not loaded:
  // see "the globes face the way they really did".
  const arrokothFile = readFileSync(root + ASSETS + "arrokoth.glb");
  expect(arrokothFile.toString("utf8", 20, 4000)).toContain("EXT_meshopt_compression");
  expect(arrokothFile.length).toBeLessThan(120 * 1024);
  expect(script).toContain("kit.loadModel(ASSETS + 'arrokoth.glb'");
  expect(script).not.toContain("charon.glb");
  // Source, credit and what was changed are on record.
  for (const [url, sha] of [
    ["https://science.nasa.gov/resource/new-horizons-3d-model/", "cf152d8cea17c4a83711041cb0d29ca1d980bfafa084ada2656569ea92cdd73f"],
    ["https://science.nasa.gov/resource/charon-3d-model/", "3677525ff10e15f3d9cd0f0152801ed27ac3c277f8aad15056fe01cba20b2dbe"],
    ["https://science.nasa.gov/resource/arrokoth-3d-model/", "80486a1be95bcecc8deabb9767837bf00969a36c6f10175c91a905d7bfe85ac0"],
  ]) {
    expect(readme).toContain(url);
    expect(readme).toContain(sha);
  }
  expect(readme).toContain("NASA Visualization Technology Applications and Development (VTAD)");
  expect(readme).toContain("tools/build-new-horizons-model.py");
  expect(readme).toContain("Scaled up by 1.1124");
  const tool = readFileSync(new URL("./tools/build-new-horizons-model.py", import.meta.url), "utf8");
  expect(tool).toContain("DISH_DIAMETER = 2.1");
  for (const part of PARTS) expect(tool).toContain(`'${part.key}'`);
  // What the cards say about the hardware is the mission's own account,
  // https://pluto.jhuapl.edu/Mission/Spacecraft.php: "the agile, piano-sized
  // probe weighed 478 kilograms (1,054 pounds) at launch", "the instruments
  // collectively drawing less than 28 watts", a "2.1-meter (83-inch) wide
  // high-gain antenna", "16 small hydrazine-propellant thrusters", an RTG
  // that "supplied approximately 245 watts", PEPSSI "Mass: 1.5 kilograms",
  // and the dust counter "the first science instrument on a NASA planetary
  // mission to be designed, built and 'flown' by students".
  const text = (key: string) => PARTS.find((part) => part.key === key)!.text;
  expect(page).toContain("weighed 478 kilograms at launch. Its seven science instruments together draw less than 28 watts");
  expect(text("HighGainAntenna")).toContain("2.1 metres across");
  expect(text("Bus")).toContain("sixteen small thrusters around the body turn it, spin it and nudge its course");
  expect(text("RTG")).toContain("about 245 watts at launch, and about three and a half watts less every year");
  expect(text("Bus")).toContain("478 kilograms at launch with its fuel");
  // "Designed and built by students at the University of Colorado at Boulder".
  expect(page).toContain("One of the seven, a dust counter, was designed and built by university students in Colorado.");
  // "needs less power than a pair of 100-watt light bulbs"; "no deployable
  // mechanisms or scanning platforms"; "backup devices for all major
  // electronics"; "Operators aim the antennas by turning the spacecraft".
  expect(page).toContain("the mission says the whole spacecraft needs less power than a pair of 100-watt light bulbs");
  expect(page).toContain("New Horizons has almost nothing that unfolds or swivels: to point a camera or its dish, the whole spacecraft turns. It carries a spare of every important piece of electronics.");
  expect(page).not.toContain("old light bulb");
  // "About the size of a baby grand piano" (https://pluto.jhuapl.edu/News-Center/Fifty-Facts.php);
  // NASA's caption: "a grand piano-sized spacecraft"
  // (https://science.nasa.gov/resource/new-horizons-radioisotope-thermoelectric-generator-2).
  expect(page).toContain("New Horizons is about the size of a grand piano");
  // Sunlight: NASA says 1/900 of Earth's at Pluto; at the flyby's distance
  // it is 1/1,083. "About a thousand" is as far as either goes.
  expect(text("RTG")).toContain("Sunlight where New Horizons met Pluto is about a thousand times weaker than at Earth.");
  expect(text("RTG")).not.toContain("solar panels");
  // PEPSSI is 1.5 kg, but the radio experiment is lighter still, so it is
  // not called the lightest.
  expect(text("PEPSSI")).toContain("It weighs just 1.5 kilograms.");
  expect(text("PEPSSI")).not.toContain("lightest");
  // NASA: the sharpest pictures have "resolutions of about 250-280 feet
  // (77-85 meters) per pixel", taken by LORRI.
  // https://science.nasa.gov/photojournal/new-horizons-very-best-view-of-pluto-mosiac
  // The mission's own page says "about 50 meters across", so the figure is
  // given as NASA's.
  expect(text("LORRI")).toContain("NASA says that in its sharpest pictures of Pluto each dot covers about 80 metres of ground.");
  expect(text("LORRI")).not.toContain("door");
  expect(text("LORRI")).not.toContain("70 metres");
  // The infrared maps of nitrogen, methane and carbon monoxide ice are of
  // Pluto; Charon's ground is not made of them.
  expect(text("Ralph")).toContain("mapped the ices on Pluto’s ground: frozen nitrogen, methane, carbon monoxide and water");
  // Stills, within the same budgets as the other missions'.
  const cover = readFileSync(root + ASSETS + "og-cover.png");
  expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(cover.length).toBeGreaterThan(10000);
  expect(cover.length).toBeLessThan(500 * 1024);
  for (const [still, limit] of [["poster.webp", 180], ["poster-800.webp", 60]] as const) {
    expect(statSync(root + ASSETS + still).size).toBeGreaterThan(10000);
    expect(statSync(root + ASSETS + still).size).toBeLessThan(limit * 1024);
  }
  expect(page).toContain("--mission-poster: url('/assets/missions/new-horizons/poster.webp')");
  expect(page).toContain("--mission-poster: url('/assets/missions/new-horizons/poster-800.webp')");
  expect(page).toContain('<meta property="og:image" content="https://tinyastronomer.com/assets/missions/new-horizons/og-cover.png">');
});

test("the page is silent, names no one, and says where its facts come from", () => {
  // No recording of New Horizons' own could be found, so there is no sound.
  expect(page).not.toMatch(/sound-toggle|sound-start|clip-box|<audio|autoplay/i);
  expect(script).not.toContain("mission-audio");
  expect(readme).toContain("## Sound There is none.");
  // Credit goes to organisations, not to people.
  for (const text of [page, ...PARTS.map((part) => part.text)]) expect(text).not.toMatch(/Stern|Tombaugh|Burney|Weaver|Olkin|Buie|Principal Investigator/);
  for (const source of [
    "https://ssd.jpl.nasa.gov/horizons/", "https://ssd.jpl.nasa.gov/planets/approx_pos.html", "https://science.nasa.gov/mission/new-horizons/",
    "https://pluto.jhuapl.edu/Mission/Spacecraft.php", "https://pluto.jhuapl.edu/Mission/The-Path-to-Pluto-and-Beyond.php", "https://pluto.jhuapl.edu/Arrokoth/Arrokoth.php",
    "https://science.nasa.gov/dwarf-planets/pluto/facts/", "https://science.nasa.gov/dwarf-planets/pluto/moons/charon/",
    "https://www.nasa.gov/solar-system/new-horizons-finds-blue-skies-and-water-ice-on-pluto/", "https://science.nasa.gov/solar-system/kuiper-belt/facts/",
    "https://www.nasa.gov/missions/new-horizons/nasas-new-horizons-to-continue-exploring-outer-solar-system/",
    "https://www.nasa.gov/history/15-years-ago-new-horizons-launched-to-pluto-and-beyond/", "https://pluto.jhuapl.edu/News-Center/Fifty-Facts.php",
    "https://www.nasa.gov/news-release/nasas-new-horizons-phones-home-safe-after-pluto-flyby/",
    "https://science.nasa.gov/photojournal/new-horizons-very-best-view-of-pluto-mosiac", "https://science.nasa.gov/photojournal/plutos-big-heart-in-color",
    "https://www.nasa.gov/solar-system/plutos-heart-like-a-cosmic-lava-lamp/", "https://www.nasa.gov/image-article/icy-mountains-of-pluto/",
    "https://science.nasa.gov/missions/new-horizons/nasas-new-horizons-spacecraft-wakes-from-hibernation-in-good-health/",
    "https://science.nasa.gov/mission/voyager/voyager-2/",
    "https://science.nasa.gov/learn/basics-of-space-flight/chapter4-1/", "https://science.nasa.gov/learn/basics-of-space-flight/primer/",
    "https://planetarynames.wr.usgs.gov/Feature/15669",
  ]) expect(page).toContain(`<a href="${source}">`);
  expect(page).toContain("<span>Reviewed Nov 30, 2026</span>");
  // The guide and its teacher notes.
  expect(page).toContain('<section class="guide guide-inline" id="guide" aria-labelledby="guide-title">');
  expect(page).toContain('<h3 id="guide-teach-title">For teachers</h3>');
  // The standards, as worded at nextgenscience.org on 30 November 2026:
  // MS-ESS1-2 "Develop and use a model to describe the role of gravity in
  //   the motions within galaxies and the solar system" (the gravity assist,
  //   the Pluto and Charon balance-point model);
  // MS-ESS1-3 "Analyze and interpret data to determine scale properties of
  //   objects in the solar system", with data "from ... spacecraft" (the
  //   speed chart, the light-time sum);
  // MS-PS2-4 "Construct and present arguments using evidence to support the
  //   claim that gravitational interactions are attractive and depend on the
  //   masses of interacting objects" (where the balance point lies).
  // https://www.nextgenscience.org/pe/ms-ess1-2-earths-place-universe
  // https://www.nextgenscience.org/pe/ms-ess1-3-earths-place-universe
  // https://www.nextgenscience.org/pe/ms-ps2-4-motion-and-stability-forces-and-interactions
  expect(page).toContain("<dd>NGSS MS-ESS1-2, MS-ESS1-3, MS-PS2-4</dd>");
  expect(page).toContain("where is their balance point if one is much heavier?");
  // Why it did not stop: "At launch, the spacecraft carried 77 kilograms
  // (170 pounds) of hydrazine"; "the mission design calling for flybys at
  // Pluto and Arrokoth (instead of entries into orbit), reduced the amount
  // of propellant needed" (https://pluto.jhuapl.edu/Mission/Spacecraft.php).
  // NASA: "To be captured into a Martian orbit, the spacecraft must then
  // decelerate relative to Mars using an orbit insertion rocket burn or some
  // other means" (https://science.nasa.gov/learn/basics-of-space-flight/chapter4-1/).
  expect(page).toContain("To be captured into orbit round a world, NASA's guide to space flight says, a spacecraft must slow down, usually by firing a rocket.");
  expect(page).toContain("New Horizons arrived at 13.8 kilometres a second with 77 kilograms of fuel at most, all of it for sixteen small thrusters. The mission says that planning to fly past, instead of going into orbit, cut the fuel it had to carry.");
  expect(page).not.toContain("Pluto's gravity is weak");
  // NASA: "after the discovery of similar worlds deeper in the Kuiper Belt,
  // Pluto was reclassified as a dwarf planet in 2006"
  // (https://science.nasa.gov/dwarf-planets/pluto/facts/).
  expect(page).toContain("Astronomers had found other worlds like it farther out");
  // What is drawn by us is said on the page, not only in the README.
  expect(page).toContain("Also drawn by us: Earth's blue rim, Jupiter's ring as two thin lines, the Sun's glow seen from Pluto, which is far wider than the real Sun looks from there, and the sky reflected in the spacecraft's gold foil. The stars behind the spacecraft in the page's opening picture are made up.");
  expect(page).toContain("The distance from Earth is rounded to the nearest 10,000 km, which is as closely as this page can work it out.");
  expect(page).toContain("scaled so that its dish is the 2.1 metres the mission gives; the mission gives no other sizes to check it against");
  const description = page.match(/<meta name="description" content="([^"]+)">/)![1];
  expect(description.length).toBeGreaterThanOrEqual(110);
  expect(description.length).toBeLessThanOrEqual(160);
});

test("the page shares the mission modules under one URL each, and is reachable", () => {
  const specifiers = new Map<string, Set<string>>();
  const files = ["missions/new-horizons.html", "missions/new-horizons.js", "missions/new-horizons-mission.js", "missions/voyager-2.js", "mission-scene.js", "mission-story.js"];
  for (const file of files) {
    for (const match of read(file).matchAll(/(?:from\s+|src=)["']((?:\.{0,2}\/)[^"'?]+\.js)(\?[^"']*)?["']/g)) {
      const url = new URL(match[1], "https://site/" + file).pathname;
      if (!specifiers.has(url)) specifiers.set(url, new Set());
      specifiers.get(url)!.add(match[2] ?? "");
    }
  }
  for (const module of ["/mission-orbits.js", "/mission-story.js", "/mission-scene.js", "/missions/new-horizons-mission.js", "/missions/new-horizons.js", "/planet-models.js", "/common.bundle.js"]) {
    expect([...specifiers.keys()]).toContain(module);
  }
  for (const [module, versions] of specifiers) expect([...versions], module).toHaveLength(1);
  const chromeUrl = read("common.bundle.js").match(/chrome\.js\?v=[\w-]+/)![0];
  expect(page).toContain(`src="/${chromeUrl}"`);
  // The story reads without the scene, and the page is linked both ways.
  expect(page).toContain('class="loader mission-loader"');
  expect(page).toContain('<div id="canvas-container"></div>');
  expect(page).toContain('<a class="crumb" href="/missions">');
  expect(page).toContain('<a class="foot-next" href="/solar-system?planet=pluto">Visit Pluto in the Grand Tour →</a>');
  expect(page).toContain('<a class="foot-next" href="/missions/voyager-2">');
  expect(read("missions.html")).toContain('<a class="dive" id="dive-new-horizons" href="/missions/new-horizons">');
  expect(read("sitemap.xml")).toContain("<loc>https://tinyastronomer.com/missions/new-horizons</loc>");
  expect(read("_redirects")).toContain("/missions/new-horizons/     https://tinyastronomer.com/missions/new-horizons 301");
});

test("the globes face the way they really did", async () => {
  const RAD = Math.PI / 180;
  const sha = (path: string) => createHash("sha256").update(readFileSync(root + path)).digest("hex");
  // The page's body frame, for every globe: longitude 0 on +X, east toward
  // -Z, north on +Y (poleFrame and turnToward in new-horizons.js).
  const direction = (lonDeg: number, latDeg: number) => [Math.cos(latDeg * RAD) * Math.cos(lonDeg * RAD), Math.sin(latDeg * RAD), -Math.cos(latDeg * RAD) * Math.sin(lonDeg * RAD)];
  expect(script).toContain("return Math.atan2(-local.z, local.x);");

  /* Earth. The map was sampled in headless Chrome on 30 November 2026 as a
     plate carree centred on Greenwich: land at 27.5 N 81.3 W (Florida, rgb
     98 106 63) with sea at 78.5 W and 85.5 W either side; land in the Sahara
     (23 N 10 E), the Amazon (5 S 62 W), Australia (25 S 135 E), Greenland
     (72 N 40 W) and London; sea in the mid-Atlantic, Pacific and Indian
     Ocean. This hash pins the file those samples came from. */
  expect(sha("assets/earth/day-2k.webp")).toBe("3fb2f871b43df0aab6782490828ec695f59ca86102ffbc4d5d1f9f7b2191379a");
  expect(script).toContain("const EARTH_MAP = '/assets/earth/day-2k.webp';");
  expect(script).toContain("new THREE.SphereGeometry(1, 96, 64), surface)");
  // The page's own sphere puts that map's longitude and latitude where the
  // body frame expects them: u = (lon + 180) / 360, v = (lat + 90) / 180.
  const sphere = new SphereGeometry(1, 96, 64), at = sphere.attributes.position, uv = sphere.attributes.uv;
  for (const [lat, lon] of [[27.5, -81.3], [23, 10], [-5, -62], [-25, 135], [72, -40], [51.5, 0], [0, -140], [35, 139]]) {
    const want = direction(lon, lat);
    let best = 0, most = -2;
    for (let i = 0; i < at.count; i++) { const dot = at.getX(i) * want[0] + at.getY(i) * want[1] + at.getZ(i) * want[2]; if (dot > most) { most = dot; best = i; } }
    expect(Math.abs(uv.getX(best) - (lon + 180) / 360), `${lat} ${lon}`).toBeLessThan(0.008);
    expect(Math.abs(uv.getY(best) - (lat + 90) / 180), `${lat} ${lon}`).toBeLessThan(0.012);
  }
  // Greenwich sidereal time. The US Naval Observatory: "GMST = mod
  // (18.697375 + 24.065709824279 DUT, 24h)" (https://aa.usno.navy.mil/faq/GAST),
  // which in degrees is 280.460625 + 360.98564736419 a day.
  const gmstLine = script.match(/const gmst = ([\d.]+) \+ ([\d.]+) \* \(\(ms - J2000_MS\) \/ DAY_MS\);/)!;
  expect(Math.abs(Number(gmstLine[1]) - 18.697375 * 15)).toBeLessThan(1e-4);
  expect(Math.abs(Number(gmstLine[2]) - 24.065709824279 * 15)).toBeLessThan(1e-7);
  // So at lift-off, 19:00 UTC, the Sun stands over 105 W give or take the
  // few degrees the equation of time allows: Earth's lit side is the real one.
  const eps = 23.4392911 * RAD;
  const toEquator = (p: number[]) => [p[0], p[1] * Math.cos(eps) - p[2] * Math.sin(eps), p[1] * Math.sin(eps) + p[2] * Math.cos(eps)];
  const sun = toEquator(data.departure.toSun);
  const liftOff = Date.parse("2006-01-19T19:00:00Z");
  const gmst = Number(gmstLine[1]) + Number(gmstLine[2]) * ((liftOff - Date.UTC(2000, 0, 1, 12)) / 86400000);
  const sunOver = ((Math.atan2(sun[1], sun[0]) / RAD - gmst) % 360 + 540) % 360 - 180;
  expect(Math.abs(sunOver + 105)).toBeLessThan(4.1);

  /* Pluto. NAIF pck00011.tpc: pole RA 132.993, Dec -6.163; prime meridian
     W = 302.695 + 56.3625225 degrees a day from J2000 TDB; Charon's is
     122.695 + the same. Longitude counts east about that pole. */
  const epoch = Date.parse(data.epoch), J2000 = Date.UTC(2000, 0, 1, 12);
  function lonLat(body: "pluto" | "charon", toward: number[], day: number) {
    const tdbDays = (epoch + day * 86400000 + 68184 - J2000) / 86400000;
    const a0 = PLUTO.pole[0] * RAD, d0 = PLUTO.pole[1] * RAD, W = ((body === "pluto" ? 302.695 : 122.695) + 56.3625225 * tdbDays) * RAD;
    const z = [Math.cos(d0) * Math.cos(a0), Math.cos(d0) * Math.sin(a0), Math.sin(d0)], node = [-Math.sin(a0), Math.cos(a0), 0];
    const m = [z[1] * node[2] - z[2] * node[1], z[2] * node[0] - z[0] * node[2], z[0] * node[1] - z[1] * node[0]];
    const x = node.map((n, i) => n * Math.cos(W) + m[i] * Math.sin(W)), y = node.map((n, i) => -n * Math.sin(W) + m[i] * Math.cos(W));
    const v = toEquator(toward), dot = (a: number[]) => (a[0] * v[0] + a[1] * v[1] + a[2] * v[2]) / norm(v);
    return [(Math.atan2(dot(y), dot(x)) / RAD + 360) % 360, Math.asin(dot(z)) / RAD];
  }
  const where = (rows: number[][], day: number) => sampleRows(rows, day).slice(1);
  // The page turns Pluto so that longitude 0 faces Charon. In the IAU frame,
  // with Horizons' positions, Charon stands over longitude 1.46, latitude
  // 0.00: the page's rule is the IAU frame to within two degrees.
  for (const hours of [-24, -3, 0, 2]) {
    const day = DAYS.pluto + hours / 24;
    const [lon, lat] = lonLat("pluto", sub(where(encounter.charon.rows, day), where(encounter.pluto.rows, day)), day);
    expect(Math.min(lon, 360 - lon), String(hours)).toBeLessThan(2);
    expect(Math.abs(lat), String(hours)).toBeLessThan(0.2);
  }
  expect(script).toContain("const FACING = { pluto: Math.PI / 2 };");
  expect(script).toContain("globe.turnTo((turnPluto(toCharon) - FACING.pluto) / (Math.PI * 2));");
  // FACING.pluto says the model's own longitude 90 (east of its +X) is what
  // faces Charon, so Pluto's longitude L sits at model longitude 90 + L.
  // Decode the model and read where its map puts that: the mesh's texture
  // coordinates run u = 0.25 + (model longitude) / 360, v = (90 - lat) / 180,
  // so L = 0 is the middle of the map and L = 180 its edges, north up.
  const glb = readFileSync(root + "assets/planet-models/pluto.glb");
  const jsonLength = glb.readUInt32LE(12), model = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8")), bin = glb.subarray(20 + jsonLength + 8);
  await MeshoptDecoder.ready;
  const unpack = (accessor: number) => {
    const a = model.accessors[accessor], packed = model.bufferViews[a.bufferView].extensions.EXT_meshopt_compression;
    const bytes = new Uint8Array(packed.count * packed.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, packed.count, packed.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (packed.byteOffset ?? 0), packed.byteLength), packed.mode, packed.filter);
    return { count: a.count, stride: packed.byteStride, view: new DataView(bytes.buffer) };
  };
  expect(model.nodes).toHaveLength(1);
  expect(model.nodes[0].rotation).toBeUndefined();
  expect(model.extensionsUsed ?? []).not.toContain("KHR_texture_transform");
  const primitive = model.meshes[0].primitives[0], points = unpack(primitive.attributes.POSITION), coords = unpack(primitive.attributes.TEXCOORD_0);
  expect(points.count).toBeGreaterThan(5000);
  let checked = 0;
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [0, 2, 4].map((o) => points.view.getInt16(i * points.stride + o, true) / 32767);
    const r = Math.hypot(x, y, z), lat = Math.asin(y / r) / RAD;
    if (Math.abs(lat) > 80) continue;
    const modelLon = (Math.atan2(-z, x) / RAD + 360) % 360;
    const u = coords.view.getUint16(i * coords.stride, true) / 65535, v = coords.view.getUint16(i * coords.stride + 2, true) / 65535;
    const off = Math.abs(((u - 0.25 - modelLon / 360) % 1 + 1.5) % 1 - 0.5);
    expect(off, `vertex ${i}`).toBeLessThan(0.004);
    expect(Math.abs(v - (90 - lat) / 180), `vertex ${i}`).toBeLessThan(0.004);
    checked++;
  }
  expect(checked).toBeGreaterThan(5000);
  const mapU = (lon: number) => ((0.25 + (90 + lon) / 360) % 1 + 1) % 1;
  expect(mapU(0)).toBeCloseTo(0.5, 9);
  /* What is painted there. The USGS Gazetteer puts Sputnik Planitia at 19.51
     N, 178.69 E (https://planetarynames.wr.usgs.gov/Feature/15669), Tombaugh
     Regio, the heart, at 7.62 N, 183.22 E (.../Feature/15668), and the dark
     Belton Regio along the equator from 12 E to 169 E. Sampled from this
     model's map in headless Chrome on 30 November 2026, at 20 N the map is
     bright (204 to 205 of 255) from 165 E to 180 E, and on the equator it is
     dark (38 to 49) from 60 E to 150 E and brighter again (124 to 168) from
     180 E to 240 E: the heart and the dark belt are where the Gazetteer says,
     and not mirrored. This hash pins the model those samples came from. */
  expect(sha("assets/planet-models/pluto.glb")).toBe("3b5f68e9ce4d2dedb382b2ee880b84b445669d11887d2b6680b119ca57711393");
  const USGS = { sputnik: [19.51, 178.69], tombaugh: [7.62, 183.22] };
  for (const [, lon] of Object.values(USGS)) expect(Math.abs(mapU(lon) - (lon > 180 ? 0 : 1))).toBeLessThan(0.01);
  // The side New Horizons saw: from Horizons, it flew in over longitudes 155
  // to 185 at about 40 N through its last twelve hours, with the heart never
  // more than 40 degrees from the point beneath it until the final hour.
  for (const hours of [-12, -6, -3, -1]) {
    const day = DAYS.pluto + hours / 24;
    const [lon, lat] = lonLat("pluto", sub(where(encounter.path, day), where(encounter.pluto.rows, day)), day);
    expect(lon, String(hours)).toBeGreaterThan(155);
    expect(lon, String(hours)).toBeLessThan(185);
    expect(lat, String(hours)).toBeGreaterThan(30);
    const [a, b] = [direction(lon, lat), direction(USGS.sputnik[1], USGS.sputnik[0])];
    expect(Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / RAD, String(hours)).toBeLessThan(40);
  }
  // And of Charon it saw the side that faces Pluto.
  const dayBefore = DAYS.pluto - 0.25;
  const [charonLon] = lonLat("charon", sub(where(encounter.path, dayBefore), where(encounter.charon.rows, dayBefore)), dayBefore);
  expect(Math.min(charonLon, 360 - charonLon)).toBeLessThan(30);
  // What the page says of each globe, and no more.
  expect(page).toContain("Earth is turned to the hour of the launch, so the side in sunlight is the side that was. Pluto is turned as it was at the flyby: its heart sits at the place the official map gives it, on the side facing away from Charon, which is the side New Horizons flew in over. Charon is drawn as a plain grey ball with no map: we could not prove that NASA's map of it would sit the right way round on it. Jupiter's clouds are not turned to where they really were that day.");
  // Charon has no map on the page. NASA's mesh wraps its picture by the sine
  // of latitude, v = (1 - sin lat) / 2, where Pluto's uses evenly spaced
  // latitudes; whether the picture matches that could not be proved, so the
  // page draws a plain neutral grey ball of Charon's true size instead.
  const charonGlb = readFileSync(root + ASSETS + "charon.glb");
  const charonLength = charonGlb.readUInt32LE(12), charonModel = JSON.parse(charonGlb.subarray(20, 20 + charonLength).toString("utf8")), charonBin = charonGlb.subarray(20 + charonLength + 8);
  const unpackCharon = (accessor: number) => {
    const a = charonModel.accessors[accessor], packed = charonModel.bufferViews[a.bufferView].extensions.EXT_meshopt_compression;
    const bytes = new Uint8Array(packed.count * packed.byteStride);
    MeshoptDecoder.decodeGltfBuffer(bytes, packed.count, packed.byteStride, new Uint8Array(charonBin.buffer, charonBin.byteOffset + (packed.byteOffset ?? 0), packed.byteLength), packed.mode, packed.filter);
    return { count: a.count, stride: packed.byteStride, view: new DataView(bytes.buffer) };
  };
  const charonPrimitive = charonModel.meshes[0].primitives[0], charonPoints = unpackCharon(charonPrimitive.attributes.POSITION), charonCoords = unpackCharon(charonPrimitive.attributes.TEXCOORD_0);
  let bySine = 0, evenly = 0;
  for (let i = 0; i < charonPoints.count; i++) {
    const [x, y, z] = [0, 2, 4].map((o) => charonPoints.view.getInt16(i * charonPoints.stride + o, true) / 32767);
    const sine = y / Math.hypot(x, y, z), v = charonCoords.view.getUint16(i * charonCoords.stride + 2, true) / 65535;
    if (Math.abs(Math.asin(sine) / RAD) < 30 || Math.abs(Math.asin(sine) / RAD) > 75) continue;
    if (Math.abs(v - (1 - sine) / 2) < 0.006) bySine++;
    if (Math.abs(v - (90 - Math.asin(sine) / RAD) / 180) < 0.006) evenly++;
  }
  expect(bySine).toBeGreaterThan(500);
  expect(evenly).toBe(0);
  expect(script).not.toMatch(/charon\.glb|FACING\.charon/);
  expect(script).toContain("charonAt.add(new THREE.Mesh(new THREE.SphereGeometry(charonR, 48, 32), new THREE.MeshStandardMaterial({ color: PLUTO.charon.color, roughness: 1, metalness: 0 })));");
  expect(PLUTO.charon.color).toBe(0x9a9a9a);
  expect(page).toContain("Jupiter, Pluto and Arrokoth are NASA's 3D models, Earth is a globe wearing NASA's map and Charon is a plain grey ball, each at its true size.");
  expect(readme).toContain("so the map is not shown at all");
});
