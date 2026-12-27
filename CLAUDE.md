# seo-bw-extension

SEO Bandwagon's Chrome extension (Manifest V3, vanilla JS, no bundler, no runtime
dependencies). `README.md` is the full reference; this file is the short version
for working in the repo.

## Layout

- `extension/` — the only thing that ships: `manifest.json`, `lib/`, `src/`.
  Load it unpacked from here, not from the repo root. `npm run zip` packages
  exactly those three, so anything placed elsewhere never reaches the store.
- `preview/` — design harness: the extension's real pages with `stub.js`
  standing in for `chrome.*`. Keep its markup in step when a page changes.
- The two Chrome theme items (Neon Night / Neon Day) are not in this repo: they
  live in seo-bandwagon/seobw-themes. This repo only links to them by store ID
  (`THEME_IDS` in `src/lib/theme-mode.js`).
- `tests/unit`, `tests/integration` — vitest + jsdom. `tests/e2e` — Playwright:
  the canary against production (weekly + every push to `main`, files an issue
  on failure), `serp-collect.spec.mjs`, Collect pages offline against the
  saved Google pages in `tests/fixtures`, `account.spec.mjs`, the account
  surfaces in a fresh profile with seobandwagon.com's answers stubbed, and
  `serp-figures.spec.mjs`, the figures under Google results against the
  saved route answers in `tests/fixtures/serp-metrics`,
  `serp-keywords.spec.mjs`, keyword data on Google against the saved
  answers in `tests/fixtures/keyword-metrics`, and
  `panels.spec.mjs`, the popup's Open side panel opening the real one, and
  `side-panel.spec.mjs`, the panel's header, tabs and Save opportunity with
  the account stubbed, and
  `serp-analyze.spec.mjs`, Analyze on Google read offscreen from pages on a
  local server, and `google-guard.spec.mjs`, the rules that keep the worker
  and "View as" off Google, read back from Chrome's own matcher, and
  `report-problem.spec.mjs`, Report a problem in Settings with errors
  recorded in a real extension page and the worker (all every PR). No test
  queries Google or reaches GitHub.
- `scripts/` — version bump and zip checks. `docs/archive/` — history only:
  just the two files `ROADMAP.md` links to. Don't add planning or spec docs
  to the repo; they go where findings go (below).
- `store-assets/` — **on disk only, never in git** (it's in `.gitignore`).
  Store screenshots and promo tiles go in `store-assets/<version>/` (with the
  capture scripts and a README in that folder), the demo video's storyboard,
  capture scripts and rendered cuts in `store-assets/video/`. Put every new
  store image or video there, at the project root where the owner looks for
  them; never commit them, and never leave them in a test or temp folder.

## Commands

```bash
npm test                 # vitest, all unit + integration
npm run test:e2e         # Playwright, both e2e specs, needs a display
npm run zip              # the Chrome store zip, comments left out (scripts/build-zip.mjs)
npm run zip -- --target edge   # the Microsoft Edge Add-ons zip (scripts/targets/edge.mjs)
npm run zip -- --target firefox   # the Firefox zip, comments kept (scripts/targets/firefox.mjs, 1.13.10)
npm run lint:firefox     # web-ext lint on the Firefox zip, as CI runs it
npm run check:zip        # builds every target's zip and checks every referenced file is in each
npm run bump -- patch    # or minor / x.y.z
```

Edge is on hold (owner, 2026-11-30): its package still builds and is tested,
and nothing is submitted to Microsoft Edge Add-ons. Don't start Edge store work.

## Versions

Any non-Markdown change under `extension/` bumps the version; CI
(`scripts/check-version-bump.mjs`) fails the PR otherwise. Fixes are `patch`;
a ROADMAP feature-list item is `minor` (1.15.0 shipped the latest; the next
one makes 1.16.0). After `npm run bump`, also edit `version_name`'s summary in the
manifest, add the `CHROMEWEBSTORE.md` Version History row and a ROADMAP
changelog section. Full rules: ROADMAP.md → "Versioning policy", README.md →
"Releasing".

## Conventions

- Conventional-commit titles with a scope, phrased as the outcome:
  `fix(gsc): the row icons stay on the Queries tab`. PRs are squash-merged.
- Branches: `feat/`, `fix/`, `chore/`, `docs/`, `release/`.
- A user-facing feature adds its check to `MANUAL_SMOKE_TEST.md` §8 in the same PR.
- `src/lib/*.js` modules use the dual-export pattern (a `globalThis` namespace
  for pages and the service worker, `module.exports` for vitest) — see the top of
  `src/lib/sync-state.js`.

## Hotspots

- `extension/src/background/service-worker.js` (~2000 lines) holds every
  background message handler across several `onMessage` listeners. Add a new
  action next to its feature's existing listener, not in a new listener.
- The extension itself never requests a Google search address (1.15.1). The
  worker's only `fetch` is `ownFetch`, which refuses one; a new fetcher goes
  through it, never around it. `tests/unit/google-guard.test.js` fails on
  another raw `fetch` in a shipped file. A person's own search, and one they
  open from the extension, are a tab's and are not this rule's.
- Analyze on Google (1.12.0) reads a page's HTML in `src/offscreen/offscreen.html`,
  which loads the analyzer libs itself, and the worker imports them too for
  Firefox's background page; a new analyzer lib goes in both.
- The list of analyzer files injected into a page is written out in four places:
  `service-worker.js`, `popup/popup.js`, `popup/link-check.js`, and
  `ANALYZER_FILES` in `lib/sbw-data.js`. Change all four together.
- Firefox (1.13.10) runs the worker as a background page with no
  `importScripts`: its manifest's `background.scripts` is read from the
  worker's `importScripts` calls, so keep every library the worker needs in
  those calls. The side panel opens only through `openPanel()`
  (`src/lib/panels.js`), straight from the click, never after an `await`.
- `extension/src/styles/popup.css` is one sheet shared by every page (popup,
  options, the side panel, history).
- Report a problem (1.15.3): every extension page loads
  `src/lib/problem-report.js` right after `browser.js`, and the worker imports
  it second; a new page does the same. No content script loads it, so a
  site's own errors are never recorded. What it keeps is scrubbed and stays
  in `storage.local`; only the click in Settings sends anything, to GitHub's
  bug form, whose field ids (`.github/ISSUE_TEMPLATE/bug.yml`) are the
  address's parameters: change the two together.
- Two packages from one source (1.13.6): a user-facing string never names
  Chrome, Incognito or the Chrome Web Store directly; it reads
  `SBWBrowser` (`src/lib/browser.js`), or in HTML sits in a
  `<span data-browser="…">` the build fills. A page that reads it loads
  `browser.js` first; content scripts on Google and Search Console don't load
  it, so their words come with the worker's answer.
  `tests/unit/build-targets.test.js` fails on another browser's name anywhere
  in the Edge package, comments esbuild keeps included.

## Issues

GitHub issues close only when a merged PR says `Closes #N`; owner, 2026-11-06:
"Release PRs close them". A ROADMAP item that has an issue carries its number,
and the PR that checks the item off says `Closes #N` for it, one line per
issue. `.github/workflows/pr-closes.yml` (`scripts/check-pr-closes.mjs`) fails
a PR that checks off an open issue's item without closing it, and reruns when
the description is edited. A release brief lists the issues its version closes.

User error reports arrive here as issues (owner, 2026-12-01: "I also want user
error reports to go to issues here"): Settings → Report a problem opens the
bug form filled in, and the person submits it, so a report carries the label
`type:bug`. The repository is public: never ask a reporter for a key, a
client's name or an address in an issue. The same day the owner had the five
open issues evaluated and closed by hand ("I want these evaluated and
closed"); features that are not built stay on `ROADMAP.md`, which tracks
them, with their closed issues' numbers for the acceptance criteria.

## Findings

SEO Bandwagon findings, decisions and measurements go to the Obsidian vault
(see the global CLAUDE.md) when working on the Mac, where the vault is. On the
Linux dev laptop the vault isn't reachable, so they go to GitHub instead:
issues for bugs and decisions, PR descriptions for measurements, and
`ROADMAP.md` for what changed. Never into new files under `docs/`.
