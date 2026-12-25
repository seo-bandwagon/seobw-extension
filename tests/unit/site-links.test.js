// Unit tests for the seobandwagon.com link builder (src/lib/site-links.js):
// every page the extension opens on our site carries the same three UTM tags,
// with the surface it was opened from as utm_campaign, so GA4 can attribute
// the visit; and the install handler opens the welcome page on a first
// install and on an update that brings a feature, never on a patch.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

await import('../../extension/src/lib/site-links.js');
const SBWSiteLinks = globalThis.SBWSiteLinks;

const params = (url) => Object.fromEntries(new URL(url).searchParams);

describe('SBWSiteLinks namespace', () => {
  it('attaches to globalThis.SBWSiteLinks', () => {
    expect(SBWSiteLinks).toBeTruthy();
    expect(typeof SBWSiteLinks.siteUrl).toBe('function');
  });
});

describe('siteUrl', () => {
  it('tags a dashboard path with source, medium and the surface as campaign', () => {
    const url = SBWSiteLinks.siteUrl('https://seobandwagon.com', '/dashboard/citations', 'citations_tab');
    expect(url).toBe('https://seobandwagon.com/dashboard/citations'
      + '?utm_source=chrome_extension&utm_medium=extension&utm_campaign=citations_tab');
  });

  it('keeps the origin it is given (staging, localhost)', () => {
    expect(SBWSiteLinks.siteUrl('http://localhost:3000', '/dashboard/api-keys', 'options'))
      .toMatch(/^http:\/\/localhost:3000\/dashboard\/api-keys\?utm_source=chrome_extension&/);
  });

  it('keeps a query the path already has', () => {
    expect(params(SBWSiteLinks.siteUrl('https://seobandwagon.com', '/captures?tab=all', 'options')))
      .toEqual({ tab: 'all', utm_source: 'chrome_extension', utm_medium: 'extension', utm_campaign: 'options' });
  });

  it('accepts every named surface and refuses an unknown one', () => {
    for (const surface of ['popup', 'options', 'citations_tab', 'side_panel', 'serp_overlay', 'install', 'uninstall']) {
      expect(SBWSiteLinks.SURFACES).toContain(surface);
      expect(params(SBWSiteLinks.siteUrl('https://seobandwagon.com', '/', surface)).utm_campaign).toBe(surface);
    }
    expect(() => SBWSiteLinks.siteUrl('https://seobandwagon.com', '/', 'Popup')).toThrow();
    expect(() => SBWSiteLinks.siteUrl('https://seobandwagon.com', '/', undefined)).toThrow();
  });
});

describe('welcomeUrl / uninstallUrl', () => {
  it('points the welcome tab at the production welcome page, ref=install first', () => {
    expect(SBWSiteLinks.welcomeUrl()).toBe('https://seobandwagon.com/seo-chrome-extension/welcome'
      + '?ref=install&utm_source=chrome_extension&utm_medium=extension&utm_campaign=install');
  });

  it('points the uninstall survey at the production page with the version and nothing else', () => {
    const url = SBWSiteLinks.uninstallUrl('1.7.4');
    expect(url).toBe('https://seobandwagon.com/seo-chrome-extension/uninstalled'
      + '?ref=uninstall&v=1.7.4&utm_source=chrome_extension&utm_medium=extension&utm_campaign=uninstall');
    // setUninstallURL rejects a URL over 1023 characters.
    expect(url.length).toBeLessThanOrEqual(1023);
  });

  it('leaves the version out when there is none', () => {
    expect(params(SBWSiteLinks.uninstallUrl())).not.toHaveProperty('v');
  });
});

describe('installActions', () => {
  it('opens the welcome page on a first install', () => {
    expect(SBWSiteLinks.installActions('install', '1.7.4')).toEqual({
      welcomeUrl: SBWSiteLinks.welcomeUrl(),
      uninstallUrl: SBWSiteLinks.uninstallUrl('1.7.4'),
    });
  });

  // 1.20.0: an update that brings a feature (the minor or major number rose)
  // opens the same page with what is new; a patch opens nothing.
  const UPDATE = 'https://seobandwagon.com/seo-chrome-extension/welcome?ref=update&v=1.20.0&from=1.19.0'
    + '&utm_source=chrome_extension&utm_medium=extension&utm_campaign=update';

  it('opens the welcome page on a feature update, naming both versions and nothing else', () => {
    expect(SBWSiteLinks.installActions('update', '1.20.0', '1.19.0').welcomeUrl).toBe(UPDATE);
    expect(SBWSiteLinks.installActions('update', '2.0.0', '1.20.3').welcomeUrl)
      .toContain('?ref=update&v=2.0.0&from=1.20.3&');
  });

  it('opens nothing on a patch, the same version, a step back or a version it cannot read', () => {
    for (const [previous, version] of [
      ['1.20.0', '1.20.1'], ['1.20.0', '1.20.0'], ['1.20.0', '1.19.5'], ['2.0.0', '1.21.0'],
      [undefined, '1.20.0'], ['', '1.20.0'], ['1.19', '1.20.0'], ['1.19.0', 'next'],
      ['1.19.0&x=1', '1.20.0'], ['1.19.0.1', '1.20.0'],
    ]) {
      expect(SBWSiteLinks.installActions('update', version, previous).welcomeUrl, `${previous} to ${version}`).toBeNull();
    }
  });

  it('says which updates bring a feature', () => {
    expect(SBWSiteLinks.isFeatureUpdate('1.19.0', '1.20.0')).toBe(true);
    expect(SBWSiteLinks.isFeatureUpdate('1.9.3', '1.10.0')).toBe(true);
    expect(SBWSiteLinks.isFeatureUpdate('1.20.4', '2.0.0')).toBe(true);
    expect(SBWSiteLinks.isFeatureUpdate('1.20.0', '1.20.1')).toBe(false);
  });

  it('opens the update page once for a version, however often the browser reports the update', () => {
    expect(SBWSiteLinks.updateSeen(undefined, '1.20.0')).toBe(false);
    expect(SBWSiteLinks.updateSeen('1.19.0', '1.20.0')).toBe(false);
    expect(SBWSiteLinks.updateSeen('1.20.0', '1.20.0')).toBe(true);
  });

  it('never opens a tab on a Chrome update or a shared-module update, or an update with no earlier version', () => {
    for (const reason of ['chrome_update', 'shared_module_update', undefined]) {
      expect(SBWSiteLinks.installActions(reason, '1.20.0', '1.19.0').welcomeUrl).toBeNull();
    }
    for (const reason of ['update', 'chrome_update', 'shared_module_update', undefined]) {
      const actions = SBWSiteLinks.installActions(reason, '1.7.4');
      expect(actions.welcomeUrl).toBeNull();
      // The survey URL is still set, so people who update from a version
      // without it get it too.
      expect(actions.uninstallUrl).toBe(SBWSiteLinks.uninstallUrl('1.7.4'));
    }
  });
});

// 1.13.6: the Edge build's own values (src/lib/browser.js via
// scripts/targets/edge.mjs): its utm_source, and no welcome tab or survey,
// since both pages on the site say "Chrome extension".
describe('in the Edge build', () => {
  let saved;
  beforeEach(async () => {
    const { default: edge } = await import('../../scripts/targets/edge.mjs');
    saved = globalThis.SBWBrowser;
    globalThis.SBWBrowser = saved.withValues(edge.browser);
  });
  afterEach(() => { globalThis.SBWBrowser = saved; });

  it('tags links utm_source=edge_extension', () => {
    expect(SBWSiteLinks.siteUrl('https://seobandwagon.com', '/dashboard/api-keys', 'options'))
      .toBe('https://seobandwagon.com/dashboard/api-keys?utm_source=edge_extension&utm_medium=extension&utm_campaign=options');
  });

  it('opens no welcome tab and sets no uninstall survey', () => {
    for (const reason of ['install', 'update']) {
      expect(SBWSiteLinks.installActions(reason, '1.13.6')).toEqual({ welcomeUrl: null, uninstallUrl: null });
    }
    expect(SBWSiteLinks.installActions('update', '1.20.0', '1.19.0')).toEqual({ welcomeUrl: null, uninstallUrl: null });
  });
});

// The Connect bridge (1.13.6): the worker takes a siteBridge message only from
// this extension's content script, in the top frame of a seobandwagon.com page.
describe('isBridgeSender', () => {
  const ID = 'dphmaddiedhkejfhabkfdenfphjljioj';
  const ok = { id: ID, frameId: 0, url: 'https://seobandwagon.com/dashboard/api-keys/', tab: { id: 7 } };

  it('takes the bridge on either page', () => {
    expect(SBWSiteLinks.isBridgeSender(ok, ID)).toBe(true);
    expect(SBWSiteLinks.isBridgeSender({ ...ok, url: 'https://seobandwagon.com/seo-chrome-extension/welcome/?ref=install' }, ID)).toBe(true);
  });

  it.each([
    ['a subframe', { ...ok, frameId: 3 }],
    ['no frame', { ...ok, frameId: undefined }],
    ['another extension', { ...ok, id: 'abcdefghijklmnopabcdefghijklmnop' }],
    ['another site', { ...ok, url: 'https://evil.example/dashboard/api-keys/' }],
    ['a look-alike host', { ...ok, url: 'https://seobandwagon.com.evil.example/' }],
    ['the www host', { ...ok, url: 'https://www.seobandwagon.com/dashboard/api-keys/' }],
    ['plain http', { ...ok, url: 'http://seobandwagon.com/dashboard/api-keys/' }],
    ['no url', { ...ok, url: undefined }],
    ['no sender', null]
  ])('refuses %s', (_, sender) => {
    expect(SBWSiteLinks.isBridgeSender(sender, ID)).toBe(false);
  });

  it('refuses everything when the extension has no id to compare', () => {
    expect(SBWSiteLinks.isBridgeSender(ok, undefined)).toBe(false);
  });
});

// Every link to our site that ships in extension/src, HTML or script, is
// tagged: a static href carries the three tags, and a link opened from script
// goes through siteUrl() rather than gluing a path onto an origin.
describe('links to seobandwagon.com in the shipped pages', () => {
  const SRC = path.resolve(__dirname, '../../extension/src');
  const files = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(html|js)$/.test(name)) files.push(full);
    }
  })(SRC);

  it('found the pages to check', () => {
    expect(files.some(f => f.endsWith('popup.html'))).toBe(true);
    expect(files.some(f => f.endsWith('sidepanel.js'))).toBe(true);
  });

  it('tags every static href to seobandwagon.com', () => {
    const untagged = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/href="(https:\/\/seobandwagon\.com[^"]*)"/g)) {
        const url = m[1].replace(/&amp;/g, '&');
        const p = params(url);
        if (p.utm_source !== 'chrome_extension' || p.utm_medium !== 'extension'
          || !SBWSiteLinks.SURFACES.includes(p.utm_campaign)) {
          untagged.push(`${path.relative(SRC, file)}: ${m[1]}`);
        }
      }
    }
    expect(untagged).toEqual([]);
  });

  // tool-links.js builds third-party URLs from the analyzed page's own
  // origin (its sitemap.xml, robots.txt), which is not our site, so this
  // looks only for our paths and for openDashboardPath's old `origin + path`.
  it('opens no dashboard path by gluing it onto an origin', () => {
    const glued = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(\$\{origin\}|origin\s*\+\s*['"`])\/(dashboard|captures|privacy)|origin\s*\+\s*path\b/g)) {
        glued.push(`${path.relative(SRC, file)}: ${m[0]}`);
      }
    }
    expect(glued).toEqual([]);
  });
});
