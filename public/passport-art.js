// All distances are in the same 800 × 1060 viewBox for the preview and the printer.
const ink = '#15334e', gold = '#b17a28', brass = '#916020';
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');

function sparkle(x, y, size, fill = gold) {
  return `<path d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" transform="translate(${x} ${y}) scale(${size / 10})" fill="${fill}" stroke="none"/>`;
}

function constellation(points, closeAt) {
  const line = closeAt === undefined ? points : [...points, points[closeAt]];
  return `<polyline points="${line.join(' ')}" fill="none" stroke="#6a849c" stroke-width=".9"/>
    ${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 2.4 : 3.5}" fill="${ink}" stroke="white" stroke-width=".8"/>`).join('')}`;
}

const ornaments = `
  <path id="fir" d="M0 0V-34L-6-20-3-21-9-10-5-12-12-2-2-5V1H2V-5L12-2 5-12 9-10 3-21 6-20 0-34Z"/>
  <path id="star" d="M0-10 2.7-3.6 9.5-3.1 4.4 1.5 5.9 8.1 0 4.6-5.9 8.1-4.4 1.5-9.5-3.1-2.7-3.6Z"/>
  <g id="compass" fill="none">
    <circle r="21" fill="white" stroke="${ink}" stroke-width="1.5"/>
    <circle r="17.8" stroke="${gold}" stroke-dasharray="1 2.5"/>
    ${repeat(4, i => `<g transform="rotate(${i * 90})">
      <path d="M0 0 12-12 5 0" fill="${gold}"/>
      <path d="M-4 0 0-25 4 0Z" fill="white" stroke="${ink}" stroke-width=".85"/>
      <path d="M0-25 4 0H0Z" fill="${ink}"/>
    </g>`)}
    <circle r="3.2" fill="${gold}" stroke="white"/>
  </g>
  <g id="edge" fill="none" stroke="${gold}">
    <path d="M0-25 6 0 0 25-6 0Z" fill="white"/>
    <path d="M0-13 3 0 0 13-3 0Z" fill="${gold}"/>
  </g>
  <g id="ruler" fill="none" stroke="${gold}" stroke-width=".9">
    ${repeat(41, i => `<path d="M0 ${(i - 20) * 5}h${i % 5 ? 3 : 6}"/>`)}
    <use href="#edge"/>
  </g>`;

const frame = `
  <g fill="none" stroke="${ink}">
    <rect x="34" y="34" width="732" height="992" stroke-width="2"/>
    <rect x="39" y="39" width="722" height="982" stroke="${gold}" stroke-width="1.2"/>
    <path d="M87 45H713Q713 87 755 87V973Q713 973 713 1015H87Q87 973 45 973V87Q87 87 87 45Z"/>
  </g>
  <use href="#ruler" transform="translate(39 530)"/>
  <use href="#ruler" transform="translate(761 530) scale(-1 1)"/>
  <use href="#edge" transform="translate(400 39) rotate(90)"/>
  <use href="#edge" transform="translate(400 1021) rotate(90)"/>
  <use href="#compass" x="57" y="57"/><use href="#compass" x="743" y="57"/>
  <use href="#compass" x="57" y="1003"/><use href="#compass" x="743" y="1003"/>`;

// A small engraved hemisphere looking across the Atlantic toward Africa.
const globe = `
  <clipPath id="horizon"><circle r="99"/></clipPath>
  <pattern id="water" patternUnits="userSpaceOnUse" width="4" height="3.7">
    <rect width="4" height="3.7" fill="#1a526c"/>
    <path d="M0 1H4" stroke="#508799" stroke-width="1"/>
  </pattern>
  <pattern id="land" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(34)">
    <rect width="4" height="4" fill="#fff8da"/>
    <path d="M1 0V4" stroke="#b9b58e" stroke-width="1.3"/>
  </pattern>
  <g id="earth">
    <circle r="102" fill="white" stroke="${ink}" stroke-width="1.4"/>
    <g clip-path="url(#horizon)">
      <circle r="100" fill="url(#water)"/>
      <g fill="url(#land)" stroke="#fffbe8" stroke-width=".8" stroke-linejoin="round">
        <path d="M-43-26-34-33-31-40-23-40-19-36-12-38-1-39 2-33 11-30 14-34 27-31 33-32 34-25
          40-13 47-5 58-7 54 0 42 12 43 21 37 24 39 32 28 39 29 44 22 52 17 60 13 63
          4 66 1 58-3 53-4 45-9 36-7 26-11 19-11 14-17 10-16 5-22 3-33 6-38 4-46 5-51-6-49-16-44-20Z
          M43 34 49 30 48 40 43 47 40 46 39 40Z"/>
        <path d="M-80-63-70-65-67-60-77-52-80-44-85-37-90-41-87-49Z
          M-103-8-93-12-87-8-79-9-77-4-69 0-66-1-58 5-58 11-64 17-66 27-72 31-73 38-79 40-81 49-85 51-82 63-78 66-82 69-94 50-97 24-107 6Z
          M-92-28-84-27-81-24-86-25Z M-80-23-75-21-78-20Z"/>
        <path d="M-83-87-51-106-24-101-30-92-41-89-47-83-54-84-59-80-63-79-70-76-76-82Z
          M-45-81-35-82-33-79-40-77-46-78Z M-31-66-26-70-25-64-30-62Z M-24-72-21-75-19-73-20-68-15-66-14-61-24-60-21-64Z"/>
        <path d="M-37-43-35-54-25-53-24-56-29-59-23-58-16-62-13-67-8-67-7-63-1-64 3-70 7-73
          1-76-2-72-1-70-6-68-9-74-4-81 5-86 15-87 21-83 12-82 16-77 22-77 33-86 60-93 93-59
          102-28 96-16 91-21 89-12 84-20 81-14 78-5 74 0 70-6 68-16 61-21 54-20 51-23 48-25
          45-22 52-16 57-20 60-16 55-12 44-9 37-22 33-32 28-35 24-37 21-37 19-42 25-46 33-45 31-50
          26-48 21-52 13-47 16-43 13-42 9-46 5-49 3-53 0-52 6-44 4-42-3-49-6-54-15-53-18-49-23-47-26-43Z
          M-8-47-6-45-7-41-9-42Z M-1-42 4-42 3-40Z M17-38 21-37 18-36Z"/>
      </g>
      <g fill="none" stroke="#123e58" stroke-width=".9" opacity=".65">
        ${[28, 54, 75, 91].map(r => `<ellipse rx="${r}" ry="100"/>`).join('')}
        <path d="M0-100V100M-100 0H100M-98-26H98M-89-50H89M-72-71H72M-51-86H51M-98 26H98M-89 50H89M-72 71H72M-51 86H51"/>
      </g>
      <path d="M-43 90A100 100 0 0 0 41-91C144-29 76 113-43 90" fill="${ink}" opacity=".36"/>
    </g>
  </g>`;

const atlas = `
  <g fill="none" transform="translate(400 156)">
    <circle r="92" stroke="${gold}" stroke-width=".9" stroke-dasharray="1 4"/>
    ${repeat(72, i => `<path transform="rotate(${5 * i})" d="M0 -76V-${i % 3 ? 81 : 88}" stroke="${gold}" stroke-width="${i % 3 ? .8 : 1.4}"/>`)}
    <g transform="rotate(-15)">
      <ellipse rx="153" ry="34" stroke="${gold}" stroke-width="1.5"/>
      <ellipse rx="166" ry="40" stroke="${brass}" stroke-width=".8" stroke-dasharray="2 5"/>
      <circle cx="-145" cy="11" r="3.5" fill="${gold}"/>
    </g>
    <use href="#earth" transform="rotate(16) scale(.68)"/>
    <g transform="translate(111 -54)">
      <circle r="15" fill="white" stroke="${gold}" stroke-width="1.4"/>
      <path d="M-2-13A13 13 0 1 1-6 11Q12 6-2-13" fill="${gold}"/>
      <g fill="#e7ca8a"><circle cx="-6" cy="-5" r="3.5"/><circle cx="-8" cy="4" r="1.5"/><circle cx="-3" cy="7" r="2"/></g>
    </g>
  </g>
  ${constellation([[101,149],[128,119],[157,114],[185,126],[219,114],[233,141],[199,151]], 3)}
  ${constellation([[581,160],[607,121],[638,144],[666,108],[706,120]])}
  ${[[118,202,10],[164,78,7],[194,180,5],[262,116,13],[304,78,5],[307,226,8],[514,200,11],[616,84,6],[642,194,10],[707,168,5]].map(p => sparkle(...p)).join('')}
  ${[[75,166],[101,101],[142,165],[165,201],[208,78],[241,226],[260,158],[295,137],[321,111],[320,188],[344,239],
      [487,81],[508,156],[550,181],[577,94],[581,217],[615,175],[660,157],[688,76],[700,210],[727,132]].map(([x,y], i) =>
    `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.6 : 2.3}" fill="${i % 2 ? ink : gold}"/>`).join('')}`;

const emblems = {
  light: {
    color: '#116561', tilt: -8,
    art: `<g transform="rotate(18 -8 6)">
        <circle cx="-8" cy="6" r="22"/>
        <path fill="currentColor" stroke="none" d="M-28 0-22-10-16-12-13-7-5-6-9 1-15 1-13 5-6 5 0 9-2 14-7 15-10 23-14 17-13 12-18 8-18 3Z
          M-3-14 4-11 10-5 12 7 7 4 6 0 2 0-2-5 1-9Z"/>
        <path d="M-26 11Q-22 22-13 25" stroke-width="1.2"/>
      </g>
      <path d="M-31 15Q-36-18-2-25" stroke-width="1.2" stroke-dasharray="2 4"/>
      <circle cx="20" cy="-17" r="10"/>
      <path d="M19-26A9 9 0 1 1 16-9Q28-13 19-26Z" fill="currentColor" stroke="none"/>
      ${sparkle(26, 8, 7, 'currentColor')}`,
  },
  seasons: {
    color: '#ad4a24', tilt: 5,
    art: `<circle r="8" fill="currentColor"/>
      ${repeat(12, i => `<path transform="rotate(${i * 30})" d="M0-12V-15"/>`)}
      <g transform="rotate(-31)" fill="var(--stamp-paper, white)">
        <ellipse rx="31" ry="24" fill="none" stroke-width="1.5"/>
        ${[[-31,0],[31,0],[0,-24],[0,24]].map(([x,y]) =>
          `<g transform="translate(${x} ${y}) rotate(54)"><circle r="6"/><path d="M0-9V9" stroke-width="1.5"/><path d="M0-6A6 6 0 0 1 0 6Z" fill="currentColor" stroke="none"/></g>`).join('')}
      </g>`,
  },
  planets: {
    color: '#414d93', tilt: -5,
    art: `<g transform="rotate(-25)">
        <circle r="23"/>
        <path d="M-17-14H17M-21-8H21M-20 11H20M-17 15H17" stroke-width="1.3"/>
        <path d="M-19-11H19M-13 18H13" stroke-width="3.3"/>
        <path d="M-23-6C-49-3-45 8 0 8S49-3 23-6V-3C43 1 20 4 0 4S-43 1-23-3Z" fill="currentColor" stroke-width="1.4"/>
      </g>
      ${sparkle(-24,-20,8,'currentColor')}${sparkle(26,16,6,'currentColor')}`,
  },
  scale: {
    color: '#22628b', tilt: 6,
    art: `<circle cx="-19" cy="-6" r="15"/>
      <path d="M-29-9Q-28-15-21-17M-28-1Q-27 2-24 3" stroke-width="1.3"/>
      <circle cx="12" cy="1" r="8" fill="currentColor"/>
      <circle cx="31" cy="5" r="4"/>
      <path d="M-33 15H33M-30 15v7m10-7v4m10-4v7m10-7v4m10-4v7m10-7v4m10-4v7"/>
      ${sparkle(5,-20,7,'currentColor')}${sparkle(26,-12,4.5,'currentColor')}`,
  },
  missions: {
    color: '#8e3e54', tilt: -6,
    art: `<g transform="rotate(34)">
        <path d="M-10-5Q-10-23 0-34Q10-23 10-5V16H-10Z"/>
        <path d="M-8-20Q-6-27 0-34Q6-27 8-20ZM-10 0Q-21 8-19 23L-10 14ZM10 0Q21 8 19 23L10 14ZM-9 12H9V16H-9Z" fill="currentColor"/>
        <circle cy="-8" r="5"/>
        <path d="M-6 21Q-6 26 0 34Q6 26 6 21M0 21V26"/>
      </g>
      ${sparkle(-22,-15,8,'currentColor')}${sparkle(26,5,6,'currentColor')}`,
  },
  sky: {
    color: '#286451', tilt: 7,
    art: `<path d="M-2 3-16 28M-2 3V28M-2 3 14 28M-11 19H9"/>
      <g transform="rotate(-25 -2 3)">
        <path d="M-23-3V-15H23V-3ZM-23-12H-32V-6H-23M-32-14V-4"/>
        <path d="M17-18H23V0H17ZM-20-15V-3H-14V-15Z" fill="currentColor"/>
      </g>
      <circle cx="-2" cy="3" r="4" fill="var(--stamp-paper, white)"/>
      ${sparkle(-23,-19,7,'currentColor')}${sparkle(-10,-27,4,'currentColor')}${sparkle(28,7,5,'currentColor')}`,
  },
};

export function stamp(key, earned) {
  return `<svg class="stamp${earned ? ' earned' : ''}" viewBox="-50 -50 100 100" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <circle r="46" stroke-width="2" stroke-dasharray="${earned ? 'none' : '1 5'}"/>
    <circle r="41" stroke-width="1.2" fill="currentColor" fill-opacity=".06"/>
    <g transform="scale(.86)" stroke-width="2.5">${emblems[key].art}</g>
    ${earned ? '<circle cx="32" cy="31" r="13" fill="currentColor"/><path d="M26 31l4 4 8-9" stroke="var(--bg)" stroke-width="3.6"/>' : ''}
  </svg>`;
}

function seal(key, label, earned, index) {
  const { color, tilt, art } = emblems[key];
  const x = 193 + index % 3 * 207, y = index < 3 ? 602 : 782;
  const rim = earned
    ? `<circle r="76" stroke-width="3.5"/><circle r="71" stroke-width="1.2"/>
       <circle r="44" stroke-width="1.5"/><circle r="40.5" stroke-dasharray="1 4"/>`
    : `<circle r="74" stroke-width="1.5" stroke-dasharray="3 4"/><circle r="44" stroke-width="1"/>`;
  const mark = earned
    ? `<text font-size="12" letter-spacing="2"><textPath href="#bottom-arc" startOffset="50%">EXPLORED</textPath></text>
       <use href="#star" transform="translate(-54 19) scale(.8)"/><use href="#star" transform="translate(54 19) scale(.8)"/>`
    : `<use href="#star" transform="translate(0 58) scale(1.08)" fill="none" stroke="currentColor" stroke-width="1.6"/>
       <path d="M-55 15A57 57 0 0 0-20 53M55 15A57 57 0 0 1 20 53" fill="none" stroke="currentColor"/>`;
  return `<g class="seal${earned ? ' earned' : ''}" data-topic="${key}"
    transform="translate(${x} ${y}) rotate(${earned ? tilt : 0})" color="${earned ? color : '#526b80'}" fill="currentColor">
    <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
      <g opacity="${earned ? 1 : .66}">${rim}</g>
      <g transform="scale(.91)" stroke-width="2.5">${art}</g>
    </g>
    <text font-size="14" letter-spacing="1.5"><textPath href="#top-arc" startOffset="50%">${label.toUpperCase()}</textPath></text>
    ${mark}
  </g>`;
}

const observatory = `
  <g transform="translate(400 960)" stroke="${ink}" stroke-width="2" stroke-linejoin="round">
    <path d="M-41 21V-20H41V21" fill="#fcf8eb"/>
    <path d="M-35 18V-18H-27V18M-20 18V-18H-12V18M-5 18V-18H3V18M10 18V-18H18V18M25 18V-18H33V18" fill="none" stroke-width="1.2"/>
    <path d="M-40-23A40 40 0 0 1 40-23Z" fill="#ecf0ea"/>
    <path d="M-30-23Q-29-58 0-63Q-14-55-13-23M-6-23Q-7-53 1-63" fill="none" stroke-width="1.4"/>
    <path d="M5-62Q17-51 16-23H39Q33-56 5-62Z" fill="${ink}"/>
    <path d="M-38-36H38M-29-50H29" stroke-width="1"/>
    <g transform="translate(17 -44) rotate(-32)">
      <path d="M0-5H48V5H0Z" fill="#fff7e3"/>
      <path d="M25-7H54V7H25Z" fill="${gold}"/>
      <path d="M51-9H56V9H51Z" fill="${ink}"/>
    </g>
    <path d="M-45-23H45V-17H-45Z" fill="${gold}"/>
    <path d="M-45-15H45V-10H-45Z" fill="${ink}"/>
  </g>`;

const foothills = `
  <clipPath id="valley"><path d="M46 864H754V973Q713 973 713 1014H87Q87 973 46 973Z"/></clipPath>
  <g clip-path="url(#valley)">
    <path fill="#becdd0" d="M43 952 85 963 121 956 145 966 194 947 206 951 275 939 296 924 308 931 330 921 373 950 463 928 491 943 501 938 544 956 564 950 590 954 630 945 668 951 693 946 756 956V1016H43Z"/>
    <path fill="#7e9eab" d="M43 964 90 960 145 976 173 966 203 967 238 949 261 945 313 958 336 951 380 963 440 959 480 944 516 952 544 945 570 950 619 965 650 955 684 965 756 949V1016H43Z"/>
    <path fill="#42687e" d="M43 947 96 957 143 975 173 978 243 961 272 958 340 966 405 972 467 961 511 955 555 968 616 976 684 958 721 944 756 951V1016H43Z"/>
    ${observatory}
    <g fill="${ink}">
      <path d="M43 964 101 978 150 989 212 983 258 968 310 971 352 963 383 965 429 965 461 968 488 968 544 979 602 983 643 987 756 959V1016H43Z"/>
      ${[[65,978,1.7],[88,980,1],[100,979,1.38],[121,987,1.25],[145,991,.7],[155,991,1],[170,992,.7],
        [202,987,.5],[246,977,.55],[261,975,.8],[280,975,.7],[315,974,1.2],[335,971,1.6],[349,967,.85],
        [451,970,1],[466,972,.6],[481,971,.9],[502,974,.7],[541,983,.5],[596,989,.6],[617,989,.75],
        [642,990,.85],[660,986,1.24],[678,981,.8],[690,980,1.12],[708,980,1.45],[726,972,1.6],[744,969,1]].map(([x,y,s]) =>
          `<use href="#fir" transform="translate(${x} ${y}) scale(${s})"/>`).join('')}
    </g>
    <path d="M76 995H355M445 995H724" stroke="#bba16d" stroke-width=".8"/>
    ${sparkle(400,995,10,'#ffe3a0')}${sparkle(378,995,5,'#ffe3a0')}${sparkle(422,995,5,'#ffe3a0')}
  </g>
  ${sparkle(303,893,7)}${sparkle(352,885,4)}${sparkle(495,907,7)}${sparkle(522,880,5)}`;

export function passportArt(topics, stamps, today, sightingCount = 0) {
  const date = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const earned = Object.keys(topics).filter(key => stamps.includes(key)).map(key => topics[key].name);
  const heading = sightingCount ? `EXPLORER STAMPS · ${sightingCount} SKY ${sightingCount === 1 ? 'SIGHTING' : 'SIGHTINGS'}` : 'EXPLORER STAMPS';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1060" role="img" fill="${ink}" text-anchor="middle"
      aria-label="Space Passport. Issued on Earth, ${date}. ${sightingCount} sky sightings. ${earned.length ? 'Stamps earned: ' + earned.join(', ') : 'No stamps earned yet'}">
    <defs>
      ${ornaments}${globe}
      <path id="top-arc" d="M-52 0a52 52 0 0 1 104 0"/>
      <path id="bottom-arc" d="M-63 0a63 63 0 0 0 126 0"/>
    </defs>
    ${atlas}
    <text x="400" y="311" font-size="73" letter-spacing="-1.5" font-weight="500">Space Passport</text>
    <path d="M132 345H207M593 345H668" stroke="${gold}" stroke-width="1.2"/>
    ${sparkle(213,345,7)}${sparkle(587,345,7)}
    <text x="402" y="350" class="engraving" font-size="15" letter-spacing="3.1" fill="${brass}">PLANET EARTH · SOLAR SYSTEM</text>
    <text x="400" y="388" font-size="21">This passport belongs to</text>
    <text x="400" y="434" id="passport-holder" class="holder" fill="#175d68" font-weight="500"></text>
    <path d="M128 451H672" stroke="${ink}" stroke-width="1.2"/>
    ${sparkle(126,451,6,ink)}${sparkle(674,451,6,ink)}
    <g class="engraving" fill="${brass}">
      <text x="401" y="499" font-size="15" letter-spacing="${sightingCount ? 1 : 3}">${heading}</text>
      <text x="188" y="895" font-size="13" letter-spacing="2">ISSUED BY</text>
      <text x="612" y="895" font-size="13" letter-spacing="2">DATE OF ISSUE</text>
    </g>
    ${sightingCount ? '' : `<path d="M119 494H278M522 494H681" stroke="${gold}"/>${sparkle(284,494,6)}${sparkle(516,494,6)}`}
    ${Object.entries(topics).map(([key, { name }], i) => seal(key, name, stamps.includes(key), i)).join('')}
    <text x="188" y="923" font-size="24" font-weight="500">tinyastronomer</text>
    <text x="612" y="923" font-size="22">${date}</text>
    ${foothills}
    ${frame}
  </svg>`;
}
