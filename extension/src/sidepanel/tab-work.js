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
import { changeSaved, confirmed, deleteSaved, noHeldDelete, openEntry, UNREAD } from './save-opportunity.js';
import { recentAudits, auditDetail } from '../lib/sbw-data.js';

const V = globalThis.SBWPanelView;
const O = globalThis.SBWOpportunities;
// Through the root: while another tab shows, WORK is not in the document, and
// an answer can come then.
const $ = (id) => root.querySelector('#' + id);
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
  <p class="wk-links-fail" id="wkLinksFail" role="status" hidden>Link building could not be loaded.
    <button type="button" class="sp-ctx-btn" id="wkLinksRetry">Try again</button></p>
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

let site = null;        // SAVED's site
let view = 'site';      // which of SBWOpportunities.groups() it lists
let kind = '';          // its chip
let entries = [];       // the view's entries, whatever the chip

function build() {
  root = document.createElement('div');
  root.className = 'sp-local';
  root.innerHTML = HTML;
  V.bindTablist($('wkTabs'), 'sub', (id) => {
    if (id === sub) return;
    sub = id;
    paint(true);
  });
  $('wkBody').addEventListener('click', onListClick);
  $('wkBody').addEventListener('keydown', noHeldDelete);
  $('wkExport').addEventListener('click', exportCsv);
  $('wkLinksRetry').addEventListener('click', () => {
    linksFailed = false;
    paint();
    $(`wkTab-${sub}`).focus();
    askLinks();
  });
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
  $('wkLinksFail').hidden = !linksFailed || linksShown() || !V.isConnected(spCtx().account);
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
  const same = at && [...at.attributes].find((a) => ['data-view', 'data-kind', 'data-do'].includes(a.name));
  if (bodyMarkup === null) body.scrollTop = 0;
  bodyMarkup = markup;
  body.innerHTML = markup;
  if (!at) return;
  const scope = row ? [...body.querySelectorAll('[data-id]')].find((r) => r.dataset.id === row.dataset.id) : body;
  const next = same && scope && scope.querySelector(`[${same.name}="${same.value}"]`);
  (next || body).focus({ preventScroll: true });
}

/* ---------------------------------- SAVED ---------------------------------- */

// Entry IDs: sent to Link Building and not answered; added there since the
// panel was opened.
const outletsBusy = new Set();
const outletsSent = new Set();

/** Can a link target be sent to Link Building? If not, the line that says why. */
function outletOffer(account) {
  const says = (code) => ({ outletNote: `Add as outlet: ${SBWLinkBuildingUI.lbErrorMessage(code)}` });
  if (V.isConnected(account)) return denied ? says('forbidden') : { outlets: true };
  return account === 'no_key' || account === 'invalid' ? says('no_key') : {};
}

async function paintSaved(ctx, mine) {
  if (ctx.site !== site) {
    view = 'site';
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
  const groups = O.groups(list || [], site);
  if (list && !groups[view].length) view = 'site'; // its last entry went
  entries = groups[view];
  $('wkExport').hidden = !entries.length;
  const heading = document.createElement('h2');
  heading.className = 'wk-site';
  heading.textContent = view === 'other' ? 'Saved for other sites' : view === 'site' && site ? `Saved for ${site}` : 'No site';
  showList(list ? heading.outerHTML + V.viewSwitch(groups, view, site) + V.savedList(entries, kind, {
    sites: view === 'other',
    moveTo: view === 'none' && ctx.siteSettled ? site : null,
    busy: outletsBusy,
    sent: outletsSent,
    ...outletOffer(ctx.account),
  }) : `<p class="sp-soon">${UNREAD}</p>`);
}

async function onListClick(e) {
  const b = e.target.closest('button');
  if (!b || sub !== 'saved') return;
  if ('view' in b.dataset) {
    view = b.dataset.view;
    kind = '';
    $('wkStat').textContent = '';
    paint();
    return;
  }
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
  else if (b.dataset.do === 'move') moveEntry(entry, site);
  // The stored list's change paints the rows again.
  else if (b.dataset.do === 'delete' && confirmed(b, e)) notice(await deleteSaved(entry.id));
}

/** Puts an entry saved with no site under the working site. */
async function moveEntry(entry, to) {
  const { error } = await changeSaved((list) => O.move(list, entry.id, to, Date.now()));
  notice(!error || error === 'gone' ? ''
    : error === 'exists' ? `This page is already saved for ${to}. Nothing was moved.`
    : error === 'unread' ? UNREAD : 'Could not move. Try again.');
}

/**
 * The same request as "Add current tab as outlet", for the saved page. The
 * outcome goes to the frame's notice: the person may be on another tab.
 */
async function addOutlet(entry) {
  if (outletsBusy.has(entry.id) || outletsSent.has(entry.id)) return;
  const mine = account;
  outletsBusy.add(entry.id);
  repaint();
  let res = null;
  try {
    res = await SBW.lb.addOutlet({ url: entry.url, name: entry.title, status: 'candidate' });
  } catch (e) {
    console.error('[SBW] add as outlet failed', e);
  }
  outletsBusy.delete(entry.id);
  const added = !!res && res.ok;
  if (added && mine === account) {
    outletsSent.add(entry.id);
    // It has a record now, whatever a question still on its way will say.
    question++;
    asking = false;
    linksFailed = false;
    denied = false;
    hasLinks = true;
    keepLinks({ has: true });
  }
  repaint();
  const text = SBWLinkBuildingUI.outletAddMessage(res) || 'Your key was rejected. Reconnect in Options.';
  notice(`${V.pageName(entry)}: ${text}`, added);
}

/** Every entry of the view, whichever chip is on, as they are stored now. */
async function exportCsv() {
  const of = site;
  const shown = view;
  const list = await O.load();
  if (!list) { notice(UNREAD); return; }
  notice('');
  const [head, ...rows] = O.csvRows(V.newestFirst(O.groups(list, of)[shown]));
  // toCsv quotes each cell, and keeps one that starts with = + - @ from
  // running as a formula: titles come from web pages.
  const csv = SBWCsv.toCsv(rows, head.map((label, key) => ({ key, label })));
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = SBWCsv.csvFilename('opportunities', `https://${shown === 'other' ? 'other-sites' : (shown === 'site' && of) || 'no-site'}`);
  a.click();
  URL.revokeObjectURL(url);
  if (of === site && shown === view) $('wkStat').textContent = `Exported ${rows.length}`;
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

let hasLinks = false;
let denied = false;     // the last answer was a 403: the key may not
let linksFailed = false; // the last question got no answer
let asked = false;      // since WORK was last opened
let asking = false;     // a question is on its way
let question = 0;       // bumped when an answer on its way no longer counts
let account = 0;        // bumped when the key changes
let forgetting = null;  // the last account's stored answer, on its way out

const linksShown = () => hasLinks && V.isConnected(spCtx().account);

function paintLinks(ctx, mine, picked) {
  bodyMarkup = null;
  links().mount($('wkBody'), picked);
}

/** Paints again if WORK is on screen; if not, render() will. */
function repaint() {
  if (root.isConnected) paint();
}

/** Keeps the session's answer: { has }, and `denied` after a 403. */
function keepLinks(answer) {
  chrome.storage.session.set({ [LINKS_KEY]: { ...answer, at: Date.now() } }).catch(() => {});
}

/**
 * Whether the account has link building data: the session's answer while it
 * is fresh, else one request. A question that failed changes nothing but the
 * line that offers to try again, and is asked again when WORK is next opened.
 */
async function askLinks() {
  asked = true;
  if (asking) return;
  asking = true;
  const mine = ++question;
  const answer = await readLinks(() => mine === question);
  if (mine !== question) return;
  asking = false;
  linksFailed = !answer;
  if (answer) {
    hasLinks = answer.has;
    denied = !!answer.denied;
  }
  repaint();
}

/** { has, denied }, or null when it is not known. */
async function readLinks(isCurrent) {
  try {
    await forgetting;
    const known = (await chrome.storage.session.get(LINKS_KEY))[LINKS_KEY];
    if (known && Date.now() - known.at < LINKS_FOR) return { has: known.has === true, denied: known.denied === true };
  } catch { /* asked for below */ }
  if (!isCurrent()) return null;
  let res = null;
  try { res = await SBW.lb.results(); } catch { /* no answer */ }
  const has = V.hasLinks(res);
  if (has === null) return null;
  const answer = res.ok ? { has } : { has, denied: true };
  if (isCurrent()) keepLinks(answer);
  return answer;
}

/* ---------------------------------- frame ---------------------------------- */

export async function render(body) {
  if (!root) build();
  if (root.parentNode !== body) body.replaceChildren(root);
  if (!asked && V.isConnected(spCtx().account)) askLinks();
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
  question++;
  asked = asking = hasLinks = denied = linksFailed = false;
  outletsSent.clear();
  // A key that came by sync is not the one this was asked with.
  forgetting = chrome.storage.session.remove(LINKS_KEY).catch(() => {});
  links().reset();
}
