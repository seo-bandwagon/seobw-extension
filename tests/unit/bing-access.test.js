// Turning Bing AI files on and off (src/lib/bing-access.js): the browser's
// access to bing.com, and the script that runs there only while both that
// and the person's yes are held.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const A = require('../../extension/src/lib/bing-access.js');
const BING = 'https://www.bing.com/*';

// A browser that remembers: grants, registered scripts, open tabs.
function browser(over) {
  const st = Object.assign({ origins: [], yes: false, scripts: [], tabs: [], injected: [], removed: [], asked: [], told: [], grant: true, log: [] }, over);
  const holds = (o) => st.origins.includes(o) || st.origins.includes('<all_urls>');
  st.chrome = {
    permissions: {
      request: vi.fn((p) => { st.asked.push(p); st.log.push('ask'); if (st.grant) st.origins.push(...p.origins); return Promise.resolve(st.grant); }),
      contains: vi.fn(async (p) => p.origins.every(holds)),
      remove: vi.fn(async (p) => { st.removed.push(p); st.origins = st.origins.filter((o) => !p.origins.includes(o)); return true; })
    },
    scripting: {
      getRegisteredContentScripts: vi.fn(async ({ ids }) => st.scripts.filter((s) => ids.includes(s.id))),
      registerContentScripts: vi.fn(async (list) => {
        await null;
        for (const s of list) { if (st.scripts.some((x) => x.id === s.id)) throw new Error('Duplicate script ID'); st.scripts.push(s); }
      }),
      unregisterContentScripts: vi.fn(async ({ ids }) => { st.scripts = st.scripts.filter((s) => !ids.includes(s.id)); }),
      executeScript: vi.fn(async (o) => { if (o.target.tabId === 13) throw new Error('No tab'); st.injected.push(o); })
    },
    tabs: { query: vi.fn(async () => st.tabs), sendMessage: vi.fn(async (id, m) => { if (id === 13) throw new Error('No receiver'); st.told.push([id, m]); }) }
  };
  st.consent = {
    accept: vi.fn(async () => { st.log.push('yes'); st.yes = true; return true; }),
    withdraw: vi.fn(async () => { st.yes = false; }),
    acceptance: vi.fn(async () => (st.yes ? { acceptedAt: '2026-12-23T00:00:00.000Z', version: 1 } : null))
  };
  st.access = A.create({ chrome: st.chrome, consent: st.consent });
  return st;
}

const settled = () => new Promise((r) => setTimeout(r, 0));
let b;
beforeEach(() => { b = browser(); });

describe('turnOn', () => {
  it('asks for bing.com and nothing else, inside the click, before the yes is recorded', async () => {
    const done = b.access.turnOn();
    expect(b.asked).toEqual([{ origins: [BING] }]);
    expect(await done).toBe(true);
    expect(b.log).toEqual(['ask', 'yes']);
    expect(b.consent.accept).toHaveBeenCalledWith('bingAiFiles');
  });

  it('a refused question records no yes', async () => {
    b = browser({ grant: false });
    expect(await b.access.turnOn()).toBe(false);
    expect(b.consent.accept).not.toHaveBeenCalled();
    b.chrome.permissions.request.mockRejectedValue(new Error('gesture'));
    expect(await b.access.turnOn()).toBe(false);
  });
});

describe('turnOff', () => {
  it('takes the yes back and gives bing.com back', async () => {
    b = browser({ yes: true, origins: [BING] });
    await b.access.turnOff();
    expect(b.yes).toBe(false);
    expect(b.removed).toEqual([{ origins: [BING] }]);
  });

  it('leaves an all-sites grant alone', async () => {
    b = browser({ yes: true, origins: ['<all_urls>'] });
    await b.access.turnOff();
    expect(b.yes).toBe(false);
    expect(b.removed).toEqual([]);
    expect(b.origins).toEqual(['<all_urls>']);
  });
});

describe('state: what the switches show', () => {
  it('on needs both; a yes without access says so', async () => {
    expect((await b.access.state()).state).toBe('off');
    b.yes = true;
    expect((await b.access.state()).state).toBe('no_access');
    b.origins = ['<all_urls>'];
    expect(await b.access.state()).toEqual({ state: 'on', acceptedAt: '2026-12-23T00:00:00.000Z' });
    b.yes = false;
    expect((await b.access.state()).state).toBe('off');
  });
});

describe('sync: the script runs only while both are held', () => {
  it('registers once, on Webmaster Tools only, before Bing’s page starts', async () => {
    b = browser({ yes: true, origins: [BING] });
    expect(await b.access.sync()).toBe('on');
    expect(await b.access.sync()).toBe('on');
    expect(b.scripts).toEqual([{ id: 'sbw-bing-ai', matches: ['https://www.bing.com/webmasters/*'], js: A.FILES, runAt: 'document_start', persistAcrossSessions: true }]);
    expect(b.chrome.scripting.registerContentScripts).toHaveBeenCalledTimes(1);
  });

  it('two at once register once', async () => {
    b = browser({ yes: true, origins: [BING] });
    expect(await Promise.all([b.access.sync(), b.access.sync()])).toEqual(['on', 'on']);
    expect(b.scripts).toHaveLength(1);
  });

  it('a yes without access, and access without a yes, are both off', async () => {
    b = browser({ yes: true });
    expect(await b.access.sync()).toBe('off');
    b = browser({ origins: ['<all_urls>'] });
    expect(await b.access.sync()).toBe('off');
    expect(b.scripts).toEqual([]);
    expect(b.injected).toEqual([]);
  });

  it('goes when either goes', async () => {
    b = browser({ yes: true, origins: [BING] });
    await b.access.sync();
    b.yes = false;
    expect(await b.access.sync()).toBe('off');
    expect(b.scripts).toEqual([]);
  });

  it('reaches a Bing tab that is already open, once, and a tab that refuses stops nothing', async () => {
    b = browser({ yes: true, origins: [BING], tabs: [{ id: 13 }, { id: 4 }, { id: 5, discarded: true }] });
    await b.access.sync();
    await b.access.sync();
    await settled();
    expect(b.chrome.tabs.query).toHaveBeenCalledWith({ url: ['https://www.bing.com/webmasters/*'] });
    expect(b.injected).toEqual([{ target: { tabId: 4 }, files: A.FILES }]);
  });

  it('a Bing tab that never finishes loading holds nothing up', async () => {
    b = browser({ yes: true, origins: [BING], tabs: [{ id: 9 }, { id: 4 }] });
    const real = b.chrome.scripting.executeScript;
    b.chrome.scripting.executeScript = vi.fn((o) => (o.target.tabId === 9 ? new Promise(() => {}) : real(o)));
    expect(await b.access.sync()).toBe('on');
    await settled();
    expect(b.injected.map((o) => o.target.tabId)).toEqual([4]);
    b.yes = false;
    expect(await b.access.sync()).toBe('off');
    expect(b.scripts).toEqual([]);
  });

  it('turned off, it tells the open Bing tabs to stop listening', async () => {
    b = browser({ yes: true, origins: [BING], tabs: [{ id: 13 }, { id: 4 }] });
    await b.access.sync();
    b.yes = false;
    await b.access.sync();
    await settled();
    expect(b.told).toEqual([[4, { action: 'bingAiOff' }]]);
  });

  it('access taken away takes the yes back: allowing all sites later does not turn it on again', async () => {
    b = browser({ yes: true, origins: [BING] });
    await b.access.sync();
    b.origins = [];
    expect(await b.access.sync()).toBe('off');
    expect(b.yes).toBe(false);
    b.origins = ['<all_urls>'];
    expect(await b.access.sync()).toBe('off');
    expect(b.scripts).toEqual([]);
  });

  it('a check of the access that fails takes nothing back', async () => {
    b = browser({ yes: true, origins: [BING] });
    b.chrome.permissions.contains.mockRejectedValueOnce(new Error('x'));
    await b.access.sync();
    expect(b.yes).toBe(true);
    expect(await b.access.sync()).toBe('on');
  });

  it('a failure does not stop the next one', async () => {
    b = browser({ yes: true, origins: [BING] });
    b.chrome.scripting.registerContentScripts.mockRejectedValueOnce(new Error('x'));
    expect(await b.access.sync()).toBe('off');
    expect(await b.access.sync()).toBe('on');
  });
});

describe('the package', () => {
  const root = path.resolve(__dirname, '../../extension');
  it('has the files the script names', () => {
    expect(A.FILES).toEqual(['src/lib/bing-files.js', 'src/content/bing-ai.js']);
  });

  it('asks for nothing at install: bing.com is nowhere in the manifest', () => {
    const text = readFileSync(path.join(root, 'manifest.json'), 'utf8');
    const { host_permissions, optional_host_permissions, content_scripts, permissions } = JSON.parse(text);
    expect(JSON.stringify({ host_permissions, optional_host_permissions, content_scripts, permissions })).not.toMatch(/bing/i);
    expect(host_permissions).toEqual(['https://seobandwagon.com/*', 'https://search.google.com/*']);
    expect(optional_host_permissions).toContain('<all_urls>');
  });
});
