// SEO Bandwagon — the panel on Bing's AI Performance page
//
// Bing Webmaster Tools' AI Performance page hands over its figures as CSV
// files the page makes itself: a click on Download puts a blob: link in the
// page and clicks it. This script sees that click, reads the file the page
// already made, and offers to save it to the person's account. Their own
// download goes on as always.
//
// It never clicks Download, reads figures off the page or asks Bing for
// anything, and nothing is sent without a real click on Save (`isTrusted`).
// The worker checks the key and the person's yes and does the sending
// (src/lib/bing-files-service.js); this script has no key.
//
// It is registered at run time, only while the person has it turned on
// (src/lib/bing-access.js), for all of Webmaster Tools, which is one app that
// changes pages without loading them. It acts on the AI Performance page only.
//
// Dual export: starts itself as a content script, exports start() for tests.

(function (factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    api.run();
  }
})(function () {
  'use strict';

  const HOST_ID = 'sbw-bing-ai';
  const MAX_ROWS = 5;
  const KIND_WORDS = { days: 'by day', pages: 'by page', searches: 'by search' };
  const PERIODS = [['7d', '7 D'], ['30d', '30 D'], ['3m', '3 M'], ['6m', '6 M']];

  const CSS = `
    :host { all: initial; }
    .panel {
      --surface: #F5F5F5; --ink: #000022; --muted: rgba(0, 0, 34, 0.68); --line: rgba(0, 0, 34, 0.14);
      --line-strong: rgba(0, 0, 34, 0.5); --accent: #C2185B; --on-accent: #FFFFFF; --input: #FFFFFF;
      position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; width: 340px; max-width: calc(100vw - 32px);
      max-height: calc(100vh - 32px); overflow-y: auto; box-sizing: border-box; padding: 12px 14px;
      background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 10px;
      box-shadow: 0 6px 24px rgba(0, 0, 34, 0.28); font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      .panel {
        --surface: #000022; --ink: #F5F5F5; --muted: rgba(245, 245, 245, 0.72); --line: rgba(245, 245, 245, 0.16);
        --line-strong: rgba(245, 245, 245, 0.5); --accent: #F53796; --on-accent: #000022; --input: #1A1A38;
        color-scheme: dark;
      }
    }
    .brand { margin: 0 0 4px; font-size: 12px; font-weight: 600; color: var(--muted); }
    .row { padding: 10px 0; border-top: 1px solid var(--line); }
    .title { font-weight: 600; }
    .file { color: var(--muted); font-size: 12px; overflow-wrap: anywhere; }
    .ask, .status { margin: 8px 0 0; }
    .status:empty { display: none; }
    .buttons, .periods, .days { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    button, input { font: inherit; color: inherit; border: 1px solid var(--line-strong); border-radius: 6px; padding: 4px 10px; background: transparent; }
    button { cursor: pointer; }
    button:hover { border-color: var(--ink); }
    button.main, button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 600; }
    button:disabled, button.main:disabled { cursor: default; background: transparent; border-color: var(--line); color: var(--muted); font-weight: 400; }
    input { background: var(--input); }
    label { display: flex; align-items: center; gap: 6px; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  `;

  /**
   * deps: doc, files (SBWBingFiles), href() the address now, alive() false
   * once the extension was updated or removed, isTrusted(event), today() as
   * YYYY-MM-DD, read(url) → Promise<Blob>, send(message) → Promise<answer>.
   * Answers stop(), with stop.listening(false) to notice no more downloads
   * and leave an open panel to say why.
   */
  function start(deps) {
    const { doc, files: F } = deps;
    let rows = []; // newest first
    let host = null;
    let list = null;

    function el(tag, props, ...kids) {
      const node = doc.createElement(tag);
      for (const [k, v] of Object.entries(props || {})) {
        if (k === 'class') node.className = v;
        else if (k === 'onclick') node.addEventListener('click', v);
        else node.setAttribute(k, v);
      }
      node.append(...kids.filter((x) => x !== null && x !== undefined));
      return node;
    }

    function mount() {
      if (host) return;
      host = el('div', { id: HOST_ID });
      list = el('div');
      const style = el('style');
      style.textContent = CSS;
      host.attachShadow({ mode: 'open' }).append(style,
        el('section', { class: 'panel', 'aria-label': 'SEO Bandwagon' }, el('p', { class: 'brand' }, 'SEO Bandwagon'), list));
      doc.documentElement.append(host);
    }

    function drop(row) {
      rows = rows.filter((r) => r !== row);
      row.node.remove();
      if (!rows.length && host) { host.remove(); host = null; }
    }

    function add(row) {
      mount();
      row.node = el('div', { class: 'row', role: 'group', 'aria-label': row.title });
      row.body = el('div');
      // Stays in place while the row changes, so a screen reader hears it.
      row.status = el('p', { class: 'status', role: 'status' });
      row.buttons = el('div', { class: 'buttons' });
      row.node.append(el('div', { class: 'title' }, row.title), el('div', { class: 'file' }, row.fileName), row.body, row.status, row.buttons);
      rows.unshift(row);
      list.prepend(row.node);
      if (rows.length > MAX_ROWS) {
        const old = [...rows].reverse().find((r) => r.state !== 'saving');
        if (old) drop(old);
      }
    }

    const open = (page, site) => () => { deps.send(site ? { action: 'bingOpen', page, site } : { action: 'bingOpen', page }); };
    const button = (text, onclick, main) => el('button', main ? { type: 'button', class: 'main', onclick } : { type: 'button', onclick }, text);

    /** The row in a state: its words, then its buttons, Dismiss always last. */
    function show(row, state, words, buttons) {
      row.state = state;
      if (state !== 'ask') row.body.replaceChildren();
      row.status.textContent = words;
      const dismiss = state === 'saving' ? [] : [button('Dismiss', () => drop(row))];
      row.buttons.replaceChildren(...(buttons || []), ...dismiss);
    }

    function latestDay() {
      const d = new Date(deps.today() + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + 1); // it may be tomorrow where Bing is
      return d.toISOString().slice(0, 10);
    }

    function ask(row) {
      const save = button('Save', (e) => { if (deps.isTrusted(e)) send(row); }, true);
      const enough = () => {
        const p = F.periodOf(row.period);
        save.disabled = row.kind !== 'days' && !(p && (p.preset || p.to <= latestDay()));
      };
      show(row, 'ask', '', [save]);
      row.body.replaceChildren();
      if (row.kind !== 'days') {
        const had = row.period; // chosen before going to connect or to Settings
        const days = el('div', { class: 'days' });
        const from = el('input', { type: 'date', max: latestDay() });
        const to = el('input', { type: 'date', max: latestDay() });
        const custom = () => { row.period = { from: from.value, to: to.value }; enough(); };
        const typed = !!had && !had.preset;
        if (typed) { from.value = had.from; to.value = had.to; }
        from.addEventListener('input', custom);
        to.addEventListener('input', custom);
        days.append(el('label', null, 'From', from), el('label', null, 'to', to));
        const picks = [];
        const pick = (text, pressed, chosen) => {
          const b = el('button', {
            type: 'button', 'aria-pressed': String(pressed), onclick: () => {
              picks.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
              chosen();
              enough();
            }
          }, text);
          picks.push(b);
          return b;
        };
        const periods = el('div', { class: 'periods', role: 'group', 'aria-label': 'Which dates does this file cover?' },
          ...PERIODS.map(([preset, text]) => pick(text, !!had && had.preset === preset, () => { days.style.display = 'none'; row.period = { preset }; })),
          pick('Custom', typed, () => { days.style.display = ''; custom(); }));
        days.style.display = typed ? '' : 'none';
        row.body.append(el('p', { class: 'ask' }, 'Which dates does this file cover?'), periods, days);
      }
      enough();
    }

    async function send(row) {
      show(row, 'saving', 'Saving…');
      const message = { action: 'bingFileSave', text: row.text, fileName: row.fileName, site: row.site };
      const period = row.kind === 'days' ? null : F.periodOf(row.period);
      if (period) message.period = period;
      answered(row, await deps.send(message));
    }

    function answered(row, res) {
      const again = button('Try again', (e) => { if (deps.isTrusted(e)) send(row); });
      const seeIt = button('Open AI Search', open('ai-search', row.site));
      const state = res && res.state;
      if (state === 'saved') {
        const n = Number(res.citations) || 0;
        return show(row, 'done', `Saved. ${n.toLocaleString()} ${n === 1 ? 'citation' : 'citations'}.`, [seeIt]);
      }
      if (state === 'already') return show(row, 'done', 'Already saved.', [seeIt]);
      if (state === 'no_key') return show(row, 'waiting', 'Connect free to save this file.', [button('Connect free', open('connect'), true)]);
      if (state === 'needs_consent') return show(row, 'waiting', 'Saving Bing files is turned off.', [button('Settings', open('settings'), true)]);
      const code = state === 'error' ? res.code : 'unavailable';
      // Not 'waiting': coming back tells whether there is a key, not whether
      // it is the new one, so the person says when to try.
      if (code === 'reconnect') {
        return show(row, 'done', 'Reconnect your account to save this file.', [button('Connect', open('connect'), true), again]);
      }
      if (code === 'too_large') return show(row, 'done', 'This file is over 5 MB. Export a shorter period.');
      if (code === 'account_changed') {
        return show(row, 'done', 'This file went to the account that was connected when you pressed Save. This browser is now connected to another account.', [again]);
      }
      if (res && res.message) return show(row, 'done', res.message);
      if (code === 'rate_limited') {
        return show(row, 'done', `Too many files at once. Try again in ${Number(res.retryAfter) || 60} seconds.`, [again]);
      }
      if (code === 'unavailable') return show(row, 'done', 'SEO Bandwagon did not answer. Your file is in your downloads.', [again]);
      return show(row, 'done', 'This file was not saved. It is in your downloads.', [again]);
    }

    // Connecting and Settings happen in another tab: ask again on the way back.
    async function back() {
      if (doc.visibilityState === 'hidden' || !rows.some((r) => r.state === 'waiting')) return;
      const now = await deps.send({ action: 'bingFileReady' });
      if (!now || !now.hasKey || !now.accepted) return;
      rows.filter((r) => r.state === 'waiting').forEach(ask);
    }

    function onClick(event) {
      const target = event.target;
      const link = target && target.closest ? target.closest('a[download]') : null;
      if (!link || !link.href.startsWith('blob:') || !/\.csv$/i.test(link.download)) return;
      if (!deps.alive() || !F.isReportPage(deps.href())) return;
      // Now, in the click: Bing's page may drop the file's address right after.
      const reading = deps.read(link.href);
      offer(link.download, reading).catch(() => {});
    }

    async function offer(fileName, reading) {
      const file = await reading.catch(() => null);
      const text = file && file.size <= F.MAX_BYTES ? await file.text().catch(() => null) : null;
      const now = await deps.send({ action: 'bingFileReady' });
      if (now && !now.accepted) listening(false);
      if (!now || !now.accepted) return;
      const name = F.readName(fileName);
      const row = {
        fileName, text, site: name ? name.site : null, kind: name ? name.kind : null, period: null, state: 'ask',
        title: name ? `Citations ${KIND_WORDS[name.kind]} for ${name.site}` : 'A file from Bing'
      };
      add(row);
      const byHand = [button('Open AI Search', open('ai-search', row.site))];
      if (!name) show(row, 'done', 'SEO Bandwagon does not recognize this file. You can add it on your AI Search page.', byHand);
      else if (file && file.size > F.MAX_BYTES) answered(row, { state: 'error', code: 'too_large' });
      else if (text === null) show(row, 'done', 'This file could not be read here. You can add it on your AI Search page.', byHand);
      else if (!now.hasKey) answered(row, { state: 'no_key' });
      else ask(row);
    }

    function listening(on) {
      if (on) doc.addEventListener('click', onClick, true);
      else doc.removeEventListener('click', onClick, true);
    }

    listening(true);
    doc.addEventListener('visibilitychange', back);
    function stop() {
      listening(false);
      doc.removeEventListener('visibilitychange', back);
      if (host) host.remove();
      host = null;
      rows = [];
    }
    stop.listening = listening;
    return stop;
  }

  /** As a content script. A tab that already has a live copy keeps that one. */
  function run() {
    const runtime = chrome.runtime;
    const alive = () => { try { return !!runtime.id; } catch (e) { return false; } };
    const prior = globalThis.__sbwBingAi;
    if (prior && prior.alive()) return prior.stop.listening(true); // turned off, then on again
    if (prior) prior.stop();
    const leftover = document.getElementById(HOST_ID); // a panel an update left without its script
    if (leftover) leftover.remove();
    const stop = start({
      doc: document,
      files: globalThis.SBWBingFiles,
      href: () => location.href,
      alive,
      isTrusted: (e) => e.isTrusted === true,
      today: () => new Date().toISOString().slice(0, 10),
      read: (url) => fetch(url).then((r) => r.blob()),
      send: (message) => new Promise((resolve) => {
        try {
          runtime.sendMessage(message, (answer) => resolve(runtime.lastError ? undefined : answer));
        } catch (e) {
          resolve(undefined);
        }
      })
    });
    runtime.onMessage.addListener((message) => { if (message && message.action === 'bingAiOff') stop.listening(false); });
    globalThis.__sbwBingAi = { alive, stop };
  }

  return { start, run };
});
