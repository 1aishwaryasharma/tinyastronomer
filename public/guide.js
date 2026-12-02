/* ─────────────────────────────────────────────────────────
   Page guide — the plain-language explainer and teacher notes
   that ship in each page's HTML. It lives in a <dialog> so the
   full-screen scenes keep their layout; the text is in the
   markup either way, so search engines and screen readers get
   it without opening anything.

   Standalone on purpose: the home deck loads no other script
   until a study opens, and the guide must work before that.
   ───────────────────────────────────────────────────────── */

const guide = document.getElementById('page-guide');

const ICON = {
  close: '<path d="M6.5 6.5l11 11"/><path d="M17.5 6.5l-11 11"/>',
  print: '<path d="M7 9V4.5h10V9"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 13.5h10v6H7z"/>',
  teach: '<path d="M2.5 9.5L12 5.5l9.5 4-9.5 4z"/><path d="M6.5 11.5v4c1.6 1.4 3.5 2 5.5 2s3.9-.6 5.5-2v-4"/><path d="M21.5 9.5v5"/>'
};
function icon(name) {
  return '<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
    + ICON[name] + '</svg>';
}

if (guide instanceof HTMLDialogElement) {
  const GUIDE_HASH = '#guide';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let opener = null;

  function open(trigger) {
    if (guide.open) return;
    opener = trigger || document.activeElement;
    guide.showModal();
    guide.scrollTop = 0;
    // Start reading at the top, not on the Print button showModal would pick.
    guide.focus();
  }

  // Replace rather than push: Back should leave the page, not reopen the guide.
  function clearHash() {
    if (window.location.hash === GUIDE_HASH) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  document.querySelectorAll('[data-guide-open]').forEach((trigger) => {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', guide.id);
  });
  // Delegated, so triggers added later (the Teach button in the shared
  // navigation) open the guide the same way as the ones in the markup. The
  // capture phase runs before the navigation stops its own clicks bubbling.
  document.addEventListener('click', (event) => {
    const trigger = event.target instanceof Element && event.target.closest('[data-guide-open]');
    if (!trigger || guide.contains(trigger)) return;
    event.preventDefault();
    open(trigger);
  }, true);

  guide.querySelectorAll('[data-guide-close]').forEach((button) => {
    button.innerHTML = icon('close');
    button.addEventListener('click', () => guide.close());
  });

  guide.querySelectorAll('[data-guide-print]').forEach((button) => {
    button.innerHTML = icon('print') + '<span>Print</span>';
    // Phones show only the icon, so the name cannot live in the text alone.
    if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', 'Print the guide');
    button.addEventListener('click', () => window.print());
  });

  // Teachers come for the notes; one button jumps straight to them.
  const teach = guide.querySelector('.guide-teach');
  const bar = guide.querySelector('.guide-bar');
  if (teach && bar) {
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'guide-jump';
    jump.setAttribute('data-guide-teach', '');
    jump.innerHTML = icon('teach') + '<span>Teacher notes</span>';
    jump.setAttribute('aria-label', 'Teacher notes');
    if (!teach.hasAttribute('tabindex')) teach.setAttribute('tabindex', '-1');
    jump.addEventListener('click', () => {
      teach.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      teach.focus({ preventScroll: true });
    });
    const first = bar.querySelector('button');
    bar.insertBefore(jump, first);
  }

  // A click on the backdrop lands on the dialog element itself. In-page links
  // (Grand Tour's #mars) drive the scene behind the guide, so step aside.
  guide.addEventListener('click', (event) => {
    if (event.target === guide || event.target.closest('a[href^="#"]')) guide.close();
  });

  guide.addEventListener('close', () => {
    clearHash();
    const visible = (el) => Boolean(el && el.isConnected && el.getClientRects().length > 0);
    const navBtn = document.getElementById('scene-nav-btn');
    const target = visible(opener)
      ? opener
      : (opener && opener.closest && opener.closest('.scene-nav') && visible(navBtn) ? navBtn : null);
    if (target && typeof target.focus === 'function') target.focus();
    opener = null;
  });

  // Teachers can share /seasons#guide and land on the notes directly.
  const openFromHash = () => {
    if (window.location.hash === GUIDE_HASH) open(null);
  };
  window.addEventListener('hashchange', openFromHash);
  openFromHash();
}
