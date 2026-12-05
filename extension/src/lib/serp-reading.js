// SEO Bandwagon — what the panel and the popup read off a results page
//
// Three small pure helpers, left from 1.15.0's one-site "Rank reading" (which
// "Save results" replaced in 1.16.0, src/lib/serp-page.js):
//   placeOf(doc, place)  the place Google lists for the search
//   signedInOf(doc)      whether the person was signed in to Google
//   absentLine(site, n)  the popup's "<site> is not in these N results"
// No chrome.*, no fetch, no DOM except through the page passed as an argument.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSerpReading` when loaded as a content script, classic
// <script> or via importScripts, and exports via CommonJS when loaded by
// Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWSerpReading = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  const MAX_PLACE = 120;

  /** "<site> is not in these N results": the popup's line. */
  function absentLine(site, n) {
    return `${site} is not in these ${n} result${n === 1 ? '' : 's'}.`;
  }

  // ---------- what is read off the page ----------

  function clean(text) {
    return String(text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Google's footer line under the results: "Seattle, Washington - From your
  // IP address", or "Using precise location", "Based on your past activity".
  const FOOTER_SOURCE_RE = /^(.{1,120}?)\s*[-–—]\s*(From your IP address|Using precise location|Based on your past activity|From your Google Account|Based on your search history)\.?$/i;

  /**
   * The place Google lists for this search, as it shows it, or null: the
   * readable place of a location chosen in the extension (`place`, from the
   * `uule` in the address), else the footer's location line.
   */
  function placeOf(doc, place) {
    const chosen = clean(place);
    if (chosen) return chosen.slice(0, MAX_PLACE);
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    const scope = doc.querySelector('#sfooter, #footcnt') || doc;
    const links = scope.querySelectorAll('a[role="button"], a, [role="button"]');
    for (let i = 0; i < links.length; i++) {
      const m = FOOTER_SOURCE_RE.exec(clean(links[i].textContent));
      if (m && clean(m[1])) return clean(m[1]).slice(0, MAX_PLACE);
    }
    return null;
  }

  /**
   * Whether the person was signed in to Google on this page: true when the
   * account button is there, false when the page offers "Sign in", null when
   * it shows neither. The account's name and address are never read.
   */
  function signedInOf(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    if (doc.querySelector('[aria-label^="Google Account"]')) return true;
    if (doc.querySelector('a[href*="accounts.google.com/ServiceLogin"], a[href*="accounts.google.com/v3/signin"]')) return false;
    return null;
  }

  return {
    placeOf,
    signedInOf,
    absentLine
  };
});
