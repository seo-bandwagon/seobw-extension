// What the panel and the popup read off a results page (src/lib/serp-reading.js):
// the place Google lists for the search, whether the person was signed in
// (never the account's name or email), and the popup's absent-site line.
// 1.16.0 moved the rest of 1.15.0's one-site "Rank reading" to
// src/lib/serp-page.js (tests/unit/serp-page.test.js).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const R = require('../../extension/src/lib/serp-reading.js');

describe('the popup\'s absent-site line', () => {
  it('says how many results the site is not in', () => {
    expect(R.absentLine('z.example', 4)).toBe('z.example is not in these 4 results.');
    expect(R.absentLine('z.example', 1)).toBe('z.example is not in these 1 result.');
  });
});

describe('what is read off Google\'s page', () => {
  const html = (name) => readFileSync(resolve(__dirname, '../fixtures', name), 'utf8');

  it('the footer line names the place Google used; a signed-out page says so', () => {
    document.documentElement.innerHTML = html('serp-google-aio-signed-out.html');
    expect(R.placeOf(document, '')).toBe('Port Townsend, Washington');
    expect(R.signedInOf(document)).toBe(false);
  });

  it('a place chosen with the extension\'s location control comes first', () => {
    expect(R.placeOf(document, 'Seattle,Washington,United States')).toBe('Seattle,Washington,United States');
  });

  it('a page with neither says nothing: null, never a guess', () => {
    document.documentElement.innerHTML = '<body><div id="rso"><div class="g"><a href="https://a.example/"><h3>A</h3></a></div></div></body>';
    expect(R.placeOf(document, '')).toBeNull();
    expect(R.signedInOf(document)).toBeNull();
  });

  it('the account button reads as signed in, without reading the account\'s name', () => {
    document.documentElement.innerHTML = '<body><a aria-label="Google Account: A Person (a@example.com)" href="https://accounts.google.com/SignOutOptions">A</a></body>';
    expect(R.signedInOf(document)).toBe(true);
  });

  it('the footer\'s other source lines count; a link that is not one does not', () => {
    document.documentElement.innerHTML = '<body><div id="sfooter"><a role="button" href="#">Update location</a><a role="button" href="#">Austin, Texas - Using precise location</a></div></body>';
    expect(R.placeOf(document, '')).toBe('Austin, Texas');
    document.documentElement.innerHTML = '<body><div id="sfooter"><a href="#">Help - Privacy</a></div></body>';
    expect(R.placeOf(document, '')).toBeNull();
  });
});
