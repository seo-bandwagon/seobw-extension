// SEO Bandwagon - Background Service Worker
//
// Chrome and Edge run this file as a service worker, which loads its
// libraries with importScripts(). Firefox runs it as a background page
// (`background.scripts`, 1.13.10), which has no importScripts: its manifest
// lists the same files before this one, read from these calls by
// scripts/targets/firefox.mjs, so they are loaded already.

if (typeof importScripts === 'function') importScripts('../lib/browser.js', '../lib/problem-report.js', '../../lib/dom-extraction.js', '../lib/sync-state.js', '../lib/consent.js', '../lib/api.js', '../lib/directory-matcher.js', '../lib/link-check.js', '../lib/link-check-runs.js', '../lib/perms.js', '../lib/redirect-chain.js', '../lib/hreflang.js', '../lib/html-diff.js', '../lib/ua-switch.js', '../lib/tool-links.js', '../lib/text-count.js', '../lib/shortcut.js', '../lib/site-links.js', '../lib/site-connect.js', '../lib/analyze-link.js', '../lib/fullpage-plan.js', '../lib/fullpage-capture.js', '../lib/proof-store.js', '../lib/fullpage-runs.js', '../lib/serp-collect.js', '../lib/analysis-errors.js', '../lib/capture-strip.js', '../lib/serp-analyze.js', '../lib/serp-figures.js', '../lib/serp-figures-service.js', '../lib/serp-keywords.js', '../lib/serp-keywords-service.js', '../lib/aio-study.js', '../lib/aio-study-service.js', '../lib/serp-settings.js', '../lib/robots-ai.js', '../lib/serp-page-check.js', '../lib/gsc-tabs.js', '../lib/first-run.js', '../lib/serp-reading.js', '../lib/serp-page.js', '../lib/serp-page-service.js', '../lib/private-search.js', '../lib/bing-access.js', '../lib/bing-files.js', '../lib/bing-files-service.js', '../lib/row-track-service.js', '../lib/sender-kind.js');

// 1.13.7: the account key and the API address (chrome.storage.sync) are for
// the extension's own pages and this worker only. By default every content
// script could read and write them, and content scripts run on Google, Search
// Console, seobandwagon.com and every page the person analyzes, so a
// compromised page renderer could read the key or point it elsewhere. Set on
// every worker start. Content scripts don't need storage.sync: the Google
// overlays learn of an account change from SBW.ACCOUNT_EPOCH_KEY in
// storage.local (see the account caches below).
(function restrictSyncStorage() {
  const sync = chrome.storage && chrome.storage.sync;
  if (!sync || typeof sync.setAccessLevel !== 'function') return;
  try {
    const done = sync.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    if (done && typeof done.catch === 'function') done.catch(() => {});
  } catch (e) {
    // A browser without access levels: storage stays as it was.
  }
})();

// 1.12.0: Firefox's background page has a DOM parser and reads Analyze's
// pages itself; Chrome's worker hands them to the offscreen document, which
// loads these on its own (src/offscreen/offscreen.html). No worker has a
// DOMParser, so this call never runs: it is the list Firefox's manifest
// loads (scripts/targets/firefox.mjs reads it, as it reads the one above).
if (typeof importScripts === 'function' && typeof DOMParser === 'function') {
  importScripts('../../lib/content-analysis.js', '../lib/structured-data.js', '../lib/serp-preview.js', '../lib/page-row.js');
}

// 1.10.2: the results overlay sends nothing to SEO Bandwagon. Its bar showed
// "Score N · M captures" from POST /api/domain/quick-batch, an on-page grade
// averaged over the whole host and every account's captures, cached here for
// 10 minutes (src/lib/serp-stats.js, #50). The bar shows the result's
// position now, so that lookup, its cache and its "Connect your account"
// link are gone. 1.11.0's figures come from their own route.

// Open a link in a new tab and, once the page it lands on has loaded, the
// popup, which analyzes it: the context menu's "Analyze linked page" and the
// new tab page's scan box (src/lib/analyze-link.js). The results overlay's
// Analyze button has its own flow since 1.10.2 (serpAnalyze, below).
const analyzeLink = SBWAnalyzeLink.createAnalyzeLink({ tabs: chrome.tabs, action: chrome.action });

// The files injected before { action: 'analyze' }, the same list (and order)
// as src/popup/popup.js, src/popup/link-check.js and ANALYZER_FILES in
// src/lib/sbw-data.js: change all four together.
const ANALYZER_FILES = ['lib/content-analysis.js', 'lib/dom-extraction.js', 'src/lib/link-check.js', 'src/lib/hreflang.js', 'src/lib/structured-data.js', 'src/lib/analysis-errors.js', 'src/content/analyzer.js'];

// Cache: tabId -> { url, data, timestamp }
const tabCache = {};
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function setScoreBadge(tabId, grade) {
  const colors = { 'A': '#06d6a0', 'B': '#4cc9f0', 'C': '#ffd166', 'D': '#f77f00', 'F': '#ef476f' };
  chrome.action.setBadgeText({ text: grade, tabId });
  chrome.action.setBadgeBackgroundColor({ color: colors[grade] || '#888', tabId });
}

// Fix round 1, item 4: every `create()` gets a callback that reads and
// discards `chrome.runtime.lastError` — without one, a duplicate-id
// create() (extension update/reload re-firing onInstalled) surfaces as an
// "Unchecked runtime.lastError" console warning even though the menu still
// works. The `removeAll()` wrapper around every create() below is the real
// fix for the underlying cause: onInstalled can fire more than once for a
// single install (e.g. an update), and a plain create() with a duplicate id
// the second time would otherwise leave stale items in place with their
// OLD title if this listener's item list ever changes between versions.
function createMenuItem(options) {
  chrome.contextMenus.create(options, () => void chrome.runtime.lastError);
}

// Create context menu on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;

    createMenuItem({
      id: 'analyze-page',
      title: 'Analyze this page with SEO Bandwagon',
      contexts: ['page']
    });

    createMenuItem({
      id: 'analyze-link',
      title: 'Analyze linked page',
      contexts: ['link']
    });

    createMenuItem({
      id: 'seo-count-selection',
      title: 'Count words & characters',
      contexts: ['selection']
    });

    // --- "SEO Bandwagon tools" submenu (Task 7, item C) ---
    //
    // Every child opens a new tab via chrome.tabs.create — none of this needs
    // the optional <all_urls> permission (nothing here fetches a third-party
    // URL from the extension itself; the new tab does its own normal
    // navigation, like clicking a link). URLs are built by
    // SBWToolLinks.toolUrl() (src/lib/tool-links.js), which parses pageUrl
    // via `new URL()` and returns null for a non-http(s) page or an empty
    // selection — onClicked below does nothing when that happens, so a
    // context-menu click on an internal chrome:// page, for instance, is a
    // silent no-op rather than opening something broken.
    //
    // The parent carries both 'page' and 'selection' contexts so it (and,
    // via inherited context, the page-scoped children) still shows up when
    // the click originated on selected text — Chrome's 'selection' context
    // does not also imply 'page'.
    createMenuItem({
      id: 'sbw-tools',
      title: 'SEO Bandwagon tools',
      contexts: ['page', 'selection']
    });
    // 1.13.8: built from the one list (SBWToolLinks.TOOLS), the same as the
    // popup's TOOLS row and the side panel's PAGE tab.
    SBWToolLinks.TOOLS.forEach((tool) => {
      createMenuItem({
        id: SBWToolLinks.menuId(tool),
        parentId: 'sbw-tools',
        title: tool.title,
        contexts: tool.selection ? ['selection'] : ['page', 'selection']
      });
    });
  });
});

// Maps a "SEO Bandwagon tools" submenu id to the SBWToolLinks kind it
// builds. Kept as a flat lookup (rather than a switch) so onClicked's
// handling is a single branch regardless of which child fired.
const SBW_TOOLS_MENU_KIND = Object.fromEntries(SBWToolLinks.TOOLS.map((t) => [SBWToolLinks.menuId(t), t.kind]));

// --- Capture sync: alarm-driven retry drainer (Task 2) ---
const SYNC_ALARM_NAME = 'sbw-sync';

function ensureSyncAlarm() {
  chrome.alarms.create(SYNC_ALARM_NAME, { periodInMinutes: 15 });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureSyncAlarm();
  SBW.markLegacyPending(); // one-time stamp for captures saved before sync existed
  // 1.13.7: an API address saved under an older rule goes, so Options shows
  // the one in use (SBW.getApiSettings already ignores it).
  SBW.dropDisallowedApiUrl().catch(() => {});
});
chrome.runtime.onStartup.addListener(ensureSyncAlarm);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM_NAME) {
    SBW.drainPendingCaptures({ max: 20 });
  }
});

// --- The account's caches (1.10.3) ---
// A key or API address that changes anywhere (Options, Connect, Disconnect,
// or another device through Chrome sync) is another account, so what the
// old one was told goes (SBW.clearAccountCaches) and "connected" waits for
// the new key's own answer. The Connect handler below clears before its own
// write and verifies right after, so that write is skipped here; any other
// local writer clears first too, and a late clear here only costs one more
// /v1/me. 1.13.7: once the caches are gone, the open Google overlays are
// told through SBW.ACCOUNT_EPOCH_KEY in storage.local, since they can't
// see storage.sync any more.
let connectingKey = null;
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync' || !(changes.apiKey || changes.apiUrl)) return;
  const own = !changes.apiUrl && connectingKey && changes.apiKey.newValue === connectingKey;
  const cleared = own ? Promise.resolve() : Promise.resolve(SBW.clearAccountCaches());
  cleared.catch(() => {}).then(() => SBW.markAccountChanged());
});

// Clear cache when the tab navigates to a new URL or reloads. #93: a reload
// keeps the URL, so until 1.7.9 "View as" (which reloads the tab with
// another user agent) and a plain reload both reopened on the old analysis.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === 'loading') {
    delete tabCache[tabId];
  }
});

// Clear cache when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  delete tabCache[tabId];
  clearRedirectBuffer(tabId);
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'analyze-page') {
    chrome.action.openPopup().catch(() => {});
  } else if (info.menuItemId === 'analyze-link') {
    // The new tab has no activeTab grant (that went to the tab the menu was
    // used on), so unless "access to all sites" is granted the popup offers
    // the button that asks for it (popup.js, S29).
    analyzeLink.open(info.linkUrl).catch(() => {});
  } else if (info.menuItemId === 'seo-count-selection' && tab?.id) {
    // 1.13.8: counts the selection the menu was opened on, in the frame it
    // was opened in, text fields included, without injecting the analyzer
    // (until 1.13.8 it asked the analyzer for the top frame's selection, so
    // a selection in a frame or a text box counted nothing, and the
    // analyzer's injection left the stray word-count tooltip behind).
    // info.selectionText stands in when the frame can't be read.
    const target = { tabId: tab.id };
    if (typeof info.frameId === 'number') target.frameIds = [info.frameId];
    let text = '';
    try {
      const [res] = await chrome.scripting.executeScript({ target, func: SBWTextCount.readSelection });
      text = (res && typeof res.result === 'string') ? res.result : '';
    } catch (e) { /* a frame the extension can't read */ }
    if (!text.trim()) text = info.selectionText || '';
    const stats = SBWTextCount.countText(text);
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showCountNotification, args: [stats] });
    } catch (e) {
      console.error('Count selection failed:', e);
    }
  } else if (SBW_TOOLS_MENU_KIND[info.menuItemId]) {
    const kind = SBW_TOOLS_MENU_KIND[info.menuItemId];
    // info.pageUrl is the page the context menu was opened on (the main
    // frame's URL even for a click inside an iframe); tab?.url is the
    // fallback for the rare case a click handler runs without it.
    const pageUrl = info.pageUrl || tab?.url;
    const url = SBWToolLinks.toolUrl(kind, { pageUrl, selection: info.selectionText });
    if (url) {
      chrome.tabs.create({ url });
    }
    // A null url (non-http(s) page, or an empty/whitespace-only selection
    // for the quoted-search item) means the click does nothing — no tab
    // opens, no error surfaced, per the brief.
  }
});

function showCountNotification(stats) {
  const existing = document.getElementById('seo-bw-count');
  if (existing) existing.remove();

  const wrapper = document.createElement('div');
  wrapper.id = 'seo-bw-count';

  const container = document.createElement('div');
  Object.assign(container.style, {
    position: 'fixed', top: '16px', right: '16px', zIndex: '999999',
    background: '#16213e', color: '#eee', borderRadius: '10px',
    padding: '14px 18px', fontFamily: '-apple-system, sans-serif',
    fontSize: '13px', lineHeight: '1.6', boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
    minWidth: '200px', animation: 'seoBwFadeIn 0.2s ease-out'
  });

  const title = document.createElement('div');
  Object.assign(title.style, { fontWeight: '600', marginBottom: '6px', fontSize: '14px', color: '#4cc9f0' });
  title.textContent = 'Text Count';

  const line1 = document.createElement('div');
  line1.textContent = `${stats.words.toLocaleString()} words \u00B7 ${stats.characters.toLocaleString()} characters`;

  const line2 = document.createElement('div');
  line2.textContent = `${stats.charactersNoSpaces.toLocaleString()} chars (no spaces) \u00B7 ${stats.sentences.toLocaleString()} sentences`;

  const line3 = document.createElement('div');
  Object.assign(line3.style, { marginTop: '4px', color: '#888', fontSize: '12px' });
  line3.textContent = `~${stats.readingTimeMin} min read`;

  container.append(title, line1, line2, line3);

  const style = document.createElement('style');
  style.textContent = '@keyframes seoBwFadeIn { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }';

  wrapper.append(container, style);
  document.body.appendChild(wrapper);

  setTimeout(() => {
    wrapper.style.transition = 'opacity 0.3s';
    wrapper.style.opacity = '0';
    setTimeout(() => wrapper.remove(), 300);
  }, 4000);
}

// Handle keyboard shortcuts. 1.13.8: a refused openPopup() tries the last
// focused window, and never throws (src/lib/shortcut.js).
chrome.commands.onCommand.addListener((command) => {
  if (command === SBWShortcut.NAME) {
    SBWShortcut.openPopup(chrome).then((opened) => {
      if (!opened) console.warn('SEO Bandwagon: the shortcut could not open the popup');
    });
  }
});

// --- CitationForge: directory badge on tab navigation ---
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    try {
      const match = matchDirectory(tab.url);
      if (match) {
        chrome.action.setBadgeText({ text: 'DIR', tabId });
        chrome.action.setBadgeBackgroundColor({ color: '#06d6a0', tabId });
      }
    } catch (e) {
      // directory-matcher not loaded yet
    }
  }
});

// Enable side panel on extension icon click (right-click)
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  }
});

// Onboarding: the welcome page opens on a first install and, from 1.23.0,
// on an update that brings a feature (the minor or major number rose), never
// on a patch; the uninstall survey URL is set on every install and update, so
// people updating from a version without it get it too (Chrome keeps it).
// Both URLs come from SBWSiteLinks.installActions (src/lib/site-links.js),
// which gives neither in a build whose browser those pages don't name
// (SBWBrowser.sitePages: the Edge build, 1.13.6).
chrome.runtime.onInstalled.addListener(async (details) => {
  // 1.14.0: a fresh install shows the first-run guide the first time the
  // popup opens (src/lib/first-run.js), in every build, the Edge one too.
  const guide = SBWFirstRun.installRecord(details.reason);
  if (guide) chrome.storage.local.set({ [SBWFirstRun.KEY]: guide }).catch(() => {});
  const version = chrome.runtime.getManifest().version;
  const actions = SBWSiteLinks.installActions(details.reason, version, details.previousVersion);
  if (actions.uninstallUrl) {
    try {
      await chrome.runtime.setUninstallURL(actions.uninstallUrl);
    } catch (e) {
      console.warn('setUninstallURL failed:', e);
    }
  }
  // 1.23.0: an update's page opens once for its version, even when the
  // browser reports the update again (createMenuItem, above, says when).
  if (actions.welcomeUrl && details.reason === 'update') {
    const key = SBWSiteLinks.UPDATE_SEEN_KEY;
    try {
      const stored = await chrome.storage.local.get(key);
      if (SBWSiteLinks.updateSeen(stored[key], version)) return;
      await chrome.storage.local.set({ [key]: version });
    } catch (e) {
      console.warn('Update page not opened:', e);
      return;
    }
  }
  if (actions.welcomeUrl) {
    try {
      await chrome.tabs.create({ url: actions.welcomeUrl });
    } catch (e) {
      console.warn('Welcome tab failed to open:', e);
    }
  }
});

// Listen for messages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {

  // Row actions: open the row's query as a search, on Google from Search
  // Console and on Bing from Webmaster Tools (1.21.0, engine 'bing').
  if (request.action === 'openSearch') {
    const query = (request.query || '').trim();
    if (query) {
      chrome.tabs.create({ url: rowSearchUrl(request, query) });
    }
    sendResponse({ ok: !!query });
    return true;
  }

  // …and in a new incognito/private window. If the browser refuses (the
  // extension is not allowed in Incognito/Private), fall back to a normal
  // window and say so — the content script shows the user how to enable it,
  // with the switch's words from src/lib/browser.js, which it can't load.
  // The same window and fallback as the rank tracker's (1.17.0,
  // src/lib/private-search.js).
  if (request.action === 'openIncognitoSearch') {
    const query = (request.query || '').trim();
    if (!query) {
      sendResponse({ ok: false });
      return true;
    }
    SBWPrivateSearch.openPrivateWindow(chrome, rowSearchUrl(request, query), SBWBrowser.privateSwitches, sendResponse);
    return true;
  }

  // Cache check: popup asks if we have fresh data for this tab
  if (request.action === 'getCachedAnalysis') {
    const { tabId, url } = request;
    const cached = tabCache[tabId];
    if (cached && cached.url === url && (Date.now() - cached.timestamp) < CACHE_TTL) {
      sendResponse({ hit: true, data: cached.data });
    } else {
      sendResponse({ hit: false });
    }
    return true;
  }

  // Cache store: popup tells us it got fresh analysis data
  if (request.action === 'storeAnalysis') {
    const { tabId, url, data } = request;
    tabCache[tabId] = { url, data, timestamp: Date.now() };
    sendResponse({ ok: true });
    return true;
  }

  if (request.action === 'updateBadge') {
    setScoreBadge(request.tabId, request.grade);
  }

  // 1.10.4: the analyzer's tech-stack probe, run in the page's own world
  // (the content script's isolated world can't see a page's globals). One
  // executeScript with world 'MAIN' in the frame that asked; the tab is one
  // the analyzer was just injected into, so this needs no new permission.
  // Answers booleans and counts (SEOBWExtraction.probeTechGlobals).
  if (request.action === 'probeTechGlobals' && sender.tab) {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] },
      world: 'MAIN',
      func: SEOBWExtraction.probeTechGlobals
    }).then(
      (results) => sendResponse({ ok: true, globals: (results && results[0] && results[0].result) || null }),
      () => sendResponse({ ok: false })
    );
    return true;
  }

  if (request.action === 'captureScreenshot') {
    chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ ok: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ ok: true, dataUrl });
      }
    });
    return true;
  }

  if (request.action === 'checkDirectory') {
    const match = matchDirectory(request.url);
    sendResponse({ match });
    return true;
  }

  if (request.action === 'extractNap') {
    chrome.scripting.executeScript({
      target: { tabId: request.tabId },
      files: ['src/lib/nap-extract.js', 'src/content/nap-extractor.js']
    }).then(() => {
      chrome.tabs.sendMessage(request.tabId, { action: 'extractNap' }, (result) => {
        sendResponse(result || { error: 'No NAP data found' });
      });
    }).catch(err => sendResponse({ error: err.message }));
    return true;
  }

  // #45: Google result pages a person added, one click per page, from the
  // overlay's "Add this page". Session storage only (cleared with the
  // browser); nothing is sent. Content scripts can't use session storage
  // themselves (#50), so the overlay asks here.
  // 1.8.4: the overlay's Analyze button, a person's click on one result.
  // Opens it and analyzes it the way the context menu's "Analyze linked page"
  // does; only an http(s) URL opens anything. 1.9.0: the new tab page's scan
  // box sends `sameTab`, so the site loads in the new tab itself.
  if (request.action === 'analyzeResult') {
    const tabId = request.sameTab && sender.tab ? sender.tab.id : undefined;
    analyzeLink.open(request.url, { tabId }).then(sendResponse, () => sendResponse({ ok: false, error: 'tab_open_failed' }));
    return true;
  }

  // 1.10.2: the overlay's Analyze button. The result opens in a background
  // tab beside the results page and is analyzed there by its tab ID; the
  // outcome comes back as { action: 'serpAnalysis', key, state, … } to the
  // frame that asked (src/lib/serp-analyze.js).
  if (request.action === 'serpAnalyze' && sender.tab) {
    serpAnalyze.start({
      key: request.key,
      url: request.url,
      serpTabId: sender.tab.id,
      frameId: sender.frameId || 0,
      windowId: sender.tab.windowId,
      index: sender.tab.index
    }).then(sendResponse, () => sendResponse({ ok: false, state: 'error', code: 'failed' }));
    return true;
  }

  // "Open report" / "Open tab" on the overlay's analysis line.
  if (request.action === 'serpAnalysisOpen') {
    serpAnalyze.open(request.tabId, { report: request.report !== false }).then(sendResponse);
    return true;
  }

  // The access page's answer (src/access/access.js).
  if (request.action === 'serpAccess') {
    Promise.all([
      serpAnalyze.accessAnswered(request.granted === true),
      pageCheck.accessAnswered(request.granted === true)
    ]).then(() => sendResponse({ ok: true }));
    return true;
  }

  // 1.12.0: Analyze on Google. The overlay sends [{ key, url }] (one result,
  // or every result for "Analyze top 10"); each row's checks come back as
  // { action: 'serpPageChecked', key, state, row } to the frame that asked
  // (src/lib/serp-page-check.js).
  if (request.action === 'serpPageCheck' && sender.tab) {
    const reqs = (Array.isArray(request.items) ? request.items : []).slice(0, 30).map((i) => ({
      key: i && i.key, url: i && i.url, serpTabId: sender.tab.id, frameId: sender.frameId || 0
    }));
    pageCheck.check(reqs, { fresh: request.fresh === true })
      .then(sendResponse, () => sendResponse({ state: 'error', code: 'failed' }));
    return true;
  }

  // 1.16.0: the account's own sites, for the overlay's "Your site" marks.
  // The cached /v1/me answer (sbwUser) is reused for its TTL, with or
  // without the field; past it, /v1/me is asked again (with the key alone,
  // never the search) and the fresh answer stored, which the open results
  // pages follow. No key or collection off: nothing is asked. The overlay
  // asks, and so may this extension's own pages (src/lib/sender-kind.js).
  if (request.action === 'accountSites' && SBWSenderKind.isContentOrOwnPage(sender, chrome.runtime)) {
    refreshAccountSites().then(sendResponse, () => sendResponse({ ok: false, sites: null }));
    return true;
  }

  // 1.10.2: "Compare in two tabs". The overlay's two window.open() calls
  // from one click opened one tab: Chrome lets a page open one pop-up a
  // click. Only Google results URLs on the overlay's own hosts open.
  if (request.action === 'serpOpenSearches' && sender.tab) {
    const urls = (Array.isArray(request.urls) ? request.urls : []).filter(isOverlaySearchUrl).slice(0, 2);
    Promise.all(urls.map((url, i) => chrome.tabs.create({
      url,
      active: i === 0,
      windowId: sender.tab.windowId,
      index: sender.tab.index + 1 + i,
      openerTabId: sender.tab.id
    }))).then(() => sendResponse({ ok: urls.length > 0, opened: urls.length }), () => sendResponse({ ok: false }));
    return true;
  }

  if (request.action === 'serpCollect') {
    serpCollectHandle(request).then(sendResponse, (e) => sendResponse({ error: String((e && e.message) || e) }));
    return true;
  }

  // 1.11.0: the figures under each result. The overlay sends
  // [{ key, url, domain }] (SBWSerpFigures.requestItems); the service sends
  // nothing without a key and the figures accepted in Options
  // (src/lib/serp-figures-service.js).
  if (request.action === 'serpFigures' && sender.tab) {
    unlessStudyTab(sender.tab.id, () => serpFigures.lookup(Array.isArray(request.items) ? request.items : [], { fresh: request.fresh === true }))
      .then(sendResponse, () => sendResponse({ state: 'error', code: 'error' }));
    return true;
  }

  // The popup on a results page: the plan, the allowance and `lookups` of
  // the last answer this session.
  if (request.action === 'serpFiguresStatus') {
    serpFigures.status().then(sendResponse, () => sendResponse(null));
    return true;
  }

  // 1.13.0: keyword data for the search. The strip sends the search, its
  // related searches and People also ask questions as shown, and the
  // market; the service sends nothing without a key and the person's yes to
  // keyword data (src/lib/serp-keywords-service.js). Only from a Google
  // results page the overlay runs on.
  if (request.action === 'serpKeywords' && sender.tab && isOverlaySearchUrl(sender.url || sender.tab.url)) {
    unlessStudyTab(sender.tab.id, () => serpKeywords.lookup({
      query: request.query,
      related: Array.isArray(request.related) ? request.related.slice(0, 100) : [],
      paa: Array.isArray(request.paa) ? request.paa.slice(0, 100) : [],
      gl: request.gl,
      hl: request.hl
    }, { fresh: request.fresh === true })).then(sendResponse, () => sendResponse({ state: 'error', code: 'error' }));
    return true;
  }

  // Whether keyword data could be asked for (a key, and the yes): read here,
  // nothing sent, so a signed-out strip says "Connect free" up front.
  if (request.action === 'serpKeywordsReady' && sender.tab) {
    serpKeywords.ready().then(sendResponse, () => sendResponse({ hasKey: false, accepted: false }));
    return true;
  }

  if (request.action === 'serpKeywordAdd' && sender.tab && isOverlaySearchUrl(sender.url || sender.tab.url)) {
    unlessStudyTab(sender.tab.id, () => serpKeywords.add({ keyword: request.keyword, gl: request.gl, hl: request.hl, trackerId: request.trackerId }))
      .then(sendResponse, () => sendResponse({ state: 'error', code: 'error' }));
    return true;
  }

  // The yes of keyword data's first-use disclosure on a results page (a
  // trusted click there; the strip checks `isTrusted`). On Firefox the
  // browser's own prompt can't open from here, so it answers false and the
  // strip sends the person to Options' button.
  if (request.action === 'serpKeywordsAccept' && sender.tab && isOverlaySearchUrl(sender.url || sender.tab.url)) {
    SBWConsent.accept('keywordData').then((ok) => sendResponse({ ok }), () => sendResponse({ ok: false }));
    return true;
  }

  if (request.action === 'serpKeywordsStatus') {
    serpKeywords.status().then(sendResponse, () => sendResponse(null));
    return true;
  }

  // 1.16.0: "Save" on the results panel's Save results group. The panel sends
  // the open page's record (SBWSerpPage.pageRecord()) on a click of the
  // person's; the service adds the pages stored in Collect for the same
  // search, sends nothing without a key and the person's yes to `rankReading`,
  // and sends only the fields the route takes (src/lib/serp-page-service.js).
  // Only from a Google results page the overlay runs on, never from a study tab.
  if (request.action === 'serpPageSave' && sender.tab && isOverlaySearchUrl(sender.url || sender.tab.url)) {
    unlessStudyTab(sender.tab.id, () => serpPage.save({ record: request.record, search: request.search }))
      .then(sendResponse, () => sendResponse({ state: 'error', code: 'error' }));
    return true;
  }

  // Whether a page could be saved (a key, and the yes): read here, nothing
  // sent, so a signed-out panel says "Connect free" up front.
  if (request.action === 'serpPageReady' && sender.tab) {
    serpPage.ready().then(sendResponse, () => sendResponse({ hasKey: false, accepted: false }));
    return true;
  }

  // The yes of the first-use disclosure on a results page (a trusted click
  // there; the panel checks `isTrusted`). On Firefox the browser's own prompt
  // can't open from here, so it answers false and the panel sends the person
  // to Options' button.
  if (request.action === 'serpPageAccept' && sender.tab && isOverlaySearchUrl(sender.url || sender.tab.url)) {
    SBWConsent.accept('rankReading').then((ok) => sendResponse({ ok }), () => sendResponse({ ok: false }));
    return true;
  }

  // A bar's or the panel's link to one of our pages. A page on google.com
  // can't link to the extension's own pages (nothing is web-accessible), so
  // the worker opens them, and seobandwagon.com's, beside the results.
  if (request.action === 'serpOpen' && sender.tab) {
    openSerpPage(request.page, sender.tab).then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  }

  // 1.22.0: Add to rank tracker on a query row in Search Console or Bing
  // Webmaster Tools, its first click's yes, and its note's links. The site is
  // read from the tab's own address, never from the message.
  if (/^rowTrack(Accept|Open)?$/.test(request.action) && sender.tab) {
    const href = sender.tab.url || sender.url;
    const site = SBWRowTrackService.siteOf(href);
    const failed = () => sendResponse({ state: 'error', code: 'error' });
    if (site === null) failed();
    else if (request.action === 'rowTrack') rowTrack.add({ query: request.query, trackerId: request.trackerId }, href).then(sendResponse, failed);
    else if (request.action === 'rowTrackAccept') SBWConsent.accept(SBWRowTrackService.FLOW).then((ok) => sendResponse({ ok }), () => sendResponse({ ok: false }));
    else openSerpPage(request.page, sender.tab, new URL(href).hostname === 'www.bing.com' ? 'bing_webmaster' : 'search_console').then(sendResponse, failed);
    return true;
  }

  // The panel on Bing's AI Performance page: whether a file could be saved, a
  // click on Save, and its links. bing-files-service.js takes a message only
  // from Webmaster Tools.
  const bing = bingFiles.answer(request, sender);
  if (bing) {
    bing.then(sendResponse);
    return true;
  }

  // 1.13.3: the AI Overview study (src/lib/aio-study-service.js). The popup's
  // STUDY tab asks for today's terms, opens one in a private window and
  // records a stop; the results page asks about its own tab and sends its
  // CSV. Each needs a key and the person's yes in Options, which the service
  // asks for.
  if (request.action === 'aioStudyToday') {
    aioStudy.today({ fresh: request.fresh === true }).then(sendResponse, () => sendResponse({ state: 'unavailable' }));
    return true;
  }

  if (request.action === 'aioStudyOpen') {
    aioStudy.open(request.termId).then(sendResponse, () => sendResponse({ ok: false, reason: 'error' }));
    return true;
  }

  // Only the tab asking: whether the worker opened it for a term, and if so
  // what the page needs to show Send to study.
  if (request.action === 'aioStudyTab' && sender.tab) {
    aioStudy.tabStatus(sender.tab.id, sender.url || sender.tab.url).then(sendResponse, () => sendResponse({ study: false }));
    return true;
  }

  // Only from the study tab itself, at the address that tab is on now.
  if (request.action === 'aioStudySend' && sender.tab) {
    aioStudy.send(sender.tab.id, sender.url || sender.tab.url, request.termId, request.csv)
      .then(sendResponse, () => sendResponse({ state: 'error' }));
    return true;
  }

  if (request.action === 'aioStudyStop') {
    aioStudy.stop().then(sendResponse, () => sendResponse({ state: 'error' }));
    return true;
  }
});

// 1.13.3: a tab the study opened sends nothing else to SEO Bandwagon: no
// figures, no keyword data, no keyword added. It is answered { state:
// 'study_tab' } before anything is sent, and the overlay reads that as "off
// here". If the study's records can't be read, the tab isn't assumed to be
// an ordinary one: the handler's error answer goes back and nothing is sent.
async function unlessStudyTab(tabId, lookup) {
  if (await aioStudy.isStudyTab(tabId)) return { state: 'study_tab' };
  return lookup();
}

// The pages a results-page link opens: Connect (a key, or one with the
// `serp` or `keywords` scope), upgrading, the Google results section of
// Options (1.13.0: or its keyword data card), and the rank tracker.
const SERP_SITE_PAGES = { connect: '/dashboard/api-keys', upgrade: '/pricing', 'rank-tracker': '/dashboard/rank-tracker', 'ai-search': '/dashboard/ai-search/' };

async function openSerpPage(page, tab, surface = 'serp_overlay', query = '') {
  let url;
  if (page === 'settings') {
    url = chrome.runtime.getURL('src/options/options.html#google-results');
  } else if (page === 'keyword-settings') {
    url = chrome.runtime.getURL('src/options/options.html#keyword-data');
  } else if (page === 'reading-settings') {
    url = chrome.runtime.getURL('src/options/options.html#rank-reading');
  } else if (page === 'your-data') {
    url = chrome.runtime.getURL('src/your-data/your-data.html');
  } else if (page === 'bing-settings') {
    url = chrome.runtime.getURL('src/options/options.html#bing-ai');
  } else if (Object.prototype.hasOwnProperty.call(SERP_SITE_PAGES, page)) {
    const settings = await SBW.getApiSettings();
    const origin = new URL(settings.apiUrl).origin;
    url = SBWSiteLinks.siteUrl(origin, SERP_SITE_PAGES[page] + query, surface);
  } else {
    return { ok: false };
  }
  await chrome.tabs.create({ url, windowId: tab.windowId, index: tab.index + 1, openerTabId: tab.id });
  return { ok: true };
}

const serpFigures = SBWSerpFiguresService.createSerpFiguresService({
  figures: SBWSerpFigures,
  hasKey: () => SBW.hasApiKey(),
  consent: (flow, opts) => SBWConsent.check(flow, opts),
  post: (results) => SBW.serpMetrics(results),
  storage: chrome.storage.session
});

const serpKeywords = SBWSerpKeywordsService.createSerpKeywordsService({
  keywords: SBWSerpKeywords,
  figures: SBWSerpFigures,
  hasKey: () => SBW.hasApiKey(),
  consent: (flow, opts) => SBWConsent.check(flow, opts),
  post: (body) => SBW.keywordMetrics(body),
  add: (body) => SBW.addKeyword(body),
  account: async () => (await SBW.getApiSettings()).apiKey || '',
  storage: chrome.storage.session
});

const rowTrack = SBWRowTrackService.createRowTrackService({
  keywords: SBWSerpKeywords,
  hasKey: () => SBW.hasApiKey(),
  consent: (flow, opts) => SBWConsent.check(flow, opts),
  progress: () => SBW.progress(),
  add: (body) => SBW.addKeyword(body),
  storage: chrome.storage.session
});

// 1.16.0: the whole results page, saved. One POST, only on a click, only with
// a key and the person's yes to `rankReading`. The pages the person added to
// Collect for the same search are read from its session storage.
const serpPage = SBWSerpPageService.createSerpPageService({
  page: SBWSerpPage,
  hasKey: () => SBW.hasApiKey(),
  consent: (flow, opts) => SBWConsent.check(flow, opts),
  post: (body) => SBW.savePage(body),
  account: async () => (await SBW.getApiSettings()).apiKey || '',
  collection: async (search) => {
    const key = SBWSerpCollect.collectionKey(search);
    if (!key) return [];
    const storeKey = SERP_COLLECT_PREFIX + key;
    const got = await chrome.storage.session.get(storeKey);
    const stored = got[storeKey];
    return ((stored && Array.isArray(stored.pages)) ? stored.pages : []).map((p) => ({ page: p.page, record: p.record }));
  }
});

// Saving a file from Bing's AI Performance page, with a key and the person's
// yes to `bingAiFiles` and access to bing.com.
const bingAccess = SBWBingAccess.create({ chrome, consent: SBWConsent });
const bingFiles = SBWBingFilesService.createBingFilesService({
  files: SBWBingFiles,
  hasKey: () => SBW.hasApiKey(),
  consent: (flow, opts) => SBWConsent.check(flow, opts),
  access: () => bingAccess.allowed(),
  post: (body) => SBW.saveBingAiFile(body),
  account: async () => (await SBW.getApiSettings()).apiKey || '',
  open: (page, site, tab) => openSerpPage(page === 'settings' ? 'bing-settings' : page, tab, 'bing_panel',
    page === 'ai-search' && site ? '?bing=' + encodeURIComponent(site) : '')
});

// Its script runs on Webmaster Tools only while the yes and the access to
// bing.com are both held (src/lib/bing-access.js).
if (SBWBrowser.bingFiles) {
  const bingQueries = SBWBingAccess.createQueries({ chrome, consent: SBWConsent });
  const syncBing = () => { bingAccess.sync(); bingQueries.sync(); };
  chrome.runtime.onInstalled.addListener(syncBing);
  chrome.runtime.onStartup.addListener(syncBing);
  chrome.permissions.onAdded.addListener(syncBing);
  chrome.permissions.onRemoved.addListener(syncBing);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (SBWConsent.STORAGE_KEY in changes || SBWBingAccess.QUERIES.flow in changes)) syncBing();
  });
}

// 1.13.3: the study opens each term in a private window or not at all, and
// remembers which tab it opened (chrome.storage.session, so a worker that
// restarts keeps them). The promise forms of chrome.windows and
// chrome.extension are used; every refusal is decided in the service.
const aioStudy = SBWAioStudyService.create({
  api: {
    today: () => SBW.aioStudyToday(),
    send: (body) => SBW.aioStudySend(body),
    stop: () => SBW.aioStudyStop()
  },
  consentOk: async () => {
    const consent = await SBWConsent.check('aioStudy');
    return !!(consent && consent.ok);
  },
  session: chrome.storage.session,
  windows: {
    create: (opts) => chrome.windows.create(opts),
    remove: (id) => chrome.windows.remove(id)
  },
  incognitoAllowed: () => chrome.extension.isAllowedIncognitoAccess(),
  now: () => Date.now()
});

// A closed tab's study record goes with it.
chrome.tabs.onRemoved.addListener((tabId) => { aioStudy.forget(tabId).catch(() => {}); });

// --- Broken-link checker: one run per tab, outliving the popup (#47) ---
//
// The popup opens a `link-check` port and posts:
//   { type: 'attach', tabId, url }        what's there for this page?
//   { type: 'start',  tabId, url, links } a new check (a click on "Check N links")
//   { type: 'cancel', tabId }             the Cancel button
// and gets { type: 'state', run } (run is null when nothing exists for the
// page), then 'progress' / 'done' / 'cancelled' / 'error'. Runs live in
// SBWLinkCheckRuns (src/lib/link-check-runs.js), keyed by tab: closing the
// popup only detaches it; the run goes on and is mirrored to
// chrome.storage.session. Until 1.7.6 a port disconnect aborted the run.
//
// This never runs on its own: no auto-run on install or on analyze. It
// never requests the <all_urls> permission itself (SBWPerms.requestAllUrls()
// only ever runs from the popup's own click handler, a user gesture). If the
// permission isn't granted when 'start' arrives, it replies with an error and
// does nothing else.
const LINK_CHECK_TIMEOUT_MS = 10000;
// #52: 2 per host / 6 overall made the internal links (most of a page) run
// two at a time. Still polite to one host, and the overall cap is unchanged
// in spirit.
const LINK_CHECK_PER_HOST = 4;
const LINK_CHECK_GLOBAL = 10;

// One HEAD probe (retried once as GET on a 405/501 or a thrown non-abort
// error). `controller` is owned by the caller, so Cancel or a closed tab can
// abort it from outside. #52: each attempt has its own timeout; until 1.7.6
// one timer covered HEAD and the GET retry together, so a slow HEAD left the
// GET almost no time. Never sends cookies, never caches, always cancels the
// body — nothing here reads response content. Result shape matches what
// src/lib/link-check.js's classify()/resultRows() expect: status 0 on any
// failure, with `error` set to 'timeout' or 'network' (anything else — DNS,
// refused connection, opaque CORS, etc).
// 1.15.1: the worker never requests a Google search address, for any
// feature. An automated query to Google is against its spam policies and its
// terms, and a link checker's request to /search is one. Three things keep
// that true, and tests/unit/google-guard.test.js holds each:
//   - ownFetch below is the worker's only fetch, and refuses such an address
//     (SBWLinkCheck.isGoogleSearch) before anything is sent;
//   - a session rule blocks the worker's own requests (no tab) to Google's
//     search paths at the network layer, so a redirect that lands there is
//     stopped on the hop, which a fetch can't see. Put in place as the worker
//     starts, and every request waits for it;
//   - the worker's own redirect hops are watched, so Link Check can say
//     "Can't check" for a link that went there, not "broken".
// A person's own search, and one they open from the extension, are a tab's
// requests: none of this touches them.
const googleBlockReady = chrome.declarativeNetRequest.updateSessionRules({
  removeRuleIds: [SBWSerpPageCheck.GOOGLE_RULE_ID],
  addRules: [SBWSerpPageCheck.googleSearchBlockRule()]
}).catch(() => { /* no rules in this browser: ownFetch's own check still holds */ });

// With it, the rule that keeps "View as" off Google's hosts
// (SBWUaSwitch.googleAllowRule): there before any tab's User-Agent rule, and
// put back with each one (setUserAgentForTab).
chrome.declarativeNetRequest.updateSessionRules({
  removeRuleIds: [SBWUaSwitch.GOOGLE_ALLOW_RULE_ID],
  addRules: [SBWUaSwitch.googleAllowRule()]
}).catch(() => { /* setUserAgentForTab adds it with the tab's own rule */ });

const googleHops = SBWSerpPageCheck.createRedirectWatch({ isGoogleSearch: SBWLinkCheck.isGoogleSearch });

async function ownFetch(url, init) {
  if (SBWLinkCheck.isGoogleSearch(url)) throw Object.assign(new Error('google_search'), { code: 'google_search' });
  await googleBlockReady;
  return fetch(url, init);
}

async function probeLink(url, controller) {
  const start = Date.now();
  const baseInit = { redirect: 'follow', credentials: 'omit', cache: 'no-store' };
  const cantCheck = () => ({ url, status: 0, finalUrl: null, redirected: false, ms: Date.now() - start, error: 'uncheckable' });
  // The runner files these without calling here; a caller that does gets
  // the same answer, and nothing is sent.
  if (SBWLinkCheck.isGoogleSearch(url)) return cantCheck();

  async function attempt(method) {
    const attemptController = new AbortController();
    const onOuterAbort = () => attemptController.abort();
    controller.signal.addEventListener('abort', onOuterAbort);
    const timer = setTimeout(() => attemptController.abort(), LINK_CHECK_TIMEOUT_MS);
    try {
      const res = await ownFetch(url, Object.assign({ method, signal: attemptController.signal }, baseInit));
      if (res.body) { try { res.body.cancel(); } catch (e) { /* already drained */ } }
      return res;
    } finally {
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', onOuterAbort);
    }
  }

  try {
    let res;
    try {
      res = await attempt('HEAD');
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      res = await attempt('GET'); // thrown non-abort error on HEAD -> retry once with GET
    }
    if (res.status === 405 || res.status === 501) {
      res = await attempt('GET');
    }
    // 1.13.8: Cloudflare's challenge page says so in a header; the link is
    // "blocked, check by hand", not broken (src/lib/link-check.js).
    let blocked = false;
    try { blocked = /challenge/i.test((res.headers && res.headers.get('cf-mitigated')) || ''); } catch (e) { /* no headers */ }
    return { url, status: res.status, finalUrl: res.url, redirected: res.redirected, blocked, ms: Date.now() - start };
  } catch (err) {
    const timedOut = err && err.name === 'AbortError';
    // A link that redirects to a Google search fails here, on the hop the
    // rule stopped: it can't be checked, which is not the same as broken.
    if (!timedOut && await googleHops.wentToGoogleSearch(url)) return cantCheck();
    return { url, status: 0, finalUrl: null, redirected: false, ms: Date.now() - start, error: timedOut ? 'timeout' : 'network' };
  }
}

const linkCheckRuns = SBWLinkCheckRuns.createRunner({
  probe: probeLink,
  hasPermission: () => SBWPerms.hasAllUrls(),
  storage: chrome.storage.session,
  perHost: LINK_CHECK_PER_HOST,
  global: LINK_CHECK_GLOBAL
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'link-check') return;

  let tabId = null;
  let connected = true;
  const listener = (msg) => { if (connected) port.postMessage(msg); };

  port.onDisconnect.addListener(() => {
    // The popup closed. The run keeps going (#47); stop sending to this port.
    connected = false;
    if (tabId !== null) linkCheckRuns.detach(tabId, listener);
  });

  port.onMessage.addListener(async (msg) => {
    if (!msg || typeof msg.tabId !== 'number') return;
    if (tabId !== null && tabId !== msg.tabId) linkCheckRuns.detach(tabId, listener);
    tabId = msg.tabId;

    if (msg.type === 'attach') {
      const res = await linkCheckRuns.attach({ tabId, url: msg.url }, listener);
      listener({ type: 'state', run: res.state });
    } else if (msg.type === 'start') {
      const res = await linkCheckRuns.start({ tabId, url: msg.url, links: msg.links || [] }, listener);
      if (res.error) listener({ type: 'error', code: res.error });
      else listener({ type: 'state', run: res.state });
    } else if (msg.type === 'cancel') {
      await linkCheckRuns.cancel(tabId);
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => { linkCheckRuns.tabRemoved(tabId); });

// --- Google result pages, collected by click (#45) ---
const SERP_COLLECT_PREFIX = 'serpCollect::';
const SERP_COLLECT_KEEP = 20; // searches kept per browser session

async function serpCollectHandle(req) {
  const key = SBWSerpCollect.collectionKey(req.search);
  if (!key) return { error: 'no-query' };
  const start = Number(new URLSearchParams(String(req.search || '').replace(/^\?/, '')).get('start')) || 0;
  const storeKey = SERP_COLLECT_PREFIX + key;
  const got = await chrome.storage.session.get(storeKey);
  let collection = got[storeKey] || SBWSerpCollect.emptyCollection(key);
  let result = {};

  if (req.op === 'add') {
    result = SBWSerpCollect.addPage(collection, req.page);
    if (!result.error) {
      collection = result.collection;
      await chrome.storage.session.set({ [storeKey]: collection });
      await pruneSerpCollections(storeKey);
    }
  } else if (req.op === 'remove') {
    collection = SBWSerpCollect.removePage(collection, Number(req.start) || 0);
    await chrome.storage.session.set({ [storeKey]: collection });
  } else if (req.op === 'clear') {
    await chrome.storage.session.remove(storeKey);
    collection = SBWSerpCollect.emptyCollection(key);
  }

  const combined = SBWSerpCollect.combine(collection);
  // 1.10.2: `earlierOrganic`, the organic results on the pages before the
  // asking one, for its own Copy results / Export CSV "Absolute position
  // (approx.)".
  return {
    added: result.added, moved: result.moved, error: result.error,
    summary: combined.summary,
    line: SBWSerpCollect.describe(combined.summary),
    earlierOrganic: SBWSerpCollect.earlierOrganic(collection, start),
    rows: req.withRows ? combined.rows : undefined
  };
}

// --- Analyze from a Google results page, in a background tab (1.10.2) ---
const SERP_ACCESS_WINDOW_KEY = 'serpAccessWindow';

async function openSerpAccessPage() {
  const got = await chrome.storage.session.get(SERP_ACCESS_WINDOW_KEY);
  const open = got[SERP_ACCESS_WINDOW_KEY];
  if (typeof open === 'number') {
    try {
      await chrome.windows.update(open, { focused: true });
      return;
    } catch (e) { /* closed since */ }
  }
  const win = await chrome.windows.create({
    url: chrome.runtime.getURL('src/access/access.html'),
    type: 'popup',
    width: 520,
    height: 640,
    focused: true
  });
  await chrome.storage.session.set({ [SERP_ACCESS_WINDOW_KEY]: win.id });
}

// The popup's analysis, run in a tab by its ID: the same files and message,
// the same "can't analyze" words (src/lib/analysis-errors.js).
async function analyzeTabById(tab) {
  const unreadable = SBWAnalysisErrors.unreadablePage(tab.url);
  if (unreadable) throw Object.assign(new Error(unreadable.body), { problem: unreadable });
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ANALYZER_FILES });
  } catch (e) {
    throw Object.assign(new Error('not_scriptable'), { code: 'unreadable' });
  }
  const data = await chrome.tabs.sendMessage(tab.id, { action: 'analyze' });
  if (!data) throw Object.assign(new Error('no_analysis'), { code: 'unreadable' });
  const problem = SBWAnalysisErrors.describe(data);
  if (problem) throw Object.assign(new Error(problem.body), { problem });
  return data;
}

// What the popup does with a fresh analysis: the tab cache (so the popup on
// that tab opens on it), the badge, and the saved capture, synced only with
// an account connected and data collection on (SBW.syncCapture).
async function storeSerpAnalysis(tab, data) {
  tabCache[tab.id] = { url: tab.url, data, timestamp: Date.now() };
  if (data.seoScore) setScoreBadge(tab.id, data.seoScore.grade);
  try {
    const key = await SBW.autoSaveLocal(SBWCaptureStrip.strip(data));
    SBW.syncCapture(key);
  } catch (e) { /* storage quota etc.: the analysis still shows */ }
}

const serpAnalyze = SBWSerpAnalyze.createSerpAnalyze({
  tabs: chrome.tabs,
  windows: chrome.windows,
  storage: chrome.storage.session,
  hasAccess: () => SBWPerms.hasAllUrls().catch(() => false),
  openAccessPage: openSerpAccessPage,
  analyze: analyzeTabById,
  onAnalyzed: storeSerpAnalysis,
  notify: (req, msg) => {
    chrome.tabs.sendMessage(req.serpTabId, Object.assign({ action: 'serpAnalysis', key: req.key }, msg), { frameId: req.frameId })
      .catch(() => {}); // the results page was closed or left
  },
  openPopup: (windowId) => chrome.action.openPopup(typeof windowId === 'number' ? { windowId } : undefined),
  isRedirect: SBWAnalyzeLink.isGoogleRedirect
});

chrome.tabs.onRemoved.addListener((tabId) => { serpAnalyze.tabRemoved(tabId); });

// --- Analyze on Google: the page's checks from its HTML (1.12.0) ---
//
// The worker has no DOMParser. On Chrome and Edge an offscreen document
// (`offscreen`, DOM_PARSER; no install warning, measured) reads the HTML
// with the popup's analyzer; on Firefox the background page has a
// DOMParser and reads it itself. The document closes a minute after its
// last page.
const OFFSCREEN_URL = 'src/offscreen/offscreen.html';
let offscreenCreating = null;
let offscreenTimer = null;

async function ensureOffscreen() {
  const url = chrome.runtime.getURL(OFFSCREEN_URL);
  const contexts = chrome.runtime.getContexts
    ? await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [url] })
    : [];
  if (contexts.length) return;
  if (!offscreenCreating) {
    offscreenCreating = chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['DOM_PARSER'],
      justification: 'Read the HTML of a Google result the user asked to analyze, with the same analyzer as the popup.'
    }).finally(() => { offscreenCreating = null; });
  }
  await offscreenCreating;
}

function closeOffscreenLater() {
  if (offscreenTimer) clearTimeout(offscreenTimer);
  offscreenTimer = setTimeout(() => {
    offscreenTimer = null;
    if (chrome.offscreen && chrome.offscreen.closeDocument) chrome.offscreen.closeDocument().catch(() => {});
  }, 60 * 1000);
}

async function pageRowFromHtml(html, fetchInfo, site) {
  // A read starting keeps the document: the close timer waits for the last.
  if (offscreenTimer) { clearTimeout(offscreenTimer); offscreenTimer = null; }
  if (typeof DOMParser === 'function') {
    return SBWPageRow.fromDocument(SBWPageRow.parse(html, fetchInfo.finalUrl), fetchInfo, site);
  }
  await ensureOffscreen();
  const reply = await chrome.runtime.sendMessage({ target: 'sbw-offscreen', action: 'pageRow', html, fetchInfo, site });
  closeOffscreenLater();
  if (!reply || !reply.row) throw Object.assign(new Error((reply && reply.error) || 'unreadable'), { code: 'unreadable' });
  return reply.row;
}

// While pages are read, `guard` keeps a session rule in place that stops
// the extension's own requests to a local or private address, redirect hops
// included (SBWSerpPageCheck.localBlockRules). `notify` adds `browser`, the
// build's browser's name for the overlay's error words, as the results page's
// content script doesn't load src/lib/browser.js (1.13.6).
const pageCheck = SBWSerpPageCheck.createSerpPageCheck({
  fetchText: SBWSerpPageCheck.fetchText,
  analyze: pageRowFromHtml,
  robots: SBWRobotsAi,
  hasAccess: () => SBWPerms.hasAllUrls().catch(() => false),
  openAccessPage: openSerpAccessPage,
  storage: chrome.storage.session,
  guard: (on) => chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: SBWSerpPageCheck.localBlockRules().map((r) => r.id),
    addRules: on ? SBWSerpPageCheck.localBlockRules() : []
  }),
  notify: (req, msg) => {
    chrome.tabs.sendMessage(req.serpTabId, Object.assign({ action: 'serpPageChecked', key: req.key, browser: SBWBrowser.name }, msg), { frameId: req.frameId })
      .catch(() => {}); // the results page was closed or left
  }
});

// Granted from the access page, or from chrome://extensions while a click
// waited: carry on. The window closed without an answer: tell the page.
chrome.permissions.onAdded.addListener(() => {
  serpAnalyze.accessAnswered(true);
  pageCheck.accessAnswered(true);
});
chrome.windows.onRemoved.addListener(async (windowId) => {
  const got = await chrome.storage.session.get(SERP_ACCESS_WINDOW_KEY);
  if (got[SERP_ACCESS_WINDOW_KEY] !== windowId) return;
  await chrome.storage.session.remove(SERP_ACCESS_WINDOW_KEY);
  serpAnalyze.accessAnswered(false);
  pageCheck.accessAnswered(false);
});

// The Google search hosts the overlay runs on, read from its own
// content_scripts entry, so this list can't drift from the manifest.
const OVERLAY_SEARCH_HOSTS = new Set(
  (chrome.runtime.getManifest().content_scripts || [])
    .flatMap((cs) => cs.matches || [])
    .map((m) => /^https:\/\/([^/]+)\/search\*$/.exec(m))
    .filter(Boolean)
    .map((m) => m[1])
);

function isOverlaySearchUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && OVERLAY_SEARCH_HOSTS.has(u.hostname) && u.pathname === '/search';
  } catch (e) {
    return false;
  }
}

// --- Search Console (1.10.2) ---

// A Search Console row's search: the property's country (`gl`, from
// src/lib/gsc-inject.js propertyCountry) when it has one, and
// personalisation off, so the results are closer to what the report counts.
// Built by src/lib/private-search.js (1.17.0), with no language: q, gl, pws=0.
function gscSearchUrl(query, gl) {
  return SBWPrivateSearch.googleSearchUrl(query, { gl });
}

// 1.21.0: Bing Webmaster Tools' keyword rows ask for Bing (src/content/bing-queries.js).
function rowSearchUrl(request, query) {
  return request.engine === 'bing' ? SBWPrivateSearch.bingSearchUrl(query) : gscSearchUrl(query, request.gl);
}

// Search Console switches report tabs with history.pushState. The content
// script's own patch of pushState never fired: it ran in the isolated world,
// where the page's calls don't reach it. The navigation API sees them
// (`webNavigation`, already in the manifest), so the worker tells the page.
// 1.13.8: `pathContains`, so a second Google account's /u/1/search-console
// is followed too.
chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
  chrome.tabs.sendMessage(details.tabId, { action: 'gscNavigated', url: details.url }, { frameId: details.frameId })
    .catch(() => {}); // no runner in that frame
}, { url: [{ hostEquals: 'search.google.com', pathContains: '/search-console' }] });

// 1.13.8 (#158): Search Console tabs open across an install or an update get
// the row icons without a reload (src/lib/gsc-tabs.js).
chrome.runtime.onInstalled.addListener((details) => {
  if (details && details.reason === 'chrome_update') return;
  SBWGscTabs.injectOpenTabs(chrome).catch(() => {});
});

async function pruneSerpCollections(keep) {
  const all = await chrome.storage.session.get(null);
  const entries = Object.entries(all).filter(([k]) => k.startsWith(SERP_COLLECT_PREFIX) && k !== keep)
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
  const stale = entries.slice(SERP_COLLECT_KEEP - 1).map(([k]) => k);
  if (stale.length) await chrome.storage.session.remove(stale);
}

// --- Full-page proof: one capture per tab, outliving the popup (#48) ---
//
// The Citations tab opens a `fullpage-proof` port and posts:
//   { type: 'attach', tabId, url }            what's there for this page?
//   { type: 'start', tabId, windowId, url }   the SCREENSHOT tile
//   { type: 'cancel', tabId }                 Cancel, or ✕ on a result
//   { type: 'downloaded', tabId }             the download link was clicked
// and gets { type: 'state', run } (null when nothing exists for the page),
// then 'progress' / 'done' / 'error' / 'cancelled'. Runs live in
// SBWFullPageRuns (src/lib/fullpage-runs.js); the finished image in
// SBWProofStore (src/lib/proof-store.js). Until 1.7.8 the loop ran in the
// popup and died with it.
//
// Captures use the tab's activeTab grant from the popup's toolbar click, the
// same grant the popup's own capture used; nothing here asks for more.
const fullPageRuns = SBWFullPageRuns.createRunner({
  capture: ({ tabId, windowId, signal, onProgress, onEncoding }) => SBWFullPageCapture.captureFullPage({
    tabId,
    windowId,
    inject: () => chrome.scripting.executeScript({ target: { tabId }, files: ['src/content/page-scroller.js'] }),
    send: msg => chrome.tabs.sendMessage(tabId, msg),
    capture: wid => chrome.tabs.captureVisibleTab(wid, { format: 'png' }),
    getActiveTabId: async wid => {
      const [active] = await chrome.tabs.query({ active: true, windowId: wid });
      return active ? active.id : null;
    },
    draw: SBWFullPageCapture.offscreenDrawer(),
    onProgress,
    onEncoding,
    signal
  }),
  proofs: SBWProofStore,
  storage: chrome.storage.session
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'fullpage-proof') return;

  let tabId = null;
  let connected = true;
  const listener = (msg) => { if (connected) port.postMessage(msg); };

  port.onDisconnect.addListener(() => {
    // The popup closed. The capture keeps going (#48); stop sending to this port.
    connected = false;
    if (tabId !== null) fullPageRuns.detach(tabId, listener);
  });

  port.onMessage.addListener(async (msg) => {
    if (!msg || typeof msg.tabId !== 'number') return;
    if (tabId !== null && tabId !== msg.tabId) fullPageRuns.detach(tabId, listener);
    tabId = msg.tabId;

    if (msg.type === 'attach') {
      const res = await fullPageRuns.attach({ tabId, url: msg.url }, listener);
      listener({ type: 'state', run: res.state });
    } else if (msg.type === 'start') {
      const res = await fullPageRuns.start({ tabId, windowId: msg.windowId, url: msg.url }, listener);
      listener({ type: 'state', run: res.state });
    } else if (msg.type === 'cancel') {
      await fullPageRuns.cancel(tabId);
    } else if (msg.type === 'downloaded') {
      await fullPageRuns.markDownloaded(tabId);
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => { fullPageRuns.tabRemoved(tabId); });
// chrome.storage.session starts empty with the browser and after an update,
// so no proof left in IndexedDB can be reached again: clear them.
chrome.runtime.onStartup.addListener(() => { SBWProofStore.clear().catch(() => {}); });
chrome.runtime.onInstalled.addListener(() => { SBWProofStore.clear().catch(() => {}); });

// --- Redirect tracer: webRequest/webNavigation → Indexability panel (Task 2) ---
//
// Observing another origin's response headers and Location hops needs the
// same optional <all_urls> host permission the link checker gates on
// (SBWPerms) — webRequest/webNavigation see nothing without it. This block
// never requests that permission itself; it only tracks whether the grant
// is currently there.
//
// Ruling I-1: the four listeners below are registered UNCONDITIONALLY and
// SYNCHRONOUSLY at worker top level, not after an `await SBWPerms.hasAllUrls()`
// — a listener added after an await can miss events that fire in the gap
// between the worker waking up and that await resolving. Instead, a
// module-level gate (`allUrlsGate`) runs every handler body only with the
// grant; while the grant check is still out (the worker just woke) it holds
// them, in order, rather than dropping them (1.13.8). This is belt-and-braces (webRequest/
// webNavigation already deliver nothing without the host permission), but it
// means a grant that lands mid-session via permissions.onAdded starts being
// observed on the very next event, with nothing to (re)register, and a
// revoked grant (permissions.onRemoved) stops observing immediately.
const REDIRECTS_MAX_EVENTS = 25;
const TRACE_TIMEOUT_MS = 20000;

// 1.13.8: a gate, not a flag that started false, so the events of the
// navigation that woke the worker wait for the grant check instead of being
// dropped (src/lib/perms.js createGrantGate).
const allUrlsGate = SBWPerms.createGrantGate();

const lastMainFrameRequestId = {}; // tabId -> requestId, so a duplicate onBeforeRequest call for the same navigation can't wipe a buffer mid-capture

// Per-tab buffer: a module-level Map is the source of truth — instant to
// read/write and immune to the read-modify-write races a bare
// chrome.storage.session.get()-then-set() has under overlapping calls.
// chrome.storage.session is a mirror only, kept up to date through a single
// promise chain (`writeQueue`) so mirror writes land in the order they were
// queued instead of racing each other. Reads prefer the Map; only a worker
// restart (Map empty for that tab) falls back to reading the mirror.
const redirectBuffers = new Map(); // tabId -> events[]
let writeQueue = Promise.resolve();

function redirectsKey(tabId) {
  return `redirects:${tabId}`;
}

async function readRedirectBuffer(tabId) {
  if (redirectBuffers.has(tabId)) return redirectBuffers.get(tabId);
  const key = redirectsKey(tabId);
  const stored = await chrome.storage.session.get(key);
  const entry = stored && stored[key];
  const events = (entry && Array.isArray(entry.events)) ? entry.events : [];
  redirectBuffers.set(tabId, events);
  return events;
}

function queueBufferWrite(tabId, events) {
  const key = redirectsKey(tabId);
  writeQueue = writeQueue
    .then(() => chrome.storage.session.set({ [key]: { events, updatedAt: Date.now() } }))
    .catch(() => { /* a failed mirror write must not wedge the queue for later tabs */ });
  return writeQueue;
}

function appendRedirectEvent(tabId, event) {
  if (tabId === undefined || tabId === null || tabId < 0) return; // -1 = not a real tab (prerender/service worker requests)
  const events = (redirectBuffers.get(tabId) || []).concat([event]).slice(-REDIRECTS_MAX_EVENTS);
  redirectBuffers.set(tabId, events);
  queueBufferWrite(tabId, events);
}

function resetRedirectBuffer(tabId) {
  if (tabId === undefined || tabId === null || tabId < 0) return;
  redirectBuffers.set(tabId, []);
  queueBufferWrite(tabId, []);
}

function clearRedirectBuffer(tabId) {
  redirectBuffers.delete(tabId);
  delete lastMainFrameRequestId[tabId];
  chrome.storage.session.remove(redirectsKey(tabId));
}

// permissions.onRemoved (below): a revoked grant should leave nothing
// behind for any tab, not just the active one, so this sweeps every
// `redirects:*` key rather than the single current tab's.
function clearAllRedirectBuffers() {
  redirectBuffers.clear();
  chrome.storage.session.get(null, (items) => {
    const keys = Object.keys(items || {}).filter(k => k.startsWith('redirects:'));
    if (keys.length) chrome.storage.session.remove(keys);
  });
}

const REDIRECT_FILTER = { urls: ['<all_urls>'], types: ['main_frame'] };

chrome.webRequest.onBeforeRequest.addListener((details) => allUrlsGate.run(() => {
  const tabId = details.tabId;
  if (tabId < 0) return;
  if (lastMainFrameRequestId[tabId] === details.requestId) return;
  lastMainFrameRequestId[tabId] = details.requestId;
  resetRedirectBuffer(tabId);
}), REDIRECT_FILTER);

chrome.webRequest.onBeforeRedirect.addListener((details) => allUrlsGate.run(() => {
  appendRedirectEvent(details.tabId, {
    kind: 'redirect',
    url: details.url,
    statusCode: details.statusCode,
    location: details.redirectUrl,
    headers: SBWRedirects.pickHeaders(details.responseHeaders)
  });
}), REDIRECT_FILTER, ['responseHeaders']);

// Only the statuses a browser actually auto-follows are "hops" captured by
// onBeforeRedirect above (301/302/303/307/308). 304 Not Modified, and the
// rarely-seen 300/305, are terminal responses the browser hands back as-is
// — they must land here as the chain's final entry, not be swallowed by a
// blanket "3xx" check.
const BROWSER_FOLLOWED_REDIRECTS = [301, 302, 303, 307, 308];

chrome.webRequest.onHeadersReceived.addListener((details) => allUrlsGate.run(() => {
  if (BROWSER_FOLLOWED_REDIRECTS.includes(details.statusCode)) return;
  appendRedirectEvent(details.tabId, {
    kind: 'response',
    url: details.url,
    statusCode: details.statusCode,
    headers: SBWRedirects.pickHeaders(details.responseHeaders)
  });
}), REDIRECT_FILTER, ['responseHeaders']);

// 1.15.1: the worker's own requests (no tab), for the watch above probeLink:
// which of them a redirect took to a Google search address.
chrome.webRequest.onBeforeRedirect.addListener((details) => allUrlsGate.run(() => {
  googleHops.onRedirect(details);
}), { urls: ['<all_urls>'], types: ['xmlhttprequest'] });

chrome.webNavigation.onCommitted.addListener((details) => allUrlsGate.run(() => {
  if (details.frameId !== 0) return;
  if (Array.isArray(details.transitionQualifiers) && details.transitionQualifiers.includes('client_redirect')) {
    appendRedirectEvent(details.tabId, { kind: 'client_redirect', url: details.url });
  }
}));

chrome.permissions.onAdded.addListener((perms) => {
  if (perms && Array.isArray(perms.origins) && perms.origins.includes('<all_urls>')) {
    allUrlsGate.set(true);
  }
});

chrome.permissions.onRemoved.addListener((perms) => {
  if (perms && Array.isArray(perms.origins) && perms.origins.includes('<all_urls>')) {
    allUrlsGate.set(false);
    clearAllRedirectBuffers();
    // clearAllUaRules (Task 4, defined near the UA-switcher block below —
    // hoisted, so its physical position doesn't matter here) — a revoked
    // grant means every active "View as" rule stops actually being able to
    // rewrite anything, so it must not go on claiming UA OVERRIDE ACTIVE.
    clearAllUaRules();
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getRedirectChain') {
    (async () => {
      const events = await readRedirectBuffer(request.tabId);
      if (!events.length) {
        sendResponse({ chain: null });
        return;
      }
      sendResponse({ chain: SBWRedirects.chainSummary(events), events });
    })();
    return true;
  }

  if (request.action === 'traceUrl') {
    (async () => {
      const url = request.url;
      if (!/^https?:\/\//i.test(url || '')) {
        sendResponse({ error: 'invalid_url' });
        return;
      }

      const allowed = await SBWPerms.hasAllUrls();
      if (!allowed) {
        sendResponse({ error: 'no_permission' });
        return;
      }

      let newTab;
      try {
        newTab = await chrome.tabs.create({ url, active: false });
      } catch (e) {
        sendResponse({ error: 'tab_open_failed' });
        return;
      }
      const tabId = newTab.id;
      // No explicit reset here (item 3 of the fix round): the new tab's own
      // first navigation fires onBeforeRequest with a requestId this tab has
      // never seen, which resets its buffer on its own. An explicit reset
      // right here raced that natural one — whichever ran last could wipe a
      // redirect event the other had just appended.

      await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          chrome.webNavigation.onCompleted.removeListener(onCompleted);
          chrome.tabs.onRemoved.removeListener(onRemoved);
          resolve();
        };
        const timer = setTimeout(finish, TRACE_TIMEOUT_MS);
        function onCompleted(details) {
          if (details.tabId === tabId && details.frameId === 0) finish();
        }
        // The traced tab can disappear before it finishes loading (closed by
        // the user, a policy block, a crash) — without this, a closed tab
        // would sit waiting for the full 20s timeout instead of resolving
        // the moment there's nothing left to wait for.
        function onRemoved(removedTabId) {
          if (removedTabId === tabId) finish();
        }
        chrome.webNavigation.onCompleted.addListener(onCompleted);
        chrome.tabs.onRemoved.addListener(onRemoved);
      });

      let events = [];
      try {
        events = await readRedirectBuffer(tabId);
      } finally {
        // Close the tab and drop its buffer even if the read above throws —
        // an open background tab or a leaked buffer entry must not outlive
        // a failed read.
        try { await chrome.tabs.remove(tabId); } catch (e) { /* tab already gone */ }
        clearRedirectBuffer(tabId);
      }

      sendResponse({ chain: SBWRedirects.chainSummary(events), events });
    })();
    return true;
  }
});

// --- Hreflang return-tag check (Task 3) ---
//
// User-initiated only — the popup's "Check return tags (N)" button, never
// automatic. Gated on the same optional <all_urls> permission as the link
// checker and redirect tracer (SBWPerms.hasAllUrls()); this never requests
// it itself. Fetches each candidate alternate URL (deduped, capped at 50),
// reading at most 256 KB of the body via a streamed reader so a huge page
// can't be dragged in whole, then hands the raw HTML + Link header off to
// SBWHreflang for parsing — this file owns only the network I/O.
const HREFLANG_TIMEOUT_MS = 10000;
const HREFLANG_MAX_BYTES = 256 * 1024;
const HREFLANG_MAX_URLS = 50;
const HREFLANG_PER_HOST = 2;
const HREFLANG_GLOBAL = 4;

// Reads at most `maxBytes` of `res`'s body via its ReadableStream reader,
// then cancels the stream — the rest of a large response is never pulled
// over the wire into memory. The final chunk is sliced down to exactly the
// remaining budget (rather than appending it whole) so `received` — and the
// returned text — never overshoots `maxBytes`; without that, one oversized
// read landing right at the cap could push the total past it. Falls back to
// res.text() (whole body) only if this environment's Response has no
// streaming body reader (not expected in a real Chrome service worker, kept
// for robustness).
//
// Returns { text, truncated } — `truncated` is true exactly when the read
// stopped because `received` hit `maxBytes`, not because the body actually
// ended (`done`). Both current callers (fetchHreflangAlternate below, and
// the fetchRawHtml handler further down) surface this so a comparison built
// on a cut-off response can say so instead of silently treating a partial
// document as the whole page.
async function readCappedBody(res, maxBytes) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    try {
      const text = await res.text();
      return { text, truncated: text.length >= maxBytes };
    } catch (e) {
      return { text: '', truncated: false };
    }
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  try {
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      let chunk = value;
      if (received + chunk.byteLength > maxBytes) {
        chunk = chunk.slice(0, maxBytes - received);
      }
      received += chunk.byteLength;
      text += decoder.decode(chunk, { stream: true });
    }
  } finally {
    try { reader.cancel(); } catch (e) { /* already drained/closed */ }
  }
  return { text, truncated: received >= maxBytes };
}

// One GET, capped/timed exactly like probeLink() above but reading (a
// bounded amount of) the body, since this check needs the alternate's own
// declared hreflang set, not just a status code.
//
// The fetch itself and the body read are in separate try/catches: if the
// fetch throws (DNS failure, connection refused, the 10s abort firing before
// headers ever arrive), there's genuinely no response — status 0 is honest.
// But if headers DID arrive and only the body read aborts partway through
// (a slow/large response hitting the same AbortController on a big page),
// collapsing that to status 0 would misreport a real, known status as
// unreachable. That case keeps the real `res.status` and flags
// `bodyTruncated: true` instead — whatever <link>/Link-header entries were
// found in the partial body are still used, just possibly incomplete.
async function fetchHreflangAlternate(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HREFLANG_TIMEOUT_MS);
  let res;
  try {
    // ownFetch (above probeLink) refuses a Google search address: it reads
    // as an alternate that could not be reached, and nothing is sent.
    res = await ownFetch(url, { method: 'GET', credentials: 'omit', cache: 'no-store', signal: controller.signal });
  } catch (e) {
    clearTimeout(timer);
    return { url, finalUrl: url, status: 0, entries: [], linkHeaderEntries: [] };
  }

  let html = '';
  let bodyTruncated = false;
  try {
    const capped = await readCappedBody(res, HREFLANG_MAX_BYTES);
    html = capped.text;
    // A body cut off by the 256 KB cap is just as much "possibly
    // incomplete" as one cut off by a read error below — both feed the
    // same bodyTruncated flag on the result.
    if (capped.truncated) bodyTruncated = true;
  } catch (e) {
    bodyTruncated = true;
  }
  clearTimeout(timer);

  const finalUrl = res.url || url;
  const entries = SBWHreflang.extractHreflangFromHtml(html, finalUrl);
  const linkHeaderValue = (typeof res.headers.get === 'function') ? res.headers.get('link') : null;
  const linkHeaderEntries = (SBWRedirects.parseLinkHeader(linkHeaderValue) || [])
    .filter(e => (e.rel || '').toLowerCase().split(/\s+/).includes('alternate') && e.hreflang);

  const result = { url, finalUrl, status: res.status, entries, linkHeaderEntries };
  // 1.13.8: can the alternate be indexed? Its robots and googlebot metas,
  // its X-Robots-Tag and its canonical (src/lib/hreflang.js).
  const signals = SBWHreflang.extractIndexSignalsFromHtml(html, finalUrl);
  const xrt = (typeof res.headers.get === 'function') ? res.headers.get('x-robots-tag') : null;
  if (xrt && SBWRedirects.parseXRobotsTag(xrt).noindex) { result.noindex = true; result.noindexSource = 'x-robots-tag'; }
  else if (signals.noindex) { result.noindex = true; result.noindexSource = signals.noindexSource; }
  if (signals.canonical) result.canonical = signals.canonical;
  if (bodyTruncated) result.bodyTruncated = true;
  return result;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'checkHreflangAlternates') {
    (async () => {
      const allowed = await SBWPerms.hasAllUrls();
      if (!allowed) {
        sendResponse({ error: 'no_permission' });
        return;
      }

      const urls = Array.from(new Set((request.urls || []).filter(Boolean))).slice(0, HREFLANG_MAX_URLS);
      if (!urls.length) {
        sendResponse({ fetched: [] });
        return;
      }

      const queue = urls.map(u => ({ url: u }));
      const inflightByHost = {};
      const fetched = [];
      let doneCount = 0;

      await new Promise((resolve) => {
        function pump() {
          let next;
          while ((next = SBWLinkCheck.pickNext(queue, inflightByHost, { perHost: HREFLANG_PER_HOST, global: HREFLANG_GLOBAL }))) {
            queue.splice(queue.indexOf(next), 1);
            runOne(next);
          }
          const inflightTotal = Object.values(inflightByHost).reduce((a, b) => a + b, 0);
          if (SBWLinkCheck.isComplete(doneCount, urls.length, inflightTotal)) resolve();
        }

        async function runOne(item) {
          const host = SBWLinkCheck.hostKey(item.url);
          inflightByHost[host] = (inflightByHost[host] || 0) + 1;

          const result = await fetchHreflangAlternate(item.url);

          inflightByHost[host] -= 1;
          if (inflightByHost[host] <= 0) delete inflightByHost[host];
          fetched.push(result);
          doneCount += 1;
          pump();
        }

        pump();
      });

      sendResponse({ fetched });
    })();
    return true;
  }
});

// --- Raw-HTML fetch: HTML vs rendered DOM diff (Task 4) ---
//
// User-initiated only — the popup's "Compare raw HTML with rendered DOM"
// button. Gated on the same optional <all_urls> permission as every other
// third-party fetch in this file. This handler only fetches and returns the
// raw bytes/status; SBWHtmlDiff.summarizeHtml/summarizeDom/diffSummaries
// (src/lib/html-diff.js) run in the popup, which already holds the
// rendered-DOM analysis (pageData) this handler never sees.
//
// `userAgent` is accepted on the message but not used to set a header here
// — a fetch() issued from a service worker cannot override its own
// User-Agent (Chrome treats it as a forbidden header on outgoing fetches,
// same as XHR). When a UA-switch DNR session rule (below) is active for the
// tab this fetch is standing in for, Chrome rewrites the User-Agent header
// on every request FROM THAT TAB at the network layer, before this fetch
// (issued from the extension's own worker context, not the tab) would ever
// be affected by it anyway — so there is deliberately no code path here
// that reads `userAgent` and sets a header from it. The field only documents
// that intent for a future reader wondering where it went.
const RAW_HTML_TIMEOUT_MS = 10000;
const RAW_HTML_MAX_BYTES = 1024 * 1024;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'fetchRawHtml') {
    (async () => {
      const allowed = await SBWPerms.hasAllUrls();
      if (!allowed) {
        sendResponse({ error: 'no_permission' });
        return;
      }

      const url = request.url;
      if (!/^https?:\/\//i.test(url || '')) {
        sendResponse({ error: 'invalid_url' });
        return;
      }

      // 1.15.1: a Google search page is never fetched (ownFetch, above
      // probeLink); the panel says so.
      if (SBWLinkCheck.isGoogleSearch(url)) {
        sendResponse({ error: 'google_search' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), RAW_HTML_TIMEOUT_MS);
      let res;
      try {
        res = await ownFetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'follow', signal: controller.signal });
      } catch (e) {
        clearTimeout(timer);
        sendResponse({ error: e && e.name === 'AbortError' ? 'timeout' : 'network' });
        return;
      }

      // readCappedBody is defined below (Task 3's hreflang block) but is a
      // hoisted function declaration, so its physical position in the file
      // doesn't matter — reused as-is rather than duplicating a second
      // streamed-body reader with the same 1 MB-vs-256 KB-shaped logic.
      let html = '';
      let truncated = false;
      try {
        const capped = await readCappedBody(res, RAW_HTML_MAX_BYTES);
        html = capped.text;
        truncated = capped.truncated;
      } catch (e) {
        // A partial body (the abort firing mid-read, after headers already
        // arrived) is still useful to diff against — fall through with
        // whatever was read rather than discarding it. Not marked
        // `truncated` here: that flag means specifically "the 1 MB cap cut
        // this off", not "something else went wrong reading it" — the popup
        // (src/popup/render-check.js) still has the partial html to work
        // with either way.
      }
      clearTimeout(timer);

      // `truncated` lets SBWHtmlDiff.summarizeHtml/diffSummaries (via the
      // popup) avoid claiming 'js-rendered' off a comparison built on a
      // response that got cut off before the real end of the document.
      sendResponse({ status: res.status, finalUrl: res.url || url, html, truncated });
    })();
    return true;
  }
});

// --- User-agent switcher: DNR session rules (Task 4) ---
//
// "View as" in the Rendering section. User-initiated only (changing the
// popup's select) — this never arms itself and never persists past the
// browser session: chrome.declarativeNetRequest SESSION rules are already
// scoped to the current browser session, and the tab-close listener below
// removes a tab's rule (and its chrome.storage.session mirror) the moment
// that tab closes, rather than waiting for the session to end on its own.
// Rewriting the User-Agent header needs the optional <all_urls> permission
// the same way every other fetch/observe feature in this file does — a
// declarativeNetRequestWithHostAccess modifyHeaders rule only actually
// takes effect on hosts the extension currently has host access to.
const uaPresetForTab = new Map(); // tabId -> presetId, mirrored to chrome.storage.session so a worker restart can recover it

function uaStorageKey(tabId) {
  return `ua:${tabId}`;
}

async function setUserAgentForTab(tabId, presetId) {
  const preset = SBWUaSwitch.presetById(presetId);
  const ruleId = SBWUaSwitch.ruleIdForTab(tabId);
  // 1.15.1: the tab's User-Agent rule goes in with the rule that keeps every
  // such rule off Google's hosts (src/lib/ua-switch.js), in one call, so the
  // first is never in force without the second. That one stays when a tab
  // goes back to Default: other tabs may need it, and by itself it changes
  // nothing.
  const addRules = preset && preset.ua ? SBWUaSwitch.rulesFor(tabId, preset.ua) : [];
  const removeRuleIds = addRules.length ? [ruleId, SBWUaSwitch.GOOGLE_ALLOW_RULE_ID] : [ruleId];

  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules });

  if (preset && preset.ua) {
    uaPresetForTab.set(tabId, preset.id);
    await chrome.storage.session.set({ [uaStorageKey(tabId)]: preset.id });
    return preset.id;
  }
  uaPresetForTab.delete(tabId);
  await chrome.storage.session.remove(uaStorageKey(tabId));
  return 'default';
}

async function getUserAgentForTab(tabId) {
  if (uaPresetForTab.has(tabId)) return uaPresetForTab.get(tabId);
  const key = uaStorageKey(tabId);
  const stored = await chrome.storage.session.get(key);
  const presetId = stored && stored[key];
  if (presetId) uaPresetForTab.set(tabId, presetId);
  return presetId || 'default';
}

async function clearUserAgentForTab(tabId) {
  const ruleId = SBWUaSwitch.ruleIdForTab(tabId);
  try {
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [ruleId] });
  } catch (e) { /* rule already gone, or DNR unavailable in this context */ }
  uaPresetForTab.delete(tabId);
  chrome.storage.session.remove(uaStorageKey(tabId));
}

// permissions.onRemoved (wired further up the file, in the same top-level
// listener the redirect tracer's clearAllRedirectBuffers() uses — a regular
// function declaration hoists, so the call site coming first in the file
// than this definition is fine): a revoked <all_urls>
// grant means every active UA-override rule can no longer actually rewrite
// anything (declarativeNetRequestWithHostAccess's modifyHeaders only takes
// effect on hosts the extension currently has host access to), so it must
// not go on claiming "UA OVERRIDE ACTIVE" in the popup badge — every tab's
// rule and its chrome.storage.session mirror are cleared at once, not just
// the current tab's.
function clearAllUaRules() {
  const ruleIds = Array.from(uaPresetForTab.keys()).map(id => SBWUaSwitch.ruleIdForTab(id));
  uaPresetForTab.clear();
  if (ruleIds.length) {
    chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ruleIds }).catch(() => {});
  }
  chrome.storage.session.get(null, (items) => {
    const keys = Object.keys(items || {}).filter(k => k.startsWith('ua:'));
    if (keys.length) chrome.storage.session.remove(keys);
  });
}

// A tab closing while a UA override is active must not leave an orphaned
// session rule keyed to a tabId Chrome could someday reuse.
chrome.tabs.onRemoved.addListener((tabId) => {
  clearUserAgentForTab(tabId);
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'setUserAgent') {
    (async () => {
      const tabId = request.tabId;
      // Number.isInteger + non-negative — see SBWUaSwitch.isValidTabId's
      // comment: a DNR rule id / condition.tabIds entry must be a real
      // Chrome tab id, and the old `undefined`/`null`-only check let
      // through anything else (a string, a float, -1) that would only fail
      // much later inside declarativeNetRequest.updateSessionRules.
      if (!SBWUaSwitch.isValidTabId(tabId)) {
        sendResponse({ error: 'invalid_tab' });
        return;
      }

      // Switching back to Default never needs the permission check — it
      // only ever removes a rule, it can't rewrite a header without host
      // access it may no longer have (e.g. revoked mid-session).
      if (request.presetId !== 'default') {
        const allowed = await SBWPerms.hasAllUrls();
        if (!allowed) {
          sendResponse({ error: 'no_permission' });
          return;
        }
      }

      let appliedPresetId;
      try {
        appliedPresetId = await setUserAgentForTab(tabId, request.presetId);
      } catch (e) {
        sendResponse({ error: 'dnr_failed' });
        return;
      }

      // The tab can have closed in the moment between the click and this
      // reload call (a slow DNR round-trip, a fast user) — chrome.tabs.reload
      // rejects for a tabId that no longer exists, and that must not surface
      // as an unhandled promise rejection in the worker.
      delete tabCache[tabId]; // #93: the next analysis must see the new user agent
      chrome.tabs.reload(tabId).catch(() => {});
      sendResponse({ ok: true, presetId: appliedPresetId });
    })();
    return true;
  }

  if (request.action === 'getUserAgent') {
    (async () => {
      const tabId = request.tabId;
      if (tabId === undefined || tabId === null) {
        sendResponse({ presetId: 'default' });
        return;
      }
      sendResponse({ presetId: await getUserAgentForTab(tabId) });
    })();
    return true;
  }
});

// --- seobandwagon.com's messages: the dashboard's "connect" flow and the
// welcome page's checks. They arrive two ways, both answered by
// answerSiteMessage(), so the answers can't drift apart:
//   - by ID over externally_connectable (chrome.runtime.sendMessage with the
//     Chrome Web Store item's ID), as since 1.5.0;
//   - through the Connect bridge (src/content/site-bridge.js, 1.13.6), which
//     needs no ID, so it also works in the Edge build, whose ID Microsoft
//     assigns.
// `message` is { type: 'ping' | 'connect' | 'status', apiKey? }. 'status'
// (1.23.0) answers { ok, version, linked, email? } from what is stored, with
// no request (SBWSiteConnect.statusAnswer).
// 1.17.0: or { type: 'openPrivateSearch', engine: 'google' | 'bing', query,
// gl?, hl? }, the rank tracker's private-window icon.
function answerSiteMessage(message, sendResponse) {
  if (!message || typeof message !== 'object') {
    sendResponse({ ok: false });
    return false;
  }

  if (message.type === 'ping') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return true;
  }

  if (message.type === 'status') {
    const version = chrome.runtime.getManifest().version;
    (async () => {
      const [hasKey, stored] = await Promise.all([
        SBW.hasApiKey(),
        chrome.storage.local.get(['sbwKeyStatus', 'sbwUser'])
      ]);
      return SBWSiteConnect.statusAnswer({
        version, hasKey, keyStatus: stored.sbwKeyStatus, user: stored.sbwUser && stored.sbwUser.data
      });
    })().then(sendResponse, () => sendResponse({ ok: true, version, linked: false }));
    return true;
  }

  if (message.type === 'connect') {
    const apiKey = message.apiKey;
    if (!SBWSiteConnect.isKeyFormat(apiKey)) {
      sendResponse({ ok: false, error: 'Invalid API key format' });
      return true;
    }
    startConnect(apiKey, sendResponse);
    return true;
  }

  // The rank tracker's keyword in a private window (1.17.0). The address is
  // built from engine, query, gl and hl alone (src/lib/private-search.js):
  // { ok: false } and no window for anything else; if the browser refuses a
  // private window, a normal one and the switch that allows them.
  if (message.type === 'openPrivateSearch') {
    SBWPrivateSearch.openSiteSearch(chrome, message, SBWBrowser.privateSwitches, sendResponse);
    return true;
  }

  sendResponse({ ok: false });
  return false;
}

// --- The account's own sites (1.16.0) ---
// One /v1/me at a time however many results pages ask at once, and none
// for five minutes after one failed (a refused key, a rate limit, offline),
// so a run of searches never becomes a run of requests.
let accountSitesAsking = null;
let accountSitesFailedAt = 0;
const ACCOUNT_SITES_RETRY_MS = 5 * 60 * 1000;

async function refreshAccountSites() {
  const { sbwUser } = await chrome.storage.local.get('sbwUser');
  const cached = SBWSerpSettings.accountSitesOf(sbwUser && sbwUser.data);
  if (!SBWSerpSettings.accountSitesStale(sbwUser, Date.now())) return { ok: true, sites: cached };
  if (!(await SBW.hasApiKey()) || !(await SBW.isDataCollectionEnabled())) return { ok: true, sites: cached };
  if (Date.now() - accountSitesFailedAt < ACCOUNT_SITES_RETRY_MS) return { ok: false, sites: cached };
  if (!accountSitesAsking) {
    accountSitesAsking = (async () => {
      const res = await SBW.verifyKey();
      if (!res.ok) { accountSitesFailedAt = Date.now(); return { ok: false, sites: cached }; }
      await chrome.storage.local.set({ sbwUser: { data: res.data, at: Date.now() } });
      return { ok: true, sites: SBWSerpSettings.accountSitesOf(res.data) };
    })().finally(() => { accountSitesAsking = null; });
  }
  return accountSitesAsking;
}

// --- Connect asks the person (1.13.7, src/lib/site-connect.js) ---
// The candidate is checked with /v1/me without being stored. The stored
// key's own account is read fresh, not from sbwUser, which content scripts
// can write. The same account is stored at once; anything else waits for the
// person's Connect in src/connect/connect.html. The site gets its answer
// within SBWSiteConnect.ANSWER_WITHIN_MS whichever way it goes.
const connectWaiters = new Map(); // pending id -> { answer, timer }

function answerConnectWaiter(id, response) {
  const waiter = connectWaiters.get(id);
  if (!waiter) return;
  connectWaiters.delete(id);
  clearTimeout(waiter.timer);
  try { waiter.answer(response); } catch (e) { /* the site stopped waiting */ }
}

async function readConnectPending() {
  const got = await chrome.storage.session.get(SBWSiteConnect.PENDING_KEY);
  return got[SBWSiteConnect.PENDING_KEY] || null;
}

async function dropConnectPending(pending, response) {
  await chrome.storage.session.remove(SBWSiteConnect.PENDING_KEY);
  if (pending) answerConnectWaiter(pending.id, response);
}

// Stores a checked key, as Connect did before 1.13.7: the old account's
// caches go first, then the key, then its own /v1/me answer, which also
// marks it valid and resends captures an old key was refused for.
async function commitConnectKey(apiKey) {
  const prior = await chrome.storage.sync.get({ apiKey: '' });
  connectingKey = apiKey;
  try {
    await SBW.clearAccountCaches();
    await chrome.storage.sync.set({ apiKey });
    const res = await SBW.verifyKey();
    if (res.ok) {
      await chrome.storage.local.set({ sbwUser: { data: res.data, at: Date.now() } });
      SBW.drainPendingCaptures({ max: 20 });
      return { ok: true, email: res.data?.email };
    }
    await chrome.storage.sync.set({ apiKey: prior.apiKey });
    await SBW.clearAccountCaches();
    return { ok: false, error: res.data?.error || res.code };
  } finally {
    connectingKey = null;
  }
}

async function startConnect(apiKey, sendResponse) {
  const startedAt = Date.now();
  try {
    const candidate = await SBW.checkKey(apiKey);
    if (!candidate.ok) {
      sendResponse({ ok: false, error: candidate.data?.error || candidate.code });
      return;
    }
    const { apiKey: storedKey } = await chrome.storage.sync.get({ apiKey: '' });
    let storedMe = null;
    if (storedKey && storedKey !== apiKey) {
      const stored = await SBW.checkKey(storedKey);
      if (stored.ok) storedMe = stored.data;
    }
    const plan = SBWSiteConnect.connectPlan({ storedKey, storedMe, candidate: apiKey, candidateMe: candidate.data });
    if (plan === 'keep') {
      sendResponse({ ok: true, email: candidate.data?.email });
      return;
    }
    if (plan === 'store') {
      sendResponse(await commitConnectKey(apiKey));
      return;
    }

    // Ask. One request at a time: while one waits, a new connect brings its
    // window forward and is refused, so a page can't keep reopening the
    // question (each opening re-arms its buttons, connect.js). A request
    // whose window is gone, or that expired, is dropped first.
    const earlier = await readConnectPending();
    if (earlier) {
      let open = false;
      if (!SBWSiteConnect.isExpired(earlier, Date.now()) && typeof earlier.windowId === 'number') {
        open = await chrome.windows.update(earlier.windowId, { focused: true }).then(() => true, () => false);
      }
      if (open) {
        sendResponse({ ok: false, pending: true, error: 'A connect request is already waiting in the SEO Bandwagon window' });
        return;
      }
      await dropConnectPending(earlier, { ok: false, error: 'The connect request expired' });
    }
    const id = `${startedAt.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const pending = SBWSiteConnect.pendingRecord({ id, candidate: apiKey, candidateMe: candidate.data, storedKey, storedMe, now: Date.now() });
    await chrome.storage.session.set({ [SBWSiteConnect.PENDING_KEY]: pending });
    connectWaiters.set(id, {
      answer: sendResponse,
      timer: setTimeout(() => answerConnectWaiter(id, {
        ok: false,
        pending: true,
        error: 'Approve the connection in the SEO Bandwagon window'
      }), SBWSiteConnect.answerDelay(startedAt, Date.now()))
    });
    const win = await chrome.windows.create({
      url: chrome.runtime.getURL(SBWSiteConnect.CONFIRM_PAGE) + '#' + encodeURIComponent(id),
      type: 'popup',
      width: 460,
      height: 440,
      focused: true
    });
    const still = await readConnectPending();
    if (still && still.id === id && win && typeof win.id === 'number') {
      await chrome.storage.session.set({ [SBWSiteConnect.PENDING_KEY]: Object.assign({}, still, { windowId: win.id }) });
    }
  } catch (e) {
    // The window could not open, or storage failed: nothing was stored.
    const pending = await readConnectPending().catch(() => null);
    if (pending) await dropConnectPending(pending, { ok: false, error: 'Could not ask for approval' }).catch(() => {});
    try { sendResponse({ ok: false, error: 'Could not ask for approval' }); } catch (err) { /* answered already */ }
  }
}

// The confirmation page's two questions: what is waiting, and the person's
// answer. Only that page may ask (SBWSiteConnect.isConfirmSender). Answered
// from the bridge's listener below.
function answerConnectPage(request, sender, sendResponse) {
  const page = chrome.runtime.getURL(SBWSiteConnect.CONFIRM_PAGE);
  if (!SBWSiteConnect.isConfirmSender(sender, chrome.runtime.id, page)) {
    sendResponse({ ok: false });
    return false;
  }
  (async () => {
    const pending = await readConnectPending();
    const now = Date.now();
    if (!pending || pending.id !== request.id || SBWSiteConnect.isExpired(pending, now)) {
      if (pending && SBWSiteConnect.isExpired(pending, now)) await dropConnectPending(pending, { ok: false, error: 'The connect request expired' });
      sendResponse({ ok: false, error: 'expired' });
      return;
    }
    if (request.action === 'connectPending') {
      sendResponse({ ok: true, email: pending.email, replacing: pending.replacing });
      return;
    }
    // One answer per request.
    await chrome.storage.session.remove(SBWSiteConnect.PENDING_KEY);
    if (request.approve !== true) {
      answerConnectWaiter(pending.id, { ok: false, error: 'Declined in the extension' });
      sendResponse({ ok: true, declined: true });
      return;
    }
    const result = await commitConnectKey(pending.apiKey);
    answerConnectWaiter(pending.id, result);
    sendResponse(result);
  })().catch(() => sendResponse({ ok: false, error: 'failed' }));
  return true;
}

// Closing the window without an answer is a no.
chrome.windows.onRemoved.addListener(async (windowId) => {
  try {
    const pending = await readConnectPending();
    if (pending && pending.windowId === windowId) {
      await dropConnectPending(pending, { ok: false, error: 'Declined in the extension' });
    }
  } catch (e) { /* nothing waiting */ }
});

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (sender.origin !== SBWSiteLinks.SITE_ORIGIN) {
    sendResponse({ ok: false });
    return false;
  }
  return answerSiteMessage(message, sendResponse);
});

// The bridge's half in the worker: only this extension's own content script,
// in the top frame of a seobandwagon.com page (SBWSiteLinks.isBridgeSender).
// 1.13.7: and the Connect confirmation page's questions.
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request && (request.action === 'connectPending' || request.action === 'connectDecision')) {
    return answerConnectPage(request, sender, sendResponse);
  }
  if (!request || request.action !== 'siteBridge') return;
  if (!SBWSiteLinks.isBridgeSender(sender, chrome.runtime.id)) {
    sendResponse({ ok: false });
    return false;
  }
  return answerSiteMessage(request.message, sendResponse);
});
