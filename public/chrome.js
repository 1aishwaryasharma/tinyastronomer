import { reducedMotion } from './motion.js?v=20261211-3';
import { createFrameLoop } from './frame-loop.js?v=20260910-1';
/* ─────────────────────────────────────────────────────────
   Chrome helpers shared by every page — navigation, mobile
   drawers, hints, and tiny DOM utilities. No Three.js here so
   Missions and Sky Tonight stay lightweight.
   ───────────────────────────────────────────────────────── */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MOBILE_HINT_KEY = 'ta-mobile-hint-seen';

function initSceneAccessibility() {
  const status = document.createElement('p');
  status.className = 'sr-only';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  document.body.appendChild(status);

  let announcementTimer = 0;
  function announce(message) {
    window.clearTimeout(announcementTimer);
    // Clearing first makes repeat actions announce reliably.
    status.textContent = '';
    announcementTimer = window.setTimeout(() => { status.textContent = message; }, 30);
  }
  return { announce };
}

function setText(el, text) {
  if (el.__spaceText !== text) {
    el.__spaceText = text;
    el.textContent = text;
  }
}

// Horizontal chip strips hide the selected stop. Bring it back into view
// without yanking the page — only the rail scrolls.
function revealRailButton(btn) {
  if (!btn) return;
  const rail = btn.closest('.side-rail');
  if (!rail) return;
  const railRect = rail.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();
  const pad = 8;
  if (btnRect.left >= railRect.left + pad && btnRect.right <= railRect.right - pad) return;
  btn.scrollIntoView({
    inline: 'center',
    block: 'nearest',
    behavior: reducedMotion.matches ? 'auto' : 'smooth'
  });
}

// A chip strip that hides half its stops looks complete. Expose how much is
// still off-screen on each edge as CSS variables; the stylesheet turns them
// into edge fades wherever a rail scrolls. Both axes are measured because
// the rail is a row on phones and a column on wide screens.
function initRailOverflow() {
  const rails = document.querySelectorAll('.side-rail');
  if (!rails.length) return;
  const FADE = '28px';
  const update = (rail) => {
    const maxX = rail.scrollWidth - rail.clientWidth;
    const maxY = rail.scrollHeight - rail.clientHeight;
    rail.style.setProperty('--rail-fade-start', maxX > 1 && rail.scrollLeft > 1 ? FADE : '0px');
    rail.style.setProperty('--rail-fade-end', maxX > 1 && rail.scrollLeft < maxX - 1 ? FADE : '0px');
    rail.style.setProperty('--rail-fade-top', maxY > 1 && rail.scrollTop > 1 ? FADE : '0px');
    rail.style.setProperty('--rail-fade-bottom', maxY > 1 && rail.scrollTop < maxY - 1 ? FADE : '0px');
  };
  rails.forEach((rail) => {
    rail.addEventListener('focusin', (event) => {
      if (event.target.matches('button, a')) {
        event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
    rail.addEventListener('scroll', () => update(rail), { passive: true });
    // Rails are filled by each study after this runs, and web fonts change
    // the chip widths once they arrive.
    new MutationObserver(() => update(rail)).observe(rail, { childList: true });
    new ResizeObserver(() => update(rail)).observe(rail);
    update(rail);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => rails.forEach(update));
  }
}

// On short phones a three-row dock covers a third of the scene. The display
// toggles fold behind one Display button that opens a popover above the dock.
// The stylesheet decides when that applies; on wide screens the button stays
// hidden and the toggles sit inline exactly as before.
function initDisplayMenus() {
  document.querySelectorAll('.controls .toggle-group[data-display-menu]').forEach((group, index) => {
    if (!group.id) group.id = 'display-menu-' + (index + 1);
    group.classList.add('display-menu');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Display options');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toggle-btn display-menu-btn';
    btn.textContent = 'Display';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', group.id);
    group.before(btn);

    function setOpen(open) {
      group.classList.toggle('is-open', open);
      btn.classList.toggle('active', open);
      btn.setAttribute('aria-expanded', String(open));
    }
    btn.addEventListener('click', () => setOpen(!group.classList.contains('is-open')));
    group.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        btn.focus();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (!group.contains(e.target) && !btn.contains(e.target)) setOpen(false);
    });
  });
}

// Touch screens get touch words. A page can ship its own pair of hints
// (`.hint-pointer` and `.hint-touch` inside `.hint`); otherwise the generic
// rotate-and-pinch line replaces the mouse-and-keyboard one.
function initMobileHints() {
  const hints = document.querySelectorAll('.hint');
  if (!hints.length) return;
  const isTouch = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  if (isTouch) {
    try {
      if (window.localStorage.getItem(MOBILE_HINT_KEY) === '1') {
        hints.forEach((h) => h.classList.add('is-dismissed'));
        return;
      }
    } catch (err) {
      // Storage can be unavailable in private or restricted browsing.
    }
    hints.forEach((h) => {
      const touchHint = h.querySelector('.hint-touch');
      if (touchHint) {
        h.querySelectorAll('.hint-pointer').forEach((pointerHint) => { pointerHint.hidden = true; });
        touchHint.hidden = false;
        return;
      }
      h.innerHTML = '<span class="key">Drag</span> to rotate · <span class="key">Pinch</span> to zoom';
    });
    try {
      window.localStorage.setItem(MOBILE_HINT_KEY, '1');
    } catch (err) {
      // The hint still works for this visit when persistence is unavailable.
    }
  }
  let done = false;
  function dismiss() {
    if (done) return;
    done = true;
    hints.forEach((h) => h.classList.add('is-dismissed'));
    window.removeEventListener('pointerdown', dismiss, true);
    window.removeEventListener('keydown', dismiss, true);
    window.removeEventListener('wheel', dismiss, true);
  }
  window.addEventListener('pointerdown', dismiss, true);
  window.addEventListener('keydown', dismiss, true);
  window.addEventListener('wheel', dismiss, true);
  window.setTimeout(dismiss, 8000);
}

// Ordered as one journey: start at home, learn what Earth and Moon do,
// meet the neighbourhood, feel the distances, see who we sent — and end
// by going outside to look up.
const SCENES = [
  { href: '/#light-study', key: 'light', label: 'Earth & Moon' },
  { href: '/seasons', key: 'seasons', label: 'Seasons' },
  { href: '/solar-system', key: 'tour', label: 'Planets' },
  { href: '/scale-walk', key: 'scale', label: 'Scale' },
  { href: '/missions', key: 'missions', label: 'Missions' },
  { href: '/sky-tonight', key: 'sky', label: 'Sky Tonight' }
];

// Thin-line icons for the navigation and classroom chrome. Each is drawn on a
// 24px grid and inherits the text colour of its button.
const ICON_PATHS = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
  teach: '<path d="M3 5.6c2.6-1 5.6-.8 9 1.2 3.4-2 6.4-2.2 9-1.2v13c-2.6-1-5.6-.8-9 1.2-3.4-2-6.4-2.2-9-1.2z"/><path d="M12 6.8v13.2"/>',
  projector: '<path d="M3 4.5h18"/><path d="M4.5 4.5v10h15v-10"/><path d="M12 14.5v3.5"/><path d="M8.5 20.5l3.5-2.5 3.5 2.5"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4h4"/>',
  chevLeft: '<path d="M14.5 6.5 9 12l5.5 5.5"/>',
  chevRight: '<path d="M9.5 6.5 15 12l-5.5 5.5"/>'
};
function icon(name) {
  return '<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
    + ICON_PATHS[name] + '</svg>';
}

// From this width the six stops sit inline in the floating bar; below it they
// fold behind Explore. Short landscape phones always fold.
const NAV_INLINE_QUERY = '(min-width: 1440px) and (min-height: 521px)';
// Phones keep only Explore in the bar so the page title stays on one line;
// Teach moves to the foot of the Explore menu.
const NAV_PHONE_QUERY = '(max-width: 599px)';
const PROJECTOR_CLASS = 'is-projector-mode';

// A tiny logbook: which stops the visitor has already explored. localStorage
// can throw (private browsing, blocked storage) — the journey still works,
// it just forgets.
const JOURNEY_KEY = 'ta-journey';
function readVisited() {
  try {
    const list = JSON.parse(window.localStorage.getItem(JOURNEY_KEY));
    return Array.isArray(list) ? list : [];
  } catch (err) {
    return [];
  }
}
function markVisited(key) {
  try {
    const list = readVisited();
    if (!list.includes(key)) {
      list.push(key);
      window.localStorage.setItem(JOURNEY_KEY, JSON.stringify(list));
    }
    return list;
  } catch (err) {
    return [key];
  }
}

// One set of links serves both layouts. Wide screens show the stops inline and
// Journey opens a small card with progress and the next stop; narrower screens
// fold everything behind Explore. `hidden` always matches what is on screen,
// so keyboards and screen readers meet exactly the links a sighted user sees.
function buildNav(currentKey) {
  if (document.querySelector('.scene-nav')) return;
  const nav = document.createElement('nav');
  nav.className = 'scene-nav';
  nav.setAttribute('aria-label', 'Explore scenes');
  const btn = document.createElement('button');
  btn.className = 'scene-nav-btn';
  btn.id = 'scene-nav-btn';
  btn.type = 'button';
  btn.innerHTML = icon('compass') + '<span class="scene-nav-label">Explore</span>';
  btn.setAttribute('aria-expanded', 'false');
  const btnLabel = btn.querySelector('.scene-nav-label');
  const menu = document.createElement('div');
  menu.className = 'scene-menu';
  menu.id = 'scene-menu';
  menu.hidden = true;

  const visited = currentKey === 'quizzes' ? readVisited() : markVisited(currentKey);
  const seen = SCENES.filter((s) => visited.includes(s.key)).length;

  const links = [...SCENES, { href: '/quizzes', label: 'Quizzes', key: 'quizzes' }];
  links.forEach((s, i) => {
    const a = document.createElement('a');
    a.href = s.href;
    a.id = 'scene-link-' + s.key;
    if (s.key === currentKey) {
      a.className = 'current';
      a.setAttribute('aria-current', 'page');
    }
    a.innerHTML = '<span class="scene-link-label">' + s.label + '</span>';
    if (i < SCENES.length) {
      a.innerHTML += '<span class="step" aria-hidden="true">' + String(i + 1).padStart(2, '0') + '</span>';
    }
    menu.appendChild(a);
  });

  // Progress and the next stop travel together: a card under Journey on wide
  // screens, the top and foot of the Explore menu everywhere else.
  const currentIndex = SCENES.findIndex((s) => s.key === currentKey);
  const journey = document.createElement('div');
  journey.className = 'scene-journey';
  journey.id = 'scene-journey';
  journey.setAttribute('aria-label', 'Your journey');
  const head = document.createElement('div');
  head.className = 'scene-menu-head';
  head.textContent = currentIndex >= 0
    ? 'Stop ' + (currentIndex + 1) + ' of ' + SCENES.length + ' · ' + seen + ' explored'
    : 'Your journey · ' + seen + ' of ' + SCENES.length + ' explored';
  const meter = document.createElement('div');
  meter.className = 'scene-journey-meter';
  meter.setAttribute('aria-hidden', 'true');
  SCENES.forEach((s) => {
    const tick = document.createElement('span');
    if (visited.includes(s.key)) tick.className = 'is-seen';
    meter.appendChild(tick);
  });

  // The journey always knows where to go next; the final stop loops home.
  const next = SCENES[currentIndex + 1];
  const nextLink = document.createElement('a');
  nextLink.className = 'scene-next';
  nextLink.id = 'scene-next';
  nextLink.href = (next || SCENES[0]).href;
  nextLink.innerHTML = next
    ? '<span>Next stop · ' + next.label + '</span>' + icon('arrow')
    : '<span>Journey complete · start again</span>' + icon('restart');
  journey.append(head, meter, nextLink);

  nav.appendChild(btn);
  nav.appendChild(menu);
  let classroom = null;
  const inline = window.matchMedia(NAV_INLINE_QUERY);
  const phone = window.matchMedia(NAV_PHONE_QUERY);
  function setOpen(open) {
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    // Inline, the stops never hide; Journey opens only its card.
    menu.hidden = inline.matches ? false : !open;
    journey.hidden = inline.matches ? !open : false;
  }
  classroom = buildClassroomTools({
    closeMenu: () => setOpen(false),
    navBtn: btn,
    isInMenu: () => Boolean(classroom && menu.contains(classroom))
  });
  if (classroom) nav.appendChild(classroom);

  // Exit projector must stay in the bar, whatever the width.
  function placeClassroom() {
    if (!classroom) return;
    const inMenu = phone.matches && !document.documentElement.classList.contains(PROJECTOR_CLASS);
    const home = inMenu ? menu : nav;
    if (classroom.parentNode !== home || home.lastElementChild !== classroom) home.appendChild(classroom);
  }
  function syncLayout() {
    const wide = inline.matches;
    nav.classList.toggle('is-inline', wide);
    btnLabel.textContent = wide ? 'Journey' : 'Explore';
    btn.setAttribute('aria-controls', wide ? journey.id : menu.id);
    // The card comes first in focus order when it opens under Journey, and
    // closes the folded menu after the six stops.
    if (wide) menu.prepend(journey); else menu.append(journey);
    placeClassroom();
    if ((wide ? journey : menu).contains(document.activeElement)) btn.focus();
    setOpen(false);
  }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!nav.classList.contains('open'));
  });
  nav.addEventListener('click', (e) => e.stopPropagation());
  nav.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      e.preventDefault();
      setOpen(false);
      btn.focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!nav.contains(e.target)) setOpen(false);
  });
  inline.addEventListener('change', syncLayout);
  phone.addEventListener('change', syncLayout);
  syncLayout();
  if (classroom) classroom.addEventListener('space:projector-change', placeClassroom);
  document.body.appendChild(nav);
}

/* ──── Classroom tools ────
   Teach opens the page's guide (the <dialog> or the inline section) from the
   same place on every page. Projector clears prose and telemetry so the scene
   fills a classroom screen, and enlarges what the back row needs to read. */
function buildClassroomTools(navApi = {}) {
  const dialog = document.getElementById('page-guide');
  const inlineGuide = dialog ? null : document.getElementById('guide');
  const canProject = Boolean(document.querySelector('#canvas-container, canvas#sky, .story'));
  if (!dialog && !inlineGuide && !canProject) return null;

  const bar = document.createElement('div');
  bar.className = 'classroom-bar';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Classroom tools');

  if (dialog || inlineGuide) {
    const teach = document.createElement('button');
    teach.type = 'button';
    teach.className = 'classroom-btn';
    teach.id = 'scene-teach-btn';
    teach.innerHTML = icon('teach') + '<span class="classroom-label">Teach</span>';
    teach.setAttribute('aria-label', 'Teach: open the guide for parents and teachers');
    if (dialog) {
      // guide.js listens for any [data-guide-open] click, so this button uses
      // the same open, focus and close flow as the page's own guide links.
      teach.setAttribute('data-guide-open', '');
      teach.setAttribute('aria-haspopup', 'dialog');
      teach.setAttribute('aria-controls', dialog.id);
      teach.addEventListener('click', () => {
        if (navApi.closeMenu) navApi.closeMenu();
      });
    } else {
      teach.setAttribute('aria-controls', inlineGuide.id);
      teach.addEventListener('click', () => {
        const opener = navApi.isInMenu && navApi.isInMenu() && navApi.navBtn ? navApi.navBtn : teach;
        if (navApi.closeMenu) navApi.closeMenu();
        // A page that keeps its guide out of sight (a mission's guided stage)
        // brings it up first, so there is somewhere to scroll to.
        inlineGuide.dispatchEvent(new CustomEvent('space:guide-reveal', { bubbles: true, detail: { opener } }));
        if (!inlineGuide.hasAttribute('tabindex')) inlineGuide.setAttribute('tabindex', '-1');
        inlineGuide.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        inlineGuide.focus({ preventScroll: true });
      });
    }
    bar.appendChild(teach);
  }

  if (canProject) bar.appendChild(buildProjectorToggle());
  return bar;
}

let syncSceneMetrics = () => {};

function buildProjectorToggle() {
  const root = document.documentElement;
  const { announce } = initSceneAccessibility();
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'classroom-btn classroom-projector';
  toggle.id = 'scene-projector-btn';
  toggle.innerHTML = icon('projector') + '<span class="classroom-label">Projector</span>';
  const label = toggle.querySelector('.classroom-label');

  function set(on) {
    if (on === root.classList.contains(PROJECTOR_CLASS)) return;
    root.classList.toggle(PROJECTOR_CLASS, on);
    toggle.setAttribute('aria-pressed', String(on));
    toggle.setAttribute('aria-label', on ? 'Exit projector mode' : 'Projector mode: show the scene only, with larger labels');
    label.textContent = on ? 'Exit projector' : 'Projector';
    // Prose panels leave or return, so the free band for the scene changes.
    syncSceneMetrics();
    toggle.dispatchEvent(new CustomEvent('space:projector-change', { bubbles: true }));
    announce(on
      ? 'Projector mode on. Text panels are hidden and labels are larger. Press Escape to exit.'
      : 'Projector mode off.');
  }
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-label', 'Projector mode: show the scene only, with larger labels');
  toggle.addEventListener('click', () => set(!root.classList.contains(PROJECTOR_CLASS)));

  // Escape leaves projector mode unless something nearer the focus (a dialog,
  // an open menu, a form field) has already used it.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !root.classList.contains(PROJECTOR_CLASS)) return;
    if (document.querySelector('dialog[open], .display-menu.is-open, .scene-nav.open')) return;
    if (e.target instanceof Element && e.target.closest('input, select, textarea, [contenteditable]')) return;
    set(false);
    if (toggle.isConnected) toggle.focus();
  });
  return toggle;
}

function initMobileInfoPanels() {
  document.querySelectorAll('.info-panel').forEach((panel, index) => {
    if (panel.classList.contains('mobile-info-panel')) return;

    panel.classList.add('mobile-info-panel');
    panel.classList.remove('is-expanded');

    if (!panel.id) panel.id = 'info-panel-' + (index + 1);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'mobile-info-toggle';
    toggle.textContent = 'Read';
    toggle.setAttribute('aria-controls', panel.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Read the full explanation');

    toggle.addEventListener('click', () => {
      const expanded = panel.classList.toggle('is-expanded');
      if (!expanded) {
        panel.scrollTop = 0;
      }
      toggle.textContent = expanded ? 'Close' : 'Read';
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute(
        'aria-label',
        expanded ? 'Close the full explanation' : 'Read the full explanation'
      );
    });

    const peek = document.createElement('p');
    peek.className = 'mobile-peek-line';
    peek.id = panel.id + '-peek';

    // First child so position:sticky can pin Close to the top of the
    // same overflow box the finger actually scrolls.
    panel.insertBefore(toggle, panel.firstChild);
    const label = panel.querySelector('.info-label');
    if (label) label.after(peek); else panel.insertBefore(peek, toggle.nextSibling);
  });
}


function initDesktopInfoPanels() {
  const phoneLayout = window.matchMedia(PHONE_LAYOUT_QUERY);
  const isDesktop = () => !phoneLayout.matches;
  document.querySelectorAll('.info-panel').forEach((panel, index) => {
    if (panel.classList.contains('desktop-info-panel')) return;
    panel.classList.add('desktop-info-panel');
    if (!panel.id) panel.id = 'info-panel-' + (index + 1);
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'desktop-info-toggle';
    toggle.setAttribute('aria-controls', panel.id);
    const arrow = document.createElement('span');
    arrow.className = 'desktop-info-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    toggle.append(arrow, label);
    panel.after(toggle);
    let collapsed = false;
    function positionToggle() {
      if (!isDesktop()) return;
      const style = getComputedStyle(panel);
      for (const element of [panel, toggle]) {
        element.style.setProperty('--info-left', style.left);
      }
      toggle.style.setProperty('--info-top', style.top);
      toggle.style.setProperty('--info-width', style.width);
    }
    function sync() {
      const hidden = isDesktop() && collapsed;
      if (hidden && panel.contains(document.activeElement)) toggle.focus();
      panel.classList.toggle('is-collapsed', hidden);
      panel.inert = hidden;
      if (hidden) panel.setAttribute('aria-hidden', 'true');
      else panel.removeAttribute('aria-hidden');
      toggle.setAttribute('aria-expanded', String(!hidden));
      toggle.setAttribute('aria-label', hidden ? 'Show information panel' : 'Hide information panel');
      arrow.innerHTML = icon(hidden ? 'chevRight' : 'chevLeft');
      label.textContent = hidden ? 'Show info' : 'Hide info';
      positionToggle();
      // The panel's column opens to the scene, so the free band moves.
      syncSceneMetrics();
    }
    toggle.addEventListener('click', () => { collapsed = !collapsed; sync(); });
    phoneLayout.addEventListener('change', sync);
    window.addEventListener('resize', positionToggle);
    new ResizeObserver(positionToggle).observe(panel);
    sync();
  });
}

// The chrome (header, rail, drawer peek, dock) covers a quarter of a phone
// viewport. Publish the band it leaves free so a canvas can lay out inside it
// instead of guessing a fraction of the whole screen. On desktop `left` and
// `right` are the columns the info panel and the side rail cover.
const sceneInsets = { top: 0, bottom: 0, left: 0, right: 0 };
const PHONE_LAYOUT_QUERY = '(max-width: 820px), (max-height: 520px) and (orientation: landscape)';
const shown = (el) => Boolean(el) && el.getClientRects().length > 0 && el.offsetWidth > 0;

// The columns the desktop panel and rail cover. offsetLeft ignores the
// collapse transform, so a sliding panel never makes the scene chase it.
function sideInsets(panel, rail) {
  const root = document.documentElement;
  if (window.matchMedia(PHONE_LAYOUT_QUERY).matches) return { left: 0, right: 0 };
  const panelOpen = shown(panel)
    && !panel.classList.contains('is-collapsed')
    && !root.classList.contains(PROJECTOR_CLASS);
  return {
    left: panelOpen ? Math.round(panel.offsetLeft + panel.offsetWidth) : 0,
    right: shown(rail) ? Math.max(0, Math.round(window.innerWidth - rail.offsetLeft)) : 0,
  };
}

// Centres a 3D subject in the open sky between the desktop panel and rail.
// setViewOffset slides the image without changing the camera, so orbit
// controls, picking and label projection all stay true. Call once a frame,
// before projecting labels; `active: false` re-centres on the whole canvas.
function createViewFraming(camera) {
  let shift = 0, applied = null;
  return function frame(dt, active = true) {
    const width = window.innerWidth, height = window.innerHeight;
    const target = active ? (sceneInsets.left - sceneInsets.right) / 2 : 0;
    const jump = !active || reducedMotion.matches || applied === null;
    shift += (target - shift) * (jump ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 7));
    if (Math.abs(target - shift) < 0.5) shift = target;
    const y = active ? sceneInsets.promptShift || 0 : 0;
    const key = shift === 0 && !y ? 'none' : `${width}x${height}:${shift.toFixed(2)}:${y}`;
    if (key === applied) return;
    applied = key;
    if (shift === 0 && !y) camera.clearViewOffset();
    else camera.setViewOffset(width, height, -shift, -y, width, height);
  };
}

function initSceneMetrics() {
  const root = document.documentElement;
  const dock = document.querySelector('.controls, .date-controls, .walk-controls');
  const panel = document.querySelector('.info-panel');
  const header = document.querySelector('.header');

  function sync() {
    // The drawer is anchored to --dock-height, so publish that first and let
    // it settle before reading back where the drawer actually landed.
    if (dock) root.style.setProperty('--dock-height', Math.ceil(dock.getBoundingClientRect().height) + 'px');

    const rail = document.querySelector('.side-rail');
    sceneInsets.top = Math.round(Math.max(
      header ? header.getBoundingClientRect().bottom : 0,
      rail ? rail.getBoundingClientRect().bottom : 0
    ));

    Object.assign(sceneInsets, sideInsets(panel, rail));

    let bottom = window.innerHeight;
    sceneInsets.promptShift = 0;
    // Projector mode hides the drawer, so its peek no longer covers the scene.
    if (panel && panel.classList.contains('mobile-info-panel') && !root.classList.contains(PROJECTOR_CLASS)) {
      // Derive the peek from the resolved offset, not the live rect: the rect
      // slides during the open and close transition and the scene must not
      // reflow with it.
      const style = getComputedStyle(panel);
      const offset = parseFloat(style.bottom) || 0;
      const peekEl = panel.querySelector(':scope > .mobile-peek-line');
      const extraPeek = peekEl && peekEl.textContent.trim() ? 18 : 0;
      const fullPeek = style.getPropertyValue('--full-peek') === '1';
      const peekHeight = fullPeek ? panel.offsetHeight : 64 + extraPeek;
      bottom = Math.min(bottom, Math.round(window.innerHeight - offset - peekHeight));
      if (fullPeek) sceneInsets.promptShift = Math.round((sceneInsets.top + bottom - window.innerHeight) / 2);
    }
    if (dock) bottom = Math.min(bottom, Math.round(dock.getBoundingClientRect().top));
    sceneInsets.bottom = bottom;

    root.style.setProperty('--scene-top', sceneInsets.top + 'px');
    root.style.setProperty('--scene-bottom', sceneInsets.bottom + 'px');
    window.dispatchEvent(new CustomEvent('space:scene-metrics', { detail: { ...sceneInsets } }));
  }

  syncSceneMetrics = sync;
  sync();
  addEventListener('resize', sync);
  addEventListener('orientationchange', sync);
  // Docks wrap to a second row as content changes; the reserved space follows.
  if (dock) new ResizeObserver(sync).observe(dock);
  // Rails are empty until the scene fills them, then grow to a chip row.
  const rail = document.querySelector('.side-rail');
  if (rail) new ResizeObserver(sync).observe(rail);
  // A panel that appears (Light Study leaving the home deck) opens a column.
  if (panel) new ResizeObserver(sync).observe(panel);
}

function initChrome() {
  initMobileInfoPanels();
  initDesktopInfoPanels();
  initMobileHints();
  initDisplayMenus();
  initRailOverflow();
  initSceneMetrics();
}

if (document.readyState === 'loading') {
  // Initialize the page controls as soon as HTML is parsed, independently of
  // large deferred 3D modules. DOMContentLoaded waits for those modules.
  document.addEventListener('readystatechange', function onParsed() {
    if (document.readyState === 'loading') return;
    document.removeEventListener('readystatechange', onParsed);
    initChrome();
  });
} else {
  initChrome();
}

const SPACE = {
  createFrameLoop,
  createViewFraming,
  buildNav,
  clamp,
  initDisplayMenus,
  initMobileHints,
  initMobileInfoPanels,
  initRailOverflow,
  get prefersReducedMotion() { return reducedMotion.matches; },
  initSceneAccessibility,
  revealRailButton,
  sceneInsets,
  setText
};

window.SPACE = SPACE;

export {
  SPACE,
  createFrameLoop,
  createViewFraming,
  buildNav,
  clamp,
  initDisplayMenus,
  initMobileHints,
  initMobileInfoPanels,
  initRailOverflow,
  initSceneAccessibility,
  reducedMotion,
  revealRailButton,
  sceneInsets,
  setText
};
