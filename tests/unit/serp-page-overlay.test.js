// The Save results group in the results panel (1.16.0, src/overlay/serp-overlay.js)
// with the worker stubbed: one button that saves the whole page (and the pages
// added to Collect, the stub running the real src/lib/serp-collect.js), shown
// with no site listed on all results and the Web filter only; and the one thing
// that matters most: nothing is sent until a person's click, and only after
// their yes. Every answer the route gives is read here.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

await import('../../extension/src/lib/serp.js');
await import('../../extension/src/lib/serp-figures.js');
await import('../../extension/src/lib/serp-settings.js');
await import('../../extension/src/lib/serp-table.js');
await import('../../extension/src/lib/aio-study.js');
await import('../../extension/src/lib/serp-collect.js');
await import('../../extension/src/lib/serp-keywords.js');
await import('../../extension/src/lib/serp-reading.js');
await import('../../extension/src/lib/serp-page.js');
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
  stored = { serpSettings: { ownSites: [] } };
  collection = null;
  replies = {
    serpPageReady: { hasKey: true, accepted: true },
    serpPageSave: { state: 'saved', pageId: 'pg_1', results: 3, pages: [1], sites: [] },
    serpPageAccept: { ok: true },
    // The worker's own handler, on the real Collect (service-worker.js, serpCollectHandle).
    serpCollect: (msg) => {
      const key = Collect.collectionKey(msg.search);
      let c = collection || Collect.emptyCollection(key);
      if (msg.op === 'add') {
        const r = Collect.addPage(c, msg.page);
        if (!r.error) { c = r.collection; collection = c; }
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
        if (r === 'hang') return;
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

const group = () => document.querySelector('.sbw-serp-tools [data-group="save"]');
const button = () => group().querySelector('[data-role="save-page"]');
const status = () => group().querySelector('[data-role="save-status"]');
const saveMessages = () => sent.filter((m) => m.action === 'serpPageSave');
const pageMessages = () => sent.filter((m) => /^serpPage/.test(m.action));
const buttonNamed = (root, name) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent === name);

// A person's own click: jsdom's click() is untrusted, as a page script's would be.
async function person(btn) {
  expect(btn).toBeTruthy();
  const fns = clicks.get(btn) || [];
  expect(fns.length).toBeGreaterThan(0);
  fns.forEach((fn) => fn({ isTrusted: true, type: 'click', target: btn }));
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

const DOMAINS = ['alpha.example', 'beta.example', 'gamma.example'];
const SEARCH = 'q=best+crm&gl=us&hl=en';

describe('when the group shows', () => {
  it('with no site listed in Options: the group, its words and one button', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(group().hidden).toBe(false);
    expect(group().getAttribute('data-group')).toBe('save');
    expect(group().querySelector('.sbw-group-title').textContent).toBe('Save results');
    expect(group().textContent).toContain('Saves every result on the pages you have open or added');
    expect(button().textContent).toBe('Save page 1');
    expect(button().disabled).toBe(false);
    expect(status().getAttribute('role')).toBe('status');
    expect(document.querySelector('[data-group="reading"]')).toBeNull();
  });

  it.each([
    ['q=crm&tbm=isch', true],
    ['q=crm&tbm=nws', true],
    ['q=crm&tbm=shop', true],
    ['q=crm&tbm=vid', true],
    ['q=crm&udm=2', true],
    ['q=crm&udm=14', false],
    ['q=crm&udm=web', false],
    ['q=crm', false]
  ])('%s: hidden is %s', async (search, hidden) => {
    freshDom(search, DOMAINS);
    await load();
    expect(group().hidden).toBe(hidden);
  });

  it('a study tab has no Save results', async () => {
    replies.aioStudyTab = { study: true, termId: 't1', keyword: 'best crm', accepted: true, status: 'open', page: { ok: true } };
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(group().hidden).toBe(true);
    expect(pageMessages()).toEqual([]);
  });

  it('nothing is asked but whether a page could be saved', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(pageMessages()).toEqual([{ action: 'serpPageReady' }]);
  });

  it('page 1 and page 2 added: "Save pages 1 to 2" on page 2, and Collect keeps each page\'s record', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(buttonNamed(document, 'Add page 1'));
    const add = sent.find((m) => m.action === 'serpCollect' && m.op === 'add');
    expect(add.page.record).toMatchObject({ page: 1, start: 0, organic: expect.any(Array) });
    expect(add.page.record.organic).toHaveLength(3);
    expect(JSON.stringify(add)).not.toMatch(/<\w+[ >]/);
    freshDom(SEARCH + '&start=10', ['delta.example', 'epsilon.example']);
    await load();
    expect(button().textContent).toBe('Save pages 1 to 2');
    await person(buttonNamed(document, 'Add page 2'));
    expect(button().textContent).toBe('Save pages 1 to 2');
  });

  it('pages 1 and 3 are "Save pages 1 and 3"; the open page is always counted', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(buttonNamed(document, 'Add page 1'));
    freshDom(SEARCH + '&start=20', ['delta.example']);
    await load();
    expect(button().textContent).toBe('Save pages 1 and 3');
  });
});

describe('nothing is sent until a person clicks, and only after their yes', () => {
  it('a click a page script made sends nothing, even with the yes given', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    button().click();
    await vi.advanceTimersByTimeAsync(60);
    expect(saveMessages()).toEqual([]);
    expect(status().textContent).toBe('');
  });

  it('a click before the yes shows the disclosure with its exact words, moves the focus to the yes, and sends nothing', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    const d = group().querySelector('[data-role="save-disclosure"]');
    const P = globalThis.SBWSerpPage;
    const ps = Array.from(d.querySelectorAll('p')).map((p) => p.textContent);
    expect(ps).toEqual([P.DISCLOSURE.title, P.DISCLOSURE.sends, P.DISCLOSURE.why]);
    expect(Array.from(d.querySelectorAll('button')).map((b) => b.textContent)).toEqual(['Yes, save this page', 'Not now', 'Privacy and settings']);
    expect(pageMessages().map((m) => m.action)).toEqual(['serpPageReady']);
    expect(document.activeElement).toBe(d.querySelector('[data-role="save-yes"]'));
  });

  it('"Not now" ends it: nothing was sent, and the yes was not recorded', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    await person(buttonNamed(group(), 'Not now'));
    expect(status().textContent).toBe('Nothing was sent.');
    expect(group().querySelector('[data-role="save-disclosure"]')).toBeNull();
    expect(pageMessages().map((m) => m.action)).toEqual(['serpPageReady']);
  });

  it('"Privacy and settings" opens the Options card', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    await person(buttonNamed(group(), 'Privacy and settings'));
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'reading-settings' });
  });

  it('a yes a page script clicked is no yes', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    group().querySelector('[data-role="save-yes"]').click();
    await vi.advanceTimersByTimeAsync(60);
    expect(sent.some((m) => m.action === 'serpPageAccept')).toBe(false);
  });

  it('the yes is recorded by the worker, then the page goes once, as a record and a search, never its HTML', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    freshDom('q=Best+CRM&gl=us&hl=en', DOMAINS);
    await load();
    await person(button());
    await person(group().querySelector('[data-role="save-yes"]'));
    expect(pageMessages().map((m) => m.action)).toEqual(['serpPageReady', 'serpPageAccept', 'serpPageSave']);
    const msg = saveMessages()[0];
    expect(Object.keys(msg)).toEqual(['action', 'record', 'search']);
    expect(msg.search).toBe('?q=Best+CRM&gl=us&hl=en');
    expect(msg.record.search).toMatchObject({ query: 'Best CRM', gl: 'us', hl: 'en', resultFilter: '', googleHost: expect.any(String) });
    expect(msg.record.page).toMatchObject({ page: 1, start: 0, capturedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
    expect(msg.record.page.organic.map((r) => r.domain)).toEqual(DOMAINS);
    const text = JSON.stringify(msg);
    expect(text).not.toMatch(/html|<div|<a /i);
    expect(JSON.stringify(Object.keys(msg.record.page))).not.toMatch(/html|element/i);
    expect(status().textContent).toContain('Saved 3 results from page 1.');
  });

  it('where the browser must ask for itself, the yes is refused and Options is opened', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    replies.serpPageAccept = { ok: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    await person(group().querySelector('[data-role="save-yes"]'));
    expect(saveMessages()).toEqual([]);
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'reading-settings' });
    expect(status().textContent).toContain('Your browser asks for itself first: turn on saving results in Settings, then click Save.');
  });

  it('the yes given in Options while the disclosure is open closes it, and the click on Save is still the person\'s', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    replies.serpPageReady = { hasKey: true, accepted: true };
    changed.forEach((fn) => fn({ sbwConsent: { newValue: {} } }, 'local'));
    await vi.advanceTimersByTimeAsync(400);
    expect(group().querySelector('[data-role="save-disclosure"]')).toBeNull();
    expect(saveMessages()).toEqual([]);
    await person(button());
    expect(saveMessages()).toHaveLength(1);
  });

  it('the yes writes the consent, which resets what the panel knows: a second Save still goes', async () => {
    replies.serpPageReady = { hasKey: true, accepted: false };
    replies.serpPageAccept = () => {
      changed.forEach((fn) => fn({ sbwConsent: { newValue: {} } }, 'local'));
      return { ok: true };
    };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    await person(group().querySelector('[data-role="save-yes"]'));
    expect(saveMessages()).toHaveLength(1);
    await person(button());
    expect(saveMessages()).toHaveLength(2);
    expect(status().textContent).not.toContain('Connect free');
  });

  it('a worker that says the yes is missing reopens the disclosure', async () => {
    replies.serpPageSave = { state: 'needs_consent' };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    expect(group().querySelector('[data-role="save-disclosure"]')).not.toBeNull();
  });

  it('signed out of SEO Bandwagon: "Connect free to save results.", a Connect free button, and nothing sent', async () => {
    replies.serpPageReady = { hasKey: false, accepted: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    expect(status().textContent).toContain('Connect free to save results.');
    await person(buttonNamed(group(), 'Connect free'));
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'connect' });
    expect(saveMessages()).toEqual([]);
    expect(document.querySelector('.sbw-serp-bar .sbw-serp-pos').textContent).toBe('#1');
  });

  it('the worker\'s no_key shows the same words', async () => {
    replies.serpPageSave = { state: 'no_key' };
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    expect(status().textContent).toContain('Connect free to save results.');
  });

  it('a new account forgets the old one\'s answers and asks again', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    expect(status().textContent).toContain('Saved 3 results');
    replies.serpPageReady = { hasKey: true, accepted: false };
    changed.forEach((fn) => fn({ sbwAccountEpoch: { newValue: 2 } }, 'local'));
    await vi.advanceTimersByTimeAsync(400);
    expect(status().textContent).toBe('');
    expect(pageMessages().filter((m) => m.action === 'serpPageReady')).toHaveLength(2);
    await person(button());
    expect(group().querySelector('[data-role="save-disclosure"]')).not.toBeNull();
  });

  it('an answer that arrives after the account changed is dropped', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    const fns = clicks.get(button());
    fns.forEach((fn) => fn({ isTrusted: true }));
    changed.forEach((fn) => fn({ sbwAccountEpoch: { newValue: 3 } }, 'local'));
    await vi.advanceTimersByTimeAsync(400);
    expect(status().textContent).not.toContain('Saved');
  });
});

describe('what the click sends', () => {
  it('two Saves of the same page carry the same capture time', async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    await person(button());
    await vi.advanceTimersByTimeAsync(5000);
    await person(button());
    const [a, b] = saveMessages();
    expect(saveMessages()).toHaveLength(2);
    expect(a.record.page.capturedAt).toBe(b.record.page.capturedAt);
  });

  it('while the page is saving the button reads Saving… and is disabled', async () => {
    replies.serpPageSave = 'hang';
    freshDom(SEARCH, DOMAINS);
    await load();
    const fns = clicks.get(button());
    fns.forEach((fn) => fn({ isTrusted: true }));
    await vi.advanceTimersByTimeAsync(10);
    expect(button().textContent).toBe('Saving…');
    expect(button().disabled).toBe(true);
  });

  it('the market, the place Google lists and whether the person was signed in ride in the search', async () => {
    freshDom('q=crm&gl=gb&hl=en-GB', DOMAINS);
    document.body.insertAdjacentHTML('beforeend', '<div id="sfooter"><a role="button" href="#">Port Townsend, Washington&nbsp;-&nbsp;From your IP address</a><a aria-label="Google Account: A Person" href="#">A</a></div>');
    await load();
    await person(button());
    const s = saveMessages()[0].record.search;
    expect(s).toMatchObject({ gl: 'gb', hl: 'en-GB', placeName: 'Port Townsend, Washington', signedInToGoogle: true });
    expect(JSON.stringify(saveMessages()[0])).not.toMatch(/A Person/);
  });

  it('the Web filter is saved as resultFilter web', async () => {
    freshDom('q=crm&udm=14', DOMAINS);
    await load();
    await person(button());
    expect(saveMessages()[0].record.search.resultFilter).toBe('web');
  });
});

describe('every answer', () => {
  const answer = (extra) => Object.assign({ state: 'saved', pageId: 'pg_1', results: 3, pages: [1], sites: [] }, extra);
  async function saved(reply, search = SEARCH) {
    replies.serpPageSave = reply;
    freshDom(search, DOMAINS);
    await load();
    await person(button());
  }
  const lines = () => Array.from(status().querySelectorAll('[data-role="save-site-line"]')).map((n) => n.textContent);

  it('saved: "Saved N results from page 1."', async () => {
    await saved(answer());
    expect(status().querySelector('[data-role="save-line"]').textContent).toBe('Saved 3 results from page 1.');
    expect(button().disabled).toBe(false);
  });

  it('already: "This page was already saved."', async () => {
    await saved(answer({ state: 'already' }));
    expect(status().textContent).toContain('This page was already saved.');
  });

  it('a site line for each tracked site that is read, none for one that is not', async () => {
    await saved(answer({
      pages: [1],
      sites: [
        { domain: 'beta.example', trackerId: 't1', found: true, position: 2, page: 1, reading: 'saved' },
        { domain: 'nowhere.example', trackerId: 't2', found: false, position: null, page: null, reading: 'replaced' },
        { domain: 'far.example', trackerId: 't3', found: true, position: null, page: 3, reading: 'not_exact' },
        { domain: 'mystery.example', trackerId: null, found: false, position: null, page: null, reading: null }
      ]
    }));
    expect(lines()).toEqual([
      'beta.example is #2, saved to your rank tracker.',
      'nowhere.example is not in page 1, saved to your rank tracker.',
      'far.example is on page 3; add page 2 for its exact position.'
    ]);
    expect(buttonNamed(status(), 'Add to my keywords')).toBeUndefined();
  });

  describe('not_tracked: Add to my keywords', () => {
    const site = { domain: 'beta.example', trackerId: 'trk_7', found: true, position: 2, page: 1, reading: 'not_tracked' };

    it('adds to the tracker the answer named, then says to click Save again, and Save again goes', async () => {
      await saved(answer({ sites: [site] }));
      expect(lines()).toEqual(['beta.example is #2, but this search is not in your rank tracker.']);
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_7' };
      await person(buttonNamed(status(), 'Add to my keywords'));
      expect(sent.find((m) => m.action === 'serpKeywordAdd')).toEqual({ action: 'serpKeywordAdd', keyword: 'best crm', gl: 'us', hl: 'en', trackerId: 'trk_7' });
      expect(status().textContent).toContain('Added to your rank tracker. Click Save again to add its position.');
      // The add is not a send of the page: that waits for the next click.
      expect(saveMessages()).toHaveLength(1);
      replies.serpPageSave = answer({ state: 'already', sites: [Object.assign({}, site, { reading: 'saved' })] });
      await person(button());
      expect(saveMessages()).toHaveLength(2);
      expect(saveMessages()[1].record.page.capturedAt).toBe(saveMessages()[0].record.page.capturedAt);
      expect(status().textContent).toContain('This page was already saved.');
      expect(lines()).toEqual(['beta.example is #2, saved to your rank tracker.']);
    });

    it('with no tracker named the add asks the keyword flow, and several trackers ask which', async () => {
      await saved(answer({ sites: [Object.assign({}, site, { trackerId: null })] }));
      replies.serpKeywordAdd = { state: 'choose_tracker', trackers: [{ id: 'trk_1', domain: 'example.org', label: 'example.org' }, { id: 'trk_2', domain: 'beta.example', label: 'Shop' }] };
      await person(buttonNamed(status(), 'Add to my keywords'));
      expect(sent.find((m) => m.action === 'serpKeywordAdd')).toEqual({ action: 'serpKeywordAdd', keyword: 'best crm', gl: 'us', hl: 'en' });
      expect(status().textContent).toContain('Add it to which rank tracker?');
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_2' };
      await person(buttonNamed(status(), 'Shop (beta.example)'));
      expect(sent.filter((m) => m.action === 'serpKeywordAdd').at(-1)).toEqual({ action: 'serpKeywordAdd', keyword: 'best crm', gl: 'us', hl: 'en', trackerId: 'trk_2' });
      expect(status().textContent).toContain('Added to your rank tracker.');
    });

    it('the plan\'s keyword limit offers the upgrade, a missing tracker offers to create one, a gone one says so', async () => {
      await saved(answer({ sites: [site] }));
      replies.serpKeywordAdd = { state: 'tracker_full', limit: 10 };
      await person(buttonNamed(status(), 'Add to my keywords'));
      expect(status().textContent).toContain('at your plan’s keyword limit (10), so it was not added.');
      await person(buttonNamed(status(), 'Upgrade for more keywords'));
      expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'upgrade' });
    });

    it('no tracker, a gone tracker and an error each say so', async () => {
      await saved(answer({ sites: [site] }));
      replies.serpKeywordAdd = { state: 'no_tracker' };
      await person(buttonNamed(status(), 'Add to my keywords'));
      expect(status().textContent).toContain('You have no rank tracker yet');
      expect(buttonNamed(status(), 'Create a rank tracker')).toBeTruthy();
    });

    it('keyword data not accepted: asks for it in Settings, and a retry still goes to the named tracker', async () => {
      await saved(answer({ sites: [site] }));
      replies.serpKeywordAdd = { state: 'needs_consent' };
      await person(buttonNamed(status(), 'Add to my keywords'));
      expect(status().textContent).toContain('Adding keywords needs keyword data turned on');
      await person(buttonNamed(status(), 'Keyword data settings'));
      expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'keyword-settings' });
      sent.length = 0;
      replies.serpKeywordAdd = { state: 'added', trackerId: 'trk_7' };
      await person(buttonNamed(status(), 'Add to my keywords'));
      expect(sent.find((m) => m.action === 'serpKeywordAdd').trackerId).toBe('trk_7');
    });

    it('a search with an operator has no Add button', async () => {
      await saved(answer({ sites: [site] }), 'q=site%3Abeta.example+crm&gl=us&hl=en');
      expect(lines()).toEqual(['beta.example is #2, but this search is not in your rank tracker.']);
      expect(buttonNamed(status(), 'Add to my keywords')).toBeUndefined();
    });

    it('an untrusted click on Add sends nothing', async () => {
      await saved(answer({ sites: [site] }));
      buttonNamed(status(), 'Add to my keywords').click();
      await vi.advanceTimersByTimeAsync(60);
      expect(sent.some((m) => m.action === 'serpKeywordAdd')).toBe(false);
    });
  });

  it('a key made before saving results existed (403) says Reconnect, and Save stays', async () => {
    await saved({ state: 'error', code: 'forbidden' });
    expect(status().textContent).toContain('Reconnect to save results: your key was made before saving results existed.');
    await person(buttonNamed(status(), 'Reconnect'));
    expect(sent.at(-1)).toEqual({ action: 'serpOpen', page: 'connect' });
    expect(button().disabled).toBe(false);
  });

  it.each([
    ['rate_limited', 'Too many requests in a minute. Try again shortly.'],
    ['unavailable', 'SEO Bandwagon could not save this page. Nothing was saved. Try again shortly.'],
    ['network', 'Offline: the page was not saved.'],
    ['invalid', 'SEO Bandwagon could not take this page. Nothing was saved.'],
    ['too_large', 'This page is too large to save. Nothing was saved.'],
    ['stale', 'A page you added was read more than 7 days ago. Add it again, then save. Nothing was saved.'],
    ['not_available', 'Saving results is not available on SEO Bandwagon yet. Nothing was saved.']
  ])('%s says so in words, never an error page, and the page can be saved again', async (code, words) => {
    await saved({ state: 'error', code });
    expect(status().textContent).toBe(words);
    expect(button().disabled).toBe(false);
  });

  it('a worker that cannot be reached says the page needs a reload', async () => {
    await saved(undefined);
    expect(status().textContent).toContain('Reload this page to save it.');
  });
});

describe('the absent-site line, in the popup too', () => {
  it('the panel\'s status lists each listed site that is not in the results, with how many results', async () => {
    stored.serpSettings = { ownSites: ['beta.example', 'nowhere.example', 'also.example'] };
    freshDom(SEARCH, DOMAINS);
    await load();
    let st;
    listeners.forEach((fn) => fn({ action: 'serpStatus' }, {}, (r) => { if (r) st = r; }));
    expect(st.ownSites).toEqual([2]);
    expect(st.ownAbsent).toEqual([{ site: 'nowhere.example', results: 3 }, { site: 'also.example', results: 3 }]);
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

describe('what the side panel reads of the page', () => {
  const ask = (action) => {
    let reply;
    const kept = listeners.map((fn) => fn({ action }, {}, (r) => { reply = r; }));
    return { get reply() { return reply; }, kept: kept.includes(true) };
  };
  const status = () => ask('serpStatus').reply;
  const table = () => document.querySelector('.sbw-serp-tools');
  const AI = '<div data-subtree="aimc"></div>';

  it('the search, and each listed site\'s results with their addresses', async () => {
    stored.serpSettings = { ownSites: ['beta.example', 'nowhere.example'] };
    freshDom(SEARCH, DOMAINS);
    await load();
    const st = status();
    expect(st.query).toBe(new URLSearchParams(SEARCH).get('q'));
    expect(st.ownResults).toEqual([{ site: 'beta.example', position: 2, url: 'https://beta.example/page-1' }]);
    expect(st.ownSites).toEqual([2]);
  });

  it('a result known only by its site has no address to give', async () => {
    stored.serpSettings = { ownSites: ['beta.example'] };
    freshDom(SEARCH, DOMAINS);
    const link = document.querySelectorAll('#rso a')[1];
    link.href = '/goto?url=opaque';
    link.insertAdjacentHTML('beforeend', '<cite>https://beta.example</cite>');
    await load();
    expect(status().ownResults).toEqual([{ site: 'beta.example', position: 2, url: '' }]);
  });

  it("the AI Overview's state", async () => {
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(status().aiState).toBe('none');
    document.getElementById('center_col').insertAdjacentHTML('afterbegin', AI);
    expect(status().aiState).toBe('empty');
    document.querySelector('[data-subtree="aimc"]').textContent = 'Plumbers fix pipes and drains.';
    expect(status().aiState).toBe('loaded');
  });

  it.each([
    ['on', {}, {}, true],
    ['off in settings', { figuresOn: false }, {}, false],
    ['with nothing shown on Google', { overlay: false }, {}, false],
    ['not said yes to', {}, { serpFigures: { state: 'needs_consent' } }, false],
    ['signed out', {}, { serpFigures: { state: 'no_key' } }, true],
    ['in a study tab', {}, { aioStudyTab: { study: true, termId: 't', keyword: 'k', accepted: true, status: 'open', today: 'ready', page: { ok: true } } }, false]
  ])('figures %s', async (name, settings, answers, on) => {
    stored.serpSettings = settings;
    Object.assign(replies, answers);
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(status().figuresOn).toBe(on);
  });

  it('asked before the settings are read, answers once they are', async () => {
    stored.serpSettings = { ownSites: ['beta.example'] };
    freshDom(SEARCH, DOMAINS);
    const read = window.chrome.storage.local.get;
    let go;
    window.chrome.storage.local.get = vi.fn((k) => new Promise((r) => { go = () => r(read(k)); }));
    await load();
    const early = ask('serpStatus');
    expect(early.reply).toBeUndefined();
    expect(early.kept).toBe(true); // the channel is held open for the answer
    window.chrome.storage.local.get = read;
    go();
    await vi.advanceTimersByTimeAsync(10);
    expect(early.reply.ownResults).toHaveLength(1);
  });

  it('serpShowTable opens the folded panel, and changes no setting', async () => {
    stored.serpSettings = { collapsed: true };
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(table().getAttribute('data-collapsed')).toBe('true');
    expect(ask('serpShowTable').reply).toEqual({ ok: true });
    expect(table().getAttribute('data-collapsed')).toBe('false');
    expect(table().querySelector('[data-role="body"]').hidden).toBe(false);
    expect(table().querySelector('[data-role="table"] table')).not.toBeNull();
    expect(window.chrome.storage.local.set).not.toHaveBeenCalled();
  });

  it('serpShowTable says when there is no table', async () => {
    stored.serpSettings = { overlay: false };
    freshDom(SEARCH, DOMAINS);
    await load();
    expect(ask('serpShowTable').reply).toEqual({ ok: false });
    stored.serpSettings = { collapsed: true };
    listeners.length = 0;
    freshDom(SEARCH, []);
    await load();
    expect(ask('serpShowTable').reply).toEqual({ ok: false });
  });
});
