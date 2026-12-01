// SEO Bandwagon — "Report a problem" (1.15.3)
//
// Settings → Report a problem opens this repository's bug form on GitHub
// with three things filled in: the extension's version, the browser's own
// version line, and the last errors the extension itself hit. The person
// reads them on the Settings page first, then describes what happened on
// GitHub and submits there. Owner, 2026-12-01: a user error report is "a
// report the user sends", and it goes to the repository's issues.
//
// The repository is public, so a report is too. Three rules follow:
//   1. Nothing leaves the browser before the click. The errors are kept in
//      chrome.storage.local, the last MAX of them, and Settings can forget
//      them. No request is made here, to GitHub or anyone else.
//   2. What is kept is scrubbed first: an account key, an email address and
//      any web address are replaced, and a stack keeps only the extension's
//      own files, as paths. A message can still quote something from a
//      page, which is why Settings shows the lines and lets the person
//      leave them out.
//   3. Only the extension's own pages and its worker record: an error no
//      code caught, or a promise nobody caught. No script that runs inside
//      a web page loads this file, so a site's own errors never land here.
//
// A page loads this right after browser.js and the worker imports it with
// its first libraries; it starts watching by itself (install, below) when
// it finds itself at an extension address, and nowhere else.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWProblemReport` when loaded as a classic <script> or via
// importScripts, and exports via CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWProblemReport = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  api.install();
})(function () {

  const KEY = 'sbwProblemLog';
  const MAX = 3;
  // The form and the ids of its fields: .github/ISSUE_TEMPLATE/bug.yml.
  // tests/unit/problem-report.test.js fails when a field filled here is not
  // in that file.
  const FORM = 'https://github.com/seo-bandwagon/seobw-extension/issues/new';
  const TEMPLATE = 'bug.yml';
  const FIELD_VERSION = 'version';
  const FIELD_BROWSER = 'chrome';
  const FIELD_ERRORS = 'logs';

  const MESSAGE_MAX = 300;
  const FRAME_MAX = 200;
  const FRAMES = 4;
  const AGENT_MAX = 200;
  const REPEAT_MS = 10000;

  const ACCOUNT_KEY = /\bsbw_[A-Za-z0-9_-]{4,}/g;
  // "<something>-extension://<id>/": the extension's own address in every
  // browser. Taken off, what is left is the file's path in the package.
  const OWN_ORIGIN = /\b[a-z][a-z-]*-extension:\/\/[^/\s'"()]+\//g;
  const IS_OWN = /-extension:\/\//;
  const ADDRESS = /\b(?:(?:blob|data):(?=[^\s'"<>)\]])|[a-z][a-z0-9+.-]*:\/\/)[^\s'"<>)\]]*/gi;
  const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

  function scrub(text, max) {
    let out = String(text == null ? '' : text)
      .replace(ACCOUNT_KEY, '[key removed]')
      .replace(OWN_ORIGIN, '')
      .replace(ADDRESS, '[address removed]')
      .replace(EMAIL, '[email removed]');
    if (typeof max === 'number' && out.length > max) out = out.slice(0, max - 1) + '…';
    return out;
  }

  // The stack's lines that are the extension's own files, scrubbed.
  function ownFrames(stack) {
    return String(stack || '')
      .split('\n')
      .filter((line) => IS_OWN.test(line))
      .slice(0, FRAMES)
      .map((line) => '    ' + scrub(line.trim(), FRAME_MAX));
  }

  // `error` is whatever was thrown or rejected with: an Error, a string, an
  // error event that carries no Error, or anything else.
  function entry(where, error, now) {
    let head = 'Unknown error';
    let frames = [];
    if (typeof error === 'string') {
      if (error.trim()) head = error.trim();
    } else if (error && typeof error === 'object') {
      const message = typeof error.message === 'string' ? error.message : '';
      const name = typeof error.name === 'string' && !('filename' in error) ? error.name : '';
      if (name && message) head = `${name}: ${message}`;
      else if (message || name) head = message || name;
      if (typeof error.stack === 'string') {
        frames = ownFrames(error.stack);
      } else if (typeof error.filename === 'string' && error.filename) {
        frames = ownFrames(`at ${error.filename}:${error.lineno || 0}:${error.colno || 0}`);
      }
    }
    const at = new Date(typeof now === 'number' ? now : Date.now()).toISOString();
    return { where: String(where || 'extension'), at, text: [scrub(head, MESSAGE_MAX)].concat(frames).join('\n') };
  }

  // Newest first, at most MAX. The same error again takes the first place
  // it already has, so one error repeating never pushes the others out.
  function add(log, e) {
    const list = Array.isArray(log) ? log.slice() : [];
    if (list.length && list[0] && list[0].text === e.text) list[0] = e;
    else list.unshift(e);
    return list.slice(0, MAX);
  }

  function logText(log) {
    return (Array.isArray(log) ? log : [])
      .map((e) => `[${String(e.at).slice(0, 10)} ${String(e.at).slice(11, 16)} UTC] ${e.where}\n${e.text}`)
      .join('\n\n');
  }

  // `name` is this package's browser (SBWBrowser.name); `userAgent` is the
  // browser's own line, which it sends with every request anyway.
  function browserLine(name, userAgent) {
    const agent = String(userAgent || '').slice(0, AGENT_MAX);
    return agent ? `${name} package · ${agent}` : `${name} package`;
  }

  // What Settings shows before the click: the lines the form is filled with.
  function detailsText({ version, browser, log, include }) {
    const head = `Extension version: ${version}\nBrowser: ${browser}\n\n`;
    const text = logText(log);
    if (!text) return head + 'No errors recorded.';
    if (include === false) return head + 'Recorded errors left out.';
    return head + 'Errors the extension recorded:\n' + text;
  }

  function reportUrl({ version, browser, log, include }) {
    const q = new URLSearchParams();
    q.set('template', TEMPLATE);
    q.set(FIELD_VERSION, String(version || ''));
    q.set(FIELD_BROWSER, String(browser || ''));
    const text = include === false ? '' : logText(log);
    if (text) q.set(FIELD_ERRORS, text);
    return `${FORM}?${q.toString()}`;
  }

  function local() {
    const c = globalThis.chrome;
    return c && c.storage && c.storage.local ? c.storage.local : null;
  }

  let lastText = '';
  let lastAt = 0;

  // Never throws and never rejects: recording an error must not cause one.
  async function record(where, error, now) {
    try {
      const t = typeof now === 'number' ? now : Date.now();
      const e = entry(where, error, t);
      if (e.text === lastText && t - lastAt < REPEAT_MS) return;
      lastText = e.text;
      lastAt = t;
      const store = local();
      if (!store) return;
      const got = await store.get(KEY);
      await store.set({ [KEY]: add(got && got[KEY], e) });
    } catch (_) { /* nothing to do */ }
  }

  async function read() {
    try {
      const store = local();
      if (!store) return [];
      const got = await store.get(KEY);
      return Array.isArray(got && got[KEY]) ? got[KEY] : [];
    } catch (_) {
      return [];
    }
  }

  async function clear() {
    try {
      const store = local();
      if (store) await store.remove(KEY);
    } catch (_) { /* nothing to do */ }
  }

  // An error no code caught, and a promise nobody caught, in `scope` (a
  // page's window or the worker). Neither is stopped: the browser's own
  // Errors page still lists them.
  function watch(scope, where) {
    if (!scope || typeof scope.addEventListener !== 'function') return;
    scope.addEventListener('error', (ev) => { record(where, (ev && ev.error) || ev); });
    scope.addEventListener('unhandledrejection', (ev) => { record(where, ev && ev.reason); });
  }

  // The Settings section (src/options/options.html, #report-a-problem):
  // show the lines, let the person leave the errors out or forget them, and
  // open the form on the click. `open(url)` opens a tab; nothing else here
  // sends anything.
  async function mount(doc, { version, browser, open }) {
    const details = doc.getElementById('reportDetails');
    const include = doc.getElementById('reportIncludeErrors');
    const openBtn = doc.getElementById('reportOpen');
    const forget = doc.getElementById('reportForget');
    if (!details || !include || !openBtn || !forget) return null;
    let log = [];
    function paint() {
      details.value = detailsText({ version, browser, log, include: include.checked });
      forget.hidden = !log.length;
      include.disabled = !log.length;
    }
    async function refresh() {
      log = await read();
      paint();
    }
    include.addEventListener('change', paint);
    openBtn.addEventListener('click', () => {
      open(reportUrl({ version, browser, log, include: include.checked }));
    });
    forget.addEventListener('click', async () => {
      await clear();
      await refresh();
    });
    await refresh();
    return { refresh };
  }

  // "/src/popup/popup.html" → "popup". The worker is "background" in every
  // package: a service worker file in one, a generated background page in
  // another.
  function whereFrom(pathname) {
    const file = String(pathname || '').split('/').pop().replace(/\.[a-z]+$/i, '');
    if (!file) return 'extension';
    if (file === 'service-worker' || file === '_generated_background_page') return 'background';
    return file;
  }

  // Watch this page or worker when it is the extension's own. In a test, in
  // the preview harness and anywhere that is not an extension address, do
  // nothing.
  function install() {
    try {
      const c = globalThis.chrome;
      const loc = globalThis.location;
      if (!c || !c.runtime || !c.runtime.id || !loc) return;
      if (!/-extension:$/.test(String(loc.protocol))) return;
      watch(globalThis, whereFrom(loc.pathname));
    } catch (_) { /* nothing to do */ }
  }

  return {
    KEY, MAX, FORM,
    scrub, entry, add, logText, browserLine, detailsText, reportUrl,
    record, read, clear, watch, whereFrom, install, mount
  };
});
