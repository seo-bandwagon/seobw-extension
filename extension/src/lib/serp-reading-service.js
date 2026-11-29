// SEO Bandwagon — the worker's side of "Save" on a rank reading (1.15.0)
//
// The results panel (src/overlay/serp-overlay.js) can't call seobandwagon.com
// itself, so a click on Save asks the worker ('serpReadingSave'), which asks
// this. Each request:
//   1. needs a key: without one nothing is sent ('no_key': "Connect free to
//      save readings"; core features need no account);
//   2. goes through the consent module (src/lib/consent.js): the person said
//      yes to `rankReading`, or nothing is sent ('needs_consent');
//   3. is cleaned by SBWSerpReading.body(): only the fields the route takes,
//      checked, so nothing else on the page can ride along;
//   4. is sent once, in one POST /api/v1/keywords/readings, and answered as
//      SBWSerpReading.saveResult() reads it. Nothing is kept or retried here:
//      a reading is sent only by a click, so a failed one waits for the
//      person's next click.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSerpReadingService` when loaded via importScripts, and
// exports via CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWSerpReadingService = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  /**
   * deps:
   *   reading      SBWSerpReading (src/lib/serp-reading.js)
   *   hasKey()     → Promise<boolean>
   *   consent(flow, { hasKey }) → Promise<{ ok, reason }>
   *   post(body)   → Promise<sbwFetch result> (SBW.saveReading)
   *   account()    → Promise<string> the key in use, compared before and
   *                after the call: an answer for another account is dropped
   *   now()        → ms
   */
  function createSerpReadingService(deps) {
    const R = deps.reading;
    const now = deps.now || (() => Date.now());
    const account = deps.account || (async () => '');

    /** Has this browser a key, and did the person say yes? Read only. */
    async function ready() {
      const hasKey = await deps.hasKey();
      const consent = await deps.consent(R.FLOW, { hasKey });
      return { hasKey, accepted: !!consent.ok, reason: consent.ok ? null : consent.reason };
    }

    /**
     * `req`: the reading the panel built (SBWSerpReading.reading()). Answers
     *   { state: 'saved' | 'replaced' | 'no_tracker' | 'not_tracked' }
     *   { state: 'no_key' | 'needs_consent' }
     *   { state: 'error', code, retryAfter? }
     */
    async function save(req) {
      const hasKey = await deps.hasKey();
      if (!hasKey) return { state: 'no_key' };
      const consent = await deps.consent(R.FLOW, { hasKey });
      if (!consent.ok) return { state: 'needs_consent', reason: consent.reason };

      const built = R.body(req, new Date(now()).toISOString());
      if (!built.ok) return { state: 'error', code: built.reason };

      const who = await account();
      const res = await deps.post(built.body);
      if (who !== (await account())) return { state: 'error', code: 'reloaded' };
      return R.saveResult(res);
    }

    return { ready, save };
  }

  return { createSerpReadingService };
});
