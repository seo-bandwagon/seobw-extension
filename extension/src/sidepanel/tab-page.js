/* SEO Bandwagon — the side panel's PAGE tab.
 *
 * The page being viewed: its checks, the tools for its address, and what a
 * scan of it keeps. Works signed out.
 *
 * A person starts every scan (human in the loop): analyzeTab runs only from
 * the Scan button (Scan again under a result), or from "Allow access…" after
 * it. Opening the panel, a tab switch, a page load or a storage change shows a
 * result already taken for this address, or the button.
 *
 * What a page's scan came to is kept here for as long as the page is open.
 * The worker's cache is only a first answer: it lasts five minutes at most,
 * goes when the worker does, and never holds a refusal.
 *
 * render(body, ctx, run) is called by frame.js when what the body depends on
 * changed. After each await it checks that `run` is still current
 * (SBWPanelView.isCurrent), so a late answer never paints over another page.
 */

import {
  analyzeTab, pageChecks, rowTotals, accountState, drainPending, drainLine, toolRow,
} from '../lib/sbw-data.js';

const V = () => globalThis.SBWPanelView;
const keyOf = (ctx) => `${ctx.tabId} ${ctx.url}`;

const DOT_WORDS = { pass: 'Passed', warn: 'Needs a look', fail: 'Failed' };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, label, onClick) {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/* ---------------------------------- parts --------------------------------- */

// The header counts the rows shown (rowTotals, 1.13.8); a measurement (LCP)
// sits below the checks, marked as one.
function checksPart(body, ctx, data, account) {
  const rows = pageChecks(data);
  const totals = rowTotals(rows);
  const list = el('ul', 'pg-list');
  for (const r of rows) {
    const li = el('li', r.measure ? 'pg-measure' : '');
    if (r.measure) li.title = 'Measured on this visit; not one of the checks counted above';
    const dot = el('span', 'pg-dot');
    dot.dataset.s = r.status;
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', DOT_WORDS[r.status] || r.status);
    li.append(dot, el('span', 'pg-name', r.name), el('span', 'pg-note', r.note));
    list.append(li);
  }
  const part = el('section');
  part.append(el('h2', 'pg-eyebrow', `On-page checks · ${totals.passed} of ${totals.of} passed`), list);
  const age = V().scannedLine(data.capturedAt);
  if (age) part.append(el('p', 'pg-line', age));
  part.append(againPart(body, ctx, account));
  return part;
}

function messagePart(text, ...controls) {
  return notePart('On-page checks', text, ...controls);
}

function notePart(heading, text, ...controls) {
  const part = el('section');
  const line = el('p', 'pg-line', text);
  line.setAttribute('role', 'status');
  part.append(el('h2', 'pg-eyebrow', heading), line, ...controls);
  return part;
}

function scanPart(body, ctx, account) {
  const part = el('div', 'pg-scan');
  part.append(
    button('pg-primary', 'Scan this page', () => scan(body, ctx)),
    el('p', 'pg-line', V().scanLine(account)),
  );
  return part;
}

/** Under a result: the same click, for a page that has changed since. */
function againPart(body, ctx, account) {
  const part = el('div', 'pg-again');
  part.append(
    button('sp-ctx-btn', 'Scan again', () => scan(body, ctx, true)),
    el('p', 'pg-line', V().scanLine(account)),
  );
  return part;
}

function toolsPart(url) {
  const tags = el('div', 'pg-tags');
  for (const t of toolRow(url)) {
    const a = el('a', '', t.label);
    a.href = t.url;
    a.target = '_blank';
    a.rel = 'noopener';
    tags.append(a);
  }
  const part = el('section');
  part.append(el('h2', 'pg-eyebrow', 'Tools'), tags);
  return part;
}

/* Replaces the tab's content in one step. The keyboard stays in the panel
   when the button it was on goes. */
function show(body, ctx, ...parts) {
  const root = el('div', 'pg');
  root.dataset.page = keyOf(ctx);
  root.append(...parts);
  if (ctx.kind !== 'none' && ctx.kind !== 'google') root.append(toolsPart(ctx.url));
  const sync = el('p', 'pg-line pg-sync', syncText);
  sync.hidden = !syncText;
  root.append(sync);
  const hadFocus = body.contains(document.activeElement) && document.activeElement !== body;
  body.replaceChildren(root);
  if (hadFocus) body.focus({ preventScroll: true });
}

async function accountNow() {
  try { return await accountState(); } catch { return { state: 'unknown' }; }
}

/* ---------------------------------- memory --------------------------------- */

// tab ID -> what is known of the page open there:
//   { url, state: 'scanning' }
//   { url, state: 'done', data, refusal }   refusal: { error, allowed } of a
//                                           later scan that did not work
//   { url, state: 'refused', refusal }      no scan of the page has worked
const memory = new Map();
// tab ID -> when its page last went. The worker drops its copy on the same
// event, perhaps after we have asked for it.
const left = new Map();

const recall = (ctx) => {
  const entry = memory.get(ctx.tabId);
  return entry && entry.url === ctx.url ? entry : null;
};

/** The tab's page went: another address, a reload. */
export function forget(tabId) {
  memory.delete(tabId);
  left.set(tabId, Date.now());
}

/** The tab closed. */
export function closed(tabId) {
  memory.delete(tabId);
  left.delete(tabId);
}

const isStale = (ctx, data) => Date.parse(data.capturedAt) < (left.get(ctx.tabId) || 0);

/** Is this page, on this tab of the panel, what `body` shows now? */
function isShowing(body, ctx) {
  const root = body.firstElementChild;
  return !!root && root.dataset.page === keyOf(ctx);
}

/* ----------------------------------- scan ---------------------------------- */

/** `fresh`: not the answer the worker still has from the last one. */
async function scan(body, ctx, fresh = false) {
  const known = recall(ctx);
  if (known && known.state === 'scanning') return;
  const job = { url: ctx.url, state: 'scanning' };
  memory.set(ctx.tabId, job);
  if (isShowing(body, ctx)) paint(body, ctx, job);

  let outcome;
  try {
    const { data } = await analyzeTab({ id: ctx.tabId, url: ctx.url, title: ctx.title }, { fresh });
    outcome = { url: ctx.url, state: 'done', data };
  } catch (error) {
    const allowed = await globalThis.SBWPerms.hasAllUrls().catch(() => false);
    const refusal = { error, allowed };
    // The page is the one the earlier result is of, so that result stays.
    outcome = known && known.state === 'done'
      ? { ...known, refusal }
      : { url: ctx.url, state: 'refused', refusal };
  }
  // The page went while it was read: the outcome is not the open page's.
  if (memory.get(ctx.tabId) !== job) return;
  memory.set(ctx.tabId, outcome);
  const account = await accountNow();
  if (memory.get(ctx.tabId) === outcome && isShowing(body, ctx)) paint(body, ctx, outcome, account);
}

function refusalPart(body, ctx, entry) {
  const { error, allowed } = entry.refusal;
  const heading = entry.state === 'done' ? 'Not scanned again' : 'On-page checks';
  if (error && error.problem) return notePart(heading, error.problem.body);
  if (allowed) return notePart(heading, `${globalThis.SBWBrowser.name} blocked analysis on this page. Reload it, then scan again.`);
  // S53: a side panel has no access of its own. It can read the tab where
  // the toolbar icon was clicked, or any tab once the optional access to all
  // sites is granted, which only a click here asks for.
  return notePart(
    heading,
    'The extension can only read a tab after you click its toolbar icon there, or after you allow it to analyze other tabs. Nothing is read until you click Scan.',
    button('pg-primary', 'Allow access to analyze other tabs', async () => {
      const granted = await globalThis.SBWPerms.requestAllUrls().catch(() => false);
      // The scan it promises, for the page it was asked on and no other.
      if (granted && memory.get(ctx.tabId) === entry) scan(body, ctx, true);
    }),
  );
}

/* ---------------------------------- render --------------------------------- */

function paint(body, ctx, entry, account) {
  if (!entry) show(body, ctx, messagePart('This page has not been scanned yet.'), scanPart(body, ctx, account));
  else if (entry.state === 'scanning') show(body, ctx, messagePart('Reading the page…'));
  else if (entry.state === 'done') {
    show(body, ctx, ...(entry.refusal ? [refusalPart(body, ctx, entry)] : []), checksPart(body, ctx, entry.data, account));
  } else show(body, ctx, refusalPart(body, ctx, entry), scanPart(body, ctx, account));
}

export async function render(body, ctx, run) {
  if (ctx.kind === 'none') {
    show(body, ctx, messagePart('There is no page to check here. Open an http or https page to see its checks.'));
    return;
  }
  if (ctx.kind === 'google') {
    show(body, ctx, messagePart('Google results pages are not analyzed. Open a result to check its page.'));
    return;
  }
  const known = recall(ctx);
  if (known && known.state === 'scanning') {
    paint(body, ctx, known);
    return;
  }
  // The same page keeps what it shows until the answer is here.
  if (!isShowing(body, ctx)) show(body, ctx, messagePart('Looking for a saved analysis…'));

  const [cached, account] = await Promise.all([
    known ? null : chrome.runtime.sendMessage({ action: 'getCachedAnalysis', tabId: ctx.tabId, url: ctx.url }).catch(() => null),
    accountNow(),
  ]);
  if (!V().isCurrent(body, run)) return;
  // A scan may have started, or ended, while the answer was on its way.
  if (!recall(ctx) && cached && cached.hit && !isStale(ctx, cached.data)) {
    memory.set(ctx.tabId, { url: ctx.url, state: 'done', data: cached.data });
  }
  paint(body, ctx, recall(ctx), account);
}

/* ---------------------------------- sync ----------------------------------- */

let syncText = '';

/**
 * Retry any capture the account never received; frame.js calls it once,
 * after the first paint. Silent unless it did something.
 */
export async function drain(body) {
  const { state } = await accountNow();
  // An unverified key (a second device) is checked by this very drain.
  if (state !== 'connected' && state !== 'unverified') return;
  syncText = drainLine(await drainPending({ max: 20 })) || '';
  const line = body.querySelector('.pg-sync');
  if (!line || !syncText) return;
  line.textContent = syncText;
  line.hidden = false;
}
