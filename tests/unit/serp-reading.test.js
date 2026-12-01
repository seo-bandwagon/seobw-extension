// Save a rank reading (1.15.0): the pure logic (src/lib/serp-reading.js) and
// the worker's send (src/lib/serp-reading-service.js). What can be saved from
// the pages a person has open or added, with Collect's own numbers; what is
// never offered (a position that is not exact); the body, which carries
// exactly the route's fields; every answer the route gives; the two page
// readers; and that the yes's words in the content script and in the consent
// table are one text.

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const R = require('../../extension/src/lib/serp-reading.js');
const Collect = require('../../extension/src/lib/serp-collect.js');
const Consent = require('../../extension/src/lib/consent.js');
const Service = require('../../extension/src/lib/serp-reading-service.js');

// A results page's rows as the parser reads them, for Collect.
function page(start, specs, capturedAt) {
  return {
    start,
    rows: specs.map(([domain, extra], i) => Object.assign({
      position: i + 1,
      url: `https://${domain}/p${start + i}`,
      domain,
      link: `https://${domain}/p${start + i}`
    }, extra || {})),
    context: { capturedAt: capturedAt || '2026-11-29T18:00:00.000Z' }
  };
}

// What Collect makes of the pages added, as the worker answers 'peek'.
function combined(pages) {
  let c = Collect.emptyCollection('k');
  pages.forEach((p) => { c = Collect.addPage(c, p).collection; });
  return Collect.combine(c);
}

const plan = (pages, sites) => R.plan({ combined: combined(pages), sites });

describe('what can be saved from the pages covered', () => {
  it('page 1 alone counts: the site\'s position is the exact one, and the pages are [1]', () => {
    const p = plan([page(0, [['a.example'], ['b.example'], ['shop.c.example']])], ['c.example']);
    expect(p).toMatchObject({ pages: [1], missing: [], results: 3, unread: 0 });
    expect(p.sites[0]).toMatchObject({ site: 'c.example', found: true, position: 3, page: 1, offer: 'found', url: 'https://shop.c.example/p2' });
    expect(R.buttonLabel(p.sites[0], p)).toBe('Save #3 for c.example');
    expect(R.siteLine(p.sites[0], p)).toBe('c.example is #3 in these 3 results.');
  });

  it('a site that is not in pages 1 and 2 is "not in pages 1 to 2", and says it is not in these results', () => {
    const p = plan([page(0, [['a.example'], ['b.example']]), page(10, [['c.example'], ['d.example']])], ['z.example']);
    expect(p.sites[0]).toMatchObject({ found: false, position: null, offer: 'absent', url: null });
    expect(R.buttonLabel(p.sites[0], p)).toBe('Save: z.example not in pages 1 to 2');
    expect(R.siteLine(p.sites[0], p)).toBe('z.example is not in these 4 results.');
    expect(R.absentLine('z.example', 1)).toBe('z.example is not in these 1 result.');
  });

  it('page 1 alone says "page 1", not "pages 1 to 1"', () => {
    const p = plan([page(0, [['a.example']])], ['z.example']);
    expect(R.buttonLabel(p.sites[0], p)).toBe('Save: z.example not in page 1');
  });

  it('the position is Collect\'s exact absolute one, counted across the pages added', () => {
    const p = plan([page(0, [['a.example'], ['b.example'], ['c.example']]), page(10, [['d.example'], ['me.example']])], ['me.example']);
    expect(p.sites[0]).toMatchObject({ found: true, position: 5, page: 2, offer: 'found' });
    expect(R.buttonLabel(p.sites[0], p)).toBe('Save #5 for me.example');
    // A result repeated from an earlier page is left out by Collect, so the count follows it.
    const again = { url: 'https://a.example/p0', link: 'https://a.example/p0' };
    const rep = plan([page(0, [['a.example'], ['b.example']]), page(10, [['a.example', again], ['me.example']])], ['me.example']);
    expect(rep.sites[0].position).toBe(3);
  });

  it('a skipped page makes a position that is not exact: not offered, and the pages to add are named', () => {
    const p = plan([page(10, [['a.example'], ['me.example']])], ['me.example']);
    expect(p.sites[0]).toMatchObject({ found: true, position: null, offer: 'blocked', blocked: 'add_pages', addPages: [1] });
    expect(R.buttonLabel(p.sites[0], p)).toBe('');
    expect(R.blockedWords(p.sites[0])).toBe('Add page 1 to save a reading, so the position is exact.');
    expect(R.siteLine(p.sites[0], p)).toBe('me.example is in these 2 results, but its position is not exact yet.');
    const gap = plan([page(0, [['a.example']]), page(30, [['me.example']])], ['me.example']);
    expect(gap.sites[0].addPages).toEqual([2, 3]);
    expect(R.blockedWords(gap.sites[0])).toBe('Add pages 2 and 3 to save a reading, so the position is exact.');
    expect(R.pageList([2, 3, 4])).toBe('pages 2, 3 and 4');
  });

  it('a site found before the gap keeps its exact position; one not found with a page left out is not offered', () => {
    const before = plan([page(0, [['me.example'], ['b.example']]), page(20, [['c.example']])], ['me.example']);
    expect(before.sites[0]).toMatchObject({ position: 1, offer: 'found' });
    const absent = plan([page(0, [['a.example']]), page(20, [['c.example']])], ['z.example']);
    expect(absent.sites[0]).toMatchObject({ found: false, offer: 'blocked', blocked: 'add_pages', addPages: [2] });
    expect(R.buttonLabel(absent.sites[0], absent)).toBe('');
  });

  it('results whose site could not be read cannot show a site is missing', () => {
    const p = plan([page(0, [['a.example'], ['b.example', { siteUnknown: true, url: null, domain: null, link: 'https://www.google.com/goto?x' }]])], ['z.example']);
    expect(p).toMatchObject({ unread: 1 });
    expect(p.sites[0]).toMatchObject({ offer: 'blocked', blocked: 'unread' });
    expect(R.siteLine(p.sites[0], p)).toBe('z.example is not among the 1 results whose site could be read (1 could not be).');
    expect(R.blockedWords(p.sites[0])).toMatch(/could not be read/);
  });

  it('a site\'s subdomain counts, the www does not matter, and the first result wins', () => {
    const p = plan([page(0, [['blog.me.example'], ['www.me.example']])], ['me.example']);
    expect(p.sites[0]).toMatchObject({ position: 1, offer: 'found' });
  });

  it('the address is sent only when Google showed the page: a hidden one is null', () => {
    const p = plan([page(0, [['me.example', { urlResolved: false, url: 'https://me.example/' }]])], ['me.example']);
    expect(p.sites[0]).toMatchObject({ found: true, position: 1, url: null });
  });

  it('the time is the page\'s own: the hit\'s page when found, the latest page when not', () => {
    const found = plan([page(0, [['me.example']], '2026-11-29T18:00:00.000Z'), page(10, [['b.example']], '2026-11-29T18:05:00.000Z')], ['me.example']);
    expect(found.sites[0].capturedAt).toBe('2026-11-29T18:00:00.000Z');
    const absent = plan([page(0, [['a.example']], '2026-11-29T18:00:00.000Z'), page(10, [['b.example']], '2026-11-29T18:05:00.000Z')], ['z.example']);
    expect(absent.sites[0].capturedAt).toBe('2026-11-29T18:05:00.000Z');
  });

  it('nothing read, nothing offered', () => {
    const p = R.plan({ combined: { rows: [], summary: { pages: [], missing: [] } }, sites: ['me.example'] });
    expect(p.results).toBe(0);
    expect(p.sites[0]).toMatchObject({ offer: 'blocked', blocked: 'none' });
    expect(R.buttonLabel(p.sites[0], p)).toBe('');
  });

  it('one entry for each listed site, in the order listed', () => {
    const p = plan([page(0, [['a.example'], ['b.example']])], ['b.example', 'a.example', 'z.example']);
    expect(p.sites.map((s) => [s.site, s.position, s.offer])).toEqual([['b.example', 2, 'found'], ['a.example', 1, 'found'], ['z.example', null, 'absent']]);
  });

  it('a saved answer belongs to one page set and position', () => {
    const one = plan([page(0, [['a.example'], ['me.example']])], ['me.example']);
    const two = plan([page(0, [['a.example'], ['me.example']]), page(10, [['c.example']])], ['me.example']);
    expect(R.entrySig(one.sites[0], one)).not.toBe(R.entrySig(two.sites[0], two));
  });
});

describe('the reading and the body that is sent', () => {
  const ctx = { keyword: 'Best CRM for Nonprofits', market: { gl: 'us', hl: 'en' }, place: 'Seattle, Washington', signedIn: false, now: '2026-11-29T19:00:00.000Z' };

  it('builds the reading from an entry that can be saved, and from no other', () => {
    const p = plan([page(0, [['a.example'], ['me.example']])], ['me.example', 'z.example']);
    expect(R.reading(p.sites[0], p, ctx)).toEqual({
      keyword: 'Best CRM for Nonprofits', gl: 'us', hl: 'en', domain: 'me.example', found: true, position: 2, url: 'https://me.example/p1',
      pages: [1], capturedAt: '2026-11-29T18:00:00.000Z', placeName: 'Seattle, Washington', signedInToGoogle: false
    });
    expect(R.reading(p.sites[1], p, ctx)).toMatchObject({ found: false, position: null, url: null, pages: [1] });
    const blocked = plan([page(10, [['me.example']])], ['me.example']);
    expect(R.reading(blocked.sites[0], blocked, ctx)).toBeNull();
  });

  it('the body is exactly the route\'s fields: nothing else rides along, never a title or snippet', () => {
    const raw = {
      keyword: 'Best CRM for Nonprofits', gl: 'us', hl: 'en', domain: 'ME.example', found: true, position: 2, url: 'https://me.example/p1?x=1',
      pages: [2, 1], capturedAt: '2026-11-29T18:00:00Z', placeName: ' Seattle, Washington ', signedInToGoogle: true,
      title: 'A result title', snippet: 'A snippet', results: [{ url: 'https://other.example/' }], query: 'best crm'
    };
    const out = R.body(raw);
    expect(out.ok).toBe(true);
    expect(Object.keys(out.body)).toEqual(['keyword', 'gl', 'hl', 'domain', 'found', 'position', 'url', 'pages', 'capturedAt', 'placeName', 'signedInToGoogle']);
    expect(out.body).toEqual({
      keyword: 'best crm for nonprofits', gl: 'us', hl: 'en', domain: 'me.example', found: true, position: 2, url: 'https://me.example/p1?x=1',
      pages: [1, 2], capturedAt: '2026-11-29T18:00:00.000Z', placeName: 'Seattle, Washington', signedInToGoogle: true
    });
    expect(JSON.stringify(out.body)).not.toMatch(/title|snippet|other\.example/);
  });

  it('a not-found reading has a null position and address, whatever was passed', () => {
    const out = R.body({ keyword: 'crm', domain: 'me.example', found: false, position: null, url: 'https://me.example/', pages: [1], capturedAt: '2026-11-29T18:00:00Z' });
    expect(out.body).toMatchObject({ found: false, position: null, url: null, pages: [1], placeName: null, signedInToGoogle: null });
    expect('gl' in out.body).toBe(false);
    expect('hl' in out.body).toBe(false);
  });

  it('an address on any other site, or that is not http(s), is never sent', () => {
    const base = { keyword: 'crm', domain: 'me.example', found: true, position: 1, pages: [1], capturedAt: '2026-11-29T18:00:00Z' };
    expect(R.body({ ...base, url: 'https://other.example/p' }).body.url).toBeNull();
    expect(R.body({ ...base, url: 'https://notme.example/p' }).body.url).toBeNull();
    expect(R.body({ ...base, url: 'javascript:alert(1)' }).body.url).toBeNull();
    expect(R.body({ ...base, url: 'https://shop.me.example/p' }).body.url).toBe('https://shop.me.example/p');
  });

  it('refuses what the route would: no keyword, a search with an operator, a position of 0, a page of 11, no pages', () => {
    const good = { keyword: 'crm', domain: 'me.example', found: true, position: 1, pages: [1], capturedAt: '2026-11-29T18:00:00Z' };
    expect(R.body(good).ok).toBe(true);
    expect(R.body({ ...good, keyword: '' })).toEqual({ ok: false, reason: 'not_a_keyword' });
    expect(R.body({ ...good, keyword: 'site:me.example crm' })).toEqual({ ok: false, reason: 'not_a_keyword' });
    expect(R.body({ ...good, position: 0 })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, position: 1.5 })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, pages: [11] })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, pages: [] })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, pages: [1, 1] })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, domain: 'not a host' })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, found: 'yes' })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body({ ...good, found: false })).toEqual({ ok: false, reason: 'invalid' });
    expect(R.body(null)).toEqual({ ok: false, reason: 'not_a_keyword' });
  });

  it('the site takes a page read in the last 7 days: an older one is stale, and a clock a little fast reads as now', () => {
    const base = { keyword: 'crm', domain: 'me.example', found: false, position: null, pages: [1] };
    const now = '2026-11-29T19:00:00.000Z';
    expect(R.body({ ...base, capturedAt: '2026-11-21T18:59:00.000Z' }, now)).toEqual({ ok: false, reason: 'stale' });
    expect(R.body({ ...base, capturedAt: '2026-11-22T19:01:00.000Z' }, now).ok).toBe(true);
    expect(R.body({ ...base, capturedAt: '2026-11-29T19:02:00.000Z' }, now).body.capturedAt).toBe(now);
    expect(R.errorWords('stale').text).toMatch(/more than 7 days ago/);
  });

  it('a market that is not two letters and a language, or a time that is not one, is left out or replaced', () => {
    const out = R.body({ keyword: 'crm', gl: 'USA', hl: 'english!', domain: 'me.example', found: false, position: null, pages: [1], capturedAt: 'yesterday' }, '2026-11-29T19:00:00.000Z');
    expect(out.body).toMatchObject({ capturedAt: '2026-11-29T19:00:00.000Z' });
    expect('gl' in out.body || 'hl' in out.body).toBe(false);
    expect(R.body({ keyword: 'crm', hl: 'pt-BR', domain: 'me.example', found: false, position: null, pages: [1], capturedAt: 'x' }, 'also not a time')).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('what the route answered', () => {
  const res = (status, data, code, extra) => Object.assign({ ok: status >= 200 && status < 300, status, data, code: code || (status < 300 ? 'ok' : 'error'), retryAfter: null }, extra);

  it('201 saved; 200 replaced the same UTC day; 200 kept when the stored reading is newer', () => {
    expect(R.saveResult(res(201, { status: 'saved', trackerId: 't1' }))).toEqual({ state: 'saved' });
    expect(R.saveResult(res(200, { status: 'replaced' }))).toEqual({ state: 'replaced' });
    expect(R.saveResult(res(200, { replaced: true }))).toEqual({ state: 'replaced' });
    expect(R.saveResult(res(200, {}))).toEqual({ state: 'replaced' });
    expect(R.saveResult(res(200, { status: 'kept' }))).toEqual({ state: 'kept' });
    expect(R.savedWords('kept', { offer: 'found', position: 2, site: 'me.example' }, { pages: [1] })).toBe('A newer reading for this search is already saved for today, so this older one was not kept.');
  });

  it('409 no_tracker or not_tracked (with the tracker to add to), so "Add to my keywords" is offered', () => {
    expect(R.saveResult(res(409, { error: 'no_tracker' }, 'conflict'))).toEqual({ state: 'no_tracker' });
    expect(R.saveResult(res(409, { error: 'not_tracked', trackerId: 'trk_7', keyword: 'crm' }, 'conflict'))).toEqual({ state: 'not_tracked', trackerId: 'trk_7' });
    expect(R.saveResult(res(409, { error: 'not_tracked' }, 'conflict'))).toEqual({ state: 'not_tracked', trackerId: null });
    expect(R.saveResult(res(409, { error: 'something_else' }, 'conflict'))).toEqual({ state: 'error', code: 'error' });
  });

  it('403 reads as Reconnect; 400, 429, 404 (no route yet), 503, offline and the rest each have words', () => {
    expect(R.saveResult(res(403, { error: 'insufficient_scope', required: 'readings' }, 'forbidden'))).toEqual({ state: 'error', code: 'forbidden' });
    expect(R.errorWords('forbidden')).toMatchObject({ action: 'connect' });
    expect(R.errorWords('forbidden').text).toMatch(/^Reconnect to save readings/);
    expect(R.saveResult(res(400, { error: 'invalid' }))).toEqual({ state: 'error', code: 'invalid' });
    expect(R.saveResult(res(429, {}, 'rate_limited', { retryAfter: 30 }))).toEqual({ state: 'error', code: 'rate_limited', retryAfter: 30 });
    expect(R.saveResult(res(404, null))).toEqual({ state: 'error', code: 'not_available' });
    expect(R.errorWords('not_available').text).toBe('Saving readings is not available on SEO Bandwagon yet. Nothing was saved');
    expect(R.saveResult(res(401, {}, 'unauthorized'))).toEqual({ state: 'error', code: 'unauthorized' });
    expect(R.saveResult(res(503, {}, 'unavailable'))).toEqual({ state: 'error', code: 'unavailable' });
    expect(R.saveResult(res(0, null, 'network'))).toEqual({ state: 'error', code: 'network' });
    expect(R.saveResult(res(500, null))).toEqual({ state: 'error', code: 'error' });
    expect(R.saveResult(null)).toEqual({ state: 'error', code: 'error' });
    ['no_key', 'needs_consent', 'unauthorized', 'rate_limited', 'unavailable', 'network', 'invalid', 'not_a_keyword', 'error', 'reloaded'].forEach((c) => {
      expect(R.errorWords(c).text).toBeTruthy();
    });
    expect(R.errorWords('nonsense')).toBe(R.errorWords('error'));
  });

  it('says what was saved, as the person\'s own reading and never as the tracker\'s check', () => {
    const p = plan([page(0, [['a.example'], ['me.example']])], ['me.example', 'z.example']);
    expect(R.savedWords('saved', p.sites[0], p)).toBe('Saved: #2 for me.example, as your own reading for this place, not as your rank tracker’s check.');
    expect(R.savedWords('replaced', p.sites[0], p)).toBe('Saved again: today’s earlier reading is replaced with #2 for me.example.');
    expect(R.savedWords('saved', p.sites[1], p)).toMatch(/^Saved: z\.example not in page 1,/);
  });
});

describe('what is read off Google\'s page', () => {
  const html = (name) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');

  it('the footer line names the place Google used; a signed-out page says so', () => {
    document.documentElement.innerHTML = html('serp-google-aio-signed-out.html');
    expect(R.placeOf(document, '')).toBe('Port Townsend, Washington');
    expect(R.signedInOf(document)).toBe(false);
  });

  it('a place chosen with the extension\'s location control comes first', () => {
    expect(R.placeOf(document, 'Seattle,Washington,United States')).toBe('Seattle,Washington,United States');
  });

  it('a page with neither says nothing: null, never a guess', () => {
    document.documentElement.innerHTML = '<body><div id="rso"><div class="g"><a href="https://a.example/"><h3>A</h3></a></div></div></body>';
    expect(R.placeOf(document, '')).toBeNull();
    expect(R.signedInOf(document)).toBeNull();
  });

  it('the account button reads as signed in, without reading the account\'s name', () => {
    document.documentElement.innerHTML = '<body><a aria-label="Google Account: A Person (a@example.com)" href="https://accounts.google.com/SignOutOptions">A</a></body>';
    expect(R.signedInOf(document)).toBe(true);
    expect(JSON.stringify(R.reading({ site: 'me.example', offer: 'absent', capturedAt: null }, { pages: [1] }, { keyword: 'crm', signedIn: R.signedInOf(document) }))).not.toMatch(/Person|a@example/);
  });

  it('the footer\'s other source lines count; a link that is not one does not', () => {
    document.documentElement.innerHTML = '<body><div id="sfooter"><a role="button" href="#">Update location</a><a role="button" href="#">Austin, Texas - Using precise location</a></div></body>';
    expect(R.placeOf(document, '')).toBe('Austin, Texas');
    document.documentElement.innerHTML = '<body><div id="sfooter"><a href="#">Help - Privacy</a></div></body>';
    expect(R.placeOf(document, '')).toBeNull();
  });
});

describe('the yes\'s words', () => {
  it('are one text in the content script\'s copy and the consent table, which Options and Your data read', () => {
    expect(R.DISCLOSURE.sends).toBe(Consent.FLOWS.rankReading.sends);
    expect(R.DISCLOSURE.why).toBe(Consent.FLOWS.rankReading.why);
    expect(R.FLOW).toBe('rankReading');
  });

  it('name everything that is sent, and what never is', () => {
    const s = Consent.FLOWS.rankReading.sends;
    ['the words of that search', 'country and language', 'the site you listed', 'its position', 'its address', 'page numbers', 'the time', 'the place Google lists', 'signed in to Google'].forEach((w) => expect(s).toContain(w));
    expect(s).toMatch(/Never another result’s address, title or snippet/);
    expect(s).toMatch(/never a request to Google, and never without your click/);
    // Not the tracker's check: the words promise nothing of daily or US desktop positions.
    expect(Consent.FLOWS.rankReading.why).toMatch(/apart from your rank tracker’s own checks/);
    expect(s + Consent.FLOWS.rankReading.why).not.toMatch(/daily|US desktop/i);
  });
});

describe('the worker\'s send', () => {
  function make(over) {
    const calls = [];
    const deps = Object.assign({
      reading: R,
      hasKey: async () => true,
      consent: async () => ({ ok: true }),
      post: vi.fn(async (body) => { calls.push(body); return { ok: true, status: 201, data: {}, code: 'ok' }; }),
      account: async () => 'sbw_key',
      now: () => Date.UTC(2026, 10, 29, 19, 0, 0)
    }, over);
    return { svc: Service.createSerpReadingService(deps), deps, calls };
  }
  const reading = { keyword: 'crm', gl: 'us', hl: 'en', domain: 'me.example', found: true, position: 2, url: 'https://me.example/p', pages: [1], capturedAt: '2026-11-29T18:00:00.000Z', placeName: null, signedInToGoogle: null };

  it('sends one cleaned body and answers saved', async () => {
    const { svc, calls } = make();
    expect(await svc.save(Object.assign({}, reading, { title: 'x', snippet: 'y' }))).toEqual({ state: 'saved' });
    expect(calls).toEqual([reading]);
  });

  it('sends nothing without a key', async () => {
    const { svc, deps } = make({ hasKey: async () => false });
    expect(await svc.save(reading)).toEqual({ state: 'no_key' });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('sends nothing before the yes, or after it is withdrawn', async () => {
    const consent = vi.fn(async () => ({ ok: false, reason: 'not_accepted' }));
    const { svc, deps } = make({ consent });
    expect(await svc.save(reading)).toEqual({ state: 'needs_consent', reason: 'not_accepted' });
    expect(consent).toHaveBeenCalledWith('rankReading', { hasKey: true });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('sends nothing for a reading the route would refuse', async () => {
    const { svc, deps } = make();
    expect(await svc.save(Object.assign({}, reading, { keyword: 'site:me.example' }))).toEqual({ state: 'error', code: 'not_a_keyword' });
    expect(await svc.save(Object.assign({}, reading, { position: 0 }))).toEqual({ state: 'error', code: 'invalid' });
    expect(await svc.save(undefined)).toEqual({ state: 'error', code: 'not_a_keyword' });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('answers each of the route\'s answers', async () => {
    const answers = [
      [{ ok: true, status: 200, data: {}, code: 'ok' }, { state: 'replaced' }],
      [{ ok: true, status: 200, data: { status: 'kept' }, code: 'ok' }, { state: 'kept' }],
      [{ ok: false, status: 409, data: { error: 'not_tracked', trackerId: 'trk_1' }, code: 'conflict' }, { state: 'not_tracked', trackerId: 'trk_1' }],
      [{ ok: false, status: 409, data: { error: 'no_tracker' }, code: 'conflict' }, { state: 'no_tracker' }],
      [{ ok: false, status: 403, data: { error: 'insufficient_scope' }, code: 'forbidden' }, { state: 'error', code: 'forbidden' }],
      [{ ok: false, status: 404, data: null, code: 'error' }, { state: 'error', code: 'not_available' }],
      [{ ok: false, status: 429, data: {}, code: 'rate_limited', retryAfter: 60 }, { state: 'error', code: 'rate_limited', retryAfter: 60 }]
    ];
    for (const [res, want] of answers) {
      const { svc } = make({ post: async () => res });
      expect(await svc.save(reading)).toEqual(want);
    }
  });

  it('drops the answer for another account: a key changed during the call', async () => {
    let n = 0;
    const { svc } = make({ account: async () => (n++ === 0 ? 'old' : 'new') });
    expect(await svc.save(reading)).toEqual({ state: 'error', code: 'reloaded' });
  });

  it('ready() reads the key and the yes and sends nothing', async () => {
    const { svc, deps } = make({ consent: async () => ({ ok: false, reason: 'not_accepted' }) });
    expect(await svc.ready()).toEqual({ hasKey: true, accepted: false, reason: 'not_accepted' });
    expect(deps.post).not.toHaveBeenCalled();
  });
});

describe('a plan that went away', () => {
  it('an entry\'s key still reads without one: an answer that arrives late must not throw', () => {
    expect(R.entrySig({ site: 'me.example', offer: 'found', found: true, position: 2 }, null)).toBe('me.example|found|2|');
  });
});
