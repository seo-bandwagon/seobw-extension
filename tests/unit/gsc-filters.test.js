// The Query filters menu on Search Console (src/lib/gsc-filters.js): the
// patterns, the report's address, and the menu.

import { describe, it, expect, vi, beforeEach } from 'vitest';

const F = require('../../extension/src/lib/gsc-filters.js');
const REPORT = 'https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Aexample.com&breakdown=page&num_of_days=28';
const hits = (pattern, q) => new RegExp(pattern, 'i').test(q); // Search Console ignores case

const BOT = ['17536: rank tracking for local web search', '55: what is the best rank tracker for a small local business', '11500: best rank tracker price', '9: semrush vs ahrefs'];

describe('the patterns', () => {
  it('bot queries: a number and a colon first, and nothing else', () => {
    BOT.forEach((q) => expect(hits(F.showPattern('bots'), q), q).toBe(true));
    ['2026 rank tracker', 'best 10 seo tools', 'ratio 16: 9'].forEach((q) => expect(hits(F.showPattern('bots'), q), q).toBe(false));
  });

  it('long queries: counts words, with and without bot queries', () => {
    const n = (count) => Array.from({ length: count }, (_, i) => 'w' + i).join(' ');
    for (const words of F.LENGTHS) {
      for (const noBots of [true, false]) {
        const p = F.showPattern('long', { words, noBots });
        expect(hits(p, n(words)), p).toBe(true);
        expect(hits(p, n(words - 1)), p).toBe(false);
        expect(hits(p, '123: ' + n(words)), p).toBe(!noBots);
      }
    }
    const p = F.showPattern('long', { words: 7 });
    ['10 best rank tracking tools for local seo', '3d printing shops near me open late today', "what's the best tracker for my shop"].forEach((q) => expect(hits(p, q), q).toBe(true));
  });

  it('comparisons and buying: whole words, and bot queries left out unless asked for', () => {
    const c = F.showPattern('comparisons');
    ['semrush vs ahrefs', 'vs ahrefs', 'ahrefs alternative', '5 tools better than moz'].forEach((q) => expect(hits(c, q), q).toBe(true));
    expect(hits(c, 'vsco seo')).toBe(false);
    const b = F.showPattern('buying');
    ['rank tracker pricing', 'price of seo', '10 best rank trackers', 'seo reviews', '2026 seo cost'].forEach((q) => expect(hits(b, q), q).toBe(true));
    expect(hits(b, 'costume ideas')).toBe(false);
    BOT.forEach((q) => { expect(hits(c, q), q).toBe(false); expect(hits(b, q), q).toBe(false); });
    expect(hits(F.showPattern('comparisons', { noBots: false }), BOT[3])).toBe(true);
  });

  it('hiding with bot queries left out hides both', () => {
    const p = F.hidePattern('buying');
    expect(hits(p, 'seo cost') && hits(p, BOT[0])).toBe(true);
    expect(hits(p, 'rank tracker')).toBe(false);
    expect(hits(F.hidePattern('buying', { noBots: false }), BOT[0])).toBe(false);
  });

  it('are all ones Search Console accepts', () => {
    for (const { id } of F.PRESETS) for (const noBots of [true, false]) for (const words of F.LENGTHS) {
      expect(F.regexProblem(F.showPattern(id, { words, noBots }))).toBe('');
      expect(F.regexProblem(F.hidePattern(id, { words, noBots }))).toBe('');
    }
  });
});

describe('the address', () => {
  it('~ shows, _ hides, and the rest of the report stays', () => {
    const show = new URL(F.filterUrl(REPORT + '&query=*old&page=*blog', '^\\d+: a b', 'show'));
    expect(show.searchParams.getAll('query')).toEqual(['~^\\d+: a b']);
    expect(show.search).not.toContain('+');
    expect(show.search).toContain('query=~%5E');
    for (const [k, v] of [['resource_id', 'sc-domain:example.com'], ['breakdown', 'page'], ['num_of_days', '28'], ['page', '*blog']]) expect(show.searchParams.get(k)).toBe(v);
    const hide = F.filterUrl(REPORT, '^\\d+:', 'hide');
    expect(hide.endsWith('&query=_%5E%5Cd%2B%3A')).toBe(true); // as Search Console writes it
    expect(F.activeFilter(hide)).toEqual({ mode: 'hide', regex: '^\\d+:' });
    expect(new URL(F.filterUrl(hide, '')).searchParams.has('query')).toBe(false);
  });

  it('reads only regex filters, and names them', () => {
    for (const q of ['', '&query=*seo', '&query=!seo', '&query=-seo']) expect(F.activeFilter(REPORT + q)).toBeNull();
    const name = (regex, mode) => F.nameOf({ regex, mode }, [{ name: 'Mine', regex: 'abc' }]);
    expect(name(F.showPattern('long', { words: 10, noBots: false }), 'show')).toBe('Long queries, 10+ words');
    expect(name(F.hidePattern('buying'), 'hide')).toBe('Buying');
    expect([name('abc', 'show'), name('zzz', 'show')]).toEqual(['Mine', 'Your regex']);
  });

  it('is the Google Search report only', () => {
    expect(F.isSearchReport(REPORT)).toBe(true);
    expect(F.isSearchReport(REPORT.replace('/search-console', '/u/1/search-console'))).toBe(true);
    expect(F.isSearchReport(REPORT.replace('search-analytics', 'discover'))).toBe(false);
  });
});

describe('a regex to save', () => {
  it('refuses what RE2 refuses, and keeps what it takes', () => {
    expect(F.regexProblem('^(?!\\d+:).*')).toMatch(/lookahead/);
    expect(F.regexProblem('(a)\\1')).toMatch(/backreferences/);
    expect(F.regexProblem('(a')).toMatch(/mistake/);
    expect(F.regexProblem('a'.repeat(4097))).toMatch(/4,096/);
    for (const ok of ['(?i)brand', '(?-i)Brand', '(?P<n>a)', 'a\\(?=b', '^(\\S+\\s+){6,}\\S+$']) expect(F.regexProblem(ok), ok).toBe('');
  });
});

describe('the menu', () => {
  let href, went, stored, menu;
  const settled = () => new Promise((r) => setTimeout(r, 0));
  const root = () => document.querySelector('.' + F.HOST_CLASS).shadowRoot;
  const button = (name) => [...root().querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent) === name);
  beforeEach(() => {
    document.body.innerHTML = '<div id="box"><div style="display:flex" id="bar"><div role="tablist"><div role="tab">Queries</div><div role="tab">Pages</div></div></div><table></table></div>';
    href = REPORT; went = []; stored = undefined;
    menu = F.create({ doc: document, href: () => href, go: (u) => went.push(u), store: { get: async () => stored, set: vi.fn(async (v) => { stored = JSON.parse(JSON.stringify(v)); }) } });
    menu.apply();
  });

  it('sits under the tabs, once, and settles', async () => {
    await settled();
    const host = document.querySelector('.' + F.HOST_CLASS);
    expect(document.getElementById('bar').nextElementSibling).toBe(host);
    menu.apply(); menu.apply();
    expect([...document.querySelectorAll('.' + F.HOST_CLASS)]).toEqual([host]);
    href = REPORT.replace('search-analytics', 'discover');
    menu.apply();
    expect(document.querySelector('.' + F.HOST_CLASS)).toBeNull();
  });

  it('opens the report with the filter clicked', async () => {
    button('Query filters').click(); await settled();
    expect(root().querySelector('.menu').hidden).toBe(false);
    button('Hide bot queries').click();
    button('Show long queries').click();
    expect(went.map((u) => F.activeFilter(u))).toEqual([
      { mode: 'hide', regex: '^\\d+:' }, { mode: 'show', regex: F.showPattern('long', { words: 7, noBots: true }) }]);
    expect(button('Hide long queries')).toBeUndefined();
  });

  it('says which filter is on, and clears it', async () => {
    href = F.filterUrl(REPORT, F.showPattern('bots'), 'hide');
    menu.apply(); await settled();
    expect(root().querySelector('.now').textContent).toBe('Bot queries: hidden');
    expect(button('Hide bot queries').getAttribute('aria-pressed')).toBe('true');
    button('Clear').click();
    expect(F.activeFilter(went[0])).toBeNull();
  });

  it('remembers the length and the bot choice', async () => {
    button('Query filters').click(); await settled();
    const pick = root().querySelector('select');
    pick.value = '10'; pick.dispatchEvent(new Event('change'));
    root().querySelector('.check input').click(); await settled();
    expect(stored).toMatchObject({ words: 10, noBots: false });
    button('Show long queries').click();
    expect(F.activeFilter(went[0]).regex).toBe('^(\\S+\\s+){9,}\\S+$');
  });

  it('saves a regex as written, refuses a bad one, and removes it', async () => {
    button('Query filters').click(); await settled();
    button('+ Save a regex').click();
    const [name, regex] = root().querySelectorAll('form input');
    const submit = () => root().querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    name.value = 'Mine'; regex.value = '(?!a)';
    submit(); await settled();
    expect(root().querySelector('.problem').textContent).toMatch(/lookahead/);
    expect(stored).toBeUndefined();
    regex.value = 'my shop|myshop';
    submit(); await settled();
    expect(stored.saved).toEqual([{ name: 'Mine', regex: 'my shop|myshop' }]);
    button('Hide Mine').click();
    expect(F.activeFilter(went[0])).toEqual({ mode: 'hide', regex: 'my shop|myshop' });
    button('Remove Mine').click(); await settled();
    expect(stored.saved).toEqual([]);
  });

  it('keeps typing from the page’s own shortcuts', async () => {
    const heard = vi.fn();
    document.body.addEventListener('keydown', heard);
    root().querySelector('form input').dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true, composed: true }));
    expect(heard).not.toHaveBeenCalled();
  });
});
