import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sampleRows } from "./public/mission-orbits.js";
import * as THREE from "./public/vendor/three/three.module.min.js";
import {
  EARTH_RADIUS_KM, FARTHEST_WALK_M, FINAL_SECONDS, LEFT_BEHIND, LIVE_KM_STEP, MOON_RADIUS_KM, PARTS, PLACES, RECORDINGS, TERRAIN,
  createFlight, formatSpan, groundAt, terrainGrids,
} from "./public/missions/apollo-11-mission.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const ASSETS = "assets/missions/apollo-11/";
const data = JSON.parse(read(ASSETS + "trajectory.json"));
const page = read("missions/apollo-11.html");
const script = read("missions/apollo-11.js");
// The README, with its line breaks flattened so a sentence can be looked for.
const readme = read(ASSETS + "README.md").replace(/\s+/g, " ");
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;
const norm = (p: number[]) => Math.hypot(p[0], p[1], p[2]);
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const utc = (day: number) => new Date(flight.msOf(day)).toISOString().slice(0, 19) + "Z";
// Ground elapsed time, as NASA's record gives it → mission days.
const get = (h: number, m: number, s: number) => (h * 3600 + m * 60 + s) / 86400;
const FT = 0.0003048, NMI = 1.852;

test("the flight is rebuilt from NASA's record, and says so", () => {
  expect(data.source).toContain("Apollo 11 Mission Report (MSC-00171)");
  expect(data.source).toContain("Apollo by the Numbers");
  expect(data.source).toContain("JPL Horizons");
  expect(data.source).toStartWith("Rebuilt from");
  // Range zero: 13:32:00 UTC on 16 July 1969.
  expect(data.epoch).toBe("1969-07-16T13:32:00Z");
  for (const rows of [data.out, data.back, data.columbia, data.eagle, data.moon, data.moonAxes, data.sun]) {
    for (let i = 1; i < rows.length; i++) expect(rows[i][0]).toBeGreaterThan(rows[i - 1][0]);
  }
  // Out reaches lunar orbit, back leaves it, and the two craft's orbits
  // cover everything between.
  expect(data.out[0][0]).toBe(0);
  expect(data.out.at(-1)[0]).toBeGreaterThan(DAYS.loiEnd);
  expect(data.back[0][0]).toBeLessThan(DAYS.tei);
  expect(data.back.at(-1)[0]).toBeCloseTo(DAYS.splashdown, 5);
  expect(data.columbia[0][0]).toBeLessThan(DAYS.loi);
  expect(data.columbia.at(-1)[0]).toBeGreaterThan(DAYS.teiEnd);
  expect(data.eagle[0][0]).toBeCloseTo(DAYS.undocking, 5);
  expect(data.eagle.at(-1)[0]).toBeCloseTo(DAYS.redocking, 5);
  expect(data.moon[0][0]).toBeLessThan(0);
  expect(data.moon.at(-1)[0]).toBeGreaterThan(DAYS.splashdown);
  // All of it in one file a phone can afford.
  expect(statSync(root + ASSETS + "trajectory.json").size).toBeLessThan(200 * 1024);
  // The page says the same, in plain words, where the path first appears.
  expect(page).toContain('<span class="science-kind">Rebuilt path</span>');
  expect(page).toContain("NASA's online archive of flight paths (JPL Horizons) does not hold this one");
  expect(page).toContain("So the path on this page is <strong>rebuilt</strong> from the record NASA published after the flight");
  expect(page).toContain("are <strong>smooth curves drawn</strong> between their published ends");
  expect(page).toContain("The flight path on this page is rebuilt from NASA's published record of Apollo 11");
  // The tool says why: Horizons has only the spent third stage.
  const tool = readFileSync(new URL("./tools/build-apollo-11-trajectory.ts", import.meta.url), "utf8");
  expect(tool).toContain("JPL Horizons has no trajectory for the Apollo 11 spacecraft");
  expect(readme).toContain("-399110");
});

test("the events are NASA's, to the second", () => {
  // Ground elapsed times as printed in Apollo by the Numbers (NASA
  // SP-2000-4029), Apollo 11 summary, pp. 91-98 of
  // https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf, counted from
  // range zero, 13:32:00 GMT on 16 July 1969 (p. 91). The file is held to
  // these, not to itself.
  const RANGE_ZERO = Date.parse("1969-07-16T13:32:00Z");
  const published: Record<string, [number, number, number]> = {
    insertion: [0, 11, 49.34],
    ignition: [2, 44, 16.2],
    // 2:50:13.03 in the summary; 2:50:13.2 in the Mission Report's table
    // 7-II, which the path is built from.
    tli: [2, 50, 13.2],
    midcourse: [26, 44, 58.64],
    loi: [75, 49, 50.37],
    undocking: [100, 12, 0],
    doi: [101, 36, 14],
    pdi: [102, 33, 5.01],
    landing: [102, 45, 39.9],
    firstStep: [109, 24, 15],
    hatchClosed: [111, 39, 13],
    lunarLiftoff: [124, 22, 0.79],
    orbit: [124, 29, 15.67],
    redocking: [128, 3, 0],
    jettison: [130, 9, 31.2],
    tei: [135, 23, 42.28],
    teiEnd: [135, 26, 13.69],
    cmSm: [194, 49, 12.7],
    entry: [195, 3, 5.7],
    splashdown: [195, 18, 35],
  };
  for (const [event, [h, m, s]] of Object.entries(published)) expect(Math.abs(data.events[event] - (h * 3600 + m * 60 + s)), event).toBeLessThan(0.11);
  expect(flight.epochMs).toBe(RANGE_ZERO);
  // The same summary's clock times: landing "20:17:39 GMT", first step
  // "02:56:15 GMT on 21 July", lift-off from the Moon "17:54:00 GMT on 21
  // July", splashdown "16:50:35 GMT ... on 24 July".
  const record: Record<string, string> = {
    landing: "1969-07-20T20:17:39Z",
    firstStep: "1969-07-21T02:56:15Z",
    lunarLiftoff: "1969-07-21T17:54:00Z",
    splashdown: "1969-07-24T16:50:35Z",
  };
  for (const [event, at] of Object.entries(record)) expect(utc(DAYS[event]), event).toBe(at);
  // The burns, in the summary's seconds: 346.87 for the Moon (and ten more to
  // "injection"), 357.53 into lunar orbit, 756.19 down, 434.88 up, 151.41 for
  // home.
  expect(Math.abs(data.events.tli - data.events.ignition - 356.87)).toBeLessThan(0.2);
  expect(Math.abs(data.events.loiEnd - data.events.loi - 357.53)).toBeLessThan(0.11);
  expect(Math.abs(data.events.landing - data.events.pdi - 756.19)).toBeLessThan(1.5);
  expect(Math.abs(data.events.orbit - data.events.lunarLiftoff - 434.88)).toBeLessThan(0.11);
  expect(Math.abs(data.events.teiEnd - data.events.tei - 151.41)).toBeLessThan(0.11);
  // "Twice on the way the big engine fired, for about three seconds each
  // time ... once, on 17 July": Mission Report table 7-III
  // (https://ntrs.nasa.gov/citations/19710015566, p. 75) has the service
  // propulsion system firing for 2.9 s at 4:40:01.8 and 3.1 s at 26:44:58.7.
  expect(utc(DAYS.midcourse).slice(0, 10)).toBe("1969-07-17");
  expect(page).toContain("Twice on the way the big engine fired, for about three seconds each time: once to move clear of the rocket's empty last stage, and once, on 17 July, to trim its aim.");
  // Home: "a 10.0-second, 4.8-ft/sec maneuver" (Apollo by the Numbers, p. 98),
  // "a reaction control system firing" (Mission Report, p. 28).
  expect(page).toContain("Only one small nudge was needed on the way, a ten-second puff of the steering jets");
  // The whole flight: 195 hours 18 minutes 35 seconds.
  expect(data.events.splashdown).toBe(195 * 3600 + 18 * 60 + 35);
  expect(formatSpan(data.events.splashdown)).toBe("8 days 3 h 18 min 35 s");
  expect(page.split("8 days 3 h 18 min 35 s").length - 1).toBe(2);
  // The landing place: 0.67408° N, 23.47297° E.
  expect(data.sites.landing).toEqual({ lat: 0.67408, lon: 23.47297 });
  expect(data.sites.splashdown).toEqual({ lat: 13.3, lon: -169.15 });
  // What the cards say of them.
  expect(page).toContain("At 13:32 UTC a Saturn V rocket left Florida");
  expect(page).toContain("Twelve minutes later what was left of it was in orbit");
  expect(Math.round(data.events.insertion / 60)).toBe(12);
  // Powered descent began 6.4 nautical miles up (Mission Report table 7-II,
  // p. 74): 12 km.
  expect(page).toContain("At 20:05 UTC, near that low point and 12 kilometres up, the landing engine lit");
  expect(Math.round(6.4 * NMI)).toBe(12);
  expect(Math.abs(norm(sampleRows(data.eagle, DAYS.pdi).slice(1, 4)) - data.siteRadiusKm - 6.4 * NMI)).toBeLessThan(0.5);
  // 102:45:39.9 is 20:17:39.9. Apollo by the Numbers prints "20:17:39 GMT";
  // NASA's archive record prints "20:17:40 UT"
  // (https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C).
  // The two disagree by a second, so the page gives the minute, which both
  // support, and no second.
  expect(page).toContain("Eagle touched down at <strong>20:17 UTC</strong>");
  expect(page).not.toMatch(/20:17:\d\d/);
  expect(new Date(RANGE_ZERO + (102 * 3600 + 45 * 60 + 39.9) * 1000).toISOString().slice(11, 16)).toBe("20:17");
  expect(page).toContain("at <strong>02:56 UTC</strong>, the commander stepped off Eagle's footpad onto the Moon");
  // "Just over six and a half hours after landing": 109:24:15 less
  // 102:45:39.9 is 6 h 38 min 35 s. "followed 19 minutes later": the summary
  // has him on the surface at 109:43:15.
  expect(109 * 3600 + 24 * 60 + 15 - (102 * 3600 + 45 * 60 + 39.9)).toBeCloseTo(6 * 3600 + 38 * 60 + 35.1, 1);
  expect(page).toContain("Just over six and a half hours after landing");
  expect(Math.abs(data.events.secondOut - (109 * 3600 + 43 * 60 + 15))).toBeLessThan(1.5);
  expect(Math.round((109 * 3600 + 43 * 60 + 15 - data.events.firstStep) / 60)).toBe(19);
  // "lifted off nearly thirteen hours later": hatch closed 111:39:13,
  // ignition 124:22:00.79.
  expect((data.events.lunarLiftoff - data.events.hatchClosed) / 3600).toBeGreaterThan(12.5);
  expect((data.events.lunarLiftoff - data.events.hatchClosed) / 3600).toBeLessThan(13);
  expect(page).toContain("rested, and lifted off nearly thirteen hours later");
  expect(page).not.toContain("lifted off the next day");
  // "After 21 hours and 36 minutes on the surface"; "Seven minutes later it
  // was in orbit"; "three and a half hours"; "apart for 27 hours and 51 minutes".
  const stay = data.events.lunarLiftoff - data.events.landing;
  expect([Math.floor(stay / 3600), Math.floor((stay % 3600) / 60)]).toEqual([21, 36]);
  expect(page).toContain("After 21 hours and 36 minutes on the surface");
  expect(Math.round((data.events.orbit - data.events.lunarLiftoff) / 60)).toBe(7);
  expect((data.events.redocking - data.events.orbit) / 3600).toBeCloseTo(3.56, 1);
  // Apart "exactly 27 hours 51 minutes" in Apollo by the Numbers (docking at
  // 128:03:00, 21:35 UTC); NASA's archive record has docking at 21:34:00 UT
  // (https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C),
  // which makes it 27 h 50 min. "Nearly 28 hours" is true of both, and the
  // timeline gives no minute for the docking.
  const apart = data.events.redocking - data.events.undocking;
  expect([Math.floor(apart / 3600), Math.round((apart % 3600) / 60)]).toEqual([27, 51]);
  expect(page).toContain("The two craft had been apart for nearly 28 hours.");
  expect(page).not.toContain("27 hours and 51 minutes");
  expect(page).toContain("Eagle lifts off again at 17:54 and docks with Columbia about three and a half hours later.");
  expect(page).not.toContain("21:35");
  // Leaving for home: 135:23:42 is 04:55:42 UTC; the archive record prints
  // 04:54:42. "Just before 05:00" is true of both.
  expect(page).toContain("Leaves lunar orbit for home just before 05:00 UTC, after 30 times round the Moon.");
  expect(page).not.toContain("04:55");
  // The burns: "nearly six minutes", "six minutes", "twelve and a half
  // minutes", "two and a half minutes".
  expect((data.events.tli - data.events.ignition) / 60).toBeGreaterThan(5.7);
  expect((data.events.loiEnd - data.events.loi) / 60).toBeCloseTo(6, 0);
  expect((data.events.landing - data.events.pdi) / 60).toBeCloseTo(12.6, 1);
  expect((data.events.teiEnd - data.events.tei) / 60).toBeCloseTo(2.5, 1);
  // "Fourteen minutes from the air, the crew let the service module go."
  expect(Math.round((data.events.entry - data.events.cmSm) / 60)).toBe(14);
  // The timeline under the story lists the same days and times.
  for (const [event, clock] of [["insertion", "13:32"], ["tli", "16:22"], ["loi", "17:21"], ["landing", "20:17"], ["firstStep", "02:56"], ["lunarLiftoff", "17:54"], ["splashdown", "16:50"]] as const) {
    const day = event === "insertion" ? 0 : DAYS[event];
    expect(utc(day).slice(11, 16), event).toBe(clock);
    const iso = utc(day).slice(0, 10);
    const item = page.slice(page.indexOf(`<time datetime="${iso}">`), page.indexOf("</li>", page.indexOf(`<time datetime="${iso}">`)));
    expect(item, event).toContain(clock);
  }
});

test("each coast, found from positions alone, comes out at the published speed and heading", () => {
  const node = (key: string) => data.nodes.find((n: { key: string }) => n.key === key);
  // The record's own numbers, as the builder holds them (ft/s → km/s).
  const published: Record<string, [number, number, number]> = {
    tli: [35546, 7.37, 60.07], evasive: [14680.0, 64.30, 113.73], midcourse: [5025.0, 77.05, 120.88],
    homeward: [4075.0, -80.34, 129.30], entry: [36194.4, -6.48, 50.18], loi: [8250.0, -9.99, -62.80], teiEnd: [8589.0, 5.13, -62.60],
  };
  for (const [key, [ftPerSec, climb, heading]] of Object.entries(published)) {
    expect(node(key).published.kmPerSec, key).toBeCloseTo(ftPerSec * FT, 3);
    expect([node(key).published.climb, node(key).published.heading], key).toEqual([climb, heading]);
  }
  // Leaving Earth orbit, the coast to the next firing starts at the speed,
  // climb and heading the record gives, and arrives the same way; and so on
  // across the quarter of a million miles. None of the speeds was used to
  // make the path.
  const near = (got: { kmPerSec: number; climb: number; heading: number }, want: { kmPerSec: number; climb: number; heading: number }, label: string) => {
    expect(Math.abs(got.kmPerSec - want.kmPerSec) * 1000, label + " speed, m/s").toBeLessThan(2);
    expect(Math.abs(got.climb - want.climb), label + " climb").toBeLessThan(0.05);
    expect(Math.abs(got.heading - want.heading), label + " heading").toBeLessThan(0.1);
  };
  near(node("tli").leaving, node("tli").published, "injection");
  near(node("evasive").arriving, node("evasive").published, "evasive manoeuvre");
  near(node("midcourse").arriving, node("midcourse").published, "midcourse");
  near(node("homeward").arriving, node("homeward").published, "homeward midcourse");
  near(node("entry").arriving, node("entry").published, "entry");
  // After each firing: 14,663.0 ft/s at 64.25° and 113.74°; 5,010.0 at
  // 76.88° and 120.87°; 4,074.0 at -80.41° and 129.30°.
  near(node("evasive").leaving, { kmPerSec: 14663.0 * FT, climb: 64.25, heading: 113.74 }, "after the evasive manoeuvre");
  near(node("midcourse").leaving, { kmPerSec: 5010.0 * FT, climb: 76.88, heading: 120.87 }, "after midcourse");
  near(node("homeward").leaving, { kmPerSec: 4074.0 * FT, climb: -80.41, heading: 129.30 }, "after the homeward midcourse");
  expect(page).toContain("The speeds that come out match the published ones to within a few metres a second");
  // At the Moon the coasts match in speed and climb; the record's headings
  // there are not from the Moon's own north, and are not compared.
  expect(Math.abs(node("loi").arriving.kmPerSec - node("loi").published.kmPerSec) * 1000).toBeLessThan(3);
  expect(Math.abs(node("loi").arriving.climb - node("loi").published.climb)).toBeLessThan(0.05);
  expect(Math.abs(node("teiEnd").leaving.kmPerSec - node("teiEnd").published.kmPerSec) * 1000).toBeLessThan(3);
  expect(Math.abs(node("teiEnd").leaving.climb - node("teiEnd").published.climb)).toBeLessThan(0.05);
  for (const key of ["circular", "undocking", "parting", "doi", "csi", "redocking", "jettison", "parted", "tei"]) {
    const arriving = node(key).arriving;
    expect(Math.abs(arriving.kmPerSec - node(key).published.kmPerSec) * 1000, key).toBeLessThan(3);
    // A retrograde orbit that stays close to the Moon's equator.
    expect(Math.abs(arriving.heading + 90), key).toBeLessThan(2.1);
  }
  expect(readme).toContain("from -53° to -108°");
  // The three rows the path passes without using: it goes by at their
  // published speed, a little way off their published place.
  const { passing } = data.checks;
  expect(Math.abs(passing.separation.kmPerSec - 24456.8 * FT) * 1000).toBeLessThan(2);
  expect(Math.abs(passing.docking.kmPerSec - 22662.5 * FT) * 1000).toBeLessThan(2);
  expect(Math.abs(passing.cmSm.kmPerSec - 29615.5 * FT) * 1000).toBeLessThan(2);
  for (const row of Object.values(passing) as { km: number }[]) expect(row.km).toBeLessThan(80);
  for (const km of ["68.9 km", "75.3 km", "30.2 km"]) expect(readme).toContain(km);
  // Earth's turning, carried eight days at a steady rate, still agrees with
  // Horizons.
  expect(data.checks.earthTurnDriftDeg).toBeLessThan(0.001);
  // The firings and the fall through the air are the drawn stretches.
  expect(data.drawn).toEqual([
    [0, data.events.insertion], [data.events.ignition, data.events.tli], [data.events.loi, data.events.loiEnd], [data.events.pdi, data.events.landing],
    [data.events.lunarLiftoff, data.events.orbit], [data.events.tei, data.events.teiEnd], [data.events.entry, data.events.splashdown],
  ]);
});

test("the path does what the record says it did", () => {
  const altitude = (row: number[], radius: number) => norm(row.slice(1, 4)) - radius;
  // The climb to orbit starts on the ground in Florida and reaches the
  // published height at insertion: 626,909 feet.
  expect(altitude(data.out[0], 6373)).toBeLessThan(5);
  expect(Math.abs(norm(sampleRows(data.out, DAYS.insertion).slice(1, 4)) - 6373 - 626909 * FT)).toBeLessThan(8);
  // "about 185 kilometres up": 98.9 by 100.4 nautical miles in the record.
  expect(data.checks.parkingKm[0]).toBeGreaterThan(180);
  expect(data.checks.parkingKm[1]).toBeLessThan(205);
  expect(Math.round((99.65 * NMI) / 5) * 5).toBe(185);
  expect(page).toContain("in orbit, about 185 kilometres up");
  // "threw them at the Moon at 10.8 kilometres a second": 35,546 ft/s.
  expect(data.checks.tliKmPerSec.toFixed(1)).toBe("10.8");
  expect((35546 * FT).toFixed(1)).toBe("10.8");
  expect(page).toContain("threw them at the Moon at <strong>10.8 kilometres a second</strong>");
  // The coast: slowest 0.86 km/s after 70 hours; the Moon's pull overtakes
  // the Earth's three hours earlier, 41,000 km short of the Moon and nine
  // tenths of the way there.
  const { slowest, equigravisphere } = data.checks;
  // Those are the rebuilt path's own figures, with nothing published to hold
  // them to, so the page does not state them.
  expect(slowest.kmPerSec.toFixed(2)).toBe("0.86");
  expect(Math.round(equigravisphere.fromMoonKm / 1000)).toBe(41);
  for (const figure of ["0.86", "41,000", "70 hours", "three hours earlier", "30.01"]) expect(page, figure).not.toContain(figure);
  expect(page).toContain("Speed relative to Earth, drawn from the rebuilt path, not from NASA's tracking. Two points on it are published: 10.8 km/s on leaving Earth orbit, and 0.91 km/s at 61 hours 40 minutes.");
  expect(page).toContain('aria-label="Chart, drawn from the rebuilt path:');
  expect(page).toContain("from 10.8 kilometres a second to less than one");
  // What it states instead is what NASA's commentator read out (quoted
  // below): 2,990 ft/s, 33,822 nautical miles from the Moon, at 61:39:55.
  expect(page).toContain("At 61 hours and 40 minutes into the flight, 62,600 kilometres above the Moon, NASA's commentator read out its speed: 0.91 kilometres a second.");
  expect((2990 * FT).toFixed(2)).toBe("0.91");
  expect(Math.round((33822 * NMI) / 100) * 100).toBe(62600);
  // Where the two pulls are equal is arithmetic, stated on the page, from
  // the mass ratio in NASA's Moon fact sheet (Moon/Earth 0.0123,
  // https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html): nine
  // times as far from the Earth as from the Moon, nine tenths of the way.
  expect(Math.round(1 / 0.0123)).toBe(81);
  expect(Math.sqrt(81) / (1 + Math.sqrt(81))).toBeCloseTo(0.9, 6);
  expect(page).toContain("The Earth has 81 times the Moon's mass, so the two pull equally hard where a spacecraft is 9 times as far from the Earth as from the Moon (9 × 9 = 81): nine tenths of the way along.");
  // The same sheet for the scale model: equatorial radii 6378.1 and 1738.1
  // km, semimajor axis 0.3844 million km.
  expect(page).toContain("the Earth is 12,756 km across, the Moon 3,476 km, and they are 384,400 km apart on average. If the Earth were a ball 24 centimetres across, the Moon would be a ball 6.5 centimetres across, about 7 metres away.");
  expect(Math.round(2 * 6378.1)).toBe(12756);
  expect(Math.round(2 * 1738.1)).toBe(3476);
  expect((24 * 1738.1 / 6378.1).toFixed(1)).toBe("6.5");
  expect(Math.round(0.24 * 384400 / 12756)).toBe(7);
  expect((2 * 384400 / 299792.458).toFixed(1)).toBe("2.6");
  for (const prop of ["basketball", "tennis ball"]) expect(page).not.toContain(prop);
  // Those figures are the rebuilt path's own. Where NASA said aloud what the
  // speed and distance were, the path is held to it: at 61:39:55 "the
  // spacecraft was at a distance of 186,437 nautical miles from Earth, and
  // 33,822 nautical miles from the moon. The velocity with respect to the
  // Earth was 2990 feet per second"; at 57:44 "179,490 nautical miles from
  // earth. Traveling at a speed of 3,121 feet per second" (Apollo 11 PAO
  // mission commentary,
  // https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11transcript_pao.html).
  // The distances are above the surface. The path was not built from these.
  const said = (h: number, m: number, s: number) => {
    const day = get(h, m, s), row = sampleRows(data.out, day), moon = flight.moonAt(day);
    return { ftPerSec: row[4] / FT, earthNmi: (norm(row.slice(1, 4)) - EARTH_RADIUS_KM) / NMI, moonNmi: (norm(row.slice(1, 4).map((v: number, i: number) => v - moon[i])) - MOON_RADIUS_KM) / NMI };
  };
  const crossing = said(61, 39, 55);
  expect(Math.abs(crossing.ftPerSec - 2990)).toBeLessThan(3);
  expect(Math.abs(crossing.earthNmi - 186437)).toBeLessThan(6);
  expect(Math.abs(crossing.moonNmi - 33822)).toBeLessThan(6);
  expect(Math.abs(said(57, 44, 0).ftPerSec - 3121)).toBeLessThan(3);
  expect(Math.abs(said(57, 44, 0).earthNmi - 179490)).toBeLessThan(40);
  expect(page).toContain("the rebuilt path is within 10 kilometres and 1 metre a second of what they said");
  expect(Math.abs(crossing.earthNmi - 186437) * NMI).toBeLessThan(10);
  expect(Math.abs(crossing.ftPerSec - 2990) * FT * 1000).toBeLessThan(1);
  expect(sampleRows(data.out, 1)[4]).toBeLessThan(2);
  // The chart is of exactly those rows.
  expect(script).toContain("const coasting = flight.out.filter((row) => row[0] >= DAYS.tli && row[0] <= DAYS.loi);");
  // Arriving at 2.5 km/s relative to the Moon (8,250 ft/s), 1.7 after the
  // burn (5,479 ft/s).
  expect(data.checks.arrivalKmPerSec.toFixed(1)).toBe("2.5");
  expect((5479 * FT).toFixed(1)).toBe("1.7");
  expect(sampleRows(data.columbia, DAYS.loiEnd + 0.001)[4].toFixed(1)).toBe("1.7");
  expect(page).toContain('<span class="stat-label">Arriving</span><span class="stat-value">2.5 <small>km/s</small></span>');
  expect(page).toContain('<span class="stat-label">After the burn</span><span class="stat-value">1.7 <small>km/s</small></span>');
  // "between 111 and 314 kilometres above the Moon": 60.0 by 169.7 nautical
  // miles in the record; the rebuilt orbit, under a plain round Moon's
  // gravity, comes within ten kilometres of both.
  expect([Math.round(60.0 * NMI), Math.round(169.7 * NMI)]).toEqual([111, 314]);
  expect(Math.abs(data.checks.firstOrbitKm[0] - 111)).toBeLessThan(10);
  expect(Math.abs(data.checks.firstOrbitKm[1] - 314)).toBeLessThan(10);
  expect(page).toContain("in orbit, between 111 and 314 kilometres above the Moon");
  // Thirty times round the Moon.
  expect(Math.round(data.checks.lunarOrbits)).toBe(30);
  expect(page).toContain("after 30 times round the Moon");
  // The lander's low point: "about 15 kilometres" (7.8 nautical miles in the
  // record; powered descent began 6.4 up).
  expect(Math.round((7.8 * NMI) / 5) * 5).toBe(15);
  expect(data.checks.descentOrbitLowKm).toBeGreaterThan(10);
  expect(data.checks.descentOrbitLowKm).toBeLessThan(16);
  expect(data.checks.pdiMissKm).toBeLessThan(5);
  // Eagle's path ends at rest on the ground at the landing site, stays
  // there, and leaves from there.
  const site = (day: number) => { const up = flight.siteFrame(day).up; return up.map((v: number) => v * data.siteRadiusKm); };
  for (const day of [DAYS.landing, (DAYS.landing + DAYS.lunarLiftoff) / 2, DAYS.lunarLiftoff]) {
    const row = sampleRows(data.eagle, day), here = site(day);
    expect(norm(row.slice(1, 4).map((v: number, i: number) => v - here[i])), utc(day)).toBeLessThan(0.05);
    expect(row[4]).toBeLessThan(0.01);
  }
  // The two craft are in the same place when they part and when they meet.
  for (const day of [DAYS.undocking + 0.0195, DAYS.redocking]) {
    const a = sampleRows(data.columbia, day), b = sampleRows(data.eagle, day);
    expect(norm(a.slice(1, 4).map((v: number, i: number) => v - b[i + 1]))).toBeLessThan(5);
  }
  // "sent them home at 2.6 kilometres a second": 8,589 ft/s.
  expect((8589 * FT).toFixed(1)).toBe("2.6");
  // "hit the top of the atmosphere at 11 kilometres a second": 36,194 ft/s.
  expect(data.checks.entryKmPerSec.toFixed(0)).toBe("11");
  expect(Math.abs(altitude(sampleRows(data.back, DAYS.entry), EARTH_RADIUS_KM) - 121.9)).toBeLessThan(1);
  expect(script).toContain("'Top of the air · 122 km up'");
  // And ends in the Pacific at 13.30° N, 169.15° W.
  const end = data.back.at(-1), sea = flight.onEarth(DAYS.splashdown, 13.3, -169.15);
  expect(Math.acos(Math.min(1, dot(end.slice(1, 4), sea) / norm(end.slice(1, 4)))) * 6371).toBeLessThan(2);
  // Out and back, each path is one piece: no step jumps.
  for (const rows of [data.out, data.back]) {
    for (let i = 1; i < rows.length; i++) {
      const step = norm(rows[i].slice(1, 4).map((v: number, k: number) => v - rows[i - 1][k + 1]));
      expect(step / ((rows[i][0] - rows[i - 1][0]) * 86400), `step ${i}`).toBeLessThan(11.5);
    }
  }
});

test("behind the Moon, out of contact: once an orbit, for three quarters of an hour", () => {
  const { blackouts } = data.checks;
  // Thirty-one passes: one on the way in, thirty in orbit, the last of them
  // during the burn for home.
  expect(blackouts).toHaveLength(31);
  const minutes = blackouts.map(([from, to]: number[]) => (to - from) / 60);
  for (const span of minutes.slice(1, -1)) { expect(span).toBeGreaterThan(43); expect(span).toBeLessThan(47); }
  // The page's figure is NASA's, not the rebuilt path's: the commentator, as
  // the spacecraft went behind the Moon, "We'll reacquire the spacecraft
  // again in a little over 45 minutes" (Apollo 11 PAO mission commentary,
  // https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11transcript_pao.html).
  // "About two hours" a turn: "30 lunar orbits lasting 59 hours 30 minutes
  // 25.79 seconds" (Apollo by the Numbers, p. 98).
  expect(page).toContain("Each trip round the Moon took about two hours, and for about 45 minutes of it the spacecraft was behind the Moon, out of touch with Earth.");
  expect((59 * 60 + 30) / 30 / 60).toBeCloseTo(2, 1);
  expect(page).toContain("for about 45 minutes could speak to nobody at all");
  // Both big burns happened there: braking in, and leaving for home.
  for (const [burn, pass] of [["loi", 0], ["tei", 30]] as const) {
    expect(data.events[burn]).toBeGreaterThan(blackouts[pass][0]);
    expect(data.events[burn]).toBeLessThan(blackouts[pass][1]);
  }
  expect(page).toContain("There, out of contact, it had to fire its engine for <strong>six minutes</strong>");
  expect(page).toContain("Then, behind the Moon once more, Columbia's engine burned for two and a half minutes");
  // So did the burn that started Eagle down: "A short burn behind the Moon".
  expect(blackouts.some(([from, to]: number[]) => data.events.doi > from && data.events.doi < to)).toBe(true);
  // The page's own test of it agrees with the builder's at every sample.
  let agreed = 0;
  for (const row of data.columbia) {
    const seconds = row[0] * 86400;
    if (blackouts.some(([from, to]: number[]) => Math.abs(seconds - from) < 90 || Math.abs(seconds - to) < 90)) continue;
    expect(flight.hidden(row.slice(1, 4), row[0]), utc(row[0])).toBe(blackouts.some(([from, to]: number[]) => seconds > from && seconds < to));
    agreed++;
  }
  expect(agreed).toBeGreaterThan(2000);
});

test("the Earth, the Moon and the Sun are where they were", () => {
  // The Moon on landing day: about 389,500 km away, and the landing site
  // 10.7° from sunrise (NASA planned the landing for a Sun 10.8° up).
  expect(Math.abs(norm(flight.moonAt(DAYS.landing)) - data.checks.moonAtLandingKm)).toBeLessThan(3);
  expect(Math.abs(data.checks.sunAtSiteDeg - 10.8)).toBeLessThan(0.2);
  // JPL Horizons (https://ssd.jpl.nasa.gov/api/horizons.api, the Sun from
  // 23.47297° E, 0.67408° N on the Moon, QUANTITIES=4) at 1969-07-20 20:17:40
  // UTC: azimuth 88.805°, elevation 10.703°.
  const HORIZONS_SUN_AT_LANDING = { azimuth: 88.805, elevation: 10.703 };
  {
    const frame = flight.siteFrame(DAYS.landing), sun = flight.sunDirection(DAYS.landing);
    // The builder's figure is the Sun seen from the site. The page lights
    // its scenes with the Sun's direction from the Earth, which from the Moon
    // is up to 0.15° different.
    expect(Math.abs(data.checks.sunAtSiteDeg - HORIZONS_SUN_AT_LANDING.elevation)).toBeLessThan(0.05);
    expect(Math.abs(Math.asin(dot(sun, frame.up)) * 180 / Math.PI - HORIZONS_SUN_AT_LANDING.elevation)).toBeLessThan(0.2);
    expect(Math.abs(Math.atan2(dot(sun, frame.east), dot(sun, frame.north)) * 180 / Math.PI - HORIZONS_SUN_AT_LANDING.azimuth)).toBeLessThan(0.2);
  }
  const frame = flight.siteFrame(DAYS.landing), sun = flight.sunDirection(DAYS.landing);
  expect(Math.asin(dot(sun, frame.up)) * 180 / Math.PI).toBeCloseTo(data.checks.sunAtSiteDeg, 0);
  // The Sun was in the east at the landing site.
  expect(dot(sun, frame.east)).toBeGreaterThan(0.9);
  // The Moon keeps one face to the Earth: the middle of its near side
  // points home, within the ten degrees or so it rocks by.
  for (const day of [0, 3, 5, 8]) {
    const toEarth = flight.moonAt(day).map((v: number) => -v), axes = flight.moonAxes(day);
    expect(Math.acos(dot(axes[0], toEarth) / norm(toEarth)) * 180 / Math.PI, `day ${day}`).toBeLessThan(10.5);
    for (const axis of axes) expect(norm(axis)).toBeCloseTo(1, 4);
    expect(dot(axes[0], axes[2])).toBeCloseTo(0, 3);
  }
  // Earth's pole leans 23.4° from the pole of its orbit, and Florida is on
  // the sunlit side at lift-off: 09:32 in the morning there.
  expect(Math.acos(data.earth.pole[2]) * 180 / Math.PI).toBeCloseTo(23.44, 1);
  const pad = flight.onEarth(0, data.sites.pad.lat, data.sites.pad.lon);
  expect(dot(pad, flight.sunDirection(0))).toBeGreaterThan(0.4);
  // The first sample of the climb is over the pad.
  expect(Math.acos(Math.min(1, dot(pad, data.out[0].slice(1, 4)) / norm(data.out[0].slice(1, 4)))) * 6371).toBeLessThan(3);
  // Splashdown was at dawn in the middle of the Pacific.
  const sea = flight.onEarth(DAYS.splashdown, 13.3, -169.15);
  expect(Math.abs(dot(sea, flight.sunDirection(DAYS.splashdown)))).toBeLessThan(0.2);
  // The wide view's frame keeps the Moon on its x axis.
  for (const day of [1, 4, 7]) {
    const turned = flight.inFrame(flight.turning(day), flight.moonAt(day));
    expect(turned[0]).toBeGreaterThan(350000);
    expect(Math.abs(turned[1])).toBeLessThan(1);
    expect(Math.abs(turned[2])).toBeLessThan(1);
  }
  expect(page).toContain("This view turns with the Moon, so the Moon stays still and the path there and back makes a figure of eight.");
  // In that frame the path out and the path back cross: a figure of eight.
  const side = (rows: number[][], day: number) => flight.inFrame(flight.turning(day), sampleRows(rows, day).slice(1, 4))[1];
  expect(Math.sign(side(data.out, 1.5))).toBe(-Math.sign(side(data.back, 6.6)));
});

test("the last 75 seconds end at the surveyed lander, even with rounded trajectory times", () => {
  const approach = flight.finalApproach();
  expect(approach[0][0]).toBeLessThanOrEqual(chapterDay.touchdown(0));
  for (let i = 1; i < approach.length; i++) {
    expect(approach[i][0]).toBeGreaterThan(approach[i - 1][0]);
    expect(approach[i][3]).toBeGreaterThanOrEqual(0);
  }
  expect(approach.at(-1)).toEqual([DAYS.landing, 0, 0, 0]);
  expect(sampleRows(approach, chapterDay.touchdown(1)).slice(1)).toEqual([0, 0, 0]);
});

test("the landing photograph covers the moonwalk at 50 cm per pixel and the detail maps stay small", () => {
  const { near, detail, orbital } = TERRAIN;
  expect(detail.west).toBeLessThanOrEqual(near.west);
  expect(detail.east).toBeGreaterThanOrEqual(near.east);
  expect(detail.south).toBeLessThanOrEqual(near.south);
  expect(detail.north).toBeGreaterThanOrEqual(near.north);
  const wide = readFileSync(root + ASSETS + "tranquility.jpg");
  expect([wide[0], wide[1]]).toEqual([0xff, 0xd8]);
  expect(wide.length).toBeLessThan(230 * 1024);
  expect(script).toContain("'tranquility.jpg'");
  for (const [file, width, height, limit] of [
    ["approach.webp", (detail.east - detail.west) / 0.5, (detail.north - detail.south) / 0.5, 500],
    ["slopes.webp", (orbital.east - orbital.west) * 32, (orbital.north - orbital.south) * 32, 350],
    ["mare.webp", (orbital.east - orbital.west) * 22.5, (orbital.north - orbital.south) * 22.5, 185],
    ["soil.webp", 256, 256, 24],
  ] as const) {
    const picture = readFileSync(root + ASSETS + file);
    expect(picture.toString("ascii", 8, 16)).toBe("WEBPVP8 ");
    expect(picture.readUInt16LE(26) & 0x3fff).toBe(width);
    expect(picture.readUInt16LE(28) & 0x3fff).toBe(height);
    expect(picture.length, file).toBeLessThan(limit * 1024);
    expect(script).toContain(`'${file}'`);
  }
});

test("the colour and slopes from orbit line up with the global Moon and Tranquility Base", () => {
  const { orbital, lander } = TERRAIN;
  const source = script.match(/function orbitalDetail\(kit, material\)[^]*?\n}\n/)![0];
  const maps = new Map<string, THREE.Texture>();
  const defer = (_kit: unknown, file: string, apply: (texture: THREE.Texture) => void) => () => {
    const texture = new THREE.Texture();
    maps.set(file, texture);
    apply(texture);
  };
  const orbitalDetail = new Function("TERRAIN", "ASSETS", "deferredMap", "return " + source)(TERRAIN, ASSETS, defer);
  const global = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map: global });
  orbitalDetail({ THREE }, material)();
  const slopes = maps.get(ASSETS + "slopes.webp")!;
  expect(material.normalMap).toBe(slopes);
  expect(material.map).toBe(global);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  expect(shader.uniforms.mare.value).toBe(maps.get(ASSETS + "mare.webp"));
  slopes.updateMatrix();
  const uv = (lon: number, lat: number) => new THREE.Vector2((180 + lon) / 360, (90 + lat) / 180).applyMatrix3(slopes.matrix);
  expect(uv(orbital.west, orbital.south).length()).toBeCloseTo(0, 6);
  expect(uv(orbital.east, orbital.north).distanceTo(new THREE.Vector2(1, 1))).toBeCloseTo(0, 6);
  const site = uv(lander.lon, lander.lat);
  expect(site.x).toBeCloseTo(0.367, 3);
  expect(site.y).toBeCloseTo(0.261, 3);
});

test("the ground is the Lunar Reconnaissance Orbiter's, cut but not reshaped", () => {
  const bin = readFileSync(root + ASSETS + "terrain.bin");
  const { wide, near, lander } = TERRAIN;
  expect(bin.length).toBe((wide.width * wide.height + near.width * near.height) * 2);
  expect(bin.length).toBeLessThan(220 * 1024);
  const grids = terrainGrids(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  for (const [grid, heights] of [[wide, grids.wide], [near, grids.near]] as const) {
    expect((grid.east - grid.west) / grid.step).toBe(grid.width);
    expect((grid.north - grid.south) / grid.step).toBe(grid.height);
    let low = Infinity, high = -Infinity;
    for (const value of heights) { low = Math.min(low, value); high = Math.max(high, value); }
    expect(low / 100).toBeCloseTo(grid.lowM, 1);
    expect(high / 100).toBeCloseTo(grid.highM, 1);
    // The ground under the lander is the zero of both grids.
    expect(Math.abs(groundAt(heights, grid, 0, 0))).toBeLessThan(grid.step === 2 ? 0.3 : 1.5);
  }
  // The two grids are the same ground: they agree where they overlap.
  for (const [east, north] of [[100, 50], [-150, -120], [60, 0], [-20, 170]]) {
    expect(Math.abs(groundAt(grids.wide, wide, east, north) - groundAt(grids.near, near, east, north)), `${east},${north}`).toBeLessThan(2.5);
  }
  // A flat sea of lava: nothing within a kilometre is 40 m above or below
  // the lander. It is drawn at its true height.
  expect(wide.highM - wide.lowM).toBeLessThan(70);
  expect(page).toContain("drawn at its true height");
  expect(script).toContain("position.setY(i, heights[i] / 100)");
  // The small crater the commander walked to is a hollow, 60 m east; the
  // big one Eagle was steered past is a deeper one, half a kilometre east.
  expect(groundAt(grids.near, near, PLACES.walkedTo.east, PLACES.walkedTo.north)).toBeLessThan(-2);
  expect(groundAt(grids.wide, wide, PLACES.boulders.east, PLACES.boulders.north)).toBeLessThan(-15);
  expect(Math.round(Math.hypot(PLACES.walkedTo.east, PLACES.walkedTo.north) / 10) * 10).toBe(FARTHEST_WALK_M);
  expect(FARTHEST_WALK_M).toBe(60);
  // NASA's records disagree on the farthest walk: "200 feet (60 m), when the
  // commander visited a crater" (Apollo by the Numbers, p. 97) against "both
  // ranging up to about 100 meters from the LM"
  // (https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C).
  // So 60 m is given as the distance to the crater, which both the Lunar
  // Surface Journal ("60 meters east of the LM") and the orbiter's picture
  // support, and the page says the records differ, with both linked.
  expect(page).toContain('<span class="stat-label">To the small crater</span><span class="stat-value">60 <small>m</small></span>');
  expect(page).toContain('<a href="https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf">One NASA record</a> gives that as the farthest anyone went; <a href="https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C">another</a> says “up to about 100 meters”.');
  expect(page).toContain("NASA's records put the farthest walk at 60 to 100 metres.");
  for (const flat of ["Farthest from Eagle", "they did inside it", "never went more than 60 metres", "fitted inside twice that width"]) expect(page).not.toContain(flat);
  // The lander is where the orbiter's picture shows it, a few metres from
  // where the 1969 record put it.
  expect(Math.hypot(lander.offEastM, lander.offNorthM)).toBeLessThan(10);
  expect(Math.abs(lander.lat - data.sites.landing.lat) * 30323).toBeCloseTo(lander.offNorthM, 0);
  expect(readme).toContain("6.8 m east and 1.9 m north");
  for (const text of [
    "NAC_DTM_APOLLO11", "920da622e3d7c3f047c67a970b5429aaadf00f886804e3fc6c72f6e5298043e9", "NASA/GSFC/Arizona State University",
    "NAC_DTM_APOLLO11_M150361817_50CM.IMG", "NAC_DTM_APOLLO11_M150361817_2M.IMG", "22 January 2011", "tools/build-apollo-11-terrain.ts",
  ]) expect(readme).toContain(text);
  expect(page).toContain("heights measured, and pictures taken, by NASA's Lunar Reconnaissance Orbiter on 22 January 2011");
  // The picture's light is not the landing's, and the page says so. Horizons
  // (same query as above) at 2011-01-22 18:56 UTC, when LROC's product page
  // (https://wms.lroc.asu.edu/lroc/view_rdr/NAC_DTM_APOLLO11) starts image
  // M150361817: azimuth 270.539°, elevation 27.406°.
  const HORIZONS_SUN_IN_PICTURE = { azimuth: 270.539, elevation: 27.406 };
  expect(page).toContain("In those pictures the Sun is in the west, about 27° up. When Eagle landed it was in the east and lower, about 11° up, so the shadows fell the other way.");
  expect(Math.round(HORIZONS_SUN_IN_PICTURE.elevation)).toBe(27);
  expect(Math.round(10.703)).toBe(11);
  expect(page).not.toContain("low in the west");
  expect(page).toContain("The ground is a picture from 2011, with the Sun in the west; on the day the Sun was in the east.");
  // The lander on that ground is lit as the picture is. Scene x is east, y
  // up, z south.
  const [sx, sy, sz] = script.match(/const PICTURE_LIGHT = \{ sun: \[(-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\]/)!.slice(1).map(Number);
  expect(Math.abs(Math.atan2(sy, Math.hypot(sx, sz)) * 180 / Math.PI - HORIZONS_SUN_IN_PICTURE.elevation)).toBeLessThan(1);
  expect(Math.abs((Math.atan2(sx, -sz) * 180 / Math.PI + 360) % 360 - HORIZONS_SUN_IN_PICTURE.azimuth)).toBeLessThan(1);
  // The big crater is the one the International Astronomical Union's
  // gazetteer lists as West: 0.19 km across at 0.67° N, 23.49° E
  // (https://planetarynames.wr.usgs.gov/SearchResults?Target=16_Moon&Feature%20Name=West),
  // which is 510 m east of the lander, give or take the 150 m of a
  // hundredth of a degree.
  const westCraterEastM = (23.49 - lander.lon) * (Math.PI / 180) * 1737400 * Math.cos(lander.lat * Math.PI / 180);
  expect(Math.abs(PLACES.boulders.east - westCraterEastM)).toBeLessThan(150);
  // The small one is "60 meters east of the LM", and the instruments are
  // south of it: the reflector 18 m and the seismometer 24 m from the southern
  // footpad (Apollo Lunar Surface Journal,
  // https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.clsout.html).
  expect(Math.abs(Math.hypot(PLACES.walkedTo.east, PLACES.walkedTo.north) - 60)).toBeLessThan(5);
  expect(PLACES.instruments.north).toBeLessThan(-18);
  expect(PLACES.instruments.north).toBeGreaterThan(-24 - 9.4 / 2);
  expect(Math.abs(PLACES.instruments.east)).toBeLessThan(5);
  // And the lander is where NASA's archive says the orbiter found it:
  // 0.67416° N, 23.47314° E
  // (https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C).
  expect(Math.abs(lander.lat - 0.67416) * 30323).toBeLessThan(3);
  expect(Math.abs(lander.lon - 23.47314) * 30323).toBeLessThan(3);
  // Fetched only as the Moon comes near.
  expect(script).toContain("arrival: [moon, ground]");
  expect(script).not.toMatch(/await fetch\(ASSETS \+ 'terrain\.bin'\)/);
});

test("the live figures are worked out on the device", () => {
  // The Moon is 356,000 to 407,000 km away, centre to centre, and a flash of
  // light takes about two and a half seconds there and back.
  for (const at of ["2026-12-01T00:00Z", "2027-03-14T09:00Z", "2028-07-20T20:17Z", "2031-01-01T00:00Z"]) {
    const now = flight.live(Date.parse(at));
    expect(now.moonKm, at).toBeGreaterThan(356000);
    expect(now.moonKm, at).toBeLessThan(407000);
    expect(now.laserSeconds, at).toBeGreaterThan(2.3);
    expect(now.laserSeconds, at).toBeLessThan(2.7);
    expect(now.laserSeconds).toBeCloseTo((2 * (now.moonKm - 6371 - MOON_RADIUS_KM)) / 299792.458, 6);
  }
  // Astronomy Engine against Horizons at the landing: the same distance.
  expect(Math.abs(flight.live(flight.msOf(DAYS.landing)).moonKm - data.checks.moonAtLandingKm)).toBeLessThan(60);
  // The markup ships the figures for one stated day.
  const shipped = flight.live(Date.parse("2026-12-01T00:00Z"));
  // JPL Horizons (https://ssd.jpl.nasa.gov/api/horizons.api, COMMAND='301',
  // CENTER='500@399', QUANTITIES='20', RANGE_UNITS='KM'): the Moon's distance
  // from Earth's centre at sixteen moments across ten years.
  const HORIZONS_MOON_KM: [string, number][] = [
    ["2026-12-01T00:00Z", 376441.4], ["2027-03-14T09:00Z", 375103.4], ["2027-10-02T17:30Z", 379138.2], ["2028-07-20T20:17Z", 368938.6],
    ["2029-01-09T03:45Z", 373263.2], ["2029-11-23T12:00Z", 400215.0], ["2030-06-15T22:10Z", 359016.4], ["2031-01-01T00:00Z", 392493.8],
    ["2031-08-28T06:20Z", 365315.4], ["2032-04-11T14:00Z", 376449.0], ["2033-02-03T19:40Z", 364989.6], ["2033-09-17T01:15Z", 386208.8],
    ["2034-05-30T10:30Z", 406019.2], ["2035-03-08T16:00Z", 384863.3], ["2035-12-25T08:00Z", 397589.6], ["2036-07-20T20:17Z", 365258.5],
  ];
  // The device's sum is within 60 km of each (the worst is 51), so the page
  // shows the distance to the nearest thousand kilometres and no finer, and
  // the laser time, which also takes the Moon to be overhead, to a tenth of
  // a second.
  const LIVE_TOLERANCE_KM = 60;
  for (const [at, km] of HORIZONS_MOON_KM) {
    const device = flight.live(Date.parse(at)).moonKm;
    expect(Math.abs(device - km), at).toBeLessThan(LIVE_TOLERANCE_KM);
    expect(Math.abs(Math.round(device / LIVE_KM_STEP) - Math.round(km / LIVE_KM_STEP)), at).toBeLessThanOrEqual(1);
  }
  expect(LIVE_KM_STEP).toBe(1000);
  expect(LIVE_KM_STEP).toBeGreaterThan(10 * LIVE_TOLERANCE_KM);
  expect((2 * LIVE_TOLERANCE_KM) / 299792.458).toBeLessThan(0.05);
  const km = (Math.round(shipped.moonKm / LIVE_KM_STEP) * LIVE_KM_STEP).toLocaleString("en-US");
  expect(km).toBe((Math.round(HORIZONS_MOON_KM[0][1] / LIVE_KM_STEP) * LIVE_KM_STEP).toLocaleString("en-US"));
  expect(page).toContain(`<span class="stat-label" id="hero-asof">The Moon, on 1 Dec 2026</span><span class="stat-value live">about <span id="hero-moon-km">${km}</span> <small>km away</small></span>`);
  expect(page).toContain(`<span class="stat-label" id="now-asof">The Moon, on 1 Dec 2026</span><span class="stat-value live">about <span id="now-moon-km">${km}</span> <small>km</small></span>`);
  expect(page).toContain(`about <span id="now-laser">${shipped.laserSeconds.toFixed(1)}</span> <small>s</small>`);
  expect(script).toContain("const liveKm = (km) => whole(Math.round(km / LIVE_KM_STEP) * LIVE_KM_STEP);");
  expect(script).toContain("SPACE.setText($('now-laser'), now.laserSeconds.toFixed(1));");
  expect(script).not.toContain("whole(now.moonKm)");
  expect(page).toContain("shown to the nearest thousand kilometres: checked at sixteen dates from 2026 to 2036, the sum agrees with JPL's to within 60 kilometres");
  expect(HORIZONS_MOON_KM).toHaveLength(16);
  expect(page).toContain(`<span id="now-years">${shipped.yearsSince.toFixed(1)}</span>`);
  expect(script).toContain("SPACE.setText($('hero-asof'), 'The Moon, right now');");
  expect(script).toContain("SPACE.setText($('now-asof'), 'The Moon, right now');");
  expect(page).toContain("The distance is worked out on your device, from the centre of the Earth to the centre of the Moon, and shown");
});

test("every chapter in the markup has a rail link and a known set", () => {
  const chapters = [...page.matchAll(/<section class="chapter[^"]*" id="([^"]+)" data-stage="([^"]+)">/g)];
  expect(chapters.map((m) => m[1])).toEqual([
    "hero", "craft", "launch", "coast", "arrival", "landing", "touchdown", "surface", "alone", "home", "return", "splashdown", "today", "future",
  ]);
  const stages = ["craft", "earth", "earthmoon", "moon", "tranquility", "base"];
  for (const [, id, stage] of chapters) {
    expect(stages, `${id} names an unknown set`).toContain(stage);
    expect(page, `no rail link for ${id}`).toContain(`<a href="#${id}">`);
    expect(script, `${id} has no scene`).toMatch(new RegExp(`\\b${id}: (\\{|flying\\()`));
  }
  for (const stage of stages) expect(script).toContain(`${stage}: [`);
  const stageOf = Object.fromEntries(chapters.map((m) => [m[1], m[2]]));
  expect([stageOf.launch, stageOf.splashdown]).toEqual(["earth", "earth"]);
  expect([stageOf.coast, stageOf.return]).toEqual(["earthmoon", "earthmoon"]);
  expect([stageOf.arrival, stageOf.landing, stageOf.alone, stageOf.home]).toEqual(["moon", "moon", "moon", "moon"]);
  expect([stageOf.touchdown, stageOf.surface, stageOf.today]).toEqual(["tranquility", "base", "base"]);
  const dated = chapters.filter((m) => m[2] !== "craft").map((m) => m[1]);
  expect(Object.keys(chapterDay)).toEqual(dated);
  // Each card is dated the day, or days, it plays.
  const kicker = (id: string) => page.slice(page.indexOf(`id="${id}"`)).match(/<div class="card-kicker">([^<]+)</)![1];
  const dayOfMonth = (day: number) => new Date(flight.msOf(day)).getUTCDate();
  for (const id of dated.filter((id) => id !== "today")) {
    const days = [...kicker(id).matchAll(/\b(\d{1,2})\b(?! ?\d{3})/g)].map((m) => Number(m[1])).filter((n) => n >= 16 && n <= 24);
    expect(days.length, id).toBeGreaterThan(0);
    expect(days[0], id).toBe(dayOfMonth(chapterDay[id](0.02)));
    expect(days.at(-1), id).toBe(dayOfMonth(chapterDay[id](1)));
    expect(kicker(id)).toContain("July 1969");
  }
});

test("the story's clock only runs forward, from lift-off to today", () => {
  let last = 0;
  for (const [id, day] of Object.entries(chapterDay)) {
    for (let p = 0; p <= 1.0001; p += 0.02) {
      expect(day(p), `${id} at ${p.toFixed(2)}`).toBeGreaterThanOrEqual(last);
      last = day(p);
    }
  }
  expect(chapterDay.launch(0)).toBe(0);
  expect(chapterDay.launch(1)).toBe(chapterDay.coast(0));
  expect(chapterDay.coast(1)).toBe(chapterDay.arrival(0));
  // Both chapters at the Moon's far side play the burn that happened there.
  expect(chapterDay.arrival(0)).toBeLessThan(DAYS.loi);
  expect(chapterDay.arrival(1)).toBeGreaterThan(DAYS.loiEnd + 0.08);
  expect(chapterDay.home(1)).toBeGreaterThan(DAYS.teiEnd);
  // The landing is told in two: from orbit to the last minute and a
  // quarter, then that over the real ground.
  expect(chapterDay.landing(0)).toBe(DAYS.undocking);
  expect(chapterDay.landing(1)).toBe(chapterDay.touchdown(0));
  expect(Math.round((DAYS.landing - chapterDay.touchdown(0)) * 86400)).toBe(FINAL_SECONDS);
  expect(chapterDay.touchdown(0.8)).toBe(DAYS.landing);
  expect(chapterDay.touchdown(1)).toBe(DAYS.landing);
  // The walk: from before the first step to the hatch closing.
  expect(chapterDay.surface(0)).toBeLessThan(DAYS.firstStep);
  expect(chapterDay.surface(1)).toBe(DAYS.hatchClosed);
  expect(chapterDay.alone(1)).toBeLessThan(DAYS.lunarLiftoff);
  expect(chapterDay.home(0)).toBeLessThan(DAYS.lunarLiftoff);
  expect(chapterDay.return(1)).toBe(chapterDay.splashdown(0));
  expect(chapterDay.splashdown(1)).toBe(DAYS.splashdown);
  expect(chapterDay.today(0)).toBeGreaterThan(20000);
  // Every chapter plays inside the stretch of path it draws.
  expect(chapterDay.launch(1)).toBeLessThan(DAYS.tli + 0.06);
  expect(chapterDay.splashdown(0)).toBeGreaterThan(DAYS.entry - 0.06);
  expect(script).toContain("flight.out.filter((row) => row[0] <= DAYS.tli + 0.06)");
  expect(script).toContain("flight.back.filter((row) => row[0] >= DAYS.entry - 0.06)");
});

test("the model is NASA's two spacecraft, docked, with every part the page names", () => {
  const glb = readFileSync(root + ASSETS + "apollo.glb");
  expect(glb.toString("utf8", 0, 4)).toBe("glTF");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  const names = json.nodes.map((node: { name?: string }) => node.name);
  expect(PARTS.map((part) => part.key)).toEqual(["CommandModule", "ServiceModule", "Engine", "Thrusters", "AscentStage", "Hatch", "Radar", "DescentStage", "LandingEngine", "Legs", "Ladder"]);
  const tool = readFileSync(new URL("./tools/build-apollo-11-model.py", import.meta.url), "utf8");
  for (const part of PARTS) {
    expect(names, `model has no ${part.key}`).toContain(part.key);
    expect(names, `model has no label anchor for ${part.key}`).toContain(`Hotspot_${part.key}`);
    expect(readme).toContain("| `" + part.key + "` |");
    expect(tool).toContain(`'${part.key}'`);
    expect(part.text.length, part.key).toBeGreaterThan(80);
  }
  // Two groups, so the lander can stand on the Moon by itself.
  expect(names).toContain("Columbia");
  expect(names).toContain("Eagle");
  expect(names).toHaveLength(PARTS.length * 2 + 2);
  const children = (group: string) => json.nodes.find((node: { name: string }) => node.name === group).children.map((i: number) => names[i]);
  for (const part of PARTS.slice(0, 4)) expect(children("Columbia")).toContain(part.key);
  for (const part of PARTS.slice(4)) expect(children("Eagle")).toContain(part.key);
  expect(script).toContain("model.getObjectByName('Eagle').clone(true)");
  // What stayed on the Moon is the lander's lower half, and today's view
  // shows only that.
  expect(LEFT_BEHIND).toEqual(["DescentStage", "LandingEngine", "Legs", "Ladder"]);
  for (const key of LEFT_BEHIND) expect(children("Eagle")).toContain(key);
  expect(script).toContain("if (!node.isMesh) return;");
  expect(script).toContain("if (!LEFT_BEHIND.includes(node.name)) cabin.push(node);");
  expect(script).toContain("showCabin(false);");
  expect(page).toContain("Eagle's bottom half, which is still standing where it landed");
  // Meshopt-packed like the planet models, and nothing in it is a mirror.
  expect(json.extensionsRequired).toContain("EXT_meshopt_compression");
  expect(glb.length).toBeLessThan(640 * 1024);
  for (const material of json.materials) expect(material.pbrMetallicRoughness?.metallicFactor ?? 1, material.name).toBeLessThan(0.51);
  // Sources, credit and what was changed are on record.
  for (const text of [
    "https://github.com/nasa/NASA-3D-Resources", "379101dfcee399267addf771709107c35e826b0b9e5233272f123e4c8a585c4e", "4d7d37c8ee02c6649b578900fa3533d92b89e125380a2efaa75f5a66e81d43db",
    "Apollo Lunar Module.glb", "Apollo Soyuz.glb", "tools/build-apollo-11-model.py", "44,202 triangles", "free and without copyright",
  ]) expect(readme).toContain(text);
  // No Saturn V is drawn, and the README says why.
  expect(readdirSync(root + ASSETS).filter((file) => file.endsWith(".glb"))).toEqual(["apollo.glb"]);
  expect(readme).toContain("Saturn V");
  // What the cards say about the hardware is NASA's own account.
  const text = (key: string) => PARTS.find((part) => part.key === key)!.text;
  expect(text("CommandModule")).toContain("3.9 metres across");
  expect(text("ServiceModule")).toContain("14 minutes before");
  expect(text("LandingEngine")).toContain("twelve and a half minutes");
  expect(text("LandingEngine")).toContain("45 more seconds");
  expect(text("Legs")).toContain("9.4 metres apart");
  // The model's lander is not at real size: the README measures its footpads
  // 6.4 m apart against the published 9.4 m ("The distance between the ends
  // of the footpads on opposite landing legs was 9.4 m",
  // https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C).
  // Nothing a reader sees may say otherwise.
  expect(readme).toContain("| Footpads on opposite legs | 6.4 m apart | 9.4 m apart |");
  for (const words of [page, script, PARTS.map((part) => part.text).join(" ")]) {
    expect(words).not.toMatch(/lander[^.]{0,40}\bat (its )?(real|true) size/i);
    expect(words).not.toContain("Lander at real size");
  }
  expect(page).toContain("The lander's body is drawn close to its real size, but this model's legs are shorter than the real ones.");
  expect(page).toContain("its body is close to real size, but its legs are too short, so it stands lower and narrower than the real Eagle, whose footpads were 9.4 metres apart");
  expect(text("Legs")).toContain("this model’s legs are shorter");
  // Nor is the command ship Columbia exactly: it is NASA's Apollo-Soyuz
  // mesh, without the high-gain antenna ("four 79-cm diameter parabolic
  // dishes", https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059A).
  expect(page).toContain("The command ship is NASA's model of the one that flew in 1975, the same design as Columbia, fitted to Columbia's published length and width. Its cone is 3.3 metres tall where the real one was 3.65. It lacks the cluster of four small dish aerials that Columbia carried. No rocket is drawn.");
  // The same two records, and the Apollo 11 press kit
  // (https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_PressKit.pdf,
  // "Lunar Module Structures"), for what the parts are: "four identical banks
  // of four 450 N reaction control thrusters"; "a docking hatch for
  // connecting to the CSM on top"; "the 32-inch (0.81 m) square
  // inward-opening forward hatch"; "Footpads 37 inches (0.95 m) in diameter
  // ... provide vehicle 'floatation'"; a "thermal and micrometeoroid shield".
  // The service module "disintegrating" on the way in is the Mission
  // Report's word (p. 79).
  expect(text("Thrusters")).toContain("Sixteen small jets in four clusters");
  expect(text("Hatch")).toContain("A second hatch, in the roof, is where the lander joined the command ship.");
  expect(text("Legs")).toContain("a dish nearly a metre wide");
  expect(text("DescentStage")).not.toContain("gold foil");
  // Its colours are what NASA's photograph AS11-40-5927 shows
  // (https://images.nasa.gov/details/as11-40-5927): gold and orange foil and
  // black sheet, not gold alone.
  expect(text("DescentStage")).toContain("wrapped in thin gold, orange and black sheets");
  expect(PARTS.find((part) => part.key === "DescentStage")!.title).not.toContain("gold");
  expect(page).toContain('<a href="https://images.nasa.gov/details/as11-40-5927">');
  expect(text("ServiceModule")).toContain("broke up as it fell");
  expect(text("ServiceModule")).not.toContain("burned up");
  expect(text("Ladder")).toContain("02:56 UTC on 21 July 1969");
  expect(text("Ladder")).toContain("We came in peace for all mankind");
  expect(page).toContain("It stood 111 metres tall and weighed 2.8 million kilograms");
  // Stills, within the same budgets as the other missions'.
  const cover = readFileSync(root + ASSETS + "og-cover.png");
  expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(cover.length).toBeGreaterThan(10000);
  expect(cover.length).toBeLessThan(500 * 1024);
  for (const [still, limit] of [["poster.webp", 180], ["poster-800.webp", 60]] as const) {
    expect(statSync(root + ASSETS + still).size).toBeGreaterThan(10000);
    expect(statSync(root + ASSETS + still).size).toBeLessThan(limit * 1024);
  }
  expect(page).toContain("--mission-poster: url('/assets/missions/apollo-11/poster.webp')");
  expect(page).toContain('<meta property="og:image" content="https://tinyastronomer.com/assets/missions/apollo-11/og-cover.png">');
});

test("the recordings are NASA's, said as they were said, and sourced", () => {
  expect(Object.keys(RECORDINGS)).toEqual(["launch", "touchdown", "surface"]);
  expect(Object.values(RECORDINGS).flat().map((r) => r.key)).toEqual(["lift-off", "eagle-has-landed", "one-small-step"]);
  const said = (key: string) => Object.values(RECORDINGS).flat().find((r) => r.key === key)!.text;
  expect(said("lift-off")).toContain("16 July 1969");
  expect(said("lift-off")).toContain("We have a lift-off, thirty-two minutes past the hour. Lift-off on Apollo 11.");
  expect(said("eagle-has-landed")).toContain("20 July 1969");
  expect(said("eagle-has-landed")).toContain("“Houston, Tranquility Base here. The Eagle has landed.”");
  expect(said("eagle-has-landed")).toContain("You got a bunch of guys about to turn blue. We’re breathing again. Thanks a lot.");
  expect(said("one-small-step")).toContain("21 July 1969");
  expect(said("one-small-step")).toContain("“That’s one small step for man, one giant leap for mankind.”");
  // NASA's air-to-ground technical transcript
  // (https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11transcript_tec.html):
  // "Houston, Tranquility Base here." / "THE EAGLE HAS LANDED." / "Roger,
  // Tranquility. We copy you on the ground. You got a bunch of guys about to
  // turn blue. We're breathing again. Thanks a lot."; then "I'm at the foot
  // of the ladder ..." / "I'm going to step off the LM now." / "THAT'S ONE
  // SMALL STEP FOR (A) MAN, ONE GIANT LEAP FOR MANKIND." The Apollo Flight
  // Journal (https://apollojournals.org/afj/ap11fj/01launch.html) for the
  // launch: "...2, 1, zero, all engine running..., LIFT-OFF! We have a
  // lift-off, 32 minutes past the hour. Lift-off on Apollo 11." and "Tower
  // cleared."
  const plain = (text: string) => text.replace(/[“”]/g, '"').replace(/’/g, "'");
  expect(plain(said("eagle-has-landed"))).toContain('"Roger, Tranquility. We copy you on the ground. You got a bunch of guys about to turn blue. We\'re breathing again. Thanks a lot."');
  expect(plain(said("one-small-step"))).toContain('"I\'m going to step off the LM now."');
  // The recording has "ignition sequence start" and "all engine running";
  // NASA's commentary transcript prints "ignition sequence starts" and "all
  // engines running". The caption quotes only the words on which they agree.
  expect(said("lift-off")).toContain("“We have a lift-off, thirty-two minutes past the hour. Lift-off on Apollo 11.” Then: “Tower cleared.”");
  for (const disputed of ["Ignition sequence", "engine running", "engines running"]) expect(said("lift-off")).not.toContain(disputed);
  // Every quoted word, in order, is in one of those three NASA texts.
  const NASA_WORDS = [
    "We have a liftoff, 32 minutes past the hour. Liftoff on Apollo 11.", "Tower cleared.",
    "Houston, Tranquility Base here.", "THE EAGLE HAS LANDED.",
    "Roger, Tranquility. We copy you on the ground. You got a bunch of guys about to turn blue. We're breathing again. Thanks a lot.",
    "I'm going to step off the LM now.", "THAT'S ONE SMALL STEP FOR (A) MAN, ONE GIANT LEAP FOR MANKIND.",
  ].join(" ").toLowerCase().replace(/\(a\) /g, "").replace(/32/g, "thirty-two").replace(/liftoff/g, "lift-off").replace(/[^a-z' -]/g, "").replace(/\s+/g, " ");
  for (const recording of Object.values(RECORDINGS).flat()) {
    for (const [, quote] of plain(recording.text).matchAll(/"([^"]+)"/g)) {
      expect(NASA_WORDS, quote).toContain(quote.toLowerCase().replace(/[^a-z' -]/g, "").replace(/\s+/g, " ").trim());
    }
  }
  // The shipped clips are NASA's files: same length to a tenth of a second
  // (24.76 s, 14.78 s and 12.95 s as downloaded and measured with ffprobe;
  // the README's SHA-256 sums match the downloads).
  const mp3Seconds = (file: string) => {
    const bytes = readFileSync(root + ASSETS + "audio/" + file);
    let at = bytes[0] === 0x49 ? 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]) : 0, frames = 0, rate = 0;
    while (at + 4 < bytes.length && bytes[at] === 0xff && (bytes[at + 1] & 0xe0) === 0xe0) {
      const version = (bytes[at + 1] >> 3) & 3, bitrate = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160][bytes[at + 2] >> 4] * (version === 3 ? 0 : 1) || [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][bytes[at + 2] >> 4];
      rate = [[11025, 12000, 8000], [0, 0, 0], [22050, 24000, 16000], [44100, 48000, 32000]][version][(bytes[at + 2] >> 2) & 3];
      const pad = (bytes[at + 2] >> 1) & 1, samples = version === 3 ? 1152 : 576;
      at += Math.floor((samples / 8) * bitrate * 1000 / rate) + pad;
      frames += samples;
    }
    return frames / rate;
  };
  for (const [file, seconds] of [["lift-off.mp3", 24.76], ["eagle-has-landed.mp3", 14.78], ["one-small-step.mp3", 12.95]] as const) expect(Math.abs(mp3Seconds(file) - seconds), file).toBeLessThan(0.15);
  // He said it from the footpad, at the foot of the ladder, not on it; and
  // "The Eagle has landed" was not the first thing said from the surface
  // (the transcript has "Contact light" and the engine shutdown calls before
  // it), so the page does not call it that.
  expect(said("one-small-step")).toContain("The commander, standing on the footpad:");
  expect(said("one-small-step")).not.toContain("on the ladder");
  expect(page).not.toContain("first words spoken");
  expect(page).toContain("The call from the Moon to say Eagle was down, and mission control's answer.");
  // "thirty-two minutes past the hour": 13:32 UTC.
  expect(new Date(flight.epochMs).getUTCMinutes()).toBe(32);
  for (const [file, sha] of [
    ["590320main_ringtone_apollo11_countdown.mp3", "9f14d326e95356e096b181c807136dd460f5a30afae02d55135e84d5e3c0a6f0"],
    ["590333main_ringtone_eagleHasLanded_extended.mp3", "e1c47957a46fced583e9d8b61a0c377f8ad46300137b0bfb59f9f3a95c836c51"],
    ["590331main_ringtone_smallStep.mp3", "324691d7b1891959672567b0e6e7d43b659ba7af5e09e7883a473a27448380ac"],
  ]) {
    expect(readme).toContain(file);
    expect(readme).toContain(sha);
  }
  expect(readme).toContain("https://www.nasa.gov/historical-sounds/");
  expect(readme).toContain("https://www.nasa.gov/nasa-brand-center/images-and-media/");
  expect(page.split('<span class="clip-credit">NASA</span>').length - 1).toBe(3);
  expect(page).toContain('<a href="https://www.nasa.gov/historical-sounds/">Apollo 11 audio: NASA Historical Sounds</a>');
  const tool = readFileSync(new URL("./tools/build-mission-audio.ts", import.meta.url), "utf8");
  for (const { key } of Object.values(RECORDINGS).flat()) expect(tool).toContain(`"${key}": { source: `);
});

test("the page names no one, and says where its facts come from", () => {
  const words = page.replace(/<[^>]+>/g, " ") + " " + PARTS.map((part) => part.title + " " + part.text).join(" ")
    + " " + Object.values(RECORDINGS).flat().map((r) => r.text).join(" ") + " " + script;
  for (const name of ["Armstrong", "Aldrin", "Collins", "Neil", "Buzz", "Nixon", "Kennedy said", "Kranz", "Duke"]) expect(words, name).not.toContain(name);
  // Roles, and the two ships' call signs, carry the story.
  for (const role of ["the commander", "The lunar module pilot", "the command module pilot", "Columbia", "Eagle", "Mission control"]) expect(words).toContain(role);
  for (const source of [
    "https://ntrs.nasa.gov/citations/19710015566", "https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf", "https://ssd.jpl.nasa.gov/horizons/",
    "https://wms.lroc.asu.edu/lroc/view_rdr/NAC_DTM_APOLLO11", "https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1969-059C",
    "https://www.nasa.gov/learning-resources/for-kids-and-students/what-was-the-saturn-v-grades-5-8/",
    "https://www.nasa.gov/missions/apollo/apollo-11/laser-beams-reflected-between-earth-and-moon-boost-science/", "https://www.nasa.gov/humans-in-space/artemis/",
  ]) expect(page, source).toContain(`<a href="${source}">`);
  expect(page.match(/Reviewed Nov 30, 2026/g)).toHaveLength(2);
  // Figures from the record, as the cards give them.
  for (const sentence of [
    "into a big crater strewn with boulders, some of them three metres across or more.",
    "A warning light came on with 72 seconds to go.", "with fuel for 45 more seconds, about 7 kilometres beyond where it had been aiming",
    "a smooth curve to the landing place, not the path it really flew", "That drift is measured by timing those laser flashes",
    "Tracking stations followed Apollo 11 by radio all the way",
    "It sounded four more times.", "collected 21.5 kilograms of rock and soil", '<span class="stat-value">2 h 31 min 40 s</span>',
    "more than six times their weight", "24 kilometres from the ship waiting for it", '<span class="stat-value">1.5 <small>million km</small></span>',
    '<span class="stat-value">3.8 <small>cm a year</small></span>', "a panel of 100 small mirrors",
    "Five more Apollo crews landed on the Moon, the last in December 1972.",
  ]) expect(page, sentence).toContain(sentence);
  // Apollo by the Numbers, Apollo 11 summary (pp. 93-98 of
  // https://www.nasa.gov/wp-content/uploads/2023/04/sp-4029.pdf): "boulders
  // of five to ten feet in diameter and larger"; "the red-line low-level fuel
  // quantity light at 102:44:28, just 72 seconds before landing";
  // "Approximately 45 seconds of firing time remained"; "The first of five
  // alarms occurred at 102:38:22"; "47.52 pounds (21.55 kg)"; "2 hours 31
  // minutes 40 seconds"; "200 feet (60 m)"; "828,743 n mi"; "13 n mi from the
  // recovery ship"; "shifted downrange about 4 n mi". The Mission Report
  // (p. 79) has the most the crew weighed on the way in: 6.51 g.
  expect(10 * 0.3048).toBeCloseTo(3, 1);
  expect(page).not.toContain("up to three metres across");
  expect(102 * 3600 + 45 * 60 + 39.9 - (102 * 3600 + 44 * 60 + 28)).toBeCloseTo(72, 0);
  expect(Math.round((102 * 3600 + 38 * 60 + 22 - data.events.pdi) / 60)).toBe(5);
  expect(page).toContain("Five minutes in, an alarm sounded");
  expect((47.52 * 0.45359237).toFixed(2)).toBe("21.55");
  expect(Math.round(200 * 0.3048 / 10) * 10).toBe(FARTHEST_WALK_M);
  expect(6.51).toBeGreaterThan(6);
  // NASA's own pages for the rest: the Saturn V "was 111 meters (363 feet)
  // tall" and "weighed 2.8 million kilograms"
  // (https://www.nasa.gov/learning-resources/for-kids-and-students/what-was-the-saturn-v-grades-5-8/);
  // the Moon is "drifting apart at the rate that fingernails grow, or 1.5
  // inches (3.8 centimeters) per year" and the Apollo 11 panel is "made of
  // 100 mirrors"
  // (https://www.nasa.gov/missions/apollo/apollo-11/laser-beams-reflected-between-earth-and-moon-boost-science/);
  // Artemis II "Launched April 1, 2026 ... splashdown April 10, 2026"
  // (https://www.nasa.gov/mission/artemis-ii/).
  expect(page).toContain("In April 2026 the four astronauts of NASA's Artemis II flew round the Moon and home again");
  expect(page).not.toContain("found by timing");
  expect(page).not.toContain("Nobody tracked");
  expect(page).not.toContain("nobody recorded");
  // 828,743 nautical miles flown; 13 nautical miles from the ship; 4 beyond the target.
  expect(((828743 * NMI) / 1e6).toFixed(1)).toBe("1.5");
  expect(Math.round(13 * NMI)).toBe(24);
  expect(Math.round(4 * NMI)).toBe(7);
  // Guide and teacher notes, as on every page.
  expect(page).toContain('<section class="guide guide-inline" id="guide" aria-labelledby="guide-title">');
  expect(page).toContain('<section class="guide-teach" aria-labelledby="guide-teach-title">');
});

/* The globes. The page turns each with `turnGlobe`, on a three.js sphere
   with the map laid straight on it. These tests run that same function, on
   that same sphere, without a browser. */
const E = (p: number[], out = new THREE.Vector3()) => out.set(p[0], p[2], -p[1]);
const turnGlobe = new Function("return " + script.match(/function turnGlobe\(kit, mesh, axes[^]*?\n}\n/)![0])() as (kit: unknown, mesh: THREE.Object3D, axes: number[][]) => void;
const globeKit = { THREE, E };
const DEG = 180 / Math.PI;
// Where on the map (degrees east, degrees north) a direction from the
// globe's centre lands, once the globe is turned to `axes`. On three's
// sphere u runs with φ from −x through +z, and v from the south pole up; on
// a map centred on longitude 0, u = (longitude + 180) / 360.
function mapPlace(axes: number[][], direction: number[]) {
  const mesh = new THREE.Object3D();
  turnGlobe(globeKit, mesh, axes);
  const local = E(direction).normalize().applyQuaternion(mesh.quaternion.clone().invert());
  const u = ((Math.atan2(local.z, -local.x) / (2 * Math.PI)) + 1) % 1;
  return { lon: u * 360 - 180, lat: Math.asin(local.y) * DEG };
}
const ffmpeg = Bun.which("ffmpeg");
// A map as 720 x 360 RGB, half a degree to the pixel, read as the page lays
// it on the sphere: centred on longitude 0, east to the right, north up.
function mapPixels(file: string) {
  const out = Bun.spawnSync([ffmpeg!, "-v", "error", "-i", root + file, "-vf", "scale=720:360:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout;
  expect(out.length).toBe(720 * 360 * 3);
  return (lat: number, lon: number) => {
    const sum = [0, 0, 0];
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
      const x = Math.min(719, Math.floor(((((lon + dx * 0.5 + 180) / 360) % 1 + 1) % 1) * 720)), y = Math.min(359, Math.max(0, Math.floor(((90 - lat - dy * 0.5) / 180) * 360)));
      for (let c = 0; c < 3; c++) sum[c] += out[(y * 720 + x) * 3 + c] / 9;
    }
    return sum;
  };
}

test("the globes are turned so that every point of the map is where Horizons puts it", () => {
  // The page's own sphere and conversion, and a map with nothing done to it.
  expect(script).toContain("new THREE.SphereGeometry(radius, 128, 80)");
  expect(read("mission-scene.js")).toContain("const E = (p, out = new THREE.Vector3()) => out.set(p[0], p[2], -p[1]);");
  for (const fiddle of ["map.offset", "map.repeat", "map.rotation", "flipY", "map.wrapS", "map.center"]) expect(script).not.toContain(fiddle);
  const sphere = new THREE.SphereGeometry(1, 128, 80), position = sphere.attributes.position, uv = sphere.attributes.uv;
  const vertex = new THREE.Vector3(), mesh = new THREE.Object3D();
  for (const [axesAt, days] of [[flight.earthAxes, [0, DAYS.tli, 4, DAYS.entry, DAYS.splashdown]], [flight.moonAxes, [DAYS.loi, DAYS.landing, DAYS.lunarLiftoff, DAYS.tei]]] as const) {
    for (const day of days) {
      const axes = axesAt(day);
      turnGlobe(globeKit, mesh, axes);
      let checked = 0;
      for (let i = 0; i < position.count; i += 7) {
        const lat = uv.getY(i) * 180 - 90, lon = uv.getX(i) * 360 - 180;
        if (Math.abs(lat) > 88) continue;
        // The map's pixel for (lat, lon) is drawn at this vertex ...
        vertex.fromBufferAttribute(position, i).applyQuaternion(mesh.quaternion);
        // ... and Horizons' axes put (lat, lon) here.
        const want = E(flight.surface(axes, lat, lon)).normalize();
        expect(vertex.angleTo(want) * DEG, `${lat}, ${lon} on day ${day}`).toBeLessThan(0.01);
        // The inverse used below for the markers agrees with the sphere.
        const back = mapPlace(axes, flight.surface(axes, lat, lon));
        expect(Math.abs(back.lat - lat)).toBeLessThan(0.01);
        expect(Math.abs(((back.lon - lon + 540) % 360) - 180)).toBeLessThan(0.01);
        checked++;
      }
      expect(checked).toBeGreaterThan(1000);
    }
  }
  // The markers. The launch pad's dot is over 28.608° N, 80.604° W on the
  // map (Kennedy Space Center pad 39A), give or take the 0.16° between a
  // map's latitude and the angle at Earth's centre that the dot is placed by:
  // 18 km, one pixel of the phone's map. The splashdown dot is over the
  // published 13.30° N, 169.15° W (Apollo by the Numbers, p. 98).
  const pad = mapPlace(flight.earthAxes(0.005), flight.onEarth(0.005, data.sites.pad.lat, data.sites.pad.lon));
  expect(Math.abs(pad.lon + 80.604)).toBeLessThan(0.01);
  expect(Math.abs(pad.lat - 28.608)).toBeLessThan(0.2);
  const sea = mapPlace(flight.earthAxes(DAYS.splashdown), flight.onEarth(DAYS.splashdown, 13.3, -169.15));
  expect(Math.abs(sea.lon + 169.15)).toBeLessThan(0.01);
  expect(Math.abs(sea.lat - 13.3)).toBeLessThan(0.1);
  expect(script).toContain("kit.E(flight.onEarth(day, sites.pad.lat, sites.pad.lon), pad.position);");
  expect(script).toContain("kit.E(flight.onEarth(day, sites.splashdown.lat, sites.splashdown.lon), sea.position);");
  // The landing site's dot is over 0.674° N, 23.473° E on the Moon's map.
  for (const day of [DAYS.landing, DAYS.lunarLiftoff]) {
    const site = mapPlace(flight.moonAxes(day), flight.surface(flight.moonAxes(day), data.sites.landing.lat, data.sites.landing.lon));
    expect(Math.abs(site.lat - 0.674)).toBeLessThan(0.001);
    expect(Math.abs(site.lon - 23.473)).toBeLessThan(0.001);
  }
  expect(script).toContain("kit.E(flight.surface(axes, data.sites.landing.lat, data.sites.landing.lon), siteUp).normalize();");
});

test.skipIf(!ffmpeg)("the maps are the ones those turns assume: centred on longitude 0, east to the right", () => {
  // The Earth. Land is not blue; sea is. A map that began at longitude 0, or
  // ran east to the left, would fail these.
  const sea = ([r, , b]: number[]) => b > r + 40, ice = ([r, g, b]: number[]) => r > 200 && g > 200 && b > 200;
  for (const file of ["assets/earth/day-2k.webp", "assets/earth/day-4k.jpg"]) {
    const at = mapPixels(file);
    for (const [name, lat, lon] of [["the Sahara", 23, 13], ["Australia", -25, 134], ["the Amazon", -5, -60], ["Florida, inland of the pad", 28.4, -81.6]] as const) expect(sea(at(lat, lon)), name).toBe(false);
    for (const [name, lat, lon] of [["the Atlantic off the pad", 28.6, -78.5], ["the splashdown point", 13.3, -169.15], ["the mid Pacific", 0, -140], ["the Indian Ocean", -30, 80], ["Australia mirrored", -25, -134]] as const) expect(sea(at(lat, lon)), name).toBe(true);
    expect(ice(at(72, -40))).toBe(true);
    // The pad is on the shore: between the land a degree west and the sea
    // two degrees east.
    const blue = (p: number[]) => p[2] - p[0];
    expect(blue(at(28.608, -80.604))).toBeGreaterThan(blue(at(28.4, -81.6)));
    expect(blue(at(28.608, -80.604))).toBeLessThan(blue(at(28.6, -78.5)));
  }
  // The Moon, against the International Astronomical Union's gazetteer
  // (https://planetarynames.wr.usgs.gov/SearchResults?Target=16_Moon; centre
  // latitude, centre longitude east): the seas are dark and the young
  // craters bright. The moon map's README: "centered on 0° longitude".
  const grey = (p: number[]) => (p[0] + p[1] + p[2]) / 3;
  for (const file of ["assets/moon/color-1k.webp", "assets/moon/color-2k.webp"]) {
    const at = mapPixels(file);
    for (const [name, lat, lon] of [["Mare Tranquillitatis", 8.35, 30.83], ["Mare Crisium", 16.18, 59.1], ["Mare Serenitatis", 27.29, 18.36], ["Mare Imbrium", 34.72, -14.91], ["Grimaldi", -5.38, -68.36], ["Plato", 51.62, -9.38]] as const) expect(grey(at(lat, lon)), name).toBeLessThan(150);
    for (const [name, lat, lon] of [["Tycho", -43.3, -11.22], ["Copernicus", 9.62, -20.08], ["Aristarchus", 23.73, -47.49]] as const) expect(grey(at(lat, lon)), name).toBeGreaterThan(190);
    // East and west are not swapped: Grimaldi is dark and the same spot on
    // the other side is highland; Mare Crisium is dark and the ground 16°
    // east of it is not.
    expect(grey(at(-5.38, 68.36))).toBeGreaterThan(grey(at(-5.38, -68.36)) + 20);
    expect(grey(at(16.18, 75))).toBeGreaterThan(grey(at(16.18, 59.1)) + 15);
    // The landing site is in the dark of Mare Tranquillitatis.
    expect(grey(at(0.674, 23.473))).toBeLessThan(150);
  }
  expect(read("assets/moon/README.md")).toContain("centered on 0° longitude");
});

test("the Sun lights each globe from where Horizons puts it", () => {
  // JPL Horizons, QUANTITIES='15': the point on the body with the Sun
  // overhead (degrees east, degrees north), for the Earth (COMMAND='399',
  // geodetic latitude) and the Moon (COMMAND='301'), at times the page shows.
  const overhead = (axes: number[][], sun: number[]) => ({ lon: (Math.atan2(dot(sun, axes[1]), dot(sun, axes[0])) * DEG + 360) % 360, lat: Math.asin(dot(sun, axes[2])) * DEG });
  for (const [at, lon, lat] of [
    ["1969-07-16T13:32:00Z", 338.494988, 21.475371], ["1969-07-16T16:22:13Z", 295.943595, 21.455766], ["1969-07-18T12:00:00Z", 1.536475, 21.143629],
    ["1969-07-24T16:35:05Z", 292.838653, 19.935585], ["1969-07-24T16:50:35Z", 288.963697, 19.933296],
  ] as const) {
    const day = flight.dayOf(Date.parse(at)), here = overhead(flight.earthAxes(day), flight.sunDirection(day));
    expect(Math.abs(here.lon - lon), at).toBeLessThan(0.01);
    expect(Math.abs(Math.atan(Math.tan(here.lat / DEG) / (1 - 1 / 298.257) ** 2) * DEG - lat), at).toBeLessThan(0.01);
  }
  for (const [at, lon, lat] of [
    ["1969-07-19T17:21:50Z", 116.508615, 1.319297], ["1969-07-20T20:17:40Z", 102.781389, 1.298877],
    ["1969-07-21T17:54:00Z", 91.774242, 1.281914], ["1969-07-22T04:55:42Z", 86.157889, 1.273087],
  ] as const) {
    const day = flight.dayOf(Date.parse(at)), here = overhead(flight.moonAxes(day), flight.sunFromMoon(day));
    expect(Math.abs(here.lon - lon), at).toBeLessThan(0.02);
    expect(Math.abs(here.lat - lat), at).toBeLessThan(0.02);
  }
  // The Sun's direction is known through the last minute of the flight.
  expect(data.sun.at(-1)[0]).toBeGreaterThan(DAYS.splashdown);
  // The Earth's scenes and the Moon's each aim the sunlight along that
  // direction, in the frame the globe is turned in.
  expect(script).toContain("kit.E(flight.sunDirection(day), toSun).normalize();\n    kit.aimSun(toSun);");
  expect(script).toContain("kit.aimSun(kit.E(flight.sunFromMoon(day), toSun).normalize());");
  expect(read("mission-scene.js")).toContain("sunLight.position.copy(direction).multiplyScalar(200);");
});

test("each label sits on the part NASA's diagrams give that name", () => {
  // The labelled diagrams in NASA's archive records:
  // https://nssdc.gsfc.nasa.gov/image/spacecraft/apollo_lm_diagram.gif
  // (forward hatch above the egress platform and ladder on one leg;
  // rendezvous radar antenna and a second dish antenna on the roof at the
  // front; landing gear; descent stage under ascent stage) and
  // https://nssdc.gsfc.nasa.gov/image/spacecraft/apollo_csm_diagram.gif
  // (command module cone; service module with "reaction control thruster
  // assembly (4 locations)" on its forward half; engine nozzle aft). The
  // model's own geometry is held to them here: each part's box from its
  // quantized mesh, each label anchor from its node. Metres; y runs from the
  // lander's feet up through its roof and along the command ship; the ladder
  // is on +z.
  const glb = readFileSync(root + ASSETS + "apollo.glb");
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
  const node = (name: string) => json.nodes.find((n: { name: string }) => n.name === name);
  for (const group of ["Columbia", "Eagle"]) for (const key of ["translation", "rotation", "scale", "matrix"]) expect(node(group)[key]).toBeUndefined();
  const box = (name: string) => {
    const n = node(name), accessors = json.meshes[n.mesh].primitives.map((primitive: { attributes: { POSITION: number } }) => json.accessors[primitive.attributes.POSITION]);
    expect(n.rotation).toBeUndefined();
    const edge = (pick: (...values: number[]) => number, key: "min" | "max") => [0, 1, 2].map((i) => n.translation[i] + (n.scale[i] * pick(...accessors.map((accessor: { min: number[]; max: number[] }) => accessor[key][i]))) / 32767);
    return { min: edge(Math.min, "min"), max: edge(Math.max, "max") };
  };
  const anchor = (name: string): number[] => node("Hotspot_" + name).translation;
  const inside = (name: string, slack = 0.25) => { const b = box(name), a = anchor(name); for (let i = 0; i < 3; i++) { expect(a[i], name).toBeGreaterThan(b.min[i] - slack); expect(a[i], name).toBeLessThan(b.max[i] + slack); } };
  for (const part of PARTS) inside(part.key);
  const size = (name: string) => { const b = box(name); return b.max.map((v, i) => v - b.min[i]); };
  // The command ship: a cone 3.9 m across with its point toward the lander,
  // then the cylinder, then the engine bell on the axis at the far end.
  expect(size("CommandModule")[0]).toBeCloseTo(3.9, 1);
  expect(box("CommandModule").max[1]).toBeLessThan(box("ServiceModule").max[1]);
  expect(box("Engine").max[1]).toBeGreaterThan(box("ServiceModule").max[1]);
  expect(Math.hypot(box("Engine").max[0], box("Engine").max[2])).toBeLessThan(1.95);
  // "Four identical banks of four ... spaced 90 degrees apart around the
  // forward part of the SM": on the cylinder's skin, in the half nearer the
  // command module, with one bank under the label.
  const thrusters = box("Thrusters"), service = box("ServiceModule");
  expect(thrusters.max[1]).toBeLessThan((service.min[1] + service.max[1]) / 2);
  expect(thrusters.min[1]).toBeGreaterThan(service.min[1]);
  expect(Math.abs(Math.hypot(anchor("Thrusters")[0], anchor("Thrusters")[2]) - 1.95)).toBeLessThan(0.25);
  // The lander: ascent stage on descent stage, the engine bell under the
  // middle, footpads lowest and widest.
  expect(box("AscentStage").min[1]).toBeGreaterThan(box("DescentStage").min[1] + 1);
  expect(Math.hypot(anchor("LandingEngine")[0], anchor("LandingEngine")[2])).toBeLessThan(0.5);
  expect(box("LandingEngine").min[1]).toBeLessThan(box("DescentStage").min[1]);
  expect(box("Legs").min[1]).toBeCloseTo(0, 1);
  expect(size("Legs")[0]).toBeGreaterThan(size("DescentStage")[0]);
  // The README's figure for the model's legs, against the published 9.4 m.
  expect(size("Legs")[0]).toBeCloseTo(6.4, 1);
  // The forward hatch: a near-square door (0.81 m in the press kit, 0.7 m
  // here) on the ladder's side, directly above the top of the ladder.
  const hatch = box("Hatch"), ladder = box("Ladder");
  expect(size("Hatch")[0]).toBeGreaterThan(0.6);
  expect(size("Hatch")[0]).toBeLessThan(0.85);
  expect(Math.abs(size("Hatch")[0] - size("Hatch")[1])).toBeLessThan(0.1);
  expect(hatch.min[2]).toBeGreaterThan(1);
  expect(ladder.max[2]).toBeGreaterThan(hatch.max[2]);
  expect(Math.abs(hatch.min[1] - ladder.max[1])).toBeLessThan(0.1);
  expect(Math.abs((hatch.min[0] + hatch.max[0]) / 2 - (ladder.min[0] + ladder.max[0]) / 2)).toBeLessThan(0.1);
  // The roof aerials are the highest things on the lander, and the label is
  // on the dish at the front, over the hatch, where the diagram has the
  // rendezvous radar. The card names the two dishes' jobs (from the archive
  // record: "a parabolic rendezvous radar antenna, a steerable parabolic
  // S-band antenna") without saying which dish is which.
  expect(box("Radar").max[1]).toBeGreaterThan(box("AscentStage").max[1]);
  expect(anchor("Radar")[1]).toBeGreaterThan(box("AscentStage").max[1]);
  expect(anchor("Radar")[2]).toBeGreaterThan(hatch.max[2]);
  const radar = PARTS.find((part) => part.key === "Radar")!.text;
  expect(radar).toContain("One dish kept the lander in touch with Earth. The other was a radar that found the command ship again");
  expect(radar).not.toMatch(/front|left|right|nearer|bigger|smaller/);
});

test("the clock says where its figures come from, and shows none on a drawn stretch", () => {
  expect(page).toContain('<div class="clock-note" id="clock-note"></div>');
  expect(script).toContain("const REBUILT = 'Figures from the rebuilt path', DRAWN = 'Path drawn · no figures';");
  // Every clock that shows a height, a distance or a speed is followed by
  // the note that says it is the rebuilt path's.
  const lines = script.split("\n");
  const calls = lines.map((line, i) => ({ line, i })).filter(({ line }) => line.includes("kit.setClock("));
  expect(calls.length).toBeGreaterThan(12);
  for (const { line, i } of calls) {
    const after = lines.slice(i, i + 4).join("\n");
    expect(after, line.trim()).toContain("clockNote(");
    if (/km|toFixed/.test(line) && !line.includes("now.moonKm")) expect(after, line.trim()).toContain("REBUILT");
  }
  // The drawn stretches: the climb, the three big burns, the powered descent,
  // the lift-off from the Moon and the fall through the air. Their clock
  // lines hold words only, and the line under them says the path is drawn.
  for (const words of [
    "kit.setClock(when(day), climbing ? 'Climbing to orbit' : 'Engine firing · for the Moon', '');",
    "if (burning) kit.setClock(when(day), 'Engine firing · behind the Moon', '');",
    "if (descending) kit.setClock(when(day, true), 'Landing engine firing', '');",
    "drawn ? '' : contact(flight.columbia, day)",
    "burning ? 'Engine firing · for home' : docked ?",
    "if (falling) kit.setClock(when(day, true), day >= DAYS.splashdown - 1e-6 ? 'In the Pacific Ocean' : 'Through the air', '');",
    "clockNote(climbing || burning ? DRAWN : REBUILT);", "clockNote(burning ? DRAWN : REBUILT);", "clockNote(descending ? DRAWN : REBUILT);", "clockNote(drawn ? DRAWN : REBUILT);",
    "clockNote(!falling ? REBUILT : day >= DAYS.splashdown - 1e-6 ? '' : DRAWN);",
  ]) expect(script, words).toContain(words);
  // They are the stretches the file lists as drawn.
  expect(data.drawn.map(([from]: number[]) => from)).toEqual([0, data.events.ignition, data.events.loi, data.events.pdi, data.events.lunarLiftoff, data.events.tei, data.events.entry]);
  // And the page says the same in words, where the path is explained.
  expect(page).toContain("Where the clock on this page shows a height, a distance or a speed, it is read from this rebuilt path, and says so. It is not a measurement.");
  expect(page).toContain("They are not the paths really flown, and while one plays the clock shows no figures.");
});

test("nothing the README admits is hidden from the page", () => {
  for (const [admitted, said] of [
    ["68.9 km", "It passes three of the published places 30 to 75 kilometres to one side"],
    ["107 by 322 km", "Its first orbit of the Moon comes out at 107 by 322 kilometres where NASA's record has 111 by 314; this page quotes NASA's."],
    ["3.1 km to one side", "Eagle's fall toward the landing ends 3 kilometres to one side of the published place where its engine lit."],
    ["6.8 m east and 1.9 m north", "The lander stands where the orbiter's picture shows it, 7 metres from the place in the 1969 record."],
    ["Brightness is stretched", "The picture's brightness has been stretched to show detail."],
    ["Finer detail is illustrative", "We repeat it to show how the dust looked."],
    ["a later satellite composite", "The clouds over Earth come from satellite pictures taken many years after Apollo 11."],
    ["**Three things are marked**", "The dots that mark the two craters and the instruments were placed by hand on the picture."],
    ["on the way to the Moon they were folded", "Its legs are shown let down; on the way to the Moon they were folded."],
    ["| Command module, height | 3.3 m | 3.65 m |", "Its cone is 3.3 metres tall where the real one was 3.65."],
    ["**No Saturn V is drawn.**", "No rocket is drawn."],
    ["nothing is changed but level and encoding", "each played whole with only its loudness changed"],
    ["The real descent was steeper at the end", "a smooth curve to the landing place, not the path it really flew"],
  ] as const) {
    expect(readme, admitted).toContain(admitted);
    expect(page, said).toContain(said);
  }
  expect(Math.round(Math.hypot(6.8, 1.9))).toBe(7);
});

test("the teacher's notes claim one standard, and it fits", () => {
  // https://www.nextgenscience.org/pe/ms-ps2-4-motion-and-stability-forces-and-interactions:
  // "Construct and present arguments using evidence to support the claim that
  // gravitational interactions are attractive and depend on the masses of
  // interacting objects." The second classroom activity is that argument.
  // MS-ESS1-1 (lunar phases, eclipses and seasons) and 3-5-ETS1-1 (defining
  // a design problem) were on the page and are not what it teaches.
  expect(page).toContain("<div><dt>Standards</dt><dd>NGSS MS-PS2-4</dd></div>");
  for (const code of ["MS-ESS1-1", "3-5-ETS1-1"]) expect(page).not.toContain(code);
  expect(page).toContain('<a href="https://www.nextgenscience.org/pe/ms-ps2-4-motion-and-stability-forces-and-interactions">NGSS MS-PS2-4</a>');
  // Gone because nothing fetched supports them.
  const words = page + PARTS.map((part) => part.text).join(" ");
  // The footprints are NASA's words: "The Apollo 11 descent stage, which the
  // astronauts left behind on the lunar surface, is visible, along with the
  // trails made by the astronauts' footprints"
  // (https://science.nasa.gov/resource/apollo-11-landing-site/).
  expect(page).toContain("The orbiter's pictures also show the trails the astronauts' footprints left.");
  expect(page).toContain('<a href="https://science.nasa.gov/resource/apollo-11-landing-site/">');
  for (const unproven of ["no wind or rain", "already been born", "could hover", "spent the night", "light and fragile", "too heavy to land", "turned its heat shield forward", "they knew the burn had worked", "met the air first"]) expect(words, unproven).not.toContain(unproven);
});

test("the page shares the mission modules under one URL each, and is reachable", () => {
  const specifiers = new Map<string, Set<string>>();
  const files = ["missions/apollo-11.html", "missions/apollo-11.js", "missions/apollo-11-mission.js", "missions/voyager-2.js", "missions/perseverance.js", "mission-scene.js", "mission-story.js", "mission-audio.js", "sky-forecast.js"];
  for (const file of files) {
    for (const match of read(file).matchAll(/(?:from\s+|src=)["']((?:\.{0,2}\/)[^"'?]+\.js)(\?[^"']*)?["']/g)) {
      const url = new URL(match[1], "https://site/" + file).pathname;
      if (!specifiers.has(url)) specifiers.set(url, new Set());
      specifiers.get(url)!.add(match[2] ?? "");
    }
  }
  for (const module of ["/mission-orbits.js", "/mission-story.js", "/mission-scene.js", "/mission-audio.js", "/missions/apollo-11-mission.js", "/missions/apollo-11.js", "/common.bundle.js", "/vendor/astronomy-engine/astronomy.min.js"]) {
    expect([...specifiers.keys()]).toContain(module);
  }
  for (const [module, versions] of specifiers) expect([...versions], module).toHaveLength(1);
  const chromeUrl = read("common.bundle.js").match(/chrome\.js\?v=[\w-]+/)![0];
  expect(page).toContain(`src="/${chromeUrl}"`);
  expect(script).toContain("\nmountMissionSound({ recordings: RECORDINGS, assets: ASSETS });\n");
  // The Earth and the Moon are the Light Study's own maps, the small ones
  // on a phone.
  for (const map of ["/assets/earth/day-2k.webp", "/assets/earth/day-4k.jpg", "/assets/moon/color-1k.webp", "/assets/moon/color-2k.webp"]) {
    expect(script).toContain(`'${map}'`);
    expect(statSync(root + map.slice(1)).isFile()).toBe(true);
  }
  // The story reads without the scene, and the page is linked both ways.
  expect(page).toContain('class="loader mission-loader"');
  expect(page).toContain('<div id="canvas-container"></div>');
  expect(page).toContain('<a class="crumb" href="/missions">');
  expect(page).toContain('<a class="foot-next" href="/#light-study">');
  expect(read("missions.html")).toContain('<a class="dive" id="dive-apollo-11" href="/missions/apollo-11">');
  expect(read("sitemap.xml")).toContain("<loc>https://tinyastronomer.com/missions/apollo-11</loc>");
  expect(read("_redirects")).toContain("/missions/apollo-11/     https://tinyastronomer.com/missions/apollo-11 301");
});
