// The icons on Bing Webmaster Tools' keywords (src/content/bing-queries.js),
// their switch (src/lib/bing-access.js) and their card in Settings. The
// markup is the real page's, read 2026-12-26.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';

const G = require('../../extension/src/lib/gsc-inject.js');
const B = require('../../extension/src/content/bing-queries.js');
const A = require('../../extension/src/lib/bing-access.js');
const PATH = '/webmasters/searchperf';
const settled = () => new Promise((r) => setTimeout(r, 0));

const row = (first) => `<div role="row"><div role="presentation"><div role="rowheader">${first}</div><div role="rowheader">58</div></div></div>`;
const tabs = (names, on) => `<div role="tablist">${names.map((n, i) => `<button role="tab" aria-selected="${i === on}">${n}</button>`).join('')}</div>`;
function page({ on = 0, rows = [row('<button>google rank tracker free</button>'), row('<button>seo periodic table</button>')], list = true } = {}) {
  document.body.innerHTML = (list ? tabs(['7 D', '3 M'], 1) + tabs(['Schlüsselwörter', 'Seiten', 'Gerät', 'Land'], on) : '') + rows.join('');
}
const groups = () => document.querySelectorAll('.' + G.ICON_GROUP);

describe('the icons', () => {
  let did, handlers;
  beforeEach(() => { did = []; handlers = { open: (q) => did.push(['open', q]), openPrivate: (q) => did.push(['private', q]), copy: (q) => { did.push(['copy', q]); return true; } }; });
  const apply = (path = PATH, owner = 'me') => B.apply(document, path, G, handlers, owner);

  it('three on each keyword, in any language, once', () => {
    page(); apply();
    expect(groups().length).toBe(2);
    const first = groups()[0];
    apply();
    expect(groups()[0]).toBe(first);
    const buttons = [...first.querySelectorAll('[role="button"]')];
    expect(buttons.map((b) => b.title)).toEqual(['Open in Bing', 'Open in Bing (private window)', 'Copy query']);
    const rowClick = vi.fn();
    document.querySelector('[role="row"]').addEventListener('click', rowClick);
    buttons.forEach((b) => b.click());
    expect(did).toEqual([['open', 'google rank tracker free'], ['private', 'google rank tracker free'], ['copy', 'google rank tracker free']]);
    expect(rowClick).not.toHaveBeenCalled(); // Bing opens the keyword on a row click
  });

  it('reads a recycled row at the click', () => {
    page(); apply();
    document.querySelector('[role="rowheader"] button').textContent = 'new words';
    groups()[0].querySelector('[role="button"]').click();
    expect(did).toEqual([['open', 'new words']]);
  });

  it('none on Pages, on one keyword’s own page, or elsewhere in Webmaster Tools, and takes its own away', () => {
    page(); apply();
    document.querySelectorAll('[role="tablist"]')[1].querySelectorAll('[role="tab"]').forEach((t, i) => t.setAttribute('aria-selected', String(i === 1)));
    apply(); expect(groups().length).toBe(0);
    page({ list: false }); apply(); expect(groups().length).toBe(0);
    page(); apply('/webmasters/keywordresearch'); expect(groups().length).toBe(0);
    page({ rows: [row('<div>https://example.com/</div>')] }); apply(); expect(groups().length).toBe(0);
  });

  it('replaces icons an update left without their script', () => {
    page(); apply(PATH, 'old'); apply(PATH, 'new');
    expect([...groups()].map((g) => g.getAttribute('data-sbw-owner'))).toEqual(['new', 'new']);
  });
});

describe('the switch', () => {
  let origins, local, scripts, told, c, consent, files, icons;
  beforeEach(() => {
    origins = []; local = {}; scripts = []; told = [];
    let filesYes = null;
    consent = { acceptance: async () => filesYes, accept: async () => { filesYes = { acceptedAt: 'x' }; return true; }, withdraw: async () => { filesYes = null; } };
    c = {
      permissions: {
        request: vi.fn(async (p) => { origins.push(...p.origins); return true; }),
        contains: async (p) => p.origins.every((o) => origins.includes(o)),
        remove: vi.fn(async (p) => { origins = origins.filter((o) => !p.origins.includes(o)); })
      },
      storage: { local: { get: async (k) => ({ [k]: local[k] }), set: async (o) => { Object.assign(local, o); }, remove: async (k) => { delete local[k]; } } },
      scripting: {
        getRegisteredContentScripts: async ({ ids }) => scripts.filter((s) => ids.includes(s.id)),
        registerContentScripts: async (l) => { scripts.push(...l); },
        unregisterContentScripts: async ({ ids }) => { scripts = scripts.filter((s) => !ids.includes(s.id)); },
        executeScript: async () => {}
      },
      tabs: { query: async () => [{ id: 1 }], sendMessage: async (id, m) => { told.push(m.action); } }
    };
    files = A.create({ chrome: c, consent });
    icons = A.createQueries({ chrome: c, consent });
  });

  it('asks for bing.com, runs only its own script, and stops it', async () => {
    expect(await icons.turnOn()).toBe(true);
    expect(c.permissions.request).toHaveBeenCalledWith({ origins: ['https://www.bing.com/*'] });
    expect([await icons.sync(), await files.sync()]).toEqual(['on', 'off']);
    expect(scripts.map((s) => s.id)).toEqual(['sbw-bing-queries']);
    for (const f of scripts[0].js) expect(fs.existsSync('extension/' + f), f).toBe(true);
    await icons.turnOff(); await icons.sync();
    expect([scripts, told, origins]).toEqual([[], ['bingQueriesOff'], []]);
  });

  it('either one off leaves bing.com to the other', async () => {
    await files.turnOn(); await icons.turnOn();
    await files.turnOff();
    expect(origins.length).toBeGreaterThan(0);
    expect((await icons.state()).state).toBe('on');
    await files.turnOn(); await icons.turnOff();
    expect((await files.state()).state).toBe('on');
    await files.turnOff();
    expect(origins).toEqual([]);
  });

  it('access taken away in the browser turns it off', async () => {
    await icons.turnOn(); await icons.sync();
    origins = [];
    expect(await icons.sync()).toBe('off');
    expect(local).toEqual({});
  });
});

describe.each(['extension/src/options/options.html', 'preview/options.html'])('%s: the card', (file) => {
  it('is its own section, and turns on and off', async () => {
    document.body.innerHTML = fs.readFileSync(file, 'utf8').replace(/[\s\S]*<body[^>]*>/, '');
    expect(document.getElementById('bing-ai').nextElementSibling.id).toBe('bing-queries');
    let state = 'off', grant = false;
    const access = { state: async () => ({ state }), turnOn: async () => { if (grant) state = 'on'; return grant; }, turnOff: async () => { state = 'off'; } };
    await A.bindQueriesCard(document, { access, available: true });
    const status = document.getElementById('bingQueriesStatus'), on = document.getElementById('bingQueriesOn'), off = document.getElementById('bingQueriesOff');
    on.click(); await settled();
    expect(status.textContent).toBe('Off: access to bing.com is not allowed.');
    grant = true; on.click(); await settled();
    expect([status.textContent, on.hidden, off.hidden]).toEqual(['On.', true, false]);
    off.click(); await settled();
    expect(status.textContent).toBe('Off.');
    await A.bindQueriesCard(document, { access, available: false });
    expect(document.getElementById('bing-queries').hidden).toBe(true);
  });
});
