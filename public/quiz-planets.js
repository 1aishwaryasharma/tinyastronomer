const hints = {
  Mercury: 'Look for the smallest planet, right beside the Sun.',
  Venus: 'Think of the cloudy world between Mercury and Earth.',
  Earth: 'Look for oceans and one familiar moon.',
  Mars: 'Think of rust-colored dust and two tiny moons.',
  Jupiter: 'Look for wide bands of clouds on a huge planet.',
  Saturn: 'Look for the giant just beyond Jupiter.',
  Uranus: 'Look for the seventh planet from the Sun.',
  Neptune: 'Look beyond the seventh planet.',
};

// Each planet has two starter clues followed by three trickier ones.
const clues = {
  Mercury: [
    ['Which planet is closest to the Sun?', 'Mercury has the smallest orbit of the eight planets.'],
    ['Which planet is the smallest?', 'Mercury is only a little wider than our Moon.'],
    ['Where would you have a birthday every 88 Earth days?', 'Mercury races around the Sun in just 88 days.'],
    ['Which planet has no moons and almost no air?', 'Mercury has only a thin scattering of gas. Moonless Venus has thick air.'],
    ['Where would two local years pass between sunrises?', 'Mercury spins so slowly that sunrises come 176 Earth days apart.'],
  ],
  Venus: [
    ['Which planet has the hottest surface?', 'Thick air traps heat on Venus, even though Mercury is closer to the Sun.'],
    ['Which planet sits between Mercury and Earth?', 'Venus is the second planet out from the Sun.'],
    ['Which rocky planet spins backwards?', 'Venus spins in the opposite direction to Earth. The Sun would rise in the west.'],
    ['Which planet is closest to Earth in size?', 'Venus is almost as wide as Earth. That is why people call it our twin.'],
    ['On which planet does one full spin take longer than a whole orbit?', 'Venus spins once in 243 Earth days but circles the Sun in just 225.'],
  ],
  Earth: [
    ['Which planet do we live on?', 'Earth is the only world where we have found life so far.'],
    ['Which planet has oceans of water on most of its surface?', 'Water covers about seven tenths of Earth. That is why it looks so blue from space.'],
    ['Which planet has exactly one permanent natural moon?', 'Earth has the Moon. Our rocky neighbors have either two moons or none.'],
    ['Which planet takes about 365 and a quarter days to orbit the Sun?', 'The extra quarter day in each Earth year helps explain why we have leap years.'],
    ['Which is the largest of the four rocky planets?', 'Earth is a little wider than Venus and much wider than Mars or Mercury.'],
  ],
  Mars: [
    ['Which planet is called the Red Planet?', 'Rust in the dust gives Mars its reddish color.'],
    ['Where did the Perseverance rover land?', 'The rover landed in Jezero Crater on Mars to explore an ancient lake bed.'],
    ['Which planet has two tiny moons named Phobos and Deimos?', 'Both moons circle Mars. Phobos is the closer one.'],
    ['Where would you find the giant volcano Olympus Mons?', 'Olympus Mons on Mars towers far above the surrounding plains.'],
    ['Which planet spins in about 24½ hours but takes 687 Earth days to orbit the Sun?', 'A day on Mars feels familiar, but its year is nearly twice as long as ours.'],
  ],
  Jupiter: [
    ['Which is the biggest planet?', 'Jupiter is so wide that about eleven Earths could fit across it.'],
    ['Which planet has a storm called the Great Red Spot?', 'The Great Red Spot swirls among the striped clouds of Jupiter.'],
    ['Which planet spins fastest?', 'Even though it is huge, Jupiter spins all the way around in about ten hours.'],
    ['Which planet do Europa and Io orbit?', 'Europa and Io are two of the four big moons Galileo saw around Jupiter.'],
    ['On which giant planet would a year last about twelve Earth years?', 'Jupiter makes one lap of the Sun while Earth makes nearly twelve.'],
  ],
  Saturn: [
    ['Which planet has the widest, brightest rings?', 'The broad rings around Saturn are made of countless pieces of ice and rock.'],
    ['Which planet comes just after Jupiter on a trip out from the Sun?', 'Saturn is the sixth planet. Jupiter is the fifth.'],
    ['Which planet has a moon called Titan?', 'Titan is the largest moon of Saturn. It has a thick, hazy atmosphere.'],
    ['Which planet is less dense than water?', 'A ball of water as big as Saturn would weigh more than Saturn itself.'],
    ['Which planet did Cassini orbit for thirteen years?', 'Cassini kept circling Saturn to study its clouds, rings and moons.'],
  ],
  Uranus: [
    ['Which planet spins on its side?', 'The spin axis of Uranus lies almost flat along its orbit.'],
    ['Which planet comes between Saturn and Neptune?', 'Uranus is the seventh planet from the Sun.'],
    ['Where can a single summer last about 21 Earth years?', 'Uranus takes 84 Earth years to orbit the Sun. A season lasts about a quarter of that.'],
    ['Which planet was first discovered with a telescope in 1781?', 'William Herschel spotted Uranus and at first thought he might have found a comet.'],
    ['Which ice giant has moons called Titania and Oberon?', 'Both moons orbit Uranus and share names with characters in a play by Shakespeare.'],
  ],
  Neptune: [
    ['Which of the eight planets is farthest from the Sun?', 'Neptune circles the Sun beyond Uranus.'],
    ['Which planet has the fastest winds?', 'Winds on Neptune can race along at over 2,000 kilometers an hour.'],
    ['Which planet has a large moon named Triton?', 'Triton orbits Neptune in the opposite direction to the planet’s spin.'],
    ['Where would one birthday take about 165 Earth years to arrive?', 'Neptune has the longest year of the eight planets.'],
    ['Which planet did astronomers find by studying a wobble in the orbit of Uranus?', 'They used gravity to predict where to look and found Neptune in 1846.'],
  ],
};

export const planetQuestions = Object.entries(clues).flatMap(([answer, entries]) =>
  entries.map(([prompt, why], i) => ({
    topic: 'planets', prompt, answer, why, hint: hints[answer], tricky: i >= 2,
    alternatives: Object.keys(clues).filter(name => name !== answer),
  }))
);
