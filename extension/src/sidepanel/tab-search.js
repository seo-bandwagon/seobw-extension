/* SEO Bandwagon — the side panel's SEARCH tab.
 *
 * On a Google results page: the person's positions there, as the overlay
 * already on that page read them (serp-overlay.js, 'serpStatus'). The figures
 * and the table stay on the page; "Show table" opens it there.
 *
 * The page is asked when this tab is painted, so only while SEARCH shows and
 * only the tab in front, never on a timer. The answer, the search among it,
 * is what the panel shows and is kept nowhere else.
 *
 * render(body, ctx, run) is called by frame.js; after its await it checks
 * that `run` is still current, so a late answer never paints over another
 * page.
 */

const V = globalThis.SBWPanelView;

// The site list says which sites the overlay looks for; a page that has
// loaded can answer where it could not before.
export const watches = ['sites', 'loading'];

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

async function onClick(e, ctx, root) {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'connect') chrome.runtime.openOptionsPage();
  else if (act === 'settings') chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#google-results') });
  else if (act === 'table') {
    const reply = await ask(ctx.tabId, 'serpShowTable');
    root.querySelector('[role="status"]').textContent = !reply ? 'Reload this page, then try again.'
      : reply.ok ? 'The table is open in the SEO Bandwagon panel on the page.' : 'There is no table to open on this page.';
  }
}

async function googlePage(body, ctx, run) {
  // The same page keeps what it shows until the answer is here.
  const shown = body.firstElementChild;
  if (!shown || shown.dataset.page !== `${ctx.tabId} ${ctx.url}`) show(body, ctx, line('Reading the page…'));

  const [status, accepted] = await Promise.all([
    ask(ctx.tabId, 'serpStatus'),
    globalThis.SBWConsent.acceptance('serpFigures').then(Boolean),
  ]);
  if (!V.isCurrent(body, run)) return;
  if (!status && ctx.loading) {
    // Asked again when the tab has loaded.
    show(body, ctx, line('Reading the page…'));
    return;
  }
  const root = show(body, ctx, status
    ? V.searchSummary(withAccount(status, ctx, accepted), sitesOf(status, ctx.site))
    : V.searchSummary(null, []));
  root.addEventListener('click', (e) => onClick(e, ctx, root));
}

function awayFromGoogle(body, ctx) {
  show(body, ctx, line('Open a Google results page to see your positions here.'));
}

export function render(body, ctx, run) {
  return ctx.kind === 'google' ? googlePage(body, ctx, run) : awayFromGoogle(body, ctx);
}
