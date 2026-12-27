/* SEO Bandwagon — the side panel's PAGE tab.
 *
 * The page being viewed: its checks, the tools for its address, and what a
 * scan of it keeps. Works signed out.
 *
 * A person starts every scan (human in the loop): analyzeTab runs only from
 * the Scan button, or from "Allow access…" after it. Opening the panel, a tab
 * switch, a page load or a storage change shows a result already taken for
 * this address, or the button.
 *
 * render(body, ctx, run) is called by frame.js on every repaint. After each
 * await it checks that `run` is still current (SBWPanelView.isCurrent), so a
 * late answer for one page never paints over another.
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
function checksPart(data) {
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
  return part;
}

function messagePart(text, ...controls) {
  const part = el('section');
  const line = el('p', 'pg-line', text);
  line.setAttribute('role', 'status');
  part.append(el('h2', 'pg-eyebrow', 'On-page checks'), line, ...controls);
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
  try { return (await accountState()).state; } catch { return 'unknown'; }
}

/* ----------------------------------- scan ---------------------------------- */

// The scan in progress. A repaint of the same page picks it up again.
let scanning = null; // { key, promise }

function scan(body, ctx) {
  const promise = analyzeTab({ id: ctx.tabId, url: ctx.url, title: ctx.title });
  const job = { key: keyOf(ctx), promise };
  scanning = job;
  const done = () => { if (scanning === job) scanning = null; };
  promise.then(done, done);
  return follow(body, ctx, Number(body.dataset.run), job);
}

async function follow(body, ctx, run, job) {
  show(body, ctx, messagePart('Reading the page…'));
  try {
    const { data } = await job.promise;
    if (V().isCurrent(body, run)) show(body, ctx, checksPart(data));
  } catch (e) {
    const [account, allowed] = await Promise.all([
      accountNow(),
      globalThis.SBWPerms.hasAllUrls().catch(() => false),
    ]);
    if (V().isCurrent(body, run)) show(body, ctx, refusal(body, ctx, e, allowed), scanPart(body, ctx, account));
  }
}

function refusal(body, ctx, error, allowed) {
  if (error && error.problem) return messagePart(error.problem.body);
  if (allowed) return messagePart(`${globalThis.SBWBrowser.name} blocked analysis on this page. Reload it, then scan again.`);
  // S53: a side panel has no access of its own. It can read the tab where
  // the toolbar icon was clicked, or any tab once the optional access to all
  // sites is granted, which only a click here asks for.
  return messagePart(
    'The extension can only read a tab after you click its toolbar icon there, or after you allow it to analyze other tabs. Nothing is read until you click Scan.',
    button('pg-primary', 'Allow access to analyze other tabs', async () => {
      const run = Number(body.dataset.run);
      const granted = await globalThis.SBWPerms.requestAllUrls().catch(() => false);
      if (granted && V().isCurrent(body, run)) scan(body, ctx);
    }),
  );
}

/* ---------------------------------- render --------------------------------- */

export async function render(body, ctx, run) {
  if (ctx.kind === 'none') {
    show(body, ctx, messagePart('There is no page to check here. Open an http or https page to see its checks.'));
    return;
  }
  if (ctx.kind === 'google') {
    show(body, ctx, messagePart('Google results pages are not analyzed. Open a result to check its page.'));
    return;
  }
  if (scanning && scanning.key === keyOf(ctx)) {
    await follow(body, ctx, run, scanning);
    return;
  }
  // The same page keeps what it shows until the answer is here.
  const shown = body.firstElementChild && body.firstElementChild.dataset.page;
  if (shown !== keyOf(ctx)) show(body, ctx, messagePart('Looking for a saved analysis…'));

  const [cached, account] = await Promise.all([
    chrome.runtime.sendMessage({ action: 'getCachedAnalysis', tabId: ctx.tabId, url: ctx.url }).catch(() => null),
    accountNow(),
  ]);
  if (!V().isCurrent(body, run)) return;
  // Scan was clicked while the answer was on its way: it has the tab now.
  if (scanning && scanning.key === keyOf(ctx)) return;
  if (cached && cached.hit) show(body, ctx, checksPart(cached.data));
  else show(body, ctx, messagePart('This page has not been scanned yet.'), scanPart(body, ctx, account));
}

/* ---------------------------------- sync ----------------------------------- */

let syncText = '';

/**
 * Retry any capture the account never received; frame.js calls it once,
 * after the first paint. Silent unless it did something.
 */
export async function drain(body) {
  const account = await accountNow();
  // An unverified key (a second device) is checked by this very drain.
  if (account !== 'connected' && account !== 'unverified') return;
  syncText = drainLine(await drainPending({ max: 20 })) || '';
  const line = body.querySelector('.pg-sync');
  if (!line || !syncText) return;
  line.textContent = syncText;
  line.hidden = false;
}
