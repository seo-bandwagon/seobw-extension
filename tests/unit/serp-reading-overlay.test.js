// The Rank reading group in the results panel (1.15.0, src/overlay/serp-overlay.js)
// with the worker stubbed: "Save #N for <site>" and "Save: <site> not in pages
// 1 to N" for each listed site, from Collect's own numbers (the stub runs the
// real src/lib/serp-collect.js for 'peek' and 'add'); a position that is not
// exact is not offered; "<site> is not in these N results" in the panel and the
// popup; and the one thing that matters most: nothing is sent until a person's
// click, and only after their yes. Every answer the route gives is read here.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

await import('../../extension/src/lib/serp.js');
await import('../../extension/src/lib/serp-figures.js');
await import('../../extension/src/lib/serp-settings.js');
await import('../../extension/src/lib/serp-table.js');
await import('../../extension/src/lib/aio-study.js');
await import('../../extension/src/lib/serp-collect.js');
await import('../../extension/src/lib/serp-keywords.js');
await import('../../extension/src/lib/serp-reading.js');
const Collect = globalThis.SBWSerpCollect;

let sent;
let replies;
let listeners;
let stored;
let collection;
let clicks;
let realAdd;

function installChrome() {
  sent = [];
  listeners = [];
  stored = { serpSettings: { ownSites: ['beta.example'] } };
  collection = null;
  replies = {
    serpReadingReady: { hasKey: true, accepted: true },
    serpReadingSave: { state: 'saved' },
    serpReadingAccept: { ok: true },
    // The worker's own handler, on the real Collect (service-worker.js, serpCollectHandle).
    serpCollect: (msg) => {
      const key = Collect.collectionKey(msg.search);
      let c = collection || Collect.emptyCollection(key);
      if (msg.op === 'add') {
        const r = Collect.addPage(c, msg.page);
        if (!r.error) { c = r.collection; collection = c; }
      } else if (msg.op === 'peek') {
        const r = msg.page ? Collect.addPage(c, msg.page) : { error: 'empty' };
        if (!r.error) c = r.collection;
      } else if (msg.op === 'clear') {
        collection = null; c = Collect.emptyCollection(key);
      }
      const combined = Collect.combine(c);
      return { summary: combined.summary, line: Collect.describe(combined.summary), earlierOrganic: 0, rows: msg.withRows ? combined.rows : undefined };
    }
  };
  window.chrome = {
    runtime: {
      sendMessage: (msg, cb) => {
        sent.push(msg);
        const r = replies[msg.action];
        setTimeout(() => cb && cb(typeof r === 'function' ? r(msg) : r), 5);
      },
      onMessage: { addListener: (fn) => listeners.push(fn) },
      getURL: (p) => 'chrome-extension://test/' + p
    },
    storage: {
      local: { get: vi.fn(async (k) => ({ [k]: stored[k] })), set: vi.fn(async () => {}) },
      onChanged: { addListener: (fn) => { changed.push(fn); } }
    }
  };
}

let changed;

function resultBlock(domain, index) {
  return `
    <div class="g">
      <div>
        <a href="https://${domain}/page-${index}"><h3>Result ${index} title</h3></a>
        <div>Snippet text long enough to satisfy the qualifying-content gate, easily forty characters.</div>
      </div>
    </div>`;
}

// A fresh <body> each time: the scripts of an earlier test observe theirs.
function freshDom(q, domains) {
  window.history.pushState({}, '', '/search?' + q);
  const body = document.createElement('body');
  body.innerHTML = `
    <div id="rcnt"><div id="center_col">
      <div id="search"><div id="rso">${domains.map(resultBlock).join('\n')}</div></div>
    </div></div>`;
  document.body.replaceWith(body);
}

async function load() {
  await import(/* @vite-ignore */ '../../extension/src/overlay/serp-overlay.js?t=' + Math.random());
  await vi.advanceTimersByTimeAsync(250);
}

const group = () => document.querySelector('.sbw-serp-tools [data-group="reading"]');
const rows = () => Array.from(group().querySelectorAll('.sbw-reading-site'));
const rowFor = (site) => group().querySelector(`.sbw-reading-site[data-site="${site}"]`);
const saveButton = (site) => rowFor(site).querySelector('[data-role="reading-save"]');
const status = (site) => rowFor(site).querySelector('[data-role="reading-status"]').textContent;
const readingMessages = () => sent.filter((m) => /^serpReading/.test(m.action));
const buttonNamed = (root, name) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent === name);

// A person's own click: jsdom's click() is untrusted, as a page script's would be.
async function person(button) {
  expect(button).toBeTruthy();
  const fns = clicks.get(button) || [];
  expect(fns.length).toBeGreaterThan(0);
  fns.forEach((fn) => fn({ isTrusted: true, type: 'click', target: button }));
  await vi.advanceTimersByTimeAsync(60);
}

beforeEach(() => {
  vi.useFakeTimers();
  changed = [];
  installChrome();
  clicks = new Map();
  realAdd = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, options) {
    if (type === 'click') clicks.set(this, (clicks.get(this) || []).concat(fn));
    return realAdd.call(this, type, fn, options);
  };
});

afterEach(() => {
  EventTarget.prototype.addEventListener = realAdd;
  vi.useRealTimers();
});

describe('which sites get a button', () => {
  it('no site listed: the group is hidden and nothing about readings is asked', async () => {
    stored.serpSettings = { ownSites: [] };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    expect(group().hidden).toBe(true);
    expect(readingMessages()).toEqual([]);
  });

  it('a listed site on page 1: "Save #N for <site>", and the group says what a reading is', async () => {
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example', 'gamma.example']);
    await load();
    expect(group().hidden).toBe(false);
    expect(group().querySelector('.sbw-group-title').textContent).toBe('Rank reading');
    expect(group().textContent).toContain('A reading is this page of results as Google showed it to you, for your place.');
    expect(group().textContent).toContain('apart from your rank tracker’s own checks');
    expect(rowFor('beta.example').querySelector('[data-role="reading-line"]').textContent).toBe('beta.example is #2 in these 3 results.');
    expect(saveButton('beta.example').textContent).toBe('Save #2 for beta.example');
    // The bar says the same.
    expect(document.querySelector('.sbw-serp-bar[data-own="true"] .sbw-serp-pos').textContent).toBe('#2');
  });

  it('a listed site not in the results: the line says so, and the button says which pages', async () => {
    stored.serpSettings = { ownSites: ['beta.example', 'nowhere.example'] };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example', 'gamma.example']);
    await load();
    expect(rows().map((r) => r.getAttribute('data-site'))).toEqual(['beta.example', 'nowhere.example']);
    expect(rowFor('nowhere.example').querySelector('[data-role="reading-line"]').textContent).toBe('nowhere.example is not in these 3 results.');
    expect(saveButton('nowhere.example').textContent).toBe('Save: nowhere.example not in page 1');
  });

  it('the open page is page 2 and page 1 was not added: no save is offered, and the pages to add are named', async () => {
    freshDom('q=best+crm&gl=us&hl=en&start=10', ['alpha.example', 'beta.example']);
    await load();
    expect(saveButton('beta.example')).toBeNull();
    expect(rowFor('beta.example').querySelector('[data-role="reading-blocked"]').textContent).toBe('Add page 1 to save a reading, so the position is exact.');
  });

  it('with page 1 added to Collect, page 2\'s position is exact and the pages are listed', async () => {
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'gamma.example', 'delta.example']);
    await load();
    await person(buttonNamed(document, 'Add page 1'));
    freshDom('q=best+crm&gl=us&hl=en&start=10', ['alpha2.example', 'beta.example']);
    await load();
    expect(saveButton('beta.example').textContent).toBe('Save #5 for beta.example');
    await person(saveButton('beta.example'));
    const msg = sent.find((m) => m.action === 'serpReadingSave');
    expect(msg.reading).toMatchObject({ domain: 'beta.example', found: true, position: 5, pages: [1, 2], keyword: 'best crm' });
  });

  it('a study tab has no Rank reading', async () => {
    replies.aioStudyTab = { study: true, termId: 't1', keyword: 'best crm', accepted: true, status: 'open', page: { ok: true } };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    expect(group().hidden).toBe(true);
    expect(readingMessages().filter((m) => m.action === 'serpReadingSave')).toEqual([]);
  });
});

describe('nothing is sent until a person clicks, and only after their yes', () => {
  it('opening the page asks only whether a reading could be saved; nothing is saved', async () => {
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    expect(readingMessages()).toEqual([{ action: 'serpReadingReady' }]);
  });

  it('a click a page script made sends nothing, even with the yes given', async () => {
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    saveButton('beta.example').click();
    await vi.advanceTimersByTimeAsync(60);
    expect(sent.some((m) => m.action === 'serpReadingSave')).toBe(false);
  });

  it('a click before the yes shows the disclosure, in the person\'s own click moves the focus to the yes, and sends nothing', async () => {
    replies.serpReadingReady = { hasKey: true, accepted: false };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    const d = group().querySelector('[data-role="reading-disclosure"]');
    expect(d.textContent).toContain('Save rank readings to your account?');
    expect(d.textContent).toContain('the words of that search');
    expect(d.textContent).toContain('the place Google lists for the search');
    expect(d.textContent).toContain('Never another result’s address, title or snippet');
    expect(sent.some((m) => m.action === 'serpReadingSave' || m.action === 'serpReadingAccept')).toBe(false);
    expect(document.activeElement).toBe(d.querySelector('[data-role="reading-yes"]'));
  });

  it('"Not now" ends it: nothing was sent, and the yes was not recorded', async () => {
    replies.serpReadingReady = { hasKey: true, accepted: false };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    await person(buttonNamed(group(), 'Not now'));
    expect(status('beta.example')).toBe('Nothing was sent.');
    expect(group().querySelector('[data-role="reading-disclosure"]')).toBeNull();
    expect(sent.some((m) => m.action === 'serpReadingSave' || m.action === 'serpReadingAccept')).toBe(false);
  });

  it('a yes a page script clicked is no yes', async () => {
    replies.serpReadingReady = { hasKey: true, accepted: false };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    group().querySelector('[data-role="reading-yes"]').click();
    await vi.advanceTimersByTimeAsync(60);
    expect(sent.some((m) => m.action === 'serpReadingAccept')).toBe(false);
  });

  it('the yes is recorded by the worker, then the reading goes, once, with exactly the route\'s fields', async () => {
    replies.serpReadingReady = { hasKey: true, accepted: false };
    freshDom('q=Best+CRM&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    await person(group().querySelector('[data-role="reading-yes"]'));
    const order = readingMessages().map((m) => m.action);
    expect(order).toEqual(['serpReadingReady', 'serpReadingAccept', 'serpReadingSave']);
    const msg = sent.find((m) => m.action === 'serpReadingSave');
    expect(Object.keys(msg)).toEqual(['action', 'reading']);
    expect(msg.reading).toEqual({
      keyword: 'best crm', gl: 'us', hl: 'en', domain: 'beta.example', found: true, position: 2, url: 'https://beta.example/page-1',
      pages: [1], capturedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), placeName: null, signedInToGoogle: null
    });
    // Never a result's title or snippet, or another result's address.
    expect(JSON.stringify(msg)).not.toMatch(/title|Snippet|alpha\.example|page-0/);
    expect(status('beta.example')).toContain('Saved: #2 for beta.example, as your own reading for this place, not as your rank tracker’s check.');
    expect(saveButton('beta.example').textContent).toBe('Saved');
    expect(saveButton('beta.example').disabled).toBe(true);
  });

  it('where the browser must ask for itself, the yes is refused and Options is opened', async () => {
    replies.serpReadingReady = { hasKey: true, accepted: false };
    replies.serpReadingAccept = { ok: false };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    await person(group().querySelector('[data-role="reading-yes"]'));
    expect(sent.some((m) => m.action === 'serpReadingSave')).toBe(false);
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'reading-settings' });
    expect(status('beta.example')).toContain('turn on saving readings in Settings, then click Save');
  });

  it('the yes given in Options while the disclosure is open closes it, and the click on Save is still the person\'s', async () => {
    replies.serpReadingReady = { hasKey: true, accepted: false };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    replies.serpReadingReady = { hasKey: true, accepted: true };
    changed.forEach((fn) => fn({ sbwConsent: { newValue: {} } }, 'local'));
    await vi.advanceTimersByTimeAsync(400);
    expect(status('beta.example')).toBe('Saving readings is on. Click Save to save this one.');
    expect(sent.some((m) => m.action === 'serpReadingSave')).toBe(false);
  });

  it('signed out of SEO Bandwagon: "Connect free", and nothing sent', async () => {
    replies.serpReadingReady = { hasKey: false, accepted: false };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    expect(status('beta.example')).toContain('Connect free to save readings.');
    await person(buttonNamed(group(), 'Connect free'));
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'connect' });
    expect(sent.some((m) => m.action === 'serpReadingSave')).toBe(false);
    // Position and the bar are untouched.
    expect(document.querySelector('.sbw-serp-bar .sbw-serp-pos').textContent).toBe('#1');
  });

  it('a new account forgets the old one\'s answers and asks again', async () => {
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
    expect(saveButton('beta.example').textContent).toBe('Saved');
    replies.serpReadingReady = { hasKey: true, accepted: false };
    changed.forEach((fn) => fn({ sbwAccountEpoch: { newValue: 2 } }, 'local'));
    await vi.advanceTimersByTimeAsync(400);
    expect(saveButton('beta.example').textContent).toBe('Save #2 for beta.example');
    expect(readingMessages().filter((m) => m.action === 'serpReadingReady')).toHaveLength(2);
  });
});

describe('what a saved reading carries', () => {
  it('the market, the place Google lists and whether the person was signed in', async () => {
    freshDom('q=crm&gl=gb&hl=en-GB', ['alpha.example', 'beta.example']);
    document.body.insertAdjacentHTML('beforeend', '<div id="sfooter"><a role="button" href="#">Port Townsend, Washington&nbsp;-&nbsp;From your IP address</a><a aria-label="Google Account: A Person" href="#">A</a></div>');
    await load();
    await person(saveButton('beta.example'));
    const r = sent.find((m) => m.action === 'serpReadingSave').reading;
    expect(r).toMatchObject({ gl: 'gb', hl: 'en-GB', placeName: 'Port Townsend, Washington', signedInToGoogle: true });
    expect(JSON.stringify(r)).not.toMatch(/A Person/);
  });

  it('a site that is not there is saved as not found, with no position or address', async () => {
    stored.serpSettings = { ownSites: ['nowhere.example'] };
    freshDom('q=crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('nowhere.example'));
    const r = sent.find((m) => m.action === 'serpReadingSave').reading;
    expect(r).toMatchObject({ domain: 'nowhere.example', found: false, position: null, url: null, pages: [1] });
    expect(status('nowhere.example')).toContain('Saved: nowhere.example not in page 1,');
  });

  it('a search with an operator is not saved', async () => {
    freshDom('q=site%3Abeta.example+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    expect(group().querySelector('[data-role="reading-save"]')).toBeNull();
    expect(group().textContent).toContain('A search with an operator such as site: cannot be saved as a reading.');
    expect(sent.some((m) => m.action === 'serpReadingSave')).toBe(false);
  });
});

describe('every answer', () => {
  async function saved(answer) {
    replies.serpReadingSave = answer;
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
    await load();
    await person(saveButton('beta.example'));
  }

  it('replaced: the same UTC day\'s reading is replaced', async () => {
    await saved({ state: 'replaced' });
    expect(status('beta.example')).toContain('Saved again: today’s earlier reading is replaced with #2 for beta.example.');
  });

  it('kept: a newer reading for the day is already saved, and the button is done', async () => {
    await saved({ state: 'kept' });
    expect(status('beta.example')).toContain('A newer reading for this search is already saved for today, so this older one was not kept.');
    expect(saveButton('beta.example').textContent).toBe('Saved');
  });

  it('a key made before readings existed (403) says Reconnect, and Save stays', async () => {
    await saved({ state: 'error', code: 'forbidden' });
    expect(status('beta.example')).toContain('Reconnect to save readings: your key was made before readings existed.');
    await person(buttonNamed(rowFor('beta.example'), 'Reconnect'));
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'connect' });
    expect(saveButton('beta.example').disabled).toBe(false);
  });

  it.each([
    ['rate_limited', 'Too many requests in a minute. Try again shortly.'],
    ['unavailable', 'SEO Bandwagon is busy. Try again shortly.'],
    ['network', 'Offline: the reading was not saved.'],
    ['invalid', 'SEO Bandwagon could not take this reading. Nothing was saved.'],
    ['not_available', 'Saving readings is not available on SEO Bandwagon yet. Nothing was saved.']
  ])('%s says so in words, never an error page, and the reading can be saved again', async (code, words) => {
    await saved({ state: 'error', code });
    expect(status('beta.example')).toBe(words);
    expect(saveButton('beta.example').disabled).toBe(false);
  });

  it('a worker that cannot be reached says the page needs a reload', async () => {
    await saved(undefined);
    expect(status('beta.example')).toContain('Reload this page to save a reading.');
  });

  describe('409: the search is not in the rank tracker', () => {
    async function conflict(state) {
      await saved({ state });
      sent.length = 0;
    }

    it('not_tracked: "Add to my keywords", then Save again', async () => {
      await conflict('not_tracked');
      expect(status('beta.example')).toContain('This search is not in your rank tracker yet. Add it, then save the reading again.');
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_1' };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      expect(sent.find((m) => m.action === 'serpKeywordAdd')).toEqual({ action: 'serpKeywordAdd', keyword: 'best crm', gl: 'us', hl: 'en' });
      expect(status('beta.example')).toBe('Added to your rank tracker. Save the reading again.');
      // The add is not a send of the reading: that waits for the next click.
      expect(sent.some((m) => m.action === 'serpReadingSave')).toBe(false);
      replies.serpReadingSave = { state: 'saved' };
      await person(saveButton('beta.example'));
      expect(sent.filter((m) => m.action === 'serpReadingSave')).toHaveLength(1);
      expect(saveButton('beta.example').textContent).toBe('Saved');
    });

    it('no_tracker: a link to adding the site on the dashboard', async () => {
      await conflict('no_tracker');
      expect(status('beta.example')).toContain('You have no rank tracker for this site in this country and language. Add the site on your dashboard, then save the reading again.');
      await person(buttonNamed(rowFor('beta.example'), 'Add the site on your dashboard'));
      expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'rank-tracker' });
    });

    it('the 409 names the tracker, so the add goes to it without asking which', async () => {
      replies.serpReadingSave = { state: 'not_tracked', trackerId: 'trk_7' };
      freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
      await load();
      await person(saveButton('beta.example'));
      sent.length = 0;
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_7' };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      expect(sent.find((m) => m.action === 'serpKeywordAdd')).toEqual({ action: 'serpKeywordAdd', keyword: 'best crm', gl: 'us', hl: 'en', trackerId: 'trk_7' });
    });

    it('a retry after keyword data was turned on still goes to the tracker the 409 named', async () => {
      replies.serpReadingSave = { state: 'not_tracked', trackerId: 'trk_7' };
      freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example']);
      await load();
      await person(saveButton('beta.example'));
      replies.serpKeywordAdd = { state: 'needs_consent' };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      sent.length = 0;
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_7' };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      expect(sent.find((m) => m.action === 'serpKeywordAdd').trackerId).toBe('trk_7');
    });

    it('with several trackers it asks which, and sends the choice', async () => {
      await conflict('not_tracked');
      replies.serpKeywordAdd = { state: 'choose_tracker', trackers: [{ id: 'trk_1', domain: 'example.org', label: 'example.org' }, { id: 'trk_2', domain: 'beta.example', label: 'Shop' }] };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      expect(status('beta.example')).toContain('Add it to which rank tracker?');
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_2' };
      await person(buttonNamed(rowFor('beta.example'), 'Shop (beta.example)'));
      expect(sent.filter((m) => m.action === 'serpKeywordAdd').at(-1)).toEqual({ action: 'serpKeywordAdd', keyword: 'best crm', gl: 'us', hl: 'en', trackerId: 'trk_2' });
      expect(status('beta.example')).toContain('Added to your rank tracker.');
    });

    it('the plan\'s keyword limit offers the upgrade; keyword data off sends the person to its settings', async () => {
      await conflict('not_tracked');
      replies.serpKeywordAdd = { state: 'tracker_full', limit: 10 };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      expect(status('beta.example')).toContain('at your plan’s keyword limit (10), so it was not added.');
      expect(buttonNamed(rowFor('beta.example'), 'Upgrade for more keywords')).toBeTruthy();
    });

    it('keyword data not accepted: the add asks for it in Settings, and sends nothing itself', async () => {
      await conflict('not_tracked');
      replies.serpKeywordAdd = { state: 'needs_consent' };
      await person(buttonNamed(rowFor('beta.example'), 'Add to my keywords'));
      expect(status('beta.example')).toContain('Adding keywords needs keyword data turned on');
      await person(buttonNamed(rowFor('beta.example'), 'Keyword data settings'));
      expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'keyword-settings' });
    });
  });
});

describe('the absent-site line, in the popup too', () => {
  it('the panel\'s status lists each listed site that is not in the results, with how many results', async () => {
    stored.serpSettings = { ownSites: ['beta.example', 'nowhere.example', 'also.example'] };
    freshDom('q=best+crm&gl=us&hl=en', ['alpha.example', 'beta.example', 'gamma.example']);
    await load();
    let status;
    listeners.forEach((fn) => fn({ action: 'serpStatus' }, {}, (r) => { if (r) status = r; }));
    expect(status.ownSites).toEqual([2]);
    expect(status.ownAbsent).toEqual([{ site: 'nowhere.example', results: 3 }, { site: 'also.example', results: 3 }]);
  });

  it('the popup prints one line for each, and none for a site that is there', async () => {
    globalThis.SBWPopup = { esc: (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;') };
    await import('../../extension/src/popup/serp-panel.js');
    const html = globalThis.SBWSerpPanel.featuresHtml({
      features: [], ownSites: [2],
      ownAbsent: [{ site: 'nowhere.example', results: 7 }, { site: 'one.example', results: 1 }]
    });
    expect(html).toContain('Your sites in these results: #2.');
    expect(html).toContain('nowhere.example is not in these 7 results.');
    expect(html).toContain('one.example is not in these 1 result.');
    expect(globalThis.SBWSerpPanel.featuresHtml({ features: [], ownSites: [1], ownAbsent: [] })).not.toContain('is not in these');
    const many = globalThis.SBWSerpPanel.featuresHtml({ features: [], ownAbsent: ['a', 'b', 'c', 'd', 'e'].map((s) => ({ site: s + '.example', results: 10 })) });
    expect((many.match(/is not in these 10 results/g) || []).length).toBe(3);
    expect(many).toContain('2 more of your sites are not in these results either.');
  });
});
