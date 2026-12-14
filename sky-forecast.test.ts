import { describe, expect, test } from 'bun:test';
import {
  Astronomy,
  bodyReport,
  brightnessDescription,
  compassDirection,
  conjunctions,
  currentNightDate,
  darkFrom,
  defaultNightMinutes,
  moonPhaseName,
  moonReport,
  nightSpanMinutes,
  nightWindow,
  orbitPositions,
  positionAt,
  timeInNight,
} from './public/sky-forecast.js';

const observer = new Astronomy.Observer(37.77, -122.42, 10);
const sampleTime = new Date('2026-09-08T03:00:00Z');
const window = nightWindow(observer, new Date(2026, 8, 7, 12));

function expectMinute(actual: Date | null, iso: string) {
  expect(actual).not.toBeNull();
  expect(Math.abs((actual?.getTime() ?? 0) - new Date(iso).getTime())).toBeLessThan(60_000);
}

describe('Sky Tonight forecast fixture', () => {
  test('matches the checked San Francisco sky positions', () => {
    const expected = {
      Venus: [9.6, 242.5, -4.7],
      Saturn: [-8.3, 79.5, 0.3],
      Mars: [-26.1, 339.7, 1.2],
      Moon: [-21.2, 320.8, -7.6],
    } as const;

    for (const [body, [altitude, azimuth, magnitude]] of Object.entries(expected)) {
      const result = positionAt(body, observer, sampleTime);
      expect(result.altitude).toBeCloseTo(altitude, 1);
      expect(result.azimuth).toBeCloseTo(azimuth, 1);
      expect(result.magnitude).toBeCloseTo(magnitude, 1);
    }
  });

  test('finds the checked night events and constellations', () => {
    expectMinute(window.sunset, '2026-09-08T02:29:00Z');
    expectMinute(window.astroDusk, '2026-09-08T03:59:00Z');

    const expectedSets = {
      Venus: '2026-09-08T03:55:00Z',
      Saturn: '2026-09-08T16:03:00Z',
      Mars: '2026-09-08T23:37:00Z',
      Moon: '2026-09-09T01:15:00Z',
    };
    for (const [body, expectedSet] of Object.entries(expectedSets)) {
      expectMinute(bodyReport(body, observer, window, sampleTime).set, expectedSet);
    }
    expect(bodyReport('Mars', observer, window, sampleTime).constellation).toBe('Gemini');
  });

  test('reports the checked crescent Moon', () => {
    const moon = moonReport(observer, window, sampleTime);
    expect(moon.phaseAngle).toBeCloseTo(320.6, 1);
    expect(moon.illumination).toBeCloseTo(0.11, 2);
    expect(moon.phase).toBe('Waning crescent');
  });
});

test('polar summer reports polar day instead of inventing a sunset', () => {
  const polar = nightWindow(new Astronomy.Observer(80, 0, 0), new Date(2026, 5, 21, 12));
  expect(polar.polar).toBe('day');
  expect(polar.sunset).toBeNull();
  expect(polar.end.getTime() - polar.start.getTime()).toBe(24 * 60 * 60 * 1000);
});

test('compass directions wrap around the 16 points', () => {
  expect(compassDirection(0)).toBe('N');
  expect(compassDirection(45)).toBe('NE');
  expect(compassDirection(180)).toBe('S');
  expect(compassDirection(348)).toBe('NNW');
});

test('brightness descriptions switch at the documented thresholds', () => {
  expect(brightnessDescription(-3.1)).toBe('brighter than any star');
  expect(brightnessDescription(-3)).toBe('as bright as the brightest stars');
  expect(brightnessDescription(0)).toBe('bright, easy to spot');
  expect(brightnessDescription(2)).toBe('faint, needs a dark sky');
  expect(brightnessDescription(4)).toBe('binoculars');
  expect(brightnessDescription(6)).toBe('telescope');
});

describe('Sky Tonight time-within-window', () => {
  const nextNight = nightWindow(observer, new Date(2026, 8, 8, 12));
  const duskMinutes = defaultNightMinutes(window, new Date('2026-09-08T12:00:00Z'), false);

  test('defaults to astronomical dusk when the clock is outside the window', () => {
    expect(duskMinutes).toBeGreaterThan(0);
    const dusk = timeInNight(window, duskMinutes);
    expect(dusk.getTime()).toBeGreaterThanOrEqual(window.astroDusk.getTime());
    expect(dusk.getTime() - window.astroDusk.getTime()).toBeLessThan(5 * 60 * 1000);
    expect(positionAt('Sun', observer, dusk).altitude).toBeLessThan(-6);
  });

  test('the slider ends are sunset and sunrise, so night→day on drag is expected', () => {
    expect(positionAt('Sun', observer, timeInNight(window, 0)).altitude).toBeGreaterThan(-6);
    expect(positionAt('Sun', observer, timeInNight(window, nightSpanMinutes(window))).altitude).toBeGreaterThan(-6);
  });

  test('the same slider minutes stay in the same part of the next night', () => {
    const dusk = timeInNight(nextNight, duskMinutes);
    const dawn = timeInNight(nextNight, nightSpanMinutes(window));
    expect(positionAt('Sun', observer, dusk).altitude).toBeLessThan(-6);
    expect(positionAt('Sun', observer, dawn).altitude).toBeGreaterThan(-6);
    expect(dusk.getTime() - nextNight.start.getTime()).toBe(duskMinutes * 60 * 1000);
  });
});

describe('Sky Tonight accuracy regressions', () => {
  test('a location in another time zone gets its own night for the chosen date', () => {
    const tokyo = nightWindow(new Astronomy.Observer(35.7, 139.7, 0), new Date(2026, 8, 27, 12));
    expectMinute(tokyo.sunset, '2026-09-27T08:31:00Z');
    const honolulu = nightWindow(new Astronomy.Observer(21.3, -157.9, 0), new Date(2026, 8, 27, 12));
    expectMinute(honolulu.sunset, '2026-09-28T04:23:00Z');
  });

  test('twilight events from a later night are not reported for tonight', () => {
    const tromso = nightWindow(new Astronomy.Observer(69.6, 18.9, 0), new Date(2027, 7, 13, 12));
    for (const key of ['civilDusk', 'astroDusk', 'astroDawn', 'civilDawn'] as const) {
      const event = tromso[key];
      if (event) {
        expect(event.getTime()).toBeGreaterThanOrEqual(tromso.start.getTime());
        expect(event.getTime()).toBeLessThanOrEqual(tromso.end.getTime());
      }
    }
  });

  test('Mercury is not called visible when it sets in bright twilight', () => {
    const sf = new Astronomy.Observer(37.8, -122.4, 0);
    const night = nightWindow(sf, new Date(2026, 8, 27, 12));
    expect(bodyReport('Mercury', sf, night).visible).toBe(false);
    const venus = bodyReport('Venus', sf, night);
    expect(venus.visible).toBe(true);
    expect(positionAt('Sun', sf, venus.bestTime!).altitude).toBeLessThanOrEqual(-3);
  });

  test('highlighted pairings only include objects that are up in a dark sky', () => {
    const sf = new Astronomy.Observer(37.8, -122.4, 0);
    // Oct 5, 2026: the Moon is 1.5° from Mars, but both are still below the horizon at dusk.
    for (let day = 1; day <= 40; day += 1) {
      const night = nightWindow(sf, new Date(2026, 9, day, 12));
      for (const pair of conjunctions(sf, night)) {
        expect(positionAt('Sun', sf, pair.time).altitude).toBeLessThanOrEqual(-3);
        for (const body of pair.bodies) expect(positionAt(body, sf, pair.time).altitude).toBeGreaterThan(5);
      }
    }
  });
});

test('heights read in fists and directions in words', async () => {
  const { compassWords, darkEnoughFor, fistHeight, whereToLook, whereToLookShort } = await import('./public/sky-forecast.js');
  expect(fistHeight(1)).toBe('right on the horizon');
  expect(fistHeight(5)).toBe('half a fist up');
  // 7–7.5° once rounded to "0½ fists up".
  for (const altitude of [7, 7.2, 7.49]) expect(fistHeight(altitude)).toBe('half a fist up');
  expect(fistHeight(7.5)).toBe('1 fist up');
  expect(fistHeight(10)).toBe('1 fist up');
  expect(fistHeight(14)).toBe('1½ fists up');
  expect(fistHeight(19)).toBe('2 fists up');
  expect(fistHeight(80)).toBe('almost straight overhead');
  expect(compassWords('ESE')).toBe('east-southeast');
  expect(whereToLook({ altitude: 19, compass: 'ESE' })).toBe('2 fists up in the east-southeast');
  expect(whereToLook({ altitude: 81, compass: 'NNW' })).toBe('almost straight overhead');
  expect(whereToLookShort({ altitude: 19, compass: 'ESE' })).toBe('east-southeast, 2 fists up');
  expect(whereToLookShort({ altitude: 81, compass: 'NNW' })).toBe('straight up');
  // Venus shows in brighter twilight than everything else.
  expect(darkEnoughFor('Jupiter', -1)).toBe(false);
  expect(darkEnoughFor('Jupiter', -6)).toBe(true);
  expect(darkEnoughFor('Venus', -4)).toBe(true);
  // The Moon is plain to see in twilight.
  expect(darkEnoughFor('Moon', -3)).toBe(true);
  expect(darkEnoughFor('Moon', 30)).toBe(true); // and by day
});

describe('Sky Tonight review regressions (written before their fixes)', () => {
  const london = new Astronomy.Observer(51.5, -0.1, 0);
  const night = (y: number, m: number, d: number) => nightWindow(london, new Date(y, m - 1, d, 12));
  const pairs = (w: ReturnType<typeof nightWindow>) => conjunctions(london, w).map((pair) => pair.bodies.join('-'));

  test('every body is sampled on one grid, so close pairings are found', () => {
    // Bodies that clear twilight at different Sun altitudes used to start
    // their 10-minute samples at different times, and pairs are matched by
    // timestamp: the Moon (visible from sunset) and Venus (from -3°) never
    // lined up with the planets (from -6°).
    expect(pairs(night(2026, 10, 4))).toContain('Moon-Mars'); // 0.7° apart
    expect(pairs(night(2026, 10, 5))).toContain('Moon-Jupiter'); // 2.2° apart
    expect(pairs(night(2026, 3, 6))).toContain('Venus-Saturn'); // 2.2°, missed on main too
  });

  test('the "up now" rule and the nightly visibility search are one rule', async () => {
    const { MIN_ALTITUDE, isVisibleAt } = await import('./public/sky-forecast.js');
    expect(MIN_ALTITUDE).toBe(5);
    expect(isVisibleAt('Jupiter', 20, -7)).toBe(true);
    expect(isVisibleAt('Jupiter', 20, -2)).toBe(false); // twilight
    expect(isVisibleAt('Jupiter', 4, -12)).toBe(false); // too low
    expect(isVisibleAt('Moon', 20, -1)).toBe(true); // the Moon shows in twilight
    // A body called visible tonight is visible by the same rule at its best time.
    const w = night(2026, 10, 5);
    for (const body of ['Moon', 'Mars', 'Jupiter', 'Saturn', 'Venus']) {
      const report = bodyReport(body, london, w);
      if (!report.visible) continue;
      const sun = positionAt('Sun', london, report.bestTime!).altitude;
      expect(isVisibleAt(body, report.bestPosition.altitude, sun), body).toBe(true);
    }
  });

  test('lists sort by the selected moment', async () => {
    const { sortSkyLists } = await import('./public/sky-forecast.js');
    const w = night(2026, 9, 23);
    const dusk = w.astroDusk!;
    const later = new Date(dusk.getTime() + 5 * 3600e3);
    const reports = ['Moon', 'Saturn', 'Neptune'].map((body) => bodyReport(body, london, w, dusk));
    const positions = Object.fromEntries(['Sun', 'Moon', 'Saturn', 'Neptune']
      .map((body) => [body.toLowerCase(), positionAt(body, london, later)]));
    const lists = sortSkyLists(reports, positions, later);
    const moon = lists.up.find((item: any) => item.key === 'moon');
    // The row uses the position at the selected moment. It no longer asks for a
    // new constellation then, so it keeps the report's own.
    expect(moon.position).toBe(positions.moon);
    expect(moon.constellation).toBe('Capricornus');
    expect(reports[0].constellation).toBe('Capricornus');
    // Telescope planets never join the naked-eye lists.
    expect([...lists.up, ...lists.later, ...lists.earlier, ...lists.missing].map((item: any) => item.key)).not.toContain('neptune');
    expect(lists.telescope.map((item: any) => item.key)).toEqual(['neptune']);
  });

  test('headlines name the Moon once, the same way everywhere', async () => {
    const { displayName, skyHeadline } = await import('./public/sky-forecast.js');
    expect(displayName('Moon')).toBe('the Moon');
    expect(displayName('Saturn')).toBe('Saturn');
    const time = (date: Date) => `${date.getUTCHours()}:00`;
    const item = (name: string, bestTime?: Date) => ({ name, bestTime });
    expect(skyHeadline({ up: [item('Moon')], later: [] }, { when: 'now', time })).toBe('The Moon is up now');
    expect(skyHeadline({ up: ['Moon', 'Venus', 'Mars', 'Saturn'].map((n) => item(n)), later: [] }, { when: 'now', time }))
      .toBe('The Moon, Venus, and 2 more are up now');
    expect(skyHeadline({ up: [], later: [item('Moon', new Date('2026-10-06T03:00:00Z'))] }, { when: 'now', time }))
      .toBe('The Moon is best later, around 3:00');
    expect(skyHeadline({ up: [], later: [] }, { when: 'now', time, hasStars: true })).toBe('Look for bright stars');
  });
});

describe('Sky Tonight round-four regressions (written before their fixes)', () => {
  test('in a polar night, a body that sets and rises again is "later", not "earlier"', async () => {
    const { sortSkyLists, FORECAST_BODIES } = await import('./public/sky-forecast.js');
    // Tromsø's 24-hour window from 19 Dec 2026: the Moon is best at 18:44,
    // sets, and is visible again from about 10:34 the next morning.
    const tromso = new Astronomy.Observer(69.65, 18.96, 0);
    const w = nightWindow(tromso, new Date(2026, 11, 19, 12));
    expect(w.polar).toBe('night');
    const time = new Date('2026-12-20T03:44:00Z');
    const reports = FORECAST_BODIES.map((body: string) => bodyReport(body, tromso, w));
    const positions = Object.fromEntries(['Sun', ...FORECAST_BODIES].map((body: string) => [body.toLowerCase(), positionAt(body, tromso, time)]));
    const lists = sortSkyLists(reports, positions, time);
    const moon = lists.later.find((item: any) => item.key === 'moon');
    expect(lists.earlier.map((item: any) => item.key)).not.toContain('moon');
    expect(moon).toBeDefined();
    // "Best around" means the best still to come, not the one already past.
    expect(moon.bestTime.getTime()).toBeGreaterThan(time.getTime());
  });

  test('highlights only pair objects a child can find by eye', () => {
    // 6 Mar 2026, London: Venus passes 2.2° from Saturn and 0.9° from Neptune.
    const london = new Astronomy.Observer(51.5, -0.1, 0);
    const found = conjunctions(london, nightWindow(london, new Date(2026, 2, 6, 12))).map((pair) => pair.bodies.join('-'));
    expect(found).toContain('Venus-Saturn');
    expect(found.filter((pair) => /Uranus|Neptune/.test(pair))).toEqual([]);
  });
});

describe('Sky Tonight round-five regressions (written before their fixes)', () => {
  test('a body visible at the chosen moment is "up", even between nightly samples', async () => {
    const { sortSkyLists, FORECAST_BODIES } = await import('./public/sky-forecast.js');
    // London, night of 21 May 2026: at 03:09 UTC Saturn is 5.55° up with the
    // Sun at -6.18°, visible by the shared rule, but no 10-minute sample
    // catches it, so the nightly report calls it not visible.
    const london = new Astronomy.Observer(51.5, -0.1, 0);
    const w = nightWindow(london, new Date(2026, 4, 21, 12));
    const time = new Date('2026-05-22T03:09:00Z');
    const reports = FORECAST_BODIES.map((body: string) => bodyReport(body, london, w));
    const positions = Object.fromEntries(['Sun', ...FORECAST_BODIES].map((body: string) => [body.toLowerCase(), positionAt(body, london, time)]));
    const lists = sortSkyLists(reports, positions, time);
    expect(lists.up.map((item: any) => item.key)).toContain('saturn');
    expect(lists.missing.map((item: any) => item.key)).not.toContain('saturn');
  });
});

describe('Sky Tonight round-six regressions (written before their fixes)', () => {
  test('under the midnight sun, a high Moon is still visible', () => {
    // Tromsø, 10 June 2026: polar day, a waning crescent 34° up.
    const tromso = new Astronomy.Observer(69.65, 18.96, 0);
    const w = nightWindow(tromso, new Date(2026, 5, 10, 12));
    expect(w.polar).toBe('day');
    expect(bodyReport('Moon', tromso, w).visible).toBe(true);
  });

});

describe('Sky Tonight Moon timing', () => {
  const nyc = new Astronomy.Observer(40.7, -74.0, 0);

  test('a Moon that never rises tonight is down at both ends of the night', () => {
    // New Moon: sets before sunset on Oct 10, 2026 and rises after sunrise.
    const night = nightWindow(nyc, new Date(2026, 9, 10, 12));
    const moon = moonReport(nyc, night);
    expect(moon.rise!.getTime()).toBeGreaterThan(night.end.getTime());
    expect(moon.set!.getTime()).toBeGreaterThan(night.end.getTime());
    expect(moon.upAtStart).toBe(false);
    expect(moon.upAtEnd).toBe(false);
  });

  test('a Moon that rises in the night is still up at sunrise', () => {
    const night = nightWindow(nyc, new Date(2026, 9, 3, 12));
    const moon = moonReport(nyc, night);
    expect(moon.rise!.getTime()).toBeLessThan(night.end.getTime());
    expect(moon.upAtStart).toBe(false);
    expect(moon.upAtEnd).toBe(true);
    expect(positionAt('Moon', nyc, night.sunrise!).altitude).toBeGreaterThan(0);
  });

  test('a Moon that is up at sunset and sets in the night is down at sunrise', () => {
    const night = nightWindow(nyc, new Date(2026, 9, 17, 12));
    const moon = moonReport(nyc, night);
    expect(moon.set!.getTime()).toBeLessThan(night.end.getTime());
    expect(moon.upAtStart).toBe(true);
    expect(moon.upAtEnd).toBe(false);
    expect(positionAt('Moon', nyc, night.sunset!).altitude).toBeGreaterThan(0);
  });
});

test('a planet that sets in bright twilight is lost in the glare, not below the horizon', () => {
  // Venus near inferior conjunction sets minutes after the Sun.
  const nyc = new Astronomy.Observer(40.7, -74.0, 0);
  const night = nightWindow(nyc, new Date(2026, 9, 11, 12));
  const venus = bodyReport('Venus', nyc, night);
  expect(venus.visible).toBe(false);
  expect(venus.set!.getTime()).toBeGreaterThan(night.sunset!.getTime());
  expect(venus.note).toBe("Lost in the Sun's glare.");
});

test('orbit positions are ecliptic longitudes that increase as the planets move', () => {
  const date = new Date('2026-10-11T00:00:00Z');
  const earth = orbitPositions(date).earth;
  const ecliptic = Astronomy.Ecliptic(Astronomy.HelioVector('Earth', date));
  // Same angle as the J2000 ecliptic longitude, to within precession since 2000.
  expect(Math.abs(earth.longitude * 180 / Math.PI - ecliptic.elon)).toBeLessThan(0.5);
  expect(Math.abs(earth.z)).toBeLessThan(0.001);
  const later = orbitPositions(new Date(date.getTime() + 10 * 24 * 60 * 60 * 1000)).earth;
  expect(later.longitude).toBeGreaterThan(earth.longitude);
});

test('principal Moon phases are named only within about a day of the moment', () => {
  expect(moonPhaseName(0)).toBe('New Moon');
  expect(moonPhaseName(355)).toBe('New Moon');
  expect(moonPhaseName(11)).toBe('New Moon');
  expect(moonPhaseName(20)).toBe('Waxing crescent');
  expect(moonPhaseName(70)).toBe('Waxing crescent');
  expect(moonPhaseName(95)).toBe('First quarter');
  expect(moonPhaseName(160)).toBe('Waxing gibbous');
  expect(moonPhaseName(185)).toBe('Full Moon');
  expect(moonPhaseName(200)).toBe('Waning gibbous');
  expect(moonPhaseName(268)).toBe('Last quarter');
  expect(moonPhaseName(300)).toBe('Waning crescent');
  expect(moonPhaseName(340)).toBe('Waning crescent');
});

describe('Sky Tonight night in progress', () => {
  const sf = new Astronomy.Observer(37.77, -122.42, 10);
  const calendarDay = (date: Date) => [date.getFullYear(), date.getMonth(), date.getDate()];
  // An hour either side of sunrise on Sep 8, 2026 (13:40 UTC), which is
  // Sep 8 on the device clock in any zone from UTC-11 to UTC+9.

  test('before sunrise, the night in progress began yesterday', () => {
    const night = nightWindow(sf, new Date(2026, 8, 7, 12));
    const beforeSunrise = new Date(night.end.getTime() - 60 * 60 * 1000);
    expect(calendarDay(currentNightDate(sf, beforeSunrise))).toEqual([2026, 8, 7]);
    expect(currentNightDate(sf, beforeSunrise).getHours()).toBe(12);
  });

  test('after sunrise, tonight is the coming night', () => {
    const night = nightWindow(sf, new Date(2026, 8, 7, 12));
    const afterSunrise = new Date(night.end.getTime() + 60 * 60 * 1000);
    expect(calendarDay(currentNightDate(sf, afterSunrise))).toEqual([2026, 8, 8]);
  });

  test('a site a calendar day ahead of the device gets its coming night, not one that ended', () => {
    const tokyo = new Astronomy.Observer(35.7, 139.7, 0);
    const now = new Date('2026-11-10T02:00:00Z'); // 11:00 in Tokyo, 21:00 the evening before in New York
    const date = currentNightDate(tokyo, now);
    const night = nightWindow(tokyo, date);
    expect(night.end.getTime()).toBeGreaterThan(now.getTime());
    const previous = new Date(date); previous.setDate(date.getDate() - 1);
    expect(nightWindow(tokyo, previous).end.getTime()).toBeLessThan(now.getTime());
    expect(date.getHours()).toBe(12);
  });

  test('west of the date line on an eastern clock, 3 am is still inside the night shown', () => {
    const apia = new Astronomy.Observer(-13.8, -171.8, 0);
    const now = new Date('2026-11-08T14:00:00Z'); // 03:00 on Nov 9 in Apia (UTC+13)
    const date = currentNightDate(apia, now, 'Pacific/Apia');
    expect(calendarDay(date)).toEqual([2026, 10, 8]);
    const night = nightWindow(apia, date, 'Pacific/Apia');
    expect(now >= night.start && now <= night.end).toBe(true);
  });

  test('the western Aleutians keep the previous evening on an American clock', () => {
    const observer = new Astronomy.Observer(51.9, 179.6, 0);
    const now = new Date('2026-12-31T13:20:00Z');
    const date = currentNightDate(observer, now, 'America/Adak');
    expect(calendarDay(date)).toEqual([2026, 11, 30]);
    const night = nightWindow(observer, date, 'America/Adak');
    expect(now >= night.start && now <= night.end).toBe(true);
  });
});

describe('Sky Tonight dark-from line', () => {
  test('an ordinary night names astronomical dusk', () => {
    const line = darkFrom(window);
    expect(line.label).toBe('Dark from');
    expect(line.time).toBe(window.astroDusk);
  });

  test('a midsummer night that never gets fully dark still gets a time', () => {
    const london = new Astronomy.Observer(51.5, -0.1, 0);
    const night = nightWindow(london, new Date(2026, 5, 21, 12));
    expect(night.astroDusk).toBeNull();
    const line = darkFrom(night);
    expect(line.label).toBe('Stars from');
    expect(line.time).toBe(night.civilDusk);
    expect(line.time).not.toBeNull();
  });
});
