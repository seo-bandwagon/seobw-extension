/* SEO Bandwagon — the side panel's frame.
 *
 * One panel that follows the front tab of its window. The frame owns the
 * header ("Working on", the site the person chose; "Viewing", the page in
 * the tab), the tab bar, and which tab shows. A tab's content is a module:
 *
 *   render(body, ctx, run)  paints the tab into `body`. Called when what
 *                           the body depends on changed (bodyKey), so it is
 *                           safe to repeat. After any await it checks
 *                           SBWPanelView.isCurrent(body, run).
 *   leave()                 optional: called before another tab takes `body`.
 *   watches                 optional: 'businesses' (and whether the site is
 *                           settled), 'opportunities' (the saved list),
 *                           'key' (another account), 'sites' (the site list),
 *                           'settled' (siteSettled), 'loading' (the front
 *                           tab's page has loaded) and 'figures' (on a Google
 *                           page: figures were turned on or off), what else
 *                           it paints again for.
 *
 * Under every tab, Save opportunity and its form (save-opportunity.js). The
 * form is outside the tab's body, so nothing that repaints the body or the
 * header touches what is typed in it.
 *
 * The header follows every change; the body does not. A pin or a late list
 * must not cost the person the result they are reading.
 *
 * Start-up order: the frame, the front tab, PAGE, and then the account.
 * Nothing here needs an account, and nothing is stored about a page the
 * person only visits: `sbwWorkingOn` is written from a click in the header.
 */

import { bindControl } from '../lib/theme-sync.js';
import { accountState, hostOf } from '../lib/sbw-data.js';
import * as pageTab from './tab-page.js';
import * as searchTab from './tab-search.js';
import * as localTab from './tab-local.js';
import * as workTab from './tab-work.js';
import * as saving from './save-opportunity.js';

const V = globalThis.SBWPanelView;
const K = globalThis.SBWPageKind;
const W = globalThis.SBWWorkingOn;
const S = globalThis.SBWSerpSettings;
const $ = (id) => document.getElementById(id);

/* ----------------------------------- tabs ---------------------------------- */

const MODULES = { page: pageTab, search: searchTab, local: localTab, work: workTab };
const TABS = Object.keys(MODULES);

/* ---------------------------------- state ---------------------------------- */

let front = { tabId: null, windowId: null, url: '', title: '', loading: false };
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
let chosenBefore = null; // the business chosen before 1.24.0 (localTab.POPUP_KEY)
let listed = { status: 'loading' }; // the businesses: loading, ready, or failed with its error
const lists = { asked: false, complete: false };
let account = null;      // accountState()'s last answer
let loads = 0;           // the front tab started loading again
let opportunities = 0;   // the saved list changed
let keys = 0;            // the account's key changed
let figures = 0;         // figures on Google were turned on or off

// A website on a directory's host is a page there, not the business's site.
const isShared = (host) => !!globalThis.matchDirectory(`https://${host}`);
const siteList = () => W.listOf({ trackerSites, typedSites, businesses }, isShared);
const locationOf = (site) => W.locationFor(working, site, businesses, isShared, chosenBefore);

/**
 * What a tab module is told: the page being viewed and the working site.
 *   loading     the tab is still loading that page; true to false repaints
 *               only a tab that watches 'loading'
 *   businesses  the account's businesses on that site
 *   withoutSite its businesses that belong to no site, for the person to choose
 *   location    { status, business }: 'none'; 'one', that one; 'several',
 *               the remembered one, or null while it is still to be chosen;
 *               'no-website', one of `withoutSite` that the person chose
 *   business    location.business
 *   siteSettled false while the site is only the first of the lists to answer:
 *               the others may bring more sites, and then none is chosen
 *   account     accountState()'s state, or null while it is being read
 *   accountKey  another number for another key: another account, maybe
 *   listed      { status: 'loading' | 'ready' | 'failed', error } for the
 *               account's list of businesses
 */
export function spCtx() {
  const { site, status } = W.resolve(working, siteList());
  const { business } = locationOf(site);
  const here = W.businessesFor(site, businesses, isShared);
  const several = here.length > 1 ? 'several' : here.length ? 'one' : 'none';
  return {
    tabId: front.tabId,
    url: front.url,
    title: front.title,
    loading: front.loading,
    kind,
    site,
    siteSettled: lists.asked || (status !== 'only' && status !== 'none'),
    businesses: here,
    withoutSite: W.withoutSite(businesses, isShared),
    location: { status: business && !here.includes(business) ? 'no-website' : several, business },
    business,
    account: account && account.state,
    accountKey: keys,
    listed,
  };
}

/* ---------------------------------- paint ---------------------------------- */

let headerMarkup = null;

function paintHeader(list) {
  const resolved = W.resolve(working, list);
  const { host, path } = V.viewingParts(front.url);
  // While the lists are on their way, "no site" may only mean "not yet".
  const named = resolved.site || spCtx().siteSettled;
  const markup = V.header({
    resolved: V.settled(resolved, lists),
    offer: W.offer(working, hostOf(front.url), list),
    pinned: !!(working && working.pinned),
    list,
    location: named ? V.locationText(locationOf(resolved.site)) : null,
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
  V.paintTablist($('spTabs'), 'tab', current);
  $('spPanel').setAttribute('aria-labelledby', `spTab-${current}`);
}

// Everything a tab's body depends on; the same key means nothing to paint.
function bodyKey() {
  const ctx = spCtx();
  const extra = {
    businesses: () => [ctx.businesses, ctx.withoutSite, ctx.location, ctx.listed, ctx.siteSettled],
    opportunities: () => opportunities,
    key: () => keys,
    sites: siteList,
    settled: () => ctx.siteSettled,
    loading: () => ctx.loading,
    figures: () => ctx.kind === 'google' && figures,
  };
  return JSON.stringify([
    current, ctx.tabId, ctx.url, loads, ctx.kind, ctx.site,
    account && [account.state, account.collecting],
    (MODULES[current].watches || []).map((name) => extra[name]()),
  ]);
}

let paintedBody = null;

async function paintBody(newPage) {
  const key = bodyKey();
  if (key === paintedBody) return;
  paintedBody = key;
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
    paintedBody = null; // the next change tries again
    const p = document.createElement('p');
    p.className = 'sp-soon';
    p.textContent = 'This tab could not be shown. Close the panel and open it again.';
    // Put away, not thrown away: what still runs in them finds its elements.
    globalThis.SBWLinks.unmount();
    globalThis.SBWLocalLegacy.unmount();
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
  saving.follow(spCtx());
  return paintBody(!samePage);
}

/* ------------------------------- the front tab ----------------------------- */

function setFront(tab) {
  front = { tabId: tab.id, windowId: tab.windowId, url: tab.url || '', title: tab.title || '', loading: tab.status === 'loading' };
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
    // Any tab: PAGE remembers the others' results too. Not on 'loading',
    // which a frame inside the page causes as well (see onCommitted below).
    const gone = !!info.url;
    if (gone) pageTab.forget(tabId);
    if (tabId !== front.tabId) return;
    // A title that comes late paints nothing; Save opportunity reads it.
    if (info.title) front.title = info.title;
    if (!(gone || info.status === 'complete')) return;
    if (gone) loads++;
    setFront(tab);
    repaint();
  });
  // The page itself (frame 0) loaded again, or another one did.
  chrome.webNavigation.onCommitted.addListener(({ tabId, frameId, url }) => {
    if (frameId !== 0) return;
    pageTab.forget(tabId);
    if (tabId !== front.tabId) return;
    loads++;
    // For another address, tabs.onUpdated brings the tab and paints.
    if (url !== front.url) return;
    front.loading = true; // until tabs.onUpdated says 'complete'
    repaint();
  });
  chrome.tabs.onRemoved.addListener((tabId) => pageTab.closed(tabId));
}

/* ------------------------------ the working site --------------------------- */

const NOT_SAVED = 'That choice could not be saved on this device. Try again.';

/**
 * The one line under the header, on every tab: an error, or with `good` what
 * went well. '' takes it away.
 */
export function notice(text, good = false) {
  $('spNotice').textContent = text;
  $('spNotice').classList.toggle('good', good);
  $('spNotice').hidden = !text;
}

/**
 * The stored record, read again before a write; null when there is none.
 * W.load() answers null for a failed read too, which must never be written
 * over: this one throws.
 */
async function storedWorking() {
  const got = await chrome.storage.local.get(W.STORAGE_KEY);
  const state = got && got[W.STORAGE_KEY];
  return W.isState(state) ? state : null;
}

let writing = Promise.resolve();

/**
 * The one writer of `sbwWorkingOn`, for a click and nothing else. `update`
 * gets the stored record (or null) and returns the next. One write at a
 * time, each on what is stored by then. Answers whether it was saved; a
 * failure is said in the header. `also`: other keys for the same write.
 */
export function changeWorkingOn(update, also) {
  writing = writing.then(async () => {
    let saved = null;
    try {
      const next = update(await storedWorking());
      if (await W.save(next, also)) saved = next;
    } catch { /* said below */ }
    if (saved) working = saved;
    notice(saved ? '' : NOT_SAVED);
    headerMarkup = null; // the site list may show a choice that did not save
    repaint();
    return !!saved;
  });
  return writing;
}

const chooseSite = (site) => changeWorkingOn((state) => W.choose(state, site));

function togglePin(on) {
  // The only site there is counts as in use without being stored; a pin
  // stores it.
  const { site } = W.resolve(working, siteList());
  return changeWorkingOn((state) => W.pin(state && state.site ? state : W.choose(state, site), on));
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
  V.bindTablist($('spTabs'), 'tab', (tab) => {
    picked = true;
    if (tab === current) return;
    current = tab;
    repaint();
  });
}

/* --------------------------------- account --------------------------------- */

async function paintAccount() {
  try { account = await accountState(); } catch { account = { state: 'unknown' }; }
  const mark = V.accountMark(account);
  $('spUser').textContent = mark.text;
  $('spUser').title = mark.title;
  $('spUser').setAttribute('aria-label', mark.label);
  $('spUser').hidden = false;
  return account;
}

let accountAsk = 0;

/** The account's part of the site list; none of it when signed out. */
async function readAccount() {
  const mine = ++accountAsk;
  const { state } = await paintAccount();
  if (mine !== accountAsk) return;
  let failed = state === 'unknown';
  // From nothing (a start, a key accepted again): no list has answered yet.
  if (listed.status === 'loading') lists.asked = lists.complete = false;
  if (failed || state === 'no_key' || state === 'invalid') {
    trackerSites = [];
    businesses = [];
    // Signed out, there is no list yet: connecting starts with loading it.
    listed = failed ? { status: 'failed', error: null } : { status: 'loading' };
  } else {
    // What follows the account alone (the scan line) does not wait for the lists.
    repaint();
    // Each repaints as it answers, so a slow one holds nothing up.
    await Promise.all([
      chrome.runtime.sendMessage({ action: 'accountSites' }).then((r) => {
        if (mine !== accountAsk) return;
        if (r && Array.isArray(r.sites)) trackerSites = r.sites;
        if (!r || !r.ok) failed = true;
        repaint();
      }).catch(() => { failed = true; if (mine === accountAsk) trackerSites = []; }),
      globalThis.SBWLocalLegacy.businesses().then((list) => {
        if (mine !== accountAsk) return;
        businesses = list || [];
        listed = { status: 'ready' };
        repaint();
      }).catch((e) => {
        failed = true;
        if (mine !== accountAsk) return;
        businesses = [];
        listed = { status: 'failed', error: { code: e && e.code, message: e && e.message } };
        repaint();
      }),
    ]);
    if (mine !== accountAsk) return;
  }
  lists.asked = true;
  lists.complete = !failed;
  repaint();
}

/** "Try again" after the account's list of businesses failed. */
export function retryAccount() {
  listed = { status: 'loading' };
  repaint();
  return readAccount();
}

/* --------------------------------- storage --------------------------------- */

/**
 * Did this change turn figures on Google on or off? The overlay shows them
 * with both its settings on and the person's yes; its other settings (folded,
 * the columns) and the other flows' yeses are no reason to ask the page again.
 */
function figuresChanged(changes) {
  const differs = (key, part) => !!changes[key] &&
    JSON.stringify(part(changes[key].oldValue)) !== JSON.stringify(part(changes[key].newValue));
  return differs(S.STORAGE_KEY, (raw) => { const s = S.normalize(raw); return [s.overlay, s.figuresOn]; }) ||
    differs(globalThis.SBWConsent.STORAGE_KEY, (records) => (records && records.serpFigures) || null);
}

function watchStorage() {
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'sync' && changes.apiKey) {
      // Another account, or none: its sites are not the last one's.
      globalThis.SBWLocalLegacy.reset();
      workTab.reset();
      keys++;
      trackerSites = [];
      businesses = [];
      chosenBefore = null;
      listed = { status: 'loading' };
      lists.asked = false;
      lists.complete = false;
      readAccount();
      return;
    }
    if (area !== 'local') return;
    if (changes.sbwKeyStatus || changes.dataCollection) readAccount();
    else if (changes.sbwUser) paintAccount();

    if (changes[W.STORAGE_KEY]) {
      const state = changes[W.STORAGE_KEY].newValue;
      working = W.isState(state) ? state : null;
    }
    if (changes.sbwOpportunities) opportunities++;
    const turned = figuresChanged(changes);
    if (turned) figures++;
    if (changes[S.STORAGE_KEY]) typedSites = (await S.load()).ownSites;
    if (changes[W.STORAGE_KEY] || changes[S.STORAGE_KEY] || changes.sbwOpportunities || turned) repaint();
  });
}

/* ---------------------------------- start ---------------------------------- */

/** Read only: a location is stored from a click (tab-local.js). */
async function readChosenBefore() {
  try {
    return (await chrome.storage.local.get(localTab.POPUP_KEY))[localTab.POPUP_KEY] ?? null;
  } catch {
    return null;
  }
}

(async function start() {
  const manifest = chrome.runtime.getManifest();
  $('spVersion').textContent = 'v' + manifest.version;
  $('spVersion').title = manifest.version_name || 'Version ' + manifest.version;
  bindControl($('spAppearance'));
  bindHeader();
  bindTabs();
  saving.bind();
  watchTabs();
  watchStorage();

  const [state, settings, before] = await Promise.all([W.load(), S.load(), readChosenBefore(), readFront()]);
  working = state;
  typedSites = settings.ownSites;
  chosenBefore = before;
  await repaint();

  readAccount();
  pageTab.drain($('spPanel'));
})();
