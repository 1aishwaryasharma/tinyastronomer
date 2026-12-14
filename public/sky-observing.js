import { compassWords, darkFrom, defaultNightMinutes, displayName, fistHeight, isDaylight, isOverhead, isVisibleAt, nightSpanMinutes, positionAt, timeInNight, wallClock, MIN_ALTITUDE, TELESCOPE_BODIES } from './sky-forecast.js?v=826ffea90d';
import { guideStar, MIN_STAR_ALTITUDE, starPositions, starsMayShow } from './sky-stars.js?v=85274ea8e5';

const DAY = 86400000;

// A night can span two dates. Test both sides of a clock change, rejecting
// nonexistent local times and choosing the first match in a repeated hour.
export function matchClock(time, fromZone, night, toZone = fromZone, tomorrow = false) {
  const minute = new Date(Math.round(+time / 60000) * 60000);
  const source = wallClock(minute, fromZone);
  const first = new Date(Math.ceil(+night.start / 60000) * 60000);
  const last = new Date(Math.floor(+night.end / 60000) * 60000);
  const start = wallClock(first, toZone);
  const desired = tomorrow ? [source + DAY] : [0, 1].map(d => start - start % DAY + source % DAY + d * DAY);
  const offsets = new Set([start - first, wallClock(last, toZone) - last]);
  for (const local of desired) {
    for (const offset of offsets) {
      const candidate = new Date(local - offset);
      if (candidate >= first && candidate <= last && wallClock(candidate, toZone) === local) return candidate;
    }
  }
  return null;
}

export function observingDirections({ altitude, compass }) {
  return { facing: isOverhead(altitude) ? null : compassWords(compass), height: fistHeight(altitude).replace(/ up$/, '') };
}

export function targetTitle(target, moon) {
  if (target.key !== 'moon') return 'Find ' + (target.key.startsWith('star-') ? 'the star ' : '') + target.name;
  if (moon.phase.includes('crescent')) return 'Find the crescent Moon';
  if (moon.phase.includes('gibbous')) return 'Find the gibbous Moon';
  return moon.phase === 'Full Moon' ? 'Find the full Moon' : 'Find the Moon';
}

// Civil dusk uses the geometric Sun. The chart uses its apparent altitude,
// so a summer evening can still be too bright at the end of civil twilight.
export function guideDusk(observer, night) {
  const dusk = darkFrom(night);
  if (night.astroDusk || !night.civilDusk) return dusk;
  const last = nightSpanMinutes(night);
  for (let minutes = defaultNightMinutes(night, night.start, false); minutes <= last; minutes += 5) {
    const time = timeInNight(night, minutes);
    if (time >= (night.civilDawn ?? night.end)) break;
    const sun = positionAt('Sun', observer, time).altitude;
    if (starsMayShow(sun) && starPositions(observer, time).some(star => guideStar(star, sun))) {
      return { ...dusk, time };
    }
  }
  return { ...dusk, time: null };
}

export function targetVisible(target, sunAltitude, time, night) {
  if (isDaylight(sunAltitude, night)) return false;
  if (target.key.startsWith('star-')) {
    return guideStar(target, sunAltitude);
  }
  return isVisibleAt(target.name, target.altitude, sunAltitude, time);
}

export function emptySky(positions, night) {
  if (night?.polar === 'day') return 'The Sun stays up';
  if (positions.some(p => p.key === 'sun' && p.altitude >= 0)) return 'The Sun is above the horizon';
  const above = positions.filter(p => p.key !== 'sun' && !TELESCOPE_BODIES.has(p.key) && p.altitude > 0);
  if (above.some(p => p.key === 'moon' && p.altitude > MIN_ALTITUDE)) return 'The new Moon is too faint to spot';
  if (above.some(p => p.altitude > MIN_ALTITUDE)) return 'The sky is too bright to spot the planets';
  if (above.length) return 'Too close to the horizon to see clearly';
  return 'The Moon and planets are below the horizon';
}

export function compareTarget(target, observer, nextTime, nextNight) {
  const star = target.key.startsWith('star-');
  const next = star ? starPositions(observer, nextTime).find(s => s.key === target.key)
    : { ...target, ...positionAt(target.name, observer, nextTime) };
  const name = displayName(target.name);
  const change = next.altitude - target.altitude;
  const hands = Math.round(Math.abs(change) / 5) / 2;
  let movement;
  if (next.altitude <= 0) movement = 'below the horizon';
  else if (next.altitude <= MIN_ALTITUDE || (star && next.altitude < MIN_STAR_ALTITUDE)) movement = 'low on the horizon';
  else if (!targetVisible(next, positionAt('Sun', observer, nextTime).altitude, nextTime, nextNight)) movement = 'hard to spot at this time';
  else if (hands === 0) movement = 'at nearly the same height';
  else {
    const amount = hands === 0.5 ? 'half a fist' : hands === 1 ? 'one fist' : hands + ' fists';
    movement = `about ${amount} ${change > 0 ? 'higher' : 'lower'}`;
  }
  return `${name[0].toUpperCase() + name.slice(1)} will be ${movement}.`;
}
