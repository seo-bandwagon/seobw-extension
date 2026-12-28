// src/lib/panel-view.js: what the one side panel's frame says and decides,
// without a page or a browser.
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as D from '../../extension/src/lib/sbw-data.js';

await import('../../extension/src/lib/sync-state.js');
await import('../../extension/src/lib/consent.js');
await import('../../extension/src/lib/api.js');
await import('../../extension/src/lib/serp-settings.js');
await import('../../extension/src/lib/page-kind.js');
await import('../../extension/src/lib/opportunities.js');
await import('../../extension/src/lib/panel-view.js');
const V = globalThis.SBWPanelView;

const TABS = ['page', 'local', 'work'];
const NONE = { host: '', path: '', kind: 'none' };

function header(over = {}) {
  return V.header({
    resolved: { site: 'acme.com', status: 'chosen' }, offer: null, pinned: false,
    list: ['acme.com', 'bolt.io'], location: null,
    viewing: { host: 'yelp.com', path: '/biz/acme', kind: 'directory' }, ...over
  });
}
function dom(over) {
  const div = document.createElement('div');
  div.innerHTML = header(over);
  return div;
}

describe('scanLine', () => {
  // autoSaveLocal() keeps one analysis of an address a minute.
  const MINUTE = " A scan within a minute of this page's last saved one is shown but not saved.";
  const SAVES = "Scanning saves this page's analysis to your account.";
  const REJECTED = "Scanning sends this page's analysis to your account, but your key was rejected. Reconnect in Options and it will be saved.";
  const KEPT = "Scanning keeps this page's analysis in this browser. It is sent to your account if you later ";
  const NO_KEY = KEPT + 'connect one with sync on.';
  const OFF = KEPT + 'turn sync on.';
  const REFUSED_OFF = KEPT + 'reconnect with sync on.';
  const NOT_KNOWN = "Scanning saves this page's analysis in this browser, and to your account if one is connected with sync on.";

  afterEach(() => vi.unstubAllGlobals());

  // Each state against the shipped code: accountState() names it, and
  // syncCapture() posts the analysis or does not.
  it.each([
    ['no_key', {}, '', NO_KEY, false],
    ['no_key', { sbwKeyStatus: 'valid' }, '', NO_KEY, false],
    ['connected', { sbwKeyStatus: 'valid' }, 'sbw_k', SAVES, true],
    ['unverified', {}, 'sbw_k', SAVES, true],
    ['invalid', { sbwKeyStatus: 'invalid' }, 'sbw_k', REJECTED, true],
    ['collection_off', { sbwKeyStatus: 'valid', dataCollection: false }, 'sbw_k', OFF, false],
    ['collection_off', { dataCollection: false }, 'sbw_k', OFF, false],
    // accountState() puts the rejected key first, though sending is off.
    ['invalid', { sbwKeyStatus: 'invalid', dataCollection: false }, 'sbw_k', REFUSED_OFF, false],
  ])('%s with %j says what the code does', async (state, local, apiKey, line, sends) => {
    const waiting = { status: 'pending', attempts: 0, nextAt: 0 }; // as autoSaveLocal stores it
    const data = { ...local, capture_1: { url: 'https://a.com/', sync: waiting } };
    let key = apiKey;
    const get = async (k) => (k === null ? { ...data } : Object.fromEntries([].concat(k).filter((n) => n in data).map((n) => [n, data[n]])));
    vi.stubGlobal('chrome', {
      storage: { local: { get, set: async (o) => Object.assign(data, o) }, sync: { get: (d, cb) => cb({ ...d, apiKey: key }) } },
      runtime: { getManifest: () => ({ version: '1' }) }
    });
    const post = vi.fn(async () => ({ ok: false, status: 401, headers: new Headers(), json: async () => ({}) }));
    vi.stubGlobal('fetch', post);

    const account = await D.accountState();
    expect(account.state).toBe(state);
    expect(V.scanLine(account)).toBe(line + MINUTE);
    await globalThis.SBW.syncCapture('capture_1');
    expect(post).toHaveBeenCalledTimes(sends ? 1 : 0);
    if (!sends) {
      // Kept, and still waiting: the next drain with a key and sync on sends it.
      expect(data.capture_1.sync).toEqual(waiting);
      key = 'sbw_k';
      data.dataCollection = true;
      await globalThis.SBW.drainPendingCaptures();
      expect(post).toHaveBeenCalledTimes(1);
      return;
    }
    // Refused for its key, it goes back in the queue once a key verifies.
    expect(data.capture_1.sync).toEqual({ status: 'skipped', error: 'unauthorized' });
    await globalThis.SBW.requeueAuthSkipped();
    expect(data.capture_1.sync.status).toBe('pending');
  });

  // The sentence about the minute, against the shipped code: within it the
  // earlier analysis stays, is what is sent if anything is, and past it the
  // new one is stored.
  it.each([
    ['no_key', {}, '', false],
    ['connected', { sbwKeyStatus: 'valid' }, 'sbw_k', true],
    ['invalid', { sbwKeyStatus: 'invalid' }, 'sbw_k', true],
    ['collection_off', { sbwKeyStatus: 'valid', dataCollection: false }, 'sbw_k', false],
  ])('%s: a scan within a minute of the last saved one is not saved', async (state, local, apiKey, sends) => {
    const data = { ...local };
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (k) => (k === null ? { ...data } : Object.fromEntries([].concat(k).filter((n) => n in data).map((n) => [n, data[n]]))),
          set: async (o) => Object.assign(data, o)
        },
        sync: { get: (d, cb) => cb({ ...d, apiKey }) }
      },
      runtime: { getManifest: () => ({ version: '1' }) }
    });
    const post = vi.fn(async () => ({ ok: true, status: 201, headers: new Headers(), json: async () => ({ id: 'c' }) }));
    vi.stubGlobal('fetch', post);
    const start = 1_800_000_000_000;
    const now = vi.spyOn(Date, 'now');
    const scan = async (seconds, url, title) => {
      now.mockReturnValue(start + seconds * 1000);
      await globalThis.SBW.syncCapture(await globalThis.SBW.autoSaveLocal({ url, title }));
    };
    const kept = () => Object.keys(data).filter((k) => k.startsWith('capture_')).map((k) => data[k].title);
    try {
      expect((await D.accountState()).state).toBe(state);
      await scan(0, 'https://a.com/', 'first');
      await scan(59, 'https://a.com/', 'second');
      await scan(59, 'https://a.com/other', 'another page');
      expect(kept()).toEqual(['first', 'another page']);
      // A minute from the last saved one, though not from the last scan.
      await scan(60, 'https://a.com/', 'third');
      expect(kept()).toEqual(['first', 'another page', 'third']);
      expect(post.mock.calls.map(([, o]) => JSON.parse(o.body).title))
        .toEqual(sends ? ['first', 'first', 'another page', 'third'] : []);
    } finally {
      now.mockRestore();
    }
  });

  it('claims neither when the account could not be read', () => {
    expect(V.scanLine({ state: 'unknown' })).toBe(NOT_KNOWN + MINUTE);
    expect(V.scanLine(undefined)).toBe(NOT_KNOWN + MINUTE);
  });
});

describe('viewingText', () => {
  it('is the host and path, without scheme, query or fragment', () => {
    expect(V.viewingText('https://yelp.com/biz/acme?ref=1#reviews', 60)).toBe('yelp.com/biz/acme');
    expect(V.viewingText('http://localhost:8080/a/', 60)).toBe('localhost:8080/a/');
  });
  it('leaves out a name and password in the address', () =>
    expect(V.viewingText('https://user:secret@acme.com/x', 60)).toBe('acme.com/x'));
  it('is the host alone on a home page', () => expect(V.viewingText('https://acme.com/', 60)).toBe('acme.com'));

  it('is shortened in the middle, never past max', () => {
    const url = 'https://acme-plumbing.com/services/tacoma/water-heater-repair';
    const whole = 'acme-plumbing.com/services/tacoma/water-heater-repair';
    expect(V.viewingText(url, whole.length)).toBe(whole);
    for (let max = 0; max < whole.length; max++) {
      const text = V.viewingText(url, max);
      expect(text.length, String(max)).toBe(max);
      expect(text.split('…').length - 1, String(max)).toBe(max ? 1 : 0);
    }
    expect(V.viewingText(url, 21)).toBe('acme-plumb…ter-repair');
  });

  it('is empty for an address that is not a web page', () => {
    for (const u of ['chrome://newtab/', 'about:blank', 'file:///tmp/a.html', '', undefined, 'https://']) expect(V.viewingText(u, 60), String(u)).toBe('');
  });
});

describe('the header', () => {
  it('always shows both lines', () => {
    const h = V.header({ resolved: { site: null, status: 'none' }, offer: null, pinned: false, list: [], location: null, viewing: NONE });
    expect(h).toContain('Working on'); expect(h).toContain('Viewing'); expect(h).toContain('Add your site');
    expect(h).toContain('No site chosen'); expect(h).toContain('Nothing to read here');
    expect(h).not.toContain('data-act="pin"');
  });

  it('offers a switch only when given one', () => {
    expect(header()).not.toContain('Switch to');
    const b = dom({ offer: 'bolt.io' }).querySelector('[data-act="switch"]');
    expect(b.textContent).toBe('Switch to bolt.io');
    expect(b.dataset.site).toBe('bolt.io');
  });

  it('marks a site that left the list, and still offers the others', () => {
    expect(header()).not.toContain('not in your sites');
    const d = dom({ resolved: { site: 'gone.com', status: 'unlisted' }, list: ['acme.com'] });
    expect(d.textContent).toContain('not in your sites');
    expect([...d.querySelectorAll('option')].map((o) => o.value)).toEqual(['gone.com', 'acme.com']);
    expect(d.querySelector('select').value).toBe('gone.com');
  });

  it('has a chooser only with something to choose', () => {
    expect(dom({ list: ['acme.com'] }).querySelector('select')).toBeNull();
    expect(dom({ list: ['acme.com'] }).textContent).toContain('acme.com');
    expect(dom().querySelector('select').value).toBe('acme.com');
    const asks = dom({ resolved: { site: null, status: 'choose' } }).querySelector('select');
    expect(asks.selectedOptions[0].textContent).toBe('Choose a site');
    expect(asks.value).toBe('');
  });

  it('shows whether it is pinned', () => {
    expect(dom({ pinned: true }).querySelector('[data-act="pin"]').getAttribute('aria-pressed')).toBe('true');
    expect(dom().querySelector('[data-act="pin"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('asks for no site while the lists are still on their way', () => {
    const h = header({ resolved: { site: null, status: 'loading' }, list: [] });
    expect(h).toContain('Loading your sites');
    expect(h).not.toContain('Add your site');
    expect(header({ list: [] })).not.toContain('Add your site');
    expect(header({ resolved: { site: 'gone.com', status: 'unlisted' }, list: [] })).toContain('Add your site');
  });

  it('names the kind of page and the chosen location', () => {
    const d = dom({ location: 'Acme Tacoma' });
    expect(d.textContent).toContain('yelp.com/biz/acme');
    expect(d.textContent).toContain('Directory');
    expect(d.textContent).toContain('Acme Tacoma');
  });

  it('escapes a title or host with markup in it', () => {
    const bad = '"><img onerror=alert(1)>';
    for (const over of [
      { resolved: { site: bad, status: 'chosen' }, list: [bad] },
      { resolved: { site: bad, status: 'unlisted' } },
      { list: [bad, 'acme.com'] }, { offer: bad }, { location: bad },
      { viewing: { host: bad, path: bad, kind: 'other' } }, { viewing: { host: 'a.com', path: '/', kind: bad } }
    ]) {
      expect(header(over)).not.toContain('<img');
      expect(dom(over).querySelector('img')).toBeNull();
    }
  });
});

describe('a site while the lists are still loading', () => {
  const gone = { site: 'gone.com', status: 'unlisted' };
  const none = { site: null, status: 'none' };
  it('is not called missing until every list has answered', () => {
    expect(V.settled(gone, { asked: false, complete: false }).status).toBe('chosen');
    expect(V.settled(gone, { asked: true, complete: false }).status).toBe('chosen');
    expect(V.settled(gone, { asked: true, complete: true })).toEqual(gone);
  });
  it('is asked for once they have been asked, failed or not', () => {
    expect(V.settled(none, { asked: false, complete: false }).status).toBe('loading');
    expect(V.settled(none, { asked: true, complete: false })).toEqual(none);
  });
  it('leaves the rest alone', () => {
    const only = { site: 'a.com', status: 'only' };
    expect(V.settled(only, { asked: false, complete: false })).toEqual(only);
  });
});

describe('the tab to show', () => {
  const next = (over) => V.tabFor({ prevKind: 'other', kind: 'other', current: 'work', tabs: TABS, picked: false, samePage: false, ...over });
  it('follows the kind of page', () => {
    expect(next({ kind: 'directory' })).toBe('local');
    expect(next({ kind: 'google' })).toBe('page');
    expect(next({ kind: 'none' })).toBe('work');
  });
  it('stays between two pages of one kind', () => expect(next()).toBe('work'));
  it('stays where the person clicked when only the site list changed', () => {
    expect(next({ kind: 'own', picked: true, samePage: true })).toBe('work');
    expect(next({ kind: 'own', picked: true, samePage: false })).toBe('page');
    expect(next({ kind: 'own', picked: false, samePage: true })).toBe('page');
  });
});

describe('arrow keys on the tab bar', () => {
  it('move and wrap', () => {
    expect(V.tabAfterKey(TABS, 'page', 'ArrowRight')).toBe('local');
    expect(V.tabAfterKey(TABS, 'work', 'ArrowRight')).toBe('page');
    expect(V.tabAfterKey(TABS, 'page', 'ArrowLeft')).toBe('work');
    expect(V.tabAfterKey(TABS, 'local', 'Home')).toBe('page');
    expect(V.tabAfterKey(TABS, 'local', 'End')).toBe('work');
    expect(V.tabAfterKey(TABS, 'local', 'a')).toBeNull();
  });
});

describe('the small words', () => {
  it('says how old an analysis is', () => {
    const now = Date.parse('2026-12-26T12:00:00Z');
    expect(V.scannedLine('2026-12-26T11:59:30Z', now)).toBe('Scanned just now');
    expect(V.scannedLine('2026-12-26T11:59:00Z', now)).toBe('Scanned 1 minute ago');
    expect(V.scannedLine('2026-12-26T11:56:00Z', now)).toBe('Scanned 4 minutes ago');
    expect(V.scannedLine('2026-12-26T09:30:00Z', now)).toBe('Scanned 2 hours ago');
    expect(V.scannedLine(undefined, now)).toBe('');
    expect(V.scannedLine('soon', now)).toBe('');
  });

  it('says where the account stands', () => {
    expect(V.accountMark({ state: 'connected', email: 'dana@x.com' })).toEqual({ text: 'DA', title: 'Connected as dana@x.com. Captures sync.', label: 'Account: connected as dana@x.com. Open settings.' });
    expect(V.accountMark({ state: 'connected', email: null }).text).toBe('Connected');
    expect(V.accountMark({ state: 'collection_off' }).text).toBe('Sync off');
    expect(V.accountMark({ state: 'invalid' }).text).toBe('Reconnect');
    expect(V.accountMark({ state: 'no_key' }).text).toBe('Signed out');
    expect(V.accountMark({ state: 'no_key' }).label).toBe('Account: signed out. Open settings.');
    expect(V.accountMark({ state: 'unknown' }).text).toBe('Unknown');
    expect(V.accountMark(null).text).toBe('Unknown');
  });

  it('names a remembered location, never one still to be chosen', () => {
    expect(V.locationText({ status: 'chosen', business: { name: 'Acme', city: 'Tacoma' } })).toBe('Acme, Tacoma');
    expect(V.locationText({ status: 'choose', business: null })).toBeNull();
    expect(V.locationText({ status: 'one', business: { name: 'Acme' } })).toBeNull();
  });

  it('knows a late answer from the current one', () => {
    const body = document.createElement('div');
    body.dataset.run = '4';
    expect(V.isCurrent(body, 4)).toBe(true);
    expect(V.isCurrent(body, 3)).toBe(false);
  });
});

describe('the directory card', () => {
  const card = (over) => {
    const div = document.createElement('div');
    div.innerHTML = V.directoryCard({ name: 'Yelp', state: 'ready', citation: null, business: { name: 'Acme' }, ...over });
    return div;
  };
  const NONE_SAVED = 'No citation saved for this directory';
  const CHOOSE = 'Choose a location to see its citation';

  it('names the directory and the business, and shows the citation\'s status', () => {
    const d = card({ citation: { status: 'inconsistent' } });
    for (const t of ['Yelp', 'Acme', 'inconsistent']) expect(d.textContent).toContain(t);
    expect(d.textContent).not.toContain(NONE_SAVED);
  });
  it('says when there is none', () => {
    const d = card();
    expect(d.textContent).toContain('Yelp');
    expect(d.textContent).toContain('Acme');
    expect(d.textContent).toContain(NONE_SAVED);
  });
  it('asks for a location first, and shows no status without one', () => {
    const d = card({ state: 'choose', business: null, citation: { status: 'active' } });
    expect(d.textContent).toContain(CHOOSE);
    expect(d.textContent).not.toContain('active');
    expect(d.textContent).not.toContain(NONE_SAVED);
  });
  it('does not say there is none while the citations have not been loaded', () => {
    const d = card({ citation: undefined });
    expect(d.textContent).toContain('Open CITATIONS to see if one is saved for this directory');
    expect(d.textContent).not.toContain(NONE_SAVED);
  });
  it('asks for a site when none is chosen', () =>
    expect(card({ state: 'no-site', business: null }).textContent.replace(/\s+/g, ' ').trim()).toBe('Yelp Choose a site under Working on to see its citation'));
  it.each(['no-business', 'signed-out', 'loading', 'failed'])('is only the name when %s', (state) => {
    const d = card({ state, business: null });
    expect(d.textContent.trim()).toBe('Yelp');
    expect(d.querySelector('.sp-dir-line')).toBeNull();
  });
  it('says how the open CITATIONS is doing, not to open it', () => {
    expect(card({ citation: undefined, load: 'loading' }).textContent).toContain('Loading citations…');
    expect(card({ citation: undefined, load: 'failed' }).textContent).toContain('Citations could not be loaded.');
    for (const load of ['loading', 'failed']) expect(card({ citation: undefined, load }).textContent).not.toContain('Open CITATIONS');
    expect(card({ citation: { status: 'active' }, load: 'loading' }).textContent).toContain('active');
  });
  it('has no control', () => expect(card().querySelector('button, a, input')).toBeNull());
  it('escapes every value', () => {
    const bad = '"><img onerror=alert(1)>';
    expect(card({ name: bad, citation: { status: bad }, business: { name: bad } }).querySelector('img')).toBeNull();
  });
});

describe('the summary of a Google results page', () => {
  const STATUS = {
    rows: 10, headings: 10, query: 'plumber tacoma',
    ownResults: [
      { site: 'acme.com', position: 3, url: 'https://www.acme.com/plumbing?x=1' },
      { site: 'acme.com', position: 7, url: 'https://blog.acme.com/' }
    ],
    ownAbsent: [{ site: 'bolt.io', results: 10 }],
    aiState: 'none', aiCitations: 0, figuresOn: true, study: false, figures: { state: 'ok' }
  };
  const card = (over, sites = ['acme.com', 'bolt.io'], working) => {
    const div = document.createElement('div');
    div.innerHTML = V.searchSummary(over === null ? null : { ...STATUS, ...over }, sites, working);
    return div;
  };
  const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const siteRows = (d) => [...d.querySelectorAll('[data-site]')].map((li) => [li.dataset.site, words(li)]);
  const acts = (d) => [...d.querySelectorAll('button')].map((b) => [b.dataset.act, b.textContent]);

  it('names the search, and says it reads the page being viewed', () => {
    expect(words(card())).toContain('Results page you are viewing');
    expect(words(card())).toContain('Search: plumber tacoma');
    expect(words(card({ query: '' }))).not.toContain('Search:');
  });

  it('gives each listed site its positions and addresses, or how many web results it is not in, in the order given', () => {
    expect(siteRows(card())).toEqual([
      ['acme.com', 'acme.com #3 www.acme.com/plumbing #7 blog.acme.com'],
      ['bolt.io', 'bolt.io not in the 10 web results read']
    ]);
    // The overlay's own count for that site, not a claim about the whole page.
    const one = card({ ownAbsent: [{ site: 'bolt.io', results: 1 }] });
    expect(siteRows(one)[1][1]).toBe('bolt.io not in the 1 web result read');
    expect(words(one)).not.toContain('not on this page');
    expect(siteRows(card({}, ['bolt.io', 'acme.com'])).map(([s]) => s)).toEqual(['bolt.io', 'acme.com']);
  });

  it('says so when Google gave only the site and not the page', () => {
    const d = card({ ownResults: [{ site: 'acme.com', position: 2, url: '' }] });
    expect(siteRows(d)[0][1]).toBe('acme.com #2 page address not shown by Google');
  });

  it('with no listed site, offers the setting', () => {
    const d = card({ ownResults: [], ownAbsent: [] }, []);
    expect(siteRows(d)).toEqual([]);
    expect(words(d)).toContain('None of your sites is listed yet.');
    expect(acts(d)).toContainEqual(['settings', 'Add your site']);
  });

  it('says when the site worked on was not among those checked, and links to Your sites', () => {
    const LINE = 'shop.io, the site you are working on, was not among the sites checked on this page. Add it to Your sites';
    const d = card({}, undefined, 'shop.io');
    expect(words(d)).toContain(LINE);
    expect(acts(d)).toContainEqual(['settings', 'Add it to Your sites']);
    expect(siteRows(d)).toHaveLength(2);
    // With no site listed at all, one line and one button say it.
    const none = card({ ownResults: [], ownAbsent: [] }, [], 'shop.io');
    expect(words(none)).toContain(LINE);
    expect(words(none)).not.toContain('None of your sites is listed yet.');
    // Nothing to say for a checked site, for no site, or where nothing was read.
    for (const quiet of [card({}, undefined, 'acme.com'), card({}, undefined, null),
      card({ rows: 0, headings: 0, ownResults: [], ownAbsent: [] }, [], 'shop.io')]) {
      expect(words(quiet)).not.toContain('not among the sites');
    }
    expect(card({}, undefined, '<img src=x>').querySelector('img')).toBeNull();
    // A listed site covers what is under it, as on the page; not the other way round.
    expect(words(card({}, undefined, 'shop.acme.com'))).not.toContain('not among the sites');
    expect(words(card({}, ['shop.acme.com'], 'acme.com'))).toContain('acme.com, the site you are working on, was not among');
  });

  it('claims no site is missing from a page with no results read', () => {
    const d = card({ rows: 0, headings: 0, ownResults: [], ownAbsent: [] });
    expect(words(d)).toContain('No web results were read on this page.');
    expect(words(d)).not.toContain('not in the');
    expect(acts(d)).toEqual([['read', 'Read again']]);
    expect(words(card({ rows: 0, headings: 4, ownResults: [], ownAbsent: [] }))).toContain("Couldn't read the results on this page.");
  });

  it.each([
    ['none', 0, 'AI Overview: none when this page was read'],
    ['empty', 0, 'AI Overview: there when this page was read, with no text loaded'],
    ['empty', 2, 'AI Overview: there when this page was read, with no text loaded, 2 sources'],
    ['loaded', 0, 'AI Overview: there when this page was read, 0 sources'],
    ['loaded', 1, 'AI Overview: there when this page was read, 1 source'],
    ['loaded', 5, 'AI Overview: there when this page was read, 5 sources']
  ])('the AI Overview line is its state and its number of sources: %s, %i', (aiState, aiCitations, line) => {
    const d = card({ aiState, aiCitations });
    expect(words(d.querySelector('[data-role="ai"]'))).toBe(line);
    // The owner's ruling: nothing about a site being in it, and no score.
    expect(words(d)).not.toMatch(/\bcit(e|ed|es|ation|ations)\b|includ|mention|score/i);
  });

  it('with figures off, offers "Turn on figures"', () => {
    expect(acts(card({ figuresOn: false }))).toContainEqual(['settings', 'Turn on figures']);
    expect(words(card())).not.toContain('Turn on figures');
  });

  it('signed out, offers to connect and not the setting', () => {
    const d = card({ figuresOn: false, figures: { state: 'no_key' } });
    expect(acts(d)).toContainEqual(['connect', 'Connect free to see figures']);
    expect(words(d)).not.toContain('Turn on figures');
  });

  it('in a study tab, says figures are off there and offers nothing to turn on', () => {
    const d = card({ figuresOn: false, study: true, figures: { state: 'study_tab' } });
    expect(words(d)).toContain('Figures are off in a study search.');
    expect(acts(d)).toEqual([['read', 'Read again'], ['table', 'Show table']]);
  });

  it('says it is a reading, and offers another', () => {
    expect(words(card())).toContain('What this page showed when the panel read it.');
    expect(acts(card())).toContainEqual(['read', 'Read again']);
  });

  it('with no answer, offers to read again and says when a reload is what helps', () => {
    expect(words(card(null))).toBe('This page did not answer. If it was open before the extension was installed or updated, reload this page to read it. Read again');
    expect(acts(card(null))).toEqual([['read', 'Read again']]);
  });

  it('while the page loads, says so and offers to read again', () => {
    const d = document.createElement('div');
    d.innerHTML = V.searchReading();
    expect(words(d)).toBe('Reading the page… Read again');
    expect(acts(d)).toEqual([['read', 'Read again']]);
  });

  it('escapes the search, the sites and the addresses', () => {
    const evil = '<img src=x onerror=alert(1)>"';
    const d = card({ query: evil, ownResults: [{ site: evil, position: evil, url: `https://a.com/${evil}` }] }, [evil]);
    expect(d.querySelector('img')).toBeNull();
    expect(words(d)).toContain(evil);
  });
});

describe('SEARCH away from Google', () => {
  const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const view = (over) => {
    const div = document.createElement('div');
    div.innerHTML = V.rankView({ state: 'ok', site: 'acme.com', days: 7, trackers: [], trackerUrl: 'https://sbw.test/tracker', ...over });
    return div;
  };
  const acts = (d) => [...d.querySelectorAll('button')].map((b) => [b.dataset.act, b.textContent]);
  const links = (d) => [...d.querySelectorAll('a')].map((a) => [a.textContent, a.href]);
  const GOOGLE = 'Open a Google results page to see your positions here.';
  const T = { id: 't1', domain: 'acme.com', market: 'United States', status: 'active', keywords: 42, top10: 9, top3: 3 };
  const row = (over) => ({ tracker: T, drops: [], gains: [], moreGains: 0, ...over });
  const DROP = { keyword: 'plumber', from: 6, to: 12, out: false, since: '2026-12-20', href: 'https://sbw.test/drop' };

  describe('rankTrackers', () => {
    const of = (domains, site) => V.rankTrackers(domains.map((domain, id) => ({ id, domain })), site).map((t) => t.domain);
    it("keeps the site's own, by the rules the rest of the panel matches a site with", () => {
      expect(of(['acme.com', 'www.acme.com', 'shop.acme.com', 'https://acme.com/', 'notacme.com', 'bolt.io'], 'acme.com'))
        .toEqual(['acme.com', 'www.acme.com', 'shop.acme.com', 'https://acme.com/']);
      // The parent site's tracker is not the subdomain's.
      expect(of(['acme.com', 'shop.acme.com'], 'shop.acme.com')).toEqual(['shop.acme.com']);
    });
    it('has none without a site, whatever is tracked', () => {
      expect(of(['acme.com'], null)).toEqual([]);
      expect(V.rankTrackers(undefined, 'acme.com')).toEqual([]);
    });
  });

  it.each([
    [{ account: 'no_key', site: null, siteSettled: true }, 'signed_out'],
    [{ account: 'invalid', site: 'acme.com', siteSettled: true }, 'rejected'],
    [{ account: 'collection_off', site: 'acme.com', siteSettled: true }, 'sync_off'],
    [{ account: 'unknown', site: 'acme.com', siteSettled: true }, 'unread'],
    [{ account: null, site: 'acme.com', siteSettled: true }, 'loading'],
    [{ account: 'connected', site: 'acme.com', siteSettled: false }, 'sites'],
    [{ account: 'connected', site: null, siteSettled: false }, 'sites'],
    [{ account: 'connected', site: null, siteSettled: true }, 'no_site'],
    [{ account: 'connected', site: 'acme.com', siteSettled: true }, 'ask'],
    [{ account: 'unverified', site: 'acme.com', siteSettled: true }, 'ask']
  ])('%j is %s', (ctx, state) => expect(V.rankState(ctx)).toBe(state));

  it.each([
    ['signed_out', 'Rank changes come from your SEO Bandwagon account.', [['connect', 'Connect free']]],
    ['rejected', 'Your API key was rejected. Reconnect in settings to see rank changes.', [['connect', 'Reconnect']]],
    ['sync_off', 'Connected, but capture sync is off in settings. Turn it on to see rank changes.', [['connect', 'Open settings']]],
    ['unread', 'Your account could not be read on this device. Close the panel and open it again.', []],
    ['unchecked', 'Your API key has not been checked yet. Open SEARCH again later, or check your account in settings.', [['connect', 'Connect']]],
    ['loading', 'Loading rank changes…', []],
    ['sites', 'Loading your sites… Rank changes are for the site chosen at the top of this panel, under Working on.', []],
    ['no_site', 'Choose a site at the top of this panel, under Working on, to see its rank changes.', []]
  ])('%s says why in one line, and the next step', (state, line, buttons) => {
    const d = view({ state, trackers: [row()] });
    expect(words(d)).toBe(['Rank changes', line, ...buttons.map((b) => b[1]), GOOGLE].join(' '));
    expect(acts(d)).toEqual(buttons);
    expect(links(d)).toEqual([]);
  });

  it('reconnect links to a new key, or to settings when there is no link', () => {
    const LINE = 'Reconnect to see rank changes: your key was made before rank changes existed.';
    const d = view({ state: 'reconnect', reconnectUrl: 'https://sbw.test/keys' });
    expect(words(d)).toContain(LINE);
    expect(links(d)).toEqual([['Reconnect →', 'https://sbw.test/keys']]);
    const none = view({ state: 'reconnect', reconnectUrl: null });
    expect(words(none)).toContain(LINE);
    expect(acts(none)).toEqual([['connect', 'Reconnect']]);
  });

  it('unavailable gives the reason, and Connect', () => {
    const d = view({ state: 'unavailable', problem: "Can't reach SEO Bandwagon — check your connection" });
    expect(words(d)).toContain("Can't reach SEO Bandwagon — check your connection. Open SEARCH again later, or check your account in settings. Connect");
    expect(acts(d)).toEqual([['connect', 'Connect']]);
    expect(words(view({ state: 'unavailable' }))).toContain('Rank changes could not be loaded. Open SEARCH again later');
  });

  it('a site with no tracker says so, with the way to add one', () => {
    const d = view({});
    expect(words(d)).toContain('No rank tracker for this site yet.');
    expect(links(d)).toEqual([['Track keywords →', 'https://sbw.test/tracker']]);
    expect(links(view({ trackerUrl: null }))).toEqual([]);
  });

  it('lists what fell and what rose, each a link', () => {
    const d = view({ trackers: [row({
      drops: [DROP, { ...DROP, keyword: 'boiler', from: 9, to: null, out: true, href: null }],
      gains: [{ keyword: 'drains', from: 14, to: 8, since: '2026-12-20', href: 'https://sbw.test/tracker' }]
    })] });
    expect(words(d)).toContain('Rank changes · last 7 days acme.com 9 of 42 in the top 10 · 3 in the top 3 · United States');
    expect([...d.querySelectorAll('.se-changes')].map(words)).toEqual([
      'plumber 6 → 12 boiler 9 → out Out of the checked results now', 'drains 14 → 8'
    ]);
    expect([...d.querySelectorAll('.se-kind')].map(words)).toEqual(['Biggest drops', 'Gains']);
    expect(links(d)).toEqual([
      ['plumber', 'https://sbw.test/drop'], ['drains', 'https://sbw.test/tracker'], ['Open the rank tracker →', 'https://sbw.test/tracker']
    ]);
    expect([...d.querySelectorAll('a')].every((a) => a.target === '_blank' && a.rel.includes('noopener'))).toBe(true);
    expect(d.querySelector('.se-pos').title).toBe('Position 6 on 2026-12-20, 12 now');
  });

  it('with no drop says so, and never that nothing rose when something did', () => {
    const quiet = words(view({ trackers: [row()] }));
    expect(quiet).toContain('No keyword on acme.com fell in the last 7 days.');
    expect(quiet).not.toContain('Gains');
    // The account's answer lists only its five biggest changes, over every site.
    expect(words(view({ trackers: [row({ moreGains: 4 })] }))).toContain('4 keywords rose and are not listed here.');
    expect(words(view({ trackers: [row({ moreGains: 1, gains: [{ keyword: 'a', from: 3, to: 2 }] })] }))).toContain('1 more keyword rose and is not listed here.');
  });

  it('never reads as every drop, and gives no number the account did not count', () => {
    // The answer has at most five drops a tracker, and its movedDown leaves
    // out the keywords that are no longer in the checked results.
    const drops = [1, 2, 3, 4, 5].map((n) => ({ ...DROP, keyword: `k${n}`, to: null, out: true }));
    const d = view({ trackers: [row({ tracker: { ...T, movedDown: 12 }, drops })] });
    expect(words(d.querySelector('.se-kind'))).toBe('Biggest drops');
    expect(words(d)).not.toMatch(/keywords? fell/);
  });

  it('keeps several trackers of one site apart, and marks a paused one', () => {
    const d = view({ trackers: [row({ drops: [DROP] }), row({ tracker: { ...T, id: 't2', market: 'Canada', status: 'paused' } })] });
    expect(d.querySelectorAll('[data-tracker]')).toHaveLength(2);
    expect(words(d)).toContain('Canada · paused');
  });

  it('claims nothing about being cited, and escapes every value', () => {
    const bad = '"><img src=x onerror=alert(1)>';
    const d = view({ site: bad, problem: bad, trackerUrl: `https://a.test/${bad}`, trackers: [row({
      tracker: { ...T, id: bad, domain: bad, market: bad }, drops: [{ ...DROP, keyword: bad, since: bad, href: bad }], gains: [{ keyword: bad, from: bad, to: bad, href: bad }]
    })] });
    expect(d.querySelector('img')).toBeNull();
    expect(view({ state: 'unavailable', problem: bad }).querySelector('img')).toBeNull();
    expect(words(view({ trackers: [row({ drops: [DROP] })] }))).not.toMatch(/\bcit(e|ed|es|ation|ations)\b/i);
  });
});

describe('the citation for a directory', () => {
  const match = (url) => (/yelp\.com/.test(url) ? { name: 'Yelp', domain: 'yelp.com' } : /bbb\.org/.test(url) ? { name: 'BBB', domain: 'bbb.org' } : null);
  const yelp = { name: 'Yelp', domain: 'yelp.com' };
  it('is matched by its address, whatever its name', () => {
    const list = [{ id: 1, directory_name: 'Yelp', directory_url: 'https://bbb.org/x' }, { id: 2, directory_name: 'yelp listing', directory_url: 'https://m.yelp.com/biz/a' }];
    expect(V.citationOn(list, yelp, match).id).toBe(2);
  });
  it('is matched by name only when its address says nothing', () => {
    expect(V.citationOn([{ id: 3, directory_name: 'yelp', directory_url: null }], yelp, match).id).toBe(3);
    expect(V.citationOn([{ id: 3, directory_name: 'Manta', directory_url: null }], yelp, match)).toBeNull();
  });
  it('is null for none, and undefined for citations not loaded', () => {
    expect(V.citationOn([], yelp, match)).toBeNull();
    expect(V.citationOn(undefined, yelp, match)).toBeUndefined();
  });
});

describe('what LOCAL shows', () => {
  const b = { id: 'b1' };
  const state = (over) => V.localState({
    account: 'connected', listed: { status: 'ready' }, siteSettled: true, site: 'acme.com', location: { status: 'one', business: b }, ...over
  });
  it.each([
    ['ready', {}],
    ['ready', { location: { status: 'several', business: b } }],
    ['choose', { location: { status: 'several', business: null } }],
    ['no-business', { location: { status: 'none', business: null } }],
    ['no-site', { site: null, location: { status: 'none', business: null } }],
    ['ready', { location: { status: 'no-website', business: b } }],
    ['ready', { site: null, location: { status: 'no-website', business: b } }],
    ['loading', { site: null, siteSettled: false, location: { status: 'no-website', business: b } }],
    ['signed-out', { account: 'no_key' }],
    ['signed-out', { account: 'invalid' }],
    ['signed-out', { listed: { status: 'failed', error: { code: 'unauthorized' } } }],
    ['loading', { siteSettled: false }],
    ['loading', { account: null }],
    ['loading', { listed: { status: 'loading' } }],
    ['failed', { listed: { status: 'failed', error: { code: 'network' } } }],
    ['failed', { account: 'unknown', listed: { status: 'failed', error: null } }],
    ['ready', { account: 'collection_off' }],
    ['ready', { account: 'unverified' }]
  ])('%s for %j', (want, over) => expect(state(over)).toBe(want));
});

const O = globalThis.SBWOpportunities;
const parse = (markup) => {
  const div = document.createElement('div');
  div.innerHTML = markup;
  return div;
};
const flat = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const HOSTILE = '"><img src=x onerror=alert(1)>';

describe('saveForm', () => {
  const form = (over = {}) => parse(V.saveForm({
    url: 'https://yelp.com/biz/acme#photos', title: 'Acme on Yelp', site: 'acme.com',
    kinds: ['citation', 'prospect'], note: 'Ask Dana', moved: false, existing: false, ...over
  }));
  const boxes = (el) => [...el.querySelectorAll('input[name="kind"]')];

  it('shows the page, the site, every kind with the given ones ticked, and the note', () => {
    const el = form();
    expect(flat(el)).toContain('https://yelp.com/biz/acme#photos');
    expect(flat(el)).toContain('Acme on Yelp');
    expect(flat(el.querySelector('.so-site'))).toBe('For acme.com');
    expect(boxes(el).map((b) => b.value)).toEqual(O.KINDS.map((k) => k.id));
    expect(boxes(el).map((b) => flat(b.closest('label')))).toEqual(O.KINDS.map((k) => k.label));
    expect(boxes(el).filter((b) => b.checked).map((b) => b.value)).toEqual(['citation', 'prospect']);
    expect(el.querySelector('#soNote').value).toBe('Ask Dana');
    expect(el.querySelector('#soNote').maxLength).toBe(O.NOTE_MAX);
    expect(flat(el.querySelector('#soCount'))).toBe('8 of 500');
  });

  it('says "No site" without one, and only a moved page is said to have moved', () => {
    const MOVED = 'You have moved to another page. This saves the page above.';
    expect(flat(form({ site: null }).querySelector('.so-site'))).toBe('No site');
    expect(flat(form())).not.toContain(MOVED);
    expect(form().querySelector('#soMoved').hidden).toBe(true);
    expect(flat(form({ moved: true }))).toContain(MOVED);
    expect(form({ moved: true }).querySelector('#soMoved').hidden).toBe(false);
  });

  it('cannot be saved without a kind, and says why', () => {
    const save = form({ kinds: [] }).querySelector('#soSave');
    expect(save.disabled).toBe(true);
    const why = (el) => el.querySelector('#soWhy');
    expect(flat(why(form({ kinds: [] })))).toBe('Choose at least one kind.');
    expect(why(form()).getAttribute('aria-live')).toBe('polite');
    expect(save.getAttribute('aria-describedby')).toBe('soWhy');
    expect(flat(why(form()))).toBe('');
    expect(form().querySelector('#soSave').disabled).toBe(false);
  });

  it('offers Delete for a saved entry only', () => {
    expect(form().querySelector('[data-do="delete"]')).toBeNull();
    expect(form({ existing: true }).querySelector('[data-do="delete"]')).not.toBeNull();
  });

  it('escapes everything, and keeps a note as typed', () => {
    const el = form({ url: 'https://a.com/' + HOSTILE, title: HOSTILE, site: HOSTILE, note: `\n</textarea>${HOSTILE}` });
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('#soNote').value).toBe(`\n</textarea>${HOSTILE}`);
  });
});

describe('savedList', () => {
  const entry = (id, over = {}) => ({
    id, url: `https://${id}.example/p`, title: `Page ${id}`, host: `${id}.example`, kinds: ['competitor'],
    note: '', site: 'acme.com', savedAt: Date.UTC(2026, 0, 5, 12), updatedAt: 0, ...over
  });
  const list = (entries, kind = '', more) => parse(V.savedList(entries, kind, more));
  const ids = (el) => [...el.querySelectorAll('.wk-row')].map((r) => r.dataset.id);

  it('says when there is nothing', () => {
    const el = list([]);
    expect(flat(el)).toContain('Nothing saved for this site yet.');
    expect(el.querySelector('[data-kind]')).toBeNull();
  });

  it('has a chip per kind with its count, and marks the active one', () => {
    const el = list([entry('a'), entry('b', { kinds: ['competitor', 'link_target'] })], 'link_target');
    const chips = [...el.querySelectorAll('[data-kind]')];
    expect(chips.map((c) => c.dataset.kind)).toEqual([''].concat(O.KINDS.map((k) => k.id)));
    expect(chips.slice(0, 3).map(flat)).toEqual(['All 2', 'Competitor 2', 'Link-building target 1']);
    expect(chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.kind)).toEqual(['link_target']);
    expect(ids(el)).toEqual(['b']);
    expect(flat(list([entry('a')], 'prospect'))).toContain('Nothing saved of this kind yet.');
  });

  it('lists the newest first, each with its host, kinds, note and date', () => {
    const el = list([entry('old', { savedAt: 1 }), entry('new', { note: 'Ask Dana' }), entry('bare', { title: '', savedAt: 2 })]);
    expect(ids(el)).toEqual(['new', 'bare', 'old']);
    const [first, second] = el.querySelectorAll('.wk-row');
    for (const part of ['Page new', 'new.example', 'Competitor', 'Ask Dana', '2026']) expect(flat(first)).toContain(part);
    expect(flat(second.querySelector('.wk-title'))).toBe('bare.example');
  });

  it('opens web addresses only', () => {
    const el = list([entry('a'), entry('b', { url: 'javascript:alert(1)' })]);
    const link = el.querySelector('[data-id="a"] a');
    expect([link.getAttribute('href'), link.target, link.rel]).toEqual(['https://a.example/p', '_blank', 'noopener noreferrer']);
    expect(el.querySelector('[data-id="b"] a')).toBeNull();
  });

  it('offers "Add as outlet" on link targets, or says why not', () => {
    const entries = [entry('a'), entry('b', { kinds: ['link_target'] })];
    const outlets = (el) => [...el.querySelectorAll('[data-do="outlet"]')];
    expect(outlets(list(entries))).toEqual([]);
    const el = list(entries, '', { outlets: true });
    expect(outlets(el).map((b) => b.closest('.wk-row').dataset.id)).toEqual(['b']);
    const told = list(entries, '', { outletNote: 'Connect first' });
    expect(outlets(told)).toEqual([]);
    expect([...told.querySelectorAll('.wk-outlet-note')].map((n) => [n.closest('.wk-row').dataset.id, flat(n)])).toEqual([['b', 'Connect first']]);
    const state = (more) => outlets(list(entries, '', { outlets: true, ...more }))[0];
    expect(flat(state({ busy: new Set(['b']) }))).toBe('Adding…');
    expect(flat(state({ sent: new Set(['b']) }))).toBe('Added as outlet');
    expect(state({ sent: new Set(['b']) }).getAttribute('aria-disabled')).toBe('true');
  });

  it('names the site on each row of other sites, and offers the move it is given', () => {
    const entries = [entry('a', { site: 'b.com' })];
    expect(list(entries).querySelector('.wk-for')).toBeNull();
    expect(flat(list(entries, '', { sites: true }).querySelector('.wk-for'))).toBe('For b.com');
    expect(list(entries).querySelector('[data-do="move"]')).toBeNull();
    expect(flat(list(entries, '', { moveTo: 'acme.com' }).querySelector('[data-do="move"]'))).toBe('Move to acme.com');
  });

  it('escapes everything', () => {
    const el = list([entry('a', { id: HOSTILE, title: HOSTILE, host: HOSTILE, note: HOSTILE, url: 'https://a.com/' + HOSTILE })]);
    expect(el.querySelector('img')).toBeNull();
    expect(ids(el)).toEqual([HOSTILE]);
  });
});

describe('viewSwitch', () => {
  const groups = (site, none, other) => ({ site: Array(site), none: Array(none), other: Array(other) });
  const views = (...args) => [...parse(V.viewSwitch(...args)).querySelectorAll('[data-view]')].map((b) => [b.dataset.view, flat(b), b.getAttribute('aria-pressed')]);
  it('is there only for entries outside the working site', () => {
    expect(V.viewSwitch(groups(2, 0, 0), 'site', 'acme.com')).toBe('');
    expect(views(groups(2, 1, 0), 'none', 'acme.com')).toEqual([['site', 'acme.com (2)', 'false'], ['none', 'No site (1)', 'true']]);
    expect(views(groups(0, 0, 3), 'site', 'acme.com')).toEqual([['site', 'acme.com (0)', 'true'], ['other', 'Other sites (3)', 'false']]);
    expect(views(groups(1, 0, 3), 'site', null)).toEqual([['site', 'No site (1)', 'true'], ['other', 'Other sites (3)', 'false']]);
  });
});

describe('auditList', () => {
  it('has a row per page: its address, detail, change and score', () => {
    const el = parse(V.auditList([
      { url: 'https://a.com/x', detail: 'Missing H1 · Jan 5', delta: -3, score: 58 },
      { url: 'https://b.com/' + HOSTILE, detail: HOSTILE, delta: null, score: 90 }
    ]));
    const [first, second] = el.querySelectorAll('.wk-audit');
    expect(first.querySelector('a').getAttribute('href')).toBe('https://a.com/x');
    expect(flat(first)).toBe('https://a.com/x Missing H1 · Jan 5 −3 58');
    expect(second.querySelector('.wk-delta')).toBeNull();
    expect(el.querySelector('img')).toBeNull();
    expect(flat(parse(V.auditList([])))).toContain('No audits yet.');
  });
});

describe('hasLinks', () => {
  it('is for an account with any Link Building record', () => {
    const ok = (data) => ({ ok: true, data });
    expect(V.hasLinks(ok({ funnel: { prospects_total: 0, sent: '0' }, spend: { totalUsd: 0 }, placements: [], sends: [] }))).toBe(false);
    expect(V.hasLinks(ok({}))).toBe(false);
    expect(V.hasLinks(ok({ funnel: { prospects_total: '3' } }))).toBe(true);
    expect(V.hasLinks(ok({ funnel: {}, placements: [{}] }))).toBe(true);
  });
  it('a key without the scope has none; another failure is not an answer', () => {
    expect(V.hasLinks({ ok: false, code: 'forbidden' })).toBe(false);
    expect(V.hasLinks({ ok: false, code: 'network' })).toBeNull();
    expect(V.hasLinks(undefined)).toBeNull();
  });
});
