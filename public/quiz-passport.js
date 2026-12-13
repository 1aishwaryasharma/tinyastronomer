const KEY = 'ta-quiz-passport-v1';
let memory = { stamps: [], daily: null };
let temporary = false;

export function passport() {
  if (!temporary) {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      if (Array.isArray(data?.stamps) && data.stamps.every(s => typeof s === 'string')) {
        memory = { stamps: data.stamps, daily: data.daily };
      } else {
        memory = { stamps: [], daily: null };
      }
    } catch (err) {
      if (err instanceof SyntaxError) memory = { stamps: [], daily: null };
      else temporary = true;
    }
  }
  return { ...memory, temporary };
}

function save(data) {
  memory = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    temporary = false;
  } catch {
    temporary = true;
  }
  return passport();
}

export function complete(mode, day) {
  const progress = passport();
  if (mode === 'quick') return progress;
  const { stamps, daily } = progress;
  if (mode === 'daily') return save({ stamps, daily: day });
  return save({ stamps: [...new Set([...stamps, mode])], daily });
}

export function resetPassport() {
  return save({ stamps: [], daily: null });
}
