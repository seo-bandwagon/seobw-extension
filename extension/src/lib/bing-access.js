// SEO Bandwagon — turning Bing AI files on and off
//
// Saving a file from Bing's AI Performance page needs two things: the
// person's yes (flow `bingAiFiles`, src/lib/consent.js) and the browser's
// access to bing.com. Neither is asked for at install: the button in Settings,
// or the switch on the Your data page, asks for both in one click. The script
// for Bing's page (src/content/bing-ai.js) is registered only while both are
// held, and a tab already open is told to stop when either goes. Taking the
// access away takes the yes back too: allowing all sites later, for another
// feature, must not start this one again.
//
// It is registered for all of Webmaster Tools, because that is one app: a
// person who moves from its Home to AI Performance loads no new page. The
// script itself acts on the AI Performance page only.
//
// The worker calls sync() whenever either may have changed, and on install,
// update and browser start (an update clears registered scripts).
//
// 1.21.0: a second feature lives on Webmaster Tools, the icons on Search
// Performance's keywords (src/content/bing-queries.js), with its own switch
// and its own script. It sends nothing by being on (Add to
// rank tracker has its own yes, `rowKeywords`), so its yes is not a consent
// flow: it is a record of its own in storage.local (QUERIES.flow). Both need bing.com,
// so turning one off gives bing.com back only when the other is off too.
//
// Dual-export pattern (see src/lib/sync-state.js).

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWBingAccess = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const FLOW = 'bingAiFiles';
  const ORIGIN = 'https://www.bing.com/*';
  const MATCHES = ['https://www.bing.com/webmasters/*'];
  const FILES = ['src/lib/bing-files.js', 'src/content/bing-ai.js'];
  const SCRIPT_ID = 'sbw-bing-ai';
  const AI_FILES = { flow: FLOW, scriptId: SCRIPT_ID, files: FILES, runAt: 'document_start', off: 'bingAiOff' };
  const QUERIES = {
    flow: 'sbwBingQueryIcons',
    scriptId: 'sbw-bing-queries',
    files: ['src/lib/gsc-inject.js', 'src/lib/copy-text.js', 'src/content/row-track.js', 'src/content/bing-queries.js'],
    runAt: 'document_idle',
    off: 'bingQueriesOff'
  };

  /** The keyword icons' yes, answering as SBWConsent does for a flow. */
  function switchStore(c) {
    return {
      acceptance: async (key) => {
        const record = (await c.storage.local.get(key))[key];
        return record && record.acceptedAt ? record : null;
      },
      accept: async (key) => { await c.storage.local.set({ [key]: { acceptedAt: new Date().toISOString() } }); return true; },
      withdraw: (key) => c.storage.local.remove(key)
    };
  }

  /** The keyword icons' switch: create() below, for the other feature. */
  function createQueries(deps) {
    return create({ chrome: deps.chrome, consent: switchStore(deps.chrome), feature: QUERIES, other: () => deps.consent.acceptance(FLOW) });
  }

  function create(deps) {
    const c = deps.chrome;
    const consent = deps.consent;
    const feature = deps.feature || AI_FILES;
    // Whether the other feature is on, and so still needs bing.com.
    const other = deps.other || (() => (c.storage ? switchStore(c).acceptance(QUERIES.flow) : null));
    const contains = (origin) => c.permissions.contains({ origins: [origin] });
    const held = (origin) => contains(origin).catch(() => false);
    const allowed = () => held(ORIGIN);

    /**
     * Call it straight from a click: the browser's question is asked before
     * anything is awaited. A person who already allowed all sites gets no
     * question. False when access was refused; then no yes is recorded.
     */
    function turnOn() {
      let asked;
      try {
        asked = Promise.resolve(c.permissions.request({ origins: [ORIGIN] }));
      } catch (e) {
        asked = Promise.resolve(false);
      }
      return asked.then((ok) => (ok ? consent.accept(feature.flow) : false), () => false);
    }

    /** Takes the yes back, and bing.com too unless all sites are allowed or the other feature is on. */
    async function turnOff() {
      await consent.withdraw(feature.flow);
      if (await held('<all_urls>')) return;
      if (await other()) return;
      await c.permissions.remove({ origins: [ORIGIN] }).catch(() => {});
    }

    /** `{ state: 'on' | 'off' | 'no_access', acceptedAt? }` */
    async function state() {
      const record = await consent.acceptance(feature.flow);
      if (!record) return { state: 'off' };
      if (!(await allowed())) return { state: 'no_access' };
      return { state: 'on', acceptedAt: record.acceptedAt };
    }

    // Nothing waits for a tab: one that is still loading, or frozen, answers
    // late or never, and must not hold up the others or turning this off.
    async function openTabs(each) {
      const tabs = await c.tabs.query({ url: MATCHES }).catch(() => []);
      for (const tab of tabs) {
        if (typeof tab.id === 'number' && !tab.discarded) each(tab.id).catch(() => {});
      }
    }

    async function syncNow() {
      const accepted = !!(await consent.acceptance(feature.flow));
      // Throws when the browser can't say: then nothing changes.
      const on = accepted && (await contains(ORIGIN));
      if (accepted && !on) await consent.withdraw(feature.flow);
      const registered = (await c.scripting.getRegisteredContentScripts({ ids: [feature.scriptId] })).length > 0;
      if (on && !registered) {
        await c.scripting.registerContentScripts([{
          id: feature.scriptId, matches: MATCHES, js: feature.files, runAt: feature.runAt, persistAcrossSessions: true
        }]);
        // A tab that refuses loads the script when it is next loaded.
        await openTabs((tabId) => c.scripting.executeScript({ target: { tabId }, files: feature.files }));
      } else if (!on && registered) {
        await c.scripting.unregisterContentScripts({ ids: [feature.scriptId] });
        await openTabs((tabId) => c.tabs.sendMessage(tabId, { action: feature.off }));
      }
      return on ? 'on' : 'off';
    }

    // One at a time: a yes and its access arrive as two events, and the same
    // script can't be registered twice.
    let last = Promise.resolve();
    function sync() {
      last = last.then(syncNow).catch(() => 'off');
      return last;
    }

    return { turnOn, turnOff, state, allowed, sync };
  }

  /** The card in Settings. Answers its repaint, for when either changes. */
  async function bindCard(doc, { access, hasKey, available }) {
    const section = doc.getElementById('bing-ai');
    if (!available) {
      section.hidden = true;
      return async () => {};
    }
    const status = doc.getElementById('bingStatus');
    const accept = doc.getElementById('bingAccept');
    const withdraw = doc.getElementById('bingWithdraw');
    async function paint(refused) {
      const now = await access.state();
      const on = now.state === 'on';
      accept.hidden = on;
      withdraw.hidden = !on;
      if (on) {
        status.textContent = `On since ${new Date(now.acceptedAt).toLocaleDateString()}: a file is sent only when you click Save.` +
          ((await hasKey()) ? '' : ' Connect your account above to save one.');
      } else if (now.state === 'no_access' || refused === true) {
        status.textContent = 'Not turned on: access to bing.com is not allowed, so no file is sent.';
      } else {
        status.textContent = 'Not turned on: no file is sent.';
      }
    }
    accept.addEventListener('click', () => { access.turnOn().then((ok) => paint(!ok)); });
    withdraw.addEventListener('click', () => { access.turnOff().then(() => paint()); });
    await paint();
    return () => paint();
  }

  /** The keyword icons' card in Settings. Answers its repaint. */
  async function bindQueriesCard(doc, { access, available }) {
    if (!available) {
      doc.getElementById('bing-queries').hidden = true;
      return async () => {};
    }
    const status = doc.getElementById('bingQueriesStatus');
    const accept = doc.getElementById('bingQueriesOn');
    const withdraw = doc.getElementById('bingQueriesOff');
    async function paint(refused) {
      const on = (await access.state()).state === 'on';
      accept.hidden = on;
      withdraw.hidden = !on;
      status.textContent = on ? 'On.' : refused === true ? 'Off: access to bing.com is not allowed.' : 'Off.';
    }
    accept.addEventListener('click', () => { access.turnOn().then((ok) => paint(!ok)); });
    withdraw.addEventListener('click', () => { access.turnOff().then(() => paint()); });
    await paint();
    return () => paint();
  }

  return { FLOW, ORIGIN, MATCHES, FILES, SCRIPT_ID, QUERIES, create, createQueries, bindCard, bindQueriesCard };
});
