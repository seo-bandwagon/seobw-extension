// The one side panel in Chromium with the extension loaded: its header, PAGE,
// SEARCH, LOCAL and WORK, and Save opportunity, each down to what is stored and sent.
//
// The panel page is opened as a tab, since Playwright can't click inside a
// side panel (panels.spec.mjs opens the real one). It stays behind the page
// it follows, in the same window, so it reads that page as the front tab, as
// the side panel does.
//
// Nothing leaves the runner. Pages on example hosts and seobandwagon.com's
// answers are made here, Google's results page is a saved one, every other request is aborted, and Chromium's
// resolver points nowhere. The account is a stub and its key a made-up one.
// The extension is a copy whose manifest adds <all_urls> to host_permissions,
// so Scan can read a page without the toolbar click that grants activeTab;
// the code it runs is the shipped code, unchanged. That also makes "nothing
// was injected" worth checking: here, nothing but the code prevents it.

import { test, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const EXTENSION = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'extension');
const SERP = readFileSync(resolve(EXTENSION, '..', 'tests', 'fixtures', 'serp-google-commercial-query.html'), 'utf8');
const KEY = 'sbw_' + '0123456789abcdef'.repeat(3);

// Two locations of one business on one site, and a business on another.
const BUSINESSES = [
  { id: 'loc-austin', name: 'Northside Austin', city: 'Austin', state: 'TX', address_line1: '100 Main St', website: 'https://northside.example' },
  { id: 'loc-dallas', name: 'Northside Dallas', city: 'Dallas', state: 'TX', address_line1: '7 Elm St', website: 'https://www.northside.example/dallas' },
  { id: 'bolt', name: 'Bolt Roofing', city: 'Waco', state: 'TX', address_line1: '3 Oak St', website: 'https://bolt.example' }
];
// The account's rank tracking: a tracker on each site, one of them on www.
const PROGRESS = {
  generatedAt: '2026-12-28T12:00:00Z', windowDays: 7, clientAudits: [], tasks: [],
  rankTracking: {
    trackers: [
      { id: 't-bolt', domain: 'bolt.example', market: 'Waco, Texas · English · desktop', status: 'active', keywords: 5, top10: 2, top3: 1, movedUp: 0, movedDown: 1 },
      { id: 't-north', domain: 'www.northside.example', market: 'Austin, Texas · English · desktop', status: 'active', keywords: 20, top10: 8, top3: 2, movedUp: 1, movedDown: 1 }
    ],
    movers: [{ trackerId: 't-north', keyword: 'roof repair austin', from: 14, to: 8, change: 6, since: '2026-12-20' }],
    drops: [
      { trackerId: 't-bolt', keyword: 'roofer waco', from: 3, to: 5, since: '2026-12-20', analyzePath: '/dashboard/rank-tracker/drop?tracker=t-bolt&keyword=roofer%20waco' },
      { trackerId: 't-north', keyword: 'a keyword long enough to need a second line in a panel this narrow', from: 4, to: 9, since: '2026-12-20', analyzePath: '/dashboard/rank-tracker/drop?tracker=t-north&keyword=long' },
      { trackerId: 't-north', keyword: 'metal roof austin', from: 9, to: null, since: '2026-12-20', analyzePath: '/dashboard/rank-tracker/drop?tracker=t-north&keyword=metal%20roof%20austin' }
    ]
  }
};
const NO_LINKS = { funnel: {}, placements: [], sends: [], spend: { totalUsd: 0 } };

let copy;
test.beforeAll(() => {
  copy = mkdtempSync(join(tmpdir(), 'sbw-ext-'));
  cpSync(EXTENSION, copy, { recursive: true });
  const file = join(copy, 'manifest.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  manifest.host_permissions = [...manifest.host_permissions, '<all_urls>'];
  writeFileSync(file, JSON.stringify(manifest, null, 2));
});
test.afterAll(() => rmSync(copy, { recursive: true, force: true }));

/** Runs `body` with a fresh profile; `links`: what /link-building/results answers;
 *  `progress`: what /extension/progress answers, which a test may change;
 *  `google.html`: the results page, likewise. */
async function withPanel({ key = '', businesses = BUSINESSES, links = [200, NO_LINKS], progress = [200, PROGRESS], google = { html: SERP } } = {}, body) {
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    acceptDownloads: true,
    args: [
      `--disable-extensions-except=${copy}`,
      `--load-extension=${copy}`,
      '--no-sandbox',
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--disable-backgrounding-occluded-windows'
    ]
  });
  const api = []; // "METHOD /path" of every call to the account
  await context.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!/^https?:$/.test(url.protocol)) return route.continue();
    if (url.hostname.endsWith('.example') || url.hostname === 'www.yelp.com') {
      if (url.pathname === '/favicon.ico') return route.fulfill({ status: 404, body: '' });
      const title = `${url.hostname} ${url.pathname}`;
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><title>${title}</title></head><body><h1>${title}</h1><p>${'Some words. '.repeat(60)}</p></body></html>` });
    }
    if (url.href.startsWith('https://www.google.com/search?')) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: google.html });
    if (url.origin === 'https://seobandwagon.com' && url.pathname.startsWith('/api/')) {
      const path = url.pathname.slice(4);
      api.push(`${request.method()} ${path}`);
      const answer = (status, json) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
      if (path === '/v1/me') return answer(200, { email: 'owner@example.com', name: 'Owner', key: { name: 'Test' }, scopes: ['captures', 'citations', 'link-building:read', 'link-building:write'], sites: [] });
      if (path === '/v1/captures') return answer(201, { id: 'cap1' });
      if (path === '/citations/businesses') return answer(200, { data: businesses });
      if (/^\/citations\/businesses\/[^/]+\/stats$/.test(path)) return answer(200, { data: { total_citations: 0, avg_nap_score: null } });
      if (/^\/citations\/businesses\/[^/]+\/(citations|campaigns)$/.test(path)) return answer(200, { data: [] });
      if (path === '/extension/progress') return answer(...progress);
      if (path === '/link-building/results') return answer(...links);
      if (path === '/link-building/prospects' && request.method() === 'POST') return answer(201, { created: true, status: 'candidate' });
      if (path === '/link-building/prospects') return answer(200, { prospects: [] });
      return answer(404, { error: 'Not found' });
    }
    return route.abort();
  });
  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15_000 });
    // The install's welcome tab would take the front from the page followed.
    const welcome = () => worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://seobandwagon.com/*' })).map((t) => t.id));
    await expect.poll(welcome).toHaveLength(1);
    await worker.evaluate(async (ids) => chrome.tabs.remove(ids), await welcome());
    if (key) {
      await worker.evaluate(async (apiKey) => {
        await chrome.storage.sync.set({ apiKey });
        await chrome.storage.local.set({ sbwKeyStatus: 'valid' });
      }, key);
    }
    const panel = await context.newPage();
    await panel.setViewportSize({ width: 360, height: 620 });
    const local = (keys) => worker.evaluate((k) => chrome.storage.local.get(k), keys);
    await body({
      context, worker, panel, api, local,
      openPanel: () => panel.goto(`chrome-extension://${new URL(worker.url()).host}/src/sidepanel/sidepanel.html`),
      viewing: (text) => expect(panel.locator('#spContext .sp-ctx-url')).toHaveText(text),
      saved: async () => (await local('sbwOpportunities')).sbwOpportunities || [],
      captures: async () => Object.keys(await local(null)).filter((k) => k.startsWith('capture_'))
    });
  } finally {
    await context.close();
  }
}

/** A page in front of the panel, in its window. */
async function visit(context, url) {
  const page = await context.newPage();
  await page.goto(url);
  await page.bringToFront();
  return page;
}

const SCAN = '.pg-scan button';
// What the line beside Scan and Scan again ends with.
const MINUTE = " A scan within a minute of this page's last saved one is shown but not saved.";
const chooseSite = (panel, site) => panel.locator('#spContext select').selectOption(site);

// The kind boxes of the Save form.
const kindBox = (panel, kind) => panel.locator(`#soForm [name="kind"][value="${kind}"]`);
async function save(panel, kinds, note = '') {
  await panel.locator('#spSave').click();
  for (const kind of kinds) await kindBox(panel, kind).check();
  if (note) await panel.locator('#soNote').fill(note);
  await panel.locator('#soSave').click();
  await expect(panel.locator('#spForm')).toBeHidden();
}

test('the header and tabs stay put while the content scrolls, and nothing is wider than the panel', async () => {
  test.setTimeout(120_000);
  await withPanel({ key: KEY }, async ({ context, panel, openPanel, viewing }) => {
    await visit(context, 'https://northside.example/a-long-enough-address/to-need-shortening/in-the-header');
    await openPanel();
    await chooseSite(panel, 'northside.example');
    await panel.locator(SCAN).click();
    await expect(panel.locator('.pg-list')).toBeVisible();

    // What sticks out of the panel's sides, of all a person can click or type in.
    const outside = () => panel.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const out = [...document.querySelectorAll('button, a, select, input, textarea')]
        .filter((el) => el.checkVisibility())
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -0.5 || r.right > width + 0.5); })
        .map((el) => el.id || el.textContent.trim().slice(0, 40));
      if (document.documentElement.scrollWidth > width) out.push('the page itself');
      return out;
    });
    const places = () => panel.evaluate(() => ['.sp-head', '#spContext', '#spTabs', '#spSave']
      .map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(r.top), Math.round(r.bottom)]; }));

    for (const width of [320, 360]) {
      await panel.setViewportSize({ width, height: 460 });
      await panel.locator('#spTab-page').click();
      await expect(panel.locator('.pg-list')).toBeVisible();
      const before = await places();
      expect(before[3][2], 'Save opportunity is on screen').toBeLessThanOrEqual(460);
      await panel.locator('#spPanel').hover();
      await panel.mouse.wheel(0, 4000);
      await expect.poll(() => panel.evaluate(() => document.getElementById('spPanel').scrollTop)).toBeGreaterThan(50);
      expect(await places(), `scrolled, ${width}px`).toEqual(before);
      expect(await panel.evaluate(() => document.scrollingElement.scrollTop)).toBe(0);

      expect(await outside(), `PAGE, ${width}px`).toEqual([]);
      await panel.locator('#spTab-search').click();
      await expect(panel.locator('#spPanel [data-tracker="t-north"]')).toBeVisible();
      expect(await outside(), `SEARCH, ${width}px`).toEqual([]);
      await panel.locator('#spTab-local').click();
      await expect(panel.locator('#spBody')).toContainText('Choose a location');
      expect(await outside(), `LOCAL, ${width}px`).toEqual([]);
      await panel.locator('#spTab-work').click();
      await expect(panel.locator('#wkTab-saved')).toBeVisible();
      expect(await outside(), `WORK, ${width}px`).toEqual([]);
      await panel.locator('#spSave').click();
      await expect(panel.locator('#soForm')).toBeVisible();
      expect(await outside(), `the Save form, ${width}px`).toEqual([]);
      await panel.locator('#soForm [data-do="cancel"]').click();
    }
    await viewing(/^northside\.example\//);
  });
});

test('PAGE: a scan runs from the click alone, stays through header changes, and belongs to its page and tab', async () => {
  test.setTimeout(120_000);
  await withPanel({ key: KEY }, async ({ context, panel, openPanel, viewing, captures }) => {
    const first = await visit(context, 'https://northside.example/one');
    await openPanel();
    await viewing('northside.example/one');
    await expect(panel.locator('#spTab-page')).toHaveAttribute('aria-selected', 'true');
    await expect(panel.locator(SCAN)).toBeVisible();
    expect(await captures()).toEqual([]);

    await panel.locator(SCAN).click();
    await expect(panel.locator('.pg-eyebrow').first()).toHaveText(/^On-page checks · \d+ of \d+ passed$/);
    await expect.poll(captures).toHaveLength(1);

    await test.step('a site choice and a pin keep the checks on screen', async () => {
      await chooseSite(panel, 'bolt.example');
      await expect(panel.locator('#spContext [data-act="pin"]')).toBeVisible();
      await expect(panel.locator('.pg-list')).toBeVisible();
      await panel.locator('#spContext [data-act="pin"]').click();
      await expect(panel.locator('#spContext [data-act="pin"]')).toHaveAttribute('aria-pressed', 'true');
      await expect(panel.locator('.pg-list')).toBeVisible();
      await expect(panel.locator(SCAN)).toHaveCount(0);
    });

    await test.step('another tab has its own state, and this one keeps its own', async () => {
      await visit(context, 'https://bolt.example/two');
      await viewing('bolt.example/two');
      await expect(panel.locator(SCAN)).toBeVisible();
      await expect(panel.locator('.pg-list')).toHaveCount(0);
      await first.bringToFront();
      await viewing('northside.example/one');
      await expect(panel.locator('.pg-list')).toBeVisible();
    });

    await test.step('a frame that loads inside the page leaves them', async () => {
      const checks = await panel.locator('.pg-list').elementHandle();
      await first.evaluate(() => new Promise((done) => {
        const frame = document.createElement('iframe');
        frame.onload = done;
        frame.src = 'https://bolt.example/inside';
        document.body.append(frame);
      }));
      const inside = first.frames().find((f) => f.url() === 'https://bolt.example/inside');
      await inside.goto('https://bolt.example/inside-2');
      await panel.waitForTimeout(500);
      expect(await checks.evaluate((el) => el.isConnected)).toBe(true);
    });

    await test.step('Scan again reads the page as it is now, on the click', async () => {
      const heading = () => panel.locator('.pg-list').innerText();
      const before = await heading();
      await first.evaluate(() => { document.title = 'x'; });
      await expect(panel.locator('.pg-again .pg-line')).toHaveText("Scanning saves this page's analysis to your account." + MINUTE);
      expect(await heading()).toBe(before);
      await panel.locator('.pg-again button').click();
      await expect.poll(heading).not.toBe(before);
      // As the line says: this soon after the first, it is not a second one.
      await panel.waitForTimeout(500);
      expect(await captures()).toHaveLength(1);
    });

    await test.step('a reload of the page clears them, and scans nothing', async () => {
      await first.reload();
      await expect(panel.locator(SCAN)).toBeVisible();
      await expect(panel.locator('.pg-list')).toHaveCount(0);
      expect(await captures()).toHaveLength(1);
    });
  });
});

test('PAGE: the line under Scan says where the analysis goes, and that is where it goes', async () => {
  test.setTimeout(120_000);
  const isUpload = (call) => call === 'POST /v1/captures';
  await test.step('signed out: this browser, until an account is connected', async () => {
    await withPanel({}, async ({ context, worker, panel, openPanel, api, captures }) => {
      await visit(context, 'https://northside.example/one');
      await openPanel();
      await expect(panel.locator('.pg-scan .pg-line')).toHaveText("Scanning keeps this page's analysis in this browser. It is sent to your account if you later connect one with sync on." + MINUTE);
      await panel.locator(SCAN).click();
      await expect.poll(captures).toHaveLength(1);
      await panel.waitForTimeout(500);
      expect(api).toEqual([]);

      // Connected later, the panel's own drain sends it when it next opens.
      await worker.evaluate(async (apiKey) => {
        await chrome.storage.sync.set({ apiKey });
      }, KEY);
      await panel.reload();
      await expect.poll(() => api.filter(isUpload)).toHaveLength(1);
      expect(await captures()).toHaveLength(1);
    });
  });
  await test.step('connected: the account', async () => {
    await withPanel({ key: KEY }, async ({ context, panel, openPanel, api }) => {
      await visit(context, 'https://northside.example/one');
      await openPanel();
      await expect(panel.locator('.pg-scan .pg-line')).toHaveText("Scanning saves this page's analysis to your account." + MINUTE);
      expect(api.filter(isUpload)).toEqual([]);
      await panel.locator(SCAN).click();
      await expect.poll(() => api.filter(isUpload)).toHaveLength(1);
    });
  });
});

test("SEARCH: the summary is the overlay's own rows, and Show table opens its table", async () => {
  test.setTimeout(120_000);
  const served = { html: SERP };
  await withPanel({ google: served }, async ({ context, worker, panel, openPanel, api, local }) => {
    const google = 'https://www.google.com/search?q=best+crm+for+nonprofits';
    const page = await visit(context, google);
    const bars = page.locator('.sbw-serp-bar');
    await expect(bars.first()).toBeVisible();
    // The table's rows: each result's position, site and address.
    const tableRows = page.locator('.sbw-serp-tools [data-role="table"] tbody tr');
    await expect(tableRows).toHaveCount(await bars.count());
    const rows = await tableRows.evaluateAll((trs) => trs.map((tr) => ({
      position: tr.cells[0].textContent,
      site: tr.querySelector('.sbw-table-host').textContent,
      url: tr.querySelector('a').href
    })));
    const [first, last] = [rows[0], rows.at(-1)];
    expect(first.site).not.toBe(last.site);

    // Folded, with three sites listed; the working one is lowest on the page.
    await worker.evaluate((o) => chrome.storage.local.set(o), {
      serpSettings: { collapsed: true, ownSites: ['nowhere.example', first.site, last.site] },
      sbwWorkingOn: { site: last.site, pinned: false, locations: {} }
    });
    const tools = page.locator('.sbw-serp-tools');
    await expect(tools).toHaveAttribute('data-collapsed', 'true');
    const before = await local(null);

    await openPanel();
    await expect(panel.locator('#spTab-search')).toHaveAttribute('aria-selected', 'true');
    const line = (n) => panel.locator('#spPanel [data-site]').nth(n);
    const matches = async (n, site) => {
      await expect(line(n)).toHaveAttribute('data-site', site);
      const own = rows.filter((r) => r.site === site || r.site.endsWith('.' + site));
      expect(await line(n).locator('.se-at b').allTextContents()).toEqual(own.map((r) => '#' + r.position));
      expect(await line(n).locator('.se-at [title]').evaluateAll((els) => els.map((e) => e.title))).toEqual(own.map((r) => r.url));
    };
    await matches(0, last.site);
    await matches(1, first.site);
    await expect(panel.locator('#spPanel')).not.toContainText('not among the sites checked');
    await expect(line(2)).toHaveText(new RegExp(`^\\s*nowhere\\.example\\s+not in the ${rows.length} web results read\\s*$`));
    await expect(panel.locator('#spPanel')).toContainText('Search: best crm for nonprofits');
    await expect(panel.locator('#spPanel [data-act="connect"]')).toBeVisible();
    for (const width of [320, 360]) {
      await panel.setViewportSize({ width, height: 620 });
      expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    await panel.locator('#spPanel [data-act="table"]').click();
    await expect(panel.locator('#spPanel [role="status"]')).toHaveText('The table is open in the SEO Bandwagon panel on the page.');
    await expect(tools).toHaveAttribute('data-collapsed', 'false');
    await expect(tools.locator('[data-role="table"] table')).toBeVisible();

    await test.step('each new results page is read as it loads, with no reload asked for', async () => {
      await panel.evaluate(() => {
        window.said = [];
        new MutationObserver(() => window.said.push(document.getElementById('spPanel').textContent)).observe(document.getElementById('spPanel'), { childList: true });
      });
      for (let i = 1; i <= 5; i++) {
        await page.goto(`${google}+${i}`);
        await expect(panel.locator('#spPanel')).toContainText(`Search: best crm for nonprofits ${i}`);
        await matches(0, last.site);
      }
      // The same address with other results: only asking again can tell.
      served.html = `<!doctype html><title>Results</title><div id="center_col"><div id="search"><div id="rso"><div class="g"><div>
        <a href="https://only.example/page"><h3>The only result</h3></a><div>${'Some words. '.repeat(10)}</div></div></div></div></div></div>`;
      await page.reload();
      await expect(line(0)).toHaveText(/not in the 1 web result read\s*$/);
      expect((await panel.evaluate(() => window.said)).filter((t) => t.includes('did not answer'))).toEqual([]);
    });

    await test.step('an AI Overview that comes later is told on Read again, and only then', async () => {
      const ai = panel.locator('#spPanel [data-role="ai"]');
      await expect(ai).toHaveText('AI Overview: none when this page was read');
      await page.evaluate(() => document.getElementById('center_col').insertAdjacentHTML('afterbegin', '<div data-subtree="aimc">An answer that came late.</div>'));
      await panel.locator('#spPanel [data-act="read"]').click();
      await expect(ai).toHaveText('AI Overview: there when this page was read, 0 sources');
    });

    // Nothing about the page is kept, and nothing is sent to the account.
    expect(await local(null)).toEqual(before);
    // (The worker's own buffer of redirects, older than the panel, is not its.)
    const session = await worker.evaluate(() => chrome.storage.session.get(null));
    expect(Object.keys(session).filter((k) => !k.startsWith('redirects:') && JSON.stringify(session[k]).includes('nonprofits'))).toEqual([]);
    expect(api).toEqual([]);
  });
});

test("SEARCH away from Google: the working site's rank changes, asked for once and only there", async () => {
  test.setTimeout(120_000);
  const progress = [200, PROGRESS];
  await withPanel({ key: KEY, progress }, async ({ context, worker, panel, openPanel, viewing, api, local }) => {
    const asked = () => api.filter((c) => c === 'GET /extension/progress').length;
    const search = panel.locator('#spPanel');
    const page = await visit(context, 'https://visited.example/one');
    await openPanel();
    await expect(panel.locator('#spContext select')).toBeVisible();
    await panel.waitForTimeout(500);
    expect(asked()).toBe(0);

    await panel.locator('#spTab-search').click();
    await expect(search).toContainText('Choose a site at the top of this panel, under Working on, to see its rank changes.');
    expect(asked()).toBe(0);

    await chooseSite(panel, 'northside.example');
    await expect(search.locator('[data-tracker]')).toHaveCount(1);
    await expect(search).toContainText('Rank changes · last 7 days');
    await expect(search).toContainText('Out of the checked results now');
    await expect(search).not.toContainText('roofer waco');
    const link = search.getByRole('link', { name: 'metal roof austin' });
    await expect(link).toHaveAttribute('href', 'https://seobandwagon.com/dashboard/rank-tracker/drop?tracker=t-north&keyword=metal+roof+austin&utm_source=chrome_extension&utm_medium=extension&utm_campaign=side_panel');
    for (const width of [320, 360]) {
      await panel.setViewportSize({ width, height: 620 });
      expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    await test.step('other pages and the other site bring no second question', async () => {
      const before = await local(null);
      await page.goto('https://visited.example/private-page');
      await viewing('visited.example/private-page');
      await expect(link).toBeVisible();
      const kept = [await local(null), await worker.evaluate(() => chrome.storage.session.get(null))];
      expect(kept[0]).toEqual(before);
      // (The worker's own buffer of redirects is not the panel's.)
      expect(Object.keys(kept[1]).filter((k) => !k.startsWith('redirects:') && JSON.stringify(kept[1][k]).includes('visited.example'))).toEqual([]);
      await chooseSite(panel, 'bolt.example');
      await expect(search).toContainText('roofer waco');
      await expect(link).toHaveCount(0);
      expect(asked()).toBe(1);
    });

    await test.step('a key from before the scope, and a site that does not answer', async () => {
      const again = async (...answer) => {
        progress.splice(0, 2, ...answer);
        await worker.evaluate(() => chrome.storage.session.remove('sbwProgress'));
        await panel.locator('#spTab-page').click();
        await panel.locator('#spTab-search').click();
      };
      await again(403, { error: 'insufficient_scope' });
      await expect(search.getByRole('link', { name: 'Reconnect →' })).toHaveAttribute('href', /^https:\/\/seobandwagon\.com\/dashboard\/api-keys\?/);
      await again(404, { error: 'Not found' });
      await expect(search).toContainText('Rank changes could not be loaded.');
      await expect(search.locator('[data-act="connect"]')).toHaveText('Connect');
    });

    await test.step('signed out: one line, Connect, and no question', async () => {
      const before = asked();
      await worker.evaluate(() => chrome.storage.sync.set({ apiKey: '' }));
      await expect(search).toContainText('Rank changes come from your SEO Bandwagon account.');
      await expect(search.locator('[data-act="connect"]')).toHaveText('Connect free');
      expect(asked()).toBe(before);
    });
  });
});

test('LOCAL: two locations on one site, and nothing that acts until one is chosen', async () => {
  test.setTimeout(120_000);
  await withPanel({ key: KEY }, async ({ context, panel, openPanel, api, local }) => {
    await visit(context, 'https://northside.example/one');
    await openPanel();
    await chooseSite(panel, 'northside.example');
    await panel.locator('#spTab-local').click();

    for (const section of ['campaigns', 'citations']) {
      await panel.locator(`#spSec-${section}`).click();
      await expect(panel.locator('#spBody [data-choose]')).toHaveCount(2);
      await expect(panel.locator('#spRun')).toHaveCount(0);
      await expect(panel.locator('#spExport')).toBeHidden();
    }
    await panel.locator('#spSec-businesses').click();
    await expect(panel.locator('#spBody .sp-row')).toHaveCount(3);
    await expect(panel.locator('#spRun')).toHaveCount(0);
    const forLocation = (id) => api.filter((c) => c.startsWith(`GET /citations/businesses/${id}/c`));
    expect([...forLocation('loc-austin'), ...forLocation('loc-dallas'), ...forLocation('bolt')]).toEqual([]);
    expect(await local('cfSelectedBusiness')).toEqual({});

    await panel.locator('#spSec-campaigns').click();
    await panel.locator('[data-choose="loc-dallas"]').click();
    await expect(panel.locator('#spRun')).toBeVisible();
    await expect(panel.locator('#spContext')).toContainText('Northside Dallas');
    expect(await local(['sbwWorkingOn', 'cfSelectedBusiness'])).toEqual({
      sbwWorkingOn: { site: 'northside.example', pinned: false, locations: { 'northside.example': 'loc-dallas' } },
      cfSelectedBusiness: 'loc-dallas'
    });

    await test.step('after a reload of the panel the choice is still used', async () => {
      api.length = 0;
      await panel.reload();
      await expect(panel.locator('#spContext')).toContainText('Northside Dallas');
      await panel.locator('#spTab-local').click();
      await panel.locator('#spSec-campaigns').click();
      await expect(panel.locator('#spRun')).toBeVisible();
      await expect(panel.locator('[data-choose]')).toHaveCount(0);
      expect(forLocation('loc-dallas').length).toBeGreaterThan(0);
      expect([...forLocation('loc-austin'), ...forLocation('bolt')]).toEqual([]);
    });
    expect(api.filter((c) => c.startsWith('POST /citations'))).toEqual([]);
  });
});

test('Save opportunity: one entry a page and site, held to the page it was opened on', async () => {
  test.setTimeout(120_000);
  await withPanel({ key: KEY }, async ({ context, panel, openPanel, viewing, saved, captures }) => {
    const page = await visit(context, 'https://paper.example/write-for-us');
    await openPanel();
    await viewing('paper.example/write-for-us');

    await test.step('with no site chosen, it is saved with none', async () => {
      await save(panel, ['reference']);
      await expect.poll(saved).toHaveLength(1);
      expect((await saved())[0]).toMatchObject({ url: 'https://paper.example/write-for-us', site: null, kinds: ['reference'] });
    });

    await chooseSite(panel, 'northside.example');
    await test.step('the form keeps its page when the tab moves; two kinds and a note make one entry', async () => {
      await panel.locator('#spSave').click();
      await expect(panel.locator('#soSave')).toBeDisabled();
      await kindBox(panel, 'publishing').check();
      await panel.locator('#soNote').fill('Ask about, "guest" posts');
      await page.goto('https://elsewhere.example/other');
      await viewing('elsewhere.example/other');
      await expect(panel.locator('#soMoved')).toBeVisible();
      await expect(panel.locator('#soForm .so-url')).toHaveText('https://paper.example/write-for-us');
      await expect(panel.locator('#soNote')).toHaveValue('Ask about, "guest" posts');
      await kindBox(panel, 'link_target').check();
      await panel.locator('#soSave').click();
      await expect(panel.locator('#spSaveStat')).toHaveText('Saved paper.example');
      const entries = await saved();
      expect(entries).toHaveLength(2);
      expect(entries[1]).toMatchObject({
        url: 'https://paper.example/write-for-us', title: 'paper.example /write-for-us', host: 'paper.example',
        kinds: ['link_target', 'publishing'], note: 'Ask about, "guest" posts', site: 'northside.example'
      });
    });

    await test.step('saving the page again edits that entry', async () => {
      const [, before] = await saved();
      await page.goto('https://paper.example/write-for-us#form');
      await viewing('paper.example/write-for-us');
      await panel.locator('#spSave').click();
      await expect(kindBox(panel, 'publishing')).toBeChecked();
      await expect(panel.locator('#soNote')).toHaveValue('Ask about, "guest" posts');
      await panel.locator('#soNote').fill('Asked');
      await panel.locator('#soSave').click();
      await expect(panel.locator('#spForm')).toBeHidden();
      const entries = await saved();
      expect(entries).toHaveLength(2);
      expect(entries[1]).toMatchObject({ id: before.id, savedAt: before.savedAt, note: 'Asked', kinds: before.kinds });
    });

    await test.step('Delete needs two clicks', async () => {
      await panel.locator('#spTab-work').click();
      const row = panel.locator('.wk-row');
      await expect(row).toHaveCount(1);
      const remove = row.locator('[data-do="delete"]');
      await remove.click();
      await expect(remove).toHaveText('Confirm delete');
      expect(await saved()).toHaveLength(2);
      // Leaving the button takes the first click back.
      await row.locator('[data-do="edit"]').focus();
      await expect(remove).toHaveText('Delete');
      await remove.click();
      await panel.waitForTimeout(600); // past a double click
      await remove.click();
      await expect.poll(saved).toHaveLength(1);
      await expect(row).toHaveCount(0);
    });

    await test.step('the entry saved with no site is still reachable, and can be moved', async () => {
      await panel.locator('#wkBody [data-view="none"]').click();
      const row = panel.locator('.wk-row');
      await expect(row).toContainText('paper.example');
      await row.locator('[data-do="move"]').click();
      await expect.poll(async () => (await saved()).map((e) => e.site)).toEqual(['northside.example']);
    });
    expect(await captures()).toEqual([]);
  });
});

test('WORK: the saved list and its CSV, and LINKS only with something to show', async () => {
  test.setTimeout(120_000);
  await withPanel({ key: KEY }, async ({ context, panel, openPanel, viewing, api }) => {
    await visit(context, 'https://paper.example/write-for-us');
    await openPanel();
    await viewing('paper.example/write-for-us');
    await chooseSite(panel, 'northside.example');
    await save(panel, ['link_target', 'publishing'], 'Ask about, "guest" posts');
    await panel.locator('#spTab-work').click();
    const row = panel.locator('.wk-row');
    await expect(row).toContainText('paper.example /write-for-us');
    await expect(row).toContainText('Link-building target, Publishing opportunity');

    await test.step('Export CSV downloads a file with the entry', async () => {
      const [download] = await Promise.all([panel.waitForEvent('download'), panel.locator('#wkExport').click()]);
      expect(download.suggestedFilename()).toMatch(/^opportunities-northside\.example.*\.csv$/);
      expect(await download.failure()).toBeNull();
      const lines = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').trimEnd().split('\r\n');
      expect(lines).toHaveLength(2);
      expect(lines[0]).toBe('Site,Address,Title,Kinds,Note,Saved');
      expect(lines[1]).toMatch(/^northside\.example,https:\/\/paper\.example\/write-for-us,paper\.example \/write-for-us,Link-building target; Publishing opportunity,"Ask about, ""guest"" posts",\d{4}-/);
      await expect(panel.locator('#wkStat')).toHaveText('Exported 1');
    });

    await test.step('no link building data: no LINKS, and Add as outlet is there; adding one brings LINKS', async () => {
      await expect.poll(() => api.filter((c) => c === 'GET /link-building/results')).toHaveLength(1);
      await expect(panel.locator('#wkTabs [role="tab"]')).toHaveText(['SAVED', 'AUDITS']);
      await row.locator('[data-do="outlet"]').click();
      await expect(panel.locator('#spNotice')).toHaveClass(/good/);
      await expect(row.locator('[data-do="outlet"]')).toHaveText('Added as outlet');
      await expect(panel.locator('#wkTab-links')).toBeVisible();
      expect(api.filter((c) => c === 'POST /link-building/prospects')).toHaveLength(1);
    });
  });

  await test.step('signed out: the line that says why, in place of the button', async () => {
    await withPanel({}, async ({ context, panel, openPanel, viewing }) => {
      await visit(context, 'https://paper.example/write-for-us');
      await openPanel();
      await viewing('paper.example/write-for-us');
      await expect(panel.locator('#spSave')).toBeEnabled();
      await save(panel, ['link_target']);
      await panel.locator('#spTab-work').click();
      await expect(panel.locator('.wk-outlet-note')).toContainText('Connect your SEO Bandwagon account');
      await expect(panel.locator('[data-do="outlet"]')).toHaveCount(0);
      await expect(panel.locator('#wkTab-links')).toHaveCount(0);
    });
  });
});

test('visiting pages with the panel open stores nothing, captures nothing and injects nothing', async () => {
  test.setTimeout(120_000);
  await withPanel({ key: KEY }, async ({ context, worker, panel, openPanel, viewing, local, captures, api }) => {
    const page = await context.newPage();
    // Every script world the extension opens in the page, by its origin.
    const own = `chrome-extension://${new URL(worker.url()).host}`;
    const worlds = [];
    const cdp = await context.newCDPSession(page);
    cdp.on('Runtime.executionContextCreated', ({ context: c }) => { if (c.origin === own) worlds.push(c.name); });
    await cdp.send('Runtime.enable');
    await page.goto('https://northside.example/start');
    await page.bringToFront();
    await openPanel();
    await viewing('northside.example/start');
    await expect(panel.locator('#spSave')).toBeEnabled(); // the account's lists are in

    // The worker's own copy of an analysis, which the panel would show.
    const cached = (url) => panel.evaluate(async (u) => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return (await chrome.runtime.sendMessage({ action: 'getCachedAnalysis', tabId: tab.id, url: u })).hit;
    }, url);
    // An own page, a directory and one more; each on every tab of the panel.
    for (const url of ['https://northside.example/visited', 'https://www.yelp.com/biz/northside', 'https://other.example/visited']) {
      await page.goto(url);
      await viewing(url.replace('https://', ''));
      for (const tab of ['local', 'work', 'page']) await panel.locator(`#spTab-${tab}`).click();
      await expect(panel.locator(SCAN)).toBeVisible();
      await panel.waitForTimeout(300);
      expect(await cached(url), url).toBe(false);
    }
    expect(await captures()).toEqual([]);
    expect(await local(['sbwOpportunities', 'sbwWorkingOn', 'cfSelectedBusiness'])).toEqual({});
    expect(JSON.stringify(await local(null))).not.toContain('/visited');
    expect(worlds).toEqual([]);
    expect(api.filter((c) => !c.startsWith('GET '))).toEqual([]);

    // The same checks see it when a person does scan.
    await panel.locator(SCAN).click();
    await expect.poll(captures).toHaveLength(1);
    expect(worlds.length).toBeGreaterThan(0);
    expect(await cached('https://other.example/visited')).toBe(true);
  });
});
