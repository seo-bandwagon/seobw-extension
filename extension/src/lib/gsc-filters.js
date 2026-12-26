// SEO Bandwagon — query filters for Search Console (1.21.0)
//
// A "Query filters" button under the tabs of the Performance report opens a
// menu of ready-made regex filters, and the person's own saved ones. A click
// opens the same report with that filter in its address: Search Console keeps
// its query filter in `query`, and reads
//   ~regex   as Custom (regex), Matches regex
//   _regex   as Custom (regex), Doesn't match regex
// (read from the addresses Search Console itself writes, 2026-12-26; `!` is
// an exact query and `-` is "not containing"). Every other filter and the
// dates stay as they are.
//
// Search Console's regex is RE2: no lookahead, so "without bot queries" is
// written into each pattern (see showPattern).
//
// Nothing here is sent anywhere. Saved filters stay in storage.local.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWGscFilters = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const HOST_CLASS = 'seo-bw-query-filters';
  const STORAGE_KEY = 'sbwQueryFilters';
  const MAX_REGEX = 4096; // Search Console's own limit
  const MAX_SAVED = 20;
  const LENGTHS = [7, 8, 10];

  // Rank trackers' queries: a number, a colon, the search ("17536: rank tracking").
  const BOTS = '^\\d+:';
  const WORDS = {
    comparisons: 'vs|versus|compare[sd]?|comparing|comparisons?|alternatives?|competitors?|instead of|replacements?|better than|differences? between|switch(ing)? (from|to)|substitutes?|similar to|equivalent to',
    buying: 'buy|purchase|price[sd]?|pricing|costs?|cheap(er|est)?|affordable|discounts?|coupons?|deals?|quotes?|reviews?|best|hire|for sale|near me'
  };
  const QUESTIONS = "^(who|whos|whose|what|whats|when|where|why|which|how|can|could|do|does|did|is|are|should|will|would)\\b";

  const PRESETS = [
    { id: 'bots', label: 'Bot queries', hint: 'a number and a colon first', hide: true },
    { id: 'long', label: 'Long queries', hint: 'often typed or spoken to an AI', hide: false },
    { id: 'comparisons', label: 'Comparisons', hint: 'vs, alternative, better than', hide: true },
    { id: 'buying', label: 'Buying', hint: 'price, cost, best, reviews', hide: true },
    { id: 'questions', label: 'Questions', hint: 'who, what, how, can', hide: true }
  ];

  /**
   * The regex whose matches are the queries to show.
   * `noBots` leaves out queries that begin with a number and a colon:
   *  - long: the first word may be anything but digits then a colon;
   *  - words: what comes before the word either is empty or has, right after
   *    its leading digits, something other than a colon;
   *  - questions begin with a word, so a bot query never matches.
   */
  function showPattern(id, opts) {
    const words = opts && LENGTHS.includes(opts.words) ? opts.words : LENGTHS[0];
    const noBots = !opts || opts.noBots !== false;
    if (id === 'bots') return BOTS;
    if (id === 'questions') return QUESTIONS;
    if (id === 'long') {
      return noBots
        ? '^(\\d*[^\\s\\d:]\\S*|\\d+|:\\S*)\\s+(\\S+\\s+){' + (words - 2) + ',}\\S+$'
        : '^(\\S+\\s+){' + (words - 1) + ',}\\S+$';
    }
    if (!Object.prototype.hasOwnProperty.call(WORDS, id)) return '';
    return (noBots ? '^(\\d*[^\\d:].*)?' : '') + '\\b(' + WORDS[id] + ')\\b';
  }

  /** The regex whose matches are the queries to hide: the bots too, with `noBots`. */
  function hidePattern(id, opts) {
    const plain = showPattern(id, Object.assign({}, opts, { noBots: false }));
    if (!plain || id === 'bots') return plain;
    return !opts || opts.noBots !== false ? BOTS + '|' + plain : plain;
  }

  /** The Performance report for Google Search; Discover and News have no queries. */
  function isSearchReport(href) {
    try {
      return /\/search-console\/performance\/search-analytics\/?$/.test(new URL(href).pathname);
    } catch (e) {
      return false;
    }
  }

  /** The same report with this query filter, or with none when `regex` is ''. */
  function filterUrl(href, regex, mode) {
    const url = new URL(href);
    url.searchParams.delete('query');
    if (regex) url.searchParams.set('query', (mode === 'hide' ? '_' : '~') + regex);
    // As Search Console writes it: ~ itself, and a space as %20, not +.
    url.search = url.search.replace(/\+/g, '%20').replace(/%7E/gi, '~');
    return url.toString();
  }

  /** The regex filter in an address, `{ mode, regex }`, or null. */
  function activeFilter(href) {
    let q = '';
    try { q = new URL(href).searchParams.get('query') || ''; } catch (e) { return null; }
    if (q.length < 2 || (q[0] !== '~' && q[0] !== '_')) return null;
    return { mode: q[0] === '_' ? 'hide' : 'show', regex: q.slice(1) };
  }

  /** What to call a filter: its preset's or saved name, else "Your regex". */
  function nameOf(active, saved) {
    if (!active) return '';
    const make = active.mode === 'hide' ? hidePattern : showPattern;
    for (const p of PRESETS) {
      for (const noBots of [true, false]) {
        for (const words of p.id === 'long' ? LENGTHS : [LENGTHS[0]]) {
          if (make(p.id, { words, noBots }) === active.regex) return p.id === 'long' ? p.label + ', ' + words + '+ words' : p.label;
        }
      }
    }
    const own = (saved || []).find((s) => s.regex === active.regex);
    return own ? own.name : 'Your regex';
  }

  /** Why Search Console would refuse a regex, or ''. */
  function regexProblem(regex) {
    if (!regex) return 'Enter a regex.';
    if (regex.length > MAX_REGEX) return 'Search Console takes up to 4,096 characters.';
    const pairs = regex.match(/\\[\s\S]/g) || [];
    const bare = regex.replace(/\\[\s\S]/g, '__');
    if (/\(\?(=|!|<=|<!)/.test(bare)) return 'Search Console does not support lookahead or lookbehind, such as (?! or (?=.';
    if (pairs.some((p) => /[1-9]/.test(p[1]))) return 'Search Console does not support backreferences, such as \\1.';
    try {
      // RE2's own spellings, which this browser's regex does not share.
      new RegExp(regex.replace(/\(\?P</g, '(?<').replace(/\(\?-?[imsU]+(-[imsU]+)?\)/g, '').replace(/\(\?-?[imsU]+(-[imsU]+)?:/g, '(?:'));
    } catch (e) {
      return 'This regex has a mistake in it, such as a bracket that is not closed.';
    }
    return '';
  }

  function cleanSettings(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
      words: LENGTHS.includes(r.words) ? r.words : LENGTHS[0],
      noBots: r.noBots !== false,
      saved: (Array.isArray(r.saved) ? r.saved : [])
        .filter((s) => s && typeof s.name === 'string' && s.name && typeof s.regex === 'string' && s.regex)
        .slice(0, MAX_SAVED).map((s) => ({ name: s.name, regex: s.regex }))
    };
  }

  // --- The menu -------------------------------------------------------------

  // Search Console has no dark theme, so neither has this.
  const CSS = `
    :host { all: initial; display: block; position: relative; z-index: 5; }
    .bar { display: flex; align-items: center; gap: 10px; padding: 10px 20px 2px; font: 13px/1.4 Roboto, system-ui, sans-serif; color: #1f1f1f; }
    .now { color: #5f6368; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    button, input, select { font: inherit; color: inherit; box-sizing: border-box; }
    button { cursor: pointer; border: 1px solid #747775; border-radius: 8px; background: #fff; padding: 5px 12px; }
    button:hover { background: #f5f5f5; border-color: #000022; }
    button.link { border: 0; background: none; padding: 4px 6px; color: #c2185b; }
    button.link:hover { text-decoration: underline; }
    button.main { background: #c2185b; border-color: #c2185b; color: #fff; }
    button[aria-pressed="true"] { background: #c2185b; border-color: #c2185b; color: #fff; }
    :focus-visible { outline: 2px solid #c2185b; outline-offset: 2px; }
    .menu { position: absolute; top: 100%; left: 20px; margin-top: 6px; width: 460px; max-width: calc(100vw - 48px); box-sizing: border-box; padding: 8px 16px 12px;
      background: #fff; color: #1f1f1f; border: 1px solid #dadce0; border-radius: 12px; box-shadow: 0 6px 24px rgba(0, 0, 34, .22); font: 13px/1.4 Roboto, system-ui, sans-serif; }
    [hidden] { display: none !important; }
    .row { display: flex; align-items: center; gap: 6px; padding: 7px 0; border-bottom: 1px solid #ececf0; }
    .text { flex: 1; min-width: 0; }
    .label { font-weight: 500; overflow-wrap: anywhere; }
    .hint { color: #5f6368; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    select { border: 1px solid #747775; border-radius: 8px; padding: 4px 6px; background: #fff; }
    .check { display: flex; align-items: center; gap: 8px; padding: 10px 0 4px; }
    .check input { margin: 0; accent-color: #c2185b; }
    .head { margin: 12px 0 0; font-weight: 600; }
    form { display: grid; gap: 6px; margin-top: 8px; }
    form input { width: 100%; border: 1px solid #747775; border-radius: 8px; padding: 6px 10px; background: #fff; }
    form input.regex { font-family: ui-monospace, Menlo, Consolas, monospace; }
    .problem { margin: 0; color: #b3261e; }
    .problem:empty { display: none; }
    .foot { margin: 10px 0 0; color: #5f6368; font-size: 12px; }
  `;

  /** The dimension tabs on screen. Search Console keeps the last view, hidden, in the page. */
  function tabsOnScreen(doc) {
    const lists = [...doc.querySelectorAll('[role="tablist"]')].filter((t) => t.querySelectorAll('[role="tab"]').length > 1);
    return lists.filter((t) => t.getClientRects().length > 0).pop() || lists.pop() || null;
  }

  // The whole row the tabs are in: their own flex row's outermost box.
  function anchorOf(tabs) {
    let node = tabs;
    const view = tabs.ownerDocument.defaultView;
    for (let i = 0; i < 4 && node.parentElement && /flex/.test(view.getComputedStyle(node.parentElement).display); i++) node = node.parentElement;
    return node;
  }

  /**
   * deps: doc, href() the report's address now, go(url) opens one,
   * store { get() → Promise<raw>, set(value) → Promise }.
   * Answers { apply(), remove() }; apply() changes nothing when nothing changed.
   */
  function create(deps) {
    const { doc } = deps;
    let settings = cleanSettings(null);
    let host = null;
    let ui = null;
    let painted = '';

    function el(tag, props, ...kids) {
      const node = doc.createElement(tag);
      for (const [k, v] of Object.entries(props || {})) {
        if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      }
      node.append(...kids);
      return node;
    }

    const load = () => Promise.resolve().then(() => deps.store.get()).then((raw) => { settings = cleanSettings(raw); }, () => {});
    const save = () => Promise.resolve().then(() => deps.store.set(settings)).catch(() => {});
    const go = (regex, mode) => deps.go(filterUrl(deps.href(), regex, mode));

    function toggle(open) {
      ui.menu.hidden = !open;
      ui.button.setAttribute('aria-expanded', String(open));
    }

    function pair(name, active, show, hide) {
      const one = (text, mode, regex) => el('button', {
        type: 'button', 'aria-label': text + ' ' + name,
        'aria-pressed': String(!!active && active.mode === mode && active.regex === regex()),
        onclick: () => go(regex(), mode)
      }, text);
      return hide ? [one('Show', 'show', show), one('Hide', 'hide', hide)] : [one('Show', 'show', show)];
    }

    function rows(active) {
      const out = PRESETS.map((p) => {
        const label = p.label.toLowerCase();
        const text = el('div', { class: 'text' }, el('div', { class: 'label' }, p.label), el('div', { class: 'hint' }, p.hint));
        const row = el('div', { class: 'row' }, text);
        if (p.id === 'long') {
          const pick = el('select', { 'aria-label': 'Shortest long query', onchange: () => { settings.words = Number(pick.value); save(); paint(true); } },
            ...LENGTHS.map((n) => el('option', { value: String(n) }, n + '+ words')));
          pick.value = String(settings.words);
          row.append(pick);
        }
        row.append(...pair(label, active, () => showPattern(p.id, settings), p.hide ? () => hidePattern(p.id, settings) : null));
        return row;
      });
      const box = el('input', { type: 'checkbox', onchange: () => { settings.noBots = box.checked; save(); paint(true); } });
      box.checked = settings.noBots;
      out.push(el('label', { class: 'check' }, box, 'Leave out bot queries'));
      if (settings.saved.length) out.push(el('p', { class: 'head' }, 'Your saved filters'));
      for (const s of settings.saved) {
        out.push(el('div', { class: 'row' },
          el('div', { class: 'text' }, el('div', { class: 'label' }, s.name), el('div', { class: 'hint', title: s.regex }, s.regex)),
          ...pair(s.name, active, () => s.regex, () => s.regex),
          el('button', { type: 'button', class: 'link', 'aria-label': 'Remove ' + s.name, onclick: () => {
            load().then(() => { settings.saved = settings.saved.filter((x) => x.name !== s.name); save(); paint(true); });
          } }, 'Remove')));
      }
      return out;
    }

    function saveForm() {
      const name = el('input', { type: 'text', placeholder: 'Name', 'aria-label': 'Name', maxlength: '60' });
      const regex = el('input', { type: 'text', class: 'regex', placeholder: 'Regex', 'aria-label': 'Regex', spellcheck: 'false', autocomplete: 'off' });
      const problem = el('p', { class: 'problem', role: 'alert' });
      const form = el('form', { hidden: '', onsubmit: (e) => {
        e.preventDefault();
        const entry = { name: name.value.trim(), regex: regex.value.trim() };
        const why = !entry.name ? 'Enter a name.' : regexProblem(entry.regex);
        problem.textContent = why;
        if (why) return;
        load().then(() => {
          const others = settings.saved.filter((s) => s.name !== entry.name);
          if (others.length >= MAX_SAVED) { problem.textContent = 'You can save up to ' + MAX_SAVED + ' filters.'; return; }
          settings.saved = others.concat(entry);
          save();
          name.value = regex.value = '';
          form.hidden = true;
          open.hidden = false;
          paint(true);
        });
      } }, name, regex, problem, el('div', null, el('button', { type: 'submit', class: 'main' }, 'Save')));
      const open = el('button', { type: 'button', class: 'link', onclick: () => {
        const now = activeFilter(deps.href());
        if (now && nameOf(now, settings.saved) === 'Your regex') regex.value = now.regex; // the one in use is the likely one
        form.hidden = false;
        open.hidden = true;
        name.focus();
      } }, '+ Save a regex');
      return [open, form];
    }

    function paint(force) {
      if (!host) return;
      const href = deps.href();
      if (!force && painted === href) return;
      painted = href;
      const active = activeFilter(href);
      ui.now.textContent = active ? nameOf(active, settings.saved) + (active.mode === 'hide' ? ': hidden' : ': shown') : '';
      ui.clear.hidden = !active;
      ui.rows.replaceChildren(...rows(active));
    }

    function outside(e) {
      if (host && !ui.menu.hidden && !(e.composedPath && e.composedPath().includes(host))) toggle(false);
    }

    function mount(anchor) {
      host = el('div', { class: HOST_CLASS });
      const button = el('button', { type: 'button', 'aria-expanded': 'false', onclick: () => {
        if (!ui.menu.hidden) return toggle(false);
        load().then(() => { paint(true); toggle(true); });
      } }, 'Query filters');
      const now = el('span', { class: 'now', role: 'status' });
      const clear = el('button', { type: 'button', class: 'link', hidden: '', onclick: () => go('') }, 'Clear');
      const list = el('div');
      const menu = el('div', { class: 'menu', role: 'group', 'aria-label': 'Query filters', hidden: '' }, list, ...saveForm(),
        el('p', { class: 'foot' }, 'From SEO Bandwagon. A filter replaces the report’s query filter and keeps your dates and other filters. Saved filters stay in this browser.'));
      const style = el('style');
      style.textContent = CSS;
      host.attachShadow({ mode: 'open' }).append(style, el('div', { class: 'bar' }, button, now, clear), menu);
      // Search Console's own shortcuts must not hear what is typed here.
      for (const type of ['keydown', 'keyup', 'keypress']) {
        host.addEventListener(type, (e) => {
          e.stopPropagation();
          if (type === 'keydown' && e.key === 'Escape' && !ui.menu.hidden) { toggle(false); ui.button.focus(); }
        });
      }
      ui = { button, now, clear, menu, rows: list };
      anchor.after(host);
      doc.addEventListener('click', outside, true);
      paint(true);
      load().then(() => paint(true));
    }

    function remove() {
      if (host) host.remove();
      host = null;
      ui = null;
      doc.removeEventListener('click', outside, true);
      doc.querySelectorAll('.' + HOST_CLASS).forEach((n) => n.remove()); // one an update left behind
    }

    function apply() {
      const tabs = isSearchReport(deps.href()) ? tabsOnScreen(doc) : null;
      if (!tabs) {
        if (host || doc.querySelector('.' + HOST_CLASS)) remove();
        return;
      }
      const anchor = anchorOf(tabs);
      if (host && anchor.nextElementSibling === host) return paint(false);
      remove();
      mount(anchor);
    }

    return { apply, remove };
  }

  return { HOST_CLASS, STORAGE_KEY, LENGTHS, PRESETS, showPattern, hidePattern, isSearchReport, filterUrl, activeFilter, nameOf, regexProblem, cleanSettings, create };
});
