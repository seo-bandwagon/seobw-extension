// 1.21.0 in a real browser with the extension loaded: the Query filters menu
// and Copy query on Search Console, and the icons on Bing Webmaster Tools'
// keywords. 1.22.0: Add to rank tracker on both. Nothing reaches Google, Bing or seobandwagon.com: the resolver
// points every host nowhere and the route answers with stand-in pages, whose
// markup and Content-Security-Policy are like the real ones.
//
// The copy's manifest holds https://www.bing.com/*, because a test can't
// answer the browser's own question (as in bing-ai.spec.mjs).

import { test, expect, chromium } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CSP = { 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; require-trusted-types-for 'script'" };
const GSC = `<!doctype html><html lang="en"><title>Search Console</title><body>
  <div><div style="display:flex"><div role="tablist" style="display:flex;overflow:hidden"><div role="tab" aria-selected="true">Queries</div><div role="tab" aria-selected="false">Pages</div></div></div>
  <table><thead><tr><th>Top queries</th><th>Clicks</th></tr></thead><tbody>
  <tr><td>17536: rank tracking for local web search</td><td>0</td></tr><tr><td>plumber tacoma</td><td>500</td></tr></tbody></table></div></body></html>`;
const BING = `<!doctype html><html lang="en"><title>Search Performance</title><body>
  <div role="tablist"><button role="tab" aria-selected="true">Keywords</button><button role="tab" aria-selected="false">Pages</button></div>
  <div role="row"><div role="rowheader" style="display:flex;overflow:hidden;white-space:nowrap;width:444px"><button style="display:block;overflow:hidden">seo periodic table</button></div><div role="rowheader">9</div></div>
  <script>const t=document.querySelectorAll('[role=tab]');t.forEach((x,i)=>x.onclick=()=>t.forEach((y,j)=>y.setAttribute('aria-selected',String(i===j))));</script></body></html>`;
const REPORT = 'https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Aexample.com&breakdown=query&num_of_days=28';
const SHOTS = process.env.SBW_SHOTS; // a folder for pictures, when wanted

test('query filters and copy on Search Console, and the icons on Bing', async () => {
  test.setTimeout(120_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbw-qf-'));
  const copy = path.join(dir, 'extension');
  fs.cpSync(path.resolve('extension'), copy, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(copy, 'manifest.json'), 'utf8'));
  manifest.host_permissions.push('https://www.bing.com/*');
  fs.writeFileSync(path.join(copy, 'manifest.json'), JSON.stringify(manifest));
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    viewport: { width: 1100, height: 760 },
    args: [`--disable-extensions-except=${copy}`, `--load-extension=${copy}`, '--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND']
  });
  context.setDefaultTimeout(10_000);
  const searches = [];
  const site = []; // what seobandwagon.com was asked
  const market = 'United States · English · desktop';
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const page = (body) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers: CSP, body });
    if (!/^https?:$/.test(url.protocol)) return route.continue();
    if (url.hostname === 'search.google.com') return page(GSC);
    if (url.hostname === 'www.bing.com' && url.pathname.startsWith('/webmasters/')) return page(BING);
    if (url.pathname === '/search') { searches.push(url.href); return page('<!doctype html><title>Results</title>'); }
    if (url.pathname === '/api/extension/progress') {
      site.push('trackers');
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rankTracking: { trackers: [{ id: 't-other', domain: 'other.test', market }, { id: 't-example', domain: 'example.com', market }], movers: [], drops: [] }, clientAudits: [], tasks: [] }) });
    }
    if (url.pathname === '/api/v1/keywords') {
      const body = JSON.parse(route.request().postData());
      site.push(body);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(body) });
    }
    return route.abort();
  });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15_000 });
    const id = new URL(worker.url()).host;
    const page = await context.newPage();
    // What was copied, as a paste gives it.
    const pasted = async () => {
      const pad = await context.newPage();
      await pad.setContent('<textarea></textarea>');
      await pad.focus('textarea');
      await pad.keyboard.press('ControlOrMeta+V');
      const text = await pad.inputValue('textarea');
      await pad.close();
      return text;
    };
    const query = () => new URL(page.url()).searchParams.get('query');

    await test.step('Search Console: a filter opens the same report', async () => {
      await page.goto(REPORT);
      await page.getByRole('button', { name: 'Query filters' }).click();
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'gsc-menu.png') });
      await page.getByRole('button', { name: 'Hide bot queries' }).click();
      await page.waitForURL(/query=_/);
      expect(query()).toBe('_^\\d+:');
      expect(new URL(page.url()).searchParams.get('num_of_days')).toBe('28');
      await expect(page.getByText('Bot queries: hidden')).toBeVisible();
    });

    await test.step('a saved regex is there after a reload', async () => {
      await page.getByRole('button', { name: 'Query filters' }).click();
      await page.getByRole('button', { name: '+ Save a regex' }).click();
      await page.getByLabel('Name', { exact: true }).fill('My brand');
      await page.getByLabel('Regex', { exact: true }).fill('seo ?bandwagon');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.getByRole('button', { name: 'Show My brand' }).click();
      await page.waitForURL(/query=~/);
      expect(query()).toBe('~seo ?bandwagon');
      await expect(page.getByText('My brand: shown')).toBeVisible();
      await page.getByRole('button', { name: 'Clear' }).click();
      await page.waitForURL((u) => !u.searchParams.has('query'));
    });

    await test.step('Copy query copies the query alone', async () => {
      await page.locator('tr', { hasText: 'plumber tacoma' }).getByRole('button', { name: 'Copy query' }).click();
      await expect(page.getByText('Copied')).toBeVisible();
      expect(await pasted()).toBe('plumber tacoma');
    });

    const note = page.locator('.seo-bw-track-note');
    await test.step('Add to rank tracker: no account, then one yes, then this site’s tracker', async () => {
      const add = page.locator('tr', { hasText: 'plumber tacoma' }).getByRole('button', { name: 'Add to rank tracker' });
      await add.evaluate((el) => el.click()); // a script's click, not a person's
      await page.waitForTimeout(300);
      await expect(note).toHaveCount(0);
      await add.click();
      await expect(note).toContainText('Connect free');
      await worker.evaluate((key) => chrome.storage.sync.set({ apiKey: key }), 'sbw_' + '0123456789abcdef'.repeat(3));
      await add.click();
      await expect(note).toContainText('This sends the query to your SEO Bandwagon account');
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'track-ask.png') });
      expect(site).toEqual([]);
      await note.getByRole('button', { name: 'Add to rank tracker' }).click();
      await expect(note).toContainText(`“plumber tacoma” added to example.com (${market}).`);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'track-added.png') });
      expect(site).toEqual(['trackers', { keyword: 'plumber tacoma', trackerId: 't-example' }]);
    });

    const bing = await context.newPage();
    const icons = bing.locator('.seo-bw-gsc-actions');
    await test.step('Bing: nothing until it is turned on in Settings, then in the open tab', async () => {
      await bing.goto('https://www.bing.com/webmasters/searchperf?siteUrl=https://example.com/');
      await bing.waitForTimeout(500);
      await expect(icons).toHaveCount(0);
      const options = await context.newPage();
      await options.goto(`chrome-extension://${id}/src/options/options.html`);
      await options.click('#bingQueriesOn');
      await expect(options.locator('#bingQueriesStatus')).toHaveText('On.');
      if (SHOTS) await options.locator('#bing-queries').screenshot({ path: path.join(SHOTS, 'bing-card.png') });
      await expect(icons).toHaveCount(1);

      await bing.bringToFront();
      if (SHOTS) await bing.screenshot({ path: path.join(SHOTS, 'bing-row.png') });
      await bing.getByRole('button', { name: 'Copy query' }).click();
      await expect(bing.getByText('Copied')).toBeVisible();
      expect(await pasted()).toBe('seo periodic table');
      const [opened] = await Promise.all([context.waitForEvent('page'), bing.getByRole('button', { name: 'Open in Bing', exact: true }).click()]);
      await expect.poll(() => searches).toEqual(['https://www.bing.com/search?q=seo+periodic+table']);
      await opened.close();

      await bing.getByRole('button', { name: 'Add to rank tracker' }).click();
      await expect(bing.locator('.seo-bw-track-note')).toContainText('“seo periodic table” added to example.com');
      if (SHOTS) await bing.screenshot({ path: path.join(SHOTS, 'track-bing.png') });
      expect(site.at(-1)).toEqual({ keyword: 'seo periodic table', trackerId: 't-example' });

      await bing.getByRole('tab', { name: 'Pages' }).click();
      await expect(icons).toHaveCount(0);
      await bing.getByRole('tab', { name: 'Keywords' }).click();
      await expect(icons).toHaveCount(1);
      await options.click('#bingQueriesOff');
      await expect(icons).toHaveCount(0);
    });
  } finally {
    await context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
