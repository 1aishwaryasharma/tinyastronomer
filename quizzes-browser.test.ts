import { SPACE_DATA } from './public/data.js';
import { expect, test } from 'bun:test';
import { handleRequest } from './dev-server.ts';
import { questions } from './public/quiz-bank.js';
import { Chrome, findChrome, type Page } from './tools/chrome.ts';

const path = findChrome();
const browserTest = path || process.env.CI ? test : test.skip;

async function checkTextAction(page: Page, selector: string) {
  const target = 'document.querySelector(' + JSON.stringify(selector) + ')';
  const point = await page.evaluate(`(() => {
    const control = ${target};
    control.scrollIntoView({ block: 'center' });
    const box = control.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  expect(await page.evaluate(target + '.matches(":hover")'), selector).toBe(true);
  expect(await page.evaluate('getComputedStyle(' + target + ').backgroundColor'), selector).toBe('rgba(0, 0, 0, 0)');
  expect(await page.evaluate(target + '.offsetHeight'), selector).toBeGreaterThanOrEqual(44);
}

async function playRound(page: Page) {
  for (let i = 0; i < 5; i++) {
    const prompt = await page.evaluate('document.querySelector("#prompt").textContent');
    const item = questions.find(q => q.prompt === prompt)!;
    const choices = await page.evaluate<string[]>('[...document.querySelectorAll("#choices button")].map(b => b.textContent)');
    const correct = choices.indexOf(item.answer);
    expect(correct).toBeGreaterThanOrEqual(0);
    const pick = (n: number) => page.evaluate('document.querySelector("#choices").children[' + n + '].click()');
    await pick((correct + 1) % 3);
    expect(await page.evaluate('document.querySelector("#feedback").textContent')).toContain(item.hint);
    expect(await page.evaluate('document.querySelector("#next").hidden')).toBe(true);
    await pick(correct);
    expect(await page.evaluate('document.querySelector("#feedback").textContent')).toContain(item.why);
    expect(await page.evaluate('document.activeElement.id')).toBe('next');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  }
  expect(await page.evaluate('document.querySelectorAll("#recap a").length')).toBe(5);
}

browserTest('quiz text actions keep a transparent hover state and visible keyboard focus', async () => {
  const chrome = await Chrome.launch(path!);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: handleRequest });
  const origin = server.url.origin;
  try {
    const page = await chrome.open(origin + '/quizzes', () => origin);
    await page.evaluate('document.fonts.ready.then(() => true)');
    for (const selector of ['#print', '#reset', '.expeditions button']) await checkTextAction(page, selector);
    await page.evaluate('document.querySelector("#quick").click()');
    await checkTextAction(page, '.back');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    expect(await page.evaluate('document.activeElement.matches(".back:focus-visible")')).toBe(true);
    expect(await page.evaluate('getComputedStyle(document.activeElement).outlineStyle')).not.toBe('none');
    await playRound(page);
    await checkTextAction(page, '#recap a');
    expect(page.failures).toEqual([]);
  } finally {
    server.stop(true);
    await chrome.close();
  }
}, 60_000);

browserTest('quizzes work on a phone, keep progress across visits and tolerate blocked storage', async () => {
  const chrome = await Chrome.launch(path!);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: handleRequest });
  const origin = server.url.origin;
  try {
    const page = await chrome.open('about:blank', () => origin);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, mobile: true, deviceScaleFactor: 1 });
    await page.goto(origin + '/');
    await page.evaluate('document.getElementById("launch-quizzes").click()');
    await page.waitFor('document.querySelector("#planets")?.offsetWidth');
    expect(await page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true);
    expect(await page.evaluate('document.querySelectorAll(".scene-journey-meter span").length')).toBe(6);
    expect(await page.evaluate('[...document.querySelectorAll("#scene-menu a:has(.step)")].map(a => a.id)')).toEqual([
      'scene-link-light', 'scene-link-seasons', 'scene-link-tour', 'scene-link-scale', 'scene-link-missions', 'scene-link-sky',
    ]);
    expect(await page.evaluate('document.querySelector("#scene-link-quizzes").getAttribute("aria-current")')).toBe('page');
    await page.evaluate('document.querySelector("#planets").click()');
    await playRound(page);
    await page.reload();
    expect(await page.evaluate('document.querySelector("#count").textContent')).toBe('1 / 6');
    await page.evaluate('document.querySelector("#print").click()');
    expect(await page.evaluate('document.querySelector("#passport-preview").open')).toBe(true);
    expect(await page.evaluate('[...document.querySelectorAll("#passport-sheet .earned")].map(s => s.dataset.topic)')).toEqual(['planets']);
    await page.send('Emulation.setEmulatedMedia', { media: 'print' });
    expect(await page.evaluate('getComputedStyle(document.body).backgroundColor')).toBe('rgb(255, 255, 255)');
    expect(await page.evaluate('document.querySelector("#passport-sheet .earned").getBoundingClientRect().width')).toBeGreaterThan(0);
    expect(await page.evaluate('[...document.querySelectorAll("button, input")].some(b => b.getClientRects().length)')).toBe(false);
    await page.send('Emulation.setEmulatedMedia', { media: 'screen' });
    await page.evaluate('document.querySelector("#close-preview").click()');
    await page.evaluate('document.querySelector("#daily").click()');
    await playRound(page);
    await page.reload();
    expect(await page.evaluate('document.querySelector("#daily").textContent')).toContain('Done');
    await page.evaluate('document.querySelector("#reset").click()');
    expect(await page.evaluate('document.activeElement.value')).toBe('cancel');
    const [keep, reset] = await page.evaluate(`[...document.querySelectorAll('#confirm-reset button')].map(button => {
      const style = getComputedStyle(button);
      return { fill: style.backgroundColor, text: style.color };
    })`);
    expect(keep.fill).not.toBe(reset.fill);
    expect(keep.text).not.toBe(reset.text);
    await page.evaluate('document.querySelector("[value=cancel]").click()');
    expect(await page.evaluate('document.querySelector("#count").textContent')).toBe('1 / 6');
    await page.evaluate('document.querySelector("#reset").click();document.querySelector("[value=reset]").click()');
    await page.waitFor('document.querySelector("#count").textContent === "0 / 6"');
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'Object.defineProperty(window, "localStorage", {get(){ throw new Error("unavailable") }})',
    });
    await page.goto(origin + '/quizzes?topic=missions');
    await playRound(page);
    await page.evaluate('document.querySelector(".back").click()');
    expect(await page.evaluate('document.querySelector("#count").textContent')).toBe('1 / 6');
    expect(await page.evaluate('document.querySelector("#storage").textContent')).toContain('Saving is off');
    await page.evaluate('document.querySelector("#print").click()');
    expect(await page.evaluate('document.querySelector("#passport-sheet .earned").dataset.topic')).toBe('missions');
    expect(page.failures).toEqual([]);
  } finally {
    server.stop(true);
    await chrome.close();
  }
}, 60_000);

browserTest('a Space Passport prints on one page, keeps a name only for the preview and leaves guide printing separate', async () => {
  const chrome = await Chrome.launch(path!);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: handleRequest });
  const origin = server.url.origin;
  try {
    const page = await chrome.open(origin + '/quizzes', () => origin);
    const print = async (paperWidth: number, paperHeight: number) => {
      const { data } = await page.send('Page.printToPDF', { paperWidth, paperHeight, printBackground: false });
      const pdf = Buffer.from(data, 'base64').toString('latin1');
      expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    };
    await page.evaluate('document.fonts.ready.then(() => true)');
    await print(8.5, 11);
    expect(await page.evaluate('document.querySelectorAll("#passport-sheet .seal:not(.earned)").length')).toBe(6);
    expect(await page.evaluate('document.querySelector("#passport-holder").textContent')).toBe('');

    const storage = await page.evaluate('JSON.stringify(localStorage)');
    await page.evaluate('document.querySelector("#print").focus();document.querySelector("#print").click()');
    for (const [width, height] of [[360, 740], [640, 360]]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
      expect(await page.evaluate(`(() => {
        const dialog = document.querySelector('#passport-preview');
        return dialog.scrollWidth <= dialog.clientWidth && dialog.scrollHeight <= dialog.clientHeight;
      })()`)).toBe(true);
    }
    const name = 'Sky & Moon <b>Wide Wide Wide</b>';
    await page.evaluate('document.querySelector("#explorer-name").focus()');
    await page.send('Input.insertText', { text: name });
    await print(8.27, 11.69);
    expect(await page.evaluate('document.querySelector("#passport-holder").textContent')).toBe(name);
    expect(await page.evaluate(`(() => {
      const { x, width } = document.querySelector('#passport-holder').getBBox();
      return x > 128 && x + width < 672;
    })()`)).toBe(true);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.waitFor('!document.querySelector("#passport-preview").open && !document.querySelector("#explorer-name").value');
    expect(await page.evaluate('JSON.stringify(localStorage)')).toEqual(storage);
    expect(await page.evaluate('document.activeElement.id')).toBe('print');
    await page.evaluate('document.querySelector("[data-guide-open]").click()');
    await page.send('Emulation.setEmulatedMedia', { media: 'print' });
    expect(await page.evaluate('document.querySelector("#page-guide").offsetWidth')).toBeGreaterThan(0);
    expect(await page.evaluate('document.querySelector("#passport-preview").offsetWidth')).toBe(0);
    expect(page.failures).toEqual([]);
  } finally {
    server.stop(true);
    await chrome.close();
  }
}, 60_000);

async function checkModelChallenges(disableWebGL: boolean) {
  const chrome = await Chrome.launch(path!);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: handleRequest });
  const origin = server.url.origin;
  try {
    const page = await chrome.open(origin + '/quizzes', () => origin);
    const links = await page.evaluate<string[]>('[...document.querySelectorAll(".expeditions a")].map(a => a.href)');
    expect(links).toHaveLength(4);
    if (disableWebGL) {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
          return kind.startsWith('webgl') ? null : getContext.call(this, kind, ...args);
        };
      ` });
    }
    for (const link of links) {
      await page.goto(link);
      await page.waitFor('document.querySelector(".rail-btn") && document.querySelector(".scene-challenge, .stage.show")');
      if (disableWebGL) await page.waitFor('document.documentElement.classList.contains("no-webgl")');
      const length = new URL(link).pathname === '/solar-system' ? 8 : 5;
      const read = () => page.evaluate<string>('document.querySelector(".stage.show #stage-text, .scene-challenge p").textContent');
      for (let i = 0; i < length; i++) {
        const clue = await read();
        const item = questions.find(q => clue.includes(q.prompt));
        expect(item, clue).toBeDefined();
        let selector;
        switch (item!.topic) {
          case 'light': selector = '[data-preset="' + item!.target + '"]'; break;
          case 'seasons': selector = '#picker button:nth-child(' + (Number(item!.target) / 90 + 1) + ')'; break;
          case 'scale': selector = '#stops button:nth-child(' + (SPACE_DATA.PLANET_ORDER.indexOf(item!.target) + 2) + ')'; break;
          case 'planets': selector = '[data-key="' + item!.answer.toLowerCase() + '"]'; break;
          default: throw new Error(clue);
        }
        await page.evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
        expect(await read()).toContain(item!.why);
        await page.evaluate('document.querySelector(".stage.show #stage-next, .scene-challenge button").click()');
      }
      expect(await read()).toContain('stamp');
      if (await page.evaluate('Boolean(document.querySelector(".stage.show"))')) {
        await page.evaluate('document.querySelector("#stage-stop").click();document.querySelector("[data-key=mars]").click()');
        expect(await page.evaluate('location.search')).toBe('?planet=mars');
        await page.reload();
        await page.waitFor('document.querySelector("#info-title").textContent === "Mars"');
        expect(await page.evaluate('document.querySelector(".stage.show")')).toBeNull();
      }
    }
    await page.goto(origin + '/quizzes');
    expect(await page.evaluate('document.querySelector("#count").textContent')).toBe('4 / 6');
    expect(page.failures).toEqual([]);
  } finally {
    server.stop(true);
    await chrome.close();
  }
}

browserTest('all four model challenges accept the study controls and award stamps', () => checkModelChallenges(false), 60_000);
browserTest('all four challenges work without WebGL', () => checkModelChallenges(true), 60_000);
