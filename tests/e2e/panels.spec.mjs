// The popup's "Open side panel" button (openPanel() in src/lib/panels.js), in
// Chromium with the extension loaded: a click opens the one side panel, the
// real one, for the tab the popup was opened over. What Chromium has open is
// read from the worker with runtime.getContexts, and what the panel shows
// from its own document, which another page of the extension can reach
// (extension.getViews). openPanel() calls sidePanel.open() with no await
// between the click and it, so this also shows the click counts as one.
//
// The popup page is opened as a tab behind the page it is for (Playwright
// can't click the toolbar), so it takes that page as its tab, as the real
// popup does. Nothing leaves the runner: example hosts and one saved Google
// page are answered here, every other http(s) request is aborted.

import { test, expect, chromium } from '@playwright/test';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const EXTENSION = path.resolve('extension');
const SERP = readFileSync(path.resolve('tests/fixtures/serp-google-commercial-query.html'), 'utf8');

async function launch() {
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${EXTENSION}`,
      `--load-extension=${EXTENSION}`,
      '--no-sandbox',
      '--host-resolver-rules=MAP * ~NOTFOUND'
    ]
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (!/^https?:$/.test(url.protocol)) return route.continue();
    if (url.hostname === 'www.google.com' && url.pathname === '/search') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: SERP });
    if (url.hostname.endsWith('.example')) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>A page</title><h1>A page</h1>' });
    return route.abort();
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15_000 });
  // The install opens seobandwagon.com's welcome tab, which can take the
  // front from the page under test at any moment; close it first.
  const welcome = () => sw.evaluate(async () => (await chrome.tabs.query({ url: 'https://seobandwagon.com/*' })).map((t) => t.id));
  await expect.poll(welcome).toHaveLength(1);
  await sw.evaluate(async (ids) => chrome.tabs.remove(ids), await welcome());
  return { context, sw, id: new URL(sw.url()).host };
}

// The side panel documents open now. Chromium reports a side panel
// context's tabId as -1 even for a tab's own panel (measured here, Playwright
// 1.64.1's Chromium), so the document is what is compared.
const sidePanels = (sw) => sw.evaluate(async () =>
  (await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] })).map((c) => c.documentUrl));

// Each page in its own browser: a panel left open in a window stays open for
// its next tab, which would read as the second click's result.
for (const [name, address, viewing] of [
  ['an ordinary page', 'https://acme.example/services', 'acme.example/services'],
  ['a Google results page', 'https://www.google.com/search?q=plumbers+near+austin', 'Google results']
]) {
  test(`the popup's Open side panel opens the panel for its tab, in the click: ${name}`, async () => {
    const { context, sw, id } = await launch();
    try {
      const popup = await context.newPage();
      const page = await context.newPage();
      await page.goto(address);
      await page.bringToFront();
      await popup.goto(`chrome-extension://${id}/src/popup/popup.html`);
      const front = await sw.evaluate(async () => (await chrome.tabs.query({ active: true })).map((t) => t.url));
      expect(front).toEqual([address]);

      const button = popup.locator('#openSidePanel');
      await expect(button).toBeVisible();
      await expect(button).toHaveText('Open side panel');
      // The tab the button will use (currentTab is a top-level let of the
      // popup's classic script, so in the page's global scope).
      await expect.poll(() => popup.evaluate(() => currentTab && currentTab.url)).toBe(address);
      expect(await sidePanels(sw)).toEqual([]);
      await button.click();
      await expect.poll(() => sidePanels(sw)).toEqual([`chrome-extension://${id}/src/sidepanel/sidepanel.html`]);

      const header = () => popup.evaluate(() => {
        const view = chrome.extension.getViews().find((v) => v.location.pathname === '/src/sidepanel/sidepanel.html');
        const line = view && view.document.getElementById('spContext');
        return line ? line.innerText : '';
      });
      await expect.poll(header).toContain(viewing);
    } finally {
      await context.close();
    }
  });
}
