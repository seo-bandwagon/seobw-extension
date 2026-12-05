// Save the whole results page (1.16.0): the pure logic in src/lib/serp-page.js.
// What a page record reads off Google's page (never the account's name or
// email), how pages join and number, the body (every cap, whitelist, date
// rule), the captureId, every answer the route gives, and the words.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const P = require('../../extension/src/lib/serp-page.js');
const Consent = require('../../extension/src/lib/consent.js');

const NOW = '2026-12-05T20:20:00.000Z';
const AT = '2026-12-05T20:14:03.120Z';

function organic(n, extra) {
  return Object.assign({
    position: n, absolute: null, pagePosition: n, url: `https://s${n}.example/p`, urlKnown: 'yes', domain: `s${n}.example`,
    title: `Title ${n}`, snippet: 'Snippet', date: null, siteName: 'Site', displayUrl: `https://s${n}.example › p`,
    breadcrumb: null, rating: null, type: 'web', link: `https://s${n}.example/p`
  }, extra || {});
}

function pg(page, rows, extra) {
  return Object.assign({
    page, start: (page - 1) * 10, capturedAt: AT, resultStats: 'About 10 results (0.18s)', organic: rows,
    ads: [], localPack: [], aiOverview: { state: 'none', text: '', redirectCount: 0, sources: [] },
    featuredSnippet: null, peopleAlsoAsk: [], relatedSearches: [], features: []
  }, extra || {});
}

const SEARCH = { query: '  Plumber   Seattle ', gl: 'us', hl: 'en', googleHost: 'WWW.google.com', resultFilter: '', pageLanguage: 'en', placeName: 'Seattle, WA', placeSource: 'ip', signedInToGoogle: false, extensionVersion: '1.16.0' };

function joined(pages, search) {
  return { search: Object.assign({}, SEARCH, search || {}), pages };
}

describe('resultFilterOf / isWebResults', () => {
  it('all results and the Web filter are saved; any other tab is not', () => {
    expect(P.resultFilterOf({ search: '?q=a' })).toBe('');
    expect(P.resultFilterOf({ search: '?q=a&udm=14' })).toBe('web');
    expect(P.resultFilterOf({ search: '?q=a&udm=web' })).toBe('web');
    expect(P.resultFilterOf({ search: '?q=a&udm=2' })).toBeNull();
    expect(P.resultFilterOf({ search: '?q=a&tbm=isch' })).toBeNull();
    expect(P.resultFilterOf({ search: '?q=a&tbm=vid&udm=14' })).toBeNull();
    expect(P.isWebResults({ search: '?q=a&udm=14' })).toBe(true);
    expect(P.isWebResults({ search: '?q=a&udm=50' })).toBe(false);
  });
});

describe('pageRecord on saved Google pages', () => {
  const html = (name) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');
  const loc = { search: '?q=Plumber+Seattle&gl=us&hl=en&start=10', hostname: 'WWW.Google.com' };

  it('reads the search and the page, with the link kept for joining only', () => {
    document.documentElement.setAttribute('lang', 'en');
    document.documentElement.innerHTML = html('serp-google-aio-signed-out.html');
    const rec = P.pageRecord(document, loc, { capturedAt: AT, extensionVersion: '1.16.0' });
    expect(rec.search).toMatchObject({ query: 'Plumber Seattle', gl: 'us', hl: 'en', googleHost: 'www.google.com', resultFilter: '', pageLanguage: 'en', placeName: 'Port Townsend, Washington', signedInToGoogle: false, extensionVersion: '1.16.0' });
    expect(rec.page).toMatchObject({ page: 2, start: 10, capturedAt: AT });
    expect(rec.page.organic.length).toBeGreaterThan(0);
    const first = rec.page.organic[0];
    expect(first.absolute).toBeNull();
    expect(typeof first.link).toBe('string');
    expect(Array.isArray(rec.page.features)).toBe(true);
    expect(rec.page.aiOverview.state).toBe('loaded');
  });

  it('every fixture reads without throwing, and its body is clean', () => {
    ['serp-google-commercial-query.html', 'serp-google-goto-links.html', 'serp-google-site-query.html', 'serp-google-social-profiles.html'].forEach((name) => {
      document.documentElement.innerHTML = html(name);
      const rec = P.pageRecord(document, { search: '?q=a&gl=us&hl=en', hostname: 'www.google.com' }, { capturedAt: AT, extensionVersion: '1.16.0' });
      const out = P.body(P.join(rec, []), NOW);
      expect(out.ok).toBe(true);
      expect(JSON.stringify(out.body)).not.toMatch(/"link":|"_el"|"_href"/);
    });
  });

  it('leaves out gl and hl and the page language when the page does not say', () => {
    document.documentElement.removeAttribute('lang');
    document.documentElement.innerHTML = html('serp-google-commercial-query.html');
    const rec = P.pageRecord(document, { search: '?q=a', hostname: 'google.example' }, { capturedAt: AT });
    expect('gl' in rec.search).toBe(false);
    expect('hl' in rec.search).toBe(false);
    expect('pageLanguage' in rec.search).toBe(false);
  });

  it('never carries the Google account\'s name or email, while signed in reads true', () => {
    document.documentElement.innerHTML = html('serp-google-commercial-query.html');
    document.body.insertAdjacentHTML('beforeend', '<a aria-label="Google Account: Jane Doe (jane.doe@example.com)" href="https://accounts.google.com/SignOutOptions"><img alt="Jane Doe" src="https://lh3.googleusercontent.com/a/x"></a>');
    const rec = P.pageRecord(document, { search: '?q=a&gl=us&hl=en', hostname: 'www.google.com' }, { capturedAt: AT, extensionVersion: '1.16.0' });
    expect(rec.search.signedInToGoogle).toBe(true);
    const out = P.body(P.join(rec, []), NOW);
    expect(out.ok).toBe(true);
    const text = JSON.stringify(out.body) + JSON.stringify(rec);
    expect(text).not.toContain('Jane');
    expect(text).not.toContain('jane.doe@example.com');
    expect(text).not.toContain('googleusercontent');
    expect(out.body.signedInToGoogle).toBe(true);
  });
});

describe('join', () => {
  const open = (page, rows) => ({ search: SEARCH, page: pg(page, rows) });

  it('numbers results over pages 1, 2, 3 and leaves a repeat null', () => {
    const stored = [{ page: 1, record: pg(1, [organic(1), organic(2)]) }, { page: 2, record: pg(2, [organic(3)]) }];
    const j = P.join(open(3, [organic(2), organic(4)]), stored);
    expect(P.pagesOf(j)).toEqual([1, 2, 3]);
    expect(j.pages.map((p) => p.organic.map((r) => r.absolute))).toEqual([[1, 2], [3], [null, 4]]);
  });

  it('a skipped page makes every later row null', () => {
    const j = P.join(open(3, [organic(5), organic(6)]), [{ page: 1, record: pg(1, [organic(1), organic(2)]) }]);
    expect(P.pagesOf(j)).toEqual([1, 3]);
    expect(j.pages[0].organic.map((r) => r.absolute)).toEqual([1, 2]);
    expect(j.pages[1].organic.map((r) => r.absolute)).toEqual([null, null]);
  });

  it('a first page that is not page 1 is never exact', () => {
    const j = P.join(open(2, [organic(1)]), []);
    expect(j.pages[0].organic[0].absolute).toBeNull();
  });

  it('the open page replaces a stored page of its number; entries without a record are skipped', () => {
    const stored = [{ page: 1, record: pg(1, [organic(9)]) }, { page: 2 }, { page: 3, record: null }];
    const j = P.join(open(1, [organic(1)]), stored);
    expect(P.pagesOf(j)).toEqual([1]);
    expect(j.pages[0].organic[0].title).toBe('Title 1');
  });

  it('results with an unknown address are told apart by their link', () => {
    const a = organic(1, { url: null, urlKnown: 'no', domain: null, link: 'https://google.com/goto?a' });
    const b = organic(2, { url: null, urlKnown: 'no', domain: null, link: 'https://google.com/goto?b' });
    const j = P.join(open(1, [a, b, Object.assign({}, a)]), []);
    expect(j.pages[0].organic.map((r) => r.absolute)).toEqual([1, 2, null]);
  });

  it('keeps at most 10 pages, the open page among them, and does not change its inputs', () => {
    const stored = Array.from({ length: 10 }, (_, i) => ({ page: i + 1, record: pg(i + 1, [organic(i + 1)]) }));
    const o = open(12, [organic(99)]);
    const j = P.join(o, stored);
    expect(j.pages).toHaveLength(10);
    expect(P.pagesOf(j)).toContain(12);
    expect(stored[0].record.organic[0].absolute).toBeNull();
    expect(o.page.organic[0].absolute).toBeNull();
  });
});

describe('body', () => {
  const one = (extra, search) => P.body(joined([pg(1, [organic(1)], extra)], search), NOW);

  it('builds exactly the contract\'s fields in its order, with no captureId and no link', () => {
    const out = P.body(P.join({ search: SEARCH, page: pg(1, [organic(1)]) }, []), NOW);
    expect(out.ok).toBe(true);
    expect(Object.keys(out.body)).toEqual(['recordVersion', 'query', 'gl', 'hl', 'googleHost', 'resultFilter', 'pageLanguage', 'placeName', 'placeSource', 'signedInToGoogle', 'extensionVersion', 'pages']);
    expect(out.body).toMatchObject({ recordVersion: 1, query: 'Plumber Seattle', googleHost: 'www.google.com', placeName: 'Seattle, WA', placeSource: 'ip', signedInToGoogle: false });
    expect(Object.keys(out.body.pages[0])).toEqual(['page', 'start', 'capturedAt', 'resultStats', 'organic', 'ads', 'localPack', 'aiOverview', 'featuredSnippet', 'peopleAlsoAsk', 'relatedSearches', 'features']);
    expect(Object.keys(out.body.pages[0].organic[0])).toEqual(['position', 'absolute', 'pagePosition', 'url', 'urlKnown', 'domain', 'title', 'snippet', 'date', 'siteName', 'displayUrl', 'breadcrumb', 'rating', 'type']);
    expect(out.body.pages[0].organic[0].absolute).toBe(1);
  });

  it('withCaptureId puts the id right after recordVersion', () => {
    const b = one().body;
    const w = P.withCaptureId(b, 'x');
    expect(Object.keys(w).slice(0, 3)).toEqual(['recordVersion', 'captureId', 'query']);
    expect(Object.keys(w)).toHaveLength(Object.keys(b).length + 1);
  });

  it('drops every unknown field at every level', () => {
    const inject = { extra: 1, html: '<b>', _el: {}, link: 'https://x.example/' };
    const out = P.body(joined([pg(1, [Object.assign(organic(1), inject)], Object.assign({
      ads: [Object.assign({ block: 'top', rank: 1, domain: 'a.example', displayUrl: 'a', url: 'https://a.example/', title: 't', description: 'd' }, inject)],
      localPack: [Object.assign({ rank: 1, name: 'n', placeId: '12', rating: 4, reviews: 1, category: 'c', website: 'https://b.example/', domain: 'b.example', sponsored: false }, inject)],
      aiOverview: Object.assign({ state: 'loaded', text: 'x', redirectCount: 0, sources: [Object.assign({ url: 'https://c.example/', domain: 'c.example', title: 't', read: 'link' }, inject)] }, inject),
      featuredSnippet: Object.assign({ url: 'https://d.example/', domain: 'd.example', title: 't' }, inject)
    }, inject))], Object.assign({}, inject)), NOW);
    expect(out.ok).toBe(true);
    const text = JSON.stringify(out.body);
    ['"extra"', '"html"', '"_el"', '"link":'].forEach((k) => expect(text).not.toContain(k));
  });

  it('cuts strings and lists to their caps and refuses nothing for length', () => {
    const long = 'a '.repeat(2000);
    const rows = Array.from({ length: 40 }, (_, i) => organic(i + 1, { title: long, snippet: long, date: long, siteName: long, displayUrl: long, breadcrumb: long, rating: long, domain: long }));
    const ads = Array.from({ length: 15 }, (_, i) => ({ block: 'top', rank: i + 1, domain: 'a', displayUrl: 'a', url: null, title: long, description: long }));
    const pack = Array.from({ length: 25 }, (_, i) => ({ rank: i + 1, name: long, placeId: '1', rating: 4, reviews: 1, category: long, website: null, domain: 'x', sponsored: false }));
    const sources = Array.from({ length: 70 }, (_, i) => ({ url: `https://s${i}.example/`, domain: 's', title: long, read: 'link' }));
    const qs = Array.from({ length: 40 }, (_, i) => `question ${i}? ${long}`);
    const out = P.body(joined([pg(1, rows, { ads, localPack: pack, peopleAlsoAsk: qs, relatedSearches: qs, resultStats: long, aiOverview: { state: 'loaded', text: 'w '.repeat(30000), redirectCount: 2, sources } })], { query: 'q '.repeat(500), placeName: long }), NOW);
    expect(out.ok).toBe(true);
    const b = out.body;
    const p = b.pages[0];
    expect(b.query.length).toBeLessThanOrEqual(300);
    expect(b.placeName.length).toBeLessThanOrEqual(300);
    expect(p.organic).toHaveLength(30);
    expect(p.organic[0].title.length).toBeLessThanOrEqual(500);
    expect(p.organic[0].snippet.length).toBeLessThanOrEqual(1000);
    ['date', 'siteName', 'displayUrl', 'breadcrumb', 'rating', 'domain'].forEach((k) => expect(p.organic[0][k].length).toBeLessThanOrEqual(300));
    expect(p.ads).toHaveLength(12);
    expect(p.ads[0].title.length).toBeLessThanOrEqual(500);
    expect(p.ads[0].description.length).toBeLessThanOrEqual(1000);
    expect(p.localPack).toHaveLength(20);
    expect(p.localPack[0].name.length).toBeLessThanOrEqual(300);
    expect(p.aiOverview.sources).toHaveLength(60);
    expect(p.aiOverview.text.length).toBeLessThanOrEqual(20000);
    expect(p.peopleAlsoAsk).toHaveLength(30);
    expect(p.relatedSearches).toHaveLength(30);
    expect(p.peopleAlsoAsk[0].length).toBeLessThanOrEqual(300);
    expect(p.resultStats.length).toBeLessThanOrEqual(300);
  });

  it('cleans strings: control characters out, whitespace collapsed, empty is null', () => {
    const out = one(); // baseline
    expect(out.ok).toBe(true);
    const r = P.body(joined([pg(1, [organic(1, { title: ' A\u0000\u0007  \n B\t', snippet: '   ', date: '' })])]), NOW).body.pages[0].organic[0];
    expect(r.title).toBe('A B');
    expect(r.snippet).toBeNull();
    expect(r.date).toBeNull();
  });

  it('takes http and https addresses only, else null', () => {
    const rows = [
      organic(1, { url: 'javascript:alert(1)' }),
      organic(2, { url: 'ftp://x.example/' }),
      organic(3, { url: 'http://ok.example/' }),
      organic(4, { url: 'https://x.example/' + 'a'.repeat(2100) }),
      organic(5, { url: 'not a url' })
    ];
    const out = P.body(joined([pg(1, rows, {
      ads: [{ block: 'top', rank: 1, domain: 'a', displayUrl: 'a', url: 'data:text/html,x', title: 't', description: 'd' }],
      localPack: [{ rank: 1, name: 'n', placeId: null, rating: null, reviews: null, category: null, website: 'file:///etc/passwd', domain: null, sponsored: false }],
      featuredSnippet: { url: 'javascript:1', domain: 'd', title: 't' },
      aiOverview: { state: 'loaded', text: 'x', redirectCount: 0, sources: [{ url: 'javascript:1', domain: 'd', title: 't', read: 'link' }, { url: 'https://ok.example/', domain: 'ok.example', title: null, read: 'record' }] }
    })]), NOW);
    const p = out.body.pages[0];
    expect(p.organic.map((r) => r.url)).toEqual([null, null, 'http://ok.example/', null, null]);
    expect(p.organic.map((r) => r.urlKnown)).toEqual(['no', 'no', 'yes', 'no', 'no']);
    expect(p.organic[0].domain).toBeNull();
    expect(p.ads[0].url).toBeNull();
    expect(p.localPack[0].website).toBeNull();
    expect(p.featuredSnippet.url).toBeNull();
    expect(p.aiOverview.sources).toEqual([{ url: 'https://ok.example/', domain: 'ok.example', title: null, read: 'record' }]);
  });

  it('keeps the enums honest', () => {
    const out = P.body(joined([pg(1, [organic(1, { type: 'weird' }), organic(2, { urlKnown: 'site_only', url: 'https://s.example' }), organic(3, { urlKnown: 'no', url: 'https://x.example/', domain: 'x.example' })], {
      ads: [{ block: 'middle', rank: 1, title: 'x' }, { block: 'bottom', rank: 1, title: 'y' }],
      localPack: [{ rank: 1, name: 'n', placeId: 'abc', rating: 9, reviews: -3, category: null, website: null, domain: null, sponsored: 'yes' }, { rank: 2, name: 'm', placeId: '1234567890123456789', rating: 4.8, reviews: 41, category: 'Plumber', website: 'https://biz.example/', domain: 'biz.example', sponsored: true }],
      aiOverview: { state: 'weird', text: 'hidden', redirectCount: -1, sources: [{ url: 'https://a.example/', read: 'nope' }] },
      features: ['ai_overview', 'bogus', 'ads', 'ai_overview', 'related_searches']
    })], { placeSource: 'telepathy' }), NOW).body;
    const p = out.pages[0];
    expect(out.placeSource).toBeNull();
    expect(p.organic.map((r) => r.type)).toEqual(['web', 'web', 'web']);
    expect(p.organic[1]).toMatchObject({ urlKnown: 'site_only', url: 'https://s.example' });
    expect(p.organic[2]).toMatchObject({ urlKnown: 'no', url: null, domain: null });
    expect(p.ads).toHaveLength(1);
    expect(p.ads[0].block).toBe('bottom');
    expect(p.localPack[0]).toMatchObject({ placeId: null, rating: null, reviews: null, sponsored: false });
    expect(p.localPack[1]).toMatchObject({ placeId: '1234567890123456789', rating: 4.8, reviews: 41, sponsored: true });
    expect(p.aiOverview).toEqual({ state: 'none', text: '', redirectCount: 0, sources: [] });
    expect(p.features).toEqual(['ai_overview', 'ads', 'related_searches']);
    PLACE_OK();
    function PLACE_OK() {
      P.PLACE_SOURCES.forEach((s) => expect(one(null, { placeSource: s }).body.placeSource).toBe(s));
    }
  });

  it('the AI Overview text is "" unless the state is loaded', () => {
    const b = (state) => one({ aiOverview: { state, text: 'words', redirectCount: 1, sources: [] } }).body.pages[0].aiOverview;
    expect(b('loaded')).toMatchObject({ state: 'loaded', text: 'words', redirectCount: 1 });
    expect(b('empty').text).toBe('');
    expect(b('none').text).toBe('');
  });

  it('gl, hl and the page language are left out when unknown or malformed', () => {
    const b = one(null, { gl: undefined, hl: 'EN_us', pageLanguage: '' }).body;
    expect('gl' in b).toBe(false);
    expect('hl' in b).toBe(false);
    expect('pageLanguage' in b).toBe(false);
    expect(one(null, { gl: 'USA' }).body.gl).toBeUndefined();
    expect(one(null, { hl: 'pt-BR', pageLanguage: 'pt-BR' }).body).toMatchObject({ hl: 'pt-BR', pageLanguage: 'pt-BR' });
  });

  it('refuses a page read more than 7 days ago (stale) and one more than 5 minutes ahead (invalid), never clamping', () => {
    const at = (ms) => P.body(joined([pg(1, [organic(1)], { capturedAt: new Date(Date.parse(NOW) + ms).toISOString() })]), NOW);
    expect(at(-8 * 86400000)).toEqual({ ok: false, reason: 'stale' });
    expect(at(6 * 60000)).toEqual({ ok: false, reason: 'invalid' });
    const four = at(4 * 60000);
    expect(four.ok).toBe(true);
    expect(four.body.pages[0].capturedAt).toBe(new Date(Date.parse(NOW) + 4 * 60000).toISOString());
    expect(at(-6 * 86400000).ok).toBe(true);
    expect(P.body(joined([pg(1, [organic(1)], { capturedAt: 'yesterday' })]), NOW)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses another tab, nothing to save, and a malformed page list', () => {
    expect(one(null, { resultFilter: null })).toEqual({ ok: false, reason: 'not_web' });
    expect(one(null, { resultFilter: 'images' })).toEqual({ ok: false, reason: 'not_web' });
    expect(one(null, { resultFilter: 'web' }).ok).toBe(true);
    expect(P.body(joined([]), NOW)).toEqual({ ok: false, reason: 'empty' });
    expect(P.body(joined([pg(1, [])]), NOW)).toEqual({ ok: false, reason: 'empty' });
    expect(P.body(joined([pg(1, []), pg(2, [organic(1)])]), NOW).ok).toBe(true);
    expect(P.body(joined([pg(11, [organic(1)])]), NOW)).toEqual({ ok: false, reason: 'invalid' });
    expect(P.body(joined([pg(1, [organic(1)]), pg(1, [organic(2)])]), NOW)).toEqual({ ok: false, reason: 'invalid' });
    expect(P.body(joined([pg(1, [organic(1)])]), 'not a date')).toEqual({ ok: false, reason: 'invalid' });
    expect(one(null, { query: '   ' })).toEqual({ ok: false, reason: 'invalid' });
  });

  // The website's route (src/lib/serp-pages/shape.ts, 2026-12-05) refuses a
  // whole page over any of these, so the body never carries one.
  it('stays inside the route\'s own ceilings: domains 255, page language 35, positions, a Google host', () => {
    const long = 'a'.repeat(260) + '.example';
    const b = P.body(joined([pg(1, [organic(1, { domain: long, position: 101, absolute: 1001, pagePosition: 201 })], {
      ads: [{ block: 'top', rank: 1, domain: long, displayUrl: 'x', url: null, title: 't', description: 'd' }],
      aiOverview: { state: 'loaded', text: 'x', redirectCount: 1001, sources: [{ url: 'https://a.example/', domain: long, title: 't', read: 'link' }] }
    })], { pageLanguage: 'en-' + 'Latn-'.repeat(8) + 'US' }), NOW).body;
    const row = b.pages[0].organic[0];
    expect(row.domain.length).toBe(255);
    expect(row.position).toBe(1);
    expect(row.absolute).toBeNull();
    expect(row.pagePosition).toBeNull();
    expect(b.pages[0].ads[0].domain.length).toBe(255);
    expect(b.pages[0].aiOverview.sources[0].domain.length).toBe(255);
    expect(b.pages[0].aiOverview.redirectCount).toBe(0);
    expect(b).not.toHaveProperty('pageLanguage');
    expect(P.body(joined([pg(1, [organic(1)])], { pageLanguage: 'zh-Hant-TW' }), NOW).body.pageLanguage).toBe('zh-Hant-TW');
    expect(P.body(joined([pg(1, [organic(1)])], { googleHost: 'evil.example' }), NOW)).toEqual({ ok: false, reason: 'invalid' });
    expect(P.body(joined([pg(1, [organic(1)])], { googleHost: 'www.google.co.uk' }), NOW).body.googleHost).toBe('www.google.co.uk');
  });

  it('sorts the pages and keeps the query\'s case, operators and all', () => {
    const b = P.body(joined([pg(3, [organic(3)]), pg(1, [organic(1)])], { query: 'Site:Example.com  Plumber' }), NOW).body;
    expect(b.pages.map((p) => p.page)).toEqual([1, 3]);
    expect(b.query).toBe('Site:Example.com Plumber');
  });
});

describe('captureId', () => {
  const sha = (text) => createHash('sha256').update(text).digest('hex');
  const bodyOf = (at, search) => P.body(joined([pg(1, [organic(1)], { capturedAt: at }), pg(2, [organic(2)], { capturedAt: AT })], search), NOW).body;

  it('is the SHA-256 of the exact JSON array', async () => {
    const b = bodyOf(AT);
    const want = sha(JSON.stringify([b.query, b.gl, b.hl, b.resultFilter, [[1, AT], [2, AT]]]));
    expect(await P.captureId(b)).toBe(want);
    expect(want).toMatch(/^[0-9a-f]{64}$/);
  });

  it('counts a missing gl and hl as null', async () => {
    const b = bodyOf(AT, { gl: undefined, hl: undefined });
    expect(await P.captureId(b)).toBe(sha(JSON.stringify([b.query, null, null, '', [[1, AT], [2, AT]]])));
  });

  it('is the same for the same body twice and different when a capturedAt changes', async () => {
    const a = await P.captureId(bodyOf(AT));
    expect(await P.captureId(bodyOf(AT))).toBe(a);
    expect(await P.captureId(bodyOf('2026-12-05T20:14:04.000Z'))).not.toBe(a);
  });
});

describe('saveResult', () => {
  const sites = [{ domain: 'me.example', trackerId: 7, found: true, position: 3, page: 1, reading: 'saved' }];
  const data = { status: 'saved', pageId: 'p1', results: 12, pages: [2, 1], sites };

  it('201 is saved, with the sites cleaned', () => {
    expect(P.saveResult({ ok: true, status: 201, data })).toEqual({ state: 'saved', pageId: 'p1', results: 12, pages: [1, 2], sites });
    const odd = P.saveResult({ ok: true, status: 201, data: { pageId: 5, results: 1, pages: [1, 'x', 99], sites: [{ domain: 'a.example', trackerId: {}, found: 'yes', position: 0, page: 1.5, reading: 'wat', extra: 1 }, { domain: 3 }, null] } });
    expect(odd.sites).toEqual([{ domain: 'a.example', trackerId: null, found: false, position: null, page: null, reading: null }]);
    expect(odd.pages).toEqual([1]);
    expect(odd.pageId).toBe(5);
  });

  it('any 200 is already, with or without a status', () => {
    expect(P.saveResult({ ok: true, status: 200, data }).state).toBe('already');
    expect(P.saveResult({ ok: true, status: 200, data: { status: 'already', pageId: 'p', results: 1, pages: [1], sites: [] } }).state).toBe('already');
    expect(P.saveResult({ ok: true, status: 200, data: null })).toMatchObject({ state: 'already', pageId: null, results: null, pages: [], sites: [] });
    expect(P.saveResult({ ok: true, status: 201, data: { status: 'already' } }).state).toBe('already');
  });

  it('every error', () => {
    const err = (r) => P.saveResult(Object.assign({ ok: false, data: null, retryAfter: null }, r));
    expect(err({ status: 400, code: 'error' })).toEqual({ state: 'error', code: 'invalid' });
    expect(err({ status: 401, code: 'unauthorized' })).toEqual({ state: 'error', code: 'unauthorized' });
    expect(err({ status: 403, code: 'forbidden' })).toEqual({ state: 'error', code: 'forbidden' });
    expect(err({ status: 404, code: 'error' })).toEqual({ state: 'error', code: 'not_available' });
    expect(err({ status: 413, code: 'error' })).toEqual({ state: 'error', code: 'too_large' });
    expect(err({ status: 429, code: 'rate_limited', retryAfter: 30 })).toEqual({ state: 'error', code: 'rate_limited', retryAfter: 30 });
    expect(err({ status: 503, code: 'unavailable' })).toEqual({ state: 'error', code: 'unavailable' });
    expect(err({ status: 0, code: 'network' })).toEqual({ state: 'error', code: 'network' });
    expect(err({ status: 0, code: 'no_key' })).toEqual({ state: 'error', code: 'no_key' });
    expect(err({ status: 500, code: 'error' })).toEqual({ state: 'error', code: 'error' });
    expect(err({ status: 409, code: 'conflict' })).toEqual({ state: 'error', code: 'error' });
    expect(P.saveResult(null)).toEqual({ state: 'error', code: 'error' });
  });
});

describe('the words', () => {
  it('pagesWords, pageList and the button', () => {
    expect(P.pagesWords([1])).toBe('page 1');
    expect(P.pagesWords([1, 2, 3])).toBe('pages 1 to 3');
    expect(P.pagesWords([1, 3])).toBe('pages 1 and 3');
    expect(P.pagesWords([1, 3, 4])).toBe('pages 1, 3 and 4');
    expect(P.pageList([2])).toBe('page 2');
    expect(P.pageList([1, 2])).toBe('pages 1 and 2');
    expect(P.pageList([1, 2, 3])).toBe('pages 1, 2 and 3');
    expect(P.buttonLabel([1])).toBe('Save page 1');
    expect(P.buttonLabel([1, 2, 3])).toBe('Save pages 1 to 3');
  });

  it('the saved line', () => {
    expect(P.savedLine({ state: 'saved', results: 31, pages: [1, 2, 3] })).toBe('Saved 31 results from pages 1 to 3.');
    expect(P.savedLine({ state: 'saved', results: 1, pages: [1] })).toBe('Saved 1 result from page 1.');
    expect(P.savedLine({ state: 'already', results: 31, pages: [1] })).toBe('This page was already saved.');
  });

  it('each site line', () => {
    const r = { pages: [1, 2] };
    const s = (o) => P.siteLine(Object.assign({ domain: 'me.example', trackerId: null, found: false, position: null, page: null, reading: 'saved' }, o), r);
    ['saved', 'replaced', 'kept'].forEach((reading) => {
      expect(s({ reading, found: true, position: 4 })).toEqual({ text: 'me.example is #4, saved to your rank tracker.' });
      expect(s({ reading })).toEqual({ text: 'me.example is not in pages 1 to 2, saved to your rank tracker.' });
    });
    expect(s({ reading: 'not_tracked', found: true, position: 4, trackerId: 9 })).toEqual({ text: 'me.example is #4, but this search is not in your rank tracker.', addKeyword: true, trackerId: 9 });
    expect(s({ reading: 'not_tracked' })).toEqual({ text: 'me.example is not in pages 1 to 2, but this search is not in your rank tracker.', addKeyword: true });
    expect(s({ reading: 'not_tracked', found: true, page: 2 })).toEqual({ text: 'me.example is on page 2, but this search is not in your rank tracker.', addKeyword: true });
    expect(P.siteLine({ domain: 'me.example', found: true, page: 3, reading: 'not_exact' }, { pages: [3] })).toEqual({ text: 'me.example is on page 3; add pages 1 and 2 for its exact position.' });
    expect(P.siteLine({ domain: 'me.example', found: true, page: 3, reading: 'not_exact' }, { pages: [1, 3] })).toEqual({ text: 'me.example is on page 3; add page 2 for its exact position.' });
    expect(s({ reading: 'not_exact', found: true, page: 1 })).toEqual({ text: 'me.example is in these results, but its position is not exact.' });
    expect(s({ reading: 'not_exact', found: true })).toEqual({ text: 'me.example is in these results, but its position is not exact.' });
    expect(s({ reading: null })).toBeNull();
    expect(s({ reading: 'wat' })).toBeNull();
  });

  it('every error code has words, and an unknown one reads as error', () => {
    ['no_key', 'forbidden', 'unauthorized', 'rate_limited', 'unavailable', 'network', 'not_available', 'invalid', 'too_large', 'stale', 'not_web', 'empty', 'error', 'reloaded'].forEach((c) => {
      expect(P.errorWords(c)).toBe(P.ERROR_WORDS[c]);
    });
    expect(P.errorWords('no_key')).toEqual({ text: 'Connect free to save results', action: 'connect' });
    expect(P.errorWords('forbidden').text).toBe('Reconnect to save results: your key was made before saving results existed');
    expect(P.errorWords('unavailable')).toEqual({ text: 'SEO Bandwagon could not save this page. Nothing was saved. Try again shortly', action: 'retry' });
    expect(P.errorWords('stale').action).toBeNull();
    expect(P.errorWords('whatever')).toBe(P.ERROR_WORDS.error);
  });

  it('the yes\'s words are exactly the owner\'s', () => {
    expect(P.DISCLOSURE.title).toBe('Save Google results pages to your account?');
    expect(P.DISCLOSURE.sends).toBe('When you click Save in the panel on a Google results page you opened, with an account connected: the words of that search, Google’s country and language for it, and every result on the pages you have open or added, with its position, address, title, description, date and rating; the ads, map listings, AI Overview with its sources, People also ask questions and related searches shown with them; which pages they were and when you read each; the place Google lists for the search (such as a city or ZIP code) and how Google found it; and whether you were signed in to Google. Never your Google name or email, never a page you did not open or add, never a request to Google, and never without your click.');
    expect(P.DISCLOSURE.why).toBe('So SEO Bandwagon can keep the page in your account, put your tracked sites’ positions on your rank tracker, and, combined with pages others save and without who saved them, improve its ranking data. Saved pages are never sold.');
    expect(P.WORDS).toEqual({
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
    });
    expect(P.FLOW).toBe('rankReading');
    expect(P.RECORD_VERSION).toBe(1);
    expect(P.MAX_PAGES).toBe(10);
  });
});

describe('the yes\'s words', () => {
  it('are one text in the content script\'s copy and the consent table, which Options and Your data read', () => {
    expect(P.DISCLOSURE.title).toBe(Consent.FLOWS.rankReading.title);
    expect(P.DISCLOSURE.sends).toBe(Consent.FLOWS.rankReading.sends);
    expect(P.DISCLOSURE.why).toBe(Consent.FLOWS.rankReading.why);
    expect(P.FLOW).toBe('rankReading');
    expect(Consent.FLOWS.rankReading.version).toBe(2);
  });

  it('name everything that is sent, and what never is', () => {
    const s = Consent.FLOWS.rankReading.sends;
    ['the words of that search', 'country and language', 'every result', 'ads', 'map listings', 'AI Overview', 'People also ask', 'related searches', 'the place Google lists', 'signed in to Google'].forEach((w) => expect(s).toContain(w));
    expect(s).toMatch(/Never your Google name or email, never a page you did not open or add, never a request to Google, and never without your click/);
    expect(Consent.FLOWS.rankReading.why).toMatch(/Saved pages are never sold/);
  });
});
