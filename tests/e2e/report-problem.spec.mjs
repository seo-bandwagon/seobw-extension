// "Report a problem" (1.15.3) in Chromium with the extension loaded: the
// parts no unit test reaches, because they only happen at an extension
// address.
//
// What this verifies:
//   1. A fresh profile: Settings → Report a problem shows the version and
//      the browser line and "No errors recorded."; nothing is stored.
//   2. An error no code caught in an extension page, one in the worker, and
//      a promise nobody caught in the worker are each recorded by the
//      recorder those load by themselves, scrubbed, newest first, and
//      Settings shows them without a reload.
//   3. Until the click, no page of the extension requests anything. The
//      click opens the repository's bug form with exactly the lines shown.
//   4. Unticked, the errors stay out of the address; Forget these errors
//      empties the list.
//   5. About in the popup opens Settings at the section.
//
// Nothing leaves the runner: Chromium's resolver points every host nowhere,
// so the tab the click opens never reaches github.com. Its address is read
// back through chrome.tabs, which reports the address a tab was sent to.

import { test, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTENSION = resolve(__dirname, '..', '..', 'extension');
const VERSION = JSON.parse(readFileSync(resolve(EXTENSION, 'manifest.json'), 'utf8')).version;
const KEY = 'sbwProblemLog';

test('report a problem: recorded in the browser, shown first, sent only by the click', async () => {
  test.setTimeout(120_000);

  const context = await chromium.launchPersistentContext('', {
    headless: false,
    viewport: { width: 900, height: 800 },
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      '--no-sandbox',
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--disable-backgrounding-occluded-windows'
    ]
  });

  // Every http(s) request a page of the extension makes itself.
  const requested = [];
  const watch = (page) => page.on('request', (r) => { if (/^https?:/.test(r.url())) requested.push(r.url()); });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 10_000 });
    const id = new URL(worker.url()).host;
    const stored = () => worker.evaluate(async (k) => (await chrome.storage.local.get(k))[k], KEY);
    // The tabs sent to GitHub, by the address each was sent to; then closed.
    const formTabs = () => worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://github.com/*' })).map((t) => t.pendingUrl || t.url));
    const closeFormTabs = () => worker.evaluate(async () => chrome.tabs.remove((await chrome.tabs.query({ url: 'https://github.com/*' })).map((t) => t.id)));

    const options = await context.newPage();
    watch(options);
    await options.goto(`chrome-extension://${id}/src/options/options.html#report-a-problem`);
    const details = options.locator('#reportDetails');
    const include = options.locator('#reportIncludeErrors');
    const forget = options.locator('#reportForget');

    await test.step('a fresh profile has nothing recorded', async () => {
      await expect(details).toHaveValue(/No errors recorded\.$/);
      const lines = (await details.inputValue()).split('\n');
      expect(lines[0]).toBe(`Extension version: ${VERSION}`);
      expect(lines[1]).toMatch(/^Browser: Chrome package · Mozilla\/5\.0 /);
      expect(lines.slice(2)).toEqual(['', 'No errors recorded.']);
      await expect(include).toBeDisabled();
      await expect(forget).toBeHidden();
      expect(await stored()).toBeUndefined();
    });

    await test.step('errors nothing caught are recorded, scrubbed, where they happened', async () => {
      const popup = await context.newPage();
      watch(popup);
      await popup.goto(`chrome-extension://${id}/src/popup/popup.html`);
      await popup.evaluate(() => {
        setTimeout(() => { throw new Error('page probe for https://client.example/a?q=secret+terms and jo@example.com with sbw_0123456789abcdef'); }, 0);
      });
      await expect.poll(async () => (await stored() || []).length).toBe(1);

      await worker.evaluate(() => { setTimeout(() => { throw new TypeError('worker probe'); }, 0); });
      await expect.poll(async () => (await stored() || []).length).toBe(2);

      await worker.evaluate(() => { Promise.reject(new Error('worker promise probe')); });
      await expect.poll(async () => (await stored() || []).length).toBe(3);

      const log = await stored();
      expect(log.map((e) => e.where)).toEqual(['background', 'background', 'popup']);
      expect(log[0].text).toMatch(/^Error: worker promise probe/);
      expect(log[1].text).toMatch(/^TypeError: worker probe/);
      expect(log[2].text.split('\n')[0]).toBe('Error: page probe for [address removed] and [email removed] with [key removed]');
      expect(JSON.stringify(log)).not.toMatch(/client\.example|secret|jo@|sbw_0123/);

      // The worker keeps running: an error recorded is not an error stopped.
      expect(await worker.evaluate(() => typeof SBW)).toBe('object');
      await popup.close();
    });

    await test.step('Settings shows them without a reload, and nothing was requested', async () => {
      await expect(details).toHaveValue(/Errors the extension recorded:\n\[\d{4}-\d\d-\d\d \d\d:\d\d UTC\] background\nError: worker promise probe/);
      await expect(details).toHaveValue(/\] popup\nError: page probe for \[address removed\]/);
      await expect(include).toBeEnabled();
      await expect(forget).toBeVisible();
      expect(requested).toEqual([]);
    });

    await test.step('the click opens the bug form with exactly the lines shown', async () => {
      const shown = (await details.inputValue()).split('Errors the extension recorded:\n')[1];
      expect(await formTabs()).toEqual([]);
      await options.locator('#reportOpen').click();
      await expect.poll(async () => (await formTabs()).length).toBe(1);
      const u = new URL((await formTabs())[0]);
      expect(u.origin + u.pathname).toBe('https://github.com/seo-bandwagon/seobw-extension/issues/new');
      expect(u.searchParams.get('template')).toBe('bug.yml');
      expect(u.searchParams.get('version')).toBe(VERSION);
      expect(u.searchParams.get('chrome')).toMatch(/^Chrome package · Mozilla\/5\.0 /);
      expect(u.searchParams.get('logs')).toBe(shown);
      // The page itself still requested nothing: the tab did.
      expect(requested).toEqual([]);
      await closeFormTabs();
    });

    await test.step('unticked leaves the errors out; Forget these errors empties the list', async () => {
      await include.uncheck();
      await expect(details).toHaveValue(/Recorded errors left out\.$/);
      await options.locator('#reportOpen').click();
      await expect.poll(async () => (await formTabs()).length).toBe(1);
      expect(new URL((await formTabs())[0]).searchParams.has('logs')).toBe(false);
      await closeFormTabs();

      await forget.click();
      await expect(details).toHaveValue(/No errors recorded\.$/);
      await expect(forget).toBeHidden();
      expect(await stored()).toBeUndefined();
    });

    await test.step('About in the popup opens Settings at the section', async () => {
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${id}/src/popup/popup.html`);
      await popup.locator('#creditsLink').click();
      const [settings] = await Promise.all([context.waitForEvent('page'), popup.locator('#creditsReport').click()]);
      await settings.waitForLoadState('domcontentloaded');
      expect(settings.url()).toBe(`chrome-extension://${id}/src/options/options.html#report-a-problem`);
      await expect(settings.locator('#report-a-problem .section-title')).toHaveText('Report a problem');
      await expect(settings.locator('#report-a-problem')).toBeInViewport();
      await settings.close();
      await popup.close();
    });
  } finally {
    await context.close();
  }
});
