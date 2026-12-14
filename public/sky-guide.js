import { capitalize, displayName, TELESCOPE_BODIES, whereToLook } from './sky-forecast.js?v=73f419acf9';
import { compareTarget, emptySky, observingDirections, targetTitle } from './sky-observing.js?v=6c2d7eb1da';
import { passport, setSighting } from './quiz-passport.js?v=20261213-1';

const byId = id => document.getElementById(id);
const markers = byId('sky-markers');
const spotted = byId('spotted');
const title = byId('target-title');
const direction = byId('target-direction');
const detail = byId('target-detail');
const hint = byId('target-hint');
const compare = byId('compare');
const dayAction = byId('day-action');
const difference = byId('difference');
const labelButtons = new Map();
let book = passport();

export function showMarkers({ labels, size }, selectedKey, choose) {
  for (const [key, button] of labelButtons) {
    if (labels.some(p => p.key === key)) continue;
    button.remove();
    labelButtons.delete(key);
  }
  for (const { key, name, labelX, labelY, width, height } of labels) {
    let button = labelButtons.get(key);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'mark';
      button.dataset.body = key;
      button.textContent = name;
      button.onclick = () => choose(key);
      labelButtons.set(key, button);
      markers.append(button);
    }
    button.setAttribute('aria-pressed', String(key === selectedKey));
    button.toggleAttribute('data-found', book.sightings.includes(name));
    Object.assign(button.style, {
      left: labelX + 'px', top: labelY + 'px', width: width + 'px', height: height + 'px', fontSize: size + 'px',
    });
  }
}

export function showGuide({ target, moon, bodies, report, sets, darkTime, earlier, polarDay, orbit, tonight, time }) {
  markers.hidden = orbit;
  byId('constellations').disabled = orbit;
  byId('better-time').hidden = Boolean(orbit || target || !darkTime);
  spotted.hidden = Boolean(!target || !tonight || orbit);
  if (orbit) {
    title.textContent = 'The planets from above';
    direction.textContent = 'Seen from north of the Sun, with Earth circled in blue.';
    detail.textContent = 'Orbit distances are compressed.';
    hint.textContent = 'Choose Horizon to see where to look from Earth.';
    return;
  }
  if (!target) {
    title.textContent = polarDay ? 'The Sun stays up' : emptySky(bodies);
    const action = earlier ? 'Move back to ' : 'Skip ahead to ';
    direction.textContent = polarDay ? 'There’s no sunset here tonight. Try a different date.'
      : darkTime ? action + darkTime + ' for a darker sky.' : 'Try a different time or another night.';
    detail.textContent = 'Sky at ' + time;
    hint.textContent = 'Never look directly at the Sun.';
    return;
  }
  title.textContent = targetTitle(target, moon);
  const { facing, height } = observingDirections(target);
  const bearing = document.createElement('strong'), distance = document.createElement('strong');
  bearing.textContent = facing;
  distance.textContent = height;
  if (facing) direction.replaceChildren('Face ', bearing, '. Look ', distance, ' above the horizon.');
  else direction.replaceChildren('Look ', distance, '.');
  const found = book.sightings.includes(target.name);
  spotted.setAttribute('aria-pressed', String(found));
  spotted.setAttribute('aria-label', (found ? 'Spotted, remove sighting of ' : 'I spotted it, ') + displayName(target.name));
  byId('log').textContent = found ? 'Spotted' : 'I spotted it';
  if (found && tonight) {
    detail.textContent = target.name + ' spotted!';
    hint.textContent = book.temporary ? 'Saved until you close this page.' : 'In your Space Passport. Tap again to undo.';
    return;
  }
  if (!report) detail.textContent = 'Look for a bright, twinkling star.';
  else {
    const clue = target.key === 'moon' ? moon.illuminationPercent + '% lit'
      : TELESCOPE_BODIES.has(target.key) ? capitalize(report.brightness) : 'Look for a steady light';
    detail.textContent = clue + '. ' + capitalize(sets) + '.';
  }
  hint.textContent = facing ? 'Measure with your fist at arm’s length.' : 'Look high above you.';
}

export function showComparison({ comparison, previousTarget, target, observer, nextTime, nextNight, orbit }) {
  compare.hidden = !comparison && !nextNight;
  compare.setAttribute('aria-pressed', String(Boolean(comparison)));
  if (comparison) {
    dayAction.textContent = 'Back to ' + comparison.label;
    difference.textContent = previousTarget
      ? capitalize(displayName(previousTarget.name)) + ' was ' + whereToLook(previousTarget) + '.'
      : comparison.returnText;
  } else if (!nextTime) {
    dayAction.textContent = 'See the next night';
    difference.textContent = 'This clock time isn’t available in the next observing window.';
  } else {
    dayAction.textContent = 'Same time tomorrow';
    difference.textContent = orbit ? 'See how the planets move around the Sun.'
      : target ? compareTarget(target, observer, nextTime) : 'Compare the sky one day later.';
  }
}

export function refreshSightings() {
  book = passport();
  byId('sightings').textContent = book.sightings.length
    ? book.sightings.join(' · ') + (book.temporary ? ' · Saved for this page only' : '')
    : 'When you find something in the sky tonight, tap “I spotted it” to collect a stamp.';
  byId('open-passport').hidden = book.temporary;
}

export function toggleSighting(name) {
  const found = !book.sightings.includes(name);
  book = setSighting(name, found);
  refreshSightings();
  if (!found) return name + ' sighting removed.';
  return name + (book.temporary ? ' spotted. Saved for this page only.' : ' spotted! Stamp added to your Space Passport.');
}
