import { questions, topics } from './quiz-bank.js?v=20261212-1';
import { draw } from './quiz-round.js?v=20261212-1';
import { complete } from './quiz-passport.js?v=20261213-1';

const instructions = {
  light: 'Choose a view.',
  seasons: 'Pick a solstice or an equinox.',
  scale: 'Travel to a planet.',
  planets: 'Pick a planet from the list.',
};

export function startChallenge(topic) {
  const pool = questions.filter(q => q.topic === topic && (q.target || topic === 'planets'));
  const items = topic === 'planets'
    ? draw(pool, q => q.answer, 8)
    : draw(pool, q => q.prompt, 5);
  const panel = document.createElement('section');
  panel.className = 'scene-challenge';
  panel.setAttribute('aria-label', topics[topic].name + ' challenge');
  panel.innerHTML = `<p role="status" aria-atomic="true"></p>
    <div><button type="button" hidden>Next question</button><a href="/quizzes">All quizzes</a><a href="${topics[topic].href}">End</a></div>`;
  document.body.append(panel);
  const message = panel.querySelector('p');
  const next = panel.querySelector('button');
  let index = 0;
  function ask() {
    next.hidden = true;
    panel.scrollTop = 0;
    message.textContent = (index + 1) + ' of ' + items.length + ' · ' + items[index].prompt + ' ' + instructions[topic];
  }
  next.onclick = () => {
    if (++index === items.length) {
      const result = complete(topic);
      message.textContent = 'You earned the ' + topics[topic].name + ' stamp!' +
        (result.temporary ? ' This browser cannot save it.' : '');
      next.hidden = true;
      panel.querySelector('a').focus();
    } else {
      ask();
      const rail = document.querySelector('.side-rail');
      (rail.querySelector('.rail-btn.active') || rail.querySelector('.rail-btn')).focus();
    }
  };
  ask();

  return key => {
    if (index === items.length || !next.hidden) return;
    const item = items[index];
    if (key === (item.target ?? item.answer.toLowerCase())) {
      message.textContent = 'Yes! ' + item.why;
      next.textContent = index + 1 === items.length ? 'Finish' : 'Next question';
      next.hidden = false;
      next.focus();
    } else {
      message.textContent = item.prompt + ' Try again. ' + item.hint;
    }
  };
}
