// SEO Bandwagon — links the extension opens on seobandwagon.com
//
// Every page of ours the extension opens carries the same three UTM tags,
// utm_source=chrome_extension (edge_extension in the Edge build: the
// browser's own, from src/lib/browser.js), utm_medium=extension and the
// surface it was opened from as utm_campaign, so a visit (and a sign-in that
// follows it) is attributable in GA4. The site's own first-touch cookie reads
// the same tags. Static hrefs in the HTML pages carry them by hand, written
// for Chrome; scripts/build-zip.mjs writes another target's utm_source into
// them. tests/unit/site-links.test.js fails on one that does not, and on a
// script that opens a dashboard path without going through siteUrl().
//
// Also builds the onboarding URLs the service worker uses: the welcome
// page opened on a first install and, from 1.23.0, on an update that brings
// a feature, and the one-question survey Chrome opens
// after an uninstall. Both always point at production, since a fresh install
// has no settings yet. A build whose browser those two pages don't name
// (SBWBrowser.sitePages false: the Edge build, 1.13.6) opens neither.
//
// And says whether a message comes from the Connect bridge
// (src/content/site-bridge.js): isBridgeSender().
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWSiteLinks` when loaded as a classic <script> or via
// importScripts, and exports via CommonJS when loaded by Vitest / Node.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') {
    globalThis.SBWSiteLinks = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(function () {

  const SITE_ORIGIN = 'https://seobandwagon.com';

  // utm_campaign values, one per place a link is opened from.
  const SURFACES = Object.freeze([
    'popup',          // the toolbar popup's own links
    'options',        // the options page
    'citations_tab',  // the popup's Citations tab
    'side_panel',     // the Citations / Link Building side panel
    'serp_overlay',   // "Connect your account" under a Google result
    'bing_panel',     // the panel on Bing's AI Performance page
    'search_console', // Add to rank tracker on Search Console's rows (1.22.0)
    'bing_webmaster', // and on Bing Webmaster Tools' keywords
    'new_tab',        // the new tab page's account cards
    'about',          // the popup's About & credits (1.13.8: support)
    'your_data',      // the extension's Your data page (1.14.0)
    'install',        // the welcome tab on a first install
    'update',         // the welcome tab after an update that brings a feature (1.23.0)
    'uninstall'       // the survey the browser opens after an uninstall
  ]);

  // `origin` is the site root (SBWOptions.dashboardOrigin() of the stored API
  // URL, so staging and localhost keep working); `path` starts with '/' and
  // may carry a query of its own, which is kept. Throws on a surface not in
  // SURFACES, so a typo cannot ship as its own GA4 campaign.
  function siteUrl(origin, path, surface) {
    if (!SURFACES.includes(surface)) {
      throw new Error('Unknown surface for utm_campaign: ' + surface);
    }
    const url = new URL(path, origin);
    url.searchParams.set('utm_source', globalThis.SBWBrowser.utmSource);
    url.searchParams.set('utm_medium', 'extension');
    url.searchParams.set('utm_campaign', surface);
    return url.href;
  }

  function welcomeUrl() {
    return siteUrl(SITE_ORIGIN, '/seo-chrome-extension/welcome?ref=install', 'install');
  }

  // 1.23.0: the same page after an update that brings a feature, saying what
  // is new since `previous`. Carries the two version numbers only.
  const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

  // The minor or major number rose. A patch, the same version, a step back
  // and anything that is not three numbers are not a feature update.
  function isFeatureUpdate(previous, version) {
    const from = VERSION.exec(typeof previous === 'string' ? previous : '');
    const to = VERSION.exec(typeof version === 'string' ? version : '');
    if (!from || !to) return false;
    const [fromMajor, fromMinor] = [Number(from[1]), Number(from[2])];
    const [toMajor, toMinor] = [Number(to[1]), Number(to[2])];
    return toMajor > fromMajor || (toMajor === fromMajor && toMinor > fromMinor);
  }

  function updateWelcomeUrl(version, previous) {
    const query = '?ref=update&v=' + encodeURIComponent(version) + '&from=' + encodeURIComponent(previous);
    return siteUrl(SITE_ORIGIN, '/seo-chrome-extension/welcome' + query, 'update');
  }

  // The browser can report one update more than once (a reload, a restart
  // mid-update). UPDATE_SEEN_KEY in chrome.storage.local holds the version
  // whose page was opened, so each feature release opens one tab.
  const UPDATE_SEEN_KEY = 'sbwUpdateWelcome';
  function updateSeen(stored, version) {
    return stored === version;
  }

  // Carries the version only: no install id, no settings, no usage.
  function uninstallUrl(version) {
    const query = version ? '?ref=uninstall&v=' + encodeURIComponent(version) : '?ref=uninstall';
    return siteUrl(SITE_ORIGIN, '/seo-chrome-extension/uninstalled' + query, 'uninstall');
  }

  // What runtime.onInstalled should do for a given details.reason: a welcome
  // tab on a first install, and from 1.23.0 on an update whose minor or major
  // number rose (never on a patch), and the survey URL every
  // time, so people who update from a version without it get it too. Neither
  // where the site's pages would name another browser (SBWBrowser.sitePages).
  function installActions(reason, version, previousVersion) {
    if (!globalThis.SBWBrowser.sitePages) return { welcomeUrl: null, uninstallUrl: null };
    let welcome = null;
    if (reason === 'install') welcome = welcomeUrl();
    else if (reason === 'update' && isFeatureUpdate(previousVersion, version)) {
      welcome = updateWelcomeUrl(version, previousVersion);
    }
    return { welcomeUrl: welcome, uninstallUrl: uninstallUrl(version) };
  }

  // A runtime.onMessage sender the Connect bridge's messages are taken from:
  // this extension's own content script (`extensionId`), in the top frame
  // (frame 0) of a page whose origin is the site's.
  function isBridgeSender(sender, extensionId) {
    if (!sender || !extensionId || sender.id !== extensionId || sender.frameId !== 0) return false;
    try {
      return new URL(sender.url).origin === SITE_ORIGIN;
    } catch (_) {
      return false;
    }
  }

  return {
    SITE_ORIGIN,
    SURFACES,
    siteUrl,
    UPDATE_SEEN_KEY,
    welcomeUrl,
    updateWelcomeUrl,
    isFeatureUpdate,
    updateSeen,
    uninstallUrl,
    installActions,
    isBridgeSender
  };
});
