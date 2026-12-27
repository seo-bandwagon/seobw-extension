// The popup's Citations tab: what it tells the side panel after it files.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const POPUP = path.resolve(__dirname, '../../extension/src/popup/citations-tab.js');
const WORKER = path.resolve(__dirname, '../../extension/src/background/service-worker.js');
const source = readFileSync(POPUP, 'utf8');
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };
const NAP = { nap: { name: 'Acme' }, score: { total: 0.9 } };

function load({ create = async () => ({ id: 'c1' }), send = async () => undefined, id = 'b1' } = {}) {
  document.body.innerHTML = '<div id="cfResult"></div><div id="cfStatus"></div>';
  Element.prototype.scrollIntoView = vi.fn();
  const sendMessage = vi.fn(send);
  const ct = { createCitation: vi.fn(create), stats: vi.fn(async () => ({ total_citations: 1 })), citations: vi.fn(async () => []) };
  vi.stubGlobal('chrome', { runtime: { sendMessage }, storage: { local: { get: vi.fn(async () => ({})) } } });
  vi.stubGlobal('SBW', { ct });
  vi.stubGlobal('SBWCitations', {
    buildCitationPayload: () => ({ directory_name: 'Yelp', nap_match_score: 0.9 }),
    latestCitations: () => [], ctErrorMessage: () => 'failed'
  });
  vi.stubGlobal('esc', (t) => String(t));
  const runReport = new Function('biz', `${source}
    cfBiz = biz; cfTab = { id: 7, url: 'https://yelp.com/biz/acme' }; cfDir = { name: 'Yelp' };
    return runReport;`)({ id, name: 'Acme' });
  return { runReport, sendMessage, ct };
}

afterEach(() => { vi.unstubAllGlobals(); delete Element.prototype.scrollIntoView; });

describe('filing a citation', () => {
  it('tells the panel which business changed, once it is saved', async () => {
    let saved;
    const p = load({ id: 12, create: () => new Promise((r) => { saved = r; }) });
    const report = p.runReport(NAP);
    await settle();
    expect(p.sendMessage).not.toHaveBeenCalled();
    saved({ id: 'c1' });
    await report;
    expect(p.sendMessage.mock.calls).toEqual([[{ action: 'citationsChanged', businessId: '12' }]]);
  });

  it.each([
    ['rejects', async () => { throw new Error('Could not establish connection. Receiving end does not exist.'); }],
    ['throws', () => { throw new Error('Extension context invalidated.'); }]
  ])('is still filed when nobody is listening and the send %s', async (_, send) => {
    const p = load({ send });
    await p.runReport(NAP);
    await settle(); // an unhandled rejection would fail the run
    expect(document.getElementById('cfResult').textContent).toContain('CITATION FILED');
  });

  it('says nothing when the filing failed', async () => {
    const p = load({ create: async () => { throw Object.assign(new Error('x'), { code: 'network' }); } });
    await p.runReport(NAP);
    expect(p.sendMessage).not.toHaveBeenCalled();
  });

  it('is the only citation write in the popup; the worker has no answer to the message', () => {
    expect(source.match(/SBW\.ct\.(create|update|delete)\w*/g)).toEqual(['SBW.ct.createCitation']);
    expect(readFileSync(WORKER, 'utf8')).not.toContain('citationsChanged');
  });
});
