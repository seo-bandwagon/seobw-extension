/* SEO Bandwagon — the side panel's SEARCH tab.
 *
 * On a Google results page: the person's positions there, as the overlay
 * already on that page read them (serp-overlay.js, 'serpStatus'). The figures
 * and the table stay on the page; "Show table" opens it there.
 *
 * The page is asked when this tab is painted, which a change of the figures
 * setting or its yes also brings about, and on "Read again", so only
 * while SEARCH shows and only the tab in front, never on a timer. Google can
 * change the page after that, so what shows is worded as a reading. It is
 * kept nowhere but here on screen.
 *
 * Anywhere else: the working site's rank changes, from the answer the new tab
 * reads too (accountProgress, for a connected account with sync on: one answer
 * is reused for ten minutes, and a failed request is retried after a minute at
 * the earliest). It is about the site in the header and says nothing
 * of the page in the tab, which is neither read nor sent.
 *
 * render(body, ctx, run) is called by frame.js; after its await it checks
 * that `run` is still current, so a late answer never paints over another
 * page.
 */

import { accountProgress, dropView, progressLink, trackerGains, trackerOrder } from '../lib/sbw-data.js';

const V = globalThis.SBWPanelView;

// The site list says which sites the overlay looks for; a page that has
// loaded can answer where it could not before. Rank changes wait for the site
// to be settled, and belong to one account.
export const watches = ['sites', 'loading', 'settled', 'key', 'figures'];

function show(body, ctx, markup) {
  const root = document.createElement('div');
  root.className = 'pg';
  root.dataset.page = `${ctx.tabId} ${ctx.url}`;
  root.innerHTML = markup;
  // The keyboard stays in the panel when the button it was on goes.
  const hadFocus = body.contains(document.activeElement) && document.activeElement !== body;
  body.replaceChildren(root);
  if (hadFocus) body.focus({ preventScroll: true });
  return root;
}

const line = (text) => `<p class="pg-line" role="status">${text}</p>`;

/** The page's answer; null when nothing there answers. */
async function ask(tabId, action) {
  try {
    return (await chrome.tabs.sendMessage(tabId, { action })) || null;
  } catch {
    return null;
  }
}

/** The sites the overlay looked for: the working site, those found, the rest. */
function sitesOf(status, working) {
  const all = [...new Set([...status.ownResults, ...status.ownAbsent].map((r) => r.site))];
  return all.includes(working) ? [working, ...all.filter((s) => s !== working)] : all;
}

/**
 * The page learns from the worker whether there is an account and whether
 * figures were said yes to, often after it is asked here. The panel can read
 * both itself.
 */
function withAccount(status, ctx, accepted) {
  const figures = ctx.account === 'no_key' ? { ...status.figures, state: 'no_key' } : status.figures;
  return { ...status, figures, figuresOn: status.figuresOn && accepted };
}

async function onClick(e, body, ctx, run, root) {
  const act = e.target.closest('[data-act]')?.dataset.act;
  // One question at a time: the answer replaces `root`, and this button.
  if (act === 'read' && !root.dataset.reading) {
    root.dataset.reading = 'true';
    await read(body, ctx, run, true);
  }
  if (act === 'connect') chrome.runtime.openOptionsPage();
  else if (act === 'settings') chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#google-results') });
  else if (act === 'table') {
    const reply = await ask(ctx.tabId, 'serpShowTable');
    root.querySelector('[data-role="note"]').textContent = !reply ? 'Reload this page, then try again.'
      : reply.ok ? 'The table is open in the SEO Bandwagon panel on the page.' : 'There is no table to open on this page.';
  }
}

function googlePage(body, ctx, run) {
  // The same page keeps what it shows until the answer is here.
  const shown = body.firstElementChild;
  if (!shown || shown.dataset.page !== `${ctx.tabId} ${ctx.url}`) show(body, ctx, line('Reading the page…'));
  return read(body, ctx, run);
}

/** One question to the page, and its answer painted. `again`: from the button. */
async function read(body, ctx, run, again = false) {
  const [status, accepted] = await Promise.all([
    ask(ctx.tabId, 'serpStatus'),
    globalThis.SBWConsent.acceptance('serpFigures').then(Boolean),
  ]);
  if (!V.isCurrent(body, run)) return;
  // Without an answer while the tab loads: it is asked again once loaded, and
  // on a click, since the page may answer long before all of it is here.
  const root = show(body, ctx, status
    ? V.searchSummary(withAccount(status, ctx, accepted), sitesOf(status, ctx.site), ctx.site)
    : ctx.loading ? V.searchReading() : V.searchSummary(null, []));
  root.addEventListener('click', (e) => onClick(e, body, ctx, run, root));
  if (!again) return;
  root.querySelector('[data-role="note"]').textContent = status ? 'The page was read again.' : 'Still no answer.';
  // show() left the keyboard on the body if it was on the old button.
  if (document.activeElement === body) root.querySelector('[data-act="read"]').focus({ preventScroll: true });
}

/* ------------------------------ away from Google ----------------------------- */

const SURFACE = 'side_panel';
const RANK_TRACKER = '/dashboard/rank-tracker/';

// What is painted: whose rank changes, the state and the markup. It counts
// only while `root` is in the panel.
let ranks = { root: null, subject: '', state: '', markup: '' };

function showRanks(body, ctx, subject, view) {
  const markup = V.rankView(view);
  const here = ranks.root && ranks.root.parentNode === body;
  // Another page with the same answer costs no focus.
  if (!here || ranks.markup !== markup) {
    const root = show(body, ctx, markup);
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="connect"]')) chrome.runtime.openOptionsPage();
    });
    ranks = { root, markup };
  }
  ranks.subject = subject;
  ranks.state = view.state;
}

/** accountProgress()'s answer as V.rankView() shows it, for `site` alone. */
function rankAnswer(answer, site) {
  const { origin } = answer;
  // It says 'signed_out' of any account it did not ask. A key is stored here
  // (V.rankState), so it is one the site has not vouched for yet.
  if (answer.state === 'signed_out') return { state: 'unchecked' };
  if (answer.state === 'reconnect') return { state: 'reconnect', reconnectUrl: progressLink(origin, '/dashboard/api-keys', SURFACE) };
  if (answer.state !== 'ok') {
    return { state: 'unavailable', problem: globalThis.SBWCitations.ctErrorMessage(answer.code, 'Rank changes could not be loaded') };
  }
  const { trackers, movers, drops } = answer.data.rankTracking;
  const trackerUrl = progressLink(origin, RANK_TRACKER, SURFACE);
  return {
    state: 'ok',
    days: answer.data.windowDays,
    trackerUrl,
    trackers: trackerOrder(V.rankTrackers(trackers, site), drops).map(({ tracker, drops: fell }) => {
      const gains = trackerGains(movers, tracker.id).map((m) => ({ ...m, href: trackerUrl }));
      return {
        tracker,
        drops: fell.map((d) => dropView(d, origin, SURFACE)).map((d) => ({ ...d, href: d.analyzeUrl })),
        gains,
        // `movers` holds the account's five biggest changes, over every site.
        moreGains: Math.max(0, (Number(tracker.movedUp) || 0) - gains.length),
      };
    }),
  };
}

// The last question: with which key, what it waited for, and its answer.
let question = { key: 0, ready: Promise.resolve(), answer: null };

/**
 * accountProgress(), never with another key's answer. It shares a request
 * that is out and keeps its answer whatever key it was sent with, so after a
 * change of key the last question is waited for and its answer forgotten.
 */
function askRanks(key) {
  if (key !== question.key) {
    const ready = Promise.resolve(question.answer).catch(() => {})
      .then(() => chrome.storage.session.remove('sbwProgress')).catch(() => {});
    question = { key, ready, answer: null };
  }
  question.answer = question.ready.then(() => accountProgress());
  return question.answer;
}

async function awayFromGoogle(body, ctx, run) {
  const { account, accountKey, site } = ctx;
  const subject = `${accountKey} ${account} ${site}`;
  const state = V.rankState(ctx);
  if (state !== 'ask') {
    showRanks(body, ctx, subject, { state });
    return;
  }
  // The same site's changes stay until the answer is here.
  const same = ranks.root && ranks.root.parentNode === body && ranks.subject === subject && ranks.state !== 'sites';
  // A key that could not be checked is not asked about again for each page
  // the tab goes to, only when SEARCH is opened again.
  if (same && ranks.state === 'unchecked') return;
  if (!same) showRanks(body, ctx, subject, { state: 'loading' });
  let answer;
  try {
    answer = await askRanks(accountKey);
  } catch (e) {
    console.error('[SBW] rank changes failed', e);
    answer = { state: 'unavailable' };
  }
  if (!V.isCurrent(body, run)) return;
  showRanks(body, ctx, subject, rankAnswer(answer, site));
}

export function render(body, ctx, run) {
  return ctx.kind === 'google' ? googlePage(body, ctx, run) : awayFromGoogle(body, ctx, run);
}
