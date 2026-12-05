// The Google search hosts (1.11.0: thirty, twenty of them new). The
// overlay's content script, the popup and the new tab page each name them;
// all three lists must be the manifest's. The twenty new ones were measured
// with getPermissionWarningsByManifest first: the same four install
// warnings, since Chrome names www.google.<any> as www.google.com.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../extension');
const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
const overlay = manifest.content_scripts.find((c) => c.js.includes('src/overlay/serp-overlay.js'));
const hosts = overlay.matches.map((m) => /^https:\/\/([^/]+)\/search\*$/.exec(m)[1]);

function listIn(file) {
  const src = readFileSync(resolve(root, file), 'utf8');
  const body = /const GOOGLE_SERP_HOSTS = new Set\(\[([\s\S]*?)\]\);/.exec(src)[1];
  return [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe('Google search hosts', () => {
  it('the overlay runs on thirty Google search hosts, each a www.google host', () => {
    expect(hosts).toHaveLength(30);
    hosts.forEach((h) => expect(h).toMatch(/^www\.google\.[a-z]{2,3}(\.[a-z]{2})?$/));
    expect(new Set(hosts).size).toBe(30);
  });

  it('the overlay loads the figures, settings, table, study (1.13.3), page-reading (1.15.0) and Save results (1.16.0) modules before itself, and keyword data (1.13.0) after it', () => {
    expect(overlay.js).toEqual(['src/lib/serp.js', 'src/lib/serp-figures.js', 'src/lib/serp-settings.js', 'src/lib/serp-table.js', 'src/lib/aio-study.js', 'src/lib/serp-reading.js', 'src/lib/serp-page.js', 'src/overlay/serp-overlay.js', 'src/lib/serp-keywords.js', 'src/overlay/serp-keywords.js']);
  });

  it.each(['src/popup/popup.js', 'src/lib/sbw-data.js'])('%s names the same hosts as the manifest', (file) => {
    expect(listIn(file).sort()).toEqual([...hosts].sort());
  });

  // 1.13.8 (#158): search.google.com joined, so the worker can give Search
  // Console tabs open across an install or update their runner; it adds no
  // install warning (tests/e2e/gsc-icons.spec.mjs measures it). The search
  // hosts themselves stay content-script matches only.
  it('adds no host permission for the search hosts: they are content-script matches only', () => {
    expect(manifest.host_permissions).toEqual(['https://seobandwagon.com/*', 'https://search.google.com/*']);
    hosts.forEach((h) => expect(manifest.host_permissions.some((p) => p.includes(h))).toBe(false));
  });
});
