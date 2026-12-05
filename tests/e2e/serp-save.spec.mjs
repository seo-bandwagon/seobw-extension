// Save results (1.16.0) in a real browser with the extension loaded: the saved
// commercial-query page (and, for page 2, a second saved page), with
// seobandwagon.com's POST /api/v1/serp/pages and POST /api/v1/keywords answered
// by a stub.
//
// Nothing reaches Google, seobandwagon.com or any other host. Chromium's
// resolver points every host nowhere (--host-resolver-rules); the route answers
// www.google.com/search from disk and the API paths from the stub, and aborts
// everything else. No secrets, no production, no query to Google.
//
// What this verifies, in order:
//   1. No site listed in Options: the Save results group shows anyway, and
//      nothing is sent.
//   2. Signed out of SEO Bandwagon: "Connect free to save results.", and no
//      request at all.
//   3. With a key, before the yes: the disclosure names what is sent; "Not
//      now" sends nothing.
//   4. The yes (a real click) is recorded as version 2, then exactly ONE
//      request goes, with exactly the contract's fields (every key of the
//      body is walked against the schema), a 64-hex captureId and the key.
//   5. Every answer: saved with a site line, already (200), no route yet (404).
//   6. Options shows the yes; stopping it makes the page ask again.
//   7. Page 2 added with Collect, then Save on page 2: "Save pages 1 to 2",
//      the body's pages are [1, 2] and page 2's absolute numbers continue.
//   8. A site that is not in the rank tracker: "Add to my keywords", then Save
//      again answers "This page was already saved."
//   9. The only requests to seobandwagon.com are the ones above, and none to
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

// The contract (src/lib/serp-page.js), key by key.
const TOP = ['recordVersion', 'captureId', 'query', 'gl', 'hl', 'googleHost', 'resultFilter', 'pageLanguage', 'placeName', 'placeSource', 'signedInToGoogle', 'extensionVersion', 'pages'];
const TOP_REQUIRED = ['recordVersion', 'captureId', 'query', 'googleHost', 'resultFilter', 'placeName', 'placeSource', 'signedInToGoogle', 'extensionVersion', 'pages'];
const PAGE_KEYS = ['page', 'start', 'capturedAt', 'resultStats', 'organic', 'ads', 'localPack', 'aiOverview', 'featuredSnippet', 'peopleAlsoAsk', 'relatedSearches', 'features'];
const ORGANIC_KEYS = ['position', 'absolute', 'pagePosition', 'url', 'urlKnown', 'domain', 'title', 'snippet', 'date', 'siteName', 'displayUrl', 'breadcrumb', 'rating', 'type'];
const AD_KEYS = ['block', 'rank', 'domain', 'displayUrl', 'url', 'title', 'description'];
const PACK_KEYS = ['rank', 'name', 'placeId', 'rating', 'reviews', 'category', 'website', 'domain', 'sponsored'];
const AI_KEYS = ['state', 'text', 'redirectCount', 'sources'];
const SOURCE_KEYS = ['url', 'domain', 'title', 'read'];
const SNIPPET_KEYS = ['url', 'domain', 'title'];

// Every object in the body has only the keys its place allows.
function walk(body) {
  const stray = [];
  const only = (obj, allowed, path) => {
    Object.keys(obj).filter((k) => !allowed.includes(k)).forEach((k) => stray.push(`${path}.${k}`));
  };
  only(body, TOP, 'body');
  body.pages.forEach((pg, i) => {
    const at = `pages[${i}]`;
    expect(Object.keys(pg)).toEqual(PAGE_KEYS);
    only(pg, PAGE_KEYS, at);
    pg.organic.forEach((r, j) => { expect(Object.keys(r)).toEqual(ORGANIC_KEYS); only(r, ORGANIC_KEYS, `${at}.organic[${j}]`); });
    pg.ads.forEach((r, j) => only(r, AD_KEYS, `${at}.ads[${j}]`));
    pg.localPack.forEach((r, j) => only(r, PACK_KEYS, `${at}.localPack[${j}]`));
    only(pg.aiOverview, AI_KEYS, `${at}.aiOverview`);
    pg.aiOverview.sources.forEach((r, j) => only(r, SOURCE_KEYS, `${at}.aiOverview.sources[${j}]`));
    if (pg.featuredSnippet) only(pg.featuredSnippet, SNIPPET_KEYS, `${at}.featuredSnippet`);
  });
  return stray;
}

const searchUrl = (start) => `https://www.google.com/search?q=${QUERY.replace(/ /g, '+')}${start ? `&start=${start}` : ''}`;

test('save results: the group, the yes, the one request, every answer, page 2', async () => {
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

  const pageCalls = []; // { body, auth } sent to /v1/serp/pages
  const addCalls = [];  // bodies sent to /v1/keywords
  const siteCalls = []; // every request to seobandwagon.com's API
  const googleOther = [];
  const other = [];
  let mode = 'saved';
  let addMode = 'added';
  const noTrackerSite = { domain: SITE, trackerId: 'trk_9', found: true, position: 3, page: 1, reading: 'not_tracked' };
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
      if (url.pathname === '/api/v1/serp/pages') {
        const body = JSON.parse(req.postData() || '{}');
        pageCalls.push({ body, auth: req.headers().authorization });
        const results = body.pages.reduce((n, p) => n + p.organic.length, 0);
        const pages = body.pages.map((p) => p.page);
        if (mode === 'no_route') return json(404, { error: 'not_found' });
        if (mode === 'already') return json(200, { status: 'already', pageId: 'pg_1', results, pages, sites: [Object.assign({}, noTrackerSite, { reading: 'saved' })] });
        if (mode === 'not_tracked') return json(201, { status: 'saved', pageId: 'pg_1', results, pages, sites: [noTrackerSite] });
        if (mode === 'site') return json(201, { status: 'saved', pageId: 'pg_1', results, pages, sites: [Object.assign({}, noTrackerSite, { reading: 'saved' })] });
        return json(201, { status: 'saved', pageId: 'pg_1', results, pages, sites: [] });
      }
      if (url.pathname === '/api/v1/keywords') {
        addCalls.push(JSON.parse(req.postData() || '{}'));
        if (addMode === 'added') return json(201, { trackerId: 'trk_9' });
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
    const group = page.locator('.sbw-serp-tools [data-group="save"]');
    const bars = page.locator('.sbw-serp-bar');
    const save = group.locator('[data-role="save-page"]');
    const status = group.locator('[data-role="save-status"]');
    const open = async (start) => {
      await page.goto(searchUrl(start), { waitUntil: 'load' });
      await expect(bars.first()).toBeVisible();
    };
    const consent = () => worker.evaluate(() => chrome.storage.local.get('sbwConsent').then((r) => r.sbwConsent || {}));

    let resultCount;
    await test.step('no site listed in Options: the group shows, and nothing is sent', async () => {
      const own = await worker.evaluate(() => chrome.storage.local.get('serpSettings').then((r) => (r.serpSettings && r.serpSettings.ownSites) || []));
      expect(own).toEqual([]);
      await open();
      await expect(group).toBeVisible();
      await expect(group.locator('.sbw-group-title')).toHaveText('Save results');
      await expect(save).toHaveText('Save page 1');
      await expect(group).toContainText('Saves every result on the pages you have open or added');
      resultCount = await bars.count();
      expect(siteCalls).toEqual([]);
    });

    await test.step('signed out of SEO Bandwagon: "Connect free to save results.", and no request at all', async () => {
      await save.click();
      await expect(status).toContainText('Connect free to save results.');
      await expect(group.getByRole('button', { name: 'Connect free' })).toBeVisible();
      expect(siteCalls).toEqual([]);
    });

    await test.step('with a key, before the yes: the disclosure names what is sent; "Not now" sends nothing', async () => {
      await worker.evaluate((key) => chrome.storage.sync.set({ apiKey: key }), KEY);
      await open();
      await save.click();
      const d = group.locator('[data-role="save-disclosure"]');
      await expect(d).toContainText('Save Google results pages to your account?');
      await expect(d).toContainText('the words of that search');
      await expect(d).toContainText('the ads, map listings, AI Overview with its sources');
      await expect(d).toContainText('Never your Google name or email');
      await expect(d.locator('[data-role="save-yes"]')).toBeFocused();
      await d.getByRole('button', { name: 'Not now' }).click();
      await expect(status).toHaveText('Nothing was sent.');
      expect(pageCalls).toEqual([]);
      expect((await consent()).rankReading).toBeUndefined();
    });

    let firstCall;
    await test.step('the yes: recorded, then ONE request with exactly the contract\'s fields', async () => {
      await save.click();
      await group.getByRole('button', { name: 'Yes, save this page' }).click();
      await expect(status).toContainText(`Saved ${resultCount} results from page 1.`);
      const record = await consent();
      expect(record.rankReading).toMatchObject({ version: 2 });
      expect(record.serpFigures).toBeUndefined();
      expect(record.keywordData).toBeUndefined();
      expect(pageCalls).toHaveLength(1);
      firstCall = pageCalls[0];
      const { body, auth } = firstCall;
      expect(auth).toBe(`Bearer ${KEY}`);
      TOP_REQUIRED.forEach((k) => expect(k in body).toBe(true));
      expect(walk(body)).toEqual([]);
      expect(body.recordVersion).toBe(1);
      expect(body.captureId).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.keys(body)[0]).toBe('recordVersion');
      expect(Object.keys(body)[1]).toBe('captureId');
      expect(body.query).toBe(QUERY);
      expect(body.googleHost).toBe('www.google.com');
      expect(body.resultFilter).toBe('');
      expect(body.pages).toHaveLength(1);
      expect(body.pages[0]).toMatchObject({ page: 1, start: 0 });
      expect(body.pages[0].organic.length).toBeGreaterThan(0);
      expect(new Date(body.pages[0].capturedAt).toISOString()).toBe(body.pages[0].capturedAt);
      body.pages[0].organic.forEach((r, i) => { expect(r.position).toBe(i + 1); expect(Object.keys(r)).toEqual(ORGANIC_KEYS); });
      expect(body.pages[0].organic[0].absolute).toBe(1);
      // Never the page's own HTML, nor the account's name.
      expect(JSON.stringify(body)).not.toMatch(/<\/?(div|a|span|script)\b/i);
      expect(save).toHaveText('Save page 1');
    });

    await test.step('Save again on the same page: the same capture, and the site says "already"', async () => {
      mode = 'already';
      await save.click();
      await expect(status).toContainText('This page was already saved.');
      expect(pageCalls).toHaveLength(2);
      expect(pageCalls[1].body.captureId).toBe(firstCall.body.captureId);
      expect(pageCalls[1].body.pages[0].capturedAt).toBe(firstCall.body.pages[0].capturedAt);
      mode = 'saved';
    });

    await test.step('Options shows the yes; stopping it makes the page ask again, and sends nothing', async () => {
      const options = await context.newPage();
      await options.goto(`chrome-extension://${id}/src/options/options.html#rank-reading`);
      await expect(options.locator('#rrConsentTitle')).toHaveText('Save Google results pages to your account?');
      await expect(options.locator('#rrConsentStatus')).toContainText('a page is sent only when you click Save');
      // 1.16.0: the account's own sites are marked with nothing typed; the
      // list is only for other sites.
      await expect(options.locator('#ownSites + .help-text')).toHaveText('Optional: other sites to mark as yours, one a line. Saving a page does not need it.');
      await expect(options.locator('#accountSites')).toContainText('marked as yours on Google results');
      await options.locator('#rrConsentWithdraw').click();
      await expect(options.locator('#rrConsentStatus')).toHaveText('Not turned on: no page is sent.');
      await page.bringToFront();
      await open();
      await save.click();
      await expect(group.locator('[data-role="save-disclosure"]')).toBeVisible();
      expect(pageCalls).toHaveLength(2);
      await options.bringToFront();
      await options.locator('#rrConsentAccept').click();
      await expect(options.locator('#rrConsentStatus')).toContainText('a page is sent only when you click Save');
      await options.close();
      await expect(group.locator('[data-role="save-disclosure"]')).toHaveCount(0);
      expect(pageCalls).toHaveLength(2);
    });

    await test.step('a site on the rank tracker: its line, from the answer', async () => {
      mode = 'site';
      await open();
      await save.click();
      await expect(status).toContainText(`${SITE} is #3, saved to your rank tracker.`);
    });

    await test.step('no route yet (404): says so in words, and Save stays', async () => {
      mode = 'no_route';
      await open();
      await save.click();
      await expect(status).toHaveText('Saving results is not available on SEO Bandwagon yet. Nothing was saved.');
      await expect(save).toBeEnabled();
      mode = 'saved';
    });

    await test.step('not in the rank tracker: "Add to my keywords", then Save again says "already"', async () => {
      mode = 'not_tracked';
      await open();
      await save.click();
      await expect(status).toContainText(`${SITE} is #3, but this search is not in your rank tracker.`);
      await group.getByRole('button', { name: 'Add to my keywords' }).click();
      await expect(status).toContainText('Adding keywords needs keyword data turned on');
      expect(addCalls).toEqual([]);
      // Keyword data's own yes, as Options records it.
      await worker.evaluate(() => globalThis.SBWConsent.accept('keywordData'));
      await group.getByRole('button', { name: 'Add to my keywords' }).click();
      await expect(status).toContainText('Added to your rank tracker. Click Save again to add its position.');
      expect(addCalls).toHaveLength(1);
      expect(addCalls[0]).toMatchObject({ keyword: QUERY, trackerId: 'trk_9' });
      const before = pageCalls.length;
      mode = 'already';
      await save.click();
      await expect(status).toContainText('This page was already saved.');
      await expect(status).toContainText(`${SITE} is #3, saved to your rank tracker.`);
      expect(pageCalls.length).toBe(before + 1);
      mode = 'saved';
    });

    await test.step('page 2 added with Collect, then Save on page 2: pages 1 and 2, absolute numbers continuing', async () => {
      await open();
      await page.getByRole('button', { name: 'Add page 1' }).click();
      await expect(page.locator('[data-role="collect-line"]')).toContainText('Page 1 added');
      await open(10);
      await expect(save).toHaveText('Save pages 1 to 2');
      await page.getByRole('button', { name: 'Add page 2' }).click();
      await expect(page.locator('[data-role="collect-line"]')).toContainText('Pages 1, 2 added');
      await expect(save).toHaveText('Save pages 1 to 2');
      const before = pageCalls.length;
      await save.click();
      await expect(status).toContainText('from pages 1 to 2.');
      expect(pageCalls.length).toBe(before + 1);
      const { body } = pageCalls.at(-1);
      expect(walk(body)).toEqual([]);
      expect(body.pages.map((p) => p.page)).toEqual([1, 2]);
      expect(body.pages[1].start).toBe(10);
      const first = body.pages[0].organic.map((r) => r.absolute).filter((n) => n !== null);
      const second = body.pages[1].organic.map((r) => r.absolute).filter((n) => n !== null);
      expect(first.length).toBeGreaterThan(0);
      expect(second.length).toBeGreaterThan(0);
      expect(second[0]).toBe(Math.max(...first) + 1);
      expect(body.pages[1].organic.map((r) => r.position)).toEqual(body.pages[1].organic.map((_, i) => i + 1));
      expect(body.captureId).toMatch(/^[0-9a-f]{64}$/);
      expect(body.captureId).not.toBe(firstCall.body.captureId);
    });

    // Never a request to Google beyond the saved pages, and nothing else went
    // to seobandwagon.com but the routes above.
    expect(googleOther.filter((u) => /\/(search|goto|url)\?/.test(new URL(u).pathname + '?'))).toEqual([]);
    expect(siteCalls.filter((c) => !/^(GET \/api\/v1\/me|POST \/api\/v1\/keywords|POST \/api\/v1\/serp\/pages)$/.test(c))).toEqual([]);
    expect(other.filter((u) => /seobandwagon\.com/.test(u) && !/\/seo-chrome-extension\/welcome|\/dashboard\/(rank-tracker|api-keys)/.test(u))).toEqual([]);
  } finally {
    await context.close();
  }
});
