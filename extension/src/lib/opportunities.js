// SEO Bandwagon — saved opportunities
//
// "Save opportunity" in the side panel: on a click, the page in the tab is
// kept for the site being worked on, with one or more kinds and an optional
// note. Entries stay in this browser (chrome.storage.local,
// `sbwOpportunities`), and an entry is all that is kept about the page: its
// address, title and host, the kinds, the note, the working site and two
// times. The address is kept as the tab reported it.
//
// There is one entry per (address without its fragment, working site); no
// site is a bucket of its own. Every function but load and save is pure and
// returns a new list.
//
// Dual-export pattern (see src/lib/sync-state.js): attaches to
// `globalThis.SBWOpportunities` when loaded as a classic <script>, and
// exports via CommonJS when loaded by Vitest.

(function (factory) {
  var api = factory();
  if (typeof globalThis !== 'undefined') globalThis.SBWOpportunities = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(function () {
  'use strict';

  const STORAGE_KEY = 'sbwOpportunities';
  const MAX = 1000;
  const NOTE_MAX = 500;
  const TITLE_MAX = 300;

  const KINDS = Object.freeze([
    ['competitor', 'Competitor'],
    ['link_target', 'Link-building target'],
    ['parasite', 'Parasite SEO target'],
    ['citation', 'Citation opportunity'],
    ['publishing', 'Publishing opportunity'],
    ['prospect', 'Prospect'],
    ['reference', 'Research reference']
  ].map(([id, label]) => Object.freeze({ id, label })));

  /** The address an entry is kept under, or null when it is not a web page's. */
  function keyOf(url) {
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      u.hash = '';
      return u.href;
    } catch (e) {
      return null;
    }
  }

  function find(list, url, site) {
    const key = keyOf(url);
    if (!key) return null;
    return list.find((e) => keyOf(e.url) === key && (e.site || null) === (site || null)) || null;
  }

  /**
   * Adds the page, or updates its entry for that site. Answers
   * { list, entry, created } or { error }. The cap holds back new entries
   * only; nothing is removed to make room.
   */
  function upsert(list, input, now) {
    const key = keyOf(input.url);
    if (!key) return { error: 'bad_url' };
    const kinds = KINDS.map((k) => k.id).filter((id) => (input.kinds || []).includes(id));
    if (!kinds.length) return { error: 'no_kind' };
    const note = String(input.note || '');
    if (note.length > NOTE_MAX) return { error: 'note_too_long' };
    const site = input.site || null;
    const old = find(list, key, site);
    if (!old && list.length >= MAX) return { error: 'full' };

    const entry = {
      id: old ? old.id : crypto.randomUUID(),
      url: String(input.url).trim(),
      title: String(input.title || '').trim().slice(0, TITLE_MAX),
      host: new URL(key).hostname,
      kinds,
      note,
      site,
      savedAt: old ? old.savedAt : now,
      updatedAt: now
    };
    return {
      list: old ? list.map((e) => (e === old ? entry : e)) : list.concat(entry),
      entry,
      created: !old
    };
  }

  function remove(list, id) {
    return list.filter((e) => e.id !== id);
  }

  /** The entries saved for `site`; null for those saved with no site. */
  function forSite(list, site) {
    return list.filter((e) => (e.site || null) === (site || null));
  }

  /**
   * Every entry in one group: `site`, those saved for the working site (or
   * with none, when there is no working site); `none`, saved with no site;
   * `other`, saved for another one.
   */
  function groups(list, site) {
    return {
      site: forSite(list, site),
      none: site ? forSite(list, null) : [],
      other: list.filter((e) => e.site && e.site !== site)
    };
  }

  /**
   * Puts an entry under `site`. Answers { list, entry } or { error }: 'gone',
   * or 'exists' when that site has an entry for the page, which stays as is.
   */
  function move(list, id, site, now) {
    const old = list.find((e) => e.id === id);
    if (!old) return { error: 'gone' };
    if (find(list, old.url, site)) return { error: 'exists' };
    const entry = Object.assign({}, old, { site, updatedAt: now });
    return { list: list.map((e) => (e === old ? entry : e)), entry };
  }

  function byKind(list, kind) {
    return list.filter((e) => e.kinds.includes(kind));
  }

  /** The kind to tick to start with, from the kind of page (lib/page-kind.js). */
  function suggest(pageKind) {
    return pageKind === 'directory' ? 'citation' : null;
  }

  function isoTime(time) {
    const date = new Date(typeof time === 'number' ? time : NaN);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
  }

  /** A header row, then one row of plain strings per entry. Not yet escaped. */
  function csvRows(list) {
    const rows = list.map((e) => [
      e.site || '',
      e.url,
      e.title || '',
      KINDS.filter((k) => e.kinds.includes(k.id)).map((k) => k.label).join('; '),
      e.note || '',
      isoTime(e.savedAt)
    ]);
    return [['Site', 'Address', 'Title', 'Kinds', 'Note', 'Saved']].concat(rows);
  }

  /**
   * A stored value as a list of one entry with only known kinds, or of none
   * when it is not an entry or no known kind is left.
   */
  function readEntry(e) {
    if (!e || typeof e.id !== 'string' || typeof e.url !== 'string' || !Array.isArray(e.kinds)) return [];
    const kinds = KINDS.map((k) => k.id).filter((id) => e.kinds.includes(id));
    return kinds.length ? [Object.assign({}, e, { kinds })] : [];
  }

  /**
   * The stored entries; [] when nothing is stored or it is not a list; null
   * when storage could not be read. On null, show an error and do not save: a
   * list built from nothing would replace every stored entry.
   */
  async function load() {
    try {
      const got = await chrome.storage.local.get(STORAGE_KEY);
      const stored = got && got[STORAGE_KEY];
      return Array.isArray(stored) ? stored.flatMap(readEntry) : [];
    } catch (e) {
      return null;
    }
  }

  /** True when stored; false when storage refused. */
  async function save(list) {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: list });
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    STORAGE_KEY,
    KINDS,
    MAX,
    NOTE_MAX,
    keyOf,
    find,
    upsert,
    remove,
    forSite,
    groups,
    move,
    byKind,
    suggest,
    csvRows,
    load,
    save
  };
});
