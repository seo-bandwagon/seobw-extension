// SEO Bandwagon — Add to rank tracker, on the page (1.22.0)
//
// The fourth icon on a query row in Search Console (src/content/gsc-serp.js)
// and on Bing Webmaster Tools (src/content/bing-queries.js). A real click asks
// the worker (src/lib/row-track-service.js), and a note at the foot of the
// page says what came of it: added and where, which tracker, or what is
// missing. The first click shows what is sent and asks; nothing goes before
// that yes. This script never calls a site itself.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWRowTrack = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const NOTE = 'seo-bw-track-note';
  const DONE_MS = 7000;
  // What `rowKeywords` says it sends (src/lib/consent.js), in the page's words.
  const DISCLOSURE = 'This sends the query to your SEO Bandwagon account, into the rank tracker for this site, each time you click the icon. Nothing else from the report is sent. You can turn it off on the extension’s Your data page.';
  const CSS = '.' + NOTE + '{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;box-sizing:border-box;width:max-content;max-width:min(520px,calc(100vw - 32px));max-height:50vh;overflow:auto;background:#000022;color:#f5f5f5;font:13px/1.5 system-ui,sans-serif;padding:12px 14px;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,34,.35)}' +
    '.' + NOTE + ' p{margin:0;overflow-wrap:anywhere}' +
    '.' + NOTE + ' div{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}' +
    '.' + NOTE + ' button{font:inherit;color:#f5f5f5;background:transparent;border:1px solid #f53796;border-radius:4px;padding:4px 10px;cursor:pointer}' +
    '.' + NOTE + ' button:hover,.' + NOTE + ' button:focus-visible{background:#f53796;color:#000022;outline:none}';

  const ERRORS = {
    rate_limited: 'Too many requests in a minute. Try again shortly.',
    unavailable: 'SEO Bandwagon is busy. Try again shortly.',
    network: 'SEO Bandwagon can’t be reached.',
    reloaded: 'SEO Bandwagon was updated. Reload this page.',
    error: 'Try again.'
  };

  const named = (t) => (t.market ? `${t.domain} (${t.market})` : t.domain);

  /** deps: doc, send(message) → Promise of the worker's answer, isTrusted(event). */
  function create(deps) {
    const doc = deps.doc;
    let latest = 0;
    let timer = 0;

    function close() {
      clearTimeout(timer);
      doc.querySelectorAll('.' + NOTE).forEach((n) => n.remove());
    }

    // `closes` is the last button's word; null for a note that goes by itself.
    function show(text, buttons = [], closes = 'Close') {
      close();
      const note = doc.createElement('div');
      note.className = NOTE;
      note.setAttribute('role', 'status');
      const p = doc.createElement('p');
      p.textContent = text;
      note.appendChild(p);
      const row = doc.createElement('div');
      buttons.concat(closes ? [[closes, close]] : []).forEach(([label, act]) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('click', (e) => { if (deps.isTrusted(e)) act(e); });
        row.appendChild(b);
      });
      note.appendChild(row);
      note.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      doc.body.appendChild(note);
      if (!closes) timer = setTimeout(close, DONE_MS);
    }

    const open = (page) => () => { close(); deps.send({ action: 'rowTrackOpen', page }); };

    /** `say(word)` puts a word beside the row's icons; '' takes it away. */
    async function track(query, event, say, trackerId) {
      if (!deps.isTrusted(event)) return;
      const mine = ++latest;
      const again = (id) => (e) => { close(); track(query, e, say, id); };
      close();
      say('Adding…');
      const message = { action: 'rowTrack', query };
      if (trackerId) message.trackerId = trackerId;
      const r = (await deps.send(message)) || { state: 'error', code: 'reloaded' };
      const done = r.state === 'added' ? 'Added' : r.state === 'already' ? 'Already there' : '';
      say(done);
      if (mine !== latest) return; // a later click has the note
      const it = `“${query}”`;
      const not = `${it} wasn’t added. `;
      if (done) {
        const where = r.domain ? named(r) : 'your rank tracker';
        show(r.state === 'added' ? `${it} added to ${where}.` : `${it} is already in ${where}.`, [['Open rank tracker', open('rank-tracker')]], null);
      } else if (r.state === 'needs_consent') {
        ask(it, again(trackerId));
      } else if (r.state === 'choose_tracker') {
        show(`Add ${it} to which rank tracker?`, r.trackers.map((t) => [named(t), again(t.id)]), 'Cancel');
      } else if (r.state === 'no_key') {
        show('Connect free to add queries to a rank tracker.', [['Connect free', open('connect')]]);
      } else if (r.state === 'no_tracker') {
        show(not + (r.site ? `You have no rank tracker for ${r.site} yet.` : 'You have no rank tracker yet.'), [['Create a rank tracker', open('rank-tracker')]]);
      } else if (r.state === 'tracker_full') {
        show(not + `Your plan’s keyword limit${r.limit ? ` (${r.limit})` : ''} is reached.`, [['See plans', open('upgrade')], ['Open rank tracker', open('rank-tracker')]]);
      } else if (r.state === 'tracker_gone') {
        show(not + 'That rank tracker is gone. Click again to choose another.');
      } else if (r.state === 'not_a_keyword') {
        show(not + 'It is too long to track, or a search with an operator.');
      } else if (r.code === 'forbidden' || r.code === 'unauthorized') {
        show(not + 'Reconnect your SEO Bandwagon account first.', [['Reconnect', open('connect')]]);
      } else {
        show(not + (ERRORS[r.code] || ERRORS.error));
      }
    }

    // The yes is recorded by the worker. Where the browser itself must ask
    // (Firefox), it can't from here, and Your data has the switch.
    function ask(it, go) {
      const yes = async (e) => {
        const mine = latest;
        const ok = await deps.send({ action: 'rowTrackAccept' });
        if (mine !== latest) return;
        if (ok && ok.ok) go(e);
        else show('Your browser asks you about this one on the Your data page.', [['Open Your data', open('your-data')]]);
      };
      show(`Add ${it} to your rank tracker? ${DISCLOSURE}`, [['Add to rank tracker', yes]], 'No thanks');
    }

    return { track, close };
  }

  /** create() for a content script. */
  function forPage() {
    if (!document.getElementById(NOTE + '-style')) {
      const style = document.createElement('style');
      style.id = NOTE + '-style';
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }
    return create({
      doc: document,
      isTrusted: (e) => !!e && e.isTrusted === true,
      // An extension updated under the page can't be reached: 'reloaded'.
      send: async (message) => { try { return await chrome.runtime.sendMessage(message); } catch (e) { return null; } }
    });
  }

  return { NOTE, DISCLOSURE, create, forPage };
});
