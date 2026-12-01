import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AU_KM, equatorialToEcliptic, planetPosition, sampleRows } from "./public/mission-orbits.js";
import { GIANTS, GIANT_NAMES, PARTS, RECORDINGS, createFlight } from "./public/missions/voyager-2-mission.js";
import { PARTS as TWIN_PARTS } from "./public/missions/voyager-1-mission.js";

const root = fileURLToPath(new URL("./public/", import.meta.url));
const read = (path: string) => readFileSync(root + path, "utf8");
const ASSETS = "assets/missions/voyager-2/";
const data = JSON.parse(read(ASSETS + "trajectory.json"));
const page = read("missions/voyager-2.html");
const script = read("missions/voyager-2.js");
const flight = createFlight(data);
const { DAYS, chapterDay } = flight;
const dayOf = (utc: string) => flight.dayOf(Date.parse(utc));
const norm = (p: number[]) => Math.hypot(p[0], p[1], p[2]);
const sunAu = (day: number) => norm(flight.at(day).slice(1, 4));
type Giant = keyof typeof GIANTS;
const giants = GIANT_NAMES as Giant[];

test("the trajectory is JPL's, sampled finely enough for what the page draws", () => {
  expect(data.source).toContain("JPL Horizons");
  expect(data.source).toContain("-32");
  expect(data.epoch).toBe("1977-08-20T00:00:00Z");
  // Daily for the curve out of Earth's orbit, then every four days to past
  // Neptune, then every thirty.
  expect(data.cruise[0][0]).toBe(1);
  expect(data.cruise[1][0] - data.cruise[0][0]).toBe(1);
  expect(data.cruise.at(-1)[0] - data.cruise.at(-2)[0]).toBe(4);
  expect(data.cruise.at(-1)[0]).toBeGreaterThan(DAYS.neptune + 30);
  expect(data.deep[0]).toEqual(data.cruise.at(-1));
  expect(data.deep[1][0] - data.deep[0][0]).toBe(30);
  // The page's live figures must not run off the end of the data for years.
  expect(data.deep.at(-1)[0]).toBeGreaterThan(dayOf("2039-01-01T00:00Z"));
  for (const rows of [data.cruise, data.deep, data.twin, data.speed, flight.rows]) {
    for (let i = 1; i < rows.length; i++) expect(rows[i][0]).toBeGreaterThan(rows[i - 1][0]);
  }
  // All of it in one file a phone can afford.
  expect(statSync(root + ASSETS + "trajectory.json").size).toBeLessThan(200 * 1024);
});

test("the four flybys land on the dates and distances NASA reports", () => {
  // NASA: Jupiter 9 July 1979, Saturn 26 August 1981, Uranus 24 January 1986,
  // Neptune 25 August 1989; distances from each planet's centre.
  const record: Record<Giant, [string, number]> = {
    jupiter: ["1979-07-09T22:29Z", 721670],
    saturn: ["1981-08-26T03:24Z", 161000],
    uranus: ["1986-01-24T17:59Z", 107000],
    neptune: ["1989-08-25T03:56Z", 29240],
  };
  for (const name of giants) {
    const [utc, km] = record[name];
    expect(Math.abs(data[name].closestDay - dayOf(utc)), name).toBeLessThan(0.002);
    expect(Math.abs(data[name].closestKm - km) / km, name).toBeLessThan(0.005);
    expect(DAYS[name]).toBe(data[name].closestDay);
    // Each flyby chapter plays inside the stretch of path it has, with the
    // pass in the middle.
    const day = chapterDay[name], path = data[name].path;
    expect(day(0)).toBeGreaterThanOrEqual(path[0][0]);
    expect(day(1)).toBeLessThanOrEqual(path.at(-1)[0]);
    expect(day(0.5)).toBeCloseTo(data[name].closestDay, 9);
    for (let i = 1; i < path.length; i++) expect(path[i][0]).toBeGreaterThan(path[i - 1][0]);
    // The path is finest where it bends hardest: no step near the planet is
    // longer than a third of the distance to its centre.
    const nearest = path.findIndex((row: number[]) => row[0] >= data[name].closestDay);
    for (let i = nearest - 6; i < nearest + 6; i++) {
      const step = norm(path[i + 1].slice(1).map((v: number, k: number) => v - path[i][k + 1]));
      expect(step / data[name].closestKm, `${name} step ${i}`).toBeLessThan(1 / 3);
    }
    // The lowest point of the path it draws is the closest approach.
    expect(Math.min(...path.map((row: number[]) => norm(row.slice(1)))) / data[name].closestKm, name).toBeLessThan(1.001);
  }
  expect(page).toContain("rounded the planet about 721,000 km from its centre");
  expect(page).toContain("passed about 161,000 km from Saturn's centre");
  expect(page).toContain("107,000 km from the planet's centre");
  // "less than 5,000 km above the clouds at Neptune's north pole", nearer
  // than it came to any other planet's cloud tops.
  const altitude = (name: Giant) => data[name].closestKm - GIANTS[name].radiusKm;
  expect(altitude("neptune")).toBeLessThan(5000);
  for (const name of ["jupiter", "saturn", "uranus"] as const) expect(altitude(name)).toBeGreaterThan(altitude("neptune") * 10);
  expect(page).toContain("less than 5,000 km above the clouds at Neptune's north pole");
});

test("every moon the page draws is on its real orbit, and passes where NASA says", () => {
  for (const name of giants) {
    expect(Object.keys(data[name].moons), name).toEqual(Object.keys(GIANTS[name].moons));
    const radii: number[] = [];
    for (const [id, moon] of Object.entries(data[name].moons) as [string, { rows: number[][]; closestDay: number; closestKm: number }][]) {
      const distances = moon.rows.map((row) => norm(row.slice(1)));
      // The rows cover the whole chapter and close the orbit: the last
      // sample is back where the first was.
      expect(moon.rows[0][0], id).toBeLessThanOrEqual(chapterDay[name](0));
      expect(moon.rows.at(-1)![0], id).toBeGreaterThanOrEqual(chapterDay[name](1));
      const mean = distances.reduce((sum, d) => sum + d, 0) / distances.length;
      const [first, sweep] = [moon.rows[0].slice(1), moon.rows.map((row) => norm(row.slice(1).map((v, k) => v - moon.rows[0][k + 1])))];
      expect(Math.max(...sweep) / mean, `${id} goes all the way round`).toBeGreaterThan(1.9);
      expect(Math.min(...sweep.slice(Math.floor(sweep.length / 2))) / norm(first), `${id} comes back`).toBeLessThan(0.12);
      // Smooth enough to draw: at least sixty samples an orbit.
      expect(moon.rows.length, id).toBeGreaterThanOrEqual(60);
      radii.push(mean);
      expect(Math.abs(moon.closestDay - data[name].closestDay), id).toBeLessThan(1.5);
    }
    // Listed nearest the planet first, which is the order their names yield in.
    expect(radii, name).toEqual([...radii].sort((a, b) => a - b));
  }
  // NASA: Callisto 215,000 km, Ganymede 62,000, Europa 206,000; Enceladus
  // 87,000, Tethys 93,000; Miranda 29,000; Triton 39,800, five hours on.
  const pass = (planet: Giant, moon: string) => data[planet].moons[moon];
  for (const [planet, moon, km] of [
    ["jupiter", "callisto", 215000], ["jupiter", "ganymede", 62000], ["jupiter", "europa", 206000],
    ["saturn", "enceladus", 87000], ["saturn", "tethys", 93000], ["uranus", "miranda", 29000], ["neptune", "triton", 39800],
  ] as const) expect(Math.abs(pass(planet, moon).closestKm - km) / km, moon).toBeLessThan(0.03);
  // "passing Callisto, Ganymede and Europa before it rounded the planet"
  const order = ["callisto", "ganymede", "europa"].map((moon) => pass("jupiter", moon).closestDay);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order[2]).toBeLessThan(DAYS.jupiter);
  expect(page).toContain("passing Callisto, Ganymede and Europa before it rounded the planet");
  // "met Uranus and all five big moons within six hours"
  const meetings = [DAYS.uranus, ...Object.values(data.uranus.moons).map((moon) => (moon as { closestDay: number }).closestDay)];
  expect(meetings).toHaveLength(6);
  expect((Math.max(...meetings) - Math.min(...meetings)) * 24).toBeLessThan(6);
  expect(page).toContain("met Uranus and all five big moons within six hours");
  expect(Math.round(pass("uranus", "miranda").closestKm / 1000)).toBe(28);
  expect(page).toContain("Miranda <small>· 28,000 km</small>");
  // "which it passed five hours later at about 40,000 km"
  const hoursOn = (pass("neptune", "triton").closestDay - DAYS.neptune) * 24;
  expect(Math.round(hoursOn)).toBe(5);
  expect(Math.round(pass("neptune", "triton").closestKm / 10000)).toBe(4);
  expect(page).toContain("which it passed five hours later at about 40,000 km");
});

test("the planets are drawn at their real sizes, tilts and rings", () => {
  expect(giants).toEqual(["jupiter", "saturn", "uranus", "neptune"]);
  const tilt = (name: Giant) => Math.acos(equatorialToEcliptic(GIANTS[name].pole[0], GIANTS[name].pole[1])[2]) * 180 / Math.PI;
  // Jupiter stands nearly upright, Saturn and Neptune lean like Earth, and
  // Uranus lies on its side.
  expect(tilt("jupiter")).toBeLessThan(4);
  expect(Math.round(tilt("saturn"))).toBe(28);
  expect(Math.round(tilt("neptune"))).toBe(28);
  expect(Math.abs(tilt("uranus") - 90)).toBeLessThan(9);
  expect(GIANTS.uranus.periodDays).toBeLessThan(0);
  // "In 1986 its south pole faced the Sun": the pole the IAU calls north
  // pointed almost straight away from it.
  const pole = equatorialToEcliptic(GIANTS.uranus.pole[0], GIANTS.uranus.pole[1]);
  const uranus = flight.at(DAYS.uranus).slice(1, 4);
  const awayFromSun = (pole[0] * uranus[0] + pole[1] * uranus[1] + pole[2] * uranus[2]) / norm(uranus);
  expect(awayFromSun).toBeGreaterThan(0.98);
  expect(page).toContain("In 1986 its south pole faced the Sun");
  expect(script).toContain("pole: 'South pole · facing the Sun'");
  // So the moons' orbits faced the spacecraft flying in: its approach was
  // within twenty degrees of square-on to them.
  const path = data.uranus.path;
  const inbound = path[0].slice(1).map((v: number) => v / norm(path[0].slice(1)));
  expect(Math.abs(inbound[0] * pole[0] + inbound[1] * pole[1] + inbound[2] * pole[2])).toBeGreaterThan(0.93);
  // Rings lie outside the planet and inside the nearest moon drawn.
  for (const name of giants) {
    const nearestMoon = norm(Object.values(data[name].moons as Record<string, { rows: number[][] }>)[0].rows[0].slice(1));
    for (const ring of GIANTS[name].rings) {
      expect(ring, name).toBeGreaterThan(GIANTS[name].radiusKm);
      expect(ring, name).toBeLessThan(nearestMoon);
    }
  }
  expect(GIANTS.uranus.rings).toHaveLength(10);
  expect(GIANTS.saturn.rings).toHaveLength(0);
  // It flew inside Miranda's orbit at Uranus and inside the rings' reach at
  // Neptune.
  expect(data.uranus.closestKm).toBeGreaterThan(Math.max(...GIANTS.uranus.rings));
  expect(data.neptune.closestKm).toBeLessThan(Math.min(...GIANTS.neptune.rings));
});

test("the gravity-assist copy and the chart's description match the measured speeds", () => {
  const { jupiter, saturn, uranus, neptune } = data.flybys;
  // "It arrived moving about 10 km/s and left at about 20: twice as fast"
  expect(Math.round(jupiter.speedBefore)).toBe(10);
  expect(Math.round(jupiter.speedAfter)).toBe(20);
  expect(page).toContain("It arrived moving about 10 km/s and left at about 20");
  // "slowed from 20 km/s to under 16", then "sent it off at 20 km/s again"
  // after a bend of 46 degrees.
  expect(saturn.speedBefore).toBeLessThan(16);
  expect(saturn.speedBefore).toBeGreaterThan(15);
  expect(Math.round(saturn.speedAfter)).toBe(20);
  expect(Math.round(saturn.turnDeg)).toBe(46);
  expect(page).toContain("slowed from 20 km/s to under 16");
  expect(page).toContain("bent its path by 46 degrees and sent it off at 20 km/s again");
  expect(Math.round(uranus.speedBefore)).toBe(18);
  expect(Math.round(uranus.speedAfter)).toBe(20);
  // Neptune "slowed the spacecraft from 19 km/s to under 17 and tipped it 45
  // degrees below the plane of the planets".
  expect(Math.round(neptune.speedBefore)).toBe(19);
  expect(neptune.speedAfter).toBeLessThan(17);
  expect(Math.round(neptune.headingLatAfter)).toBe(-45);
  for (const name of ["jupiter", "saturn", "uranus"] as const) expect(Math.abs(data.flybys[name].headingLatAfter)).toBeLessThan(4);
  expect(page).toContain("from 19 km/s to under 17 and tipped it 45 degrees below the plane of the planets");
  expect(page).toContain("from about 10 to 20 kilometres per second at Jupiter, 16 to 20 at Saturn and 18 to 20 at Uranus. At Neptune it drops from about 19 to 17.");
  // The chart runs from launch to 1990 with two-hour samples through each pass.
  expect(data.speed[0][0]).toBe(1);
  expect(data.speed.at(-1)[0]).toBeGreaterThan(DAYS.neptune + 100);
  for (const name of giants) {
    const near = data.speed.filter((row: number[]) => Math.abs(row[0] - DAYS[name]) < 1);
    expect(near.length, name).toBeGreaterThan(20);
    const peak = Math.max(...near.map((row: number[]) => row[1]));
    expect(peak).toBeCloseTo(data.flybys[name].peakSpeed, 1);
    expect(peak).toBeGreaterThan(data.flybys[name].speedAfter);
  }
  expect(script).toContain("events: GIANT_NAMES.map((name) => ({ day: DAYS[name], label: GIANTS[name].name[0] }))");
  // "Voyager 2 did it in twelve" years.
  expect(Math.round((DAYS.neptune - 0.6) / 365.25)).toBe(12);
});

test("planet positions from JPL's approximate elements stay close to Horizons", () => {
  expect(data.planetChecks.map((check: { name: string }) => check.name)).toEqual(["earth", "earth", "jupiter", "saturn", "uranus", "neptune"]);
  for (const check of data.planetChecks) {
    const [x, y, z] = planetPosition(check.name, Date.parse(check.utc));
    const miss = Math.hypot(x - check.au[0], y - check.au[1], z - check.au[2]);
    // Thousandths of an AU for Earth; the outer planets' long wobbles
    // against each other are the worst case in the 1800–2050 table.
    const limit = check.name === "earth" ? 0.005 : check.name === "jupiter" ? 0.01 : 0.05;
    expect(miss, `${check.name} at ${check.utc}`).toBeLessThan(limit);
  }
  // In the wide views the path meets each planet's dot at its flyby.
  for (const name of giants) {
    const [x, y, z] = planetPosition(name, flight.msOf(DAYS[name]));
    const here = flight.at(DAYS[name]);
    expect(Math.hypot(x - here[1], y - here[2], z - here[3]) / sunAu(DAYS[name]), name).toBeLessThan(0.01);
  }
});

test("live distance, light-time and the gap to its twin follow Horizons", () => {
  for (const check of data.checks) {
    const live = flight.live(Date.parse(check.utc));
    expect(Math.abs(live.earthKm - check.earthKm), `Earth range at ${check.utc}`).toBeLessThan(20000);
    expect(Math.abs(live.sunKm - check.sunKm), `Sun range at ${check.utc}`).toBeLessThan(5000);
    expect(Math.abs(live.southKm / AU_KM - check.southAu), `south at ${check.utc}`).toBeLessThan(0.01);
    // The twin's path is sampled every 120 days and to a thousandth of an AU.
    expect(Math.abs(live.twinKm - check.twinKm), `twin at ${check.utc}`).toBeLessThan(1e6);
  }
  // The distance from Earth shrinks for part of each year, as the page says.
  const earthKm = (utc: string) => flight.live(Date.parse(utc)).earthKm;
  expect(earthKm("2027-06-01T00:00Z")).toBeLessThan(earthKm("2027-03-01T00:00Z"));
  expect(page).toContain("The distance from Earth wobbles");
  // The figures shipped in the markup are the right size before any script.
  const written = flight.live(Date.parse("2026-11-30T00:00Z"));
  const shipped = (id: string) => Number(page.match(new RegExp(`id="${id}">([\\d,.]+)<`))![1].replace(/,/g, ""));
  expect(Math.abs(shipped("hero-earth-km") - written.earthKm)).toBeLessThan(5e6);
  expect(Math.abs(shipped("now-earth-km") - written.earthKm)).toBeLessThan(5e6);
  expect(Math.abs(shipped("now-sun-km") - written.sunKm)).toBeLessThan(5e6);
  expect(page).toContain(`id="now-speed">${written.kmPerSec.toFixed(1)}<`);
  expect(page).toContain(`id="now-south-au">${(written.southKm / AU_KM).toFixed(1)}<`);
  expect(page).toContain(`id="now-twin-km">${(written.twinKm / 1e9).toFixed(1)}<`);
  // "The two are now more than 30 billion kilometres apart"; "about 20 hours".
  expect(written.twinKm).toBeGreaterThan(30e9);
  expect(Math.round(written.lightSeconds / 3600)).toBe(20);
  expect(Math.round(written.lightSeconds / 499)).toBeGreaterThan(140);
  expect(page).toContain("(About 150 times.)");
});

test("the twins part as the page says: Voyager 1 north, Voyager 2 south", () => {
  const twin = (day: number) => sampleRows(data.twin, day);
  // Voyager 1 launched sixteen days later, so its path starts later.
  expect(data.twin[0][0]).toBeGreaterThan(16);
  expect(data.twin[0][0]).toBeLessThan(18);
  expect(page).toContain("sixteen days <strong>before</strong> Voyager 1");
  expect(twin(DAYS.pause)[3]).toBeGreaterThan(60);
  expect(flight.at(DAYS.pause)[3]).toBeLessThan(-60);
  // Among the planets both stayed near their plane.
  expect(Math.abs(flight.at(DAYS.neptune - 10)[3])).toBeLessThan(1);
  // Voyager 1's crossings, "at 94 and 122 AU", on its own path here.
  expect(Math.round(norm(twin(dayOf("2004-12-16T00:00Z")).slice(1)))).toBe(94);
  expect(Math.round(norm(twin(dayOf("2012-08-25T00:00Z")).slice(1)))).toBe(122);
  expect(page).toContain("Voyager 1 met the same two boundaries at 94 and 122 AU");
});

test("the heliosphere crossings are drawn where Voyager 2 was on those dates", () => {
  expect(Math.round(sunAu(DAYS.shock))).toBe(84);
  expect(Math.round(sunAu(DAYS.pause))).toBe(119);
  expect(DAYS.shock).toBe(dayOf("2007-08-30T00:00Z"));
  expect(DAYS.pause).toBe(dayOf("2018-11-05T00:00Z"));
  expect(page).toContain("30 Aug 2007 <small>· 84 AU</small>");
  expect(page).toContain("5 Nov 2018 <small>· 119 AU</small>");
  // "Voyager 2 left it heading south, six years later."
  expect(Math.round((DAYS.pause - dayOf("2012-08-25T00:00Z")) / 365.25)).toBe(6);
  // Both Voyager pages draw the bubble with the same code.
  for (const file of ["missions/voyager-1.js", "missions/voyager-2.js"]) {
    expect(read(file)).toContain("import { buildHeliosphere } from '/mission-heliosphere.js?v=");
    expect(read(file)).not.toContain("function buildHeliosphere");
  }
  expect(script).toContain("buildHeliosphere(kit, group, milestones[0].dot.position, milestones[1].dot.position)");
});

test("every chapter in the markup has a rail link and a known set, and the dated ones a date", () => {
  const chapters = [...page.matchAll(/<section class="chapter[^"]*" id="([^"]+)" data-stage="([^"]+)">/g)];
  expect(chapters.map((m) => m[1])).toEqual([
    "hero", "craft", "launch", "jupiter", "tosaturn", "saturn", "touranus", "uranus", "toneptune", "neptune", "edge", "today", "future",
  ]);
  for (const [, id, stage] of chapters) {
    expect(["craft", "system", ...giants], `${id} names an unknown set`).toContain(stage);
    expect(page, `no rail link for ${id}`).toContain(`<a href="#${id}">`);
  }
  // A flyby is its own set, so the cut into and out of it is hidden.
  for (const name of giants) expect(chapters.find((m) => m[1] === name)![2]).toBe(name);
  const dated = chapters.filter((m) => m[2] !== "craft").map((m) => m[1]);
  expect(Object.keys(chapterDay)).toEqual(dated);
  // Each planet's card is dated the day of its pass.
  const kicker = (id: string) => page.slice(page.indexOf(`id="${id}"`)).match(/<div class="card-kicker">([^<]+)</)![1];
  const longDate = (day: number) => new Date(flight.msOf(day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  for (const name of giants) expect(kicker(name)).toBe(`${longDate(DAYS[name])} · ${GIANTS[name].name}`);
  expect(kicker("launch")).toBe(longDate(0));
  // The timeline under the story lists the same dates.
  for (const day of [0, DAYS.jupiter, DAYS.saturn, DAYS.uranus, DAYS.neptune, DAYS.shock, DAYS.pause]) {
    const iso = new Date(flight.msOf(day)).toISOString().slice(0, 10);
    expect(page).toContain(`<time datetime="${iso}">${longDate(day)}</time>`);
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
  expect(chapterDay.launch(0)).toBe(1);
  // Each leg stops short of its planet, where the planet's own set takes over.
  const legs = [["launch", "jupiter"], ["tosaturn", "saturn"], ["touranus", "uranus"], ["toneptune", "neptune"]] as const;
  for (const [leg, planet] of legs) {
    expect(chapterDay[leg](1)).toBeLessThan(chapterDay[planet](0));
    expect(chapterDay[leg](1)).toBe(DAYS[planet] - 4);
  }
  expect(chapterDay.edge(0)).toBeGreaterThan(chapterDay.neptune(1));
  expect(chapterDay.edge(1)).toBeGreaterThan(DAYS.pause);
  expect(chapterDay.today(0)).toBeGreaterThan(chapterDay.edge(1));
  expect(chapterDay.today(0)).toBeLessThanOrEqual(flight.lastDay);
});

test("the page draws its twin's model, with parts of its own", () => {
  // Same hardware, so the same nodes; the words are Voyager 2's.
  expect(script).toContain("const MODEL = '/assets/missions/voyager-1/voyager.glb';");
  expect(readdirSync(root + ASSETS).filter((file) => file.endsWith(".glb"))).toEqual([]);
  const glb = readFileSync(root + "assets/missions/voyager-1/voyager.glb");
  const names = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")).nodes.map((node: { name?: string }) => node.name);
  expect(PARTS.map((part) => part.key).sort()).toEqual(TWIN_PARTS.map((part) => part.key).sort());
  for (const part of PARTS) {
    expect(names, `model has no ${part.key}`).toContain(part.key);
    expect(names, `model has no label anchor for ${part.key}`).toContain(`Hotspot_${part.key}`);
    const twin = TWIN_PARTS.find((other) => other.key === part.key)!;
    expect(part.text, part.key).not.toBe(twin.text);
  }
  // Its own stills, within the same budgets as the other missions'.
  const readme = read(ASSETS + "README.md");
  expect(readme).toContain("https://science.nasa.gov/resource/voyager-3d-model/");
  expect(readme).toContain("--voyager-2");
  const cover = readFileSync(root + ASSETS + "og-cover.png");
  expect([cover.readUInt32BE(16), cover.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(cover.length).toBeGreaterThan(10000);
  expect(cover.length).toBeLessThan(500 * 1024);
  for (const [still, limit] of [["poster.webp", 180], ["poster-800.webp", 60]] as const) {
    expect(statSync(root + ASSETS + still).size).toBeGreaterThan(10000);
    expect(statSync(root + ASSETS + still).size).toBeLessThan(limit * 1024);
  }
  expect(readFileSync(root + ASSETS + "poster.webp").equals(readFileSync(root + "assets/missions/voyager-1/poster.webp"))).toBe(false);
  expect(page).toContain("--mission-poster: url('/assets/missions/voyager-2/poster.webp')");
  expect(page).toContain('<meta property="og:image" content="https://tinyastronomer.com/assets/missions/voyager-2/og-cover.png">');
});

test("the recordings are Voyager 2's own, credited and licensed", () => {
  expect(Object.keys(RECORDINGS)).toEqual(["jupiter"]);
  expect(RECORDINGS.jupiter.map((r) => r.key)).toEqual(["jupiter-arrival", "jupiter-tone", "jupiter-crackle"]);
  for (const recording of RECORDINGS.jupiter) expect(recording.text).toContain("2 July 1979");
  // "A week before the flyby".
  expect(Math.round(DAYS.jupiter - dayOf("1979-07-02T16:00Z"))).toBe(7);
  const readme = read(ASSETS + "README.md");
  expect(readme).toContain("https://space.physics.uiowa.edu/plasma-wave/voyager/v2pws_jupiter_arrival.html");
  expect(readme).toContain("8f1a05f936114a744cc36eda91a5f072fc29ab78a7bb81ff1b694bf9b255a4db");
  expect(readme).toContain("Creative Commons Attribution 3.0 Unported");
  expect(page).toContain('<span class="clip-credit">NASA/University of Iowa</span>');
  expect(page).toContain('<a href="https://space.physics.uiowa.edu/plasma-wave/voyager/v2pws_jupiter_arrival.html">Voyager 2 at Jupiter audio: NASA and the University of Iowa, CC BY 3.0, shortened here</a>');
  expect(page).toContain('<a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0 licence</a>');
  expect(page).toContain("Not sound, but electric waves that Voyager 2's antennas picked up as it neared Jupiter, played through a speaker.");
  const tool = readFileSync(new URL("./tools/build-mission-audio.ts", import.meta.url), "utf8");
  for (const { key } of RECORDINGS.jupiter) expect(tool).toContain(`"${key}": { source: "arrival"`);
});

test("the page shares the mission modules under one URL each, and is reachable", () => {
  const specifiers = new Map<string, Set<string>>();
  const files = ["missions/voyager-2.html", "missions/voyager-2.js", "missions/voyager-2-mission.js", "missions/voyager-1.js", "mission-scene.js", "mission-story.js", "mission-audio.js", "mission-heliosphere.js"];
  for (const file of files) {
    for (const match of read(file).matchAll(/(?:from\s+|src=)["']((?:\.{0,2}\/)[^"'?]+\.js)(\?[^"']*)?["']/g)) {
      const url = new URL(match[1], "https://site/" + file).pathname;
      if (!specifiers.has(url)) specifiers.set(url, new Set());
      specifiers.get(url)!.add(match[2] ?? "");
    }
  }
  for (const module of ["/mission-orbits.js", "/mission-story.js", "/mission-scene.js", "/mission-audio.js", "/mission-heliosphere.js", "/missions/voyager-2-mission.js", "/missions/voyager-2.js", "/planet-models.js", "/common.bundle.js"]) {
    expect([...specifiers.keys()]).toContain(module);
  }
  for (const [module, versions] of specifiers) expect([...versions], module).toHaveLength(1);
  const chromeUrl = read("common.bundle.js").match(/chrome\.js\?v=[\w-]+/)![0];
  expect(page).toContain(`src="/${chromeUrl}"`);
  // The story reads without the scene, and the page is linked both ways.
  expect(page).toContain('class="loader mission-loader"');
  expect(page).toContain('<div id="canvas-container"></div>');
  expect(page).toContain('<a class="crumb" href="/missions">');
  expect(page).toContain('<a class="foot-next" href="/missions/voyager-1">');
  expect(read("missions.html")).toContain('<a class="dive" id="dive-voyager-2" href="/missions/voyager-2">');
  expect(read("sitemap.xml")).toContain("<loc>https://tinyastronomer.com/missions/voyager-2</loc>");
  expect(read("_redirects")).toContain("/missions/voyager-2/     https://tinyastronomer.com/missions/voyager-2 301");
});
