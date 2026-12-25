// The Bing AI card in Settings, and the same switch on the Your data page:
// the words are the flow's own, and both go through SBWBingAccess, which asks
// for bing.com (src/lib/bing-access.js).

import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const C = require('../../extension/src/lib/consent.js');
const Y = require('../../extension/src/lib/your-data.js');
const UI = require('../../extension/src/lib/bing-access.js');
const root = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

describe.each([['extension/src/options/options.html'], ['preview/options.html']])('%s: the card', (file) => {
  const doc = new DOMParser().parseFromString(read(file), 'text/html');
  const section = doc.getElementById('bing-ai');

  it('is its own section after the study, with the flow’s title and words', () => {
    expect(section).not.toBeNull();
    expect(doc.getElementById('aio-study').nextElementSibling).toBe(section);
    expect(section.querySelector('.section-title').textContent).toBe('Bing AI Performance');
    expect(section.querySelector('.consent-title').textContent).toBe(C.FLOWS.bingAiFiles.title);
    const texts = [...section.querySelectorAll('.consent-text')].map((p) => p.textContent.trim());
    expect(texts[0]).toBe(C.FLOWS.bingAiFiles.sends);
    expect(texts[1]).toBe(C.FLOWS.bingAiFiles.why + ' See the privacy policy.');
    expect(texts[2]).toBe('Your browser asks for access to bing.com when you turn this on. If you already allowed all sites, it does not ask again, so this button is the only question.');
  });

  it('starts off, with the button that turns it on', () => {
    expect(doc.getElementById('bingStatus').textContent).toBe('Not turned on: no file is sent.');
    expect(doc.getElementById('bingStatus').getAttribute('role')).toBe('status');
    expect(doc.getElementById('bingAccept').textContent).toBe('Save Bing AI files to my account');
    expect(doc.getElementById('bingWithdraw').textContent).toBe('Stop saving Bing AI files');
    expect(doc.getElementById('bingWithdraw').hidden).toBe(true);
  });
});

function card() {
  document.body.innerHTML = '<div id="bing-ai"><p id="bingStatus"></p><button id="bingAccept"></button><button id="bingWithdraw" hidden></button></div>';
  return { status: document.getElementById('bingStatus'), accept: document.getElementById('bingAccept'), withdraw: document.getElementById('bingWithdraw') };
}
const settled = () => new Promise((r) => setTimeout(r, 0));

describe('bindCard', () => {
  it('turns on and off, and says which', async () => {
    let state = 'off';
    const c = card();
    const access = { state: async () => ({ state, acceptedAt: '2026-12-23T12:00:00.000Z' }), turnOn: async () => { state = 'on'; return true; }, turnOff: async () => { state = 'off'; } };
    await UI.bindCard(document, { access, hasKey: async () => true, available: true });
    expect(c.status.textContent).toBe('Not turned on: no file is sent.');
    c.accept.click(); await settled();
    expect(c.status.textContent).toBe(`On since ${new Date('2026-12-23T12:00:00.000Z').toLocaleDateString()}: a file is sent only when you click Save.`);
    expect([c.accept.hidden, c.withdraw.hidden]).toEqual([true, false]);
    c.withdraw.click(); await settled();
    expect(c.status.textContent).toBe('Not turned on: no file is sent.');
  });

  it('says when bing.com was refused or taken away, and when no account is connected', async () => {
    let state = 'off';
    const c = card();
    const access = { state: async () => ({ state, acceptedAt: '2026-12-23T12:00:00.000Z' }), turnOn: async () => false, turnOff: async () => {} };
    const paint = await UI.bindCard(document, { access, hasKey: async () => false, available: true });
    c.accept.click(); await settled();
    expect(c.status.textContent).toBe('Not turned on: access to bing.com is not allowed, so no file is sent.');
    state = 'no_access'; await paint();
    expect(c.status.textContent).toBe('Not turned on: access to bing.com is not allowed, so no file is sent.');
    expect([c.accept.hidden, c.withdraw.hidden]).toEqual([false, true]);
    state = 'on'; await paint();
    expect(c.status.textContent).toMatch(/only when you click Save\. Connect your account above to save one\.$/);
  });

  it('is hidden in a package without it', async () => {
    card();
    await UI.bindCard(document, { access: {}, hasKey: async () => true, available: false });
    expect(document.getElementById('bing-ai').hidden).toBe(true);
  });
});

describe('the pages use it', () => {
  it('Settings and Your data load it, and neither records the yes alone', () => {
    for (const page of ['options/options', 'your-data/your-data']) {
      expect(read(`extension/src/${page}.html`)).toContain('<script src="../lib/bing-access.js"></script>');
      expect(read(`extension/src/${page}.js`)).not.toMatch(/accept\('bingAiFiles'\)/);
    }
    expect(read('extension/src/your-data/your-data.js')).toMatch(/turnOn\(\)/);
  });

  it('Your data draws the kept rows this package has, not the whole list', () => {
    expect(Y.keptRows().some((r) => r.id === 'bing-files')).toBe(true);
    expect(read('extension/src/your-data/your-data.js')).toMatch(/D\.keptRows\(\)/);
    expect(read('extension/src/your-data/your-data.js')).not.toMatch(/D\.KEPT\b/);
  });

  it('Your data leaves the row out of a package without it', () => {
    const was = globalThis.SBWBrowser;
    try {
      globalThis.SBWBrowser = was.withValues({ ...was.VALUES, bingFiles: false });
      expect(Y.flowRows().some((r) => r.name === 'bingAiFiles')).toBe(false);
      expect(Y.flowRows().some((r) => r.name === 'rankReading')).toBe(true);
      // Nor does it say the site keeps a file this package can't save.
      expect(Y.keptRows().some((r) => r.id === 'bing-files')).toBe(false);
      expect(Y.keptRows().some((r) => r.id === 'readings')).toBe(true);
    } finally {
      globalThis.SBWBrowser = was;
    }
  });

  it('Your data: the switch asks for bing.com, and a yes without it reads Off', async () => {
    document.body.innerHTML = read('extension/src/your-data/your-data.html'); // scripts set this way never run
    let origins = [];
    const local = { sbwConsent: { bingAiFiles: { acceptedAt: '2026-12-23T00:00:00.000Z', version: 1 } } };
    const request = vi.fn(async (p) => { origins = p.origins; return true; });
    globalThis.chrome = {
      storage: {
        local: { get: async (k) => (typeof k === 'string' ? { [k]: local[k] } : { ...local }), set: async (o) => Object.assign(local, o) },
        onChanged: { addListener: () => {} }
      },
      permissions: { request, contains: async (p) => p.origins.every((o) => origins.includes(o)), remove: async () => { origins = []; } }
    };
    globalThis.SBW = { getApiSettings: async () => ({ apiKey: 'k' }) };
    globalThis.SBWConsent = C; globalThis.SBWBingAccess = UI; globalThis.SBWYourData = Y;
    require('../../extension/src/your-data/your-data.js');
    await settled(); await settled();
    const box = document.getElementById('yd-switch-bingAiFiles');
    const status = document.getElementById('yd-switch-bingAiFiles-status');
    expect([box.checked, status.textContent]).toEqual([false, 'Off: nothing is sent.']);
    box.click(); await settled(); await settled();
    expect(request).toHaveBeenCalledWith({ origins: ['https://www.bing.com/*'] });
    expect([box.checked, status.textContent]).toEqual([true, 'On: sent when you use it, as described above.']);
    box.click(); await settled(); await settled();
    expect(local.sbwConsent.bingAiFiles).toBeUndefined();
    expect(box.checked).toBe(false);
  });
});
