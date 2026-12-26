// Add to rank tracker on Search Console's and Bing's query rows (1.22.0): the
// worker's half (src/lib/row-track-service.js), the note on the page
// (src/content/row-track.js) and the row's fourth icon.

import { describe, it, expect, vi, beforeEach } from 'vitest';

const K = require('../../extension/src/lib/serp-keywords.js');
const S = require('../../extension/src/lib/row-track-service.js');
const N = require('../../extension/src/content/row-track.js');
const G = require('../../extension/src/lib/gsc-inject.js');

const GSC = (id) => 'https://search.google.com/search-console/performance/search-analytics?resource_id=' + encodeURIComponent(id);
const settled = () => new Promise((r) => setTimeout(r, 0));

describe('siteOf: the site a report is about', () => {
  it.each([
    [GSC('sc-domain:example.com'), 'example.com'],
    [GSC('https://www.example.com/shop/'), 'example.com'],
    ['https://search.google.com/u/1/search-console/performance?resource_id=sc-domain%3Aexample.co.uk', 'example.co.uk'],
    ['https://www.bing.com/webmasters/searchperf?siteUrl=https://blog.example.com/', 'blog.example.com'],
    ['https://www.bing.com/webmasters/searchperf', ''],
    ['https://www.bing.com/search?q=a&siteUrl=https://example.com/', null],
    ['https://search.google.com/test/rich-results?resource_id=sc-domain:example.com', null],
    ['https://evil.example/search-console?resource_id=sc-domain:example.com', null],
    ['http://www.bing.com/webmasters/searchperf?siteUrl=https://example.com/', null],
    [undefined, null]
  ])('%s is %s', (url, site) => { expect(S.siteOf(url)).toBe(site); });
});

describe('the worker', () => {
  const US = 'United States · English · desktop';
  const own = { id: 'a1', domain: 'example.com', market: US };
  const other = { id: 'b1', domain: 'other.test', market: US };
  let trackers, sent, deps, store, consent, key, progress, answer;
  beforeEach(() => {
    trackers = [own, other]; sent = []; store = {}; consent = { ok: true }; key = true;
    progress = vi.fn(async () => ({ ok: true, data: { rankTracking: { trackers } } }));
    answer = { ok: true, status: 201, data: { trackerId: 'a1', keyword: 'crm' } };
    deps = {
      keywords: K, hasKey: async () => key, consent: vi.fn(async () => consent), progress,
      add: async (body) => { sent.push(body); return answer; },
      storage: { get: async (k) => ({ [k]: store[k] }), set: async (o) => { Object.assign(store, o); }, remove: async (k) => { delete store[k]; } },
      now: () => 1000
    };
  });
  const add = (query, url = GSC('sc-domain:example.com'), trackerId) => S.createRowTrackService(deps).add({ query, trackerId }, url);

  it('adds to this site’s tracker, always by its id', async () => {
    expect(await add('  Plumber  Tacoma ')).toEqual({ state: 'added', trackerId: 'a1', domain: 'example.com', market: US });
    expect(sent).toEqual([{ keyword: 'plumber tacoma', trackerId: 'a1' }]);
    expect(deps.consent).toHaveBeenCalledWith('rowKeywords', { hasKey: true });
  });

  it('never puts one site’s query in another site’s tracker', async () => {
    trackers = [other];
    expect(await add('crm')).toEqual({ state: 'no_tracker', site: 'example.com' });
    expect(sent).toEqual([]);
  });

  it('asks which, when the site has several, or only a related one, or the page names no site', async () => {
    const uk = { id: 'a2', domain: 'example.com', market: 'United Kingdom · English · desktop' };
    trackers = [own, uk, other];
    expect(await add('crm')).toEqual({ state: 'choose_tracker', trackers: [own, uk] });
    store = {};
    trackers = [{ ...own, domain: 'blog.example.com' }, other];
    expect((await add('crm', GSC('sc-domain:example.com'))).trackers.map((t) => t.domain)).toEqual(['blog.example.com']);
    store = {};
    trackers = [own, other];
    expect((await add('crm', GSC('https://blog.example.com/'))).trackers.map((t) => t.domain)).toEqual(['example.com']);
    expect((await add('crm', 'https://www.bing.com/webmasters/searchperf')).trackers).toHaveLength(2);
    expect(sent).toEqual([]);
    expect((await add('crm', GSC('sc-domain:example.com'), 'a1')).state).toBe('added');
    expect(sent).toEqual([{ keyword: 'crm', trackerId: 'a1' }]);
  });

  it('a look-alike domain is not related', async () => {
    trackers = [{ ...own, domain: 'notexample.com' }];
    expect((await add('crm')).state).toBe('no_tracker');
  });

  it('sends nothing without a key, a yes or a keyword, or from another page', async () => {
    key = false; expect(await add('crm')).toEqual({ state: 'no_key' });
    key = true; consent = { ok: false, reason: 'not_accepted' };
    expect(await add('crm')).toEqual({ state: 'needs_consent', reason: 'not_accepted' });
    consent = { ok: true };
    expect(await add('site:example.com crm')).toEqual({ state: 'not_a_keyword' });
    expect(await add('')).toEqual({ state: 'not_a_keyword' });
    expect(await add('crm', 'https://evil.example/')).toEqual({ state: 'error', code: 'error' });
    expect([sent.length, progress.mock.calls.length]).toEqual([0, 0]);
  });

  it('keeps the list of trackers, but asks again before saying there is none', async () => {
    await add('one'); await add('two');
    expect(progress).toHaveBeenCalledTimes(1);
    trackers = [own, { id: 'c1', domain: 'new.test', market: US }];
    expect((await add('three', GSC('sc-domain:new.test'))).trackerId).toBe('c1');
    expect(progress).toHaveBeenCalledTimes(2);
    deps.now = () => 1000 + S.TRACKERS_TTL_MS + 1;
    await add('four');
    expect(progress).toHaveBeenCalledTimes(3);
  });

  it('says what the site answered, and forgets a list naming a deleted tracker', async () => {
    answer = { ok: true, status: 200, data: { alreadyTracked: true, trackerId: 'a1' } };
    expect(await add('crm')).toMatchObject({ state: 'already', domain: 'example.com' });
    answer = { ok: false, status: 403, code: 'forbidden', data: { error: 'limit_reached', limit: 100 } };
    expect(await add('crm')).toMatchObject({ state: 'tracker_full', limit: 100 });
    answer = { ok: false, status: 404, code: 'error', data: { error: 'tracker_not_found' } };
    expect((await add('crm')).state).toBe('tracker_gone');
    expect(store).toEqual({});
    progress.mockResolvedValue({ ok: false, status: 403, code: 'forbidden' });
    expect(await add('crm')).toEqual({ state: 'error', code: 'forbidden' });
    progress.mockResolvedValue({ ok: true, data: {} });
    expect(await add('crm')).toEqual({ state: 'error', code: 'error' });
  });

  it('a key change forgets the list', () => {
    const src = require('node:fs').readFileSync('extension/src/lib/api.js', 'utf8');
    expect(src).toMatch(new RegExp(`ACCOUNT_SESSION_KEYS = \\[[^\\]]*'${S.TRACKERS_KEY}'`));
  });
});

describe('the note on the page', () => {
  let replies, asked, track, said;
  const click = { isTrusted: true };
  beforeEach(() => {
    document.body.innerHTML = ''; replies = {}; asked = []; said = [];
    ({ track } = N.create({
      doc: document, isTrusted: (e) => !!e && (e.isTrusted || e.type === 'click'),
      send: async (m) => { asked.push(m); const r = replies[m.action]; return typeof r === 'function' ? r(m) : r; }
    }));
  });
  const go = async (q = 'crm', e = click) => { track(q, e, (t) => said.push(t)); await settled(); };
  const note = () => document.querySelector('.' + N.NOTE);
  const press = async (name) => { [...note().querySelectorAll('button')].find((b) => b.textContent === name).click(); await settled(); };

  it('says where it went', async () => {
    replies.rowTrack = { state: 'added', trackerId: 'a1', domain: 'example.com', market: 'United States' };
    await go();
    expect(asked).toEqual([{ action: 'rowTrack', query: 'crm' }]);
    expect(said).toEqual(['Adding…', 'Added']);
    expect(note().textContent).toContain('“crm” added to example.com (United States).');
    await press('Open rank tracker');
    expect(asked[1]).toEqual({ action: 'rowTrackOpen', page: 'rank-tracker' });
  });

  it('a click a page script made does nothing', async () => {
    await go('crm', { isTrusted: false, type: 'x' });
    expect([asked, note()]).toEqual([[], null]);
  });

  it('asks once before the first send, and goes on after the yes', async () => {
    let yes = false;
    replies.rowTrack = () => (yes ? { state: 'already', domain: 'example.com', market: '' } : { state: 'needs_consent' });
    replies.rowTrackAccept = () => { yes = true; return { ok: true }; };
    await go();
    expect(note().textContent).toContain(N.DISCLOSURE);
    await press('Add to rank tracker');
    expect(asked.map((m) => m.action)).toEqual(['rowTrack', 'rowTrackAccept', 'rowTrack']);
    expect(note().textContent).toContain('is already in example.com.');
  });

  it('No thanks sends nothing', async () => {
    replies.rowTrack = { state: 'needs_consent' };
    await go(); await press('No thanks');
    expect([asked.length, note()]).toEqual([1, null]);
    expect(said.at(-1)).toBe('');
  });

  it('a yes the browser must ask for goes to Your data', async () => {
    replies.rowTrack = { state: 'needs_consent' }; replies.rowTrackAccept = { ok: false };
    await go(); await press('Add to rank tracker'); await press('Open Your data');
    expect(asked.at(-1)).toEqual({ action: 'rowTrackOpen', page: 'your-data' });
  });

  it('which tracker: one button each, and the words are text, never markup', async () => {
    replies.rowTrack = (m) => (m.trackerId ? { state: 'added', domain: 'example.com', market: 'UK' } : { state: 'choose_tracker', trackers: [{ id: 'a1', domain: 'example.com', market: 'US' }, { id: 'a2', domain: 'example.com', market: 'UK' }] });
    await go('<img src=x>');
    expect(document.querySelector('img')).toBeNull();
    expect([...note().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['example.com (US)', 'example.com (UK)', 'Cancel']);
    await press('example.com (UK)');
    expect(asked[1]).toEqual({ action: 'rowTrack', query: '<img src=x>', trackerId: 'a2' });
  });

  it.each([
    [{ state: 'no_key' }, 'Connect free', 'connect'],
    [{ state: 'no_tracker', site: 'example.com' }, 'Create a rank tracker', 'rank-tracker'],
    [{ state: 'tracker_full', limit: 100 }, 'See plans', 'upgrade'],
    [{ state: 'error', code: 'forbidden' }, 'Reconnect', 'connect'],
    [{ state: 'error', code: 'unauthorized' }, 'Reconnect', 'connect']
  ])('%j offers %s', async (reply, name, page) => {
    replies.rowTrack = reply;
    await go(); await press(name);
    expect(asked.at(-1)).toEqual({ action: 'rowTrackOpen', page });
  });

  it.each([[{ state: 'not_a_keyword' }], [{ state: 'tracker_gone' }], [{ state: 'error', code: 'network' }], [{ state: 'error', code: 'rate_limited' }], [undefined]])('%j has words', async (reply) => {
    replies.rowTrack = reply;
    await go();
    expect(note().textContent).toContain('wasn’t added');
  });

  it('one note at a time, the latest click’s', async () => {
    const waiting = {};
    replies.rowTrack = (m) => new Promise((r) => { waiting[m.query] = r; });
    await go('one'); await go('two');
    waiting.two({ state: 'no_key' }); waiting.one({ state: 'not_a_keyword' });
    await settled();
    expect(document.querySelectorAll('.' + N.NOTE)).toHaveLength(1);
    expect(note().textContent).toContain('Connect free');
  });
});

describe('the fourth icon', () => {
  it('is there only with a handler, and gives the row’s words and the click', () => {
    const base = { open() {}, openPrivate() {}, copy: () => true };
    const titles = (g) => [...g.querySelectorAll('[role="button"]')].map((b) => b.title);
    expect(titles(G.actionGroup(() => 'crm', base, 'me', 'Bing'))).toHaveLength(3);
    const track = vi.fn();
    let words = 'crm';
    const group = G.actionGroup(() => words, { ...base, track }, 'me', 'Bing');
    expect(titles(group)[3]).toBe('Add to rank tracker');
    group.querySelectorAll('[role="button"]')[3].click();
    const [query, event, say] = track.mock.calls[0];
    expect([query, event.type]).toEqual(['crm', 'click']);
    say('Added');
    expect(group.querySelector('[role="status"]').textContent).toBe('Added');
    words = 'another row now'; // recycled while the answer was on its way
    say('Added');
    expect(group.querySelector('[role="status"]').textContent).toBe('');
  });
});
