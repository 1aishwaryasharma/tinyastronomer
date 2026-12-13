import { planetQuestions } from './quiz-planets.js?v=20261212-1';

export const topics = {
  light: { name: 'Earth & Moon', href: '/#light-study' },
  seasons: { name: 'Seasons', href: '/seasons' },
  planets: { name: 'Planets', href: '/solar-system' },
  scale: { name: 'Scale Walk', href: '/scale-walk' },
  missions: { name: 'Missions', href: '/missions' },
  sky: { name: 'Sky Tonight', href: '/sky-tonight' },
};

// The first answer is correct before shuffling. Targets match a control in
// the study, or the mission story that explains the answer.
function topicQuestions(topic, starter, explorer) {
  return [...starter, ...explorer].map(([prompt, [answer, ...alternatives], why, hint, target], i) =>
    ({ topic, prompt, answer, alternatives, why, hint, target, tricky: i >= starter.length }));
}

export const questions = [
  ...planetQuestions,
  ...topicQuestions('light', [
    ['What cycle do we see as Earth spins?', ['Day and night', 'Ocean tides', 'Lunar phases'], 'As Earth spins, your town turns away from the Sun into night.', 'Think about sunrise and bedtime.', 'daynight'],
    ['What makes the Moon look like a crescent one night and a circle on another?', ['Lunar phases', 'Ocean tides', 'Polar lights'], 'We see different amounts of the Moon’s sunny half as it circles Earth.', 'The Moon is always round. Its bright part looks different to us.', 'phases'],
    ['What makes the sea creep up the beach and then slip back?', ['Ocean tides', 'Lunar phases', 'Polar lights'], 'The pull of the Moon and the Sun helps make tides on Earth.', 'Think of the water level at the seaside.', 'tides'],
    ['Which lights can dance across the sky near Earth’s poles?', ['Polar lights', 'Solar eclipses', 'Moon phases'], 'Particles from space can make gases high in our air glow. This glow is an aurora.', 'Look near the north or south pole.', 'aurora'],
    ['Where does moonlight come from?', ['The Sun', 'Lamps on the Moon', 'Earth’s core'], 'The rocky Moon reflects sunlight toward us.', 'Think of the star that lights our daytime sky.'],
    ['Which body travels around Earth each month?', ['The Moon', 'The Sun', 'Mars'], 'The Moon is our natural satellite. It follows a curved path around Earth.', 'It is our closest neighbor in space.'],
  ], [
    ['When does the Moon cast its shadow on Earth?', ['Solar eclipse', 'Lunar eclipse', 'Full moon'], 'For a solar eclipse the Moon passes between Earth and the Sun.', 'Which eclipse hides the Sun from part of Earth?', 'solar'],
    ['When can a full moon pass into Earth’s shadow?', ['Lunar eclipse', 'Solar eclipse', 'New moon'], 'During a lunar eclipse Earth is between the Sun and the Moon.', 'Think about which body gets darker in our sky.', 'lunar'],
    ['About how long is it from one full moon to the next?', ['29½ days', '7 days', '365 days'], 'The Moon takes almost a month to repeat its cycle of phases.', 'Think about the word “month.”'],
    ['How much of the Moon’s face looks bright at first quarter?', ['Half', 'A quarter', 'All of it'], 'Quarter means a quarter of the way through the phase cycle. The disk looks half lit.', 'Picture a straight line down the middle of a circle.'],
    ['Why is there no solar eclipse at most new moons?', ['The Moon’s orbit tilts', 'The Sun moves away', 'Earth stops spinning'], 'Most months the Moon passes just above or below the Sun in our sky.', 'Most months the Moon misses the line between Earth and the Sun.'],
    ['Which side of a new moon faces Earth?', ['The night side', 'The sunlit side', 'Only the north pole'], 'At new moon the sunlit side faces away from us.', 'Imagine the Sun shining on the far side.'],
  ]),
  ...topicQuestions('seasons', [
    ['What gives Earth its seasons?', ['Its tilt', 'Its oceans', 'Its moon'], 'As Earth circles the Sun, its tilt changes how directly sunlight hits each half.', 'Look at the slanted line through the poles.'],
    ['When the northern half has summer, what does the southern half have?', ['Winter', 'Summer', 'Spring'], 'When the north leans toward the Sun, the south leans away.', 'The two halves have opposite seasons.'],
    ['Which season brings the longest days to Canada?', ['Summer', 'Winter', 'Autumn'], 'In northern summer, Canada spends more of each spin in sunlight.', 'Look for the season when the Sun sets late.'],
    ['Which solstice brings summer to Australia?', ['December solstice', 'June solstice', 'March equinox'], 'In December the southern half of Earth leans toward the Sun.', 'Australia is south of the equator. Think of the end of the year.', '270'],
    ['When does the north lean farthest toward the Sun?', ['June solstice', 'December solstice', 'March equinox'], 'June brings the longest day of the year to most places north of the equator.', 'Think of the middle of the year.', '90'],
    ['What does Earth do once a year?', ['Circles the Sun', 'Spins once', 'Changes its tilt to zero'], 'One year is one trip around the Sun. One spin takes about a day.', 'A year is one complete trip.'],
  ], [
    ['Which marker starts astronomical spring in the northern half?', ['March equinox', 'June solstice', 'September equinox'], 'Around March the Sun crosses the equator heading north in our sky.', 'Spring starts at the first equinox of the year in the north.', '0'],
    ['Which marker starts astronomical spring in the southern half?', ['September equinox', 'March equinox', 'December solstice'], 'Around September the Sun crosses the equator heading south.', 'Look for an equinox late in the year.', '180'],
    ['When is the noon Sun highest in the sky in London?', ['June solstice', 'December solstice', 'September equinox'], 'London is north of the tropics. Its noon shadows are shortest around the June solstice.', 'Think about the longest days in northern summer.', '90'],
    ['When is the noon Sun lowest in the sky in New York?', ['December solstice', 'June solstice', 'March equinox'], 'New York leans away from the Sun in December, stretching its noon shadows.', 'Think about the shortest days in northern winter.', '270'],
    ['What is special about an equinox?', ['Day and night are nearly equal', 'There is no night', 'The Moon vanishes'], 'Both halves of Earth get roughly equal time in sunlight.', 'The word equinox means “equal night.”'],
    ['Why does low winter sunlight warm the ground less?', ['It spreads over more ground', 'The Sun shrinks', 'Snow turns off sunlight'], 'Tilt a flashlight. The same light spreads over a bigger patch, so each bit gets less.', 'Imagine shining a flashlight sideways across the floor.'],
  ]),
  ...topicQuestions('scale', [
    ['What stands for the Sun on our Scale Walk?', ['A basketball', 'A pea', 'A grain of salt'], 'Our model shrinks the Sun to a ball 24 centimeters wide.', 'You can bounce this ball on a court.'],
    ['On the walk out from the Sun, which planet comes first?', ['Mercury', 'Earth', 'Jupiter'], 'Mercury is about ten meters from our basketball Sun.', 'Look for the smallest planet.', 'mercury'],
    ['Which planet is the last stop on our eight-planet walk?', ['Neptune', 'Saturn', 'Mars'], 'Neptune is nearly 800 meters from the basketball Sun.', 'Look beyond Uranus.', 'neptune'],
    ['Which planet shrinks to a walnut on our walk?', ['Jupiter', 'Earth', 'Mercury'], 'Even the largest planet is only about 24 millimeters wide at this scale.', 'The biggest planet needs the biggest nut.', 'jupiter'],
    ['What fills most of the gap between planets?', ['Nearly empty space', 'Rock', 'Air like ours'], 'Step away from the tiny model planets and notice how far you walk to reach another one.', 'A spacecraft can travel a long way without bumping into anything.'],
    ['Which planet is one stop farther out than Earth?', ['Mars', 'Venus', 'Saturn'], 'Earth is the third planet and Mars is the fourth.', 'Think of a red, dusty neighbor.', 'mars'],
  ], [
    ['Which planet is a peppercorn about 26 meters from the basketball Sun?', ['Earth', 'Venus', 'Neptune'], 'Earth is just over two millimeters wide on this walk.', 'This is the planet where we live.', 'earth'],
    ['Which planet is about 19 meters from our basketball Sun?', ['Venus', 'Mars', 'Jupiter'], 'Venus is about three quarters as far from the Sun as Earth is.', 'Choose the second planet from the Sun.', 'venus'],
    ['Which planet is about halfway to the one-kilometer mark on our walk?', ['Uranus', 'Earth', 'Jupiter'], 'At its average distance, Uranus sits about 495 meters from our model Sun.', 'Look for a planet that spins on its side.', 'uranus'],
    ['Which planet is about 246 meters from the basketball Sun?', ['Saturn', 'Mars', 'Neptune'], 'Saturn is almost ten times as far from the Sun as Earth is.', 'Think of a planet famous for wide rings.', 'saturn'],
    ['How long does sunlight take to reach Earth?', ['About 8 minutes', 'One second', 'One day'], 'Light is fast, but it has about 150 million kilometers to cross.', 'Light gets here in less time than a school recess.'],
    ['If we double the size of our model Sun, what should happen to every distance?', ['Double it', 'Halve it', 'Keep it the same'], 'To keep the same scale we have to enlarge every size and gap together.', 'Imagine making a photo twice as big.'],
  ]),
  ...topicQuestions('missions', [
    ['Which mission first landed people on the Moon?', ['Apollo 11', 'Cassini', 'Voyager 1'], 'Neil Armstrong and Buzz Aldrin walked on the Moon while Michael Collins orbited above.', 'Think of the mission with eleven in its name.', 'apollo-11'],
    ['Where did the rover Perseverance go?', ['Mars', 'Venus', 'The Moon'], 'Perseverance explores rocks in a crater that once held a lake.', 'The rover drives on red dust.', 'perseverance'],
    ['Which star did Parker Solar Probe fly close to?', ['The Sun', 'Sirius', 'Polaris'], 'Parker flew through the Sun’s outer atmosphere, called the corona.', 'It is the star nearest our home.', 'parker-solar-probe'],
    ['Which spacecraft flew past Pluto?', ['New Horizons', 'Apollo 11', 'Hubble'], 'New Horizons sent back close views of a huge heart shape on Pluto.', 'Think of a journey toward new horizons.', 'new-horizons'],
    ['What kind of explorer is Hubble?', ['A space telescope', 'A rover', 'A Moon lander'], 'Hubble circles Earth above most of our air, with a clear view of space.', 'Hubble takes pictures from high above Earth.', 'hubble'],
    ['Which planet did Cassini explore up close for years?', ['Saturn', 'Mercury', 'Neptune'], 'Cassini flew among Saturn’s moons and studied the rings.', 'Look for the planet famous for its rings.', 'cassini'],
  ], [
    ['Which probe flew past both Uranus and Neptune?', ['Voyager 2', 'Voyager 1', 'Parker Solar Probe'], 'After Jupiter and Saturn, Voyager 2 kept going to both ice giants.', 'Look for the second of two matching probes.', 'voyager-2'],
    ['Which craft took the Pale Blue Dot photo of Earth?', ['Voyager 1', 'Voyager 2', 'Cassini'], 'Voyager 1 looked back from billions of kilometers away. Earth appeared as a tiny speck.', 'Look for the first of two matching probes.', 'voyager-1'],
    ['Which telescope has a gold-colored mirror made of hexagons?', ['James Webb', 'Hubble', 'Cassini'], 'Webb’s eighteen mirror pieces fit together to collect faint infrared light.', 'This telescope is named after a person with the initials J. W.', 'webb'],
    ['Which little helicopter rode to Mars with Perseverance?', ['Ingenuity', 'Eagle', 'Huygens'], 'Ingenuity made the first powered, controlled flight on another planet.', 'Its name means being clever at solving problems.', 'perseverance'],
    ['Where did the Huygens probe land after riding with Cassini?', ['Titan', 'Europa', 'Pluto'], 'Huygens descended through the thick air of Titan, a moon of Saturn.', 'Look for a moon of Saturn.', 'cassini'],
    ['What did both Voyagers carry as a greeting from Earth?', ['A golden record', 'A paper map', 'A bag of seeds'], 'Each Golden Record carries sounds and images from Earth.', 'Think of something that can play music.', 'voyager-2'],
  ]),
  ...topicQuestions('sky', [
    ['Where does the sky seem to meet the land?', ['The horizon', 'The equator', 'The zenith'], 'The horizon is the bottom edge of our sky chart.', 'Think of the line you see far out at sea.'],
    ['What can hide stars even when they are above the horizon?', ['Clouds', 'Earth’s core', 'A quiet street'], 'A chart shows where to look. Clouds can block the view.', 'Think of something high in our air.'],
    ['Which way do you face to see a star marked E?', ['East', 'West', 'North'], 'E is short for east, the side of the sky where the Sun rises.', 'Think about the direction of sunrise.'],
    ['Which place makes faint stars easier to see?', ['A dark field', 'A bright stadium', 'A lit shop window'], 'Light scattered through the air makes the sky brighter and hides faint stars.', 'Find the place with the least artificial light.'],
    ['What can you often see in both daytime and nighttime skies?', ['The Moon', 'The whole Milky Way', 'A rainbow of stars'], 'The Moon can be high in the sky and bright enough to see in daylight.', 'It changes shape over a month.'],
    ['Which star is closest to us?', ['The Sun', 'Sirius', 'Polaris'], 'The Sun looks much bigger than other stars because it is so close to Earth.', 'We see it in the daytime.'],
  ], [
    ['Which direction has an altitude of 90 degrees?', ['Straight up', 'Along the horizon', 'Straight down'], 'Sky altitude starts at zero on the horizon and reaches 90 degrees overhead.', 'Start at the horizon and look a quarter turn higher.'],
    ['Why do stars seem to move across the sky in a few hours?', ['Earth spins', 'The Moon pushes them', 'Earth changes size'], 'As we turn with Earth, our view of space changes.', 'Think about what carries you from day into night.'],
    ['Why do stars seem to twinkle?', ['Moving air bends their light', 'They switch off and on', 'The Moon shakes'], 'Layers of moving air bend starlight in slightly different ways.', 'Imagine looking through rippling water.'],
    ['What happens to faint stars near a bright full moon?', ['They are harder to see', 'They move away', 'They grow brighter'], 'Moonlight scattered by our air brightens the sky around the Moon.', 'Think about how bright lights affect your night vision.'],
    ['Why does north appear at both ends of our horizon chart?', ['The view wraps all the way around', 'Earth has two north poles', 'North moves at night'], 'Imagine rolling the chart into a circle. Its two ends meet in the north.', 'Imagine joining the two ends of the chart.'],
    ['What does a negative altitude tell you about a planet?', ['It is below the horizon', 'It is very cold', 'It has no moons'], 'Below zero degrees the planet is hidden from view by Earth.', 'Zero degrees is at the horizon.'],
  ]),
];

export function exploreLink(item) {
  const href = topics[item.topic].href;
  if (item.topic === 'planets') return href + '?planet=' + item.answer.toLowerCase();
  if (item.topic === 'missions') return href + '/' + item.target;
  if (item.topic === 'scale' && item.target) return href + '?stop=' + item.target;
  return href;
}
