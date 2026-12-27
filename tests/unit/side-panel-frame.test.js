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

async function open({ url = 'https://other.example/a', local = {}, key = '', cached = null, businesses = BIZ, sites = [], allUrls = true } = {}) {
  vi.resetModules();
  const data = { ...local };
  const ev = { changed: event(), activated: event(), updated: event() };
  const io = { failGet: false, failSet: false, cached, sent: [], tab: { id: 7, windowId: 1, url, title: 'A page' } };
  const pick = (k) => (k === null ? { ...data } : Object.fromEntries([].concat(k).filter((n) => n in data).map((n) => [n, data[n]])));
  const write = vi.fn(async (items) => {
    if (io.failSet) throw new Error('QUOTA_BYTES');
    const changes = Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { oldValue: data[k], newValue: v }]));
    Object.assign(data, items);
    ev.changed.fire(changes, 'local');
  });
  vi.stubGlobal('chrome', {
    runtime: {
      getManifest: () => ({ version: '9.9.9' }),
      openOptionsPage: vi.fn(),
      sendMessage: vi.fn(async (m) => {
        io.sent.push(m.action);
        if (m.action === 'getCachedAnalysis') return io.cached ? { hit: true, data: io.cached } : { hit: false };
        if (m.action === 'accountSites') return { ok: true, sites };
        return undefined;
      })
    },
    storage: {
      local: {
        get: vi.fn(async (k) => { if (io.failGet && k === 'sbwWorkingOn') throw new Error('io'); return pick(k); }),
        set: write, remove: vi.fn(async (k) => { [].concat(k).forEach((n) => delete data[n]); })
      },
      sync: { get: (d, cb) => cb({ ...d, apiKey: io.key }) },
      onChanged: ev.changed
    },
    tabs: { query: vi.fn(async () => [io.tab]), sendMessage: vi.fn(async () => PAGE), onActivated: ev.activated, onUpdated: ev.updated },
    scripting: { executeScript: vi.fn(async () => {}) },
    permissions: { contains: vi.fn(async () => allUrls), request: vi.fn(async () => true) }
  });
  io.key = key;
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('no network in this test'); }));

  document.body.innerHTML = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, '');
  for (const s of scripts.filter((x) => !x.module)) {
    const src = fs.readFileSync(path.resolve(DIR, s.src), 'utf8');
    // A classic script's functions are globals; the page's own `let`s are not
    // shared between two starts here.
    new Function(src + (s.src.endsWith('directory-matcher.js') ? ';globalThis.matchDirectory = matchDirectory;' : ''))();
  }
  const ask = vi.spyOn(globalThis.SBW.ct, 'businesses').mockImplementation(async () => businesses);
  vi.spyOn(globalThis.SBW.ct, 'stats').mockImplementation(async () => ({ total_citations: 1, avg_nap_score: 0.9 }));
  vi.spyOn(globalThis.SBW, 'verifyKey').mockImplementation(async () => ({ ok: true, code: 'ok', data: { email: 'k@example.com' } }));
  const frame = await import('../../extension/src/sidepanel/frame.js');
  await settle();
  const go = async (to, id = io.tab.id) => {
    io.tab = { ...io.tab, id, url: to };
    if (id !== 7) ev.activated.fire({ tabId: id, windowId: 1 });
    else ev.updated.fire(id, { url: to }, io.tab);
    await settle();
  };
  return { io, data, ev, frame, ask, go, writes: () => write.mock.calls.filter(([i]) => 'sbwWorkingOn' in i).map(([i]) => i.sbwWorkingOn) };
}

const click = async (sel) => { $(sel).click(); await settle(); };
const tab = () => $('#spTabs [aria-selected="true"]').dataset.tab;
const choose = async (site) => {
  const s = $('#spContext select');
  s.value = site;
  s.dispatchEvent(new Event('change', { bubbles: true }));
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

describe('signed out', () => {
  it('has the header and PAGE, reads nothing from the page and stores nothing', async () => {
    const p = await open();
    expect(text('#spContext')).toContain('Working on No site chosen Add your site');
    expect(text('#spContext')).toContain('Viewing other.example/a Other site');
    expect(tab()).toBe('page');
    expect(text('.pg-scan')).toContain("Scanning keeps this page's analysis in this browser only.");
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

  it('LOCAL asks for the account, and says so per mode', async () => {
    await open();
    await click('#spTab-local');
    expect(text('#spPanel')).toContain('NOT CONNECTED');
    await click('#spModeNav [data-mode="links"]');
    expect(text('#spBody')).toContain('link-building outlets and pitches');
    await click('#spTab-work');
    expect(text('#spPanel')).toBe('Saved opportunities and audits arrive in this panel soon.');
  });

  it('LOCAL picks up a connection made meanwhile', async () => {
    const p = await open({ url: 'https://yelp.com/biz/acme' });
    expect(text('#spBody')).toContain('NOT CONNECTED');
    p.io.key = KEY;
    Object.assign(p.data, VALID);
    p.ev.changed.fire({ apiKey: { newValue: KEY } }, 'sync');
    await settle();
    expect(text('#spBody')).toContain('Acme');
    expect(text('#spContext .sp-ctx-site')).toBe('acme.com');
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
    expect(tab()).toBe('page');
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
    expect(tab()).toBe('local');
    expect(document.activeElement.id).toBe('spTab-local');
    expect($('#spPanel').getAttribute('aria-labelledby')).toBe('spTab-local');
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
    expect(text('#spPanel')).toContain('arrive in this panel soon');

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

describe('Working on', () => {
  it('lists the account, the typed and the business sites, with one request for the businesses', async () => {
    const p = await open({ url: 'https://yelp.com/biz/acme', key: KEY, local: { ...VALID, ...typed('typed.com') }, sites: ['tracked.com'] });
    expect([...document.querySelectorAll('#spContext option')].map((o) => o.value)).toEqual(['', 'tracked.com', 'typed.com', 'acme.com']);
    expect(tab()).toBe('local');
    expect(text('#spBody')).toContain('Acme');
    expect(p.ask).toHaveBeenCalledTimes(1);
  });

  it('stores a choice, and tells the tabs', async () => {
    const p = await open({ key: KEY, local: { ...VALID, ...typed('typed.com') } });
    await choose('acme.com');
    expect(p.writes()).toEqual([{ site: 'acme.com', pinned: false, locations: {} }]);
    expect(p.frame.spCtx()).toEqual({ tabId: 7, url: 'https://other.example/a', title: 'A page', kind: 'other', site: 'acme.com', business: BIZ[0] });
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
    await click('.sp-row');
    await click('#spTab-page');
    expect($('#spPanel #spBody')).toBeNull();
    await click('#spTab-local');
    expect(text('#spFootStat')).toBe('Acme selected');
  });
});
