// SEO Bandwagon — icons on Bing Webmaster Tools' keywords (1.21.0)
//
// Search Performance lists the searches a site shows for on Bing. This adds
// Search Console's icons (src/lib/gsc-inject.js) to each: open the search on
// Bing, open it in a private window, copy it, add it to the person's rank
// tracker (src/content/row-track.js). Nothing is read but the row's own words,
// at the click, and only the last sends them to SEO Bandwagon, after its yes.
//
// It is registered at run time, only while the person has it turned on
// (src/lib/bing-access.js), for all of Webmaster Tools, which is one app that
// changes pages without loading them. It acts on Search Performance only.
//
// Dual export: starts itself as a content script, exports its parts for tests.

(function (factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    api.run();
  }
})(function () {
  'use strict';

  const STYLE_ID = 'sbw-bing-queries-style';
  const isReport = (pathname) => /^\/webmasters\/searchperf\/?$/i.test(pathname);

  // Keywords, Pages, Device, Country are the page's last tabs, Keywords
  // first, in every language. One keyword's own page has no tabs, and lists
  // pages (read from the real page, 2026-12-26).
  function onKeywords(doc) {
    const lists = doc.querySelectorAll('[role="tablist"]');
    const last = lists[lists.length - 1];
    const first = last && last.querySelector('[role="tab"]');
    return !!first && first.getAttribute('aria-selected') === 'true';
  }

  // A keyword is a button in the row's first cell; a page, a device or a
  // country is not. Bing marks every cell of a row `rowheader`.
  function keywordButton(row) {
    const cell = row.querySelector('[role="rowheader"], [role="gridcell"]');
    const button = cell && cell.firstElementChild;
    return button && button.tagName === 'BUTTON' && button.textContent.trim() ? button : null;
  }

  function apply(doc, pathname, inject, handlers, owner) {
    if (!isReport(pathname) || !onKeywords(doc)) {
      inject.removeAll(doc);
      return;
    }
    doc.querySelectorAll('[role="row"]').forEach((row) => {
      const button = keywordButton(row);
      const had = row.querySelector('.' + inject.ICON_GROUP);
      if (had && button && had.parentElement === button.parentElement && had.getAttribute('data-sbw-owner') === owner) return;
      if (had) had.remove();
      if (!button) return;
      // Bing recycles its rows, so the words are read at the click.
      button.parentElement.appendChild(inject.actionGroup(() => {
        const now = keywordButton(row);
        return now ? now.textContent.replace(/\s+/g, ' ').trim() : '';
      }, handlers, owner, 'Bing'));
    });
  }

  function run() {
    const runtime = chrome.runtime;
    const alive = () => { try { return !!runtime.id; } catch (e) { return false; } };
    const prior = globalThis.__sbwBingQueries;
    if (prior && prior.alive()) return prior.start(); // turned off, then on again
    if (prior) prior.stop();
    const inject = globalThis.SBWGscInject;
    const owner = Math.random().toString(36).slice(2) + Date.now().toString(36);
    let on = false;
    let waiting = false;

    function say(text) {
      const note = document.createElement('div');
      note.className = 'seo-bw-gsc-toast';
      note.setAttribute('role', 'status');
      note.textContent = text;
      document.body.appendChild(note);
      setTimeout(() => note.remove(), 9000);
    }

    const rowTrack = globalThis.SBWRowTrack.forPage();
    let hinted = false;
    const handlers = {
      open(query) { runtime.sendMessage({ action: 'openSearch', engine: 'bing', query }); },
      openPrivate(query) {
        runtime.sendMessage({ action: 'openIncognitoSearch', engine: 'bing', query }, (res) => {
          if (runtime.lastError || hinted || !res || !res.ok || res.incognito !== false) return;
          hinted = true;
          say('Opened in a normal window: this browser does not let SEO Bandwagon open private windows. ' +
            `Enable ${res.privateSwitches || 'private windows'} for the extension on the extensions page.`);
        });
      },
      copy: (query) => globalThis.SBWCopyText.copy(query),
      track: rowTrack.track
    };

    // apply() changes nothing on a page it has already done, so the changes
    // it makes itself bring one more look and no more.
    const observer = new MutationObserver(() => {
      if (!alive()) return stop();
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        if (on) apply(document, location.pathname, inject, handlers, owner);
      });
    });

    function start() {
      if (on) return;
      on = true;
      if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement('style');
        style.id = STYLE_ID;
        // The keyword gives way to the icons in Bing's fixed-width cell.
        style.textContent = inject.CSS + '.' + inject.ICON_GROUP + '{flex:none}' +
          '[role="row"]:hover .' + inject.ICON_GROUP + '{opacity:1}';
        (document.head || document.documentElement).appendChild(style);
      }
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
      apply(document, location.pathname, inject, handlers, owner);
    }

    function stop() {
      on = false;
      observer.disconnect();
      rowTrack.close();
      inject.removeAll(document);
    }

    runtime.onMessage.addListener((message) => { if (message && message.action === 'bingQueriesOff') stop(); });
    globalThis.__sbwBingQueries = { alive, start, stop };
    start();
  }

  return { isReport, onKeywords, keywordButton, apply, run };
});
