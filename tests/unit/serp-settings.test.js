// The Google results settings (1.11.0, src/lib/serp-settings.js): their
// defaults, what a stored record can hold, your own sites, and saving.

import { describe, it, expect, vi } from 'vitest';

const S = require('../../extension/src/lib/serp-settings.js');

describe('defaults', () => {
  it('overlay on, figures on and loaded with the page, the panel below the results, Match Google', () => {
    expect(S.defaults()).toMatchObject({ overlay: true, figuresOn: true, load: 'auto', placement: 'bottom', look: 'google', collapsed: false, ownSites: [] });
  });

  it('shows the figures the study supports and fits one line: keywords and site traffic start off', () => {
    const on = Object.entries(S.defaults().figures).filter(([, v]) => v).map(([k]) => k);
    expect(on).toEqual(['pageReferringDomains', 'pageBacklinks', 'pageRank', 'pageTraffic', 'siteRank', 'siteReferringDomains', 'domainRating', 'domainAge', 'checklist']);
  });
});

describe('what storage can hold', () => {
  it('keeps known values and drops the rest', () => {
    const s = S.normalize({ overlay: 'yes', placement: 'left', look: 'dark', load: 'click', figures: { pageRank: false, bogus: true }, ownSites: 'x' });
    expect(s).toMatchObject({ overlay: true, placement: 'bottom', look: 'dark', load: 'click', ownSites: [] });
    expect(s.figures.pageRank).toBe(false);
    expect('bogus' in s.figures).toBe(false);
  });
});

describe('your own sites', () => {
  it('reads one site a line, as typed, into bare hosts', () => {
    expect(S.parseSiteList('https://www.Example.com/blog\nshop.example.org, not a site\n\nexample.com')).toEqual(['example.com', 'shop.example.org']);
  });

  it('marks a result on the site or under it, never one that only ends the same', () => {
    const sites = ['example.com'];
    expect(S.isOwnSite('example.com', sites)).toBe(true);
    expect(S.isOwnSite('blog.example.com', sites)).toBe(true);
    expect(S.isOwnSite('www.example.com', sites)).toBe(true);
    expect(S.isOwnSite('myexample.com', sites)).toBe(false);
    expect(S.isOwnSite('', sites)).toBe(false);
  });

  it('keeps at most 50', () => {
    const many = Array.from({ length: 60 }, (_, i) => `site${i}.example`);
    expect(S.parseSiteList(many.join('\n'))).toHaveLength(S.MAX_OWN_SITES);
  });
});

describe("the account's own sites (1.16.0)", () => {
  it('reads them from the /v1/me answer, as bare hosts, and none from an older website', () => {
    expect(S.accountSitesOf({ sites: ['Example.com', 'www.shop.example.org', 'not a site', 'example.com'] })).toEqual(['example.com', 'shop.example.org']);
    expect(S.accountSitesOf({ email: 'a@example.com' })).toEqual([]);
    expect(S.accountSitesOf({ sites: null })).toEqual([]);
    expect(S.accountSitesOf(undefined)).toEqual([]);
  });

  it("keeps an agency's long list, past the 50 a person types", () => {
    const many = Array.from({ length: 120 }, (_, i) => `client${i}.example`);
    expect(S.accountSitesOf({ sites: many })).toHaveLength(120);
    expect(S.accountSitesOf({ sites: many.concat(Array.from({ length: 600 }, (_, i) => `more${i}.example`)) })).toHaveLength(S.MAX_ACCOUNT_SITES);
  });

  it("marks the account's sites and the typed ones, each once", () => {
    expect(S.mergeSites(['example.com'], ['example.com', 'other.example'])).toEqual(['example.com', 'other.example']);
    expect(S.mergeSites([], [])).toEqual([]);
  });

  it('asks again when there is no answer or it is old, and only then', () => {
    const now = 1_000_000_000;
    expect(S.accountSitesStale(undefined, now)).toBe(true);
    expect(S.accountSitesStale({ data: { sites: [] } }, now)).toBe(true);
    // An answer from a website older than the field: fresh for the TTL, so
    // a run of searches is not a run of /v1/me requests.
    expect(S.accountSitesStale({ data: { email: 'a@example.com' }, at: now - 60_000 }, now)).toBe(false);
    expect(S.accountSitesStale({ data: { email: 'a@example.com' }, at: now - S.ACCOUNT_SITES_TTL_MS }, now)).toBe(true);
    expect(S.accountSitesStale({ data: { sites: ['example.com'] }, at: now - 60_000 }, now)).toBe(false);
    expect(S.accountSitesStale({ data: { sites: [] }, at: now - S.ACCOUNT_SITES_TTL_MS }, now)).toBe(true);
    expect(S.accountSitesStale({ data: { sites: [] }, at: now + 60_000 }, now)).toBe(true);
  });
});

describe('saving', () => {
  it('merges a change into what is stored, figure by figure', async () => {
    const data = {};
    const area = { get: vi.fn(async (k) => ({ [k]: data[k] })), set: vi.fn(async (o) => Object.assign(data, o)) };
    await S.save({ placement: 'top', figures: { pageKeywords: true } }, area);
    const next = await S.save({ figures: { pageRank: false } }, area);
    expect(next).toMatchObject({ placement: 'top' });
    expect(next.figures).toMatchObject({ pageKeywords: true, pageRank: false, pageReferringDomains: true });
  });
});

describe('keyword data (1.13.0)', () => {
  it('is on, and loads on a click by default: each search with new data counts against the allowance', () => {
    expect(S.defaults()).toMatchObject({ keywordsOn: true, keywordsLoad: 'click' });
  });

  it('keeps known values and drops the rest', () => {
    expect(S.normalize({ keywordsOn: false, keywordsLoad: 'auto' })).toMatchObject({ keywordsOn: false, keywordsLoad: 'auto' });
    expect(S.normalize({ keywordsOn: 'no', keywordsLoad: 'always' })).toMatchObject({ keywordsOn: true, keywordsLoad: 'click' });
  });

  it('saves a change without touching the figures\' settings', async () => {
    const data = {};
    const area = { get: vi.fn(async (k) => ({ [k]: data[k] })), set: vi.fn(async (o) => Object.assign(data, o)) };
    await S.save({ load: 'click' }, area);
    const next = await S.save({ keywordsLoad: 'auto' }, area);
    expect(next).toMatchObject({ load: 'click', keywordsLoad: 'auto', keywordsOn: true });
  });
});
