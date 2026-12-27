// SEO Bandwagon — the site the person is working on
//
// The side panel's header shows "Working on" (a site the person chose) beside
// "Viewing" (the tab). These are the rules for the first: which sites are
// offered, which one is in use, when a switch is offered, and which business
// location goes with a site.
//
// The chosen site changes only when the person changes it. `offer` answers a
// suggestion and nothing more; every function but load and save is pure and
// returns a new state.
//
// One record in chrome.storage.local (`sbwWorkingOn`):
//   site       the chosen site (a bare domain), or null
//   pinned     true: no switch is offered
//   locations  { site: business ID }: the location chosen for a site, and
//              under NO_SITE the one chosen while no site is
//
// A business belongs to the site its website is on. One with no website, or
// whose website is a page on a shared host (a directory such as Facebook),
// belongs to none: it is used only where the person chose it. `isShared(host)`
// says which hosts those are; the caller passes it in.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWWorkingOn` when loaded as a classic <script> after
// src/lib/serp-settings.js, and exports via CommonJS when loaded by Vitest.

(function (factory) {
  var settings = (typeof globalThis !== 'undefined' && globalThis.SBWSerpSettings) ||
    (typeof require === 'function' ? require('./serp-settings.js') : null);
  var api = factory(settings);
  if (typeof globalThis !== 'undefined') globalThis.SBWWorkingOn = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function (settings) {
  'use strict';

  const STORAGE_KEY = 'sbwWorkingOn';

  // The key in `locations` for "no site". siteOf() never answers it.
  const NO_SITE = '(no site)';

  /** The site a business belongs to, or ''. */
  function siteOfBusiness(b, isShared) {
    const site = settings.siteOf(b.website);
    return site && isShared && isShared(site) ? '' : site;
  }

  /**
   * Every site offered, once each: tracked, typed, then the businesses'. A
   * shared host is a site only when it is tracked or typed.
   */
  function listOf(src, isShared) {
    const all = [].concat(src.trackerSites || [], src.typedSites || [],
      (src.businesses || []).map((b) => siteOfBusiness(b, isShared)));
    // mergeSites onto an empty list keeps the first of each.
    return settings.mergeSites([], all.map(settings.siteOf).filter(Boolean));
  }

  /**
   * The site in use. `chosen`: the person's choice; `unlisted`: their choice,
   * no longer in the list; `only`: the one site there is; `choose`: several
   * and no choice yet; `none`: no sites.
   */
  function resolve(state, list) {
    const site = state && state.site;
    if (site) return { site, status: list.includes(site) ? 'chosen' : 'unlisted' };
    if (list.length === 1) return { site: list[0], status: 'only' };
    return { site: null, status: list.length ? 'choose' : 'none' };
  }

  /**
   * The listed site to offer for the tab's host, or null: when pinned, when
   * the tab is on the site in use or on none of the list.
   */
  function offer(state, tabHost, list) {
    if (state && state.pinned) return null;
    const current = resolve(state, list).site;
    // The closest match wins: shop.acme.com over acme.com when both are sites.
    const match = settings.mergeSites(list, current ? [current] : [])
      .filter((site) => settings.isOwnSite(tabHost, [site]))
      .sort((a, b) => b.length - a.length)[0];
    return match && match !== current ? match : null;
  }

  function copy(state) {
    return {
      site: (state && state.site) || null,
      pinned: !!(state && state.pinned),
      locations: Object.assign({}, state && state.locations)
    };
  }

  function choose(state, site) {
    return Object.assign(copy(state), { site });
  }

  function pin(state, on) {
    return Object.assign(copy(state), { pinned: !!on });
  }

  /** `site` null: the location while no site is chosen. */
  function setLocation(state, site, businessId) {
    const next = copy(state);
    next.locations[site || NO_SITE] = String(businessId); // isState takes text only
    return next;
  }

  /** The businesses whose website is on `site`. */
  function businessesFor(site, businesses, isShared) {
    if (!site) return [];
    return (businesses || []).filter((b) => siteOfBusiness(b, isShared) === site);
  }

  /** The businesses that belong to no site. */
  function withoutSite(businesses, isShared) {
    return (businesses || []).filter((b) => !siteOfBusiness(b, isShared));
  }

  /**
   * The business location that goes with `site` (null: no site). One that
   * belongs to no site only when it is the stored choice. `before`: the ID
   * chosen before 1.24.0, which was for no site in particular; it counts for
   * the site its business is on, while no location is stored for that site.
   */
  function locationFor(state, site, businesses, isShared, before) {
    const here = businessesFor(site, businesses, isShared);
    const stored = state && state.locations && state.locations[site || NO_SITE];
    const other = withoutSite(businesses, isShared).find((b) => String(b.id) === stored);
    if (other) return { business: other, status: 'chosen' };
    if (here.length < 2) return { business: here[0] || null, status: here.length ? 'one' : 'none' };
    const id = stored || String(before);
    const chosen = here.find((b) => String(b.id) === id);
    return chosen ? { business: chosen, status: 'chosen' } : { business: null, status: 'choose' };
  }

  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function isState(value) {
    return isObject(value) &&
      (value.site === null || typeof value.site === 'string') &&
      typeof value.pinned === 'boolean' &&
      isObject(value.locations) &&
      Object.values(value.locations).every((id) => typeof id === 'string');
  }

  /** The stored state, or null when there is none that can be read. */
  async function load() {
    try {
      const got = await chrome.storage.local.get(STORAGE_KEY);
      const stored = got && got[STORAGE_KEY];
      return isState(stored) ? stored : null;
    } catch (e) {
      return null;
    }
  }

  /**
   * True when stored; false when storage refused. `also`: other keys for the
   * same write, so that both are stored or neither.
   */
  async function save(state, also) {
    try {
      await chrome.storage.local.set(Object.assign({}, also, { [STORAGE_KEY]: state }));
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    STORAGE_KEY,
    NO_SITE,
    listOf,
    resolve,
    offer,
    choose,
    pin,
    setLocation,
    businessesFor,
    withoutSite,
    locationFor,
    isState,
    load,
    save
  };
});
