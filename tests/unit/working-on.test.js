import { describe, it, expect, vi, afterEach } from 'vitest';
import W from '../../extension/src/lib/working-on.js';
import S from '../../extension/src/lib/serp-settings.js';

// Which hosts are directories, as frame.js asks the directory matcher.
const shared = (host) => /(^|\.)(facebook|yelp)\.com$/.test(host);
const list = ['acme.com', 'bolt.io'];
const state = (site, more) => Object.assign({ site, pinned: false, locations: {} }, more);
const biz = [{ id: 'a', website: 'https://acme.com' }, { id: 'b', website: 'https://www.acme.com/tacoma' }, { id: 'c', website: 'https://bolt.io' }];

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

describe('the sites offered', () => {
  it('lists tracker sites, typed sites and business websites once each', () =>
    expect(W.listOf({ trackerSites: ['acme.com'], typedSites: ['Bolt.io'], businesses: [{ website: 'https://www.acme.com/contact' }, { website: 'https://cafe.example/' }, {}] }))
      .toEqual(['acme.com', 'bolt.io', 'cafe.example']));

  it('skips a business website on a shared host, never a typed or tracked site', () => {
    const businesses = [{ website: 'https://www.facebook.com/acme' }, { website: 'm.facebook.com/bolt' }, { website: 'https://cafe.example/' }];
    expect(W.listOf({ businesses }, shared)).toEqual(['cafe.example']);
    expect(W.listOf({ trackerSites: ['yelp.com'], typedSites: ['facebook.com'], businesses }, shared)).toEqual(['yelp.com', 'facebook.com', 'cafe.example']);
  });

  it('lists nothing from missing sources', () => expect(W.listOf({})).toEqual([]));
});

describe('the site in use', () => {
  it('uses the only site', () => expect(W.resolve(null, ['acme.com'])).toEqual({ site: 'acme.com', status: 'only' }));
  it('asks when there are several and none is chosen', () => expect(W.resolve(null, list)).toEqual({ site: null, status: 'choose' }));
  it('keeps a chosen site', () => expect(W.resolve(state('bolt.io'), list)).toEqual({ site: 'bolt.io', status: 'chosen' }));
  it('keeps a chosen site that left the list', () => {
    expect(W.resolve(state('gone.com'), list)).toEqual({ site: 'gone.com', status: 'unlisted' });
    expect(W.resolve(state('gone.com'), [])).toEqual({ site: 'gone.com', status: 'unlisted' });
  });
  it('has nothing with no sites', () => expect(W.resolve(null, [])).toEqual({ site: null, status: 'none' }));
});

describe('offering a switch', () => {
  it('offers a switch on another listed site, and never changes the state', () => {
    const s = state('acme.com');
    expect(W.offer(s, 'www.bolt.io', list)).toBe('bolt.io');
    expect(s).toEqual(state('acme.com'));
  });

  it('offers nothing when pinned, on the same site, or on an unlisted site', () => {
    expect(W.offer(state('acme.com', { pinned: true }), 'bolt.io', list)).toBeNull();
    expect(W.offer(state('acme.com'), 'shop.acme.com', list)).toBeNull();
    expect(W.offer(state('acme.com'), 'yelp.com', list)).toBeNull();
    expect(W.offer(state('acme.com'), '', list)).toBeNull();
  });

  it('takes the closest listed site for a subdomain', () => {
    const nested = ['acme.com', 'shop.acme.com', 'bolt.io'];
    expect(W.offer(state('bolt.io'), 'cart.shop.acme.com', nested)).toBe('shop.acme.com');
    expect(W.offer(state('acme.com'), 'shop.acme.com', nested)).toBe('shop.acme.com');
  });

  it('offers nothing on a chosen site that left the list', () =>
    expect(W.offer(state('shop.acme.com'), 'shop.acme.com', list)).toBeNull());

  it("offers the tab's site while none is chosen, but not the only one", () => {
    expect(W.offer(null, 'bolt.io', list)).toBe('bolt.io');
    expect(W.offer(null, 'acme.com', ['acme.com'])).toBeNull();
  });
});

describe('changing the state', () => {
  const before = () => Object.freeze({ site: 'acme.com', pinned: true, locations: Object.freeze({ 'acme.com': 'b' }) });

  it('chooses a site, keeping the pin and the locations', () => {
    const s = before();
    expect(W.choose(s, 'bolt.io')).toEqual({ site: 'bolt.io', pinned: true, locations: { 'acme.com': 'b' } });
    expect(s).toEqual(before());
    expect(W.choose(null, 'bolt.io')).toEqual(state('bolt.io'));
  });

  it('pins and unpins without touching the site', () => {
    const s = before();
    expect(W.pin(s, false)).toEqual({ site: 'acme.com', pinned: false, locations: { 'acme.com': 'b' } });
    expect(s).toEqual(before());
    expect(W.pin(null, true)).toEqual(state(null, { pinned: true }));
  });

  it('remembers a location without touching the site or the state given', () => {
    const s = before();
    expect(W.setLocation(s, 'bolt.io', 'c')).toEqual({ site: 'acme.com', pinned: true, locations: { 'acme.com': 'b', 'bolt.io': 'c' } });
    expect(s).toEqual(before());
  });

  it('stores a location as text, so what is saved can be loaded', async () => {
    const s = W.setLocation(state('acme.com'), 'acme.com', 7);
    expect(s.locations).toEqual({ 'acme.com': '7' });
    stubStorage();
    await W.save(s);
    expect(await W.load()).toEqual(s);
  });
});

describe("whose page it is, from the sites offered (page-kind's isOwn)", () => {
  const own = (host, sites) => S.isOwnSite(host, W.listOf({ typedSites: sites }));
  it('shop.example.com listed, www.shop.example.com viewed: own', () =>
    expect(own('www.shop.example.com', ['shop.example.com'])).toBe(true));
  it('example.com listed does not make notexample.com own', () => {
    expect(own('notexample.com', ['example.com'])).toBe(false);
    expect(W.offer(null, 'notexample.com', ['example.com', 'bolt.io'])).toBeNull();
  });
});

describe('business locations', () => {
  it('finds the businesses on a site', () => expect(W.businessesFor('acme.com', biz).map((b) => b.id)).toEqual(['a', 'b']));

  it('gives a business with no website to no site', () => {
    expect(W.businessesFor('acme.com', [{ id: 'x' }, { id: 'y', website: '' }])).toEqual([]);
    expect(W.businessesFor('', [{ id: 'x' }])).toEqual([]);
    expect(W.locationFor(null, 'cafe.example', biz)).toEqual({ business: null, status: 'none' });
  });

  it('asks which location when there are several, and remembers the answer', () => {
    let s = state('acme.com');
    expect(W.locationFor(s, 'acme.com', biz)).toEqual({ business: null, status: 'choose' });
    s = W.setLocation(s, 'acme.com', 'b');
    expect(W.locationFor(s, 'acme.com', biz)).toEqual({ business: biz[1], status: 'chosen' });
    expect(W.locationFor(s, 'bolt.io', biz)).toEqual({ business: biz[2], status: 'one' });
  });

  describe('a business with no website', () => {
    const van = { id: 'v', name: 'Van' };
    const cafe = { id: 'f', website: 'https://facebook.com/cafe' };
    const all = [...biz, van, cafe];
    const at = (s, site) => W.locationFor(s, site, all, shared);

    it('is one without an address, or with one on a shared host', () => {
      expect(W.withoutSite(all, shared)).toEqual([van, cafe]);
      expect(W.withoutSite(undefined, shared)).toEqual([]);
      expect(W.businessesFor('facebook.com', all, shared)).toEqual([]);
      expect(W.businessesFor('facebook.com', all)).toEqual([cafe]);
    });

    it('is used only once chosen, for a site or for none', () => {
      expect(at(null, null)).toEqual({ business: null, status: 'none' });
      expect(at(null, 'none.com')).toEqual({ business: null, status: 'none' });
      expect(at(null, 'bolt.io')).toEqual({ business: biz[2], status: 'one' });
      expect(at(W.setLocation(null, 'none.com', 'v'), 'none.com')).toEqual({ business: van, status: 'chosen' });
      expect(at(W.setLocation(null, 'bolt.io', 'v'), 'bolt.io')).toEqual({ business: van, status: 'chosen' });
      expect(at(W.setLocation(null, 'acme.com', 'f'), 'acme.com')).toEqual({ business: cafe, status: 'chosen' });
      expect(at(W.setLocation(null, 'bolt.io', 'c'), 'bolt.io')).toEqual({ business: biz[2], status: 'one' });
    });

    it('for no site is kept under one key that is no site, and can be loaded', async () => {
      const s = W.setLocation(null, null, 'v');
      expect(s).toEqual({ site: null, pinned: false, locations: { [W.NO_SITE]: 'v' } });
      expect(S.siteOf(W.NO_SITE)).toBe('');
      expect(at(s, null)).toEqual({ business: van, status: 'chosen' });
      expect(at(s, 'none.com')).toEqual({ business: null, status: 'none' });
      stubStorage();
      await W.save(s);
      expect(await W.load()).toEqual(s);
    });

    it('a stored business that has a website of its own is not used for another site, or for none', () => {
      expect(at(W.setLocation(null, 'none.com', 'c'), 'none.com')).toEqual({ business: null, status: 'none' });
      expect(at(W.setLocation(null, null, 'c'), null)).toEqual({ business: null, status: 'none' });
    });
  });

  it('takes the business chosen before 1.24.0 for its site, only while none is stored', () => {
    const at = (s, site, before) => W.locationFor(s, site, [...biz, { id: 'v' }], shared, before);
    expect(at(null, 'acme.com', 'b')).toEqual({ business: biz[1], status: 'chosen' });
    expect(at(state('acme.com', { locations: { 'acme.com': 'a' } }), 'acme.com', 'b')).toEqual({ business: biz[0], status: 'chosen' });
    expect(at(null, 'acme.com', 'c')).toEqual({ business: null, status: 'choose' });
    expect(at(null, 'acme.com', 'v')).toEqual({ business: null, status: 'choose' });
    expect(at(null, null, 'v')).toEqual({ business: null, status: 'none' });
    expect(at(null, 'bolt.io', 'b')).toEqual({ business: biz[2], status: 'one' });
  });

  it('forgets a remembered location whose business is gone', () =>
    expect(W.locationFor(state('acme.com', { locations: { 'acme.com': 'zz' } }), 'acme.com', biz))
      .toEqual({ business: null, status: 'choose' }));
});

describe('storage', () => {
  it('saves under sbwWorkingOn and loads it back', async () => {
    const data = stubStorage();
    const s = state('acme.com', { pinned: true, locations: { 'acme.com': 'b' } });
    expect(await W.save(s)).toBe(true);
    expect(data).toEqual({ sbwWorkingOn: s });
    expect(await W.load()).toEqual(s);
  });

  it('loads null when nothing is stored', async () => {
    stubStorage();
    expect(await W.load()).toBeNull();
  });

  it('loads null when the read fails', async () => {
    vi.stubGlobal('chrome', { storage: { local: { get: vi.fn(async () => { throw new Error('io'); }) } } });
    await expect(W.load()).resolves.toBeNull();
  });

  it.each([
    ['a string', 'acme.com'],
    ['a list', []],
    ['no site', { pinned: false, locations: {} }],
    ['a number for the site', { site: 3, pinned: false, locations: {} }],
    ['no pin', { site: null, locations: {} }],
    ['no locations', { site: null, pinned: false }],
    ['a list of locations', { site: null, pinned: false, locations: [] }],
    ['a location that is not an ID', { site: null, pinned: false, locations: { 'acme.com': 7 } }]
  ])('loads null when what is stored has %s', async (_name, stored) => {
    stubStorage({ sbwWorkingOn: stored });
    expect(await W.load()).toBeNull();
  });

  it('save answers false when storage refuses', async () => {
    stubStorage({}, { refuse: true });
    await expect(W.save(state('acme.com'))).resolves.toBe(false);
  });
});
