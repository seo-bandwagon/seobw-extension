// Preview harness — stubs Chrome + the SEO Bandwagon citations API (SBW.ct.*,
// src/lib/api.js) so the real popup/side-panel render code can be exercised
// in a plain browser tab. Dev only; never shipped.

const PREVIEW_STATE = new URLSearchParams(location.search).get('state') || 'main-known';

/* ---------- fixtures ---------- */

const FX = {
  user: { email: 'dana@northsidedental.com', name: 'Dana Mercer', picture: null },

  businesses: [
    { id: 'b1', name: 'Northside Dental Co.', address_line1: '412 Burnet Rd', address_line2: 'Suite 200',
      city: 'Austin', state: 'TX', zip_code: '78757', country: 'US',
      phone: '(512) 555-0134', website: 'https://northsidedental.com', category: 'Dentist' },
    { id: 'b2', name: 'Acme Plumbing', address_line1: '123 Main Street', address_line2: null,
      city: 'Austin', state: 'TX', zip_code: '78701', country: 'US',
      phone: '(512) 555-1234', website: 'https://acmeplumbing.com', category: 'Plumber' },
    { id: 'b3', name: 'Rivera Family Law', address_line1: '900 Congress Ave', address_line2: null,
      city: 'Austin', state: 'TX', zip_code: '78701', country: 'US',
      phone: '(512) 555-7788', website: 'https://riverafamilylaw.com', category: 'Attorney' },
    { id: 'b4', name: 'Bluebonnet Auto Care', address_line1: '55 Lamar Blvd', address_line2: null,
      city: 'Austin', state: 'TX', zip_code: '78704', country: 'US',
      phone: '(512) 555-3300', website: 'https://bluebonnetauto.com', category: 'Auto Repair' }
  ],

  stats: {
    b1: { total_citations: 34, active_citations: 26, inconsistent_citations: 6, missing_citations: 2, avg_nap_score: 0.86, last_campaign_at: '2026-08-02T10:00:00' },
    b2: { total_citations: 12, active_citations: 7, inconsistent_citations: 4, missing_citations: 1, avg_nap_score: 0.71, last_campaign_at: null },
    b3: { total_citations: 21, active_citations: 19, inconsistent_citations: 1, missing_citations: 1, avg_nap_score: 0.93, last_campaign_at: '2026-07-28T10:00:00' },
    b4: { total_citations: 5, active_citations: 2, inconsistent_citations: 2, missing_citations: 1, avg_nap_score: 0.54, last_campaign_at: null }
  },

  citations: [
    { id: 'c1', directory_name: 'Yelp', directory_url: 'https://yelp.com/biz/northside-dental', status: 'inconsistent', nap_match_score: '0.62', last_checked_at: '2026-08-12T14:00:00', created_at: '2026-08-01T10:00:00', found_name: 'Northside Dental', found_phone: '(512) 555-0134' },
    { id: 'c2', directory_name: 'Better Business Bureau', directory_url: 'https://bbb.org/us/tx/austin/profile/northside', status: 'active', nap_match_score: '0.97', last_checked_at: '2026-08-11T09:00:00', created_at: '2026-07-30T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' },
    { id: 'c3', directory_name: 'Yellow Pages', directory_url: 'https://yellowpages.com/austin-tx/mip/northside', status: 'active', nap_match_score: '0.91', last_checked_at: '2026-08-10T09:00:00', created_at: '2026-07-29T10:00:00', found_name: 'Northside Dental Co', found_phone: '(512) 555-0134' },
    { id: 'c4', directory_name: 'Foursquare', directory_url: 'https://foursquare.com/v/northside', status: 'inconsistent', nap_match_score: '0.48', last_checked_at: '2026-08-09T09:00:00', created_at: '2026-07-28T10:00:00', found_name: 'Northside Dental Partners', found_phone: '(512) 555-9999' },
    { id: 'c5', directory_name: 'Apple Maps', directory_url: 'https://maps.apple.com/northside', status: 'active', nap_match_score: '0.88', last_checked_at: '2026-08-08T09:00:00', created_at: '2026-07-27T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' },
    { id: 'c6', directory_name: 'MapQuest', directory_url: 'https://mapquest.com/us/tx/austin/northside', status: 'missing', nap_match_score: null, last_checked_at: null, created_at: '2026-07-26T10:00:00', found_name: null, found_phone: null },
    { id: 'c7', directory_name: 'Manta', directory_url: 'https://manta.com/c/northside', status: 'active', nap_match_score: '0.84', last_checked_at: '2026-08-06T09:00:00', created_at: '2026-07-25T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' },
    { id: 'c8', directory_name: 'Healthgrades', directory_url: 'https://healthgrades.com/dentist/northside', status: 'active', nap_match_score: '0.95', last_checked_at: '2026-08-05T09:00:00', created_at: '2026-07-24T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' },
    { id: 'c9', directory_name: 'Citysearch', directory_url: 'https://citysearch.com/profile/northside', status: 'inconsistent', nap_match_score: '0.66', last_checked_at: '2026-08-04T09:00:00', created_at: '2026-07-23T10:00:00', found_name: 'Northside Dental', found_phone: '(512) 555-0100' },
    { id: 'c10', directory_name: 'Nextdoor', directory_url: 'https://nextdoor.com/pages/northside', status: 'active', nap_match_score: '0.9', last_checked_at: '2026-08-03T09:00:00', created_at: '2026-07-22T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' },
    { id: 'c11', directory_name: 'Hotfrog', directory_url: 'https://hotfrog.com/company/northside', status: 'active', nap_match_score: '0.81', last_checked_at: '2026-08-02T09:00:00', created_at: '2026-07-21T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' },
    { id: 'c12', directory_name: 'Alignable', directory_url: 'https://alignable.com/austin-tx/northside', status: 'active', nap_match_score: '0.87', last_checked_at: '2026-08-01T09:00:00', created_at: '2026-07-20T10:00:00', found_name: 'Northside Dental Co.', found_phone: '(512) 555-0134' }
  ],

  campaigns: [
    { id: 'k1', status: 'running', campaign_type: 'discovery', created_at: '2026-08-13T09:00:00' },
    { id: 'k2', status: 'completed', campaign_type: 'discovery', created_at: '2026-08-02T09:00:00' },
    { id: 'k3', status: 'completed', campaign_type: 'monitor', created_at: '2026-07-26T09:00:00' },
    { id: 'k4', status: 'failed', campaign_type: 'discovery', created_at: '2026-07-19T09:00:00' }
  ],

  napDrift: { name: 'Northside Dental', address: '412 Burnet Road, Austin, TX 78757', phone: '(512) 555-0134', website: 'https://northsidedental.com/offers', source: 'json-ld' },
  napPerfect: { name: 'Northside Dental Co.', address: '412 Burnet Rd, Suite 200, Austin, TX 78757', phone: '(512) 555-0134', website: 'https://northsidedental.com', source: 'json-ld' },

  // Page history (the `domain-history` state): the SBW.capturesForUrl
  // fixture. createdAt is fixed well in the past so it clears summarize()'s
  // just-posted skew window regardless of when the preview loads. cap4 is
  // another page on the domain, which the route can return and the strip
  // leaves out (1.10.3), so the line reads 3 earlier captures.
  capturesForUrl: {
    url: 'https://northsidedental.com/austin/family-dentistry',
    domain: 'northsidedental.com',
    totalCaptures: 4,
    captures: [
      { id: 'cap1', url: 'https://northsidedental.com/austin/family-dentistry', createdAt: '2026-08-13T10:00:00.000Z', overallScore: 70 },
      { id: 'cap4', url: 'https://northsidedental.com/', createdAt: '2026-08-10T10:00:00.000Z', overallScore: 91 },
      { id: 'cap2', url: 'https://www.northsidedental.com/austin/family-dentistry/', createdAt: '2026-07-30T10:00:00.000Z', overallScore: 66 },
      { id: 'cap3', url: 'http://northsidedental.com/austin/family-dentistry', createdAt: '2026-07-16T10:00:00.000Z', overallScore: 62 }
    ]
  },

  // Link building (Task 5): outlets, pitches, and results. All rows use the
  // exact field names the site's /api/link-building/* routes return.
  outlets: [
    { id: 'o1', domain: 'austinlocalnews.com', prospect_type: 'blog', quality_score: '78.5',
      score_breakdown: { authority: 22, relevance: 26, data_friendliness: 15, warmth: 10.5, unmeasured: [], heuristic: [] },
      is_warm_target: true, is_competitor: false, status: 'qualified',
      journalist_count: 2, journalists: [
        { full_name: 'Priya Shah', priority: 'primary', has_email: true, verification_status: 'valid' },
        { full_name: 'Marcus Lee', priority: 'secondary', has_email: true, verification_status: 'unverified' }
      ] },
    { id: 'o2', domain: 'texashomeservicesreport.com', prospect_type: 'trade_press', quality_score: '61.0',
      score_breakdown: { authority: 18, relevance: 20, data_friendliness: 8, warmth: 15, unmeasured: [], heuristic: ['relevance'] },
      is_warm_target: false, is_competitor: true, status: 'qualified',
      journalist_count: 1, journalists: [
        { full_name: 'Owen Cole', priority: 'secondary', has_email: false, verification_status: null }
      ] },
    { id: 'o3', domain: 'atxsmallbiz.org', prospect_type: 'nonprofit', quality_score: '57.2',
      score_breakdown: { authority: 14, relevance: 22, data_friendliness: 8, warmth: 13.2, unmeasured: [], heuristic: [] },
      is_warm_target: false, is_competitor: false, status: 'qualified', journalist_count: 0, journalists: [] }
  ],

  // Flat rows — matches the real GET /api/link-building/pitches shape (the
  // site's route.ts aliases contact/prospect columns straight onto the row,
  // it does not nest them under `.contact`/`.prospect`).
  pitchesDraft: [
    { id: 'p1', angle_type: 'data_story', subject_line: 'A dataset your churn story is missing',
      body_markdown: 'Hi Priya,\n\nYour piece on North Austin home services touched on listing churn — we track exactly that across 53 metros weekly. Top-3 retention on Maps sits at 2.6% churn this edition, dated within the last 14 days.\n\nHappy to share the full methodology and the underlying numbers if useful for a follow-up.\n\nBest,\nDana',
      status: 'draft',
      full_name: 'Priya Shah', email: 'priya@austinlocalnews.com', verification_status: 'valid',
      domain: 'austinlocalnews.com', quality_score: '78.5' },
    { id: 'p2', angle_type: 'correction', subject_line: 'Correction data for your last home-services roundup',
      body_markdown: 'Hi Owen,\n\nYour home-services roundup cited a stat that has since moved — happy to send the current measured figure and source if it helps a correction or update.\n\nBest,\nDana',
      status: 'draft',
      full_name: 'Owen Cole', email: null, verification_status: 'unverified',
      domain: 'texashomeservicesreport.com', quality_score: '61.0' }
  ],

  pitchesApproved: [
    { id: 'p3', angle_type: 'data_story', subject_line: 'Follow-up: local SEO churn dataset for nonprofits',
      body_markdown: 'Hi Dana,\n\nFollowing up on the churn dataset for small-business listings — full numbers attached below.\n\nBest,\nDana',
      status: 'approved',
      full_name: 'Dana Ruiz', email: 'dana.ruiz@atxsmallbiz.org', verification_status: 'valid',
      domain: 'atxsmallbiz.org', quality_score: '57.2' }
  ],

  lbResults: {
    funnel: {
      prospects_total: 46, awaiting_review: 9, approved_outlets: 14, held: 4, archived: 19,
      journalists: 22, with_email: 15, verified_valid: 11, drafts: 3, approved_pitches: 2,
      rejected_pitches: 5, sent: 6, placements: 3, placements_from_pitches: 2
    },
    spend: { totalUsd: 18.42 },
    placements: [
      { outlet_domain: 'austinlocalnews.com', anchor_text: 'local SEO churn data', published_at: '2026-08-20T10:00:00', dofollow: true },
      { outlet_domain: 'texashomeservicesreport.com', anchor_text: 'ranking report', published_at: '2026-07-30T10:00:00', dofollow: false },
      { outlet_domain: 'atxsmallbiz.org', anchor_text: 'listing churn study', published_at: '2026-07-12T10:00:00', dofollow: true }
    ],
    sends: [
      { domain: 'atxsmallbiz.org', full_name: 'Dana Ruiz', sent_at: '2026-08-22T09:00:00' },
      { domain: 'austinlocalnews.com', full_name: 'Priya Shah', sent_at: '2026-08-18T09:00:00' }
    ]
  }
};

// A small PNG rendered on the fly so the proof-card thumbnail (and Download
// PNG link) have real pixels/bytes.
function makeShot(w = 320, h = 220) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#0d1030'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#F53796'; x.fillRect(0, 0, w, 26);
  x.fillStyle = 'rgba(245,245,245,.85)'; x.font = 'bold 12px sans-serif';
  x.fillText('Northside Dental Co.', 12, 18);
  x.fillStyle = 'rgba(245,245,245,.20)';
  for (let i = 0; i < 9; i++) x.fillRect(12, 44 + i * 18, (w - 40) * (0.4 + Math.abs(Math.sin(i)) * 0.5), 7);
  x.fillStyle = 'rgba(245,55,150,.30)'; x.fillRect(12, 44 + 3 * 18, 120, 7);
  return c.toDataURL('image/png');
}
const SHOT = makeShot();
// One screen of a 1280×720 window, the frame the full-page proof stitches.
const SHOT_FRAME = makeShot(1280, 720);

/* ---------- chrome API stub ---------- */

// Read the real manifest synchronously so the preview reports the true version
// rather than a copy that can go stale.
const MANIFEST = (() => {
  try {
    const r = new XMLHttpRequest();
    r.open('GET', '../extension/manifest.json', false);
    r.send();
    return JSON.parse(r.responseText);
  } catch (e) {
    return { version: '0.0.0', version_name: 'preview (manifest unreadable)' };
  }
})();

const store = {};
const TAB_URLS = {
  'main-unknown': 'https://example.com/some-page',
  // indexability.js's staleness guard (fix round item 6) treats a captured
  // chain as stale when its finalUrl doesn't match the current tab's URL —
  // this has to agree with REDIRECT_CHAIN_EVENTS' final response URL below,
  // or the fixture would look stale and the `indexability-chain` state
  // would render as if nothing had been captured.
  'indexability-chain': 'https://northsidedental.com/austin/family-dentistry',
  // 1.10.3: the page-history strip counts only captures of the tab's own
  // page, so this state's tab is the page FX.capturesForUrl holds.
  'domain-history': 'https://northsidedental.com/austin/family-dentistry',
  // Task 6, item D: popup.js's isGoogleSerpUrl() gate — this must match
  // GOOGLE_SERP_HOSTS + a /search path exactly, or the notice never renders
  // and the popup falls through to the normal analyzer bootstrap instead.
  'serp-page': 'https://www.google.com/search?q=plumbers+near+austin',
  // The side panel's PAGE tab before a scan: nothing cached for the tab.
  'not-scanned': 'https://northsidedental.com/austin/family-dentistry',
  default: 'https://www.yelp.com/biz/northside-dental-austin'
};
const TAB_TITLES = {
  'main-unknown': 'Some Page',
  'indexability-chain': 'Family Dentistry in North Austin | Northside Dental Co.',
  'domain-history': 'Family Dentistry in North Austin | Northside Dental Co.',
  'serp-page': 'plumbers near austin - Google Search',
  'not-scanned': 'Family Dentistry in North Austin | Northside Dental Co.',
  default: 'Northside Dental Co. - Yelp'
};

// WORK: `work-saved` lists two saved opportunities, with a third saved for
// no site; `work-form` is the same with the Save opportunity form open
// (preview/sidepanel.html clicks there).
if (PREVIEW_STATE.startsWith('work-')) {
  const saved = (id, over) => Object.assign({ id, note: '', site: 'northsidedental.com', updatedAt: 0 }, over);
  store.sbwOpportunities = [
    saved('op1', { url: 'https://austinlocalnews.com/health', title: 'Health | Austin Local News', host: 'austinlocalnews.com',
      kinds: ['link_target', 'publishing'], note: 'Runs a dentist column every spring. Ask Priya who edits it.', savedAt: Date.UTC(2026, 7, 12, 15) }),
    saved('op2', { url: 'https://cedarparksmiles.com/pricing', title: 'Pricing: Cedar Park Smiles', host: 'cedarparksmiles.com',
      kinds: ['competitor'], savedAt: Date.UTC(2026, 7, 10, 15) }),
    saved('op3', { url: 'https://texashomeservicesreport.com/', title: 'Texas Home Services Report', host: 'texashomeservicesreport.com',
      kinds: ['reference'], site: null, savedAt: Date.UTC(2026, 7, 9, 15) })
  ];
}

// The side panel's LOCAL acts on the working site's business, so a site is
// chosen, except in `local-no-site`. `local-choose` gives that site a second
// location; `local-no-business` is on a site no business has.
if (PREVIEW_STATE !== 'local-no-site') {
  store.sbwWorkingOn = {
    site: PREVIEW_STATE === 'local-no-business' ? 'plumbingpros.com' : 'northsidedental.com',
    pinned: false, locations: {}
  };
}
if (PREVIEW_STATE === 'local-choose') {
  FX.businesses.push({ id: 'b5', name: 'Northside Dental Co.', address_line1: '88 Slaughter Ln', address_line2: null,
    city: 'Austin', state: 'TX', zip_code: '78748', country: 'US',
    phone: '(512) 555-0177', website: 'https://northsidedental.com/south', category: 'Dentist' });
}

// Task 7, item G: `review-strip` pre-seeds sbwReview at the threshold —
// src/popup/review.js's recordAnalysis() call in popup.js's bootstrap then
// increments it to 6 before checking SBWReview.shouldPrompt(), same as a
// real 5th-then-6th analysis would. Must be in place before popup.js's own
// top-level chrome.tabs.query(...) callback runs (see popup.html's
// installSbwStubs() comment above) — this file's own top-level code runs
// at parse time, before that callback fires, so no extra wiring is needed.
// Appearance (Night / Day): `?theme=light|dark` on any preview page pre-seeds
// the stored choice that src/lib/theme-mode.js reads at load, so the harness
// can assert `html[data-theme]` and the tri-state control's aria-pressed.
{
  const themeParam = new URLSearchParams(location.search).get('theme');
  if (themeParam === 'light' || themeParam === 'dark') store.bwThemeMode = themeParam;
}

// 1.13.3: `?state=study` shows the popup's STUDY tab, as for a person who said
// yes to study sends (src/popup/study-panel.js shows its button only then).
// `&study=<state>` picks what the worker answers for the day: the default
// `ready`, or one of `not_enrolled`, `reconnect`, `no_key`, `paused`,
// `rate_limited`, `unavailable`, `not_accepted`; `&incognito=off` makes a
// Search click refuse the way a browser without Allow in Incognito does.
const STUDY_QUERY = new URLSearchParams(location.search);
// 1.14.0: the first-run guide, as a fresh install opens the popup.
if (PREVIEW_STATE === 'guide') {
  store.sbwGuide = { pending: true, at: '2026-11-17T00:00:00.000Z' };
}

if (PREVIEW_STATE === 'study') {
  store.sbwConsent = { aioStudy: { acceptedAt: Date.now(), version: 1 } };
}
function studyReply(msg) {
  const day = STUDY_QUERY.get('study') || 'ready';
  switch (msg.action) {
    case 'aioStudyToday':
      return day === 'ready'
        ? {
          state: 'ready', week: 3, date: new Date().toISOString().slice(0, 10),
          terms: [
            { term_id: 't1', keyword: 'best running shoes for flat feet', status: 'open' },
            { term_id: 't2', keyword: 'how to tie a tie', status: 'late' },
            { term_id: 't3', keyword: 'what is seo', status: 'sent' }
          ]
        }
        : { state: day };
    case 'aioStudyOpen':
      return STUDY_QUERY.get('incognito') === 'off' ? { ok: false, reason: 'incognito_off' } : { ok: true, tabId: 1 };
    case 'aioStudyStop':
      return { state: 'stopped', carried: 2 };
  }
}

if (PREVIEW_STATE === 'review-strip') {
  store.sbwReview = { analyses: 5, prompted: false, installedAt: Date.now() };
}

// Fix round 1, item 6: two negative fixtures for the harness — `.review-strip`
// must NOT render below the 5-analysis threshold, and must NOT render again
// once `prompted` is already true no matter how high `analyses` has climbed
// since (the ledger's "never re-prompt" ruling). Both leave popup.js's own
// recordAnalysis() call to run for real (same as `review-strip` above) —
// `getCachedAnalysis` always hits in this harness, so every state's own
// analysis increments `analyses` by exactly 1: seeded at 3 here so the
// popup's own increment lands on 4, still below the threshold. The
// `-prompted` case seeds at 9 (any value >= 5 would do) with prompted:true,
// which the increment to 10 doesn't change.
if (PREVIEW_STATE === 'review-strip-none') {
  store.sbwReview = { analyses: 3, prompted: false, installedAt: Date.now() };
}
if (PREVIEW_STATE === 'review-strip-prompted') {
  store.sbwReview = { analyses: 9, prompted: true, installedAt: Date.now() };
}

// `key-invalid` simulates a stored key that a prior /v1/me call already
// rejected — options.js's showStoredKeyStatus() and citations-tab.js's
// checkSignedIn() both short-circuit on sbwKeyStatus === 'invalid' without
// another round trip, so this must be in place before either runs.
if (PREVIEW_STATE === 'key-invalid') {
  store.sbwKeyStatus = 'invalid';
}

// `capture-<status>` (history.html preview) seeds one local capture with
// that sync status so history.js's real syncBadge() renders the matching
// pill (see src/lib/sync-state.js for the status vocabulary). `capture-legacy`
// is the one exception: it seeds a pre-1.5.0 capture (`skipped`/`legacy`, see
// SBW.markLegacyPending()) so history.js's real renderLegacyBanner() shows
// the "Include them in sync" banner.
if (PREVIEW_STATE === 'capture-legacy') {
  store.capture_1755700000000 = {
    url: 'https://northsidedental.com/austin/family-dentistry',
    capturedAt: '2026-08-20T14:00:00.000Z',
    content: { wordCount: 842 },
    links: { internal: { count: 34 }, external: { count: 8 } },
    images: { total: 14 },
    sync: { status: 'skipped', error: 'legacy', attempts: 0, nextAt: 0 }
  };
} else if (PREVIEW_STATE.startsWith('capture-')) {
  const status = PREVIEW_STATE.slice('capture-'.length);
  store.capture_1755700000000 = {
    url: 'https://northsidedental.com/austin/family-dentistry',
    capturedAt: '2026-08-20T14:00:00.000Z',
    content: { wordCount: 842 },
    links: { internal: { count: 34 }, external: { count: 8 } },
    images: { total: 14 },
    sync: { status, attempts: status === 'failed' ? 5 : 0 }
  };
}

// `newtab-audits` (newtab.html preview): three pages, one analyzed twice, so
// the real recentAudits() shows a change and topFix() a next fix.
if (PREVIEW_STATE === 'newtab-audits') {
  const cap = (ms, url, score, issues) => ({
    url, capturedAt: new Date(ms).toISOString(),
    seoScore: { score, grade: score >= 70 ? 'C' : 'D', issues },
    meta: { title: { length: 52 }, description: { length: 41 }, canonical: 'c', openGraph: { title: 't' }, schema: [] },
    content: { wordCount: 640, readability: { fleschKincaid: 9, level: 'Fairly easy' } },
    headings: { h1: ['a'] }, links: { internal: { count: 12 }, external: { count: 3 } },
    images: { total: 9, missingAlt: { count: 4 } }, technical: { domElements: 900 },
  });
  store.capture_1755690000000 = cap(1755690000000, 'https://northsidedental.com/austin/', 61, ['Description too short']);
  store.capture_1755695000000 = cap(1755695000000, 'https://plumbingpros.com/', 77, ['No structured data']);
  store.capture_1755698000000 = cap(1755698000000, 'https://cafe-luna.com/menu', 58, ['Missing H1']);
  store.capture_1755700000000 = cap(1755700000000, 'https://northsidedental.com/austin/', 73, ['Description too short', 'Some images missing alt', 'No structured data']);
}

const sessionStore = {};

// `link-check-reinject` (task-1-fix-1-brief item 1): simulates a cached
// popup.js analysis load, where the content script was never (re-)injected.
// The FIRST collectLinks send below fails like a real
// "Could not establish connection. Receiving end does not exist." — the
// popup's link-check.js is expected to catch that, call
// chrome.scripting.executeScript (stubbed as a no-op success below) to
// re-inject, and retry collectLinks once, which this counter then lets
// succeed.
let collectLinksAttempts = 0;

// Link checker (Task 1, src/popup/link-check.js): ~12 mixed results — a
// handful of ok/internal links, a couple of redirects, a 404/500/403, and
// one timeout + one network failure — fed to both the `collectLinks`
// content-script reply and the `link-check` port's progress/done stream so
// the two line up like a real page would.
const LINK_CHECK_FIXTURE = [
  { url: 'https://northsidedental.com/', text: 'Home', rel: null, internal: true, status: 200 },
  { url: 'https://northsidedental.com/services', text: 'Services', rel: null, internal: true, status: 200 },
  { url: 'https://northsidedental.com/team', text: 'Meet the Team', rel: null, internal: true, status: 200, redirected: true, finalUrl: 'https://northsidedental.com/about-us' },
  { url: 'https://northsidedental.com/spring-promo', text: 'Spring Promo', rel: null, internal: true, status: 404 },
  { url: 'https://northsidedental.com/insurance', text: 'Insurance', rel: null, internal: true, status: 200 },
  { url: 'https://northsidedental.com/api/internal-tool', text: 'Internal tool', rel: 'nofollow', internal: true, status: 500 },
  { url: 'https://healthgrades.com/dentist/northside', text: 'Healthgrades listing', rel: null, internal: false, status: 200 },
  { url: 'https://yelp.com/biz/northside-dental', text: 'Yelp reviews', rel: null, internal: false, status: 200, redirected: true, finalUrl: 'https://yelp.com/biz/northside-dental-austin-2' },
  { url: 'https://www.linkedin.com/company/northside-dental', text: 'LinkedIn', rel: null, internal: false, status: 999 },
  { url: 'https://oldpartner-site.example/referral', text: 'Referral partner', rel: null, internal: false, status: 0, error: 'timeout' },
  { url: 'https://defunct-directory.example/listing', text: 'Old directory', rel: null, internal: false, status: 0, error: 'network' },
  { url: 'https://northsidedental.com/blog/flossing-tips', text: 'Flossing Tips', rel: null, internal: true, status: 200 },
  { url: 'https://facebook.com/northsidedental', text: 'Facebook', rel: 'nofollow', internal: false, status: 403 },
  // #46: Chrome won't let an extension fetch the Web Store; the worker
  // records it without a request.
  { url: 'https://chromewebstore.google.com/detail/northside-dental-app/abc', text: 'Get our app', rel: null, internal: false, status: 0, error: 'uncheckable' }
];

// Indexability panel (Task 2, src/popup/indexability.js, src/lib/redirect-chain.js):
// two fixtures for the two worker messages it sends. `REDIRECT_CHAIN_EVENTS`
// backs `getRedirectChain` for the `indexability-chain` state only — three
// redirect hops (one of them via a client-side redirect in between) landing
// on a final response whose X-Robots-Tag carries a UA-prefixed noindex, so
// the panel's own SBWRedirects.indexability() call renders `.ix-verdict.bad`
// without stub.js needing to fake a verdict itself. Every other state
// (including `indexability-empty`) gets `{ chain: null }`, matching a tab
// nothing has been captured for yet. `TRACE_EVENTS` backs `traceUrl` with an
// unconditional 2-hop chain, regardless of state or the URL typed in.
const REDIRECT_CHAIN_EVENTS = [
  { kind: 'redirect', url: 'https://northsidedental.com/old-url', statusCode: 301, location: 'https://northsidedental.com/mid-url', headers: {} },
  { kind: 'redirect', url: 'https://northsidedental.com/mid-url', statusCode: 302, location: 'https://northsidedental.com/austin/family-dentistry?ref=old', headers: {} },
  { kind: 'client_redirect', url: 'https://northsidedental.com/austin/family-dentistry?ref=old' },
  { kind: 'redirect', url: 'https://northsidedental.com/austin/family-dentistry?ref=old', statusCode: 301, location: 'https://northsidedental.com/austin/family-dentistry', headers: {} },
  { kind: 'response', url: 'https://northsidedental.com/austin/family-dentistry', statusCode: 200, headers: [
    { name: 'X-Robots-Tag', value: 'googlebot: noindex' },
    { name: 'Cache-Control', value: 'no-store' },
    { name: 'Content-Type', value: 'text/html; charset=utf-8' },
    { name: 'Strict-Transport-Security', value: 'max-age=63072000' }
  ] }
];

const TRACE_EVENTS = [
  { kind: 'redirect', url: 'https://example.com/old', statusCode: 301, location: 'https://example.com/mid', headers: {} },
  { kind: 'redirect', url: 'https://example.com/mid', statusCode: 301, location: 'https://example.com/new', headers: {} },
  { kind: 'response', url: 'https://example.com/new', statusCode: 200, headers: [
    { name: 'Cache-Control', value: 'public, max-age=3600' },
    { name: 'Content-Type', value: 'text/html' }
  ] }
];

// pickHeaders() runs the [{name,value}] arrays above into the flat shape
// indexability.js expects — SBWRedirects is loaded later in document order
// (see popup.html) but these fixtures are only read from handleMessage(),
// which nothing calls until well after every body <script> has executed.
function chainFixture(rawEvents) {
  const events = rawEvents.map(ev => ev.kind === 'redirect' || ev.kind === 'response'
    ? Object.assign({}, ev, { headers: SBWRedirects.pickHeaders(ev.headers) })
    : ev);
  return { chain: SBWRedirects.chainSummary(events), events };
}

// Hreflang panel (Task 3, src/popup/hreflang.js, src/lib/hreflang.js) — one
// fixture for `checkHreflangAlternates`, matching task-3-brief item E: three
// alternates off SEO_FIXTURE.hreflang below — `en` links back to the page
// (reciprocal), `es` comes back 200 but never mentions the page (missing
// return tag — this is the one `hreflang-checked` asserts as `.hf-return.bad`),
// and `fr` 404s (unreachable). SEO_FIXTURE.url is the "en-US" self-reference
// each alternate's own set would need to point back to for a real `yes`.
// Rendering panel (Task 4, src/popup/render-check.js, src/lib/html-diff.js):
// fixture for `fetchRawHtml`. Deliberately has NO <h1> at all (the DOM
// analysis below has one — SEO_FIXTURE.headings.h1) and a DIFFERENT
// canonical than SEO_FIXTURE.meta.canonical, so a real
// SBWHtmlDiff.diffSummaries() call over this fixture renders a genuine
// `.rc-row` table with a js-only h1 row, a changed canonical row, and a
// `js-rendered` verdict — none of that is faked by the stub itself.
const RAW_HTML_FIXTURE = `<!DOCTYPE html>
<html><head>
<title>Family Dentistry in North Austin | Northside Dental Co.</title>
<meta name="description" content="Gentle family dentistry in North Austin. Same-week appointments.">
<link rel="canonical" href="https://northsidedental.com/old-canonical">
<meta name="robots" content="index, follow">
</head>
<body>
<div id="root"><p>Loading…</p></div>
</body></html>`;

const HREFLANG_FETCHED = [
  {
    url: 'https://northsidedental.com/en/austin-dentist', status: 200,
    entries: [
      { lang: 'en', href: 'https://northsidedental.com/en/austin-dentist' },
      { lang: 'en-US', href: 'https://northsidedental.com/austin/family-dentistry' }
    ],
    linkHeaderEntries: []
  },
  {
    url: 'https://northsidedental.com/es/dentista-austin', status: 200,
    entries: [{ lang: 'es', href: 'https://northsidedental.com/es/dentista-austin' }],
    linkHeaderEntries: []
  },
  {
    url: 'https://northsidedental.com/fr/dentiste-austin', status: 404,
    entries: [], linkHeaderEntries: []
  }
];

// chrome.runtime.onMessage listeners, so the worker's pushed messages (the
// SERP overlay's 'serpAnalysis') can reach a preview page.
const RUNTIME_LISTENERS = [];

window.chrome = {
  runtime: {
    lastError: null,
    sendMessage(msg, cb) {
      const reply = handleMessage(msg);
      // Real MV3 resolves a promise when no callback is passed (which is the
      // form src/lib/sbw-data.js uses) and calls the callback when one is.
      // Support both, on the same visible delay that exercises loading states.
      return new Promise(resolve => setTimeout(() => { if (cb) cb(reply); resolve(reply); }, 90));
    },
    // Link checker port (src/background/service-worker.js's onConnect
    // handler). Only 'link-check' ports do anything; postMessage({type:
    // 'start'}) replays LINK_CHECK_FIXTURE as one 'progress' event per
    // link, then a 'done' with the full results array — mirroring the
    // real worker's protocol exactly so link-check.js needs no preview-only
    // branches.
    connect(opts) {
      const messageListeners = [];
      const disconnectListeners = [];
      let disconnected = false;
      let streaming = false;
      const emit = (m) => { if (!disconnected) messageListeners.forEach(fn => fn(m)); };
      const fixtureResults = () => LINK_CHECK_FIXTURE.map((r, i) => Object.assign({ finalUrl: null, ms: 90 + i * 15 }, r));
      // The worker's #48 full-page proof protocol: 'attach' answers with
      // nothing, 'start' reports three frames, puts SHOT in the real proof
      // store (IndexedDB works in the preview page) and answers 'done'.
      let proofTimer = null;
      const proofPort = (msg) => {
        if (msg.type === 'attach') { setTimeout(() => emit({ type: 'state', run: null }), 10); return; }
        if (msg.type === 'cancel') { clearTimeout(proofTimer); setTimeout(() => emit({ type: 'cancelled' }), 10); return; }
        if (msg.type !== 'start') return;
        const base = { tabId: msg.tabId, url: msg.url, status: 'running', result: null, error: null, downloaded: false };
        let frame = 0;
        const tick = async () => {
          if (disconnected) return;
          if (frame < 3) {
            frame++;
            emit({ type: 'progress', run: Object.assign({}, base, { phase: 'capturing', frame, total: 3, msLeft: (4 - frame) * 550 }) });
            proofTimer = setTimeout(tick, 120);
            return;
          }
          const blob = await (await fetch(SHOT)).blob();
          await SBWProofStore.put('proof::' + msg.tabId, blob);
          emit({ type: 'done', run: Object.assign({}, base, { status: 'done', phase: null, result: {
            key: 'proof::' + msg.tabId, type: 'image/jpeg', bytes: 612000, width: 1280, height: 1800,
            mode: 'fullpage', reason: null, pageHeight: 1800, capturedCssHeight: 1800, truncated: false } }) });
        };
        emit({ type: 'state', run: Object.assign({}, base, { phase: 'measuring', frame: 0, total: 0, msLeft: null }) });
        proofTimer = setTimeout(tick, 60);
      };
      const port = {
        name: opts && opts.name,
        // The worker's #47 protocol: 'attach' answers with the tab's run
        // ({ type: 'state', run }), 'start' streams 'progress' then 'done',
        // 'cancel' answers 'cancelled'. `link-check-reattach` is a popup
        // reopened after its check finished: attach returns the done run.
        postMessage(msg) {
          if (disconnected || !msg) return;
          if (port.name === 'fullpage-proof') { proofPort(msg); return; }
          if (port.name !== 'link-check') return;
          if (msg.type === 'attach') {
            const run = PREVIEW_STATE === 'link-check-reattach'
              ? { tabId: msg.tabId, url: msg.url, status: 'done', done: LINK_CHECK_FIXTURE.length, total: LINK_CHECK_FIXTURE.length, results: fixtureResults() }
              : null;
            setTimeout(() => emit({ type: 'state', run }), 10);
            return;
          }
          if (msg.type === 'cancel') { streaming = false; setTimeout(() => emit({ type: 'cancelled' }), 10); return; }
          if (msg.type !== 'start' || streaming) return;
          streaming = true;
          const all = fixtureResults();
          const total = all.length;
          const results = [];
          emit({ type: 'state', run: { tabId: msg.tabId, url: msg.url, status: 'running', done: 0, total } });
          const tick = () => {
            if (disconnected || !streaming) return;
            if (results.length >= total) { emit({ type: 'done', results }); return; }
            results.push(all[results.length]);
            emit({ type: 'progress', done: results.length, total });
            setTimeout(tick, 35);
          };
          setTimeout(tick, 35);
        },
        onMessage: { addListener(fn) { messageListeners.push(fn); } },
        onDisconnect: { addListener(fn) { disconnectListeners.push(fn); } },
        disconnect() {
          disconnected = true;
          disconnectListeners.forEach(fn => fn());
        }
      };
      return port;
    },
    getURL: p => p,
    getManifest: () => MANIFEST,
    onMessage: { addListener(fn) { RUNTIME_LISTENERS.push(fn); } },
    openOptionsPage() { console.log('[preview] would open options page'); }
  },
  storage: {
    local: {
      get(keys, cb) {
        const out = {};
        if (keys === null) Object.assign(out, store);
        else if (typeof keys === 'string') out[keys] = store[keys];
        else if (Array.isArray(keys)) keys.forEach(k => out[k] = store[k]);
        else Object.keys(keys).forEach(k => out[k] = store[k] ?? keys[k]);
        const r = Promise.resolve(out);
        if (cb) { cb(out); return; }
        return r;
      },
      set(obj, cb) { Object.assign(store, obj); if (cb) cb(); return Promise.resolve(); },
      remove(k, cb) { (Array.isArray(k) ? k : [k]).forEach(key => delete store[key]); if (cb) cb(); return Promise.resolve(); }
    },
    // `session` mirrors `local` — used by resolveCached() (popup.js's
    // domain-history cache) via SBWDomainHistory.cacheKey. Real chrome.storage
    // areas don't share a namespace with each other; neither does this stub.
    session: {
      get(keys, cb) {
        const out = {};
        if (keys === null || keys === undefined) Object.assign(out, sessionStore);
        else if (typeof keys === 'string') out[keys] = sessionStore[keys];
        else if (Array.isArray(keys)) keys.forEach(k => out[k] = sessionStore[k]);
        else Object.keys(keys).forEach(k => out[k] = sessionStore[k] ?? keys[k]);
        const r = Promise.resolve(out);
        if (cb) { cb(out); return; }
        return r;
      },
      set(obj, cb) { Object.assign(sessionStore, obj); if (cb) cb(); return Promise.resolve(); },
      remove(k, cb) { (Array.isArray(k) ? k : [k]).forEach(key => delete sessionStore[key]); if (cb) cb(); return Promise.resolve(); }
    },
    // Every state except `signed-out` / `key-missing` pretends a key is
    // already saved, so checkSignedIn() (citations-tab.js / sidepanel.js) /
    // showStoredKeyStatus() (options.js) treat the preview as signed in
    // without a real /v1/me round trip (SBW.verifyKey is stubbed below to
    // resolve immediately). `key-invalid` also has a key saved — it's the
    // cached sbwKeyStatus above, not a missing key, that renders it as
    // rejected.
    sync: {
      get(defaults, cb) {
        const result = Object.assign({}, defaults);
        if (PREVIEW_STATE !== 'signed-out' && PREVIEW_STATE !== 'key-missing') {
          result.apiKey = 'sbw_' + '0'.repeat(48);
        }
        cb(result);
      },
      set(items, cb) { if (cb) cb(); }
    },
    // Real Chrome always provides this; the side panel (frame.js) repaints
    // from it when the options page changes a key.
    onChanged: { addListener() {} }
  },
  tabs: {
    // The side panel follows the front tab; here it never changes.
    onActivated: { addListener() {} },
    onUpdated: { addListener() {} },
    onRemoved: { addListener() {} },
    query(_, cb) {
      const url = TAB_URLS[PREVIEW_STATE] || TAB_URLS.default;
      const title = TAB_TITLES[PREVIEW_STATE] || TAB_TITLES.default;
      const tabs = [{ id: 1, url, title, windowId: 1 }];
      if (cb) { cb(tabs); return; }
      return Promise.resolve(tabs);
    },
    // A real chrome.tabs.sendMessage round-trips through the browser's
    // extension messaging IPC, so it never resolves in the same tick as the
    // call — it's a macrotask, not a microtask. Resolving this one via
    // Promise.resolve() used to let popup.js's synchronous-looking analyze
    // bootstrap (chrome.tabs.query -> ...sendMessage -> renderResults ->
    // SBWLinkCheckUI.mount()) finish draining its microtask chain — and so
    // call mount() — before the HTML parser had even reached the <script>
    // tags below popup.js's, so link-check.js hadn't attached
    // globalThis.SBWLinkCheckUI yet. A minimal setTimeout defers this past
    // that parse, matching real timing instead of masking the race.
    sendMessage(id, msg, cb) {
      // See `collectLinksAttempts` above — only the `link-check-reinject`
      // state's very first collectLinks call fails; everything else
      // (including this same state's retry) behaves normally.
      if (PREVIEW_STATE === 'link-check-reinject' && msg && msg.action === 'collectLinks' && collectLinksAttempts === 0) {
        collectLinksAttempts += 1;
        return new Promise(resolve => setTimeout(() => {
          window.chrome.runtime.lastError = { message: 'Could not establish connection. Receiving end does not exist.' };
          if (cb) cb(undefined);
          window.chrome.runtime.lastError = null; // real Chrome clears it right after the callback returns
          resolve(undefined);
        }, 0));
      }
      const r = handleMessage(msg);
      return new Promise(resolve => setTimeout(() => { if (cb) cb(r); resolve(r); }, 0));
    },
    create(o) { console.log('[preview] would open', o.url); },
    // Promise-style: the popup's full-page proof until 1.7.8 (#48 moved it to the worker).
    captureVisibleTab(_, __, cb) {
      if (cb) { cb(SHOT); return; }
      return new Promise(resolve => setTimeout(() => resolve(SHOT_FRAME), 0));
    },
    // indexability.js's "Reload to capture" button (Task 2) — a real reload
    // would eventually fire webNavigation.onCompleted and re-fetch the
    // chain, but nothing in this offline harness ever navigates, so this is
    // a no-op the click handler's own status message covers for.
    reload(tabId, cb) { if (cb) cb(); }
  },
  scripting: { executeScript: () => Promise.resolve([]) },
  sidePanel: { open() {}, setPanelBehavior() {}, setOptions() { return Promise.resolve(); } },
  action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
  contextMenus: { create() {}, onClicked: { addListener() {} } },
  commands: { onCommand: { addListener() {} }, getAll: () => Promise.resolve([{ name: 'analyze-current', shortcut: 'Ctrl+Shift+S' }]) },
  windows: { create() {} },
  // Task 2: the redirect tracer's raw capture surface. Nothing in this
  // harness ever fires these — the fixtures above are served straight from
  // the getRedirectChain/traceUrl message handlers instead — but
  // indexability.js's "Reload to capture" button does register a real
  // chrome.webNavigation.onCompleted listener, so that API has to exist.
  webRequest: {
    onBeforeRequest: { addListener() {}, removeListener() {} },
    onBeforeRedirect: { addListener() {}, removeListener() {} },
    onHeadersReceived: { addListener() {}, removeListener() {} }
  },
  webNavigation: {
    onCommitted: { addListener() {}, removeListener() {} },
    onCompleted: { addListener() {}, removeListener() {} }
  },
  // Task 4: the UA switcher's DNR session rules. Nothing in this offline
  // harness ever inspects a real rule — render-check.js only reads the
  // setUserAgent/getUserAgent message replies above — so this only needs to
  // exist and resolve, matching the real chrome.declarativeNetRequest API
  // shape closely enough that nothing throws if it's ever called directly.
  declarativeNetRequest: {
    updateSessionRules: () => Promise.resolve()
  },
  // src/lib/perms.js's SBWPerms.hasAllUrls()/requestAllUrls() — granted in
  // every state except `link-check-noperm`, which exists to show the
  // permission card (`.lc-perm-card`).
  permissions: {
    contains(query, cb) {
      const granted = PREVIEW_STATE !== 'link-check-noperm';
      if (cb) { cb(granted); return; }
      return Promise.resolve(granted);
    },
    request(query, cb) {
      if (cb) { cb(true); return; }
      return Promise.resolve(true);
    },
    remove() { return Promise.resolve(true); },
    onAdded: { addListener() {}, removeListener() {} },
    onRemoved: { addListener() {}, removeListener() {} }
  }
};

// 1.11.0: the worker's answer to the results overlay's 'serpFigures', in
// the route's shape (made-up figures; tests/fixtures/serp-metrics has the
// same), so serp.html shows figured bars and the panel's allowance line.
function serpFiguresReply(msg) {
  const page = { referringDomains: 412, backlinks: 9134, rank: 38, etv: 2310, keywords: 840, fetchedAt: '2026-11-01T12:00:00Z' };
  const domain = { referringDomains: 15200, backlinks: 1203000, rank: 61, etv: 482000, keywords: 91000, fetchedAt: '2026-11-01T12:00:00Z' };
  const whois = { domain: 'example.com', createdDate: '1998-09-15', registrar: 'Example Registrar, Inc.', expiresDate: '2028-09-14', age: '28y 1m' };
  const results = {};
  (msg.items || []).forEach((item, i) => {
    results[item.key] = { page: item.url ? page : null, domain, whois, domainRating: { rating: 78.4, fetchedAt: '2026-12-28T12:00:00.000Z' }, checklist: i === 0 ? { score: 92, capturedAt: '2026-10-28T09:30:00Z' } : null };
  });
  return { state: 'ok', results, plan: 'free', allowance: { limit: 20, used: 3, remaining: 17 }, lookups: 'done', notice: null };
}

// 1.13.0: the worker's answer to the keyword strip's 'serpKeywords', in the
// service's shape (made-up figures; tests/fixtures/keyword-metrics has the
// route's), so serp.html shows the strip with keyword data and the labels.
function serpKeywordsReply(msg) {
  const K = globalThis.SBWSerpKeywords;
  const asked = K.request(msg.query, msg.related, msg.paa);
  const results = {};
  asked.keywords.forEach((k, i) => {
    const volume = i === 0 ? 2900 : Math.max(10, Math.round(2400 / (i + 1)));
    results[k] = {
      volume, cpc: i === 0 ? 18.42 : 4.1, competition: i === 0 ? 'HIGH' : 'MEDIUM', difficulty: i === 0 ? 47 : 30,
      trend: ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10']
        .map((month, m) => ({ month, volume: Math.round(volume * (0.8 + m * 0.03)) }))
    };
  });
  const tracked = { keyword: asked.search && asked.search.keyword, trackerId: 'trk_preview', domain: 'example.com', history: [9, 8, 6, 5, 4].map((position, w) => ({ date: `2026-10-${String(5 + 7 * w).padStart(2, '0')}`, position })) };
  return { state: 'ok', results, tracked: K.trackedOf(tracked), market: { locationCode: 2840, languageCode: 'en' }, plan: 'free', allowance: { limit: 20, used: 4, remaining: 16 }, lookups: 'done', notice: null };
}

function handleMessage(msg) {
  switch (msg.action) {
    case 'serpFigures': return serpFiguresReply(msg);
    case 'aioStudyToday':
    case 'aioStudyOpen':
    case 'aioStudyStop': return studyReply(msg);
    // 1.13.3: `serp.html?state=study-tab` is a tab the study opened (the
    // panel's AI Overview study group, no figures, no keyword strip);
    // `&sent=1` one whose term was sent already. Any other state is an
    // ordinary tab.
    case 'aioStudyTab':
      return PREVIEW_STATE === 'study-tab'
        ? {
          study: true, termId: 't1', keyword: 'best running shoes for flat feet', accepted: true,
          status: STUDY_QUERY.get('sent') === '1' ? 'sent' : 'open', today: 'ready', page: { ok: true }
        }
        : { study: false };
    case 'aioStudySend': return { state: 'sent' };
    case 'serpKeywordsReady': return { hasKey: true, accepted: true };
    // 1.16.0: the panel's Save results group.
    case 'serpPageReady': return { hasKey: true, accepted: true };
    case 'serpPageAccept': return { ok: true };
    case 'serpPageSave': return { state: 'saved', pageId: 'pg_preview', results: 10, pages: [1], sites: [] };
    case 'serpKeywords': return serpKeywordsReply(msg);
    case 'captureScreenshot': return { ok: true, dataUrl: SHOT };
    // src/content/page-scroller.js, driven by the full-page proof: a
    // 1,800px page in a 1280×720 window → three frames.
    case 'fpPrepare': return { scrollHeight: 1800, viewportWidth: 1280, viewportHeight: 720, dpr: 1, innerScroll: false };
    case 'fpScrollTo': return { scrollY: msg.y };
    case 'fpHideFixed': return { hidden: 1 };
    case 'fpRestore': return { ok: true };
    case 'extractNap':
      if (PREVIEW_STATE === 'nap-error') return { error: 'No NAP block found on this page.' };
      return PREVIEW_STATE === 'nap-perfect' ? FX.napPerfect : FX.napDrift;
    case 'getCachedAnalysis': return PREVIEW_STATE === 'not-scanned' ? { hit: false } : { hit: true, data: SEO_FIXTURE };
    // The side panel's "Working on" list: the account's tracked sites.
    // The overlay's answer to the side panel's SEARCH tab (state `serp-page`).
    case 'serpStatus': return {
      rows: 10, headings: 10, query: 'plumbers near austin', aiState: 'loaded', aiCitations: 5, figuresOn: true, study: false,
      ownResults: [{ site: 'plumbingpros.com', position: 4, url: 'https://plumbingpros.com/austin/emergency-plumber' }],
      ownAbsent: [{ site: 'northsidedental.com', results: 10 }], figures: { state: 'ok' }
    };
    case 'serpShowTable': return { ok: true };
    case 'accountSites': return { ok: true, sites: ['northsidedental.com', 'plumbingpros.com'] };
    case 'storeAnalysis': return { ok: true };
    // src/content/analyzer.js's collectLinks() reply, consumed by
    // src/popup/link-check.js's idle state ("Check N links").
    case 'collectLinks':
      return {
        links: LINK_CHECK_FIXTURE.map(({ url, text, rel, internal }) => ({ url, text, rel, internal })),
        total: LINK_CHECK_FIXTURE.length
      };
    case 'analyze': return SEO_FIXTURE;
    // Indexability panel (Task 2, src/popup/indexability.js) — background
    // messages, not content-script ones, but chrome.runtime.sendMessage
    // routes through this same handleMessage(). Only `indexability-chain`
    // has anything captured; every other state (including
    // `indexability-empty`) sees the "nothing captured for this tab yet"
    // reply a fresh/never-reloaded tab would actually get.
    case 'getRedirectChain':
      return PREVIEW_STATE === 'indexability-chain' ? chainFixture(REDIRECT_CHAIN_EVENTS) : { chain: null };
    case 'traceUrl':
      if (!/^https?:\/\//i.test(msg.url || '')) return { error: 'invalid_url' };
      return chainFixture(TRACE_EVENTS);
    // Hreflang return-tag check (Task 3, src/popup/hreflang.js) — the real
    // worker replies once with every fetched alternate; HREFLANG_FETCHED
    // above mirrors SEO_FIXTURE.hreflang's three entries exactly (en
    // reciprocal, es missing the return tag, fr 404).
    case 'checkHreflangAlternates':
      return { fetched: HREFLANG_FETCHED };
    // Rendering panel (Task 4, src/popup/render-check.js) — `fetchRawHtml`
    // always replies with RAW_HTML_FIXTURE above, regardless of which URL
    // was asked for; `setUserAgent` echoes back whatever presetId it was
    // sent (mirroring the real worker's reply shape) and `getUserAgent`
    // is pre-seeded active for the `render-ua` state only, since this
    // click-only harness has no way to drive a real <select> change event
    // the way `render-diff` drives its button click.
    case 'fetchRawHtml':
      return { status: 200, finalUrl: msg.url, html: RAW_HTML_FIXTURE };
    case 'setUserAgent':
      return { ok: true, presetId: msg.presetId || 'default' };
    case 'getUserAgent':
      return { presetId: PREVIEW_STATE === 'render-ua' ? 'googlebot-desktop' : 'default' };
    // SERP overlay (src/overlay/serp-overlay.js). 1.10.2: the bars send
    // nothing to SEO Bandwagon; Analyze hands the result to the worker,
    // which opens it in a background tab and pushes the outcome back as a
    // 'serpAnalysis' message (src/lib/serp-analyze.js). Here the first
    // result's analysis finishes after a moment; any other says the page
    // couldn't be analyzed, so preview/serp.html shows both lines.
    case 'serpAnalyze': {
      const done = /first-result/.test(msg.url || '');
      setTimeout(() => RUNTIME_LISTENERS.forEach(fn => fn(done
        ? { action: 'serpAnalysis', key: msg.key, state: 'done', tabId: 1, score: 82, grade: 'B', issues: 3 }
        : { action: 'serpAnalysis', key: msg.key, state: 'error', code: 'unreadable', title: 'PDF FILE', tabId: 2 }, {}, () => {})), 900);
      return { ok: true, state: 'working' };
    }
    case 'serpAnalysisOpen':
      console.log('[preview] would switch to tab', msg.tabId, msg.report ? 'and open its report' : '');
      return { ok: true };
    case 'serpOpenSearches':
      console.log('[preview] would open', msg.urls);
      return { ok: true, opened: (msg.urls || []).length };
    default: return {};
  }
}

/* ---------- SBW.ct.* stub (overrides the real src/lib/api.js methods once
   it has loaded — see the DOMContentLoaded handler below) ---------- */

function installSbwStubs() {
  // Task 6's serp.html doesn't load src/lib/api.js at all (the content
  // script it previews talks to the worker bridge, never to SBW.* directly)
  // — every other preview page does, so this only ever short-circuits there.
  if (typeof SBW === 'undefined') return;
  const delay = (v, ms = 120) => new Promise(r => setTimeout(() => r(v), ms));
  // Never let the real network-hitting bits fire in a preview.
  SBW.verifyKey = () => delay({ ok: true, status: 200, data: FX.user, code: 'ok' });
  // The new tab's account cards, and the side panel's SEARCH away from Google
  // (GET /api/extension/progress). `newtab-audits` and `search-ranks`
  // answer a summary with drops on two trackers (1.10.0); `newtab-reconnect`
  // a key from before the scope (403); anything else a site without the route
  // yet (404), so only local cards show.
  SBW.progress = () => delay(
    PREVIEW_STATE === 'newtab-audits' || PREVIEW_STATE === 'search-ranks'
      ? { ok: true, status: 200, code: 'ok', data: {
          generatedAt: '2026-10-18T16:00:00.000Z', windowDays: 7,
          rankTracking: {
            trackers: [
              { id: 't2', domain: 'plumbingpros.com', market: 'United States · English · desktop', status: 'active', keywords: 18, top3: 1, top10: 4, top100: 12, notRanked: 6, movedUp: 1, movedDown: 1, lastCheckedAt: '2026-10-17T09:00:00.000Z' },
              { id: 't1', domain: 'northsidedental.com', market: 'Austin, Texas · English · desktop', status: 'active', keywords: 42, top3: 3, top10: 9, top100: 30, notRanked: 12, movedUp: 4, movedDown: 3, lastCheckedAt: '2026-10-17T09:00:00.000Z' },
            ],
            movers: [
              { trackerId: 't1', keyword: 'family dentist austin', domain: 'northsidedental.com', from: 14, to: 8, change: 6, since: '2026-10-11', url: 'https://northsidedental.com/austin/family-dentistry' },
              { trackerId: 't1', keyword: 'emergency dentist austin', domain: 'northsidedental.com', from: 6, to: 12, change: -6, since: '2026-10-11', url: 'https://northsidedental.com/austin/' },
              { trackerId: 't1', keyword: 'dentist open saturday austin', domain: 'northsidedental.com', from: 19, to: 15, change: 4, since: '2026-10-11', url: 'https://northsidedental.com/austin/hours' },
            ],
            // The feed's own rule: the window's start against now. `to` null is
            // out of the checked range; `fix` is the newest capture's first issue
            // on that exact page.
            drops: [
              { trackerId: 't1', keyword: 'emergency dentist austin', domain: 'northsidedental.com', from: 6, to: 12, lostUrl: 'https://northsidedental.com/austin/emergency', nowUrl: 'https://northsidedental.com/austin/', swapped: true, tookSpot: 'austinsmiles.com', since: '2026-10-11', fix: 'Description too short', analyzePath: '/dashboard/rank-tracker/drop?tracker=t1&keyword=emergency%20dentist%20austin' },
              { trackerId: 't1', keyword: 'teeth whitening austin', domain: 'northsidedental.com', from: 9, to: null, lostUrl: 'https://northsidedental.com/austin/whitening', nowUrl: null, swapped: false, tookSpot: 'brightsmileaustin.com', since: '2026-10-11', fix: null, analyzePath: '/dashboard/rank-tracker/drop?tracker=t1&keyword=teeth%20whitening%20austin' },
              { trackerId: 't1', keyword: 'pediatric dentist austin', domain: 'northsidedental.com', from: 22, to: 27, lostUrl: 'https://northsidedental.com/austin/kids', nowUrl: 'https://northsidedental.com/austin/kids', swapped: false, tookSpot: null, since: '2026-10-11', fix: null, analyzePath: '/dashboard/rank-tracker/drop?tracker=t1&keyword=pediatric%20dentist%20austin' },
              { trackerId: 't2', keyword: 'water heater repair', domain: 'plumbingpros.com', from: 7, to: 9, lostUrl: 'https://plumbingpros.com/water-heaters', nowUrl: 'https://plumbingpros.com/water-heaters', swapped: false, tookSpot: 'fixitfast.com', since: '2026-10-11', fix: null, analyzePath: '/dashboard/rank-tracker/drop?tracker=t2&keyword=water%20heater%20repair' },
            ],
          },
          clientAudits: [],
          tasks: [
            { id: 'rank-drop:t1:emergency dentist austin', kind: 'rank_drop', title: '"emergency dentist austin" left the top 10', detail: 'northsidedental.com: position 6 on 2026-10-11, now 12 (Austin, Texas · English · desktop).', path: '/dashboard/rank-tracker/drop?tracker=t1&keyword=emergency%20dentist%20austin', trackerId: 't1' },
            { id: 'rank-drop:t1:teeth whitening austin', kind: 'rank_drop', title: '"teeth whitening austin" left the top 10', detail: 'northsidedental.com: position 9 on 2026-10-11, now not in the top 100 (Austin, Texas · English · desktop).', path: '/dashboard/rank-tracker/drop?tracker=t1&keyword=teeth%20whitening%20austin', trackerId: 't1' },
            { id: 'repeated-miss:t1', kind: 'repeated_miss', title: '12 keywords on northsidedental.com missed 4 checks running', detail: 'Not found in the top 100 on 4 checks in a row, so they are checked every 28 days instead of every 7.', path: '/dashboard/rank-tracker/', trackerId: 't1' },
          ],
        } }
      : PREVIEW_STATE === 'newtab-reconnect'
        ? { ok: false, status: 403, code: 'forbidden', data: { error: 'insufficient_scope', required: 'progress' } }
        : { ok: false, status: 404, code: 'error', data: null }
  );
  // The same rule storage.sync.apiKey above uses, so the account line on the
  // themed panel agrees with what the rest of the preview is pretending.
  SBW.hasApiKey = () => delay(PREVIEW_STATE !== 'signed-out' && PREVIEW_STATE !== 'key-missing', 0);
  SBW.isDataCollectionEnabled = () => delay(PREVIEW_STATE !== 'collection-off', 0);
  // The popup's Registration section (1.18.0): Look up registration answers
  // the site's own lookup, in the shape it has since its December 2026 change.
  SBW.whois = (host) => delay({
    ok: true, status: 200, code: 'ok',
    data: {
      domain: host, registrar: 'NameCheap, Inc.', createdDate: '2010-03-17', expiresDate: '2027-03-17',
      updatedDate: '2026-02-15', age: '16y 8m', nameServers: ['dns1.registrar-servers.com', 'dns2.registrar-servers.com'],
      status: ['client transfer prohibited'], source: 'rdap', fetchedAt: '2026-12-14T12:00:00.000Z'
    }
  }, 500);
  // Page history (popup.js's loadDomainHistory, `domain-history` state):
  // every other state gets an empty/never-seen response so the strip reads
  // "no earlier captures" without touching real network stubs.
  SBW.capturesForUrl = () => delay({
    ok: true, status: 200, code: 'ok',
    data: PREVIEW_STATE === 'domain-history' ? FX.capturesForUrl : { url: null, domain: null, totalCaptures: 0, captures: [] }
  });
  SBW.ct.businesses = () => delay(PREVIEW_STATE === 'no-businesses' ? [] : FX.businesses);
  SBW.ct.business = id => delay(FX.businesses.find(b => b.id === id));
  SBW.ct.stats = id => delay(FX.stats[id] || FX.stats.b1, 260);
  SBW.ct.citations = () => delay(PREVIEW_STATE === 'no-citations' ? [] : FX.citations);
  SBW.ct.createCitation = (_, d) => delay(Object.assign({ id: 'new' }, d, { created: true }));
  SBW.ct.campaigns = () => delay(PREVIEW_STATE === 'no-campaigns' ? [] : FX.campaigns);
  SBW.ct.triggerCampaign = () => delay({
    id: 'k0', status: 'completed', campaign_type: 'discovery', created_at: new Date().toISOString()
  });

  // SBW.lb.* never throws — every method resolves the same
  // { ok, status, data, code } shape sbwFetch returns for a real call.
  SBW.lb.addOutlet = ({ url, name, status }) => {
    let domain = 'added-outlet.example.com';
    try { domain = new URL(url).hostname.replace(/^www\./, ''); } catch { /* keep fallback */ }
    return delay({ ok: true, status: 201, data: { id: 'new-outlet', domain, status, created: true }, code: 'ok' });
  };
  SBW.lb.prospects = (status) => delay({
    ok: true, status: 200,
    data: { prospects: status === 'qualified' || !status ? FX.outlets : [], counts: [{ status: 'qualified', n: FX.outlets.length }] },
    code: 'ok'
  });
  SBW.lb.reviewProspects = (ids, action) => delay({ ok: true, status: 200, data: { action, requested: ids.length, updated: ids.length }, code: 'ok' });
  SBW.lb.pitches = (status) => {
    const list = status === 'approved' ? FX.pitchesApproved : status === 'sent' ? [] : FX.pitchesDraft;
    return delay({ ok: true, status: 200, data: { pitches: list, counts: [], senderAddress: 'dana@northsidedental.com' }, code: 'ok' });
  };
  SBW.lb.reviewPitch = (id, action) => delay({ ok: true, status: 200, data: { action, id, status: action === 'approve' ? 'approved' : 'rejected' }, code: 'ok' });
  SBW.lb.markSent = (id) => delay({ ok: true, status: 200, data: { id, status: 'sent' }, code: 'ok' });
  SBW.lb.results = () => delay({ ok: true, status: 200, data: FX.lbResults, code: 'ok' });

  window.sendToApi = () => {};
  window.autoSaveLocal = () => {};
}

/* ---------- SEO analyzer fixture ---------- */

const SEO_FIXTURE = {
  url: 'https://northsidedental.com/austin/family-dentistry',
  // 1.10.4: the score and its issues as lib/content-analysis.js's checks give
  // them for the facts below (100 - 4 - 3 - 5).
  seoScore: { score: 88, grade: 'B', issues: ['Description too short', 'Some images missing alt', 'No structured data'] },
  meta: {
    title: { text: 'Family Dentistry in North Austin | Northside Dental Co.', length: 54, displayLength: 54, count: 1 },
    description: { text: 'Gentle family dentistry in North Austin. Same-week appointments.', length: 64, displayLength: 64, count: 1 },
    canonical: 'https://northsidedental.com/austin/family-dentistry',
    canonicalUrls: ['https://northsidedental.com/austin/family-dentistry'],
    canonicalCount: 1,
    canonicalTarget: 'self',
    robots: 'index, follow',
    googlebot: null,
    noindex: false,
    noindexSource: null,
    lang: 'en-US',
    viewport: 'width=device-width, initial-scale=1',
    charset: { document: 'UTF-8', declared: 'utf-8' },
    openGraph: { title: 'Family Dentistry in North Austin' },
    twitter: { card: 'summary_large_image' },
    schema: [],
    structuredData: { jsonLd: 0, microdata: 0, rdfa: 0 }
  },
  content: {
    wordCount: 842, charCount: 5310, sentenceCount: 47, scope: 'main',
    language: { code: 'en', source: 'lang', english: true },
    readability: { level: 'Fairly easy', fleschKincaid: 8.2, fleschEase: 68 },
    topWords: [
      { word: 'dental', count: 24 }, { word: 'austin', count: 18 }, { word: 'family', count: 15 },
      { word: 'appointment', count: 12 }, { word: 'care', count: 11 }, { word: 'patients', count: 9 },
      { word: 'cleaning', count: 8 }, { word: 'insurance', count: 7 }
    ],
    topPhrases: [
      { phrase: 'family dentistry', count: 11 }, { phrase: 'north austin', count: 9 },
      { phrase: 'dental care', count: 7 }, { phrase: 'same week', count: 5 }
    ]
  },
  headings: {
    h1: ['Family Dentistry in North Austin'],
    h2: ['Our Services', 'Meet the Team', 'Insurance We Accept', 'Book an Appointment'],
    h3: ['Cleanings', 'Fillings', 'Whitening', 'Emergency Care', 'Pediatric', 'Invisalign'],
    h4: ['Saturday hours'], h5: [], h6: [], multipleH1: false,
    // The full tree the popup shows (1.10.4): one empty heading, one skip.
    outline: [
      { level: 1, text: 'Family Dentistry in North Austin', order: 1 },
      { level: 2, text: 'Our Services', order: 2 },
      { level: 3, text: 'Cleanings', order: 3 }, { level: 3, text: 'Fillings', order: 4 },
      { level: 3, text: 'Whitening', order: 5 }, { level: 3, text: 'Emergency Care', order: 6 },
      { level: 3, text: 'Pediatric', order: 7 }, { level: 3, text: 'Invisalign', order: 8 },
      { level: 2, text: 'Meet the Team', order: 9 },
      { level: 2, text: '', order: 10, empty: true },
      { level: 4, text: 'Saturday hours', order: 11, skipped: [3] },
      { level: 2, text: 'Insurance We Accept', order: 12 },
      { level: 2, text: 'Book an Appointment', order: 13 }
    ],
    empty: 1, skips: 1
  },
  links: { internal: { count: 34 }, external: { count: 8 }, nofollow: 3 },
  images: { total: 14, missingAlt: { count: 3 }, decorative: 2 },
  // hreflang is assigned below, after this literal, via a lazy getter (see
  // HREFLANG_RAW_ENTRIES / the Object.defineProperty call) — not inline
  // here.
  technical: { domElements: 1240, scripts: 12, stylesheets: 4, urlDepth: 2, loadTimeMs: 1840 },
  webVitals: { lcp: 2180, inp: 640, cls: 0.04, fcp: 1210, ttfb: 420, interactions: 3, loadedHidden: false, source: 'this-visit' },
  textToHtml: { ratio: 18, textSize: 5310, htmlSize: 29500, status: 'good' },
  mixedContent: { isHttps: true, mixedCount: 0, items: [] },
  techStack: [
    { name: 'WordPress', category: 'CMS', icon: '' }, { name: 'Cloudflare', category: 'CDN', icon: '' },
    { name: 'Google Analytics', category: 'Analytics', icon: '' }, { name: 'jQuery', category: 'JS', icon: '' },
    { name: 'Elementor', category: 'Builder', icon: '' }
  ]
};

// Task 3 fix round item 11: build SEO_FIXTURE.hreflang by running the REAL
// SBWHreflang.validateSet() over a plain entry list, instead of a hand-typed
// shadow of what validateSet is expected to produce. A hand-typed copy can
// silently drift from the library (exactly the class of set-level-message
// regression the Task 3 review caught in src/lib/hreflang.js) without this
// fixture ever noticing — running the real function means a regression
// shows up here too.
//
// Matches HREFLANG_FETCHED above — three alternates, none of them an
// x-default or self-reference, so the computed issues carry both of those
// set-level findings for the chips row to render something real.
//
// Defined as a lazy getter, not a plain property, because SBWHreflang isn't
// loaded yet when this file's own top-level statements run: stub.js is the
// very first <script>, in <head>, while src/lib/hreflang.js loads near the
// end of <body> (see popup.html / preview/popup.html). Nothing reads
// SEO_FIXTURE.hreflang until handleMessage() answers a real 'analyze' /
// 'getCachedAnalysis' call, well after every body <script> has run — same
// reasoning as chainFixture() above for SBWRedirects.
const HREFLANG_RAW_ENTRIES = [
  { lang: 'en', href: 'https://northsidedental.com/en/austin-dentist' },
  { lang: 'es', href: 'https://northsidedental.com/es/dentista-austin' },
  { lang: 'fr', href: 'https://northsidedental.com/fr/dentiste-austin' }
];
Object.defineProperty(SEO_FIXTURE, 'hreflang', {
  enumerable: true,
  get() {
    const result = SBWHreflang.validateSet(HREFLANG_RAW_ENTRIES, SEO_FIXTURE.url);
    return { count: HREFLANG_RAW_ENTRIES.length, issues: result.issues, notes: result.notes || [], entries: result.entries };
  }
});

// Task 5 (`schema-mixed`/`credits` states): four real extracted items — one
// per source SBWSchema supports plus one that's deliberately incomplete —
// and a fifth parse-error entry, run through the REAL SBWSchema.validateAll()
// the same way SEO_FIXTURE.hreflang above runs the real SBWHreflang.validateSet()
// (avoids a hand-typed shadow of validateAll's output silently drifting from
// the library). Lazy getter for the same reason as hreflang: SBWSchema isn't
// loaded yet when this file's own top-level statements run.
const SCHEMA_RAW_ITEMS = [
  // JSON-LD Article — complete: satisfies every required field, so this is
  // the one that shows up in "Eligible for".
  {
    type: 'Article', source: 'json-ld',
    properties: {
      headline: 'Family Dentistry in North Austin',
      image: 'https://northsidedental.com/og.jpg',
      datePublished: '2026-06-01',
      author: { '@type': 'Person', name: 'Dr. Dana Mercer' }
    }
  },
  // JSON-LD Product — missing `offers` (required) entirely, so it renders
  // a required-missing chip and stays out of "Eligible for".
  {
    type: 'Product', source: 'json-ld',
    properties: { name: 'Teeth Whitening Kit', image: 'https://northsidedental.com/kit.jpg' }
  },
  // Microdata LocalBusiness — as SBWSchema.extractMicrodata() would hand it
  // back (a plain {type, source, properties} item, not run through a real
  // DOM walk here — the walk itself is covered by tests/unit/structured-data.test.js).
  {
    type: 'LocalBusiness', source: 'microdata',
    properties: { name: 'Northside Dental Co.', address: '412 Burnet Rd, Austin, TX 78757', telephone: '(512) 555-0134' }
  },
  // RDFa Person.
  { type: 'Person', source: 'rdfa', properties: { name: 'Dr. Dana Mercer' } }
];
const SCHEMA_PARSE_ERROR = {
  source: 'json-ld',
  error: 'Unexpected end of JSON input',
  snippet: '{ "@context": "https://schema.org", "@type": "Article", "headline": "Untitled'
};
Object.defineProperty(SEO_FIXTURE, 'schemaValidation', {
  enumerable: true,
  get() {
    return SBWSchema.validateAll(SCHEMA_RAW_ITEMS.concat([SCHEMA_PARSE_ERROR]));
  }
});

/* ---------- drive the requested state after the real code boots ---------- */

window.addEventListener('DOMContentLoaded', () => {
  installSbwStubs();

  const go = async () => {
    const citTab = document.querySelector('.switcher button[data-tab="citations"]');
    // `domain-history` exercises the SEO Analysis tab (the strip renders
    // under its score ring), same as `seo` — and the two link-check states
    // (Task 1) render their section there too — everything else lands on
    // Citations.
    const seoTabStates = ['seo', 'guide', 'domain-history', 'link-check-noperm', 'link-check-results', 'link-check-reinject', 'link-check-reattach', 'indexability-chain', 'indexability-empty', 'hreflang-set', 'hreflang-checked', 'render-diff', 'render-ua', 'schema-mixed', 'credits'];
    const needsCitations = !seoTabStates.includes(PREVIEW_STATE);

    if (needsCitations && citTab) citTab.click();

    // Pre-select a business for every state except the picker itself
    if (!['picker', 'signed-out', 'no-businesses'].includes(PREVIEW_STATE)) {
      store.cfSelectedBusiness = 'b1';
      if (typeof cfInit !== 'undefined') { window.cfInit = false; }
      if (typeof refreshCitations === 'function' && needsCitations) await refreshCitations();
    }

    await new Promise(r => setTimeout(r, 500));

    switch (PREVIEW_STATE) {
      case 'nap-drift':
      case 'nap-perfect':
      case 'nap-error':
        document.getElementById('cfNap')?.click();
        break;
      case 'proof':
        document.getElementById('cfShot')?.click();
        break;
      case 'proof-visible':
        document.getElementById('cfShotVisible')?.click();
        break;
      case 'proof-capturing':
        cfShowResult({ kind: 'loading', fromRun: true, label: 'Capturing 3 of 9 · about 4 s left', note: 'Keeps going if you close the popup. Stay on this tab until it’s done.', onCancel() {} });
        break;
      case 'proof-truncated':
        cfShowResult({ kind: 'proof', href: SHOT, downloaded: false, label: SBWFullPage.describeProof(
          { mode: 'fullpage', reason: null, width: 2560, height: 32766, truncated: true, capturedCssHeight: 16383, pageHeight: 41200 }, '9.4 MB') });
        break;
      case 'proof-panel':
        cfShowResult({ kind: 'proof', href: SHOT, downloaded: false, label: SBWFullPage.describeProof(
          { mode: 'viewport', reason: 'inner-scroll', width: 1280, height: 720 }, '214 KB') });
        break;
      case 'proof-canvas-failed':
        cfShowResult({ kind: 'alert', tone: 'error', title: 'CAPTURE FAILED',
          body: 'This page is too large to stitch into one image in this browser.', retryVisible: true });
        break;
      case 'nap-loading':
        window.cfResult = { kind: 'loading', label: 'Reading listing…' };
        renderResult();
        break;
      case 'filed':
        document.getElementById('cfReport')?.click();
        break;
    }
  };

  setTimeout(go, 240);
});
