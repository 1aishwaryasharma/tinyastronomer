import { expect, test } from 'bun:test';
import { handleRequest } from './dev-server.ts';
import { Chrome, findChrome } from './tools/chrome.ts';

const path = findChrome();
const browserTest = path || process.env.CI ? test : test.skip;

for (const [width, height] of [[390, 844], [1440, 810]]) {
  browserTest(`Start exploring offers one first observation at ${width}px`, async () => {
    const chrome = await Chrome.launch(path!, {}, { softwareGL: true });
    const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: handleRequest });
    const origin = server.url.origin;
    try {
      const page = await chrome.open('about:blank', () => origin);
      const mobile = width < 820;
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
      if (!mobile) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      const click = (selector: string) => page.evaluate(`document.querySelector('${selector}').click()`);
      const visible = (selector: string) => page.evaluate(`document.querySelector('${selector}').checkVisibility({visibilityProperty:true})`);
      async function start() {
        await page.goto(origin + '/');
        expect(await visible('#loader')).toBe(false);
        await click('#launch-start');
        expect(await page.evaluate('document.querySelector("#loader").textContent')).toContain('Loading the 3D model');
        await page.waitFor('!!document.querySelector("#loader.hidden, #loader.loader-failed")', 'Earth and Moon loaded', 30000);
        expect(await page.evaluate('document.querySelector("#loader.loader-failed")?.innerText')).toBeUndefined();
      }

      await start();
      const description = () => page.evaluate('document.querySelector("#canvas-container canvas").getAttribute("aria-describedby")');
      expect(await description()).toContain('first-observation');
      expect(await visible('#try-daynight')).toBe(true);
      expect(await visible('#explore-freely')).toBe(true);
      expect(await page.evaluate('document.querySelector("#light-info-panel").scrollHeight <= document.querySelector("#light-info-panel").clientHeight')).toBe(true);
      if (mobile) {
        await page.waitFor(`Math.abs(parseFloat(document.documentElement.style.getPropertyValue('--scene-bottom')) -
          document.querySelector('#light-info-panel').getBoundingClientRect().top) <= 1`, 'prompt clears the scene');
        await page.waitFor('!document.body.classList.contains("is-arriving")', 'camera settled', 30000);
        expect(await page.evaluate('document.querySelector("#play-btn").ariaLabel')).toBe('Play simulation');
        await click('#explore-freely');
        expect(await page.evaluate('document.querySelector("#play-btn").ariaLabel')).toBe('Pause simulation');
        expect(await page.evaluate('document.querySelector(".preset-btn.active").dataset.preset')).toBe('free');
        await click('[data-preset=daynight]');
      } else {
        await click('#try-daynight');
      }
      expect(await description()).toBe('scene-description');
      expect(await page.evaluate('document.querySelector(".preset-btn.active").dataset.preset')).toBe('daynight');
      expect(await visible('#daynight-clue')).toBe(true);
      expect(await visible('#info-body')).toBe(false);
      expect(await page.evaluate('document.querySelector("#play-btn").ariaLabel')).toBe(mobile ? 'Pause simulation' : 'Play simulation');
      await click(mobile ? '.mobile-info-toggle' : '#read-daynight');
      expect(await visible('#info-body')).toBe(true);
      if (mobile) {
        await click('.mobile-info-toggle');
        expect(await visible('#daynight-clue')).toBe(true);
      }
      await click('[data-preset=phases]');
      expect(await visible('#daynight-clue')).toBe(false);
      await start();
      expect(await visible('#first-observation')).toBe(false);
      expect(page.failures).toEqual([]);
    } finally {
      server.stop(true);
      await chrome.close();
    }
  }, 90_000);
}
