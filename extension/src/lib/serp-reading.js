// SEO Bandwagon — save a rank reading (1.15.0)
//
// Pure logic for "Rank reading" in the results panel on Google
// (src/overlay/serp-overlay.js), the worker's send (src/lib/serp-reading-service.js)
// and the popup's absent-site line. No chrome.*, no fetch, no DOM except the
// two page readers (placeOf, signedInOf), which take the page as an argument.
//
// A reading is one person's results page for their own location, as Google
// showed it to them: "your site was #6 in these 7 results, on this day, in this
// place". It is saved to the account only when the person clicks, and only with
// a key and the yes to `rankReading` (src/lib/consent.js). It is never the rank
// tracker's own check (a country-level US desktop position, DataForSEO's), and
// it is never sent as one. Nothing here fetches a page: the numbers come from
// what a person opened and, for page 2 and later, added to Collect
// (src/lib/serp-collect.js, whose `absoluteExact` and `missing` are used as
// they are, never recounted here).
//
// The route (website repo, extension contract of 2026-11-29), under the key's
// `readings` scope; a key minted before that scope answers 403 (Reconnect):
//   POST /api/v1/keywords/readings
//     { keyword, gl?, hl?, domain, found, position, url, pages, capturedAt,
//       placeName, signedInToGoogle }
//     keyword  the search as typed, lowercased, punctuation kept (as
//              POST /api/v1/keywords takes it)
//     gl, hl   the page's country and language; left out when not known
//     domain   the site the person listed in Options, "Your sites"
//     found    whether it is in the pages covered
//     position its exact organic position counted over the pages covered, an
//              integer of 1 or more; null when not found
//     url      its ranking page's address; null when not found or when
//              Google hid the page behind a redirect (only the site is known)
//     pages    the Google page numbers covered, 1 to 10, for example [1, 2]
//     capturedAt  when the page was read (ISO 8601)
//     placeName   the place Google lists for the search (the footer's
//              location line, or the place of a location chosen in the
//              extension), or null
//     signedInToGoogle  true, false, or null when the page does not say
//   → 201 { status: 'saved' } · 200 { status: 'replaced' } (the same keyword
//     and UTC day again) or { status: 'kept' } (the stored reading is newer) ·
//     409 { error: 'no_tracker' } or { error: 'not_tracked', trackerId } (offer
//     "Add to my keywords" to that tracker, then save again) · 403 · 400 · 429
//     (30 a minute) · 404 from a site without the route yet.
//   The site holds a reading on the person's tracker for `domain` (the exact
//   host, no subdomain matching) in that market, and `capturedAt` must be within
//   the last 7 days and at most 5 minutes ahead; `gl` and `hl` left out count
//   for the account's United States, English tracker.
// Nothing else is sent: never another result's address, title or snippet.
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

  const FLOW = 'rankReading';
  const MAX_PAGES = 10;
  const MAX_POSITION = 1000;
  const MAX_PLACE = 120;
  const MAX_AGE_MS = 7 * 86400000;

  // The libraries this one reads are looked up when a function runs, not when
  // this file loads: in the content script serp-keywords.js loads after the
  // overlay, and in the worker after most others.
  function lib(name, file) {
    if (typeof globalThis !== 'undefined' && globalThis[name]) return globalThis[name];
    return typeof require === 'function' ? require(file) : null;
  }
  const Settings = () => lib('SBWSerpSettings', './serp-settings.js');
  const Keywords = () => lib('SBWSerpKeywords', './serp-keywords.js');

  // ---------- the words of the yes ----------
  //
  // The same words as FLOWS.rankReading in src/lib/consent.js, which the
  // content script does not load; tests/unit/serp-reading.test.js fails when
  // the two differ.
  const DISCLOSURE = {
    title: 'Save rank readings to your account?',
    sends: 'When you click Save on a rank reading in the panel on a Google results page you opened, with an account connected: the words of that search, Google’s country and language for it, the site you listed in Your sites and whether it is in the pages you have open or added, its position there and its address, the Google page numbers covered, the time you read the page, the place Google lists for the search (such as a city or ZIP code) and whether you were signed in to Google. Never another result’s address, title or snippet, never anything from a page you did not open or add, never a request to Google, and never without your click.',
    why: 'So SEO Bandwagon can keep it in your account with the keyword it is for, as your own reading with its date and place, apart from your rank tracker’s own checks, which it never replaces.'
  };

  // ---------- numbers: the pages and the sites ----------

  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  function pageNumbers(summary) {
    return ((summary && summary.pages) || []).map((p) => p && p.page).filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_PAGES)
      .sort((a, b) => a - b);
  }

  /** [1] → "page 1", [1, 2, 3] → "pages 1 to 3". */
  function pagesPhrase(pages) {
    const last = pages[pages.length - 1];
    return pages.length === 1 || last === undefined ? `page ${last === undefined ? 1 : last}` : `pages ${pages[0]} to ${last}`;
  }

  /** [2] → "page 2", [2, 3] → "pages 2 and 3", [2, 3, 4] → "pages 2, 3 and 4". */
  function pageList(pages) {
    if (pages.length === 1) return `page ${pages[0]}`;
    return `pages ${pages.slice(0, -1).join(', ')} and ${pages[pages.length - 1]}`;
  }

  /**
   * What can be saved for each listed site, from the pages the person has
   * open or added.
   *   combined  { rows, summary } as SBWSerpCollect.combine() answers, with
   *             the open page counted in (the worker's 'peek')
   *   sites     the bare hosts from Options, "Your sites"
   * → { pages: [1, 2], missing: [], results: 17, unread: 0, sites: [entry] }
   * entry: { site, found, position, page, url, capturedAt,
   *          offer: 'found' | 'absent' | 'blocked',
   *          blocked?: 'add_pages' | 'unread' | 'none', addPages?: [2] }
   * `position` is Collect's own exact absolute position, and an entry whose
   * position is not exact, or that claims "not in pages 1 to N" with a page in
   * between left out, is never offered.
   */
  function plan(input) {
    const S = Settings();
    const combined = (input && input.combined) || {};
    const rows = Array.isArray(combined.rows) ? combined.rows : [];
    const summary = combined.summary || {};
    const sites = Array.isArray(input && input.sites) ? input.sites : [];
    const pages = pageNumbers(summary);
    const missing = (Array.isArray(summary.missing) ? summary.missing : []).filter((n) => Number.isInteger(n));
    const unread = rows.filter((r) => r && r.siteUnknown).length;
    const latest = rows.map((r) => (r && typeof r.capturedAt === 'string' ? r.capturedAt : '')).sort().pop() || null;
    const out = { pages, missing, results: rows.length, unread, sites: [] };

    sites.forEach((site) => {
      const entry = { site, found: false, position: null, page: null, url: null, capturedAt: null, offer: 'blocked', blocked: 'none' };
      out.sites.push(entry);
      if (!rows.length || !pages.length) return;

      const hit = rows.find((r) => r && !r.siteUnknown && S.isOwnSite(r.domain, [site]));
      if (hit) {
        entry.found = true;
        entry.page = num(hit.page);
        entry.capturedAt = typeof hit.capturedAt === 'string' ? hit.capturedAt : null;
        entry.url = hit.urlResolved === false || typeof hit.url !== 'string' || !hit.url ? null : hit.url;
        const exact = typeof hit.absoluteExact === 'number' ? hit.absoluteExact : null;
        if (exact !== null && exact >= 1) {
          entry.position = exact;
          entry.offer = 'found';
          delete entry.blocked;
        } else {
          entry.blocked = 'add_pages';
          entry.addPages = missing.filter((n) => entry.page === null || n < entry.page);
        }
        return;
      }
      // Not in what was read: it can be said only for pages 1 to N with none
      // left out, and only if every result's site could be read.
      entry.capturedAt = latest;
      if (missing.length) { entry.blocked = 'add_pages'; entry.addPages = missing.slice(); return; }
      if (unread) { entry.blocked = 'unread'; return; }
      entry.offer = 'absent';
      delete entry.blocked;
    });
    return out;
  }

  // ---------- the words on the panel ----------

  /** What a site's line says about the results covered. */
  function siteLine(entry, thePlan) {
    const n = thePlan.results;
    const results = `${n} result${n === 1 ? '' : 's'}`;
    if (entry.found) {
      return entry.position === null
        ? `${entry.site} is in these ${results}, but its position is not exact yet.`
        : `${entry.site} is #${entry.position} in these ${results}.`;
    }
    if (entry.blocked === 'unread') return `${entry.site} is not among the ${n - thePlan.unread} results whose site could be read (${thePlan.unread} could not be).`;
    return absentLine(entry.site, n);
  }

  /** "<site> is not in these N results": the popup's line and the panel's. */
  function absentLine(site, n) {
    return `${site} is not in these ${n} result${n === 1 ? '' : 's'}.`;
  }

  /** The button's words, or '' when the entry cannot be saved. */
  function buttonLabel(entry, thePlan) {
    if (entry.offer === 'found') return `Save #${entry.position} for ${entry.site}`;
    if (entry.offer === 'absent') return `Save: ${entry.site} not in ${pagesPhrase(thePlan.pages)}`;
    return '';
  }

  /** Why an entry cannot be saved, and what to do, in words. */
  function blockedWords(entry) {
    if (entry.blocked === 'add_pages' && entry.addPages && entry.addPages.length) {
      return `Add ${pageList(entry.addPages)} to save a reading, so the position is exact.`;
    }
    if (entry.blocked === 'unread') return 'Not saved: some results’ sites could not be read, so it cannot be said it is missing.';
    return '';
  }

  /** The key for a saved entry: a new page or position makes a new reading. */
  function entrySig(entry, thePlan) {
    const pages = (thePlan && thePlan.pages) || [];
    return [entry.site, entry.offer, entry.found ? entry.position : 'absent', pages.join(',')].join('|');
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

  // ---------- what is sent ----------

  /**
   * The reading to send for one entry, before the worker checks it. `ctx`:
   * { keyword (the search), market: { gl, hl }, place, signedIn, now (ISO) }.
   * null when the entry cannot be saved.
   */
  function reading(entry, thePlan, ctx) {
    if (!entry || (entry.offer !== 'found' && entry.offer !== 'absent')) return null;
    const c = ctx || {};
    const m = c.market || {};
    return {
      keyword: c.keyword,
      gl: m.gl,
      hl: m.hl,
      domain: entry.site,
      found: entry.offer === 'found',
      position: entry.offer === 'found' ? entry.position : null,
      url: entry.offer === 'found' ? entry.url : null,
      pages: thePlan.pages.slice(),
      capturedAt: entry.capturedAt || c.now,
      placeName: c.place === undefined ? null : c.place,
      signedInToGoogle: typeof c.signedIn === 'boolean' ? c.signedIn : null
    };
  }

  const HL_OK = /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/;

  /**
   * The body for POST /api/v1/keywords/readings: exactly the fields the route
   * takes and nothing else, checked. Anything the overlay's reading carries
   * beyond them is dropped here, so a title or snippet cannot ride along.
   *   → { ok: true, body } or { ok: false, reason }
   */
  function body(raw, now) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const keyword = Keywords().keywordOf(r.keyword);
    if (!keyword) return { ok: false, reason: 'not_a_keyword' };
    const domain = Settings().siteOf(r.domain);
    if (!domain) return { ok: false, reason: 'invalid' };
    if (typeof r.found !== 'boolean') return { ok: false, reason: 'invalid' };
    const pages = Array.isArray(r.pages) ? r.pages : [];
    const clearPages = Array.from(new Set(pages.filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_PAGES))).sort((a, b) => a - b);
    if (!clearPages.length || clearPages.length !== pages.length) return { ok: false, reason: 'invalid' };

    let position = null;
    let url = null;
    if (r.found) {
      if (!Number.isInteger(r.position) || r.position < 1 || r.position > MAX_POSITION) return { ok: false, reason: 'invalid' };
      position = r.position;
      url = rankingUrl(r.url, domain);
    } else if (r.position !== null && r.position !== undefined) {
      return { ok: false, reason: 'invalid' };
    }

    const here = Date.parse(now);
    const at = Date.parse(r.capturedAt);
    let when = Number.isFinite(at) ? at : here;
    if (!Number.isFinite(when)) return { ok: false, reason: 'invalid' };
    // The site takes a page read within the last 7 days and no more than 5
    // minutes ahead of its clock: a page added a week ago is stale, and a
    // slightly fast clock is read as now.
    if (Number.isFinite(here)) {
      if (when < here - MAX_AGE_MS) return { ok: false, reason: 'stale' };
      if (when > here) when = here;
    }

    const out = { keyword };
    if (typeof r.gl === 'string' && /^[a-z]{2}$/.test(r.gl)) out.gl = r.gl;
    if (typeof r.hl === 'string' && HL_OK.test(r.hl)) out.hl = r.hl;
    out.domain = domain;
    out.found = r.found;
    out.position = position;
    out.url = url;
    out.pages = clearPages;
    out.capturedAt = new Date(when).toISOString();
    const place = typeof r.placeName === 'string' ? clean(r.placeName).slice(0, MAX_PLACE) : '';
    out.placeName = place || null;
    out.signedInToGoogle = typeof r.signedInToGoogle === 'boolean' ? r.signedInToGoogle : null;
    return { ok: true, body: out };
  }

  // The ranking page's address, only if it is on the site that was listed:
  // an address of any other site is never sent.
  function rankingUrl(value, domain) {
    if (typeof value !== 'string' || value.length > 2048) return null;
    let u;
    try { u = new URL(value); } catch (e) { return null; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return Settings().isOwnSite(u.hostname, [domain]) ? u.href : null;
  }

  // ---------- what the route answered ----------

  /**
   * An sbwFetch result as the panel needs it:
   *   { state: 'saved' } · { state: 'replaced' } · { state: 'kept' } ·
   *   { state: 'no_tracker' } · { state: 'not_tracked', trackerId } ·
   *   { state: 'error', code, retryAfter? }
   * with code 'forbidden' (a key made before readings existed: Reconnect),
   * 'unauthorized', 'invalid' (400), 'rate_limited' (429), 'not_available'
   * (404: the site has no such route yet), 'unavailable', 'network', 'error'.
   */
  function saveResult(res) {
    if (!res) return { state: 'error', code: 'error' };
    const d = res.data && typeof res.data === 'object' ? res.data : {};
    if (res.ok) {
      if (d.status === 'kept') return { state: 'kept' };
      return res.status === 200 || d.replaced === true || d.status === 'replaced' ? { state: 'replaced' } : { state: 'saved' };
    }
    if (res.status === 409) {
      if (d.error === 'no_tracker') return { state: 'no_tracker' };
      if (d.error === 'not_tracked') {
        // The tracker the keyword belongs in, so "Add to my keywords" goes there.
        return { state: 'not_tracked', trackerId: typeof d.trackerId === 'string' || typeof d.trackerId === 'number' ? d.trackerId : null };
      }
      return { state: 'error', code: 'error' };
    }
    if (res.status === 404) return { state: 'error', code: 'not_available' };
    if (res.status === 400) return { state: 'error', code: 'invalid' };
    const out = { state: 'error', code: res.code || 'error' };
    if (res.code === 'rate_limited') out.retryAfter = res.retryAfter;
    return out;
  }

  const ERROR_WORDS = {
    no_key: { text: 'Connect free to save readings', action: 'connect' },
    needs_consent: { text: 'Saving a reading sends it to SEO Bandwagon, and asks you first', action: 'consent' },
    forbidden: { text: 'Reconnect to save readings: your key was made before readings existed', action: 'connect' },
    unauthorized: { text: 'Your SEO Bandwagon key was refused. Reconnect to save readings', action: 'connect' },
    rate_limited: { text: 'Too many requests in a minute. Try again shortly', action: 'retry' },
    unavailable: { text: 'SEO Bandwagon is busy. Try again shortly', action: 'retry' },
    network: { text: 'Offline: the reading was not saved', action: 'retry' },
    not_available: { text: 'Saving readings is not available on SEO Bandwagon yet. Nothing was saved', action: null },
    invalid: { text: 'SEO Bandwagon could not take this reading. Nothing was saved', action: null },
    stale: { text: 'This page was read more than 7 days ago. Add it again to save a reading. Nothing was saved', action: null },
    not_a_keyword: { text: 'A search with an operator such as site: cannot be saved as a reading', action: null },
    error: { text: 'The reading was not saved', action: 'retry' },
    reloaded: { text: 'SEO Bandwagon was updated. Reload this page to save a reading', action: null }
  };

  function errorWords(code) {
    return ERROR_WORDS[code] || ERROR_WORDS.error;
  }

  /** What a saved answer says. */
  function savedWords(state, entry, thePlan) {
    const what = entry.offer === 'found' ? `#${entry.position} for ${entry.site}` : `${entry.site} not in ${pagesPhrase(thePlan.pages)}`;
    if (state === 'kept') return 'A newer reading for this search is already saved for today, so this older one was not kept.';
    if (state === 'replaced') return `Saved again: today’s earlier reading is replaced with ${what}.`;
    return `Saved: ${what}, as your own reading for this place, not as your rank tracker’s check.`;
  }

  const TRACK_WORDS = {
    not_tracked: 'This search is not in your rank tracker yet. Add it, then save the reading again.',
    no_tracker: 'You have no rank tracker for this site in this country and language. Add the site on your dashboard, then save the reading again.',
    added: 'Added to your rank tracker. Save the reading again.'
  };

  return {
    FLOW,
    MAX_PAGES,
    DISCLOSURE,
    ERROR_WORDS,
    TRACK_WORDS,
    plan,
    siteLine,
    absentLine,
    buttonLabel,
    blockedWords,
    entrySig,
    pagesPhrase,
    pageList,
    placeOf,
    signedInOf,
    reading,
    body,
    saveResult,
    errorWords,
    savedWords
  };
});
