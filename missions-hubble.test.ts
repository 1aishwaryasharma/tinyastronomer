import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LIGHT_KM_PER_SEC, equatorialToEcliptic, sampleRows } from "./public/mission-orbits.js";
import {
  EARTH_RADIUS_KM, PARTS, TARGETS, TARGET_NAMES, VISITS, createFlight,
} from "./public/missions/hubble-mission.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const ASSETS = "assets/missions/hubble/";
const data = JSON.parse(read(ASSETS + "trajectory.json"));
const page = read("missions/hubble.html");
const script = read("missions/hubble.js");
// The README, with its line breaks flattened so a sentence can be looked for.
const readme = read(ASSETS + "README.md").replace(/\s+/g, " ");
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;
const { deploy, recent } = data.orbits;
const norm = (p: number[]) => Math.hypot(p[0], p[1], p[2]);
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const iso = (day: number) => new Date(flight.msOf(day)).toISOString();
const longDate = (day: number) => new Date(flight.msOf(day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dayOn = (utc: string) => flight.dayOf(Date.parse(utc));
const visit = (id: string) => data.visits.find((v: { id: string }) => v.id === id);

test("the orbit is JPL's record of it, and the page says what that record is", () => {
  expect(data.source).toContain("JPL Horizons");
  expect(data.source).toContain("-48");
  expect(data.source).toContain("two-line elements");
  expect(data.epoch).toBe("1990-04-24T00:00:00Z");
  for (const rows of [data.height, deploy.rows, recent.rows]) {
    for (let i = 1; i < rows.length; i++) expect(rows[i][0]).toBeGreaterThan(rows[i - 1][0]);
  }
  // Thirty days at a time from the first weeks alone to the day before the
  // build, with almost nothing left out.
  expect(data.height[0][0]).toBeLessThan(30);
  expect(data.height[1][0] - data.height[0][0]).toBe(30);
  expect(data.height.at(-1)[0]).toBeGreaterThan(dayOn("2026-11-01T00:00Z"));
  expect(data.checks.dropped).toBeLessThan(10);
  expect(data.checks.samples).toBeGreaterThan(13000);
  // Two stretches a minute apart, each more than four laps long.
  for (const orbit of [deploy, recent]) {
    expect(orbit.rows).toHaveLength(401);
    expect((orbit.rows[1][0] - orbit.rows[0][0]) * 1440).toBeCloseTo(1, 2);
    expect((orbit.rows.at(-1)[0] - orbit.rows[0][0]) * 1440 / orbit.nodeLapMinutes).toBeGreaterThan(4);
    expect(norm(orbit.sun)).toBeCloseTo(1, 4);
    expect(norm(orbit.earth.pole)).toBeCloseTo(1, 4);
    expect(dot(orbit.earth.pole, orbit.earth.prime)).toBeCloseTo(0, 4);
  }
  expect(deploy.utc).toBe("1990-04-26T12:00Z");
  expect(iso(deploy.rows[0][0])).toStartWith("1990-04-26T12:00");
  expect(recent.utc).toBe("2026-11-30T00:00Z");
  // All of it in one file a phone can afford.
  expect(statSync(root + ASSETS + "trajectory.json").size).toBeLessThan(80 * 1024);
  // The page says the same where the orbit first appears.
  expect(page).toContain('<span class="science-kind">Published orbit</span>');
  // JPL Horizons, target -48, fetched 30 Nov 2026 (https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='-48'):
  // "The trajectory here is a concatenation of publicly released JSpOC two-line elements" and
  // "HST ephemeris data can be unreliable during times of the following space shuttle servicing missions".
  expect(page).toContain("it strings together the orbit figures that the US military's space operations centre releases to the public");
  expect(page).toContain("JPL says that record can be unreliable during the five Shuttle visits.");
  expect(page).toContain("They are not NASA's own figures, and each is given for the day it names.");
  // What the README admits, the page admits: the ball-shaped Earth, the sharp shadow, the averaged chart
  // and its four dropped days, the ring's plane, the model's fit, date and shine, and the rendered still.
  for (const caveat of [
    "The Earth is drawn as a perfect ball of its true width at the equator", "Sunlight and shadow are worked out with a sharp-edged shadow; the real edge is soft.",
    "The chart of height uses thirty-day averages, and leaves out four days on which the record gives an impossible orbit.",
    "The faint ring for 1990 is drawn in the 2026 orbit, to show the height only.",
    "sorted into eight parts for this page by matching its pieces to NASA's labelled diagram",
    "its length and width are within a tenth of NASA's figures", "It shows Hubble as it has been since 2002, with the solar panels fitted that year, in every chapter.",
    "Its shine is drawn.", "The still picture shown while the page loads is a rendering of the model against made-up stars.",
    "It is drawn far larger than it is in the sky.", "Only the brighter stars are drawn.",
  ]) expect(page, caveat).toContain(caveat);
  expect(data.checks.dropped).toBe(4);
  expect(data.height[1][0] - data.height[0][0]).toBe(30);
  // Earth's equatorial radius: JPL Horizons, body 399, "Equ. radius, km = 6378.137".
  expect(EARTH_RADIUS_KM).toBe(6378.137);
  expect(page).not.toContain("built from the orbit measurements");
  // NASA: "Hubble was deployed" on 25 April 1990, and "Discovery and Hubble orbited Earth together for
  // about two days" (https://science.nasa.gov/mission/hubble/observatory/missions-to-hubble/deployment/).
  // The first stretch is the day after the release, not the release.
  expect(page).toContain("Two stretches of the path are drawn: 26 April 1990, the day after Hubble was let go, and 30 November 2026.");
  expect(page).toContain("These are real laps from the next day, 26 April, with Hubble flying free and the Shuttle keeping watch from a distance.");
  expect(page).not.toContain("first laps alone");
  expect(deploy.rows[0][0] - dayOn("1990-04-25T00:00Z")).toBeGreaterThan(1);
  expect(deploy.rows.at(-1)[0] - dayOn("1990-04-27T00:00Z")).toBeLessThan(0);
  expect(page).toContain("Hubble's orbit on this page is NASA/JPL's record of it, and every picture is a real one");
  const tool = readFileSync(new URL("./tools/build-hubble-trajectory.ts", import.meta.url), "utf8");
  expect(tool).toContain("a concatenation of publicly released JSpOC two-line elements");
  expect(readme).toContain("a concatenation of publicly released JSpOC two-line elements");
});

test("the first laps alone are where NASA says it was left", () => {
  // NASA: "deployed in a 380-statute-mile orbit" (https://www.nasa.gov/mission/sts-31/): 611.6 km,
  // given to the nearest ten miles, so held to within 8 km. "inclined 28.5 degrees"
  // (https://science.nasa.gov/mission/hubble/overview/about-hubble/).
  const published = 380 * 1.609344;
  expect(Math.abs(deploy.meanHeightKm - published)).toBeLessThan(8);
  expect(Math.abs(deploy.tiltDeg - 28.5)).toBeLessThan(0.1);
  expect(Math.abs(recent.tiltDeg - 28.5)).toBeLessThan(0.1);
  // Very nearly a circle: the whole swing in height is a few kilometres.
  for (const orbit of [deploy, recent]) {
    const heights = orbit.rows.map((row: number[]) => flight.heightKm(row.slice(1, 4)));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(10);
    expect(Math.min(...heights)).toBeCloseTo(orbit.lowKm, 0);
    expect(Math.max(...heights)).toBeCloseTo(orbit.highKm, 0);
  }
  // "615 km", "97 minutes", "7.6 kilometres a second: about 27,000 kilometres an hour".
  expect(Math.round(deploy.meanHeightKm)).toBe(615);
  expect(Math.round(deploy.nodeLapMinutes)).toBe(97);
  expect(deploy.kmPerSec.toFixed(1)).toBe("7.6");
  expect(Math.round(deploy.kmPerSec * 3.6) * 1000).toBe(27000);
  expect(page).toContain('<span class="stat-label">Height</span><span class="stat-value">615 <small>km</small></span>');
  expect(page).toContain('<span class="stat-label">Once round the Earth</span><span class="stat-value">97 <small>minutes</small></span>');
  expect(page).toContain("It moves at 7.6 kilometres a second: about 27,000 kilometres an hour.");
  // NASA's round figures, for no particular day: "~ 17,000 miles per hour (27,000 kilometers per hour)" and
  // "one revolution around Earth every 95 minutes" (https://science.nasa.gov/mission/hubble/overview/hubble-by-the-numbers/).
  // The page's 97 and 94 are for the two days drawn, and it says so beside NASA's 95.
  expect(Math.abs(deploy.kmPerSec * 3600 - 27000)).toBeLessThan(500);
  expect(Math.abs(deploy.nodeLapMinutes - 95)).toBeLessThan(2.5);
  expect(Math.abs(recent.nodeLapMinutes - 95)).toBeLessThan(2.5);
  expect(page).toContain("These figures are worked out from JPL's record of the orbit on 26 April 1990. Hubble is lower and quicker now, and NASA's round figure for a lap is about 95 minutes.");
  expect(page).toContain('<span class="stat-label">Once round the Earth, that day</span><span class="stat-value">94 <small>minutes</small></span>');
  // The timeline gives NASA's own figure for the release: 380 statute miles is 612 km.
  expect(page).toContain("Set free in orbit, about 610 km up.");
  expect(Math.round(published / 10) * 10).toBe(610);
  // The lap time measured on the path, equator to equator, and the one the
  // orbit's size implies, differ by the same 0.3% at both ends of the mission.
  for (const orbit of [deploy, recent]) expect(orbit.nodeLapMinutes / orbit.lapMinutes).toBeCloseTo(data.lapRatio, 3);
  // And the size read from one state overshoots the real mean distance by
  // the same six and a half kilometres.
  for (const orbit of [deploy, recent]) expect(orbit.axisKm - EARTH_RADIUS_KM - orbit.meanHeightKm).toBeCloseTo(data.axisOverKm, 0);
  expect(readme).toContain("by 6.5 km");
  // "If the Earth were a ball 22 centimetres across, Hubble would be one centimetre above its surface":
  // true of the height in JPL's record for 1990 and 2026 and of NASA's "approximately 300 miles (483 km)".
  for (const km of [deploy.meanHeightKm, recent.meanHeightKm, 483]) expect(Math.round((km / (2 * EARTH_RADIUS_KM)) * 22)).toBe(1);
  expect(page).toContain("If the Earth were a ball 22 centimetres across, Hubble would be one centimetre above its surface.");
  expect(page).toContain("How far above it should Hubble be? (About 1 cm.)</li>");
  // No football and no Moon: neither size was taken from a page fetched for this.
  expect(page).not.toMatch(/football|leather|6\.6 metres/);
});

test("fifteen sunrises a day, and thirty-five minutes of each lap in the dark", () => {
  expect(Math.round(1440 / deploy.nodeLapMinutes)).toBe(15);
  expect(Math.round(1440 / recent.nodeLapMinutes)).toBe(15);
  expect(page).toContain('<span class="stat-label">Laps a day</span><span class="stat-value"><small>about</small> 15</span>');
  expect(page).toContain("So Hubble sees about fifteen sunrises and fifteen sunsets a day.");
  // Both are arithmetic on JPL's record for one day, and the page says so.
  expect(page).toContain("Both figures are worked out from JPL's record of the orbit on 26 April 1990. The time in shadow changes through the year.");
  expect(iso(deploy.rows[0][0])).toStartWith("1990-04-26");
  expect(Math.round(flight.shadowShare("deploy") * deploy.nodeLapMinutes)).toBe(35);
  expect(page).toContain('<span class="stat-label">In Earth\'s shadow, each lap that day</span><span class="stat-value">35 <small>minutes</small></span>');
  // The shadow test itself: behind the Earth and close to its axis is dark,
  // in front or out to the side is not.
  const sun = [1, 0, 0];
  expect(flight.inShadow([-7000, 0, 0], sun)).toBe(true);
  expect(flight.inShadow([-7000, 6000, 0], sun)).toBe(true);
  expect(flight.inShadow([-7000, 6400, 0], sun)).toBe(false);
  expect(flight.inShadow([7000, 0, 0], sun)).toBe(false);
  expect(flight.inShadow([0, 7000, 0], sun)).toBe(false);
  // Each Earth chapter opens in daylight: six minutes after a sunrise.
  for (const [which, start] of [["deploy", DAYS.firstLaps], ["recent", DAYS.lastLaps]] as const) {
    const orbit = data.orbits[which];
    expect(flight.inShadow(flight.at(which, start), orbit.sun)).toBe(false);
    expect(flight.inShadow(flight.at(which, start - 7 / 1440), orbit.sun)).toBe(true);
    expect(start).toBeGreaterThan(orbit.rows[0][0]);
  }
  // The script marks sunrise and sunset where the path crosses the edge.
  expect(script).toContain("edges.push({ dot, text: after ? 'Sunset' : 'Sunrise' });");
  // The Earth is turned as it was: at noon UTC the Sun is over the Greenwich
  // meridian, give or take the quarter of an hour the Sun runs fast or slow.
  for (const orbit of [deploy, recent]) {
    const hours = Number(orbit.utc.slice(11, 13)) + Number(orbit.utc.slice(14, 16)) / 60;
    const axes = flight.earthAxes(orbit === deploy ? "deploy" : "recent", orbit.rows[0][0] + (12 - hours) / 24);
    const east = dot(orbit.sun, axes[1]), toward = dot(orbit.sun, axes[0]);
    expect(Math.abs(Math.atan2(east, toward) * 180 / Math.PI)).toBeLessThan(5);
    // And the pole leans 23.4 degrees from the pole of the Earth's orbit.
    expect(Math.acos(axes[2][2]) * 180 / Math.PI).toBeCloseTo(23.44, 1);
  }
});

test("the height history shows what the page says: sinking, and three lifts", () => {
  expect(VISITS.map((v) => v.id)).toEqual(["sm1", "sm2", "sm3a", "sm3b", "sm4"]);
  expect(data.visits.map((v: { id: string }) => v.id)).toEqual(VISITS.map((v) => v.id));
  expect(data.visits.map((v: { name: string }) => v.name)).toEqual(["1", "2", "3A", "3B", "4"]);
  // NASA's dates: 2 Dec 1993, 11 Feb 1997, 19 Dec 1999, 1 Mar 2002, 11 May 2009.
  for (const v of VISITS) {
    expect(visit(v.id).day).toBe(flight.dayOn(...(v.from as [number, number, number])));
    expect(visit(v.id).endDay).toBe(flight.dayOn(...(v.to as [number, number, number])));
    expect(DAYS[v.id]).toBe(visit(v.id).day);
  }
  expect(VISITS.map((v) => v.from.join("-"))).toEqual(["1993-12-2", "1997-2-11", "1999-12-19", "2002-3-1", "2009-5-11"]);
  expect(VISITS.map((v) => v.shuttle)).toEqual(["Endeavour", "Discovery", "Discovery", "Columbia", "Atlantis"]);
  // JPL's record shows a rise at visits 1, 2 and 3B and none at 3A and 4, and the page says that and no
  // more: the record is one JPL calls unreliable during the visits, and NASA gives figures for only two.
  for (const id of ["sm1", "sm2", "sm3b"]) expect(visit(id).liftKm).toBeGreaterThan(3);
  for (const id of ["sm3a", "sm4"]) expect(visit(id).liftKm).toBeLessThanOrEqual(0);
  expect(page).toContain("It rises at the visits by astronauts in 1993, 1997 and 2002, and not at those in 1999 and 2009.");
  expect(page).toContain("The record shows a rise at visits 1, 2 and 3B and none at 3A and 4.");
  expect(page).not.toMatch(/Three of the five|about 8, 15 and 4/);
  // NASA's own figures for two. STS-61: "re-boosted to a slightly higher orbit of 321 nautical miles
  // (595 kilometers)" (https://www.nasa.gov/mission/sts-61/). STS-82: "reboost the telescope's orbit by
  // eight nautical miles" (https://www.nasa.gov/mission/sts-82/): 14.8 km. The record agrees with both.
  expect(Math.abs(visit("sm1").afterKm - 321 * 1.852)).toBeLessThan(1);
  expect(Math.abs(visit("sm2").liftKm - 8 * 1.852)).toBeLessThan(1);
  expect(page).toContain("NASA's own reports give figures for two: the Shuttle raised Hubble to 595 kilometres in 1993, and by 15 kilometres in 1997.");
  expect(Math.round(8 * 1.852)).toBe(15);
  expect(Math.round(321 * 1.852)).toBe(594);
  // "slowly for ten years and then much faster": the fall over 2010–2020 against the last five years.
  const heightOn = (utc: string) => flight.heightOn(dayOn(utc));
  const early = heightOn("2010-01-01T00:00Z") - heightOn("2020-01-01T00:00Z"), late = heightOn("2021-11-01T00:00Z") - heightOn("2026-11-01T00:00Z");
  expect(early).toBeLessThan(30);
  expect(late).toBeGreaterThan(2 * early);
  expect(page).toContain("slowly for ten years and then much faster, to 466 kilometres at the end of November 2026.");
  // "It starts near 614 kilometres and sinks to 586 by late 1993."
  expect(Math.round(data.height[0][1])).toBe(614);
  expect(Math.round(visit("sm1").beforeKm)).toBe(586);
  expect(data.checks.highestKm).toBe(data.height[0][1]);
  // Between visits it only sinks: every thirty-day rise of more than three
  // kilometres is one of the three lifts.
  const rises = data.height.slice(1).map((row: number[], i: number) => [data.height[i][0], row[1] - data.height[i][1]]).filter((rise: number[]) => rise[1] > 3);
  expect(rises.length).toBeGreaterThanOrEqual(2);
  for (const [day] of rises) expect(["sm1", "sm2", "sm3b"].some((id) => Math.abs(visit(id).day - day) < 45), `day ${day}`).toBe(true);
  // After the last visit, without a break, to 466 km at the end of November 2026.
  const since = data.height.filter((row: number[]) => row[0] > visit("sm4").endDay + 30);
  for (let i = 1; i < since.length; i++) expect(since[i][1], `day ${since[i][0]}`).toBeLessThan(since[i - 1][1] + 0.8);
  expect(Math.round(recent.meanHeightKm)).toBe(466);
  expect(Math.abs(data.height.at(-1)[1] - recent.meanHeightKm)).toBeLessThan(1);
  expect(data.checks.lowestKm).toBe(data.height.at(-1)[1]);
  expect(page).toContain("to 466 kilometres at the end of November 2026.");
  expect(page).toContain('<span class="stat-label">Height on 30 Nov 2026</span><span class="stat-value">466 <small>km</small></span>');
  // "Hubble has come down 96 kilometres since its last visit."
  expect(Math.round(visit("sm4").afterKm - recent.meanHeightKm)).toBe(96);
  expect(page).toContain("In JPL's record of its orbit, Hubble has come down 96 kilometres since its last visit.");
  // "148 kilometres higher ... each lap now takes three minutes less", "94 minutes".
  expect(Math.round(deploy.meanHeightKm - recent.meanHeightKm)).toBe(148);
  expect(Math.round(deploy.nodeLapMinutes - recent.nodeLapMinutes)).toBe(3);
  expect(Math.round(recent.nodeLapMinutes)).toBe(94);
  expect(page).toContain("The faint outer ring shows the height it started at in 1990: 148 kilometres higher, in JPL's record.");
  expect(page).toContain('<span class="stat-value">94 <small>minutes</small></span>');
  // The chart is the same rows, and the ring is one lap of the 2026 path
  // drawn that much farther out.
  expect(script).toContain("createHeightChart($('chart-height'), data.height, data.visits)");
  expect(script).toContain("const lifted = (EARTH_RADIUS_KM + deploy.orbit.meanHeightKm) / (EARTH_RADIUS_KM + recent.orbit.meanHeightKm);");
  expect(flight.heightOn(data.height[0][0])).toBe(data.height[0][1]);
  expect(readme).toContain("+8.1 km in December 1993, +14.7 km in February 1997, +3.8 km in March 2002");
});

test("no laps are counted: the years are exact, and the lap and distance figures are NASA's, dated", () => {
  // Launch: "April 24, 1990, 8:33:51 a.m. EDT" (https://www.nasa.gov/mission/sts-31/); EDT is UTC − 4.
  expect(iso(DAYS.launch)).toStartWith("1990-04-24T12:33:51");
  // The one live figure. The markup ships it for the day it names.
  const shipped = flight.live(Date.parse("2026-12-01T00:00Z"));
  expect(Object.keys(shipped)).toEqual(["years"]);
  expect(shipped.years.toFixed(1)).toBe("36.6");
  expect(shipped.years).toBeCloseTo((Date.parse("2026-12-01T00:00Z") - Date.UTC(1990, 3, 24, 12, 33, 51)) / (365.25 * 86400000), 6);
  for (const id of ["hero", "now"]) {
    expect(page).toContain(`<span class="stat-label" id="${id}-asof">In orbit, as of 1 Dec 2026</span><span class="stat-value live"><span id="${id}-years">36.6</span> <small>years</small></span>`);
    expect(script).toContain(`SPACE.setText($('${id}-asof'), 'In orbit, right now');`);
    expect(script).toContain(`SPACE.setText($('${id}-years'), now.years.toFixed(1));`);
    // NASA: "August 11, 2008 ... At 11:42:05 UTC (Coordinated Universal Time), Hubble completed its 100,000th orbit"
    // (https://science.nasa.gov/mission/hubble/overview/hubble-timeline/hubble-history-timeline-full-text/).
    // The only lap count on the page, and never touched by the script.
    expect(page).toContain(`<span class="stat-label">Finished its 100,000th lap, by NASA's count</span><span class="stat-value"><span id="${id}-laps">11 Aug 2008</span></span>`);
    expect(script).not.toContain(`${id}-laps`);
  }
  // NASA: "Distance traveled in orbit > 5 billion miles (8 billion km)", "as of 3/1/2024"
  // (https://science.nasa.gov/mission/hubble/overview/hubble-by-the-numbers/). Kept because it follows from
  // JPL's record: speed times time. The mean speed on the two stretches (1990 and 2026) bounds it, and
  // both give a little over 8 billion km from launch to that day.
  expect(page).toContain(`<span class="stat-label">Distance flown by 1 March 2024, NASA's figure</span><span class="stat-value"><small>more than</small> 8 <small>billion km</small></span>`);
  const seconds = (Date.UTC(2024, 2, 1) - Date.UTC(1990, 3, 24, 12, 33, 51)) / 1000;
  // Not assumed to lie between the two ends: the speed is worked out for every thirty days from the
  // stored height history, which covers 2024 (a circular orbit's speed is √(GM ÷ distance from Earth's
  // centre), GM = 398,600.4418 km³/s²), and summed from launch to 1 March 2024.
  const speedAt = (km: number) => Math.sqrt(398600.4418 / (EARTH_RADIUS_KM + km));
  const until = dayOn("2024-03-01T00:00Z");
  expect(data.height.some((row: number[]) => row[0] > until - 30 && row[0] < until + 30)).toBe(true);
  let flown = 0, speeds: number[] = [];
  for (let day = DAYS.launch; day < until; day += 1) {
    const v = speedAt(flight.heightOn(Math.min(Math.max(day, data.height[0][0]), data.height.at(-1)[0])));
    speeds.push(v);
    flown += v * 86400 * Math.min(1, until - day);
  }
  expect(flown / 1e9).toBeGreaterThan(8);
  expect(flown / 1e9).toBeLessThan(8.15);
  expect((flown / 1e9).toFixed(1)).toBe("8.1");
  // The formula against the speed measured on the two stretches, and every day's speed within them.
  for (const orbit of [deploy, recent]) expect(Math.abs(speedAt(orbit.meanHeightKm) - orbit.kmPerSec)).toBeLessThan(0.01);
  expect(Math.min(...speeds)).toBeGreaterThan(deploy.kmPerSec - 0.01);
  expect(Math.max(...speeds)).toBeLessThan(recent.kmPerSec);
  expect((flown / seconds).toFixed(1)).toBe("7.6");
  expect((seconds / (365.25 * 86400)).toFixed(1)).toBe("33.9");
  expect(((7.6 * seconds) / 1e9).toFixed(1)).toBe("8.1");
  expect(page).toContain("NASA says Hubble finished its 100,000th lap at 11:42 UTC on 11 August 2008. The distance is NASA's figure for 1 March 2024. It fits JPL's record: at the 7.6 kilometres a second measured there, 33.9 years of flying comes to 8.1 billion kilometres. This page does not count laps itself.");
  // NASA's "> 195,000" orbits for the same day is not on the page: it cannot be squared with the timed
  // 100,000th (95,000 laps in the days between would be about 17 a day; the record shows about 15).
  expect(page).not.toMatch(/195,000|17 laps a day/);
  expect(page).toContain("This page does not count Hubble's laps: the one count it gives, the 100,000th lap, is NASA's.");
  // Nothing counts laps or distance any more: not the data, not the code, not the page.
  expect(data.laps).toBeUndefined();
  expect(data.events.hundredThousand).toBeUndefined();
  expect(data.checks.lapsAtHundredThousand).toBeUndefined();
  const mission = read("missions/hubble-mission.js");
  const tool = readFileSync(new URL("./tools/build-hubble-trajectory.ts", import.meta.url), "utf8");
  for (const code of [script, mission]) expect(code).not.toMatch(/roundLaps|billionKm|lapsPerDay|data\.laps|now-km|now-rises/);
  expect(tool).not.toMatch(/lapRows|HUNDRED_THOUSAND|laps: /);
  expect(page).not.toMatch(/201,000|8\.7|now-km|now-rises|Sunrises a day|22 hours earlier|counted on your device/);
  const between = (Date.UTC(2024, 2, 1) - Date.UTC(2008, 7, 11, 11, 42, 5)) / 86400000;
  expect(Math.round((195000 - 100000) / between)).toBe(17);
  for (const orbit of [deploy, recent]) expect(Math.round(1440 / orbit.nodeLapMinutes)).toBe(15);
  expect(readme).toContain("**Laps: not counted.**");
  // And it never pretends to know where on the orbit the telescope is.
  expect(page).toContain("So the ring is drawn, and the telescope is not.");
  expect(page).toContain("JPL says its published orbit holds good only for days and is updated often.");
  expect(script).toContain("craft.visible = false;");
  expect(readme).toContain("The page never shows where Hubble is at this moment.");
});

test("each picture hangs at its target's real place in the sky", () => {
  expect(TARGET_NAMES).toEqual(["m100", "jupiter", "deepfield", "pillars"]);
  // Published places, each held to a hundredth of a degree. M100: 185.72859°, +15.82164° (NASA/IPAC
  // Extragalactic Database, https://ned.ipac.caltech.edu/, "MESSIER 100"; NASA's page for the picture gives
  // none). The Ultra Deep Field: 03h 32m 39.99s, −27° 48' 0.0", Fornax
  // (https://science.nasa.gov/asset/hubble/the-hubble-ultra-deep-field/). The Pillars: 18:18:48.17,
  // −13:48:26.03, Serpens (https://science.nasa.gov/asset/webb/pillars-of-creation-hubble-and-webb-images-side-by-side/).
  const hms = (h: number, m: number, s: number) => (h + m / 60 + s / 3600) * 15;
  const dms = (d: number, m: number, s: number) => d + m / 60 + s / 3600;
  expect(Math.abs(TARGETS.m100.ra * 15 - 185.72859)).toBeLessThan(0.01);
  expect(Math.abs(TARGETS.m100.dec - 15.82164)).toBeLessThan(0.01);
  expect(Math.abs(TARGETS.deepfield.ra * 15 - hms(3, 32, 39.99))).toBeLessThan(0.01);
  expect(Math.abs(TARGETS.deepfield.dec + dms(27, 48, 0))).toBeLessThan(0.01);
  expect(Math.abs(TARGETS.pillars.ra * 15 - hms(18, 18, 48.17))).toBeLessThan(0.01);
  expect(Math.abs(TARGETS.pillars.dec + dms(13, 48, 26.03))).toBeLessThan(0.01);
  expect([TARGETS.m100.where, TARGETS.deepfield.where, TARGETS.pillars.where]).toEqual(["Coma Berenices", "Fornax", "Serpens"]);
  for (const name of TARGET_NAMES) {
    const direction = flight.toward(name);
    expect(norm(direction), name).toBeCloseTo(1, 4);
    if (name !== "jupiter") expect(direction).toEqual(equatorialToEcliptic(TARGETS[name].ra * 15, TARGETS[name].dec));
  }
  // Four different parts of the sky: no two within 30 degrees.
  for (const a of TARGET_NAMES) for (const b of TARGET_NAMES) if (a < b) expect(Math.acos(dot(flight.toward(a), flight.toward(b))) * 180 / Math.PI, a + " " + b).toBeGreaterThan(30);
  // Jupiter is a planet: it is where Horizons puts it on the day of the
  // picture, in the plane of the planets.
  const jupiter = data.jupiter1994;
  expect(jupiter.utc).toBe("1994-07-22T12:00Z");
  expect(Math.abs(Math.asin(jupiter.direction[2]) * 180 / Math.PI)).toBeLessThan(2);
  expect(DAYS.cometLast).toBe(dayOn("1994-07-22T12:00Z"));
  // "780 million km away", "43 minutes": JPL Horizons, Jupiter (599) from Earth's centre at
  // 1994-07-22 12:00 UTC. NASA dates the picture 22 July 1994
  // (https://science.nasa.gov/asset/hubble/bruised-jupiter-as-seen-on-last-day-of-comet-pshoemaker-levy-9-impacts/).
  expect(Math.round(jupiter.km / 1e6)).toBe(780);
  expect(Math.round(jupiter.km / LIGHT_KM_PER_SEC / 60)).toBe(43);
  expect(Math.abs(jupiter.km - 780337238)).toBeLessThan(1000);
  expect(page).toContain('<span class="stat-label">Jupiter was</span><span class="stat-value">780 <small>million km away</small></span>');
  expect(page).toContain('<span class="stat-label">Its light took</span><span class="stat-value">43 <small>minutes</small></span>');
  // No width on the sky is claimed for Jupiter, and no comparison with the Moon.
  expect(page).not.toMatch(/forty-eighth|fiftieth as wide|full Moon\. NASA/);
  expect(jupiter.arcsec).toBeUndefined();
  // "The patch is a tenth as wide as the full Moon": NASA, "just one-tenth the diameter of the full Moon"
  // (https://science.nasa.gov/missions/hubble/hubbles-deepest-view-ever-of-the-universe-unveils-earliest-galaxies/).
  expect(page).toContain("The patch is a tenth as wide as the full Moon.");
  expect(script).toContain("'A patch a tenth as wide as the full Moon', 'More than eleven days of looking'");
  // The teacher's sum follows from that tenth alone: a disc ten patches across holds π × 5² of them.
  expect(Math.round((Math.PI * 5 ** 2) / 10) * 10).toBe(80);
  // No picture's real size on the sky is stated, and nothing says how many times larger one is drawn.
  for (const name of TARGET_NAMES) expect(TARGETS[name].fieldArcmin, name).toBeUndefined();
  expect(TARGETS.jupiter.discShare).toBeUndefined();
  expect(script).not.toMatch(/enlarged|times larger|twoFigures|FULL_MOON/);
  expect(page).not.toMatch(/how much larger|times larger/);
  // The clock's date runs through the week; the distance is for the 22nd only (Jupiter drew 13 million km
  // farther off during the week), so the clock line names its day.
  expect(script).toContain("'</b> million km away on 22 July', 'the day this picture was taken'");
  // The stars round them are the site's own catalogue of real ones.
  expect(script).toContain("import { STAR_CATALOG } from '/assets/stars/catalog.js';");
  expect(existsSync(root + "assets/stars/catalog.js")).toBe(true);
  expect(script).toContain("kit.stars.points.visible = kit.stage !== 'sky';");
  expect(page).toContain("Each picture hangs at its target's real place among the real bright stars.");
  expect(page).toContain("That is not its true angle on the sky");
});

// The size of a baseline JPEG, from its frame header.
function jpegSize(bytes: Buffer) {
  for (let i = 2; i < bytes.length;) {
    const marker = bytes[i + 1], length = bytes.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc2) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
    i += 2 + length;
  }
  throw new Error("no frame header");
}

test("the pictures are NASA's releases, cut down and nothing else", () => {
  const made = JSON.parse(read(ASSETS + "pictures/pictures.json"));
  const files = readdirSync(root + ASSETS + "pictures").filter((file) => file.endsWith(".jpg")).sort();
  const wanted = TARGET_NAMES.flatMap((name) => TARGETS[name].pictures);
  expect(files).toEqual(wanted.map((name) => name + ".jpg").sort());
  expect(Object.keys(made.sizes).sort()).toEqual([...wanted].sort());
  let total = 0;
  for (const name of wanted) {
    const bytes = readFileSync(root + ASSETS + "pictures/" + name + ".jpg");
    expect(jpegSize(bytes), name).toEqual([made.sizes[name].width, made.sizes[name].height]);
    expect(bytes.length).toBe(made.sizes[name].bytes);
    expect(bytes.length, name).toBeLessThan(160 * 1024);
    total += bytes.length;
  }
  // All six within what a phone can afford, fetched a chapter ahead.
  expect(total).toBeLessThan(600 * 1024);
  expect(script).toContain("above: [() => sky.load(['m100'])]");
  expect(script).toContain("ASSETS + 'pictures/' + file + '.jpg'");
  // Each target's sheet has the shape of its pictures, and two pictures of
  // one thing are the same size, so one can fade into the other.
  for (const name of TARGET_NAMES) {
    const sizes = TARGETS[name].pictures.map((file: string) => made.sizes[file]);
    for (const size of sizes) expect(size.height / size.width, name).toBeCloseTo(TARGETS[name].aspect, 6);
    expect(new Set(sizes.map((size: { width: number; height: number }) => size.width + "x" + size.height)).size, name).toBe(1);
  }
  // The two halves of each side-by-side release are cut the same size.
  expect(made.sizes["m100-before"].frame.slice(1)).toEqual(made.sizes["m100-after"].frame.slice(1));
  expect(made.sizes["pillars-hubble"].frame.slice(1)).toEqual(made.sizes["pillars-webb"].frame.slice(1));
  // Jupiter's disc is 386 of the 430 pixels kept.
  expect(made.sizes["jupiter-1994"].frame[2]).toBe(430);
  // Sources, hashes and terms are on record, and the tool checks the hashes.
  const tool = readFileSync(new URL("./tools/build-hubble-pictures.ts", import.meta.url), "utf8");
  for (const [file, sha] of Object.entries(made.sources) as [string, string][]) {
    expect(tool).toContain(`"${file}": "${sha}"`);
    expect(readme).toContain(sha);
  }
  expect(tool).toContain("is not the file this was written against");
  for (const text of [
    "https://science.nasa.gov/asset/hubble/images-of-spiral-galaxy-m100-before-and-after-hubbles-first-servicing-mission/",
    "https://science.nasa.gov/asset/hubble/bruised-jupiter-as-seen-on-last-day-of-comet-pshoemaker-levy-9-impacts/",
    "https://science.nasa.gov/asset/hubble/the-hubble-ultra-deep-field/",
    "https://science.nasa.gov/asset/webb/pillars-of-creation-hubble-and-webb-images-side-by-side/",
    "https://www.stsci.edu/copyright", "no claim to copyright is being asserted by STScI",
    "generally are not subject to copyright in the United States",
  ]) expect(readme).toContain(text);
  // The page credits each, by organisation, on a link to NASA's page for it.
  for (const credit of [
    "M100 pictures: NASA and STScI", "Jupiter picture: NASA, ESA and the Hubble Space Telescope Comet Team",
    "Ultra Deep Field: NASA, ESA, STScI and the HUDF Team", "Pillars of Creation, both pictures: NASA, ESA, CSA, STScI and the Hubble Heritage Project",
  ]) expect(page).toContain(`">${credit}</a>`);
  // NASA: the new picture "was taken on December 31, 1993", the old "on November 27, 1993, just a few days
  // prior to the STS-61 servicing mission"; "Both Hubble images are 'raw'"; "(Image Released: January 1994)"
  // (https://science.nasa.gov/asset/hubble/pictures-of-galaxy-m100-with-hubbles-old-and-new-optics/).
  expect(page).toContain("Both pictures are Hubble's own, taken on 27 November and 31 December 1993 and cut from the side-by-side picture NASA released in January 1994. Nothing has been sharpened or blurred here.");
  expect(script).toContain("'Original camera · 27 November 1993' : 'New camera · 31 December 1993'");
  expect(script).not.toContain("First camera");
  expect(page).toContain("as one of Hubble's original cameras saw it in November 1993");
  // The flaw chapter ends two days after the blurred picture was taken, before the visit.
  expect(dayOn("1993-11-27T00:00Z")).toBeLessThan(chapterDay.flaw(1));
  expect(chapterDay.flaw(1)).toBeLessThan(DAYS.sm1);
  // The Pillars: "Sept 2014, 14 Aug 2022"; Hubble's in "visible light", Webb's "near-infrared-light".
  expect(script).toContain("mix < 0.5 ? 'September 2014' : formatDate(flight.msOf(DAYS.webb))");
  expect(iso(DAYS.webb)).toStartWith("2022-08-14");
  expect(script).toContain("mix < 0.5 ? 'Hubble · visible light' : 'Webb · infrared light'");
  // The pictures are drawn as they are: the sheet's shader does nothing but
  // fade between two and soften the edge.
  expect(script).toContain("vec3 colour = mix(texture2D(uA, vUv).rgb, texture2D(uB, vUv).rgb, uMix);");
});

test("every chapter in the markup has a rail link and a known set, and the dated ones a date", () => {
  const chapters = [...page.matchAll(/<section class="chapter[^"]*" id="([^"]+)" data-stage="([^"]+)">/g)];
  expect(chapters.map((m) => m[1])).toEqual([
    "hero", "craft", "deploy", "above", "flaw", "fix", "jupiter", "deepfield", "visits", "pillars", "taught", "old", "today", "future",
  ]);
  const stages = ["craft", "earth", "sky"];
  for (const [, id, stage] of chapters) {
    expect(stages, `${id} names an unknown set`).toContain(stage);
    expect(page, `no rail link for ${id}`).toContain(`<a href="#${id}">`);
    expect(script, `${id} has no scene`).toMatch(new RegExp(`\\b${id}: \\{`));
  }
  for (const stage of stages) expect(script).toContain(`${stage}: [`);
  const stageOf = Object.fromEntries(chapters.map((m) => [m[1], m[2]]));
  expect([stageOf.deploy, stageOf.above, stageOf.old, stageOf.today]).toEqual(["earth", "earth", "earth", "earth"]);
  expect([stageOf.flaw, stageOf.fix, stageOf.jupiter, stageOf.deepfield, stageOf.pillars, stageOf.taught]).toEqual(["sky", "sky", "sky", "sky", "sky", "sky"]);
  expect([stageOf.hero, stageOf.craft, stageOf.visits, stageOf.future]).toEqual(["craft", "craft", "craft", "craft"]);
  // The dated chapters are the ones with a real orbit or a real picture; the
  // tour of the sky at the end keeps the clock off.
  const dated = chapters.filter((m) => m[2] !== "craft" && m[1] !== "taught").map((m) => m[1]);
  expect(Object.keys(chapterDay)).toEqual(dated);
  expect(script).toMatch(/taught: \{\s+clock: false,/);
  const kicker = (id: string) => page.slice(page.indexOf(`id="${id}"`)).match(/<div class="card-kicker">([^<]+)</)![1];
  // Launched on the 24th, set free on the 25th (NASA).
  expect(kicker("deploy")).toBe("24 – 25 April 1990");
  expect(longDate(DAYS.launch)).toBe("24 April 1990");
  expect(kicker("flaw")).toBe(longDate(chapterDay.flaw(0)));
  expect(kicker("flaw")).toBe("27 June 1990");
  expect(kicker("fix")).toBe("December 1993");
  expect(iso(chapterDay.fix(0))).toStartWith("1993-12-02");
  expect(iso(chapterDay.fix(1))).toStartWith("1994-01-13");
  expect(kicker("jupiter")).toBe("16 – 22 July 1994 · Jupiter");
  expect(iso(chapterDay.jupiter(0))).toStartWith("1994-07-16");
  expect(iso(chapterDay.jupiter(1))).toStartWith("1994-07-22");
  expect(kicker("deepfield")).toBe("2003 – 2004 · Fornax");
  expect(iso(chapterDay.deepfield(0))).toStartWith("2003-09-24");
  expect(iso(chapterDay.deepfield(1))).toStartWith("2004-01-16");
  expect(kicker("pillars")).toBe("2014 and 2022 · Eagle Nebula");
  expect(iso(chapterDay.pillars(0))).toStartWith("2014-09");
  expect(iso(chapterDay.pillars(1))).toStartWith("2022-08-14");
  expect(kicker("visits")).toBe("1993 – 2009");
  // The timeline under the story lists the same dates.
  for (const day of [DAYS.launch, DAYS.flawFound, DAYS.sm1, DAYS.fixed, DAYS.cometFirst, DAYS.sm2, DAYS.sm3a, DAYS.sm3b, DAYS.deepFrom, DAYS.sm4, DAYS.oneGyro]) {
    expect(page).toContain(`<time datetime="${iso(day).slice(0, 10)}">${longDate(day)}</time>`);
  }
  expect(page).toContain('<time datetime="1990-04-25">25 April 1990</time>');
});

test("the story's clock only runs forward, from the first laps to today", () => {
  let last = 0;
  for (const [id, day] of Object.entries(chapterDay)) {
    for (let p = 0; p <= 1.0001; p += 0.02) {
      expect(day(p), `${id} at ${p.toFixed(2)}`).toBeGreaterThanOrEqual(last);
      last = day(p);
    }
  }
  // One lap, then two more, all inside the stretch of path the page has.
  expect(chapterDay.deploy(0)).toBe(DAYS.firstLaps);
  expect(chapterDay.deploy(1)).toBe(chapterDay.above(0));
  expect((chapterDay.deploy(1) - chapterDay.deploy(0)) * 1440).toBeCloseTo(deploy.nodeLapMinutes, 6);
  expect((chapterDay.above(1) - chapterDay.above(0)) * 1440).toBeCloseTo(2 * deploy.nodeLapMinutes, 6);
  expect(chapterDay.above(1)).toBeLessThan(deploy.rows.at(-1)[0]);
  expect(chapterDay.old(0)).toBe(DAYS.lastLaps);
  expect((chapterDay.old(1) - chapterDay.old(0)) * 1440).toBeCloseTo(2 * recent.nodeLapMinutes, 6);
  expect(chapterDay.old(1)).toBeLessThan(recent.rows.at(-1)[0]);
  // The flaw: from the announcement to the eve of the first visit, when the
  // blurred picture of M100 had just been taken.
  expect(chapterDay.flaw(0)).toBe(DAYS.flawFound);
  expect(iso(chapterDay.flaw(1))).toStartWith("1993-11-29");
  expect(chapterDay.fix(0)).toBe(DAYS.sm1);
  // "Two months after launch", "Seven months after the repair".
  expect(Math.round((DAYS.flawFound - DAYS.launch) / 30.44)).toBe(2);
  expect(Math.round((DAYS.cometFirst - DAYS.sm1) / 30.44)).toBe(7);
  expect(page).toContain("Two months after launch, NASA announced that Hubble could not focus.");
  expect(page).toContain("Seven months after the repair, a comet that had broken into pieces fell into Jupiter");
  expect(chapterDay.today(0)).toBeGreaterThanOrEqual(chapterDay.old(1));
  expect(chapterDay.today(0)).toBeGreaterThan(13000);
});

test("the model is NASA's telescope, with every part the page names", () => {
  const glb = readFileSync(root + ASSETS + "hubble.glb");
  expect(glb.toString("utf8", 0, 4)).toBe("glTF");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  const names = json.nodes.map((node: { name?: string }) => node.name);
  expect(PARTS.map((part) => part.key)).toEqual(["ApertureDoor", "Tube", "PrimaryMirror", "SecondaryMirror", "SolarArrays", "Antennas", "EquipmentSection", "AftShroud"]);
  const tool = readFileSync(new URL("./tools/build-hubble-model.py", import.meta.url), "utf8");
  for (const part of PARTS) {
    expect(names, `model has no ${part.key}`).toContain(part.key);
    expect(names, `model has no label anchor for ${part.key}`).toContain(`Hotspot_${part.key}`);
    expect(readme).toContain("| `" + part.key + "` |");
    expect(tool).toContain(`'${part.key}'`);
    expect(part.text.length, part.key).toBeGreaterThan(80);
  }
  expect(names).toHaveLength(PARTS.length * 2);
  // The two mirrors are inside the tube, and the page looks down it at them.
  expect(PARTS.filter((part) => part.inside).map((part) => part.key)).toEqual(["PrimaryMirror", "SecondaryMirror"]);
  expect(script).toContain("picker.parts.find((part) => part.key === picker.selected).inside");
  // The mirror in NASA's mesh is the real mirror's size: 2.4 m across.
  const mirror = json.nodes.find((node: { name: string }) => node.name === "PrimaryMirror");
  const accessor = json.accessors[json.meshes[mirror.mesh].primitives[0].attributes.POSITION];
  const scale = mirror.scale ?? [1, 1, 1];
  // The packed mesh stores positions as 16-bit shares of the node's scale.
  const unit = accessor.normalized ? 32767 : 1;
  const span = [0, 2].map((axis) => ((accessor.max[axis] - accessor.min[axis]) / unit) * scale[axis]);
  for (const width of span) expect(width).toBeCloseTo(2.4, 1);
  expect(readme).toContain("| Main mirror | 2.40 m across | 2.4 m |");
  // Meshopt-packed like the planet models.
  expect(json.extensionsRequired).toContain("EXT_meshopt_compression");
  expect(glb.length).toBeLessThan(640 * 1024);
  // The same model stands in the sky scenes: a copy, not a second download.
  expect(script).toContain("stand(model) { scope.add(model.clone(true)); }");
  expect(readdirSync(root + ASSETS).filter((file) => file.endsWith(".glb"))).toEqual(["hubble.glb"]);
  // Source, credit and what was changed are on record.
  for (const text of [
    "https://science.nasa.gov/resource/hubble-space-telescope-3d-model/", "e6a40640d6846e8f5d9438821ebe2d7de730c8dadba1cc9dfdbcc148ff1052cd",
    "11,463,124 bytes", "tools/build-hubble-model.py", "21,117 triangles", "No vertex is moved.",
  ]) expect(readme).toContain(text);
  // What the cards say about the hardware, against NASA's figures
  // (https://science.nasa.gov/mission/hubble/overview/about-hubble/ unless another page is named).
  const text = (key: string) => PARTS.find((part) => part.key === key)!.text;
  // "Primary Mirror Diameter 94.5 inches (2.4 m)", "1,825 pounds (828 kg)".
  // The optics page says "1,800 pounds (818 kg)": "more than 800" holds for both.
  expect(text("PrimaryMirror")).toContain("2.4 metres across, weighing more than 800 kilograms");
  for (const kg of [828, 818]) expect(kg).toBeGreaterThan(800);
  expect((94.5 * 0.0254).toFixed(1)).toBe("2.4");
  expect(Math.round(1825 * 0.45359237)).toBe(828);
  // "Amount of light collected by the primary mirror compared to the human eye: 40,000 times" (Hubble by the Numbers).
  expect(text("PrimaryMirror")).toContain("40,000 times as much light as a human eye");
  // "Secondary Mirror Diameter 12.2 inches (0.3 m)".
  expect(text("SecondaryMirror")).toContain("about 30 centimetres across");
  expect(Math.round(12.2 * 2.54 / 10) * 10).toBe(30);
  // "two 8 x 24.75-foot (2.44 x 7.54-meter) gallium-arsenide solar panels".
  expect(text("SolarArrays")).toContain("2.4 metres by 7.5 metres");
  expect([(8 * 0.3048).toFixed(1), (24.75 * 0.3048).toFixed(1)]).toEqual(["2.4", "7.5"]);
  // "about 5,500 watts" there, "> 5,200 watts" in Hubble by the Numbers: "more than 5,000" holds for both.
  expect(text("SolarArrays")).toContain("more than 5,000 watts");
  expect(text("SolarArrays")).not.toContain("5,500");
  for (const watts of [5500, 5200]) expect(watts).toBeGreaterThan(5000);
  // "stored in six large batteries"; "the Advanced Camera for Surveys (ACS) and new solar panels were also
  // installed" in March 2002 (design page; history timeline).
  expect(text("SolarArrays")).toContain("six batteries");
  expect(text("SolarArrays")).toContain("Astronauts fitted this pair in 2002.");
  // "Diameter (at widest point) 14 feet (4.3 m)" there; "14 feet wide (4.2 m) at the back, where the
  // scientific instruments are housed" on the design page.
  expect(text("AftShroud")).toContain("The back of the telescope, a little over 4 metres across, holds the cameras and other instruments");
  for (const metres of [4.3, 4.2, 14 * 0.3048]) { expect(metres).toBeGreaterThan(4); expect(metres).toBeLessThan(4.5); }
  // NASA's labelled diagram: "Hubble's aperture door can close, if necessary, to prevent light from the Sun
  // from entering and potentially damaging the telescope or its instruments"; "Support systems: Essential
  // support systems such as computers, batteries, gyroscopes, reaction wheels, and electronics are contained
  // in these areas" (https://science.nasa.gov/wp-content/uploads/2023/04/hstcutout-labels.gif).
  expect(text("ApertureDoor")).toContain("NASA says it can close, if necessary, to stop sunlight getting in and damaging the telescope or its instruments.");
  expect(text("EquipmentSection")).toContain("NASA’s diagram marks it “Support systems”: computers, batteries and electronics are kept here.");
  expect(text("Antennas")).toContain("These dishes send its pictures to NASA relay satellites, which pass them down to the ground.");
  // The camera removed in March 2002 was "the telescope's last original instrument"
  // (https://science.nasa.gov/mission/hubble/observatory/missions-to-hubble/).
  expect(text("AftShroud")).toContain("None of the science instruments Hubble was launched with is still aboard: astronauts took out the last of them in 2002.");
  expect(text("AftShroud")).not.toContain("for something better");
  // "the first space-based observatory specifically designed for servicing while in orbit" (design page).
  expect(text("EquipmentSection")).toContain("the first space observatory designed to be mended in orbit by astronauts, and they came five times");
  // "43.5 feet (13.2 m)", "about 27,000 pounds (12,200 kg)", "approximately the same size and weight as a school bus".
  // By the Numbers has "43 feet (13 m)".
  expect(page).toContain("Hubble is about 13 metres long and weighs about 12 tonnes. NASA calls it the size and weight of a school bus");
  for (const metres of [13.2, 13, 43.5 * 0.3048]) expect(Math.round(metres)).toBe(13);
  expect(Math.round(27000 * 0.45359237 / 1000)).toBe(12);
  // NASA's FAQs: "about the speed of a minute hand on a clock" (https://science.nasa.gov/mission/hubble/overview/faqs/).
  // Its figures for a quarter turn disagree (14 minutes, about 15, and "~1 degree per minute"), so none is given.
  expect(page).toContain("and says it turns to a new target about as fast as the minute hand of a clock.");
  expect(page).not.toMatch(/14 minutes|quarter of an hour/);
  // Each part is where NASA's labelled diagram puts it. Boxes are read from the file, in metres, +Y the open end.
  const box = (name: string) => {
    const node = json.nodes.find((n: { name: string }) => n.name === name), s = node.scale ?? [1, 1, 1], at = node.translation ?? [0, 0, 0];
    const all = json.meshes[node.mesh].primitives.map((p: { attributes: { POSITION: number } }) => json.accessors[p.attributes.POSITION]);
    const edge = (i: number, pick: (...v: number[]) => number, key: "min" | "max") => pick(...all.map((a: any) => (a[key][i] / (a.normalized ? 32767 : 1)) * s[i] + at[i]));
    return { lo: [0, 1, 2].map((i) => edge(i, Math.min, "min")), hi: [0, 1, 2].map((i) => edge(i, Math.max, "max")) };
  };
  const [door, tube, small, main, panels, dishes, ring, back] = ["ApertureDoor", "Tube", "SecondaryMirror", "PrimaryMirror", "SolarArrays", "Antennas", "EquipmentSection", "AftShroud"].map(box);
  // The door: at the open end, reaching past the tube's rim, and off to one side of the axis.
  expect(door.hi[1]).toBeGreaterThan(tube.hi[1] + 2);
  expect(door.lo[1]).toBeGreaterThan(tube.hi[1] - 1);
  expect(Math.abs((door.lo[2] + door.hi[2]) / 2)).toBeGreaterThan(0.5);
  // The tube: the long forward cylinder, from the main mirror's level to the rim.
  expect(tube.hi[1] - tube.lo[1]).toBeGreaterThan(9);
  expect(tube.lo[1]).toBeLessThan(main.lo[1]);
  // The main mirror: a thin disc 2.4 m across on the axis. The small mirror's housing: on the axis, inside
  // the tube, some metres in front of it.
  expect(main.hi[1] - main.lo[1]).toBeLessThan(0.3);
  for (const part of [main, small]) for (const axis of [0, 2]) expect(Math.abs(part.lo[axis] + part.hi[axis])).toBeLessThan(0.05);
  expect(small.lo[1] - main.hi[1]).toBeGreaterThan(3);
  expect(small.hi[1]).toBeLessThan(tube.hi[1]);
  expect(small.hi[0]).toBeLessThan(tube.hi[0]);
  // The panels: flat, far out along X. The dishes: far out along Z, at right angles to the panels.
  expect(panels.hi[0] - panels.lo[0]).toBeGreaterThan(10);
  expect(panels.hi[2] - panels.lo[2]).toBeLessThan(0.5);
  expect(dishes.hi[2] - dishes.lo[2]).toBeGreaterThan(10);
  expect(dishes.hi[0] - dishes.lo[0]).toBeLessThan(2);
  // The ring: wider than the tube, round the level of the main mirror. The back: behind the mirror.
  expect(ring.hi[0]).toBeGreaterThan(tube.hi[0]);
  expect(ring.lo[1]).toBeLessThan(main.lo[1]);
  expect(ring.hi[1]).toBeGreaterThan(main.hi[1]);
  expect(back.hi[1]).toBeLessThan(main.hi[1] + 0.3);
  expect(back.lo[1]).toBeLessThan(ring.lo[1] - 3);
  // Every label anchor is on or beside its own piece (within a metre of its box).
  for (const part of PARTS) {
    const at = json.nodes.find((n: { name: string }) => n.name === "Hotspot_" + part.key).translation, b = box(part.key);
    for (const axis of [0, 1, 2]) { expect(at[axis], part.key).toBeGreaterThan(b.lo[axis] - 1); expect(at[axis], part.key).toBeLessThan(b.hi[axis] + 1); }
  }
  // "its length and width are within a tenth of NASA's figures": 13.2 m long, 4.2 to 4.3 m across the back.
  expect(Math.abs((tube.hi[1] - back.lo[1]) / 13.2 - 1)).toBeLessThan(0.1);
  expect(Math.abs((back.hi[0] - back.lo[0]) / 4.3 - 1)).toBeLessThan(0.1);
  expect(readme).toContain("hstcutout-labels.gif");
  // Stills, within the same budgets as the other missions'.
  const cover = readFileSync(root + ASSETS + "og-cover.png");
  expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(cover.length).toBeGreaterThan(10000);
  expect(cover.length).toBeLessThan(500 * 1024);
  for (const [still, limit] of [["poster.webp", 180], ["poster-800.webp", 60]] as const) {
    expect(statSync(root + ASSETS + still).size).toBeGreaterThan(10000);
    expect(statSync(root + ASSETS + still).size).toBeLessThan(limit * 1024);
  }
  expect(page).toContain("--mission-poster: url('/assets/missions/hubble/poster.webp')");
  expect(page).toContain('<meta property="og:image" content="https://tinyastronomer.com/assets/missions/hubble/og-cover.png">');
});

test("the page names no one, makes no sound, and says where its facts come from", () => {
  const words = page.replace(/<[^>]+>/g, " ") + " " + PARTS.map((part) => part.title + " " + part.text).join(" ")
    + " " + VISITS.map((v) => v.did).join(" ") + " " + script;
  // Not the telescope's namesake, not its astronauts, not the comet's finders,
  // not the people in NASA's credit lines.
  for (const name of ["Edwin", "Spitzer", "Shoemaker", "Levy", "Musgrave", "Thornton", "Grunsfeld", "Massimino", "Sullivan", "McCandless", "Bolden", "Hester", "Beckwith", "Williams", "Riess", "Hammel", "Schmidt", "DePasquale"]) {
    expect(words, name).not.toContain(name);
  }
  expect(readme).toContain("The page names no individual");
  // No sound, and no sound controls.
  expect(page).not.toMatch(/sound-toggle|sound-start|clip-box|<audio|autoplay/i);
  expect(script).not.toContain("mountMissionSound");
  expect(existsSync(root + ASSETS + "audio")).toBe(false);
  expect(page).toContain("<p><strong>Sound.</strong> This page has no sound.</p>");
  expect(page).not.toContain("microphone");
  expect(readme).toContain("music composed from the pictures, not recordings");
  for (const source of [
    "https://ssd.jpl.nasa.gov/horizons/", "https://science.nasa.gov/mission/hubble/", "https://www.nasa.gov/mission/sts-31/",
    "https://science.nasa.gov/mission/hubble/overview/hubble-by-the-numbers/",
    "https://science.nasa.gov/mission/hubble/overview/hubble-timeline/hubble-history-timeline-full-text/",
    "https://science.nasa.gov/mission/hubble/observatory/design/optics/hubbles-mirror-flaw/",
    "https://science.nasa.gov/mission/hubble/observatory/missions-to-hubble/",
    "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-deep-fields/",
    "https://science.nasa.gov/mission/hubble/overview/faqs/", "https://science.nasa.gov/mission/hubble/observatory/hubble-vs-webb/",
  ]) expect(page, source).toContain(`<a href="${source}">`);
  expect(page.match(/Reviewed Nov 30, 2026/g)).toHaveLength(2);
  // Figures from NASA's record: each sentence with the published words it rests on.
  const N = "https://science.nasa.gov/mission/hubble/";
  const published: [string, string, string][] = [
    // [the page's words, NASA's words, where]
    ["too flat toward its edge by two thousandths of a millimetre, <strong>one fiftieth of the width of a hair</strong>",
      "off by 2 microns, or 1/50th the width of a human hair", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["One of its lenses sat 1.3 millimetres out of place", "a lens spacing error. The spacing was off by 1.3 millimeters", N + "observatory/design/optics/hubbles-mirror-flaw/"],
    ["a box the size of a large fridge", "About the size of a large refrigerator, COSTAR", N + "observatory/design/optics/hubbles-mirror-flaw/"],
    ["the galaxy M100, 56 million light-years away", "M100 is located 56 million light-years away", N + "science/explore-the-night-sky/hubble-messier-catalog/messier-100/"],
    ["Seven astronauts flew up on the Shuttle Endeavour on 2 December 1993", "December 2 to 13, 1993, aboard space shuttle Endeavour with seven astronauts", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["On 13 January 1994 NASA announced that Hubble could see.", "January 13, 1994 – Spherical aberration fixed", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["One bruise that week had a dark ring <strong>about as wide as the Earth</strong>", "The dark thick outermost ring's inner edge has a diameter of 7,460 miles (12,000 km) - about the size of the Earth",
      "https://science.nasa.gov/resource/two-comet-shoemaker-levy-9-impact-sites-on-jupiter-1994/"],
    ["It was the first time astronomers had watched one object in space crash into another.", "the first time astronomers had witnessed the collision of two astronomical objects", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["NASA says the best pictures of the bruises came from Hubble, above the air.", "The best images, though, came from Hubble", "https://science.nasa.gov/missions/hubble/how-historic-jupiter-comet-impact-led-to-planetary-defense/"],
    ["800 exposures on 400 laps of the Earth, adding up to more than <strong>eleven days</strong> of looking", "800 exposures taken over the course of 400 Hubble orbits around Earth. The total amount of exposure time was 11.3 days",
      "https://science.nasa.gov/asset/hubble/the-hubble-ultra-deep-field/"],
    ["<strong>about 10,000 galaxies</strong>", "This view of nearly 10,000 galaxies; elsewhere 'an estimated 10,000' and '10,000'", "https://science.nasa.gov/asset/hubble/the-hubble-ultra-deep-field/"],
    ["NASA says the smallest, reddest ones may date from when the universe was about 800 million years old. If so,", "The smallest, reddest galaxies may be among the most distant known, existing when the universe was just about 800 million years old", "https://science.nasa.gov/asset/hubble/the-hubble-ultra-deep-field/"],
    ["Hubble first did this in December 1995, for ten days, and found at least 1,500 galaxies. This is a deeper look, called the Ultra Deep Field.",
      "over ten consecutive days in December 1995, the image contains at least 1,500 galaxies (the deep-fields page says roughly 3,000, which is also at least 1,500)", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ['<span class="stat-label">Astronauts who flew to Hubble</span><span class="stat-value">32</span>', "Number of astronauts that flew to Hubble: 32", N + "overview/hubble-by-the-numbers/"],
    ['<span class="stat-label">Time spent on spacewalks</span><span class="stat-value">171 <small>hours</small></span>', "171 hours and 3 minutes", N + "overview/hubble-by-the-numbers/"],
    ["four or five light-years tall and 6,500 to 7,000 light-years away (NASA's pages give both figures)", "Stretching roughly 4 to 5 light-years tall ... located 7,000 light-years from Earth; the 2015 release: about 5 light-years tall, 6,500 light-years",
      N + "science/explore-the-night-sky/hubble-messier-catalog/messier-16/"],
    ["Three towers of cold gas and dust", "three giant columns of cold gas", "https://science.nasa.gov/missions/hubble/hubble-goes-high-def-to-revisit-the-iconic-pillars-of-creation/"],
    ["Hubble sees ultraviolet light, the light our eyes see, and a little infrared. Webb is built for infrared and sees far more of it.",
      "Hubble can see some infrared wavelengths, but it was optimized to see shorter ultraviolet and visible light", N + "observatory/hubble-vs-webb/"],
    ["Hubble sees ultraviolet and visible light and a little infrared, and orbits close to the Earth.", "Hubble's domain extends from the ultraviolet through the visible (which our eyes see) and into the near-infrared", N + "overview/about-hubble/"],
    ["which sees much further into infrared light than Hubble can", "Webb's deeper infrared vision (0.6 microns to 28.5 microns) ... goes beyond Hubble's infrared view", N + "observatory/hubble-vs-webb/"],
    ["ran from 10 to 20 billion years", "estimated to be between 10 billion and 20 billion years old", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["Today the age is put at about 13.8 billion years.", "Today its age is estimated to be 13.8 billion years.", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["That discovery won a Nobel Prize in 2011.", "2011 Nobel Prize in Physics ... The astronomers used Hubble data, as well as data from several ground-based telescopes", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["In 1994 astronomers using Hubble confirmed that giant black holes sit at the centres of galaxies. The evidence came from a galaxy called M87, 50 million light-years away.",
      "May 25, 1994 – Existence of supermassive black holes confirmed ... M87, located 50 million light-years away", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ['<span class="stat-value"><small>over</small> 1.7 <small>million</small></span>', "Number of observations taken: over 1,700,000", N + "overview/hubble-by-the-numbers/"],
    ['<span class="stat-value"><small>about</small> 23,000</span>', "23,000; More than 23,000; elsewhere 'almost 23,000'", N + "overview/hubble-by-the-numbers/"],
    ["Both counts are NASA's, from 2024. In all that time Hubble has looked at about one thousandth of the sky.", "These statistics reflect data as of 3/1/2024; Percentage of the sky observed: 0.1%", N + "overview/hubble-by-the-numbers/"],
    ["three of its six have failed", "Today three of the six gyros onboard Hubble have had a flex lead fail and are no longer functional", N + "observatory/design/hubble-one-gyro-mode/"],
    ["On 4 June 2024 NASA said one of the other three was giving faulty readings, so it switched Hubble to pointing with <strong>just one</strong>, keeping another in reserve.",
      "one particular gyro has increasingly returned faulty readings ... operate with only one gyro, while keeping another gyro available for future use (Jun 04, 2024)",
      "https://science.nasa.gov/missions/hubble/nasa-to-change-how-it-points-hubble-space-telescope/"],
    ["Since the Space Shuttles retired, NASA has had no way to reach Hubble to mend it.", "With the retirement of the space shuttle, there is currently no capability to service Hubble", N + "overview/faqs/"],
    ["NASA's Hubble pages, read on 30 November 2026, say its engineers believe Hubble's parts will keep working through the late 2020s and possibly into the 2030s.",
      "engineers believe that Hubble's instruments and primary spacecraft subsystems ... will continue to operate through the latter part of the 2020s and possibly into the 2030s", N + "observatory/design/"],
    ["But Hubble has no engine to hold itself up. On 30 October 2026 NASA said it is likely to fall back into the air in 2033 or 2034.",
      "Hubble does not have a propulsion system to maintain its own orbit, and analysis predicts Hubble is likely to re-enter the atmosphere in the 2033 to 2034 timeframe (Oct 30, 2026)",
      "https://science.nasa.gov/missions/hubble/nasa-explores-potential-commercial-servicing-for-hubble-telescope/"],
    ["In the same announcement NASA asked spaceflight companies what they could do first: push Hubble into a higher orbit, repair it, or steer it down safely. NASA said such a flight would need to happen by 2032.",
      "seeks commercial interest in: potentially conducting a mission to boost Hubble to a higher altitude ...; servicing Hubble ...; or performing a safe, controlled re-entry ... NASA anticipates that a mission would need to take place by 2032",
      "https://science.nasa.gov/missions/hubble/nasa-explores-potential-commercial-servicing-for-hubble-telescope/"],
    ["in June 2024 NASA switched it to pointing with only one", "June 4, to Jun 24, 2024 – NASA transitioned Hubble to operate using only one gyroscope", N + "overview/hubble-timeline/hubble-history-timeline-full-text/"],
    ["Engineers put the cure after the mirror: a new camera with the correction built into its own optics", "They redesigned WFPC2 to include internal optics that brought Hubble's blurry data into focus", N + "observatory/design/optics/hubbles-mirror-flaw/"],
    ["On 30 October 2026 NASA said that Hubble is likely to fall back into the air in 2033 or 2034, and asked spaceflight companies how it might be pushed higher first.", "likely to re-enter the atmosphere in the 2033 to 2034 timeframe",
      "https://science.nasa.gov/missions/hubble/nasa-explores-potential-commercial-servicing-for-hubble-telescope/"],
  ];
  for (const [sentence, words, where] of published) {
    expect(page, sentence).toContain(sentence);
    expect(words.length, sentence).toBeGreaterThan(10);
    expect(where, sentence).toMatch(/^https:\/\/(science|www)\.nasa\.gov\//);
  }
  // What NASA's older pages said, and its October 2026 release replaced or its pages contradict.
  for (const gone of [
    "before the middle of the 2030s at the earliest", "The plan is to attach a small rocket", "sees the infrared light that Hubble cannot",
    "Hubble sees mostly", "keeping the other two as spares", "has worn most of them out", "the deeper second look", "two worlds collide",
    "No telescope on the ground could", "55 million", "helped narrow that to about 13.8 billion", "taking 14 minutes",
    "about 3,000 galaxies", "nearly 10,000", "Nothing has been decided", "The mirror could not be swapped", "best-known pictures", "13.2 metres", "its real orbit",
    "since June 2024 Hubble has pointed", "since 2024 it points", "4-PS4-2", "MS-ESS1-2",
    "Everything else on Hubble", "small mirrors", "Almost every dot", "the newest it gives", "They could not change the mirror", "above almost all the air", "blurs every picture",
  ]) expect(page, gone).not.toContain(gone);
  // 2 microns is two thousandths of a millimetre; 0.1% is a thousandth; 171 h 3 min rounds to 171.
  expect(2 / 1000).toBe(0.002);
  expect(Math.round(171 + 3 / 60)).toBe(171);
  // The sources the corrected sentences rest on are linked from the page.
  for (const source of [
    "https://science.nasa.gov/missions/hubble/nasa-to-change-how-it-points-hubble-space-telescope/",
    "https://science.nasa.gov/missions/hubble/nasa-explores-potential-commercial-servicing-for-hubble-telescope/",
    "https://science.nasa.gov/asset/hubble/pictures-of-galaxy-m100-with-hubbles-old-and-new-optics/",
    "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-100/",
    "https://science.nasa.gov/resource/two-comet-shoemaker-levy-9-impact-sites-on-jupiter-1994/",
    "https://science.nasa.gov/missions/hubble/how-historic-jupiter-comet-impact-led-to-planetary-defense/",
    "https://science.nasa.gov/missions/hubble/hubble-goes-high-def-to-revisit-the-iconic-pillars-of-creation/",
    "https://www.nasa.gov/mission/sts-61/", "https://www.nasa.gov/mission/sts-82/",
    "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-16/",
    "https://science.nasa.gov/mission/hubble/observatory/design/",
    "https://www.nextgenscience.org/pe/ms-ps4-2-waves-and-their-applications-technologies-information-transfer",
  ]) {
    expect(page, source).toContain(`<a href="${source}">`);
    expect(readme, source).toContain(source);
  }
  // One standard, whose wording fits what the page teaches (air blocks some light, mirrors reflect it,
  // infrared passes through dust). NGSS MS-PS4-2: "Develop and use a model to describe that waves are
  // reflected, absorbed, or transmitted through various materials."
  expect(page).toContain("<div><dt>Standards</dt><dd>NGSS MS-PS4-2</dd></div>");
  // Guide and teacher notes, as on every page.
  expect(page).toContain('<section class="guide guide-inline" id="guide" aria-labelledby="guide-title">');
  expect(page).toContain('<section class="guide-teach" aria-labelledby="guide-teach-title">');
});

test("the page shares the mission modules under one URL each, and is reachable", () => {
  const specifiers = new Map<string, Set<string>>();
  const files = ["missions/hubble.html", "missions/hubble.js", "missions/hubble-mission.js", "missions/voyager-2.js", "missions/apollo-11.js", "missions/webb.js", "mission-scene.js", "mission-story.js", "sky-stars.js"];
  for (const file of files) {
    for (const match of read(file).matchAll(/(?:from\s+|src=)["']((?:\.{0,2}\/)[^"'?]+\.js)(\?[^"']*)?["']/g)) {
      const url = new URL(match[1], "https://site/" + file).pathname;
      if (!specifiers.has(url)) specifiers.set(url, new Set());
      specifiers.get(url)!.add(match[2] ?? "");
    }
  }
  for (const module of ["/mission-orbits.js", "/mission-story.js", "/mission-scene.js", "/missions/hubble-mission.js", "/missions/hubble.js", "/common.bundle.js", "/assets/stars/catalog.js"]) {
    expect([...specifiers.keys()]).toContain(module);
  }
  for (const [module, versions] of specifiers) expect([...versions], module).toHaveLength(1);
  const chromeUrl = read("common.bundle.js").match(/chrome\.js\?v=[\w-]+/)![0];
  expect(page).toContain(`src="/${chromeUrl}"`);
  // The Earth is the Light Study's own maps, the small ones on a phone, with
  // the lights of its cities on the night side.
  for (const map of ["/assets/earth/day-2k.webp", "/assets/earth/day-4k.jpg", "/assets/earth/lights-1k.webp", "/assets/earth/lights-2k.webp"]) {
    expect(script).toContain(`'${map}'`);
    expect(statSync(root + map.slice(1)).isFile()).toBe(true);
  }
  // The story reads without the scene, and the page is linked both ways.
  expect(page).toContain('class="loader mission-loader"');
  expect(page).toContain('<div id="canvas-container"></div>');
  expect(page).toContain('<a class="crumb" href="/missions">');
  expect(page).toContain('<a class="foot-next" href="/missions/webb">');
  expect(page).toContain('<a class="foot-next" href="/sky-tonight">');
  expect(page).toContain('<a href="/missions/webb">James Webb Space Telescope</a>');
  expect(read("missions/webb.html")).toContain('href="/missions/hubble"');
  expect(read("missions.html")).toContain('<a class="dive" id="dive-hubble" href="/missions/hubble">');
  expect(read("sitemap.xml")).toContain("<loc>https://tinyastronomer.com/missions/hubble</loc>");
  expect(read("_redirects")).toContain("/missions/hubble/     https://tinyastronomer.com/missions/hubble 301");
});

/* ── Placement on the globe and the sky, proved by measurement ── */
const THREE = await import("./public/vendor/three/three.module.min.js");
const { STAR_CATALOG } = await import("./public/assets/stars/catalog.js");
// The scene's frame, as mission-scene.js has it: ecliptic [x, y, z] → (x, z, −y), y up.
const E = (p: number[]) => new THREE.Vector3(p[0], p[2], -p[1]);
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const angle = (a: any, b: any) => (Math.acos(Math.min(1, a.clone().normalize().dot(b.clone().normalize()))) * 180) / Math.PI;
const ffmpeg = Bun.which("ffmpeg");

test.skipIf(!ffmpeg)("the Earth maps run from 180° west at the left edge to 180° east, north at the top", () => {
  // Measured, not assumed: twelve places whose land or sea nobody disputes, on each day map the page loads.
  const places: [string, number, number, boolean][] = [
    ["Sahara", 23, 10, true], ["Australia", -25, 135, true], ["Amazon", -5, -60, true], ["Greenland", 72, -40, true], ["Siberia", 62, 100, true],
    ["North America", 40, -100, true], ["Antarctica", -85, 0, true], ["mid-Pacific", 0, -160, false], ["South Atlantic", -30, -15, false],
    ["Indian Ocean", -30, 80, false], ["North Atlantic", 40, -40, false], ["North Pacific", 40, 170, false],
  ];
  for (const file of ["day-4k.jpg", "day-2k.webp"]) {
    expect(script).toContain(`'/assets/earth/${file}'`);
    // One pixel per degree: x is longitude + 180, y is 90 − latitude.
    const raw = Bun.spawnSync([ffmpeg!, "-v", "error", "-i", root + "assets/earth/" + file, "-vf", "scale=360:180:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout;
    expect(raw.length).toBe(360 * 180 * 3);
    for (const [name, lat, lon, land] of places) {
      const at = ((90 - lat) * 360 + (lon + 180)) * 3, [r, , b] = [raw[at], raw[at + 1], raw[at + 2]];
      // The map's sea is one flat blue (30, 59, 115); land and ice are never bluer than red by that much.
      expect(b > r + 40, `${file}: ${name}`).toBe(!land);
    }
  }
});

test("the globe is turned so that each place on the map faces where Horizons says it faced", () => {
  // The page's own turn, copied from hubble.js, and held to it.
  expect(script).toContain("kit.E(axes[0], x); kit.E(axes[2], y); z.crossVectors(x, y);");
  expect(script).toContain("mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));");
  expect(script).toContain("const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 100), material);");
  expect(read("mission-scene.js")).toContain("const E = (p, out = new THREE.Vector3()) => out.set(p[0], p[2], -p[1]);");
  const sphere = new THREE.SphereGeometry(1, 160, 100), uv = sphere.attributes.uv, at = sphere.attributes.position;
  for (const [which, minutes] of [["deploy", 0], ["deploy", 137], ["recent", 0], ["recent", 251]] as const) {
    const day = data.orbits[which].rows[0][0] + minutes / 1440, axes = flight.earthAxes(which, day);
    const x = E(axes[0]), y = E(axes[2]), z = new THREE.Vector3().crossVectors(x, y);
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    // Horizons' own axes for that moment: toward longitude 0, toward the pole, and so toward 90° east.
    const [prime, , pole] = axes, east = cross(pole, prime);
    expect(dot(axes[1], east)).toBeCloseTo(1, 5);
    for (const [lat, lon] of [[0, 0], [0, 90], [0, -90], [0, 180], [45, 45], [-36, 135], [36, -112.5], [-45, -45], [90, 0]]) {
      // The mesh vertex that carries the map's pixel for this place (u from the left edge, v from the bottom).
      const u = (lon + 180) / 360, v = (lat + 90) / 180;
      let best = 0, miss = Infinity;
      for (let i = 0; i < uv.count; i++) { const d = Math.hypot(uv.getX(i) - u, uv.getY(i) - v); if (d < miss) { miss = d; best = i; } }
      // On the mesh's own grid, but for the pole, whose vertices three.js shifts half a step along the map.
      expect(miss).toBeLessThan(lat === 90 ? 0.004 : 1e-6);
      const drawn = new THREE.Vector3().fromBufferAttribute(at, best).applyQuaternion(turn);
      const f = (lat * Math.PI) / 180, l = (lon * Math.PI) / 180;
      const real = E([0, 1, 2].map((k) => Math.cos(f) * (Math.cos(l) * prime[k] + Math.sin(l) * east[k]) + Math.sin(f) * pole[k]));
      expect(angle(drawn, real), `${which} +${minutes} min: ${lat}, ${lon}`).toBeLessThan(0.05);
    }
  }
  // The day and night line: the Sun stands over the latitude Horizons gives for it (its apparent
  // declination from Earth's centre: +13.52° at 12:00 UTC on 26 April 1990, −21.61° at 00:00 UTC on
  // 30 November 2026), and the same direction lights the globe and decides sunlight or shadow.
  expect((Math.asin(dot(deploy.sun, deploy.earth.pole)) * 180) / Math.PI).toBeCloseTo(13.52, 1);
  expect((Math.asin(dot(recent.sun, recent.earth.pole)) * 180) / Math.PI).toBeCloseTo(-21.61, 1);
  expect(script).toContain("kit.E(orbit.sun, toSun).normalize();");
  expect(script).toContain("kit.aimSun(toSun);");
  expect(script).toContain("dark: flight.inShadow(position, orbit.sun)");
  // No card or label says what Hubble is passing over.
  expect(page + script).not.toMatch(/passing over|flying over|above (Africa|Europe|Asia|America|Australia|the Pacific|the Atlantic)/i);
});

test("the sky is right-handed and unmirrored, and each picture hangs unmirrored where its target is", () => {
  // The page's mapping from right ascension and declination, copied from hubble.js.
  expect(script).toContain("return kit.E([x, y * Math.cos(e) + z * Math.sin(e), -y * Math.sin(e) + z * Math.cos(e)], out);");
  const sky = (raHours: number, decDeg: number) => E(equatorialToEcliptic(raHours * 15, decDeg));
  // A turn, not a reflection: the March equinox, the point 6 hours east on the equator, and the north
  // celestial pole are carried to three directions with the same handedness.
  const [a, b, c] = [sky(0, 0), sky(6, 0), sky(0, 90)];
  expect(new THREE.Vector3().crossVectors(a, b).dot(c)).toBeCloseTo(1, 9);
  // Against an outside answer: Horizons gives Jupiter's place on 22 July 1994 both as a direction in the
  // ecliptic frame (in the data) and as right ascension 213.53241°, declination −12.30285° (observer
  // table, Earth's centre, 12:00 UT). The page's mapping turns the second into the first.
  expect(angle(sky(213.53241 / 15, -12.30285), E(data.jupiter1994.direction))).toBeLessThan(0.02);
  // On the real sky, with north up, east is to the left. Seen through the page's camera (three.js: right
  // is forward × up), named stars fall on the side of each target that they do in the sky.
  const star = (name: string) => { const s = STAR_CATALOG.find((row: any[]) => row[1] === name)!; return sky(s[2], s[3]); };
  const north = sky(0, 90);
  const sides: [string, string, string][] = [
    ["m100", "Denebola", "Arcturus"], ["jupiter", "Spica", "Antares"], ["deepfield", "Achernar", "Rigel"], ["pillars", "Antares", "Altair"],
  ];
  for (const [name, west, east] of sides) {
    const forward = E(flight.toward(name)), right = new THREE.Vector3().crossVectors(forward, north).normalize();
    expect(star(west).dot(right), `${west} is west of ${name}`).toBeGreaterThan(0.05);
    expect(star(east).dot(right), `${east} is east of ${name}`).toBeLessThan(-0.05);
    // The sheet, hung as hubble.js hangs it: its picture's right-hand edge is on the viewer's right and its
    // top is up, as seen from the middle of the scene, so the picture is shown as released, not mirrored.
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(78, 78));
    sheet.position.copy(forward).multiplyScalar(150);
    sheet.lookAt(0, 0, 0);
    sheet.updateMatrixWorld();
    const up = new THREE.Vector3(0, 1, 0), viewRight = new THREE.Vector3().crossVectors(forward, up).normalize();
    const edge = (x: number, y: number) => new THREE.Vector3(x, y, 0).applyMatrix4(sheet.matrixWorld).sub(sheet.position);
    expect(edge(1, 0).dot(viewRight), name).toBeGreaterThan(0.99);
    // (The sheet leans back with its target's height above the plane of the planets, so 'up' is a share of 1.)
    expect(edge(0, 1).dot(up), name).toBeGreaterThan(0.5);
  }
  expect(script).toContain("sheet.position.copy(direction).multiplyScalar(HUNG);");
  expect(script).toContain("sheet.lookAt(0, 0, 0);");
  expect(script).toContain("vertexShader: 'varying vec2 vUv; void main() { vUv = uv;");
  // Nothing in the scene is flipped.
  for (const code of [script, read("mission-scene.js")]) expect(code).not.toMatch(/scale\.x\s*=\s*-|scale\.set\(\s*-|flipY/);
  // The pictures hang upright to the scene (the plane of the planets), which is not their angle on the
  // sky, and the page says so without claiming which way is north.
  expect(page).toContain("Each hangs the way up NASA released it, facing you unmirrored. That is not its true angle on the sky, and this page does not show which way is north in it.");
});
