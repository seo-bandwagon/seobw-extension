/* SEO Bandwagon — Save opportunity, in the side panel's foot.
 *
 * One button under every tab. A click opens a form for the page in the tab
 * and the working site, both as they are at that click; Save stores the entry
 * (SBWOpportunities) in this browser. Nothing is stored before Save, and
 * nothing is ever read from the page: the address and title are the tab's.
 *
 * The form sits outside the tab's body and is built once per opening. When
 * the tab moves on, only the line that says so changes.
 *
 * changeSaved() is the one writer of `sbwOpportunities`.
 */

import { spCtx, notice } from './frame.js';

const V = globalThis.SBWPanelView;
const O = globalThis.SBWOpportunities;
const $ = (id) => document.getElementById(id);

export const UNREAD = 'Saved opportunities could not be read. Nothing was changed.';
const FAILED = {
  unread: UNREAD,
  not_saved: "Could not save. This browser's storage is full.",
  full: 'You have 1,000 saved opportunities. Delete some to save more.',
  no_kind: V.NO_KIND,
  note_too_long: `A note can have up to ${O.NOTE_MAX} characters.`,
  bad_url: 'This page has no web address to save.',
};

/* ---------------------------------- storage -------------------------------- */

let writing = Promise.resolve();

/**
 * `update` gets the stored list and answers { list } or { error }, as
 * SBWOpportunities.upsert does. One change at a time, each on what is stored
 * by then. A list that could not be read is never written over. Answers
 * update's own answer, or { error: 'unread' | 'not_saved' }.
 */
export function changeSaved(update) {
  const change = writing.then(async () => {
    const list = await O.load();
    if (!list) return { error: 'unread' };
    const next = update(list);
    if (next.error) return next;
    return (await O.save(next.list)) ? next : { error: 'not_saved' };
  });
  writing = change.catch(() => {});
  return change;
}

/**
 * Deletes an entry. '' when it is gone, else what to tell the person; an
 * entry deleted meanwhile in another window counts as gone.
 */
export async function deleteSaved(id) {
  const { error } = await changeSaved((list) => ({ list: O.remove(list, id) }));
  if (!error) return '';
  return error === 'unread' ? UNREAD : 'Could not delete. Try again.';
}

/**
 * The two clicks a Delete button needs: the first turns it into "Confirm
 * delete" until the focus leaves it, the second answers true. The second
 * half of a double click is not a second decision.
 */
export function confirmed(button, event) {
  if (button.dataset.armed) return event.detail < 2;
  button.dataset.armed = '1';
  button.textContent = 'Confirm delete';
  button.focus();
  button.addEventListener('blur', () => {
    delete button.dataset.armed;
    button.textContent = 'Delete';
  }, { once: true });
  return false;
}

/** A held Enter must not be both clicks: for a keydown listener on a list. */
export function noHeldDelete(event) {
  if (event.repeat && event.target.closest('[data-do="delete"]')) event.preventDefault();
}

/* ----------------------------------- form ---------------------------------- */

// The open form: { id, url, title, site, follows, start }. `id` is the saved
// entry's, or null; `follows`: it was opened for the page in the tab, so it
// says when that page is gone; `start`: its fields as they were drawn;
// `agreed`: the change made meanwhile that the last Save asked about.
let form = null;
let opening = 0;
let busy = false;

const ticked = () => [...$('soForm').querySelectorAll('[name="kind"]:checked')].map((box) => box.value);
const fields = () => JSON.stringify([ticked(), $('soNote').value]);

function fail(text) {
  $('soError').textContent = text;
  $('soError').hidden = !text;
}

/** Shows or hides the line that says the tab is on another page now. */
function paintMoved(ctx) {
  if (!form || !form.follows) return;
  const moved = O.keyOf(ctx.url) !== O.keyOf(form.url);
  $('soMoved').textContent = moved ? V.MOVED : '';
  $('soMoved').hidden = !moved;
}

function close() {
  opening++;
  form = null;
  $('spForm').hidden = true;
  $('spForm').replaceChildren();
  $('spSave').setAttribute('aria-expanded', 'false');
  ($('spSave').disabled ? $('spPanel') : $('spSave')).focus({ preventScroll: true });
}

function show({ url, title, site, kinds, note, id, follows }) {
  form = { id, url, title, site, follows };
  $('spForm').innerHTML = V.saveForm({ url, title, site, kinds, note, moved: false, existing: !!id });
  $('spForm').hidden = false;
  $('spForm').scrollTop = 0;
  $('spSave').setAttribute('aria-expanded', 'true');
  $('spSaveStat').textContent = '';
  form.start = fields();
  notice('');
  paintMoved(spCtx());
  $('soForm').querySelector('[name="kind"]').focus();
}

/** True when an open form has changes, which then stay and are shown. */
function keepsOpen() {
  if (!form || (!busy && fields() === form.start)) return false;
  fail('Save or cancel this one first.');
  $('soNote').focus();
  return true;
}

/** The click on Save opportunity: the page and site of this moment. */
async function openForPage() {
  const { url, title, site, siteSettled, kind } = spCtx();
  if (kind === 'none' || !siteSettled || keepsOpen()) return;
  const mine = ++opening;
  const list = await O.load();
  if (mine !== opening) return;
  if (!list) { notice(UNREAD); return; }
  const old = O.find(list, url, site);
  const first = O.suggest(kind);
  show({
    url, title, site,
    id: old && old.id,
    kinds: old ? old.kinds : first ? [first] : [],
    note: old ? old.note : '',
    follows: true,
  });
}

/** Edit, from the list of saved entries. */
export function openEntry(entry) {
  if (keepsOpen()) return;
  opening++;
  show({ ...entry, site: entry.site || null, follows: false });
}

/**
 * What another window, or the list, did to the entry while the form was
 * open: { about, text } to ask the person first, or null. A second Save
 * agrees to that change and no later one.
 */
function changedMeanwhile(list, { id }, input) {
  const now = O.find(list, input.url, input.site);
  if (now && now.id !== id) {
    const differs = now.note !== input.note ? 'a different note'
      : String([...now.kinds].sort()) !== String([...input.kinds].sort()) ? 'different kinds' : '';
    return differs && {
      about: `${now.id} ${now.updatedAt}`,
      text: `This page was saved meanwhile with ${differs}. Save again to replace it.`,
    };
  }
  if (!id || now) return null;
  return list.some((e) => e.id === id)
    ? { about: 'moved', text: 'This entry was moved to another site. Save again to keep one here too.' }
    : { about: 'deleted', text: 'This entry was deleted. Save again to keep it.' };
}

async function submit() {
  if (!form || busy) return;
  const input = { url: form.url, title: form.title, site: form.site, kinds: ticked(), note: $('soNote').value };
  busy = true;
  $('soSave').disabled = true;
  fail('');
  const of = form;
  const { error, entry, ask } = await changeSaved((list) => {
    const question = changedMeanwhile(list, of, input);
    if (question && question.about !== of.agreed) return { error: 'ask', ask: question };
    return O.upsert(list, input, Date.now());
  });
  busy = false;
  if (error) {
    if (ask) form.agreed = ask.about;
    paintSaveButton();
    fail(ask ? ask.text : FAILED[error]);
    $('soSave').focus();
    return;
  }
  close();
  $('spSaveStat').textContent = `Saved ${entry.host}`;
}

async function removeOpen() {
  if (busy) return;
  busy = true;
  const problem = await deleteSaved(form.id);
  busy = false;
  if (problem) { fail(problem); return; }
  close();
  $('spSaveStat').textContent = 'Deleted';
}

function paintSaveButton() {
  const none = !ticked().length;
  $('soSave').disabled = none;
  $('soWhy').textContent = none ? V.NO_KIND : '';
}

/* ---------------------------------- frame ---------------------------------- */

/** Called on every repaint of the frame: the button's state, and "moved". */
export function follow(ctx) {
  const why = ctx.kind === 'none' ? 'Open an http or https page to save it.'
    : ctx.siteSettled ? '' : 'Your sites are still loading.';
  $('spSave').disabled = !!why;
  $('spSave').title = why;
  paintMoved(ctx);
}

export function bind() {
  $('spSave').addEventListener('click', openForPage);
  const el = $('spForm');
  el.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  el.addEventListener('keydown', (e) => {
    noHeldDelete(e);
    if (e.key === 'Escape' && !e.isComposing && !busy) close();
  });
  el.addEventListener('change', (e) => { if (e.target.name === 'kind' && !busy) paintSaveButton(); });
  el.addEventListener('input', (e) => {
    if (e.target.id === 'soNote') $('soCount').textContent = V.noteCount(e.target.value);
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (!b || busy) return;
    if (b.dataset.do === 'cancel') close();
    else if (b.dataset.do === 'delete' && confirmed(b, e)) removeOpen();
  });
}
