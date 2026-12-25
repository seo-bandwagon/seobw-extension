// Saving Bing AI files in a real browser with the extension loaded: a made-up
// page (tests/fixtures/bing-ai-performance.html) at Bing's address, which
// makes its CSV files the way Bing's does, and seobandwagon.com's
// POST /api/v1/bing/ai-reports answered by a stub.
//
// Nothing reaches Bing, seobandwagon.com or any other host: the resolver
// points every host nowhere, and the route answers the page and the stub and
// aborts everything else.
//
// The copy's manifest holds https://www.bing.com/*, because a test can't
// answer the browser's own question. In the shipped manifest it is optional
// and asked for on the click (tests/unit/bing-access.test.js); the question
// itself is checked by hand (MANUAL_SMOKE_TEST.md).

import { test, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTENSION = resolve(__dirname, '..', '..', 'extension');
const PAGE = readFileSync(resolve(__dirname, '..', 'fixtures', 'bing-ai-performance.html'), 'utf8');
const KEY = 'sbw_' + '0123456789abcdef'.repeat(3);
const HOME = 'https://www.bing.com/webmasters/home';
const SHOTS = process.env.SBW_SHOTS; // a folder for pictures of the panel, when wanted

test('Bing AI files: off until the yes, one row per file, one request per click on Save', async () => {
  test.setTimeout(120_000);
  const copy = mkdtempSync(join(tmpdir(), 'sbw-ext-'));
  cpSync(EXTENSION, copy, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(copy, 'manifest.json'), 'utf8'));
  manifest.host_permissions = [...manifest.host_permissions, 'https://www.bing.com/*'];
  writeFileSync(join(copy, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const context = await chromium.launchPersistentContext('', {
    headless: false,
    acceptDownloads: true,
    ...(process.env.SBW_CHROME ? { executablePath: process.env.SBW_CHROME } : {}),
    args: [
      ...(process.env.SBW_HEADLESS ? ['--headless=new'] : []),
      `--disable-extensions-except=${copy}`, `--load-extension=${copy}`, '--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND'
    ]
  });

  const saves = [];
  const bing = [];
  const site = [];
  let answer = null;
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (!/^https?:$/.test(url.protocol)) return route.continue();
    if (url.hostname === 'www.bing.com') {
      bing.push(url.pathname);
      if (!url.pathname.startsWith('/webmasters/')) return route.abort();
      return route.fulfill({
        status: 200, contentType: 'text/html; charset=utf-8', body: PAGE,
        headers: { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'none'; connect-src 'none'" }
      });
    }
    if (url.origin === 'https://seobandwagon.com' && url.pathname === '/api/v1/bing/ai-reports') {
      saves.push({ method: req.method(), auth: req.headers().authorization, body: JSON.parse(req.postData()) });
      const [status, data] = answer || [201, { status: 'saved', id: 'f1', kind: 'days', site: 'example.com', from: '2026-12-01', to: '2026-12-02', rows: 2, citations: 8 }];
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    }
    if (url.origin === 'https://seobandwagon.com') site.push(url.pathname + url.search);
    return route.abort();
  });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 10_000 });
    const id = new URL(worker.url()).host;
    const registered = () => worker.evaluate(() => chrome.scripting.getRegisteredContentScripts().then((l) => l.map((s) => s.id)));
    await worker.evaluate((key) => chrome.storage.sync.set({ apiKey: key }), KEY);

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const rows = page.locator('#sbw-bing-ai .row');
    const download = async (button) => {
      const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
      return file.suggestedFilename();
    };

    await test.step('off: nothing of ours runs on Bing, and a download shows nothing', async () => {
      await page.goto(HOME);
      await page.click('#toAi');
      expect(await registered()).not.toContain('sbw-bing-ai');
      expect(await download('#days')).toBe('example.com_AIPerformanceOverviewStats_12_23_2026.csv');
      await page.waitForTimeout(500);
      await expect(page.locator('#sbw-bing-ai')).toHaveCount(0);
      await page.click('#toHome');
    });

    const options = await context.newPage();
    await test.step('turned on in Settings, it reaches the Bing tab already open', async () => {
      await options.goto(`chrome-extension://${id}/src/options/options.html#bing-ai`);
      await expect(options.locator('#bingStatus')).toHaveText('Not turned on: no file is sent.');
      await options.click('#bingAccept');
      await expect(options.locator('#bingStatus')).toContainText('a file is sent only when you click Save.');
      await expect.poll(registered).toContain('sbw-bing-ai');
      if (SHOTS) await options.locator('#bing-ai').screenshot({ path: join(SHOTS, 'settings-on.png') });
      await page.bringToFront();
    });

    await test.step('the daily file: the browser still saves it, and Save is one request', async () => {
      await download('#days'); // still on Home
      await page.waitForTimeout(300);
      await expect(rows).toHaveCount(0);
      await page.click('#toAi');
      expect(await download('#days')).toBe('example.com_AIPerformanceOverviewStats_12_23_2026.csv');
      await expect(rows).toHaveCount(1);
      expect(await rows.first().evaluate((el) => getComputedStyle(el.closest('.panel')).position)).toBe('fixed');
      expect(saves).toEqual([]);
      // A page script's click is not the person's.
      await page.evaluate(() => [...document.getElementById('sbw-bing-ai').shadowRoot.querySelectorAll('button')].find((b) => b.textContent === 'Save').click());
      await page.waitForTimeout(300);
      expect(saves).toEqual([]);
      await rows.first().getByRole('button', { name: 'Save' }).click();
      await expect(rows.first()).toContainText('Saved. 8 citations.');
      expect(saves).toEqual([{
        method: 'POST', auth: `Bearer ${KEY}`, body: {
          text: '"Date","Citations","Cited Pages"\n"12/1/2026 12:00:00 AM","3","2"\n"12/2/2026 12:00:00 AM","5","1"\n',
          site: 'example.com', fileName: 'example.com_AIPerformanceOverviewStats_12_23_2026.csv'
        }
      }]);
    });

    await test.step('the pages file waits for its dates; a refusal shows the site’s own reason', async () => {
      await download('#pages');
      await expect(rows).toHaveCount(2);
      const save = rows.first().getByRole('button', { name: 'Save', exact: true });
      await expect(save).toBeDisabled();
      for (const scheme of SHOTS ? ['dark', 'light'] : []) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.locator('#sbw-bing-ai .panel').screenshot({ path: join(SHOTS, `panel-${scheme}.png`) });
      }
      await rows.first().getByRole('button', { name: '30 D' }).click();
      answer = [422, { error: 'invalid_file', problem: 'wrong_site', message: 'The pages in this file are on example.net, not example.com.' }];
      await save.click();
      await expect(rows.first()).toContainText('The pages in this file are on example.net, not example.com.');
      expect(saves[1].body.period).toEqual({ preset: '30d' });
      expect(Object.keys(saves[1].body).sort()).toEqual(['fileName', 'period', 'site', 'text']);
    });

    await test.step('a panel still open after moving to another Bing page saves', async () => {
      answer = null;
      await download('#days');
      await page.click('#toHome');
      await rows.first().getByRole('button', { name: 'Save', exact: true }).click();
      await expect(rows.first()).toContainText('Saved. 8 citations.');
      await page.click('#toAi');
    });

    await test.step('Open AI Search opens the site’s own page', async () => {
      const [tab] = await Promise.all([context.waitForEvent('page'), rows.first().getByRole('button', { name: 'Open AI Search' }).click()]);
      await expect.poll(() => site.some((s) => s.startsWith('/dashboard/ai-search/?bing=example.com&utm_source=chrome_extension&utm_medium=extension&utm_campaign=bing_panel'))).toBe(true);
      await tab.close();
    });

    await test.step('turned off with a panel open: Save sends nothing and says so', async () => {
      await download('#days');
      await expect(rows).toHaveCount(4);
      await options.click('#bingWithdraw');
      await expect(options.locator('#bingStatus')).toHaveText('Not turned on: no file is sent.');
      await expect.poll(registered).not.toContain('sbw-bing-ai');
      const before = saves.length;
      await page.bringToFront();
      await rows.first().getByRole('button', { name: 'Save', exact: true }).click();
      await expect(rows.first()).toContainText('Saving Bing files is turned off.');
      expect(saves).toHaveLength(before);
      await download('#searches');
      await page.waitForTimeout(300);
      await expect(rows).toHaveCount(4);
    });

    await test.step('turned on again, the same tab works with no reload', async () => {
      await options.bringToFront();
      await options.click('#bingAccept');
      await expect.poll(registered).toContain('sbw-bing-ai');
      await page.bringToFront();
      await download('#days');
      await expect(rows).toHaveCount(5);
      await expect(page.locator('#sbw-bing-ai')).toHaveCount(1);
    });

    // The one page load, and nothing else, ever.
    expect(bing.filter((p) => p !== '/favicon.ico')).toEqual(['/webmasters/home']);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    rmSync(copy, { recursive: true, force: true });
  }
});
