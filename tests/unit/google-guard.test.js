// 1.15.1: the worker never requests a Google search address, for any feature.
//
// Three layers, each held here:
//   1. SBWLinkCheck.isGoogleSearch says what a Google search address is. Link
//      Check files such a link as "Can't check" without asking for it, and
//      the worker's own fetch for Hreflang and Rendering refuses it.
//   2. A session rule blocks the worker's own requests (no tab) to Google's
//      search paths at the network layer, so a redirect that lands there is
//      stopped too, which a fetch can't see. A watch on the worker's redirect
//      hops lets Link Check say "Can't check" for such a link, not "broken".
//   3. "View as" changes the User-Agent for one tab; one more rule, for every
//      tab, leaves every request to a Google host alone.
// And a scan of the shipped files: no other fetch exists to slip past them.
//
// No request is made here, to Google or anywhere.

import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));
const EXTENSION = resolve(__dirname, '..', '..', 'extension');

await import('../../extension/src/lib/link-check.js');
const SBWLinkCheck = globalThis.SBWLinkCheck;
const PageCheck = require('../../extension/src/lib/serp-page-check.js');
const UaSwitch = require('../../extension/src/lib/ua-switch.js');

// Google's search, redirect and ad-click paths on its search hosts.
const SEARCH_PATHS = [
  'https://www.google.com/search?q=emergency+plumber',
  'https://google.com/search?q=x',
  'http://www.google.com/search?q=x',
  'https://www.google.co.uk/search?q=x&start=10',
  'https://www.google.com.au/search',
  'https://www.google.de/search/',
  'https://www.google.com./search?q=x',
  'https://www.google.com/url?q=https://example.com/&sa=U',
  'https://www.google.com/goto?url=abc',
  'https://www.google.com/imgres?imgurl=x',
  'https://www.google.com/aclk?sa=l&ai=abc',
  'https://www.google.com/sorry/index?continue=x',
  'https://WWW.GOOGLE.COM/SEARCH?kgmid=/g/1'
];

// Any other Google address that carries a search.
const CARRIES_A_SEARCH = [
  'https://www.google.com/maps?q=Acme+Plumbing+Seattle',
  'https://maps.google.com/?q=Acme+Plumbing',
  'https://www.google.com/?q=x',
  'https://scholar.google.com/scholar?q=x',
  'https://books.google.com/books?id=1&dq=emergency+plumber',
  'https://news.google.com/search?q=x'
];

// Google pages that are not a search, and pages that are not Google's.
const NOT_A_SEARCH = [
  'https://www.google.com/maps/place/Acme+Plumbing/@47.6,-122.3,17z',
  'https://maps.google.com/?cid=1234567890',
  'https://www.google.com/business/',
  'https://www.google.com/chrome/',
  'https://support.google.com/webmasters/answer/1',
  'https://developers.google.com/search/docs',
  'https://search.google.com/local/writereview?placeid=abc',
  'https://chromewebstore.google.com/detail/seo-bandwagon/x',
  'https://example.com/search?q=x',
  'https://google.com.evil.example/search?q=x',
  'https://www.google.co.uk.attacker.example/search?q=x',
  'https://notgoogle.com/search?q=x',
  'https://www.googleadservices.com/pagead/aclk?sa=L',
  'mailto:someone@google.com',
  'not a url',
  ''
];

describe('what a Google search address is', () => {
  it.each(SEARCH_PATHS.concat(CARRIES_A_SEARCH))('%s is one', (url) => {
    expect(SBWLinkCheck.isGoogleSearch(url)).toBe(true);
  });

  it.each(NOT_A_SEARCH)('%s is not', (url) => {
    expect(SBWLinkCheck.isGoogleSearch(url)).toBe(false);
  });

  it('Link Check files one as uncheckable, with the store pages', () => {
    SEARCH_PATHS.concat(CARRIES_A_SEARCH).forEach((url) => expect(SBWLinkCheck.isUncheckable(url)).toBe(true));
    expect(SBWLinkCheck.isUncheckable('https://chromewebstore.google.com/detail/seo-bandwagon/x')).toBe(true);
    expect(SBWLinkCheck.isUncheckable('https://www.google.com/maps/place/Acme/@47.6,-122.3,17z')).toBe(false);
    expect(SBWLinkCheck.isUncheckable('https://maps.google.com/?cid=1234567890')).toBe(false);
    expect(SBWLinkCheck.isUncheckable('https://example.com/')).toBe(false);
  });

  it('Analyze on Google refuses every one of them too', () => {
    const svc = PageCheck.createSerpPageCheck({ storage: { get: async () => ({}), set: async () => {} } });
    SEARCH_PATHS.concat(CARRIES_A_SEARCH).forEach((url) => expect(svc.fetchable(url), url).toBeNull());
  });
});

describe('the rule that blocks the worker\'s own requests to Google\'s search paths', () => {
  const rule = PageCheck.googleSearchBlockRule();

  it('blocks, for requests with no tab only, above any allow rule a tab could carry', () => {
    expect(rule.id).toBe(PageCheck.GOOGLE_RULE_ID);
    expect(rule.action).toEqual({ type: 'block' });
    expect(rule.condition.tabIds).toEqual([-1]);
    expect(rule.condition.resourceTypes).toEqual(['xmlhttprequest', 'other']);
    // Above the rule that keeps "View as" off Google's hosts, which is for
    // tabs only and never meets a request with no tab.
    expect(rule.priority).toBeGreaterThan(UaSwitch.googleAllowRule().priority);
  });

  it('takes an id no other session rule uses', () => {
    const local = PageCheck.localBlockRules().map((r) => r.id);
    expect(local).not.toContain(rule.id);
    expect(UaSwitch.GOOGLE_ALLOW_RULE_ID).not.toBe(rule.id);
    expect(local).not.toContain(UaSwitch.GOOGLE_ALLOW_RULE_ID);
    [0, 1, 4799, 4800, 12345].forEach((tabId) => expect(UaSwitch.ruleIdForTab(tabId)).toBeGreaterThan(rule.id));
  });

  // Chrome reads `regexFilter` as RE2, case-insensitively; the pattern uses
  // nothing JavaScript reads differently.
  const re = new RegExp(rule.condition.regexFilter, 'i');

  it.each(SEARCH_PATHS)('matches %s', (url) => {
    expect(re.test(url)).toBe(true);
  });

  it.each(NOT_A_SEARCH.filter((u) => /^https?:/.test(u)))('leaves %s alone', (url) => {
    expect(re.test(url)).toBe(false);
  });

  it('agrees with isGoogleSearch on every address it matches', () => {
    SEARCH_PATHS.concat(CARRIES_A_SEARCH, NOT_A_SEARCH).forEach((url) => {
      if (re.test(url)) expect(SBWLinkCheck.isGoogleSearch(url), url).toBe(true);
    });
  });
});

describe('the watch on the worker\'s own redirect hops', () => {
  const START = 'https://g.co/kgs/abc123';
  const hop = (requestId, url, redirectUrl, tabId = -1) => ({ requestId, url, redirectUrl, tabId });

  it('knows a link that a redirect took to a Google search address', async () => {
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait: async () => {} });
    watch.onRedirect(hop('1', START, 'https://www.google.com/search?kgmid=/g/1&q=acme'));
    expect(await watch.wentToGoogleSearch(START)).toBe(true);
  });

  it('follows a chain back to the address the worker asked for', async () => {
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait: async () => {} });
    watch.onRedirect(hop('7', START, 'https://short.example/next'));
    watch.onRedirect(hop('7', 'https://short.example/next', 'https://www.google.com/search?q=acme'));
    expect(await watch.wentToGoogleSearch(START)).toBe(true);
    expect(await watch.wentToGoogleSearch('https://short.example/next')).toBe(false);
  });

  it('says no for a redirect to anywhere else, and for a link it never saw', async () => {
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait: async () => {} });
    watch.onRedirect(hop('2', 'https://old.example/a', 'https://new.example/a'));
    watch.onRedirect(hop('3', 'https://g.page/acme', 'https://www.google.com/maps/place/Acme/@47.6,-122.3,17z'));
    expect(await watch.wentToGoogleSearch('https://old.example/a')).toBe(false);
    expect(await watch.wentToGoogleSearch('https://g.page/acme')).toBe(false);
    expect(await watch.wentToGoogleSearch('https://never.example/')).toBe(false);
  });

  it('ignores a tab\'s own navigation: only the worker\'s requests count', async () => {
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait: async () => {} });
    watch.onRedirect(hop('4', START, 'https://www.google.com/search?q=acme', 12));
    expect(await watch.wentToGoogleSearch(START)).toBe(false);
  });

  it('answers once: the next check of the same link starts clean', async () => {
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait: async () => {} });
    watch.onRedirect(hop('5', START, 'https://www.google.com/search?q=acme'));
    expect(await watch.wentToGoogleSearch(START)).toBe(true);
    expect(await watch.wentToGoogleSearch(START)).toBe(false);
  });

  it('waits for a hop the browser has not reported yet, before it answers', async () => {
    let release;
    const wait = vi.fn(() => new Promise((done) => { release = done; }));
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait });
    const answer = watch.wentToGoogleSearch(START);
    watch.onRedirect(hop('6', START, 'https://www.google.com/search?q=acme'));
    release();
    expect(await answer).toBe(true);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it('keeps no more than it needs', () => {
    const watch = PageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch, wait: async () => {} });
    for (let i = 0; i < 1000; i++) watch.onRedirect(hop(String(i), `https://a.example/${i}`, 'https://www.google.com/search?q=x'));
    expect(watch.size()).toBeLessThanOrEqual(PageCheck.REDIRECT_WATCH_KEEP * 2);
  });
});

describe('"View as" leaves Google\'s hosts alone', () => {
  const UA = 'Mozilla/5.0 (compatible; Testbot/1.0)';

  it('no User-Agent, no rules', () => {
    expect(UaSwitch.rulesFor(5, null)).toEqual([]);
    expect(UaSwitch.rulesFor(5, '')).toEqual([]);
  });

  it('a User-Agent for a tab comes with the rule that outranks it on Google\'s hosts', () => {
    const rules = UaSwitch.rulesFor(5, UA);
    expect(rules).toHaveLength(2);
    const [set, skip] = rules;
    expect(set).toEqual(UaSwitch.ruleFor(5, UA));
    expect(skip).toEqual(UaSwitch.googleAllowRule());
    expect(skip.action).toEqual({ type: 'allow' });
    // Chrome applies a modifyHeaders rule only when its priority is higher
    // than every matching allow rule's.
    expect(skip.priority).toBeGreaterThan(set.priority);
    expect(skip.condition.resourceTypes).toEqual(set.condition.resourceTypes);
    expect(typeof skip.condition.regexFilter).toBe('string');
  });

  it('it is one rule for every tab, with an id of its own', () => {
    const skip = UaSwitch.googleAllowRule();
    expect(skip.id).toBe(UaSwitch.GOOGLE_ALLOW_RULE_ID);
    expect(skip.condition.tabIds).toBeUndefined();
    expect(UaSwitch.rulesFor(5, UA)[1]).toEqual(UaSwitch.rulesFor(77, UA)[1]);
  });

  // An allow rule outranks every lower-priority rule of the extension. The
  // rules that guard the worker's own requests are for requests with no tab
  // (tab -1): the local addresses Analyze must never reach, and Google's
  // search paths. This one's pattern also matches names that are this
  // computer (google.lvh.me, google.nip.io, google.lan), so it must never
  // meet a request with no tab.
  it('it is for tabs only, so it can never outrank a guard on the worker\'s own requests', () => {
    const skip = UaSwitch.googleAllowRule();
    expect(skip.condition.excludedTabIds).toEqual([-1]);
    const guards = PageCheck.localBlockRules().concat(PageCheck.googleSearchBlockRule());
    guards.forEach((guard) => expect(guard.condition.tabIds).toEqual([-1]));
    // The names are real: the pattern does match them, which is why the
    // exclusion is what holds, not the pattern.
    const pattern = new RegExp(skip.condition.regexFilter, 'i');
    ['http://google.lvh.me/', 'http://google.nip.io/admin', 'http://google.lan/'].forEach((url) => expect(pattern.test(url)).toBe(true));
  });

  // Chrome refuses a rule id past 2^31 - 1 ("expected integer, found
  // number"). The first build numbered this rule from the tab's id, and a
  // tab id on the Linux runner was large enough for the sum to pass that:
  // "View as" failed there. Whatever the tab, every id must be one Chrome
  // takes whenever the tab's own rule id is.
  it.each([0, 5, 4242, 1_900_000_000, 2 ** 31 - 1 - 900000])('every rule id for tab %i is one Chrome takes', (tabId) => {
    UaSwitch.rulesFor(tabId, UA).forEach((rule) => {
      expect(Number.isInteger(rule.id)).toBe(true);
      expect(rule.id).toBeGreaterThan(0);
      expect(rule.id).toBeLessThanOrEqual(2 ** 31 - 1);
    });
    const ids = UaSwitch.rulesFor(tabId, UA).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  const re = new RegExp(UaSwitch.rulesFor(5, UA)[1].condition.regexFilter, 'i');

  it.each([
    'https://www.google.com/', 'https://www.google.com/search?q=x', 'https://google.com', 'http://www.google.co.uk/maps',
    'https://accounts.google.com/signin', 'https://maps.google.com.au/?cid=1', 'https://www.google.com.:443/search',
    'https://scholar.google.de/scholar?q=x'
  ])('skips %s', (url) => {
    expect(re.test(url)).toBe(true);
  });

  it.each([
    'https://example.com/', 'https://example.com/?next=https://www.google.com/', 'https://google.com.evil.example/',
    'https://www.google.co.uk.attacker.example/', 'https://notgoogle.com/', 'https://www.googleadservices.com/x',
    'https://www.bing.com/search?q=google.com'
  ])('still rewrites %s', (url) => {
    expect(re.test(url)).toBe(false);
  });
});

describe('no shipped file can slip past the guards', () => {
  function shipped(dir, out = []) {
    readdirSync(dir).forEach((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) shipped(path, out);
      else if (name.endsWith('.js')) out.push(path);
    });
    return out;
  }
  // Code only: a comment that says "fetch(" is not a request.
  const code = (path) => readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n').filter((line) => !/^\s*\/\//.test(line)).join('\n');
  // A call to the browser's own fetch: not sbwFetch(...), ownFetch(...) or
  // a method named fetch.
  const RAW_FETCH = '(^|[^.\\w])fetch\\(';
  const rawFetches = (src) => (src.match(new RegExp(RAW_FETCH, 'gm')) || []).length;
  const callers = shipped(EXTENSION)
    .filter((path) => rawFetches(code(path)) > 0)
    .map((path) => relative(EXTENSION, path))
    .sort();

  it('only five files call fetch at all', () => {
    expect(callers).toEqual([
      'src/background/service-worker.js', // ownFetch, for Link Check, Hreflang and Rendering
      'src/content/bing-ai.js',           // a blob: file Bing's page already made
      'src/lib/api.js',                   // seobandwagon.com only (tests/unit/api.test.js)
      'src/lib/fullpage-capture.js',      // a data: URL of the screenshot it just took
      'src/lib/serp-page-check.js'        // Analyze on Google, behind fetchable()
    ]);
  });

  it('the worker has one, inside ownFetch, behind the check', () => {
    const src = code(join(EXTENSION, 'src/background/service-worker.js'));
    expect(rawFetches(src)).toBe(1);
    const fn = /function ownFetch\(url, init\) \{([\s\S]*?)\n\}/.exec(src);
    expect(fn, 'ownFetch(url, init) in the worker').not.toBeNull();
    const body = fn[1];
    expect(rawFetches(body)).toBe(1);
    expect(body).toMatch(/SBWLinkCheck\.isGoogleSearch\(url\)/);
    expect(body.indexOf('isGoogleSearch')).toBeLessThan(body.search(new RegExp(RAW_FETCH, 'm')));
    expect(body.indexOf('await googleBlockReady')).toBeLessThan(body.search(new RegExp(RAW_FETCH, 'm')));
  });

  it('the screenshot\'s fetch reads a data: URL it was handed, never an address', () => {
    const src = code(join(EXTENSION, 'src/lib/fullpage-capture.js'));
    expect(rawFetches(src)).toBe(1);
    expect(src).toMatch(/fetch\(dataUrl\)/);
  });

  it('the Bing script\'s fetch reads a blob: file the page made, never an address', () => {
    const src = code(join(EXTENSION, 'src/content/bing-ai.js'));
    expect(rawFetches(src)).toBe(1);
    expect(src).toMatch(/read: \(url\) => fetch\(url\)/);
    expect(src).toMatch(/link\.href\.startsWith\('blob:'\)/);
    expect((src.match(/deps\.read\(/g) || [])).toEqual(['deps.read(']);
    expect(src.indexOf("startsWith('blob:')")).toBeLessThan(src.indexOf('deps.read('));
  });

  it('the worker installs the block rule when it starts, and waits for it before a request', () => {
    const src = code(join(EXTENSION, 'src/background/service-worker.js'));
    expect(src).toMatch(/const googleBlockReady = chrome\.declarativeNetRequest\.updateSessionRules\(\{\s*removeRuleIds: \[SBWSerpPageCheck\.GOOGLE_RULE_ID\],\s*addRules: \[SBWSerpPageCheck\.googleSearchBlockRule\(\)\]/);
    // And the worker's redirect hops reach the watch.
    expect(src).toMatch(/onBeforeRedirect\.addListener\(\(details\) => allUrlsGate\.run\(\(\) => \{\s*googleHops\.onRedirect\(details\);/);
  });
});
