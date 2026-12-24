// The panel on Bing's AI Performance page (src/content/bing-ai.js): which
// downloads it notices, what each row says, and that only a real click on
// Save sends. Every name and figure is made up.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';

const F = require('../../extension/src/lib/bing-files.js');
const A = require('../../extension/src/lib/bing-access.js');
const Panel = require('../../extension/src/content/bing-ai.js');

const URL_AI = 'https://www.bing.com/webmasters/aiperformance?siteUrl=https://example.com/';
const DAYS = 'example.com_AIPerformanceOverviewStats_12_23_2026.csv';
const PAGES = 'example.com_AIPageStatsReport_12_23_2026.csv';
const SEARCHES = 'example.com_AISearchQueriesReport_12_23_2026.csv';
const settled = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };

let t;
function start(over) {
  t = Object.assign({
    href: URL_AI, alive: true, trusted: true, ready: { hasKey: true, accepted: true },
    answers: [], saves: [], opened: [], text: 'the file', size: 8
  }, over);
  t.stop = Panel.start({
    doc: document,
    files: F,
    href: () => t.href,
    alive: () => t.alive,
    isTrusted: () => t.trusted,
    today: () => '2026-12-23',
    read: vi.fn(async (url) => { t.readUrl = url; if (t.readFails) throw new Error('gone'); return { size: t.size, text: async () => t.text }; }),
    send: async (m) => {
      if (m.action === 'bingFileReady') return t.ready;
      if (m.action === 'bingFileSave') { t.saves.push(m); const a = t.answers.shift(); return typeof a === 'function' ? a() : a; }
      if (m.action === 'bingOpen') { t.opened.push(m); return { ok: true }; }
      return undefined;
    }
  });
}
function download(name, { href = 'blob:https://www.bing.com/1', attr = true } = {}) {
  const a = document.createElement('a');
  a.href = href;
  if (attr) a.setAttribute('download', name);
  document.body.append(a);
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
  let prevented;
  const see = (e) => { prevented = e.defaultPrevented; e.preventDefault(); };
  document.addEventListener('click', see, { once: true });
  a.dispatchEvent(ev);
  a.remove();
  return prevented;
}
const host = () => document.getElementById('sbw-bing-ai');
const rows = () => (host() ? [...host().shadowRoot.querySelectorAll('.row')] : []);
const btn = (row, text) => [...row.querySelectorAll('button')].find((b) => b.textContent === text);
const said = (row) => row.querySelector('[role="status"]').textContent;

beforeEach(() => {
  if (t) t.stop();
  document.body.innerHTML = '';
  start();
});

describe('which clicks it notices', () => {
  it('a CSV Bing’s page made, without delaying or stopping the download', async () => {
    expect(download(DAYS)).toBe(false);
    await settled();
    expect(t.readUrl).toBe('blob:https://www.bing.com/1');
    expect(rows()).toHaveLength(1);
    expect(rows()[0].querySelector('.title').textContent).toBe('Citations by day for example.com');
    expect(rows()[0].querySelector('.file').textContent).toBe(DAYS);
    expect(t.saves).toEqual([]);
  });

  it('nothing on Bing’s other pages, for other links, or before the yes', async () => {
    t.href = 'https://www.bing.com/webmasters/home';
    download(DAYS);
    t.href = URL_AI;
    download(DAYS, { attr: false });
    download(DAYS, { href: 'https://www.bing.com/file.csv' });
    download('report.xlsx');
    await settled();
    expect(t.readUrl).toBeUndefined();
    t.ready = { hasKey: true, accepted: false };
    download(DAYS);
    await settled();
    expect(host()).toBeNull();
  });

  it('turned off, it stops looking at downloads at all; an open panel stays to say so', async () => {
    download(DAYS); await settled();
    t.stop.listening(false);
    t.readUrl = undefined;
    download(PAGES); await settled();
    expect(t.readUrl).toBeUndefined();
    expect(rows()).toHaveLength(1);
  });

  it('stops by itself when the worker says it is off', async () => {
    t.ready = { hasKey: true, accepted: false };
    download(DAYS); await settled();
    t.readUrl = undefined;
    download(DAYS); await settled();
    expect(t.readUrl).toBeUndefined();
  });

  it('a script left behind by an update does nothing', async () => {
    t.alive = false;
    download(DAYS);
    await settled();
    expect(t.readUrl).toBeUndefined();
  });

  it('a name it does not know leads to the AI Search page, not to silence', async () => {
    download('example.com_SomethingNew_12_23_2026.csv');
    await settled();
    expect(said(rows()[0])).toBe('SEO Bandwagon does not recognize this file. You can add it on your AI Search page.');
    expect(btn(rows()[0], 'Save')).toBeUndefined();
    btn(rows()[0], 'Open AI Search').click();
    expect(t.opened).toEqual([{ action: 'bingOpen', page: 'ai-search' }]);
  });
});

describe('Save', () => {
  it('sends the daily file with its site and name, and says how it went', async () => {
    t.answers = [{ state: 'saved', site: 'example.com', citations: 1889 }];
    download(DAYS); await settled();
    btn(rows()[0], 'Save').click();
    expect(said(rows()[0])).toBe('Saving…');
    await settled();
    expect(t.saves).toEqual([{ action: 'bingFileSave', text: 'the file', fileName: DAYS, site: 'example.com' }]);
    expect(said(rows()[0])).toBe(`Saved. ${(1889).toLocaleString()} citations.`);
    btn(rows()[0], 'Open AI Search').click();
    expect(t.opened).toEqual([{ action: 'bingOpen', page: 'ai-search', site: 'example.com' }]);
  });

  it('a click a page script made sends nothing', async () => {
    download(DAYS); await settled();
    t.trusted = false;
    btn(rows()[0], 'Save').click();
    await settled();
    expect(t.saves).toEqual([]);
  });

  it('pages and searches wait for the dates; nothing is picked for the person', async () => {
    t.answers = [{ state: 'already', site: 'example.com', citations: 4 }];
    download(PAGES); await settled();
    const row = rows()[0];
    expect(row.querySelector('.title').textContent).toBe('Citations by page for example.com');
    expect(row.textContent).toContain('Which dates does this file cover?');
    expect([...row.querySelectorAll('[aria-pressed]')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]))
      .toEqual([['7 D', 'false'], ['30 D', 'false'], ['3 M', 'false'], ['6 M', 'false'], ['Custom', 'false']]);
    expect(btn(row, 'Save').disabled).toBe(true);
    btn(row, '30 D').click();
    expect(btn(row, '30 D').getAttribute('aria-pressed')).toBe('true');
    btn(row, 'Save').click(); await settled();
    expect(t.saves[0].period).toEqual({ preset: '30d' });
    expect(said(rows()[0])).toBe('Already saved.');
  });

  it('Custom takes two days in order, none after tomorrow', async () => {
    t.answers = [{ state: 'saved', citations: 1 }];
    download(SEARCHES); await settled();
    const row = rows()[0];
    btn(row, 'Custom').click();
    const [from, to] = row.querySelectorAll('input[type="date"]');
    const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set(from, '2026-12-10'); set(to, '2026-12-03');
    expect(btn(row, 'Save').disabled).toBe(true);
    set(to, '2027-01-03');
    expect(btn(row, 'Save').disabled).toBe(true);
    set(to, '2026-12-16');
    expect(btn(row, 'Save').disabled).toBe(false);
    btn(row, 'Save').click(); await settled();
    expect(t.saves[0].period).toEqual({ from: '2026-12-10', to: '2026-12-16' });
    expect(said(rows()[0])).toBe('Saved. 1 citation.');
  });
});

describe('what each answer says', () => {
  const cases = [
    [{ state: 'needs_consent' }, 'Saving Bing files is turned off.', 'Settings', { action: 'bingOpen', page: 'settings' }],
    [{ state: 'no_key' }, 'Connect free to save this file.', 'Connect free', { action: 'bingOpen', page: 'connect' }],
    [{ state: 'error', code: 'reconnect' }, 'Reconnect your account to save this file.', 'Connect', { action: 'bingOpen', page: 'connect' }],
    [{ state: 'error', code: 'refused', message: 'The pages in this file are on example.net, not example.com.' }, 'The pages in this file are on example.net, not example.com.'],
    [{ state: 'error', code: 'not_open', message: 'This feature is not open to your account.' }, 'This feature is not open to your account.'],
    [{ state: 'error', code: 'too_large' }, 'This file is over 5 MB. Export a shorter period.'],
    [{ state: 'error', code: 'rate_limited', retryAfter: 12 }, 'Too many files at once. Try again in 12 seconds.', 'Try again'],
    [{ state: 'error', code: 'unavailable' }, 'SEO Bandwagon did not answer. Your file is in your downloads.', 'Try again'],
    [undefined, 'SEO Bandwagon did not answer. Your file is in your downloads.', 'Try again'],
    [{ state: 'error', code: 'account_changed' }, 'This file went to the account that was connected when you pressed Save. This browser is now connected to another account.', 'Try again'],
    [{ state: 'error', code: 'error' }, 'This file was not saved. It is in your downloads.', 'Try again']
  ];
  it.each(cases)('%j', async (answer, words, button, message) => {
    t.answers = [answer];
    download(DAYS); await settled();
    btn(rows()[0], 'Save').click(); await settled();
    expect(said(rows()[0])).toBe(words);
    if (button) expect(btn(rows()[0], button)).toBeDefined();
    if (message) { btn(rows()[0], button).click(); expect(t.opened).toEqual([message]); }
    expect(btn(rows()[0], 'Dismiss')).toBeDefined();
  });

  it('Try again sends the same file once more, dates kept', async () => {
    t.answers = [{ state: 'error', code: 'unavailable' }, { state: 'saved', citations: 4 }];
    download(PAGES); await settled();
    btn(rows()[0], '7 D').click();
    btn(rows()[0], 'Save').click(); await settled();
    btn(rows()[0], 'Try again').click(); await settled();
    expect(t.saves).toHaveLength(2);
    expect(t.saves[1]).toEqual(t.saves[0]);
    expect(said(rows()[0])).toBe('Saved. 4 citations.');
  });

  it('without an account, it says so before anything is clicked, and saves once connected', async () => {
    t.ready = { hasKey: false, accepted: true };
    download(DAYS); await settled();
    expect(said(rows()[0])).toBe('Connect free to save this file.');
    t.ready = { hasKey: true, accepted: true };
    document.dispatchEvent(new Event('visibilitychange')); await settled();
    expect(btn(rows()[0], 'Save')).toBeDefined();
  });

  it('an old key: Reconnect stays until the person tries again, and the dates are kept', async () => {
    t.answers = [{ state: 'error', code: 'reconnect' }, { state: 'saved', citations: 4 }];
    download(PAGES); await settled();
    btn(rows()[0], '3 M').click();
    btn(rows()[0], 'Save').click(); await settled();
    document.dispatchEvent(new Event('visibilitychange')); await settled();
    expect(said(rows()[0])).toBe('Reconnect your account to save this file.');
    btn(rows()[0], 'Try again').click(); await settled();
    expect(t.saves[1].period).toEqual({ preset: '3m' });
    expect(said(rows()[0])).toBe('Saved. 4 citations.');
  });

  it('coming back from Connect or Settings keeps the dates already chosen', async () => {
    t.answers = [{ state: 'no_key' }];
    download(PAGES); await settled();
    btn(rows()[0], '30 D').click();
    btn(rows()[0], 'Save').click(); await settled();
    document.dispatchEvent(new Event('visibilitychange')); await settled();
    expect(btn(rows()[0], '30 D').getAttribute('aria-pressed')).toBe('true');
    expect(btn(rows()[0], 'Save').disabled).toBe(false);
  });

  it('…and two days typed under Custom', async () => {
    t.answers = [{ state: 'needs_consent' }];
    download(PAGES); await settled();
    btn(rows()[0], 'Custom').click();
    const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    const [from, to] = rows()[0].querySelectorAll('input[type="date"]');
    set(from, '2026-12-01'); set(to, '2026-12-07');
    btn(rows()[0], 'Save').click(); await settled();
    document.dispatchEvent(new Event('visibilitychange')); await settled();
    expect([...rows()[0].querySelectorAll('input[type="date"]')].map((i) => i.value)).toEqual(['2026-12-01', '2026-12-07']);
    expect(btn(rows()[0], 'Save').disabled).toBe(false);
  });

  it('a file over 5 MB, or one that could not be read, is never offered for saving', async () => {
    t.size = F.MAX_BYTES + 1;
    download(DAYS); await settled();
    expect(said(rows()[0])).toBe('This file is over 5 MB. Export a shorter period.');
    t.size = 8; t.readFails = true;
    download(DAYS); await settled();
    expect(said(rows()[0])).toBe('This file could not be read here. You can add it on your AI Search page.');
    for (const row of rows()) expect(btn(row, 'Save')).toBeUndefined();
  });
});

describe('several files', () => {
  it('each has its own row and its own answer, newest first', async () => {
    let first;
    t.answers = [() => new Promise((r) => { first = r; }), { state: 'already', citations: 2 }];
    download(DAYS); await settled();
    btn(rows()[0], 'Save').click();
    download(DAYS); await settled();
    expect(rows()).toHaveLength(2);
    btn(rows()[0], 'Save').click(); await settled();
    expect([said(rows()[0]), said(rows()[1])]).toEqual(['Already saved.', 'Saving…']);
    first({ state: 'saved', citations: 2 }); await settled();
    expect(said(rows()[1])).toBe('Saved. 2 citations.');
  });

  it('keeps five, dropping the oldest that is not being saved', async () => {
    t.answers = [() => new Promise(() => {})];
    download(DAYS); await settled();
    btn(rows()[0], 'Save').click();
    for (let i = 0; i < 6; i++) { download(PAGES); await settled(); }
    expect(rows()).toHaveLength(5);
    expect(said(rows()[4])).toBe('Saving…');
  });

  it('Dismiss takes a row away, and the panel with the last one', async () => {
    download(DAYS); download(PAGES); await settled();
    btn(rows()[0], 'Dismiss').click();
    expect(rows()).toHaveLength(1);
    btn(rows()[0], 'Dismiss').click();
    expect(host()).toBeNull();
  });
});

describe('the package', () => {
  it('has the files the registered script names', () => {
    for (const f of A.FILES) expect(existsSync(path.resolve(__dirname, '../../extension', f)), f).toBe(true);
  });
});
