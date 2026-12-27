/* SEO Bandwagon — the side panel's LOCAL tab.
 *
 * Citations for the business location that belongs to the working site. The
 * sections themselves are sidepanel.js (SBWLocalLegacy); this file tells them
 * which location they act on, stores the person's choice of one, and paints
 * the card for a directory page above them.
 *
 * The card reads nothing from the page and asks the account for nothing: it
 * has the tab's address and the citations the CITATIONS section has loaded.
 *
 * render() has no await, so nothing here can paint late. The card, repainted
 * when citations arrive, is made from the frame's ctx of that moment.
 */

import { spCtx, changeWorkingOn, retryAccount } from './frame.js';

const V = globalThis.SBWPanelView;
const W = globalThis.SBWWorkingOn;
const legacy = () => globalThis.SBWLocalLegacy;

// The popup's Citations tab opens on this business. Before 1.24.0 it was the
// panel's too; frame.js reads it for people who chose one then.
export const POPUP_KEY = 'cfSelectedBusiness';

export const watches = ['businesses'];

/** Runs from the person's click on a location for `site` (or for no site), and only then. */
function choose(site, business) {
  const id = String(business.id);
  return changeWorkingOn((state) => W.setLocation(state, site, id), { [POPUP_KEY]: id });
}

function paintCard(ctx = spCtx()) {
  const slot = document.getElementById('spDirectory');
  const directory = ctx.kind === 'directory' ? globalThis.matchDirectory(ctx.url) : null;
  const state = V.localState(ctx);
  if (!directory) {
    slot.replaceChildren();
    return;
  }
  const business = state === 'ready' ? ctx.business : null;
  const { list, load } = business ? legacy().citations(business.id) : {};
  const citation = business ? V.citationOn(list, directory, globalThis.matchDirectory) : null;
  slot.innerHTML = V.directoryCard({ name: directory.name, state, citation, business, load });
}

export function render(body, ctx) {
  const { site, businesses, withoutSite, business, listed } = ctx;
  legacy().mount(body);
  legacy().use({ state: V.localState(ctx), site, businesses, withoutSite, business, error: listed.error }, {
    choose: (b) => choose(site, b),
    retry: retryAccount,
    citationsChanged: () => paintCard(),
  });
  paintCard(ctx);
}

/** The view is put away still running: a campaign can take minutes. */
export function leave() {
  legacy().unmount();
}
