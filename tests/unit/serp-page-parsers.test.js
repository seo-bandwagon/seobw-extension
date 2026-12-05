// The four page readers behind "Save results": parseAds, parseLocalPack,
// featuredSnippet and placeSource (extension/src/lib/serp.js). They read a
// Google results page already open; nothing here requests anything. The ads,
// featured-snippet and footer reads run on the saved pages in tests/fixtures.
// No saved page holds a map pack or a featured snippet yet, so those two are
// tested on synthetic markup modeled on Google's: replace it with a real saved
// page when the owner supplies one.
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';

const { parseAds, parseLocalPack, featuredSnippet, placeSource, detectFeatures } = require('../../extension/src/lib/serp.js');

const saved = (f) => new JSDOM('<!doctype html><body>' + fs.readFileSync(path.join(__dirname, '../fixtures', f), 'utf8') + '</body>').window.document;
const page = (html) => new JSDOM('<!doctype html><body>' + html + '</body>').window.document;

const FIXTURES = [
  'serp-google-aio-signed-out.html',
  'serp-google-commercial-query.html',
  'serp-google-goto-links.html',
  'serp-google-site-query.html',
  'serp-google-social-profiles.html'
];

describe('parseAds on the saved pages', () => {
  it('reads three top and two bottom ads on the AI Overview page', () => {
    const ads = parseAds(saved('serp-google-aio-signed-out.html'));
    expect(ads.filter((a) => a.block === 'top').map((a) => a.rank)).toEqual([1, 2, 3]);
    expect(ads.filter((a) => a.block === 'bottom').map((a) => a.rank)).toEqual([1, 2]);
    expect(ads.map((a) => a.domain)).toEqual(['semrush.com', 'fatjoe.com', 'score.org', 'fatjoe.com', 'boostability.com']);
    expect(ads[0]).toEqual({
      block: 'top',
      rank: 1,
      domain: 'semrush.com',
      displayUrl: 'https://www.semrush.com',
      url: 'https://www.semrush.com/',
      title: 'How To Tell If SEO Is Working - Your SEO Strength: 0–100',
      description: "Check your site's health, authority, and AI visibility score for free."
    });
    expect(ads[2].title).toBe('SEO 101: Seven Tips for Increasing Your Search Rankings - SCORE');
  });

  it('reads one bottom ad on the social profiles page, with its real link', () => {
    const ads = parseAds(saved('serp-google-social-profiles.html'));
    expect(ads).toHaveLength(1);
    expect(ads[0]).toMatchObject({ block: 'bottom', rank: 1, domain: 'fatjoe.com', title: 'Made For SEO Agencies', url: 'https://fatjoe.com/link-building/' });
    expect(ads[0].description).toMatch(/^In Business Since 2012/);
  });

  it('reads none on the pages without ads', () => {
    ['serp-google-commercial-query.html', 'serp-google-goto-links.html', 'serp-google-site-query.html'].forEach((f) => {
      expect(parseAds(saved(f))).toEqual([]);
    });
  });

  it('agrees with detectFeatures on how many ads there are', () => {
    FIXTURES.forEach((f) => {
      const doc = saved(f);
      const feature = detectFeatures(doc).find((x) => x.key === 'ads');
      expect(parseAds(doc).length).toBe(feature ? feature.count : 0);
    });
  });

  it('never gives a Google address as the destination', () => {
    FIXTURES.forEach((f) => {
      parseAds(saved(f)).forEach((a) => {
        if (a.url) expect(a.url).toMatch(/^https?:\/\//);
        expect(String(a.url || '')).not.toMatch(/google\.|googleadservices|doubleclick/i);
      });
    });
  });

  it('keeps url null when the link is a redirect and no data-pcu is there', () => {
    const doc = page('<div id="tads"><div data-text-ad="1"><div><div><a href="https://www.google.com/aclk?adurl=https://x.example/"><div role="heading"><span>Headline</span></div><span data-dtld="x.example">https://www.x.example</span></a></div><div><div>Body text here</div></div></div></div></div>');
    const [ad] = parseAds(doc);
    expect(ad).toMatchObject({ block: 'top', domain: 'x.example', title: 'Headline', url: null, description: 'Body text here' });
  });

  it('takes the first address of a comma list in data-pcu', () => {
    const doc = page('<div id="tads"><div data-text-ad="1"><div><div><a data-pcu="https://a.example/p,https://b.example/" href="/goto?url=abc"><div role="heading"><span>H</span></div><span data-dtld="www.a.example">a.example</span></a></div></div></div></div>');
    expect(parseAds(doc)[0]).toMatchObject({ url: 'https://a.example/p', domain: 'a.example' });
  });

  it('leaves out hidden ads and shopping units', () => {
    const doc = page('<div id="tads"><div data-text-ad="1" style="display:none"><a href="https://h.example/"><div role="heading">Hidden</div></a></div>' +
      '<div class="commercial-unit-desktop-top"><div data-pla="1"><a href="https://shop.example/">Product</a></div></div></div>');
    expect(parseAds(doc)).toEqual([]);
  });
});

describe('placeSource', () => {
  it('reads each saved page: only the AI Overview page has a footer line, "From your IP address"', () => {
    expect(placeSource(saved('serp-google-aio-signed-out.html'))).toBe('ip');
    ['serp-google-commercial-query.html', 'serp-google-goto-links.html', 'serp-google-site-query.html', 'serp-google-social-profiles.html'].forEach((f) => {
      expect(placeSource(saved(f))).toBeNull();
    });
  });

  it('says chosen when a place was chosen in the extension, whatever the footer says', () => {
    expect(placeSource(saved('serp-google-aio-signed-out.html'), 'Seattle, Washington, United States')).toBe('chosen');
    expect(placeSource(null, 'Seattle')).toBe('chosen');
    expect(placeSource(saved('serp-google-site-query.html'), '   ')).toBeNull();
  });

  it.each([
    ['Seattle, Washington - From your IP address', 'ip'],
    ['Seattle, Washington – Using precise location', 'precise'],
    ['Tacoma, Washington — Based on your past activity', 'past_activity'],
    ['Tacoma, Washington - From your Google Account.', 'account'],
    ['Port Townsend, Washington - based on your SEARCH history', 'search_history'],
    ['FROM YOUR IP ADDRESS', 'ip']
  ])('maps "%s" to %s', (line, expected) => {
    const doc = page('<div id="footcnt"><div id="sfooter"><a role="button" href="#"><span>' + line + '</span></a></div></div>');
    expect(placeSource(doc)).toBe(expected);
  });

  it('is null for other footer text and for a line outside the footer wording', () => {
    expect(placeSource(page('<div id="sfooter"><a href="#">Learn more</a><a href="#">Seattle - From a friend</a></div>'))).toBeNull();
  });
});

describe('featuredSnippet', () => {
  it('is null on every saved page (none holds one: detectFeatures finds none)', () => {
    FIXTURES.forEach((f) => {
      const doc = saved(f);
      expect(detectFeatures(doc).some((x) => x.key === 'featured_snippet')).toBe(false);
      expect(featuredSnippet(doc)).toBeNull();
    });
  });

  // Synthetic: a real saved page with a featured snippet replaces these.
  const snippet = (link) => page('<div id="rso"><div class="xpdopen"><div data-attrid="wa:/description"><span>An answer.</span></div>' +
    '<div class="g"><div class="yuRUbf"><a href="' + link + '"><h3>How it works - Example Guide</h3><cite>https://www.example.org › guide</cite></a></div></div></div>' +
    '<div class="g"><a href="https://other.example/"><h3>Second result</h3></a></div></div>');

  it('reads the credited page from a direct link', () => {
    expect(featuredSnippet(snippet('https://www.example.org/guide'))).toEqual({
      url: 'https://www.example.org/guide', domain: 'example.org', title: 'How it works - Example Guide'
    });
  });

  it('follows a /url?q= redirect', () => {
    expect(featuredSnippet(snippet('/url?q=https://www.example.org/guide&sa=U'))).toMatchObject({ url: 'https://www.example.org/guide', domain: 'example.org' });
  });

  it('falls back to the site alone when only a /goto link and the address line are known', () => {
    expect(featuredSnippet(snippet('https://www.google.com/goto?url=TOKEN'))).toEqual({
      url: 'https://www.example.org/', domain: 'example.org', title: 'How it works - Example Guide'
    });
  });

  it('is null when the box credits no page', () => {
    expect(featuredSnippet(page('<div id="rso"><div data-attrid="wa:/description">An answer.</div></div>'))).toBeNull();
  });
});

describe('parseLocalPack (synthetic markup; add a real saved pack when the owner has one)', () => {
  const listing = (o) => '<div class="VkpGBb" data-cid="' + o.cid + '" data-local-attribute="d3bn">' +
    '<a class="vwVdIc" href="/search?q=plumber&tbm=lcl&ludocid=' + o.cid + '#rlfi=hd:;si:' + o.cid + '"><div class="dbg0pd" role="heading"><span class="OSrXXb">' + o.name + '</span></div></a>' +
    (o.sponsored ? '<span>Sponsored</span>' : '') +
    '<div><span aria-label="Rated ' + o.rating + ' out of 5,"><span aria-hidden="true">' + o.rating + '</span></span><span>(' + o.reviews + ')</span> · <span>' + o.category + '</span></div>' +
    '<div>123 Pine St · Open 24 hours</div>' +
    (o.website ? '<a href="' + o.website + '" aria-label="Website">Website</a>' : '') +
    '<a href="https://www.google.com/maps/dir//' + o.name + '">Directions</a></div>';
  const pack = (items, extra) => page('<div id="tads"><div data-text-ad="1"><a href="https://ad.example/"><div role="heading">Plumbers Near You</div></a></div></div>' +
    '<div id="rso"><div data-hveid="1"><div role="heading" aria-level="2">Places</div><div id="lu_map"></div>' + items.join('') + '</div>' +
    '<div class="g"><a href="https://organic.example/"><h3>Organic result</h3></a></div>' + (extra || '') + '</div>');

  const three = () => pack([
    listing({ cid: '11111111111111111', name: 'Acme Plumbing', rating: '4.8', reviews: '41', category: 'Plumber', website: 'https://www.acmeplumbing.example/?utm_source=google' }),
    listing({ cid: '22222222222222222', name: 'Best Pipes', rating: '4.2', reviews: '1.2K', category: 'Plumbing service', website: '/url?q=https://bestpipes.example/home&sa=U' }),
    listing({ cid: '33333333333333333', name: 'No Site Plumbers', rating: '5.0', reviews: '1,203', category: 'Emergency plumber' })
  ]);

  it('reads three listings in order with every field', () => {
    const rows = parseLocalPack(three());
    expect(rows).toEqual([
      { rank: 1, name: 'Acme Plumbing', placeId: '11111111111111111', rating: 4.8, reviews: 41, category: 'Plumber', website: 'https://www.acmeplumbing.example/?utm_source=google', domain: 'acmeplumbing.example', sponsored: false },
      { rank: 2, name: 'Best Pipes', placeId: '22222222222222222', rating: 4.2, reviews: 1200, category: 'Plumbing service', website: 'https://bestpipes.example/home', domain: 'bestpipes.example', sponsored: false },
      { rank: 3, name: 'No Site Plumbers', placeId: '33333333333333333', rating: 5, reviews: 1203, category: 'Emergency plumber', website: null, domain: null, sponsored: false }
    ]);
  });

  it('never picks up the organic result or the text ad', () => {
    const names = parseLocalPack(three()).map((r) => r.name);
    expect(names).not.toContain('Organic result');
    expect(names).not.toContain('Plumbers Near You');
  });

  it('marks a Sponsored listing', () => {
    const doc = pack([
      listing({ cid: '44444444444444444', name: 'Paid Plumbing', rating: '4.0', reviews: '9', category: 'Plumber', sponsored: true, website: 'https://paid.example/' }),
      listing({ cid: '55555555555555555', name: 'Free Plumbing', rating: '4.1', reviews: '10', category: 'Plumber' })
    ]);
    const rows = parseLocalPack(doc);
    expect(rows.map((r) => r.sponsored)).toEqual([true, false]);
    expect(rows[0].name).toBe('Paid Plumbing');
    expect(rows[0].category).toBe('Plumber');
  });

  it('turns a hex place pair into the decimal CID, and reads ludocid from a link', () => {
    const doc = page('<div id="rso"><div data-hveid="1"><div role="heading">Places</div>' +
      '<div class="VkpGBb" data-fid="0x54901a2b3c4d5e6f:0x1a2b3c"><div role="heading" class="dbg0pd">Hex Place</div><span>(7)</span></div>' +
      '<div class="VkpGBb"><a href="/search?tbm=lcl&ludocid=999888777666"><div role="heading" class="dbg0pd">Link Place</div></a></div></div></div>');
    const rows = parseLocalPack(doc);
    expect(rows.map((r) => r.placeId)).toEqual([String(0x1a2b3c), '999888777666']);
    expect(rows[0].reviews).toBeNull();
    expect(rows[0].rating).toBeNull();
  });

  it('reads the rating and count from visible text when there is no aria label', () => {
    const doc = page('<div class="VkpGBb" data-cid="123456789"><div role="heading" class="dbg0pd">Plain Cafe</div><div><span>4.6</span><span>(1.2K)</span> · <span>Cafe</span></div></div>');
    expect(parseLocalPack(doc)[0]).toMatchObject({ name: 'Plain Cafe', placeId: '123456789', rating: 4.6, reviews: 1200, category: 'Cafe' });
  });

  it('ignores the data-cid on the video cards of a saved page', () => {
    expect(parseLocalPack(saved('serp-google-aio-signed-out.html'))).toEqual([]);
  });

  it('is [] where there is no pack', () => {
    FIXTURES.forEach((f) => expect(parseLocalPack(saved(f))).toEqual([]));
  });
});

describe('robustness', () => {
  const empty = () => new JSDOM('').window.document;
  it('returns [] / null for an empty document', () => {
    expect(parseAds(empty())).toEqual([]);
    expect(parseLocalPack(empty())).toEqual([]);
    expect(featuredSnippet(empty())).toBeNull();
    expect(placeSource(empty())).toBeNull();
  });

  it('returns [] / null for null, undefined and things that are not pages', () => {
    [null, undefined, {}, 'text', 42].forEach((x) => {
      expect(parseAds(x)).toEqual([]);
      expect(parseLocalPack(x)).toEqual([]);
      expect(featuredSnippet(x)).toBeNull();
      expect(placeSource(x)).toBeNull();
    });
    expect(placeSource(null, 'Seattle')).toBe('chosen');
  });

  it('accepts an element as the root', () => {
    const doc = saved('serp-google-aio-signed-out.html');
    expect(parseAds(doc.body)).toHaveLength(5);
  });
});
