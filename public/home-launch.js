import { reducedMotion } from './motion.js?v=20261211-3';

const deck = document.querySelector('#launch-deck');
const launchStudies = document.querySelectorAll('[data-launch-study]');
const canvasContainer = document.querySelector('#canvas-container');
const earthViewport = document.querySelector('#home-earth-viewport');
earthViewport.append(canvasContainer);
let moonPose;
const directStudy = window.location.hash === '#light-study';
const sky = new AbortController();
function stopSky() {
  moonPose = null;
  sky.abort();
  earthViewport.querySelector('.home-sky')?.remove();
}
reducedMotion.addEventListener('change', stopSky, { once: true });
const isSceneNode = (node) => (
  node.nodeType === Node.ELEMENT_NODE
  && node !== deck
  && node !== canvasContainer
  // The guide opens from the deck, so it must stay usable while the deck is up.
  && node.tagName !== 'DIALOG'
  && node.tagName !== 'SCRIPT'
  && node.tagName !== 'NOSCRIPT'
);

function setSceneAvailable(available) {
  Array.from(document.body.children).filter(isSceneNode).forEach((node) => {
    node.inert = !available;
    if (!available) node.setAttribute('aria-hidden', 'true');
    else node.removeAttribute('aria-hidden');
  });
}

function showLightStudy() {
  const wasOpen = document.body.classList.contains('is-study-open');
  sky.abort();
  document.body.classList.add('is-study-open');
  document.body.append(canvasContainer);
  deck.hidden = true;
  if (!wasOpen) {
    if (!moonPose) earthViewport.querySelector('.home-sky')?.remove();
    if (directStudy || reducedMotion.matches || window.taVisualBaselines || !earthViewport.querySelector('img').naturalWidth) {
      earthViewport.classList.add('static-preview');
    }
    earthViewport.setAttribute('aria-hidden', 'true');
    document.getElementById('loader').prepend(earthViewport);
  }
  setSceneAvailable(true);
  if (window.location.hash !== '#light-study') {
    window.history.replaceState(null, '', '#light-study');
  }
  requestAnimationFrame(() => canvasContainer.querySelector('canvas')?.focus());
  if (!wasOpen) window.dispatchEvent(new CustomEvent('light-study-open', { detail: { moonPose } }));
}

function openLightStudy(event) {
  event.preventDefault();
  if (event.currentTarget.id === 'launch-start') document.body.classList.add('from-start');
  showLightStudy();
}

setSceneAvailable(false);
launchStudies.forEach((launchStudy) => launchStudy.addEventListener('click', openLightStudy));
window.addEventListener('hashchange', () => {
  if (window.location.hash === '#light-study') showLightStudy();
});

const sceneObserver = new MutationObserver((entries) => {
  if (deck.hidden) return;
  entries.flatMap((entry) => Array.from(entry.addedNodes)).filter(isSceneNode).forEach((node) => {
    node.inert = true;
    node.setAttribute('aria-hidden', 'true');
  });
});
sceneObserver.observe(document.body, { childList: true });

if (directStudy) {
  showLightStudy();
} else if (!reducedMotion.matches && !navigator.connection?.saveData && !window.taVisualBaselines) {
  // Keep the captured Earth as the first paint and the fallback if maps fail.
  earthViewport.querySelector('img').decode()
    .then(() => import('./home-sky.js?v=20261225-1'))
    .then(({ animateHome }) => !sky.signal.aborted && animateHome(earthViewport, sky.signal, pose => { moonPose = pose; }))
    .catch(stopSky);
}
