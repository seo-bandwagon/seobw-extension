// 1.15.1 in a real browser: the worker never requests a Google search
// address, and "View as" leaves Google's hosts alone. The parts a unit test
// can't show:
//
//   1. The session rule is in place as soon as the worker runs, and Chrome's
//      own matcher (testMatchOutcome) says it stops the worker's request to a
//      Google search address and leaves a tab's own search alone.
//   2. The worker's check of a link (probeLink, what Link Check calls):
//      a Google search address is "can't check" with nothing sent; so is a
//      link that redirects to one, which needs the browser to report the
//      worker's own redirect hops; a link that redirects anywhere else, and a
//      link that is simply dead, read as before.
//   3. "View as": the tab's requests carry the chosen User-Agent, and
//      Chrome's matcher says a request from that tab to a Google host matches
//      the rule that leaves it alone and not the one that rewrites it. And
//      Chrome takes the rules for a tab whose id is very large, which a first
//      build's did not: that one failed on the Linux runner and nowhere else.
//
// Nothing leaves the runner: pages come from a local server on 127.0.0.1 and
// Chromium's resolver points every other host nowhere, Google's included, so
// even a failure of the code under test cannot reach Google. The extension is
// a copy whose manifest adds <all_urls> to host_permissions (the access a
// person grants before Link Check or "View as" can run) and
// declarativeNetRequestFeedback, which testMatchOutcome needs; the code it
// runs is the shipped code, unchanged.

import { test, expect, chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTENSION = resolve(__dirname, '..', '..', 'extension');

const GOOGLE_SEARCH = 'https://www.google.com/search?q=acme+plumbing';
const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page</title></head><body><p>A page.</p></body></html>';

function serve() {
  const seen = []; // { path, method, ua }
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    seen.push({ path, method: req.method, ua: req.headers['user-agent'] || '' });
    const to = (location) => { res.writeHead(302, { location }); res.end(); };
    if (path === '/to-google') return to(GOOGLE_SEARCH);
    if (path === '/two-hops') return to('/to-google');
    if (path === '/moved') return to('/ok');
    if (path === '/to-nowhere') return to('https://no-such-host.example/page');
    if (path === '/ok' || path === '/ua') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : PAGE);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ server, seen })));
}

test('the worker never requests a Google search address, and "View as" leaves Google alone', async () => {
  test.setTimeout(120_000);
  const { server, seen } = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;

  const copy = mkdtempSync(join(tmpdir(), 'sbw-ext-'));
  cpSync(EXTENSION, copy, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(copy, 'manifest.json'), 'utf8'));
  manifest.host_permissions = [...manifest.host_permissions, '<all_urls>'];
  manifest.permissions = [...manifest.permissions, 'declarativeNetRequestFeedback'];
  writeFileSync(join(copy, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${copy}`,
      `--load-extension=${copy}`,
      '--no-sandbox',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'
    ]
  });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 10_000 });

    const ruleIds = () => worker.evaluate(async () => (await chrome.declarativeNetRequest.getSessionRules()).map((r) => r.id));
    const matched = (request) => worker.evaluate(async (req) => (await chrome.declarativeNetRequest.testMatchOutcome(req))
      .matchedRules.map((r) => r.ruleId), request);
    const probe = (url) => worker.evaluate((u) => probeLink(u, new AbortController()), url);

    await test.step('the block rule is in place, for the worker\'s requests and no tab\'s', async () => {
      await expect.poll(ruleIds).toContain(4800);
      await expect.poll(ruleIds).toContain(4799);
      expect(await matched({ url: GOOGLE_SEARCH, type: 'xmlhttprequest', tabId: -1 })).toEqual([4800]);
      expect(await matched({ url: 'https://www.google.co.uk/url?q=https://example.com/', type: 'xmlhttprequest', tabId: -1 })).toEqual([4800]);
      // A Google page that is not a search, and any other site: no rule.
      expect(await matched({ url: 'https://www.google.com/maps/place/Acme/@47.6,-122.3,17z', type: 'xmlhttprequest', tabId: -1 })).toEqual([]);
      expect(await matched({ url: 'https://example.com/search?q=x', type: 'xmlhttprequest', tabId: -1 })).toEqual([]);
      // A person's own search is a tab's request: never blocked. What matches
      // is the rule that keeps the extension's own header rules off Google.
      expect(await matched({ url: GOOGLE_SEARCH, type: 'main_frame', tabId: 1 })).toEqual([4799]);
    });

    await test.step('a Google search address is "can\'t check", and nothing is sent', async () => {
      const before = seen.length;
      expect(await probe(GOOGLE_SEARCH)).toMatchObject({ status: 0, error: 'uncheckable' });
      expect(await probe('https://www.google.com/maps?q=Acme+Plumbing')).toMatchObject({ status: 0, error: 'uncheckable' });
      expect(seen.length).toBe(before);
    });

    await test.step('so is a link that redirects to one, in one hop or two', async () => {
      expect(await probe(`${base}/to-google`)).toMatchObject({ status: 0, error: 'uncheckable' });
      expect(await probe(`${base}/two-hops`)).toMatchObject({ status: 0, error: 'uncheckable' });
      // The redirecting link itself was asked for; that is how its hop is known.
      expect(seen.some((r) => r.path === '/to-google')).toBe(true);
    });

    await test.step('a link that redirects elsewhere, a dead one and a working one read as before', async () => {
      expect(await probe(`${base}/ok`)).toMatchObject({ status: 200, redirected: false });
      expect(await probe(`${base}/moved`)).toMatchObject({ status: 200, redirected: true, finalUrl: `${base}/ok` });
      const dead = await probe(`${base}/to-nowhere`);
      expect(dead).toMatchObject({ status: 0, error: 'network' });
      expect((await probe(`${base}/missing`)).status).toBe(404);
    });

    await test.step('"View as": the tab\'s requests carry the User-Agent, and a Google host is left alone', async () => {
      const page = await context.newPage();
      await page.goto(`${base}/ok`);
      const tabId = await worker.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0].id, `${base}/ok`);

      expect(await worker.evaluate((id) => setUserAgentForTab(id, 'googlebot-desktop'), tabId)).toBe('googlebot-desktop');
      const [setId, skipId] = await worker.evaluate((id) => [SBWUaSwitch.ruleIdForTab(id), SBWUaSwitch.GOOGLE_ALLOW_RULE_ID], tabId);
      expect(skipId).toBe(4799);
      const ids = await ruleIds();
      expect(ids).toEqual(expect.arrayContaining([setId, skipId, 4800]));

      // The rule works where it should: the local server sees Googlebot.
      await page.goto(`${base}/ua`);
      expect(seen.filter((r) => r.path === '/ua').at(-1).ua).toMatch(/Googlebot/);

      // Chrome's matcher, for this tab: any other site gets the rewrite, and
      // a Google host gets the rule that outranks it and no rewrite.
      expect(await matched({ url: 'https://example.com/', type: 'main_frame', tabId })).toEqual([setId]);
      expect(await matched({ url: GOOGLE_SEARCH, type: 'main_frame', tabId })).toEqual([skipId]);
      expect(await matched({ url: 'https://accounts.google.com/signin', type: 'xmlhttprequest', tabId })).toEqual([skipId]);
      expect(await matched({ url: 'https://www.google.de/', type: 'main_frame', tabId })).toEqual([skipId]);

      // Back to Default: the tab's rule goes; the two for Google stay.
      expect(await worker.evaluate((id) => setUserAgentForTab(id, 'default'), tabId)).toBe('default');
      const after = await ruleIds();
      expect(after).not.toContain(setId);
      expect(after).toEqual(expect.arrayContaining([4799, 4800]));
      await page.close();

      // The rule that keeps "View as" off Google is for tabs only. Its
      // pattern also matches a name that is this computer, and an allow rule
      // outranks a lower block rule: with Analyze's guard on local addresses
      // in place, the worker's own request there is still blocked.
      const localIds = await worker.evaluate(async () => {
        const rules = SBWSerpPageCheck.localBlockRules();
        await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: rules.map((r) => r.id), addRules: rules });
        return rules.map((r) => r.id);
      });
      for (const url of ['http://google.lvh.me/', 'http://google.nip.io/admin', 'http://google.lan/']) {
        const hit = await matched({ url, type: 'xmlhttprequest', tabId: -1 });
        expect(hit, url).toHaveLength(1);
        expect(localIds, url).toContain(hit[0]);
      }
      await worker.evaluate((ids) => chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ids }), localIds);

      // A tab id most of the way to the largest id Chrome takes: its rules
      // go in and come out, as they did not when one was numbered from it.
      const big = 2 ** 31 - 1 - 900000;
      expect(await worker.evaluate((id) => setUserAgentForTab(id, 'googlebot-desktop'), big)).toBe('googlebot-desktop');
      expect(await ruleIds()).toContain(await worker.evaluate((id) => SBWUaSwitch.ruleIdForTab(id), big));
      expect(await worker.evaluate((id) => setUserAgentForTab(id, 'default'), big)).toBe('default');
    });

    // The local server is the only host there is, and it was never asked
    // for a search: the resolver refuses every other host, Google's included.
    expect(seen.some((r) => r.path === '/search' || r.path === '/maps')).toBe(false);
  } finally {
    await context.close();
    server.close();
    rmSync(copy, { recursive: true, force: true });
  }
});
