// SEO Bandwagon — Google Search Console row actions (runner)
//
// Loads after src/lib/gsc-inject.js (manifest content_scripts order). Watches
// the Performance report (GSC is an SPA) and adds four icons to each data row:
// "Open in Google Search" (new tab), "Open in Google Search (private window)",
// "Copy query" and "Add to rank tracker" (src/content/row-track.js), and the Query filters menu under the report's tabs
// (src/lib/gsc-filters.js). The worker owns window/tab creation; when the browser refuses an
// incognito window (the extension is not allowed in Private/Incognito), the
// worker falls back to a normal window and tells us, and we show a one-time
// hint explaining how to enable it.

(function () {
  'use strict';

  // 1.13.8 (#158): the worker also injects this file into Search Console tabs
  // that were open across an install or an update (src/lib/gsc-tabs.js).
  // A tab that already has a live runner keeps it. After an update the old
  // runner is orphaned: its page still runs it, but its extension is gone
  // (chrome.runtime.id reads undefined), so its icons can't open anything.
  // It stops itself at its next change (orphaned(), below), and every runner
  // marks its icons with its own token and replaces any other runner's, so
  // the orphan's dead icons are swapped for live ones, including those of a
  // runner from 1.13.7 or before, which doesn't know to stop.
  // This runner's own binding, read once: an orphan's reads no id any more.
  const runtime = typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime : null;
  const startedWithId = extensionId();
  function extensionId() {
    try {
      return (runtime && runtime.id) || '';
    } catch (e) {
      return '';
    }
  }
  function orphaned() {
    return !!startedWithId && !extensionId();
  }
  const prior = window.__seoBwGscSerpLoaded;
  if (prior && (typeof prior !== 'function' || prior())) return;
  window.__seoBwGscSerpLoaded = () => !orphaned();

  const inject = window.SBWGscInject;
  if (!inject) return;
  const compare = window.SBWGscCompare;
  const copyText = window.SBWCopyText;
  const rowTrack = window.SBWRowTrack && window.SBWRowTrack.forPage();
  const filters = window.SBWGscFilters && window.SBWGscFilters.create({
    doc: document,
    href: () => location.href,
    go: (url) => location.assign(url),
    store: {
      get: async () => (await chrome.storage.local.get(window.SBWGscFilters.STORAGE_KEY))[window.SBWGscFilters.STORAGE_KEY],
      set: (value) => chrome.storage.local.set({ [window.SBWGscFilters.STORAGE_KEY]: value })
    }
  });
  const OWNER = Math.random().toString(36).slice(2) + Date.now().toString(36);

  let hinted = false;
  function hint(text) {
    if (hinted) return;
    hinted = true;
    const el = document.createElement('div');
    el.className = 'seo-bw-gsc-toast';
    el.setAttribute('role', 'status');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 9000);
  }

  // 1.10.2: searches open in the property's country, with personalisation
  // off (the worker adds pws=0), closer to what the report counts.
  const handlers = {
    open(query) {
      chrome.runtime.sendMessage({ action: 'openSearch', query, gl: inject.propertyCountry(location) });
    },
    openPrivate(query) {
      chrome.runtime.sendMessage({ action: 'openIncognitoSearch', query, gl: inject.propertyCountry(location) }, (res) => {
        if (chrome.runtime.lastError) return;
        if (res && res.ok && res.incognito === false) {
          // The switch's name comes with the worker's answer (src/lib/browser.js,
          // which this content script doesn't load).
          hint(
            'Opened in a normal window: this browser does not let SEO Bandwagon open private windows. ' +
              `Enable ${res.privateSwitches || 'private windows'} for the extension on the extensions page.`,
          );
        }
      });
    },
    copy: (query) => (copyText ? copyText.copy(query) : false),
    track: rowTrack && rowTrack.track,
  };

  function ensureStyles() {
    if (document.getElementById('seo-bw-gsc-styles')) return;
    const style = document.createElement('style');
    style.id = 'seo-bw-gsc-styles';
    style.textContent = inject.CSS + (compare ? compare.CSS : '');
    (document.head || document.documentElement).appendChild(style);
  }

  function scan() {
    if (!/\/performance\b/.test(location.pathname)) {
      // Left the report entirely; take our icons with us.
      inject.removeAll(document);
      if (filters) filters.apply();
      return;
    }
    // Queries tab only: on Pages/Countries/Devices/Dates/Search appearance
    // the first cell is not a search query, so strip anything we injected
    // before the SPA swapped the table in place. isQueriesView abstains to
    // "no" when it cannot identify the tab, so removeAll runs on any doubt.
    // The compare-mode math applies on every dimension tab — the metric
    // cards and the % change column mean the same thing for pages, countries
    // and devices — so only the row icons are gated.
    ensureStyles();
    if (inject.isQueriesView(location, document)) inject.injectAll(document, handlers, OWNER);
    else inject.removeAll(document);
    if (compare) compare.apply(document);
    if (filters) filters.apply();
  }

  // fix-1 item 1b (CRITICAL): the runner must ignore mutations it caused
  // itself, or a MutationObserver-driven scan()->inject->mutate->scan() loop
  // never settles. Two guards, belt-and-suspenders:
  //  (1) `injecting` is true for the duration of every scan() call (and for
  //      one more macrotask after it, via setTimeout(...,0)) so mutation
  //      records generated by that scan() are dropped outright, regardless
  //      of which nodes they touch.
  //  (2) even outside that window, a mutation batch whose every record is
  //      confined to nodes we ourselves mark (a marked node itself, or an
  //      added/removed node that is one of ours) is ignored -- this covers
  //      an in-place update to something we already injected (e.g. a badge
  //      re-rendering with the same or changed text) without suppressing a
  //      batch where GSC's own content changed too.
  const OWN_MARKER_SELECTOR = '[data-seo-bw-compare], .seo-bw-cmp-tools, .seo-bw-cmp-summary, .seo-bw-gsc-actions, .seo-bw-query-filters, .seo-bw-track-note, .sbw-copy';

  function nodeMatchesOwnMarker(node) {
    if (!node) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || typeof el.closest !== 'function') return false;
    return !!el.closest(OWN_MARKER_SELECTOR);
  }

  function isOwnElement(node) {
    return node.nodeType === 1 && typeof node.matches === 'function' && node.matches(OWN_MARKER_SELECTOR);
  }

  function recordIsOwnMutation(record) {
    if (nodeMatchesOwnMarker(record.target)) return true;
    const changed = Array.prototype.slice.call(record.addedNodes || []).concat(Array.prototype.slice.call(record.removedNodes || []));
    if (changed.length === 0) return false;
    return changed.every((n) => isOwnElement(n) || nodeMatchesOwnMarker(n));
  }

  let scheduled = false;
  let injecting = false;
  // A GSC re-render that lands in the microtask right after scan() would be
  // indistinguishable from our own mutations by timing alone; the own-node
  // filter runs FIRST so it is recognised as foreign, and if it arrives while
  // `injecting` is still set we remember it and scan once more afterwards.
  // Safe because apply() is a true no-op on unchanged state, so the extra
  // scan terminates in one pass.
  let missed = false;

  // requestAnimationFrame coalesces a burst of mutations into one scan. It is
  // always present in a real content script; the setTimeout fallback is for
  // contexts that lack it (a detached document during teardown, for one),
  // where throwing would surface as an uncaught error from the observer.
  const nextFrame =
    typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : (fn) => setTimeout(fn, 16);

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    nextFrame(() => {
      scheduled = false;
      runScan();
    });
  }

  function runScan() {
    if (stopped) return;
    injecting = true;
    scan();
    // Let the (synchronous) MutationObserver microtask for the mutations
    // scan() just made fire and get dropped by the `injecting` guard above
    // before flipping it back off on the next macrotask.
    setTimeout(() => {
      injecting = false;
      if (missed) {
        missed = false;
        schedule();
      }
    }, 0);
  }

  let stopped = false;
  function stop() {
    stopped = true;
    observer.disconnect();
    window.removeEventListener('popstate', onNavigated);
  }

  const observer = new MutationObserver((records) => {
    if (stopped) return;
    if (orphaned()) return stop();
    if (records.length && records.every(recordIsOwnMutation)) return;
    if (injecting) {
      missed = true;
      return;
    }
    schedule();
  });
  // Module-scoped; the test harness reaches it through the hook below only.
  if (window.__seoBwGscSerpObserver) window.__seoBwGscSerpObserver.disconnect();
  Object.defineProperty(window, '__seoBwGscSerpObserver', { value: observer, configurable: true, enumerable: false, writable: true });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  // Search Console is an SPA: clicking Pages changes the URL, and the DOM
  // change that follows may be recycled rows the own-node filter treats as
  // ours. Without this the icons survived the tab switch until some unrelated
  // mutation happened to fire. Watch navigation directly instead of hoping
  // for a mutation: popstate for back/forward, and for the tab clicks the
  // worker's webNavigation.onHistoryStateUpdated ('gscNavigated'). Until
  // 1.10.2 this patched history.pushState, but a content script runs in an
  // isolated world: the page's own pushState calls never reached the patch.
  function onNavigated() {
    if (stopped) return;
    if (orphaned()) return stop();
    // Strip immediately rather than waiting for the next frame, so the icons
    // never render over a table that is no longer Queries.
    if (!inject.isQueriesView(location, document)) inject.removeAll(document);
    schedule();
  }

  window.addEventListener('popstate', onNavigated);
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.action === 'gscNavigated') onNavigated();
    });
  }

  runScan();
})();
