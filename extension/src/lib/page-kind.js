// SEO Bandwagon — what kind of page a tab's address is
//
// The one side panel follows the active tab. It reads the address alone to
// decide what the page is (Google results, your site, a directory, another
// site, or nothing to read) and which of its tabs goes with that.
//
// The Google host list is GOOGLE_SERP_HOSTS from src/lib/sbw-data.js, copied
// because that file is an ES module and this one is a classic script.
// tests/unit/page-kind.test.js keeps the two equal.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWPageKind` as a classic <script>, and exports via CommonJS
// when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWPageKind = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const GOOGLE_SERP_HOSTS = new Set([
    'www.google.com', 'www.google.co.uk', 'www.google.ca', 'www.google.com.au',
    'www.google.de', 'www.google.fr', 'www.google.es', 'www.google.it',
    'www.google.nl', 'www.google.co.in',
    'www.google.com.br', 'www.google.com.mx', 'www.google.co.jp', 'www.google.pl',
    'www.google.se', 'www.google.no', 'www.google.dk', 'www.google.fi',
    'www.google.be', 'www.google.at', 'www.google.ch', 'www.google.ie',
    'www.google.co.nz', 'www.google.co.za', 'www.google.pt', 'www.google.com.tr',
    'www.google.com.sg', 'www.google.com.ph', 'www.google.com.ar', 'www.google.co.id'
  ]);

  const LABELS = Object.freeze({
    google: 'Google results',
    none: 'Nothing to read here',
    own: 'Your site',
    directory: 'Directory',
    other: 'Other site'
  });

  // The panel tab each kind belongs to; null leaves the tab where it is.
  const KIND_TAB = Object.freeze({
    google: 'search',
    own: 'page',
    directory: 'local',
    other: 'page',
    none: null
  });

  function isGoogleSerp(url) {
    try {
      const u = new URL(url);
      return GOOGLE_SERP_HOSTS.has(u.hostname.toLowerCase()) && u.pathname === '/search';
    } catch (e) {
      return false;
    }
  }

  /** An http or https address. */
  function isWeb(url) {
    try {
      return /^https?:\/\//i.test(String(url || ''));
    } catch (e) {
      return false;
    }
  }

  /** A caller's predicate: a missing or throwing one counts as "no". */
  function ask(predicate, value) {
    try {
      return !!predicate(value);
    } catch (e) {
      return false;
    }
  }

  /**
   * 'google', 'none', 'own', 'directory' or 'other', tested in that order.
   * `deps.isOwn` gets the lowercased host, `deps.isDirectory` the address.
   * A search engine's results are never a directory.
   */
  function kindOf(url, deps) {
    if (isGoogleSerp(url)) return 'google';
    if (!isWeb(url)) return 'none';
    let u;
    try {
      u = new URL(url);
    } catch (e) {
      return 'none';
    }
    const host = u.hostname.toLowerCase();
    const d = deps || {};
    if (ask(d.isOwn, host)) return 'own';
    const bingSearch = /(^|\.)bing\.com$/.test(host) && u.pathname === '/search';
    if (!bingSearch && ask(d.isDirectory, url)) return 'directory';
    return 'other';
  }

  /**
   * The tab to show after the page changes. The panel moves only when the
   * kind changes, so a tab the person picked stays while they browse.
   */
  function nextTab({ prevKind, kind, current, tabs }) {
    const tab = KIND_TAB[kind];
    if (kind === prevKind || !tab) return current;
    return tabs.includes(tab) ? tab : 'page';
  }

  return { LABELS, KIND_TAB, isGoogleSerp, isWeb, kindOf, nextTab };
});
