import { SPACE } from './chrome.js?v=20261212-4';
import { questions, topics, exploreLink } from './quiz-bank.js?v=20261212-1';
import { localDay, round } from './quiz-round.js?v=20261212-1';
import { passport, complete, resetPassport } from './quiz-passport.js?v=20261213-1';
import { passportArt, stamp } from './passport-art.js?v=20261213-1';

const $ = id => document.getElementById(id);
const lobby = $('lobby'), game = $('game'), prompt = $('prompt'), next = $('next');
const preview = $('passport-preview'), sheet = $('passport-sheet'), explorer = $('explorer-name');
const topicKeys = Object.keys(topics);

function showPassport() {
  const { stamps, daily, temporary, sightings } = passport();
  if (preview.open) drawPassport();
  $('sightings').replaceChildren(...sightings.map(name => {
    const badge = document.createElement('li');
    badge.textContent = name;
    return badge;
  }));
  $('sighting-link').textContent = sightings.length ? 'Find more in Sky Tonight' : 'Spot an object in Sky Tonight to earn a stamp';
  $('daily').textContent = daily === localDay() ? 'Today’s five · Done' : 'Today’s five';
  $('storage').textContent = temporary ? 'Saving is off. Stamps last until you leave this page.' : 'Saved in this browser only.';
  $('count').textContent = topicKeys.filter(t => stamps.includes(t)).length + ' / ' + topicKeys.length;
  for (const key of topicKeys) {
    const earned = stamps.includes(key);
    $(key).innerHTML = stamp(key, earned) + topics[key].name + (earned ? '<span class="sr-only">Stamp earned</span>' : '');
  }
}

let mode, day, items = [], index, opener;
function start(key) {
  day = localDay();
  items = round(questions, key, $('tricky').checked, items, day);
  mode = key;
  index = 0;
  lobby.hidden = true;
  game.hidden = false;
  ask();
}

function showPrompt(text) {
  prompt.textContent = text;
  $('choices').replaceChildren();
  $('feedback').textContent = '';
  $('recap').hidden = true;
  next.hidden = true;
  prompt.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function ask() {
  const item = items[index];
  $('position').textContent = topics[item.topic].name + ' · ' + (index + 1) + ' of ' + items.length;
  $('badge').innerHTML = stamp(item.topic, false);
  showPrompt(item.prompt);
  for (const choice of item.choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = choice;
    button.onclick = () => answer(button, choice, item);
    $('choices').append(button);
  }
}

function answer(button, choice, item) {
  const buttons = [...$('choices').children];
  if (choice !== item.answer) {
    button.disabled = true;
    const retry = buttons.find(b => !b.disabled);
    retry.focus({ preventScroll: true });
    $('feedback').textContent = 'Try again. ' + (buttons.filter(b => b.disabled).length === 1
      ? item.hint : 'Pick ' + item.answer + '.');
    return;
  }
  button.classList.add('correct');
  for (const option of buttons) option.disabled = true;
  $('feedback').textContent = 'Yes! ' + item.why;
  next.textContent = index === items.length - 1 ? 'Finish' : 'Next question';
  next.hidden = false;
  next.focus();
}

function finish() {
  const progress = complete(mode, day);
  const topic = topics[mode];
  $('position').textContent = 'All five found';
  $('badge').innerHTML = topic ? stamp(mode, true) : '';
  showPrompt(topic ? topic.name + ' stamp earned!' : mode === 'daily' ? 'Today’s five complete!' : 'You found them all!');
  $('feedback').textContent = topic
    ? (progress.temporary ? 'Your stamp lasts while this page is open.' : 'Your Space Passport has this stamp.')
    : 'Pick a topic in your Space Passport to earn a stamp.';
  next.textContent = mode === 'daily' ? 'Play a quick quiz' : 'Play again';
  next.hidden = false;
  const recap = $('recap');
  recap.replaceChildren();
  const title = document.createElement('h2');
  title.textContent = 'Explore your answers';
  recap.append(title);
  for (const item of items) {
    const link = document.createElement('a');
    link.href = exploreLink(item);
    link.textContent = item.answer + ' · ' + topics[item.topic].name;
    recap.append(link);
  }
  recap.hidden = false;
}

next.onclick = () => {
  if (index === items.length) start(mode === 'daily' ? 'quick' : mode);
  else if (++index === items.length) finish();
  else ask();
};

function home() {
  showPassport();
  game.hidden = true;
  lobby.hidden = false;
  if (opener && location.search) history.replaceState(null, '', '/quizzes');
  opener?.focus();
}
game.querySelector('.back').onclick = home;
for (const key of topicKeys) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = key;
  $('topics').append(button);
}
for (const key of ['quick', 'daily', ...topicKeys]) {
  $(key).onclick = event => {
    opener = event.currentTarget;
    start(key);
  };
}

function personalize() {
  const name = $('passport-holder');
  name.textContent = explorer.value.trim();
  const size = 42;
  name.setAttribute('font-size', size);
  const width = name.getComputedTextLength();
  if (width > 514) name.setAttribute('font-size', size * 514 / width);
}

function drawPassport() {
  const { stamps, sightings } = passport();
  sheet.innerHTML = passportArt(topics, stamps, new Date(), sightings.length);
  if (preview.open) personalize();
}

$('print').onclick = () => {
  drawPassport();
  preview.showModal();
  document.fonts.ready.then(() => { if (preview.open) personalize(); });
};
explorer.oninput = personalize;
$('print-sheet').onclick = () => window.print();
$('close-preview').onclick = () => preview.close();
preview.onclose = () => {
  explorer.value = '';
  sheet.replaceChildren();
};

const quizTitle = document.title;
window.addEventListener('beforeprint', () => {
  if ($('page-guide').open) return;
  document.title = 'Space Passport · tinyastronomer';
  drawPassport();
});
window.addEventListener('afterprint', () => { document.title = quizTitle; });

$('reset').onclick = () => {
  $('confirm-reset').returnValue = '';
  $('confirm-reset').showModal();
};
$('confirm-reset').onclose = event => {
  if (event.target.returnValue === 'reset') {
    resetPassport();
    showPassport();
  }
};
window.addEventListener('pageshow', showPassport);
window.addEventListener('storage', showPassport);
document.addEventListener('visibilitychange', () => { if (!document.hidden) showPassport(); });
SPACE.buildNav('quizzes');
home();
const topic = new URLSearchParams(location.search).get('topic');
if (topicKeys.includes(topic)) {
  opener = $(topic);
  start(topic);
}
