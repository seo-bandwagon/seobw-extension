// SEO Bandwagon — files from Bing's AI Performance report
//
// Bing Webmaster Tools lets a person download three CSV files from its AI
// Performance page: citations by day, by page and by search. This module is
// the part with no page and no network in it: what a file's name says, the
// body POST /api/v1/bing/ai-reports takes, and that route's answers.
//
//   { text, site, fileName, period?: { preset } | { from, to } }
//
// The site reads and checks the file itself; nothing here reads its figures.
// Loaded by the worker and, before src/content/bing-ai.js, on Bing's page.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWBingFiles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  // The flow in src/lib/consent.js every save asks for.
  const FLOW = 'bingAiFiles';
  // The route's own limit, checked here so a larger file isn't sent for nothing.
  const MAX_BYTES = 5 * 1024 * 1024;
  const HOST = 'www.bing.com';
  const PAGE = '/webmasters/aiperformance';
  const PRESETS = Object.freeze(['7d', '30d', '3m', '6m']);

  // Bing's names, seen 2026-12-23: "example.com_AIPageStatsReport_12_23_2026.csv".
  const KINDS = Object.freeze({
    aiperformanceoverviewstats: 'days',
    aipagestatsreport: 'pages',
    aisearchqueriesreport: 'searches'
  });
  const NAME = /^(.+)_([a-z]+)_\d{1,2}_\d{1,2}_\d{4}(?: ?\(\d+\))?\.csv$/i;

  function pathOnBing(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && u.host === HOST ? u.pathname : '';
    } catch (e) {
      return '';
    }
  }
  const isReportPage = (url) => pathOnBing(url).replace(/\/$/, '') === PAGE;
  const isWebmasterTools = (url) => pathOnBing(url).startsWith('/webmasters/');

  /** A bare host, lowercase, without "www."; null for anything else. */
  function siteOf(raw) {
    const host = String(raw == null ? '' : raw).trim().toLowerCase().replace(/^www\./, '');
    return host.length <= 253 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
  }

  /** `{ site, kind }` for a name Bing gave a file, else null. */
  function readName(name) {
    const found = NAME.exec(String(name == null ? '' : name).trim());
    if (!found) return null;
    const kind = Object.prototype.hasOwnProperty.call(KINDS, found[2].toLowerCase()) ? KINDS[found[2].toLowerCase()] : null;
    const site = siteOf(found[1]);
    return kind && site ? { site, kind } : null;
  }

  function isDay(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
  }

  /** The dates a file without dates covers, as the route takes them, or null. */
  function periodOf(period) {
    if (!period) return null;
    if (PRESETS.includes(period.preset)) return { preset: period.preset };
    if (isDay(period.from) && isDay(period.to) && period.from <= period.to) return { from: period.from, to: period.to };
    return null;
  }

  /** `{ ok: true, body }`, or `{ ok: false, reason }`: name, site, period, too_large. */
  function body(file) {
    const name = readName(file.fileName);
    if (!name) return { ok: false, reason: 'name' };
    const site = siteOf(file.site);
    if (!site) return { ok: false, reason: 'site' };
    const text = String(file.text);
    if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) return { ok: false, reason: 'too_large' };
    const out = { text, site, fileName: file.fileName };
    if (name.kind !== 'days') {
      const period = periodOf(file.period);
      if (!period) return { ok: false, reason: 'period' };
      out.period = period;
    }
    return { ok: true, body: out };
  }

  /**
   * An sbwFetch result as the panel shows it. The route's `message` is written
   * for the person where it refuses the file or the account, so it is kept
   * then, and only then.
   */
  function saveResult(res) {
    const error = (code, more) => Object.assign({ state: 'error', code }, more);
    if (!res) return error('error');
    const data = res.data && typeof res.data === 'object' ? res.data : {};
    if (res.ok) {
      return { state: data.status === 'already' ? 'already' : 'saved', site: data.site, citations: data.citations, from: data.from, to: data.to };
    }
    if (res.code === 'no_key') return { state: 'no_key' };
    const said = typeof data.message === 'string' && data.message ? { message: data.message } : null;
    if (res.status === 403 && data.error === 'not_open') return error('not_open', said);
    // 403 insufficient_scope: a key made before the route existed.
    if (res.status === 401 || res.status === 403) return error('reconnect');
    if (res.status === 429) return error('rate_limited', { retryAfter: res.retryAfter });
    if (res.status === 503 || res.code === 'network') return error('unavailable');
    if ([409, 413, 422].includes(res.status) && said) return error('refused', said);
    return error('error');
  }

  return { FLOW, MAX_BYTES, PAGE, PRESETS, isReportPage, isWebmasterTools, siteOf, readName, periodOf, body, saveResult };
});
