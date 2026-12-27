// SEO Bandwagon — who sent a message to the worker
//
// A content script's sender has a tab. A page of this extension (the popup,
// the side panel) has this extension's ID and an address of its own.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSenderKind` (the worker imports it), and exports via
// CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWSenderKind = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  /** True for a content script or a page of this extension. `runtime` is chrome.runtime. */
  function isContentOrOwnPage(sender, runtime) {
    if (!sender) return false;
    if (sender.tab) return true;
    return sender.id === runtime.id && typeof sender.url === 'string' && sender.url.startsWith(runtime.getURL(''));
  }

  return { isContentOrOwnPage };
});
