const QUIZ_KEY = 'ta-quiz-passport-v1';
// Quiz tabs from before Sky Tonight stamps existed can still write the quiz key.
const SKY_KEY = 'ta-sky-sightings-v1';
let quiz = { stamps: [], daily: null };
let sightings = [];
let temporary = false;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch (error) {
    if (!(error instanceof SyntaxError)) temporary = true;
    return null;
  }
}

function write(key, value) {
  if (temporary) return;
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { temporary = true; }
}

export function passport() {
  if (!temporary) {
    const data = read(QUIZ_KEY), names = read(SKY_KEY);
    if (!temporary) {
      quiz = Array.isArray(data?.stamps) && data.stamps.every(s => typeof s === 'string')
        ? { stamps: data.stamps, daily: data.daily } : { stamps: [], daily: null };
      sightings = Array.isArray(names) ? names.filter(name => typeof name === 'string') : [];
    }
  }
  return { ...quiz, sightings, temporary };
}

export function complete(mode, day) {
  const progress = passport();
  if (mode === 'quick') return progress;
  if (mode === 'daily') quiz.daily = day;
  else quiz.stamps = [...new Set([...quiz.stamps, mode])];
  write(QUIZ_KEY, quiz);
  return passport();
}

export function setSighting(name, observed) {
  const names = new Set(passport().sightings);
  if (observed) names.add(name);
  else names.delete(name);
  sightings = [...names];
  write(SKY_KEY, sightings);
  return passport();
}

export function resetPassport() {
  quiz = { stamps: [], daily: null };
  sightings = [];
  for (const key of [QUIZ_KEY, SKY_KEY]) {
    try { localStorage.removeItem(key); }
    catch { temporary = true; }
  }
  return passport();
}
