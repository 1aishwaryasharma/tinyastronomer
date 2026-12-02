import { expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, LIGHT_KM_PER_SEC, equatorialToEcliptic, planetOrbit, planetPosition, sampleRows } from "./public/mission-orbits.js";
import { CORONA_EDGE_RADII, INNER, OLD_RECORD_KM, PARTS, SUN, VENUS, createFlight, threeFigures } from "./public/missions/parker-solar-probe-mission.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const ASSETS = "assets/missions/parker-solar-probe/";
const data = JSON.parse(read(ASSETS + "trajectory.json"));
const page = read("missions/parker-solar-probe.html");
const script = read("missions/parker-solar-probe.js");
// The notes beside the assets, with their line breaks taken out.
const readme = read(ASSETS + "README.md").replace(/\s+/g, " ");
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;
const R = data.sunRadiusKm;
const dayOf = (utc: string) => flight.dayOf(Date.parse(utc));
const iso = (day: number) => new Date(flight.msOf(day)).toISOString();
const norm = (p: number[]) => Math.hypot(p[0], p[1], p[2]);
const longDate = (day: number) => new Date(flight.msOf(day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const millions = (km: number) => (km / 1e6).toFixed(1);
const celsiusOf = (fahrenheit: number) => (fahrenheit - 32) / 1.8;
type Perihelion = { n: number; day: number; km: number; speed: number };
type Flyby = { n: number; day: number; closestKm: number; altitudeKm: number; periodBefore: number | null; periodAfter: number };
const perihelia: Perihelion[] = data.perihelia, flybys: Flyby[] = data.venusFlybys;

test("the trajectory is JPL's, sampled by angle so the fast end is as fine as the slow end", () => {
  expect(data.source).toContain("JPL Horizons");
  expect(data.source).toContain("-96");
  expect(data.epoch).toBe("2018-08-12T00:00:00Z");
  expect(data.sunRadiusKm).toBe(SUN.radiusKm);
  // Lift-off was at 07:31 UTC; Horizons' path starts within the hour.
  expect(iso(DAYS.launch).slice(0, 16)).toBe("2018-08-12T07:31");
  expect((flight.firstDay - DAYS.launch) * 24).toBeGreaterThan(0.5);
  expect((flight.firstDay - DAYS.launch) * 24).toBeLessThan(1);
  expect(readme).toContain("three quarters of an hour after the 07:31 UTC lift-off");
  const rows: number[][] = data.path;
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i][0]).toBeGreaterThan(rows[i - 1][0]);
    // No two samples are much more than five degrees apart as seen from the
    // Sun, wherever on the orbit they fall.
    const [a, b] = [rows[i - 1].slice(1, 4), rows[i].slice(1, 4)];
    const apart = Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (norm(a) * norm(b)))) * 180 / Math.PI;
    expect(apart, `step ${i}`).toBeLessThan(data.stepDeg * 1.5);
  }
  expect(data.stepDeg).toBe(5);
  // So the steps are minutes long at the closest pass and days long far out.
  const steps = rows.slice(1).map((row, i) => row[0] - rows[i][0]);
  expect(Math.min(...steps) * 1440).toBeLessThan(60);
  expect(Math.max(...steps)).toBeGreaterThan(3);
  // Each closest pass is a sample of its own, so the path's low points are real.
  for (const p of perihelia) expect(rows.some((row) => Math.abs(row[0] - p.day) < 0.002), `perihelion ${p.n}`).toBe(true);
  // The page's live figures must not run off the end of the data for years,
  // and the page says what happens when they do.
  expect(flight.lastDay).toBeGreaterThan(dayOf("2029-12-31T00:00Z"));
  expect(readme).toContain("It ends on 1 January 2030");
  // How far the tracking goes is read from Horizons' own record for -96
  // (https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=-96&MAKE_EPHEM=NO,
  // revised 3 November 2026): "Fit to post-launch tracking data through
  // 2026-Sep-29. Reference planning trajectory for subsequent times."
  expect(data.tracking).toEqual({ through: "2026-09-29", predictedFromDay: dayOf("2026-09-30T00:00Z"), recordRevised: "2026-11-03" });
  expect(flight.predictedFromDay).toBe(data.tracking.predictedFromDay);
  expect(page).toContain("JPL's record, as revised on 3 November 2026, says the path is fitted to tracking of the real spacecraft up to 29 September 2026. Everything after that day is a prediction, and further on it is the mission's long-range plan, which stops at the end of 2029.");
  // Figures with no published counterpart are JPL's path and arithmetic,
  // and the page says so once for all of them and again beside each.
  expect(page).toContain("<strong>Worked out here.</strong> Where this page gives a distance from the Sun, a speed, the length of a loop, a count of days, or how big and bright the Sun looks, and does not name NASA or the mission, the number is worked out from JPL's path.");
  // The Sun's radius, for heights above its surface: 695,700 km
  // (https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html,
  // "Volumetric mean radius (km) 695,700.").
  expect(R).toBe(695700);
  expect(page).toContain("Heights above the Sun's surface take the Sun's radius as 695,700 kilometres.");
  expect(page).toContain('So "right now" and the next close pass are forecasts, not measurements.');
  expect(readme).toContain('"Fit to post-launch tracking data through 2026-Sep-29. Reference planning trajectory for subsequent times."');
  // All of it in one file a phone can afford.
  expect(statSync(root + ASSETS + "trajectory.json").size).toBeLessThan(200 * 1024);
});

test("leaving Earth meant throwing speed away", () => {
  const { launch } = data;
  // "Earth circles the Sun at about 30 kilometres every second": its mean
  // orbital speed is 29.78 km/s
  // (https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html, the
  // Earth column); in August, far from the Sun, it is a little slower.
  expect(Math.round(29.78 / 10) * 10).toBe(30);
  expect(Math.abs(launch.earthSpeed - 29.78)).toBeLessThan(0.5);
  expect(page).toContain("Earth circles the Sun at about 30 kilometres every second");
  // "hurled the probe backwards along Earth's path": it left Earth behind
  // within fifteen degrees of straight backwards.
  expect(launch.leavingAngleDeg).toBeGreaterThan(165);
  expect(launch.leavingSpeed).toBeGreaterThan(11);
  // "Ten days later it was moving round the Sun at under 18 km/s"
  expect(launch.checkedDay).toBe(10);
  expect(launch.probeSpeed).toBeLessThan(18);
  expect(launch.probeSpeed).toBeGreaterThan(17);
  expect(flight.at(10)[4]).toBeCloseTo(launch.probeSpeed, 0);
  expect(page).toContain("Ten days later, on JPL's path, it was moving round the Sun at under 18 km/s, and falling.");
  // "a powerful rocket, a Delta IV Heavy": NASA's own words
  // (https://www.nasa.gov/solar-system/its-surprisingly-hard-to-go-to-the-sun/,
  // "using a powerful rocket, the Delta IV Heavy").
  expect(page).toContain("So a powerful rocket, a Delta IV Heavy, hurled the probe <strong>backwards</strong> along Earth's path.");
  // "On 29 October, 78 days after launch, it was already nearer the Sun than
  // any spacecraft had ever been". NASA, 29 October 2018
  // (https://www.nasa.gov/solar-system/parker-solar-probe-breaks-record-becomes-closest-spacecraft-to-sun/):
  // "passed the current record of 26.55 million miles from the Sun's surface
  // on Oct. 29, 2018, at about 1:04 p.m. EDT" (17:04 UTC), a record "set by
  // the German-American Helios 2 spacecraft in April 1976", and "It's been
  // just 78 days since Parker Solar Probe launched".
  expect(Math.round(OLD_RECORD_KM / 1.609344 / 1e4) / 100).toBe(26.55);
  expect(Math.abs(DAYS.record - dayOf("2018-10-29T17:04Z")) * 1440).toBeLessThan(2);
  expect(page).toContain("passing a record that had stood since 1976.");
  expect(Math.floor(DAYS.record - DAYS.launch)).toBe(78);
  expect((flight.sunKm(DAYS.record) - R) / OLD_RECORD_KM).toBeCloseTo(1, 3);
  expect(page).toContain("On 29 October, 78 days after launch, it was already nearer the Sun than any spacecraft had ever been.");
  expect(page).toContain('<time datetime="2018-10-29">29 October 2018</time>');
  expect(script).toContain("'29 Oct 2018 · closest spacecraft ever'");
  // "Before this mission no spacecraft had come within 40 million": the old
  // record was 42.73 million km above the surface, more from the centre.
  expect(OLD_RECORD_KM).toBeGreaterThan(40e6);
  expect(OLD_RECORD_KM).toBeLessThan(45e6);
  expect(page).toContain("Before this mission no spacecraft had come within 40 million.");
});

test("seven Venus flybys shrink the orbit, on the dates the mission gives", () => {
  expect(flybys.map((flyby) => iso(flyby.day).slice(0, 10))).toEqual(["2018-10-03", "2019-12-26", "2020-07-11", "2021-02-20", "2021-10-16", "2023-08-21", "2024-11-06"]);
  // Horizons' own record: flyby 1 at 08:44 UTC.
  expect(iso(flybys[0].day).slice(11, 16)).toBe("08:44");
  // Published: the third passed 834 km up.
  expect(Math.abs(flybys[2].altitudeKm - 834)).toBeLessThan(5);
  // NASA's blog, 20 November 2018
  // (https://science.nasa.gov/blogs/parker-solar-probe/2018/11/20/parker-solar-probe-reports-first-telemetry-acquisition-of-science-data-since-perihelion/):
  // the first close pass was "just 15 million miles from the Sun's surface".
  expect(Math.round((perihelia[0].km - R) / 1.609344 / 1e6)).toBe(15);
  // NASA's blog, 28 September 2023
  // (https://science.nasa.gov/blogs/parker-solar-probe/2023/09/28/for-the-record-parker-solar-probe-sets-distance-speed-marks-on-17th-swing-by-the-sun/):
  // pass 17 came at 7:28 p.m. EDT on 27 September (23:28 UTC), "4.51 million
  // miles (7.26 million kilometers) from the solar surface", at "394,736
  // miles per hour". That is the page's "176 by 2024".
  expect(iso(perihelia[16].day).slice(0, 16)).toBe("2023-09-27T23:28");
  expect(((perihelia[16].km - R) / 1e6).toFixed(2)).toBe("7.26");
  expect(Math.abs(perihelia[16].speed * 3600 / 1.609344 - 394736)).toBeLessThan(50);
  for (const flyby of flybys) {
    expect(Math.abs(flyby.altitudeKm - (flyby.closestKm - VENUS.radiusKm))).toBeLessThan(1);
    // Every one was the slowing kind: the loop after is shorter than the
    // loop before, and comes closer to the Sun.
    if (flyby.periodBefore) expect(flyby.periodAfter, `flyby ${flyby.n}`).toBeLessThan(flyby.periodBefore);
  }
  expect(page).toContain("All seven of Parker Solar Probe's flybys were the slowing kind.");
  const { orbits } = flight;
  expect(orbits).toHaveLength(7);
  orbits.forEach((orbit: { from: number; to: number; perihelionKm: number; topSpeed: number; periodDays: number; perihelia: number[] }, k: number) => {
    expect(orbit.from).toBe(flybys[k].day);
    expect(orbit.to).toBe(k < 6 ? flybys[k + 1].day : flight.lastDay);
    expect(orbit.periodDays).toBe(flybys[k].periodAfter);
    if (k) {
      expect(orbit.perihelionKm).toBeLessThan(orbits[k - 1].perihelionKm);
      expect(orbit.topSpeed).toBeGreaterThan(orbits[k - 1].topSpeed);
      expect(orbit.perihelia[0]).toBe(orbits[k - 1].perihelia[1] + 1);
    }
    // Passes on one orbit all come to the same distance, within a tenth of a
    // per cent.
    for (const p of perihelia.filter((p) => p.n >= orbit.perihelia[0] && p.n <= orbit.perihelia[1])) {
      expect(Math.abs(p.km - orbit.perihelionKm) / orbit.perihelionKm, `perihelion ${p.n}`).toBeLessThan(0.002);
    }
  });
  expect(flight.orbitOn(flight.firstDay)).toBe(0);
  expect(flight.orbitOn(flybys[3].day + 1)).toBe(4);
  expect(flight.orbitOn(flight.lastDay)).toBe(7);
  // "The first three loops came within 24.8 million kilometres of the Sun's
  // centre. After the second flyby that fell to 19.4 million, and after the
  // third to 14.2 million."
  expect(orbits[0].perihelia).toEqual([1, 3]);
  expect(orbits.map((orbit: { perihelionKm: number }) => millions(orbit.perihelionKm))).toEqual(["24.8", "19.4", "14.2", "11.1", "9.2", "8.0", "6.9"]);
  expect(page).toContain("On JPL's path the first three loops came within 24.8 million kilometres of the Sun's centre. After the second flyby that fell to 19.4 million, and after the third to 14.2 million.");
  expect(page).toContain("It steps down after each of seven Venus flybys: 24.8 million kilometres, then 19.4, 14.2, 11.1, 9.2, 8.0 and finally 6.9 million.");
  // The first pass: 6 November 2018 at 03:27 UTC, as Horizons' record has it.
  expect(iso(perihelia[0].day).slice(0, 16)).toBe("2018-11-06T03:27");
  expect(page).toContain('<time datetime="2018-11-06">6 November 2018</time>First close pass of the Sun, 24.8 million km from its centre on JPL\'s path.');
  // "A loop that took 150 days at the start now took 92." "Two more flybys
  // of Venus, and thirteen more passes of the Sun." "95 km/s at the bottom
  // of the first loops, 176 by 2024."
  expect(Math.round(orbits[0].periodDays)).toBe(150);
  expect(Math.round(orbits[5].periodDays)).toBe(92);
  const during = (from: number, to: number, days: number[]) => days.filter((day) => day > from && day < to).length;
  expect(during(chapterDay.tighter(0), chapterDay.tighter(1), DAYS.venus)).toBe(2);
  expect(during(chapterDay.tighter(0), chapterDay.tighter(1), DAYS.perihelia)).toBe(13);
  expect(Math.round(orbits[0].topSpeed)).toBe(95);
  expect(Math.round(orbits[5].topSpeed)).toBe(176);
  expect(page).toContain("Two more flybys of Venus, and thirteen more passes of the Sun. On JPL's path a loop that took 150 days at the start now took 92.");
  expect(page).toContain("The nearer it falls, the faster it goes. On JPL's path that is 95 km/s at the bottom of the first loops and 176 by 2024.");
  // The chart is those steps, numbered by flyby.
  expect(script).toContain("flight.orbits.flatMap((orbit) => [[orbit.from, orbit.perihelionKm / 1e6], [Math.min(orbit.to, CHART_END), orbit.perihelionKm / 1e6]])");
  expect(script).toContain("events: data.venusFlybys.map((flyby) => ({ day: flyby.day, label: String(flyby.n) }))");
  expect(page).toContain("Each step down is a Venus flyby, numbered 1 to 7.");
});

test("the seventh flyby crossed the night side of Venus, 376 km up", () => {
  const { venus } = data;
  expect(venus.n).toBe(7);
  expect(venus.closestDay).toBe(flybys[6].day);
  expect(DAYS.lastVenus).toBe(venus.closestDay);
  expect(venus.radiusKm).toBe(VENUS.radiusKm);
  // Two published heights. Planned, NASA, 4 November 2024
  // (https://science.nasa.gov/science-research/heliophysics/final-venus-flyby-for-nasas-parker-solar-probe-queues-closest-sun-pass/):
  // "passing within 233 miles (376 km) of Venus' surface". Flown, Johns
  // Hopkins APL, 8 November 2024
  // (https://www.jhuapl.edu/news/news-releases/241108-venus-gravity-assist-7):
  // "passing within 240 miles (about 387 kilometers) of Venus' surface",
  // "the last and closest of Parker's seven such maneuvers", and the
  // spacecraft "flew through the planet's nightside".
  // JPL's file holds the planned one, so the page's words give the flown
  // height, the clock says its figure is the planned path's, and the science
  // note gives both.
  const PLANNED_KM = 376, FLOWN_KM = 387;
  expect(flybys[6].altitudeKm).toBe(PLANNED_KM);
  expect(Math.round(240 * 1.609344)).toBe(386);
  // The closest of the seven, on either figure.
  expect(Math.min(...flybys.slice(0, 6).map((flyby) => flyby.altitudeKm))).toBeGreaterThan(FLOWN_KM);
  expect(page).toContain("The seventh flyby was the closest of all.");
  expect(page).toContain(`crossed the <strong>night side</strong> of Venus, in the dark. The team that flies it reported that it passed within about ${FLOWN_KM} kilometres of the ground.`);
  expect(page).toContain(`<time datetime="2024-11-06">6 November 2024</time>Seventh and last Venus flyby. The mission reported it passed within about ${FLOWN_KM} km of the ground.`);
  expect(page).not.toMatch(/(just|flyby,) 376 k/);
  expect(script).toContain("'</b> km above Venus on JPL’s path'");
  // The page says what JPL's record says about the file, and what each
  // source said, and does not say why they differ.
  expect(page).toContain(`For launch to 25 June 2025, JPL's record lists one file, named <code>spp_nom_20180812_20251001_v041_RO8</code>. On that path the spacecraft passes Venus ${PLANNED_KM} kilometres up on 6 November 2024 and reaches its closest pass at about 11:40 UTC on 24 December 2024. NASA said on 4 November 2024 that the flyby would pass within ${PLANNED_KM} kilometres. Johns Hopkins APL, which flies the spacecraft, reported on 8 November 2024 that it had passed within about ${FLOWN_KM} kilometres, and NASA gave the time of the closest pass as 6:53 a.m. US Eastern time, which is 11:53 UTC. The clock on this page shows JPL's path. The words give the mission's reports.`);
  expect(page + script).not.toMatch(/planned path'|height planned|pre-flyby|plan made before/);
  expect(readme).toContain('Planned: 233 miles (376 km) (NASA, 4 November 2024). Flown: "within 240 miles (about 387 kilometers)" (Johns Hopkins APL, 8 November 2024)');
  // Night side: at its lowest it was almost exactly behind Venus from the Sun.
  const here = sampleRows(venus.path, venus.closestDay).slice(1, 4), sun = flight.at(venus.closestDay).slice(1, 4).map((v: number) => -v);
  expect((here[0] * sun[0] + here[1] * sun[1] + here[2] * sun[2]) / (norm(here) * norm(sun))).toBeLessThan(-0.9);
  // The path it draws: finest where it bends, lowest at the pass, and the
  // chapter plays inside it with the pass in the middle.
  const path: number[][] = venus.path;
  for (let i = 1; i < path.length; i++) expect(path[i][0]).toBeGreaterThan(path[i - 1][0]);
  expect(Math.min(...path.map((row) => norm(row.slice(1)))) / venus.closestKm).toBeLessThan(1.001);
  const nearest = path.findIndex((row) => row[0] >= venus.closestDay);
  for (let i = nearest - 6; i < nearest + 6; i++) {
    const step = norm(path[i + 1].slice(1).map((v, k) => v - path[i][k + 1]));
    expect(step / venus.closestKm, `step ${i}`).toBeLessThan(1 / 3);
  }
  expect(chapterDay.venus(0)).toBeGreaterThanOrEqual(path[0][0]);
  expect(chapterDay.venus(1)).toBeLessThanOrEqual(path.at(-1)![0]);
  expect(chapterDay.venus(0.5)).toBeCloseTo(venus.closestDay, 9);
  // "trimmed its loop from 92 days to 88 and set the far end of it just
  // outside Venus's own orbit"
  expect(Math.round(flybys[6].periodBefore!)).toBe(92);
  expect(Math.round(flybys[6].periodAfter)).toBe(88);
  const farEnd = data.aphelia.at(-1).au;
  const venusOrbit = planetOrbit("venus", flight.msOf(venus.closestDay)).map(norm);
  expect(farEnd).toBeGreaterThan(Math.max(...venusOrbit));
  expect(farEnd).toBeLessThan(Math.max(...venusOrbit) * 1.02);
  // "the bottom of it was 48 days away"
  expect(Math.round(DAYS.closest - venus.closestDay)).toBe(48);
  expect(page).toContain("On JPL's path that last tug trimmed its loop from 92 days to 88. There would be no more flybys. This was the final orbit, and the bottom of it was 48 days away.");
  // Venus leans almost upside down and turns backwards.
  expect(VENUS.periodDays).toBeLessThan(0);
  expect(Math.acos(equatorialToEcliptic(VENUS.pole[0], VENUS.pole[1])[2]) * 180 / Math.PI).toBeLessThan(4);
  expect(script).toContain("kit.globe(group, { key: 'venus', color: VENUS.color, pole: VENUS.pole, periodDays: VENUS.periodDays })");
});

test("the first pass inside the corona is where NASA reports it", () => {
  const pass = data.passes.first;
  expect(pass.n).toBe(8);
  expect(DAYS.first).toBe(perihelia[7].day);
  expect(pass.closestKm).toBe(perihelia[7].km);
  // NASA, 14 December 2021
  // (https://www.nasa.gov/solar-system/nasa-enters-the-solar-atmosphere-for-the-first-time-bringing-new-discoveries/):
  // "On April 28, 2021, during its eighth flyby of the Sun, Parker Solar
  // Probe encountered the specific magnetic and particle conditions at 18.8
  // solar radii (around 8.1 million miles) above the solar surface".
  // The discovery paper, Phys. Rev. Lett. 127, 255101
  // (https://doi.org/10.1103/PhysRevLett.127.255101): "At 09:33 UT on 28
  // April 2021 Parker Solar Probe entered the magnetized atmosphere of the
  // Sun 13 million km above the photosphere".
  // Both measure from the surface, as the page does everywhere it gives
  // this figure; the drawing adds one radius to place it from the centre.
  expect(CORONA_EDGE_RADII).toBe(18.8);
  expect(iso(DAYS.corona).slice(0, 10)).toBe("2021-04-28");
  expect(Math.abs(DAYS.corona - dayOf("2021-04-28T09:33Z")) * 1440).toBeLessThan(10);
  expect(page).not.toMatch(/1[39](\.\d)? million (km|kilometres) (from|of) (the Sun's|its) centre/);
  const edgeKm = CORONA_EDGE_RADII * R;
  expect((norm(sampleRows(pass.path, DAYS.corona).slice(1, 4)) - R) / edgeKm).toBeCloseTo(1, 3);
  expect(Math.round(edgeKm / 1e6)).toBe(13);
  expect(Math.round(edgeKm / 1.609344 / 1e5) / 10).toBe(8.1);
  // "and flew on down to 10.4 million": NASA's "dipped to just beneath 15
  // solar radii (around 6.5 million miles) from the Sun's surface".
  expect(millions(pass.closestKm - R)).toBe("10.4");
  expect(((pass.closestKm - R) / 1.609344 / 1e6).toFixed(1)).toBe("6.5");
  // "It passed in and out several times: the edge is not a smooth ball. It
  // has spikes and valleys." NASA, same page: "passed into and out of the
  // corona several times", "isn't shaped like a smooth ball. Rather, it has
  // spikes and valleys".
  expect(page).toContain("It passed in and out several times: the edge is not a smooth ball. It has spikes and valleys. On this page only the probe's path is measured: the Sun, its glow and the wavy edge are drawings.");
  // "The Sun has no solid surface": "Unlike Earth, the Sun doesn't have a
  // solid surface" (same page).
  expect(page).toContain("<p>The Sun has no solid surface. But its atmosphere, the <strong>corona</strong>, has an edge:");
  expect((pass.closestKm - R) / R).toBeLessThan(15);
  expect((pass.closestKm - R) / R).toBeGreaterThan(14.9);
  expect(page).toContain("On its eighth pass, Parker Solar Probe crossed that edge about 13 million kilometres above the surface and flew on down to 10.4 million.");
  expect(page).toContain('<div class="card-kicker">28 April 2021 · The corona</div>');
  expect(page).toContain('<time datetime="2021-04-28">28 April 2021</time>');
  expect(script).toContain("'28 Apr 2021 · crossed the edge'");
  // The edge's shape is a guess, pinned to that one point, and labelled so.
  expect(script).toContain("const day = DAYS.corona, radius = CORONA_EDGE_RADII + 1;");
  expect(script).toContain("'Edge of the corona · its shape is a guess'");
  expect(page).toContain("The corona's edge is placed where the probe crossed it; its shape is a guess.");
  // The chapter shows the crossing and the pass, with the pass in the middle.
  expect(chapterDay.corona(0)).toBeLessThan(DAYS.corona);
  expect(chapterDay.corona(0.5)).toBeCloseTo(DAYS.first, 9);
  expect(chapterDay.corona(0)).toBeGreaterThanOrEqual(pass.path[0][0]);
  expect(chapterDay.corona(1)).toBeLessThanOrEqual(pass.path.at(-1)[0]);
});

test("the closest pass is the distance and speed the page gives", () => {
  const pass = data.passes.closest, p22 = perihelia[21];
  expect(pass.n).toBe(22);
  expect(DAYS.closest).toBe(p22.day);
  expect(iso(p22.day).slice(0, 10)).toBe("2024-12-24");
  // NASA's blog, 20 December 2024
  // (https://science.nasa.gov/blogs/parker-solar-probe/2024/12/20/parker-solar-probe-begins-record-setting-closest-approach-to-the-sun/):
  // "Tuesday, Dec. 24, at 6:53 a.m. EST", which is 11:53 UTC. JPL's path
  // puts it 12 minutes earlier (11:40:59), and the page's science note
  // says so.
  expect(iso(p22.day).slice(11, 16)).toBe("11:40");
  expect(Math.round((dayOf("2024-12-24T11:53Z") - p22.day) * 1440)).toBe(12);
  expect(readme).toContain("Horizons puts perihelion 22 at 11:40 UTC; the mission gave 11:53.");
  // It was the first at the final distance: closer than every pass before.
  expect(p22.km).toBeLessThan(Math.min(...perihelia.slice(0, 21).map((p) => p.km)) * 0.9);
  for (const p of perihelia.slice(21)) expect(Math.abs(p.km - p22.km) / p22.km).toBeLessThan(0.002);
  // "6.2 million km" above the surface. NASA's blog, 23 June 2025
  // (https://science.nasa.gov/blogs/parker-solar-probe/2025/06/23/parker-solar-probe-completes-24th-close-approach-to-sun/):
  // "its record distance of 3.8 million miles (6.2 million kilometers) from
  // the solar surface", "set and subsequently matched during close
  // approaches on Dec. 24, 2024, and March 22, 2025". Every pass on the
  // final orbit in JPL's path rounds to both figures; the page does not
  // give the height more finely than they agree.
  const above = pass.closestKm - R;
  for (const p of perihelia.slice(21)) {
    expect(millions(p.km - R), `perihelion ${p.n}`).toBe("6.2");
    expect(((p.km - R) / 1.609344 / 1e6).toFixed(1), `perihelion ${p.n}`).toBe("3.8");
  }
  // NASA's 2024 posts convert the same 3.8 million miles to "6.1 million
  // kilometers", so the heading says only what both support, and the figure
  // is given as NASA's.
  expect(page).toContain('<span class="stat-label">Above the surface, NASA\'s figure</span><span class="stat-value">6.2 million <small>km</small></span>');
  expect(page).not.toContain("6,167,000");
  expect(Math.round(6.1)).toBe(6);
  expect(Math.round(6.2)).toBe(6);
  expect(page).toContain("<h2>Christmas Eve, six million km up</h2>");
  expect(page).toContain("NASA gives it as 3.8 million miles, about 6.2 million kilometres, above the Sun's surface.");
  // "191 km/s", "about 690,000 kilometres an hour". The same post: "its
  // record-setting speed of 430,000 miles per hour (687,000 km per hour)";
  // other NASA posts convert the same round figure to 692,000 km/h. To two
  // figures all of them, and JPL's path, are 690,000 km/h and 430,000 mph.
  expect(Math.round(pass.topSpeed)).toBe(191);
  expect(Math.round(pass.topSpeed * 3600 / 1e4) * 1e4).toBe(690000);
  expect(Math.round(687000 / 1e4) * 1e4).toBe(690000);
  expect(Math.round(692000 / 1e4) * 1e4).toBe(690000);
  expect(Math.round(pass.topSpeed * 3600 / 1.609344 / 1e4) * 1e4).toBe(430000);
  expect(page).toContain('<span class="stat-label">Top speed, on JPL\'s path</span><span class="stat-value">191 <small>km/s</small></span>');
  expect(page).toContain("NASA gives the height as 3.8 million miles, and the speed as 430,000 miles an hour: about 690,000 kilometres an hour.");
  // "Nothing people have built has ever moved faster." NASA, 27 December 2024
  // (https://science.nasa.gov/science-research/heliophysics/nasas-parker-solar-probe-makes-history-with-closest-pass-to-sun/):
  // "430,000 miles per hour — faster than any human-made object has ever
  // moved."
  expect(page).toContain("NASA says nothing people have built has ever moved faster.");
  // "More than two days later a single plain tone reached Earth." NASA's
  // blog, 27 December 2024
  // (https://science.nasa.gov/blogs/parker-solar-probe/2024/12/27/nasas-parker-solar-probe-reports-successful-closest-approach-to-sun/):
  // "transmitted a beacon tone", "received the signal just before midnight
  // EST, on the night of Dec. 26", and "The team was out of contact with
  // the spacecraft during closest approach". Midnight EST on the 26th is
  // 05:00 UTC on the 27th.
  const toneDays = dayOf("2024-12-27T05:00Z") - dayOf("2024-12-24T11:53Z");
  expect(toneDays).toBeGreaterThan(2);
  expect(toneDays).toBeLessThan(3);
  expect(page).toContain("During the pass the probe was out of touch with Earth, as planned. More than two days later a single plain tone reached Earth.");
  // "once round the Earth's equator in three and a half minutes": Earth's
  // equatorial radius is 6378.137 km
  // (https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html), so
  // its equator is 40,075 km round. No other distance on Earth is used.
  const equatorKm = 2 * Math.PI * 6378.137;
  expect(Math.round(equatorKm)).toBe(40075);
  expect(Math.round(equatorKm / 191 / 30) / 2).toBe(3.5);
  expect(Math.round(equatorKm / pass.topSpeed / 30) / 2).toBe(3.5);
  expect(page).toContain("At 191 km/s it would go once round the Earth's equator in three and a half minutes.");
  expect(page).not.toMatch(/London|Paris/);
  // "the Sun looks 22 times wider than it does from Earth, and pours down
  // about 475 times as much light": the Sun's width as an angle from each
  // place, and the inverse square of the distance. Johns Hopkins APL
  // (https://parkersolarprobe.jhuapl.edu/Spacecraft/index.php): "solar
  // intensity of about 475 times what spacecraft experience while orbiting
  // Earth".
  expect(Math.round(Math.asin(R / pass.closestKm) / Math.asin(R / AU_KM))).toBe(22);
  expect(Math.round((AU_KM / pass.closestKm) ** 2 / 5) * 5).toBe(475);
  expect(Math.round(AU_KM / pass.closestKm)).toBe(22);
  expect(page).toContain("From here, on JPL's path, the Sun looks 22 times wider than it does from Earth, and the mission says it pours down about 475 times as much light. The Sun drawn here is an illustration.");
  // The guide: "about four metres from the Sun" on a 100-metre track (NASA,
  // 27 December 2024, has the same picture: on a football field 100 yards
  // long, "just four yards from the end zone"); "Mercury ... never comes
  // nearer than about 46 million kilometres" (perihelion 46.000 million km,
  // https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html); and
  // the Moon in "about 34 minutes".
  expect(Math.round(above / AU_KM * 100)).toBe(4);
  expect(Math.round(46.0)).toBe(46);
  expect(Math.round(Math.min(...planetOrbit("mercury", flight.msOf(DAYS.closest), 720).map(norm)) * AU_KM / 1e6)).toBe(46);
  // The Moon: "Semimajor axis (10^6 km) 0.3844"
  // (https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html).
  expect(Math.round(384400 / 191 / 60)).toBe(34);
  expect(page).toContain("the probe would be about four metres from the Sun.");
  expect(page).toContain("The planet Mercury never comes nearer to the Sun than about 46 million kilometres.");
  expect(page).toContain("To reach the Moon, 384,400 km away on average? (About 34 minutes.)");
  // The path it draws: lowest at the pass, the chapter inside it, the pass
  // in the middle, each row carrying its speed.
  const path: number[][] = pass.path;
  for (let i = 1; i < path.length; i++) expect(path[i][0]).toBeGreaterThan(path[i - 1][0]);
  expect(Math.min(...path.map((row) => norm(row.slice(1, 4)))) / pass.closestKm).toBeLessThan(1.0005);
  expect(Math.max(...path.map((row) => row[4]))).toBeCloseTo(pass.topSpeed, 1);
  expect(chapterDay.closest(0)).toBeGreaterThanOrEqual(path[0][0]);
  expect(chapterDay.closest(1)).toBeLessThanOrEqual(path.at(-1)![0]);
  expect(chapterDay.closest(0.5)).toBeCloseTo(DAYS.closest, 9);
  expect(page).toContain('<div class="card-kicker">24 December 2024 · The Sun</div>');
  expect(page).toContain('<time datetime="2024-12-24">24 December 2024</time>The first pass at the final distance: 6.2 million km above the Sun\'s surface by NASA\'s figure, at 191 km/s on JPL\'s path.');
});

test("the live figures are worked out from the trajectory and agree with Horizons", () => {
  // The samples are up to nine days apart; the figures are read off the
  // curve through them, not off the straight lines between.
  for (const check of data.checks) {
    const now = flight.live(Date.parse(check.utc));
    expect(Math.abs(now.sunKm - check.sunKm) / check.sunKm, check.utc).toBeLessThan(0.0005);
    expect(Math.abs(now.earthKm - check.earthKm) / check.earthKm, check.utc).toBeLessThan(0.0005);
    expect(Math.abs(now.kmPerSec - check.speed) / check.speed, check.utc).toBeLessThan(0.002);
    expect(now.surfaceKm).toBe(now.sunKm - R);
    expect(now.lightSeconds).toBeCloseTo(now.earthKm / LIGHT_KM_PER_SEC, 6);
    expect(now.ended).toBe(false);
  }
  // A straight line between two samples would cut inside the curve.
  const mid = (data.path[2000][0] + data.path[2001][0]) / 2;
  expect(norm(flight.at(mid).slice(1, 4))).toBeGreaterThan(norm(sampleRows(data.path, mid).slice(1, 4)));
  // The planets it is measured against are JPL's approximate ones.
  for (const check of data.planetChecks) {
    const model = planetPosition(check.name, Date.parse(check.utc));
    expect(norm(model.map((v: number, i: number) => v - check.au[i])), `${check.name} ${check.utc}`).toBeLessThan(0.002);
  }
  expect(INNER).toEqual(["mercury", "venus", "earth"]);
  // What the markup ships, for a reader without the script: midnight UTC on
  // 1 December 2026, the day before pass 30, and dated as such. That is two
  // months past the tracking JPL's path is fitted to (29 September 2026), so
  // every one of these figures is a prediction and the page calls it one.
  const shipped = data.checks.find((check: { utc: string }) => check.utc === "2026-12-01T00:00Z");
  const now = flight.live(Date.parse(shipped.utc));
  // Distances are shown in millions of km to three figures, and no more:
  // against Horizons the curve is never out by as much as half the last
  // figure shown, for the Sun or for Earth.
  for (const check of data.checks) {
    const here = flight.live(Date.parse(check.utc));
    for (const [mine, theirs] of [[here.surfaceKm, check.sunKm - R], [here.earthKm, check.earthKm]]) {
      const lastFigureKm = 10 ** (Math.floor(Math.log10(theirs)) - 2);
      expect(Math.abs(mine - theirs), check.utc).toBeLessThan(lastFigureKm / 2);
    }
  }
  expect(threeFigures(12009013)).toBe("12.0");
  expect(threeFigures(135146074)).toBe("135");
  expect(threeFigures(6166860)).toBe("6.17");
  expect(script).toContain("SPACE.setText($(id), threeFigures(now.surfaceKm));");
  expect(script).toContain("SPACE.setText($('now-earth-km'), threeFigures(now.earthKm));");
  expect(page).toContain("The live figures are rounded to three figures because they are read off a curve drawn through JPL's samples, and the distance from Earth uses JPL's approximate position for Earth.");
  for (const id of ["hero-surface-km", "now-surface-km"]) expect(page).toContain(`<span id="${id}">${threeFigures(shipped.sunKm - R)}</span> <small>million km</small>`);
  for (const id of ["hero-speed", "now-speed"]) expect(page).toContain(`<span id="${id}">${shipped.speed.toFixed(1)}</span>`);
  expect(page).toContain(`<span id="now-earth-km">${threeFigures(shipped.earthKm)}</span> <small>million km</small>`);
  const light = Math.round(shipped.earthKm / LIGHT_KM_PER_SEC);
  expect(page).toContain(`<span class="stat-value" id="now-light">${Math.floor(light / 60)} min ${light % 60} s</span>`);
  expect(now.predicted).toBe(true);
  expect(flight.live(Date.parse("2026-09-29T23:59Z")).predicted).toBe(false);
  expect(flight.live(Date.parse("2026-09-30T00:00Z")).predicted).toBe(true);
  expect(flight.live(Date.parse("2024-12-24T12:00Z")).predicted).toBe(false);
  expect(now.passes).toBe(29);
  expect(page).toContain('<span class="stat-value" id="now-passes">29</span>');
  expect(now.next!.n).toBe(30);
  expect(iso(now.next!.day).slice(0, 10)).toBe("2026-12-02");
  expect(now.next!.inDays).toBeLessThan(1.1);
  expect(page).toContain('<span class="stat-label">Next close pass, predicted</span><span class="stat-value" id="now-next">2 Dec 2026</span>');
  expect(page).toContain('<p class="stat-note" id="hero-asof">Where JPL predicts it will be at midnight UTC on 1 December 2026. JPL\'s path was last fitted to tracking of the spacecraft on 29 September 2026.</p>');
  expect(page).toContain("A forecast, not a measurement: these are JPL's prediction for midnight UTC on 1 December 2026, the day before a close pass. JPL's path is fitted to tracking of the real spacecraft up to 29 September 2026 and predicts it from there.");
  expect(longDate(flight.predictedFromDay - 1)).toBe("29 September 2026");
  // With the script running the same is said of "right now", and of the
  // next pass in the scene.
  expect(script).toContain("now.predicted ? 'Where JPL predicts it is right now, worked out on your device. JPL’s path was last fitted to tracking of the spacecraft on ' + trackedTo + '.'");
  expect(script).toContain("'A forecast, not a measurement: JPL’s path is fitted to tracking of the real spacecraft up to ' + trackedTo + ' and predicts it from there. '");
  expect(script).toContain("const trackedTo = formatDate(flight.msOf(flight.predictedFromDay - 1));");
  expect(script).toContain("NAME + (now.predicted ? ' · now, predicted' : ' · now')");
  expect(script).toContain("'Next close pass, predicted · '");
  // No pass the page counts as flown is a prediction. NASA's blog, 10
  // September 2026
  // (https://science.nasa.gov/blogs/parker-solar-probe/2026/09/10/after-latest-swing-past-sun-nasas-parker-solar-probe-checks-in/):
  // "completed its 29th close approach to the Sun on Sept. 4".
  expect(iso(perihelia[28].day).slice(0, 10)).toBe("2026-09-04");
  expect(perihelia[28].day).toBeLessThan(flight.predictedFromDay);
  expect(perihelia[29].day).toBeGreaterThan(flight.predictedFromDay);
  // The same post: "has been extended into 2029"; and the 24th, on 19 June
  // 2025, was "the last of the spacecraft's baseline mission plan"
  // (https://science.nasa.gov/blogs/parker-solar-probe/2025/06/23/parker-solar-probe-completes-24th-close-approach-to-sun/).
  expect(iso(perihelia[23].day).slice(0, 10)).toBe("2025-06-19");
  expect(page).toContain("The mission as first planned ended in June 2025, after 24 passes. The spacecraft was healthy and kept going, and in 2026 NASA extended the mission into 2029.");
  // "about four times a year", "sixteen times faster"
  expect(Math.round(365.25 / flight.orbits[6].periodDays)).toBe(4);
  expect(Math.round(now.fastest / now.slowest)).toBe(16);
  expect(now.slowest).toBeLessThan(12.1);
  expect(now.fastest).toBeGreaterThan(190);
  // The dated status: NASA's blog, 10 September 2026 (the same post):
  // "Parker Solar Probe will remain in this orbit around the Sun".
  expect(page).toContain("In September 2026 NASA reported that the probe was still on that final orbit and would stay on it. That means a dive through the corona about four times a year. On JPL's path it crawls at the far end and sprints at the near end, <strong>sixteen times faster</strong>.");
  expect(page).toContain("<h2>Round again, every 88 days</h2>");
  // Past the end of JPL's path the figures hold its last day and say so.
  const late = flight.live(Date.parse("2031-06-01T00:00Z"));
  expect(late.ended).toBe(true);
  expect(late.day).toBe(flight.lastDay);
  expect(late.next).toBeNull();
  expect(late.passes).toBe(perihelia.length);
  expect(script).toContain("'JPL’s planned path for the spacecraft ends on ' + lastDate + '. These figures are for that day.'");
  expect(script).toContain("now.next ? formatDate(now.next.ms) + ' <small>· in ' + countdown(now.next.inDays) + '</small>' : 'Not in JPL’s path'");
  // Before launch it holds the first.
  expect(flight.live(Date.parse("2018-01-01T00:00Z")).day).toBe(flight.firstDay);
});

test("every chapter in the markup has a rail link and a known set, and the dated ones a date", () => {
  const chapters = [...page.matchAll(/<section class="chapter[^"]*" id="([^"]+)" data-stage="([^"]+)">/g)];
  expect(chapters.map((m) => m[1])).toEqual(["hero", "craft", "shield", "launch", "spiral", "corona", "tighter", "venus", "closest", "found", "today", "future"]);
  const sets = ["craft", "system", "venus", "corona", "sun", "wind"];
  for (const [, id, stage] of chapters) {
    expect(sets, `${id} names an unknown set`).toContain(stage);
    expect(page, `no rail link for ${id}`).toContain(`<a href="#${id}">`);
    expect(script, `no scene for ${id}`).toMatch(new RegExp(`\\b${id}: [{l]`));
  }
  for (const set of sets) expect(script).toMatch(new RegExp(`\\b${set}: \\[`));
  const stageOf = Object.fromEntries(chapters.map((m) => [m[1], m[2]]));
  // Each close-up is a set of its own, so the cut into and out of it is hidden.
  expect([stageOf.corona, stageOf.venus, stageOf.closest, stageOf.found]).toEqual(["corona", "venus", "sun", "wind"]);
  // The drawing of the field has no date, so its chapter has no clock.
  const dated = chapters.filter((m) => m[2] !== "craft" && m[1] !== "found").map((m) => m[1]);
  expect(Object.keys(chapterDay)).toEqual(dated);
  expect(script).toContain("found: { play: wind.play, clock: false,");
  const kicker = (id: string) => page.slice(page.indexOf(`id="${id}"`)).match(/<div class="card-kicker">([^<]+)</)![1];
  expect(kicker("launch")).toBe(longDate(DAYS.launch));
  expect(kicker("corona")).toBe(`${longDate(DAYS.corona)} · The corona`);
  expect(kicker("venus")).toBe(`${longDate(DAYS.lastVenus)} · Venus`);
  expect(kicker("closest")).toBe(`${longDate(DAYS.closest)} · The Sun`);
  // The timeline under the story lists the same dates.
  for (const day of [DAYS.launch, DAYS.venus[0], DAYS.record, DAYS.perihelia[0], DAYS.corona, DAYS.lastVenus, DAYS.closest]) {
    expect(page).toContain(`<time datetime="${iso(day).slice(0, 10)}">${longDate(day)}</time>`);
  }
  expect(page.split("<time datetime=").length - 1).toBe(7);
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
  // The launch chapter reaches the first Venus flyby, the record and the
  // first close pass.
  expect(chapterDay.launch(1)).toBeGreaterThan(DAYS.perihelia[0]);
  expect(chapterDay.spiral(0)).toBe(chapterDay.launch(1));
  expect(chapterDay.spiral(1)).toBeLessThan(chapterDay.corona(0));
  expect(chapterDay.tighter(0)).toBeGreaterThan(chapterDay.corona(1));
  expect(chapterDay.tighter(1)).toBeLessThan(chapterDay.venus(0));
  expect(chapterDay.closest(0)).toBeGreaterThan(chapterDay.venus(1));
  expect(chapterDay.today(0)).toBeGreaterThan(chapterDay.closest(1));
  expect(chapterDay.today(0)).toBeLessThanOrEqual(flight.lastDay);
});

test("the Sun and the shield are drawn as the page says", () => {
  // The Sun's equator leans about seven degrees from the plane of the planets.
  expect(Math.round(Math.acos(equatorialToEcliptic(SUN.pole[0], SUN.pole[1])[2]) * 180 / Math.PI)).toBe(7);
  expect(SUN.radiusKm).toBe(695700);
  expect(script).toContain("kit.E(equatorialToEcliptic(SUN.pole[0], SUN.pole[1])).normalize()");
  // What is drawn rather than measured is said to be, on the page and beside
  // the assets.
  expect(page).toContain("<strong>Drawn, not measured.</strong> The Sun's glowing surface, the streamers of its corona, the wavy edge of the corona, the kinked lines in \"What it found\", the tube of shadow behind the heat shield and the thin glow round Venus are illustrations.");
  // And each card whose scene shows a drawing says so in its own words, for
  // a reader who never opens the note.
  const card = (id: string) => page.slice(page.indexOf(`<section class="chapter`, page.indexOf(`id="${id}"`) - 60), page.indexOf("</section>", page.indexOf(`id="${id}"`)));
  expect(card("shield")).toContain("The faint tube behind the shield here is a drawing of that shadow.");
  expect(card("corona")).toContain("On this page only the probe's path is measured: the Sun, its glow and the wavy edge are drawings.");
  expect(card("closest")).toContain("The Sun drawn here is an illustration.");
  expect(card("found")).toContain("The lines on this page are a drawing of the idea, not a measurement.");
  expect(script).toContain("'Edge of the shadow · a drawing'");
  // Nothing about the drawings is said only beside the assets.
  expect(page).toContain("The shadow is drawn as a straight tube; the real one narrows very slightly, because the Sun is not a point.");
  expect(page).toContain("The camera is left out of the picker because the model does not say which piece it is.");
  expect(page).toContain("It is not exact in every measurement, and its solar panels are always drawn spread out.");
  expect(script).toContain("'A drawing, not a measurement'");
  for (const heading of ["**The Sun's surface** is a shader", "**The corona** is a shader", "**The edge of the corona**", "**The field lines and switchbacks**", "**The shadow tube**"]) expect(readme).toContain(heading);
  // The studio's Sun is dead ahead of the shield, which faces the model's +Z.
  expect(script).toContain("craft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunward);");
  expect(script).toContain("studio: { sun: craft.sunward.clone().multiplyScalar(40).toArray(),");
  // The shield's numbers are the mission's estimates, in degrees Fahrenheit.
  // At the closest passes: "around 1,800 F (980 C)"
  // (https://www.jhuapl.edu/news/news-releases/241227-parker-closest-approach)
  // and "between 1,600 to 1,700 F (870 to 930 C)"
  // (https://science.nasa.gov/blogs/parker-solar-probe/2025/06/23/parker-solar-probe-completes-24th-close-approach-to-sun/).
  // Built for: "about 2,500 degrees Fahrenheit (about 1,400 degrees
  // Celsius)", and behind it "a comfortable 85 F (30 C)"
  // (https://www.nasa.gov/solar-system/traveling-to-the-sun-why-wont-parker-solar-probe-melt/),
  // which also compares the shield with lava at "700 and 1,200 C".
  const celsius = (f: number) => (f - 32) / 1.8;
  for (const f of [1600, 1700, 1800]) {
    expect(celsius(f)).toBeLessThan(1000);
    expect(celsius(f)).toBeGreaterThan(850);
    expect(celsius(f)).toBeGreaterThan(700);
    expect(celsius(f)).toBeLessThan(1200);
  }
  expect(Math.round(celsius(2500) / 100) * 100).toBe(1400);
  expect(Math.round(celsius(2600) / 100) * 100).toBe(1400);
  expect(Math.round(celsius(85) / 10) * 10).toBe(30);
  expect(page).toContain('<span class="stat-label">Sun-facing side</span><span class="stat-value">nearly 1,000 °C</span>');
  expect(page).toContain('<span class="stat-label">Just behind it</span><span class="stat-value">about 30 °C</span>');
  expect(page).toContain("These are the mission's own estimates for the closest passes. The front is as hot as lava. The shield was built to take about 1,400 °C, and it is only 11.4 centimetres thick");
  expect(readme).toContain('Expected at the closest passes: "around 1,800 F (980 C)" (APL, December 2024)');
  // The real corona can be seen without an eclipse, with the right
  // instrument (https://spaceplace.nasa.gov/sun-corona/en/: "difficult to
  // see without using special instruments. However, the corona can be
  // viewed during a total solar eclipse").
  expect(page).toContain("without special instruments, you can only see it during a total eclipse of the Sun.");
  expect(page).not.toContain("you can only see the real one during a total eclipse");
  // The shield and the Sun: NASA's words are that the spacecraft will
  // "align the thermal protection shield to face" the Sun and "correct its
  // position to keep the sensors, and the rest of the instruments, safely
  // protected" (the "why won't it melt" page). The page says that and does
  // not say "always".
  expect(page).toContain("The spacecraft keeps its shield turned to the Sun and rides in the shadow, like someone walking behind an umbrella.");
  expect(page).toContain("The spacecraft keeps a heat shield 11.4 centimetres thick turned to the Sun, and nearly everything else hides in its shadow at about room temperature.");
  expect(page).not.toMatch(/always (turned|faces)|small car/);
});

test("the spacecraft model has every part the page names, and its stills", () => {
  const glb = readFileSync(root + ASSETS + "parker-solar-probe.glb");
  expect(glb.toString("utf8", 0, 4)).toBe("glTF");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  const names = json.nodes.map((node: { name?: string }) => node.name);
  expect(PARTS.map((part) => part.key)).toEqual(["HeatShield", "SolarProbeCup", "SolarArrays", "CoolingSystem", "ElectricAntennas", "MagnetometerBoom", "HighGainAntenna", "Bus"]);
  // Every part the picker offers is named and placed in Johns Hopkins APL's
  // two labelled pictures of the spacecraft
  // (https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsAntiRamFacing080218.jpg:
  // "Thermal Protection System", "Solar Probe Cup (SPC)", "Solar Array
  // Cooling System", "High Gain Antenna", "Solar Array Wings (2)";
  // https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsRamFacing080218.jpg:
  // "FIELDS Antenna (4)", "FIELDS Magnetometers (3)"), and its anchor in
  // the model sits where they put it. Metres; the shield faces +Z.
  const anchor = Object.fromEntries(json.nodes.filter((node: { name: string }) => node.name.startsWith("Hotspot_"))
    .map((node: { name: string; translation: number[] }) => [node.name.slice(8), node.translation]));
  const off = (p: number[]) => Math.hypot(p[0], p[1]);
  // The shield: the disc at the front, about 2.3 m across (APL).
  const SHIELD_RADIUS = 1.15, shieldZ = anchor.HeatShield[2];
  expect(shieldZ).toBeGreaterThan(1.5);
  expect(off(anchor.HeatShield)).toBeLessThan(SHIELD_RADIUS);
  for (const key of Object.keys(anchor)) expect(anchor[key][2], key).toBeLessThanOrEqual(shieldZ + 0.05);
  // The cup: level with the shield and just past its rim.
  expect(Math.abs(anchor.SolarProbeCup[2] - shieldZ)).toBeLessThan(0.2);
  expect(off(anchor.SolarProbeCup)).toBeGreaterThan(SHIELD_RADIUS);
  expect(off(anchor.SolarProbeCup)).toBeLessThan(SHIELD_RADIUS + 0.4);
  // The antennas: from the shield's rim, far out to the side.
  expect(Math.abs(anchor.ElectricAntennas[2] - shieldZ)).toBeLessThan(0.3);
  expect(off(anchor.ElectricAntennas)).toBeGreaterThan(SHIELD_RADIUS * 2);
  // The cooling system: the cone between the shield and the body.
  expect(anchor.CoolingSystem[2]).toBeLessThan(shieldZ - 0.3);
  expect(anchor.CoolingSystem[2]).toBeGreaterThan(anchor.SolarArrays[2]);
  expect(off(anchor.CoolingSystem)).toBeLessThan(SHIELD_RADIUS);
  // The solar panels: two wings out to the sides of the body.
  expect(off(anchor.SolarArrays)).toBeGreaterThan(SHIELD_RADIUS);
  expect(anchor.SolarArrays[2]).toBeLessThan(1);
  // The boom: on the axis, trailing far behind everything else.
  expect(anchor.MagnetometerBoom[2]).toBe(Math.min(...Object.values(anchor).map((p) => (p as number[])[2])));
  expect(anchor.MagnetometerBoom[2]).toBeLessThan(-2);
  expect(off(anchor.MagnetometerBoom)).toBeLessThan(0.3);
  // The dish: on the side of the body, the same side as the cup.
  expect(off(anchor.HighGainAntenna)).toBeLessThan(SHIELD_RADIUS);
  expect(anchor.HighGainAntenna[2]).toBeLessThan(anchor.SolarArrays[2]);
  expect(anchor.HighGainAntenna[1] * anchor.SolarProbeCup[1]).toBeGreaterThan(0);
  // The body: behind the cooling system, what the rest is fixed to.
  expect(anchor.Bus[2]).toBeLessThan(anchor.CoolingSystem[2]);
  expect(off(anchor.Bus)).toBeLessThan(SHIELD_RADIUS);
  // The camera is not offered. The pictures show it on the side facing
  // the direction of travel and the dish on the side facing away; the
  // model's `WISPR` piece is beside the dish, so it cannot be shown to be
  // the camera.
  expect(names).toContain("WISPR");
  expect(Math.hypot(...anchor.WISPR.map((v: number, k: number) => v - anchor.HighGainAntenna[k]))).toBeLessThan(0.5);
  expect(PARTS.some((part) => /WISPR|camera/i.test(part.key + part.label + part.title + part.text))).toBe(false);
  const tool = readFileSync(new URL("./tools/build-parker-solar-probe-model.py", import.meta.url), "utf8");
  for (const part of PARTS) {
    expect(names, `model has no ${part.key}`).toContain(part.key);
    expect(names, `model has no label anchor for ${part.key}`).toContain(`Hotspot_${part.key}`);
    expect(readme).toContain("| `" + part.key + "` |");
    expect(tool).toContain(`'${part.key}'`);
    expect(part.text.length, part.key).toBeGreaterThan(80);
  }
  expect(names).toHaveLength((PARTS.length + 1) * 2);
  // Meshopt-packed like the planet models, in line with the other spacecraft.
  expect(json.extensionsRequired).toContain("EXT_meshopt_compression");
  expect(glb.length).toBeLessThan(700 * 1024);
  // Each texture once, as WebP.
  expect(json.images.map((image: { name: string }) => image.name).sort()).toEqual(["PSP_Diff", "foil_antenna_n", "foil_n"]);
  for (const image of json.images) expect(image.mimeType).toBe("image/webp");
  // The page gives the foil and bare metal a sky to reflect, by material name.
  const materials = json.materials.map((material: { name: string }) => material.name);
  for (const name of ["foil_silver", "foil_antenna", "base_metal"]) expect(materials).toContain(name);
  expect(script).toContain("!/^(foil_|base_metal)/.test(node.material.name)");
  expect(script).toContain("kit.loadModel(ASSETS + 'parker-solar-probe.glb'");
  // Source, credit and what was changed are on record.
  expect(readme).toContain("https://science.nasa.gov/resource/parker-solar-probe-3d-model/");
  expect(readme).toContain("d161bfdbff2d768d2d2ef6401312a1c1e573443e26dc937aa0c67557991bb88c");
  expect(readme).toContain("NASA Visualization Technology Applications and Development (VTAD)");
  expect(readme).toContain("tools/build-parker-solar-probe-model.py");
  expect(readme).toContain("Not rescaled.");
  expect(readme).toContain("**The page does not offer `WISPR` as a part.**");
  // What the cards say about the hardware is the mission's own account.
  // Johns Hopkins APL (https://parkersolarprobe.jhuapl.edu/Spacecraft/index.php):
  // launch mass "about 1,400 pounds (635 kilograms)"; shield "160 pounds (73
  // kilograms)", "a little over 4.5 inches (11.4 centimeters) thick", "about
  // 7.5 feet (2.3 meters)" across; spacecraft "about 9.8 feet (3 meters)
  // tall and about 3.3 feet (1 meter) in diameter"; arrays "about 3.7 feet
  // (1.1 meters) long". NASA
  // (https://science.nasa.gov/mission/parker-solar-probe/): "1,510 pounds
  // (685 kilograms) at launch". The page's "less than 700" holds for both.
  for (const kg of [635, 685]) expect(kg).toBeLessThan(700);
  expect(page).toContain("Parker Solar Probe is about three metres tall and weighed less than 700 kilograms at launch");
  const part = (key: string) => PARTS.find((part) => part.key === key)!.text;
  // NASA gives the shield as "8 feet (2.4 meters) in diameter", APL as
  // about 2.3: "more than two metres" is what both support.
  expect(part("HeatShield")).toContain("more than two metres across and 11.4 centimetres thick");
  expect(part("HeatShield")).toContain("73 kilograms");
  expect(part("SolarArrays")).toContain("Each is about 1.1 metres long.");
  expect(part("Bus")).toContain("About a metre across");
  expect(part("Bus")).toContain("Small sensors on the body, along the edge of the shield’s shadow, watch for sunlight.");
  expect(part("CoolingSystem")).toContain("The dark cone just behind the shield keeps the solar panels cool. It has pumps, radiators and about a gallon of water, 3.7 litres");
  // NASA, "Why won't it melt?"
  // (https://www.nasa.gov/solar-system/traveling-to-the-sun-why-wont-parker-solar-probe-melt/):
  // "About a gallon (3.7 liters) of deionized water"; "Poking out over the
  // heat shield, the Solar Probe Cup is one of two instruments on Parker
  // Solar Probe that will not be protected by the heat shield"; its grids
  // "are made from tungsten, a metal with the highest known melting point
  // of 6,192 F (3,422 C)"; "the solar arrays retract behind the heat
  // shield's shadow, leaving only a small segment exposed".

  expect(part("SolarProbeCup")).toContain("One of only two instruments that peek over the shield, out in the full glare of the Sun.");
  expect(part("SolarProbeCup")).toContain("3,422 °C");
  expect(Math.round(celsiusOf(6192))).toBe(3422);
  expect(part("SolarProbeCup")).not.toMatch(/behind|hidden|far hotter than the cup ever gets/);
  expect(part("SolarArrays")).toContain("only a small part of each still catches the Sun");
  // NASA's instruments page
  // (https://science.nasa.gov/mission/parker-solar-probe/parker-solar-probe-instruments/):
  // "five antennas, four of which stick out beyond the spacecraft's heat
  // shield and into the sunlight"; "A trio of magnetometers"; WISPR "is the
  // only imaging instrument aboard", "About the size of a shoebox".
  expect(part("ElectricAntennas")).toContain("Four thin rods that stick out past the edge of the shield into full sunlight.");
  expect(part("MagnetometerBoom")).toContain("A long arm trailing behind, with three magnetic sensors along it.");
  // Stills, within the same budgets as the other missions'.
  const cover = readFileSync(root + ASSETS + "og-cover.png");
  expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(cover.length).toBeGreaterThan(10000);
  expect(cover.length).toBeLessThan(500 * 1024);
  for (const [still, limit] of [["poster.webp", 180], ["poster-800.webp", 60]] as const) {
    expect(statSync(root + ASSETS + still).size).toBeGreaterThan(10000);
    expect(statSync(root + ASSETS + still).size).toBeLessThan(limit * 1024);
  }
  expect(page).toContain("--mission-poster: url('/assets/missions/parker-solar-probe/poster.webp')");
  expect(page).toContain("--mission-poster: url('/assets/missions/parker-solar-probe/poster-800.webp')");
  expect(page).toContain('<meta property="og:image" content="https://tinyastronomer.com/assets/missions/parker-solar-probe/og-cover.png">');
});

test("what it found, and the guide's sums, are what the sources say", () => {
  // NASA, 4 December 2019
  // (https://www.nasa.gov/solar-system/nasas-parker-solar-probe-sheds-new-light-on-the-sun/):
  // switchbacks "last anywhere from a few seconds to several minutes", "the
  // magnetic field whips back on itself until it is pointed almost directly
  // back at the Sun"; "Observed near Earth, the solar wind is a relatively
  // uniform flow of plasma"; the probe "was able to observe the solar wind
  // while it was still rotating"; "Scientists have long suspected that,
  // close to the Sun, this dust would be heated to high temperatures by
  // powerful sunlight, turning it into a gas", and its camera "saw the
  // cosmic dust begin to thin out".
  expect(page).toContain("Seen from near Earth the wind looks fairly even. The lines on this page are a drawing of the idea, not a measurement. Close to the Sun the probe found the field full of <strong>switchbacks</strong>: sudden zigzags where the field flips round until it points almost straight back at the Sun, for seconds or minutes at a time.");
  expect(page).toContain("starts to thin out near the Sun, where scientists had long expected sunlight to be hot enough to turn dust to gas.");
  // NASA, 14 December 2021
  // (https://www.nasa.gov/solar-system/nasa-enters-the-solar-atmosphere-for-the-first-time-bringing-new-discoveries/):
  // "close enough to identify one place where they originate: the solar
  // surface", "magnetic funnels that emerge from the photosphere"; and how
  // they form is still argued over. One place, not the only one.
  expect(page).toContain("it traced them down to one place they start: funnels of magnetism rising from the Sun's visible surface. How they are made is still being worked out.");
  expect(page).not.toContain("traced them down to where they start");
  // The same page: inside the pseudostreamer "the conditions quieted,
  // particles slowed", "like flying into the eye of a storm", and "For the
  // first time, the spacecraft found itself in a region where the magnetic
  // fields were strong enough to dominate the movement of particles there".
  expect(page).toContain("Deep inside it crossed a calm patch, like the eye of a storm. The particles slowed, and for the first time the Sun's <strong>magnetism</strong>, not the wind, was in charge of how they moved.");
  // NASA, 9 February 2022
  // (https://www.nasa.gov/solar-system/parker-solar-probe-captures-its-first-images-of-venus-surface-in-visible-light-confirmed/):
  // "The first WISPR images of Venus were taken in July 2020", when "WISPR
  // also saw through to the surface", "a faint glow" on the night side from
  // ground "so hot that the rocky surface of Venus is visibly glowing".
  expect(iso(flybys[2].day).slice(0, 7)).toBe("2020-07");
  expect(page).toContain("Flying past the night side of Venus in 2020, the probe's camera saw the planet's <strong>surface glowing</strong> faintly through the clouds: ground so hot it shines.");
  // NASA, 8 August 2018
  // (https://www.nasa.gov/solar-system/its-surprisingly-hard-to-go-to-the-sun/):
  // "It takes 55 times more energy to go to the Sun than it does to go to
  // Mars", and Earth moves "about 67,000 miles per hour", which is 30 km/s.
  expect(page).toContain("It takes 55 times more energy to reach the Sun than to reach Mars.");
  expect(Math.round(67000 * 1.609344 / 3600)).toBe(30);
  // "seven flybys of Venus over six years"
  expect(Math.round((flybys[6].day - flybys[0].day) / 365.25)).toBe(6);
  expect(page).toContain("NASA says it takes 55 times more energy to reach the Sun than to reach Mars. Why should falling inward be so hard?");
  expect(page).not.toContain("Pluto");
  // How a flyby changes speed: NASA's gravity assist primer
  // (https://science.nasa.gov/learn/basics-of-space-flight/primer/): the
  // Voyagers' path "brought it close behind Jupiter in its solar orbit" for
  // "a trajectory boost", and "the Galileo spacecraft decreased its energy
  // ... with a gravity assist flyby in front of the Jovian moon Io".
  expect(page).toContain("The Voyagers passed close behind Jupiter as it moved round the Sun, and Jupiter flung them on, faster. A spacecraft that crosses in front of a moving world loses speed instead.");
  // The young wind turning with the Sun is given in NASA's own picture:
  // "like children riding on a playground park carousel".
  expect(page).toContain("like children riding a roundabout before they jump off");
  // The teacher box cites only standards whose wording fits.
  // https://www.nextgenscience.org/pe/ms-ess1-2-earths-place-universe:
  // "Develop and use a model to describe the role of gravity in the motions
  // within galaxies and the solar system."
  // https://www.nextgenscience.org/pe/ms-ps3-3-energy: "Apply scientific
  // principles to design, construct, and test a device that either
  // minimizes or maximizes thermal energy transfer."
  // MS-PS2-4 is about gravity depending on the masses of objects, which
  // this page does not teach, so it is not cited.
  expect(page).toContain("<dd>NGSS MS-ESS1-2, MS-PS3-3</dd>");
  expect(page).not.toContain("MS-PS2-4");
  expect(page).not.toContain("Swing a ball");
  // The solar wind: "an average speed of 0.87 million miles per hour (1.4
  // million km/hour)"
  // (https://science.nasa.gov/science-news/sciencecasts/effects-of-the-solar-wind).
  expect(1.4e6).toBeGreaterThan(1e6);
  expect(page).toContain("at more than a million kilometres an hour");
  // "Light takes about eight minutes to cross from the Sun to Earth"
  expect(Math.round(AU_KM / LIGHT_KM_PER_SEC / 60)).toBe(8);
  expect(page).toContain("Light takes about eight minutes to cross from the Sun to Earth");
});

test("the page is silent, names no one, and says where its facts come from", () => {
  // No recording under a licence that could be checked, so there is no sound.
  expect(page).not.toMatch(/sound-toggle|sound-start|clip-box|<audio|autoplay/i);
  expect(script).not.toContain("mission-audio");
  expect(readme).toContain("## Sound There is none.");
  expect(page).toContain("<strong>No sound.</strong> This page plays nothing.");
  // Credit goes to organisations, not to people: the mission's name is the
  // only place its namesake appears.
  for (const text of [page, ...PARTS.map((part) => part.text + part.title)]) {
    expect(text.replace(/Parker Solar Probe/g, "")).not.toMatch(/Parker|Eugene|Raouafi|Bale|Kasper|McComas|Howard|Fox|Principal Investigator|named (after|for)/);
  }
  for (const source of [
    "https://ssd.jpl.nasa.gov/horizons/", "https://ssd.jpl.nasa.gov/planets/approx_pos.html", "https://science.nasa.gov/mission/parker-solar-probe/",
    "https://parkersolarprobe.jhuapl.edu/Spacecraft/index.php",
    "https://www.nasa.gov/solar-system/its-surprisingly-hard-to-go-to-the-sun/",
    "https://www.nasa.gov/solar-system/traveling-to-the-sun-why-wont-parker-solar-probe-melt/",
    "https://www.nasa.gov/solar-system/parker-solar-probe-breaks-record-becomes-closest-spacecraft-to-sun/",
    "https://www.nasa.gov/solar-system/nasas-parker-solar-probe-sheds-new-light-on-the-sun/",
    "https://www.nasa.gov/solar-system/nasa-enters-the-solar-atmosphere-for-the-first-time-bringing-new-discoveries/",
    "https://www.nasa.gov/solar-system/parker-solar-probe-captures-its-first-images-of-venus-surface-in-visible-light-confirmed/",
    "https://science.nasa.gov/blogs/parker-solar-probe/2024/12/27/nasas-parker-solar-probe-reports-successful-closest-approach-to-sun/",
    "https://science.nasa.gov/blogs/parker-solar-probe/",
    "https://www.jhuapl.edu/news/news-releases/241108-venus-gravity-assist-7",
    "https://science.nasa.gov/science-research/heliophysics/nasas-parker-solar-probe-makes-history-with-closest-pass-to-sun/",
    "https://science.nasa.gov/mission/parker-solar-probe/parker-solar-probe-instruments/",
    "https://doi.org/10.1103/PhysRevLett.127.255101",
    "https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsRamFacing080218.jpg",
    "https://parkersolarprobe.jhuapl.edu/Spacecraft/PSP_InstrumentsAntiRamFacing080218.jpg",
    "https://science.nasa.gov/science-research/heliophysics/final-venus-flyby-for-nasas-parker-solar-probe-queues-closest-sun-pass/",
    "https://science.nasa.gov/blogs/parker-solar-probe/2024/12/20/parker-solar-probe-begins-record-setting-closest-approach-to-the-sun/",
    "https://science.nasa.gov/blogs/parker-solar-probe/2025/06/23/parker-solar-probe-completes-24th-close-approach-to-sun/",
    "https://science.nasa.gov/blogs/parker-solar-probe/2026/09/10/after-latest-swing-past-sun-nasas-parker-solar-probe-checks-in/",
    "https://science.nasa.gov/learn/basics-of-space-flight/primer/",
    "https://science.nasa.gov/science-news/sciencecasts/effects-of-the-solar-wind",
    "https://science.nasa.gov/sun/auroras/", "https://science.nasa.gov/sun/facts/",
    "https://nssdc.gsfc.nasa.gov/planetary/factsheet/", "https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html",
    "https://spaceplace.nasa.gov/sun-corona/en/", "https://science.nasa.gov/resource/parker-solar-probe-3d-model/",
    "https://www.nextgenscience.org/pe/ms-ess1-2-earths-place-universe", "https://www.nextgenscience.org/pe/ms-ps3-3-energy",
  ]) expect(page).toContain(`<a href="${source}">`);
  expect(page).toContain("<span>Reviewed Nov 30, 2026</span>");
  // The guide and its teacher notes.
  expect(page).toContain('<section class="guide guide-inline" id="guide" aria-labelledby="guide-title">');
  expect(page).toContain('<h3 id="guide-teach-title">For teachers</h3>');
  const description = page.match(/<meta name="description" content="([^"]+)">/)![1];
  expect(description.length).toBeGreaterThanOrEqual(110);
  expect(description.length).toBeLessThanOrEqual(160);
});

test("the page shares the mission modules under one URL each, and is reachable", () => {
  const specifiers = new Map<string, Set<string>>();
  const files = ["missions/parker-solar-probe.html", "missions/parker-solar-probe.js", "missions/parker-solar-probe-mission.js", "missions/voyager-2.js", "missions/new-horizons.js", "mission-scene.js", "mission-story.js"];
  for (const file of files) {
    for (const match of read(file).matchAll(/(?:from\s+|src=)["']((?:\.{0,2}\/)[^"'?]+\.js)(\?[^"']*)?["']/g)) {
      const url = new URL(match[1], "https://site/" + file).pathname;
      if (!specifiers.has(url)) specifiers.set(url, new Set());
      specifiers.get(url)!.add(match[2] ?? "");
    }
  }
  for (const module of ["/mission-orbits.js", "/mission-story.js", "/mission-scene.js", "/missions/parker-solar-probe-mission.js", "/missions/parker-solar-probe.js", "/planet-models.js", "/common.bundle.js"]) {
    expect([...specifiers.keys()]).toContain(module);
  }
  for (const [module, versions] of specifiers) expect([...versions], module).toHaveLength(1);
  const chromeUrl = read("common.bundle.js").match(/chrome\.js\?v=[\w-]+/)![0];
  expect(page).toContain(`src="/${chromeUrl}"`);
  // The story reads without the scene, and the page is linked both ways.
  expect(page).toContain('class="loader mission-loader"');
  expect(page).toContain('<div id="canvas-container"></div>');
  expect(page).toContain('<a class="crumb" href="/missions">');
  expect(page).toContain('<a class="foot-next" href="/#light-study">Meet the Sun in Earth &amp; Moon →</a>');
  expect(read("missions.html")).toContain('<a class="dive" id="dive-parker-solar-probe" href="/missions/parker-solar-probe">');
  expect(read("sitemap.xml")).toContain("<loc>https://tinyastronomer.com/missions/parker-solar-probe</loc>");
  expect(read("_redirects")).toContain("/missions/parker-solar-probe/     https://tinyastronomer.com/missions/parker-solar-probe 301");
});
