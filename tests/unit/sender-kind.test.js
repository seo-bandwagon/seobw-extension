// src/lib/sender-kind.js: who the worker's accountSites answers. A content
// script (the sender has a tab) and a page of this extension; nothing else.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

await import('../../extension/src/lib/sender-kind.js');
const K = globalThis.SBWSenderKind;

const runtime = { id: 'ourid', getURL: (p) => `chrome-extension://ourid/${p}` };
const page = 'chrome-extension://ourid/src/sidepanel/sidepanel.html';

describe('isContentOrOwnPage', () => {
  it('a sender with a tab', () => {
    expect(K.isContentOrOwnPage({ id: 'ourid', tab: { id: 1 }, url: 'https://www.google.com/search?q=a' }, runtime)).toBe(true);
  });

  it('a page of this extension, which has no tab', () => {
    expect(K.isContentOrOwnPage({ id: 'ourid', url: page }, runtime)).toBe(true);
  });

  it('a sender with neither is not', () => {
    for (const sender of [
      {},
      { id: 'ourid' },
      { url: page },
      { id: 'other', url: page },
      { id: 'ourid', url: 'https://seobandwagon.com/' },
      { id: 'ourid', url: 'https://example.com/chrome-extension://ourid/' },
      undefined
    ]) {
      expect(K.isContentOrOwnPage(sender, runtime), JSON.stringify(sender)).toBe(false);
    }
  });
});

describe('isOwnPage', () => {
  it('a page of this extension, in a tab or not, and nothing on the web', () => {
    expect(K.isOwnPage({ id: 'ourid', url: page }, runtime)).toBe(true);
    expect(K.isOwnPage({ id: 'ourid', url: page, tab: { id: 1 } }, runtime)).toBe(true);
    for (const sender of [
      { id: 'ourid', tab: { id: 1 }, url: 'https://yelp.com/' }, { id: 'ourid', tab: { id: 1 } }, { id: 'other', url: page }, {}, undefined
    ]) expect(K.isOwnPage(sender, runtime), JSON.stringify(sender)).toBe(false);
  });
});

describe('the worker', () => {
  const sw = fs.readFileSync('extension/src/background/service-worker.js', 'utf8');

  it('loads sender-kind.js', () => {
    expect(sw).toMatch(/importScripts\([^)]*'\.\.\/lib\/sender-kind\.js'/);
  });

  it('answers accountSites by that test, asynchronously', () => {
    expect(sw).toMatch(/if \(request\.action === 'accountSites' && SBWSenderKind\.isContentOrOwnPage\(sender, chrome\.runtime\)\) \{\s*refreshAccountSites\(\)\.then\(sendResponse, \(\) => sendResponse\(\{ ok: false, sites: null \}\)\);\s*return true;\s*\}/);
  });
});
