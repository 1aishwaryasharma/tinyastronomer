export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function localDay(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

function dailyRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Draw from distinct groups so a mixed round visits five studies, and a
// planet round never gives the same world twice.
export function draw(items, groupBy, count, previous = [], random = Math.random) {
  const pool = shuffle(items, random);
  const recent = new Set(previous.map(item => item.prompt));
  const groups = new Map();
  for (const item of pool) {
    const key = groupBy(item);
    if (!groups.has(key) || recent.has(groups.get(key).prompt)) groups.set(key, item);
  }
  return shuffle(groups.values(), random)
    .sort((a, b) => Number(recent.has(a.prompt)) - Number(recent.has(b.prompt)))
    .slice(0, count);
}

export function round(items, mode, tricky, previous = [], day = localDay()) {
  const daily = mode === 'daily';
  const random = daily ? dailyRandom(day) : Math.random;
  const mixed = daily || mode === 'quick';
  const pool = items.filter(q => (mixed || q.topic === mode) && (daily || tricky || !q.tricky));
  function group(item) {
    if (mixed) return item.topic;
    return mode === 'planets' ? item.answer : item.prompt;
  }
  return draw(pool, group, 5, daily ? [] : previous, random)
    .map(q => ({ ...q, choices: shuffle([q.answer, ...shuffle(q.alternatives, random).slice(0, 2)], random) }));
}
