// "Report a problem" (1.15.3): Settings opens the repository's bug form with
// the version, the browser and the last errors the extension hit filled in.
// The form is public, so what it is filled with carries no web address, no
// email address and no account key, and nothing leaves the browser before
// the person's click.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

await import('../../extension/src/lib/problem-report.js');
const P = globalThis.SBWProblemReport;
const root = path.resolve(__dirname, '../..');

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
const NOW = Date.UTC(2026, 11, 1, 18, 20, 0);

function fakeStorage({ failing = false } = {}) {
  const data = {};
  let sets = 0;
  return {
    data,
    get sets() { return sets; },
    local: {
      async get(key) {
        if (failing) throw new Error('storage is gone');
        return key in data ? { [key]: data[key] } : {};
      },
      async set(obj) {
        if (failing) throw new Error('storage is gone');
        sets += 1;
        Object.assign(data, JSON.parse(JSON.stringify(obj)));
      },
      async remove(key) { delete data[key]; }
    }
  };
}

describe('scrub: what may go into a public report', () => {
  it('takes out an account key', () => {
    const out = P.scrub('401 for key sbw_live_Abc123DEF456ghi789');
    expect(out).toBe('401 for key [key removed]');
  });

  it('takes out an email address', () => {
    expect(P.scrub('no account for jo.smith+seo@example.com')).toBe('no account for [email removed]');
  });

  it('takes out a web address, with its search terms', () => {
    const out = P.scrub('Cannot access contents of url "https://client.example/pricing?q=best+injury+lawyer". Extension manifest must request permission');
    expect(out).toBe('Cannot access contents of url "[address removed]". Extension manifest must request permission');
  });

  it('takes out addresses of other kinds too', () => {
    expect(P.scrub('opened file:///Users/jo/Clients/acme.html and blob:https://a.example/123')).toBe('opened [address removed] and [address removed]');
  });

  it('keeps the extension\'s own file and line, without the extension\'s address', () => {
    expect(P.scrub('at paint (chrome-extension://abcdefghijklmnopabcdefghijklmnop/src/popup/popup.js:12:3)')).toBe('at paint (src/popup/popup.js:12:3)');
    expect(P.scrub('at moz-extension://1b2c3d4e-0000-4000-8000-123456789abc/src/sidepanel/frame.js:4:9')).toBe('at src/sidepanel/frame.js:4:9');
  });

  it('leaves an ordinary message as it is', () => {
    expect(P.scrub('SBW.postCapture is not a function')).toBe('SBW.postCapture is not a function');
  });

  it('cuts a long text short', () => {
    const out = P.scrub('x'.repeat(5000), 300);
    expect(out.length).toBeLessThanOrEqual(300);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('entry: one recorded error', () => {
  it('reads an Error: its name and message, then the extension\'s own frames', () => {
    const err = new TypeError('x is not a function');
    err.stack = [
      'TypeError: x is not a function',
      '    at paint (chrome-extension://abcdefghijklmnopabcdefghijklmnop/src/popup/popup.js:12:3)',
      '    at chrome-extension://abcdefghijklmnopabcdefghijklmnop/src/popup/popup.js:40:1',
      '    at https://client.example/app.js:1:1'
    ].join('\n');
    const e = P.entry('popup', err, NOW);
    expect(e).toEqual({
      where: 'popup',
      at: '2026-12-01T18:20:00.000Z',
      text: 'TypeError: x is not a function\n    at paint (src/popup/popup.js:12:3)\n    at src/popup/popup.js:40:1'
    });
  });

  it('keeps at most four frames', () => {
    const err = new Error('deep');
    err.stack = ['Error: deep'].concat(Array.from({ length: 12 }, (_, i) => `    at f${i} (chrome-extension://abcdefghijklmnopabcdefghijklmnop/src/lib/api.js:${i + 1}:1)`)).join('\n');
    expect(P.entry('background', err, NOW).text.split('\n')).toHaveLength(5);
  });

  it('reads what a rejected promise gave: a string, or nothing at all', () => {
    expect(P.entry('panel', 'the tab was closed', NOW).text).toBe('the tab was closed');
    expect(P.entry('panel', undefined, NOW).text).toBe('Unknown error');
    expect(P.entry('panel', { code: 7 }, NOW).text).toBe('Unknown error');
  });

  it('reads an error event that carries no Error: its message and place', () => {
    const e = P.entry('panel', { message: 'Uncaught ReferenceError: y is not defined', filename: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/src/sidepanel/frame.js', lineno: 4, colno: 9 }, NOW);
    expect(e.text).toBe('Uncaught ReferenceError: y is not defined\n    at src/sidepanel/frame.js:4:9');
  });

  it('scrubs the message', () => {
    const e = P.entry('background', new Error('refused https://www.google.com/search?q=acme+dental+reviews for jo@example.com'), NOW);
    expect(e.text.split('\n')[0]).toBe('Error: refused [address removed] for [email removed]');
  });
});

describe('add: the last three errors, newest first', () => {
  const e = (text, at = '2026-12-01T18:20:00.000Z') => ({ where: 'popup', at, text });

  it('puts the newest first and keeps three', () => {
    let log = [];
    for (const t of ['one', 'two', 'three', 'four']) log = P.add(log, e(t));
    expect(log.map((x) => x.text)).toEqual(['four', 'three', 'two']);
    expect(P.MAX).toBe(3);
  });

  it('does not let one error repeated push the others out', () => {
    let log = [e('one'), e('zero')];
    log = P.add(log, e('one', '2026-12-01T18:25:00.000Z'));
    expect(log.map((x) => x.text)).toEqual(['one', 'zero']);
    expect(log[0].at).toBe('2026-12-01T18:25:00.000Z');
  });

  it('starts from anything that is not a list', () => {
    expect(P.add(undefined, e('one'))).toEqual([e('one')]);
    expect(P.add('junk', e('one'))).toEqual([e('one')]);
  });
});

describe('what the form is filled with', () => {
  const log = [
    { where: 'popup', at: '2026-12-01T18:20:00.000Z', text: 'TypeError: x is not a function\n    at paint (src/popup/popup.js:12:3)' },
    { where: 'background', at: '2026-12-01T17:05:09.000Z', text: 'the tab was closed' }
  ];

  it('writes each error with when and where it happened', () => {
    expect(P.logText(log)).toBe(
      '[2026-12-01 18:20 UTC] popup\nTypeError: x is not a function\n    at paint (src/popup/popup.js:12:3)\n\n' +
      '[2026-12-01 17:05 UTC] background\nthe tab was closed'
    );
    expect(P.logText([])).toBe('');
  });

  it('names the package and gives the browser\'s own version line', () => {
    expect(P.browserLine('Chrome', UA)).toBe(`Chrome package · ${UA}`);
    expect(P.browserLine('Firefox', '')).toBe('Firefox package');
  });

  it('shows the person the same lines before they click', () => {
    expect(P.detailsText({ version: '1.15.3', browser: P.browserLine('Chrome', UA), log, include: true })).toBe(
      `Extension version: 1.15.3\nBrowser: Chrome package · ${UA}\n\nErrors the extension recorded:\n${P.logText(log)}`
    );
    expect(P.detailsText({ version: '1.15.3', browser: 'Chrome package', log: [], include: true })).toBe(
      'Extension version: 1.15.3\nBrowser: Chrome package\n\nNo errors recorded.'
    );
    expect(P.detailsText({ version: '1.15.3', browser: 'Chrome package', log, include: false })).toBe(
      'Extension version: 1.15.3\nBrowser: Chrome package\n\nRecorded errors left out.'
    );
  });
});

describe('reportUrl: the bug form\'s address', () => {
  const log = [{ where: 'popup', at: '2026-12-01T18:20:00.000Z', text: 'TypeError: x is not a function' }];

  it('opens this repository\'s bug form with the version, the browser and the errors', () => {
    const u = new URL(P.reportUrl({ version: '1.15.3', browser: `Chrome package · ${UA}`, log, include: true }));
    expect(u.origin + u.pathname).toBe('https://github.com/seo-bandwagon/seobw-extension/issues/new');
    expect(u.searchParams.get('template')).toBe('bug.yml');
    expect(u.searchParams.get('version')).toBe('1.15.3');
    expect(u.searchParams.get('chrome')).toBe(`Chrome package · ${UA}`);
    expect(u.searchParams.get('logs')).toBe('[2026-12-01 18:20 UTC] popup\nTypeError: x is not a function');
  });

  it('leaves the errors out when there are none, or the person unticked them', () => {
    expect(new URL(P.reportUrl({ version: '1.15.3', browser: 'Chrome package', log: [], include: true })).searchParams.has('logs')).toBe(false);
    expect(new URL(P.reportUrl({ version: '1.15.3', browser: 'Chrome package', log, include: false })).searchParams.has('logs')).toBe(false);
  });

  it('fills fields the bug form really has', () => {
    const form = fs.readFileSync(path.join(root, '.github/ISSUE_TEMPLATE/bug.yml'), 'utf8');
    const u = new URL(P.reportUrl({ version: '1.15.3', browser: 'Chrome package', log, include: true }));
    const filled = [...u.searchParams.keys()].filter((k) => k !== 'template');
    expect(filled).toEqual(['version', 'chrome', 'logs']);
    for (const id of filled) expect(form).toMatch(new RegExp(`^\\s+id: ${id}$`, 'm'));
  });

  it('stays a usable address with three long errors', () => {
    const long = Array.from({ length: 3 }, (_, i) => P.entry('popup', new Error(`${i} ` + 'y'.repeat(4000)), NOW));
    expect(P.reportUrl({ version: '1.15.3', browser: `Chrome package · ${UA}`, log: long, include: true }).length).toBeLessThan(6000);
  });
});

describe('record, read and clear: kept in this browser only', () => {
  let store;
  beforeEach(() => { store = fakeStorage(); globalThis.chrome = { storage: store }; });
  afterEach(() => { delete globalThis.chrome; });

  it('keeps an error in storage.local, and nowhere else', async () => {
    await P.record('popup', new Error('boom'), NOW);
    expect(Object.keys(store.data)).toEqual([P.KEY]);
    expect(await P.read()).toEqual([{ where: 'popup', at: '2026-12-01T18:20:00.000Z', text: expect.stringMatching(/^Error: boom/) }]);
  });

  it('forgets them on request', async () => {
    await P.record('popup', new Error('boom to forget'), NOW);
    expect(await P.read()).toHaveLength(1);
    await P.clear();
    expect(await P.read()).toEqual([]);
    expect(store.data).toEqual({});
  });

  it('writes once for an error that repeats within ten seconds', async () => {
    await P.record('panel', new Error('loop'), NOW);
    await P.record('panel', new Error('loop'), NOW + 2000);
    await P.record('panel', new Error('loop'), NOW + 9000);
    expect(store.sets).toBe(1);
    await P.record('panel', new Error('loop'), NOW + 11000);
    expect(store.sets).toBe(2);
  });

  it('never throws, so recording an error cannot cause one', async () => {
    globalThis.chrome = { storage: fakeStorage({ failing: true }) };
    await expect(P.record('popup', new Error('boom'), NOW + 60000)).resolves.toBeUndefined();
    await expect(P.read()).resolves.toEqual([]);
    delete globalThis.chrome;
    await expect(P.record('popup', new Error('no chrome'), NOW + 120000)).resolves.toBeUndefined();
  });
});

describe('watch: errors nothing else caught', () => {
  let store;
  beforeEach(() => { store = fakeStorage(); globalThis.chrome = { storage: store }; });
  afterEach(() => { delete globalThis.chrome; });

  async function settled() { await new Promise((r) => setTimeout(r, 0)); }

  it('records an uncaught error in the page or worker it watches', async () => {
    const scope = new EventTarget();
    P.watch(scope, 'sidepanel');
    const ev = new Event('error');
    ev.error = new RangeError('watched uncaught');
    scope.dispatchEvent(ev);
    await settled();
    const [e] = await P.read();
    expect(e.where).toBe('sidepanel');
    expect(e.text).toMatch(/^RangeError: watched uncaught/);
  });

  it('records a promise nobody caught', async () => {
    const scope = new EventTarget();
    P.watch(scope, 'background');
    const ev = new Event('unhandledrejection');
    ev.reason = new Error('watched rejection');
    scope.dispatchEvent(ev);
    await settled();
    const [e] = await P.read();
    expect(e.where).toBe('background');
    expect(e.text).toMatch(/^Error: watched rejection/);
  });
});

describe('whereFrom: which part of the extension a file is', () => {
  it('names a page by its file, and the worker "background" in every package', () => {
    expect(P.whereFrom('/src/popup/popup.html')).toBe('popup');
    expect(P.whereFrom('/src/options/options.html')).toBe('options');
    expect(P.whereFrom('/src/background/service-worker.js')).toBe('background');
    expect(P.whereFrom('/_generated_background_page.html')).toBe('background');
    expect(P.whereFrom('')).toBe('extension');
  });
});
