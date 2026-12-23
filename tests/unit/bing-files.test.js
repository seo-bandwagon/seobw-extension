// Bing AI Performance files: what a downloaded file's name says, the body the
// save route takes, and its answers in our words (src/lib/bing-files.js).
// Every figure here is made up.

import { describe, it, expect } from 'vitest';

const F = require('../../extension/src/lib/bing-files.js');

const DAYS = 'example.com_AIPerformanceOverviewStats_12_23_2026.csv';
const PAGES = 'example.com_AIPageStatsReport_12_23_2026.csv';
const SEARCHES = 'example.com_AISearchQueriesReport_12_23_2026.csv';
const text = '"Date","Citations","Cited Pages"\n"12/1/2026","3","2"';

describe('readName', () => {
  it('knows the three files Bing makes, and the site in the name', () => {
    expect(F.readName(DAYS)).toEqual({ site: 'example.com', kind: 'days' });
    expect(F.readName('www.Example.com_AIPageStatsReport_12_23_2026.csv')).toEqual({ site: 'example.com', kind: 'pages' });
    expect(F.readName('example.com_AISearchQueriesReport_12_23_2026 (1).csv')).toEqual({ site: 'example.com', kind: 'searches' });
  });

  it('is null for any other name', () => {
    for (const name of ['example.com_SomethingNew_12_23_2026.csv', 'example.com_AIPageStatsReport.csv', 'notes.csv', '', null,
      'not a site_AIPageStatsReport_12_23_2026.csv', 'example.com_AIPageStatsReport_12_23_2026.xlsx']) {
      expect(F.readName(name), String(name)).toBeNull();
    }
  });
});

describe('isReportPage', () => {
  it('is the AI Performance page only', () => {
    expect(F.isReportPage('https://www.bing.com/webmasters/aiperformance?siteUrl=https://example.com/')).toBe(true);
    expect(F.isReportPage('https://www.bing.com/webmasters/aiperformance/')).toBe(true);
    for (const url of ['https://www.bing.com/webmasters/home', 'https://www.bing.com/search?q=/webmasters/aiperformance',
      'http://www.bing.com/webmasters/aiperformance', 'https://www.bing.com.example.net/webmasters/aiperformance',
      'https://www.bing.com/webmasters/aiperformancex', 'nonsense', undefined]) {
      expect(F.isReportPage(url), String(url)).toBe(false);
    }
  });
});

describe('body', () => {
  it('a daily file goes without a period, even when one is given', () => {
    expect(F.body({ text, fileName: DAYS, site: 'example.com', period: { preset: '7d' } }))
      .toEqual({ ok: true, body: { text, site: 'example.com', fileName: DAYS } });
  });

  it('pages and searches need one: a preset or two days in order', () => {
    expect(F.body({ text, fileName: PAGES, site: 'example.com' })).toEqual({ ok: false, reason: 'period' });
    expect(F.body({ text, fileName: SEARCHES, site: 'example.com', period: { preset: '30d' } }).body.period).toEqual({ preset: '30d' });
    expect(F.body({ text, fileName: PAGES, site: 'example.com', period: { from: '2026-12-01', to: '2026-12-07' } }).body.period)
      .toEqual({ from: '2026-12-01', to: '2026-12-07' });
    for (const period of [{ preset: '1y' }, { from: '2026-12-08', to: '2026-12-07' }, { from: '2026-12-01', to: '' },
      { from: '2026-02-31', to: '2026-03-01' }, {}]) {
      expect(F.body({ text, fileName: PAGES, site: 'example.com', period }), JSON.stringify(period)).toEqual({ ok: false, reason: 'period' });
    }
  });

  it('refuses a file over 5 MB, counted in bytes, a site that is not one, and a name that is not Bing’s', () => {
    expect(F.MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(F.body({ text: 'é'.repeat(3 * 1024 * 1024), fileName: DAYS, site: 'example.com' })).toEqual({ ok: false, reason: 'too_large' });
    expect(F.body({ text, fileName: DAYS, site: 'example.com/blog' })).toEqual({ ok: false, reason: 'site' });
    expect(F.body({ text, fileName: 'notes.csv', site: 'example.com' })).toEqual({ ok: false, reason: 'name' });
  });

  it('carries nothing the route does not take', () => {
    const { body } = F.body({ text, fileName: PAGES, site: 'example.com', period: { preset: '3m', extra: 1 }, pageUrl: 'x' });
    expect(body).toEqual({ text, site: 'example.com', fileName: PAGES, period: { preset: '3m' } });
  });
});

describe('saveResult', () => {
  const ok = (status, d) => F.saveResult({ ok: true, status, data: { kind: 'days', site: 'example.com', from: '2026-12-01', to: '2026-12-07', rows: 7, citations: 42, ...d } });
  const bad = (status, code, data, retryAfter) => F.saveResult({ ok: false, status, code, data, retryAfter });

  it('saved, or already there', () => {
    expect(ok(201, { status: 'saved' })).toEqual({ state: 'saved', site: 'example.com', citations: 42, from: '2026-12-01', to: '2026-12-07' });
    expect(ok(200, { status: 'already' }).state).toBe('already');
  });

  it('tells an old key from an account the feature is not open to: both are a 403', () => {
    expect(bad(403, 'forbidden', { error: 'insufficient_scope', message: 'x' })).toEqual({ state: 'error', code: 'reconnect' });
    expect(bad(401, 'unauthorized', {})).toEqual({ state: 'error', code: 'reconnect' });
    expect(bad(403, 'forbidden', { error: 'not_open', message: 'This feature is not open to your account.' }))
      .toEqual({ state: 'error', code: 'not_open', message: 'This feature is not open to your account.' });
  });

  it('keeps the server’s own reason for a file it refuses', () => {
    expect(bad(422, 'error', { error: 'invalid_file', message: 'M' })).toEqual({ state: 'error', code: 'refused', message: 'M' });
    expect(bad(409, 'conflict', { error: 'file_limit', message: 'M' })).toEqual({ state: 'error', code: 'refused', message: 'M' });
    expect(bad(413, 'error', { error: 'bad_request', message: 'M' })).toEqual({ state: 'error', code: 'refused', message: 'M' });
    expect(bad(422, 'error', null)).toEqual({ state: 'error', code: 'error' });
  });

  it('too fast, no answer, no key', () => {
    expect(bad(429, 'rate_limited', {}, 12)).toEqual({ state: 'error', code: 'rate_limited', retryAfter: 12 });
    expect(bad(503, 'unavailable', {})).toEqual({ state: 'error', code: 'unavailable' });
    expect(bad(0, 'network', null)).toEqual({ state: 'error', code: 'unavailable' });
    expect(bad(0, 'no_key', null)).toEqual({ state: 'no_key' });
    expect(bad(400, 'error', { error: 'invalid_input', message: 'technical' })).toEqual({ state: 'error', code: 'error' });
    expect(F.saveResult(undefined)).toEqual({ state: 'error', code: 'error' });
  });
});
