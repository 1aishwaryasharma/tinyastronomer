import { expect, test } from 'bun:test';
import { Chrome, findChrome, type Page } from './tools/chrome.ts';
import { handleRequest } from './dev-server.ts';

const path = findChrome();
const browserTest = path || process.env.CI ? test : test.skip;
const passport = "JSON.parse(localStorage.getItem('ta-quiz-passport-v1'))";
const sightings = "JSON.parse(localStorage.getItem('ta-sky-sightings-v1'))";
const sky = '/sky-tonight';

async function viewport(page: Page, width: number, height: number, mobile: boolean) {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
}

async function tap(page: Page, selector: string) {
  const center = await page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function checkGuide(time: string, zone: string, run: (page: Page, origin: string) => Promise<void>) {
  const browser = await Chrome.launch(path!);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: handleRequest });
  try {
    const origin = server.url.origin;
    const page = await browser.open('about:blank', () => origin);
    await page.send('Emulation.setTimezoneOverride', { timezoneId: zone });
    await page.send('Emulation.setLocaleOverride', { locale: 'en-US' });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      const fixed = Date.parse('${time}');
      window.Date = new Proxy(Date, {
        construct: (target, args) => Reflect.construct(target, args.length ? args : [fixed]),
        get: (target, prop) => prop === 'now' ? () => fixed : target[prop],
      });
      window.el = id => document.getElementById(id);
      window.click = id => el(id).click();
      window.text = id => el(id).textContent;
      window.input = (id, value) => {
        el(id).value = value;
        el(id).dispatchEvent(new Event('input', { bubbles: true }));
      };
    ` });
    await run(page, origin);
    expect(page.failures).toEqual([]);
  } finally {
    server.stop(true);
    await browser.close();
  }
}

browserTest('touch selection, city changes, night comparison and dawn all follow the local sky', async () => {
  await checkGuide('2026-12-14T01:20Z', 'America/Chicago', async (page, origin) => {
    await viewport(page, 390, 844, true);
    await page.goto(origin + sky);
    const read = (id: string) => page.evaluate<string>("text('" + id + "')");
    const saturn = '#sky-markers [data-body=saturn]';
    await page.waitFor("document.querySelector('#sky-markers [data-body=saturn]')?.offsetWidth");
    await page.evaluate('document.fonts.ready.then(() => true)');
    expect(await read('meta-time')).toStartWith('7:20 pm');
    expect(await read('target-title')).toBe('Find the crescent Moon');
    expect(await read('target-direction')).toContain('1 fist');
    expect(await read('difference')).toContain('one fist higher');
    await tap(page, saturn);
    await page.waitFor("text('target-title') === 'Find Saturn'");
    expect(await read('target-direction')).toBe('Face south. Look 5 fists above the horizon.');
    expect(await read('difference')).toStartWith('Saturn');
    expect(await page.evaluate("el('sky-body-saturn').getAttribute('aria-pressed')")).toBe('true');
    await page.evaluate("click('compare')");
    expect(await read('meta-date')).toBe('Dec 14, 2026');
    expect(await read('meta-time')).toStartWith('7:20 pm');
    expect(await read('target-title')).toBe('Find Saturn');
    expect(await page.evaluate("el('spotted').hidden")).toBe(true);
    await page.evaluate("click('sky-body-moon')");
    expect(await read('difference')).toStartWith('The Moon was');
    await page.evaluate("click('sky-body-saturn')");
    expect(await read('difference')).toStartWith('Saturn was');
    await page.evaluate("click('compare')");
    expect(await read('meta-date')).toBe('Dec 13, 2026');
    expect(await read('target-title')).toBe('Find Saturn');
    await page.evaluate("input('time-slider', 540); click('compare')");
    expect(await read('meta-date')).toBe('Dec 15, 2026');
    expect(await read('night-caption')).toContain('night of Dec 14');
    await page.waitFor("document.querySelector('body > [role=status]').textContent.includes('Dec 15, 2026 at 1:20 am')");
    await page.evaluate("click('today-btn')");
    await page.evaluate("click('night-vision'); click('constellations')");
    expect(await page.evaluate('getComputedStyle(document.documentElement).filter')).toContain('red-light');
    expect(await page.evaluate("el('constellations').getAttribute('aria-pressed')")).toBe('false');
    await page.evaluate("click('night-vision'); click('choose-location')");
    expect(await page.evaluate('document.activeElement.id')).toBe('place-input');
    await page.evaluate("input('place-input', 'Houston')");
    await page.waitFor("el('place-option-0')?.textContent.startsWith('Houston')");
    await page.evaluate("click('place-option-0')");
    expect(await read('meta-time')).toStartWith('7:20 pm');
    expect(await read('target-direction')).toContain('2½ fists');
    await page.evaluate("input('time-slider', el('time-slider').max)");
    expect(await read('meta-time')).toStartWith('7:08 am');
    expect(await read('meta-date')).toBe('Dec 14, 2026');
    for (const id of ['target-title', 'sky-headline', 'sky-summary', 'sky-list']) expect(await read(id)).toContain('too bright');
    await page.waitFor("el('sky-markers').childElementCount === 0");
    await page.evaluate("click('better-time')");
    await page.waitFor("el('sky-markers').childElementCount > 0");
    await page.evaluate("input('time-slider', 130)");
    const chosen = await read('time-value');
    await page.evaluate("click('forget-location')");
    expect(await read('time-value')).toBe(chosen);
    await page.evaluate("click('view-orbit'); el('star-list').firstElementChild.click()");
    expect(await read('target-title')).toStartWith('Find the star');
    expect(await page.evaluate("el('view-horizon').getAttribute('aria-pressed')")).toBe('true');
    expect(await page.evaluate("document.activeElement.id")).toBe('target-title');
    for (const [width, height] of [[320, 658], [744, 380], [820, 1180], [1280, 800]]) {
      await viewport(page, width, height, width < 980);
      expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(width);
      if (width > 980) {
        const initial = await page.evaluate("el('sky').clientWidth");
        expect(await page.evaluate("el('sky').getBoundingClientRect().right < el('sky-info-panel').getBoundingClientRect().left")).toBe(true);
        await page.evaluate("click('forecast-toggle')");
        expect(await page.evaluate("el('sky').clientWidth")).toBeGreaterThan(initial);
      }
    }
  });
}, 60_000);

browserTest('sightings survive quiz visits, support undo and reset, and degrade to page memory', async () => {
  await checkGuide('2026-12-14T01:20Z', 'America/Chicago', async (page, origin) => {
    await viewport(page, 390, 844, true);
    await page.goto(origin + sky);
    await page.evaluate(`localStorage.setItem('ta-quiz-passport-v1', JSON.stringify({ stamps: ['sky'], daily: '2026-12-12' }))`);
    await page.reload();
    await page.evaluate("click('sky-body-saturn'); click('spotted')");
    expect(await page.evaluate(passport)).toEqual({ stamps: ['sky'], daily: '2026-12-12' });
    expect(await page.evaluate(sightings)).toEqual(['Saturn']);
    await page.evaluate("click('spotted')");
    expect(await page.evaluate(sightings)).toEqual([]);
    await page.evaluate("click('spotted'); click('sky-body-moon'); click('spotted')");
    // An older quiz tab can still complete a topic after the Sky Tonight update.
    await page.evaluate(`localStorage.setItem('ta-quiz-passport-v1', JSON.stringify({ stamps: ['sky', 'scale'], daily: '2026-12-12' }))`);
    await page.goto(origin + '/quizzes#passport');
    expect(await page.evaluate("Array.from(el('sightings').children, x => x.textContent)")).toEqual(['Saturn', 'Moon']);
    expect(await page.evaluate("text('count')")).toBe('2 / 6');
    await page.evaluate("click('print')");
    expect(await page.evaluate("text('passport-sheet')")).toContain('2 SKY SIGHTINGS');
    await page.evaluate("click('close-preview'); click('reset'); document.querySelector('#confirm-reset [value=reset]').click()");
    await page.waitFor("text('count') === '0 / 6'");
    expect(await page.evaluate(sightings)).toBeNull();
    expect(await page.evaluate(passport)).toBeNull();
    await page.goto(origin + sky);
    // Once saving fails, a later tap must not overwrite another tab's stamps.
    await page.evaluate(`
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new Error('storage full'); };
      click('sky-body-saturn'); click('spotted');
      Storage.prototype.setItem = save;
      localStorage.setItem('ta-sky-sightings-v1', JSON.stringify(['Jupiter']));
      click('sky-body-moon'); click('spotted');
    `);
    expect(await page.evaluate("text('sightings')")).toContain('Saturn · Moon');
    expect(await page.evaluate(sightings)).toEqual(['Jupiter']);
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage blocked'); } });
    ` });
    await page.goto(origin + sky);
    await page.evaluate("click('spotted')");
    expect(await page.evaluate("text('target-hint')")).toContain('until you close this page');
    expect(await page.evaluate("text('sightings')")).toContain('Moon');
    await page.reload();
    expect(await page.evaluate("text('log')")).toBe('I spotted it');
  });
}, 60_000);

browserTest('manual London coordinates retain the forecast, keyboard selection and printable sky card', async () => {
  await checkGuide('2026-09-08T12:00Z', 'UTC', async (page, origin) => {
    await viewport(page, 1280, 800, false);
    await page.goto(origin + sky);
    await page.evaluate("click('choose-location'); el('latitude').value='51.5'; el('longitude').value='-0.1'; click('set-location')");
    await page.waitFor("text('meta-location').includes('51.5°N')");
    expect(await page.evaluate("text('meta-date')")).toBe('Sep 8, 2026');
    await page.evaluate("click('date-next')");
    expect(await page.evaluate("['meta-date', 'sunset-time', 'dark-time', 'sunrise-time'].map(text)")).toEqual(['Sep 9, 2026', '7:29 pm', '9:28 pm', '6:27 am']);
    expect(await page.evaluate("text('moon-summary')")).toContain('Waning crescent · 2% lit');
    await page.waitFor("el('sky-markers').querySelector('button[aria-pressed=false]')");
    const name = await page.evaluate("el('sky-markers').querySelector('button[aria-pressed=false]').focus(); document.activeElement.textContent");
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', text: '\r', code: 'Enter', windowsVirtualKeyCode: 13 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    expect(await page.evaluate("text('target-title')")).toContain(name);
    await page.evaluate("click('night-vision'); window.print = () => {}; click('print-sky')");
    await page.send('Emulation.setEmulatedMedia', { media: 'print' });
    expect(await page.evaluate("getComputedStyle(document.documentElement).filter")).toBe('none');
    expect(await page.evaluate("el('sky-print-card').offsetHeight")).toBeGreaterThan(100);
    expect(await page.evaluate("text('sky-print-card')")).toContain('51.5°N');
    expect(await page.evaluate("document.querySelector('main').offsetHeight")).toBe(0);
  });
}, 60_000);

browserTest('daylight and new Moons never become suggested observing targets', async () => {
  await checkGuide('2027-03-08T15:00Z', 'America/Chicago', async (page, origin) => {
    await viewport(page, 390, 844, true);
    await page.goto(origin + sky);
    await page.evaluate("input('time-slider', 0); window.print = () => {}; click('print-sky')");
    expect(await page.evaluate("text('moon-summary')")).toContain('New Moon');
    expect(await page.evaluate("text('target-title')")).not.toContain('Find the Moon');
    expect(await page.evaluate("el('sky-print-card').querySelector('ol').textContent")).not.toContain('Moon');
    await page.evaluate("click('choose-location'); el('latitude').value='69.6'; el('longitude').value='19'; click('set-location')");
    await page.waitFor("text('meta-location').includes('69.6°N')");
    await page.evaluate("input('date-input','2027-07-04'); input('time-slider', 0); click('print-sky')");
    expect(await page.evaluate("text('target-title')")).toBe('The Sun stays up');
    expect(await page.evaluate("text('target-hint')")).toContain('Never look directly');
    expect(await page.evaluate("text('sky-summary')")).not.toContain('fist');
    expect(await page.evaluate("el('sky-print-card').querySelector('ol').textContent")).not.toContain('Moon');
    expect(await page.evaluate("el('spotted').hidden")).toBe(true);
    await page.waitFor("el('sky-markers').childElementCount === 0");
  });
}, 60_000);

browserTest('a clock skipped by daylight saving falls back to the next night and still returns', async () => {
  await checkGuide('2027-03-13T08:30Z', 'America/Chicago', async (page, origin) => {
    await viewport(page, 390, 844, true);
    await page.goto(origin + sky);
    expect(await page.evaluate("text('day-action')")).toBe('See the next night');
    expect(await page.evaluate("text('time-value')")).toBe('2:30 am');
    await page.evaluate("click('compare')");
    expect(await page.evaluate("text('difference')")).toContain('unavailable');
    await page.evaluate("click('compare')");
    expect(await page.evaluate("text('time-value')")).toBe('2:30 am');
    expect(await page.evaluate("text('meta-date')")).toBe('Mar 13, 2027');
  });
}, 60_000);

browserTest('a London summer night opens on visible targets and the dusk shortcut returns there', async () => {
  await checkGuide('2027-05-23T12:00Z', 'Europe/London', async (page, origin) => {
    await viewport(page, 390, 844, true);
    await page.goto(origin + sky);
    const suggested = await page.evaluate("text('dark-time')");
    expect(await page.evaluate("text('dark-label')")).toBe('Stars from');
    expect(await page.evaluate("text('time-value')")).toBe(suggested);
    expect(await page.evaluate("el('star-list').childElementCount")).toBeGreaterThan(0);
    expect(await page.evaluate("text('target-title')")).toStartWith('Find ');
    await page.evaluate("input('time-slider', 0)");
    expect(await page.evaluate("el('better-time').hidden")).toBe(false);
    expect(await page.evaluate("text('target-direction')")).toContain(suggested);
    await page.evaluate("click('better-time')");
    expect(await page.evaluate("text('time-value')")).toBe(suggested);
    expect(await page.evaluate("el('better-time').hidden")).toBe(true);
    expect(await page.evaluate("text('target-title')")).toStartWith('Find ');
    await page.waitFor("el('sky-markers').childElementCount > 0");
  });
}, 60_000);

browserTest('polar day has no directions even when the Sun’s center slips below the horizon', async () => {
  await checkGuide('2027-04-18T22:12:12Z', 'Europe/Oslo', async (page, origin) => {
    await page.goto(origin + sky);
    await page.evaluate("click('choose-location'); el('latitude').value='78.2'; el('longitude').value='15.7'; click('set-location')");
    await page.waitFor("text('meta-location').includes('78.2°N')");
    await page.evaluate("input('time-slider', 675); window.print = () => {}; click('print-sky')");
    expect(await page.evaluate("text('target-title')")).toBe('The Sun stays up');
    expect(await page.evaluate("el('spotted').hidden")).toBe(true);
    expect(await page.evaluate("text('sky-list')")).not.toContain('Moon');
    expect(await page.evaluate("text('sky-summary')")).not.toContain('fist');
    expect(await page.evaluate("el('sky-print-card').querySelectorAll('.check').length")).toBe(0);
    await page.waitFor("el('sky-markers').childElementCount === 0");
  });
}, 60_000);

browserTest('a night in Apia is labeled by the local date of sunset across the date line', async () => {
  await checkGuide('2027-04-18T07:12:12Z', 'Pacific/Apia', async (page, origin) => {
    await page.goto(origin + sky);
    expect(await page.evaluate("text('meta-time')")).toStartWith('8:12 pm');
    expect(await page.evaluate("text('meta-date')")).toBe('Apr 18, 2027');
    expect(await page.evaluate("el('date-input').value")).toBe('2027-04-18');
    expect(await page.evaluate("el('night-caption').hidden")).toBe(true);
    await page.evaluate("input('time-slider', 420)");
    expect(await page.evaluate("text('meta-date')")).toBe('Apr 19, 2027');
    expect(await page.evaluate("el('night-caption').hidden")).toBe(false);
    expect(await page.evaluate("text('night-caption')")).toContain('night of Apr 18');
    await page.evaluate("input('date-input', '2027-04-21'); input('time-slider', 120)");
    expect(await page.evaluate("text('meta-date')")).toBe('Apr 21, 2027');
    expect(await page.evaluate("el('night-caption').hidden")).toBe(true);
  });
}, 60_000);

browserTest('passport reset removes existing sightings even when storage is full', async () => {
  await checkGuide('2026-12-14T01:20Z', 'America/Chicago', async (page, origin) => {
    await page.goto(origin + sky);
    await page.evaluate("click('sky-body-saturn'); click('spotted')");
    await page.goto(origin + '/quizzes#passport');
    expect(await page.evaluate("text('sightings')")).toContain('Saturn');
    await page.evaluate(`
      Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
      click('reset'); document.querySelector('#confirm-reset [value=reset]').click();
    `);
    await page.waitFor("!text('sightings').includes('Saturn')");
    await page.reload();
    expect(await page.evaluate("text('sightings')")).not.toContain('Saturn');
  });
}, 60_000);
