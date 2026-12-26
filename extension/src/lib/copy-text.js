// SEO Bandwagon — copying text from a content script (1.21.0)
//
// A content script's navigator.clipboard.writeText() is refused, and the
// `clipboardWrite` permission that allows it warns every user on update
// (issue #37; the results page's own copy is in src/overlay/serp-overlay.js).
// execCommand('copy') needs only the click, so it goes first.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWCopyText = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  // The throwaway field's class: a runner that watches the page ignores it.
  const FIELD_CLASS = 'sbw-copy';

  // Copies through an off-screen textarea, then gives focus and the page's
  // text selection back, so the click leaves the page as it was.
  function execCopy(text, doc) {
    if (typeof doc.execCommand !== 'function') return false;
    const focused = doc.activeElement;
    const selection = doc.getSelection && doc.getSelection();
    const ranges = [];
    if (selection) for (let i = 0; i < selection.rangeCount; i++) ranges.push(selection.getRangeAt(i));
    const field = doc.createElement('textarea');
    field.className = FIELD_CLASS;
    field.value = text;
    field.setAttribute('readonly', '');
    field.setAttribute('aria-hidden', 'true');
    field.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;pointer-events:none';
    doc.body.appendChild(field);
    let ok = false;
    try {
      field.select();
      ok = doc.execCommand('copy') === true;
    } catch (e) {
      ok = false;
    }
    field.remove();
    if (focused && typeof focused.focus === 'function') {
      try { focused.focus({ preventScroll: true }); } catch (e) { /* it went away */ }
    }
    if (selection) {
      selection.removeAllRanges();
      ranges.forEach((r) => selection.addRange(r));
    }
    return ok;
  }

  /** Call it straight from the click. Resolves to whether it was copied. */
  function copy(text, doc) {
    const d = doc || document;
    if (execCopy(text, d)) return Promise.resolve(true);
    const clip = typeof navigator !== 'undefined' && navigator.clipboard;
    if (!clip || !clip.writeText) return Promise.resolve(false);
    return clip.writeText(text).then(() => true, () => false);
  }

  return { FIELD_CLASS, copy };
});
