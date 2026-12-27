// SEO Bandwagon side panel — the two views that need a connected account:
// citations (src/lib/api.js SBW.ct.*), shown by LOCAL, and link building
// (SBW.lb.*), shown by WORK's LINKS.
//
// The panel's frame (frame.js: header, tab bar, tab tracking) owns the page.
//   globalThis.SBWLocalLegacy  citations; sections businesses · campaigns ·
//     citations. tab-local.js mounts it and says which business location it
//     acts on: the one for the site in the header, never another.
//   globalThis.SBWLinks        link building; sections outlets · pitches ·
//     results. tab-work.js mounts it. It belongs to the account, not a site.
// Each has its own root, section, filter and render count (`sp…` and `lk…`),
// so a campaign running in one and an open list in the other never meet.
//
// SBW.ct.* throws (CtError) on a non-ok response; SBW.lb.* does NOT — every
// lb.* call is branched on `.ok`/`.code` inline rather than via try/catch.

let spSection = 'citations';
let spLocal = { state: 'loading' }; // what tab-local.js last said (use(), below)
let spActions = {};                 // its choose(business) and retry()
let spBiz = null;           // the location acted on; null unless spLocal.state is 'ready'
let spBusinesses = [];      // every business of the account
let spFilter = '';          // active filter chip value
let spRunId = 0;            // bumped per render so stale async loops bail out

const NAV = [['businesses', 'BUSINESSES'], ['campaigns', 'CAMPAIGNS'], ['citations', 'CITATIONS']];
const LINKS_NAV = [['outlets', 'OUTLETS'], ['pitches', 'PITCHES'], ['results', 'RESULTS']];

/** The tabs of a section bar; each view's body is their panel. */
function spTabs(sections, prefix, controls) {
  return sections.map(([id, label]) => `
    <button type="button" role="tab" id="${prefix}-${id}" data-section="${id}" aria-controls="${controls}">${label}</button>`).join('');
}

/* ---------- helpers ---------- */

function spEsc(t) {
  if (t === null || t === undefined) return '';
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function spInitials(name) {
  const p = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '—';
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[1][0]).toUpperCase();
}
function spColor(pct) {
  if (pct >= 80) return 'var(--success)';
  if (pct >= 60) return 'var(--warning)';
  return 'var(--error)';
}
function spBadgeCls(pct) {
  if (pct >= 80) return 'b-ok';
  if (pct >= 60) return 'b-warn';
  return 'b-err';
}
function spDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
}
function spBar(pct) {
  return `<div class="sp-bar"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${spColor(pct)}"></i></div>`;
}
function spEmpty(glyph, title, sub, ctaId, ctaLabel) {
  return `<div class="empty">
    <div class="empty-glyph">${glyph}</div>
    <div class="empty-title">${spEsc(title)}</div>
    <div class="empty-sub">${spEsc(sub)}</div>
    ${ctaId ? `<button class="empty-cta" id="${ctaId}">${spEsc(ctaLabel)}</button>` : ''}
  </div>`;
}
function spSkeleton(rows) {
  return Array.from({ length: rows }, () => `
    <div class="sp-row">
      <div class="sp-idx" style="background:rgba(245,245,245,.05)"></div>
      <div class="sp-row-body"><div class="skeleton"><i style="width:70%"></i></div></div>
      <div class="sp-bar"></div>
    </div>`).join('');
}

async function openDashboard(path) {
  const settings = await SBW.getApiSettings();
  const origin = settings.apiUrl.replace(/\/api$/, '');
  chrome.tabs.create({ url: SBWSiteLinks.siteUrl(origin, path, 'side_panel') });
}

/* ---------- auth ---------- */

// Same "signed in" definition as the popup's citations tab (see
// src/popup/citations-tab.js's checkSignedIn) — duplicated rather than
// shared because it's the one piece of UI wiring both surfaces need and
// this codebase keeps tab/panel wiring independent (see spEsc/esc, etc.).
async function checkSignedIn() {
  const settings = await SBW.getApiSettings();
  if (!settings.apiKey) return { signedIn: false };

  const stored = await chrome.storage.local.get(['sbwUser', 'sbwKeyStatus']);
  if (stored.sbwKeyStatus === 'invalid') return { signedIn: false };

  if (SBWCitations.isUserCacheFresh(stored.sbwUser)) return { signedIn: true };

  // 1.10.3: only a refused key signs out; a 429, a 503 or no connection
  // keeps the panel signed in, and the section's own call says what failed.
  const res = await SBW.verifyKey();
  if (!res.ok) return { signedIn: SBWCitations.signedInAfterVerify(res) };

  await chrome.storage.local.set({ sbwUser: { data: res.data, at: Date.now() } });
  return { signedIn: true };
}

// What each view says signed out (1.10.3: Link Building had the Citations
// words).
const NOT_CONNECTED = {
  citations: 'Open the extension options page and connect your SEO Bandwagon account to see your citation data here.',
  links: 'Open the extension options page and connect your SEO Bandwagon account to review link-building outlets and pitches and see their results here.'
};
let spBooted = false;         // signed in, with the sections on screen

function renderNotConnected() {
  spNotConnected = true;
  spBooted = false;
  spRunId++; // a section still loading must not paint over this
  setExportVisible(false);
  document.getElementById('spFilters').innerHTML = '';
  document.getElementById('spBody').innerHTML = spEmpty('◎', 'NOT CONNECTED', NOT_CONNECTED.citations, 'spConnect', 'CONNECT');
  document.getElementById('spConnect').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
  setFoot('');
}

/* ---------- businesses, asked for once ---------- */

// The frame's site list and this view read the same answer. A failure and an
// empty list are not kept, so "Try again" and a new business are seen.
let spBizAsk = null;

function askBusinesses() {
  if (!spBizAsk) {
    const ask = SBW.ct.businesses();
    const forget = () => { if (spBizAsk === ask) spBizAsk = null; };
    spBizAsk = ask;
    ask.then((list) => {
      if (spBizAsk === ask) spBusinesses = list || [];
      if (!list || !list.length) forget();
    }, forget);
  }
  return spBizAsk;
}

/* ---------- boot ---------- */

let spBootId = 0;             // bumped per start, so an older one stops
let spStarted = false;
let spNotConnected = false;   // NOT CONNECTED is on screen

async function initSidePanel() {
  const boot = ++spBootId;
  spStarted = true;
  spNotConnected = false;
  spBooted = false;

  const auth = await checkSignedIn();
  if (boot !== spBootId) return;
  if (!auth.signedIn) {
    spBizAsk = null;
    renderNotConnected();
    return;
  }

  spBooted = true;
  spSection = 'citations';
  paintSectionTabs();
  spFilter = '';
  loadSection(spSection);
}

/* ---------- section nav + filters ---------- */

function paintSectionTabs() {
  SBWPanelView.paintTablist(document.getElementById('spNav'), 'section', spSection);
  document.getElementById('spBody').setAttribute('aria-labelledby', `spSec-${spSection}`);
}
function setExportVisible(visible) {
  const btn = document.getElementById('spExport');
  if (btn) btn.hidden = !visible;
}

function pickSectionTab(name) {
  spSection = name;
  spFilter = '';
  paintSectionTabs();
  if (spNotConnected) renderNotConnected();
  else if (spBooted) loadSection(name);
}

/** Filter chips in `el`; `pick(value)` runs on a click on one. */
function renderChips(el, chips, active, pick) {
  if (!chips || !chips.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="sp-filters">${chips.map(c =>
    `<button class="sp-chip${active === c.v ? ' active' : ''}" data-v="${spEsc(c.v)}">${spEsc(c.k)}</button>`
  ).join('')}</div>`;
  el.querySelectorAll('.sp-chip').forEach(chip => {
    chip.addEventListener('click', () => pick(chip.dataset.v));
  });
}
function renderFilters(chips) {
  renderChips(document.getElementById('spFilters'), chips, spFilter, (value) => {
    spFilter = value;
    loadSection(spSection);
  });
}

/* ---------- section router ---------- */

async function loadSection(name) {
  const body = document.getElementById('spBody');
  const run = ++spRunId;
  setExportVisible(!!spBiz);
  setCitationsLoad(null);
  if (showNoLocation(body, name)) return;
  body.innerHTML = spSkeleton(6);
  if (name === 'citations') setCitationsLoad('loading');

  try {
    switch (name) {
      case 'businesses': return await sectionBusinesses(body, run);
      case 'campaigns': return await sectionCampaigns(body, run);
      case 'citations': return await sectionCitations(body, run);
    }
  } catch (e) {
    if (run !== spRunId) return;
    if (name === 'citations') setCitationsLoad('failed');
    if (e.code === 'unauthorized') { initSidePanel(); return; }
    renderFilters([]);
    body.innerHTML = spEmpty('⚠', 'SOMETHING BROKE', SBWCitations.ctErrorMessage(e.code, e.message), 'spRetry2', 'TRY AGAIN');
    document.getElementById('spRetry2')?.addEventListener('click', () => loadSection(name));
  }
}

// True while `run` is still the active render; async fills check this before
// touching the DOM so a section switch can't be overwritten by a stale loop.
function isCurrent(run) { return run === spRunId; }

/* ---------- no location to act on ---------- */

// The states in which the account's businesses are known and can be listed.
const LISTED = ['ready', 'no-site', 'no-business', 'choose'];

// One with no website of its own is never offered here, only named: choosing
// it is a click on its row.
const orWithoutSite = () => (spLocal.withoutSite.length ? ' To use a business with no website of its own, choose it under BUSINESSES.' : '');

/**
 * CAMPAIGNS and CITATIONS act on one location. Without one, this says what is
 * missing in their place and answers true. BUSINESSES needs only the list.
 */
function showNoLocation(body, name) {
  const { state, site } = spLocal;
  if (state === 'ready') return false;
  if (name === 'businesses' && LISTED.includes(state)) return false;
  if (state === 'signed-out') { renderNotConnected(); return true; }
  renderFilters([]);
  setFoot('');
  const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);

  if (state === 'failed') {
    const { code, message } = spLocal.error || {};
    body.innerHTML = spEmpty('⚠', "CAN'T REACH SEO BANDWAGON", SBWCitations.ctErrorMessage(code, message), 'spRetry', 'TRY AGAIN');
    on('spRetry', () => spActions.retry());
  } else if (state === 'no-site') {
    body.innerHTML = spEmpty('◎', 'NO SITE CHOSEN', 'Choose a site at the top of this panel, under Working on, to see its citations.' + orWithoutSite());
  } else if (state === 'no-business') {
    body.innerHTML = spEmpty('⌸', 'NO BUSINESS LOCATION', `No business location is set up for ${site}. Add one in your SEO Bandwagon dashboard to track its citations.${orWithoutSite()}`, 'spAddBusiness', 'OPEN DASHBOARD');
    on('spAddBusiness', () => openDashboard('/dashboard/citations'));
  } else if (state === 'choose') {
    renderChooser(body);
  } else {
    body.innerHTML = '<div class="loading">Loading…</div>';
  }
  return true;
}

function renderChooser(body) {
  body.innerHTML = `<h2 class="sp-choose">Choose a location</h2>
    ${spLocal.businesses.map(b => `
    <button type="button" class="sp-row" data-choose="${spEsc(b.id)}">
      <span class="sp-idx">${spEsc(spInitials(b.name))}</span>
      <span class="sp-row-body">
        <span class="sp-row-t">${spEsc(b.name)}</span>
        <span class="sp-row-s">${spEsc([b.address_line1, b.city, b.state].filter(Boolean).join(', '))}</span>
      </span>
    </button>`).join('')}`;
  body.querySelectorAll('[data-choose]').forEach(row => {
    row.addEventListener('click', () => chooseBusiness(row.dataset.choose));
  });
}

/**
 * A click on a business. On the working site, or with no website, it becomes
 * the location acted on, through tab-local.js, which stores it and calls use()
 * again; one on another site is only explained.
 */
function chooseBusiness(id) {
  const here = (spLocal.businesses || []).concat(spLocal.withoutSite || []).find(b => String(b.id) === id);
  if (here) { spActions.choose(here); return; }
  const b = spBusinesses.find(x => String(x.id) === id);
  const note = document.getElementById('spBizNote');
  if (!b || !note) return;
  note.textContent = `${b.name} belongs to ${SBWSerpSettings.siteOf(b.website)}. Choose that site under Working on to use it.`;
  note.hidden = false;
}

/* ---------- businesses ---------- */

/** Marks the row of the location acted on; a note about another one goes. */
function markSelected(body) {
  body.querySelectorAll('.sp-row').forEach(row => {
    const on = !!spBiz && row.dataset.id === String(spBiz.id);
    row.classList.toggle('selected', on);
    if (on) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
    row.querySelector('.sp-row-mark').hidden = !on;
  });
  document.getElementById('spBizNote').hidden = true;
}

async function sectionBusinesses(body, run) {
  renderFilters([]);

  if (!spBusinesses.length) {
    body.innerHTML = spEmpty('⌸', 'NO BUSINESSES', 'Add one in your SEO Bandwagon dashboard to start tracking citations.');
    setFoot('0 businesses');
    return;
  }

  // One that belongs to no site though its website has a host: that host is
  // shared (isShared in frame.js), as a page on a directory is.
  const noWebsite = new Map(spLocal.withoutSite.map(b =>
    [String(b.id), SBWSerpSettings.siteOf(b.website) ? 'No website of its own' : 'No website']));
  body.innerHTML = '<p class="sp-biz-note" id="spBizNote" role="status" hidden></p>' + spBusinesses.map(b => `
    <button type="button" class="sp-row" data-id="${spEsc(b.id)}">
      <span class="sp-idx">${spEsc(spInitials(b.name))}</span>
      <span class="sp-row-body">
        <span class="sp-row-t">${spEsc(b.name)}</span>
        <span class="sp-row-s">${spEsc([noWebsite.get(String(b.id)), [b.city, b.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</span>
      </span>
      <span class="sp-row-mark" hidden>✓ In use</span>
      <span class="sp-bar" data-bar="${spEsc(b.id)}"></span>
      <span class="badge-mono" data-badge="${spEsc(b.id)}">—</span>
    </button>`).join('');

  body.querySelectorAll('.sp-row').forEach(row => {
    row.addEventListener('click', () => chooseBusiness(row.dataset.id));
  });
  markSelected(body);

  setFoot(`${spBusinesses.length} business${spBusinesses.length === 1 ? '' : 'es'}`);

  // Fill NAP averages progressively; bail out if the user switched sections
  let totalCites = 0;
  for (const b of spBusinesses) {
    try {
      const s = await SBW.ct.stats(b.id);
      if (!isCurrent(run)) return;
      totalCites += s.total_citations;
      const pct = s.avg_nap_score != null ? Math.round(s.avg_nap_score * 100) : null;
      const bar = body.querySelector(`[data-bar="${b.id}"]`);
      const badge = body.querySelector(`[data-badge="${b.id}"]`);
      if (bar && pct != null) bar.innerHTML = `<i style="width:${pct}%;background:${spColor(pct)}"></i>`;
      if (badge) {
        badge.textContent = `${s.total_citations}`;
        badge.className = 'badge-mono' + (pct != null ? ' ' + spBadgeCls(pct) : '');
        badge.title = pct != null ? `${pct}% average NAP match` : 'No scored citations yet';
      }
      setFoot(`${spBusinesses.length} business${spBusinesses.length === 1 ? '' : 'es'} · ${totalCites} citations`);
    } catch (e) {
      if (!isCurrent(run)) return;
      if (e.code === 'unauthorized') { initSidePanel(); return; }
    }
  }
}

/* ---------- campaigns ---------- */

// businessId -> in-flight trigger+poll. Without this, re-rendering the
// campaigns section (e.g. switching sections and back) redraws the button
// enabled even while a previous trigger (or its poll, up to a minute-plus)
// is still running, and a second click creates a duplicate campaign
// server-side — the site has no idempotency guard on the trigger endpoint.
const campaignInFlight = new Set();

// The outcome of the last run (SBWCitations.campaignOutcome), kept for the
// list's reload so the count doesn't replace it (1.10.3).
let campaignNotice = null; // { businessId, text }

async function sectionCampaigns(body, run) {
  renderFilters([]);
  const biz = spBiz; // a change of location starts another run of this

  const campaigns = await SBW.ct.campaigns(biz.id);
  if (!isCurrent(run)) return;

  const id = String(biz.id);
  const inFlight = campaignInFlight.has(id);

  body.innerHTML = `
    <button class="sp-trigger" id="spRun"${inFlight ? ' disabled' : ''}>${inFlight ? 'RUNNING…' : 'RUN NEW CAMPAIGN'}</button>
    ${campaigns.length ? campaigns.map((c, i) => {
      const tone = SBWCitations.campaignBadgeTone(c.status);
      return `<div class="sp-row" data-cid="${spEsc(c.id)}">
        <div class="sp-idx">${campaigns.length - i}</div>
        <div class="sp-row-body">
          <div class="sp-row-t">${spEsc(spDate(c.created_at))}</div>
          <div class="sp-row-s">${spEsc(c.campaign_type || 'discovery')}</div>
        </div>
        <span class="badge-mono ${tone}">${spEsc(String(c.status).toUpperCase())}</span>
      </div>`;
    }).join('') : spEmpty('⌸', 'NO CAMPAIGNS YET', 'Run one to discover directories and audit every listing automatically.')}`;

  if (!inFlight) {
    document.getElementById('spRun').addEventListener('click', () => runCampaign(id));
  }

  const activeCount = campaigns.filter(c => c.status === 'running' || c.status === 'pending').length;
  if (campaignNotice && campaignNotice.businessId === id) {
    setFoot(campaignNotice.text);
    campaignNotice = null;
    return;
  }
  setFoot(`${campaigns.length} campaign${campaigns.length === 1 ? '' : 's'}${activeCount ? ` · ${activeCount} active` : ''}`);
}

// The site runs a campaign synchronously and can take longer than the
// client's 60s timeout — a network/timeout failure (or a 504 from a proxy in
// between) doesn't mean the campaign didn't start, so poll for its outcome
// instead of reporting failure. See SBWCitations.shouldPollAfterTrigger /
// pollUntilDone (src/lib/citations-ui.js).
async function runCampaign(businessId) {
  if (campaignInFlight.has(businessId) || !spBiz || String(spBiz.id) !== businessId) return;
  campaignInFlight.add(businessId);

  const btn = document.getElementById('spRun');
  if (btn) { btn.disabled = true; btn.textContent = 'RUNNING…'; }

  let needsReauth = false;
  // The working site can change while this runs: what it says is only for
  // the location it ran on, now or when that one's campaigns show next.
  const isShown = () => !!spBiz && String(spBiz.id) === businessId;
  let outcome = '';
  const say = (text) => {
    outcome = text;
    if (isShown()) setFoot(text);
  };

  // 1.10.3: the site answers a campaign its engine failed with a 201 and
  // `status: 'failed'`; the footer says which (SBWCitations.campaignOutcome).
  try {
    const campaign = await SBW.ct.triggerCampaign(businessId);
    say(SBWCitations.campaignOutcome(campaign && campaign.status));
  } catch (e) {
    if (SBWCitations.shouldPollAfterTrigger(e)) {
      say('Campaign started — refreshing…');
      const { done, value } = await SBWCitations.pollUntilDone({
        fetchOnce: () => SBW.ct.campaigns(businessId),
        isDone: (campaigns) => {
          const newest = SBWCitations.newestCampaign(campaigns);
          return !!newest && SBWCitations.isCampaignDone(newest.status);
        }
      });
      const newest = done ? SBWCitations.newestCampaign(value) : null;
      say(SBWCitations.campaignOutcome(newest && newest.status));
    } else if (e.code === 'unauthorized') {
      needsReauth = true;
    } else {
      say('Failed: ' + SBWCitations.ctErrorMessage(e.code, e.message));
    }
  } finally {
    // Always clear the flag, on every path (success, poll, failure, or
    // reauth) — otherwise a failed trigger would permanently lock out
    // retries for that business.
    campaignInFlight.delete(businessId);
  }

  if (needsReauth) {
    initSidePanel();
    return;
  }

  // It changed the citations. When their list is what shows, it loads again
  // and its count must not replace the outcome.
  dropCitations(businessId)?.then(() => {
    if (isShown() && spSection === 'citations') setFoot(outcome);
  });

  // Refresh stats/list only if the user hasn't switched businesses or
  // sections while the campaign (or the poll) was running. This re-render
  // is also what clears the disabled "RUNNING…" button state, and it keeps
  // the outcome just shown in the footer.
  campaignNotice = { businessId, text: outcome };
  if (isShown() && spSection === 'campaigns') loadSection('campaigns');
}

/* ---------- citations ---------- */

// Business ID -> its citations as this section last loaded them. The card on
// a directory page reads them here and asks for nothing itself.
const spCitations = new Map();
// Businesses whose citations changed since they were last asked for.
const spDropped = new Set();
let spCitesLoad = null; // the open CITATIONS section: 'loading', 'failed', else null

function setCitationsLoad(load) {
  spCitesLoad = load;
  spActions.citationsChanged?.();
}

/** Loads CITATIONS again if it is on screen and its list was dropped. */
function reloadDropped() {
  const onScreen = spBooted && spSection === 'citations' && spRoot.parentNode !== spHolder;
  if (onScreen && spBiz && spDropped.has(String(spBiz.id))) return loadSection('citations');
}

/**
 * A business's citations changed: the loaded list is no longer true. Asked
 * for again only where the person has it open; elsewhere when they next do.
 */
function dropCitations(businessId) {
  if (!spRoot) return; // nothing loaded yet
  spCitations.delete(businessId);
  spDropped.add(businessId);
  spActions.citationsChanged?.();
  return reloadDropped();
}

// The popup says so when it files one.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message || message.action !== 'citationsChanged') return;
  if (SBWSenderKind.isOwnPage(sender, chrome.runtime)) dropCitations(String(message.businessId));
});

async function sectionCitations(body, run) {
  const biz = spBiz;
  const id = String(biz.id);
  spDropped.delete(id);

  const all = await SBW.ct.citations(biz.id);
  if (!isCurrent(run)) return;
  // Dropped again while this was on its way: it may be from before that.
  if (!spDropped.has(id)) spCitations.set(id, all);
  setCitationsLoad(null);
  const counts = all.reduce((acc, c) => { acc[c.status] = (acc[c.status] || 0) + 1; return acc; }, {});

  renderFilters([
    { k: `ALL ${all.length}`, v: '' },
    { k: `ACTIVE ${counts.active || 0}`, v: 'active' },
    { k: `DRIFT ${counts.inconsistent || 0}`, v: 'inconsistent' },
    { k: `MISSING ${counts.missing || 0}`, v: 'missing' }
  ]);

  const rows = spFilter ? all.filter(c => c.status === spFilter) : all;

  if (!rows.length) {
    body.innerHTML = spEmpty('⌸', 'NO CITATIONS YET', "Visit a directory listing and report it — it'll show up here.");
    setFoot(`${all.length} citations · ${biz.name}`);
    return;
  }

  body.innerHTML = rows.map((c, i) => {
    const score = SBWCitations.napScore(c);
    const pct = score != null ? Math.round(score * 100) : null;
    return `<div class="sp-row" data-url="${spEsc(c.directory_url)}">
      <div class="sp-idx">${i + 1}</div>
      <div class="sp-row-body">
        <div class="sp-row-t">${spEsc(c.directory_name)}</div>
        <div class="sp-row-s">${spEsc(spDate(c.last_checked_at || c.created_at))} · ${spEsc(c.status)}</div>
      </div>
      ${pct != null ? spBar(pct) : '<div class="sp-bar"></div>'}
      <span class="badge-mono ${pct != null ? spBadgeCls(pct) : ''}">${pct != null ? pct + '%' : '—'}</span>
    </div>`;
  }).join('');

  body.querySelectorAll('.sp-row').forEach(row => {
    row.addEventListener('click', () => {
      if (row.dataset.url) chrome.tabs.create({ url: row.dataset.url });
    });
  });

  // 1.10.3: scores arrive as strings ("0.850"), so the old sum joined them
  // and read "NaN%" once two citations had one (SBWCitations.averageNapPct).
  const avg = SBWCitations.averageNapPct(all);
  setFoot(`${rows.length} shown · ${all.length} total${avg != null ? ` · ${avg}% avg` : ''}`);
}

/* ---------- link building: shared bits ---------- */

let lkSection = 'outlets';
let lkFilter = '';          // active filter chip value
let lkRunId = 0;            // as spRunId, for this view
let lkLoaded = false;       // a section was asked for since the last reset

function isCurrentLinks(run) { return run === lkRunId; }

function setLinksFoot(text) {
  document.getElementById('lkFootStat').textContent = text;
}

function renderLinkFilters(chips) {
  renderChips(document.getElementById('lkFilters'), chips, lkFilter, (value) => {
    lkFilter = value;
    loadLinks(lkSection);
  });
}

function paintLinksTabs() {
  SBWPanelView.paintTablist(document.getElementById('lkNav'), 'section', lkSection);
  document.getElementById('lkBody').setAttribute('aria-labelledby', `lkSec-${lkSection}`);
}

function pickLinksTab(name) {
  lkSection = name;
  lkFilter = '';
  paintLinksTabs();
  loadLinks(name);
}

/** The key was refused. The frame hears of it too, and LINKS goes. */
function linksNotConnected() {
  lkRunId++;
  renderLinkFilters([]);
  document.getElementById('lkBody').innerHTML = spEmpty('◎', 'NOT CONNECTED', NOT_CONNECTED.links, 'lkConnect', 'CONNECT');
  document.getElementById('lkConnect').addEventListener('click', () => chrome.runtime.openOptionsPage());
  setLinksFoot('');
}

async function loadLinks(name) {
  const body = document.getElementById('lkBody');
  const run = ++lkRunId;
  body.innerHTML = spSkeleton(6);
  const section = { outlets: sectionOutlets, pitches: sectionPitches, results: sectionResults }[name];
  try {
    await section(body, run);
  } catch (e) {
    if (!isCurrentLinks(run)) return;
    renderLinkFilters([]);
    body.innerHTML = spEmpty('⚠', 'SOMETHING BROKE', SBWLinkBuildingUI.lbErrorMessage(e.code, e.message), 'spRetryLb', 'TRY AGAIN');
    document.getElementById('spRetryLb').addEventListener('click', () => loadLinks(name));
  }
}

// prospect/pitch id -> in-flight review/dispatch action, same guard pattern
// as campaignInFlight above — a re-render (section switch and back) must not
// re-enable a button while its request is still outstanding.
const lbInFlight = new Set();

let spSenderAddress = null;      // from the last GET .../pitches response
let spPitchesById = {};          // id -> pitch, so Gmail compose/mark-sent
                                  // don't need another round trip

function setCardActionsDisabled(id, disabled) {
  const card = document.querySelector(`.lb-card[data-id="${id}"]`);
  if (!card) return;
  card.querySelectorAll('.lb-actions button').forEach(b => { b.disabled = disabled; });
}

const openSetSenderPage = () => openDashboard('/dashboard/link-building');

/* ---------- outlets ---------- */

const ACTION_LABELS = { approve: 'APPROVE', hold: 'HOLD', reject: 'REJECT' };

// `status` is the card's own, else the chip it was listed under.
function outletCard(o, status) {
  const pct = o.quality_score != null ? Math.round(Number(o.quality_score)) : null;
  const journalists = o.journalist_count || 0;
  const actions = SBWLinkBuildingUI.outletActions(o.status || status);
  return `<div class="lb-card" data-id="${spEsc(o.id)}">
    <div class="lb-card-top">
      <div class="sp-row-body">
        <div class="sp-row-t"><a href="https://${spEsc(o.domain)}" target="_blank" rel="noopener">${spEsc(o.domain)}</a></div>
        <div class="sp-row-s">${journalists} journalist${journalists === 1 ? '' : 's'}${o.is_competitor ? ' · competitor' : ''}</div>
      </div>
      ${pct != null ? spBar(pct) : '<div class="sp-bar"></div>'}
      <span class="badge-mono${pct != null ? ' ' + spBadgeCls(pct) : ''}">${pct != null ? pct : '—'}</span>
    </div>
    ${actions.length ? `<div class="lb-actions">
      ${actions.map(a => `<button data-act="${a}">${ACTION_LABELS[a]}</button>`).join('\n      ')}
    </div>` : ''}
  </div>`;
}

const OUTLET_STATUS_CHIPS = [
  { k: 'QUALIFIED', v: 'qualified' },
  { k: 'HELD', v: 'held' },
  { k: 'APPROVED', v: 'approved' },
  { k: 'CANDIDATE', v: 'candidate' }
];

async function sectionOutlets(body, run) {
  if (!lkFilter) lkFilter = 'qualified';
  renderLinkFilters(OUTLET_STATUS_CHIPS);

  const res = await SBW.lb.prospects(lkFilter);
  if (!isCurrentLinks(run)) return;

  const addBar = `<div class="lb-add-outlet">
    <button class="lb-add-btn" id="spAddOutlet">+ ADD CURRENT TAB AS OUTLET</button>
    <label class="lb-skip-scoring"><input type="checkbox" id="spSkipScoring"> Skip scoring — send straight to review</label>
  </div>`;

  if (!res.ok) {
    if (res.code === 'unauthorized') { linksNotConnected(); return; }
    body.innerHTML = addBar + spEmpty('⚠', 'SOMETHING BROKE', SBWLinkBuildingUI.lbErrorMessage(res.code, (res.data && res.data.error)), 'spRetryLb', 'TRY AGAIN');
    document.getElementById('spAddOutlet')?.addEventListener('click', addCurrentTabAsOutlet);
    document.getElementById('spRetryLb')?.addEventListener('click', () => loadLinks('outlets'));
    setLinksFoot('');
    return;
  }

  const prospects = (res.data && res.data.prospects) || [];

  if (!prospects.length) {
    body.innerHTML = addBar + spEmpty('⌸', 'NO OUTLETS', `Nothing ${lkFilter} right now.`);
    document.getElementById('spAddOutlet')?.addEventListener('click', addCurrentTabAsOutlet);
    setLinksFoot('0 outlets');
    return;
  }

  body.innerHTML = addBar + prospects.map(o => outletCard(o, lkFilter)).join('');

  document.getElementById('spAddOutlet')?.addEventListener('click', addCurrentTabAsOutlet);
  body.querySelectorAll('.lb-card').forEach(card => {
    const id = card.dataset.id;
    card.querySelector('[data-act="approve"]')?.addEventListener('click', () => reviewOutlet(id, 'approve'));
    card.querySelector('[data-act="hold"]')?.addEventListener('click', () => reviewOutlet(id, 'hold'));
    card.querySelector('[data-act="reject"]')?.addEventListener('click', () => reviewOutlet(id, 'reject'));
  });

  setLinksFoot(`${prospects.length} outlet${prospects.length === 1 ? '' : 's'}`);
}

async function reviewOutlet(id, action) {
  if (lbInFlight.has(id)) return;

  let reason;
  if (action === 'reject') {
    // Server max (sql/033 prospects/review schema): reason.max(500).
    const input = window.prompt('Reason for rejecting this outlet (3-500 characters):');
    if (input === null) return; // canceled
    reason = input.trim();
    if (reason.length < 3) { setLinksFoot('Reason must be at least 3 characters'); return; }
    if (reason.length > 500) { setLinksFoot('Reason must be 500 characters or fewer'); return; }
  }

  lbInFlight.add(id);
  setCardActionsDisabled(id, true);
  try {
    const res = await SBW.lb.reviewProspects([id], action, reason);
    if (res.code === 'unauthorized') { linksNotConnected(); return; }
    if (res.ok) {
      // The route's WHERE clause only matches rows still in
      // qualified/held — updated:0 means someone else (or another tab)
      // already reviewed it since this list loaded, not success.
      const updated = res.data && res.data.updated;
      setLinksFoot(updated === 0
        ? 'Nothing changed (already reviewed?)'
        : (action === 'approve' ? 'Outlet approved' : action === 'hold' ? 'Outlet held' : 'Outlet rejected'));
      if (lkSection === 'outlets') loadLinks('outlets');
      return;
    }
    setLinksFoot(SBWLinkBuildingUI.lbErrorMessage(res.code, (res.data && res.data.error) || 'Failed to record review'));
  } finally {
    lbInFlight.delete(id);
    setCardActionsDisabled(id, false);
  }
}

async function addCurrentTabAsOutlet() {
  const btn = document.getElementById('spAddOutlet');
  const skip = document.getElementById('spSkipScoring');
  if (!btn || btn.disabled) return;

  btn.disabled = true;
  const prevText = btn.textContent;
  btn.textContent = 'ADDING…';

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.url) { setLinksFoot('No active tab URL'); return; }

    const skipScoring = !!(skip && skip.checked);
    const res = await SBW.lb.addOutlet({
      url: tab.url,
      name: tab.title,
      status: skipScoring ? 'qualified' : 'candidate'
    });

    if (res.code === 'unauthorized') { linksNotConnected(); return; }

    const msg = SBWLinkBuildingUI.outletAddMessage(res);
    if (msg) setLinksFoot(msg);

    if (res.ok && lkSection === 'outlets') loadLinks('outlets');
  } finally {
    if (btn.isConnected) { btn.disabled = false; btn.textContent = prevText; }
  }
}

/* ---------- pitches ---------- */

function contactBadge(status) {
  if (status === 'valid') return 'b-ok';
  if (status === 'invalid') return 'b-err';
  return 'b-warn';
}

function pitchCardTop(p) {
  const m = SBWLinkBuildingUI.pitchCardModel(p);
  return `<div class="lb-card-top">
    <div class="sp-row-body">
      <div class="sp-row-t">${spEsc(m.name)} <span class="badge-mono ${contactBadge(m.verified)}">${spEsc(m.verified)}</span></div>
      <div class="sp-row-s">${spEsc(m.email || 'no email on file')} · ${spEsc(m.domain)}</div>
    </div>
  </div>`;
}

function pitchDraftCard(p) {
  const bodyText = p.body_markdown || '';
  const preview = bodyText.length > 180 ? bodyText.slice(0, 180) + '…' : bodyText;
  return `<div class="lb-card" data-id="${spEsc(p.id)}">
    ${pitchCardTop(p)}
    <div class="lb-pitch-subject">${spEsc(p.subject_line)}</div>
    <div class="lb-pitch-body" data-collapsed="true">${spEsc(preview)}</div>
    ${bodyText.length > 180 ? '<button class="lb-expand" data-act="expand">Expand</button>' : ''}
    <div class="lb-actions">
      <button data-act="approve">APPROVE</button>
      <button data-act="reject">REJECT</button>
    </div>
  </div>`;
}

function pitchApprovedCard(p) {
  const gmailAction = spSenderAddress
    ? `<button data-act="gmail">Open Gmail compose</button>`
    : `<a href="#" class="lb-set-sender" data-act="set-sender">Set your sender address on the dashboard</a>`;
  return `<div class="lb-card" data-id="${spEsc(p.id)}">
    ${pitchCardTop(p)}
    <div class="lb-pitch-subject">${spEsc(p.subject_line)}</div>
    <div class="lb-actions">
      ${gmailAction}
      <button data-act="sent">Mark sent</button>
    </div>
  </div>`;
}

function pitchSentRow(p) {
  return `<div class="lb-card" data-id="${spEsc(p.id)}">
    ${pitchCardTop(p)}
    <div class="lb-pitch-subject">${spEsc(p.subject_line)}</div>
  </div>`;
}

const PITCH_STATUS_CHIPS = [
  { k: 'DRAFT', v: 'draft' },
  { k: 'APPROVED', v: 'approved' },
  { k: 'SENT', v: 'sent' }
];

async function sectionPitches(body, run) {
  if (!lkFilter) lkFilter = 'draft';
  renderLinkFilters(PITCH_STATUS_CHIPS);

  const res = await SBW.lb.pitches(lkFilter);
  if (!isCurrentLinks(run)) return;

  if (!res.ok) {
    if (res.code === 'unauthorized') { linksNotConnected(); return; }
    body.innerHTML = spEmpty('⚠', 'SOMETHING BROKE', SBWLinkBuildingUI.lbErrorMessage(res.code, (res.data && res.data.error)), 'spRetryLb', 'TRY AGAIN');
    document.getElementById('spRetryLb')?.addEventListener('click', () => loadLinks('pitches'));
    setLinksFoot('');
    return;
  }

  const pitches = (res.data && res.data.pitches) || [];
  spSenderAddress = (res.data && res.data.senderAddress) || null;
  spPitchesById = {};
  pitches.forEach(p => { spPitchesById[p.id] = p; });

  if (!pitches.length) {
    body.innerHTML = spEmpty('⌸', 'NO PITCHES', `Nothing ${lkFilter} right now.`);
    setLinksFoot('0 pitches');
    return;
  }

  const renderCard = lkFilter === 'approved' ? pitchApprovedCard : lkFilter === 'sent' ? pitchSentRow : pitchDraftCard;
  body.innerHTML = pitches.map(renderCard).join('');

  wirePitchActions(body);
  setLinksFoot(`${pitches.length} pitch${pitches.length === 1 ? '' : 'es'}`);
}

function wirePitchActions(body) {
  body.querySelectorAll('[data-act="expand"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.lb-card');
      const id = card.dataset.id;
      const bodyEl = card.querySelector('.lb-pitch-body');
      const full = (spPitchesById[id] && spPitchesById[id].body_markdown) || '';
      const collapsed = bodyEl.dataset.collapsed !== 'false';
      if (collapsed) {
        bodyEl.textContent = full;
        bodyEl.dataset.collapsed = 'false';
        btn.textContent = 'Collapse';
      } else {
        bodyEl.textContent = full.length > 180 ? full.slice(0, 180) + '…' : full;
        bodyEl.dataset.collapsed = 'true';
        btn.textContent = 'Expand';
      }
    });
  });

  body.querySelectorAll('[data-act="approve"]').forEach(btn => {
    btn.addEventListener('click', () => reviewPitch(btn.closest('.lb-card').dataset.id, 'approve'));
  });
  body.querySelectorAll('[data-act="reject"]').forEach(btn => {
    btn.addEventListener('click', () => reviewPitch(btn.closest('.lb-card').dataset.id, 'reject'));
  });
  body.querySelectorAll('[data-act="gmail"]').forEach(btn => {
    btn.addEventListener('click', () => openGmailCompose(btn.closest('.lb-card').dataset.id));
  });
  body.querySelectorAll('[data-act="sent"]').forEach(btn => {
    btn.addEventListener('click', () => markPitchSent(btn.closest('.lb-card').dataset.id));
  });
  body.querySelectorAll('[data-act="set-sender"]').forEach(a => {
    a.addEventListener('click', (e) => { e.preventDefault(); openSetSenderPage(); });
  });
}

async function reviewPitch(id, action) {
  if (lbInFlight.has(id)) return;

  let reason;
  if (action === 'reject') {
    // Server max (pitches/review schema): reason.max(1000) — pitches allow a
    // longer reason than outlets (500) since it doubles as angle/template
    // tuning data (§10).
    const input = window.prompt('Reason for rejecting this pitch (3-1000 characters):');
    if (input === null) return; // canceled
    reason = input.trim();
    if (reason.length < 3) { setLinksFoot('Reason must be at least 3 characters'); return; }
    if (reason.length > 1000) { setLinksFoot('Reason must be 1000 characters or fewer'); return; }
  }

  lbInFlight.add(id);
  setCardActionsDisabled(id, true);
  try {
    const res = await SBW.lb.reviewPitch(id, action, reason ? { reason } : {});
    if (res.code === 'unauthorized') { linksNotConnected(); return; }
    if (res.ok) {
      setLinksFoot(action === 'approve' ? 'Pitch approved' : 'Pitch rejected');
      if (lkSection === 'pitches') loadLinks('pitches');
      return;
    }
    setLinksFoot(SBWLinkBuildingUI.pitchReviewErrorMessage(res) || 'Failed to record review');
  } finally {
    lbInFlight.delete(id);
    setCardActionsDisabled(id, false);
  }
}

function openGmailCompose(id) {
  const p = spPitchesById[id];
  const m = p && SBWLinkBuildingUI.pitchCardModel(p);
  if (!p || !spSenderAddress || !m.email) { setLinksFoot('Missing sender address or contact email'); return; }

  const url = SBWLinkBuildingUI.gmailComposeUrl({
    senderAddress: spSenderAddress,
    email: m.email,
    subject: m.subject,
    body: m.body
  });
  chrome.tabs.create({ url });
}

async function markPitchSent(id) {
  if (lbInFlight.has(id)) return;

  lbInFlight.add(id);
  setCardActionsDisabled(id, true);
  try {
    const res = await SBW.lb.markSent(id);
    if (res.code === 'unauthorized') { linksNotConnected(); return; }
    if (res.ok) {
      setLinksFoot('Marked sent');
      if (lkSection === 'pitches') loadLinks('pitches');
      return;
    }
    setLinksFoot(SBWLinkBuildingUI.pitchReviewErrorMessage(res) || 'Failed to mark sent');
  } finally {
    lbInFlight.delete(id);
    setCardActionsDisabled(id, false);
  }
}

/* ---------- results ---------- */

async function sectionResults(body, run) {
  renderLinkFilters([]);

  const res = await SBW.lb.results();
  if (!isCurrentLinks(run)) return;

  if (!res.ok) {
    if (res.code === 'unauthorized') { linksNotConnected(); return; }
    body.innerHTML = spEmpty('⚠', 'SOMETHING BROKE', SBWLinkBuildingUI.lbErrorMessage(res.code, (res.data && res.data.error)), 'spRetryLb', 'TRY AGAIN');
    document.getElementById('spRetryLb')?.addEventListener('click', () => loadLinks('results'));
    setLinksFoot('');
    return;
  }

  const data = res.data || {};
  const rows = SBWLinkBuildingUI.funnelRows(data);
  const spend = (data.spend && data.spend.totalUsd) || 0;
  const placements = (data.placements || []).slice(0, 5);
  const sends = (data.sends || []).slice(0, 5);

  body.innerHTML = `
    <div class="lb-results-spend">Spend to date: $${spEsc(spend.toFixed(2))}</div>
    <table class="lb-funnel">
      ${rows.map(r => `<tr><td>${spEsc(r.label)}</td><td>${spEsc(r.value)}</td></tr>`).join('')}
    </table>
    <div class="lb-results-sub">LAST PLACEMENTS</div>
    ${placements.length
      ? placements.map(p => `<div class="sp-row-s lb-list-row">${spEsc(p.outlet_domain || '—')} · ${spEsc(p.anchor_text || 'no anchor')} · ${spEsc(spDate(p.published_at || p.detected_at))}</div>`).join('')
      : '<div class="sp-row-s lb-list-row">None yet</div>'}
    <div class="lb-results-sub">LAST SENDS</div>
    ${sends.length
      ? sends.map(s => `<div class="sp-row-s lb-list-row">${spEsc(s.domain || '—')} · ${spEsc(s.full_name || '')} · ${spEsc(spDate(s.sent_at))}</div>`).join('')
      : '<div class="sp-row-s lb-list-row">None yet</div>'}
  `;

  const prospectsTotal = rows.find(r => r.label === 'Prospects')?.value ?? 0;
  setLinksFoot(`${prospectsTotal} prospect${prospectsTotal === 1 ? '' : 's'} tracked`);
}

/* ---------- footer ---------- */

function setFoot(text) {
  document.getElementById('spFootStat').textContent = text;
}

async function exportCsv() {
  const biz = spBiz; // the file is named for the one it was asked for
  if (!biz) return;
  try {
    const citations = await SBW.ct.citations(biz.id);
    // toCsv keeps a cell that starts with = + - @ from running as a formula:
    // found_name and found_phone come from directory pages.
    const csv = SBWCsv.toCsv(citations.map(c => ({
      ...c,
      nap: SBWCitations.napScore(c) != null ? Math.round(SBWCitations.napScore(c) * 100) + '%' : '',
      checked: c.last_checked_at || c.created_at
    })), [
      { key: 'directory_name', label: 'Directory' }, { key: 'directory_url', label: 'URL' },
      { key: 'status', label: 'Status' }, { key: 'nap', label: 'NAP score' },
      { key: 'found_name', label: 'Found name' }, { key: 'found_phone', label: 'Found phone' },
      { key: 'checked', label: 'Last checked' }
    ]);

    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `citations-${biz.name.replace(/\W+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFoot(`Exported ${citations.length} citations`);
  } catch (e) {
    setFoot('Export failed: ' + SBWCitations.ctErrorMessage(e.code, e.message));
  }
}

/* ---------- what the frame calls ---------- */

const LOCAL_HTML = `
  <div id="spDirectory"></div>
  <div class="sp-nav" id="spNav" role="tablist" aria-label="Sections">${spTabs(NAV, 'spSec', 'spBody')}</div>
  <div id="spFilters"></div>
  <div class="sp-scroll" id="spBody" role="tabpanel" tabindex="-1"><div class="loading">Loading…</div></div>
  <footer class="sp-foot">
    <span class="sp-foot-stat" id="spFootStat"></span>
    <button class="sp-foot-link" id="spExport">Export CSV</button>
  </footer>`;

const LINKS_HTML = `
  <div class="sp-nav" id="lkNav" role="tablist" aria-label="Link building">${spTabs(LINKS_NAV, 'lkSec', 'lkBody')}</div>
  <div id="lkFilters"></div>
  <div class="sp-scroll" id="lkBody" role="tabpanel" tabindex="-1"></div>
  <footer class="sp-foot">
    <span class="sp-foot-stat" id="lkFootStat"></span>
  </footer>`;

// Each view is built once. While something else shows, it waits in a hidden
// holder rather than leaving the document: a campaign can run for minutes,
// and what follows it finds its elements by ID.
let spRoot = null;
let spLocalKey = null; // use()'s last answer, as text
let lkRoot = null;
let spHolder = null;

function buildView(html) {
  if (!spHolder) {
    spHolder = document.createElement('div');
    spHolder.hidden = true;
    document.body.append(spHolder);
  }
  const root = document.createElement('div');
  root.className = 'sp-local';
  root.innerHTML = html;
  spHolder.append(root);
  return root;
}

function buildLocal() {
  spRoot = buildView(LOCAL_HTML);
  SBWPanelView.bindTablist(document.getElementById('spNav'), 'section', pickSectionTab);
  paintSectionTabs();
  setExportVisible(false);
  document.getElementById('spExport').addEventListener('click', exportCsv);
}

globalThis.SBWLocalLegacy = {
  /** Shows the view in `body`; nothing happens when it is there already. */
  mount(body) {
    if (!spRoot) buildLocal();
    if (spRoot.parentNode === body) return;
    body.replaceChildren(spRoot);
    if (!spStarted || spNotConnected) initSidePanel();
  },
  /** Puts it away, still running, before `body` shows something else. */
  unmount() {
    if (spRoot) spHolder.append(spRoot);
  },
  /**
   * Which location the citations sections act on, from tab-local.js:
   * `local` is { state, site, businesses, withoutSite, business, error }
   * (state from SBWPanelView.localState). The same answer again changes nothing, so a
   * repaint of the header leaves a running campaign's view alone.
   * `actions`: choose(business), retry(), citationsChanged().
   */
  use(local, actions) {
    const key = JSON.stringify(local);
    if (key === spLocalKey) { reloadDropped(); return; }
    spLocalKey = key;
    spLocal = local;
    spActions = actions;
    spBiz = local.state === 'ready' ? local.business : null;
    const out = local.state === 'signed-out';
    if (spNotConnected) {
      if (!out && local.state !== 'loading') initSidePanel();
      return;
    }
    if (!spBooted) return; // the start that is under way shows it
    if (out) { initSidePanel(); return; }
    // Several locations and none chosen: the chooser comes first.
    if (local.state === 'choose' && spSection === 'businesses') { pickSectionTab('citations'); return; }
    const body = document.getElementById('spBody');
    // The list of businesses is the same one; only the marked row changes.
    if (spSection === 'businesses' && LISTED.includes(local.state) && body.querySelector('.sp-row[data-id]')) {
      setExportVisible(!!spBiz);
      markSelected(body);
      return;
    }
    const hadFocus = body.contains(document.activeElement);
    spFilter = '';
    loadSection(spSection);
    if (hadFocus) body.focus({ preventScroll: true });
  },
  /**
   * The citations loaded for a business (`list`, undefined when they are
   * not), and `load`: 'loading' or 'failed' for the open CITATIONS section,
   * null when another one is open.
   */
  citations: (businessId) => ({
    list: spCitations.get(String(businessId)),
    load: spBooted || spNotConnected ? spCitesLoad : 'loading'
  }),
  /** The account's citation businesses, one request shared with the view. */
  businesses: askBusinesses,
  /** The API key changed: forget the last account's answers. */
  reset() {
    spBizAsk = null;
    spBusinesses = [];
    spBiz = null;
    spLocal = { state: 'loading' };
    spLocalKey = null;
    spCitations.clear();
    spDropped.clear();
    spCitesLoad = null;
    spBooted = false;
    spStarted = false;
    spRunId++; // its sections still loading stop here
    if (!spRoot) return;
    document.getElementById('spBody').innerHTML = '<div class="loading">Loading…</div>';
    if (spRoot.parentNode !== spHolder) initSidePanel();
  }
};

globalThis.SBWLinks = {
  /**
   * Shows link building in `body`. `fresh`: the person just opened it, so
   * its section loads again; otherwise it is as they left it.
   */
  mount(body, fresh) {
    if (!lkRoot) {
      lkRoot = buildView(LINKS_HTML);
      SBWPanelView.bindTablist(document.getElementById('lkNav'), 'section', pickLinksTab);
    }
    if (lkRoot.parentNode !== body) body.replaceChildren(lkRoot);
    if (lkLoaded && !fresh) return;
    lkLoaded = true;
    paintLinksTabs();
    loadLinks(lkSection);
  },
  /** Puts it away, with any action still running, before `body` changes. */
  unmount() {
    if (lkRoot) spHolder.append(lkRoot);
  },
  /** The API key changed: nothing of the last account stays. */
  reset() {
    lkRunId++; // a section still loading stops here
    lkLoaded = false;
    lkSection = 'outlets';
    lkFilter = '';
    spSenderAddress = null;
    spPitchesById = {};
    if (!lkRoot) return;
    document.getElementById('lkBody').innerHTML = '';
    setLinksFoot('');
  }
};
