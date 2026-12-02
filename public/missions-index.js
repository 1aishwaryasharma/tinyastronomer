// Mission-type filter for the Missions index. The nine tiles and the chips are
// plain markup, so without this script every mission shows. Here the chip row
// is revealed, and pressing a chip hides the tiles of other types.

export const MISSION_TYPES = ['crewed', 'flyby', 'orbiter', 'rover', 'telescope', 'solar'];

const NOUNS = {
  crewed: 'crewed mission',
  flyby: 'flyby',
  orbiter: 'orbiter',
  rover: 'rover',
  telescope: 'telescope',
  solar: 'solar probe',
};

export function matchesFilter(type, filter) {
  return filter === 'all' || type === filter;
}

export function visibleTypes(types, filter) {
  return types.map((type) => matchesFilter(type, filter));
}

export function filterStatus(filter, shown) {
  if (filter === 'all') return `Showing all ${shown} missions`;
  return `Showing ${shown} ${NOUNS[filter]}${shown === 1 ? '' : 's'}`;
}

export function initMissionFilter(doc = document) {
  const bar = doc.getElementById('dive-filter');
  const tiles = [...doc.querySelectorAll('.dive-row .dive')];
  if (!bar || !tiles.length) return null;
  const types = tiles.map((tile) => tile.querySelector('.dive-type')?.dataset.type || '');
  const chips = [...bar.querySelectorAll('.dive-chip')];
  const status = doc.getElementById('dive-status');

  const apply = (filter) => {
    const shown = visibleTypes(types, filter);
    tiles.forEach((tile, i) => { tile.hidden = !shown[i]; });
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter)));
    if (status) status.textContent = filterStatus(filter, shown.filter(Boolean).length);
  };

  bar.addEventListener('click', (event) => {
    const chip = event.target instanceof Element && event.target.closest('.dive-chip');
    if (chip) apply(chip.dataset.filter);
  });
  bar.hidden = false;
  return { apply };
}

if (typeof document !== 'undefined') initMissionFilter();
