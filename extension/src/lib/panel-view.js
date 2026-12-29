// SEO Bandwagon — what the side panel's frame says and decides
//
// The one side panel (src/sidepanel/frame.js) keeps two lines in view:
// "Working on", the site the person chose, and "Viewing", the page in the
// tab. This file holds the words, the markup and the small decisions, all
// pure; frame.js holds the listeners and the DOM. The one exception is the
// tab bar's handling (paintTablist, bindTablist): the frame, a module, and
// sidepanel.js, a classic script, both have a bar and both read this file.
//
// Every value from a page, a tab or the account is escaped here.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWPanelView` when loaded as a classic <script> after
// src/lib/serp-settings.js, src/lib/page-kind.js and src/lib/opportunities.js,
// and exports via CommonJS when loaded by Vitest.

(function (factory) {
  var kinds = (typeof globalThis !== 'undefined' && globalThis.SBWPageKind) ||
    (typeof require === 'function' ? require('./page-kind.js') : null);
  var saved = (typeof globalThis !== 'undefined' && globalThis.SBWOpportunities) ||
    (typeof require === 'function' ? require('./opportunities.js') : null);
  var settings = (typeof globalThis !== 'undefined' && globalThis.SBWSerpSettings) ||
    (typeof require === 'function' ? require('./serp-settings.js') : null);
  var api = factory(kinds, saved, settings);
  if (typeof globalThis !== 'undefined') globalThis.SBWPanelView = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function (kinds, saved, settings) {
  'use strict';

  // Two lines of the header at 320px wide.
  const VIEWING_MAX = 56;

  function esc(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** `text` in at most `max` characters, the middle left out. */
  function shorten(text, max) {
    if (text.length <= max) return text;
    if (max < 1) return '';
    const head = Math.ceil((max - 1) / 2);
    const tail = max - 1 - head;
    return text.slice(0, head) + '…' + text.slice(text.length - tail);
  }

  /** The host and path of a web address; both '' for any other. */
  function viewingParts(url) {
    if (!kinds.isWeb(url)) return { host: '', path: '' };
    try {
      const u = new URL(url);
      return { host: u.host, path: u.pathname };
    } catch (e) {
      return { host: '', path: '' };
    }
  }

  function joined({ host, path }) {
    return host + (path === '/' ? '' : path);
  }

  /** The address as "Viewing" shows it, never longer than `max`. */
  function viewingText(url, max) {
    return shorten(joined(viewingParts(url)), max);
  }

  const MINUTE = "A scan within a minute of this page's last saved one is shown but not saved.";

  /**
   * What a scan does with the analysis, for accountState()'s answer
   * (src/lib/sbw-data.js). syncCapture (src/lib/api.js) sends whenever a key
   * is stored and sending is on, checked or rejected key alike, so only an
   * account with no key or with sending off keeps it here. Not for good: the
   * capture stays pending, and the next drain (the worker's alarm, or a panel
   * opened) sends it once there is a key and sending is on, so the line says
   * so. `collecting` is read as well as `state`: a rejected key hides that
   * sending is off. A refused capture is sent again once a key verifies.
   *
   * MINUTE ends the line in every state: autoSaveLocal (src/lib/api.js) stores
   * nothing for an address it stored less than 60 seconds ago, whoever scanned
   * it, and what is sent then, or later, is the earlier analysis.
   */
  function scanLine(account) {
    return `${whereItGoes(account)} ${MINUTE}`;
  }

  function whereItGoes(account) {
    const { state, collecting } = account || {};
    if (state === 'no_key' || state === 'collection_off' || collecting === false) {
      const when = state === 'no_key' ? 'connect one with sync on'
        : state === 'invalid' ? 'reconnect with sync on' : 'turn sync on';
      return `Scanning keeps this page's analysis in this browser. It is sent to your account if you later ${when}.`;
    }
    if (state === 'connected' || state === 'unverified') return "Scanning saves this page's analysis to your account.";
    if (state === 'invalid') {
      return "Scanning sends this page's analysis to your account, but your key was rejected. Reconnect in Options and it will be saved.";
    }
    return "Scanning saves this page's analysis in this browser, and to your account if one is connected with sync on.";
  }

  /**
   * SBWWorkingOn.resolve()'s answer while the lists are on their way. `asked`:
   * every list has answered or failed; `complete`: none failed. A chosen site
   * is called missing only against complete lists.
   */
  function settled(resolved, { asked, complete }) {
    if (resolved.status === 'unlisted' && !complete) return { site: resolved.site, status: 'chosen' };
    if (resolved.status === 'none' && !asked) return { site: null, status: 'loading' };
    return resolved;
  }

  function siteControl(resolved, list) {
    const site = resolved.site;
    const choices = site && !list.includes(site) ? [site].concat(list) : list;
    if (choices.length > 1) {
      const ask = site ? '' : '<option value="" selected disabled>Choose a site</option>';
      return `<select class="sp-ctx-site" data-act="choose" aria-label="Site you are working on">${ask}${choices.map((s) =>
        `<option value="${esc(s)}"${s === site ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
    }
    const text = site || (resolved.status === 'loading' ? 'Loading your sites…' : 'No site chosen');
    return `<span class="sp-ctx-site">${esc(text)}</span>`;
  }

  /** The header's two lines, with their controls (`data-act`). */
  function header({ resolved, offer, pinned, list, location, viewing }) {
    const empty = !list.length && (resolved.status === 'none' || resolved.status === 'unlisted');
    const address = joined(viewing);
    const label = kinds.LABELS[viewing.kind] || '';
    return `<div class="sp-ctx-row">
      <span class="sp-ctx-k">Working on</span>
      <div class="sp-ctx-v">
        ${siteControl(resolved, list)}
        ${location ? `<span class="sp-ctx-note">${esc(location)}</span>` : ''}
        ${resolved.status === 'unlisted' ? '<span class="sp-ctx-note">not in your sites</span>' : ''}
        ${resolved.site ? `<button type="button" class="sp-ctx-btn" data-act="pin" aria-pressed="${!!pinned}" title="Pinned: the panel stops offering to switch sites">Pin</button>` : ''}
        ${empty ? '<button type="button" class="sp-ctx-btn" data-act="add">Add your site</button>' : ''}
        ${offer ? `<button type="button" class="sp-ctx-btn" data-act="switch" data-site="${esc(offer)}">Switch to ${esc(offer)}</button>` : ''}
      </div>
    </div>
    <div class="sp-ctx-row">
      <span class="sp-ctx-k">Viewing</span>
      <div class="sp-ctx-v">
        ${address ? `<span class="sp-ctx-url" title="${esc(address)}">${esc(shorten(address, VIEWING_MAX))}</span>` : ''}
        <span class="sp-ctx-kind">${esc(label)}</span>
      </div>
    </div>`;
  }

  /**
   * SBWPageKind.nextTab, except that a tab the person clicked also stays
   * when the kind changed under the same page (their site list arrived).
   */
  function tabFor({ prevKind, kind, current, tabs, picked, samePage }) {
    if (picked && samePage) return current;
    return kinds.nextTab({ prevKind, kind, current, tabs });
  }

  /** The tab a key on the tab bar moves to, or null for another key. */
  function tabAfterKey(tabs, current, key) {
    const i = tabs.indexOf(current);
    if (key === 'ArrowRight') return tabs[(i + 1) % tabs.length];
    if (key === 'ArrowLeft') return tabs[(i - 1 + tabs.length) % tabs.length];
    if (key === 'Home') return tabs[0];
    if (key === 'End') return tabs[tabs.length - 1];
    return null;
  }

  const tabsOf = (bar) => [...bar.querySelectorAll('[role="tab"]')];

  /** Marks the tab of `bar` whose `data-<key>` is `current` as selected. */
  function paintTablist(bar, key, current) {
    tabsOf(bar).forEach((b) => {
      const on = b.dataset[key] === current;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }

  /** Calls `pick(value)` for a click or an arrow key on a tab of `bar`. */
  function bindTablist(bar, key, pick) {
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[role="tab"]');
      if (b) pick(b.dataset[key]);
    });
    bar.addEventListener('keydown', (e) => {
      const from = e.target.closest('[role="tab"]');
      const to = from && tabAfterKey(tabsOf(bar).map((b) => b.dataset[key]), from.dataset[key], e.key);
      if (!to) return;
      e.preventDefault();
      pick(to);
      tabsOf(bar).find((b) => b.dataset[key] === to)?.focus();
    });
  }

  /**
   * What LOCAL can show for a tab module's ctx. Only 'ready' has a business
   * to act on; every other state offers nothing that runs or writes.
   *   'signed-out', 'loading', 'failed'   the account's list is not here, or
   *                                       the site may still change (siteSettled)
   *   'no-site'                           no working site chosen
   *   'no-business'                       none of the account's is on it
   *   'choose'                            several are, and none is chosen
   */
  function localState({ account, listed, siteSettled, site, location }) {
    const code = listed.error && listed.error.code;
    if (account === 'no_key' || account === 'invalid' || code === 'unauthorized' || code === 'no_key') return 'signed-out';
    if (!account || listed.status === 'loading') return 'loading';
    if (listed.status === 'failed') return 'failed';
    if (!siteSettled) return 'loading';
    if (location.business) return 'ready';
    if (!site) return 'no-site';
    return location.status === 'none' ? 'no-business' : 'choose';
  }

  /**
   * The citation in `list` for `directory` (matchDirectory's answer), null
   * when there is none, undefined when the list is not loaded. `match` is
   * matchDirectory: a citation's address says which directory it is on, and
   * its name counts only when the address does not.
   */
  function citationOn(list, directory, match) {
    if (!list) return undefined;
    return list.find((c) => {
      const on = match(c.directory_url);
      return on ? on.domain === directory.domain
        : String(c.directory_name || '').toLowerCase() === directory.name.toLowerCase();
    }) || null;
  }

  /**
   * The card for the directory being viewed. `state` is localState()'s: when
   * 'ready', the business and its citation there; otherwise the next step, or
   * the name alone where the panel says below what is missing.
   * `citation`: null for none, undefined when the citations are not loaded,
   * which must not read as "none"; `load` then says how the open CITATIONS
   * section is doing: 'loading', 'failed', or null when it is not open.
   */
  function directoryCard({ name, state, citation, business, load }) {
    let line = '';
    if (state === 'choose') line = 'Choose a location to see its citation';
    else if (state === 'no-site') line = 'Choose a site under Working on to see its citation';
    else if (state === 'ready') {
      if (citation) line = `Citation: ${citation.status}`;
      else if (citation === null) line = 'No citation saved for this directory';
      else if (load === 'loading') line = 'Loading citations…';
      else if (load === 'failed') line = 'Citations could not be loaded.';
      else line = 'Open CITATIONS to see if one is saved for this directory';
    }
    return `<div class="sp-dir">
      <div class="sp-dir-name">${esc(name)}</div>
      ${state === 'ready' ? `<div class="sp-dir-line">${esc(business.name)}</div>` : ''}
      ${line ? `<div class="sp-dir-line">${esc(line)}</div>` : ''}
    </div>`;
  }

  /**
   * One listed site: its places among the web results, or how many of those
   * it is not in. Only they were checked: it may still be in an ad, the map
   * or the AI Overview's sources, so this never says "not on this page".
   */
  function siteLine(site, status) {
    const absent = status.ownAbsent.find((a) => a.site === site);
    const n = absent ? absent.results : status.rows;
    const found = status.ownResults.filter((r) => r.site === site).map((r) => {
      const address = viewingText(r.url, VIEWING_MAX);
      return `<span class="se-at"><b>#${esc(r.position)}</b> ${address
        ? `<span title="${esc(r.url)}">${esc(address)}</span>` : 'page address not shown by Google'}</span>`;
    });
    return `<li data-site="${esc(site)}"><span class="se-site">${esc(site)}</span>
          ${found.join('\n          ') || `<span class="se-at">not in the ${esc(n)} web result${n === 1 ? '' : 's'} read</span>`}</li>`;
  }

  // The overview's state and its number of sources, and nothing about whose
  // sites they are: the owner's ruling is no AI score and no citation claim.
  // Google can add one later, so the line is about the moment of reading.
  function aiLine({ aiState, aiCitations }) {
    if (aiState === 'none') return 'AI Overview: none when this page was read';
    const n = Number(aiCitations) || 0;
    const sources = `${n} source${n === 1 ? '' : 's'}`;
    if (aiState === 'loaded') return `AI Overview: there when this page was read, ${sources}`;
    return `AI Overview: there when this page was read, with no text loaded${n ? `, ${sources}` : ''}`;
  }

  const act = (name, label) => `<button type="button" class="sp-ctx-btn" data-act="${name}">${label}</button>`;
  const actions = (...buttons) => `<p class="pg-line se-act">${buttons.join(' ')} <span data-role="note" role="status"></span></p>`;

  /** SEARCH on a Google results page that has not answered and still loads. */
  function searchReading() {
    return `<section>
        <p class="pg-line" role="status">Reading the page…</p>
        ${actions(act('read', 'Read again'))}
      </section>`;
  }

  /**
   * SEARCH on a Google results page. `status` is the overlay's 'serpStatus'
   * answer (src/overlay/serp-overlay.js), null when the page gave none.
   * `sites`: the listed sites the overlay looked for, in the order to show;
   * `working`: the site in the header, named when it is neither one of them
   * nor under one.
   * Its buttons (`data-act`): 'read', 'table', 'settings' and 'connect'.
   * [data-role="note"] is for what a click on the first two came to.
   */
  function searchSummary(status, sites, working) {
    if (!status) {
      return `<section>
        <p class="pg-line">This page did not answer. If it was open before the extension was installed or updated, reload this page to read it.</p>
        ${actions(act('read', 'Read again'))}
      </section>`;
    }
    const unchecked = working && !settings.isOwnSite(working, sites)
      ? `<p class="pg-line">${esc(working)}, the site you are working on, was not among the sites checked on this page. ${act('settings', 'Add it to Your sites')}</p>`
      : '';
    let where;
    if (!status.rows) {
      where = `<p class="pg-line">${status.headings
        ? "Couldn't read the results on this page. Google may have changed its layout."
        : 'No web results were read on this page.'}</p>`;
    } else if (!sites.length) {
      where = unchecked || `<p class="pg-line">None of your sites is listed yet. ${act('settings', 'Add your site')}</p>`;
    } else {
      where = `<ul class="se-list">${sites.map((site) => siteLine(site, status)).join('\n        ')}</ul>${unchecked}`;
    }
    let figures = '';
    if (status.study) figures = 'Figures are off in a study search.';
    else if (status.figures && status.figures.state === 'no_key') figures = act('connect', 'Connect free to see figures');
    else if (!status.figuresOn) figures = `Figures are off. ${act('settings', 'Turn on figures')}`;
    return `<section>
        <h2 class="pg-eyebrow">Results page you are viewing</h2>
        <p class="pg-line">What this page showed when the panel read it.</p>
        ${status.query ? `<p class="pg-line se-query">Search: <b>${esc(status.query)}</b></p>` : ''}
        <p class="pg-line" data-role="ai">${aiLine(status)}</p>
        ${figures ? `<p class="pg-line se-act">${figures}</p>` : ''}
        ${actions(act('read', 'Read again'), ...(status.rows ? [act('table', 'Show table')] : []))}
      </section>
      <section>
        <h2 class="pg-eyebrow">Your sites in the web results</h2>
        ${where}
      </section>`;
  }

  /** The trackers on `site`: its own domain or one under it, as a result is matched to a listed site. */
  function rankTrackers(trackers, site) {
    return (trackers || []).filter((t) => settings.isOwnSite(settings.siteOf(t.domain), site ? [site] : []));
  }

  /**
   * SEARCH away from Google, for a tab module's ctx: 'ask' when the account's
   * rank tracking is to be asked for, otherwise the state rankView() shows.
   */
  function rankState({ account, site, siteSettled }) {
    if (!account) return 'loading';
    if (account === 'no_key') return 'signed_out';
    if (account === 'invalid') return 'rejected';
    if (account === 'collection_off') return 'sync_off';
    if (account === 'unknown') return 'unread';
    if (!siteSettled) return 'sites';
    return site ? 'ask' : 'no_site';
  }

  const LATER = 'Open SEARCH again later, or check your account in settings.';

  // Every state but 'ok': its line, and the label of the button that opens
  // Settings (`data-act="connect"`).
  const RANK_STATES = {
    signed_out: ['Rank changes come from your SEO Bandwagon account.', 'Connect free'],
    rejected: ['Your API key was rejected. Reconnect in settings to see rank changes.', 'Reconnect'],
    sync_off: ['Connected, but capture sync is off in settings. Turn it on to see rank changes.', 'Open settings'],
    unread: ['Your account could not be read on this device. Close the panel and open it again.'],
    unchecked: [`Your API key has not been checked yet. ${LATER}`, 'Connect'],
    unavailable: [`Rank changes could not be loaded. ${LATER}`, 'Connect'],
    reconnect: ['Reconnect to see rank changes: your key was made before rank changes existed.', 'Reconnect'],
    loading: ['Loading rank changes…'],
    sites: ['Loading your sites… Rank changes are for the site chosen at the top of this panel, under Working on.'],
    no_site: ['Choose a site at the top of this panel, under Working on, to see its rank changes.']
  };

  const outLink = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;

  function changeRow(c) {
    const now = c.out ? 'out of the checked results now' : `${c.to} now`;
    return `<li>${c.href ? outLink(c.href, c.keyword) : `<span>${esc(c.keyword)}</span>`}
            <b class="se-pos" title="${esc(`Position ${c.from}${c.since ? ` on ${c.since}` : ''}, ${now}`)}">${esc(c.from)} → ${esc(c.out ? 'out' : c.to)}</b>
            ${c.out ? '<span class="se-at">Out of the checked results now</span>' : ''}</li>`;
  }

  // "Biggest drops": the account sends at most five a tracker, and no count of
  // the rest (its `movedDown` leaves out keywords that are no longer ranked).
  function trackerPart({ tracker: t, drops, gains, moreGains }, days) {
    const list = (head, rows) => `<h4 class="se-kind">${head}</h4>
          <ul class="se-list se-changes">${rows.map(changeRow).join('')}</ul>`;
    const one = moreGains === 1;
    return `<div class="se-tracker" data-tracker="${esc(t.id)}">
          <h3 class="se-site">${esc(t.domain)}</h3>
          <p class="pg-line">${esc(`${t.top10} of ${t.keywords} in the top 10 · ${t.top3} in the top 3 · ${t.market}${t.status === 'paused' ? ' · paused' : ''}`)}</p>
          ${drops.length ? list('Biggest drops', drops) : `<p class="pg-line">No keyword on ${esc(t.domain)} fell in the last ${esc(days)} days.</p>`}
          ${gains.length ? list('Gains', gains) : ''}
          ${moreGains > 0 ? `<p class="pg-line">${moreGains}${gains.length ? ' more' : ''} keyword${one ? '' : 's'} rose and ${one ? 'is' : 'are'} not listed here.</p>` : ''}
        </div>`;
  }

  /**
   * SEARCH away from Google: the working site's rank changes, or one line on
   * why there are none and the next step. `view`:
   *   state         'ok', or a key of RANK_STATES
   *   days          the window the account compares over
   *   trackers      the site's: [{ tracker, drops, gains, moreGains }]; a drop
   *                 or gain is { keyword, from, to, out, since, href }, `href`
   *                 null for no link; `moreGains` rose and are not in `gains`
   *   trackerUrl    the rank tracker on the site, or null
   *   reconnectUrl  where a key with the scope is made, or null
   *   problem       'unavailable': the reason, when there is a better one
   */
  function rankView({ state, days, trackers, trackerUrl, reconnectUrl, problem }) {
    let part;
    if (state !== 'ok') {
      const [text, label] = RANK_STATES[state];
      const line = state === 'unavailable' && problem ? `${problem}. ${LATER}` : text;
      const next = state === 'reconnect' && reconnectUrl ? outLink(reconnectUrl, 'Reconnect →')
        : label ? `<button type="button" class="sp-ctx-btn" data-act="connect">${label}</button>` : '';
      part = `<p class="pg-line" role="status">${esc(line)}</p>${next ? `
        <p class="pg-line se-act">${next}</p>` : ''}`;
    } else {
      part = `${trackers.length ? trackers.map((t) => trackerPart(t, days)).join('\n        ')
        : '<p class="pg-line">No rank tracker for this site yet.</p>'}
        ${trackerUrl ? `<p class="pg-line se-act">${outLink(trackerUrl, trackers.length ? 'Open the rank tracker →' : 'Track keywords →')}</p>` : ''}`;
    }
    return `<section>
        <h2 class="pg-eyebrow">Rank changes${state === 'ok' && trackers.length ? ` · last ${esc(days)} days` : ''}</h2>
        ${part}
      </section>
      <section><p class="pg-line">Open a Google results page to see your positions here.</p></section>`;
  }

  const MOVED = 'You have moved to another page. This saves the page above.';
  const NO_KIND = 'Choose at least one kind.';

  /**
   * The Save opportunity form. `existing`: the page has an entry for this
   * site, which this edits. save-opportunity.js reads the ticked kinds and
   * the note back from the fields, and fills #soMoved when the tab moves.
   */
  function saveForm({ url, title, site, kinds: ticked, note, moved, existing }) {
    const text = note || '';
    // A parser drops the first line break in a textarea, so one is added.
    return `<form class="so" id="soForm" aria-labelledby="soHead">
      <h2 class="so-head" id="soHead">${existing ? 'Edit saved opportunity' : 'Save opportunity'}</h2>
      ${title ? `<p class="so-title">${esc(title)}</p>` : ''}
      <p class="so-url">${esc(url)}</p>
      <p class="so-moved" id="soMoved" role="status"${moved ? `>${MOVED}` : ' hidden>'}</p>
      <p class="so-site">${site ? `For <b>${esc(site)}</b>` : 'No site'}</p>
      <fieldset class="so-kinds"><legend>Kinds</legend>
        ${saved.KINDS.map((k) => `<label><input type="checkbox" name="kind" value="${k.id}"${ticked.includes(k.id) ? ' checked' : ''}> ${esc(k.label)}</label>`).join('\n        ')}
      </fieldset>
      <div class="so-note-head"><label for="soNote">Note</label><span id="soCount">${noteCount(text)}</span></div>
      <textarea id="soNote" rows="2" maxlength="${saved.NOTE_MAX}" aria-describedby="soCount">\n${esc(text)}</textarea>
      <p class="so-error" id="soError" role="alert" hidden></p>
      <div class="so-actions">
        <button type="submit" class="sp-btn-main" id="soSave" aria-describedby="soWhy"${ticked.length ? '' : ' disabled'}>Save</button>
        <span class="so-why" id="soWhy" aria-live="polite">${ticked.length ? '' : NO_KIND}</span>
        <button type="button" class="sp-ctx-btn" data-do="cancel">Cancel</button>
        ${existing ? '<button type="button" class="sp-ctx-btn" data-do="delete">Delete</button>' : ''}
      </div>
    </form>`;
  }

  /** The note's length against its limit. */
  function noteCount(note) {
    return `${note.length} of ${saved.NOTE_MAX}`;
  }

  /** Entries as SAVED lists and exports them: the newest first. */
  function newestFirst(entries) {
    return entries.slice().reverse().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  function savedDate(time) {
    const date = new Date(typeof time === 'number' ? time : NaN);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function outletPart(e, { outlets, outletNote, busy, sent }) {
    if (!e.kinds.includes('link_target')) return '';
    if (!outlets) return outletNote ? `<p class="wk-line wk-outlet-note">${esc(outletNote)}</p>` : '';
    const label = busy.has(e.id) ? 'Adding…' : sent.has(e.id) ? 'Added as outlet' : '';
    // Not `disabled`: the keyboard stays on it while the answer is awaited.
    return `<button type="button" class="sp-ctx-btn" data-do="outlet"${label ? ' aria-disabled="true"' : ''}>${label || 'Add as outlet'}</button>`;
  }

  function savedRow(e, more) {
    const outlet = outletPart(e, more);
    const labels = saved.KINDS.filter((k) => e.kinds.includes(k.id)).map((k) => k.label).join(', ');
    return `<li class="wk-row" data-id="${esc(e.id)}">
        <p class="wk-title">${esc(e.title || e.host)}</p>
        <p class="wk-line">${esc([e.host, savedDate(e.savedAt)].filter(Boolean).join(' · '))}</p>
        <p class="wk-line">${esc(labels)}</p>
        ${more.sites ? `<p class="wk-line wk-for">For ${esc(e.site)}</p>` : ''}
        ${e.note ? `<p class="wk-note">${esc(e.note)}</p>` : ''}
        <div class="wk-actions">
          ${kinds.isWeb(e.url) ? `<a class="wk-open" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Open</a>` : ''}
          <button type="button" class="sp-ctx-btn" data-do="edit">Edit</button>
          <button type="button" class="sp-ctx-btn" data-do="delete">Delete</button>
          ${more.moveTo ? `<button type="button" class="sp-ctx-btn" data-do="move">Move to ${esc(more.moveTo)}</button>` : ''}
          ${more.outlets ? outlet : ''}
        </div>
        ${more.outlets ? '' : outlet}
      </li>`;
  }

  /**
   * SAVED's switch between SBWOpportunities.groups()'s three, '' when every
   * entry is the working site's. It changes what is listed, not the site.
   */
  function viewSwitch(groups, active, site) {
    if (!groups.none.length && !groups.other.length) return '';
    const labels = { site: site || 'No site', none: 'No site', other: 'Other sites' };
    return `<div class="sp-filters wk-views" role="group" aria-label="Saved for">
        ${Object.keys(labels).filter((v) => v === 'site' || groups[v].length).map((v) =>
          `<button type="button" class="sp-chip${v === active ? ' active' : ''}" data-view="${v}" aria-pressed="${v === active}">${esc(labels[v])} (${groups[v].length})</button>`).join('\n        ')}
      </div>`;
  }

  /**
   * WORK's SAVED: the entries of one view, with a chip per kind. `activeKind`
   * is a kind's id, or '' for all. `more`:
   *   sites       name the site on each row
   *   moveTo      the site a row can be moved to
   *   outlets     a link target can be sent to Link Building; `outletNote`
   *               is the line that says why not
   *   busy, sent  Sets of the IDs on their way there, and of those it has
   */
  function savedList(entries, activeKind, more = {}) {
    more = Object.assign({ busy: new Set(), sent: new Set() }, more);
    if (!entries.length) {
      return `<p class="sp-soon">Nothing saved for this site yet.</p>
        <p class="sp-soon">Open a page and click Save opportunity to keep it here.</p>`;
    }
    const chip = (id, label, count) =>
      `<button type="button" class="sp-chip${id === activeKind ? ' active' : ''}" data-kind="${id}" aria-pressed="${id === activeKind}">${esc(label)} ${count}</button>`;
    const shown = newestFirst(activeKind ? saved.byKind(entries, activeKind) : entries);
    return `<div class="sp-filters" role="group" aria-label="Kinds">
        ${chip('', 'All', entries.length)}
        ${saved.KINDS.map((k) => chip(k.id, k.label, saved.byKind(entries, k.id).length)).join('\n        ')}
      </div>
      ${shown.length ? `<ul class="wk-list">${shown.map((e) => savedRow(e, more)).join('\n      ')}</ul>`
        : '<p class="sp-soon">Nothing saved of this kind yet.</p>'}`;
  }

  /**
   * WORK's AUDITS: the new tab's audit rows (src/newtab/newtab.js), each with
   * the page's address, `detail` (auditDetail), its change and its score.
   */
  function auditList(rows) {
    if (!rows.length) {
      return '<p class="sp-soon">No audits yet. Scan a page under PAGE to start the list.</p>';
    }
    return `<ul class="wk-list">${rows.map((r) => `
      <li class="wk-audit">
        <span class="wk-audit-body">
          ${kinds.isWeb(r.url)
            ? `<a class="wk-audit-url" href="${esc(r.url)}" title="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a>`
            : `<span class="wk-audit-url">${esc(r.url)}</span>`}
          <span class="wk-line">${esc(r.detail)}</span>
        </span>
        ${r.delta ? `<span class="wk-delta" data-dir="${r.delta > 0 ? 'up' : 'down'}" title="Change since this page's previous capture">${r.delta > 0 ? '+' : '−'}${Math.abs(r.delta)}</span>` : ''}
        <span class="wk-score">${esc(r.score)}</span>
      </li>`).join('')}</ul>`;
  }

  /**
   * Does the account have Link Building data, from SBW.lb.results()'s answer?
   * A key without the scope has none to show; null when it is not known.
   */
  function hasLinks(res) {
    if (!res || !res.ok) return res && res.code === 'forbidden' ? false : null;
    const { funnel, spend, placements, sends } = res.data || {};
    const some = (list) => Array.isArray(list) && list.length > 0;
    return some(placements) || some(sends) || Number(spend && spend.totalUsd) > 0 ||
      Object.values(funnel || {}).some((n) => Number(n) > 0);
  }

  /** Does accountState()'s `state` have a key that is not known to be refused? */
  function isConnected(state) {
    return state === 'connected' || state === 'unverified' || state === 'collection_off';
  }

  /** An entry's page in a message: its title, or its host. */
  function pageName(entry) {
    return shorten(entry.title || entry.host, 60);
  }

  /** How old an analysis is, from its `capturedAt`; '' when it has none. */
  function scannedLine(capturedAt, now) {
    const at = Date.parse(capturedAt);
    if (Number.isNaN(at)) return '';
    const minutes = Math.floor(((typeof now === 'number' ? now : Date.now()) - at) / 60000);
    if (minutes < 1) return 'Scanned just now';
    const [n, unit] = minutes < 60 ? [minutes, 'minute'] : [Math.floor(minutes / 60), 'hour'];
    return `Scanned ${n} ${unit}${n === 1 ? '' : 's'} ago`;
  }

  const MARKS = {
    connected: ['Connected', 'Connected. Captures sync.'],
    unverified: ['Key not checked', 'Your API key is on this device; it is checked the first time it is used.'],
    invalid: ['Reconnect', 'Your API key was rejected. Reconnect in settings to sync again.'],
    collection_off: ['Sync off', 'Connected, but capture sync is off in settings.'],
    no_key: ['Signed out', 'Signed out. Page checks still work, on this device.'],
    unknown: ['Unknown', 'Your account could not be read on this device. Page checks still work.']
  };

  /**
   * The header's account button, from accountState(): its short text, its
   * tooltip and its name for a screen reader. Plain text, not markup.
   */
  function accountMark(account) {
    const { state, email } = account || {};
    const named = state === 'connected' && email;
    const [text, title] = MARKS[state] || MARKS.unknown;
    return {
      text: named ? email.slice(0, 2).toUpperCase() : text,
      title: named ? `Connected as ${email}. Captures sync.` : title,
      label: `Account: ${named ? `connected as ${email}` : text.toLowerCase()}. Open settings.`
    };
  }

  /**
   * The remembered location beside the site, from SBWWorkingOn.locationFor.
   * Null when the site has one business, or several and none chosen yet.
   */
  function locationText(found) {
    const b = found && found.status === 'chosen' && found.business;
    return b ? [b.name, b.city].filter(Boolean).join(', ') : null;
  }

  /**
   * Is `run` still the panel's current repaint? frame.js writes the number
   * on the body; a tab module checks it after every await.
   */
  function isCurrent(body, run) {
    return body.dataset.run === String(run);
  }

  return {
    header, viewingText, viewingParts, scanLine, settled, tabFor, tabAfterKey,
    paintTablist, bindTablist, localState, citationOn, directoryCard, searchReading, searchSummary,
    rankTrackers, rankState, rankView,
    scannedLine, accountMark, locationText, isCurrent,
    saveForm, noteCount, MOVED, NO_KIND, viewSwitch, savedList, newestFirst, auditList, hasLinks,
    isConnected, pageName
  };
});
