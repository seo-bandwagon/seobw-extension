/* SEO Bandwagon — the side panel's frame.
 *
 * One panel that follows the front tab of its window. The frame owns the
 * header ("Working on", the site the person chose; "Viewing", the page in
 * the tab), the tab bar, and which tab shows. A tab's content is a module:
 *
 *   render(body, ctx, run)  paints the tab into `body`. Called on every
 *                           repaint, so it is cheap and safe to repeat.
 *                           After any await it checks
 *                           SBWPanelView.isCurrent(body, run).
 *   leave()                 optional: called before another tab takes `body`.
 *
 * Start-up order: the frame, the front tab, PAGE, and then the account.
 * Nothing here needs an account, and nothing is stored about a page the
 * person only visits: `sbwWorkingOn` is written from a click in the header.
 */

import { bindControl } from '../lib/theme-sync.js';
import { accountState, hostOf } from '../lib/sbw-data.js';
import * as pageTab from './tab-page.js';

const V = globalThis.SBWPanelView;
const K = globalThis.SBWPageKind;
const W = globalThis.SBWWorkingOn;
const S = globalThis.SBWSerpSettings;
const $ = (id) => document.getElementById(id);

/* ----------------------------------- tabs ---------------------------------- */

// Citations and Link Building as they were, in LOCAL for now. The view needs
// an account and says so itself.
const localTab = {
  render: (body) => globalThis.SBWLocalLegacy.mount(body),
  leave: () => globalThis.SBWLocalLegacy.unmount(),
};

const workTab = {
  render(body) {
    const p = document.createElement('p');
    p.className = 'sp-soon';
    p.textContent = 'Saved opportunities and audits arrive in this panel soon.';
    body.replaceChildren(p);
  },
};

const MODULES = { page: pageTab, local: localTab, work: workTab };
const TABS = Object.keys(MODULES);

/* ---------------------------------- state ---------------------------------- */

let front = { tabId: null, windowId: null, url: '', title: '' };
let kind = 'none';
let paintedPage = null;  // the page of the last repaint
let current = 'page';
let picked = false;      // the person clicked the tab that shows
let shown = null;        // the tab whose content is in the body
let run = 0;

let working = null;      // SBWWorkingOn's record
let typedSites = [];
let trackerSites = [];
let businesses = [];
const lists = { asked: false, complete: false };

const siteList = () => W.listOf({ trackerSites, typedSites, businesses });

/** What a tab module is told: the page being viewed and the working site. */
export function spCtx() {
  const site = W.resolve(working, siteList()).site;
  return {
    tabId: front.tabId,
    url: front.url,
    title: front.title,
    kind,
    site,
    business: W.locationFor(working, site, businesses).business,
  };
}

/* ---------------------------------- paint ---------------------------------- */

let headerMarkup = null;

function paintHeader(list) {
  const resolved = W.resolve(working, list);
  const { host, path } = V.viewingParts(front.url);
  const markup = V.header({
    resolved: V.settled(resolved, lists),
    offer: W.offer(working, hostOf(front.url), list),
    pinned: !!(working && working.pinned),
    list,
    location: V.locationText(W.locationFor(working, resolved.site, businesses)),
    viewing: { host, path, kind },
  });
  // Unchanged markup is left alone, so an open site list stays open.
  if (markup === headerMarkup) return;
  headerMarkup = markup;
  const el = $('spContext');
  const focused = el.contains(document.activeElement) ? document.activeElement.dataset.act : null;
  el.innerHTML = markup;
  if (focused) (el.querySelector(`[data-act="${focused}"]`) || el.querySelector('[data-act]'))?.focus();
}

function paintTabs() {
  document.querySelectorAll('#spTabs [role="tab"]').forEach((b) => {
    const on = b.dataset.tab === current;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  $('spPanel').setAttribute('aria-labelledby', `spTab-${current}`);
}

async function paintBody(newPage) {
  const body = $('spPanel');
  const mine = ++run;
  body.dataset.run = String(mine);
  if (shown !== current) {
    if (shown && MODULES[shown].leave) MODULES[shown].leave();
    body.replaceChildren();
    shown = current;
    body.scrollTop = 0;
  } else if (newPage) {
    body.scrollTop = 0;
  }
  try {
    await MODULES[current].render(body, spCtx(), mine);
  } catch (e) {
    console.error('[SBW] side panel tab failed', e);
    if (!V.isCurrent(body, mine)) return;
    const p = document.createElement('p');
    p.className = 'sp-soon';
    p.textContent = 'This tab could not be shown. Close the panel and open it again.';
    body.replaceChildren(p);
  }
}

function repaint() {
  const list = siteList();
  const page = `${front.tabId} ${front.url}`;
  const samePage = page === paintedPage;
  const next = K.kindOf(front.url, {
    isOwn: (host) => S.isOwnSite(host, list),
    isDirectory: (url) => !!globalThis.matchDirectory(url),
  });
  if (next !== kind && !samePage) picked = false;
  current = V.tabFor({ prevKind: kind, kind: next, current, tabs: TABS, picked, samePage });
  kind = next;
  paintedPage = page;
  paintHeader(list);
  paintTabs();
  return paintBody(!samePage);
}

/* ------------------------------- the front tab ----------------------------- */

function setFront(tab) {
  front = { tabId: tab.id, windowId: tab.windowId, url: tab.url || '', title: tab.title || '' };
}

let asking = 0;

/** Reads the front tab of this window; only the newest question counts. */
async function readFront() {
  const mine = ++asking;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || mine !== asking) return false;
    setFront(tab);
    return true;
  } catch {
    return false;
  }
}

function watchTabs() {
  chrome.tabs.onActivated.addListener(async ({ windowId }) => {
    if (front.windowId !== null && windowId !== front.windowId) return;
    if (await readFront()) repaint();
  });
  chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (tabId !== front.tabId || !(info.url || info.status === 'complete')) return;
    setFront(tab);
    repaint();
  });
}

/* ------------------------------ the working site --------------------------- */

const NOT_SAVED = 'That choice could not be saved on this device. Try again.';

function notice(text) {
  $('spNotice').textContent = text;
  $('spNotice').hidden = !text;
}

/**
 * The stored record, read again before a write. load() answers null for
 * nothing stored and for a failed read alike; the second must never be
 * written over, so the read that can throw comes first.
 */
async function storedWorking() {
  await chrome.storage.local.get(W.STORAGE_KEY);
  return W.load();
}

let writing = Promise.resolve();

/** One write at a time, each on what is stored by then. */
function change(update) {
  writing = writing.then(async () => {
    let saved = null;
    try {
      const next = update(await storedWorking());
      if (await W.save(next)) saved = next;
    } catch { /* said below */ }
    if (saved) working = saved;
    notice(saved ? '' : NOT_SAVED);
    headerMarkup = null; // the site list may show a choice that did not save
    repaint();
  });
  return writing;
}

const chooseSite = (site) => change((state) => W.choose(state, site));

function togglePin(on) {
  // The only site there is counts as in use without being stored; a pin
  // stores it.
  const { site } = W.resolve(working, siteList());
  return change((state) => W.pin(state && state.site ? state : W.choose(state, site), on));
}

function bindHeader() {
  $('spContext').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    if (b.dataset.act === 'pin') togglePin(b.getAttribute('aria-pressed') !== 'true');
    else if (b.dataset.act === 'switch') chooseSite(b.dataset.site);
    else if (b.dataset.act === 'add') chrome.runtime.openOptionsPage();
  });
  $('spContext').addEventListener('change', (e) => {
    if (e.target.dataset.act === 'choose' && e.target.value) chooseSite(e.target.value);
  });
  $('spUser').addEventListener('click', () => chrome.runtime.openOptionsPage());
}

function bindTabs() {
  const pick = (tab) => {
    picked = true;
    if (tab === current) return;
    current = tab;
    paintTabs();
    paintBody(false);
  };
  $('spTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[role="tab"]');
    if (b) pick(b.dataset.tab);
  });
  $('spTabs').addEventListener('keydown', (e) => {
    const tab = V.tabAfterKey(TABS, current, e.key);
    if (!tab) return;
    e.preventDefault();
    pick(tab);
    $(`spTab-${tab}`).focus();
  });
}

/* --------------------------------- account --------------------------------- */

async function paintAccount() {
  const account = await accountState();
  const mark = V.accountMark(account);
  $('spUser').textContent = mark.text;
  $('spUser').title = mark.title;
  $('spUser').hidden = false;
  return account;
}

let accountAsk = 0;

/** The account's part of the site list; none of it when signed out. */
async function readAccount() {
  const mine = ++accountAsk;
  const { state } = await paintAccount();
  if (mine !== accountAsk) return;
  let failed = false;
  if (state === 'no_key' || state === 'invalid') {
    trackerSites = [];
    businesses = [];
  } else {
    // Each repaints as it answers, so a slow one holds nothing up. A failed
    // one keeps what is known.
    await Promise.all([
      chrome.runtime.sendMessage({ action: 'accountSites' }).then((r) => {
        if (mine !== accountAsk) return;
        if (r && Array.isArray(r.sites)) trackerSites = r.sites;
        if (!r || !r.ok) failed = true;
        repaint();
      }),
      globalThis.SBWLocalLegacy.businesses().then((list) => {
        if (mine !== accountAsk) return;
        businesses = list || [];
        repaint();
      }),
    ].map((p) => p.catch(() => { failed = true; })));
    if (mine !== accountAsk) return;
  }
  lists.asked = true;
  lists.complete = !failed;
  repaint();
}

/* --------------------------------- storage --------------------------------- */

function watchStorage() {
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'sync' && changes.apiKey) {
      // Another account, or none: its sites are not the last one's.
      globalThis.SBWLocalLegacy.reset();
      trackerSites = [];
      businesses = [];
      lists.asked = false;
      lists.complete = false;
      readAccount();
      return;
    }
    if (area !== 'local') return;
    if (changes.sbwKeyStatus || changes.dataCollection) readAccount();
    else if (changes.sbwUser) paintAccount();

    if (changes[W.STORAGE_KEY]) {
      const state = await W.load();
      // null for a record that is there is a failed read: keep the display.
      if (state || !changes[W.STORAGE_KEY].newValue) working = state;
    }
    if (changes[S.STORAGE_KEY]) typedSites = (await S.load()).ownSites;
    if (changes[W.STORAGE_KEY] || changes[S.STORAGE_KEY] || changes.sbwOpportunities) repaint();
  });
}

/* ---------------------------------- start ---------------------------------- */

(async function start() {
  const manifest = chrome.runtime.getManifest();
  $('spVersion').textContent = 'v' + manifest.version;
  $('spVersion').title = manifest.version_name || 'Version ' + manifest.version;
  bindControl($('spAppearance'));
  bindHeader();
  bindTabs();
  watchTabs();
  watchStorage();

  const [state, settings] = await Promise.all([W.load(), S.load(), readFront()]);
  working = state;
  typedSites = settings.ownSites;
  await repaint();

  readAccount();
  pageTab.drain($('spPanel'));
})();
