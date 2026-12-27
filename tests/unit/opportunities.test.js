import { describe, it, expect, vi, afterEach } from 'vitest';
import O from '../../extension/src/lib/opportunities.js';

const URL_A = 'https://dir.example/listing';
const input = (more) => Object.assign({ url: URL_A, title: 'A listing', kinds: ['citation'], note: '', site: 'acme.com' }, more);

// A list after adding each input in turn, one millisecond apart.
function listOf(...inputs) {
  return inputs.reduce((list, one, i) => O.upsert(list, one, 1000 + i).list, []);
}

function deepFreeze(value) {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

// chrome.storage.local over a plain object.
function stubStorage(stored = {}, { refuse = false } = {}) {
  const data = Object.assign({}, stored);
  const local = {
    get: vi.fn(async (key) => (key in data ? { [key]: data[key] } : {})),
    set: vi.fn(async (items) => {
      if (refuse) throw new Error('QUOTA_BYTES quota exceeded');
      Object.assign(data, items);
    })
  };
  vi.stubGlobal('chrome', { storage: { local } });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe('the kinds', () => {
  it('lists the seven, labeled and in order, with the limits', () => {
    expect(O.KINDS.map((k) => [k.id, k.label])).toEqual([
      ['competitor', 'Competitor'],
      ['link_target', 'Link-building target'],
      ['parasite', 'Parasite SEO target'],
      ['citation', 'Citation opportunity'],
      ['publishing', 'Publishing opportunity'],
      ['prospect', 'Prospect'],
      ['reference', 'Research reference']
    ]);
    expect(O.MAX).toBe(1000);
    expect(O.NOTE_MAX).toBe(500);
  });

  it('suggests a citation on a directory and nothing elsewhere', () => {
    expect(O.suggest('directory')).toBe('citation');
    expect(O.suggest('other')).toBeNull();
    expect(O.suggest(undefined)).toBeNull();
  });
});

describe('the address an entry is kept under', () => {
  it('drops the fragment and lowercases the host, keeping the path and query', () => {
    expect(O.keyOf('HTTPS://Dir.Example/A/b?Q=1#top')).toBe('https://dir.example/A/b?Q=1');
    expect(O.keyOf('http://dir.example/#')).toBe('http://dir.example/');
  });

  it.each(['chrome://extensions', 'file:///tmp/a.html', 'about:blank', 'dir.example/listing', '', null, undefined, 7, {}])(
    'is null for %s', (url) => expect(O.keyOf(url)).toBeNull());
});

describe('saving a page', () => {
  it('keeps exactly the entry, with several kinds in the order of KINDS', () => {
    const got = O.upsert([], input({ url: 'https://Dir.Example/listing#reviews', kinds: ['reference', 'competitor', 'nonsense', 'reference'], note: 'ask them', extra: 'not kept' }), 5000);
    expect(got.created).toBe(true);
    expect(got.entry).toEqual({
      id: expect.any(String),
      url: 'https://Dir.Example/listing#reviews',
      title: 'A listing',
      host: 'dir.example',
      kinds: ['competitor', 'reference'],
      note: 'ask them',
      site: 'acme.com',
      savedAt: 5000,
      updatedAt: 5000
    });
    expect(got.entry.id).not.toBe('');
    expect(got.list).toEqual([got.entry]);
  });

  it('trims the title to 300 characters and takes a missing title or note as empty', () => {
    expect(O.upsert([], input({ title: '  ' + 'x'.repeat(400) }), 1).entry.title).toBe('x'.repeat(300));
    const bare = O.upsert([], { url: URL_A, kinds: ['prospect'] }, 1).entry;
    expect(bare).toMatchObject({ title: '', note: '', site: null });
  });

  it('answers no_kind when no known kind is left', () => {
    expect(O.upsert([], input({ kinds: ['nonsense'] }), 1)).toEqual({ error: 'no_kind' });
    expect(O.upsert([], input({ kinds: [] }), 1)).toEqual({ error: 'no_kind' });
    expect(O.upsert([], input({ kinds: undefined }), 1)).toEqual({ error: 'no_kind' });
  });

  it('takes a note of 500 characters and refuses 501', () => {
    expect(O.upsert([], input({ note: 'n'.repeat(500) }), 1).entry.note).toHaveLength(500);
    expect(O.upsert([], input({ note: 'n'.repeat(501) }), 1)).toEqual({ error: 'note_too_long' });
  });

  it('answers the first problem: address, then kind, then note, then room', () => {
    const long = 'n'.repeat(501);
    const full = Array.from({ length: O.MAX }, (_, i) => ({ id: String(i), url: `https://p.example/${i}`, site: null }));
    expect(O.upsert(full, input({ url: 'chrome://x', kinds: [], note: long }), 1)).toEqual({ error: 'bad_url' });
    expect(O.upsert(full, input({ kinds: [], note: long }), 1)).toEqual({ error: 'no_kind' });
    expect(O.upsert(full, input({ note: long }), 1)).toEqual({ error: 'note_too_long' });
    expect(O.upsert(full, input(), 1)).toEqual({ error: 'full' });
  });

  it('keeps the address as the tab reported it, trimmed', () =>
    expect(O.upsert([], input({ url: '  https://App.example/#/a  ' }), 1).entry)
      .toMatchObject({ url: 'https://App.example/#/a', host: 'app.example' }));

  it('keeps one entry across fragments, at the address saved last', () => {
    const first = O.upsert([], input({ url: URL_A + '#/a' }), 1);
    const next = O.upsert(first.list, input({ url: URL_A + '#/b' }), 2);
    expect(next.list).toEqual([next.entry]);
    expect(next.entry).toMatchObject({ id: first.entry.id, url: URL_A + '#/b' });
  });

  it('updates the same address with or without a fragment, keeping id and savedAt', () => {
    const first = O.upsert([], input({ url: URL_A + '#one', note: 'old' }), 1000);
    const next = O.upsert(first.list, input({ title: 'Renamed', kinds: ['prospect'], note: 'new' }), 2000);
    expect(next.created).toBe(false);
    expect(next.list).toEqual([next.entry]);
    expect(next.entry).toEqual(Object.assign({}, first.entry, { url: URL_A, title: 'Renamed', kinds: ['prospect'], note: 'new', updatedAt: 2000 }));
    expect(next.entry.savedAt).toBe(1000);
  });

  it('keeps one entry per working site, and one for no site', () => {
    const list = listOf(input(), input({ site: 'bolt.io' }), input({ site: null }));
    expect(list.map((e) => e.site)).toEqual(['acme.com', 'bolt.io', null]);
    expect(new Set(list.map((e) => e.id)).size).toBe(3);
  });

  it('refuses the 1,001st new entry and still updates one at the cap', () => {
    const full = Array.from({ length: 999 }, (_, i) => ({ id: String(i), url: `https://p.example/${i}`, site: null }));
    const last = O.upsert(full, input(), 1);
    expect(last.list).toHaveLength(1000);
    expect(O.upsert(last.list, input({ url: 'https://new.example/' }), 2)).toEqual({ error: 'full' });
    const update = O.upsert(last.list, input({ note: 'again' }), 3);
    expect(update.created).toBe(false);
    expect(update.list).toHaveLength(1000);
  });

  it('never changes what it is given', () => {
    const list = deepFreeze(listOf(input()));
    const given = deepFreeze(input({ kinds: ['reference', 'competitor'] }));
    const updated = O.upsert(list, given, 2000);
    const added = O.upsert(list, input({ site: 'bolt.io' }), 2000);
    expect(updated.list).not.toBe(list);
    expect(added.list).not.toBe(list);
    expect(list).toHaveLength(1);
    expect(list[0].updatedAt).toBe(1000);
  });
});

describe('reading the list', () => {
  const list = () => deepFreeze(listOf(
    input({ kinds: ['citation', 'competitor'] }),
    input({ url: 'https://b.example/', site: null, kinds: ['prospect'] }),
    input({ url: 'https://c.example/', site: 'bolt.io', kinds: ['competitor'] })
  ));

  it('finds an entry by address and site', () => {
    const all = list();
    expect(O.find(all, URL_A + '#x', 'acme.com')).toBe(all[0]);
    expect(O.find(all, 'https://B.example', null)).toBe(all[1]);
    expect(O.find(all, URL_A, null)).toBeNull();
    expect(O.find(all, 'chrome://x', null)).toBeNull();
  });

  it('removes by id, leaving the list given alone', () => {
    const all = list();
    expect(O.remove(all, all[1].id)).toEqual([all[0], all[2]]);
    expect(O.remove(all, 'none')).toEqual(all);
    expect(all).toHaveLength(3);
  });

  it('filters by site, no site being its own', () => {
    const all = list();
    expect(O.forSite(all, null)).toEqual([all[1]]);
    expect(O.forSite(all, 'bolt.io')).toEqual([all[2]]);
  });

  it('filters by kind', () => {
    const all = list();
    expect(O.byKind(all, 'competitor')).toEqual([all[0], all[2]]);
    expect(O.byKind(all, 'parasite')).toEqual([]);
  });
});

describe('rows for a CSV', () => {
  it('gives a header, then plain strings with the labels joined', () => {
    const list = listOf(
      input({ kinds: ['competitor', 'citation'], note: 'say "hi", later' }),
      input({ url: 'https://b.example/', title: '=1+1', site: null, kinds: ['reference'] })
    );
    expect(O.csvRows(list)).toEqual([
      ['Site', 'Address', 'Title', 'Kinds', 'Note', 'Saved'],
      ['acme.com', URL_A, 'A listing', 'Competitor; Citation opportunity', 'say "hi", later', '1970-01-01T00:00:01.000Z'],
      ['', 'https://b.example/', '=1+1', 'Research reference', '', '1970-01-01T00:00:01.001Z']
    ]);
  });

  it('gives only the header for an empty list', () => expect(O.csvRows([])).toHaveLength(1));

  it('leaves blank what an entry is missing', () => {
    const bare = [{ id: 'a', url: URL_A, kinds: ['citation'] }];
    expect(O.csvRows(bare)[1]).toEqual(['', URL_A, '', 'Citation opportunity', '', '']);
  });

  it.each([NaN, Infinity, 9e15, '1000', null])('leaves Saved blank for a time of %s', (savedAt) =>
    expect(O.csvRows([{ id: 'a', url: URL_A, kinds: ['citation'], savedAt }])[1][5]).toBe(''));
});

describe('storage', () => {
  it('saves under sbwOpportunities and loads it back', async () => {
    const data = stubStorage();
    const list = listOf(input());
    expect(await O.save(list)).toBe(true);
    expect(data).toEqual({ sbwOpportunities: list });
    expect(await O.load()).toEqual(list);
  });

  it.each([['nothing', {}], ['a string', { sbwOpportunities: 'x' }], ['an object', { sbwOpportunities: { id: 'a', url: URL_A } }]])(
    'loads an empty list when %s is stored', async (_name, stored) => {
      stubStorage(stored);
      expect(await O.load()).toEqual([]);
    });

  it('drops entries without a string id, a string address and a known kind', async () => {
    const good = { id: 'a', url: URL_A, kinds: ['citation'] };
    const k = good.kinds;
    stubStorage({ sbwOpportunities: [
      null, 'x', [], { url: URL_A, kinds: k }, { id: 'b', kinds: k }, { id: 3, url: URL_A, kinds: k },
      { id: 'c', url: URL_A }, { id: 'd', url: URL_A, kinds: 'citation' }, { id: 'e', url: URL_A, kinds: ['nonsense'] },
      good
    ] });
    expect(await O.load()).toEqual([good]);
  });

  it('keeps only the known kinds of a stored entry', async () => {
    stubStorage({ sbwOpportunities: [{ id: 'a', url: URL_A, kinds: ['reference', 'nonsense', 'competitor'] }] });
    expect((await O.load())[0].kinds).toEqual(['competitor', 'reference']);
  });

  it.each([
    ['rejects', vi.fn(async () => { throw new Error('gone'); })],
    ['throws', vi.fn(() => { throw new Error('gone'); })]
  ])('loads null, not an empty list, when the read %s', async (_name, get) => {
    vi.stubGlobal('chrome', { storage: { local: { get } } });
    await expect(O.load()).resolves.toBeNull();
  });

  it('save answers false when storage refuses', async () => {
    stubStorage({}, { refuse: true });
    await expect(O.save(listOf(input()))).resolves.toBe(false);
  });
});

describe('entries outside the working site', () => {
  const list = listOf(input(), input({ site: 'bolt.io' }), input({ url: 'https://x.example/', site: null }), input({ url: 'https://y.example/', site: undefined }));
  const urls = (entries) => entries.map((e) => e.site);

  it('groups every entry exactly once', () => {
    const { site, none, other } = O.groups(list, 'acme.com');
    expect([urls(site), urls(none), urls(other)]).toEqual([['acme.com'], [null, null], ['bolt.io']]);
  });
  it('with no working site, the entries with none are its own', () => {
    const { site, none, other } = O.groups(list, null);
    expect([urls(site), urls(none), urls(other)]).toEqual([[null, null], [], ['acme.com', 'bolt.io']]);
  });

  it('moves an entry to a site and keeps the rest of it', () => {
    deepFreeze(list);
    const old = list[2];
    const { list: next, entry } = O.move(list, old.id, 'acme.com', 9000);
    expect(entry).toEqual({ ...old, site: 'acme.com', updatedAt: 9000 });
    expect(next).toHaveLength(4);
    expect(O.find(next, old.url, null)).toBeNull();
  });
  it('never over an entry the site has, nor one that is gone', () => {
    const two = listOf(input(), input({ url: URL_A + '#part', site: null }));
    expect(O.move(two, two[1].id, 'acme.com', 1)).toEqual({ error: 'exists' });
    expect(O.move(two, 'nope', 'acme.com', 1)).toEqual({ error: 'gone' });
  });
});
