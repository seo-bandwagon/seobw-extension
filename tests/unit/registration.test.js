// A domain's registration (1.18.0): the pure model the popup's Registration
// section reads (src/lib/registration.js), for the site's answer before and
// after its December 2026 change, and the section itself
// (src/popup/registration.js): nothing is sent until the click, and nothing
// without an account.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const R = require('../../extension/src/lib/registration.js');

const ok = (data) => ({ ok: true, status: 200, data, retryAfter: null, code: 'ok' });

// The site since its December 2026 change (GET /api/whois/:domain).
const NEW_ANSWER = {
  domain: 'seobandwagon.com',
  registrar: 'NameCheap, Inc.',
  createdDate: '2010-03-17',
  expiresDate: '2027-03-17',
  updatedDate: '2026-02-15',
  age: '16y 8m',
  nameServers: ['dns1.registrar-servers.com', 'dns2.registrar-servers.com'],
  status: ['client transfer prohibited'],
  source: 'rdap',
  fetchedAt: '2026-12-14T12:00:00.000Z'
};

// The site before it: RDAP only, five fields.
const OLD_ANSWER = {
  domain: 'example.com',
  registrar: 'RESERVED-Internet Assigned Numbers Authority',
  createdDate: '1995-08-14',
  expiresDate: '2027-08-13',
  age: '31y 4m'
};

describe('hostFor: what is asked about', () => {
  it('sends the host without www., and leaves the registered domain to the site', () => {
    expect(R.hostFor('https://www.example.com/page?q=1')).toBe('example.com');
    expect(R.hostFor('http://blog.example.co.uk/')).toBe('blog.example.co.uk');
    expect(R.hostFor('https://Example.COM./')).toBe('example.com');
  });

  it('asks about nothing without a domain', () => {
    for (const url of [
      'chrome://extensions/',
      'about:blank',
      'file:///Users/me/page.html',
      'http://localhost:3000/',
      'http://127.0.0.1/',
      'http://[::1]/',
      'https://intranet/',
      'not a url',
      ''
    ]) {
      expect(R.hostFor(url)).toBeNull();
    }
  });
});

describe('fromResponse: the site after its change', () => {
  it('reads every field', () => {
    expect(R.fromResponse(ok(NEW_ANSWER), 'seobandwagon.com')).toEqual({
      kind: 'found',
      domain: 'seobandwagon.com',
      registrar: 'NameCheap, Inc.',
      created: '2010-03-17',
      expires: '2027-03-17',
      updated: '2026-02-15',
      age: '16y 8m',
      nameServers: ['dns1.registrar-servers.com', 'dns2.registrar-servers.com'],
      status: ['client transfer prohibited'],
      source: 'rdap'
    });
  });

  it('names WHOIS when the record came over port 43, and trims full timestamps to the day', () => {
    const m = R.fromResponse(ok(Object.assign({}, NEW_ANSWER, { source: 'whois', createdDate: '2010-03-17T18:42:11Z' })), 'x');
    expect(m.source).toBe('whois');
    expect(m.created).toBe('2010-03-17');
    expect(R.sourceLine(m)).toMatch(/^From WHOIS/);
  });

  it('a domain the registry does not have', () => {
    const res = ok({ domain: 'nothing-here-123.com', registrar: 'Unknown', createdDate: null, expiresDate: null, updatedDate: null, age: null, nameServers: [], status: [], source: null, fetchedAt: null, error: 'Domain is not registered' });
    expect(R.fromResponse(res, 'nothing-here-123.com')).toEqual({ kind: 'unregistered', domain: 'nothing-here-123.com' });
    expect(R.COPY.unregistered('nothing-here-123.com')).toBe('The registry says nothing-here-123.com is not registered.');
  });

  it('no record this time', () => {
    const res = ok({ domain: 'example.ch', registrar: 'Unknown', createdDate: null, expiresDate: null, error: 'WHOIS data not available' });
    expect(R.fromResponse(res, 'example.ch')).toEqual({ kind: 'no_record', domain: 'example.ch' });
  });
});

describe('fromResponse: the site before its change (the endpoint not live yet)', () => {
  it('reads the five fields and shows no updated, name servers or status', () => {
    const m = R.fromResponse(ok(OLD_ANSWER), 'example.com');
    expect(m).toMatchObject({ kind: 'found', registrar: 'RESERVED-Internet Assigned Numbers Authority', created: '1995-08-14', expires: '2027-08-13', updated: null, nameServers: [], status: [], source: 'rdap' });
    expect(R.rows(m).map((r) => r[0])).toEqual(['Registrar', 'Registered', 'Expires']);
    expect(R.sourceLine(m)).toMatch(/^From RDAP/);
  });

  it('its no-record answer, with no reason given', () => {
    const res = ok({ domain: 'example.com', registrar: 'Unknown', createdDate: null, expiresDate: null, age: null, error: 'WHOIS data not available' });
    expect(R.fromResponse(res, 'example.com').kind).toBe('no_record');
  });

  it('its 503 when its database is not configured', () => {
    expect(R.fromResponse({ ok: false, status: 503, data: { error: 'Database not configured' }, retryAfter: null, code: 'unavailable' }, 'example.com')).toEqual({ kind: 'error' });
  });
});

describe('fromResponse: no answer', () => {
  it('no account, rate limit, network, a 404 page, junk', () => {
    expect(R.fromResponse({ ok: false, status: 0, data: null, retryAfter: null, code: 'no_key' })).toEqual({ kind: 'no_key' });
    expect(R.fromResponse({ ok: false, status: 401, data: { error: 'Sign in' }, retryAfter: null, code: 'unauthorized' })).toEqual({ kind: 'refused' });
    expect(R.fromResponse({ ok: false, status: 429, data: null, retryAfter: 42, code: 'rate_limited' })).toEqual({ kind: 'rate_limited', retryAfter: 42 });
    expect(R.fromResponse({ ok: false, status: 0, data: null, retryAfter: null, code: 'network' })).toEqual({ kind: 'error' });
    expect(R.fromResponse({ ok: false, status: 404, data: null, retryAfter: null, code: 'error' })).toEqual({ kind: 'error' });
    expect(R.fromResponse(ok(null))).toEqual({ kind: 'error' });
    expect(R.fromResponse(null)).toEqual({ kind: 'error' });
  });
});

describe('rows', () => {
  it('says Not given for a missing registrar or date, and leaves out a missing update', () => {
    const m = R.fromResponse(ok({ domain: 'auda.org.au', registrar: 'Some Registrar', createdDate: null, expiresDate: null, updatedDate: null, nameServers: [], status: ['server delete prohibited'], source: 'rdap' }), 'auda.org.au');
    expect(R.rows(m)).toEqual([['Registrar', 'Some Registrar'], ['Registered', 'Not given'], ['Expires', 'Not given']]);
  });

  it('puts the age after the registration date', () => {
    const m = R.fromResponse(ok(NEW_ANSWER), 'seobandwagon.com');
    expect(R.rows(m)).toEqual([
      ['Registrar', 'NameCheap, Inc.'],
      ['Registered', '2010-03-17 (16y 8m)'],
      ['Expires', '2027-03-17'],
      ['Updated', '2026-02-15']
    ]);
  });
});

describe('the copy', () => {
  it('has no em dash and names no browser', () => {
    const lines = [
      R.COPY.button, R.COPY.retry, R.COPY.noKey, R.COPY.error,
      R.COPY.idle('example.com'), R.COPY.loading('example.com'),
      R.COPY.unregistered('example.com'), R.COPY.noRecord('example.com'),
      R.COPY.rateLimited(30), R.sourceLine({ source: 'rdap' }), R.sourceLine({ source: 'whois' })
    ];
    for (const line of lines) {
      expect(line).not.toMatch(/—/);
      expect(line).not.toMatch(/Chrome|Edge|Firefox/);
    }
  });
});

/* ---------- the popup section ---------- */

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup({ hasKey = true, answer = ok(NEW_ANSWER), url = 'https://www.seobandwagon.com/local-seo' } = {}) {
  globalThis.SBWRegistration = R;
  globalThis.SBWPopup = {
    esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    section: (id, title, badge, body) => `<div class="section" data-section="${id}"><div class="section-header"><span class="section-title">${title}</span>${badge}</div><div class="section-content">${body}</div></div>`,
    badge: (t, c) => `<span class="badge-mono ${c || ''}">${t}</span>`,
    getCurrentTab: () => ({ id: 7, url })
  };
  const whois = vi.fn(async () => answer);
  globalThis.SBW = { hasApiKey: vi.fn(async () => hasKey), whois };
  return { whois };
}

async function mount(url = 'https://www.seobandwagon.com/local-seo') {
  delete globalThis.SBWRegistrationUI;
  await import(/* @vite-ignore */ '../../extension/src/popup/registration.js?t=' + Math.random());
  document.body.innerHTML = '<div id="checks"><div class="section" data-section="technical"></div><div class="section" data-section="schema"></div><div class="section" data-section="link-check"></div></div>';
  globalThis.SBWRegistrationUI.mount(document.getElementById('checks'), { url });
  await flush(); await flush();
  return document.querySelector('[data-section="registration"]');
}

async function click(sec) {
  sec.querySelector('[data-rg-act="lookup"]').click();
  await flush(); await flush();
}

describe('the Registration section in the popup', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('sits after Structured Data and before Link Check, and sends nothing before the click', async () => {
    const { whois } = setup();
    const sec = await mount();
    const ids = Array.from(document.querySelectorAll('#checks > .section')).map((s) => s.dataset.section);
    expect(ids).toEqual(['technical', 'schema', 'registration', 'link-check']);
    expect(whois).not.toHaveBeenCalled();
    expect(sec.textContent).toContain('Sends seobandwagon.com to seobandwagon.com');
    expect(sec.querySelector('[data-rg-act="lookup"]').textContent).toBe('Look up registration');
  });

  it('on the click, asks for the tab’s host and shows the record', async () => {
    const { whois } = setup();
    const sec = await mount();
    await click(sec);
    expect(whois).toHaveBeenCalledWith('seobandwagon.com');
    const text = sec.textContent;
    expect(text).toContain('NameCheap, Inc.');
    expect(text).toContain('2010-03-17 (16y 8m)');
    expect(text).toContain('2027-03-17');
    expect(text).toContain('2026-02-15');
    expect(text).toContain('dns1.registrar-servers.com');
    expect(text).toContain('client transfer prohibited');
    expect(text).toContain('From RDAP, the public registration record.');
    expect(sec.querySelector('.badge-mono').textContent).toBe('16Y 8M');
  });

  it('shows what the site before its change answers', async () => {
    setup({ answer: ok(OLD_ANSWER) });
    const sec = await mount('https://example.com/');
    await click(sec);
    expect(sec.textContent).toContain('RESERVED-Internet Assigned Numbers Authority');
    expect(sec.textContent).not.toContain('Updated');
    expect(sec.querySelector('.tags')).toBeNull();
  });

  it('with no account, says to connect one and has no button', async () => {
    const { whois } = setup({ hasKey: false });
    const sec = await mount();
    expect(sec.textContent).toContain('Connect a free SEO Bandwagon account in Settings');
    expect(sec.querySelector('[data-rg-act="lookup"]')).toBeNull();
    expect(whois).not.toHaveBeenCalled();
  });

  it('offers Try again when the site can’t be reached, and again works', async () => {
    const { whois } = setup({ answer: { ok: false, status: 0, data: null, retryAfter: null, code: 'network' } });
    const sec = await mount();
    await click(sec);
    expect(sec.textContent).toContain('Couldn’t reach seobandwagon.com.');
    whois.mockResolvedValueOnce(ok(NEW_ANSWER));
    await click(sec);
    expect(sec.textContent).toContain('NameCheap, Inc.');
  });

  it('a refused key says to reconnect, with no button', async () => {
    setup({ answer: { ok: false, status: 401, data: null, retryAfter: null, code: 'unauthorized' } });
    const sec = await mount();
    await click(sec);
    expect(sec.textContent).toContain('Your key was refused. Reconnect in Settings');
    expect(sec.querySelector('[data-rg-act="lookup"]')).toBeNull();
  });

  it('a rate limit says how long to wait', async () => {
    setup({ answer: { ok: false, status: 429, data: null, retryAfter: 30, code: 'rate_limited' } });
    const sec = await mount();
    await click(sec);
    expect(sec.textContent).toContain('Try again in 30 seconds.');
  });

  it('escapes what the registry sent', async () => {
    setup({ answer: ok(Object.assign({}, NEW_ANSWER, { registrar: '<img src=x onerror=alert(1)>' })) });
    const sec = await mount();
    await click(sec);
    expect(sec.querySelector('img')).toBeNull();
    expect(sec.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('adds no section for a tab with no domain', async () => {
    setup({ url: 'http://localhost:3000/' });
    const sec = await mount('http://localhost:3000/');
    expect(sec).toBeNull();
  });

  it('drops an answer that comes after the popup drew again', async () => {
    let release;
    const { whois } = setup();
    whois.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const sec = await mount();
    sec.querySelector('[data-rg-act="lookup"]').click();
    await flush();
    // The same module drawing again, as renderResults() does after Reanalyze.
    document.body.innerHTML = '<div id="checks"><div class="section" data-section="schema"></div></div>';
    globalThis.SBWRegistrationUI.mount(document.getElementById('checks'), { url: 'https://www.seobandwagon.com/' });
    await flush(); await flush();
    const fresh = document.querySelector('[data-section="registration"]');
    release(ok(NEW_ANSWER));
    await flush(); await flush();
    expect(fresh.textContent).not.toContain('NameCheap');
    expect(fresh.querySelector('[data-rg-act="lookup"]')).not.toBeNull();
  });
});
