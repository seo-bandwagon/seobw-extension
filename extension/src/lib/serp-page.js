// SEO Bandwagon — save the whole results page (1.16.0)
//
// Pure logic for "Save results" in the results panel on Google
// (src/overlay/serp-overlay.js) and the worker's send
// (src/lib/serp-page-service.js). No chrome.*, no fetch; the page is read only
// through the `doc` argument.
//
// One click keeps the ENTIRE results page the person opened (and the pages
// they added to Collect) in their SEO Bandwagon account: every organic
// result, ads, map listings, the AI Overview with its sources, People also
// ask, related searches, the other blocks, and the search's context. The
// extension never requests anything from Google. The page's HTML is never
// sent (it carries the person's Google name and email): every field is
// parsed, cleaned and whitelisted, and body() builds a fresh object with
// exactly the route's fields, in its order, so nothing else can ride along.
//
// The route (website repo), under the key's `readings` scope; a key minted
// before that scope answers 403 (Reconnect):
//   POST /api/v1/serp/pages   JSON, at most 1 MB
//     { recordVersion: 1, captureId, query, gl?, hl?, googleHost,
//       resultFilter ('' | 'web'), pageLanguage?, placeName, placeSource,
//       signedInToGoogle, extensionVersion,
//       pages: [{ page, start, capturedAt, resultStats, organic, ads,
//                 localPack, aiOverview, featuredSnippet, peopleAlsoAsk,
//                 relatedSearches, features }] }
//   → 201 { status: 'saved', pageId, results, pages, sites } ·
//     200 the same with status 'already' · 400 · 401 · 403 · 413 · 429 · 503
//     · 404 from a site without the route yet.
//   `captureId` is the lowercase hex SHA-256 of
//     JSON.stringify([query, gl ?? null, hl ?? null, resultFilter,
//                     pages.map(p => [p.page, p.capturedAt])])
//   over the body's own values. body() leaves it out; withCaptureId() puts it
//   right after recordVersion (the service does that after captureId()).
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSerpPage` when loaded as a content script, classic <script>
// or via importScripts, and exports via CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWSerpPage = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  const RECORD_VERSION = 1;
  const FLOW = 'rankReading';
  const MAX_PAGES = 10;
  const MAX_AGE_MS = 7 * 86400000;
  const MAX_AHEAD_MS = 5 * 60000;

  const LIMITS = {
    organic: 30,
    ads: 12,
    localPack: 20,
    sources: 60,
    paa: 30,
    related: 30,
    query: 300,
    title: 500,
    snippet: 1000,
    description: 1000,
    text: 300,
    aiText: 20000,
    url: 2048,
    // The route's own ceilings (website `src/lib/serp-pages/config.ts` and
    // `shape.ts`, 2026-12-05): over one, it refuses the whole page.
    domain: 255,
    language: 35,
    position: 100,
    absolute: 1000,
    pagePosition: 200,
    redirects: 1000
  };

  const FEATURE_KEYS = ['ai_overview', 'featured_snippet', 'local_pack', 'people_also_ask', 'ads', 'shopping', 'videos', 'top_stories', 'images', 'knowledge_panel', 'related_searches'];
  const PLACE_SOURCES = ['ip', 'precise', 'past_activity', 'account', 'search_history', 'chosen'];
  const TYPES = ['web', 'video', 'forum', 'social', 'pdf'];
  const URL_KNOWN = ['yes', 'site_only', 'no'];
  const AI_STATES = ['none', 'empty', 'loaded'];
  const AI_READS = ['link', 'record', 'card site'];
  const READINGS = ['saved', 'replaced', 'kept', 'not_tracked', 'not_exact'];
  const HL_OK = /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/;
  const LANG_OK = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

  // The libraries this one reads are looked up when a function runs, not when
  // this file loads: in the content script they load after the overlay, and
  // in the worker after most others.
  function lib(name, file) {
    if (typeof globalThis !== 'undefined' && globalThis[name]) return globalThis[name];
    return typeof require === 'function' ? require(file) : null;
  }
  const Serp = () => lib('SBWSerp', './serp.js');
  const Reading = () => lib('SBWSerpReading', './serp-reading.js');
  const Keywords = () => lib('SBWSerpKeywords', './serp-keywords.js');

  // ---------- the words of the yes ----------

  const DISCLOSURE = {
    title: 'Save Google results pages to your account?',
    sends: 'When you click Save in the panel on a Google results page you opened, with an account connected: the words of that search, Google’s country and language for it, and every result on the pages you have open or added, with its position, address, title, description, date and rating; the ads, map listings, AI Overview with its sources, People also ask questions and related searches shown with them; which pages they were and when you read each; the place Google lists for the search (such as a city or ZIP code) and how Google found it; and whether you were signed in to Google. Never your Google name or email, never a page you did not open or add, never a request to Google, and never without your click.',
    why: 'So SEO Bandwagon can keep the page in your account, put your tracked sites’ positions on your rank tracker, and, combined with pages others save and without who saved them, improve its ranking data. Saved pages are never sold.'
  };

  const WORDS = {
    title: 'Save results',
    note: 'Saves every result on the pages you have open or added, and what Google showed around them, to your SEO Bandwagon account. Your tracked sites’ positions go to your rank tracker too. Nothing is sent until you click.',
    already: 'This page was already saved.',
    noAccount: 'Connect free to save results.',
    connect: 'Connect free',
    yes: 'Yes, save this page',
    notNow: 'Not now',
    settings: 'Privacy and settings',
    addKeyword: 'Add to my keywords',
    added: 'Added to your rank tracker. Click Save again to add its position.'
  };

  const ERROR_WORDS = {
    no_key: { text: 'Connect free to save results', action: 'connect' },
    forbidden: { text: 'Reconnect to save results: your key was made before saving results existed', action: 'connect' },
    unauthorized: { text: 'Your SEO Bandwagon key was refused. Reconnect to save results', action: 'connect' },
    rate_limited: { text: 'Too many requests in a minute. Try again shortly', action: 'retry' },
    unavailable: { text: 'SEO Bandwagon could not save this page. Nothing was saved. Try again shortly', action: 'retry' },
    network: { text: 'Offline: the page was not saved', action: 'retry' },
    not_available: { text: 'Saving results is not available on SEO Bandwagon yet. Nothing was saved', action: null },
    invalid: { text: 'SEO Bandwagon could not take this page. Nothing was saved', action: null },
    too_large: { text: 'This page is too large to save. Nothing was saved', action: null },
    stale: { text: 'A page you added was read more than 7 days ago. Add it again, then save. Nothing was saved', action: null },
    not_web: { text: 'Only all results and the Web filter can be saved', action: null },
    empty: { text: 'No results to save on this page', action: null },
    error: { text: 'The page was not saved', action: 'retry' },
    reloaded: { text: 'SEO Bandwagon was updated. Reload this page to save it', action: null }
  };

  function errorWords(code) {
    return ERROR_WORDS[code] || ERROR_WORDS.error;
  }

  // ---------- cleaning ----------

  /** Control characters out, whitespace collapsed, trimmed, cut to `cap`; empty → null. */
  function str(v, cap) {
    if (typeof v !== 'string' && typeof v !== 'number') return null;
    let s = String(v).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/[\u00a0\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cap && s.length > cap) s = s.slice(0, cap).trim();
    return s || null;
  }

  /** An http or https address of at most 2,048 characters, else null. */
  function url(v) {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s || s.length > LIMITS.url || /[\u0000-\u001f\u007f\s]/.test(s)) return null;
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    return u.protocol === 'https:' || u.protocol === 'http:' ? s : null;
  }

  const int = (v, min, max) => (Number.isInteger(v) && v >= min && (max === undefined || v <= max) ? v : null);
  const GOOGLE_HOST_OK = /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/;
  const list = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === 'object' ? v : {});

  // ---------- what the page is ----------

  /**
   * The results tab of an address: '' (all results), 'web' (udm=14 or
   * udm=web), or null for any other tab (tbm set, another udm).
   */
  function resultFilterOf(loc) {
    let params;
    try { params = new URLSearchParams((loc && loc.search) || ''); } catch (e) { params = new URLSearchParams(); }
    if (params.get('tbm')) return null;
    const udm = params.get('udm');
    if (udm === null || udm === '') return '';
    return udm === '14' || udm === 'web' ? 'web' : null;
  }

  function isWebResults(loc) {
    return resultFilterOf(loc) !== null;
  }

  // ---------- what is read off the page ----------

  function call(fn, ...args) {
    if (typeof fn !== 'function') return undefined;
    try { return fn(...args); } catch (e) { return undefined; }
  }

  function urlKnownOf(row) {
    if (row.siteUnknown) return 'no';
    return row.urlResolved === false ? 'site_only' : 'yes';
  }

  /**
   * One results page as the panel reads it:
   *   { search, page }
   * `opts`: { capturedAt (ISO, fixed by the overlay per page load),
   * extensionVersion }. Nothing here is checked or cut: body() does that.
   * Every organic row carries `link`, used only to tell results apart across
   * pages; body() drops it.
   */
  function pageRecord(doc, loc, opts) {
    const o = opts || {};
    const S = Serp();
    const R = Reading();
    const ctx = call(S.searchContext, loc, doc) || {};
    const market = call(Keywords().marketOf, loc, doc) || {};
    const lang = doc && doc.documentElement && typeof doc.documentElement.getAttribute === 'function' ? doc.documentElement.getAttribute('lang') : '';

    const search = { query: ctx.query || '' };
    if (market.gl) search.gl = market.gl;
    if (market.hl) search.hl = market.hl;
    search.googleHost = String((loc && loc.hostname) || '').toLowerCase();
    search.resultFilter = resultFilterOf(loc);
    if (lang) search.pageLanguage = lang;
    search.placeName = call(R.placeOf, doc, ctx.place) || null;
    search.placeSource = call(S.placeSource, doc, ctx.place) || null;
    const signedIn = call(R.signedInOf, doc);
    search.signedInToGoogle = typeof signedIn === 'boolean' ? signedIn : null;
    search.extensionVersion = o.extensionVersion || ctx.extensionVersion || null;

    const organic = list(call(S.parseResults, doc)).map((row) => {
      const known = urlKnownOf(row);
      return {
        position: row.position,
        absolute: null,
        pagePosition: Number.isInteger(row.pagePosition) ? row.pagePosition : null,
        url: known === 'no' ? null : row.url || null,
        urlKnown: known,
        domain: known === 'no' ? null : row.domain || null,
        title: row.title,
        snippet: row.snippet,
        date: row.date,
        siteName: row.siteName,
        displayUrl: row.displayUrl,
        breadcrumb: row.breadcrumb,
        rating: row.rating,
        type: row.type,
        link: row._href || row.url || null
      };
    });

    const sources = list(call(S.aiOverviewSources, doc)).map((c) => ({ url: c.url, domain: c.domain, title: c.title, read: c.read }));
    const page = {
      page: ctx.page,
      start: ctx.start,
      capturedAt: o.capturedAt,
      resultStats: ctx.resultStats || null,
      organic,
      ads: list(call(S.parseAds, doc)),
      localPack: list(call(S.parseLocalPack, doc)),
      aiOverview: { state: ctx.aiState || 'none', text: ctx.aiText || '', redirectCount: ctx.aiRedirectCitations || 0, sources },
      featuredSnippet: call(S.featuredSnippet, doc) || null,
      peopleAlsoAsk: list(call(S.parsePaa, doc)),
      relatedSearches: list(call(S.parseRelatedSearches, doc)),
      features: list(call(S.detectFeatures, doc)).map((f) => f && f.key)
    };
    return { search, page };
  }

  // ---------- the pages together ----------

  // What makes two results the same one, as SBWSerpCollect.matchKey does: the
  // address when it is known, else the link Google rendered.
  function matchKey(r) {
    if (!r) return '';
    if (r.url && r.urlKnown === 'yes') return r.url;
    return r.link || r.url || '';
  }

  /**
   * The open page and Collect's stored ones as one search:
   *   open    a pageRecord()
   *   stored  [{ page, record }], record a pageRecord's `page` part; entries
   *           without a record are skipped
   * → { search, pages }, the open page replacing a stored page of its number,
   * sorted by page, at most 10 (the open page kept), with each organic row's
   * `absolute` filled as SBWSerpCollect.combine() counts `absoluteExact`:
   * 1, 2, 3… over results not seen on an earlier page while no page number is
   * skipped; a repeat and anything after a skipped page is null.
   */
  function join(open, stored) {
    const o = obj(open);
    const openPage = obj(o.page);
    const byNumber = new Map();
    list(stored).forEach((entry) => {
      if (!entry || !entry.record || typeof entry.record !== 'object') return;
      const n = Number.isInteger(entry.page) ? entry.page : entry.record.page;
      if (!Number.isInteger(n)) return;
      byNumber.set(n, Object.assign({}, entry.record, { page: n }));
    });
    const openNumber = openPage.page;
    if (Number.isInteger(openNumber)) byNumber.set(openNumber, openPage);

    let numbers = Array.from(byNumber.keys()).sort((a, b) => a - b);
    if (numbers.length > MAX_PAGES) {
      const keep = numbers.filter((n) => n !== openNumber).slice(0, MAX_PAGES - (byNumber.has(openNumber) ? 1 : 0));
      numbers = keep.concat(byNumber.has(openNumber) ? [openNumber] : []).sort((a, b) => a - b);
    }

    const seen = new Set();
    let absolute = 0;
    let exact = true;
    let expected = 1;
    const pages = numbers.map((n) => {
      const pg = byNumber.get(n);
      if (n > expected) exact = false;
      expected = n + 1;
      const organic = list(pg.organic).map((r) => {
        const row = Object.assign({}, r);
        const key = matchKey(row);
        if (key && seen.has(key)) {
          row.absolute = null;
        } else {
          if (key) seen.add(key);
          absolute += 1;
          row.absolute = exact ? absolute : null;
        }
        return row;
      });
      return Object.assign({}, pg, { organic });
    });
    return { search: Object.assign({}, o.search), pages };
  }

  function pagesOf(joined) {
    return list(obj(joined).pages).map((p) => p && p.page).filter((n) => Number.isInteger(n));
  }

  // ---------- what is sent ----------

  function organicRow(r, index) {
    const row = obj(r);
    let known = URL_KNOWN.includes(row.urlKnown) ? row.urlKnown : 'no';
    let address = known === 'no' ? null : url(row.url);
    if (!address) known = 'no';
    return {
      position: int(row.position, 1, LIMITS.position) || Math.min(index + 1, LIMITS.position),
      absolute: int(row.absolute, 1, LIMITS.absolute),
      pagePosition: int(row.pagePosition, 1, LIMITS.pagePosition),
      url: address,
      urlKnown: known,
      domain: known === 'no' ? null : str(row.domain, LIMITS.domain),
      title: str(row.title, LIMITS.title),
      snippet: str(row.snippet, LIMITS.snippet),
      date: str(row.date, LIMITS.text),
      siteName: str(row.siteName, LIMITS.text),
      displayUrl: str(row.displayUrl, LIMITS.text),
      breadcrumb: str(row.breadcrumb, LIMITS.text),
      rating: str(row.rating, LIMITS.text),
      type: TYPES.includes(row.type) ? row.type : 'web'
    };
  }

  function adRows(ads) {
    const out = [];
    const counts = { top: 0, bottom: 0 };
    list(ads).slice(0, LIMITS.ads).forEach((a) => {
      const ad = obj(a);
      if (ad.block !== 'top' && ad.block !== 'bottom') return;
      counts[ad.block] += 1;
      out.push({
        block: ad.block,
        rank: int(ad.rank, 1) || counts[ad.block],
        domain: str(ad.domain, LIMITS.domain),
        displayUrl: str(ad.displayUrl, LIMITS.text),
        url: url(ad.url),
        title: str(ad.title, LIMITS.title),
        description: str(ad.description, LIMITS.description)
      });
    });
    return out;
  }

  function packRows(pack) {
    return list(pack).slice(0, LIMITS.localPack).map((p, i) => {
      const r = obj(p);
      const id = typeof r.placeId === 'number' ? String(r.placeId) : r.placeId;
      return {
        rank: int(r.rank, 1) || i + 1,
        name: str(r.name, LIMITS.text),
        placeId: typeof id === 'string' && /^\d+$/.test(id) ? id : null,
        rating: typeof r.rating === 'number' && r.rating >= 0 && r.rating <= 5 ? r.rating : null,
        reviews: int(r.reviews, 0),
        category: str(r.category, LIMITS.text),
        website: url(r.website),
        domain: str(r.domain, LIMITS.domain),
        sponsored: r.sponsored === true
      };
    });
  }

  function overview(ai) {
    const a = obj(ai);
    const state = AI_STATES.includes(a.state) ? a.state : 'none';
    const sources = [];
    list(a.sources).forEach((s) => {
      if (sources.length >= LIMITS.sources) return;
      const src = obj(s);
      if (!AI_READS.includes(src.read)) return;
      const address = url(src.url);
      if (!address) return;
      sources.push({ url: address, domain: str(src.domain, LIMITS.domain), title: str(src.title, LIMITS.title), read: src.read });
    });
    return {
      state,
      text: state === 'loaded' ? str(a.text, LIMITS.aiText) || '' : '',
      redirectCount: int(a.redirectCount, 0, LIMITS.redirects) || 0,
      sources
    };
  }

  function snippetOf(fs) {
    if (!fs || typeof fs !== 'object') return null;
    const out = { url: url(fs.url), domain: str(fs.domain, LIMITS.domain), title: str(fs.title, LIMITS.title) };
    return out.url || out.domain || out.title ? out : null;
  }

  function texts(values, cap) {
    const out = [];
    list(values).forEach((v) => {
      if (out.length >= cap) return;
      const s = str(v, LIMITS.text);
      if (s) out.push(s);
    });
    return out;
  }

  function pageBody(pg) {
    return {
      page: pg.page,
      start: pg.start,
      capturedAt: pg.capturedAt,
      resultStats: str(pg.resultStats, LIMITS.text),
      organic: list(pg.organic).slice(0, LIMITS.organic).map(organicRow),
      ads: adRows(pg.ads),
      localPack: packRows(pg.localPack),
      aiOverview: overview(pg.aiOverview),
      featuredSnippet: snippetOf(pg.featuredSnippet),
      peopleAlsoAsk: texts(pg.peopleAlsoAsk, LIMITS.paa),
      relatedSearches: texts(pg.relatedSearches, LIMITS.related),
      features: Array.from(new Set(list(pg.features).filter((f) => FEATURE_KEYS.includes(f))))
    };
  }

  /**
   * The body for POST /api/v1/serp/pages: a fresh object with exactly the
   * route's fields in its order (no captureId: see withCaptureId), strings and
   * lists cut to their caps, anything else dropped. Dates are never clamped,
   * so the captureId is stable.
   *   → { ok: true, body } or
   *     { ok: false, reason: 'invalid' | 'stale' | 'not_web' | 'empty' }
   */
  function body(joined, nowIso) {
    const j = obj(joined);
    const s = obj(j.search);
    const now = Date.parse(nowIso);
    if (!Number.isFinite(now)) return { ok: false, reason: 'invalid' };
    if (s.resultFilter !== '' && s.resultFilter !== 'web') return { ok: false, reason: 'not_web' };
    const raw = list(j.pages);
    if (!raw.length) return { ok: false, reason: 'empty' };
    if (raw.length > MAX_PAGES) return { ok: false, reason: 'invalid' };

    const pages = [];
    const seenNumbers = new Set();
    for (const pg of raw.map(obj).sort((a, b) => (a.page || 0) - (b.page || 0))) {
      if (!Number.isInteger(pg.page) || pg.page < 1 || pg.page > MAX_PAGES || seenNumbers.has(pg.page)) return { ok: false, reason: 'invalid' };
      seenNumbers.add(pg.page);
      const at = typeof pg.capturedAt === 'string' ? Date.parse(pg.capturedAt) : NaN;
      if (!Number.isFinite(at)) return { ok: false, reason: 'invalid' };
      if (at < now - MAX_AGE_MS) return { ok: false, reason: 'stale' };
      if (at > now + MAX_AHEAD_MS) return { ok: false, reason: 'invalid' };
      const clean = pageBody(Object.assign({}, pg, { capturedAt: new Date(at).toISOString() }));
      clean.start = int(pg.start, 0) === null ? (pg.page - 1) * 10 : pg.start;
      pages.push(clean);
    }

    const query = str(s.query, LIMITS.query);
    const googleHost = str(s.googleHost, LIMITS.text);
    if (!query || !googleHost || !GOOGLE_HOST_OK.test(googleHost.toLowerCase())) return { ok: false, reason: 'invalid' };
    if (!pages.some((p) => p.organic.length)) return { ok: false, reason: 'empty' };

    const out = { recordVersion: RECORD_VERSION, query };
    if (typeof s.gl === 'string' && /^[a-z]{2}$/.test(s.gl)) out.gl = s.gl;
    if (typeof s.hl === 'string' && HL_OK.test(s.hl)) out.hl = s.hl;
    out.googleHost = googleHost.toLowerCase();
    out.resultFilter = s.resultFilter;
    if (typeof s.pageLanguage === 'string' && LANG_OK.test(s.pageLanguage) && s.pageLanguage.length <= LIMITS.language) out.pageLanguage = s.pageLanguage;
    out.placeName = str(s.placeName, LIMITS.text);
    out.placeSource = PLACE_SOURCES.includes(s.placeSource) ? s.placeSource : null;
    out.signedInToGoogle = typeof s.signedInToGoogle === 'boolean' ? s.signedInToGoogle : null;
    out.extensionVersion = str(s.extensionVersion, LIMITS.text);
    out.pages = pages;
    return { ok: true, body: out };
  }

  /** The lowercase hex SHA-256 of the body's search and its pages' numbers and times. */
  async function captureId(b) {
    const x = obj(b);
    const text = JSON.stringify([x.query, x.gl === undefined ? null : x.gl, x.hl === undefined ? null : x.hl, x.resultFilter, list(x.pages).map((p) => [p.page, p.capturedAt])]);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map((n) => n.toString(16).padStart(2, '0')).join('');
  }

  /** The body with its captureId right after recordVersion. */
  function withCaptureId(b, id) {
    const out = { recordVersion: b.recordVersion, captureId: id };
    Object.keys(b).forEach((k) => { if (k !== 'recordVersion') out[k] = b[k]; });
    return out;
  }

  // ---------- what the route answered ----------

  function sitesOf(list_) {
    const out = [];
    list(list_).forEach((s) => {
      const site = obj(s);
      if (typeof site.domain !== 'string' || !site.domain) return;
      out.push({
        domain: site.domain,
        trackerId: typeof site.trackerId === 'string' || typeof site.trackerId === 'number' ? site.trackerId : null,
        found: site.found === true,
        position: int(site.position, 1),
        page: int(site.page, 1),
        reading: READINGS.includes(site.reading) ? site.reading : null
      });
    });
    return out;
  }

  /**
   * An sbwFetch result as the panel needs it:
   *   { state: 'saved' | 'already', pageId, results, pages, sites } ·
   *   { state: 'error', code, retryAfter? }
   * with code 'forbidden' (a key made before saving pages existed:
   * Reconnect), 'unauthorized', 'invalid' (400), 'too_large' (413),
   * 'rate_limited' (429), 'unavailable' (503), 'not_available' (404: the site
   * has no such route yet), 'network', 'error'.
   */
  function saveResult(res) {
    if (!res) return { state: 'error', code: 'error' };
    if (res.ok) {
      const d = obj(res.data);
      const pages = list(d.pages).filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_PAGES).sort((a, b) => a - b);
      return {
        state: res.status === 200 || d.status === 'already' ? 'already' : 'saved',
        pageId: typeof d.pageId === 'string' || typeof d.pageId === 'number' ? d.pageId : null,
        results: int(d.results, 0),
        pages,
        sites: sitesOf(d.sites)
      };
    }
    if (res.status === 404) return { state: 'error', code: 'not_available' };
    if (res.status === 400) return { state: 'error', code: 'invalid' };
    if (res.status === 413) return { state: 'error', code: 'too_large' };
    const known = ['forbidden', 'unauthorized', 'rate_limited', 'unavailable', 'network', 'no_key'];
    const out = { state: 'error', code: known.includes(res.code) ? res.code : 'error' };
    if (out.code === 'rate_limited') out.retryAfter = res.retryAfter;
    return out;
  }

  // ---------- the words on the panel ----------

  const isRun = (pages) => pages.every((n, i) => i === 0 || n === pages[i - 1] + 1);

  /** [1] → "page 1", [1, 2, 3] → "pages 1 to 3", [1, 3] → "pages 1 and 3", [1, 3, 4] → "pages 1, 3 and 4". */
  function pagesWords(pages) {
    const p = list(pages);
    if (!p.length) return 'page 1';
    if (p.length === 1) return `page ${p[0]}`;
    if (isRun(p)) return `pages ${p[0]} to ${p[p.length - 1]}`;
    return pageList(p);
  }

  /** [2] → "page 2", [1, 2] → "pages 1 and 2", [1, 2, 3] → "pages 1, 2 and 3". */
  function pageList(pages) {
    const p = list(pages);
    if (p.length <= 1) return `page ${p.length ? p[0] : 1}`;
    return `pages ${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`;
  }

  function buttonLabel(pages) {
    return `Save ${pagesWords(pages)}`;
  }

  function savedLine(result) {
    const r = obj(result);
    if (r.state === 'already') return WORDS.already;
    const n = typeof r.results === 'number' ? r.results : 0;
    return `Saved ${n} result${n === 1 ? '' : 's'} from ${pagesWords(r.pages)}.`;
  }

  /**
   * What a site's line says: { text, addKeyword?: true, trackerId? }, or null
   * for a reading that is not known (not shown).
   */
  function siteLine(site, result) {
    const s = obj(site);
    const pages = list(obj(result).pages);
    const d = s.domain;
    const at = Number.isInteger(s.position) ? s.position : null;
    switch (s.reading) {
      case 'saved':
      case 'replaced':
      case 'kept':
        if (s.found && at !== null) return { text: `${d} is #${at}, saved to your rank tracker.` };
        if (s.found) return { text: s.page ? `${d} is on page ${s.page}, saved to your rank tracker.` : `${d} is in these results, saved to your rank tracker.` };
        return { text: `${d} is not in ${pagesWords(pages)}, saved to your rank tracker.` };
      case 'not_tracked': {
        // The tracker the answer names, so "Add to my keywords" goes there.
        let text;
        if (s.found && at !== null) text = `${d} is #${at}, but this search is not in your rank tracker.`;
        else if (s.found && s.page) text = `${d} is on page ${s.page}, but this search is not in your rank tracker.`;
        else if (s.found) text = `${d} is in these results, but this search is not in your rank tracker.`;
        else text = `${d} is not in ${pagesWords(pages)}, but this search is not in your rank tracker.`;
        const out = { text, addKeyword: true };
        if (s.trackerId !== null && s.trackerId !== undefined) out.trackerId = s.trackerId;
        return out;
      }
      case 'not_exact': {
        const missing = Number.isInteger(s.page) ? Array.from({ length: s.page - 1 }, (_, i) => i + 1).filter((n) => !pages.includes(n)) : [];
        if (!missing.length) return { text: `${d} is in these results, but its position is not exact.` };
        return { text: `${d} is on page ${s.page}; add ${pageList(missing)} for its exact position.` };
      }
      default:
        return null;
    }
  }

  return {
    RECORD_VERSION,
    FLOW,
    MAX_PAGES,
    LIMITS,
    FEATURE_KEYS,
    PLACE_SOURCES,
    DISCLOSURE,
    WORDS,
    ERROR_WORDS,
    resultFilterOf,
    isWebResults,
    pageRecord,
    join,
    pagesOf,
    body,
    captureId,
    withCaptureId,
    saveResult,
    pagesWords,
    pageList,
    buttonLabel,
    savedLine,
    siteLine,
    errorWords
  };
});
