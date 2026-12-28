/* The guided stage: a mission page told one stop at a time over its 3D
   scene, instead of as a long scroll. mission-story.js mounts it on a real
   page; without JavaScript the page stays the scrolling column it is in the
   markup, and a page this cannot run on keeps scrolling too.

     mountStage({ root, chapters, rail, publish })

   On the stage one chapter's card shows at a time, over the scene. A dock at
   the foot of the screen plays the chapter (its progress runs from 0 to 1
   over a few seconds and stops there), scrubs it, steps between stops and
   lists them all, with the page's own chapter rail as that list. After the
   last stop, the timeline and the guide for teachers open over the scene.
   On phones the card is a sheet that peeks above the dock and opens to read.

   Where two neighbouring chapters play on different 3D sets the scene dips
   through black for DIP_MS: the old set fades out, the new one is swapped in
   unseen and fades in. The story reports that dip as its `dim`. */

import { smooth } from './mission-orbits.js?v=20261121-2';

// Matches the phone layout in mission-page.css and mission-scene.js.
export const PHONE_QUERY = '(max-width: 860px)';
export const DIP_MS = 280;
// How long a chapter takes to play, by its length in the markup.
export const PLAY_SECONDS = { short: 7, standard: 10, long: 13 };

export function chapterSeconds(el) {
  const list = el && el.classList;
  if (list && list.contains('short')) return PLAY_SECONDS.short;
  if (list && list.contains('long')) return PLAY_SECONDS.long;
  return PLAY_SECONDS.standard;
}

// A playing chapter `dt` seconds later. It stops at the end rather than move
// the reader on mid-sentence.
export const playStep = (progress, dt, seconds) => Math.min(1, progress + dt / seconds);

// Where a chapter starts, and whether it plays by itself. With reduced
// motion it opens paused halfway, so the moment it is about (the closest
// approach, the touchdown) is already on screen. The opening title waits
// for the reader either way.
export const entryProgress = (hero, reduced) => (reduced && !hero ? 0.5 : 0);
export const autoplays = (hero, reduced) => !hero && !reduced;

// How dark the scene is `elapsed` ms into a cut between sets: down and back
// up, darkest halfway, when the sets swap.
export function dipDim(elapsed, total = DIP_MS) {
  if (!(total > 0) || elapsed < 0 || elapsed >= total) return 0;
  const half = total / 2;
  return elapsed < half ? smooth(0, half, elapsed) : 1 - smooth(half, total, elapsed);
}

// The stage's keys, as common.js's scenes take theirs: nothing while a form
// field, a dialog or a menu has the keyboard, and Space only where it would
// not press the focused control.
const OWN_KEYS = 'input, select, textarea, [contenteditable], dialog[open], .scene-nav.open, .mission-stops, .after-story';
const PRESSABLE = 'button, a[href], summary, label, [role="button"], [role="link"]';
export function stageKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (event.key === 'Escape') return 'escape';
  const target = event.target && typeof event.target.closest === 'function' ? event.target : null;
  if (target && target.closest(OWN_KEYS)) return null;
  if (event.key === 'ArrowRight') return 'next';
  if (event.key === 'ArrowLeft') return 'prev';
  if (event.key === ' ' || event.key === 'Spacebar') return target && target.closest(PRESSABLE) ? null : 'play';
  return null;
}

// Thin-line icons on a 24px grid, drawn in the colour of their control, as
// chrome.js draws the navigation's.
const ICON_PATHS = {
  prev: '<path d="M14.5 6l-6 6 6 6"/>',
  next: '<path d="M9.5 6l6 6-6 6"/>',
  play: '<path d="M8 5.8v12.4a.6.6 0 0 0 .9.5l9.6-6.2a.6.6 0 0 0 0-1L8.9 5.3a.6.6 0 0 0-.9.5z"/>',
  pause: '<path d="M9 6v12"/><path d="M15 6v12"/>',
  replay: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4h4"/>',
  list: '<path d="M9 7h11"/><path d="M9 12h11"/><path d="M9 17h11"/><path d="M4.5 7h.01"/><path d="M4.5 12h.01"/><path d="M4.5 17h.01"/>',
  up: '<path d="M6 14.5l6-6 6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  panel: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 14.5h17"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
  print: '<path d="M7 9V4.5h10V9"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 13.5h10v6H7z"/>',
  guide: '<path d="M3 5.6c2.6-1 5.6-.8 9 1.2 3.4-2 6.4-2.2 9-1.2v13c-2.6-1-5.6-.8-9 1.2-3.4-2-6.4-2.2-9-1.2z"/><path d="M12 6.8v13.2"/>',
  spark: '<path d="M12 3.5l1.9 6.6 6.6 1.9-6.6 1.9-1.9 6.6-1.9-6.6L3.5 12l6.6-1.9z"/>',
};
export function icon(name) {
  return '<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
    + ICON_PATHS[name] + '</svg>';
}

// The markup's glyphs (a play triangle, stars, arrows) become the same thin
// icons. The text stays as the markup has it without JavaScript.
function swapGlyph(el, pattern, name, where) {
  const node = where === 'start' ? el.firstChild : el.lastChild;
  if (!node || node.nodeType !== 3 || !pattern.test(node.data)) return;
  node.data = node.data.replace(pattern, '');
  el.insertAdjacentHTML(where === 'start' ? 'afterbegin' : 'beforeend', icon(name));
  el.classList.add('has-icon');
}
function replaceGlyphs(doc) {
  const sound = doc.getElementById('sound-start');
  if (sound) swapGlyph(sound, /^\s*▶\s*/, 'play', 'start');
  for (const tag of doc.querySelectorAll('.fact-tag')) swapGlyph(tag, /^\s*✦\s*/, 'spark', 'start');
  for (const crumb of doc.querySelectorAll('.crumb')) swapGlyph(crumb, /^\s*←\s*/, 'back', 'start');
  for (const link of doc.querySelectorAll('.foot-next')) swapGlyph(link, /\s*→\s*$/, 'arrow', 'end');
}

// `chapters` are the story's { el, id, stage, side }; `publish(state)` hands
// the story { index, progress, dim, past } for the chapter on screen.
export function mountStage({ root, chapters, rail, publish }) {
  const doc = document, html = doc.documentElement;
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia(PHONE_QUERY);
  const reduced = () => reduceQuery.matches;
  const total = chapters.length;
  const isHero = (i) => chapters[i].el.classList.contains('hero');
  const cards = chapters.map((c) => c.el.querySelector('.card'));
  const titles = chapters.map((c, i) => {
    const heading = cards[i] && cards[i].querySelector('h2');
    return (heading ? heading.textContent : c.id).replace(/\s+/g, ' ').trim();
  });

  html.classList.add('is-mission-stage');
  // A reader who arrived on #launch was scrolled there before this ran.
  window.scrollTo(0, 0);
  replaceGlyphs(doc);

  // `active` is the chapter whose card is up. The scene follows it, except
  // in the first half of a dip, when it still shows `dip.from`.
  let active = 0, progress = 0, playing = false, dip = null, started = false;
  let raf = 0, lastFrame = 0, driven = false;
  let lastFill = '', lastAriaText = '';
  let guideOpen = false, guideOpener = null, stopsOpen = false, expanded = false;

  /* ── Cards: a sheet bar on each for phones, a way in on the title ── */
  cards.forEach((card, i) => {
    if (!card) return;
    if (!card.id) card.id = chapters[i].id + '-card';
    card.tabIndex = -1;
    if (isHero(i)) return heroActions(card);
    const lead = card.querySelector(':scope > p');
    if (lead) lead.classList.add('sheet-lead');
    const bar = doc.createElement('div');
    bar.className = 'sheet-bar';
    bar.innerHTML = '<span class="sheet-handle" aria-hidden="true"></span><span class="sheet-step"></span>';
    bar.querySelector('.sheet-step').textContent = 'Stop ' + (i + 1) + ' / ' + total;
    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sheet-toggle';
    toggle.setAttribute('aria-controls', card.id);
    toggle.addEventListener('click', (event) => { event.stopPropagation(); setExpanded(!expanded); });
    bar.append(toggle);
    card.prepend(bar);
    // On a phone the peeking sheet opens from its title, its button, or any
    // part/recording control so the chosen detail or caption is immediately visible.
    card.addEventListener('click', (event) => {
      if (!phone.matches || expanded) return;
      if (event.target.closest('.sheet-bar, .card-kicker, h2, .sheet-lead, .parts button, .clip-box button')) setExpanded(true);
    });
  });

  function heroActions(card) {
    const actions = doc.createElement('div');
    actions.className = 'hero-actions';
    const begin = doc.createElement('button');
    begin.type = 'button';
    begin.className = 'begin-btn';
    begin.innerHTML = '<span>Begin mission</span>' + icon('arrow');
    begin.addEventListener('click', () => goTo(1, { focus: true }));
    actions.append(begin);
    const sound = card.querySelector('#sound-start');
    if (sound) actions.append(sound);
    const scrollHint = card.querySelector('.hero-scroll');
    if (scrollHint) scrollHint.before(actions); else card.append(actions);
  }

  /* ── The dock ── */
  const dock = doc.createElement('div');
  dock.className = 'mission-dock';
  dock.setAttribute('role', 'group');
  dock.setAttribute('aria-label', 'Mission playback');
  dock.innerHTML =
    '<button type="button" class="dock-btn dock-prev" aria-label="Previous stop">' + icon('prev') + '</button>'
    + '<button type="button" class="dock-btn dock-play" aria-label="Play chapter">' + icon('play') + '</button>'
    + '<button type="button" class="dock-btn dock-next" aria-label="Next stop"><span class="dock-next-label"><span class="dock-next-long">Timeline &amp; </span>Guide</span>' + icon('next') + '</button>'
    + '<input type="range" class="dock-scrub" min="0" max="1000" step="1" value="0" aria-label="Chapter progress">'
    + '<div class="dock-stops">'
    + '<button type="button" class="dock-stops-btn" aria-expanded="false" aria-controls="mission-stops">' + icon('list')
    + '<span class="dock-stops-long"></span><span class="dock-stops-short"></span>' + icon('up') + '</button>'
    + '<div class="mission-stops" id="mission-stops" hidden><div class="mission-stops-head">Stops</div></div>'
    + '</div>'
    + '<button type="button" class="dock-btn story-card-toggle" aria-controls="' + root.id + '" aria-expanded="true">' + icon('panel') + '<span class="story-card-label">Hide story</span></button>'
    + '<p class="sr-only" role="status" aria-live="polite" aria-atomic="true"></p>';
  const $ = (selector) => dock.querySelector(selector);
  const prevBtn = $('.dock-prev'), playBtn = $('.dock-play'), nextBtn = $('.dock-next');
  const scrub = $('.dock-scrub'), stopsBtn = $('.dock-stops-btn'), stops = $('.mission-stops');
  const stopsLong = $('.dock-stops-long'), stopsShort = $('.dock-stops-short');
  const cardToggle = $('.story-card-toggle'), cardLabel = $('.story-card-label'), status = $('[role="status"]');
  doc.body.append(dock);

  // The page's chapter rail is the list of stops: one set of links, still
  // marked aria-current by the story.
  if (rail) {
    stops.append(rail);
    rail.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#"]');
      const index = link ? chapters.findIndex((c) => '#' + c.id === link.getAttribute('href')) : -1;
      if (index < 0) return;
      event.preventDefault();
      setStops(false);
      goTo(index);
      stopsBtn.focus();
    });
  }
  const after = doc.querySelector('.after-story');
  if (after) {
    const toGuide = doc.createElement('button');
    toGuide.type = 'button';
    toGuide.className = 'stops-guide';
    toGuide.innerHTML = icon('guide') + '<span>Timeline &amp; Guide</span>';
    toGuide.addEventListener('click', () => openGuide({ opener: stopsBtn }));
    stops.append(toGuide);
  }

  prevBtn.addEventListener('click', () => goTo(active - 1));
  nextBtn.addEventListener('click', next);
  playBtn.addEventListener('click', togglePlay);
  scrub.addEventListener('input', () => {
    playing = false;
    progress = scrub.valueAsNumber / 1000;
    syncPlay();
    emit();
  });
  stopsBtn.addEventListener('click', () => setStops(!stopsOpen));
  doc.addEventListener('pointerdown', (event) => {
    if (stopsOpen && !stops.parentNode.contains(event.target)) setStops(false);
  });
  let cardHidden = false;
  cardToggle.addEventListener('click', () => {
    cardHidden = !cardHidden;
    if (cardHidden && root.contains(doc.activeElement)) cardToggle.focus();
    root.classList.toggle('is-card-hidden', cardHidden);
    cardToggle.setAttribute('aria-expanded', String(!cardHidden));
    cardLabel.textContent = cardHidden ? 'Show story' : 'Hide story';
  });

  /* ── The timeline and guide, over the scene ── */
  const behind = () => [root, dock, doc.querySelector('.header'), doc.querySelector('.scene-nav')].filter(Boolean);
  if (after) {
    if (!after.id) after.id = 'mission-after';
    after.setAttribute('role', 'region');
    after.setAttribute('aria-label', 'Timeline and guide');
    after.tabIndex = -1;
    after.inert = true;
    const bar = doc.createElement('div');
    bar.className = 'after-bar';
    bar.innerHTML = '<button type="button" class="after-btn after-back">' + icon('back') + '<span>Back to 3D story</span></button>'
      + '<span class="after-title">Timeline &amp; Guide</span>'
      + '<button type="button" class="after-btn after-print" aria-label="Print guide">' + icon('print') + '<span>Print guide</span></button>';
    bar.querySelector('.after-back').addEventListener('click', () => closeGuide());
    bar.querySelector('.after-print').addEventListener('click', () => window.print());
    after.prepend(bar);
  }
  // The Teach button (chrome.js) asks for the guide before it scrolls there.
  doc.addEventListener('space:guide-reveal', (event) => openGuide({
    opener: event.detail && event.detail.opener ? event.detail.opener : null,
    focus: false,
  }));

  function openGuide({ to = null, opener = null, focus = true } = {}) {
    if (!after) return;
    if (!guideOpen) guideOpener = opener || doc.activeElement;
    guideOpen = true;
    playing = false;
    setStops(false);
    html.classList.add('is-guide-open');
    after.inert = false;
    for (const el of behind()) el.inert = true;
    if (to) to.scrollIntoView({ block: 'start' }); else after.scrollTop = 0;
    if (focus) {
      const target = to || after;
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    syncPlay();
    emit();
  }
  function closeGuide({ restore = true, hash = true } = {}) {
    if (!guideOpen) return;
    guideOpen = false;
    html.classList.remove('is-guide-open');
    after.inert = true;
    for (const el of behind()) el.inert = false;
    if (hash) writeHash();
    emit();
    if (!restore) return;
    const visible = (el) => Boolean(el && el.isConnected && el.getClientRects().length > 0);
    const navBtn = doc.getElementById('scene-nav-btn');
    const back = visible(guideOpener) && !after.contains(guideOpener) && guideOpener !== doc.body
      ? guideOpener
      : (visible(navBtn) && guideOpener && guideOpener.closest && guideOpener.closest('.scene-nav') ? navBtn : nextBtn);
    back.focus({ preventScroll: true });
  }

  /* ── Moving through the story ── */
  function goTo(index, { focus = false, hash = true } = {}) {
    index = Math.max(0, Math.min(total - 1, index));
    if (started && index === active) return;
    const now = performance.now();
    // What the scene shows right now: the old set, if a dip is still fading it out.
    const shown = dip && now - dip.t0 < DIP_MS / 2 ? dip.from : active;
    const shownProgress = dip && shown === dip.from ? dip.progress : progress;
    const cut = started && !reduced() && chapters[shown].stage !== chapters[index].stage;
    dip = cut ? { t0: now, from: shown, progress: shownProgress } : null;
    const hadFocus = started && cards[active] && cards[active].contains(doc.activeElement);
    active = index;
    progress = entryProgress(isHero(index), reduced());
    playing = autoplays(isHero(index), reduced());
    show(index);
    if (hash) writeHash();
    if ((focus || hadFocus) && cards[index]) cards[index].focus({ preventScroll: true });
    if (started) say('Stop ' + (index + 1) + ' of ' + total + ': ' + titles[index]);
    started = true;
    syncPlay();
    emit(now);
    kick();
  }
  function next() {
    if (active < total - 1) goTo(active + 1);
    else openGuide({ opener: nextBtn });
  }
  function togglePlay() {
    if (playing) playing = false;
    else {
      if (progress >= 0.99) progress = 0;
      playing = true;
    }
    syncPlay();
    emit();
    kick();
  }

  function show(index) {
    chapters.forEach((chapter, i) => {
      const on = i === index;
      chapter.el.classList.toggle('is-active', on);
      chapter.el.inert = !on;
      if (on) chapter.el.removeAttribute('aria-hidden'); else chapter.el.setAttribute('aria-hidden', 'true');
    });
    setExpanded(false);
    if (cards[index]) cards[index].scrollTop = 0;
    const chapter = chapters[index];
    html.dataset.storySide = chapter.side;
    html.dataset.storyStage = chapter.stage;
    html.classList.toggle('is-story-hero', isHero(index));
    if (rail) {
      for (const link of rail.querySelectorAll('a')) {
        if (link.getAttribute('href') === '#' + chapter.id) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      }
    }
    stopsLong.textContent = 'Stop ' + (index + 1) + ' / ' + total + ' · ' + titles[index];
    stopsShort.textContent = (index + 1) + ' / ' + total;
    stopsBtn.setAttribute('aria-label', 'Stops: stop ' + (index + 1) + ' of ' + total + ', ' + titles[index]);
    prevBtn.disabled = index === 0;
    const last = index === total - 1 && Boolean(after);
    nextBtn.classList.toggle('is-guide', last);
    nextBtn.setAttribute('aria-label', last ? 'Timeline & Guide' : 'Next stop');
    nextBtn.disabled = index === total - 1 && !after;
  }

  function setExpanded(on) {
    expanded = Boolean(on) && phone.matches && !isHero(active);
    root.classList.toggle('is-sheet-open', expanded);
    cards.forEach((card, i) => {
      if (!card) return;
      const open = expanded && i === active;
      card.classList.toggle('is-expanded', open);
      const toggle = card.querySelector('.sheet-toggle');
      if (!toggle || toggle.dataset.open === String(open)) return;
      toggle.dataset.open = String(open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close the full story' : 'Read the full story');
      toggle.innerHTML = icon(open ? 'down' : 'up') + '<span>' + (open ? 'Close' : 'Read') + '</span>';
      if (!open) card.scrollTop = 0;
    });
  }

  function setStops(open) {
    stopsOpen = open;
    stops.hidden = !open;
    stopsBtn.setAttribute('aria-expanded', String(open));
    dock.classList.toggle('is-stops-open', open);
    if (open && rail) {
      const current = rail.querySelector('[aria-current]');
      if (current) current.scrollIntoView({ block: 'nearest' });
    }
  }

  function say(text) {
    status.textContent = '';
    setTimeout(() => { status.textContent = text; }, 30);
  }

  function writeHash() {
    if (!history.replaceState) return;
    const base = location.pathname + location.search;
    const url = base + (isHero(active) ? '' : '#' + chapters[active].id);
    if (url !== base + location.hash) history.replaceState(history.state, '', url);
  }
  function fromHash() {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return false; }
    if (!id) return false;
    const index = chapters.findIndex((c) => c.id === id);
    if (index >= 0) {
      closeGuide({ restore: false, hash: false });
      goTo(index, { hash: false });
      return true;
    }
    const target = doc.getElementById(id);
    if (after && target && after.contains(target)) {
      openGuide({ to: target });
      return true;
    }
    return false;
  }

  /* ── Playback: one animation frame loop while playing or dipping ── */
  function emit(now = performance.now()) {
    let index = active, at = progress, dim = 0;
    if (dip) {
      const t = now - dip.t0;
      if (t >= DIP_MS) dip = null;
      else {
        dim = dipDim(t);
        if (t < DIP_MS / 2) { index = dip.from; at = dip.progress; }
      }
    }
    publish({ index, progress: at, dim, past: guideOpen });
    const value = Math.round(progress * 1000);
    if (scrub.valueAsNumber !== value) scrub.value = String(value);
    const fill = (Math.round(progress * 1000) / 10).toFixed(1) + '%';
    if (fill !== lastFill) {
      lastFill = fill;
      scrub.style.setProperty('--fill', fill);
    }
    const ariaText = Math.round(progress * 100) + '% through ' + titles[active];
    if (ariaText !== lastAriaText) {
      lastAriaText = ariaText;
      scrub.setAttribute('aria-valuetext', ariaText);
    }
  }
  function advance(now) {
    if (!playing && !dip) { lastFrame = 0; return; }
    const dt = lastFrame ? Math.min(0.1, Math.max(0, (now - lastFrame) / 1000)) : 0;
    lastFrame = now;
    if (playing) {
      progress = playStep(progress, dt, chapterSeconds(chapters[active].el));
      if (progress >= 1) { playing = false; syncPlay(); }
    }
    emit(now);
    if (!playing && !dip) lastFrame = 0;
  }
  function tick(now) {
    raf = 0;
    if (driven) return;
    advance(now);
    if (playing || dip) raf = requestAnimationFrame(tick);
  }
  function kick() {
    if (driven) return;
    if (!raf && (playing || dip)) raf = requestAnimationFrame(tick);
  }
  function syncPlay() {
    const done = progress >= 0.99;
    const look = playing ? 'pause' : done ? 'replay' : 'play';
    if (playBtn.dataset.look !== look) {
      playBtn.dataset.look = look;
      playBtn.innerHTML = icon(look);
      playBtn.setAttribute('aria-label', playing ? 'Pause chapter' : 'Play chapter');
    }
    nextBtn.classList.toggle('is-ready', !playing && done && !isHero(active));
  }

  /* ── Keys ── */
  // On the window, in the capture phase, so Escape closes the nearest thing
  // first and chrome.js's projector key sees it was used.
  addEventListener('keydown', (event) => {
    if (event.defaultPrevented) return;
    const action = stageKey(event);
    if (!action) return;
    if (action === 'escape') {
      if (doc.querySelector('dialog[open], .scene-nav.open')) return;
      if (stopsOpen) { setStops(false); stopsBtn.focus(); }
      else if (guideOpen) closeGuide();
      else if (expanded) setExpanded(false);
      else return;
      event.preventDefault();
      return;
    }
    if (guideOpen || stopsOpen || doc.querySelector('dialog[open], .scene-nav.open')) return;
    event.preventDefault();
    if (action === 'next') next();
    else if (action === 'prev') goTo(active - 1);
    else togglePlay();
  }, true);

  /* ── Room for the card between the top chrome and the dock ── */
  function measure() {
    const header = doc.querySelector('.header');
    let top = header && header.firstElementChild ? header.firstElementChild.getBoundingClientRect().bottom : 0;
    const nav = doc.querySelector('.scene-nav');
    if (nav) top = Math.max(top, nav.getBoundingClientRect().bottom);
    const sound = doc.getElementById('sound-toggle');
    if (sound && !sound.hidden) top = Math.max(top, sound.getBoundingClientRect().bottom);
    html.style.setProperty('--stage-top', Math.ceil(top + 14) + 'px');
    html.style.setProperty('--stage-dock', Math.ceil(dock.getBoundingClientRect().height) + 'px');
  }
  const watcher = new ResizeObserver(measure);
  watcher.observe(dock);
  const header = doc.querySelector('.header');
  if (header && header.firstElementChild) watcher.observe(header.firstElementChild);
  // The navigation arrives when the page's script runs, which may be later.
  const watchNav = () => {
    const nav = doc.querySelector('.scene-nav');
    if (!nav) return;
    if (guideOpen) nav.inert = true;
    if (nav.dataset.stageWatched) return;
    nav.dataset.stageWatched = '1';
    watcher.observe(nav);
  };
  new MutationObserver(watchNav).observe(doc.body, { childList: true });
  watchNav();
  addEventListener('resize', measure);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measure);
  phone.addEventListener('change', () => { setExpanded(false); measure(); });
  addEventListener('hashchange', fromHash);

  measure();
  const startAt = Math.max(0, chapters.findIndex((c) => '#' + c.id === location.hash));
  goTo(startAt, { hash: false });
  if (startAt === 0 && location.hash) fromHash();

  // Hand playback stepping over to an external render loop (mission-scene.js)
  // so chapter progress and WebGL frames stay in lockstep on one rAF.
  return function drive() {
    driven = true;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    return advance;
  };
}
