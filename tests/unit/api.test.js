// Unit tests for the unified SEO Bandwagon API client (src/lib/api.js).
// Covers: apiUrl normalization, auth headers, sbwFetch status→code mapping,
// timeout/network handling, the SBW.* wrapper surface (captures, domain,
// link-building, citations), and the capture-sync additions (Task 2).

import { describe, it, expect, beforeEach, vi } from 'vitest';

// sync-state.js must load before api.js, same as service-worker.js's
// importScripts order and history.html/popup.html's <script> order — api.js
// reads SBWSync off the global scope.
await import('../../extension/src/lib/sync-state.js');
// The module attaches itself to `globalThis.SBW` (classic-script / dual-export
// pattern — see lib/content-analysis.js) rather than relying on the ESM
// default export, so tests read it off globalThis after importing.
await import('../../extension/src/lib/api.js');
const SBW = globalThis.SBW;

function mockResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    headers: { get: (name) => (name in headers ? headers[name] : null) }
  };
}

// `localStore` gives the local.get/set/remove stub real persistence across
// calls within a test — needed for the capture-sync tests, which read back
// what an earlier call wrote. Existing callers that don't pass it keep
// seeing an always-empty store, matching the old stub's behavior.
function mockChrome({ apiKey = '', apiUrl = 'https://seobandwagon.com/api', localStore = {} } = {}) {
  const store = localStore;
  return {
    storage: {
      sync: {
        get: vi.fn((defaults, cb) => cb({ apiKey, apiUrl })),
        set: vi.fn((items, cb) => cb && cb())
      },
      local: {
        get: vi.fn((keys, cb) => {
          let result = {};
          if (keys === null || keys === undefined) {
            result = Object.assign({}, store);
          } else if (typeof keys === 'string') {
            result[keys] = store[keys];
          } else if (Array.isArray(keys)) {
            keys.forEach(k => { result[k] = store[k]; });
          } else {
            Object.keys(keys).forEach(k => { result[k] = k in store ? store[k] : keys[k]; });
          }
          if (cb) { cb(result); return undefined; }
          return Promise.resolve(result);
        }),
        set: vi.fn((items, cb) => {
          Object.assign(store, items);
          if (cb) cb();
          return Promise.resolve();
        }),
        remove: vi.fn((keys, cb) => {
          (Array.isArray(keys) ? keys : [keys]).forEach(k => { delete store[k]; });
          if (cb) cb();
          return Promise.resolve();
        })
      }
    },
    runtime: {
      getManifest: vi.fn(() => ({ version: '1.5.0' }))
    }
  };
}

// Default to a stored key so the many tests below that exercise sbwFetch's
// status→code mapping or the wrapper surface don't all need to set one
// individually — the no_key short-circuit tests (further down) explicitly
// override this back to '' to exercise the no-key path.
beforeEach(() => {
  globalThis.chrome = mockChrome({ apiKey: 'sbw_default_test' });
  globalThis.fetch = vi.fn();
});

describe('SBW namespace', () => {
  it('attaches to globalThis.SBW', () => {
    expect(SBW).toBeTruthy();
    expect(typeof SBW.sbwFetch).toBe('function');
  });

  it('keeps getApiSettings and autoSaveLocal as thin globals for legacy callers', () => {
    expect(typeof globalThis.getApiSettings).toBe('function');
    expect(typeof globalThis.autoSaveLocal).toBe('function');
  });
});

describe('getApiSettings — apiUrl normalization', () => {
  it('appends /api when missing', async () => {
    globalThis.chrome = mockChrome({ apiUrl: 'https://cf.seobandwagon.com' });
    const settings = await SBW.getApiSettings();
    expect(settings.apiUrl).toBe('https://cf.seobandwagon.com/api');
  });

  it('strips a trailing slash after /api', async () => {
    globalThis.chrome = mockChrome({ apiUrl: 'https://cf.seobandwagon.com/api/' });
    const settings = await SBW.getApiSettings();
    expect(settings.apiUrl).toBe('https://cf.seobandwagon.com/api');
  });

  it('leaves an already-correct apiUrl untouched', async () => {
    globalThis.chrome = mockChrome({ apiUrl: 'https://cf.seobandwagon.com/api' });
    const settings = await SBW.getApiSettings();
    expect(settings.apiUrl).toBe('https://cf.seobandwagon.com/api');
  });

  it('keeps a local dev server', async () => {
    globalThis.chrome = mockChrome({ apiUrl: 'http://localhost:3000' });
    expect((await SBW.getApiSettings()).apiUrl).toBe('http://localhost:3000/api');
  });
});

// 1.13.7: a value saved under an older, looser rule stays in storage.sync, so
// the rule is applied again at every send, not only when Options saves.
describe('getApiSettings — 1.13.7: a stored apiUrl outside the rule is not used', () => {
  const OLD = [
    'https://api.seobandwagon.dev',                    // 1.0.0 to 1.1.0 wrote it
    'https://deploy-preview-12--seobandwagon.netlify.app/api', // 1.5.0 to 1.10.2 took these
    'https://x.com',                                   // 1.2.0 saved any typed URL
    'http://seobandwagon.com/api',                     // plain http to a real host
    'https://seobandwagon.com.evil.example/api',
    'https://seobandwagon.com@evil.example/api',
    'not a url'
  ];

  for (const apiUrl of OLD) {
    it(`falls back to the default for ${apiUrl}`, async () => {
      globalThis.chrome = mockChrome({ apiKey: 'sbw_k', apiUrl });
      expect(await SBW.getApiSettings()).toEqual({ apiKey: 'sbw_k', apiUrl: 'https://seobandwagon.com/api' });
    });
  }

  it('sends the key only to the default, never to the stored host', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_secret', apiUrl: 'https://deploy-preview-12--seobandwagon.netlify.app' });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { email: 'a@example.com' }));
    await SBW.sbwFetch('/v1/me');
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/v1/me');
    expect(init.headers.Authorization).toBe('Bearer sbw_secret');
  });

  it('isAllowedApiUrl matches what Options accepts', () => {
    expect(SBW.isAllowedApiUrl('https://seobandwagon.com/api')).toBe(true);
    expect(SBW.isAllowedApiUrl('https://cf.seobandwagon.com')).toBe(true);
    expect(SBW.isAllowedApiUrl('http://127.0.0.1:8787/api')).toBe(true);
    for (const bad of OLD) expect(SBW.isAllowedApiUrl(bad), bad).toBe(false);
  });

  it('dropDisallowedApiUrl removes an old value and leaves an allowed one', async () => {
    const make = (apiUrl) => {
      const sync = { apiUrl };
      return {
        sync,
        chrome: { storage: { sync: {
          get: vi.fn(async (defaults) => Object.assign({}, defaults, sync)),
          remove: vi.fn(async (k) => { delete sync[k]; })
        } } }
      };
    };
    let m = make('https://api.seobandwagon.dev');
    globalThis.chrome = m.chrome;
    expect(await SBW.dropDisallowedApiUrl()).toBe(true);
    expect(m.sync).toEqual({});

    m = make('https://cf.seobandwagon.com/api');
    globalThis.chrome = m.chrome;
    expect(await SBW.dropDisallowedApiUrl()).toBe(false);
    expect(m.chrome.storage.sync.remove).not.toHaveBeenCalled();

    m = make(undefined);
    globalThis.chrome = m.chrome;
    expect(await SBW.dropDisallowedApiUrl()).toBe(false);
  });
});

// 1.13.7: Connect checks the site's key without storing it.
describe('checkKey — a candidate key, not the stored one', () => {
  it('sends the candidate as the Bearer and leaves sbwKeyStatus alone on 200 and 401', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_stored' });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { email: 'new@example.com' }));
    const ok = await SBW.checkKey('sbw_candidate');
    expect(ok.ok).toBe(true);
    expect(globalThis.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer sbw_candidate');

    globalThis.fetch.mockResolvedValue(mockResponse(401, { error: 'bad key' }));
    const bad = await SBW.checkKey('sbw_candidate');
    expect(bad.code).toBe('unauthorized');
    expect(globalThis.chrome.storage.local.set).not.toHaveBeenCalled();
  });

  it('refuses anything that is not a non-empty string, without a request', async () => {
    for (const k of ['', null, undefined, ['sbw_x'], 42]) {
      expect((await SBW.checkKey(k)).code).toBe('no_key');
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('markAccountChanged — the overlays\' account marker', () => {
  it('writes sbwAccountEpoch to storage.local', async () => {
    globalThis.chrome = mockChrome();
    await SBW.markAccountChanged();
    expect(SBW.ACCOUNT_EPOCH_KEY).toBe('sbwAccountEpoch');
    expect(globalThis.chrome.storage.local.set).toHaveBeenCalledWith({ sbwAccountEpoch: expect.any(Number) });
  });
});

describe('sbwFetch — headers', () => {
  it('omits Authorization when no apiKey is set', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { ok: true }));
    await SBW.sbwFetch('/v1/me');
    const [, init] = globalThis.fetch.mock.calls[0];
    expect(init.headers.Authorization).toBeUndefined();
  });

  it('sends Bearer <apiKey> when set', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test123' });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { ok: true }));
    await SBW.sbwFetch('/v1/me');
    const [, init] = globalThis.fetch.mock.calls[0];
    expect(init.headers.Authorization).toBe('Bearer sbw_test123');
  });

  it('sets Content-Type json only when a body is present', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, {}));
    await SBW.sbwFetch('/v1/me');
    expect(globalThis.fetch.mock.calls[0][1].headers['Content-Type']).toBeUndefined();

    globalThis.fetch.mockClear();
    globalThis.fetch.mockResolvedValue(mockResponse(200, {}));
    await SBW.sbwFetch('/v1/captures', { method: 'POST', body: { a: 1 } });
    expect(globalThis.fetch.mock.calls[0][1].headers['Content-Type']).toBe('application/json');
  });

  it('builds the URL from apiUrl + path, appending a query object', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, {}));
    await SBW.sbwFetch('/v1/captures', { query: { url: 'https://example.com' } });
    const [url] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/v1/captures?url=https%3A%2F%2Fexample.com');
  });
});

describe('sbwFetch — status → code mapping', () => {
  it('2xx → ok:true, code "ok"', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { hello: 'world' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res).toEqual({ ok: true, status: 200, data: { hello: 'world' }, retryAfter: null, code: 'ok' });
  });

  it('401 → code "unauthorized" and sets sbwKeyStatus to invalid', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'bad-key' });
    globalThis.fetch.mockResolvedValue(mockResponse(401, { error: 'bad key' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res.code).toBe('unauthorized');
    expect(res.ok).toBe(false);
    expect(globalThis.chrome.storage.local.set).toHaveBeenCalledWith(
      expect.objectContaining({ sbwKeyStatus: 'invalid' })
    );
  });

  it('403 → code "forbidden", data carries { error, required }', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(403, { error: 'nope', required: 'pro' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res.code).toBe('forbidden');
    expect(res.data).toEqual({ error: 'nope', required: 'pro' });
  });

  it('409 → code "conflict", data kept', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(409, { error: 'exists', id: 5 }));
    const res = await SBW.sbwFetch('/v1/captures', { method: 'POST', body: {} });
    expect(res.code).toBe('conflict');
    expect(res.data).toEqual({ error: 'exists', id: 5 });
  });

  it('429 → code "rate_limited", retryAfter parsed from header', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(429, { error: 'slow down' }, { 'Retry-After': '30' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res.code).toBe('rate_limited');
    expect(res.retryAfter).toBe(30);
  });

  it('429 → retryAfter defaults to 60 when Retry-After header is absent', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(429, { error: 'slow down' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res.retryAfter).toBe(60);
  });

  it('503 → code "unavailable"', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(503, { error: 'down' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res.code).toBe('unavailable');
  });

  it('other non-ok statuses → code "error"', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(500, { error: 'boom' }));
    const res = await SBW.sbwFetch('/v1/me');
    expect(res.code).toBe('error');
  });

  it('network failure / timeout → code "network", never throws', async () => {
    globalThis.fetch.mockImplementation((url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        reject(err);
      });
    }));
    const res = await SBW.sbwFetch('/v1/me', { timeoutMs: 10 });
    expect(res).toEqual({ ok: false, status: 0, data: null, retryAfter: null, code: 'network' });
  });

  it('sets sbwKeyStatus to valid on a successful authenticated call', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_good' });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { ok: true }));
    await SBW.sbwFetch('/v1/me');
    expect(globalThis.chrome.storage.local.set).toHaveBeenCalledWith(
      expect.objectContaining({ sbwKeyStatus: 'valid' })
    );
  });
});

describe('wrappers', () => {
  it('verifyKey() calls GET /v1/me', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { userId: '1' }));
    await SBW.verifyKey();
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/v1/me');
    expect(init.method).toBe('GET');
  });

  it('postCapture(payload) adds extensionVersion and userAgent', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(201, { id: 1 }));
    await SBW.postCapture({ url: 'https://example.com', score: 90 });
    const [, init] = globalThis.fetch.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.extensionVersion).toBe('1.5.0');
    expect(body.userAgent).toBe(navigator.userAgent);
    expect(body.url).toBe('https://example.com');
  });

  it('quickBatch(domains) posts { domains }', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { results: [], invalid: [] }));
    await SBW.quickBatch(['a.com', 'b.com']);
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/domain/quick-batch');
    expect(JSON.parse(init.body)).toEqual({ domains: ['a.com', 'b.com'] });
  });

  it('lb.markSent(id) sends { id, action: "mark_sent" }', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { ok: true }));
    await SBW.lb.markSent('pitch-1');
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/link-building/pitches/dispatch');
    expect(JSON.parse(init.body)).toEqual({ id: 'pitch-1', action: 'mark_sent' });
  });

  it('ct.businesses() unwraps { data } into data', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { data: [{ id: 1 }, { id: 2 }] }));
    const businesses = await SBW.ct.businesses();
    expect(businesses).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('ct.business(id) calls GET /citations/businesses/<id> and unwraps', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { data: { id: 'b1', name: 'Acme' } }));
    const biz = await SBW.ct.business('b1');
    const [url] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/citations/businesses/b1');
    expect(biz).toEqual({ id: 'b1', name: 'Acme' });
  });

  it('ct.businesses() throws a CtError carrying .code on a 401', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(401, { error: 'API key required' }));
    await expect(SBW.ct.businesses()).rejects.toMatchObject({
      name: 'CtError',
      code: 'unauthorized',
      status: 401,
      message: 'API key required'
    });
  });

  it('ct.businesses() throws a CtError with .code "forbidden" on a 403', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(403, { error: 'insufficient_scope' }));
    await expect(SBW.ct.businesses()).rejects.toMatchObject({ code: 'forbidden', status: 403 });
  });

  it('ct.triggerCampaign() throws a CtError with .code "network" on a timeout/network failure', async () => {
    globalThis.fetch.mockRejectedValue(new Error('network down'));
    await expect(SBW.ct.triggerCampaign('b1')).rejects.toMatchObject({ code: 'network', status: 0 });
  });

  it('ct.createCitation() still merges created:true onto the unwrapped row on success', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(201, { data: { id: 'c1' }, created: true }));
    const row = await SBW.ct.createCitation('b1', { directory_name: 'Yelp' });
    expect(row).toEqual({ id: 'c1', created: true });
  });
});

describe('no_key short-circuit — account endpoints skip the network entirely', () => {
  it('verifyKey() returns a no_key result without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const res = await SBW.verifyKey();
    expect(res).toEqual({ ok: false, status: 0, data: null, retryAfter: null, code: 'no_key' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('postCapture() returns a no_key result without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const res = await SBW.postCapture({ url: 'https://example.com' });
    expect(res.code).toBe('no_key');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('capturesForUrl() returns a no_key result without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const res = await SBW.capturesForUrl('https://example.com');
    expect(res.code).toBe('no_key');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('quickBatch() returns a no_key result without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const res = await SBW.quickBatch(['example.com']);
    expect(res.code).toBe('no_key');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('every SBW.lb.* method returns a no_key result without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const calls = [
      () => SBW.lb.addOutlet({ url: 'https://example.com', name: 'Example', status: 'candidate' }),
      () => SBW.lb.prospects('qualified'),
      () => SBW.lb.reviewProspects(['1'], 'approve'),
      () => SBW.lb.pitches('draft'),
      () => SBW.lb.reviewPitch('1', 'approve'),
      () => SBW.lb.markSent('1'),
      () => SBW.lb.results()
    ];
    for (const call of calls) {
      const res = await call();
      expect(res).toEqual({ ok: false, status: 0, data: null, retryAfter: null, code: 'no_key' });
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('every SBW.ct.* method throws a CtError with code no_key without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const calls = [
      () => SBW.ct.businesses(),
      () => SBW.ct.business('b1'),
      () => SBW.ct.stats('b1'),
      () => SBW.ct.citations('b1'),
      () => SBW.ct.createCitation('b1', {}),
      () => SBW.ct.updateCitation('c1', {}),
      () => SBW.ct.campaigns('b1'),
      () => SBW.ct.triggerCampaign('b1'),
      () => SBW.ct.campaign('k1')
    ];
    for (const call of calls) {
      await expect(call()).rejects.toMatchObject({ name: 'CtError', code: 'no_key', status: 0 });
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('1.13.3: the AI Overview study calls', () => {
  it('each returns a no_key result without calling fetch', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const calls = [
      () => SBW.aioStudyToday(),
      () => SBW.aioStudySend({ term_id: 't1', csv: 'a,b\n1,2\n' }),
      () => SBW.aioStudyStop()
    ];
    for (const call of calls) {
      expect(await call()).toEqual({ ok: false, status: 0, data: null, retryAfter: null, code: 'no_key' });
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('aioStudyToday() GETs /v1/aio-study/today with the key and no body', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_study' });
    const today = { enrolled: true, week: 0, paused: false, date: '2026-11-03', terms: [] };
    globalThis.fetch.mockResolvedValue(mockResponse(200, today));
    const res = await SBW.aioStudyToday();
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/v1/aio-study/today');
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer sbw_study');
    expect(init.body).toBeUndefined();
    expect(res).toMatchObject({ ok: true, status: 200, data: today });
  });

  it('aioStudySend() POSTs { term_id, csv } to /v1/aio-study/captures; a 201 is ok', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_study' });
    globalThis.fetch.mockResolvedValue(mockResponse(201, { ok: true }));
    const res = await SBW.aioStudySend({ term_id: 't1', csv: 'a,b\n1,2\n' });
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/v1/aio-study/captures');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sbw_study');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ term_id: 't1', csv: 'a,b\n1,2\n' });
    expect(res).toMatchObject({ ok: true, status: 201 });
  });

  it('aioStudyStop() POSTs an empty object to /v1/aio-study/stop', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_study' });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { ok: true, carried: 3 }));
    const res = await SBW.aioStudyStop();
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/v1/aio-study/stop');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer sbw_study');
    expect(JSON.parse(init.body)).toEqual({});
    expect(res).toMatchObject({ ok: true, data: { carried: 3 } });
  });

  it('keeps the status and the error code the study answers, for SBWAioStudy to read', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_study' });
    globalThis.fetch.mockResolvedValue(mockResponse(422, { error: 'query_mismatch' }));
    const res = await SBW.aioStudySend({ term_id: 't1', csv: 'x' });
    expect(res).toMatchObject({ ok: false, status: 422, data: { error: 'query_mismatch' } });
  });
});

describe('autoSaveLocal — storage shape + return value', () => {
  it('stamps a new capture with sync: SBWSync.initialSync() and returns its key', async () => {
    const store = {};
    globalThis.chrome = mockChrome({ localStore: store });
    const key = await SBW.autoSaveLocal({ url: 'https://example.com/a', capturedAt: '2026-01-01T00:00:00Z' });
    expect(key).toMatch(/^capture_\d+$/);
    expect(store[key].sync).toEqual({ status: 'pending', attempts: 0, nextAt: 0 });
    expect(store[key].url).toBe('https://example.com/a');
  });

  it('returns the existing key instead of creating a duplicate within 60s of the same URL', async () => {
    const now = Date.now();
    const existingKey = `capture_${now - 1000}`;
    const store = { [existingKey]: { url: 'https://example.com/a', sync: { status: 'synced', remoteId: '1', syncedAt: now } } };
    globalThis.chrome = mockChrome({ localStore: store });

    const key = await SBW.autoSaveLocal({ url: 'https://example.com/a' });

    expect(key).toBe(existingKey);
    expect(Object.keys(store)).toEqual([existingKey]); // no new entry written
  });

  // Fix round 1, IMPORTANT 5: a quota-exceeded (or any other) storage write
  // failure must be caught and logged, never thrown — autoSaveCapture's
  // caller (popup.js) has no catch of its own around this call.
  it('does not throw when chrome.storage.local.set rejects (e.g. quota exceeded)', async () => {
    globalThis.chrome = mockChrome({ localStore: {} });
    globalThis.chrome.storage.local.set = vi.fn(() => Promise.reject(new Error('QUOTA_BYTES quota exceeded')));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(SBW.autoSaveLocal({ url: 'https://example.com/a' })).resolves.toMatch(/^capture_\d+$/);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

describe('SBW.syncCapture', () => {
  it('skips without calling the network when data collection is off', async () => {
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: {} });
    globalThis.chrome.storage.local.get = vi.fn((keys, cb) => {
      const result = keys === 'dataCollection' ? { dataCollection: false } : {};
      if (cb) { cb(result); return undefined; }
      return Promise.resolve(result);
    });
    const result = await SBW.syncCapture('capture_1');
    expect(result).toEqual({ status: 'skipped', error: 'collection_off', code: 'collection_off' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('skips without calling the network when no apiKey is configured', async () => {
    globalThis.chrome = mockChrome({ apiKey: '', localStore: {} });
    const result = await SBW.syncCapture('capture_1');
    expect(result).toEqual({ status: 'skipped', error: 'no_key', code: 'no_key' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('posts the capture without the sync field, then writes back a synced state', async () => {
    const store = {
      capture_1: { url: 'https://example.com', capturedAt: 'x', sync: { status: 'pending', attempts: 0, nextAt: 0 } }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(201, { id: 'remote-1' }));

    const result = await SBW.syncCapture('capture_1');

    const [, init] = globalThis.fetch.mock.calls[0];
    expect(JSON.parse(init.body).sync).toBeUndefined();
    expect(result.status).toBe('synced');
    expect(result.remoteId).toBe('remote-1');
    expect(store.capture_1.sync).toEqual({ status: 'synced', remoteId: 'remote-1', syncedAt: expect.any(Number) });
  });

  it('backs off on a 503 without losing the previous attempt count', async () => {
    const store = {
      capture_1: { url: 'https://example.com', sync: { status: 'pending', attempts: 2, nextAt: 0 } }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(503, { error: 'down' }));

    const result = await SBW.syncCapture('capture_1');

    expect(result.status).toBe('pending');
    expect(result.attempts).toBe(3);
    expect(store.capture_1.sync.attempts).toBe(3);
  });
});

describe('SBW.drainPendingCaptures', () => {
  it('syncs due captures oldest-first and tallies synced/duplicate counts', async () => {
    const pending = { status: 'pending', attempts: 0, nextAt: 0 };
    const store = {
      capture_200: { url: 'https://example.com/b', sync: pending },
      capture_100: { url: 'https://example.com/a', sync: pending }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch
      .mockResolvedValueOnce(mockResponse(201, { id: 'r1' }))
      .mockResolvedValueOnce(mockResponse(409, { error: 'exists' }));

    const result = await SBW.drainPendingCaptures({ max: 20 });

    // capture_100 (older) syncs first, then capture_200 is a duplicate.
    expect(globalThis.fetch.mock.calls[0][0]).toContain('/v1/captures');
    expect(result).toEqual({ sent: 2, synced: 1, duplicates: 1, stoppedOn: null, nextAt: null });
    expect(store.capture_100.sync.status).toBe('synced');
    expect(store.capture_200.sync.status).toBe('duplicate');
  });

  it('stops early on the first rate-limited response and reports stoppedOn + nextAt', async () => {
    const pending = { status: 'pending', attempts: 0, nextAt: 0 };
    const store = {
      capture_100: { url: 'https://example.com/a', sync: pending },
      capture_200: { url: 'https://example.com/b', sync: pending }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(429, { error: 'slow down' }, { 'Retry-After': '30' }));

    const result = await SBW.drainPendingCaptures({ max: 20 });

    expect(result.sent).toBe(1); // stopped after the first rate-limited item
    expect(result.stoppedOn).toBe('rate_limited');
    expect(result.nextAt).toEqual(expect.any(Number));
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('caps the batch at max', async () => {
    const pending = { status: 'pending', attempts: 0, nextAt: 0 };
    const store = {};
    for (let i = 0; i < 5; i++) store[`capture_${100 + i}`] = { url: `https://example.com/${i}`, sync: pending };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(201, { id: 'r' }));

    const result = await SBW.drainPendingCaptures({ max: 2 });

    expect(result.sent).toBe(2);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('stops early when data collection is off, without calling fetch', async () => {
    const pending = { status: 'pending', attempts: 0, nextAt: 0 };
    const store = {
      dataCollection: false,
      capture_100: { url: 'https://example.com/a', sync: pending },
      capture_200: { url: 'https://example.com/b', sync: pending }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });

    const result = await SBW.drainPendingCaptures({ max: 20 });

    expect(result.sent).toBe(1); // stopped after the first collection_off item
    expect(result.stoppedOn).toBe('collection_off');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('SBW.markLegacyPending', () => {
  it('stamps captures missing a sync field skipped/legacy and leaves existing ones alone', async () => {
    const store = {
      capture_1: { url: 'https://example.com/a' }, // legacy, no sync
      capture_2: { url: 'https://example.com/b', sync: { status: 'synced', remoteId: '1', syncedAt: 1 } }
    };
    globalThis.chrome = mockChrome({ localStore: store });

    const stamped = await SBW.markLegacyPending();

    expect(stamped).toBe(1);
    expect(store.capture_1.sync).toEqual({ status: 'skipped', error: 'legacy', attempts: 0, nextAt: 0 });
    expect(store.capture_2.sync).toEqual({ status: 'synced', remoteId: '1', syncedAt: 1 });
  });

  it('is a no-op when every capture already has a sync field', async () => {
    const store = { capture_1: { url: 'https://example.com/a', sync: { status: 'pending', attempts: 0, nextAt: 0 } } };
    globalThis.chrome = mockChrome({ localStore: store });

    const stamped = await SBW.markLegacyPending();

    expect(stamped).toBe(0);
  });
});

describe('autoSaveLocal makes room by bytes (#90)', () => {
  const big = n => ({ url: 'https://example.com/' + n, blob: 'x'.repeat(40 * 1024) });

  it('removes the oldest captures until the new one fits the byte budget', () => {
    const items = {};
    for (let i = 0; i < 210; i++) items['capture_' + (1000 + i)] = big(i); // ~8.2 MB
    items.cfSelectedBusiness = 'b1';
    const out = SBW.capturesToPrune(items, 40 * 1024);
    expect(out.length).toBeGreaterThan(0);
    expect(out[0]).toBe('capture_1000');
    expect(out).not.toContain('cfSelectedBusiness');
    const left = Object.entries(items).filter(([k]) => !out.includes(k));
    const bytes = left.reduce((a, [k, v]) => a + k.length + JSON.stringify(v).length, 40 * 1024);
    expect(bytes).toBeLessThanOrEqual(SBW.CAPTURE_BYTES_BUDGET);
  });

  it('keeps at most 500 captures, counting the new one', () => {
    const items = {};
    for (let i = 0; i < 500; i++) items['capture_' + (1000 + i)] = { url: 'u' + i };
    expect(SBW.capturesToPrune(items, 100)).toEqual(['capture_1000']);
  });

  it('removes nothing while there is room', () => {
    expect(SBW.capturesToPrune({ capture_1: { url: 'a' } }, 100)).toEqual([]);
  });

  it('prunes before writing, so a save near the quota still lands', async () => {
    const store = {};
    for (let i = 0; i < 210; i++) store['capture_' + (1000 + i)] = big(i);
    globalThis.chrome = mockChrome({ localStore: store });
    const key = await SBW.autoSaveLocal({ url: 'https://example.com/new' });
    expect(store[key]).toBeDefined();
    expect(store.capture_1000).toBeUndefined();
  });
});

/* ------------------------------ 1.10.3 ------------------------------ */

describe('1.10.3 — the account on this device', () => {
  it('exports hasApiKey: sbw-data.js reads it, and its absence made a second device read signed out', async () => {
    expect(typeof SBW.hasApiKey).toBe('function');
    globalThis.chrome = mockChrome({ apiKey: 'sbw_synced_from_another_device' });
    expect(await SBW.hasApiKey()).toBe(true);
    globalThis.chrome = mockChrome({ apiKey: '' });
    expect(await SBW.hasApiKey()).toBe(false);
  });

  it('the first good answer for a key not known to be good marks it valid and requeues captures refused for auth', async () => {
    const store = {
      capture_100: { url: 'https://example.com/a', sync: { status: 'skipped', error: 'unauthorized' } },
      capture_200: { url: 'https://example.com/b', sync: { status: 'skipped', error: 'forbidden' } },
      capture_300: { url: 'https://example.com/c', sync: { status: 'skipped', error: 'legacy', attempts: 0, nextAt: 0 } },
      capture_400: { url: 'https://example.com/d', sync: { status: 'failed', error: 'rejected', httpStatus: 400 } }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_new', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { email: 'k@example.com' }));

    await SBW.verifyKey();

    expect(store.sbwKeyStatus).toBe('valid');
    expect(store.capture_100.sync).toEqual({ status: 'pending', attempts: 0, nextAt: 0 });
    expect(store.capture_200.sync).toEqual({ status: 'pending', attempts: 0, nextAt: 0 });
    // A legacy capture waits for the History page's opt-in; a 400 stays failed.
    expect(store.capture_300.sync.status).toBe('skipped');
    expect(store.capture_400.sync.status).toBe('failed');
  });

  it('a key already known to be good writes nothing on an answer', async () => {
    const store = { sbwKeyStatus: 'valid', capture_100: { url: 'https://example.com/a', sync: { status: 'skipped', error: 'unauthorized' } } };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_good', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(200, {}));

    await SBW.verifyKey();

    expect(globalThis.chrome.storage.local.set).not.toHaveBeenCalled();
    expect(store.capture_100.sync.status).toBe('skipped');
  });

  it('a 429, a 503 or the network does not touch the key status (it is not signed out)', async () => {
    for (const res of [mockResponse(429, {}), mockResponse(503, {})]) {
      const store = {};
      globalThis.chrome = mockChrome({ apiKey: 'sbw_x', localStore: store });
      globalThis.fetch = vi.fn().mockResolvedValue(res);
      await SBW.verifyKey();
      expect(store.sbwKeyStatus).toBeUndefined();
    }
    const store = {};
    globalThis.chrome = mockChrome({ apiKey: 'sbw_x', localStore: store });
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect((await SBW.verifyKey()).code).toBe('network');
    expect(store.sbwKeyStatus).toBeUndefined();
  });

  it('clearAccountCaches drops every per-account cache and nothing else', async () => {
    const store = {
      sbwKeyStatus: 'valid', sbwUser: { data: { email: 'old@example.com' }, at: 1 }, cfSelectedBusiness: 'b1',
      dataCollection: true, bwThemeMode: 'night', capture_100: { url: 'https://example.com/a' }
    };
    const session = { sbwProgress: { at: 1, result: {} }, sbwHasLinks: { has: true, at: 1 }, 'dh:url:https://example.com/a': { at: 1, value: {} }, serpAnalyzeTabs: { a: 1 } };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_x', localStore: store });
    globalThis.chrome.storage.session = {
      get: vi.fn(async () => Object.assign({}, session)),
      remove: vi.fn(async (keys) => { keys.forEach(k => { delete session[k]; }); })
    };

    await SBW.clearAccountCaches();

    expect(Object.keys(store).sort()).toEqual(['bwThemeMode', 'capture_100', 'dataCollection']);
    expect(Object.keys(session)).toEqual(['serpAnalyzeTabs']);
  });

  it('clearAccountCaches also drops the study\'s list for today and the tabs it opened', async () => {
    const session = { aioStudyToday: { at: 1, today: {} }, aioStudyTabs: { 5: { termId: 't1' } }, serpAnalyzeTabs: { a: 1 } };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_x' });
    globalThis.chrome.storage.session = {
      get: vi.fn(async () => Object.assign({}, session)),
      remove: vi.fn(async (keys) => { keys.forEach(k => { delete session[k]; }); })
    };

    await SBW.clearAccountCaches();

    expect(Object.keys(session)).toEqual(['serpAnalyzeTabs']);
  });

  it('clearAccountCaches works where there is no session storage', async () => {
    const store = { sbwKeyStatus: 'invalid' };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_x', localStore: store });
    await SBW.clearAccountCaches();
    expect(store).toEqual({});
  });

  it('drainPendingCaptures stops on a 403 too: a key without the captures scope refuses every capture alike', async () => {
    const pending = { status: 'pending', attempts: 0, nextAt: 0 };
    const store = {
      sbwKeyStatus: 'valid',
      capture_100: { url: 'https://example.com/a', sync: pending },
      capture_200: { url: 'https://example.com/b', sync: pending }
    };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(403, { error: 'insufficient_scope' }));

    const result = await SBW.drainPendingCaptures({ max: 20 });

    expect(result).toMatchObject({ sent: 1, stoppedOn: 'forbidden' });
    expect(store.capture_100.sync).toEqual({ status: 'skipped', error: 'forbidden' });
    expect(store.capture_200.sync).toEqual(pending);
  });

  it('a capture refused with a 400 is not retried', async () => {
    const store = { sbwKeyStatus: 'valid', capture_100: { url: 'https://example.com/a', sync: { status: 'pending', attempts: 0, nextAt: 0 } } };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_test', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(400, { error: 'Invalid input' }));

    await SBW.drainPendingCaptures({ max: 20, now: 1000 });
    expect(store.capture_100.sync).toEqual({ status: 'failed', error: 'rejected', httpStatus: 400 });

    // Not due again, however long the drainer keeps running.
    await SBW.drainPendingCaptures({ max: 20, now: 1000 + 30 * 24 * 3600 * 1000 });
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('end to end: refused for auth, reconnected, then sent', async () => {
    const store = { sbwKeyStatus: 'valid', capture_100: { url: 'https://example.com/a', sync: { status: 'pending', attempts: 0, nextAt: 0 } } };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_revoked', localStore: store });
    globalThis.fetch.mockResolvedValueOnce(mockResponse(401, { error: 'bad key' }));
    await SBW.drainPendingCaptures({ max: 20 });
    expect(store.capture_100.sync).toEqual({ status: 'skipped', error: 'unauthorized' });
    expect(store.sbwKeyStatus).toBe('invalid');

    // Reconnect: Connect and Options clear the caches, then verify the new key.
    await SBW.clearAccountCaches();
    globalThis.chrome = mockChrome({ apiKey: 'sbw_new', localStore: store });
    globalThis.fetch.mockResolvedValueOnce(mockResponse(200, { email: 'k@example.com' }));
    await SBW.verifyKey();
    expect(store.capture_100.sync.status).toBe('pending');

    globalThis.fetch.mockResolvedValueOnce(mockResponse(201, { id: 'r1' }));
    const result = await SBW.drainPendingCaptures({ max: 20 });
    expect(result).toMatchObject({ sent: 1, synced: 1, stoppedOn: null });
    expect(store.capture_100.sync).toMatchObject({ status: 'synced', remoteId: 'r1' });
  });
});

describe('1.18.0: SBW.whois, a domain’s registration', () => {
  it('asks GET /api/whois/<host>, with the key as every call to the site carries it', async () => {
    globalThis.fetch.mockResolvedValue(mockResponse(200, { domain: 'example.com', registrar: 'R' }));
    const res = await SBW.whois('example.com');
    const [url, init] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://seobandwagon.com/api/whois/example.com');
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer sbw_default_test');
    expect(res).toMatchObject({ ok: true, code: 'ok', data: { registrar: 'R' } });
  });

  it('sends nothing without an account', async () => {
    globalThis.chrome = mockChrome({ apiKey: '' });
    const res = await SBW.whois('example.com');
    expect(res.code).toBe('no_key');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('its answer does not mark the key valid: the route does not read it', async () => {
    const store = { capture_100: { url: 'https://example.com/a', sync: { status: 'skipped', error: 'unauthorized' } } };
    globalThis.chrome = mockChrome({ apiKey: 'sbw_maybe_revoked', localStore: store });
    globalThis.fetch.mockResolvedValue(mockResponse(200, { domain: 'example.com' }));
    await SBW.whois('example.com');
    expect(store.sbwKeyStatus).toBeUndefined();
    expect(store.capture_100.sync.status).toBe('skipped');
  });
});
