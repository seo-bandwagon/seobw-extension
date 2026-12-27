// src/lib/panels.js (1.13.10): the one way to open the side panel, with
// sidePanel.open() called inside the click (no await before it).
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';

await import('../../extension/src/lib/panels.js');
const P = globalThis.SBWPanels;

function api() {
  const calls = [];
  return {
    calls,
    sidePanel: {
      setOptions: vi.fn((o) => { calls.push(['setOptions', o]); return Promise.resolve(); }),
      open: vi.fn((o) => { calls.push(['open', o]); return Promise.resolve(); })
    }
  };
}

describe('openPanel', () => {
  it('opens this tab\'s panel before it returns, and sets no options', () => {
    const c = api();
    const done = P.openPanel(5, c);
    expect(c.calls).toEqual([['open', { tabId: 5 }]]);
    expect(c.sidePanel.setOptions).not.toHaveBeenCalled();
    return expect(done).resolves.toBe(true);
  });

  it('is false with no side panel, a tab ID that is no number, or a refused open', async () => {
    const c = api();
    c.sidePanel.open = vi.fn(() => Promise.reject(new Error('may only be called in response to a user gesture')));
    expect(await P.openPanel(5, c)).toBe(false);
    c.sidePanel.open = vi.fn(() => { throw new Error('sync'); });
    expect(await P.openPanel(5, c)).toBe(false);
    const d = api();
    expect(await P.openPanel(undefined, d)).toBe(false);
    expect(await P.openPanel('5', d)).toBe(false);
    expect(d.calls).toEqual([]);
    expect(await P.openPanel(5, {})).toBe(false);
  });

  it('there is one panel, the manifest\'s default', () => {
    const manifest = JSON.parse(fs.readFileSync('extension/manifest.json', 'utf8'));
    expect(manifest.side_panel.default_path).toBe('src/sidepanel/sidepanel.html');
    expect(fs.existsSync('extension/' + manifest.side_panel.default_path)).toBe(true);
  });
});

describe('the pages', () => {
  const read = (p) => fs.readFileSync(p, 'utf8');
  it('the popup, the one page that opens the panel, loads it before its own code', () => {
    const html = read('extension/src/popup/popup.html');
    expect(html.indexOf('src="../lib/panels.js"')).toBeGreaterThan(-1);
    expect(html.indexOf('src="../lib/panels.js"')).toBeLessThan(html.indexOf('src="popup.js"'));
  });

  it('nothing else calls sidePanel.open or setOptions (comments name them as "open()")', () => {
    const hits = [];
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
      const p = `${d}/${e.name}`;
      if (e.isDirectory()) return walk(p);
      if (p.endsWith('.js') && p !== 'extension/src/lib/panels.js' && /sidePanel\.(open|setOptions)\(\{/.test(read(p))) hits.push(p);
    });
    walk('extension');
    expect(hits).toEqual([]);
  });

  it('the popup has the button in its footer, outside what an analysis renders', () => {
    for (const page of ['extension/src/popup/popup.html', 'preview/popup.html']) {
      const footer = /<footer class="footer">([\s\S]*?)<\/footer>/.exec(read(page))[1];
      expect(footer, page).toContain('<button type="button" id="openSidePanel" class="credits-link">Open side panel</button>');
    }
    expect(read('extension/src/popup/popup.js')).not.toContain('id="openSidePanel"');
  });

  it("the popup's Open side panel button opens it first thing in the click, with the tab it holds", () => {
    const popup = read('extension/src/popup/popup.js');
    const handler = /openBtn\.addEventListener\('click', \(\) => \{([\s\S]*?)\n  \}\);/.exec(popup)[1];
    expect(handler.trim()).toMatch(/^SBWPanels\.openPanel\(currentTab && currentTab\.id\)/);
    expect(handler).not.toContain('await');
    expect(popup).toMatch(/if \(!chrome\.sidePanel\) openBtn\.hidden = true;/);
    // At the file's top level: once at startup, not on each render.
    expect(popup).toMatch(/\nif \(openBtn\) \{/);
  });

  it("the popup's button logs a panel that did not open, and only that", async () => {
    const popup = read('extension/src/popup/popup.js');
    const block = /\nconst openBtn = [\s\S]*?\nif \(openBtn\) \{[\s\S]*?\n\}/.exec(popup)[0];
    const click = async (answer) => {
      let handler;
      const button = { addEventListener: (_name, fn) => { handler = fn; } };
      const warn = vi.fn();
      const openPanel = vi.fn(() => answer);
      new Function('document', 'chrome', 'currentTab', 'SBWPanels', 'console', block)(
        { getElementById: () => button }, { sidePanel: {} }, { id: 4 }, { openPanel }, { warn });
      handler();
      expect(openPanel).toHaveBeenCalledWith(4); // in the click's own task
      await new Promise((r) => setTimeout(r, 0));
      return warn.mock.calls.length;
    };
    expect(await click(Promise.resolve(true))).toBe(0);
    expect(await click(Promise.resolve(false))).toBe(1);
    expect(await click(Promise.reject(new Error('no')))).toBe(1);
  });
});
