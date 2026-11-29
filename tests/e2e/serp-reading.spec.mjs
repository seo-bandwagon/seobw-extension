// Save a rank reading (1.15.0) in a real browser with the extension loaded: the
// saved commercial-query page (and, for page 2, a second saved page), with
// seobandwagon.com's POST /api/v1/keywords/readings and POST /api/v1/keywords
// answered by a stub.
//
// Nothing reaches Google, seobandwagon.com or any other host. Chromium's
// resolver points every host nowhere (--host-resolver-rules); the route answers
// www.google.com/search from disk and the API paths from the stub, and aborts
// everything else. No secrets, no production, no query to Google.
//
// What this verifies, in order:
//   1. No site listed: no Rank reading group, nothing sent.
//   2. A listed site that is on the page: "Save #N for <site>" with N the bar's
//      own position; one that is not: "<site> is not in these N results" and
//      "Save: <site> not in page 1". The popup says the same.
//   3. Signed out of SEO Bandwagon: "Connect free", and no request at all.
//   4. With a key, before the yes: the disclosure names what is sent; "Not now"
//      sends nothing.
//   5. The yes (a real click) is recorded, then one request goes, with exactly
//      the route's fields, never a result's title or another result's address.
//   6. Withdrawing the yes in Options: the page asks again and sends nothing.
//   7. A not-found reading goes with a null position and address.
//   8. Every answer: replaced and kept (200), a key without the scope (403), rate
//      limited, no route yet (404), refused (400), offline, and the 409s, which
//      offer "Add to my keywords" (its own yes) and then Save again.
//   9. Page 2 alone: no save, the page to add is named; with page 1 added, the
//      position is the exact absolute one and `pages` is [1, 2].
//  10. The only requests to seobandwagon.com are the ones above, and none to
//      Google beyond the saved pages.

import { test, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTENSION_PATH = resolve(__dirname, '..', '..', 'extension');
const FIXTURES = resolve(__dirname, '..', 'fixtures');
const KEY = 'sbw_' + '0123456789abcdef'.repeat(3);
const QUERY = 'best crm for nonprofits';
const PAGES = { 0: 'serp-google-commercial-query.html', 10: 'serp-google-goto-links.html' };
const SITE = 'givebutter.com';
const ABSENT = 'absent.example';
const FIELDS = ['keyword', 'gl', 'hl', 'domain', 'found', 'position', 'url', 'pages', 'capturedAt', 'placeName', 'signedInToGoogle'];

const searchUrl = (start) => `https://www.google.com/search?q=${QUERY.replace(/ /g, '+')}${start ? `&start=${start}` : ''}`;

test('rank reading: the group, the yes, the one request, every answer, page 2', async () => {
  test.setTimeout(240_000);
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    viewport: { width: 1280, height: 900 },
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-sandbox',
      '--host-resolver-rules=MAP * ~NOTFOUND'
    ]
  });

  const readingCalls = []; // { body, auth } sent to /v1/keywords/readings
  const addCalls = [];     // bodies sent to /v1/keywords
  const siteCalls = [];    // every request to seobandwagon.com's API
  const googleOther = [];
  const other = [];
  let mode = 'saved';
  let addMode = 'added';
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname === 'www.google.com' && url.pathname === '/search' && url.searchParams.get('q') === QUERY) {
      const file = PAGES[Number(url.searchParams.get('start') || 0)];
      if (file) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: readFileSync(resolve(FIXTURES, file)) });
    }
    const json = (status, data, headers) => route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(data) });
    if (url.origin === 'https://seobandwagon.com' && url.pathname.startsWith('/api/v1/')) {
      siteCalls.push(`${req.method()} ${url.pathname}`);
      if (url.pathname === '/api/v1/me') return json(200, { email: 'owner@example.com', scopes: ['captures', 'serp', 'keywords', 'readings'] });
      if (url.pathname === '/api/v1/keywords/readings') {
        readingCalls.push({ body: JSON.parse(req.postData() || '{}'), auth: req.headers().authorization });
        if (mode === 'offline') return route.abort('internetdisconnected');
        if (mode === 'replaced') return json(200, { status: 'replaced', trackerId: 'trk_1', keyword: QUERY, date: '2026-11-29', found: true, position: 1 });
        if (mode === 'kept') return json(200, { status: 'kept', trackerId: 'trk_1', keyword: QUERY, date: '2026-11-29', found: true, position: 1 });
        if (mode === 'forbidden') return json(403, { error: 'insufficient_scope', required: 'readings' });
        if (mode === 'rate_limited') return json(429, { error: 'rate_limited' }, { 'Retry-After': '30' });
        if (mode === 'no_route') return json(404, { error: 'not_found' });
        if (mode === 'invalid') return json(400, { error: 'invalid', details: { position: 'must be 1 or more' } });
        if (mode === 'not_tracked') return json(409, { error: 'not_tracked', trackerId: 'trk_9', keyword: QUERY, message: 'This site is tracked, but not for this search.' });
        if (mode === 'no_tracker') return json(409, { error: 'no_tracker', message: 'You have no rank tracker for this site in this country and language.' });
        return json(201, { id: 'rd_1' });
      }
      if (url.pathname === '/api/v1/keywords') {
        addCalls.push(JSON.parse(req.postData() || '{}'));
        if (addMode === 'added') return json(201, { trackerId: 'trk_1' });
        return json(409, { error: 'no_tracker' });
      }
      return route.abort();
    }
    if (!/^https?:$/.test(url.protocol)) return route.continue();
    if (/(^|\.)google\./.test(url.hostname)) googleOther.push(url.href);
    other.push(url.href);
    return route.abort();
  });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 10_000 });
    const id = new URL(worker.url()).host;
    const page = await context.newPage();
    const group = page.locator('.sbw-serp-tools [data-group="reading"]');
    const bars = page.locator('.sbw-serp-bar');
    const rowFor = (site) => group.locator(`.sbw-reading-site[data-site="${site}"]`);
    const statusOf = (site) => rowFor(site).locator('[data-role="reading-status"]');
    const save = (site) => rowFor(site).locator('[data-role="reading-save"]');
    const setSites = (ownSites) => worker.evaluate((ownSites) => chrome.storage.local.get('serpSettings')
      .then(({ serpSettings }) => chrome.storage.local.set({ serpSettings: Object.assign({}, serpSettings, { ownSites }) })), ownSites);
    const open = async (start) => {
      await page.goto(searchUrl(start), { waitUntil: 'load' });
      await expect(bars.first()).toBeVisible();
    };
    const consent = () => worker.evaluate(() => chrome.storage.local.get('sbwConsent').then((r) => r.sbwConsent || {}));

    await test.step('no site listed: no Rank reading group, nothing sent', async () => {
      await open();
      await expect(group).toBeHidden();
      expect(siteCalls).toEqual([]);
    });

    let position;
    let resultCount;
    await test.step('a listed site on the page and one that is not', async () => {
      await setSites([SITE, ABSENT]);
      await open();
      await expect(group).toBeVisible();
      position = Number((await page.locator(`.sbw-serp-bar[data-domain="${SITE}"] .sbw-serp-pos`).first().textContent()).replace('#', ''));
      expect(position).toBeGreaterThan(0);
      resultCount = await bars.count();
      await expect(save(SITE)).toHaveText(`Save #${position} for ${SITE}`);
      await expect(rowFor(ABSENT).locator('[data-role="reading-line"]')).toHaveText(`${ABSENT} is not in these ${resultCount} results.`);
      await expect(save(ABSENT)).toHaveText(`Save: ${ABSENT} not in page 1`);
      await expect(group).toContainText('apart from your rank tracker’s own checks');
      // Position and the bar are what they were.
      await expect(page.locator(`.sbw-serp-bar[data-domain="${SITE}"]`).first().locator('.sbw-serp-own')).toHaveText('Your site');
    });

    await test.step('the popup says the same, for the site that is not there', async () => {
      const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.google.com/search*' }))[0].id);
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${id}/src/popup/popup.html`);
      await popup.evaluate(async (tabId) => {
        const tab = await chrome.tabs.get(tabId);
        await globalThis.SBWSerpPanel.render(document.getElementById('content'), tab);
      }, tabId);
      await expect(popup.locator('#serpFeatures')).toContainText(`${ABSENT} is not in these ${resultCount} results.`);
      await expect(popup.locator('#serpFeatures')).toContainText(`Your sites in these results: #${position}.`);
      await popup.close();
    });

    await test.step('signed out of SEO Bandwagon: "Connect free", and no request at all', async () => {
      await save(SITE).click();
      await expect(statusOf(SITE)).toContainText('Connect free to save readings.');
      await expect(rowFor(SITE).getByRole('button', { name: 'Connect free' })).toBeVisible();
      expect(siteCalls).toEqual([]);
    });

    await test.step('with a key, before the yes: the disclosure names what is sent; "Not now" sends nothing', async () => {
      await worker.evaluate((key) => chrome.storage.sync.set({ apiKey: key }), KEY);
      await open();
      await save(SITE).click();
      const d = group.locator('[data-role="reading-disclosure"]');
      await expect(d).toContainText('Save rank readings to your account?');
      await expect(d).toContainText('the words of that search');
      await expect(d).toContainText('the place Google lists for the search');
      await expect(d).toContainText('Never another result’s address, title or snippet');
      await expect(d.locator('[data-role="reading-yes"]')).toBeFocused();
      await d.getByRole('button', { name: 'Not now' }).click();
      await expect(statusOf(SITE)).toHaveText('Nothing was sent.');
      expect(readingCalls).toEqual([]);
      expect((await consent()).rankReading).toBeUndefined();
    });

    await test.step('the yes: recorded, then one request with exactly the route\'s fields', async () => {
      await save(SITE).click();
      await group.getByRole('button', { name: 'Yes, save this reading' }).click();
      await expect(statusOf(SITE)).toContainText(`Saved: #${position} for ${SITE}, as your own reading for this place, not as your rank tracker’s check.`);
      expect((await consent()).rankReading).toMatchObject({ version: 1 });
      expect((await consent()).serpFigures).toBeUndefined();
      expect((await consent()).keywordData).toBeUndefined();
      expect(readingCalls).toHaveLength(1);
      const { body, auth } = readingCalls[0];
      expect(auth).toBe(`Bearer ${KEY}`);
      expect(Object.keys(body).every((k) => FIELDS.includes(k))).toBe(true);
      for (const k of ['keyword', 'domain', 'found', 'position', 'url', 'pages', 'capturedAt', 'placeName', 'signedInToGoogle']) expect(k in body).toBe(true);
      expect(body).toMatchObject({ keyword: QUERY, domain: SITE, found: true, position, pages: [1] });
      expect(body.url).toMatch(/^https:\/\/([a-z0-9-]+\.)*givebutter\.com\//);
      expect(new Date(body.capturedAt).toISOString()).toBe(body.capturedAt);
      expect(['boolean', 'object']).toContain(typeof body.signedInToGoogle);
      // Never a result's title or snippet, or another result's address.
      const titles = await page.locator('h3').allTextContents();
      titles.filter((t) => t.length > 12).forEach((t) => expect(JSON.stringify(body)).not.toContain(t));
      expect(JSON.stringify(body)).not.toMatch(/reddit\.com|virtuous\.org|salesforce\.com/);
      await expect(save(SITE)).toHaveText('Saved');
      await expect(save(SITE)).toBeDisabled();
    });

    await test.step('Options shows the yes; stopping it makes the page ask again, and sends nothing', async () => {
      const options = await context.newPage();
      await options.goto(`chrome-extension://${id}/src/options/options.html#rank-reading`);
      await expect(options.locator('#rrConsentStatus')).toContainText('a reading is sent only when you click Save');
      await options.locator('#rrConsentWithdraw').click();
      await expect(options.locator('#rrConsentStatus')).toHaveText('Not turned on: no reading is sent.');
      await page.bringToFront();
      await open();
      await save(SITE).click();
      await expect(group.locator('[data-role="reading-disclosure"]')).toBeVisible();
      expect(readingCalls).toHaveLength(1);
      // The yes given in Options closes the disclosure; the click on Save is still the person's.
      await options.bringToFront();
      await options.locator('#rrConsentAccept').click();
      await expect(options.locator('#rrConsentStatus')).toContainText('a reading is sent only when you click Save');
      await options.close();
      await expect(statusOf(SITE)).toHaveText('Saving readings is on. Click Save to save this one.');
      expect(readingCalls).toHaveLength(1);
    });

    await test.step('a site that is not in the results is saved as not found: no position, no address', async () => {
      await save(ABSENT).click();
      await expect(statusOf(ABSENT)).toContainText(`Saved: ${ABSENT} not in page 1,`);
      const { body } = readingCalls.at(-1);
      expect(body).toMatchObject({ domain: ABSENT, found: false, position: null, url: null, pages: [1] });
      expect(readingCalls).toHaveLength(2);
    });

    await test.step('replaced the same UTC day (200 `replaced`)', async () => {
      mode = 'replaced';
      await open();
      await save(SITE).click();
      await expect(statusOf(SITE)).toContainText(`Saved again: today’s earlier reading is replaced with #${position} for ${SITE}.`);
    });

    await test.step('kept (200): a newer reading for the day is already saved, and the button is done', async () => {
      mode = 'kept';
      await open();
      await save(SITE).click();
      await expect(statusOf(SITE)).toContainText('A newer reading for this search is already saved for today, so this older one was not kept.');
      await expect(save(SITE)).toHaveText('Saved');
    });

    for (const [name, answer, words] of [
      ['forbidden', 'forbidden', 'Reconnect to save readings: your key was made before readings existed.'],
      ['rate_limited', 'rate_limited', 'Too many requests in a minute. Try again shortly.'],
      ['no_route', 'no_route', 'Saving readings is not available on SEO Bandwagon yet. Nothing was saved.'],
      ['invalid', 'invalid', 'SEO Bandwagon could not take this reading. Nothing was saved.'],
      ['offline', 'offline', 'Offline: the reading was not saved.']
    ]) {
      await test.step(`${name}: says so in words, and Save stays`, async () => {
        mode = answer;
        await open();
        await save(SITE).click();
        await expect(statusOf(SITE)).toContainText(words);
        await expect(save(SITE)).toBeEnabled();
      });
    }

    await test.step('409 not_tracked: "Add to my keywords" needs its own yes, then Save again', async () => {
      mode = 'not_tracked';
      await open();
      await save(SITE).click();
      await expect(statusOf(SITE)).toContainText('This search is not in your rank tracker yet. Add it, then save the reading again.');
      await rowFor(SITE).getByRole('button', { name: 'Add to my keywords' }).click();
      await expect(statusOf(SITE)).toContainText('Adding keywords needs keyword data turned on');
      expect(addCalls).toEqual([]);
      // Keyword data's own yes, as Options records it.
      await worker.evaluate(() => globalThis.SBWConsent.accept('keywordData'));
      await rowFor(SITE).getByRole('button', { name: 'Add to my keywords' }).click();
      await expect(statusOf(SITE)).toHaveText('Added to your rank tracker. Save the reading again.');
      expect(addCalls).toHaveLength(1);
      // The 409 named the tracker: the add goes to it without asking which.
      expect(addCalls[0]).toMatchObject({ keyword: QUERY, trackerId: 'trk_9' });
      const before = readingCalls.length;
      mode = 'saved';
      await save(SITE).click();
      await expect(statusOf(SITE)).toContainText('Saved:');
      expect(readingCalls.length).toBe(before + 1);
    });

    await test.step('409 no_tracker: a link to making one', async () => {
      mode = 'no_tracker';
      await open();
      await save(SITE).click();
      await expect(statusOf(SITE)).toContainText('You have no rank tracker for this site in this country and language. Add the site on your dashboard, then save the reading again.');
      await rowFor(SITE).getByRole('button', { name: 'Add the site on your dashboard' }).click();
      // The tab is the dashboard's (read from the browser: whether a route sees an
      // extension-opened tab's navigation depends on the Chromium build).
      await expect.poll(() => worker.evaluate(async () => (await chrome.tabs.query({})).some((t) => /seobandwagon\.com\/dashboard\/rank-tracker/.test(t.url || t.pendingUrl || '')))).toBe(true);
      mode = 'saved';
    });

    await test.step('page 2 alone: no save, and the page to add is named', async () => {
      await open(10);
      const first = (await page.locator('.sbw-serp-bar').first().getAttribute('data-domain'));
      await setSites([first]);
      await expect(rowFor(first)).toBeVisible();
      await expect(save(first)).toHaveCount(0);
      await expect(rowFor(first).locator('[data-role="reading-blocked"]')).toHaveText('Add page 1 to save a reading, so the position is exact.');
      // Page 1 added with Collect (a click per page), then page 2 again.
      await open();
      await page.getByRole('button', { name: 'Add page 1' }).click();
      await expect(page.locator('[data-role="collect-line"]')).toContainText('Page 1 added');
      await open(10);
      await expect(save(first)).toBeVisible();
      const label = await save(first).textContent();
      const m = /^Save #(\d+) for /.exec(label);
      expect(m).not.toBeNull();
      const exact = Number(m[1]);
      expect(exact).toBeGreaterThan(resultCount - 1);
      await save(first).click();
      await expect(statusOf(first)).toContainText(`Saved: #${exact} for ${first}`);
      expect(readingCalls.at(-1).body).toMatchObject({ domain: first, found: true, position: exact, pages: [1, 2] });
    });

    // Never a request to Google beyond the saved pages, and nothing else went
    // to seobandwagon.com but the routes above.
    expect(googleOther.filter((u) => /\/(search|goto|url)\?/.test(new URL(u).pathname + '?'))).toEqual([]);
    expect([...new Set(siteCalls)].sort()).toEqual(['GET /api/v1/me', 'POST /api/v1/keywords', 'POST /api/v1/keywords/readings'].filter((c) => siteCalls.includes(c)).sort());
    expect(siteCalls.filter((c) => !/^(GET \/api\/v1\/me|POST \/api\/v1\/keywords(\/readings)?)$/.test(c))).toEqual([]);
    expect(other.filter((u) => /seobandwagon\.com/.test(u) && !/\/seo-chrome-extension\/welcome|\/dashboard\/(rank-tracker|api-keys)/.test(u))).toEqual([]);
  } finally {
    await context.close();
  }
});
