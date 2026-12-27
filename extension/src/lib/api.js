// SEO Bandwagon — Unified API Client (SBW)
//
// Dual-export pattern: attaches `SBW` to `globalThis` when loaded as a
// classic <script> (popup/options/history/sidepanel pages) or via
// importScripts (service worker), and exports via CommonJS when loaded by
// Vitest / Node. See lib/content-analysis.js for the same pattern.
//
// Two legacy globals — `getApiSettings` and `autoSaveLocal` — are kept as
// thin aliases at the bottom of this file for files not yet migrated to the
// SBW namespace.
//
// Capture sync (Task 2): `SBW.syncCapture` / `SBW.drainPendingCaptures` /
// `SBW.markLegacyPending` post a saved capture and record the outcome via
// `SBWSync` (src/lib/sync-state.js) on the stored record's `sync` field.
// Any file that loads this script must load sync-state.js first — see
// service-worker.js's importScripts order and history.html's <script> order.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBW = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  const API_DEFAULT_URL = 'https://seobandwagon.com/api';

  // ============================================
  // Settings
  // ============================================

  function normalizeApiUrl(url) {
    let normalized = String(url || '').trim().replace(/\/+$/, '');
    if (!normalized) normalized = API_DEFAULT_URL;
    if (!/\/api$/.test(normalized)) normalized += '/api';
    return normalized;
  }

  // 1.13.7: the hosts the key may be sent to. The same rule as Options'
  // isValidApiUrl (src/lib/options-logic.js), which checks it when the
  // Advanced field is saved; tests/unit/api-url-rule.test.js keeps the two
  // in step. Applied again here, at every send, because a value saved under
  // an older rule stays in chrome.storage.sync: 1.0.0 to 1.1.0 wrote
  // api.seobandwagon.dev, 1.2.0 saved any typed URL, and 1.5.0 to 1.10.2
  // took any <name>--seobandwagon.netlify.app host.
  function isAllowedApiUrl(url) {
    const trimmed = String(url || '').trim();
    if (!trimmed) return false;
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)) return true;
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (e) {
      return false;
    }
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'seobandwagon.com' || host.endsWith('.seobandwagon.com');
  }

  // The base a stored value stands for: the stored one when the rule allows
  // it, else the default. An empty or missing value is the default too.
  function apiBaseFor(stored) {
    const trimmed = String(stored || '').trim();
    return normalizeApiUrl(trimmed && isAllowedApiUrl(trimmed) ? trimmed : API_DEFAULT_URL);
  }

  async function getApiSettings() {
    return new Promise(resolve => {
      chrome.storage.sync.get({
        apiKey: '',
        apiUrl: API_DEFAULT_URL
      }, (result) => {
        resolve({
          apiKey: result.apiKey,
          apiUrl: apiBaseFor(result.apiUrl)
        });
      });
    });
  }

  // Removes a stored apiUrl the rule no longer allows, so Options shows the
  // address actually used. Run by the worker on install and update. Returns
  // true when it removed one.
  async function dropDisallowedApiUrl() {
    const { apiUrl } = await chrome.storage.sync.get({ apiUrl: '' });
    const trimmed = String(apiUrl || '').trim();
    if (!trimmed || isAllowedApiUrl(trimmed)) return false;
    await chrome.storage.sync.remove('apiUrl');
    return true;
  }

  // 1.13.7: content scripts can't read chrome.storage.sync any more (the
  // worker sets it to trusted contexts), so the Google overlays learn that the
  // account changed from this non-secret marker in chrome.storage.local
  // instead of from the key's own change. The worker writes it after every
  // key or API address change, once the old account's caches are gone.
  const ACCOUNT_EPOCH_KEY = 'sbwAccountEpoch';
  async function markAccountChanged() {
    try {
      await chrome.storage.local.set({ [ACCOUNT_EPOCH_KEY]: Date.now() });
    } catch (e) {
      // Best effort: an overlay that misses it refreshes on its next load.
    }
  }

  async function isDataCollectionEnabled() {
    const result = await chrome.storage.local.get('dataCollection');
    return result.dataCollection !== false;
  }

  // ============================================
  // Core fetch wrapper
  // ============================================

  function buildUrl(base, path, query) {
    let url = base + (path.startsWith('/') ? path : `/${path}`);
    if (query && Object.keys(query).length) {
      const params = new URLSearchParams();
      Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null) params.append(key, value);
      });
      const qs = params.toString();
      if (qs) url += `?${qs}`;
    }
    return url;
  }

  // `options.apiKey` (1.13.7) sends a candidate key in place of the stored
  // one, for Connect's check of a key the site hands over before anything is
  // stored. Such a call says nothing about the stored key, so it leaves
  // sbwKeyStatus alone.
  //
  // `options.checksKey: false` (1.18.0) is for a route that answers without
  // reading the key (GET /api/whois/:domain): its 200 says nothing about the
  // key either, so it does not mark the key valid.
  async function sbwFetch(path, options = {}) {
    const { method = 'GET', body, query, timeoutMs = 15000 } = options;
    const candidate = typeof options.apiKey === 'string';
    const checksKey = options.checksKey !== false;

    let settings;
    try {
      settings = await getApiSettings();
    } catch (e) {
      return { ok: false, status: 0, data: null, retryAfter: null, code: 'network' };
    }
    if (candidate) settings = Object.assign({}, settings, { apiKey: options.apiKey });

    const url = buildUrl(settings.apiUrl, path, query);
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (settings.apiKey) headers['Authorization'] = `Bearer ${settings.apiKey}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        // The key is the only thing that says whose request this is.
        credentials: 'omit',
        signal: controller.signal
      });
    } catch (e) {
      clearTimeout(timer);
      return { ok: false, status: 0, data: null, retryAfter: null, code: 'network' };
    }
    clearTimeout(timer);

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }

    if (res.ok) {
      if (settings.apiKey && !candidate && checksKey) await noteKeyValid();
      return { ok: true, status: res.status, data, retryAfter: null, code: 'ok' };
    }

    let code;
    let retryAfter = null;
    switch (res.status) {
      case 401:
        code = 'unauthorized';
        if (!candidate) chrome.storage.local.set({ sbwKeyStatus: 'invalid' });
        break;
      case 403:
        code = 'forbidden';
        break;
      case 409:
        code = 'conflict';
        break;
      case 429:
        code = 'rate_limited';
        retryAfter = Number(res.headers.get('Retry-After')) || 60;
        break;
      case 503:
        code = 'unavailable';
        break;
      default:
        code = 'error';
    }

    return { ok: false, status: res.status, data, retryAfter, code };
  }

  // ============================================
  // No key, no request
  // ============================================
  //
  // Every account endpoint below short-circuits BEFORE calling fetch when no
  // apiKey is stored — sbwFetch() itself still allows a keyless call (it just
  // omits the Authorization header), because it's also used as the generic
  // bridge for content scripts (service-worker.js's 'sbwFetch' message) where
  // that's a deliberate passthrough. The wrappers are where "nothing leaves
  // the browser without a key" is actually enforced.

  function noKeyResult() {
    return { ok: false, status: 0, data: null, retryAfter: null, code: 'no_key' };
  }

  async function hasApiKey() {
    const settings = await getApiSettings();
    return !!settings.apiKey;
  }

  // ============================================
  // The account on this device (1.10.3)
  // ============================================
  //
  // "Connected" is a stored key that verified: `sbwKeyStatus` 'valid' in
  // chrome.storage.local, written here on a key's first answered call. The
  // key itself is in chrome.storage.sync, so a second device has the key
  // and no status until its first call (sbw-data.js's 'unverified' state).

  // The first answered call with a key that was not known to be good (a
  // second device, or a reconnect after the caches were cleared) records it,
  // and puts captures the old key was refused for back in the queue.
  async function noteKeyValid() {
    try {
      const { sbwKeyStatus } = await chrome.storage.local.get('sbwKeyStatus');
      if (sbwKeyStatus === 'valid') return;
      await chrome.storage.local.set({ sbwKeyStatus: 'valid' });
      await requeueAuthSkipped();
    } catch (e) {
      // Best effort: the call's own answer is what matters to its caller.
    }
  }

  // What belongs to one account and must not outlive it: the key's status,
  // the /v1/me answer, the chosen citations business, and the session caches
  // of the new tab's progress (sbw-data.js) and the popup's page history
  // (`dh:` keys, src/lib/domain-history.js). Cleared on every Connect, every
  // key change and Disconnect, so a new key never reads an old one's answers.
  const ACCOUNT_LOCAL_KEYS = ['sbwKeyStatus', 'sbwUser', 'cfSelectedBusiness'];
  // 1.11.0: and the figures under Google results kept this session
  // (src/lib/serp-figures-service.js), whose on-page checklist is the
  // account's own and whose allowance is the account's plan.
  // 1.13.0: and the keyword data, whose rank history is the account's own
  // tracker's (src/lib/serp-keywords-service.js).
  // 1.13.3: and the AI Overview study's list for today and the tabs it
  // opened (src/lib/aio-study.js), which are the account's own.
  // 1.22.0: and the trackers a query row can go to
  // (src/lib/row-track-service.js).
  // And whether it has Link Building data (src/sidepanel/tab-work.js).
  const ACCOUNT_SESSION_KEYS = ['sbwProgress', 'serpFiguresStatus', 'serpFiguresHold', 'serpKeywordsStatus', 'serpKeywordsHold', 'aioStudyToday', 'aioStudyTabs', 'sbwRowTrackers', 'sbwHasLinks'];
  const ACCOUNT_SESSION_PREFIXES = ['dh:', 'serpFig:', 'kw:', 'kwTracked:'];

  async function clearAccountCaches() {
    await chrome.storage.local.remove(ACCOUNT_LOCAL_KEYS);
    const session = chrome.storage.session;
    if (!session) return;
    try {
      const all = await session.get(null);
      const keys = Object.keys(all || {}).filter(k => ACCOUNT_SESSION_PREFIXES.some(p => k.startsWith(p)));
      await session.remove(ACCOUNT_SESSION_KEYS.concat(keys));
      // Pages added to Collect keep their rows, without the figures the old
      // account was given (its own checklist among them).
      const collected = {};
      Object.entries(all || {}).forEach(([k, v]) => {
        if (!k.startsWith('serpCollect::') || !v || !Array.isArray(v.pages)) return;
        collected[k] = Object.assign({}, v, {
          pages: v.pages.map(p => Object.assign({}, p, {
            rows: (p.rows || []).map(r => { const c = Object.assign({}, r); delete c.figures; return c; })
          }))
        });
      });
      if (Object.keys(collected).length) await session.set(collected);
    } catch (e) {
      // No session storage in this context: nothing cached there to clear.
    }
  }

  // ============================================
  // Captures / domain
  // ============================================

  async function verifyKey() {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/me');
  }

  // /v1/me for a key that isn't stored (or isn't stored yet): Connect checks
  // the site's key, and the stored key's account, with this.
  async function checkKey(apiKey) {
    if (typeof apiKey !== 'string' || !apiKey) return noKeyResult();
    return sbwFetch('/v1/me', { apiKey });
  }

  async function postCapture(payload) {
    if (!(await hasApiKey())) return noKeyResult();
    const manifest = chrome.runtime.getManifest();
    const body = Object.assign({}, payload, {
      extensionVersion: manifest.version,
      userAgent: navigator.userAgent
    });
    return sbwFetch('/v1/captures', { method: 'POST', body });
  }

  async function capturesForUrl(url) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/captures', { query: { url } });
  }

  // The account's rank tracking summary and derived tasks, for the new tab
  // page (GET /api/extension/progress, scope `progress`). A key minted before
  // that scope existed answers 403 ('forbidden'); a site without the route
  // answers 404 ('error').
  async function progress(query) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/extension/progress', { query });
  }

  async function quickBatch(domains) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/domain/quick-batch', { method: 'POST', body: { domains } });
  }

  // 1.11.0: the figures under up to 10 Google results (POST
  // /api/v1/serp/metrics, scope `serp`; a key minted before it answers 403
  // 'forbidden'). `results` is [{ url, domain }], url null for a result
  // known only by its site. The caller (src/lib/serp-figures-service.js)
  // has already asked the consent module.
  async function serpMetrics(results) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/serp/metrics', { method: 'POST', body: { results } });
  }

  // 1.18.0: a domain's registration (GET /api/whois/:domain), for the
  // popup's Registration section, on a click. The site looks it up itself
  // (RDAP, then WHOIS on port 43), with no paid data call. Since the site's
  // change of 2026-12-16 the route answers only an account: the key is read,
  // and a revoked one gets a 401, which marks it invalid as anywhere else.
  // Before that change the route was public and its 200 said nothing about
  // the key, so a 200 still does not mark it valid (checksKey: false).
  // `host` is the tab's host minus www. (SBWRegistration.hostFor); the site
  // finds the registered domain. Asked only with an account connected, like
  // the calls above.
  async function whois(host) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/whois/' + encodeURIComponent(host), { checksKey: false });
  }

  // 1.13.0: keyword data for a Google search (POST /api/v1/keywords/metrics,
  // scope `keywords`; a key minted before it answers 403 'forbidden').
  // `body` is { keywords: [the search, ...], gl?, hl? }. The caller
  // (src/lib/serp-keywords-service.js) has already asked the consent module.
  async function keywordMetrics(body) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/keywords/metrics', { method: 'POST', body });
  }

  // 1.13.0: "Add to my keywords" (POST /api/v1/keywords, scope `keywords`):
  // `body` is { keyword, gl?, hl?, trackerId? }. A 409 ('conflict') carries
  // `no_tracker` or `choose_tracker` in its data.
  async function addKeyword(body) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/keywords', { method: 'POST', body });
  }

  // 1.16.0: "Save" on the results panel keeps the whole results page (POST
  // /api/v1/serp/pages, scope `readings`; a key minted before it answers 403
  // 'forbidden'). `body` is the one SBWSerpPage.body() built, with its
  // captureId (src/lib/serp-page.js has the contract). A 201 is `ok`, a 200
  // means the page was already saved, and a 404 is a site without the route
  // yet. The caller (src/lib/serp-page-service.js) has already asked the
  // consent module (flow `rankReading`), and only a click on Save gets here.
  async function savePage(body) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/serp/pages', { method: 'POST', body });
  }

  // Save on a file from Bing's AI Performance page (POST
  // /api/v1/bing/ai-reports, scope `bing-ai`; a key minted before it answers
  // 403 'forbidden'). `body` is the one SBWBingFiles.body() built. The caller
  // (src/lib/bing-files-service.js) has already asked the consent module (flow
  // `bingAiFiles`), and only a click on Save gets here.
  async function saveBingAiFile(body) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/bing/ai-reports', { method: 'POST', body, timeoutMs: 30000 });
  }

  // 1.13.3: the AI Overview study (scope `study`; a key minted before it
  // answers 403 'insufficient_scope', which sbwFetch reports as 'forbidden').
  // The study answers an error as { error: '<code>' } in `data`, and its
  // statuses mean more than sbwFetch's `code` says (409 already sent, 413
  // too large, 422 not assigned), so SBWAioStudy's todayState, sendOutcome
  // and stopOutcome (src/lib/aio-study.js) read `status` and `data.error`
  // themselves. The caller has already asked the consent module (flow
  // `aioStudy`).

  // Today's terms for this account (GET /api/v1/aio-study/today).
  async function aioStudyToday() {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/aio-study/today');
  }

  // One results page as CSV for one of today's terms (POST
  // /api/v1/aio-study/captures with { term_id, csv }). A 201 is `ok`.
  async function aioStudySend({ term_id, csv } = {}) {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/aio-study/captures', { method: 'POST', body: { term_id, csv } });
  }

  // "No AI Overview, stop for today" (POST /api/v1/aio-study/stop): the site
  // moves the rest of today's terms to tomorrow.
  async function aioStudyStop() {
    if (!(await hasApiKey())) return noKeyResult();
    return sbwFetch('/v1/aio-study/stop', { method: 'POST', body: {} });
  }

  // 1.11.0: every send asks the consent module first (src/lib/consent.js),
  // where it is loaded; a page that loads this file without it keeps the
  // switch it always had.
  async function sendAllowed(flow, hasKey) {
    if (typeof SBWConsent !== 'undefined' && SBWConsent.check) {
      return SBWConsent.check(flow, { hasKey });
    }
    return (await isDataCollectionEnabled()) ? { ok: true } : { ok: false, reason: 'category_off' };
  }

  // ============================================
  // Capture sync (Task 2)
  // ============================================
  //
  // Storage shape: each `capture_<ts>` value in chrome.storage.local gains a
  // `sync` field shaped by SBWSync (src/lib/sync-state.js) —
  // { status, attempts, nextAt, ... } — that records the outcome of trying
  // to post that capture to the server.

  // Posts one stored capture and records the result. Returns the sync state
  // that was written to storage, plus a `code` (the sbwFetch()/skip code
  // that produced it) so callers like drainPendingCaptures can tell a
  // rate limit apart from a duplicate without re-deriving it.
  async function syncCapture(key) {
    const allowed = await sendAllowed('captureSync', true);
    if (!allowed.ok) return { status: 'skipped', error: 'collection_off', code: 'collection_off' };

    const settings = await getApiSettings();
    if (!settings.apiKey) return { status: 'skipped', error: 'no_key', code: 'no_key' };

    const items = await chrome.storage.local.get(key);
    const data = items[key];
    if (!data) return { status: 'skipped', error: 'not_found', code: 'not_found' };

    const payload = Object.assign({}, data);
    delete payload.sync;

    const result = await postCapture(payload);
    const now = Date.now();
    const prevSync = data.sync || SBWSync.initialSync();
    const newSync = SBWSync.nextSyncState(prevSync, result, now);

    await chrome.storage.local.set({ [key]: Object.assign({}, data, { sync: newSync }) });

    return Object.assign({}, newSync, { code: result.code });
  }

  // Drains up to `max` due captures (oldest first), sequentially. Stops
  // early on a rate limit (429), an outage (503), an auth problem
  // (missing/invalid key, or a key without the captures scope), or data
  // collection being off — those affect every remaining item the same way,
  // so there's no point burning through the rest of the batch.
  async function drainPendingCaptures({ max = 20, now = Date.now() } = {}) {
    const items = await chrome.storage.local.get(null);
    const captures = Object.entries(items)
      .filter(([k]) => k.startsWith('capture_'))
      .map(([key, data]) => ({ key, data }));

    const due = SBWSync.pickDue(captures, now, max);

    let sent = 0;
    let synced = 0;
    let duplicates = 0;
    let stoppedOn = null;
    let nextAt = null;

    for (const entry of due) {
      const result = await syncCapture(entry.key);
      sent++;

      if (result.status === 'synced') synced++;
      else if (result.status === 'duplicate') duplicates++;

      if (result.code === 'rate_limited' || result.code === 'unavailable' ||
          result.code === 'unauthorized' || result.code === 'forbidden' ||
          result.code === 'no_key' || result.code === 'collection_off') {
        stoppedOn = result.code;
        nextAt = result.nextAt || null;
        break;
      }
    }

    return { sent, synced, duplicates, stoppedOn, nextAt };
  }

  // Captures refused for the key (SBWSync.releaseAuthSkipped) back to
  // pending, once a key verifies. The drainer's next run sends them; the
  // Connect handler (service-worker.js) runs it straight away. Pages that
  // load this file without sync-state.js have nothing to requeue.
  async function requeueAuthSkipped() {
    if (typeof SBWSync === 'undefined' || !SBWSync.releaseAuthSkipped) return 0;
    const items = await chrome.storage.local.get(null);
    const updates = {};
    Object.entries(items).forEach(([key, data]) => {
      if (!key.startsWith('capture_') || !data || !data.sync) return;
      const next = SBWSync.releaseAuthSkipped(data.sync);
      if (next !== data.sync) updates[key] = Object.assign({}, data, { sync: next });
    });
    const keys = Object.keys(updates);
    if (keys.length) await chrome.storage.local.set(updates);
    return keys.length;
  }

  // One-time stamp for captures saved before this feature existed. These are
  // marked `skipped`/`legacy` rather than `pending` — a 1.4.0 upgrader who
  // never opted into sync shouldn't have up to 500 historical captures
  // silently bulk-uploaded the first time the drainer alarm fires. `pickDue`
  // ignores `skipped` captures, so nothing happens to them until the History
  // page's "Include them in sync" button calls `SBWSync.unskipLegacy()` to
  // opt them back into the normal pending/due flow.
  async function markLegacyPending() {
    const items = await chrome.storage.local.get(null);
    const updates = {};

    Object.entries(items).forEach(([key, data]) => {
      if (key.startsWith('capture_') && data && !data.sync) {
        updates[key] = Object.assign({}, data, {
          sync: { status: 'skipped', error: 'legacy', attempts: 0, nextAt: 0 }
        });
      }
    });

    const keys = Object.keys(updates);
    if (keys.length) {
      await chrome.storage.local.set(updates);
    }
    return keys.length;
  }

  // ============================================
  // Link building
  // ============================================

  const lb = {
    async addOutlet({ url, name, status, note }) {
      if (!(await hasApiKey())) return noKeyResult();
      const manifest = chrome.runtime.getManifest();
      return sbwFetch('/link-building/prospects', {
        method: 'POST',
        body: { url, name, status, note, extension_version: manifest.version }
      });
    },

    async prospects(status, limit = 200) {
      if (!(await hasApiKey())) return noKeyResult();
      return sbwFetch('/link-building/prospects', { query: { status, limit } });
    },

    async reviewProspects(ids, action, reason) {
      if (!(await hasApiKey())) return noKeyResult();
      return sbwFetch('/link-building/prospects/review', {
        method: 'POST',
        body: { ids, action, reason }
      });
    },

    async pitches(status, limit = 50) {
      if (!(await hasApiKey())) return noKeyResult();
      return sbwFetch('/link-building/pitches', { query: { status, limit } });
    },

    async reviewPitch(id, action, extra = {}) {
      if (!(await hasApiKey())) return noKeyResult();
      return sbwFetch('/link-building/pitches/review', {
        method: 'POST',
        body: Object.assign({ id, action }, extra)
      });
    },

    async markSent(id) {
      if (!(await hasApiKey())) return noKeyResult();
      return sbwFetch('/link-building/pitches/dispatch', {
        method: 'POST',
        body: { id, action: 'mark_sent' }
      });
    },

    async results() {
      if (!(await hasApiKey())) return noKeyResult();
      return sbwFetch('/link-building/results');
    }
  };

  // ============================================
  // Citations (formerly CitationForge's ct* wrappers)
  // ============================================

  // ct* wrappers unwrap the server's `{ data }` envelope into the raw data
  // for callers, rather than returning the full sbwFetch result — but that
  // means a non-ok response has nowhere to carry its status/code once
  // unwrapped. CtError (thrown by unwrapCtData below on !res.ok) carries
  // `.code`/`.status`/`.data` forward, mirroring how the removed
  // CitationForge client's wrappers threw on failure — citations-tab.js and
  // sidepanel.js (Task 4) use `.code` to flip to signed-out on `unauthorized`,
  // show a scope message on `forbidden`, and poll on a campaign-trigger
  // timeout/504.
  class CtError extends Error {
    constructor(res) {
      const serverMessage = res && res.data && typeof res.data === 'object' ? res.data.error : null;
      super(serverMessage || (res && res.code) || 'Request failed');
      this.name = 'CtError';
      this.code = res ? res.code : 'network';
      this.status = res ? res.status : 0;
      this.data = res ? res.data : null;
    }
  }

  function unwrapCtData(res) {
    if (!res || !res.ok) {
      throw new CtError(res);
    }
    if (res.data && typeof res.data === 'object' && !Array.isArray(res.data) && 'data' in res.data) {
      return res.data.data;
    }
    return res.data;
  }

  async function requireKeyForCt() {
    if (!(await hasApiKey())) throw new CtError(noKeyResult());
  }

  const ct = {
    async businesses() {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch('/citations/businesses'));
    },

    async business(id) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/businesses/${id}`));
    },

    async stats(id) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/businesses/${id}/stats`));
    },

    async citations(id, status) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/businesses/${id}/citations`, { query: { status } }));
    },

    async createCitation(id, payload) {
      await requireKeyForCt();
      const res = await sbwFetch(`/citations/businesses/${id}/citations`, {
        method: 'POST',
        body: payload
      });
      const unwrapped = unwrapCtData(res);
      const created = !!(res && res.data && res.data.created);
      if (unwrapped && typeof unwrapped === 'object' && !Array.isArray(unwrapped)) {
        return Object.assign({}, unwrapped, { created });
      }
      return unwrapped;
    },

    async updateCitation(citationId, patch) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/${citationId}`, { method: 'PATCH', body: patch }));
    },

    async campaigns(id) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/businesses/${id}/campaigns`));
    },

    async triggerCampaign(id) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/businesses/${id}/campaigns`, {
        method: 'POST',
        timeoutMs: 60000
      }));
    },

    async campaign(id) {
      await requireKeyForCt();
      return unwrapCtData(await sbwFetch(`/citations/campaigns/${id}`));
    }
  };

  // ============================================
  // Legacy: fire-and-forget local save
  // Relocated from the old lib/api.js. Kept as a thin alias below for files
  // not yet migrated to the SBW namespace. Its counterpart `sendToApi` was
  // removed in Task 2 — capture posting now goes through `syncCapture`,
  // which records a real sync outcome instead of firing and forgetting.
  // ============================================

  // Fix round 1, IMPORTANT 5: the whole body is wrapped in try/catch — a
  // storage.local write can fail (most commonly QUOTA_BYTES exceeded once
  // 500 captures' worth of full-page analyses, now schema `properties`-
  // stripped by the caller but still substantial, pile up) and the caller
  // (popup.js's autoSaveCapture, called fire-and-forget with no catch of
  // its own) must never see that as an unhandled rejection. Logged, not
  // thrown; the freshly-minted key is still returned so a caller that goes
  // on to call syncCapture(key) doesn't also need a null check — that sync
  // will just no-op against a key storage never actually wrote.
  // Leaves ~2 MB of the 10 MB local quota for everything else.
  const CAPTURE_BYTES_BUDGET = 8 * 1024 * 1024;
  const CAPTURE_MAX_COUNT = 500;

  // Keys of the oldest captures to remove so a new record of `newBytes`
  // fits. `items` is all of chrome.storage.local; sizes are measured the way
  // Chrome counts them (key + JSON of the value).
  function capturesToPrune(items, newBytes) {
    let total = newBytes;
    const captures = [];
    for (const [k, v] of Object.entries(items)) {
      const bytes = k.length + JSON.stringify(v === undefined ? null : v).length;
      total += bytes;
      if (k.startsWith('capture_')) captures.push({ k, bytes, ts: parseInt(k.slice(8), 10) || 0 });
    }
    captures.sort((a, b) => a.ts - b.ts); // oldest first
    const out = [];
    let count = captures.length + 1;
    for (const c of captures) {
      if (total <= CAPTURE_BYTES_BUDGET && count <= CAPTURE_MAX_COUNT) break;
      out.push(c.k);
      total -= c.bytes;
      count -= 1;
    }
    return out;
  }

  async function autoSaveLocal(data) {
    const key = `capture_${Date.now()}`;

    try {
      const items = await chrome.storage.local.get(null);
      const recentCapture = Object.entries(items)
        .filter(([k]) => k.startsWith('capture_'))
        .find(([k, v]) => v.url === data.url && (Date.now() - parseInt(k.split('_')[1])) < 60000);

      if (!recentCapture) {
        const record = Object.assign({}, data, { sync: SBWSync.initialSync() });
        // #90: room is made before writing. A capture is 17-77 KB (35 KB on
        // average across real pages), so chrome.storage.local's 10 MB quota
        // filled at about 290, under the old 500-capture cap, and from then
        // on every save failed. The oldest captures go until the new one fits
        // in CAPTURE_BYTES_BUDGET and at most CAPTURE_MAX_COUNT remain,
        // counting the new one.
        const stale = capturesToPrune(items, key.length + JSON.stringify(record).length);
        if (stale.length) await chrome.storage.local.remove(stale);
        await chrome.storage.local.set({ [key]: record });
      }

      // Return the storage key holding this capture — the just-created one,
      // or the existing recent duplicate's, so callers can still sync it.
      return recentCapture ? recentCapture[0] : key;
    } catch (e) {
      console.error('autoSaveLocal failed:', e);
      return key;
    }
  }

  return {
    getApiSettings,
    isAllowedApiUrl,
    apiBaseFor,
    dropDisallowedApiUrl,
    API_DEFAULT_URL,
    isDataCollectionEnabled,
    sbwFetch,
    hasApiKey,
    clearAccountCaches,
    markAccountChanged,
    ACCOUNT_EPOCH_KEY,
    ACCOUNT_LOCAL_KEYS,
    verifyKey,
    checkKey,
    postCapture,
    capturesForUrl,
    progress,
    quickBatch,
    serpMetrics,
    whois,
    keywordMetrics,
    addKeyword,
    savePage,
    saveBingAiFile,
    aioStudyToday,
    aioStudySend,
    aioStudyStop,
    sendAllowed,
    syncCapture,
    drainPendingCaptures,
    requeueAuthSkipped,
    markLegacyPending,
    lb,
    ct,
    CtError,
    autoSaveLocal,
    capturesToPrune,
    CAPTURE_BYTES_BUDGET,
    CAPTURE_MAX_COUNT
  };
});

// Thin aliases for files not yet migrated to the SBW namespace (Task 2+).
if (typeof globalThis !== 'undefined' && globalThis.SBW) {
  globalThis.getApiSettings = globalThis.SBW.getApiSettings;
  globalThis.autoSaveLocal = globalThis.SBW.autoSaveLocal;
}
