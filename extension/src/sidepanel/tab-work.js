/* SEO Bandwagon — the side panel's WORK tab.
 *
 *   SAVED   the saved opportunities of the working site, from this browser
 *   AUDITS  the last pages analyzed here, as the new tab lists them
 *   LINKS   link building (SBWLinks in sidepanel.js), for an account that
 *           has any
 *
 * SAVED and AUDITS ask the account for nothing and work signed out. Whether
 * the account has link building data is asked once when WORK is opened signed
 * in, and kept for the session for ten minutes.
 *
 * A list is painted again only when it reads differently, so a page load in
 * the tab costs no scroll position, focus or half-made delete.
 */

import { spCtx, notice } from './frame.js';
import { changeSaved, confirmed, deleteSaved, openEntry, UNREAD } from './save-opportunity.js';
import { recentAudits, auditDetail } from '../lib/sbw-data.js';

const V = globalThis.SBWPanelView;
const O = globalThis.SBWOpportunities;
const $ = (id) => document.getElementById(id);
const links = () => globalThis.SBWLinks;

export const watches = ['businesses', 'opportunities', 'key'];

/* --------------------------------- sub-tabs -------------------------------- */

// In their order. A later one (experiments) is one more row here, with a
// painter in PAINT.
const SUB_TABS = [
  { id: 'saved', label: 'SAVED', shown: () => true },
  { id: 'audits', label: 'AUDITS', shown: () => true },
  { id: 'links', label: 'LINKS', shown: () => linksShown() },
];
const PAINT = { saved: paintSaved, audits: paintAudits, links: paintLinks };

const HTML = `
  <div class="sp-nav" id="wkTabs" role="tablist" aria-label="Work"></div>
  <div class="sp-scroll" id="wkBody" role="tabpanel" tabindex="-1"></div>
  <footer class="sp-foot" id="wkFoot">
    <span class="sp-foot-stat" id="wkStat" role="status"></span>
    <button type="button" class="sp-foot-link" id="wkExport" hidden>Export CSV</button>
  </footer>`;

let root = null;        // built once; the frame takes it out of the panel
let sub = 'saved';
let turn = 0;           // bumped per paint, so a late answer paints nothing
let tabsMarkup = '';
let bodyMarkup = null;  // what #wkBody shows; null when that is not a list

let site = null;        // SAVED's site, chip and entries
let kind = '';
let entries = [];

function build() {
  root = document.createElement('div');
  root.className = 'sp-local';
  root.innerHTML = HTML;
  const find = (id) => root.querySelector('#' + id);
  V.bindTablist(find('wkTabs'), 'sub', (id) => {
    if (id === sub) return;
    sub = id;
    paint(true);
  });
  find('wkBody').addEventListener('click', onListClick);
  find('wkExport').addEventListener('click', exportCsv);
}

function paintTabs() {
  const shown = SUB_TABS.filter((t) => t.shown());
  if (!shown.some((t) => t.id === sub)) sub = 'saved';
  const markup = shown.map((t) =>
    `<button type="button" role="tab" id="wkTab-${t.id}" data-sub="${t.id}" aria-controls="wkBody">${t.label}</button>`).join('');
  if (markup !== tabsMarkup) {
    const focused = $('wkTabs').contains(document.activeElement);
    tabsMarkup = markup;
    $('wkTabs').innerHTML = markup;
    if (focused) $(`wkTab-${sub}`).focus();
  }
  V.paintTablist($('wkTabs'), 'sub', sub);
  $('wkBody').setAttribute('aria-labelledby', `wkTab-${sub}`);
}

/** `picked`: the person just chose this sub-tab, so it starts afresh. */
function paint(picked = false) {
  const mine = ++turn;
  paintTabs();
  if (sub !== 'links') links().unmount();
  if (picked) {
    bodyMarkup = null;
    $('wkStat').textContent = '';
    $('wkExport').hidden = true;
  }
  $('wkFoot').hidden = sub === 'links';
  return PAINT[sub](spCtx(), mine, picked);
}

/** Puts `markup` in the list, unless it is there. Focus stays on its button. */
function showList(markup) {
  const body = $('wkBody');
  if (markup === bodyMarkup) return;
  const at = body.contains(document.activeElement) ? document.activeElement : null;
  const row = at && at.closest('[data-id]');
  const same = at && [...at.attributes].find((a) => a.name === 'data-kind' || a.name === 'data-do');
  if (bodyMarkup === null) body.scrollTop = 0;
  bodyMarkup = markup;
  body.innerHTML = markup;
  if (!at) return;
  const scope = row ? [...body.querySelectorAll('[data-id]')].find((r) => r.dataset.id === row.dataset.id) : body;
  const next = same && scope && scope.querySelector(`[${same.name}="${same.value}"]`);
  (next || body).focus({ preventScroll: true });
}

/* ---------------------------------- SAVED ---------------------------------- */

const outletsBusy = new Set(); // entry IDs whose "Add as outlet" is on its way

function paintBusy() {
  $('wkBody').querySelectorAll('[data-do="outlet"]').forEach((b) => {
    b.disabled = outletsBusy.has(b.closest('[data-id]').dataset.id);
  });
}

async function paintSaved(ctx, mine) {
  if (ctx.site !== site) {
    kind = '';
    $('wkStat').textContent = '';
  }
  site = ctx.site;
  if (!site && !ctx.siteSettled) {
    $('wkExport').hidden = true;
    showList('<div class="loading">Loading…</div>');
    return;
  }
  const list = await O.load();
  if (mine !== turn) return;
  entries = list ? O.forSite(list, site) : [];
  $('wkExport').hidden = !entries.length;
  const heading = document.createElement('h2');
  heading.className = 'wk-site';
  heading.textContent = site ? `Saved for ${site}` : 'No site';
  showList(list ? heading.outerHTML + V.savedList(entries, kind, { outlets: linksShown() })
    : `<p class="sp-soon">${UNREAD}</p>`);
  paintBusy();
}

async function onListClick(e) {
  const b = e.target.closest('button');
  if (!b || sub !== 'saved') return;
  if ('kind' in b.dataset) {
    kind = b.dataset.kind;
    paint();
    return;
  }
  const row = b.closest('[data-id]');
  const entry = row && entries.find((x) => x.id === row.dataset.id);
  if (!entry) return;
  if (b.dataset.do === 'edit') openEntry(entry);
  else if (b.dataset.do === 'outlet') addOutlet(entry);
  // The stored list's change paints the rows again.
  else if (b.dataset.do === 'delete' && confirmed(b, e)) notice(await deleteSaved(entry.id));
}

/** The same request as "Add current tab as outlet", for the saved page. */
async function addOutlet(entry) {
  if (outletsBusy.has(entry.id)) return;
  outletsBusy.add(entry.id);
  paintBusy();
  const from = site;
  let res;
  try {
    res = await SBW.lb.addOutlet({ url: entry.url, name: entry.title, status: 'candidate' });
  } finally {
    outletsBusy.delete(entry.id);
    paintBusy();
  }
  const text = SBWLinkBuildingUI.outletAddMessage(res) || 'Your key was rejected. Reconnect in Options.';
  if (site === from) $('wkStat').textContent = `${entry.host}: ${text}`;
}

/** Every entry of the site, whichever chip is on, as they are stored now. */
async function exportCsv() {
  const of = site;
  const list = await O.load();
  if (!list) { notice(UNREAD); return; }
  notice('');
  const [head, ...rows] = O.csvRows(V.newestFirst(O.forSite(list, of)));
  // toCsv quotes each cell, and keeps one that starts with = + - @ from
  // running as a formula: titles come from web pages.
  const csv = SBWCsv.toCsv(rows, head.map((label, key) => ({ key, label })));
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = SBWCsv.csvFilename('opportunities', `https://${of || 'no-site'}`);
  a.click();
  URL.revokeObjectURL(url);
  if (of === site) $('wkStat').textContent = `Exported ${rows.length}`;
}

/* ---------------------------------- AUDITS --------------------------------- */

async function paintAudits(ctx, mine) {
  const rows = await recentAudits(5);
  if (mine !== turn) return;
  showList(V.auditList(rows.map((r) => ({ url: r.url, detail: auditDetail(r), delta: r.delta, score: r.score }))));
}

/* ---------------------------------- LINKS ---------------------------------- */

const LINKS_KEY = 'sbwHasLinks';
const LINKS_FOR = 10 * 60 * 1000;
const CONNECTED = ['connected', 'unverified', 'collection_off'];

let hasLinks = false;
let asked = false;      // since WORK was last opened
let account = 0;        // bumped when the key changes
let asking = null;      // the account a question is on its way for

const linksShown = () => hasLinks && CONNECTED.includes(spCtx().account);

function paintLinks(ctx, mine, picked) {
  bodyMarkup = null;
  links().mount($('wkBody'), picked);
}

/**
 * Whether the account has link building data: the session's answer while it
 * is fresh, else one request. A question that
 * failed changes nothing and is asked again when WORK is next opened.
 */
async function askLinks() {
  asked = true;
  if (asking === account) return;
  const mine = asking = account;
  const has = await readLinks(() => mine === account);
  if (mine !== account) return;
  asking = null;
  if (has === null || has === hasLinks) return;
  hasLinks = has;
  if (root.isConnected) paint();
}

async function readLinks(isCurrent) {
  let known = null;
  try { known = (await chrome.storage.session.get(LINKS_KEY))[LINKS_KEY]; } catch { /* asked for below */ }
  if (known && Date.now() - known.at < LINKS_FOR) return known.has === true;
  const has = isCurrent() ? V.hasLinks(await SBW.lb.results()) : null;
  if (has !== null && isCurrent()) {
    chrome.storage.session.set({ [LINKS_KEY]: { has, at: Date.now() } }).catch(() => {});
  }
  return has;
}

/* ---------------------------------- frame ---------------------------------- */

export async function render(body) {
  if (!root) build();
  if (root.parentNode !== body) body.replaceChildren(root);
  if (!asked && CONNECTED.includes(spCtx().account)) askLinks();
  await paint();
}

/** Link building is put away still running, as LOCAL's view is. */
export function leave() {
  turn++;
  asked = false;
  links().unmount();
}

/** The API key changed: the last account's answer is not this one's. */
export function reset() {
  account++;
  asked = false;
  hasLinks = false;
  links().reset();
}
