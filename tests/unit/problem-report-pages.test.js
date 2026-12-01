// "Report a problem" (1.15.3) on the pages: Settings has the section, About
// links to it, the pages and the worker load the recorder, and "Your data"
// says what is kept and what the click sends.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const Y = require('../../extension/src/lib/your-data.js');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const parse = (file) => new DOMParser().parseFromString(read(file), 'text/html');
const scripts = (html) => [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);

const OPTIONS = [
  ['extension/src/options/options.html', 'the page', '../lib/problem-report.js'],
  ['preview/options.html', 'the preview harness copy', '../extension/src/lib/problem-report.js']
];

describe.each(OPTIONS)('%s (%s): the Report a problem section', (file, _what, lib) => {
  const doc = parse(file);
  const section = doc.getElementById('report-a-problem');

  it('is the last section, after the keyboard shortcut', () => {
    expect(section).not.toBeNull();
    expect(doc.getElementById('shortcutSection').nextElementSibling).toBe(section);
    expect(section.querySelector('.section-title').textContent).toBe('Report a problem');
  });

  it('says where the report goes, that it is public and what it needs', () => {
    const words = section.textContent.replace(/\s+/g, ' ');
    expect(words).toContain('opens SEO Bandwagon’s bug form on GitHub');
    expect(words).toContain('anyone can read a report');
    expect(words).toContain('You need a GitHub account');
    expect(words).toContain('Nothing is sent until you click');
  });

  it('shows what will be filled in, lets the errors be left out or forgotten, and has the one button that sends', () => {
    expect(section.querySelector('#reportDetails')).not.toBeNull();
    const include = section.querySelector('#reportIncludeErrors');
    expect(include.type).toBe('checkbox');
    expect(include.checked).toBe(true);
    expect(section.querySelector('#reportOpen').textContent).toBe('Open the bug form on GitHub');
    expect(section.querySelector('#reportForget').textContent).toBe('Forget these errors');
  });

  it('gives a way in for someone with no GitHub account', () => {
    const contact = section.querySelector('#reportContact');
    expect(contact.getAttribute('href')).toMatch(/^https:\/\/seobandwagon\.com\/contact\?utm_source=chrome_extension&utm_medium=extension&utm_campaign=options$/);
  });

  it('loads the recorder before the page\'s own script', () => {
    const list = scripts(read(file));
    expect(list).toContain(lib);
    expect(list.indexOf(lib)).toBeLessThan(list.findIndex((s) => /(^|\/)options\.js$/.test(s)));
  });
});

describe('the recorder is loaded where the extension runs', () => {
  const PAGES = ['popup/popup.html', 'panel/panel.html', 'sidepanel/sidepanel.html', 'options/options.html', 'newtab/newtab.html', 'history/history.html', 'your-data/your-data.html'];

  it.each(PAGES)('%s loads it right after browser.js, before anything that could fail', (page) => {
    const list = scripts(read(`extension/src/${page}`));
    expect(list[list.indexOf('../lib/browser.js') + 1]).toBe('../lib/problem-report.js');
  });

  it('the worker imports it with its first libraries, where the Firefox manifest reads them', () => {
    const worker = read('extension/src/background/service-worker.js');
    // The first call, not the word in the file's opening comment.
    const first = worker.match(/^if \(typeof importScripts === 'function'\) importScripts\(([^)]*)\)/m)[1];
    expect(first).toContain("'../lib/browser.js', '../lib/problem-report.js'");
  });

  it('no script that runs inside a web page loads it', () => {
    const manifest = JSON.parse(read('extension/manifest.json'));
    const inPages = manifest.content_scripts.flatMap((c) => c.js || []);
    expect(inPages.some((f) => f.includes('problem-report'))).toBe(false);
  });
});

describe('About links to the section', () => {
  it('in place of the bare link to GitHub', () => {
    const about = read('extension/src/popup/structured-data.js');
    expect(about).toContain('href="../options/options.html#report-a-problem"');
    expect(about).not.toContain('issues/new/choose');
  });
});

describe('Your data says what is kept and what the click sends', () => {
  it('lists the recorded errors among what stays on the device', () => {
    const row = Y.ON_DEVICE.find((r) => r.id === 'errors');
    expect(row.title).toBe('Errors the extension hits');
    expect(row.text).toMatch(/last 3 errors/);
    expect(row.text).toMatch(/web addresses, email addresses and your account key removed/);
  });

  it('lists the bug form among the pages the extension opens, with what goes in its address', () => {
    const row = Y.VISITS.find((r) => r.id === 'report');
    expect(row.title).toBe('Reporting a problem');
    expect(row.text).toMatch(/GitHub/);
    expect(row.text).toMatch(/version/);
    expect(row.text).toMatch(/public/);
  });
});

describe('mount: the section at work on the Settings page', () => {
  const P = require('../../extension/src/lib/problem-report.js');
  const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';
  const LOG = [{ where: 'popup', at: '2026-12-01T18:20:00.000Z', text: 'TypeError: x is not a function\n    at paint (src/popup/popup.js:12:3)' }];

  async function setUp(log) {
    const data = log ? { [P.KEY]: log } : {};
    globalThis.chrome = {
      storage: {
        local: {
          async get(key) { return key in data ? { [key]: data[key] } : {}; },
          async set(obj) { Object.assign(data, obj); },
          async remove(key) { delete data[key]; }
        }
      }
    };
    const section = parse('extension/src/options/options.html').getElementById('report-a-problem');
    document.body.innerHTML = section.outerHTML;
    const opened = [];
    await P.mount(document, { version: '1.15.3', browser: P.browserLine('Chrome', UA), open: (url) => opened.push(url) });
    const $ = (id) => document.getElementById(id);
    return { data, opened, details: $('reportDetails'), include: $('reportIncludeErrors'), open: $('reportOpen'), forget: $('reportForget') };
  }

  it('shows the lines the form will be filled with, and the click opens the form with exactly those', async () => {
    const s = await setUp(LOG);
    expect(s.details.value).toBe(P.detailsText({ version: '1.15.3', browser: P.browserLine('Chrome', UA), log: LOG, include: true }));
    expect(s.opened).toEqual([]);
    s.open.click();
    expect(s.opened).toHaveLength(1);
    const u = new URL(s.opened[0]);
    expect(u.searchParams.get('version')).toBe('1.15.3');
    expect(u.searchParams.get('chrome')).toBe(`Chrome package · ${UA}`);
    expect(u.searchParams.get('logs')).toBe(P.logText(LOG));
    delete globalThis.chrome;
  });

  it('unticked, leaves the errors out of what is shown and of what is opened', async () => {
    const s = await setUp(LOG);
    s.include.checked = false;
    s.include.dispatchEvent(new Event('change'));
    expect(s.details.value).toMatch(/Recorded errors left out\.$/);
    s.open.click();
    expect(new URL(s.opened[0]).searchParams.has('logs')).toBe(false);
    delete globalThis.chrome;
  });

  it('Forget these errors empties the list', async () => {
    const s = await setUp(LOG);
    expect(s.forget.hidden).toBe(false);
    s.forget.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(s.data).toEqual({});
    expect(s.details.value).toMatch(/No errors recorded\.$/);
    expect(s.forget.hidden).toBe(true);
    delete globalThis.chrome;
  });

  it('with nothing recorded says so, and still opens the form with the version and browser', async () => {
    const s = await setUp(null);
    expect(s.details.value).toMatch(/No errors recorded\.$/);
    expect(s.forget.hidden).toBe(true);
    expect(s.include.disabled).toBe(true);
    s.open.click();
    const u = new URL(s.opened[0]);
    expect(u.searchParams.get('version')).toBe('1.15.3');
    expect(u.searchParams.has('logs')).toBe(false);
    delete globalThis.chrome;
  });
});
