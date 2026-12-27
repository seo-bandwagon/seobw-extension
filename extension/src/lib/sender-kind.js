// SEO Bandwagon — who sent a message to the worker, or to the side panel
//
// A content script's sender has a tab. A page of this extension (the popup,
// the side panel) has this extension's ID and an address of its own.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSenderKind` (the worker imports it, the side panel loads
// it), and exports via
// CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWSenderKind = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  /**
   * True for a page of this extension. A content script has this extension's
   * ID too, but a web page's address. `runtime` is chrome.runtime.
   */
  function isOwnPage(sender, runtime) {
    return !!sender && sender.id === runtime.id &&
      typeof sender.url === 'string' && sender.url.startsWith(runtime.getURL(''));
  }

  /** True for a content script or a page of this extension. */
  function isContentOrOwnPage(sender, runtime) {
    return !!(sender && sender.tab) || isOwnPage(sender, runtime);
  }

  return { isOwnPage, isContentOrOwnPage };
});
