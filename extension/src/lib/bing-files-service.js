// SEO Bandwagon — the worker's side of saving a Bing AI file
//
// The panel on Bing's AI Performance page (src/content/bing-ai.js) can't call
// seobandwagon.com itself, so a click on Save asks the worker, which asks
// this. Each save needs a key, then the person's yes to `bingAiFiles`
// (src/lib/consent.js) and access to bing.com, and is one POST /api/v1/bing/ai-reports with only what
// that route takes. Nothing is kept or retried here, and nothing goes to Bing.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWBingFilesService = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const PAGES = ['ai-search', 'connect', 'settings'];

  /**
   * deps:
   *   files       SBWBingFiles (src/lib/bing-files.js)
   *   hasKey()    → Promise<boolean>
   *   consent(flow, { hasKey }) → Promise<{ ok, reason }>
   *   access()    → Promise<boolean>, the browser's access to bing.com
   *   post(body)  → Promise<sbwFetch result> (SBW.saveBingAiFile)
   *   account()   → Promise<string>, compared before and after the call
   *   open(page, site, tab) → Promise<{ ok }>
   */
  function createBingFilesService(deps) {
    const F = deps.files;

    async function ready() {
      const hasKey = await deps.hasKey();
      const accepted = !!(await deps.consent(F.FLOW, { hasKey })).ok && (await deps.access());
      return { hasKey, accepted };
    }

    async function save(req) {
      const now = await ready();
      if (!now.hasKey) return { state: 'no_key' };
      if (!now.accepted) return { state: 'needs_consent' };
      const built = F.body(req);
      if (!built.ok) return { state: 'error', code: built.reason };
      const who = await deps.account();
      const res = await deps.post(built.body);
      // The key changed while the site was answering. A save that landed is
      // the first account's, and saying it failed would be false; one that
      // failed tells this account nothing it can act on.
      if (who !== (await deps.account())) return { state: 'error', code: res && res.ok ? 'account_changed' : 'error' };
      return F.saveResult(res);
    }

    /**
     * The answer to a message, as a promise, or null when it isn't this
     * feature's or doesn't come from Webmaster Tools. That is one app, and a
     * panel stays when the person moves on from AI Performance, so any of its
     * pages counts; the panel offers files on AI Performance only.
     */
    function answer(request, sender) {
      const tab = sender && sender.tab;
      if (!tab || !F.isWebmasterTools(sender.url)) return null;
      switch (request.action) {
        case 'bingFileReady':
          return ready().catch(() => ({ hasKey: false, accepted: false }));
        case 'bingFileSave':
          return save(request).catch(() => ({ state: 'error', code: 'error' }));
        case 'bingOpen':
          if (!PAGES.includes(request.page)) return Promise.resolve({ ok: false });
          return deps.open(request.page, F.siteOf(request.site), tab).catch(() => ({ ok: false }));
        default:
          return null;
      }
    }

    return { ready, save, answer };
  }

  return { createBingFilesService };
});
