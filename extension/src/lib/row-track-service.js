// SEO Bandwagon — the worker's side of Add to rank tracker (1.22.0)
//
// A query row in Search Console, or a keyword on Bing Webmaster Tools, goes
// into the person's rank tracker on a click (src/content/row-track.js asks,
// 'rowTrack'). Each request needs a key and the person's yes to `rowKeywords`
// (src/lib/consent.js), or nothing is sent.
//
// The keyword goes to the tracker of the site the report is about, always by
// the tracker's id. POST /api/v1/keywords without one picks the account's only
// tracker in a country, which can be another site's. Which trackers there are
// comes from GET /api/extension/progress, kept for ten minutes in
// chrome.storage.session. Where the right one isn't certain, the person picks.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWRowTrackService = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const FLOW = 'rowKeywords';
  const TRACKERS_KEY = 'sbwRowTrackers';
  const TRACKERS_TTL_MS = 10 * 60 * 1000;
  const CHOICES_MAX = 20;

  const bare = (host) => String(host || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');

  /**
   * The site a Search Console or Webmaster Tools page is about, from its own
   * address: '' when it names none, null when it is not one of those pages.
   */
  function siteOf(href) {
    let url;
    try { url = new URL(href); } catch (e) { return null; }
    let id;
    if (url.origin === 'https://search.google.com' && /^\/(u\/\d+\/)?search-console(\/|$)/.test(url.pathname)) id = url.searchParams.get('resource_id');
    else if (url.origin === 'https://www.bing.com' && url.pathname.startsWith('/webmasters/')) id = url.searchParams.get('siteUrl');
    else return null;
    if (!id) return '';
    if (/^sc-domain:/i.test(id)) return bare(id.slice(10));
    try { return bare(new URL(/^https?:\/\//i.test(id) ? id : 'https://' + id).hostname); } catch (e) { return ''; }
  }

  /** The trackers of one site; else those of a site above or below it. */
  function forSite(trackers, site) {
    const exact = trackers.filter((t) => t.domain === site);
    if (exact.length) return { exact, related: [] };
    return { exact, related: trackers.filter((t) => t.domain.endsWith('.' + site) || site.endsWith('.' + t.domain)) };
  }

  /**
   * deps: keywords (SBWSerpKeywords), hasKey(), consent(flow, { hasKey }),
   * progress() (SBW.progress), add(body) (SBW.addKeyword), storage
   * (chrome.storage.session), now().
   */
  function createRowTrackService(deps) {
    const now = deps.now || (() => Date.now());

    async function trackersOf(fresh) {
      if (!fresh) {
        const kept = (await deps.storage.get(TRACKERS_KEY))[TRACKERS_KEY];
        if (kept && now() - kept.at < TRACKERS_TTL_MS) return { list: kept.list, kept: true };
      }
      const res = await deps.progress();
      const got = res && res.ok && res.data && res.data.rankTracking && res.data.rankTracking.trackers;
      if (!Array.isArray(got)) return { error: (res && !res.ok && res.code) || 'error' };
      const list = got.filter((t) => t && typeof t.id === 'string' && bare(t.domain))
        .map((t) => ({ id: t.id, domain: bare(t.domain), market: typeof t.market === 'string' ? t.market : '' }));
      await deps.storage.set({ [TRACKERS_KEY]: { at: now(), list } });
      return { list };
    }

    /**
     * `req`: { query, trackerId? }; `href`: the tab's own address. Answers
     *   { state: 'added' | 'already', trackerId, domain, market }
     *   { state: 'choose_tracker', trackers: [{ id, domain, market }] }
     *   { state: 'no_tracker', site } · { state: 'tracker_full', limit }
     *   { state: 'no_key' | 'needs_consent' | 'not_a_keyword' | 'tracker_gone' }
     *   { state: 'error', code }
     */
    async function add(req, href) {
      const site = siteOf(href);
      if (site === null) return { state: 'error', code: 'error' };
      const keyword = deps.keywords.keywordOf(req.query);
      if (!keyword) return { state: 'not_a_keyword' };
      const hasKey = await deps.hasKey();
      if (!hasKey) return { state: 'no_key' };
      const consent = await deps.consent(FLOW, { hasKey });
      if (!consent.ok) return { state: 'needs_consent', reason: consent.reason };

      let trackers = await trackersOf(false);
      if (trackers.error) return { state: 'error', code: trackers.error };
      let tracker;
      if (typeof req.trackerId === 'string') {
        tracker = trackers.list.find((t) => t.id === req.trackerId) || { id: req.trackerId, domain: '', market: '' };
      } else {
        const choices = () => {
          if (!site) return trackers.list;
          const found = forSite(trackers.list, site);
          if (found.exact.length === 1) tracker = found.exact[0];
          return found.exact.length ? found.exact : found.related;
        };
        let offered = choices();
        // One made on the dashboard a minute ago is not in a kept list.
        if (!offered.length && trackers.kept) {
          trackers = await trackersOf(true);
          if (trackers.error) return { state: 'error', code: trackers.error };
          offered = choices();
        }
        if (!offered.length) return { state: 'no_tracker', site };
        if (!tracker) return { state: 'choose_tracker', trackers: offered.slice(0, CHOICES_MAX) };
      }

      const out = deps.keywords.addResult(await deps.add({ keyword, trackerId: tracker.id }));
      if (out.state === 'tracker_gone') await deps.storage.remove(TRACKERS_KEY);
      if (out.state !== 'added' && out.state !== 'already') return out;
      return { state: out.state, trackerId: tracker.id, domain: tracker.domain, market: tracker.market };
    }

    return { add };
  }

  return { FLOW, TRACKERS_KEY, TRACKERS_TTL_MS, siteOf, createRowTrackService };
});
