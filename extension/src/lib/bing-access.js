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

  function create(deps) {
    const c = deps.chrome;
    const consent = deps.consent;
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
      return asked.then((ok) => (ok ? consent.accept(FLOW) : false), () => false);
    }

    /** Takes the yes back, and bing.com too unless all sites are allowed. */
    async function turnOff() {
      await consent.withdraw(FLOW);
      if (await held('<all_urls>')) return;
      await c.permissions.remove({ origins: [ORIGIN] }).catch(() => {});
    }

    /** `{ state: 'on' | 'off' | 'no_access', acceptedAt? }` */
    async function state() {
      const record = await consent.acceptance(FLOW);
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
      const accepted = !!(await consent.acceptance(FLOW));
      // Throws when the browser can't say: then nothing changes.
      const on = accepted && (await contains(ORIGIN));
      if (accepted && !on) await consent.withdraw(FLOW);
      const registered = (await c.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] })).length > 0;
      if (on && !registered) {
        await c.scripting.registerContentScripts([{
          id: SCRIPT_ID, matches: MATCHES, js: FILES, runAt: 'document_start', persistAcrossSessions: true
        }]);
        // A tab that refuses loads the script when it is next loaded.
        await openTabs((tabId) => c.scripting.executeScript({ target: { tabId }, files: FILES }));
      } else if (!on && registered) {
        await c.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
        await openTabs((tabId) => c.tabs.sendMessage(tabId, { action: 'bingAiOff' }));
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

  return { FLOW, ORIGIN, MATCHES, FILES, SCRIPT_ID, create, bindCard };
});
