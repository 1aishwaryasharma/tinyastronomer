import { expect, test } from 'bun:test';
import { Astronomy, FORECAST_BODIES, nightWindow, positionAt } from './public/sky-forecast.js';
import { compareTarget, emptySky, guideDusk, matchClock, observingDirections, targetVisible } from './public/sky-observing.js';

const zone = 'America/Chicago';
const night = (start: string, end: string) => ({ start: new Date(start), end: new Date(end) });
const next = (from: string, window: ReturnType<typeof night>) => matchClock(new Date(from), zone, window, zone, true)?.toISOString();

test('very short twilight without any guide stars offers no shortcut', () => {
  const observer = new Astronomy.Observer(60.3, 0, 0);
  const window = nightWindow(observer, new Date(2027, 5, 21, 12));
  expect(window.civilDusk).not.toBeNull();
  expect(guideDusk(observer, window).time).toBeNull();
});

test('a comparison keeps civil time across both DST transitions and rejects skipped hours', () => {
  const spring = night('2027-03-14T00:00Z', '2027-03-14T12:00Z');
  expect(next('2027-03-13T07:30Z', spring)).toBe('2027-03-14T07:30:00.000Z');
  expect(next('2027-03-13T08:30Z', spring)).toBeUndefined();
  expect(next('2027-03-13T09:30Z', spring)).toBe('2027-03-14T08:30:00.000Z');
  const autumn = night('2026-10-31T23:00Z', '2026-11-01T13:00Z');
  expect(next('2026-10-31T06:30Z', autumn)).toBe('2026-11-01T06:30:00.000Z');
  expect(next('2026-10-31T09:30Z', autumn)).toBe('2026-11-01T10:30:00.000Z');
});

test('changing cities can keep an explicit wall time on either side of midnight', () => {
  const london = night('2026-12-13T16:00Z', '2026-12-14T08:00Z');
  expect(matchClock(new Date('2026-12-14T01:20Z'), zone, london, 'Europe/London').toISOString()).toBe('2026-12-13T19:20:00.000Z');
  expect(matchClock(new Date('2026-12-14T07:20Z'), zone, london, 'Europe/London').toISOString()).toBe('2026-12-14T01:20:00.000Z');
  expect(matchClock(new Date('2026-12-14T17:00Z'), zone, london, 'Europe/London')).toBeNull();
});

test('the Moon comparison comes from two real skies at the same local minute', () => {
  const observer = new Astronomy.Observer(41.9, -87.7, 0);
  const time = new Date('2026-12-14T01:20Z');
  const moon = { key: 'moon', name: 'Moon', ...positionAt('Moon', observer, time) };
  const tomorrow = nightWindow(observer, new Date(2026, 11, 14, 12));
  const nextTime = matchClock(time, zone, tomorrow, zone, true);
  expect(nextTime.toISOString()).toBe('2026-12-15T01:20:00.000Z');
  expect(observingDirections(moon)).toEqual({ facing: 'southwest', height: '1 fist' });
  expect(compareTarget(moon, observer, nextTime)).toBe('The Moon will be about one fist higher.');
  expect(observingDirections({ altitude: 85, compass: 'N' })).toEqual({ facing: null, height: 'almost straight overhead' });
});

test('Houston at dawn distinguishes glare from low altitude and below the horizon', () => {
  const observer = new Astronomy.Observer(29.8, -95.4, 0);
  const time = new Date('2026-12-14T13:08Z');
  const sun = positionAt('Sun', observer, time);
  const bodies = FORECAST_BODIES.map(name => ({ key: name.toLowerCase(), name, ...positionAt(name, observer, time) }));
  expect(bodies.filter(body => body.altitude > 5).length).toBeGreaterThan(0);
  expect(bodies.filter(body => targetVisible(body, sun.altitude))).toHaveLength(0);
  expect(emptySky(bodies)).toContain('too bright');
  expect(emptySky([{ key: 'saturn', altitude: 3 }])).toContain('close to the horizon');
  expect(emptySky([{ key: 'uranus', altitude: 25 }, { key: 'saturn', altitude: -15 }])).toContain('below the horizon');
});
