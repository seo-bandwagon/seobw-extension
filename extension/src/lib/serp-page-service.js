// SEO Bandwagon — the worker's side of "Save results" (1.16.0)
//
// The results panel (src/overlay/serp-overlay.js) can't call seobandwagon.com
// itself, so a click on Save asks the worker, which asks this. Each request:
//   1. needs a key: without one nothing is sent ('no_key');
//   2. goes through the consent module (src/lib/consent.js): the person said
//      yes to `rankReading`, or nothing is sent ('needs_consent');
//   3. joins the open page with the pages the person added to Collect for
//      the same search (SBWSerpPage.join), and cleans the result
//      (SBWSerpPage.body): only the fields the route takes, checked;
//   4. is sent once, in one POST /api/v1/serp/pages with its captureId, and
//      answered as SBWSerpPage.saveResult() reads it. Nothing is kept or
//      retried here: a page is sent only by a click.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSerpPageService` when loaded via importScripts, and exports
// via CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWSerpPageService = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  /**
   * deps:
   *   page         SBWSerpPage (src/lib/serp-page.js)
   *   hasKey()     → Promise<boolean>
   *   consent(flow, { hasKey }) → Promise<{ ok, reason }>
   *   post(body)   → Promise<sbwFetch result> (SBW.savePage)
   *   account()    → Promise<string> the key in use, compared before and
   *                after the call: an answer for another account is dropped
   *   collection(search) → Promise<[{ page, record }]> Collect's stored pages
   *                for that search
   *   now()        → ms
   */
  function createSerpPageService(deps) {
    const P = deps.page;
    const now = deps.now || (() => Date.now());
    const account = deps.account || (async () => '');
    const collection = deps.collection || (async () => []);

    /** Has this browser a key, and did the person say yes? Read only. */
    async function ready() {
      const hasKey = await deps.hasKey();
      const consent = await deps.consent(P.FLOW, { hasKey });
      return { hasKey, accepted: !!consent.ok, reason: consent.ok ? null : consent.reason };
    }

    /**
     * `req`: { record (SBWSerpPage.pageRecord()), search (the Collect search
     * the open page belongs to) }. Answers
     *   { state: 'saved' | 'already', pageId, results, pages, sites }
     *   { state: 'no_key' | 'needs_consent' }
     *   { state: 'error', code, retryAfter? }
     */
    async function save(req) {
      const hasKey = await deps.hasKey();
      if (!hasKey) return { state: 'no_key' };
      const consent = await deps.consent(P.FLOW, { hasKey });
      if (!consent.ok) return { state: 'needs_consent', reason: consent.reason };

      let stored = [];
      try { stored = (await collection(req && req.search)) || []; } catch (e) { stored = []; }
      const joined = P.join(req && req.record, stored);
      const built = P.body(joined, new Date(now()).toISOString());
      if (!built.ok) return { state: 'error', code: built.reason };

      const id = await P.captureId(built.body);
      const payload = P.withCaptureId(built.body, id);

      const who = await account();
      const res = await deps.post(payload);
      if (who !== (await account())) return { state: 'error', code: 'reloaded' };
      return P.saveResult(res);
    }

    return { ready, save };
  }

  return { createSerpPageService };
});
