// Saving a Bing AI file: the worker's side (src/lib/bing-files-service.js).

import { describe, it, expect, vi } from 'vitest';

const F = require('../../extension/src/lib/bing-files.js');
const { createBingFilesService } = require('../../extension/src/lib/bing-files-service.js');

const PAGE = 'https://www.bing.com/webmasters/aiperformance?siteUrl=https://example.com/';
const REQ = { text: '"Date","Citations"', fileName: 'example.com_AIPerformanceOverviewStats_12_23_2026.csv', site: 'example.com' };
const tab = { id: 7, url: PAGE };

function make(over) {
  const deps = Object.assign({
    files: F,
    hasKey: vi.fn(async () => true),
    consent: vi.fn(async () => ({ ok: true })),
    access: vi.fn(async () => true),
    post: vi.fn(async () => ({ ok: true, status: 201, data: { status: 'saved', site: 'example.com', citations: 9, from: 'a', to: 'b' } })),
    account: vi.fn(async () => 'key-a'),
    open: vi.fn(async () => ({ ok: true }))
  }, over || {});
  return { deps, svc: createBingFilesService(deps) };
}

describe('save', () => {
  it('sends nothing without a key, and nothing without the yes', async () => {
    const a = make({ hasKey: vi.fn(async () => false) });
    expect(await a.svc.save(REQ)).toEqual({ state: 'no_key' });
    const b = make({ consent: vi.fn(async () => ({ ok: false, reason: 'not_accepted' })) });
    expect(await b.svc.save(REQ)).toEqual({ state: 'needs_consent' });
    expect(b.deps.consent).toHaveBeenCalledWith('bingAiFiles', { hasKey: true });
    expect(a.deps.post).not.toHaveBeenCalled();
    expect(b.deps.post).not.toHaveBeenCalled();
  });

  it('a yes taken back after the panel opened stops the send', async () => {
    let yes = true;
    const { deps, svc } = make({ consent: vi.fn(async () => (yes ? { ok: true } : { ok: false })) });
    expect(await svc.ready()).toEqual({ hasKey: true, accepted: true });
    yes = false;
    expect(await svc.save(REQ)).toEqual({ state: 'needs_consent' });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('access to bing.com taken away stops the send too', async () => {
    const { deps, svc } = make({ access: vi.fn(async () => false) });
    expect(await svc.ready()).toEqual({ hasKey: true, accepted: false });
    expect(await svc.save(REQ)).toEqual({ state: 'needs_consent' });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('posts once, with only what the route takes', async () => {
    const { deps, svc } = make();
    expect(await svc.save({ ...REQ, action: 'bingFileSave', other: 1 })).toMatchObject({ state: 'saved', citations: 9 });
    expect(deps.post).toHaveBeenCalledTimes(1);
    expect(deps.post).toHaveBeenCalledWith(REQ);
  });

  it('a file that can’t go posts nothing and says why', async () => {
    const { deps, svc } = make();
    expect(await svc.save({ ...REQ, fileName: 'example.com_AIPageStatsReport_12_23_2026.csv' })).toEqual({ state: 'error', code: 'period' });
    expect(deps.post).not.toHaveBeenCalled();
  });

  it('a save that landed before the account changed says whose it is, not that it failed', async () => {
    const account = vi.fn().mockResolvedValueOnce('key-a').mockResolvedValue('key-b');
    expect(await make({ account }).svc.save(REQ)).toEqual({ state: 'error', code: 'account_changed' });
  });

  it('a save that failed while the account changed is not shown as either account’s', async () => {
    const account = vi.fn().mockResolvedValueOnce('key-a').mockResolvedValue('key-b');
    const post = vi.fn(async () => ({ ok: false, status: 422, data: { error: 'wrong_site', message: 'Refused for the first account.' } }));
    expect(await make({ account, post }).svc.save(REQ)).toEqual({ state: 'error', code: 'error' });
  });
});

describe('answer: which messages it takes', () => {
  it('a panel still open after moving elsewhere in Webmaster Tools works', async () => {
    const { deps, svc } = make();
    const away = { tab: { id: 7, url: 'https://www.bing.com/webmasters/sitemaps' }, url: 'https://www.bing.com/webmasters/home' };
    expect(await svc.answer({ action: 'bingFileSave', ...REQ }, away)).toMatchObject({ state: 'saved' });
    await svc.answer({ action: 'bingOpen', page: 'settings' }, away);
    expect(deps.open).toHaveBeenCalledTimes(1);
  });

  it('only from Webmaster Tools, in a tab', async () => {
    const { deps, svc } = make();
    const save = { action: 'bingFileSave', ...REQ };
    expect(svc.answer(save, { url: PAGE })).toBeNull();
    expect(svc.answer(save, { tab: { id: 1 }, url: 'https://www.bing.com/search?q=/webmasters/' })).toBeNull();
    expect(svc.answer(save, { tab: { id: 1 }, url: 'https://www.bing.com.example.net/webmasters/home' })).toBeNull();
    expect(svc.answer(save, { tab: { id: 1 }, url: 'https://example.com/' })).toBeNull();
    expect(svc.answer({ action: 'serpPageSave' }, { tab, url: PAGE })).toBeNull();
    expect(deps.post).not.toHaveBeenCalled();
    expect(await svc.answer(save, { tab, url: PAGE })).toMatchObject({ state: 'saved' });
    expect(await svc.answer({ action: 'bingFileReady' }, { tab, url: PAGE })).toEqual({ hasKey: true, accepted: true });
  });

  it('opens our three pages and no other', async () => {
    const { deps, svc } = make();
    const from = { tab, url: PAGE };
    await svc.answer({ action: 'bingOpen', page: 'ai-search', site: 'example.com' }, from);
    await svc.answer({ action: 'bingOpen', page: 'settings' }, from);
    await svc.answer({ action: 'bingOpen', page: 'connect' }, from);
    expect(deps.open.mock.calls).toEqual([['ai-search', 'example.com', tab], ['settings', null, tab], ['connect', null, tab]]);
    expect(await svc.answer({ action: 'bingOpen', page: 'https://example.net' }, from)).toEqual({ ok: false });
    expect(await svc.answer({ action: 'bingOpen', page: 'ai-search', site: 'x&y' }, from)).toEqual({ ok: true });
    expect(deps.open).toHaveBeenLastCalledWith('ai-search', null, tab);
    expect(deps.open).toHaveBeenCalledTimes(4);
  });

  it('an error inside answers, never hangs', async () => {
    const { svc } = make({ hasKey: vi.fn(async () => { throw new Error('storage'); }) });
    expect(await svc.answer({ action: 'bingFileSave', ...REQ }, { tab, url: PAGE })).toEqual({ state: 'error', code: 'error' });
    expect(await svc.answer({ action: 'bingFileReady' }, { tab, url: PAGE })).toEqual({ hasKey: false, accepted: false });
  });
});
