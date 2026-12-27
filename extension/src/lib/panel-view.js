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
// src/lib/page-kind.js, and exports via CommonJS when loaded by Vitest.

(function (factory) {
  var kinds = (typeof globalThis !== 'undefined' && globalThis.SBWPageKind) ||
    (typeof require === 'function' ? require('./page-kind.js') : null);
  var api = factory(kinds);
  if (typeof globalThis !== 'undefined') globalThis.SBWPanelView = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function (kinds) {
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

  /**
   * What a scan does with the analysis, for accountState()'s answer
   * (src/lib/sbw-data.js). syncCapture (src/lib/api.js) sends whenever a key
   * is stored and sending is on, checked or rejected key alike, so only an
   * account with no key or with sending off reads as "this browser only".
   * `collecting` is read as well as `state`: a rejected key hides that
   * sending is off. A refused capture is sent again once a key verifies.
   */
  function scanLine(account) {
    const { state, collecting } = account || {};
    if (state === 'no_key' || state === 'collection_off' || collecting === false) {
      return "Scanning keeps this page's analysis in this browser only.";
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
    if (!site) return 'no-site';
    if (location.status === 'none') return 'no-business';
    return location.business ? 'ready' : 'choose';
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
    paintTablist, bindTablist, localState, citationOn, directoryCard,
    scannedLine, accountMark, locationText, isCurrent
  };
});
