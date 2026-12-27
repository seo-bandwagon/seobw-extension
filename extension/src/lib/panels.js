// SEO Bandwagon — the one way to open the side panel (1.13.10)
//
// One side panel: src/sidepanel/sidepanel.html, the manifest's default, so
// openPanel() sets no options and chooses no page. Every button that opens
// it calls openPanel().
//
// Why there is no `await` before open():
//   - Chrome: sidePanel.open() "may only be called in response to a user
//     action" (chrome.sidePanel reference). It keeps a click's user action
//     for a few seconds: measured in Chromium 156.0.8078.4, open() after
//     awaiting tabs.query() or 1 s opened, after 6 s it was refused ("may
//     only be called in response to a user gesture").
//   - Firefox, whose sidebar comes with 2.0.0: "if a user input handler
//     waits on a promise, then its status as a user input handler is lost"
//     (MDN, "User actions"; sidebarAction.open is on its list).
// So openPanel() calls open() in the click's own task, and the caller passes
// a tab ID it already holds: a tabs.query() inside the click would be an
// await.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWPanels` as a classic <script> (the popup and the panel
// pages, before their own code), and exports via CommonJS when loaded by
// Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWPanels = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const PANEL = 'src/sidepanel/sidepanel.html';

  /**
   * Opens the side panel for the tab `tabId`. Call it straight from the
   * click handler. Resolves true when it opened, false when the browser has
   * no side panel, no tab ID was given, or the call was refused. S34: no
   * fallback to the worker, which has no user action to open with.
   */
  function openPanel(tabId, chromeApi) {
    const c = chromeApi || (typeof chrome !== 'undefined' ? chrome : null);
    const sp = c && c.sidePanel;
    if (!sp || typeof sp.open !== 'function' || typeof tabId !== 'number') return Promise.resolve(false);
    let open;
    try {
      open = sp.open({ tabId });
    } catch (e) {
      return Promise.resolve(false);
    }
    return Promise.resolve(open).then(() => true, () => false);
  }

  return { PANEL, openPanel };
});
