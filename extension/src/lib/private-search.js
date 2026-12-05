// SEO Bandwagon — the searches the worker opens for a person's click (1.17.0)
//
// Two callers, one set of addresses:
//   - Search Console's row icons (1.10.2): a row's query on Google, in a new
//     tab or a private window (the worker's openSearch and
//     openIncognitoSearch, through gscSearchUrl);
//   - seobandwagon.com's rank tracker (1.17.0): a keyword's "open in a
//     private window" icon. A web page can't open a private window, so the
//     site asks the worker with { type: 'openPrivateSearch', engine, query,
//     gl?, hl? } (answerSiteMessage, by ID or through the Connect bridge).
//     The address is built here from those fields alone, so the site can
//     only ever open a Google or Bing search, never an address of its own.
//
// The window is the person's own search, opened by their click in a tab, so
// it is not the worker's request that the Google rule (1.15.1) stops.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWPrivateSearch` when loaded via importScripts, and exports
// via CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWPrivateSearch = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  const MAX_QUERY = 400;
  const ENGINES = ['google', 'bing'];
  const COUNTRY = /^[a-z]{2}$/;
  const LANGUAGE = /^[a-z]{2,3}(-[a-zA-Z]{2,4})?$/;

  function country(gl) {
    return typeof gl === 'string' && COUNTRY.test(gl) ? gl : null;
  }

  function language(hl) {
    return typeof hl === 'string' && LANGUAGE.test(hl) ? hl : null;
  }

  // Google with personalisation off, so the results are closer to what a
  // report counts. With no `hl` this is Search Console's address as it was
  // before 1.17.0: q, gl, pws=0.
  function googleSearchUrl(query, opts) {
    const o = opts || {};
    const url = new URL('https://www.google.com/search');
    url.searchParams.set('q', query);
    if (country(o.gl)) url.searchParams.set('gl', o.gl);
    if (language(o.hl)) url.searchParams.set('hl', o.hl);
    url.searchParams.set('pws', '0');
    return url.toString();
  }

  // Bing's own names: the market's country is `cc`, the language `setlang`.
  function bingSearchUrl(query, opts) {
    const o = opts || {};
    const url = new URL('https://www.bing.com/search');
    url.searchParams.set('q', query);
    if (country(o.gl)) url.searchParams.set('cc', o.gl);
    if (language(o.hl)) url.searchParams.set('setlang', o.hl);
    return url.toString();
  }

  // The address for a site's openPrivateSearch, or null when the request is
  // not one: a string query of 1 to 400 characters once trimmed, and an
  // engine of exactly 'google' or 'bing'. A gl or hl that isn't a country or
  // a language is left out. No other field is read.
  function siteSearchUrl(message) {
    if (!message || typeof message !== 'object') return null;
    if (!ENGINES.includes(message.engine)) return null;
    if (typeof message.query !== 'string') return null;
    const query = message.query.trim();
    if (query.length < 1 || query.length > MAX_QUERY) return null;
    const opts = { gl: message.gl, hl: message.hl };
    return message.engine === 'bing' ? bingSearchUrl(query, opts) : googleSearchUrl(query, opts);
  }

  // Opens `url` in a new private window. `api` is `chrome` (windows.create
  // with a callback, runtime.lastError). If the browser refuses (the
  // extension is not allowed in private windows: Firefox says so, and so
  // does Chrome when Incognito is turned off), the search opens in a normal
  // window and the answer names the switch that allows private ones
  // (`privateSwitches`, from src/lib/browser.js, which neither Search
  // Console's content script nor the site can read). Chrome opens the
  // private window for an extension not allowed in Incognito but hands back
  // no window, so no window is a private one; a window that comes back not
  // private is the normal window already, and none is opened after it.
  //   answer({ ok: true, incognito: true })
  //   answer({ ok: true, incognito: false, privateSwitches })
  //   answer({ ok: false })   the normal window failed too
  function openPrivateWindow(api, url, privateSwitches, answer) {
    const normal = { ok: true, incognito: false, privateSwitches: privateSwitches };
    api.windows.create({ url: url, incognito: true }, (win) => {
      if (api.runtime.lastError) {
        api.windows.create({ url: url }, () => {
          answer(api.runtime.lastError ? { ok: false } : normal);
        });
        return;
      }
      answer(win && win.incognito === false ? normal : { ok: true, incognito: true });
    });
  }

  // The worker's whole openPrivateSearch branch: { ok: false } and no
  // window for a request that is not one, else openPrivateWindow's answer.
  function openSiteSearch(api, message, privateSwitches, answer) {
    const url = siteSearchUrl(message);
    if (!url) {
      answer({ ok: false });
      return;
    }
    openPrivateWindow(api, url, privateSwitches, answer);
  }

  return {
    MAX_QUERY,
    googleSearchUrl,
    bingSearchUrl,
    siteSearchUrl,
    openPrivateWindow,
    openSiteSearch
  };
});
