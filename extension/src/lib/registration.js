// SEO Bandwagon: a domain's registration, for the popup (1.18.0)
//
// What the popup's Registration section (src/popup/registration.js) shows:
// who the tab's domain is registered with, when it was registered, when it
// expires and was last updated, its name servers and its status codes. The
// answer comes from seobandwagon.com (src/lib/api.js: SBW.whois, GET
// /api/whois/:domain), whose own lookup asks the registry over RDAP and,
// where that fails, over WHOIS on port 43. No paid data source is involved.
//
// Two answer shapes are read, so the extension works with the site before
// and after its December 2026 change:
//   before: { domain, registrar, createdDate, expiresDate, age }, from RDAP
//   after:  the same plus updatedDate, nameServers, status, source ('rdap' or
//           'whois') and fetchedAt
// Both answer a 200 with registrar 'Unknown', null dates and an `error` when
// there is no record; 'Domain is not registered' since the change.
//
// Pure: no DOM, no chrome. Dual-export pattern (see src/lib/sync-state.js):
// attaches to `globalThis.SBWRegistration` when loaded as a classic <script>,
// and exports via CommonJS when loaded by Vitest.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWRegistration = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  // The route's own rule (src/app/api/whois/[domain]/route.ts on the site):
  // dot-separated labels ending in a TLD of letters.
  const DOMAIN_PATTERN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

  /**
   * The tab's host to ask about, minus a leading "www.", or null when there is
   * no domain to look up (another scheme, localhost, an IP address, one
   * label). The site works out the registered domain itself, so
   * blog.example.co.uk is sent as it is and answered for example.co.uk.
   */
  function hostFor(url) {
    let u;
    try {
      u = new URL(url);
    } catch (e) {
      return null;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    let host = u.hostname.toLowerCase().replace(/\.$/, '');
    if (host.startsWith('www.')) host = host.slice(4);
    if (host.length > 253 || !DOMAIN_PATTERN.test(host)) return null;
    return host;
  }

  function str(v) {
    return typeof v === 'string' && v.trim() ? v.trim() : null;
  }

  // "2026-03-17" from either an ISO timestamp or a day.
  function day(v) {
    const s = str(v);
    return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  }

  function list(v) {
    if (!Array.isArray(v)) return [];
    const out = [];
    v.forEach(function (x) {
      const s = str(x);
      if (s && out.indexOf(s) < 0) out.push(s);
    });
    return out;
  }

  /**
   * sbwFetch's result for SBW.whois(host), as what the section shows:
   *   { kind: 'found', domain, registrar, created, expires, updated, age,
   *     nameServers, status, source }
   *   { kind: 'unregistered', domain }   the registry has no such domain
   *   { kind: 'no_record', domain }      no record came back this time
   *   { kind: 'no_key' }                 no account connected
   *   { kind: 'rate_limited', retryAfter }
   *   { kind: 'error' }                  no answer, or one this can't read
   */
  function fromResponse(res, asked) {
    if (!res || typeof res !== 'object') return { kind: 'error' };
    if (res.code === 'no_key') return { kind: 'no_key' };
    // 1.18.1: the site answers only an account (a 401 for a revoked key).
    if (res.code === 'unauthorized') return { kind: 'refused' };
    if (res.code === 'rate_limited') return { kind: 'rate_limited', retryAfter: Number(res.retryAfter) || 60 };
    const d = res.data;
    if (!res.ok || !d || typeof d !== 'object') return { kind: 'error' };

    const domain = str(d.domain) || asked || null;
    const named = str(d.registrar);
    const registrar = named && named !== 'Unknown' ? named : null;
    const created = day(d.createdDate);
    const expires = day(d.expiresDate);
    const updated = day(d.updatedDate);

    if (!registrar && !created && !expires && !updated) {
      return { kind: /not registered/i.test(String(d.error || '')) ? 'unregistered' : 'no_record', domain: domain };
    }
    return {
      kind: 'found',
      domain: domain,
      registrar: registrar,
      created: created,
      expires: expires,
      updated: updated,
      age: str(d.age),
      nameServers: list(d.nameServers),
      status: list(d.status),
      // The site before its change asked RDAP only and named no source.
      source: d.source === 'whois' ? 'whois' : 'rdap'
    };
  }

  const NOT_GIVEN = 'Not given';

  /** The label and value rows of a found record, in the order shown. */
  function rows(m) {
    return [
      ['Registrar', m.registrar || NOT_GIVEN],
      ['Registered', m.created ? (m.age ? m.created + ' (' + m.age + ')' : m.created) : NOT_GIVEN],
      ['Expires', m.expires || NOT_GIVEN]
    ].concat(m.updated ? [['Updated', m.updated]] : []);
  }

  /** The line under a found record, naming where it came from. */
  function sourceLine(m) {
    return m.source === 'whois'
      ? 'From WHOIS, the public registration record.'
      : 'From RDAP, the public registration record.';
  }

  // Every line the section shows other than the record itself.
  const COPY = {
    button: 'Look up registration',
    retry: 'Try again',
    idle: function (host) {
      return 'Sends ' + host + ' to seobandwagon.com, which asks the domain’s registry for its public record.';
    },
    noKey: 'Connect a free SEO Bandwagon account in Settings to look up this domain’s registration.',
    refused: 'Your key was refused. Reconnect in Settings to look up this domain’s registration.',
    loading: function (host) {
      return 'Looking up ' + host + '…';
    },
    unregistered: function (domain) {
      return 'The registry says ' + domain + ' is not registered.';
    },
    noRecord: function (domain) {
      return 'The registry sent no record for ' + domain + ' this time.';
    },
    rateLimited: function (seconds) {
      return 'Too many lookups for now. Try again in ' + seconds + ' seconds.';
    },
    error: 'Couldn’t reach seobandwagon.com.'
  };

  return {
    DOMAIN_PATTERN: DOMAIN_PATTERN,
    hostFor: hostFor,
    fromResponse: fromResponse,
    rows: rows,
    sourceLine: sourceLine,
    COPY: COPY
  };
});
