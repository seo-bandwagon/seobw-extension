// Unit tests for src/lib/private-search.js (1.17.0): the search addresses the
// worker opens for Search Console's row icons and for seobandwagon.com's
// rank tracker, what a site request must carry, and the private window with
// its fallback to a normal one. Nothing is opened or requested here: the
// browser is a fake.

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

await import('../../extension/src/lib/private-search.js');
const P = globalThis.SBWPrivateSearch;

const SWITCHES = '"Allow in Private" (Brave) or "Allow in Incognito" (Chrome)';

describe('googleSearchUrl', () => {
  it('is Search Console\'s address exactly as before: q, the country, pws=0', () => {
    expect(P.googleSearchUrl('emergency plumber', { gl: 'us' }))
      .toBe('https://www.google.com/search?q=emergency+plumber&gl=us&pws=0');
    expect(P.googleSearchUrl('emergency plumber'))
      .toBe('https://www.google.com/search?q=emergency+plumber&pws=0');
    expect(P.googleSearchUrl('a&b=c #1', { gl: 'de' }))
      .toBe('https://www.google.com/search?q=a%26b%3Dc+%231&gl=de&pws=0');
  });

  it('adds the language before pws=0 when it has one', () => {
    expect(P.googleSearchUrl('plumber', { gl: 'gb', hl: 'en' }))
      .toBe('https://www.google.com/search?q=plumber&gl=gb&hl=en&pws=0');
    expect(P.googleSearchUrl('encanador', { gl: 'br', hl: 'pt-BR' }))
      .toBe('https://www.google.com/search?q=encanador&gl=br&hl=pt-BR&pws=0');
  });

  it('leaves out a country or language that is not one', () => {
    expect(P.googleSearchUrl('x', { gl: 'USA', hl: 'english' })).toBe('https://www.google.com/search?q=x&pws=0');
    expect(P.googleSearchUrl('x', { gl: 'US' })).toBe('https://www.google.com/search?q=x&pws=0');
    expect(P.googleSearchUrl('x', { gl: ['us'], hl: ['en'] })).toBe('https://www.google.com/search?q=x&pws=0');
  });
});

describe('bingSearchUrl', () => {
  it('carries the country as cc and the language as setlang', () => {
    expect(P.bingSearchUrl('emergency plumber', { gl: 'us', hl: 'en' }))
      .toBe('https://www.bing.com/search?q=emergency+plumber&cc=us&setlang=en');
    expect(P.bingSearchUrl('plumber')).toBe('https://www.bing.com/search?q=plumber');
    expect(P.bingSearchUrl('plumber', { hl: 'zh-Hant' })).toBe('https://www.bing.com/search?q=plumber&setlang=zh-Hant');
  });
});

describe('siteSearchUrl: what seobandwagon.com may ask for', () => {
  const ask = (fields) => P.siteSearchUrl({ type: 'openPrivateSearch', ...fields });

  it('builds Google\'s address from the fields alone', () => {
    expect(ask({ engine: 'google', query: '  emergency plumber ', gl: 'us', hl: 'en' }))
      .toBe('https://www.google.com/search?q=emergency+plumber&gl=us&hl=en&pws=0');
    expect(ask({ engine: 'google', query: 'plumber' })).toBe('https://www.google.com/search?q=plumber&pws=0');
  });

  it('builds Bing\'s address from the fields alone', () => {
    expect(ask({ engine: 'bing', query: 'emergency plumber', gl: 'us', hl: 'en' }))
      .toBe('https://www.bing.com/search?q=emergency+plumber&cc=us&setlang=en');
    expect(ask({ engine: 'bing', query: 'plumber' })).toBe('https://www.bing.com/search?q=plumber');
  });

  it('takes a query of 1 to 400 characters after trimming, and nothing else', () => {
    expect(ask({ engine: 'google', query: 'a'.repeat(400) })).toContain('q=' + 'a'.repeat(400) + '&');
    expect(ask({ engine: 'google', query: '  ' + 'a'.repeat(400) + '  ' })).not.toBeNull();
    expect(ask({ engine: 'google', query: 'a'.repeat(401) })).toBeNull();
    expect(ask({ engine: 'google', query: '' })).toBeNull();
    expect(ask({ engine: 'google', query: '   \n\t ' })).toBeNull();
    expect(ask({ engine: 'google' })).toBeNull();
    expect(ask({ engine: 'google', query: 42 })).toBeNull();
    expect(ask({ engine: 'google', query: ['plumber'] })).toBeNull();
    expect(ask({ engine: 'google', query: { toString: () => 'plumber' } })).toBeNull();
  });

  it('takes only google or bing as the engine', () => {
    for (const engine of ['duckduckgo', 'Google', 'BING', '', undefined, null, ['google'], 'https://evil.example/search']) {
      expect(ask({ engine, query: 'plumber' }), String(engine)).toBeNull();
    }
  });

  it('keeps gl only as two lower-case letters', () => {
    expect(ask({ engine: 'google', query: 'x', gl: 'gb' })).toBe('https://www.google.com/search?q=x&gl=gb&pws=0');
    for (const gl of ['GB', 'gbr', 'g', 'g1', 'gb&hl=xx', ' gb', 42, null]) {
      expect(ask({ engine: 'google', query: 'x', gl }), String(gl)).toBe('https://www.google.com/search?q=x&pws=0');
      expect(ask({ engine: 'bing', query: 'x', gl }), String(gl)).toBe('https://www.bing.com/search?q=x');
    }
  });

  it('keeps hl only as a language tag: 2 or 3 letters, and a region or script of 2 to 4', () => {
    for (const hl of ['en', 'fil', 'pt-BR', 'zh-Hant', 'en-us', 'sr-Latn']) {
      expect(ask({ engine: 'google', query: 'x', hl }), hl).toBe(`https://www.google.com/search?q=x&hl=${hl}&pws=0`);
    }
    for (const hl of ['EN', 'e', 'engl', 'es-419', 'en-', 'en_US', 'en-USAXX', 'en&gl=us', 42, null]) {
      expect(ask({ engine: 'google', query: 'x', hl }), String(hl)).toBe('https://www.google.com/search?q=x&pws=0');
      expect(ask({ engine: 'bing', query: 'x', hl }), String(hl)).toBe('https://www.bing.com/search?q=x');
    }
  });

  it('reads no other field: an address the site sends is never opened', () => {
    expect(ask({ engine: 'google', query: 'x', url: 'https://evil.example/', host: 'evil.example' }))
      .toBe('https://www.google.com/search?q=x&pws=0');
  });

  it('answers null for no message at all', () => {
    expect(P.siteSearchUrl(null)).toBeNull();
    expect(P.siteSearchUrl(undefined)).toBeNull();
    expect(P.siteSearchUrl('openPrivateSearch')).toBeNull();
  });
});

// A stand-in for chrome.windows.create and chrome.runtime.lastError. Each
// entry of `outcomes` is one create's result: { win } or { error }.
function fakeBrowser(outcomes) {
  const api = { runtime: { lastError: undefined }, windows: {} };
  api.windows.create = vi.fn((options, cb) => {
    const next = outcomes.shift() || {};
    api.runtime.lastError = next.error ? { message: next.error } : undefined;
    cb(next.win);
    api.runtime.lastError = undefined;
  });
  return api;
}

describe('openPrivateWindow', () => {
  const URL_ = 'https://www.google.com/search?q=plumber&pws=0';

  it('opens the address in a private window and answers incognito: true', () => {
    const api = fakeBrowser([{ win: { id: 1, incognito: true } }]);
    const answer = vi.fn();
    P.openPrivateWindow(api, URL_, SWITCHES, answer);
    expect(api.windows.create.mock.calls.map((c) => c[0])).toEqual([{ url: URL_, incognito: true }]);
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: true });
  });

  it('answers incognito: true when the window comes back hidden (an extension not allowed in Incognito is not shown it)', () => {
    const api = fakeBrowser([{ win: undefined }]);
    const answer = vi.fn();
    P.openPrivateWindow(api, URL_, SWITCHES, answer);
    expect(api.windows.create).toHaveBeenCalledTimes(1);
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: true });
  });

  it('opens a normal window when the browser refuses, and says which switch allows private ones', () => {
    const api = fakeBrowser([{ error: 'Extension does not have permission for incognito mode' }, { win: { id: 2, incognito: false } }]);
    const answer = vi.fn();
    P.openPrivateWindow(api, URL_, SWITCHES, answer);
    expect(api.windows.create.mock.calls.map((c) => c[0])).toEqual([{ url: URL_, incognito: true }, { url: URL_ }]);
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: false, privateSwitches: SWITCHES });
  });

  it('opens no second window when the one that came back is not private, and says so', () => {
    const api = fakeBrowser([{ win: { id: 3, incognito: false } }]);
    const answer = vi.fn();
    P.openPrivateWindow(api, URL_, SWITCHES, answer);
    expect(api.windows.create).toHaveBeenCalledTimes(1);
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: false, privateSwitches: SWITCHES });
  });

  it('answers ok: false when the normal window fails too', () => {
    const api = fakeBrowser([{ error: 'Incognito mode is disabled.' }, { error: 'No window.' }]);
    const answer = vi.fn();
    P.openPrivateWindow(api, URL_, SWITCHES, answer);
    expect(api.windows.create).toHaveBeenCalledTimes(2);
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: false });
  });
});

// The worker's openPrivateSearch branch is this one call
// (answerSiteMessage in src/background/service-worker.js).
describe('openSiteSearch: the answers seobandwagon.com gets', () => {
  const run = (message, outcomes) => {
    const api = fakeBrowser(outcomes);
    const answer = vi.fn();
    P.openSiteSearch(api, message, SWITCHES, answer);
    return { api, answer };
  };

  it('a valid google request: a private window at Google\'s address', () => {
    const { api, answer } = run({ type: 'openPrivateSearch', engine: 'google', query: 'emergency plumber', gl: 'us', hl: 'en' }, [{ win: { incognito: true } }]);
    expect(api.windows.create.mock.calls[0][0]).toEqual({ url: 'https://www.google.com/search?q=emergency+plumber&gl=us&hl=en&pws=0', incognito: true });
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: true });
  });

  it('a valid bing request: a private window at Bing\'s address', () => {
    const { api, answer } = run({ type: 'openPrivateSearch', engine: 'bing', query: 'emergency plumber', gl: 'us', hl: 'en' }, [{ win: { incognito: true } }]);
    expect(api.windows.create.mock.calls[0][0]).toEqual({ url: 'https://www.bing.com/search?q=emergency+plumber&cc=us&setlang=en', incognito: true });
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: true });
  });

  it('a refused private window: a normal one, and the switch', () => {
    const { answer } = run({ type: 'openPrivateSearch', engine: 'bing', query: 'plumber' }, [{ error: 'refused' }, { win: { incognito: false } }]);
    expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: true, incognito: false, privateSwitches: SWITCHES });
  });

  it('an empty query or an unknown engine: ok: false, and no window', () => {
    for (const message of [
      { type: 'openPrivateSearch', engine: 'google', query: '' },
      { type: 'openPrivateSearch', engine: 'google', query: '   ' },
      { type: 'openPrivateSearch', engine: 'google', query: 'a'.repeat(401) },
      { type: 'openPrivateSearch', engine: 'yahoo', query: 'plumber' },
      { type: 'openPrivateSearch', query: 'plumber' }
    ]) {
      const { api, answer } = run(message, []);
      expect(api.windows.create).not.toHaveBeenCalled();
      expect(answer).toHaveBeenCalledExactlyOnceWith({ ok: false });
    }
  });
});

// The worker loads the module, and its branches stay this thin.
describe('the worker', () => {
  const sw = readFileSync(resolve('extension/src/background/service-worker.js'), 'utf8');
  const fn = (name) => {
    const m = new RegExp(`\\nfunction ${name}\\([^)]*\\) \\{([\\s\\S]*?)\\n\\}`).exec(sw);
    expect(m, name).not.toBeNull();
    return m[1];
  };

  it('loads private-search.js', () => {
    expect(sw).toMatch(/importScripts\([^)]*'\.\.\/lib\/private-search\.js'/);
  });

  it('answers the site\'s openPrivateSearch with openSiteSearch, asynchronously', () => {
    expect(fn('answerSiteMessage')).toMatch(/if \(message\.type === 'openPrivateSearch'\) \{\s*SBWPrivateSearch\.openSiteSearch\(chrome, message, SBWBrowser\.privateSwitches, sendResponse\);\s*return true;\s*\}/);
  });

  it('opens Search Console\'s private search through the same window and fallback', () => {
    expect(sw).toMatch(/request\.action === 'openIncognitoSearch'[\s\S]{0,300}SBWPrivateSearch\.openPrivateWindow\(chrome, rowSearchUrl\(request, query\), SBWBrowser\.privateSwitches, sendResponse\)/);
    expect(fn('gscSearchUrl')).toMatch(/return SBWPrivateSearch\.googleSearchUrl\(query, \{ gl \}\);/);
    expect(fn('rowSearchUrl')).toMatch(/request\.engine === 'bing' \? SBWPrivateSearch\.bingSearchUrl\(query\) : gscSearchUrl\(query, request\.gl\);/);
  });

  it('takes site messages only from seobandwagon.com, by ID or through the bridge', () => {
    expect(sw).toMatch(/onMessageExternal\.addListener\(\(message, sender, sendResponse\) => \{\s*if \(sender\.origin !== SBWSiteLinks\.SITE_ORIGIN\) \{\s*sendResponse\(\{ ok: false \}\);\s*return false;\s*\}\s*return answerSiteMessage\(message, sendResponse\);/);
    expect(sw).toMatch(/if \(!SBWSiteLinks\.isBridgeSender\(sender, chrome\.runtime\.id\)\) \{\s*sendResponse\(\{ ok: false \}\);\s*return false;\s*\}\s*return answerSiteMessage\(request\.message, sendResponse\);/);
  });
});

// The bridge reaches the worker from the rank tracker too, in every package
// (the manifest is shared; tests/unit/build-targets.test.js holds the Edge
// one), with no host the extension did not already have.
describe('the manifest', () => {
  const m = JSON.parse(readFileSync(resolve('extension/manifest.json'), 'utf8'));
  const bridge = m.content_scripts.find((c) => c.js.includes('src/content/site-bridge.js'));

  it('runs the bridge on the rank tracker, top frame only', () => {
    expect(bridge.matches).toEqual([
      'https://seobandwagon.com/dashboard/api-keys*',
      'https://seobandwagon.com/seo-chrome-extension/welcome*',
      'https://seobandwagon.com/dashboard/rank-tracker*'
    ]);
    expect(bridge.all_frames).toBe(false);
  });

  it('every bridge page is under a host the extension already has', () => {
    expect(m.host_permissions).toContain('https://seobandwagon.com/*');
    expect(m.externally_connectable.matches).toEqual(['https://seobandwagon.com/*']);
    for (const match of bridge.matches) expect(match.startsWith('https://seobandwagon.com/')).toBe(true);
  });
});
