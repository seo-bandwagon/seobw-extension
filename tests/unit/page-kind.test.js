// src/lib/page-kind.js: what kind of page a tab's address is, and which tab
// of the one side panel that kind belongs to.
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

await import('../../extension/src/lib/page-kind.js');
const K = globalThis.SBWPageKind;

const deps = {
  isOwn: (h) => h === 'acme.com' || h.endsWith('.acme.com'),
  isDirectory: (u) => /yelp\.com|bing\.com|acme\.com/.test(u)
};
const k = (u) => K.kindOf(u, deps);

// The hosts in each file's own GOOGLE_SERP_HOSTS block, read from its text so
// that a host added to one list alone is caught.
function hostsIn(file) {
  const src = fs.readFileSync(path.resolve(__dirname, '../../extension/src/lib', file), 'utf8');
  const block = src.match(/GOOGLE_SERP_HOSTS = new Set\(\[([\s\S]*?)\]\)/);
  return block ? entries(block[1]) : [];
}

// Quoted entries, commas and whitespace, and nothing else: an entry written
// another way must not slip past.
function entries(block) {
  const rest = block.replace(/'[^'"`\\\n]+'/g, '').replace(/[\s,]/g, '');
  if (rest) throw new Error(`GOOGLE_SERP_HOSTS holds more than quoted hosts: ${rest}`);
  return [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
}

const DATA_HOSTS = hostsIn('sbw-data.js');
const KIND_HOSTS = hostsIn('page-kind.js');
const HOSTS = [...new Set([...DATA_HOSTS, ...KIND_HOSTS])];

const ADDRESSES = [
  ...HOSTS.map((h) => `https://${h}/search?q=plumber`),
  'http://www.google.com/search',
  'HTTPS://WWW.GOOGLE.COM/search?q=x',
  'https://www.google.com:443/search?q=x#top',
  'https://www.google.com/',
  'https://www.google.com/search/',
  'https://www.google.com/Search?q=x',
  'https://www.google.com/maps',
  'https://google.com/search?q=x',
  'https://news.google.com/search?q=x',
  'https://www.google.com.evil.test/search?q=x',
  'https://example.org/search?q=x',
  'ftp://www.google.com/search?q=x',
  'chrome://extensions',
  'chrome-extension://abc/src/sidepanel/sidepanel.html',
  'about:blank',
  'file:///a.pdf',
  'data:text/html,hi',
  'www.google.com/search?q=x',
  'http://',
  'https://[bad',
  'http:example.com',
  ' https://example.org/',
  'not a url',
  '',
  undefined,
  null
];

describe('kindOf', () => {
  it('tests google before anything else', () => {
    const d = { isOwn: () => true, isDirectory: () => true };
    expect(K.kindOf('https://www.google.com/search?q=x', d)).toBe('google');
  });

  it('a Google page that is not results is other', () => expect(k('https://www.google.com/maps')).toBe('other'));

  it('non-web and empty addresses are none', () => {
    for (const u of ['chrome://extensions', 'about:blank', '', undefined, 'file:///a.pdf']) expect(k(u)).toBe('none');
  });

  it('own wins over directory', () => expect(k('https://www.acme.com/x')).toBe('own'));

  it('a directory is a directory', () => expect(k('https://www.yelp.com/biz/acme')).toBe('directory'));

  it('a Bing search is other, not a directory', () => expect(k('https://www.bing.com/search?q=x')).toBe('other'));

  it('Bing off /search is still a directory', () => expect(k('https://www.bing.com/maps')).toBe('directory'));

  it('anything else is other', () => expect(k('https://example.org/')).toBe('other'));

  it('asks isOwn about the lowercased host', () => {
    const isOwn = vi.fn(() => false);
    K.kindOf('https://WWW.Example.ORG:8080/A', { isOwn, isDirectory: () => false });
    expect(isOwn).toHaveBeenCalledWith('www.example.org');
  });

  it('never throws, whatever the address or the deps', () => {
    const broken = () => { throw new Error('no'); };
    for (const u of [...ADDRESSES, 42, {}, { toString: broken }, Symbol('u')]) {
      expect(() => K.kindOf(u, deps)).not.toThrow();
      expect(() => K.kindOf(u)).not.toThrow();
    }
    expect(K.kindOf('https://example.org/', { isOwn: broken, isDirectory: broken })).toBe('other');
    expect(K.kindOf({ toString: broken }, deps)).toBe('none');
  });
});

describe('agreement with sbw-data', () => {
  it('reads host lists of single-quoted entries only', () => {
    expect(entries("\n  'b.com', 'a.com',\n")).toEqual(['a.com', 'b.com']);
    for (const odd of ["'a.com', \"b.com\"", "'a.com', 'b' + TLD", "'a.com', ...MORE", "'a.com', // b.com", "'a.com', `b.com`"]) {
      expect(() => entries(odd), odd).toThrow(/more than quoted hosts/);
    }
  });

  it('lists the same Google hosts', () => {
    expect(DATA_HOSTS.length).toBeGreaterThan(0);
    expect(KIND_HOSTS).toEqual(DATA_HOSTS);
  });

  it('agrees with sbw-data on every address', async () => {
    const d = await import('../../extension/src/lib/sbw-data.js');
    expect(ADDRESSES.length).toBeGreaterThanOrEqual(12);
    for (const u of ADDRESSES) {
      expect([u, K.isGoogleSerp(u)]).toEqual([u, d.isGoogleSerpUrl(u)]);
      expect([u, K.isWeb(u) && !K.isGoogleSerp(u)]).toEqual([u, d.isAnalyzable(u)]);
    }
  });
});

describe('labels and tabs', () => {
  it('names every kind and the tab it belongs to', () => {
    expect(K.LABELS).toEqual({
      google: 'Google results',
      none: 'Nothing to read here',
      own: 'Your site',
      directory: 'Directory',
      other: 'Other site'
    });
    expect(K.KIND_TAB).toEqual({ google: 'search', own: 'page', directory: 'local', other: 'page', none: null });
  });

  it('moves to the kind\'s tab only when the kind changes', () => {
    const tabs = ['page', 'local', 'work'];
    expect(K.nextTab({ prevKind: 'other', kind: 'directory', current: 'page', tabs })).toBe('local');
    expect(K.nextTab({ prevKind: 'directory', kind: 'directory', current: 'work', tabs })).toBe('work');
    expect(K.nextTab({ prevKind: 'other', kind: 'google', current: 'work', tabs })).toBe('page'); // no search tab yet
    expect(K.nextTab({ prevKind: 'own', kind: 'none', current: 'local', tabs })).toBe('local');
  });

  it('takes the search tab once there is one', () => {
    const tabs = ['page', 'search', 'local', 'work'];
    expect(K.nextTab({ prevKind: 'other', kind: 'google', current: 'work', tabs })).toBe('search');
  });
});
