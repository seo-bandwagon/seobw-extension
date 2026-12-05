// Save the whole results page (1.16.0): the worker's send
// (src/lib/serp-page-service.js).

import { describe, it, expect, vi } from 'vitest';

const P = require('../../extension/src/lib/serp-page.js');
const { createSerpPageService } = require('../../extension/src/lib/serp-page-service.js');

const NOW = Date.parse('2026-12-05T20:20:00.000Z');
const AT = '2026-12-05T20:14:03.120Z';

function row(n) {
  return { position: n, absolute: null, pagePosition: n, url: `https://s${n}.example/p`, urlKnown: 'yes', domain: `s${n}.example`, title: `T${n}`, snippet: null, date: null, siteName: null, displayUrl: null, breadcrumb: null, rating: null, type: 'web', link: `https://s${n}.example/p` };
}
function pageOf(page, rows) {
  return { page, start: (page - 1) * 10, capturedAt: AT, resultStats: null, organic: rows, ads: [], localPack: [], aiOverview: { state: 'none', text: '', redirectCount: 0, sources: [] }, featuredSnippet: null, peopleAlsoAsk: [], relatedSearches: [], features: [] };
}
const record = (rows) => ({ search: { query: 'plumber', gl: 'us', hl: 'en', googleHost: 'www.google.com', resultFilter: '', placeName: null, placeSource: null, signedInToGoogle: null, extensionVersion: '1.16.0' }, page: pageOf(2, rows || [row(3)]) });

function make(over) {
  const deps = Object.assign({
    page: P,
    hasKey: vi.fn(async () => true),
    consent: vi.fn(async () => ({ ok: true })),
    post: vi.fn(async () => ({ ok: true, status: 201, data: { status: 'saved', pageId: 'p1', results: 3, pages: [1, 2], sites: [] } })),
    account: vi.fn(async () => 'key-a'),
    collection: vi.fn(async () => [{ page: 1, record: pageOf(1, [row(1), row(2)]) }, { page: 4 }]),
    now: () => NOW
  }, over || {});
  return { deps, svc: createSerpPageService(deps) };
}

describe('SBWSerpPageService.save', () => {
  it('sends nothing without a key', async () => {
    const { deps, svc } = make({ hasKey: vi.fn(async () => false) });
    expect(await svc.save({ record: record(), search: 'k' })).toEqual({ state: 'no_key' });
    expect(deps.post).not.toHaveBeenCalled();
    expect(deps.consent).not.toHaveBeenCalled();
  });

  it('sends nothing without the yes', async () => {
    const { deps, svc } = make({ consent: vi.fn(async () => ({ ok: false, reason: 'not_asked' })) });
    expect(await svc.save({ record: record(), search: 'k' })).toEqual({ state: 'needs_consent', reason: 'not_asked' });
    expect(deps.post).not.toHaveBeenCalled();
    expect(deps.consent).toHaveBeenCalledWith('rankReading', { hasKey: true });
  });

  it('a body error posts nothing and says why', async () => {
    const { deps, svc } = make();
    const r = record();
    r.search.resultFilter = null;
    expect(await svc.save({ record: r, search: 'k' })).toEqual({ state: 'error', code: 'not_web' });
    const old = record();
    old.page.capturedAt = '2026-11-01T00:00:00.000Z';
    expect(await svc.save({ record: old, search: 'k' })).toEqual({ state: 'error', code: 'stale' });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('posts once, with the captureId after recordVersion and the stored pages joined', async () => {
    const { deps, svc } = make();
    const res = await svc.save({ record: record([row(2), row(3)]), search: 'k' });
    expect(res).toEqual({ state: 'saved', pageId: 'p1', results: 3, pages: [1, 2], sites: [] });
    expect(deps.post).toHaveBeenCalledTimes(1);
    expect(deps.collection).toHaveBeenCalledWith('k');
    const sent = deps.post.mock.calls[0][0];
    expect(Object.keys(sent).slice(0, 3)).toEqual(['recordVersion', 'captureId', 'query']);
    expect(sent.captureId).toMatch(/^[0-9a-f]{64}$/);
    expect(sent.captureId).toBe(await P.captureId(sent));
    expect(sent.pages.map((p) => p.page)).toEqual([1, 2]);
    expect(sent.pages[0].organic.map((r) => r.absolute)).toEqual([1, 2]);
    expect(sent.pages[1].organic.map((r) => r.absolute)).toEqual([null, 3]);
    expect(JSON.stringify(sent)).not.toContain('"link":');
  });

  it('a collection that fails still saves the open page', async () => {
    const { deps, svc } = make({ collection: vi.fn(async () => { throw new Error('storage'); }) });
    expect((await svc.save({ record: record(), search: 'k' })).state).toBe('saved');
    expect(deps.post.mock.calls[0][0].pages.map((p) => p.page)).toEqual([2]);
  });

  it('an answer for another account is dropped: reloaded', async () => {
    let n = 0;
    const { svc } = make({ account: vi.fn(async () => (n++ < 1 ? 'key-a' : 'key-b')) });
    expect(await svc.save({ record: record(), search: 'k' })).toEqual({ state: 'error', code: 'reloaded' });
  });

  it('passes the route\'s errors through, once', async () => {
    const { deps, svc } = make({ post: vi.fn(async () => ({ ok: false, status: 429, data: null, code: 'rate_limited', retryAfter: 20 })) });
    expect(await svc.save({ record: record(), search: 'k' })).toEqual({ state: 'error', code: 'rate_limited', retryAfter: 20 });
    expect(deps.post).toHaveBeenCalledTimes(1);
  });
});

describe('SBWSerpPageService.ready', () => {
  it('reads the key and the yes without sending', async () => {
    const { deps, svc } = make({ consent: vi.fn(async () => ({ ok: false, reason: 'not_asked' })) });
    expect(await svc.ready()).toEqual({ hasKey: true, accepted: false, reason: 'not_asked' });
    expect(deps.post).not.toHaveBeenCalled();
  });
});
