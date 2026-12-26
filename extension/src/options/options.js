// SEO Bandwagon — Options page
//
// Wiring for src/options/options.html. Pure logic (API URL validation/
// normalization, verify-result → message/class) lives in
// src/lib/options-logic.js (SBWOptions) so it's unit-testable without
// chrome/DOM. The "signed in" cache (sbwUser / sbwKeyStatus, 10-minute TTL)
// is the same shape and freshness check the popup's Citations tab uses
// (SBWCitations.isUserCacheFresh, src/lib/citations-ui.js) — kept in sync
// here so both surfaces agree on whether a re-verify round trip is needed.

function setStatus(el, message, cls) {
  if (!el) return;
  el.textContent = message || '';
  el.className = 'status' + (cls ? ' ' + cls : '');
}

/* ---------- key: load / verify / disconnect ---------- */

async function renderVerifyResult(res) {
  if (res.ok) {
    await chrome.storage.local.set({ sbwUser: { data: res.data, at: Date.now() } });
  }
  setStatus(
    document.getElementById('keyStatus'),
    SBWOptions.verifyStatusMessage(res),
    SBWOptions.verifyStatusClass(res)
  );
}

// True if `newKey` (already trimmed by the caller) differs from what's
// currently in storage.sync — the shared "did the key rotate?" check for
// both Save and Verify (SBWOptions.keyChanged, tested in isolation). A
// changed key means any cached sbwUser/sbwKeyStatus belongs to the OLD key
// and must be dropped before anything re-verifies, or a stale "Connected
// as …" from key A would keep showing for up to sbwUser's 10-minute TTL
// after switching to key B. Since 1.10.3 that is every per-account cache
// (SBW.clearAccountCaches, src/lib/api.js), not just those two.
async function keyChangedFromStorage(newKey) {
  const stored = await chrome.storage.sync.get({ apiKey: '' });
  return SBWOptions.keyChanged(stored.apiKey, newKey);
}

// On load: show the cached result if it's still fresh, otherwise re-verify —
// same rule as checkSignedIn() in src/popup/citations-tab.js. Takes the
// already-loaded apiKey (from the single storage.sync read in
// DOMContentLoaded below) instead of re-reading storage via
// SBW.getApiSettings().
async function showStoredKeyStatus(apiKey) {
  const statusEl = document.getElementById('keyStatus');
  if (!apiKey) return;

  const stored = await chrome.storage.local.get(['sbwUser', 'sbwKeyStatus']);
  if (stored.sbwKeyStatus === 'invalid') {
    setStatus(statusEl, SBWOptions.verifyStatusMessage({ ok: false, code: 'unauthorized' }), 'error');
    return;
  }
  if (SBWCitations.isUserCacheFresh(stored.sbwUser)) {
    setStatus(statusEl, SBWOptions.verifyStatusMessage({ ok: true, data: stored.sbwUser.data }), 'success');
    return;
  }

  setStatus(statusEl, 'Verifying…', 'pending');
  const res = await SBW.verifyKey();
  await renderVerifyResult(res);
}

// Always verifies the FIELD's current value — saving it to storage.sync
// first (clearing any cache left over from a different key) so Verify and
// Save can never disagree about which key is actually in effect.
async function verifyKeyFromField() {
  const statusEl = document.getElementById('keyStatus');
  const key = document.getElementById('apiKey').value.trim();
  if (!key) {
    setStatus(statusEl, 'Enter a key first', 'error');
    return;
  }

  if (await keyChangedFromStorage(key)) {
    await SBW.clearAccountCaches();
  }
  await new Promise(resolve => chrome.storage.sync.set({ apiKey: key }, resolve));

  setStatus(statusEl, 'Verifying…', 'pending');
  const res = await SBW.verifyKey();
  await renderVerifyResult(res);
}

async function disconnect() {
  document.getElementById('apiKey').value = '';
  await new Promise(resolve => chrome.storage.sync.set({ apiKey: '' }, resolve));
  await SBW.clearAccountCaches();
  setStatus(document.getElementById('keyStatus'), 'Disconnected', 'pending');
}

/* ---------- dashboard links ---------- */

async function openDashboardPath(path) {
  const settings = await SBW.getApiSettings();
  const origin = SBWOptions.dashboardOrigin(settings.apiUrl);
  chrome.tabs.create({ url: SBWSiteLinks.siteUrl(origin, path, 'options') });
}

function wireLink(id, handler) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('click', (e) => {
    e.preventDefault();
    handler();
  });
}

/* ---------- advanced: API endpoint ---------- */

async function saveAdvancedApiUrl() {
  const statusEl = document.getElementById('advancedStatus');
  const field = document.getElementById('apiUrl');
  const raw = field.value.trim();

  if (!SBWOptions.isValidApiUrl(raw)) {
    setStatus(statusEl, 'Only seobandwagon.com, its subdomains, or localhost are allowed', 'error');
    return;
  }

  if (SBWOptions.isLocalhostUrl(raw)) {
    const granted = await chrome.permissions.request({
      origins: ['http://localhost/*', 'http://127.0.0.1/*']
    });
    if (!granted) {
      setStatus(statusEl, 'Permission denied — endpoint not saved', 'error');
      return;
    }
  }

  const normalized = SBWOptions.normalizeApiUrl(raw);
  await new Promise(resolve => chrome.storage.sync.set({ apiUrl: normalized }, resolve));
  field.value = normalized;
  setStatus(statusEl, 'Endpoint saved: ' + normalized, 'success');
}

/* ---------- data collection toggle ---------- */
// Mirrors initDataToggle() in src/popup/popup.js — same storage.local key,
// same "off means local only" semantics.

async function initDataToggle() {
  const toggle = document.getElementById('dataToggle');
  if (!toggle) return;
  const result = await chrome.storage.local.get('dataCollection');
  toggle.checked = result.dataCollection !== false;
  toggle.addEventListener('change', () => {
    chrome.storage.local.set({ dataCollection: toggle.checked });
  });
}

/* ---------- load / save ---------- */

document.addEventListener('DOMContentLoaded', async () => {
  // Single storage.sync read — also backs showStoredKeyStatus below, instead
  // of it separately calling SBW.getApiSettings() (which would just re-read
  // the same apiKey out of the same storage area a second time).
  const items = await new Promise(resolve => chrome.storage.sync.get({
    apiKey: '',
    apiUrl: 'https://seobandwagon.com/api'
  }, resolve));

  document.getElementById('apiKey').value = items.apiKey;
  document.getElementById('apiUrl').value = items.apiUrl;

  showStoredKeyStatus(items.apiKey);
  initDataToggle();

  wireLink('linkHistory', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/history/history.html') });
  });
  wireLink('linkCaptures', () => openDashboardPath('/captures'));
  // Appearance (Night / Day / Auto) + links to the matching Chrome themes.
  // The links stay hidden until THEME_IDS in src/lib/theme-mode.js holds the
  // real Web Store item ids (placeholders make listingUrl() return null).
  if (globalThis.SBWTheme) {
    SBWTheme.bindControl(document.getElementById('optAppearance'));
    const night = SBWTheme.listingUrl('dark'), day = SBWTheme.listingUrl('light');
    if (night && day) {
      document.getElementById('linkThemeNight').href = night;
      document.getElementById('linkThemeDay').href = day;
      document.getElementById('themeLinks').hidden = false;
    }
  }
  wireLink('linkCitations', () => openDashboardPath('/dashboard/citations'));
  wireLink('linkLinkBuilding', () => openDashboardPath('/dashboard/link-building'));
  initNewTab();
  initGoogleResults();
  initAioStudyConsent();
  initBingAi();
  initReport();
});

/* Report a problem (1.15.3): the lines the bug form on GitHub is filled in
   with, shown first. About in the popup lands on #report-a-problem. The
   click is the only thing that sends them (src/lib/problem-report.js). */
function initReport() {
  const P = globalThis.SBWProblemReport;
  if (!P) return;
  const ready = P.mount(document, {
    version: chrome.runtime.getManifest().version,
    browser: P.browserLine(SBWBrowser.name, navigator.userAgent),
    open: (url) => chrome.tabs.create({ url })
  });
  // An error recorded while the page is open shows without a reload.
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local' || !changes[P.KEY]) return;
    const section = await ready;
    if (section) section.refresh();
  });
}

/* Google results (1.11.0): the results-page settings, the figures' consent
   and your own sites. A link from a results page lands on #google-results. */
async function initGoogleResults() {
  const section = document.getElementById('google-results');
  if (!section || !globalThis.SBWSerpSettingsUI) return;
  SBWSerpSettingsUI.render(document.getElementById('serpSettings'), { idPrefix: 'opt' });
  if (location.hash === '#google-results') section.scrollIntoView();
  // 1.13.0: keyword data's own yes, and where its disclosure on Google sends
  // a browser that must ask for itself (Firefox).
  initKeywordConsent();
  if (location.hash === '#keyword-data') document.getElementById('keyword-data').scrollIntoView();
  // 1.15.0: the yes to saving a rank reading, and where the disclosure in the
  // panel on Google sends a browser that must ask for itself (Firefox).
  initReadingConsent();
  if (location.hash === '#rank-reading') document.getElementById('rank-reading').scrollIntoView();

  const status = document.getElementById('serpConsentStatus');
  const accept = document.getElementById('serpConsentAccept');
  const withdraw = document.getElementById('serpConsentWithdraw');
  async function paintConsent() {
    const record = await SBWConsent.acceptance('serpFigures');
    const hasKey = await SBW.hasApiKey();
    accept.hidden = !!record;
    withdraw.hidden = !record;
    if (record) {
      const when = record.acceptedAt ? new Date(record.acceptedAt).toLocaleDateString() : '';
      status.textContent = `On since ${when}: result addresses are sent for figures.` +
        (hasKey ? '' : ' Connect your account above to see them.');
    } else {
      status.textContent = 'Not turned on: nothing is sent.';
    }
  }
  // The specific action that accepts sending result addresses; it also turns
  // the figures on, since that is what the person asked for.
  accept.addEventListener('click', async () => {
    const ok = await SBWConsent.accept('serpFigures');
    if (ok) await SBWSerpSettings.save({ overlay: true, figuresOn: true });
    paintConsent();
  });
  withdraw.addEventListener('click', async () => {
    await SBWConsent.withdraw('serpFigures');
    paintConsent();
  });
  paintConsent();

  // 1.16.0: the account's own sites come from its /v1/me answer (sbwUser),
  // the domains its rank tracker tracks; the list below is only for others.
  const accountLine = document.getElementById('accountSites');
  async function paintAccountSites() {
    const [{ sbwUser }, hasKey] = await Promise.all([chrome.storage.local.get('sbwUser'), SBW.hasApiKey()]);
    const list = SBWSerpSettings.accountSitesOf(sbwUser && sbwUser.data);
    accountLine.textContent = SBWOptions.accountSitesLine(list, hasKey);
  }
  paintAccountSites();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.sbwUser) paintAccountSites();
  });

  const sites = document.getElementById('ownSites');
  const sitesStatus = document.getElementById('ownSitesStatus');
  sites.value = (await SBWSerpSettings.load()).ownSites.join('\n');
  document.getElementById('saveOwnSites').addEventListener('click', async () => {
    const list = SBWSerpSettings.parseSiteList(sites.value);
    const saved = await SBWSerpSettings.save({ ownSites: list });
    sites.value = saved.ownSites.join('\n');
    setStatus(sitesStatus, saved.ownSites.length
      ? `Saved ${saved.ownSites.length} site${saved.ownSites.length === 1 ? '' : 's'}.`
      : 'No sites saved.', 'success');
  });
}

/* Keyword data (1.13.0): the search leaves the browser only after this yes
   (or the same yes in its disclosure on Google). */
function initKeywordConsent() {
  const status = document.getElementById('kwConsentStatus');
  const accept = document.getElementById('kwConsentAccept');
  const withdraw = document.getElementById('kwConsentWithdraw');
  if (!status || !accept || !withdraw) return;
  async function paint() {
    const record = await SBWConsent.acceptance('keywordData');
    const hasKey = await SBW.hasApiKey();
    accept.hidden = !!record;
    withdraw.hidden = !record;
    if (record) {
      const when = record.acceptedAt ? new Date(record.acceptedAt).toLocaleDateString() : '';
      status.textContent = `On since ${when}: your searches are sent for keyword data when you ask for it.` +
        (hasKey ? '' : ' Connect your account above to see it.');
    } else {
      status.textContent = 'Not turned on: no search is sent.';
    }
  }
  // Saying yes also turns keyword data on, since that is what was asked.
  accept.addEventListener('click', async () => {
    const ok = await SBWConsent.accept('keywordData');
    if (ok) await SBWSerpSettings.save({ overlay: true, keywordsOn: true });
    paint();
  });
  withdraw.addEventListener('click', async () => {
    await SBWConsent.withdraw('keywordData');
    paint();
  });
  paint();
}

/* Saving results pages (1.15.0, the whole page since 1.16.0): a page leaves the
   browser only after this yes (or the same yes in its disclosure on Google),
   and only on a click of Save. Its
   own flow: no switch beside it, so nothing else turns it on or off. */
function initReadingConsent() {
  const status = document.getElementById('rrConsentStatus');
  const accept = document.getElementById('rrConsentAccept');
  const withdraw = document.getElementById('rrConsentWithdraw');
  if (!status || !accept || !withdraw) return;
  async function paint() {
    const record = await SBWConsent.acceptance('rankReading');
    const hasKey = await SBW.hasApiKey();
    accept.hidden = !!record;
    withdraw.hidden = !record;
    if (record) {
      const when = record.acceptedAt ? new Date(record.acceptedAt).toLocaleDateString() : '';
      status.textContent = `On since ${when}: a page is sent only when you click Save.` +
        (hasKey ? '' : ' Connect your account above to save one.');
    } else {
      status.textContent = 'Not turned on: no page is sent.';
    }
  }
  accept.addEventListener('click', async () => {
    await SBWConsent.accept('rankReading');
    paint();
  });
  withdraw.addEventListener('click', async () => {
    await SBWConsent.withdraw('rankReading');
    paint();
  });
  paint();
}

/* AI Overview study (1.13.3): invited testers send a study search only after
   this yes, and only by clicking Send to study on that search. Its own flow,
   so nothing else (figures, keyword data, the Google results settings) turns
   it on or off. A link into the card lands on #aio-study. */
function initAioStudyConsent() {
  const section = document.getElementById('aio-study');
  const status = document.getElementById('aioStudyStatus');
  const accept = document.getElementById('aioStudyAccept');
  const withdraw = document.getElementById('aioStudyWithdraw');
  if (!section || !status || !accept || !withdraw) return;
  async function paint() {
    const record = await SBWConsent.acceptance('aioStudy');
    accept.hidden = !!record;
    withdraw.hidden = !record;
    if (record) {
      const when = record.acceptedAt ? new Date(record.acceptedAt).toLocaleDateString() : '';
      status.textContent = `On since ${when}: a study search is sent only when you click Send to study.`;
    } else {
      status.textContent = 'Not turned on: nothing is sent to the study.';
    }
  }
  accept.addEventListener('click', async () => {
    await SBWConsent.accept('aioStudy');
    paint();
  });
  withdraw.addEventListener('click', async () => {
    await SBWConsent.withdraw('aioStudy');
    paint();
  });
  paint();
  if (location.hash === '#aio-study') section.scrollIntoView();
}

/* Bing AI files: the one card whose yes also asks the browser for a site,
   bing.com (src/lib/bing-access.js). The panel on Bing lands on #bing-ai. */
async function initBingAi() {
  const paint = await SBWBingAccess.bindCard(document, {
    access: SBWBingAccess.create({ chrome, consent: SBWConsent }),
    hasKey: () => SBW.hasApiKey(),
    available: SBWBrowser.bingFiles
  });
  const paintQueries = await SBWBingAccess.bindQueriesCard(document, {
    access: SBWBingAccess.createQueries({ chrome, consent: SBWConsent }),
    available: SBWBrowser.bingFiles
  });
  // Turned on or off elsewhere: the Your data page, the extension's details page.
  chrome.storage.onChanged.addListener((changes) => {
    if (SBWConsent.STORAGE_KEY in changes || 'apiKey' in changes) paint();
    if (SBWBingAccess.QUERIES.flow in changes) paintQueries();
  });
  for (const event of [chrome.permissions.onAdded, chrome.permissions.onRemoved]) {
    event.addListener(() => { paint(); paintQueries(); });
  }
  if (location.hash === '#bing-ai') document.getElementById('bing-ai').scrollIntoView();
}

/* New tab (1.9.5): which page a new tab opens, saved on change. A build
   without the new tab (Edge, 1.13.6: src/lib/browser.js) hides the section. */
async function initNewTab() {
  const gate = globalThis.SBWNewTabGate;
  if (!SBWBrowser.newTab) {
    document.getElementById('newTabSection').hidden = true;
    return;
  }
  if (!gate) return;
  const ids = (globalThis.SBWTheme && SBWTheme.THEME_IDS) || {};
  const [mode, stored] = await Promise.all([
    gate.installedThemeMode(ids),
    chrome.storage.local.get([gate.SETTING_KEY, 'bwNewTabExtras']),
  ]);
  const status = document.getElementById('ntThemeStatus');
  status.textContent = mode
    ? `Neon ${mode === 'dark' ? 'Night' : 'Day'} is installed, so new tabs can show your dashboard.`
    : `Neither Neon Night nor Neon Day is installed, so new tabs stay ${SBWBrowser.name}'s own unless you choose Always. Install a theme with the links above.`;

  const setting = gate.settingOf(stored[gate.SETTING_KEY]);
  for (const radio of document.querySelectorAll('input[name="newTab"]')) {
    radio.checked = radio.value === setting;
    radio.addEventListener('change', () => {
      if (radio.checked) chrome.storage.local.set({ [gate.SETTING_KEY]: radio.value });
    });
  }

  const extras = document.getElementById('ntExtrasToggle');
  const granted = await chrome.permissions.contains({ permissions: ['topSites', 'search'] }).catch(() => false);
  extras.checked = stored.bwNewTabExtras === true && granted;
  extras.addEventListener('change', async () => {
    if (!extras.checked) { await chrome.storage.local.set({ bwNewTabExtras: false }); return; }
    // Asked from this click; a refusal leaves the option off.
    const ok = await chrome.permissions.request({ permissions: ['topSites', 'search'] }).catch(() => false);
    extras.checked = ok;
    await chrome.storage.local.set({ bwNewTabExtras: ok });
  });
}

document.getElementById('verifyBtn').addEventListener('click', verifyKeyFromField);
document.getElementById('disconnectBtn').addEventListener('click', disconnect);
document.getElementById('saveAdvancedBtn').addEventListener('click', saveAdvancedApiUrl);

// Save settings. The key field is included here too (not just Verify) so a
// user who pastes a new key and clicks "Save Settings" without noticing the
// Verify button still gets a correct, non-stale key status — a changed key
// drops the old key's cached sbwUser/sbwKeyStatus, and a non-empty key is
// always re-verified after saving, so Save effectively verifies too.
document.getElementById('saveBtn').addEventListener('click', async () => {
  const keyField = document.getElementById('apiKey').value.trim();
  const changed = await keyChangedFromStorage(keyField);
  if (changed) {
    await SBW.clearAccountCaches();
  }

  await new Promise(resolve => chrome.storage.sync.set({ apiKey: keyField }, resolve));

  const status = document.getElementById('status');
  status.textContent = '✓ Settings saved successfully';
  status.className = 'status success';
  setTimeout(() => {
    status.className = 'status';
  }, 3000);

  if (keyField) {
    setStatus(document.getElementById('keyStatus'), 'Verifying…', 'pending');
    const res = await SBW.verifyKey();
    await renderVerifyResult(res);
  } else if (changed) {
    // The key field was cleared — say so explicitly rather than leaving the
    // status blank, which reads as "nothing happened" instead of "you're
    // disconnected now".
    setStatus(document.getElementById('keyStatus'), 'Disconnected', 'pending');
  }
});

// "Rate it on the Chrome Web Store" uses the review prompt's URL
// (src/lib/review-prompt.js), the one place it is defined. A build with no
// reviews page yet (Edge, 1.13.6) hides the line.
document.querySelectorAll('[data-review-link]').forEach(a => {
  if (SBWReview.REVIEW_URL) a.href = SBWReview.REVIEW_URL;
  else (a.closest('.rate-hint') || a).hidden = true;
});

/* 1.13.8: the keyboard shortcut, shown, and a way to change it. */
(async function initShortcut() {
  const keys = document.getElementById('shortcutKeys');
  if (!keys || !globalThis.SBWShortcut) return;
  keys.textContent = SBWShortcut.label(await SBWShortcut.current(chrome));
  document.getElementById('shortcutChange')?.addEventListener('click', () => {
    SBWShortcut.openSettings(chrome, SBWBrowser);
  });
})();
