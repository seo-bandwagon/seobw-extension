// The one side panel started for real in jsdom: sidepanel.html's own scripts
// in their own order, frame.js and tab-page.js as modules, chrome.* stubbed.
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(__dirname, '../../extension/src/sidepanel');
const html = fs.readFileSync(path.join(DIR, 'sidepanel.html'), 'utf8');
const scripts = [...html.matchAll(/<script (type="module" )?src="([^"]+)"/g)].map((m) => ({ module: !!m[1], src: m[2] }));

const event = () => {
  const fns = [];
  return { addListener: (f) => fns.push(f), fire: (...a) => fns.forEach((f) => f(...a)) };
};
const settle = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setTimeout(r, 0)); };
const $ = (sel) => document.querySelector(sel);
const text = (sel) => $(sel).textContent.replace(/\s+/g, ' ').trim();

const KEY = 'sbw_' + 'a'.repeat(48);
const VALID = { sbwKeyStatus: 'valid' };
const BIZ = [{ id: 'b1', name: 'Acme', website: 'https://acme.com', city: 'Tacoma' }];
const PAGE = {
  capturedAt: new Date().toISOString(), meta: { title: { text: 'x', length: 40 } }, content: {}, headings: {}, links: {}, images: {}, technical: {}
};

async function open({ sitesAnswer = null, url = 'https://other.example/a', local = {}, key = '', cached = null, businesses = BIZ, citations = [], sites = [], allUrls = true, links = {}, session = {} } = {}) {
  vi.resetModules();
  const data = { ...local };
  const ev = { message: event(), changed: event(), activated: event(), updated: event(), removed: event(), committed: event() };
  const io = { failGet: false, failSaved: false, failSet: false, sites: sitesAnswer, cached, sent: [], tab: { id: 7, windowId: 1, url, title: 'A page' } };
  const pick = (k) => (k === null ? { ...data } : Object.fromEntries([].concat(k).filter((n) => n in data).map((n) => [n, data[n]])));
  const write = vi.fn(async (items) => {
    if (io.failSet) throw new Error('QUOTA_BYTES');
    const changes = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { oldValue: data[k], newValue: v }]));
    Object.assign(data, items);
    ev.changed.fire(changes, 'local');
  });
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'ourid', getURL: (p) => 'chrome-extension://ourid/' + p, onMessage: ev.message,
      getManifest: () => ({ version: '9.9.9' }),
      openOptionsPage: vi.fn(),
      sendMessage: vi.fn(async (m) => {
        io.sent.push(m.action);
        if (m.action === 'getCachedAnalysis') return io.cached ? { hit: true, data: io.cached } : { hit: false };
        if (m.action === 'accountSites') return io.sites ? io.sites : { ok: true, sites };
        return undefined;
      })
    },
    storage: {
      local: {
        get: vi.fn(async (k) => { if (io.failGet && k === 'sbwWorkingOn') throw new Error('io'); if (io.failSaved && k === 'sbwOpportunities') throw new Error('io'); return pick(k); }),
        set: write, remove: vi.fn(async (k) => { [].concat(k).forEach((n) => delete data[n]); })
      },
      session: {
        get: vi.fn(async (k) => (k in session ? { [k]: session[k] } : {})),
        set: vi.fn(async (o) => { Object.assign(session, o); }), remove: vi.fn(async (k) => { [].concat(k).forEach((n) => delete session[n]); })
      },
      sync: { get: (d, cb) => cb({ ...d, apiKey: io.key }) },
      onChanged: ev.changed
    },
    tabs: { query: vi.fn(async () => [io.tab]), sendMessage: vi.fn(async () => PAGE), onActivated: ev.activated, onUpdated: ev.updated, onRemoved: ev.removed },
    webNavigation: { onCommitted: ev.committed },
    scripting: { executeScript: vi.fn(async () => {}) },
    permissions: { contains: vi.fn(async () => allUrls), request: vi.fn(async () => true) }
  });
  io.key = key;
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('no network in this test'); }));

  // The page's markup without its script elements, taken out by the parser
  // and not by a pattern: the scripts are run below, by hand.
  const page = new DOMParser().parseFromString(html, 'text/html');
  page.querySelectorAll('script').forEach((el) => el.remove());
  document.body.innerHTML = page.body.innerHTML;
  for (const s of scripts.filter((x) => !x.module)) {
    const src = fs.readFileSync(path.resolve(DIR, s.src), 'utf8');
    // A classic script's functions are globals; the page's own `let`s are not
    // shared between two starts here.
    new Function(src + (s.src.endsWith('directory-matcher.js') ? ';globalThis.matchDirectory = matchDirectory;' : ''))();
  }
  const ask = vi.spyOn(globalThis.SBW.ct, 'businesses').mockImplementation(async () => businesses);
  vi.spyOn(globalThis.SBW.ct, 'stats').mockImplementation(async () => ({ total_citations: 1, avg_nap_score: 0.9 }));
  const ct = {
    citations: vi.spyOn(globalThis.SBW.ct, 'citations').mockImplementation(async () => citations),
    campaigns: vi.spyOn(globalThis.SBW.ct, 'campaigns').mockImplementation(async () => []),
    trigger: vi.spyOn(globalThis.SBW.ct, 'triggerCampaign').mockImplementation(async () => ({ status: 'completed' })),
    create: vi.spyOn(globalThis.SBW.ct, 'createCitation'), update: vi.spyOn(globalThis.SBW.ct, 'updateCitation')
  };
  const lb = {
    results: vi.spyOn(globalThis.SBW.lb, 'results').mockImplementation(async () => ({ ok: true, status: 200, code: 'ok', data: links })),
    prospects: vi.spyOn(globalThis.SBW.lb, 'prospects').mockImplementation(async () => ({ ok: true, data: { prospects: [{ id: 'o1', domain: 'news.example' }] } })),
    pitches: vi.spyOn(globalThis.SBW.lb, 'pitches').mockImplementation(async () => ({ ok: true, data: { pitches: [] } })),
    addOutlet: vi.spyOn(globalThis.SBW.lb, 'addOutlet').mockImplementation(async () => ({ ok: true, status: 201, code: 'ok', data: { created: true, status: 'candidate' } }))
  };
  vi.spyOn(globalThis.SBW, 'verifyKey').mockImplementation(async () => ({ ok: true, code: 'ok', data: { email: 'k@example.com' } }));
  const frame = await import('../../extension/src/sidepanel/frame.js');
  await settle();
  const go = async (to, id = io.tab.id) => {
    io.tab = { ...io.tab, id, url: to };
    if (id !== 7) ev.activated.fire({ tabId: id, windowId: 1 });
    else ev.updated.fire(id, { url: to }, io.tab);
    await settle();
  };
  return { io, data, ev, frame, ask, ct, lb, session, go, sets: (key) => write.mock.calls.filter(([i]) => key in i).map(([i]) => i[key]), writes: () => write.mock.calls.filter(([i]) => 'sbwWorkingOn' in i).map(([i]) => i.sbwWorkingOn) };
}

const click = async (sel) => { $(sel).click(); await settle(); };
const tab = () => $('#spTabs [aria-selected="true"]').dataset.tab;
const choose = async (site) => {
  const s = $('#spContext select');
  s.value = site;
  s.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
};
/** The tab's page loads again: Chrome says "loading", then commits it. */
const reload = async (p) => {
  p.ev.updated.fire(7, { status: 'loading' }, p.io.tab);
  p.ev.committed.fire({ tabId: 7, frameId: 0, url: p.io.tab.url });
  await settle();
};
const typed = (...ownSites) => ({ serpSettings: { ownSites } });

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the page', () => {
  it('loads files that exist, the libraries before what reads them', () => {
    scripts.forEach((s) => expect(fs.existsSync(path.resolve(DIR, s.src)), s.src).toBe(true));
    const at = (n) => scripts.findIndex((s) => s.src.endsWith('/' + n) || s.src === n);
    expect(at('serp-settings.js')).toBeLessThan(at('working-on.js'));
    expect(at('page-kind.js')).toBeLessThan(at('panel-view.js'));
    expect(at('content-analysis.js')).toBeLessThan(at('sub-scores.js'));
    expect(at('sidepanel.js')).toBe(scripts.length - 2);
    expect(scripts.at(-1)).toEqual({ module: true, src: 'frame.js' });
  });

  it('is mirrored by the preview', () => {
    const body = (h) => h.match(/<body[^>]*>([\s\S]*?)<script/)[1];
    const preview = fs.readFileSync(path.resolve(DIR, '../../../preview/sidepanel.html'), 'utf8');
    expect(body(preview)).toBe(body(html));
  });
});

const KEPT = "Scanning keeps this page's analysis in this browser. It is sent to your account if you later connect one with sync on. A scan within a minute of this page's last saved one is shown but not saved.";

describe('signed out', () => {
  it('has the header and PAGE, reads nothing from the page and stores nothing', async () => {
    const p = await open();
    expect(text('#spContext')).toContain('Working on No site chosen Add your site');
    expect(text('#spContext')).toContain('Viewing other.example/a Other site');
    expect(tab()).toBe('page');
    expect(text('.pg-scan')).toContain(KEPT);
    expect(text('#spUser')).toBe('Signed out');
    await p.go('https://third.example/');
    await p.go('https://yelp.com/biz/acme', 8);
    expect(chrome.scripting.executeScript).not.toHaveBeenCalled();
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
    expect(chrome.storage.local.set).not.toHaveBeenCalled();
    expect(p.io.sent).not.toContain('accountSites');
    expect(p.ask).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends no analysis that is waiting', async () => {
    const waiting = { ...PAGE, url: 'https://other.example/a', sync: { status: 'pending', attempts: 0, nextAt: 0 } };
    const p = await open({ local: { capture_1: waiting } });
    expect(fetch).not.toHaveBeenCalled();
    expect(p.data.capture_1).toEqual(waiting);
    expect($('.pg-sync').hidden).toBe(true);
    // The same start sends it once there is a key.
    const q = await open({ key: KEY, local: { ...VALID, capture_1: waiting } });
    expect(fetch.mock.calls.map(([u]) => String(u)).filter((u) => u.endsWith('/v1/captures'))).toHaveLength(1);
    expect(q.data.capture_1.sync.attempts).toBe(1);
  });

  it('LOCAL asks for the account; WORK works without one', async () => {
    const p = await open();
    await click('#spTab-local');
    expect(text('#spPanel')).toContain('NOT CONNECTED');
    await click('#spTab-work');
    expect(text('#wkBody')).toContain('Nothing saved for this site yet.');
    expect([...document.querySelectorAll('#wkTabs [role="tab"]')].map((b) => b.textContent)).toEqual(['SAVED', 'AUDITS']);
    expect(p.lb.results).not.toHaveBeenCalled();
    expect(chrome.storage.session.get).not.toHaveBeenCalled();
  });

  it('LOCAL picks up a connection made meanwhile', async () => {
    const p = await open({ url: 'https://yelp.com/biz/acme' });
    expect(text('#spBody')).toContain('NOT CONNECTED');
    p.io.key = KEY;
    Object.assign(p.data, VALID);
    p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
    await settle();
    expect(text('#spContext .sp-ctx-site')).toBe('acme.com');
    await click('#spSec-businesses');
    expect(text('#spBody')).toContain('Acme');
  });
});

describe('following the tab', () => {
  it('moves to the tab for a new kind of page, and leaves a clicked tab alone otherwise', async () => {
    const p = await open();
    await click('#spTab-work');
    await p.go('https://third.example/');
    expect(tab()).toBe('work');
    await p.go('https://www.yelp.com/biz/acme');
    expect(tab()).toBe('local');
    await p.go('https://www.google.com/search?q=plumber');
    expect(tab()).toBe('search');
    await click('#spTab-page');
    expect(text('#spPanel')).toContain('Google results pages are not analyzed');
    await p.go('chrome://newtab/');
    expect(text('#spPanel')).toContain('There is no page to check here');
  });

  it("ignores other tabs' and other windows' changes", async () => {
    const p = await open();
    p.ev.updated.fire(99, { url: 'https://bg.example/' }, { id: 99, windowId: 1, url: 'https://bg.example/' });
    p.io.tab = { id: 50, windowId: 2, url: 'https://window.example/' };
    p.ev.activated.fire({ tabId: 50, windowId: 2 });
    await settle();
    expect(text('#spContext')).toContain('other.example/a');
  });

  it('moves with the arrow keys', async () => {
    await open();
    $('#spTab-page').focus();
    $('#spTab-page').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(tab()).toBe('search');
    expect(document.activeElement.id).toBe('spTab-search');
    expect($('#spPanel').getAttribute('aria-labelledby')).toBe('spTab-search');
  });
});

describe('PAGE', () => {
  it('shows a saved analysis, with its age', async () => {
    await open({ cached: PAGE });
    expect(text('.pg-eyebrow')).toMatch(/^On-page checks · \d+ of \d+ passed$/);
    expect(text('#spPanel')).toContain('Scanned just now');
    expect($('.pg-scan')).toBeNull();
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it('scans from the button', async () => {
    await open();
    await click('.pg-scan button');
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(7, { action: 'analyze' });
    expect($('.pg-list')).not.toBeNull();
  });

  it('Scan again is beside the age of a result, and reads the page anew on a click', async () => {
    const p = await open({ cached: PAGE });
    expect([...$('.pg-again').children].map((n) => n.textContent)).toEqual(['Scan again', KEPT]);
    expect($('.pg-again').previousElementSibling.textContent).toContain('Scanned just now');
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
    await click('.pg-again button');
    // The worker still has the last answer, which is not taken for a new one.
    expect(p.io.cached).not.toBeNull();
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(1);
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(7, { action: 'analyze' });
    expect($('.pg-list')).not.toBeNull();
    await click('.pg-again button');
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('Scan again asks for access as Scan does', async () => {
    await open({ cached: PAGE, allUrls: false });
    chrome.tabs.sendMessage.mockRejectedValueOnce(new Error('no receiver'));
    await click('.pg-again button');
    expect(text('section .pg-primary')).toBe('Allow access to analyze other tabs');
    await click('section .pg-primary');
    expect($('.pg-list')).not.toBeNull();
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('a slow scan of one page never paints over another, or another tab', async () => {
    const p = await open();
    let answer;
    chrome.tabs.sendMessage.mockImplementation(() => new Promise((r) => { answer = () => r(PAGE); }));
    await click('.pg-scan button');
    expect(text('#spPanel')).toContain('Reading the page…');
    // A repaint of the same page keeps waiting for it.
    p.ev.updated.fire(7, { status: 'complete' }, p.io.tab);
    await settle();
    expect(text('#spPanel')).toContain('Reading the page…');
    await click('#spTab-work');
    answer();
    await settle();
    expect(text('#wkBody')).toContain('Nothing saved');

    await p.go('https://third.example/');
    await click('#spTab-page');
    await click('.pg-scan button');
    await p.go('https://fourth.example/');
    answer();
    await settle();
    expect($('.pg-list')).toBeNull();
    expect($('.pg-scan')).not.toBeNull();
  });

  it('refused, it offers the access it needs and scans once given', async () => {
    await open({ allUrls: false });
    chrome.tabs.sendMessage.mockRejectedValueOnce(new Error('no receiver'));
    await click('.pg-scan button');
    expect(text('#spPanel')).toContain('Nothing is read until you click Scan.');
    const allow = $('section .pg-primary');
    expect(allow.textContent).toBe('Allow access to analyze other tabs');
    expect(chrome.permissions.request).not.toHaveBeenCalled();
    allow.click();
    expect(chrome.permissions.request).toHaveBeenCalledTimes(1); // in the click itself
    await settle();
    expect($('.pg-list')).not.toBeNull();
  });
});

describe('SEARCH', () => {
  const G = 'https://www.google.com/search?q=plumber';
  const STATUS = {
    rows: 3, headings: 3, query: 'plumber', aiState: 'loaded', aiCitations: 4, figuresOn: true, study: false,
    ownResults: [{ site: 'b.com', position: 1, url: 'https://b.com/x' }, { site: 'c.com', position: 2, url: 'https://c.com/y' }],
    ownAbsent: [{ site: 'a.com', results: 3 }], figures: { state: 'ok' }
  };
  const YES = { sbwConsent: { serpFigures: { acceptedAt: 1, version: 2 } } };
  const asked = () => chrome.tabs.sendMessage.mock.calls.filter(([, m]) => m.action === 'serpStatus');
  const answers = (status, table) => chrome.tabs.sendMessage.mockImplementation(async (id, m) => {
    if (m.action === 'serpStatus') { if (status instanceof Error) throw status; return status; }
    return m.action === 'serpShowTable' ? table : PAGE;
  });
  const GONE = new Error('Could not establish connection. Receiving end does not exist.');
  const RELOAD = 'reload this page to read it.';
  const sites = () => [...document.querySelectorAll('#spPanel [data-site]')].map((n) => n.dataset.site);
  /** Moves the front tab to a Google page, still loading. */
  const load = async (p, url) => {
    p.io.tab = { ...p.io.tab, url, status: 'loading' };
    p.ev.updated.fire(7, { status: 'loading', url }, p.io.tab);
    await settle();
  };
  const loaded = async (p) => {
    p.io.tab = { ...p.io.tab, status: 'complete' };
    p.ev.updated.fire(7, { status: 'complete' }, p.io.tab);
    await settle();
  };

  it('names the site worked on when the page did not check it', async () => {
    const p = await open({ local: { ...typed('a.com', 'b.com', 'c.com'), ...YES, sbwWorkingOn: { site: 'shop.io', pinned: false, locations: {} } } });
    chrome.tabs.create = vi.fn();
    answers(STATUS);
    await p.go(G);
    expect(sites()).toEqual(['b.com', 'c.com', 'a.com']);
    expect(text('#spPanel')).toContain('shop.io, the site you are working on, was not among the sites checked on this page.');
    await click('#spPanel [data-act="settings"]');
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'chrome-extension://ourid/src/options/options.html#google-results' });
  });

  it('asks the page in front, once an address, and puts the working site first', async () => {
    const p = await open({ local: { ...typed('a.com', 'b.com', 'c.com'), ...YES, sbwWorkingOn: { site: 'c.com', pinned: false, locations: {} } } });
    answers(STATUS);
    await p.go(G);
    expect(tab()).toBe('search');
    expect(asked()).toEqual([[7, { action: 'serpStatus' }]]);
    expect(sites()).toEqual(['c.com', 'b.com', 'a.com']);
    expect(text('#spPanel')).toContain('AI Overview: there when this page was read, 4 sources');
    await p.go(G + '&start=10');
    expect(asked()).toHaveLength(2);
    // A pin, a saved page or a title is no reason to ask again.
    await click('[data-act="pin"]');
    p.ev.changed.fire({ sbwOpportunities: { newValue: [] } }, 'local');
    p.ev.updated.fire(7, { title: 'New' }, p.io.tab);
    await settle();
    expect(asked()).toHaveLength(2);
  });

  it('asks nothing while another tab of the panel shows, or for a page nobody is looking at', async () => {
    const p = await open({ url: G });
    await click('#spTab-page');
    chrome.tabs.sendMessage.mockClear();
    await p.go(G + '&start=10');
    p.ev.updated.fire(99, { url: G, status: 'complete' }, { id: 99, windowId: 1, url: G });
    await settle();
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it('stores nothing about the page', async () => {
    const p = await open({ local: YES });
    answers(STATUS);
    await p.go(G);
    await click('#spPanel [data-act="table"]');
    expect(chrome.storage.local.set).not.toHaveBeenCalled();
    expect(chrome.storage.session.set).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reads while the tab loads, and asks again when it has loaded', async () => {
    const p = await open({ local: YES });
    answers(GONE);
    await load(p, G);
    expect(text('#spPanel')).toBe('Reading the page… Read again');
    answers(STATUS);
    await loaded(p);
    expect(sites()).toEqual(['b.com', 'c.com', 'a.com']);
    expect(asked()).toHaveLength(2);
  });

  it('asks for a reload only once the tab has loaded and nothing answered', async () => {
    const p = await open();
    answers(GONE);
    await load(p, G);
    expect(text('#spPanel')).not.toContain(RELOAD);
    await loaded(p);
    expect(text('#spPanel')).toContain(RELOAD);
    // The same address loads again.
    p.ev.committed.fire({ tabId: 7, frameId: 0, url: G });
    await settle();
    expect(text('#spPanel')).toBe('Reading the page… Read again');
    answers(STATUS);
    await loaded(p);
    expect(sites()).toHaveLength(3);
  });

  it('a late answer never paints over another page, or another tab of the panel', async () => {
    const p = await open({ local: YES });
    const late = [];
    chrome.tabs.sendMessage.mockImplementation(() => new Promise((r) => late.push(r)));
    await p.go(G);
    expect(text('#spPanel')).toBe('Reading the page…');
    await p.go(G + 'er');
    late[1]({ ...STATUS, query: 'second' });
    await settle();
    late[0]({ ...STATUS, query: 'first' });
    await settle();
    expect(text('#spPanel')).toContain('Search: second');
    await p.go(G + '2');
    await click('#spTab-work');
    late[2](STATUS);
    await settle();
    expect(text('#wkBody')).toContain('Nothing saved');
  });

  const READ = '#spPanel [data-act="read"]';

  it('Read again asks once a click, and paints what the page says now', async () => {
    const p = await open({ local: YES });
    answers({ ...STATUS, aiState: 'none', aiCitations: 0 });
    await p.go(G);
    expect(text('#spPanel')).toContain('AI Overview: none when this page was read');
    expect(asked()).toHaveLength(1);
    answers(STATUS);
    $(READ).focus();
    await click(READ);
    expect(asked()).toHaveLength(2);
    expect(asked()[1]).toEqual([7, { action: 'serpStatus' }]);
    expect(text('#spPanel')).toContain('AI Overview: there when this page was read, 4 sources');
    expect(text('#spPanel [role="status"]')).toBe('The page was read again.');
    expect(document.activeElement).toBe($(READ));
    await click(READ);
    expect(asked()).toHaveLength(3);
  });

  it('Read again while an answer is awaited asks nothing more', async () => {
    const p = await open({ local: YES });
    answers(STATUS);
    await p.go(G);
    let answer;
    chrome.tabs.sendMessage.mockImplementation(() => new Promise((r) => { answer = r; }));
    await click(READ);
    await click(READ);
    expect(asked()).toHaveLength(2);
    answer(STATUS);
    await settle();
    expect(sites()).toHaveLength(3);
  });

  it('Read again works where the page had not answered, and says when it still does not', async () => {
    const p = await open({ local: YES });
    answers(GONE);
    await p.go(G);
    expect(text('#spPanel')).toContain(RELOAD);
    await click(READ);
    expect(text('#spPanel')).toContain('Still no answer.');
    answers(STATUS);
    await click(READ);
    expect(sites()).toHaveLength(3);
    expect(asked()).toHaveLength(3);
  });

  it('a late answer to Read again never paints over another tab', async () => {
    const p = await open({ local: YES });
    answers(STATUS);
    await p.go(G);
    let answer;
    chrome.tabs.sendMessage.mockImplementation(() => new Promise((r) => { answer = r; }));
    await click(READ);
    const late = answer;
    answers({ ...STATUS, query: 'second' });
    await p.go(G + '&start=10', 8);
    late({ ...STATUS, query: 'first' });
    await settle();
    expect(text('#spPanel')).toContain('Search: second');
    expect(text('#spPanel')).not.toContain('first');
  });

  it('Show table says what happened, either way', async () => {
    const p = await open({ local: YES });
    answers(STATUS, { ok: true });
    await p.go(G);
    await click('#spPanel [data-act="table"]');
    expect(chrome.tabs.sendMessage).toHaveBeenLastCalledWith(7, { action: 'serpShowTable' });
    expect(text('#spPanel [role="status"]')).toBe('The table is open in the SEO Bandwagon panel on the page.');
    answers(STATUS, { ok: false });
    await click('#spPanel [data-act="table"]');
    expect(text('#spPanel [role="status"]')).toBe('There is no table to open on this page.');
    answers(STATUS, undefined);
    await click('#spPanel [data-act="table"]');
    expect(text('#spPanel [role="status"]')).toBe('Reload this page, then try again.');
  });

  it('figures not said yes to: Turn on figures opens their settings', async () => {
    const p = await open({ key: KEY, local: VALID });
    chrome.tabs.create = vi.fn();
    // The page has not heard yet: the worker's answer is on its way to it.
    answers({ ...STATUS, figures: { state: 'loading' } });
    await p.go(G);
    const b = $('#spPanel [data-act="settings"]');
    expect(b.textContent).toBe('Turn on figures');
    b.click();
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'chrome-extension://ourid/src/options/options.html#google-results' });
  });

  it('follows the figures setting and its yes, asking the page in front once a change', async () => {
    const p = await open({ key: KEY, local: { ...VALID, ...typed('a.com') } });
    answers(STATUS);
    await p.go(G);
    expect(text('#spPanel')).toContain('Turn on figures');
    const before = asked().length;
    const put = async (key, newValue) => {
      const oldValue = p.data[key];
      p.data[key] = newValue;
      p.ev.changed.fire({ [key]: { oldValue, newValue } }, 'local');
      await settle();
    };
    await put('sbwConsent', YES.sbwConsent);
    expect(asked()).toHaveLength(before + 1);
    expect(asked().at(-1)[0]).toBe(7);
    expect(text('#spPanel')).not.toContain('Turn on figures');
    answers({ ...STATUS, figuresOn: false });
    await put('serpSettings', { ownSites: ['a.com'], figuresOn: false });
    expect(asked()).toHaveLength(before + 2);
    expect(text('#spPanel')).toContain('Turn on figures');
    // Another setting or another yes says nothing about figures.
    await put('serpSettings', { ownSites: ['a.com'], figuresOn: false, collapsed: true });
    await put('sbwConsent', { ...YES.sbwConsent, keywordData: { acceptedAt: 2, version: 1 } });
    expect(asked()).toHaveLength(before + 2);
    expect(p.sets('sbwConsent')).toEqual([]);
    expect(p.sets('serpSettings')).toEqual([]);
  });

  it('the figures setting repaints no other tab of the panel, and no rank changes', async () => {
    const p = await open({ local: typed('a.com') });
    const root = () => $('#spPanel').firstElementChild;
    const accept = async (acceptedAt) => {
      p.ev.changed.fire({ sbwConsent: { oldValue: {}, newValue: { serpFigures: { acceptedAt, version: 2 } } } }, 'local');
      await settle();
    };
    const run = () => $('#spPanel').dataset.run;
    for (const name of ['page', 'local', 'work', 'search']) {
      await click(`#spTab-${name}`);
      const [was, painted] = [root(), run()];
      await accept(1);
      expect([root(), run()], name).toEqual([was, painted]);
    }
    expect(asked()).toEqual([]);
  });

  it('Read again works while the page still loads', async () => {
    const p = await open({ local: YES });
    answers(GONE);
    await load(p, G);
    expect(asked()).toHaveLength(1);
    $(READ).focus();
    await click(READ);
    expect(asked()).toHaveLength(2);
    expect(text('#spPanel')).toBe('Reading the page… Read again Still no answer.');
    expect(document.activeElement).toBe($(READ));
    answers(STATUS);
    await click(READ);
    expect(sites()).toHaveLength(3);
    // Loaded, the page is asked as before.
    await loaded(p);
    expect(asked()).toHaveLength(4);
  });

  it('signed out: the positions, and Connect', async () => {
    const p = await open();
    answers({ ...STATUS, figures: { state: 'loading' } });
    await p.go(G);
    expect(sites()).toHaveLength(3);
    expect(text('#spPanel')).not.toContain('Turn on figures');
    await click('#spPanel [data-act="connect"]');
    expect(chrome.runtime.openOptionsPage).toHaveBeenCalledTimes(1);
  });

  it('a site added to the list is asked about', async () => {
    const p = await open({ local: { ...typed('a.com'), ...YES } });
    answers(STATUS);
    await p.go(G);
    p.data.serpSettings = { ownSites: ['a.com', 'd.com'] };
    p.ev.changed.fire({ serpSettings: { newValue: p.data.serpSettings } }, 'local');
    await settle();
    expect(asked()).toHaveLength(2);
  });
});

describe('SEARCH away from Google', () => {
  const tracker = (id, domain, over) => ({ id, domain, market: 'United States', status: 'active', keywords: 10, top10: 4, top3: 1, movedUp: 0, movedDown: 0, ...over });
  const drop = (trackerId, keyword, over) => ({ trackerId, keyword, from: 6, to: 12, since: '2026-12-20', swapped: false, analyzePath: `/dashboard/rank-tracker/drop?tracker=${trackerId}&keyword=${keyword}`, ...over });
  const rise = (trackerId, keyword) => ({ trackerId, keyword, from: 14, to: 8, change: 6, since: '2026-12-20' });
  const DATA = {
    windowDays: 7, tasks: [],
    rankTracking: {
      trackers: [tracker('t2', 'b.com'), tracker('t1', 'www.a.com', { movedUp: 3 }), tracker('t3', 'shop.a.com')],
      movers: [rise('t1', 'drains'), rise('t2', 'not-mine-up'), { ...rise('t1', 'fell'), change: -6 }],
      drops: [drop('t2', 'not-mine'), drop('t1', 'boiler', { to: null }), drop('t1', 'plumber'), drop('t3', 'odd', { analyzePath: 'https://evil.example/' })]
    }
  };
  const OK = { ok: true, status: 200, code: 'ok', data: DATA };
  const site = (name) => ({ sbwWorkingOn: { site: name, pinned: false, locations: {} } });
  const LOCAL = { ...VALID, ...typed('a.com', 'b.com', 'c.com'), ...site('a.com') };
  /** The panel at SEARCH, `answer` being what the account says. */
  const search = async (answer = OK, over = {}) => {
    const p = await open({ key: KEY, local: LOCAL, ...over });
    const asks = vi.spyOn(globalThis.SBW, 'progress').mockImplementation(async () => answer);
    await click('#spTab-search');
    return { ...p, asks };
  };
  const trackers = () => [...document.querySelectorAll('#spPanel [data-tracker]')].map((n) => n.dataset.tracker);
  const links = () => [...document.querySelectorAll('#spPanel a')].map((a) => [a.textContent, a.href]);
  const TAGS = 'utm_source=chrome_extension&utm_medium=extension&utm_campaign=side_panel';

  it("shows the working site's trackers and no other's, each keyword a link", async () => {
    const p = await search();
    expect(trackers()).toEqual(['t1', 't3']);
    expect(text('#spPanel')).not.toContain('not-mine');
    expect(text('#spPanel')).toContain('boiler 6 → out Out of the checked results now');
    expect(text('#spPanel')).toContain('2 more keywords rose and are not listed here.');
    const tracker = 'https://seobandwagon.com/dashboard/rank-tracker/?' + TAGS;
    expect(links()).toEqual([
      ['boiler', `https://seobandwagon.com/dashboard/rank-tracker/drop?tracker=t1&keyword=boiler&${TAGS}`],
      ['plumber', `https://seobandwagon.com/dashboard/rank-tracker/drop?tracker=t1&keyword=plumber&${TAGS}`],
      ['drains', tracker], ['Open the rank tracker →', tracker]
    ]);
    // A path that is not the site's own is no link, and the keyword still shows.
    expect(text('[data-tracker="t3"]')).toContain('odd 6 → 12');
    expect(p.asks).toHaveBeenCalledTimes(1);
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it('asks only once SEARCH shows, and once for many pages', async () => {
    const p = await open({ key: KEY, local: LOCAL });
    const asks = vi.spyOn(globalThis.SBW, 'progress').mockImplementation(async () => OK);
    await p.go('https://third.example/');
    expect(asks).not.toHaveBeenCalled();
    await click('#spTab-search');
    const link = $('#spPanel a');
    link.focus();
    await p.go('https://fourth.example/');
    await p.go('chrome://newtab/');
    expect(asks).toHaveBeenCalledTimes(1);
    // The same answer leaves the list, and the keyboard, where they are.
    expect(document.activeElement).toBe(link);
    // Nothing about the pages: the question carries none, and nothing is kept but the answer.
    expect(asks.mock.calls[0]).toEqual([]);
    expect(JSON.stringify([p.data, p.session])).not.toMatch(/third\.example|fourth\.example/);
  });

  it('follows the site chosen in the header', async () => {
    const p = await search();
    await choose('b.com');
    expect(trackers()).toEqual(['t2']);
    await choose('c.com');
    expect(text('#spPanel')).toContain('No rank tracker for this site yet.');
    expect(links().map((l) => l[0])).toEqual(['Track keywords →']);
    expect(p.asks).toHaveBeenCalledTimes(1);
  });

  it('with no site chosen says to choose one, and asks nothing', async () => {
    const p = await search(OK, { local: { ...VALID, ...typed('a.com', 'b.com') } });
    expect(text('#spPanel')).toContain('Choose a site at the top of this panel, under Working on, to see its rank changes.');
    expect(p.asks).not.toHaveBeenCalled();
    expect(trackers()).toEqual([]);
  });

  it('shows no tracker for the first site to answer until every list has, then follows without a click', async () => {
    let answer;
    const p = await open({ key: KEY, local: { ...VALID, ...typed('acme.com') }, sitesAnswer: new Promise((r) => { answer = r; }) });
    const asks = vi.spyOn(globalThis.SBW, 'progress').mockImplementation(async () => ({ ...OK, data: { ...DATA, rankTracking: { trackers: [tracker('t9', 'acme.com')], movers: [], drops: [] } } }));
    await click('#spTab-search');
    expect(text('#spPanel')).toContain('Loading your sites…');
    expect(asks).not.toHaveBeenCalled();
    answer({ ok: true, sites: ['acme.com'] });
    await settle();
    expect(p.frame.spCtx().siteSettled).toBe(true);
    expect(text('#spPanel')).toContain('No keyword on acme.com fell in the last 7 days.');
  });

  it('a late answer paints over no other site, page or tab', async () => {
    const p = await open({ key: KEY, local: LOCAL });
    let answer;
    vi.spyOn(globalThis.SBW, 'progress').mockImplementation(() => new Promise((r) => { answer = r; }));
    await click('#spTab-search');
    expect(text('#spPanel')).toContain('Loading rank changes…');
    await choose('b.com');
    answer(OK);
    await settle();
    expect(trackers()).toEqual(['t2']);
    p.session.sbwProgress = undefined;
    await choose('a.com');
    await click('#spTab-work');
    answer(OK);
    await settle();
    expect(text('#wkBody')).toContain('Nothing saved');
    expect(trackers()).toEqual([]);
  });

  it('a late answer does not cover a Google page', async () => {
    const p = await open({ key: KEY, local: LOCAL });
    let answer;
    vi.spyOn(globalThis.SBW, 'progress').mockImplementation(() => new Promise((r) => { answer = r; }));
    await click('#spTab-search');
    chrome.tabs.sendMessage.mockImplementation(async () => undefined);
    await p.go('https://www.google.com/search?q=plumber');
    answer(OK);
    await settle();
    expect(text('#spPanel')).toContain('This page did not answer.');
    expect(trackers()).toEqual([]);
    await p.go('https://other.example/a');
    await click('#spTab-search');
    expect(trackers()).toEqual(['t1', 't3']);
  });

  it('signed out: Connect opens settings, and nothing is asked', async () => {
    const p = await search(OK, { key: '', local: typed('a.com') });
    expect(text('#spPanel')).toContain('Rank changes come from your SEO Bandwagon account. Connect free');
    await click('#spPanel [data-act="connect"]');
    expect(chrome.runtime.openOptionsPage).toHaveBeenCalledTimes(1);
    expect(p.asks).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['sync off', { dataCollection: false }, 'capture sync is off in settings'],
    ['a rejected key', { sbwKeyStatus: 'invalid' }, 'Your API key was rejected.']
  ])('%s says so, and is not called signed out', async (_, over, line) => {
    const p = await search(OK, { local: { ...LOCAL, ...over } });
    expect(text('#spPanel')).toContain(line);
    expect(p.asks).not.toHaveBeenCalled();
  });

  it('a key from before the scope: Reconnect, on the site', async () => {
    await search({ ok: false, status: 403, code: 'forbidden' });
    expect(links()).toEqual([['Reconnect →', 'https://seobandwagon.com/dashboard/api-keys?' + TAGS]]);
  });

  it.each([
    [{ ok: false, status: 0, code: 'network' }, "Can't reach SEO Bandwagon — check your connection."],
    [{ ok: false, status: 429, code: 'rate_limited' }, 'Rate limited — try again in a moment.'],
    [{ ok: false, status: 404, code: 'error' }, 'Rank changes could not be loaded.']
  ])('no answer (%j) says why, and Connect', async (answer, line) => {
    await search(answer);
    expect(text('#spPanel')).toContain(line);
    expect($('#spPanel [data-act="connect"]').textContent).toBe('Connect');
  });

  describe('another account, with a working key too', () => {
    const OTHER = 'sbw_' + 'b'.repeat(48);
    const NEXT = { ...OK, data: { ...DATA, rankTracking: { trackers: [tracker('new', 'a.com')], movers: [], drops: [] } } };
    const swap = async (p) => {
      p.io.key = OTHER;
      p.ev.changed.fire({ apiKey: { oldValue: KEY, newValue: OTHER } }, 'sync');
      await settle();
    };

    it("takes the last one's trackers off the screen before its own answer, whatever was kept", async () => {
      const p = await search();
      expect(trackers()).toEqual(['t1', 't3']);
      expect(p.session.sbwProgress).toBeTruthy();
      let answer;
      p.asks.mockImplementation(() => new Promise((r) => { answer = r; }));
      await swap(p);
      expect(trackers()).toEqual([]);
      expect(text('#spPanel')).toContain('Loading rank changes…');
      answer(NEXT);
      await settle();
      expect(trackers()).toEqual(['new']);
    });

    it("does not show the last one's answer when it comes after the switch", async () => {
      const p = await open({ key: KEY, local: LOCAL });
      const answers = [];
      const asks = vi.spyOn(globalThis.SBW, 'progress').mockImplementation(() => new Promise((r) => answers.push(r)));
      await click('#spTab-search');
      await swap(p);
      answers[0](OK);
      await settle();
      expect(trackers()).toEqual([]);
      expect(asks).toHaveBeenCalledTimes(2);
      answers[1](NEXT);
      await settle();
      expect(trackers()).toEqual(['new']);
      expect(JSON.stringify(p.session.sbwProgress)).not.toContain('not-mine');
    });
  });

  it('a key that cannot be checked is asked about once, whatever pages go by', async () => {
    const p = await open({ key: KEY, local: { ...typed('a.com'), ...site('a.com') } });
    globalThis.SBW.verifyKey.mockImplementation(async () => ({ ok: false, code: 'network' }));
    await click('#spTab-search');
    expect(text('#spPanel')).toContain('Your API key has not been checked yet.');
    const asked = globalThis.SBW.verifyKey.mock.calls.length;
    await p.go('https://third.example/');
    await p.go('https://fourth.example/');
    expect(globalThis.SBW.verifyKey.mock.calls).toHaveLength(asked);
    expect(text('#spPanel')).toContain('Your API key has not been checked yet.');
  });
});

describe("PAGE keeps what it found", () => {
  const asks = (p) => p.io.sent.filter((a) => a === 'getCachedAnalysis').length;
  const local = () => typed('a.com', 'b.com');
  const WORKING = { sbwWorkingOn: { site: 'a.com', pinned: false, locations: {} } };

  it('a scan, then Pin: the checks are still there and were not painted again', async () => {
    const p = await open({ local: { ...local(), ...WORKING } });
    await click('.pg-scan button');
    const checks = $('.pg-list');
    expect(checks).not.toBeNull();
    const asked = asks(p);
    await click('[data-act="pin"]');
    expect($('[data-act="pin"]').getAttribute('aria-pressed')).toBe('true');
    p.ev.changed.fire({ sbwOpportunities: { newValue: [] } }, 'local');
    p.data.serpSettings = { ownSites: ['a.com', 'b.com', 'c.com'] };
    p.ev.changed.fire({ serpSettings: { newValue: p.data.serpSettings } }, 'local');
    await settle();
    expect($('.pg-list')).toBe(checks);
    expect(asks(p)).toBe(asked);
    // The body does paint again for another site: from memory, not the worker,
    // whose cache is long gone.
    await choose('b.com');
    expect($('.pg-list')).not.toBeNull();
  });

  it('a saved analysis outlives the cache it came from', async () => {
    const p = await open({ local: { ...local(), ...WORKING }, cached: PAGE });
    p.io.cached = null;
    await choose('b.com');
    expect($('.pg-list')).not.toBeNull();
  });

  it('a refusal survives header changes, and its grant still scans', async () => {
    const p = await open({ allUrls: false, local: { ...local(), ...WORKING } });
    chrome.tabs.sendMessage.mockRejectedValueOnce(new Error('no receiver'));
    await click('.pg-scan button');
    let grant;
    chrome.permissions.request.mockImplementation(() => new Promise((r) => { grant = r; }));
    $('section .pg-primary').click();
    await click('[data-act="pin"]');
    expect(text('section .pg-primary')).toBe('Allow access to analyze other tabs');
    await choose('b.com');
    expect(text('section .pg-primary')).toBe('Allow access to analyze other tabs');
    grant(true);
    await settle();
    expect($('.pg-list')).not.toBeNull();
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(2);
    expect(p.io.tab.id).toBe(7);
  });

  describe('a rescan that did not work', () => {
    const BLOCKED = 'blocked analysis on this page';
    const ALLOW = 'Allow access to analyze other tabs';
    const failOnce = () => chrome.tabs.sendMessage.mockRejectedValueOnce(new Error('no receiver'));
    /** The parts of PAGE, top to bottom. */
    const headings = () => [...document.querySelectorAll('.pg-eyebrow')].map((n) => n.textContent);
    const KEPT_RESULT = ['Not scanned again', expect.stringMatching(/^On-page checks · \d+ of \d+ passed$/), 'Tools'];

    it('keeps the earlier result under the refusal, through a tab switch', async () => {
      const p = await open();
      await click('.pg-scan button');
      p.io.cached = null;
      const checks = $('.pg-list').textContent;
      failOnce();
      await click('.pg-again button');
      expect(headings()).toEqual(KEPT_RESULT);
      expect(text('#spPanel')).toContain(BLOCKED);
      expect($('.pg-list').textContent).toBe(checks);
      expect($('.pg-again button')).not.toBeNull();
      expect($('.pg-scan')).toBeNull();
      await p.go('https://third.example/', 8);
      expect($('.pg-list')).toBeNull();
      p.io.tab = { ...p.io.tab, id: 7, url: 'https://other.example/a' };
      p.ev.activated.fire({ tabId: 7, windowId: 1 });
      await settle();
      expect($('.pg-list').textContent).toBe(checks);
      // Refused twice, the result is still the earlier one.
      failOnce();
      await click('.pg-again button');
      expect(headings()).toEqual(KEPT_RESULT);
    });

    it('a page that cannot be scanned any more says so above the result', async () => {
      await open();
      await click('.pg-scan button');
      chrome.tabs.sendMessage.mockResolvedValueOnce({ error: 'not-html', kind: 'a PDF' });
      await click('.pg-again button');
      expect(headings()).toEqual(KEPT_RESULT);
      expect(text('#spPanel')).toContain('This tab shows a PDF');
    });

    it('one that works replaces the result and clears the refusal', async () => {
      await open();
      await click('.pg-scan button');
      failOnce();
      await click('.pg-again button');
      chrome.tabs.sendMessage.mockResolvedValueOnce({ ...PAGE, meta: { title: { text: 'new', length: 3 } } });
      const before = $('.pg-list').textContent;
      await click('.pg-again button');
      expect(headings()[0]).toMatch(/^On-page checks/);
      expect(text('#spPanel')).not.toContain(BLOCKED);
      expect($('.pg-list').textContent).not.toBe(before);
    });

    it('Allow access scans, also after the panel painted again meanwhile', async () => {
      await open({ allUrls: false, local: { ...local(), ...WORKING } });
      await click('.pg-scan button');
      failOnce();
      await click('.pg-again button');
      expect(headings()).toEqual(KEPT_RESULT);
      expect(text('section .pg-primary')).toBe(ALLOW);
      let grant;
      chrome.permissions.request.mockImplementation(() => new Promise((r) => { grant = r; }));
      $('section .pg-primary').click();
      await choose('b.com');
      expect(text('section .pg-primary')).toBe(ALLOW);
      grant(true);
      await settle();
      expect(headings()[0]).toMatch(/^On-page checks/);
      expect($('section .pg-primary')).toBeNull();
      expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(3);
    });

    it('a reload clears both, also while the rescan runs', async () => {
      const p = await open();
      await click('.pg-scan button');
      failOnce();
      await click('.pg-again button');
      await reload(p);
      expect(headings()).toEqual(['On-page checks', 'Tools']);
      expect($('.pg-scan')).not.toBeNull();

      await click('.pg-scan button');
      let refuse;
      chrome.tabs.sendMessage.mockImplementationOnce(() => new Promise((_, r) => { refuse = r; }));
      await click('.pg-again button');
      await reload(p);
      refuse(new Error('no receiver'));
      await settle();
      expect($('.pg-list')).toBeNull();
      expect(text('#spPanel')).not.toContain(BLOCKED);
    });
  });

  it('a grant for a page that has since reloaded reads nothing', async () => {
    const p = await open({ allUrls: false });
    chrome.tabs.sendMessage.mockRejectedValueOnce(new Error('no receiver'));
    await click('.pg-scan button');
    let grant;
    chrome.permissions.request.mockImplementation(() => new Promise((r) => { grant = r; }));
    $('section .pg-primary').click();
    await reload(p);
    grant(true);
    await settle();
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('two tabs scanning at once each keep their own state', async () => {
    const p = await open({ url: 'https://one.example/' });
    const answers = {};
    chrome.tabs.sendMessage.mockImplementation((id) => new Promise((r) => { answers[id] = r; }));
    await click('.pg-scan button');
    await p.go('https://two.example/', 8);
    await click('.pg-scan button');
    p.io.tab = { ...p.io.tab, id: 7, url: 'https://one.example/' };
    p.ev.activated.fire({ tabId: 7, windowId: 1 });
    await settle();
    expect(text('#spPanel')).toContain('Reading the page…');
    expect($('.pg-scan')).toBeNull();
    answers[8](PAGE);
    await settle();
    expect(text('#spPanel')).toContain('Reading the page…');
    answers[7]({ error: 'not-html', kind: 'a PDF' });
    await settle();
    expect(text('#spPanel')).toContain('This tab shows a PDF');
    await p.go('https://two.example/', 8);
    expect($('.pg-list')).not.toBeNull();
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(2);
  });

  it('a reload clears the result, and a late copy of it from the worker is not taken', async () => {
    const p = await open();
    await click('.pg-scan button');
    p.io.cached = { ...PAGE, capturedAt: '2026-01-01T00:00:00Z' };
    await reload(p);
    expect($('.pg-list')).toBeNull();
    expect($('.pg-scan')).not.toBeNull();
    // One taken since the reload (the popup's) is.
    p.io.cached = { ...PAGE, capturedAt: new Date(Date.now() + 1000).toISOString() };
    await click('#spTab-work');
    await click('#spTab-page');
    expect($('.pg-list')).not.toBeNull();
  });

  it('a frame inside the page that loads clears nothing; the page itself does', async () => {
    const p = await open();
    await click('.pg-scan button');
    const checks = $('.pg-list');
    p.ev.updated.fire(7, { status: 'loading' }, p.io.tab);
    p.ev.committed.fire({ tabId: 7, frameId: 31, url: 'https://ads.example/' });
    p.ev.updated.fire(7, { status: 'complete' }, p.io.tab);
    await settle();
    expect($('.pg-list')).toBe(checks);
    await reload(p);
    expect($('.pg-list')).toBeNull();
  });

  it('another tab that loads again loses its own result only', async () => {
    const p = await open({ url: 'https://one.example/' });
    await click('.pg-scan button');
    await p.go('https://two.example/', 8);
    await click('.pg-scan button');
    p.ev.committed.fire({ tabId: 7, frameId: 0, url: 'https://one.example/' });
    await settle();
    expect($('.pg-list')).not.toBeNull();
    p.io.tab = { ...p.io.tab, id: 7, url: 'https://one.example/' };
    p.ev.activated.fire({ tabId: 7, windowId: 1 });
    await settle();
    expect($('.pg-list')).toBeNull();
  });

  it('a scan the page reloaded under is dropped; so is a closed tab', async () => {
    const p = await open();
    let answer;
    chrome.tabs.sendMessage.mockImplementation(() => new Promise((r) => { answer = r; }));
    await click('.pg-scan button');
    await reload(p);
    answer(PAGE);
    await settle();
    expect($('.pg-list')).toBeNull();

    chrome.tabs.sendMessage.mockImplementation(async () => PAGE);
    await click('.pg-scan button');
    expect($('.pg-list')).not.toBeNull();
    p.ev.removed.fire(7);
    await click('#spTab-work');
    await click('#spTab-page');
    expect($('.pg-list')).toBeNull();
  });
});

describe('an account that cannot be read', () => {
  it('leaves no loading line', async () => {
    const p = await open({ key: KEY, local: VALID });
    chrome.storage.local.get.mockImplementation(async (k) => { if (Array.isArray(k)) throw new Error('io'); return {}; });
    p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
    await settle();
    expect(text('#spContext')).toContain('No site chosen');
    expect(text('#spContext')).not.toContain('Loading');
    expect($('#spUser').getAttribute('aria-label')).toBe('Account: unknown. Open settings.');
  });

  it('leaves none when the site lists cannot be read either', async () => {
    const p = await open({ key: KEY, local: VALID, businesses: [] });
    chrome.runtime.sendMessage.mockImplementation(async () => { throw new Error('no worker'); });
    p.ask.mockImplementation(async () => { throw new Error('down'); });
    p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
    await settle();
    expect(text('#spContext')).toContain('No site chosen Add your site');
  });

  it('the scan line follows the switch that sends', async () => {
    const p = await open({ key: KEY, local: VALID });
    expect(text('.pg-scan')).toContain('to your account.');
    p.data.dataCollection = false;
    p.ev.changed.fire({ dataCollection: { newValue: false } }, 'local');
    await settle();
    expect(text('.pg-scan')).toContain('It is sent to your account if you later turn sync on.');
  });

  it('the scan line does not wait for the site lists', async () => {
    const never = new Promise(() => {});
    const p = await open({ key: KEY, local: VALID, businesses: never, sitesAnswer: never });
    expect(text('.pg-scan')).toContain('to your account.');
    p.data.dataCollection = false;
    p.ev.changed.fire({ dataCollection: { newValue: false } }, 'local');
    await settle();
    expect(text('.pg-scan')).toContain('It is sent to your account if you later turn sync on.');
  });

  it('says what the account button is', async () => {
    await open({ key: KEY, local: { ...VALID, sbwUser: { data: { email: '"<b>x@y.com' }, at: Date.now() } } });
    expect($('#spUser').getAttribute('aria-label')).toBe('Account: connected as "<b>x@y.com. Open settings.');
    expect($('#spUser b')).toBeNull();
  });
});

describe('Working on', () => {
  it('lists the account, the typed and the business sites, with one request for the businesses', async () => {
    const p = await open({ url: 'https://yelp.com/biz/acme', key: KEY, local: { ...VALID, ...typed('typed.com') }, sites: ['tracked.com'] });
    expect([...document.querySelectorAll('#spContext option')].map((o) => o.value)).toEqual(['', 'tracked.com', 'typed.com', 'acme.com']);
    expect(tab()).toBe('local');
    await click('#spSec-businesses');
    expect(text('#spBody')).toContain('Acme');
    expect(p.ask).toHaveBeenCalledTimes(1);
  });

  it('stores a choice, and tells the tabs', async () => {
    const p = await open({ key: KEY, local: { ...VALID, ...typed('typed.com') } });
    await choose('acme.com');
    expect(p.writes()).toEqual([{ site: 'acme.com', pinned: false, locations: {} }]);
    expect(p.frame.spCtx()).toEqual({ tabId: 7, url: 'https://other.example/a', title: 'A page', loading: false, kind: 'other', site: 'acme.com', businesses: BIZ, withoutSite: [], location: { status: 'one', business: BIZ[0] }, business: BIZ[0], siteSettled: true, account: 'connected', accountKey: 0, listed: { status: 'ready' } });
  });

  it('pinning the only site stores the site', async () => {
    const p = await open({ local: typed('typed.com') });
    await click('[data-act="pin"]');
    expect(p.writes()).toEqual([{ site: 'typed.com', pinned: true, locations: {} }]);
    expect($('[data-act="pin"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('offers a switch on another listed site and does nothing until clicked', async () => {
    const p = await open({ url: 'https://www.b.com/x', local: { ...typed('a.com', 'b.com'), sbwWorkingOn: { site: 'a.com', pinned: false, locations: { 'a.com': '1' } } } });
    expect(p.writes()).toEqual([]);
    expect(text('[data-act="switch"]')).toBe('Switch to b.com');
    await click('[data-act="switch"]');
    expect(p.writes()).toEqual([{ site: 'b.com', pinned: false, locations: { 'a.com': '1' } }]);
    expect($('[data-act="switch"]')).toBeNull();
  });

  it('says a save failed and keeps the choice it had', async () => {
    const p = await open({ local: { ...typed('a.com', 'b.com'), sbwWorkingOn: { site: 'a.com', pinned: false, locations: {} } } });
    p.io.failSet = true;
    await choose('b.com');
    expect($('#spNotice').hidden).toBe(false);
    expect($('#spContext select').value).toBe('a.com');
    p.io.failSet = false;
    await choose('b.com');
    expect($('#spNotice').hidden).toBe(true);
    expect($('#spContext select').value).toBe('b.com');
  });

  it('never writes over a record it could not read', async () => {
    const p = await open({ local: typed('a.com', 'b.com') });
    p.io.failGet = true;
    await choose('b.com');
    expect(p.writes()).toEqual([]);
    expect($('#spNotice').hidden).toBe(false);
  });

  it('reads the record once before a write, so locations are never lost', async () => {
    const stored = { site: 'a.com', pinned: false, locations: { 'a.com': '1' } };
    const p = await open({ local: { ...typed('a.com', 'b.com'), sbwWorkingOn: stored } });
    const get = chrome.storage.local.get.getMockImplementation();
    let reads = 0;
    chrome.storage.local.get.mockImplementation(async (k) => {
      if (k === 'sbwWorkingOn' && ++reads > 1) throw new Error('io');
      return get(k);
    });
    await choose('b.com');
    expect(p.writes()).toEqual([{ site: 'b.com', pinned: false, locations: { 'a.com': '1' } }]);
  });

  it('gives the tabs the locations of a site with several businesses', async () => {
    const two = [BIZ[0], { id: 'b2', name: 'Acme North', website: 'https://www.acme.com/north' }];
    const p = await open({ key: KEY, local: VALID, businesses: two });
    expect(p.frame.spCtx()).toMatchObject({ site: 'acme.com', businesses: two, business: null, location: { status: 'several', business: null } });
    const run = $('#spPanel').dataset.run;
    expect(await p.frame.changeWorkingOn((s) => globalThis.SBWWorkingOn.setLocation(s, 'acme.com', 'b2'))).toBe(true);
    await settle();
    expect(p.frame.spCtx()).toMatchObject({ business: two[1], location: { status: 'several', business: two[1] } });
    expect(text('#spContext')).toContain('Acme North');
    expect($('#spPanel').dataset.run).toBe(run); // PAGE does not show it
  });

  it('does not call a site missing when a list could not be read', async () => {
    const local = { ...VALID, sbwWorkingOn: { site: 'gone.com', pinned: false, locations: {} } };
    const p = await open({ key: KEY, local });
    expect(text('#spContext')).toContain('not in your sites');
    p.ask.mockImplementation(async () => { throw new Error('down'); });
    globalThis.SBWLocalLegacy.reset();
    p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
    await settle();
    expect(text('#spContext')).toContain('gone.com');
    expect(text('#spContext')).not.toContain('not in your sites');
  });

  it('a site list that arrives late does not move a clicked tab', async () => {
    const p = await open({ url: 'https://acme.com/' });
    await click('#spTab-work');
    p.data.serpSettings = { ownSites: ['acme.com'] };
    p.ev.changed.fire({ serpSettings: { newValue: p.data.serpSettings } }, 'local');
    await settle();
    expect(text('#spContext')).toContain('Your site');
    expect(tab()).toBe('work');
  });
});

describe('the view in LOCAL', () => {
  it('keeps its place while another tab shows, and its late answers do no harm', async () => {
    await open({ url: 'https://yelp.com/biz/acme', key: KEY, local: VALID });
    await click('#spSec-campaigns');
    const run = $('#spRun');
    await click('#spTab-page');
    expect($('#spPanel #spBody')).toBeNull();
    await click('#spTab-local');
    expect($('#spPanel #spRun')).toBe(run);
  });
});

describe('LOCAL and its location', () => {
  const NORTH = { id: 'b1', name: 'Acme North', website: 'https://acme.com/north', city: 'Tacoma' };
  const SOUTH = { id: 'b2', name: 'Acme South', website: 'https://www.acme.com/south', city: 'Kent' };
  const BOLT = { id: 'b3', name: 'Bolt', website: 'https://bolt.io' };
  const ALL = [BOLT, NORTH, SOUTH]; // the first is on another site
  const on = (site, locations = {}) => ({ ...VALID, sbwWorkingOn: { site, pinned: false, locations } });
  const YELP = 'https://www.yelp.com/biz/acme';
  const local = (over = {}) => open({ url: YELP, key: KEY, businesses: ALL, local: on('acme.com'), ...over });
  const acted = (p) => [...p.ct.citations.mock.calls, ...p.ct.campaigns.mock.calls, ...p.ct.trigger.mock.calls].map((c) => c[0]);
  const hidden = (sel) => !$(sel) || $(sel).hidden;

  it('asks which location first, and offers nothing that acts until then', async () => {
    const p = await local({ local: { ...on('acme.com'), cfSelectedBusiness: 'b3' } });
    expect(text('#spBody')).toContain('Choose a location');
    expect([...document.querySelectorAll('[data-choose]')].map((b) => b.dataset.choose)).toEqual(['b1', 'b2']);
    for (const s of ['campaigns', 'citations', 'businesses']) {
      await click(`#spSec-${s}`);
      expect($('#spRun'), s).toBeNull();
      expect(hidden('#spExport'), s).toBe(true);
    }
    expect(acted(p)).toEqual([]);
    expect(p.ct.create).not.toHaveBeenCalled();
    expect(p.ct.update).not.toHaveBeenCalled();
    expect(p.sets('sbwWorkingOn')).toEqual([]);
    expect(p.sets('cfSelectedBusiness')).toEqual([]);
  });

  it('a click stores the choice once in both places, and LOCAL acts on it', async () => {
    const p = await local();
    await click('[data-choose="b2"]');
    expect(p.sets('sbwWorkingOn')).toEqual([{ site: 'acme.com', pinned: false, locations: { 'acme.com': 'b2' } }]);
    expect(p.sets('cfSelectedBusiness')).toEqual(['b2']);
    expect(text('#spContext')).toContain('Acme South, Kent');
    await click('#spSec-campaigns');
    await click('#spRun');
    expect(new Set(acted(p))).toEqual(new Set(['b2']));
    expect(p.ct.trigger).toHaveBeenCalledTimes(1);
  });

  it('keeps the chooser when the choice could not be saved, and writes neither', async () => {
    const p = await local();
    p.io.failSet = true;
    await click('[data-choose="b2"]');
    expect($('#spNotice').hidden).toBe(false);
    expect($('[data-choose="b2"]')).not.toBeNull();
    expect(p.data.cfSelectedBusiness).toBeUndefined();
    expect(acted(p)).toEqual([]);
  });

  it('uses the remembered one, also when IDs are numbers', async () => {
    const p = await local({ businesses: [{ ...NORTH, id: 1 }, { ...SOUTH, id: 2 }], local: on('acme.com', { 'acme.com': '2' }) });
    expect(acted(p)).toEqual([2]);
    await click('#spSec-businesses');
    expect(text('.sp-row.selected')).toContain('Acme South');
    await click('.sp-row[data-id="1"]');
    expect(p.sets('sbwWorkingOn')[0].locations).toEqual({ 'acme.com': '1' });
    expect(p.sets('cfSelectedBusiness')).toEqual(['1']);
    expect(text('.sp-row.selected')).toContain('Acme North');
    expect(globalThis.SBW.ct.stats).toHaveBeenCalledTimes(2); // not listed again
  });

  it('never uses a business of another site: a click on one says whose it is', async () => {
    const p = await local({ local: { ...on('acme.com', { 'acme.com': 'b1' }), cfSelectedBusiness: 'b3' } });
    await click('#spSec-businesses');
    await click('.sp-row[data-id="b3"]');
    expect(text('#spBizNote')).toBe('Bolt belongs to bolt.io. Choose that site under Working on to use it.');
    expect($('#spBizNote').hidden).toBe(false);
    expect(text('.sp-row.selected')).toContain('Acme North');
    expect(p.sets('sbwWorkingOn')).toEqual([]);
    expect(p.sets('cfSelectedBusiness')).toEqual([]);
    await click('#spSec-campaigns');
    expect(acted(p)).not.toContain('b3');
  });

  describe('a business with no website', () => {
    const VAN = { id: 'b9', name: 'Lone Van', city: 'Kent', state: 'WA' };
    const PAGE_ONLY = { id: 'b8', name: 'Social Cafe', website: 'https://www.facebook.com/socialcafe' };
    const WITH = [...ALL, VAN, PAGE_ONLY];
    const NO_SITE = () => globalThis.SBWWorkingOn.NO_SITE;
    const row = (id) => `.sp-row[data-id="${id}"]`;

    it('is never used without a click', async () => {
      for (const over of [
        { businesses: WITH, local: { ...on('acme.com'), cfSelectedBusiness: 'b9' } },
        { businesses: WITH, local: { ...on('none.com'), cfSelectedBusiness: 'b9' } },
        { businesses: WITH, local: { ...VALID, cfSelectedBusiness: 'b9' } },
        { businesses: [VAN], local: { ...VALID, cfSelectedBusiness: 'b9' } }
      ]) {
        const p = await local(over);
        expect(p.frame.spCtx().business).toBeNull();
        expect(document.querySelector('[data-choose="b9"]')).toBeNull();
        for (const s of ['businesses', 'campaigns', 'citations']) await click(`#spSec-${s}`);
        expect($('#spRun')).toBeNull();
        expect(acted(p)).toEqual([]);
        expect(p.writes()).toEqual([]);
      }
    });

    it('a click uses it for the site worked on, its row says so, and a campaign runs for it', async () => {
      const p = await local({ businesses: WITH, local: on('bolt.io') });
      await click('#spSec-businesses');
      await click(row('b9'));
      expect(p.sets('sbwWorkingOn')).toEqual([{ site: 'bolt.io', pinned: false, locations: { 'bolt.io': 'b9' } }]);
      expect(p.sets('cfSelectedBusiness')).toEqual(['b9']);
      expect($('#spBizNote').hidden).toBe(true);
      expect(text('.sp-row.selected')).toContain('Lone Van');
      expect(text('.sp-row.selected')).toContain('No website');
      expect($('.sp-row.selected .sp-row-mark').hidden).toBe(false);
      expect(text(row('b3'))).not.toContain('No website');
      expect(text('#spContext')).toContain('Lone Van, Kent');
      p.ct.citations.mockClear();
      await click('#spSec-campaigns');
      await click('#spRun');
      expect(p.ct.trigger.mock.calls).toEqual([['b9']]);
      await click('#spSec-citations');
      expect(p.ct.citations.mock.calls).toEqual([['b9']]);
      expect(hidden('#spExport')).toBe(false);
      // The site's own business takes over again on a click.
      await click('#spSec-businesses');
      await click(row('b3'));
      expect(p.frame.spCtx().business.id).toBe('b3');
    });

    it('is told apart from one whose website is a page on a directory', async () => {
      const MAPS = { ...PAGE_ONLY, id: 'b7', city: 'Kent' };
      await local({ businesses: [...WITH, MAPS], local: on('acme.com') });
      await click('#spSec-businesses');
      const line = (id) => $(`${row(id)} .sp-row-s`).textContent;
      expect(line('b9')).toBe('No website · Kent, WA');
      expect(line('b8')).toBe('No website of its own');
      expect(line('b7')).toBe('No website of its own · Kent');
      expect(line('b1')).not.toContain('No website');
    });

    it('the way to one names both kinds', async () => {
      await local({ businesses: [PAGE_ONLY], local: on('bolt.io') });
      await click('#spSec-citations');
      expect(text('#spBody')).toContain('To use a business with no website of its own, choose it under BUSINESSES.');
    });

    it('stays the choice when the panel opens again', async () => {
      const p = await local({ businesses: WITH, local: on('acme.com') });
      await click('#spSec-businesses');
      await click(row('b9'));
      const q = await local({ businesses: WITH, local: { ...p.data } });
      expect(acted(q)).toEqual(['b9']);
      expect(q.writes()).toEqual([]);
      await choose('bolt.io');
      expect(q.frame.spCtx().business.id).toBe('b3');
    });

    it('is chosen for no site when there is none, and is kept too', async () => {
      const p = await local({ businesses: [VAN, PAGE_ONLY], local: VALID });
      expect(text('#spBody')).toContain('under BUSINESSES');
      await click('#spSec-businesses');
      await click(row('b8'));
      expect(p.writes()).toEqual([{ site: null, pinned: false, locations: { [NO_SITE()]: 'b8' } }]);
      await click('#spSec-campaigns');
      await click('#spRun');
      expect(p.ct.trigger.mock.calls).toEqual([['b8']]);
      const q = await local({ businesses: [VAN, PAGE_ONLY], local: { ...p.data } });
      expect(acted(q)).toEqual(['b8']);
      expect(text('.sp-dir')).toContain('Social Cafe');
    });

    it('waits for the site lists before it is used for no site', async () => {
      let answer;
      const p = await local({ businesses: [VAN], sitesAnswer: new Promise((r) => { answer = r; }),
        local: { ...VALID, sbwWorkingOn: { site: null, pinned: false, locations: { [globalThis.SBWWorkingOn?.NO_SITE || '(no site)']: 'b9' } } } });
      expect(acted(p)).toEqual([]);
      expect(text('#spContext')).not.toContain('Lone Van');
      answer({ ok: true, sites: ['tracked.com'] });
      await settle();
      expect(p.frame.spCtx()).toMatchObject({ site: 'tracked.com', business: null });
      expect(acted(p)).toEqual([]);
    });

    it('a page on a directory does not make that directory a site', async () => {
      const p = await local({ url: 'https://www.facebook.com/someone-else', businesses: WITH, local: on('bolt.io') });
      expect([...document.querySelectorAll('#spContext option')].map((o) => o.value)).toEqual(['bolt.io', 'acme.com']);
      expect(p.frame.spCtx().kind).toBe('directory');
      expect(text('#spContext')).not.toContain('Your site');
      // Typed in Options, or tracked, it is one.
      const q = await local({ url: 'https://www.facebook.com/someone-else', local: { ...on('bolt.io'), ...typed('facebook.com') } });
      expect(q.frame.spCtx().kind).toBe('own');
    });
  });

  describe('the business chosen before 1.24.0', () => {
    it('is the location of its site until another is chosen, and nothing is written', async () => {
      const p = await local({ local: { ...on('acme.com'), cfSelectedBusiness: 'b2' } });
      expect(acted(p)).toEqual(['b2']);
      expect(text('#spContext')).toContain('Acme South, Kent');
      expect(p.sets('sbwWorkingOn')).toEqual([]);
      expect(p.sets('cfSelectedBusiness')).toEqual([]);
      await click('#spSec-businesses');
      await click('.sp-row[data-id="b1"]');
      expect(p.writes().at(-1).locations).toEqual({ 'acme.com': 'b1' });
      expect(p.frame.spCtx().business.id).toBe('b1');
    });

    it('gives way to a stored location, and goes with its account', async () => {
      const p = await local({ local: { ...on('acme.com', { 'acme.com': 'b1' }), cfSelectedBusiness: 'b2' } });
      expect(acted(p)).toEqual(['b1']);
      const q = await local({ local: { ...on('acme.com'), cfSelectedBusiness: 'b2' } });
      q.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
      await settle();
      expect(q.frame.spCtx().business).toBeNull();
    });
  });

  it('a tab that could not be shown leaves the view in the page, and LOCAL shows again', async () => {
    const p = await local({ local: on('bolt.io') });
    await click('#spSec-campaigns');
    let done;
    p.ct.trigger.mockImplementation(() => new Promise((r) => { done = r; }));
    await click('#spRun');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const card = vi.spyOn(globalThis.SBWPanelView, 'directoryCard').mockImplementation(() => { throw new Error('card'); });
    await p.go('https://www.bbb.org/x');
    expect(text('#spPanel')).toContain('This tab could not be shown.');
    expect($('#spBody')).not.toBeNull();
    card.mockRestore();
    done({ status: 'completed' });
    await settle();
    await p.go('https://www.manta.com/x');
    expect($('#spPanel #spBody')).not.toBeNull();
    expect(text('.sp-dir')).toContain('Manta Bolt');
    expect($('#spRun').disabled).toBe(false);
  });

  it('exports the citations with no cell that runs as a formula', async () => {
    await local({ local: on('bolt.io'), citations: [
      { directory_name: 'Yelp', directory_url: YELP, status: 'active', nap_match_score: '0.85', found_name: '=1+1', found_phone: '(253) 555-0100', last_checked_at: '2026-01-05' },
      { directory_name: 'A, "B"', directory_url: 'https://b.example/', status: 'missing', created_at: '2026-01-06' }
    ] });
    let blob, name;
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b) => { blob = b; return 'blob:x'; }, revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { name = this.download; });
    await click('#spExport');
    const csv = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(blob); });
    const lines = csv.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
    expect(lines[0]).toBe('Directory,URL,Status,NAP score,Found name,Found phone,Last checked');
    expect(lines[1]).toContain("'=1+1");
    expect(lines[1].split(',').map((c) => c.replace(/^"|"$/g, ''))).toEqual(['Yelp', YELP, 'active', '85%', "'=1+1", '(253) 555-0100', '2026-01-05']);
    expect(lines[2]).toMatch(/^"A, "+B"+,/);
    expect(name).toMatch(/^citations-bolt-\d{4}-\d\d-\d\d\.csv$/);
    expect(text('#spFootStat')).toBe('Exported 2 citations');
  });

  it('says plainly when the site has no business, and when no site is chosen', async () => {
    const p = await local({ local: on('none.com') });
    expect(text('#spBody')).toContain('No business location is set up for none.com.');
    await click('#spSec-campaigns');
    expect($('#spRun')).toBeNull();
    expect(acted(p)).toEqual([]);
    const q = await local({ local: VALID });
    expect(text('#spBody')).toContain('Choose a site at the top of this panel');
    expect(acted(q)).toEqual([]);
  });

  it('another site takes the last one\'s controls away, chooser first', async () => {
    const p = await local({ local: on('bolt.io') });
    await click('#spSec-campaigns');
    expect($('#spRun')).not.toBeNull();
    await choose('acme.com');
    expect($('#spRun')).toBeNull();
    await click('#spSec-businesses');
    await choose('bolt.io');
    await choose('acme.com');
    expect($('[data-choose]')).not.toBeNull();
    expect(new Set(acted(p))).toEqual(new Set(['b3']));
  });

  it('a running campaign outlives a pin, another tab and another section', async () => {
    const p = await local({ local: on('bolt.io') });
    let done;
    p.ct.trigger.mockImplementation(() => new Promise((r) => { done = r; }));
    await click('#spSec-campaigns');
    await click('#spRun');
    const button = $('#spRun');
    await click('[data-act="pin"]');
    expect($('#spRun')).toBe(button);
    await click('#spTab-page');
    await click('#spTab-local');
    expect($('#spRun')).toBe(button);
    await click('#spSec-citations');
    await click('#spSec-campaigns');
    expect($('#spRun').disabled).toBe(true);
    await click('#spTab-work');
    done({ status: 'completed' });
    await settle();
    await click('#spTab-local');
    expect($('#spRun').disabled).toBe(false);
    expect(text('#spFootStat')).toBe('Campaign complete');
    expect(p.ct.trigger).toHaveBeenCalledTimes(1);
  });

  it('a campaign that ends under another site says nothing there', async () => {
    const p = await local({ local: on('bolt.io') });
    let done;
    p.ct.trigger.mockImplementation(() => new Promise((r) => { done = r; }));
    await click('#spSec-campaigns');
    await click('#spRun');
    await choose('acme.com');
    await click('[data-choose="b1"]');
    done({ status: 'failed' });
    await settle();
    expect(text('#spFootStat')).toBe('0 campaigns');
    await choose('bolt.io');
    expect(text('#spFootStat')).toContain('Campaign failed');
  });

  it('the list failed: it can be asked for again', async () => {
    const p = await open({ key: KEY, local: on('acme.com'), businesses: ALL });
    p.ask.mockImplementation(async () => { throw Object.assign(new Error('x'), { code: 'network' }); });
    p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
    await settle();
    await click('#spTab-local');
    expect(text('#spBody')).toContain("CAN'T REACH SEO BANDWAGON");
    p.ask.mockImplementation(async () => ALL);
    await click('#spRetry');
    expect(text('#spBody')).toContain('Choose a location');
  });

  it('moves between the sub-tabs with the arrow keys, and has citations only', async () => {
    await local({ local: on('bolt.io') });
    expect($('#spNav').getAttribute('role')).toBe('tablist');
    $('#spSec-citations').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(document.activeElement.id).toBe('spSec-businesses');
    expect($('#spSec-businesses').getAttribute('aria-selected')).toBe('true');
    expect(tab()).toBe('local');
    expect([...document.querySelectorAll('#spNav [role="tab"]')].map((b) => b.dataset.section)).toEqual(['businesses', 'campaigns', 'citations']);
    expect($('#spModeNav')).toBeNull();
  });

  it('opens on citations whatever mode was stored, and leaves that value alone', async () => {
    const p = await local({ local: { ...on('bolt.io'), spMode: 'links' } });
    expect($('#spSec-citations').getAttribute('aria-selected')).toBe('true');
    expect(p.sets('spMode')).toEqual([]);
    expect(p.data.spMode).toBe('links');
  });

  describe('the directory card', () => {
    const YELP_CITATION = { id: 'c1', directory_name: 'Yelp', directory_url: YELP, status: 'inconsistent' };
    it('shows the chosen location\'s citation, from one load of them, and reads no page', async () => {
      const p = await local({ local: on('bolt.io'), citations: [YELP_CITATION] });
      expect(text('.sp-dir')).toBe('Yelp Bolt Citation: inconsistent');
      await p.go('https://www.bbb.org/x');
      expect(text('.sp-dir')).toBe('Better Business Bureau Bolt No citation saved for this directory');
      expect(p.ct.citations).toHaveBeenCalledTimes(1);
      expect(chrome.scripting.executeScript).not.toHaveBeenCalled();
      expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
      expect(p.io.sent).not.toContain('extractNap');
    });
    it('waits for a choice', async () => {
      await local({ citations: [YELP_CITATION] });
      expect(text('.sp-dir')).toBe('Yelp Choose a location to see its citation');
    });
    it('is for directories, and for an account', async () => {
      await open({ key: KEY, local: on('acme.com'), businesses: ALL });
      await click('#spTab-local');
      expect($('.sp-dir')).toBeNull();
      await open({ url: YELP });
      expect(text('#spBody')).toContain('NOT CONNECTED');
      expect(text('.sp-dir')).toBe('Yelp');
    });
    it('asks for a site, and says no more than the name without a business', async () => {
      await local({ local: VALID });
      expect(text('.sp-dir')).toBe('Yelp Choose a site under Working on to see its citation');
      await local({ local: on('none.com') });
      expect(text('.sp-dir')).toBe('Yelp');
    });
    it('says that CITATIONS is loading, or failed, and to open it only from elsewhere', async () => {
      const p = await local();
      let answer;
      p.ct.citations.mockImplementation(() => new Promise((ok, no) => { answer = { ok, no }; }));
      await click('[data-choose="b1"]');
      expect(text('.sp-dir')).toBe('Yelp Acme North Loading citations…');
      answer.no(Object.assign(new Error('x'), { code: 'unavailable' }));
      await settle();
      expect(text('.sp-dir')).toBe('Yelp Acme North Citations could not be loaded.');
      await click('#spSec-campaigns');
      expect(text('.sp-dir')).toContain('Open CITATIONS to see');
    });
  });

  describe('a citation filed in the popup', () => {
    const OURS = { id: 'ourid', url: 'chrome-extension://ourid/src/popup/popup.html' };
    const FILED = [{ id: 'c1', directory_name: 'Yelp', directory_url: YELP, status: 'active' }];
    const filed = async (p, businessId = 'b3', sender = OURS) => {
      p.ct.citations.mockImplementation(async () => FILED);
      p.ev.message.fire({ action: 'citationsChanged', businessId }, sender, () => { throw new Error('answered'); });
      await settle();
    };
    const calls = (p) => p.ct.citations.mock.calls.length;

    it('reloads the open list, and the card follows', async () => {
      const p = await local({ local: on('bolt.io') });
      expect(text('.sp-dir')).toContain('No citation saved');
      await filed(p);
      expect(calls(p)).toBe(2);
      expect(text('.sp-dir')).toBe('Yelp Bolt Citation: active');
    });
    it('asks for nothing from another sub-tab, and stops saying there is none', async () => {
      const p = await local({ local: on('bolt.io') });
      await click('#spSec-campaigns');
      await filed(p);
      expect(calls(p)).toBe(1);
      expect(text('.sp-dir')).toContain('Open CITATIONS to see');
    });
    it('asks for nothing while another tab shows; coming back loads the list', async () => {
      const p = await local({ local: on('bolt.io') });
      await click('#spTab-page');
      await filed(p);
      expect(calls(p)).toBe(1);
      await click('#spTab-local');
      expect(calls(p)).toBe(2);
      expect(text('.sp-dir')).toContain('Citation: active');
      await click('#spTab-page');
      await click('#spTab-local');
      expect(calls(p)).toBe(2);
    });
    it('does not keep a list that was on its way when it was filed', async () => {
      const p = await local({ local: on('bolt.io') });
      let old;
      p.ct.citations.mockImplementation(() => new Promise((r) => { old = r; }));
      await click('#spSec-campaigns');
      await click('#spSec-citations');
      await click('#spTab-page');
      await filed(p);
      old([]);
      await settle();
      expect(globalThis.SBWLocalLegacy.citations('b3').list).toBeUndefined();
      await click('#spTab-local');
      expect(text('.sp-dir')).toContain('Citation: active');
    });
    it('for another business, or from anyone but our own pages, changes nothing', async () => {
      const p = await local({ local: on('bolt.io') });
      await filed(p, 'b1');
      await filed(p, 'b3', { id: 'another', url: OURS.url });
      await filed(p, 'b3', { id: 'ourid', url: 'https://yelp.com/', tab: { id: 7 } });
      expect(calls(p)).toBe(1);
      expect(text('.sp-dir')).toContain('No citation saved');
    });
  });

  it('a campaign that ends while CITATIONS shows reloads the list, and still says how it ended', async () => {
    const p = await local({ local: on('bolt.io') });
    let done;
    p.ct.trigger.mockImplementation(() => new Promise((r) => { done = r; }));
    await click('#spSec-campaigns');
    await click('#spRun');
    await click('#spSec-citations');
    const before = p.ct.citations.mock.calls.length;
    done({ status: 'completed' });
    await settle();
    expect(p.ct.citations).toHaveBeenCalledTimes(before + 1);
    expect(text('#spFootStat')).toBe('Campaign complete');
  });

  it('a run button drawn for one business sends nothing once another is acted on', async () => {
    const p = await local({ local: on('acme.com', { 'acme.com': 'b1' }) });
    await click('#spSec-campaigns');
    const drawnForNorth = $('#spRun');
    await p.frame.changeWorkingOn((s) => globalThis.SBWWorkingOn.setLocation(s, 'acme.com', 'b2'));
    await settle();
    expect($('#spRun')).not.toBe(drawnForNorth);
    drawnForNorth.click();
    await settle();
    expect(p.ct.trigger).not.toHaveBeenCalled();
    await click('#spRun');
    expect(p.ct.trigger.mock.calls).toEqual([['b2']]);
  });

  it('acts on no site until every list has answered', async () => {
    let answer;
    const p = await local({ local: VALID, businesses: [BOLT], sitesAnswer: new Promise((r) => { answer = r; }) });
    expect(p.frame.spCtx()).toMatchObject({ site: 'bolt.io', siteSettled: false });
    expect(text('#spBody')).toBe('Loading…');
    await click('#spSec-campaigns');
    expect($('#spRun')).toBeNull();
    answer({ ok: true, sites: ['tracked.com'] });
    await settle();
    expect(text('#spBody')).toContain('NO SITE CHOSEN');
    expect(acted(p)).toEqual([]);
  });

  it('BUSINESSES rows are buttons, the one in use marked in words too', async () => {
    await local({ local: on('acme.com', { 'acme.com': 'b1' }) });
    await click('#spSec-businesses');
    const rows = [...document.querySelectorAll('#spBody .sp-row')];
    expect(rows.map((r) => r.tagName)).toEqual(['BUTTON', 'BUTTON', 'BUTTON']);
    const marked = () => rows.filter((r) => r.getAttribute('aria-current') === 'true').map((r) => r.dataset.id);
    const worded = () => rows.filter((r) => !r.querySelector('.sp-row-mark').hidden).map((r) => r.dataset.id);
    expect(marked()).toEqual(['b1']);
    expect(worded()).toEqual(['b1']);
    rows[2].focus();
    await click('.sp-row[data-id="b2"]');
    expect(marked()).toEqual(['b2']);
    expect(worded()).toEqual(['b2']);
    expect(document.activeElement).toBe(rows[2]);
  });

  it('a key that is rejected signs LOCAL out', async () => {
    const p = await local({ local: on('bolt.io') });
    p.data.sbwKeyStatus = 'invalid';
    p.ev.changed.fire({ sbwKeyStatus: { newValue: 'invalid' } }, 'local');
    await settle();
    expect(text('#spBody')).toContain('NOT CONNECTED');
    expect(hidden('#spExport')).toBe(true);
    expect(text('.sp-dir')).toBe('Yelp');
  });
});

const ACME = { sbwWorkingOn: { site: 'acme.com', pinned: false, locations: {} } };
const saved = (id, over = {}) => ({
  id, url: `https://${id}.example/p`, title: `Page ${id}`, host: `${id}.example`, kinds: ['competitor'], note: '',
  site: 'acme.com', savedAt: 1000, updatedAt: 1000, ...over
});
const type = (value) => {
  $('#soNote').value = value;
  $('#soNote').dispatchEvent(new Event('input', { bubbles: true }));
};
const kinds = () => [...document.querySelectorAll('#soForm [name="kind"]')].filter((b) => b.checked).map((b) => b.value);
const rows = () => [...document.querySelectorAll('#wkBody .wk-row')].map((r) => r.dataset.id);

describe('Save opportunity', () => {
  const start = (over = {}) => open({ url: 'https://rival.example/pricing#top', ...over, local: { ...typed('acme.com', 'b.com'), ...ACME, ...over.local } });

  it('is on every tab, and off with a reason where there is no page', async () => {
    const p = await start();
    for (const t of ['page', 'search', 'local', 'work']) {
      await click(`#spTab-${t}`);
      expect($('#spSave').disabled, t).toBe(false);
    }
    await p.go('chrome://newtab/');
    expect($('#spSave').disabled).toBe(true);
    expect($('#spSave').title).toBe('Open an http or https page to save it.');
  });

  it('opens a form for the page and the site, reads nothing from the page, and stores only on Save', async () => {
    const p = await start();
    const sent = p.io.sent.length;
    await click('#spSave');
    expect(text('.so-url')).toBe('https://rival.example/pricing#top');
    expect(text('.so-site')).toBe('For acme.com');
    expect($('#soSave').disabled).toBe(true);
    expect(text('#soWhy')).toBe('Choose at least one kind.');
    await click('#soForm [value="competitor"]');
    expect($('#soSave').disabled).toBe(false);
    expect(text('#soWhy')).toBe('');
    type('Cheaper plans');
    expect(text('#soCount')).toBe('13 of 500');
    expect(chrome.scripting.executeScript).not.toHaveBeenCalled();
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
    expect(p.io.sent.length).toBe(sent);
    expect(p.sets('sbwOpportunities')).toEqual([]);
    await click('#soSave');
    expect($('#spForm').hidden).toBe(true);
    expect(p.sets('sbwOpportunities')).toHaveLength(1);
    const [entry] = p.data.sbwOpportunities;
    expect(entry).toMatchObject({ url: 'https://rival.example/pricing#top', title: 'A page', host: 'rival.example', kinds: ['competitor'], note: 'Cheaper plans', site: 'acme.com' });
    expect(Object.keys(entry).sort()).toEqual(['host', 'id', 'kinds', 'note', 'savedAt', 'site', 'title', 'updatedAt', 'url']);
    expect(document.activeElement.id).toBe('spSave');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('takes the title the page has at the click', async () => {
    const p = await start();
    p.io.tab = { ...p.io.tab, title: 'A later title' };
    p.ev.updated.fire(7, { title: 'A later title' }, p.io.tab);
    await click('#spSave');
    expect(text('.so-title')).toBe('A later title');
  });

  it('Cancel stores nothing', async () => {
    const p = await start();
    await click('#spSave');
    await click('#soForm [value="prospect"]');
    await click('#soForm [data-do="cancel"]');
    expect($('#spForm').hidden).toBe(true);
    expect(p.sets('sbwOpportunities')).toEqual([]);
  });

  it('keeps its page and what was typed when the tab moves', async () => {
    const p = await start();
    await click('#spSave');
    await click('#soForm [value="reference"]');
    type('Half a thought');
    const note = $('#soNote');
    await p.go('https://elsewhere.example/');
    await choose('b.com');
    p.ev.changed.fire({ sbwOpportunities: { newValue: [] } }, 'local');
    await settle();
    expect($('#soNote')).toBe(note);
    expect(note.value).toBe('Half a thought');
    expect(text('#soMoved')).toBe('You have moved to another page. This saves the page above.');
    await click('#spSave'); // the open form comes first
    expect($('#soNote')).toBe(note);
    await click('#soSave');
    expect(p.data.sbwOpportunities[0]).toMatchObject({ url: 'https://rival.example/pricing#top', site: 'acme.com', note: 'Half a thought' });
    expect(p.data.sbwOpportunities).toHaveLength(1);
  });

  it('says "moved" only while another page shows', async () => {
    const p = await start();
    await click('#spSave');
    await p.go('https://elsewhere.example/');
    expect($('#soMoved').hidden).toBe(false);
    await p.go('https://rival.example/pricing');
    expect($('#soMoved').hidden).toBe(true);
  });

  it('starts a directory page as a citation opportunity', async () => {
    await start({ url: 'https://www.yelp.com/biz/acme' });
    await click('#spSave');
    expect(kinds()).toEqual(['citation']);
  });

  it('saves with no site when none is chosen', async () => {
    const p = await open();
    await click('#spSave');
    expect(text('.so-site')).toBe('No site');
    await click('#soForm [value="prospect"]');
    await click('#soSave');
    expect(p.data.sbwOpportunities[0].site).toBeNull();
    await click('#spTab-work');
    expect(text('#wkBody')).toContain('No site');
    expect(rows()).toHaveLength(1);
  });

  it('waits for the site lists before it takes a site', async () => {
    let answer;
    const p = await open({ key: KEY, local: VALID, sitesAnswer: new Promise((r) => { answer = r; }) });
    expect($('#spSave').disabled).toBe(true);
    expect($('#spSave').title).toBe('Your sites are still loading.');
    answer({ ok: true, sites: ['tracked.com'] });
    await settle();
    expect(p.frame.spCtx().site).toBeNull();
    expect($('#spSave').disabled).toBe(false);
  });

  it('the same page and site open the saved entry, and leave one', async () => {
    const p = await start();
    await click('#spSave');
    await click('#soForm [value="competitor"]');
    type('First');
    await click('#soSave');
    const { id } = p.data.sbwOpportunities[0];
    await click('#spSave');
    expect(kinds()).toEqual(['competitor']);
    expect($('#soNote').value).toBe('First');
    type('Second');
    await click('#soSave');
    expect(p.data.sbwOpportunities).toHaveLength(1);
    expect(p.data.sbwOpportunities[0]).toMatchObject({ id, note: 'Second' });
  });

  it('two saves at once lose neither', async () => {
    const p = await start();
    const { changeSaved } = await import('../../extension/src/sidepanel/save-opportunity.js');
    const add = (url) => changeSaved((list) => globalThis.SBWOpportunities.upsert(list, { url, kinds: ['prospect'] }, 1));
    await Promise.all([add('https://one.example/'), add('https://two.example/')]);
    expect(p.data.sbwOpportunities).toHaveLength(2);
  });

  it('a refused write keeps the form and its text', async () => {
    const p = await start();
    await click('#spSave');
    await click('#soForm [value="competitor"]');
    type('Keep me');
    p.io.failSet = true;
    await click('#soSave');
    expect(text('#soError')).toBe("Could not save. This browser's storage is full.");
    expect(document.activeElement.id).toBe('soSave');
    expect($('#soNote').value).toBe('Keep me');
    expect($('#soSave').disabled).toBe(false);
    p.io.failSet = false;
    await click('#soSave');
    expect(p.data.sbwOpportunities[0].note).toBe('Keep me');
  });

  it('Escape closes it, as Cancel does', async () => {
    const p = await start();
    await click('#spSave');
    type('Never mind');
    $('#soNote').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect($('#spForm').hidden).toBe(true);
    expect(p.sets('sbwOpportunities')).toEqual([]);
  });

  it('an entry deleted meanwhile comes back only on a second Save', async () => {
    const p = await start({ local: { sbwOpportunities: [saved('a'), saved('b')] } });
    await click('#spTab-work');
    await click('[data-id="a"] [data-do="edit"]');
    type('Still want this');
    p.data.sbwOpportunities = [saved('b')];
    await click('#soSave');
    expect(text('#soError')).toBe('This entry was deleted. Save again to keep it.');
    expect(p.sets('sbwOpportunities')).toEqual([]);
    await click('#soSave');
    expect(p.data.sbwOpportunities.map((e) => e.note)).toEqual(['', 'Still want this']);
  });

  it('an entry made meanwhile for the same page is replaced only on a second Save', async () => {
    const p = await start();
    await click('#spSave');
    await click('#soForm [value="competitor"]');
    type('Mine');
    const other = saved('z', { url: 'https://rival.example/pricing', note: 'Theirs' });
    p.data.sbwOpportunities = [other];
    await click('#soSave');
    expect(text('#soError')).toContain('Save again to replace');
    expect(p.data.sbwOpportunities).toEqual([other]);
    p.data.sbwOpportunities = [{ ...other, note: 'Theirs, later', updatedAt: 2000 }];
    await click('#soSave'); // it changed again: a new question
    expect(p.data.sbwOpportunities[0].note).toBe('Theirs, later');
    await click('#soSave');
    expect(p.data.sbwOpportunities).toHaveLength(1);
    expect(p.data.sbwOpportunities[0]).toMatchObject({ id: 'z', note: 'Mine' });
  });

  it('a full list says so', async () => {
    const p = await start({ local: { sbwOpportunities: Array.from({ length: 1000 }, (_, i) => saved('x' + i)) } });
    await click('#spSave');
    await click('#soForm [value="competitor"]');
    await click('#soSave');
    expect(text('#soError')).toBe('You have 1,000 saved opportunities. Delete some to save more.');
    expect(p.sets('sbwOpportunities')).toEqual([]);
  });

  it('a failed read never leads to a save', async () => {
    const UNREAD = 'Saved opportunities could not be read. Nothing was changed.';
    const p = await start({ local: { sbwOpportunities: [saved('a')] } });
    p.io.failSaved = true;
    await click('#spSave');
    expect($('#spForm').hidden).toBe(true);
    expect(text('#spNotice')).toBe(UNREAD);
    p.io.failSaved = false;
    await click('#spSave');
    expect($('#spNotice').hidden).toBe(true);
    await click('#soForm [value="competitor"]');
    p.io.failSaved = true;
    await click('#soSave');
    expect(text('#soError')).toBe(UNREAD);
    await click('#spTab-work');
    expect(text('#wkBody')).toContain(UNREAD);
    expect(p.sets('sbwOpportunities')).toEqual([]);
    expect(p.data.sbwOpportunities).toHaveLength(1);
  });
});

describe('WORK', () => {
  const LIST = [
    saved('a'), saved('b', { savedAt: 3000, kinds: ['link_target'], note: '=1+1' }),
    saved('c', { site: 'b.com' }), saved('d', { site: null })
  ];
  const LINKS = { funnel: { prospects_total: 2 } };
  const work = async (over = {}) => {
    const p = await open({ ...over, local: { ...typed('acme.com', 'b.com'), ...ACME, sbwOpportunities: LIST, ...over.local } });
    await click('#spTab-work');
    return p;
  };
  const signedIn = (over = {}) => work({ key: KEY, links: LINKS, ...over, local: { ...VALID, ...over.local } });
  const subs = () => [...document.querySelectorAll('#wkTabs [role="tab"]')].map((b) => b.textContent);

  const downloads = () => {
    const got = {};
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b) => { got.blob = b; return 'blob:x'; }, revokeObjectURL: () => {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { got.name = this.download; });
    return got;
  };
  const exported = async () => {
    const got = downloads();
    await click('#wkExport');
    const { blob, name } = got;
    const csv = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(blob); });
    return { name, lines: csv.replace('\ufeff', '').trim().split('\r\n') };
  };
  const views = () => [...document.querySelectorAll('#wkBody [data-view]')].map((b) => b.textContent);
  const inStore = (p, id) => p.data.sbwOpportunities.find((e) => e.id === id);

  describe('entries outside the working site', () => {
    it('no-site ones can be listed, edited, exported and deleted once a site is chosen', async () => {
      const p = await work();
      expect(views()).toEqual(['acme.com (2)', 'No site (1)', 'Other sites (1)']);
      await click('[data-view="none"]');
      expect(rows()).toEqual(['d']);
      expect(p.writes()).toEqual([]);
      expect(p.sets('sbwOpportunities')).toEqual([]);
      const { lines, name } = await exported();
      expect(lines.slice(1).map((l) => l.split(',').slice(0, 2))).toEqual([['', 'https://d.example/p']]);
      expect(name).toMatch(/^opportunities-no-site-/);
      await click('[data-id="d"] [data-do="edit"]');
      expect(text('.so-site')).toBe('No site');
      type('Edited');
      await click('#soSave');
      expect(inStore(p, 'd')).toMatchObject({ note: 'Edited', site: null });
      expect(rows()).toEqual(['d']);
      await click('[data-id="d"] [data-do="delete"]');
      await click('[data-id="d"] [data-do="delete"]');
      expect(inStore(p, 'd')).toBeUndefined();
      expect(rows()).toEqual(['b', 'a']);
      expect(views()).toEqual(['acme.com (2)', 'Other sites (1)']);
    });

    it('those of other sites likewise, each with its site', async () => {
      const p = await work();
      await click('[data-view="other"]');
      expect(rows()).toEqual(['c']);
      expect(text('[data-id="c"] .wk-for')).toBe('For b.com');
      expect($('[data-do="move"]')).toBeNull();
      const { lines, name } = await exported();
      expect(lines.slice(1).map((l) => l.split(',')[0])).toEqual(['b.com']);
      expect(name).toMatch(/^opportunities-other-sites-/);
      await click('[data-id="c"] [data-do="edit"]');
      type('Edited');
      await click('#soSave');
      expect(inStore(p, 'c')).toMatchObject({ note: 'Edited', site: 'b.com' });
      await click('[data-id="c"] [data-do="delete"]');
      await click('[data-id="c"] [data-do="delete"]');
      expect(inStore(p, 'c')).toBeUndefined();
      expect(p.writes()).toEqual([]);
    });

    it('a no-site entry moves to the working site, unless the page is saved there', async () => {
      const twin = saved('t', { url: 'https://a.example/p#x', site: null, note: 'Twin' });
      const p = await work({ local: { sbwOpportunities: [...LIST, twin] } });
      await click('[data-view="none"]');
      await click('[data-id="d"] [data-do="move"]');
      expect(inStore(p, 'd')).toMatchObject({ site: 'acme.com', savedAt: 1000 });
      expect(rows()).toEqual(['t']);
      const before = structuredClone(p.data.sbwOpportunities);
      await click('[data-id="t"] [data-do="move"]');
      expect(p.data.sbwOpportunities).toEqual(before);
      expect(text('#spNotice')).toBe('This page is already saved for acme.com. Nothing was moved.');
    });
  });

  it('a held key does not confirm a delete', async () => {
    await work();
    await click('[data-id="a"] [data-do="delete"]');
    const press = (repeat) => {
      const e = new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true });
      $('[data-id="a"] [data-do="delete"]').dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect([press(true), press(false)]).toEqual([true, false]);
  });

  it('lists the working site\'s entries, by kind, and follows the site and the stored list', async () => {
    const p = await work();
    expect(rows()).toEqual(['b', 'a']);
    $('#wkBody [data-kind="link_target"]').focus();
    await click('#wkBody [data-kind="link_target"]');
    expect(rows()).toEqual(['b']);
    expect(document.activeElement).toBe($('#wkBody [data-kind="link_target"]'));
    await choose('b.com');
    expect(rows()).toEqual(['c']);
    p.data.sbwOpportunities = [...LIST, saved('e', { site: 'b.com' })];
    p.ev.changed.fire({ sbwOpportunities: { newValue: p.data.sbwOpportunities } }, 'local');
    await settle();
    expect(rows()).toEqual(['e', 'c']);
  });

  it('Edit opens the entry, whatever page shows', async () => {
    const p = await work();
    await click('[data-id="a"] [data-do="edit"]');
    expect(text('.so-url')).toBe('https://a.example/p');
    expect($('#soMoved').hidden).toBe(true);
    type('Edited');
    await click('[data-id="b"] [data-do="edit"]'); // typed text is not thrown away
    expect($('#soNote').value).toBe('Edited');
    await click('#soSave');
    expect(p.data.sbwOpportunities.find((e) => e.id === 'a')).toMatchObject({ note: 'Edited', title: 'Page a', savedAt: 1000 });
    expect(p.data.sbwOpportunities).toHaveLength(4);
  });

  it('Delete needs the second click, in the list and in the form', async () => {
    const p = await work();
    await click('[data-id="a"] [data-do="delete"]');
    expect(p.sets('sbwOpportunities')).toEqual([]);
    expect(text('[data-id="a"] [data-do="delete"]')).toBe('Confirm delete');
    await click('[data-id="a"] [data-do="delete"]');
    expect(p.data.sbwOpportunities.map((e) => e.id)).toEqual(['b', 'c', 'd']);
    expect(rows()).toEqual(['b']);
    await click('[data-id="b"] [data-do="edit"]');
    await click('#soForm [data-do="delete"]');
    expect(p.data.sbwOpportunities).toHaveLength(3);
    await click('#soForm [data-do="delete"]');
    expect(p.data.sbwOpportunities.map((e) => e.id)).toEqual(['c', 'd']);
    expect($('#spForm').hidden).toBe(true);
    expect(text('#wkBody')).toContain('Nothing saved for this site yet.');
  });

  it('a page load in the tab leaves the list, and a half-made delete, as they are', async () => {
    const p = await work();
    const row = $('[data-id="a"]');
    await click('[data-id="a"] [data-do="delete"]');
    await p.go('https://third.example/');
    expect($('[data-id="a"]')).toBe(row);
    expect(text('[data-id="a"] [data-do="delete"]')).toBe('Confirm delete');
    $('[data-id="a"] [data-do="edit"]').focus();
    expect(text('[data-id="a"] [data-do="delete"]')).toBe('Delete');
    expect(p.data.sbwOpportunities).toHaveLength(4);
  });

  it('a delete that could not be stored keeps the row and says so', async () => {
    const p = await work();
    p.io.failSet = true;
    await click('[data-id="a"] [data-do="delete"]');
    await click('[data-id="a"] [data-do="delete"]');
    expect(rows()).toEqual(['b', 'a']);
    expect(text('#spNotice')).toBe('Could not delete. Try again.');
  });

  it('exports the site\'s entries, all kinds, with no cell that runs as a formula', async () => {
    await work({ local: { sbwOpportunities: [...LIST, saved('f', { title: '=1+1', savedAt: 9000 })] } });
    await click('#wkBody [data-kind="link_target"]');
    const { lines, name } = await exported();
    expect(lines[0]).toBe('Site,Address,Title,Kinds,Note,Saved');
    expect(lines.slice(1).map((l) => l.split(',')[2])).toEqual(["'=1+1", 'Page b', 'Page a']);
    expect(lines[2]).toContain("'=1+1");
    expect(name).toMatch(/^opportunities-acme\.com-.*\.csv$/);
  });

  it('AUDITS lists the last pages analyzed, and asks no one', async () => {
    const cap = (url, score) => ({ url, capturedAt: '2026-01-05T12:00:00Z', seoScore: { score, issues: ['Missing H1'] } });
    await work({ local: { capture_1: cap('https://a.com/x', 61), capture_2: cap('https://a.com/y', 80) } });
    await click('#wkTab-audits');
    expect(document.querySelectorAll('.wk-audit')).toHaveLength(2);
    expect(text('#wkBody')).toContain('Missing H1');
    expect($('#wkExport').hidden).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('moves between its sub-tabs with the arrow keys', async () => {
    await work();
    $('#wkTab-saved').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(document.activeElement.id).toBe('wkTab-audits');
    expect($('#wkBody').getAttribute('aria-labelledby')).toBe('wkTab-audits');
    expect(tab()).toBe('work');
  });

  describe('LINKS', () => {
    it('shows for an account with Link Building data, asked once and kept ten minutes', async () => {
      const p = await signedIn();
      expect(subs()).toEqual(['SAVED', 'AUDITS', 'LINKS']);
      expect(p.session.sbwHasLinks).toEqual({ has: true, at: expect.any(Number) });
      await click('#spTab-page');
      await click('#spTab-work');
      await p.go('https://third.example/');
      expect(p.lb.results).toHaveBeenCalledTimes(1);
      const q = await signedIn({ session: p.session });
      expect(subs()).toContain('LINKS');
      expect(q.lb.results).not.toHaveBeenCalled();
      const old = await signedIn({ session: { sbwHasLinks: { has: true, at: Date.now() - 11 * 60000 } }, links: {} });
      expect(old.lb.results).toHaveBeenCalledTimes(1);
      expect(subs()).toEqual(['SAVED', 'AUDITS']);
    });

    it('is absent without data, and a failure is asked again next time', async () => {
      const p = await signedIn({ links: {} });
      expect(subs()).toEqual(['SAVED', 'AUDITS']);
      expect(p.session.sbwHasLinks.has).toBe(false);
      const q = await open({ key: KEY, local: { ...VALID, ...ACME } });
      q.lb.results.mockImplementation(async () => ({ ok: false, code: 'network' }));
      await click('#spTab-work');
      expect(q.session.sbwHasLinks).toBeUndefined();
      q.lb.results.mockImplementation(async () => ({ ok: true, data: LINKS }));
      await click('#spTab-page');
      await click('#spTab-work');
      expect(subs()).toContain('LINKS');
    });

    it('holds outlets, pitches and results, and leaves LOCAL\'s view alone', async () => {
      const p = await signedIn({ url: 'https://yelp.com/biz/acme' });
      await click('#spTab-local');
      let done;
      p.ct.trigger.mockImplementation(() => new Promise((r) => { done = r; }));
      await click('#spSec-campaigns');
      await click('#spRun');
      await click('#spTab-work');
      await click('#wkTab-links');
      expect(text('#lkBody')).toContain('news.example');
      expect($('#wkFoot').hidden).toBe(true);
      await click('#lkSec-pitches');
      expect(text('#lkBody')).toContain('NO PITCHES');
      await click('#lkSec-results');
      expect(text('#lkBody')).toContain('Prospects2');
      done({ status: 'completed' });
      await settle();
      expect(text('#lkFootStat')).toBe('2 prospects tracked');
      await click('#spTab-local');
      expect(text('#spFootStat')).toBe('Campaign complete');
      await click('#spTab-work');
      expect(text('#lkBody')).toContain('Prospects2');
    });

    it('one question while its answer is on the way, also across tabs', async () => {
      const p = await open({ key: KEY, local: { ...VALID, ...ACME } });
      let answer;
      p.lb.results.mockImplementation(() => new Promise((r) => { answer = r; }));
      for (const t of ['work', 'page', 'work']) await click(`#spTab-${t}`);
      expect(p.lb.results).toHaveBeenCalledTimes(1);
      answer({ ok: true, data: LINKS });
      await settle();
      expect(subs()).toContain('LINKS');
    });

    it('an answer for the last key is neither shown nor kept', async () => {
      const p = await open({ key: KEY, local: { ...VALID, ...ACME } });
      const answers = [];
      p.lb.results.mockImplementation(() => new Promise((r) => { answers.push(r); }));
      await click('#spTab-work');
      p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
      await settle();
      answers[0]({ ok: true, data: LINKS });
      await settle();
      expect(subs()).toEqual(['SAVED', 'AUDITS']);
      expect(p.session.sbwHasLinks).toBeUndefined();
      answers[1]({ ok: true, data: {} });
      await settle();
      expect(p.session.sbwHasLinks.has).toBe(false);
    });

    it('goes when the key is rejected or changed', async () => {
      const p = await signedIn();
      await click('#wkTab-links');
      p.data.sbwKeyStatus = 'invalid';
      p.ev.changed.fire({ sbwKeyStatus: { newValue: 'invalid' } }, 'local');
      await settle();
      expect(subs()).toEqual(['SAVED', 'AUDITS']);
      expect(rows()).toEqual(['b', 'a']);
      const q = await signedIn();
      q.lb.results.mockImplementation(async () => ({ ok: true, data: {} }));
      q.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
      await settle();
      expect(q.lb.results).toHaveBeenCalledTimes(2);
      expect(subs()).toEqual(['SAVED', 'AUDITS']);
    });

    it('"Add as outlet" sends the saved address once, on its click', async () => {
      const p = await signedIn();
      expect(document.querySelectorAll('[data-do="outlet"]')).toHaveLength(1);
      expect(p.lb.addOutlet).not.toHaveBeenCalled();
      let answer;
      p.lb.addOutlet.mockImplementation(() => new Promise((r) => { answer = r; }));
      const b = $('[data-id="b"] [data-do="outlet"]');
      b.click();
      b.click();
      await settle();
      expect(p.lb.addOutlet.mock.calls).toEqual([[{ url: 'https://b.example/p', name: 'Page b', status: 'candidate' }]]);
      answer({ ok: true, status: 201, data: { created: true, status: 'candidate' } });
      await settle();
      expect(text('#spNotice')).toBe('Page b: Added as outlet (candidate)');
      expect(text('[data-id="b"] [data-do="outlet"]')).toBe('Added as outlet');
      await click('[data-id="b"] [data-do="outlet"]');
      await click('#spTab-page');
      await click('#spTab-work');
      expect(text('[data-id="b"] [data-do="outlet"]')).toBe('Added as outlet');
      expect(p.lb.addOutlet).toHaveBeenCalledTimes(1);
    });

    it('"Add as outlet" is there with no records yet, and the first one brings LINKS', async () => {
      const p = await signedIn({ links: {} });
      expect(subs()).toEqual(['SAVED', 'AUDITS']);
      await click('[data-id="b"] [data-do="outlet"]');
      expect(subs()).toEqual(['SAVED', 'AUDITS', 'LINKS']);
      expect(p.session.sbwHasLinks).toEqual({ has: true, at: expect.any(Number) });
    });

    it('an answer from before the first outlet does not take LINKS away again', async () => {
      const p = await open({ key: KEY, local: { ...VALID, ...ACME, sbwOpportunities: LIST } });
      let answer;
      p.lb.results.mockImplementation(() => new Promise((r) => { answer = r; }));
      await click('#spTab-work');
      await click('[data-id="b"] [data-do="outlet"]');
      answer({ ok: true, data: {} });
      await settle();
      expect(subs()).toContain('LINKS');
      expect(p.session.sbwHasLinks.has).toBe(true);
    });

    it('it is not there after a 403, also from the session, or signed out; the entry says why', async () => {
      const p = await open({ key: KEY, local: { ...VALID, ...ACME, sbwOpportunities: LIST } });
      p.lb.results.mockImplementation(async () => ({ ok: false, status: 403, code: 'forbidden' }));
      await click('#spTab-work');
      const denied = () => {
        expect($('[data-do="outlet"]')).toBeNull();
        expect(text('.wk-outlet-note')).toContain('lacks the link-building scope');
        expect($('#wkLinksFail').hidden).toBe(true);
      };
      denied();
      const again = await signedIn({ session: p.session });
      expect(again.lb.results).not.toHaveBeenCalled();
      denied();
      await work();
      expect($('[data-do="outlet"]')).toBeNull();
      expect(text('.wk-outlet-note')).toContain('Connect your SEO Bandwagon account');
    });

    it('a send that fails after WORK was left is still reported', async () => {
      const p = await signedIn();
      const lost = vi.fn();
      process.on('unhandledRejection', lost);
      let answer;
      p.lb.addOutlet.mockImplementation(() => new Promise((ok, no) => { answer = { ok, no }; }));
      await click('[data-id="b"] [data-do="outlet"]');
      await click('#spTab-page');
      answer.ok({ ok: false, status: 503, code: 'unavailable' });
      await settle();
      expect(text('#spNotice')).toBe('Page b: SEO Bandwagon is temporarily unavailable');
      await click('#spTab-work');
      expect(text('[data-id="b"] [data-do="outlet"]')).toBe('Add as outlet');
      await click('[data-id="b"] [data-do="outlet"]');
      await click('#spTab-page');
      answer.no(new Error('storage'));
      await settle();
      expect(text('#spNotice')).toBe('Page b: Something went wrong');
      process.off('unhandledRejection', lost);
      expect(lost).not.toHaveBeenCalled();
    });

    it('an export that ends after WORK was left does no harm', async () => {
      const p = await work();
      const lost = vi.fn();
      process.on('unhandledRejection', lost);
      let go;
      const get = chrome.storage.local.get.getMockImplementation();
      chrome.storage.local.get.mockImplementation(async (k) => { if (k === 'sbwOpportunities') await new Promise((r) => { go = r; }); return get(k); });
      const got = downloads();
      await click('#wkExport');
      await click('#spTab-page');
      go();
      await settle();
      expect(got.name).toMatch(/^opportunities-acme/);
      process.off('unhandledRejection', lost);
      expect(lost).not.toHaveBeenCalled();
      expect(p.data.sbwOpportunities).toHaveLength(4);
    });

    it('a failed question says so, and asks once more on a click', async () => {
      const p = await open({ key: KEY, local: { ...VALID, ...ACME } });
      p.lb.results.mockImplementation(async () => ({ ok: false, code: 'network' }));
      await click('#spTab-work');
      expect($('#wkLinksFail').hidden).toBe(false);
      expect(text('#wkLinksFail')).toBe('Link building could not be loaded. Try again');
      p.lb.results.mockImplementation(async () => ({ ok: true, data: LINKS }));
      await click('#wkLinksRetry');
      expect(p.lb.results).toHaveBeenCalledTimes(2);
      expect($('#wkLinksFail').hidden).toBe(true);
      expect(subs()).toContain('LINKS');
    });
  });
});
