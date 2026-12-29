# SEO Bandwagon Extension — Roadmap

**Current version: 1.27.0** (the Chrome Web Store served 1.15.0 on 2026-12-05) · Manifest V3 · vanilla JS, zero dependencies, no build step

Instant on-page SEO analysis, local-SEO citation management (NAP checks, proof
screenshots, campaign triggers), and link-building review, synced to your SEO
Bandwagon account.

---

## Versioning policy

Semantic-ish, three digits, driven by what the user would notice:

| Change | Bump | Example |
|---|---|---|
| Bug fix, copy tweak, style polish, doc change bundled with a fix | **Patch** | 1.5.0 → 1.5.1 |
| New user-facing feature | **Minor** | 1.5.x → 1.6.0 |
| The self-improving website workflow (below); nothing else for now | **Major** | 1.x → 2.0 |

- **Every PR that changes what ships bumps the version.** "What ships" is
  anything under `extension/` except Markdown. A fix or small edit bumps the
  patch digit (1.6.0 → 1.6.1); only a feature from the feature list below bumps
  the minor. Stay on 1.10.x until the next feature from that list lands (1.11.0).
- **Bump with `npm run bump -- patch`** (or `minor`, or an explicit `x.y.z`). It
  writes `extension/manifest.json` (`version` and the number leading
  `version_name`), `package.json`, `package-lock.json`, the "Current version"
  line above and the "Version" line at the top of README.md. Then edit `version_name`'s summary, add the
  `CHROMEWEBSTORE.md` Version History row, and add a changelog section here.
- **CI enforces it.** `scripts/check-version-bump.mjs` fails a pull request that
  changes `extension/` without raising the version, and
  `tests/unit/version.test.js` fails when the five files disagree or the store
  file has no row for the current version. Until 2026-09-24 only the manifest
  was bumped; seven PRs after 1.6.0 changed shipped code without a bump, and
  `package.json` / `package-lock.json` had drifted to 1.5.0 / 1.4.0.
- The popup footer and side panel header read the version via
  `chrome.runtime.getManifest()`.
- Docs-only changes (like this file) don't bump anything.
- Tag each version submitted to the store: `git tag v1.7.0 <merge commit>`.
- **Major: 2.0 is reserved for the self-improving website workflow** (owner,
  2026-12-26). No other release takes the number. What was planned as 2.0.0
  until then keeps its list under "Later", below, with no number.

---

## The road ahead ("The road to 2.0.0" until 2026-12-26)

**Owner's ruling, 2026-12-26: version 2.0 is reserved for the self-improving
website workflow.** The complete-extension release this section was written
for, planned as 2.0.0, is now "Later" and has no number. A quote below from
before that day that says 2.0.0 means "Later".

"Later" is not a list of new features. It is the release where everything the
extension already has works, is best in class, and is tied into the user's
SEO Bandwagon account. The audit behind this list (every feature checked
against the code at `292686a`, the website at `39817892` and the live
database, 2026-10-23), the competitor benchmark and every decision are in the
SEO Bandwagon vault, `03_Wiki/Extension_Roadmap_To_2_0_Design.md`.

**Reviewed 2026-11-30:** Edge is on hold (owner), the rank reading was checked
against Google's and the store's rules, the work left to "Later" was sized line
by line, and the AI search features were placed ahead of it. See "Review of
2026-11-30" below, before 1.10.2.

The releases below are in shipping order, and a version number never goes
back: if one release's website work is late, it and the ones after it wait.
Within each stage the Google results page comes first, then the account, then
the popup. Since 2026-11-01 the Google results page comes first and is
finished in four releases, 1.10.2 to 1.13.0, before every other surface
(owner: "Make sure that the SERP feature gets addressed ... Keywords
Everywhere and SEOQuake both have much better SERP features and that is
unacceptable"); 1.10.3 and 1.10.4 sit between them because the figures need
them. Store submissions group them: **A** 1.10.2 alone; **B and C as one
upload of 1.13.2** (1.10.3–1.13.2, 1.13.1 and 1.13.2 joining on 2026-11-02; owner, 2026-11-02: "I think we might skip
publishing that because these versions are too close together. We could
probably finish up a few more versions quickly"; until then B was
1.10.3–1.11.0 and C 1.12.0–1.13.0); **D** one upload of 1.13.8 (1.13.6–1.13.8,
published 2026-11-17; planned as 1.13.3–1.15.0 with the Firefox gate, which
was not run, since the Firefox package has no sidebar until "Later"); **E** one
upload of 1.13.10, carrying 1.13.9 (published 2026-11-18); then **F**
1.14.0–1.15.0 (published 2026-11-30), **G** 1.16.0–1.18.0 and **H** 1.19.0 to "Later" (owner, 2026-11-17),
so the welcome page, which opens on feature updates from 1.15.0 on, opens
three times (the 2026-10-23 plan said at most twice, at D and E, which went out
as patches only). Renumbered 2026-10-31: 1.9.5, 1.10.0 and 1.10.1 shipped the Neon
and rank-drops new tab first, so the patches start at 1.10.2 and the minors at
1.11.0. Every release builds the Chrome and Edge packages from 1.13.6 on, and
the Firefox one, linted, from 1.13.10 on. **Edge is listed before "Later"**
(owner, 2026-11-06): its first upload is 1.13.6's Edge package, because Edge
Add-ons certification takes up to seven business days ("None of the upcoming
features are that critical and we can have 2.0.0 launched on all"). **On hold
since 2026-11-30** (owner: "Edge is on hold, we can't figure out how to submit
and it's not large enough of an audience to worry about"): nothing was
uploaded, and Edge is no part of "Later". Every release also updates `CHROMEWEBSTORE.md`,
`docs/CWS-LISTING.md` where a store text changes, `MANUAL_SMOKE_TEST.md` §8,
and the website's `extension-roadmap.ts`.

**Since 2026-11-17 the first run and onboarding come first, then GEO.** The
owner, on a professional review of the extension against Ahrefs' Detailed SEO
(2026-11-17): "Our biggest issue is onboarding right now. We will have to
figure out how to build in these GEO features also." The review puts the
extension ahead on diagnostic depth and behind on simplicity, adoption and
trust (the listing showed 15 users and one rating, read 2026-11-17, against
Detailed's 600,000 users and 4.8 from 234 ratings), and advises more effort on
onboarding, UX, privacy transparency and distribution than on more features.
Each of its eight "build next" items has a place: AI explanations and fixes,
and WordPress and Elementor fixes, in 1.18.0; GEO and AI-crawler checks, and
competitor page comparisons, in 1.16.0; Search Console in 1.17.0; client-ready
PDF reports and page history in 1.20.0; AI citation and entity analysis after
"Later". The order and six calls with it were approved the same day (owner: "Yes,
all six"). The old 1.14.0 split in two: the welcome page on updates is 1.15.0,
and the title check, which needs the website's title writer, joins 1.18.0;
1.15.0 to 1.18.0 became 1.17.0 and 1.19.0 to 1.21.0. Which recommendation was
already built or planned, and the live listing's privacy answers, are in the
vault design page above.

**Rules for every release:** no paywall after install (core features need no
account; a free account unlocks the figures); never remove or split up what
people rely on; network checks only when asked; a new data flow is disclosed
inside the extension and accepted with a specific action; no release should
add an install warning (measure with `getPermissionWarningsByManifest` before
any host or content-script change); the grade is an on-page checklist, never a
ranking factor; the GEO checks are facts (allowed or blocked, present or
missing), never a score and never a promise that a page gets cited, until the
AI Overview study measures which of them go with inclusion (owner,
2026-11-17).

**Store listing, now (the owner, in the dashboard; no version):** the live
listing, read 2026-11-17, declares Location, Web history, User activity and
Website content, where `CHROMEWEBSTORE.md` and `docs/CWS-LISTING.md` §5 answer
Authentication info, Web history and Website content; and its description
still says the overlay looks up "the domains shown, never your query", which
stopped being true at 1.13.0. The dashboard's data categories are set to the
record and the description is pasted from `docs/CWS-LISTING.md` §2 (owner,
2026-11-17), once the dashboard allows it: an item in review can't be edited
(seen 2026-10-27).
*2026-12-05: the description is fixed. The live listing carries §2's text,
RANK READING included, and says keyword data sends "the words of your query".
The categories are not: they still read Location, Web history, User activity
and Website content, where §5 answers Authentication information, Location,
Web history and Website content. Tick Authentication information and untick
User activity.*

**Website, now (no extension version):** Link Building spend scoped to the
caller (`/api/link-building/results` sums every account's jobs); Connect keeps
`callbackUrl` through sign-in; the uninstall page's description matches what
it stores; citation campaigns report failure, stop saving scan failures as
"No listing found", and stop duplicating rows on a rerun; a Candidate tab in
the Link Building review queue.

**Tooling (no version):** `cws-publish.mjs` says why before uploading while a
version is `STAGED` or in review (the store refuses it with HTTP 400); saved real
Google pages for every layout (featured snippet, local pack, shopping, top
stories, forums, `udm=web`, signed-out AI Overview, a non-English Google,
mobile) and real Search Console pages; an e2e Copy check without a clipboard
grant. The coverage report (#74) is in 1.13.8 (owner, 2026-11-06; 1.13.7 until the audit's fixes took that number).

### Review of 2026-11-30: Edge on hold, the rank reading against Google's rules, the work left to "Later", and where the AI search features go

Owner, 2026-11-30, asking for a review of the codebase and of this roadmap:
"AI Visibility, AEO/GEO has a place in this extension after we get it to 2.0.0
in the roadmap. We may need to move that up, or sprint to 2.0.0. I don't think
we are far off"; "Edge is on hold, we can't figure out how to submit and it's
not large enough of an audience to worry about"; "We need to make sure that
our rank tracking feature works and that it complies fully with Google's terms
of service for saving search results and 'scraping'". What was read, run and
measured is in the SEO Bandwagon vault, `03_Wiki/Extension_Review_2026-11-30.md`.
Everything marked *proposed* below is the review's and waits for the owner.

**Ruled: Edge is on hold** (owner, above). Nothing is submitted to Microsoft
Edge Add-ons, `scripts/edge-publish.mjs` is not written, and Edge is no part of
"Later". This replaces the 2026-11-06 plan to list Edge before it and Edge's half
of its launch line (2026-10-31). The Edge package still builds and is
still checked (`check:zip`, `tests/unit/build-targets.test.js`): that costs
nothing, and it is what keeps one browser's name out of the strings every
package shares (the review's call; say so if the build should go too).

**The code.** 32,176 lines of shipped JavaScript and no runtime dependency,
2,532 unit and integration tests in 95 files and 13 end-to-end specs, 61.6% of
statements covered. Its weight is on Google's markup:
`src/overlay/serp-overlay.js` (2,404 lines), the worker (2,043) and
`src/lib/serp.js` (1,757) are the three largest files, and the saved real
pages for the layouts not yet covered (the Tooling item above; local pack and
mobile are the two with no saved page) are what a correct position on those
layouts rests on.

**How much work is left to "Later"** (owner, 2026-11-30: "What I am asking for
is how much work we have to get to 2.0.0"). Every open line below was read
against the extension at `cec6f1c` and the website at `b5c5e8b1`. Small is
about 150 shipped lines or fewer, medium 150 to 600, large more than 600 (the
rank reading, 1,126 lines, is one large). The row-by-row reading is in the
vault page.

| Release | Extension: small / medium / large | On the website, not built | What waits on it |
|---|---|---|---|
| Onboarding after feature releases | 2 / 0 / 0 | Nothing: the welcome page already reads `ref=update` and asks for `status` | Nothing |
| GEO | 4 / 3 / 0 | Nothing | Nothing |
| Your site in the extension | 3 / 3 / 1 | Medium: a key scope and routes for Search Console and Analytics (the Google libraries exist; the analyses are reachable only through the MCP server) | All of it but the Search Console row actions |
| AI-written fixes | 1 / 2 / 1 | Large: no model is called anywhere on the site yet, and there is no explanation route, title writer or table for recorded titles | The explanation and the title check |
| The popup, complete | 11 / 4 / 1 | Medium: a field Core Web Vitals route, which this page never listed | That one item. The analyzer already computes the social tags, keyword density, n-grams and page weight; nothing shows them |
| History and reports | 1 / 3 / 0 | Medium: paging, delete, an exact-address summary and a page for each capture | Only the links to the site |
| Citations, complete | 7 / 3 / 0 | Large: a campaign runs inside its request, with no queue, cleanup, plan gate, delete, "unverified" status, served directory list or proof upload. Medium: a failed scan is saved as "No listing found" and a rerun duplicates rows | Undo, the directory list, proof |
| "Later" | 4 / 2 / 0 | Large: Link Building's scoring and journalist discovery start only from command-line scripts, for the admin account. Medium: one key per device | The Link Building queue, Connect's revoke |
| **All eight** | **33 / 17 / 3** | **3 large, 5 medium** | 12 of the 53 extension items |

- *The extension:* 53 items, about 12,000 shipped lines by the middle of each size, where the five weeks from 1.10.0 to 1.15.0 added 17,308 in 20 releases. Two thirds of that stretch again. 41 of the 53 wait on nothing
- *The website:* three subsystems and five medium pieces, none started. This is what sets the date, and the same repo is carrying the rank tracker's D1 and packs plan. Its pace was not measured here
- *The owner:* three store submissions (the last two reviews took a day each), the listing with screenshots and video, the full check by hand, local pack and mobile pages saved from a real browser, the model key and its spend limit, and the AMO listing
- *Corrected while counting:* the website lines of 1.13.0 and 1.13.3 are built and are checked off below; of "Website, now" above, Link Building's spend is already scoped to the caller and Connect already keeps `callbackUrl`

A proposal made earlier the same day, to reach "Later" sooner by moving five
releases after it, is withdrawn (owner: "That's just moving the version
number. That's not important at all").

**Determination: the AI search features do not wait for "Later"** (owner,
2026-11-30: "make a determination about where our AIO features belong on the
roadmap"). It is the review's, and it stands on the owner's merge of this
change. It replaces the 2026-11-17 place, after "Later", for step 2 only.

| Step | What | Extension | Website | Where |
|---|---|---|---|---|
| 1 | The GEO page checks, with one line added on Google: whether a listed site is among the AI Overview's sources | 4 small and 3 medium, and 1 small | Nothing | The next feature release, where GEO already was |
| 2 | The AI Overview reading: that fact saved to the account on a click, after its own yes | Medium: the rank reading's parts | Medium: a route and a table beside `extension_readings` | The release after GEO, ahead of "your site" |
| 3 | AI visibility across ChatGPT, Perplexity and Gemini | Small: showing the account's figures | Large, and nothing exists: no table, route, schedule, page or chosen data source | After "Later", when the website has it. It is a website product the extension shows, not one it collects for |
| 4 | Any AI score, and any claim about what gets a page cited | | | After the study's analysis (from 2027-03-15), as ruled 2026-11-17 |

- *Why ahead:* "Later" is two thirds of the last five weeks again in the extension and three website subsystems besides, and what it waits on is citations, Link Building and the AI-written fixes. Steps 1 and 2 need nothing, then one medium route. Holding them behind that would put last the feature the professional review named a core differentiator and the owner asked to have built in (2026-11-17)
- *Why these two:* the extension already reads the AI Overview and its sources in a person's own browser (1.13.2, 1.13.3), as that person was shown it; a checker that fetches the page can get it unloaded (6 of 31 page ones in one DataForSEO run, vault `Pipeline_Execution_Trace`, 2026-09-30)
- *Step 2's gate:* the study pilot's check of the export's sources against the screen (the open owner line of 1.13.3) passes first, since a wrong "not cited" saved to an account is worse than none
- *Step 2's limits:* never the AI Overview's text (Google's terms, effective 2026-07-30, bar using AI-generated content from its services to develop machine-learning models), never another source's address, and only a page a person opened
- *Step 3, noted:* seobandwagon.com/ai-seo already offers "AI Citation Tracking" across ChatGPT, Perplexity and Google AI Overviews, and nothing behind it exists (website `b5c5e8b1`)

**The rank reading, checked 2026-11-30.** *It works against everything but a
real account.* The reading and Collect end-to-end specs pass in Chromium (2 of
2). The website's route answers (401 without a key, where a made-up path gets
404), and its schema takes the same eleven fields and the same limits the
extension sends, read side by side at website `b5c5e8b1`. `npm test` passes
2,531 of 2,532: the failure is a research script's test
(`tests/unit/organic-grade-render.test.js` expects 11 checks where the
analyzer now has 18), which CI skips because it needs a local Chromium. What
has not happened is a real save: production's `extension_readings` table held
0 rows.

*Against the rules,* read live on 2026-11-30: Google's Terms of Service
(effective 2026-07-30), the "Machine-generated traffic" section of Search's
spam policies, `google.com/robots.txt`, and the Chrome Web Store's program
policies, Limited Use and User Data FAQ.

| Rule | The rank reading |
|---|---|
| Google: no automated queries, no scraping results to check rankings, no automated access against robots.txt (`/search` is disallowed) | Every page is one a person opened. Page 2 on is Google's own Next link and a click on Add, ten pages at most. No shipped file requests a Google address: the fetches go to seobandwagon.com and, for Analyze, to a result's own page, which refuses Google's pages (`isGooglePage`) |
| Google: no bypassing its protective measures | Nothing answers or avoids a CAPTCHA. The one thing that changes a request, Rendering's "View as" (a User-Agent for one tab), is offered on the page being analyzed and never on a results page; its rule names the tab and no site, which the patch below closes |
| Google: its content is not copied or sold | A reading is a fact about one site (found or not, a position, that site's own address), never another result's address, title or snippet (`body()` in `src/lib/serp-reading.js` drops everything else) |
| Store: browsing activity only for a user-facing feature, disclosed in the interface, agreed to with a specific action, and no more than the feature needs | Its own flow, off until a yes, withdrawable, eleven fields, saved only for a search the account already tracks; a click a script makes is ignored (`isTrusted`) |
| Store: the listing, the privacy policy and what the extension does agree | **Not today:** the first two lines below |

Open, before submission F:
- [ ] Owner, in the dashboard: the live listing (1.13.10, read 2026-11-30) still says the results overlay looks up the domains shown and never the query, and that signed out nothing is sent. It names neither keyword data (1.13.0) nor the AI Overview study (1.13.3), and the published version sends the search for both, after their yes. Its categories read Location, Web history, User activity and Website content. This is "Store listing, now" above, open since 2026-11-17, and the largest gap this review found: paste `docs/CWS-LISTING.md` §2 and set the categories, with or before submission F's texts. Later that day 1.15.0 was published and the description had not changed; §2 describes the rank reading from then (RANK READING, and what a reading sends under PRIVACY), so it is the text to paste, and no upload is needed for it. On 2026-12-01 the owner submitted that description for review ("Submitted the description for review"); at 14:38 UTC the live listing still carried the earlier one. This stays open until the live listing shows RANK READING and the categories are set. *2026-12-05: the live listing shows RANK READING and §2's text; the categories still read Location, Web history, User activity and Website content, so this stays open for the categories alone (tick Authentication information, untick User activity)*
- [x] Website: seobandwagon.com/privacy shows the rank reading's paragraph (website change `b5c5e8b1`; at 16:06 UTC on 2026-11-30 the live page named 1.11.0 and 1.13.0 only; read again later that day, it names 1.15.0 and what Save sends)
- [ ] Owner: one real reading saved from the unpacked 1.15.0, and the keyword's row showing "From your Chrome" (`MANUAL_SMOKE_TEST.md` §8). Every test so far ran against a stand-in for the route
- [x] A patch, 1.15.1 (owner, 2026-11-30: "Yes, build it"): the worker refuses to request a Google search address for any feature. No screen offered a check on a results page, but Link Check's, Hreflang's and Rendering's fetchers took any address, so a page that linked to a Google search got that link requested. Such a link reads "Can't check", as a store link does (`isUncheckable`), "View as"'s User-Agent rule leaves Google's hosts alone (a tab set to another User-Agent and then taken to Google sent it there), and a test fails if a shipped file can request `google.<tld>/search`. Built as the section "1.15.1" below, which also covers a link that redirects to a search

**The AI Overview study is the part nearest Google's line, not the rank
reading.** The site assigns the searches, the extension opens each one in a
private window on a click, and the whole results page's export, the AI
Overview's text included, goes to seobandwagon.com. Each search is a person's
click, paced, and a CAPTCHA ends that tester's day, so none of it is
automated. But it is the one place the extension starts a Google search the
person did not choose, and the one place Google's own AI-written text is kept.
*Proposed rules:* invited testers only, never offered to every user as tasks;
the study's text is never used to train or tune a model; the study's code
leaves the package when collection ends (2027-03-14). The vault's demo page
asked on 2026-11-29 for the study to be read against "nothing fetches Google
pages on its own"; this is that reading. A lawyer's is worth having before
outside testers start on 2026-12-07: no code review can call the terms "fully"
met.

**Not the extension's, but the same question.** The website's paid rank
tracker buys its positions from DataForSEO, which queries Google by machine.
Google's spam policies name exactly that, and the vault records it as the
owner's product decision (`03_Wiki/Google_Search_Central_Rules.md`). A rank
reading and Search Console are the two sources that are a person's own page
and Google's own data, and the free tier already rests on them (owner,
2026-11-29).

**Proposed: requests from other sessions.** The rank reading took 1.15.0 from
a planned release, and six headings below still carry numbers that are taken
or will be. A feature another session asks for gets an issue and a line under
"Feature candidates, still open", and joins the order only on the owner's
word. A planned release is known by its name and takes the next free minor
number when its change merges.

### 1.10.2: the Google results page shows the right numbers, and Analyze stays on Google (patch)
- [x] The pooled "Score N · M captures" dropped (an average grade for the whole host across every account, "No score yet · 0 captures" for nearly every site); the bar below the whole result, with the organic position on it and the position counting everything in its tooltip, matching the exports
- [x] People Also Ask containers rejected (no fake results); a result the parser can't place keeps its slot as "unknown site", so later positions don't shift; "Absolute" counts earlier pages' organic results instead of adding `start`
- [ ] Saved real pages for local pack, videos, top stories, signed-out AI Overview and mobile, each checked against Google's order (not collected in 1.10.2: the built-in browser's page tools weren't available to the session that built it, and Google answered the automated Chromium with a CAPTCHA; moved to the tooling item above)
- [x] Analyze stays on Google (owner, 2026-11-01): the page opens in a background tab, that tab is analyzed by its ID (never the active tab), its on-page checklist line appears under the result with "Open report"; all-sites access asked once from an extension page; the bar and both caches refresh after; a second click reuses the tab
- [x] Collect matches repeats on the result link; exports gain "URL known" and the place name
- [x] A visible notice when no results are read. 403 and 429: the bar no longer asks SEO Bandwagon anything, so nothing on the results page can get either; their messages come with 1.11.0's figures
- [x] 6 metros renamed to Google's names; Compare opens both tabs from the worker
- [x] "Web results only" checked against Google's current filter (`udm=14`); `www.google.co.in` replaces `www.google.in`, which redirects (India gets nothing today)
- [x] Search Console: tab switches through `webNavigation.onHistoryStateUpdated`; searches with country and personalisation off
- [x] Nothing new sent; the bar stops calling `quick-batch`

### 1.10.3: the account features work for a normal user (patch)
- [x] `hasApiKey` exported; "connected" means a verified key; caches cleared on Connect; 429/503/offline is not "signed out"
- [x] Captures refused for auth retried after reconnect; 4xx not retried
- [x] Domain-history strip shows only this URL's captures, labelled (now "Page history"; the pooled "Domain avg" dropped, no website change)
- [x] Citations: website extraction and compare fixed; JSON-LD subtypes; overclaiming copy removed; "Last 3 checks" relabelled. Unchecked filings: none are made (REPORT checks first), since the site has no "unverified" status yet; filing an unreadable listing as "unverified" waits for the website to accept that status
- [x] Side panel: numeric average (no "NaN%"); failed campaign says failed; review buttons only where the route acts; Link Building's own not-connected words
- [x] New tab cards on a second device; Netlify hosts out of the custom API list

### 1.10.4: the score and the page analysis tell the truth (patch)
- [x] Words counted in every language; readability only for English pages
- [x] Schema check counts JSON-LD, Microdata and RDFa
- [x] One check list behind score and sub-scores (https, mixed content, noindex count in both)
- [x] Every issue shows its fix and the points it costs
- [x] Canonical as a URL with self/elsewhere; `googlebot` meta; duplicate tags; `lang`, viewport, charset
- [x] SERP preview truncated by pixel width
- [x] Core Web Vitals to the spec, with "No data"
- [x] Full ordered H1–H6 tree, skipped and empty headings flagged
- [x] Decorative `alt=""` apart from missing alt; word count falls back to the body
- [x] Tech stack probed in the page's own world (`world: 'MAIN'`, no new permission)

### 1.11.0: figures under every result, and the results page redrawn
- [x] One line under each result, figures chosen in settings: the page's referring domains, backlinks, rank, traffic and ranking keywords; the site's rank, referring domains, traffic and ranking keywords; domain age with registrar and dates on hover; your own on-page checklist where you captured the page (the bar's second row; keywords and site traffic off by default so it fits)
- [x] Link and traffic figures labelled as DataForSEO's (0–100 rank scale); no authority score of our own; the checklist never worded as a ranking factor
- [x] Signed out of Google, a row known only by its site gets the site's figures and "sign in to Google to see page figures"; no request to Google
- [x] Signed out of SEO Bandwagon: position and Analyze, and "Connect free to see figures"
- [x] A 403 (a key without the `serp` scope: Reconnect) and a 429 each get their own words under the results, never "Could not reach SEO Bandwagon"; offline and a busy site too (a 429 holds every request until its Retry-After)
- [x] Extension tokens on Google with Match Google / Night / Day; WCAG AA contrast (every text colour of every look checked in `tests/unit/serp-overlay-look.test.js`; Analyze was 3.3:1)
- [x] The toolbar becomes one grouped, collapsible panel, **at the top or the bottom of the results by the user's setting** (owner 2026-10-23; closes #53)
- [x] "Google results" settings: overlay on/off, placement, which figures show, load automatically (default) or on a click; in Options and in the popup
- [x] The popup on a results page: the search's features, exports, settings, account state, plan and the day's allowance; at the limit the bars say so and link to upgrading
- [x] Exports gain the figures, the search's features, AI Overview citations, result type
- [x] Your own sites highlighted: a local list in Options (every Search Console property the account granted waits for 1.17.0, 1.14.0 until 2026-11-17)
- [x] About 20 more Google domains (exactly 20; the warning measured unchanged with `getPermissionWarningsByManifest`, Chrome for Testing 156); dates, ratings and ad labels per language; Search Console in other languages
- [x] The consent module (moved from 1.10.7): each data flow mapped to a Firefox category; every send checks category granted and flow accepted; accept buttons in Options
- [x] Data use: full result URLs sent (today: domains); disclosure in Options, store answers (`CHROMEWEBSTORE.md`, "To paste with submission B") and `/privacy` change
- [x] Website `POST /api/v1/serp/metrics` under a `serp` scope (older keys show Reconnect): one DataForSEO `bulk_pages_summary` call per search covers pages and domains (measured) and `bulk_traffic_estimation`; domain age from RDAP; a 30-day cache; a `serp_metrics` daily allowance; a spend ledger with a monthly ceiling (website change `38ac1980`)
- [x] Allowances (owner, 2026-10-23; starting values 2026-11-01): free 20 searches with figures a day, Pro 250, $100 a month site-wide, all config values; measured about $0.039 an uncached search

### 1.12.0: Analyze on Google, and the results table
- [x] Analyze opens a row under the result, on Google (owner, 2026-11-01): title and description with pixel lengths, H1, word count, schema types, canonical, indexable, status and redirects, hreflang, technologies, AI crawlers blocked in robots.txt, llms.txt, the on-page checklist
- [x] The page's HTML fetched without cookies under the all-sites access; the popup's analyzer runs in an offscreen document on Chrome and Edge (`offscreen`, no warning; measured with Chrome for Testing 156) and the background page on Firefox; no tab opens; "Full report" opens the rendered analysis
- [x] "Analyze top 10": every row and the table's on-page columns in one click, three pages at a time
- [x] The Market Samurai-style table at the panel's place: position, title/URL, result type, the search's words in title, URL and description, title length, date, page and site link and traffic figures, domain age, word count, schema, the on-page checklist; cells marked against the search's median or your pinned page; columns chosen and sortable; same columns in the export
- [x] Your page pinned as a comparison row (a typed URL; the account's site waits for 1.17.0, 1.14.0 until 2026-11-17)
- [x] AI Overview sources with the same figures and their own export
- [x] Signed out of Google, a row Google hides asks to sign in to Google or open it; no request to Google

### 1.13.0: keyword data on Google, into the account (#68)
- [x] On a click (the default) or automatically: volume, difficulty, CPC, competition and trend under the search box (above the results, under any top ads, which it never moves); volumes for related searches and People Also Ask, in the same request (50 keywords at most)
- [x] "Add to my keywords": to the rank tracker (a content keyword list does not exist on the site yet); one tracker, several (which one), none (a link to making one)
- [x] If the rank tracker already tracks the search, your result shows its position history
- [x] Website: keyword metrics and keyword write routes under the `keywords` scope, added to `EXTENSION_SCOPES` (older keys get a 403 and show Reconnect) (built in parallel by the website session to the contract of 2026-11-02; the extension is tested against stubs of it). Both routes answer on the live site, read 2026-11-30 at website `b5c5e8b1`
- [x] Data use: sends the search text; its own first-use disclosure (the consent module's `keywordData`, Firefox's `searchTerms`); the store answers in `CHROMEWEBSTORE.md`, "To paste with the combined submission (1.13.5)"

### 1.13.1: American English (patch)
Owner ruling 2026-11-02: every word the extension shows is American English.
- [x] "Capture canceled." (was "Capture cancelled."), the one British word the extension showed; comments and test names follow
- [x] Joins the combined submission, which now uploads 1.13.1

### 1.13.2: the AI Overview in the export (patch)
For the AI Overview inclusion study (pilot 2026-11-30).
- [x] Four columns appended to the results export: `AI Overview state` (none, loaded or empty), `AI Overview text`, `AI Overview citations via Google redirect` and `Extension version`
- [x] Collect pages keeps every page-level field through one tested list (`SBWSerp.collectContext`), so a new field can't be left out
- [x] Joins the combined submission, which now uploads 1.13.2

### 1.13.3: study mode for the AI Overview study (patch)
For SEO Bandwagon's AI Overview inclusion study (pilot 2026-11-30; outside
testers start from the store on 2026-12-07). Invited testers only. Follows the
combined submission.
- [x] Options: a section "AI Overview study" with the card "For invited testers of the AI Overview study" and its own yes (the consent module's `aioStudy`, Firefox's `searchTerms`, `browsingActivity` and `websiteContent`); nobody else's popup asks the study anything
- [x] The popup's STUDY tab, shown only after that yes: the day's terms from `GET /api/v1/aio-study/today` (To do, Carried over, Sent; asked for once per opening of the tab, the worker keeping the list five minutes and never replacing it with a rate-limited or unavailable answer), each with Search, and Google stopped me (after a second click within five seconds); states for not available yet, connect, reconnect, join on seobandwagon.com, paused this week and turn on study sends
- [x] Search opens a term in a private window and never in a normal one: without Allow in Incognito, or if the window comes back not private, it refuses and says how to switch it on
- [x] In that tab the overlay's panel sits at the top with an "AI Overview study" group (the term, the AI Overview's state, Send to study, Google stopped me); figures and keyword data stay off there, and the worker refuses them for that tab
- [x] Send to study posts that page's CSV export, with no figures, keyword data or "Your site" marks, to `POST /api/v1/aio-study/captures`, only from the tab the study opened, for a term on today's list not yet sent, while the tab still shows the study's search (the study's parameters only: no `tbs`, `lr`, `cr`, `num`, `nfpr`, `filter`, `uule` or `near`)
- [x] The export, on every results page: `Search features` lists the AI Overview wherever it sits; an expanded People also ask answer holding its own AI answer is no longer read as the AI Overview; `AI Overview citations` also lists pages read from Google's hidden source records and a source card's site; two columns appended, `AI Overview citations read from` and `AI Overview citation titles (JSON)`; a hidden stale box's links no longer listed
- [x] The overlay's AI Overview sources table and the popup's "cites N pages" count include the record pages on a signed-out page
- [x] Promises reworded to exclude the study: README, `CHROMEWEBSTORE.md` and `docs/CWS-LISTING.md`
- [x] No permission or host; the install warning is unchanged (`getPermissionWarningsByManifest`, Chromium 156.0.8078.4: the same four warnings for 1.13.2's and 1.13.3's manifests)
- [x] Data use: a study search and that results page's export, for invited testers, on Send to study, and a stop record on Google stopped me (a note that Google stopped them that day), to the study and apart from the account; the store answers in `CHROMEWEBSTORE.md`, "To paste with the combined submission (1.13.5)"; the single purpose is unchanged
- [x] Website: the study's three routes under the `study` scope and the join page `/dashboard/aio-study` (the website's PR 7; the extension is tested against stubs of its contract). On the live site, read 2026-11-30 at website `b5c5e8b1`
- [ ] Owner: one live export's sources compared with the screen (`MANUAL_SMOKE_TEST.md` §8)

### 1.13.4: keyword data's allowance by the month (patch)
Free counts keyword data by the calendar month (UTC) since the owner's ruling of 2026-11-04: 20 searches a month (10, plus 10 for installing the extension); Pro stays at 100 a day (website change `93f3b985`).
- [x] An allowance the site counts by the month reads "left this month (UTC)", and at the limit "This month's 20 searches with new keyword data are used"; the day and the week read as before
- [x] The first-use note on Google, the Options card and the "With the page" setting say "your plan's allowance" (no "daily"); so does the description's KEYWORD DATA paragraph (`docs/CWS-LISTING.md` §2, text 8 of "To paste with the combined submission (1.13.5)")

### 1.13.5: figures' allowance by the month (patch)
Free counts the figures under Google results by the calendar month (UTC) from the website's change `337eaf4d`: 20 searches a month; Pro and Enterprise stay at 250 a day. The route answers `allowance.period` `"day"` or `"month"`; an answer without it reads as the day.
- [x] An allowance the site counts by the month reads "left this month (UTC)", and at the limit "This month's 20 searches with new figures are used"; the day reads as before, and so does an answer with no period or one the extension doesn't know
- [x] The bar at the limit says "this month's limit" by the month, the panel's folded line "left this month"; the bar's Upgrade says "More searches with figures on Pro" (no "a day"); "Load figures for sources" counts "one search of your allowance"
- [x] The Options card "Figures under Google results" says "20 searches a month, Pro for 250 a day"; so does the description's results-page paragraph ("a monthly allowance of figures": `docs/CWS-LISTING.md` §2, text 8 of "To paste with the combined submission (1.13.5)")

### 1.13.6: a package for Chrome and one for Edge, and the Connect bridge (patch; the build targets were 1.10.6, then 1.13.2 to 1.13.7; the bridge was 1.10.7, then 1.13.3 to 1.13.8)
Moved up on 2026-11-06 so the Edge package can go to Microsoft Edge Add-ons now. Nothing changes for a Chrome user; Firefox's package moves to 1.13.8.
- [x] `npm run zip -- --target chrome|edge` (Chrome by default, so Release and `check:zip` work as before): each manifest is the shared one plus a per-target overlay, `scripts/targets/<target>.mjs`; `check:zip` builds both and reads each packaged manifest and page
- [x] The Edge overlay leaves out the new-tab override and `management` (the Neon themes are Chrome Web Store items), has no `key`, and suggests Alt+Shift+S (Control+Shift+S on a Mac), since Ctrl+Shift+S is Edge's Web capture
- [x] `src/lib/browser.js`, written per target by the build: browser name, store and review URLs, private-window name and switch, the store hosts no extension may read, the default shortcut, `utm_source` (`chrome_extension`, `edge_extension`), and which Chrome-only parts ship. Counted in the 1.13.5 package: 30 user-facing lines named Chrome (two in capitals) and one named Incognito alone; 4 places held a Chrome Web Store address (the reviews page, the themes' listings, and the two store hosts), behind 8 links a user can click. All read from it now (Edge policy 1.1.2), and a test scans the built Edge package for any other browser's name
- [x] On Edge: no new-tab settings, no Neon theme prompt or links, no review prompt or "Rate us" until the listing exists, and no welcome tab or uninstall survey (the site's pages say "Chrome extension")
- [x] The Connect bridge (vault design, decision 4): a content script on `/dashboard/api-keys*` and `/seo-chrome-extension/welcome*`, top frame, `document_start`; it marks the page `data-sbw-bridge="1"`, takes a window message only from this window and `https://seobandwagon.com` with `sbwBridge: 1` and exactly one port, and answers on the port; the worker answers it with the function that answers `externally_connectable`, which stays in both builds
- [x] Release attaches both zips: `seo-bw-extension-<version>.zip` (Chrome, the name `store-submit.yml` downloads) and `seo-bw-extension-edge-<version>.zip`
- [x] Website (its own session): the messaging tries the bridge first, then `sendMessage(EXTENSION_ID)` (`src/lib/extension/browser-messaging.ts`); the API keys page's button and the welcome and uninstall pages name no browser (website `9b7722da`, keepkalm/platform#558, 2026-11-06)

### 1.13.7: Connect asks, and the key stays with the extension (patch; the security audit of 2026-11-09)
From the source audit of 1.13.6 (vault: Extension_Security_Audit_2026-11, the account-key leads). The planned 1.13.7 and 1.13.8 move up one.
- [x] Connect stores nothing until the person approves: the worker checks the site's key with `/v1/me` without storing it, stores a new key for the account already connected (by `/v1/me`'s email) without asking, and otherwise opens `src/connect/connect.html` in a window of its own, which names the account and the one it replaces; Cancel or closing the window changes nothing. Its buttons take a click only a second after the window has focus, and one request waits at a time. The site gets its answer within 7 seconds (it waits 8)
- [x] The API address is checked at every send, not only when Options saves it: an address saved under an older rule (`api.seobandwagon.dev`, any typed URL, `<name>--seobandwagon.netlify.app`) is ignored for the default and removed on update
- [x] `chrome.storage.sync`, where the key and the API address live, is for the extension's own pages and its worker only (`setAccessLevel`); the Google overlays learn of an account change from `sbwAccountEpoch` in `chrome.storage.local`
- [x] A key that isn't a string is refused (a one-element array passed the format check)

### 1.13.8: the checks panels are right (patch, was 1.10.5, then 1.13.1 to 1.13.7)
- [x] Link Check: REDIRECT class with the final URL; "blocked, check by hand" for bot walls
- [x] Indexability: `none` is noindex; `googlebot` meta; the wake-up race closed
- [x] Hreflang: ISO 639/3166 tables; casing is information; redirecting or non-indexable alternates flagged
- [x] Rendering: warning when JavaScript changes title, canonical or robots; re-analyze after View as
- [x] Structured data: Google's required properties, one test per type; nested items validated; Copy JSON-LD whole
- [x] Tools: one list everywhere; Search Console link for Domain properties; Count words from the selection; stray tooltip gone
- [x] Shortcut handled and shown; About with version and support link; review prompt counts fresh analyses, offers "Later"
- [x] Page-checks panel rows match its header; History themed, scored, single delete; one honest label for send-analyses; ring visible on Day
- [x] Search Console: the Queries tab's row icons show without a reload, whatever page Search Console was opened on and after an install or update (#158)
- [x] CI: a test coverage report on every PR, its summary in the job summary and the HTML report kept 7 days; the baseline recorded, no threshold yet (#74)

### 1.13.9: Check NAP reads the listing, not the directory (patch)
- [x] Citations: a directory's own Organization node is passed over even when it carries its head office's address (MapQuest's, read before the listing's LocalBusiness); a node is the directory's when its url or `@id` is the site's home page or its name is the site's name

### 1.13.10: Firefox's package and one panel opener (patch; Firefox's build target was part of 1.10.6, then 1.13.2 to 1.13.9; `openPanel()` part of 1.10.7, then 1.13.3 to 1.13.10)
- [x] `npm run zip -- --target firefox`: the overlay adds `background.scripts`, `gecko.id`, `data_collection_permissions` with `required: ["none"]` and every Google domain, and leaves out the new-tab override and `management`; its `browser.js` values, with a shortcut of its own (Ctrl+Shift+S is Firefox's screenshot key). Built as `scripts/targets/firefox.mjs`: `background.scripts` read from the worker's `importScripts` calls (and `service_worker`, `sidePanel` and `offscreen` left out, which Firefox ignores or doesn't have); the optional data categories are `src/lib/consent.js`'s; the 187 Google search domains go in `host_permissions`, the overlay still runs on its thirty; Alt+Shift+S
- [x] `web-ext lint` on the Firefox package in CI; the Firefox zip keeps its comments (`KEEP_COMMENTS=1`), so AMO needs no source upload. `npm run lint:firefox` (web-ext 10.8.0): 0 errors, 65 warnings; the target keeps comments itself
- [x] `openPanel()` as the one way to open either panel, opened synchronously in the click (`src/lib/panels.js`; no await before `sidePanel.open()`, measured in Chromium)

### 1.14.0: first run, the popup explains itself
The review's UX advice (2026-11-17): one click stays, the critical problems
come first, each says why it matters and what to change, and the detail is
there without crowding a beginner. Extension only: nothing new is sent and no
website work.
- [x] The first screen: score, letter grade and "N of 18 checks passed", with one line on what the score is (an on-page checklist, 100 minus the points the issues cost; never rankings); each sub-score with a line on what it covers. "N of M": M counts the checks that apply to the page, with how many don't (owner, 2026-11-17); each sub-score's line is read from its checks (`src/lib/first-screen.js`)
- [x] The top 3 problems first, the worst first (what keeps the page out of the index, then what costs the most points), each with why it matters and what to change; "All N issues" opens the rest; Copy issues. A why line for each of the 26 issue labels (`ISSUES` in `lib/content-analysis.js`), and a what-to-change line where the text gave only a count; a test holds them to no claim about rankings, positions or traffic
- [x] Everything else folded under "All checks", with a jump to each section; the checks panels (Link Check, Indexability, Hreflang, Rendering, Structured Data) reached from there, unchanged
- [x] "+ Add as outlet" off the first screen (to Link Building's side panel or a menu, the builder's call): to the row under Copy JSON and Export, with the tools links (owner, 2026-11-17); the side panel keeps its own
- [x] A short guide the first time the popup opens after install: what the score is, where the checks are, what an account adds; shown once, reopened from About. A fresh install only, not an update (owner, 2026-11-17; `src/lib/first-run.js`)
- [x] "Your data", a page of the extension's own: what runs on the device and stays there; what is sent, when and to whom, one row per flow with its switch (`src/lib/consent.js`); what seobandwagon.com keeps and for how long; what the browser syncs (the account key and the API address, `storage.sync`; every setting stays on the device, in `storage.local`. Corrected 2026-11-17: this line said "the key and the settings"); linked from the popup footer, Options and the guide (`src/your-data/`)
- [x] Moved from the popup release (1.16.0, now 1.19.0): issues by severity, jump to section, Copy issues, the grade with what the score measures
- [x] No permission, host or data flow; install warning measured unchanged (`getPermissionWarningsByManifest`)

### 1.15.0: save a rank reading from the results page (new 2026-11-29)
The free live rank check (owner, 2026-11-29: "Live rank check is on free but
the user does it with the extension"; "Yes, start both", the extension's half
and the website's route). Until now the extension marked a listed site with its
position on a results page opened by hand and sent none of it, and said
nothing when the site was absent. Plan `Rank_Tracker_D1_And_Packs_Plan`, vault
`Extension_Live_Rank_Check_Demo_2026-11`; a reading is one person's page for
their place, never the tracker's US desktop position
(`Extension_vs_DataForSEO_Rank_Readings_2026-11`).
- [x] A "Rank reading" group in the results panel with a site under Your sites: "Save #N for <site>" or "Save: <site> not in pages 1 to N", per site, on a click only; the position is Collect's exact absolute one (page 1 alone counts), and one that is not exact is not offered (`src/lib/serp-reading.js`; the worker's `peek` adds the open page to Collect's pages without storing it)
- [x] A listed site that is not in the results says so: "<site> is not in these N results", in the panel and the popup

*2026-12-05: in the store's 1.15.0 the group is hidden until Options › Your sites lists a site (`readingOn()` in `src/overlay/serp-overlay.js`; `ownSites` defaults to empty), and nothing on the results page or in the popup says so. Production holds no reading, and no Save has reached the route. Owner, 2026-12-05: "Just save the entire page of results. Get all the data you can", with no Your sites step; that is being planned as its own release.*
- [x] Its own consent flow, `rankReading`: off until the person says yes (the group's first-use disclosure, or Options), withdrawable in Options, listed on Your data
- [x] `saveReading` in `src/lib/api.js` (POST `/api/v1/keywords/readings`, key scope `readings`, 403 shows Reconnect), routed through the worker next to the keyword handlers; a 409 offers "Add to my keywords", then Save again
- [x] Website: the route and scope (keepkalm/platform; owner's step to merge), `seobandwagon.com/privacy` and the dashboard's Location answer (the place name), before the store submission. The route and scope are website `7f83c355` (keepkalm/platform#635; production answers 401 without a key, 2026-12-05), the privacy paragraph is `b5c5e8b1`, and the live listing's categories include Location (read 2026-12-05)

### 1.15.1: the extension itself never requests a Google search (patch; the review of 2026-11-30)
Google's spam policies name automated queries, and its terms bar automated
access against `robots.txt`, which disallows `/search`. The rank reading was
already clear of both; the page checks were clear only by what their screens
offered. Now it holds by construction. A person's own search, and one they
open from the extension, are a tab's requests and are not touched. Built the
day submission F went to review as 1.15.0, so it is not in F: it goes with
the submission after it.
- [x] The worker has one `fetch`, `ownFetch`, and it refuses a Google search address before anything is sent: Google's search, redirect and ad-click paths on its search hosts, and any other Google address that carries a search (`SBWLinkCheck.isGoogleSearch`). Link Check files such a link under "Can't check", Hreflang reads it as an alternate it could not reach, Rendering says "A Google search page is never fetched". A Google page that is not a search, such as a Maps listing, is checked as before
- [x] A link that redirects to a Google search (a `g.co/kgs/…` link is one) is stopped on the hop: a session rule, in place from the moment the worker starts, blocks the worker's own requests (no tab) to those paths (`SBWSerpPageCheck.googleSearchBlockRule`), and every request waits for it. The worker notes its own redirect hops (`webRequest.onBeforeRedirect`, observe-only), so Link Check says "Can't check" for that link and not "broken"
- [x] "View as" leaves Google's hosts alone: one rule, for tabs only and with an id of its own, allows every request to a Google host as it is, at a priority above any tab's User-Agent rule (`SBWUaSwitch.googleAllowRule`). The worker puts it in place as it starts, and again with each tab's rule in the same call
- [x] A test fails on any other raw `fetch` in a shipped file (`tests/unit/google-guard.test.js`), and an end-to-end spec reads both rules back from Chrome's own matcher and checks a link that redirects to a search, with every host but the local server unreachable (`tests/e2e/google-guard.spec.mjs`, on every pull request)
- [x] No permission, host or data flow; the manifest's permissions and hosts are 1.15.0's, so the install warning is unchanged. Two permission justifications gain a use: `CHROMEWEBSTORE.md`, "Texts for the submission after F (1.15.1)"

### 1.16.0: save the whole results page (new 2026-12-05)
Owner, 2026-12-05: "Why would we only save the one result? Just save the
entire page of results. Get all the data you can." Typing sites into Options
before Save appears is "totally unnecessary". This replaces 1.15.0's
one-site rank reading, and supersedes the 1.6.0 line below that deleted the
old `/serp/collect` call and kept results "entirely client-side": the
owner's ruling of 2026-12-05 is the newer one. *The GEO checks planned under
the numbers G (1.16.0 to 1.18.0) take the next free minor numbers when they
merge; their headings are not changed yet.* No GitHub issue carries this
item.
- [x] **Save results** on any Google web results page (all results or the Web filter, not Images, News or Shopping): with an account connected, one click on "Save page 1" or "Save pages 1 to N" sends the page or the pages open or added with Collect (up to 10) to `POST /api/v1/serp/pages`: every organic result with its exact overall position, the ads, the map pack, the AI Overview's text and sources, People also ask, related searches, the featured snippet's source, and the search's context (query as typed, country and language, host, the place Google listed and how it found it, signed in to Google or not, result stats, which pages and when)
- [x] Nothing to set up first: "Your sites" stays only as an optional highlight, and Save never reads it
- [x] Your sites from the account: the "Your site" marks on the bars, the table and the popup include the account's own sites, the domains its rank tracker tracks, from the account check the extension already makes (`GET /api/v1/me` answers `sites`, website keepkalm/platform#674). The worker asks again when the cached answer is over 10 minutes old, never without a key or with collection off, and five minutes after one failed; it sends the key alone, never the search. Options shows them above the typed list, which stays for other sites. Owner, 2026-12-05: "Why would we make a user add their website when we connect our SaaS to their GSC? Never made any sense", then "Let's get it working immediately"
- [x] Never the page's HTML, never the Google name, email or photo, never a page not opened or added, never a request to Google
- [x] The `rankReading` consent raised to version 2 with new words, so everyone is asked again on the first Save; the first Save shows what will be sent and asks for the yes, and Not now sends nothing
- [x] The server writes the positions of the account's own tracked sites to its rank tracker from the account's trackers: the panel says per tracked site what happened, and offers "Add to my keywords" when the tracker does not follow the search
- [x] Saved pages are kept until the account is deleted, never sold, never used to train an AI model, and used combined across accounts without who saved them to improve SEO Bandwagon's ranking data
- [x] No new permission or host
- [ ] Website: the route `POST /api/v1/serp/pages` (a 404 reads "Saving results is not available on SEO Bandwagon yet. Nothing was saved."), `seobandwagon.com/privacy`, and the store's answers (`docs/CWS-LISTING.md` §5) before the submission

### 1.17.0: a rank tracker search in a private window (new 2026-12-05)
seobandwagon.com's rank tracker (`/dashboard/rank-tracker`) gives each
keyword icons to open it in Google, in Bing and in a private window. A web
page can't open a private window; the extension can, and already does for
Search Console's rows (1.10.2), so the site asks it. *The planned "1.17.0:
your site in the extension" below, like the GEO checks, takes the next free
minor number when it merges; its heading is not changed yet.* No GitHub
issue carries this item.
- [x] A site message, `{ type: 'openPrivateSearch', engine: 'google' | 'bing', query, gl?, hl? }`, answered by the worker's `answerSiteMessage` whether it comes by ID (`externally_connectable`, seobandwagon.com only) or through the Connect bridge
- [x] The address is built from those four fields alone (`src/lib/private-search.js`): Google `q`, `gl`, `hl`, `pws=0`; Bing `q`, `cc`, `setlang`. A query of 1 to 400 characters once trimmed and an engine of exactly `google` or `bing`, else `{ ok: false }` and no window; a `gl` that isn't two lower-case letters, or an `hl` that isn't a language tag, is left out
- [x] `chrome.windows.create({ url, incognito: true })` answers `{ ok: true, incognito: true }`; if the browser refuses, the search opens in a normal window and the answer is `{ ok: true, incognito: false, privateSwitches }`, Search Console's fallback, now one function for both
- [x] The Connect bridge also runs on `https://seobandwagon.com/dashboard/rank-tracker*`, so the Edge and Firefox packages, whose IDs differ from the Chrome Web Store item's, reach the worker from the rank tracker too. Same host as the host permission: the install warnings are unchanged (`getPermissionWarningsByManifest`, Chrome for Testing 159.0.8154.6, in `tests/e2e/edge-bridge.spec.mjs`)
- [x] Nothing is sent to SEO Bandwagon, and the extension requests nothing: the search is a tab's, in the window the person's click opened
- [ ] Website: the rank tracker's three icons, asking the extension for the private one (keepkalm/platform, the rank tracker's improvements)

### 1.15.0: onboarding after feature releases (the first half of 1.14.0 until 2026-11-17)
*Renumbering pending (owner): the rank reading shipped as 1.15.0 on 2026-11-29, so this release and each one after it takes the next number. The headings below are not changed yet.*
The approved design (vault `Extension_Onboarding_And_Fixes_Design`, part 3),
split on 2026-11-17 (owner) so it waits only on website part 1, the onboarding
page, live since 2026-10-23. The opt-in to record how Google shows the user's
own titles and "Check titles" need website part 2's endpoint, so they move to
1.18.0.
- [x] The welcome page on minor and major updates (`ref=update&v=&from=`), never on a patch (shipped as 1.23.0, 2026-12-26)
- [x] The `status` message in `onMessageExternal` (`{ok, version, linked, email?}`), so the page can show whether the extension is linked (shipped as 1.23.0, 2026-12-26)
- [ ] Website: nothing new. Its onboarding page also sets up Search Console and Analytics for a user who has neither, once Google approves the site-setup permissions (owner, 2026-10-23)

### 1.16.0: GEO, the page as AI search reads it
The review's third strategy decision, GEO (AI search visibility and entity
diagnostics) as a core differentiator, and its second "build next" item (owner,
2026-11-17: "We will have to figure out how to build in these GEO features
also"). On any page, a competitor's included. Analyze on Google's row already
says which AI crawlers robots.txt blocks and whether llms.txt exists (1.12.0,
`src/lib/robots-ai.js`); this release brings the same to the popup and adds
the rest.
- [ ] A GEO section in the popup and in Analyze on Google's row: which of the 11 AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Applebot-Extended, CCBot, Meta-ExternalAgent, Bytespider) the site's robots.txt allows or blocks, read in the popup on a click under the optional all-sites access; llms.txt present or not; whether the title, headings and main text are in the HTML the server sends or appear only after JavaScript (Rendering's comparison); entity completeness in the structured data (Organization or LocalBusiness with name, url, logo, sameAs, address and telephone where they apply; an article's named author); the business's name, address and phone on the page against its own structured data and, signed in, against the account's business record (`src/lib/nap-compare.js`)
- [ ] The same checks as columns of the results table and in its export
- [ ] Your page beside a competitor's in the popup: the current page and a typed address or a result side by side, on-page checklist and GEO checks (the other page read as Analyze on Google reads it, without cookies, on a click)
- [ ] Copy (owner, 2026-11-17): facts, allowed or blocked, present or missing; no GEO or "AI readiness" score, and no claim that a check gets a page cited, until the AI Overview study measures which checks go with inclusion
- [ ] On Google, with a site under Your sites (added 2026-11-30, step 1 of the review's determination): the panel and the popup say whether each listed site is among the AI Overview's sources, how many sources were read, or that the page has no AI Overview; read on the page, nothing sent
- [ ] Nothing new is sent to SEO Bandwagon (the business record is the one the Citations side panel already reads); install warning measured unchanged

### After GEO: the AI Overview reading (new 2026-11-30)
Step 2 of the review's determination above. It is known by its name and takes
the next free minor number when its change merges. The rank reading's rules
hold: a page a person opened, a click, its own yes, and the fewest fields.
- [ ] A group beside Rank reading: for each listed site, "Save: <site> is cited in this AI Overview" or "Save: <site> is not among its N sources", on a click only, and only when the AI Overview has loaded and its sources were read
- [ ] Its own consent flow, off until a yes, withdrawable in Options, listed on Your data. Sent: the search, its country and language, the site, cited or not, the cited page's address when it is the site's own, the number of sources, the time and the place. Never the AI Overview's text and never another source's address
- [ ] Gate: the study pilot's check of the export's sources against the screen (1.13.3's open owner line) passes before this is offered
- [ ] Website: a route under its own key scope (403 shows Reconnect) and a table beside `extension_readings`, one reading a keyword a UTC day, shown on the keyword's row; the privacy page's paragraph and the store's answers before the submission

### 1.17.0: your site in the extension (Search Console and Analytics) (was 1.15.0)
- [ ] One chosen site with a switcher for agencies' other properties
- [ ] Your own sites on Google from every Search Console property the account granted, and the chosen site as the results table's pinned page (both waited for "1.14.0 to link the account" in 1.11.0 and 1.12.0)
- [ ] On your own pages: Search Console figures and top searches, Analytics visits, Google's URL Inspection verdict, the page's fixes ordered by impressions and visits
- [ ] New tab: Search Console trend, top opportunities, fixes list, client audits
- [x] Search Console: add a query to the rank tracker from its row, and from Bing Webmaster Tools' keywords (the Queries half of #67, 1.22.0)
- [ ] Search Console: send a page to captures from the Pages tab (the other half of #67)
- [ ] On Google: your result's Search Console figures for that search, "add to tracker" (after 1.13.0's consent)
- [ ] Website: key-scoped Search Console and Analytics reads; the MCP-only analyses as routes; a new scope (403 shows Reconnect)

### 1.18.0: AI-written fixes (new 2026-11-17, with the second half of 1.14.0)
The review's first and fourth "build next" items, AI explanations and fixes,
and fixes for WordPress and Elementor, on the website's title writer
(onboarding part 2). Decided 2026-11-17 (owner: "Yes, all six").
- [ ] For each issue on the page, an explanation and a fix written for that page by Claude through seobandwagon.com, on a click; signed out, 1.14.0's fixed text stays and everything else works
- [ ] Where to make the change in WordPress (Yoast, Rank Math, All in One SEO) and Elementor, from the tech stack, which today finds WordPress but not its plugins or Elementor (`lib/dom-extraction.js`); fixed text where the place is known, the AI for the rest
- [ ] The title check (onboarding design, part 3, moved from 1.14.0): the opt-in, off by default, to record how Google shows the user's own titles; "Check titles" with its first-use disclosure
- [ ] Who pays (owner, 2026-11-17): SEO Bandwagon. Free accounts 20 explanations a month to start, Pro more, inside the site-wide $100 monthly ceiling the figures and keyword data share; all config values, and the model chosen on the cost measured before release (Anthropic's list prices on 2026-11-03 put an explanation of an assumed 3,000 tokens in and 400 out at about $0.01 on Sonnet 5.5 and $0.0005 on Haiku 5.5, before thinking tokens)
- [ ] Data use: the page's extracted content and the issue go to seobandwagon.com, which passes them to Anthropic; their own first-use disclosure and yes; the store's "Shared with third parties" answer and seobandwagon.com/privacy name Anthropic, in the owner's words
- [ ] Website: onboarding part 2 (the fixes list and the title writer, with the endpoint for recorded titles); a key-scoped explanation route under a new scope (403 shows Reconnect); the Anthropic key, with a spend limit, in GitHub secrets (owner)

### 1.19.0: the popup, complete (was 1.16.0)
- [ ] Social section: every Open Graph and Twitter tag, share-card preview (image on a click, disclosed)
- [ ] Keyword density for 1–4 words with title/description/H1 presence; n-grams; CSV
- [ ] Headings click to scroll; link and image tables; stacked highlights with a legend
- [ ] Page weight; mixed-content items; full header list; robots.txt on a click (optional all-sites access)
- [ ] Field Core Web Vitals on a click, through the site (disclosed)
- [ ] Rendering lists what JavaScript added or removed
- [x] "Open side panel" in the popup (1.24.0)
- [ ] The full analysis in the side panel; more tool links
- Issues by severity, jump to section, Copy issues and the grade line moved to 1.14.0 (2026-11-17)

### 1.20.0: history and reports (was 1.17.0)
- [ ] History from the popup: a timeline per URL, compare two captures
- [ ] A one-file report of an analysis (HTML that prints to PDF), ready to hand a client (the review's "client-ready reports"; never sold as white-label, which the brand guide lists among products that don't exist)
- [ ] Domain-history strip from local captures when signed out
- [ ] Website: capture pages with history, paging, delete; a summary exact-URL query; links from each synced capture

### 1.21.0: citations, complete (was 1.18.0)
- [ ] Corrected details and the directory's edit link (#69); Undo (#70); campaign steps and summary (#71)
- [ ] One directory list served by the site, with Google Business Profile and the aggregators, defunct ones dropped
- [ ] Proof stored with the citation (uploaded on a click, disclosed)
- [ ] NAP check log; create a business from the extension; Check NAP shortcut; directory icons; copy pass
- [ ] Website: queued campaigns with step status and cleanup, plan gate, scanned discovered directories, delete route

### Later: complete (no number; planned as 2.0.0 until 2026-12-26)
- [ ] Link Building for every account: scoring and journalist discovery queued for the caller within a plan budget; pitches editable; chips with counts; the extension never sends email
- [ ] Connect finished: one key per device, revocable from either side
- [ ] The full check: every feature signed out and in, Night and Day, fresh profile, saved real pages; `MANUAL_SMOKE_TEST.md` rewritten
- [ ] Store listing, screenshots, tiles and video; every data-use answer; the website's extension pages true
- [ ] `lib/` under `src/lib/`
- [ ] **Firefox launch** (owner, 2026-10-31, with Edge until 2026-11-30): Firefox wiring (`sidebar_action` with one sidebar page that follows the active tab, the consent prompts); `web-ext sign` for AMO; the first AMO listing; the full check on Chrome and Firefox; the API key in `storage.local`. **Edge is on hold** (owner, 2026-11-30): `scripts/edge-publish.mjs` (upload only, Edge Add-ons API v1.1 with a Client ID and API key; the owner presses Publish) is not written and no Edge listing is made.
- [ ] Firefox gate, a `web-ext run` smoke test on every surface before this release's upload (it was to be held at submission D, when the package had no sidebar to test): if the sidebar or consent gating can't pass, Firefox follows this release instead of holding it, and no copy mentions Firefox until it is live

**Not in "Later":** Microsoft Edge (on hold, owner 2026-11-30); the extension's own interface in other languages; the crowdsourced rank-checker extension; writing content on the
website (the extension's part is "Add to my keywords" and the content gaps);
AI citation and entity analysis beyond 1.16.0's structured-data checks
(whether a page or brand is cited in AI answers, the review's eighth item),
after "Later" and built on the AI Overview study's results (owner, 2026-11-17).
One part moved ahead on 2026-11-30: whether a listed site is among the AI
Overview's sources on a results page a person opened, shown with GEO and saved
by the AI Overview reading. AI visibility across ChatGPT, Perplexity and
Gemini, any score, and any claim about what gets a page cited stay after
"Later".

---

## Changelog — v1.27.0 (2026-12-29)

Search in the side panel: a fourth tab, SEARCH, between PAGE and LOCAL. The
second of the sidebar redesign's releases.

- **On a Google results page** (`src/sidepanel/tab-search.js`,
  `SBWPanelView.searchSummary`): where each of the person's sites is among the
  web results, with the page's address, and whether there was an AI Overview
  and how many sources it had. It is what the overlay on that page read
  (`serpStatus`), worded as a reading, with Read again; nothing is asked of
  Google. Show table opens the overlay's table (`serpShowTable`). When the
  site under "Working on" was not among the sites checked, a line says so and
  links to Your sites in Settings.
- **On any other page**: the biggest changes of the rank trackers on the site
  under "Working on", and of no other, each a link to seobandwagon.com. They
  come from the answer the new tab reads (`accountProgress()`), asked for only
  while SEARCH shows: one answer is reused for ten minutes, and a failed
  request is retried after a minute at the earliest. That answer holds at most
  five drops a tracker, those that left the top 10 or the checked results
  first, so they are headed "Biggest drops"; and the account's five biggest
  moves over every site, so a line says how many more keywords rose. Another
  account's changes leave the screen as soon as the key changes. No site
  chosen, no tracker, sync off, a rejected or old key, no answer and signed
  out each say why and what to do next.
- **Kept and sent**: nothing new. No page address goes with the request, and
  Your data needs no new row.
- **Tagged links**: `progressLink()` and `dropView()` take the surface, so
  the panel's links carry `utm_campaign=side_panel`; the new tab's are
  unchanged.
- **Tests**: `panel-view`, `side-panel-frame`, `serp-page-overlay` and
  `sbw-data`; `tests/e2e/side-panel.spec.mjs` covers SEARCH on a saved Google
  page and away from Google with the account stubbed.
- The manifest differs in its version only, so the install warnings are the
  same.

---

## Changelog — v1.26.0 (2026-12-28)

Domain Rating by Ahrefs on Google's results pages. It comes with the figures
the overlay already asks seobandwagon.com for, so there is no new request, key
or permission, and it uses none of the plan's allowance. The side panel's
search tab, written as 1.25.0, is 1.27.0.

- **Under each result**: "Domain Rating by Ahrefs 46", with "Ahrefs" a link.
  Ahrefs' license (`ahrefs.com/legal/domain-rating-license`) wants those words
  and that link beside every rating shown, so they are drawn with the number
  and cannot be switched off apart from it.
- **In the results table and the AI Overview sources**: a Domain Rating
  column, its heading linked the same way.
- **Never exported or sent on**: the same license bars passing ratings on, so
  they are left out of every CSV, the copied table and study sends.
- **Settings**: "Domain Rating by Ahrefs (0 to 100)", on by default.
- No rating, or a website that does not send one yet, shows nothing.
- No score of our own: that non-goal stands. This is Ahrefs' figure under
  Ahrefs' name, as the link figures are DataForSEO's.
- **Tests**: `serp-figures`, `serp-table`, `serp-overlay`, `serp-settings` and
  `tests/e2e/serp-figures.spec.mjs`.

---

## Changelog — v1.24.0 (2026-12-26)

One side panel that follows the tab. Until now there were two, Citations &
Link Building and Page checks, and each opened the other. The first of the
sidebar redesign's releases.

- **One panel, two lines at the top** (`src/sidepanel/frame.js`). "Working on"
  is the site the person chose, or their only listed site when there is just
  one. The list is the rank tracker's sites, the sites typed in Settings and
  the websites of their businesses, except pages on a directory such as
  Facebook. "Viewing" is the page in the tab. Visiting a page never changes
  the site: on another of their sites the panel offers a switch, and Pin stops
  the offers.
- **PAGE** (`tab-page.js`): the page checks, the tools and one Scan button,
  signed out too. Only Scan reads the page, and Scan again under a result.
  The line beside it says whether the analysis goes to the account now, or
  stays in this browser until an account is connected with sync on, and that
  a scan within a minute of the page's last saved one is shown but not saved.
  When Scan again does not work, the earlier result stays under the reason.
- **LOCAL** (`tab-local.js`): citations and campaigns for the business
  location of the site worked on. With several, nothing runs until one is
  chosen, and the choice is kept for each site; the first business in the
  list is never assumed. A business with no website of its own is used only
  once the person clicks it under BUSINESSES, where its row says "No website",
  or "No website of its own" for a page on a directory. On a directory page a
  card says whether a citation is saved there.
- **WORK** (`tab-work.js`): SAVED, AUDITS and, for an account with link
  building records, LINKS.
- **Save opportunity** (`save-opportunity.js`, `src/lib/opportunities.js`):
  the page in the tab, with one or more of seven kinds and a note, kept in
  this browser only, up to 1,000. One entry per page and site; CSV export. A
  saved link-building target can be sent to Link Building on a click.
- **"Open side panel"** in the popup's footer, on every kind of page.
- **Removed:** `src/panel/`, the second panel. Where each of its actions went
  is in `MANUAL_SMOKE_TEST.md` section 8.
- **Your data**: a row for saved opportunities.
- **Tests**: `side-panel-frame`, `panel-view`, `page-kind`, `working-on`,
  `opportunities`, `sender-kind` and `citations-tab`;
  `tests/e2e/side-panel.spec.mjs` (new), and `panels.spec.mjs`, which now
  opens the real panel from the popup.
- No manifest permission, host or content script changes, so the install
  warnings are the same.

---

## Changelog — v1.23.0 (2026-12-26)

Onboarding after feature releases (the plan's "1.15.0", which takes the next
free number; built 2026-12-25 as 1.20.0, renumbered after 1.21.0 and 1.22.0). The website's welcome page has read `ref=update` and asked
`status` since 2026-10-23; this release is the extension's half.

- **The welcome page on a feature update** (`src/lib/site-links.js`,
  `installActions`): on `onInstalled` with reason `update`, when the minor or
  major number rose from `details.previousVersion`, one tab opens at
  `/seo-chrome-extension/welcome?ref=update&v=<new>&from=<previous>` with
  `utm_campaign=update`. A patch, the same version, a step back, a browser
  update and a version that is not three numbers open nothing. The worker
  keeps the version whose page it opened (`sbwUpdateWelcome`), so a browser
  that reports one update twice opens one tab.
- **`status`** (`SBWSiteConnect.statusAnswer`, answered in
  `answerSiteMessage`, so by ID and through the Connect bridge alike):
  `{ ok, version, linked, email? }` from storage, with no request. `linked`
  is a stored key whose `sbwKeyStatus` is `valid`; `email` is the cached
  account's and is left out when not linked. Never the key.
- **Your data**: the On install row names the update page; a new row, When
  you open our site, says what our pages are told.
- **Tests**: `site-links` (which updates open the page, the address, once per
  version, Edge opens none), `site-connect` (`statusAnswer`), `your-data`,
  and `tests/e2e/edge-bridge.spec.mjs` (status through the bridge).
- No manifest permission, host or content script changes. The Edge package
  opens no tab; its `status` answers the same.

---

## Changelog — v1.22.0 (2026-12-26)

Add to rank tracker from Search Console and Bing (owner, 2026-12-26). The
Queries half of "Search Console row actions, account-backed" (#67), and the
same on Bing Webmaster Tools' keywords.

- **A fourth icon** on each query row (`src/lib/gsc-inject.js`,
  `src/content/row-track.js`). A note at the foot of the page says where the
  query went, asks which tracker, or says what is missing.
- **The right site's tracker** (`src/lib/row-track-service.js`). The site is
  read from the report's own address and the keyword always goes with a
  tracker's id: `POST /api/v1/keywords` without one takes the account's only
  tracker in a country, which can be another site's. A tracker for a related
  site (a subdomain, or the domain above) is offered, never assumed.
- **Its own yes** (`rowKeywords`, `src/lib/consent.js`) at the first click,
  with a switch on Your data.
- **Tests**: `row-track`, and steps in `tests/e2e/query-filters.spec.mjs`.
- No website change: the route, the tracker list and both key scopes exist.
  No manifest permission, host or match change.

---

## Changelog — v1.21.0 (2026-12-26)

Query filters and Copy query (owner, 2026-12-26). Rank trackers put a number
and a colon before the searches they send ("17536: rank tracking for local web
search"), and those queries fill a Search Console report. 1.20.0 was
seobw-extension#209's number, which shipped as 1.23.0; the release planned as 1.21.0 (citations,
complete) takes the next free minor.

- **Query filters** (`src/lib/gsc-filters.js`) on the Performance report: bot
  queries, long queries (7, 8 or 10 words and up), comparisons, buying,
  questions, and saved regexes, each to show or hide. The filter goes in the
  report's own address: `query=~regex` matches, `query=_regex` doesn't.
- **Leave out bot queries** is written into each pattern, since Search
  Console's RE2 has no lookahead.
- **Copy query** on each row (`src/lib/copy-text.js`), with no clipboard
  permission.
- **Bing keyword icons** (`src/content/bing-queries.js`): open on Bing, open in
  a private window, copy, on Webmaster Tools' Search Performance page. Off
  until turned on in Settings. Chrome package only.
- **bing.com is shared** (`src/lib/bing-access.js`): turning off Bing AI files
  or the icons gives the access back only when the other is off too.
- **Tests**: `gsc-filters`, `bing-queries`, and
  `tests/e2e/query-filters.spec.mjs` in a real browser.
- No manifest permission, host or match change. Nothing new is sent.

---

## Changelog — v1.19.0 (2026-12-23)

Save Bing AI files to your account. Bing Webmaster Tools' AI Performance page
says how often Copilot and Bing's AI answers cite a site, and only lets a
person download it. This release saves that file to the AI Search page with
one click. It merges after the feature opens to every account on
seobandwagon.com; if the number is taken by then, it takes the next free minor
and the planned releases move up.

- **Settings › Bing AI Performance**: off until its button is clicked, which
  asks the browser for bing.com and records the yes (`src/lib/bing-access.js`,
  flow `bingAiFiles` in `src/lib/consent.js`). Turning it off gives bing.com
  back, unless all sites are allowed. The Your data switch does the same.
- **The panel** (`src/content/bing-ai.js`): after the person's own click on
  Download or Download all, one row per file with its site, a choice of dates
  for the two files that carry none, Save, and the site's answer. It reads the
  file the page already made and leaves the download alone.
- **The send**: one `POST /api/v1/bing/ai-reports` per click, from the worker,
  with the key and the yes checked then (`src/lib/bing-files-service.js`).
- **Tests**: `bing-files`, `bing-files-service`, `bing-access`,
  `options-bing-ai`, `bing-ai-panel`, and `tests/e2e/bing-ai.spec.mjs` in a
  real browser with a made-up page at Bing's address.
- Chrome package only. No manifest permission, host or content script changes.
- **An account that changes during a save** (2026-12-24): a file the site took
  before the key changed reads "This file went to the account that was
  connected when you pressed Save. This browser is now connected to another
  account.", where it said the file was not saved.
- **No cookies on any call to seobandwagon.com** (2026-12-24): `sbwFetch`
  sends `credentials: 'omit'`. The site reads a signed-in browser's cookie
  when a key is refused, so the key stays the only thing that says whose
  request it is. Nothing relied on a cookie.
- **Your data in the Edge and Firefox packages** (2026-12-24): "Bing AI files
  you save" is left out of what the site keeps (`keptRows()`), as its switch
  already was, since those packages can't save one.

---

## Changelog — v1.18.1 (2026-12-15)

Registration records are kept for good. seobandwagon.com keeps each domain's
registration record and every change to it, for a domain intelligence product
(owner, 2026-12-15: "So keep it as long as possible and we will use it to build
our domain intelligence product"), where 1.18.0's Your data said up to 7 days.

- **Your data**: the Registration lookups row now reads "Each domain’s public
  registration record is kept, with every change to it, to answer later
  lookups and to build a history of the domain. Who asked is not kept."
  (`src/lib/your-data.js`). The click row, what is sent and when are 1.18.0's.
- **A refused key**: the site's lookup now answers only an account (owner,
  2026-12-16: "Can we restrict it to signed in users and extension
  installs?"), so a revoked key gets a 401. The section says "Your key was
  refused. Reconnect in Settings to look up this domain’s registration." with
  no button, where it said it couldn't reach seobandwagon.com; the 401 marks
  the key invalid as any other call's does.

## Changelog — v1.18.0 (2026-12-14)

A domain's registration, in the popup. SEO Bandwagon now looks registrations
up itself (RDAP, then WHOIS on port 43) instead of buying them from
DataForSEO, and the extension shows them.

- **The section** (`src/popup/registration.js`, `SBWRegistrationUI`):
  REGISTRATION under All checks, after Structured Data (falling back to
  Technical), before Link Check. A tab with no domain (localhost, an IP
  address, a browser page) gets none.
- **On a click only, with an account.** Look up registration sends the
  tab's host minus `www.` (`SBWRegistration.hostFor`) to `GET
  /api/whois/:domain` (`SBW.whois`); the site finds the registered domain.
  No account: a line saying to connect one, no button, nothing sent.
- **What it shows**: registrar, registered (with the age), expires, updated,
  name servers, status codes and the source (RDAP or WHOIS). A field the
  registry did not give reads "Not given"; updated, name servers and status
  are left out when absent, which is how the site's answer before its
  change reads (registrar, created, expires, age). Not registered, no
  record, a rate limit and no answer each have their own line; the last
  three offer Try again.
- **The model** (`src/lib/registration.js`, pure): both answer shapes, and
  every line of copy the section shows.
- **`sbwFetch(..., { checksKey: false })`**: the whois route is public and
  does not read the key, so its 200 no longer marks a revoked key valid.
- **Your data**: a click row and a kept row (each record up to 7 days,
  without who asked).
- **Sent:** the open tab's domain, to seobandwagon.com, on the click.

## Changelog — v1.17.0 (2026-12-05)

A rank tracker search in a private window. seobandwagon.com's rank tracker
is getting an icon on each keyword that opens it in a private window, which
a web page can't do; the extension opens it for the site.

- **The message.** `{ type: 'openPrivateSearch', engine: 'google' | 'bing',
  query, gl?, hl? }`, by ID over `externally_connectable` (seobandwagon.com
  only) or through the Connect bridge, both answered by `answerSiteMessage`.
- **The address** (`src/lib/private-search.js`, `SBWPrivateSearch`), built
  from those fields alone, never from an address the site sends: Google
  `https://www.google.com/search?q=…&gl=…&hl=…&pws=0`, Bing
  `https://www.bing.com/search?q=…&cc=…&setlang=…`. The query is trimmed and
  must be 1 to 400 characters, the engine exactly `google` or `bing`; else
  `{ ok: false }` and no window. `gl` is kept only as two lower-case letters
  and `hl` only as a language tag (`en`, `pt-BR`, `zh-Hant`).
- **The window.** `{ ok: true, incognito: true }` once it opens private.
  When the browser refuses (Firefox without "Run in Private Windows",
  Incognito turned off by policy), the search opens in a normal window and
  the answer is `{ ok: true, incognito: false, privateSwitches }`, the
  switch's words for the site to show. Chrome opens the private window for
  an extension not allowed in Incognito and hands back no window; that
  counts as private, as it did for Search Console. Search Console's private
  icon now goes through the same function (`openPrivateWindow`), and its
  address (`gscSearchUrl`: `q`, `gl`, `pws=0`) is built by the same module,
  unchanged.
- **The bridge** runs on `/dashboard/rank-tracker*` as well as the API keys
  and welcome pages, so the Edge and Firefox packages reach the worker from
  the rank tracker. Same host as the host permission: install warnings
  unchanged.
- **Sent:** nothing to SEO Bandwagon, and no request by the extension; the
  search is the window's, opened by the person's click.
- **Tests:** `tests/unit/private-search.test.js` (the addresses, what a
  request must carry, the window and its fallback, the worker's branches);
  `tests/e2e/edge-bridge.spec.mjs` (the marker on the rank tracker, refused
  requests, and Bing's address opened in a private window through the
  bridge, every request aborted).
- **Store text.** `CHROMEWEBSTORE.md`: the bridge's content-script row and
  the Version History row; `docs/CWS-LISTING.md` §3 (the bridge's
  paragraph), §5 (no answer changes) and §6. The dashboard steps are the
  owner's.

## Changelog — v1.16.0 (2026-12-05)

Save results: the whole results page, in place of one site's position. A
person opens a Google web results page, clicks Save, and after the first
Save's own yes the page, or the pages they added with Collect, go to their
free account. Owner, 2026-12-05: "Why would we only save the one result? Just
save the entire page of results. Get all the data you can." It supersedes
1.15.0's one-site reading and the 1.6.0 line that kept results on the
device, which the owner's ruling of 2026-12-05 replaces.

- **The button.** "Save page 1", or "Save pages 1 to N" for N pages open or
  added (up to 10), in the results panel, on Google's all-results page and
  its Web filter and not on Images, News or Shopping. It shows with "Your
  sites" empty: that list is only an optional highlight.
- **Your sites from the account.** The "Your site" marks include the
  account's own sites, the domains its rank tracker tracks, read from the
  `/v1/me` answer the extension already caches (`sites`, new on the website
  in keepkalm/platform#674). The worker refreshes it at most every 10
  minutes for an open results page (`accountSites`), with the key alone;
  Options lists them, and the typed list is for other sites.
- **What goes** (`POST /api/v1/serp/pages`): every organic result (page,
  position, exact overall position, address, domain, title, snippet, date,
  site name, display address, breadcrumb, rating, type), the ads (top or
  bottom, order, advertiser domain, display address, headline, description),
  the map pack (order, name, place id, rating, review count, category,
  website, sponsored), the AI Overview's text and sources, People also ask,
  related searches, the featured snippet's source, which other blocks
  appeared, and the context (query as typed, country and language, host,
  page language, the place Google listed and how it found it, signed in to
  Google or not, result stats, which pages and when each was read, the
  extension and record version). Never the page's HTML, never the Google
  name, email or photo, never a page not opened or added, never a request to
  Google.
- **Consent.** The `rankReading` flow stays, at version 2 with new words, so
  everyone is asked again on the first Save; Not now sends nothing.
- **Tracked sites.** The server writes the positions of the account's own
  tracked sites to its rank tracker from the account's trackers; the panel
  says per tracked site what happened and offers "Add to my keywords" when
  the tracker does not follow the search, then Save again.
- **Words.** "Saved N results from page 1."; "This page was already saved.";
  "Connect free to save results." signed out; "Saving results is not
  available on SEO Bandwagon yet. Nothing was saved." when the route is
  missing.
- **Kept.** Until the account is deleted, never sold, never used to train an
  AI model, used combined across accounts, without who saved them, to
  improve SEO Bandwagon's ranking data.
- **Store text.** `docs/CWS-LISTING.md` §2 (SAVE RESULTS, PRIVACY, four small
  cuts for the keyword caps), §4 (995 of 1,000 characters), §5 and §6, and
  the `CHROMEWEBSTORE.md` Version History row; the dashboard steps are the
  owner's.
- **Not changed:** no permission, host or manifest match.

## Changelog — v1.15.3 (2026-12-01)

Report a problem from Settings. A user's error report now reaches this
repository's issues by one route the extension gives them (owner, 2026-12-01:
"I also want user error reports to go to issues here"; of the two readings
offered, "a report the user sends", not errors sent automatically).

- **Settings → Report a problem** (the last section) shows the lines a report
  starts with, then opens the bug form (`.github/ISSUE_TEMPLATE/bug.yml`) with
  them filled in: the version, the browser's own version line, and the last 3
  errors the extension hit. The person describes what happened on GitHub and
  submits there. No GitHub account: a link to seobandwagon.com/contact.
- **What is recorded** (`src/lib/problem-report.js`): an error no code caught
  and a promise nobody caught, in the extension's own pages and the worker.
  No script that runs inside a web page loads the recorder. A key, an email
  address and any web address are replaced before it is stored; a stack keeps
  only the extension's own files. Kept in `chrome.storage.local`, newest
  first, at most 3; the same error repeating takes one place.
- **Nothing leaves before the click.** The click puts those lines in the
  form's address on github.com. Unticked, the errors stay out; **Forget these
  errors** removes them. Nothing goes to seobandwagon.com.
- **About** in the popup links to the section; it linked to GitHub's issue
  chooser with nothing filled in. **Your data** lists the recorded errors
  under what stays on the device and the form under the pages the extension
  opens.
- Not covered: an error inside a content script on a page (the analyzer, the
  Google overlay, Search Console), and an error a `catch` already handled.
  Automatic reports, with no click, would need a route on the site, their own
  yes and a change to the store's answers; not built.
- Tests: `tests/unit/problem-report.test.js`, `problem-report-pages.test.js`,
  and `tests/e2e/report-problem.spec.mjs` in Chromium (every PR).

The same day the five open issues were evaluated and closed at the owner's
request ("I want these evaluated and closed"): #67 and #69 to #71 are not
built and stay on the road ahead, which is where they are tracked; #75's
remaining settings were turned on, the repository being public (a rule on
`main`: a pull request, the `Unit tests` check, squash only; secret scanning
with push protection; CodeQL; Dependabot security updates).

## Changelog — v1.15.2 (2026-11-30)

The store name and summary lead with rank tracking. The manifest `name` is
"SEO Rank Tracker and On-Page SEO Audit" (it was "SEO Bandwagon"), and the
`description` and the listing's opening paragraph name the rank reading first
and the on-page audit second. No code changes; the popup, Settings and every
screen still say SEO Bandwagon. Why: the store search for "seo" put the
listing 179th of 190 on 2026-11-30, and rank tracking phrases carry more
searches than checker phrases (owner, 2026-11-30). 1.15.1 is taken by #180.

## Changelog — v1.15.1 (2026-11-30)

The extension itself never requests a Google search address. From the review
of 2026-11-30 (the section of that name above; the rules as read that day are
in the vault, `03_Wiki/Extension_Review_2026-11-30.md`). Link Check, Hreflang
and Rendering fetch from the worker and took any address, so a page's link to
a Google search was requested by the checker, and "View as" named a tab and no
site, so a tab set to another User-Agent and then taken to Google sent it
there. No screen offered either on a results page; nothing else stopped them.

- **One fetch, behind a check** (`src/background/service-worker.js`):
  `ownFetch(url, init)` is the worker's only `fetch`. It refuses a Google
  search address (`SBWLinkCheck.isGoogleSearch`, `src/lib/link-check.js`:
  `/search`, `/url`, `/goto`, `/imgres`, `/aclk` and `/sorry` on
  `google.<tld>` and `www.google.<tld>`, and any `google.<tld>` host's address
  carrying `q`, `dq`, `as_q`, `oq`, `query` or `search_query`) and waits for
  the rule below before it sends anything. `probeLink`,
  `fetchHreflangAlternate` and the `fetchRawHtml` handler go through it.
- **Link Check**: `isUncheckable` is a store page or a Google search address,
  so the runner files the link as `uncheckable` without calling the probe; the
  group's note says why for both. A Maps listing (`/maps/place/…`) or a
  listing by `cid` is a page, not a search, and is checked like any link.
- **The hop a fetch can't see** (`src/lib/serp-page-check.js`):
  `googleSearchBlockRule()`, session rule 4800, priority 3, blocks requests
  with no tab (`tabIds: [-1]`, `xmlhttprequest` and `other`) to those paths.
  The worker puts it in place as it starts (`googleBlockReady`). A link that
  redirects to a Google search fails on that hop like any dropped connection,
  so `createRedirectWatch` keeps which of the worker's own requests a
  redirect took there, fed by a second `webRequest.onBeforeRedirect` listener
  (`xmlhttprequest`, behind the all-sites gate), and `probeLink` answers
  `uncheckable` for it. A failed check that was not such a hop waits 40 ms
  for a hop still on its way, then reads as before.
- **"View as"** (`src/lib/ua-switch.js`): `googleAllowRule()`, session rule
  4799, priority 2, an `allow` rule for the same resource types matching every
  Google host by pattern, for every tab. Chrome applies a `modifyHeaders` rule
  only when its priority is higher than every matching `allow` rule's (its
  declarativeNetRequest reference, "Before request headers are sent", read
  2026-11-30), so a tab's User-Agent rule, priority 1, never applies there;
  the block rule above, priority 3, still wins for the worker's own requests.
  The worker adds it as it starts, and `rulesFor(tabId, ua)` returns it with
  the tab's rule so the two go in in one call. It stays when a tab goes back
  to Default: by itself it changes nothing.
- **Caught by the commit's security review, before the merge:** as first
  corrected, that allow rule had no tab condition. An allow rule outranks
  every lower-priority rule of the extension, and its pattern also matches
  names that are this computer (`google.lvh.me`, `google.nip.io`,
  `google.lan`), so during Analyze on Google it would have outranked
  `localBlockRules` (priority 1) for the worker's own request to such a name.
  It is for tabs only now (`excludedTabIds: [-1]`), so it never meets a
  request with no tab; a unit test holds that, and the end-to-end spec asks
  Chrome's matcher about those three names with the local guard in place.
- **Caught by CI before the merge:** the first build numbered that rule from
  the tab's id (400000000 + the id). A tab id on the Linux runner was large
  enough for the sum to pass 2^31 - 1; Chrome refused the rule ("expected
  integer, found number") and "View as" failed there, where on macOS, with
  small tab ids, every test had passed. Hence one rule with one id. Both test
  files now hold every rule id to what Chrome takes, and the end-to-end spec
  sets "View as" for a tab id of 2^31 - 1 - 900000.
- **Rendering**: "A Google search page is never fetched, so there is no raw
  HTML to compare." for the one case it can meet, a Google page that carries a
  search.
- **Tests**: `tests/unit/google-guard.test.js` (what a search address is, the
  block rule against the same table, the redirect watch, the two "View as"
  rules, and a scan of the shipped files: four call `fetch`, the worker once,
  inside `ownFetch`, after the check); the runner's own test for a search link
  and a Maps listing on one page. `tests/e2e/google-guard.spec.mjs`, in a real
  Chromium with every host but a local server unreachable: the block rule is
  in place and Chrome's matcher (`testMatchOutcome`) gives it for the worker's
  request to a search address and gives nothing for a tab's own search; a
  search address and a link that redirects to one, in one hop or two, read
  `uncheckable`; a redirect elsewhere, a dead link and a 404 read as before;
  with "View as" on, the local server sees Googlebot, and the matcher gives
  the rewrite for any other site and the allow rule for a Google host.
- **Not changed**: no permission, host or data flow, and nothing a person
  sees on Google. Analyze on Google already refused Google's own pages
  (`fetchable`); its requests now meet the block rule on a redirect too. The
  AI Overview study's Search and the Search Console row actions open a search
  in a tab on a click: a tab's request, outside this rule, as the review says.

## Changelog — v1.15.0 (2026-11-29)

Save a rank reading: the extension's half of the free live rank check. A
person opens a Google results page by hand, lists their site in Options, and
saves where it stands, on a click and after its own yes. The website's route
is a sibling PR in keepkalm/platform; the two merge in either order (the group
says "not available on SEO Bandwagon yet" while the route is missing).

- **The Rank reading group** (`src/overlay/serp-overlay.js`, the words and the
  numbers in `src/lib/serp-reading.js`): shown when "Your sites" has an entry;
  one row for each listed site with a button, "Save #N for <site>" when the
  site is on the pages covered, "Save: <site> not in pages 1 to N" ("page 1"
  for one page) when it is not.
  - The position is `Absolute position` from Collect, never recounted:
    the worker's new `peek` op (`serpCollectHandle`) adds the open page to the
    pages added so far and combines them without storing anything. Page 1 alone
    counts. If an earlier page was skipped the position is not exact, so no
    save is offered and the group says "Add page 1 to save a reading, so the
    position is exact." A "not in pages 1 to N" claim needs every page from 1
    to N, and every result's site readable, or it is not offered either.
  - The address sent is the ranking page's own, and only on the listed site;
    null when Google hid the page behind a redirect (`urlResolved: false`).
  - A search with an operator (`site:`) is no keyword: "cannot be saved as a
    reading".
- **A site that is absent says so.** "<site> is not in these N results" in the
  group and in the popup (`serpStatus` gains `ownAbsent`; `featuresHtml` prints
  the first three), where the popup printed nothing for it before.
- **Consent.** A new flow, `rankReading` (`src/lib/consent.js`): its own yes,
  version 1, Firefox's `searchTerms` and `websiteContent`, no switch beside it.
  Asked in the group's disclosure on first Save (the worker's `serpReadingAccept`
  for a trusted click) or by "Save rank readings to my account" in Options
  (card `#rank-reading`); withdrawn there ("Stop saving rank readings"); a row
  on Your data with its words, and a "Rank readings you save" row for what the
  site keeps. The disclosure's words are `SBWSerpReading.DISCLOSURE`, and a
  test keeps them the same as the consent table's.
- **The send.** `SBW.saveReading` (`src/lib/api.js`) short-circuits with no key.
  `src/lib/serp-reading-service.js` (worker): no key, no yes, nothing sent; the
  body is cleaned by `SBWSerpReading.body()` to exactly `keyword`, `gl`, `hl`
  (left out when unknown), `domain`, `found`, `position`, `url`, `pages`,
  `capturedAt`, `placeName`, `signedInToGoogle`, so a title or snippet cannot
  ride along; one POST, once, per click; an answer for another account is
  dropped. `placeName` is Google's footer location line or the place of a
  location chosen in the extension; `signedInToGoogle` is read from the account
  button without its name or address.
- **Every answer is read** (the route as the website built it, vault
  `Active_Sprint_Log` 2026-11-29): 201 `saved`; 200 `replaced` ("Saved again:
  today's earlier reading is replaced") or `kept` ("a newer reading for this
  search is already saved for today"); 409 `no_tracker` ("Add the site on your
  dashboard") or `not_tracked`, which names the tracker and offers "Add to my
  keywords" to it (the keyword strip's own add flow and consent) and then Save
  again (the group never resends by itself); 403 "Reconnect to save readings";
  400, 429 (30 a minute), 401, 503 and offline each have words; 404 "not
  available on SEO Bandwagon yet", never an error page. The site takes a page
  read in the last 7 days, so an older one says "Add it again"; the site must be
  one of the account's trackers in that market, by its exact host.
- **Policy.** The extension adds nothing automatic: a person opens each page
  and adds each page by hand, nothing fetches Google, and the only message
  sent without a click is whether a reading could be saved (read from
  storage, nothing leaves the browser). No test queries Google.
- **Store.** `CHROMEWEBSTORE.md`: the Data Collection table and its road row,
  the Version History row and Submission F's texts (one answer changes:
  Location, for the place name); `docs/CWS-LISTING.md` §5. Not submitted:
  that is the owner's step, after `seobandwagon.com/privacy` says it.
- **Tests.** `tests/unit/serp-reading.test.js` (the plan, the body, every
  answer, the page readers, the words), `tests/unit/serp-reading-overlay.test.js`
  (the group, the click rules, the consent flow, every answer, the popup line),
  `tests/e2e/serp-reading.spec.mjs` (a real browser, saved Google pages, a
  stubbed site), and additions to the consent, API and Your data tests.
- No permission, host or content-script match changes; the overlay's content
  script gains one library.

## Changelog — v1.14.0 (2026-11-17)

The first run, the eight items above: the popup explains itself to someone
who has never seen it. Extension only: nothing new is sent, no permission,
host or content script changes, and the install warnings are the same
(measured below). The owner approved the plan and its six calls on
2026-11-17 ("Approved").

- **The first screen** (`src/lib/first-screen.js`, pure, from the score's own
  checks so it can't disagree with the score):
  - The ring shows the score and `GRADE` with its letter, then "N of M checks
    passed", where M counts the checks that apply to the page (18 on most; a
    page with no images has 17) and, beside it, how many don't apply: a
    check that doesn't apply costs no points but didn't pass either (owner's
    call 1). Under the ring, one line: "An on-page checklist: 100 minus the
    points the issues cost. It doesn't measure or predict rankings."
  - Each sub-score has a line naming its checks, read from `CHECKS` (Meta:
    title, description, canonical, structured data, duplicate tags, Open
    Graph; Content: H1, words, reading level, language; Links: images
    without alt, internal links; Tech: indexable, HTTPS, viewport, mixed
    content, DOM nodes, charset).
  - **The top 3 problems**, worst first: noindex first (it keeps the page out
    of search, flagged so), then the points each costs, ties in the
    checklist's order. Each row: the issue, why it matters, what to change,
    and its points. "All N issues" opens the rest in the same order; **Copy
    issues** copies them all as plain text (the address, score, grade and
    checks line, then each issue with "Why it matters" and "What to change").
  - **Why lines:** each of the 26 issue labels in `ISSUES`
    (`lib/content-analysis.js`) has a `why`, which `fixFor()` returns, so the
    new tab and page-checks panel can show it too (they show what they showed
    before). The lines that gave only a count ("1,234 words on the page") now
    say what to change too. `tests/unit/first-screen.test.js` fails on a line
    that names rankings, positions, traffic or visibility, says "fix", or
    spells British.
- **All checks:** one folded section holds every other section (Page Meta,
  Core Web Vitals, Headings, Links & Images, Content, Tech Stack, Technical)
  and the five checks panels, which mount into it where they always went
  (Indexability after Page Meta, and so on; Link Check last). A row of links
  inside it jumps to each section, read from what mounted. A section inside
  stays folded until it is opened itself (the shared sheet opens every
  `.section-content` under an open `.section`, so nested ones are folded by
  a rule of their own).
- **"+ Add as outlet" and the tools links** moved from above the score to a
  row under Copy JSON, Export and Clear (owner's call 2). Link Building's side
  panel keeps its "+ Add current tab as outlet".
- **The first-run guide** (`src/lib/first-run.js`, `src/popup/guide.js`): the
  worker marks it pending on `onInstalled` with reason `install` only (owner's
  call 3: people updating get 1.15.0's welcome page instead), in every build.
  The popup shows it at the top of the ANALYSIS tab, above the analysis
  rather than over it: what the score is, where the checks are, what a free
  account adds, and that nothing needs one. "Got it" stores that it was seen;
  About & credits has "Show the first-run guide". Buttons: Got it, Your data,
  Connect an account (Settings).
- **Your data** (`src/your-data/your-data.html`, the facts in
  `src/lib/your-data.js`): on this device (the analysis, the last 500
  analyses in up to 8 MB, proof screenshots, the pages the checks read
  without cookies, figures already looked up); what is sent, when and to
  whom, one row per flow in `consent.js` with `sends` and `why` in its own
  words and its switch, then the sends a click makes (filing a citation,
  adding an outlet, the account key) and the two pages the extension opens;
  what seobandwagon.com keeps and for how long, from seobandwagon.com/privacy
  (last updated November 16, 2026): saved analyses until you ask us to delete
  them at info@seobandwagon.com (owner's call 6; the site deletes none on its
  own), result addresses and search words with their figures for 30 days
  without who asked; and what the browser syncs: the account key and the API
  address, the only two values the extension writes to `storage.sync` (a
  test reads every `storage.sync.set` in `extension/`). The switches are the
  real ones: "Send analyses" writes `dataCollection`, each other flow's
  switch calls `SBWConsent.accept` or `withdraw` right under its words, and
  each status line is `SBWConsent.check()`, what every send asks first.
  Linked from the popup footer (YOUR DATA), Settings (Preferences), the guide
  and About & credits. The footer's About & credits button reads "About" so
  the links stay on one line in the popup's 500 px; the panel keeps its name.
- **Also:** "Not scored: no English text recognized" (was "recognised").
  `your_data` joins the `utm_campaign` surfaces, for the Your data page's
  link to the privacy policy.
- **Tests:** `tests/unit/first-screen.test.js` (the order, the checks line,
  the covers lines, the copied text, the guide, and every why line against
  the ranking-claim, "fix" and British patterns), `tests/unit/your-data.test.js`
  (a row per flow, each with its switch, the kept periods, the sync keys, no
  browser named), and the popup on the saved pages in
  `tests/unit/saved-pages.test.js`. `tests/e2e/first-run.spec.mjs`, offline
  in Chromium: a fresh install marks the guide, the popup shows it once and
  About reopens it; a saved page analyzed in the browser draws the first
  screen from that analysis and Copy issues writes its text; on Your data,
  keyword data's switch makes `SBWConsent.check('keywordData')` answer `ok`
  and then `not_accepted`, and "Send analyses" off makes `captureSync`
  `category_off` and `SBW.isDataCollectionEnabled()` false, which the popup's
  own switch then shows; neither page makes a request.
- **Measured:** `getPermissionWarningsByManifest` in Playwright's Chromium
  156.0.8078.4 on 1.13.10's and 1.14.0's packaged manifests (each built with
  `npm run zip`): Chrome's four, "Read and change your data on
  search.google.com, seobandwagon.com, and www.google.com", "Replace the page
  you see when opening a new tab", "Read your browsing history", "Manage your
  apps, extensions, and themes", for both; Edge's two, the first and the
  third, for both. Each packaged manifest differs from 1.13.10's only in
  `version` and `version_name`. `npm run lint:firefox`: 0 errors, 65
  warnings, as 1.13.10 (the new pages build their nodes with DOM calls, not
  `innerHTML`).
- **Store text:** the reviewer notes (`docs/CWS-LISTING.md` §7) say where the
  checks panels are now; paste-ready in `CHROMEWEBSTORE.md` under "Submission
  F's texts". The description (§2) is unchanged until submission F is cut, so
  the description the owner pastes to fix the live listing describes what the
  store serves (owner's call 4).

## Changelog — v1.13.10 (2026-11-16)

Firefox's package and one panel opener, the three items above. Nothing a
Chrome or Edge user sees changes: each packaged manifest differs from
1.13.9's only in `version` and `version_name`, and the install warnings are
the same (measured below). Nothing goes to addons.mozilla.org (AMO): Firefox
launches with "Later" (planned as 2.0.0 until 2026-12-26), behind its gate.

- **The Firefox package** (`npm run zip -- --target firefox`,
  `scripts/targets/firefox.mjs`; Mozilla's pages and Firefox's own source
  read 2026-11-16):
  - **Background.** Firefox doesn't run `background.service_worker` (MDN,
    "background"; bug 1573659) and loads `background.scripts` as one page,
    in order. The page has no `importScripts`, so `background.scripts` is
    the 41 files the worker imports, in its order, then the worker, read
    from the worker's own `importScripts` calls (a library added there
    reaches Firefox too), and the worker skips its calls where
    `importScripts` isn't a function. `service_worker` is left out of the
    Firefox manifest (`web-ext lint`: BACKGROUND_SERVICE_WORKER_IGNORED).
    `check:zip` fails a Firefox package whose page misses a file the worker
    imports.
  - **`browser_specific_settings.gecko`:** `id`
    `seo-bandwagon@seobandwagon.com` (Manifest V3 needs our own; AMO fixes it
    at the first signing, not done yet), `strict_min_version` 140.0
    (Firefox's own data-collection consent, desktop 140), and
    `data_collection_permissions` with `required: ["none"]` and, as
    `optional`, the four categories `src/lib/consent.js`'s flows ask Firefox
    for: `browsingActivity`, `websiteContent`, `searchTerms`,
    `technicalAndInteraction` (Extension Workshop: an extension that collects
    only optional data declares `required: ["none"]`).
  - **Every Google domain:** the 187 that Google lists at
    `https://www.google.com/supported_domains` (fetched 2026-11-16;
    `scripts/targets/google-domains.mjs`) join `host_permissions`. Firefox
    updates a Manifest V3 extension without granting host permissions the
    update adds (bug 1893232, open: "in MV3 the extension is updated without
    adding the requested host permission"), so a Google domain the overlay
    learns later must be in the first manifest a Firefox user installs.
    Firefox from 127 shows `host_permissions` in the install prompt. The
    results overlay still runs on its thirty (the content scripts are
    Chrome's).
  - **Left out:** `key`, the new-tab override, `management` and the optional
    `topSites` and `search` (as on Edge, all for the Neon new tab);
    `sidePanel` and `offscreen`, which Firefox doesn't have (`web-ext lint`:
    "Invalid permissions"; the code checks for `chrome.sidePanel`, and the
    background page reads Analyze's pages with its own DOMParser);
    `src/newtab/`.
  - **Shortcut:** Alt+Shift+S, Control+Shift+S on a Mac. Ctrl+Shift+S,
    Command+Shift+S on a Mac, is Firefox's Screenshot (`key_screenshot`,
    "accel,shift" and S, in Firefox's `browser-sets.inc.xhtml` at
    `828de2c6`); neither pair is in that keyset or DevTools'.
  - **`browser.js` values:** Firefox and Firefox Browser Add-ons; no store,
    review or theme link until a listing exists; "Private Windows" and "Run
    in Private Windows", the words of about:addons' setting
    (`aboutAddons.ftl`); as store hosts, the eleven of Firefox's
    `extensions.webextensions.restrictedDomains`, which no extension may
    read; `utm_source=firefox_extension`; "Connect extension"; no new tab,
    welcome tab or uninstall survey. Firefox's shortcuts page is in
    about:addons, which `tabs.create` may not open (MDN), so the Firefox
    build has no `shortcutsUrl` and the two "Change shortcut" buttons call
    `SBWShortcut.openSettings()`, which asks Firefox to open it
    (`commands.openShortcutSettings`, Firefox 137) and opens Chrome's and
    Edge's address as before.
  - **Comments kept:** the target sets `keepComments`, the same as
    `KEEP_COMMENTS=1`, so every file but the manifest, `browser.js` and the
    pages is the source byte for byte (`tests/unit/firefox-target.test.js`):
    AMO counts a comment-stripped build as machine-generated and would ask
    for the source.
- **`web-ext lint` in CI** (`npm run lint:firefox`, `scripts/lint-firefox.mjs`;
  `web-ext` 10.8.0, pinned, in devDependencies). It builds the package,
  unpacks it and lints that folder; a lint error fails the step. Checked: a
  package without its add-on ID, or missing a background file, exits 1
  (ADDON_ID_REQUIRED, MANIFEST_BACKGROUND_FILE_NOT_FOUND). Today: 0 errors,
  65 warnings, 60 assignments to `innerHTML` or `outerHTML` in the popup and
  side panel, 4 calls to Chrome-only APIs the code checks for first
  (`sidePanel.setPanelBehavior`, `offscreen.createDocument`,
  `offscreen.closeDocument` twice), and KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION:
  with no `gecko_android` the package is for desktop Firefox, but the linter
  measures Android against `strict_min_version` 140, below the 142 that
  Firefox for Android reads `data_collection_permissions` from.
- **`openPanel()`** (`src/lib/panels.js`, `SBWPanels`). Each panel opens
  the other: Citations' "Page checks →" had its own code, which awaited
  `tabs.query()`, then `setOptions()`, before `open()`; the checks panel's
  "Citations & link building →" went through `sbw-data.js`, which awaited
  `setOptions()`. Both call `openPanel()` now, which calls `setOptions()`
  then `open()` in the click's own task and returns their result; Citations
  keeps the tab in front as it changes (`tabs.onActivated`) so the click
  needs no query. Measured in Chromium 156.0.8078.4: `open()` after awaiting
  `tabs.query()` or 1 s still opened, after 6 s it was refused ("may only be
  called in response to a user gesture"), so 1.13.9's panels opened in
  Chrome; Firefox's `sidebarAction.open()` loses the click at the first
  await (MDN, "User actions"), which is what Firefox's sidebar needs.
  `tests/e2e/panels.spec.mjs` (CI's offline e2e) clicks each button and
  reads the side panel document Chromium then has open
  (`runtime.getContexts`, which reports a side panel's `tabId` as -1).
- **Measured for Chrome and Edge:** the packaged manifests differ from
  1.13.9's only in `version` and `version_name`; `getPermissionWarningsByManifest`
  (Playwright's Chromium 156.0.8078.4) gives the same for both versions:
  Chrome's four, "Read and change your data on search.google.com,
  seobandwagon.com, and www.google.com", "Replace the page you see when
  opening a new tab", "Read your browsing history", "Manage your apps,
  extensions, and themes"; Edge's two, the first and the third. Store text:
  none to change.
- **Not in 1.13.10:** Firefox's sidebar (`sidebar_action`) and consent
  prompts, and the Firefox gate's `web-ext run` smoke test, all of "Later". The
  gate wasn't run: the package has no sidebar yet, so its sidebar surface
  can't pass before that wiring. Release doesn't attach the Firefox zip,
  since its notes are public and no copy names Firefox until it is live.

## Changelog — v1.13.9 (2026-11-16)

Check NAP reads the listing, not the directory it is on. Found on
2026-11-16 while recording the website's product tour: on SEO Bandwagon's
MapQuest listing (`https://www.mapquest.com/us/washington/seo-bandwagon-282884477`),
1.13.5 to 1.13.8 read the business as "MapQuest, 4235 Redwood Ave., Marina
Del Rey, CA, 90066", no phone, and scored it 19% against the business's
record: name 8%, address 23%, phone not found.

- **The cause.** MapQuest's page carries three JSON-LD blocks: its own
  Organization (with its head office's address and no phone), its WebSite,
  then the listing's LocalBusiness (SEO Bandwagon, 107 Spring Street,
  Seattle, +18665354736). `listingNode` took the first business node with an
  address or a phone, on 1.10.3's assumption that a directory's own node has
  neither, so MapQuest's Organization won.
- **Now** (`src/lib/nap-extract.js`): a business node is the directory's own
  when its `url` or `@id` is the site's home page
  (`https://www.mapquest.com/`, `…/#organization`) or its name is the site's
  name (its WebSite node's name, or `og:site_name`), and such nodes are
  passed over for the listing's. When every business node looks like the
  site itself, as on a business's own website, the pick is the old one: the
  first with an address or a phone.
- **Measured.** The saved MapQuest page through the extractor: 1.13.8 gives
  `MapQuest / 4235 Redwood Ave., Marina Del Rey, CA, 90066 / (no phone)`,
  1.13.9 `SEO Bandwagon / 107 Spring Street, Seattle, WA, 98104 /
  +18665354736`, website `https://seobandwagon.com/` both times (the
  listing's "Visit this location's website" button). Live, the unpacked
  build in Chrome for Testing on that listing, signed in, Check NAP against
  the business's record: 78% match, name, phone and website 100%, the address
  28%, since the listing still has the old Seattle address and the record
  Middletown, DE (a real drift, which 1.13.8 hid behind MapQuest's own).
- **Tests.** `tests/unit/nap.test.js`: MapQuest's three blocks and its
  website button, trimmed; a directory known by its home-page `url` or
  `@id`, or by name through WebSite or `og:site_name`; and a business's own
  website still read from its only Organization.
- No permission, host, content-script or data-use change: the manifest
  changes only `version` and `version_name`, so the install warnings are the
  same four. Store text: none to change.
- **Planned releases moved up one:** Firefox's package and one panel opener
  are 1.13.10.

## Changelog — v1.13.8 (2026-11-16)

The checks panels are right, and Search Console's row icons show without a
reload. Ten items: the audit's checks-panel rows (vault
`Extension_Roadmap_To_2_0_Design`, rows 10 to 19), #158 and #74. No new
data flow and no new install warning.

- **Search Console (#158).** Reproduced first, in Chromium with the extension
  loaded and a stand-in Search Console served at its real addresses
  (`tests/e2e/gsc-icons.spec.mjs`): opened at the overview,
  `/search-console?resource_id=…` (where Search Console opens and the
  extension's own links land), then Performance in the page, the Queries tab
  had no icons; the same from a second Google account's `/u/1/` overview. A
  direct Performance link and a property switch worked. The match
  `…/search-console/*` needs a slash the overview doesn't have, and in-page
  navigation injects nothing. Now:
  - the matches are `https://search.google.com/search-console*` and
    `https://search.google.com/u/*/search-console*`, and the worker follows
    `/u/N/` navigation (`pathContains`);
  - tabs open across an install or update get the runner from the worker on
    `onInstalled` (`src/lib/gsc-tabs.js`). Scripting a tab needs its host:
    `executeScript` answered "Extension manifest must request permission to
    access this host" with the content-script match alone, so
    `https://search.google.com/*` joins `host_permissions`. Install warnings
    measured with `getPermissionWarningsByManifest` (Playwright's
    Chromium), the same four for 1.13.7's manifest and 1.13.8's: "Read and
    change your data on search.google.com, seobandwagon.com, and
    www.google.com", "Replace the page you see when opening a new tab", "Read
    your browsing history", "Manage your apps, extensions, and themes";
  - a runner starts only where no live one is, an orphaned one (its
    extension updated away) stops at its next change, and each runner
    replaces icons another left, so 1.13.7's dead icons are swapped too.
  `chrome.runtime.reload()` unloads an extension loaded with
  `--load-extension` in Playwright's Chromium and never brings it back, so
  the update case is tested with a copy whose Search Console match finds
  nothing and the worker's own install step run on its tabs.
- **Link Check.** The worker's fetch follows redirects, so a moved link read
  OK 200 and the REDIRECT group was always empty: a followed redirect is
  REDIRECT now, its row showing the final URL. 403, 429, LinkedIn's 999 and
  Cloudflare's challenge page (`cf-mitigated`) are BLOCKED, CHECK BY HAND,
  not counted as broken.
- **Indexability.** The panel read the first robots tag's word `noindex`
  only: robots `none`, a `googlebot` meta and X-Robots-Tag `none` read
  INDEXABLE. It reads every robots and googlebot meta now. The worker's
  `webRequest` handlers read a grant flag that started `false` and was set
  when the check answered, so a navigation that woke the worker lost its
  main-frame request and response (UNKNOWN); a gate
  (`SBWPerms.createGrantGate`) holds them until the check answers.
- **Hreflang.** Google reads only ISO 639-1 languages and ISO 3166-1
  alpha-2 regions, in any case (Search Central, read 2026-11-16). The tables
  (183 and 249 codes) decide validity; an invalid tag says why, with the fix
  when known (en-UK: use en-GB; jp: ja); es-419, three-letter codes, EU and
  UN are not ones Google reads. A valid tag in unusual casing is a note, not
  counted in the badge; duplicates compare in any case. After Check return
  tags, an alternate that redirects, or whose robots, googlebot,
  X-Robots-Tag or canonical says it isn't indexed, is flagged.
- **Rendering.** "Hydrated, same content" hid a script rewriting the title,
  canonical or robots meta: those are named and read as a warning (compared
  as the signal means: whitespace, a fragment, case and order don't count).
  After View as, the popup kept the analysis from before the reload; it
  analyzes the page again once the tab has reloaded, Rendering open.
- **Structured data.** Each type follows its Search Central page (read
  2026-11-16), one test per type: Article and Organization have no required
  properties; Product needs a name and one of review, aggregateRating or
  offers; LocalBusiness name and address; Recipe name and image; Video name,
  thumbnailUrl and uploadDate; Review author, itemReviewed and reviewRating;
  AggregateRating ratingValue and ratingCount or reviewCount; JobPosting
  title, description, datePosted, hiringOrganization and jobLocation or
  applicantLocationRequirements. Nested values are checked (an Offer's
  price, a review's author.name and reviewRating.ratingValue, each
  breadcrumb's position, name and item, an event location's address, a job
  location's addressCountry), and typed items nested anywhere as their type;
  what they miss is named by its path. Copy JSON-LD copies a block to paste,
  `@context` and `@type` kept, microdata and RDFa written as JSON-LD.
- **Tools.** One list (`SBWToolLinks.TOOLS`) for the right-click menu, the
  popup's row and the page-checks panel (they had 8, 7 and 5). Search
  Console opens the Domain property (`sc-domain:`, the host without one
  leading `www.`, the website's rule); the URL-prefix property is its own
  tool. Count words & characters reads the selection where the menu was
  opened, frames and text boxes included, and counts words as the analysis
  does, in any language (`src/lib/text-count.js`); it no longer injects the
  analyzer, whose word-count tooltip then followed every selection on the
  page. The tooltip is gone.
- **Shortcut, About, review prompt.** A refused `openPopup()` tries the last
  focused window and never throws (`src/lib/shortcut.js`); Options has a
  Keyboard shortcut card and About shows it ("Not set" when cleared), each
  with a way to change it. About gives the version, seobandwagon.com/contact,
  the GitHub issue forms and the fonts' SIL Open Font License. A reopen on
  the cached analysis no longer counts toward the review prompt; Later asks
  again after 10 more analyses, once.
- **Panels.** The page-checks header is counted from its own rows (it took
  the sub-scores' totals, which count a check that lost no points as passed
  while its row read warn); LCP is marked as a measurement. History follows
  Night and Day, shows each capture's score and deletes one capture. The
  popup's HELP IMPROVE SEO INSIGHTS was Options' Send analyses to SEO
  Bandwagon under another name: both say Send analyses to SEO Bandwagon. The
  score ring's track was white at 10%, invisible on Day; it is the theme's
  ink at 12%.
- **CI (#74).** `test.yml` runs the suite once, with coverage
  (`npm run test:coverage`), writes the summary to the job summary
  (`scripts/coverage-summary.mjs`) and keeps the HTML report 7 days
  (`coverage-report`). No threshold. Baseline (2026-11-16, the extension's 89 source files):
  lines 62.69% (7,822 of 12,476), statements 60.49% (9,318 of 15,403),
  functions 60.21% (1,833 of 3,044), branches 59.42% (7,770 of 13,076). The
  pages' own scripts (the worker, the side panels, the new tab, Options,
  History, the analyzer) read 0%: no unit test loads them, the e2e specs
  drive them. A failed run still writes the report (`reportOnFailure`).
  Coverage slows the jsdom tests that parse saved Google pages past the 5 s
  default (37 timed out), so `testTimeout` is 30 s. The Search Console spec
  joins the offline e2e job.

Store texts change with the next submission: the `scripting` and host
justifications (`https://search.google.com/*`) and the description's
PRIVACY label (CHROMEWEBSTORE.md, "Submission D's texts (1.13.8)").

## Changelog — v1.13.7 (2026-11-09)

Three fixes from the source audit of 1.13.6 (2026-11-09), all about the
account key: who may change it, where it is sent, and which parts of the
extension can read it. Nothing changes for a person who connects from the
site and approves.

- **Connect asks first.** Until 1.13.6, any key `/v1/me` accepted was stored
  the moment seobandwagon.com sent it, with nothing shown, so a script on any
  seobandwagon.com page could switch the extension to an account of its
  choosing; that account then received the analyses saved from then on, and
  the ones still waiting to be sent. Now the worker checks the key without
  storing it (`SBW.checkKey`), reads the stored key's own account fresh, and
  (`src/lib/site-connect.js`):
  - the same key: nothing changes;
  - a new key for the same account (by `/v1/me`'s email): stored without
    asking, as the API keys page mints one per connect;
  - no key yet, or another account: `src/connect/connect.html` opens in a
    small window of its own, "Connect to <email>?", saying which account it
    replaces and that analyses waiting to be sent go to the new one. Only
    its Connect stores the key; Cancel, or closing the window, changes
    nothing. The site waits 8 seconds for an answer, so the worker answers
    within 7: connected, declined, or `{ ok: false, pending: true }` while the
    window is still open (it still connects).
  The confirmation page alone may answer (`isConfirmSender`: this
  extension's page, by the URL the browser reports). Its buttons take a
  click only a second after the window is shown and focused, again after
  every focus change, so a click meant for the page underneath never lands
  on Connect; while one request waits, another connect brings its window
  forward and is refused. The email is compared exactly as the site returns
  it. The candidate key waits
  in `chrome.storage.session`, closed to content scripts, for at most ten
  minutes.
- **The API address is checked at every send.** `SBW.getApiSettings` applies
  Options' rule (`isAllowedApiUrl`, kept equal to `isValidApiUrl` by
  `tests/unit/api-url-rule.test.js`) and falls back to
  `https://seobandwagon.com/api`. 1.0.0 to 1.1.0 wrote
  `https://api.seobandwagon.dev`, 1.2.0 saved any typed URL, and 1.5.0 to
  1.10.2 took any `<name>--seobandwagon.netlify.app` host; such a value
  stayed in `chrome.storage.sync` and kept getting the key. The worker also
  removes it on install and update (`SBW.dropDisallowedApiUrl`), so Options
  shows the address in use.
- **The key stays with the extension.** `chrome.storage.sync` was open to
  every content script (Chrome's default), and content scripts run on Google,
  Search Console, seobandwagon.com and every analyzed page; the Google
  overlays even received the key's old and new values on every change. The
  worker now sets it to trusted contexts on every start. Measured in Chromium
  with a test content script: 1.13.6 reads the key and gets its change event;
  1.13.7 gets "Access to storage is not allowed from this context" and no
  event. The overlays learn of an account change from `sbwAccountEpoch` in
  `chrome.storage.local`, written by the worker once the old account's caches
  are gone. `chrome.storage.local` (settings, consent, captures) stays open to
  content scripts: the overlays read their settings from it.
- **Also:** a key that isn't a string is refused (a one-element array passed
  the format check, since `RegExp.test` coerces it). `check:zip` reads the
  new page. The Edge e2e test confirms in the window, re-keys the same
  account without one, and cancels a switch.

No permission, host, content-script or data-use change: the manifest changes
only `version` and `version_name`.

## Changelog — v1.13.6 (2026-11-06)

One package per store, Chrome and Microsoft Edge, and the Connect bridge, so
the Edge package can go to Microsoft Edge Add-ons now (owner, 2026-11-06).
Nothing changes for a Chrome user, and Chrome needs no new submission: 1.13.5
is in review.

- **Build targets.** `npm run zip -- --target chrome|edge`, Chrome by
  default. Each manifest is the shared one plus `scripts/targets/<target>.mjs`
  (a JSON merge patch, permissions to drop, files to leave out, the browser's
  values). `check:zip` builds both and reads each packaged manifest and page.
  Release attaches `seo-bw-extension-X.Y.Z.zip` (Chrome, the name
  `store-submit.yml` downloads) and `seo-bw-extension-edge-X.Y.Z.zip`, and its
  notes give both SHA-256s.
- **The Edge package** has no `key`, no new-tab override and no `management`,
  `topSites` or `search` (the four serve only the Neon new tab; policy 1.6),
  leaves `src/newtab/` out, and suggests Alt+Shift+S for Analyze (Control+Shift+S
  on a Mac): Ctrl+Shift+S is Edge's Web capture, and both are on neither of
  Microsoft's shortcut lists. Its install warnings are two: "Read and change
  your data on search.google.com, seobandwagon.com, and www.google.com" and
  "Read your browsing history".
- **`src/lib/browser.js`**, written per target by the build (the source holds
  Chrome's values): the browser's name, its store, listing and reviews page,
  the private window's name and switch, the store pages no extension may read
  (Microsoft Edge Add-ons on Edge), the shortcut, `utm_source`
  (`edge_extension`), the site's Connect button, and whether the new tab and
  the site's welcome and uninstall pages ship. Counted in the 1.13.5 package:
  30 user-facing lines named Chrome (two in capitals) and one named Incognito
  alone; 4 places held a Chrome Web Store address, behind 8 links. They all
  read from it now. HTML words sit in `<span data-browser="…">`, which the
  build fills. Content scripts on Google and Search Console don't load it (the
  Chrome manifest's lists stay as they were): the worker's answers carry the
  two words they need. `tests/unit/build-targets.test.js` scans every text file
  of the built Edge package for another browser's name.
- **On Edge:** no new-tab settings, Neon theme links or theme prompt; no review
  prompt or "Rate us" until the listing exists (`reviewUrl` null); no welcome
  tab and no uninstall survey, because both pages on the site say "Chrome
  extension"; Settings point to the site's button as "Connect extension".
- **The Connect bridge** (vault design, decision 4),
  `src/content/site-bridge.js`: on `/dashboard/api-keys*` and
  `/seo-chrome-extension/welcome*`, top frame, `document_start`. It sets
  `data-sbw-bridge="1"` on the root element; takes a window message only when
  `event.source === window`, `event.origin === 'https://seobandwagon.com'`,
  `event.data.sbwBridge === 1` and exactly one port is transferred; sends
  `{ action: 'siteBridge', message }` to the worker; and posts `{ response }`
  or `{ error }` on the port. The worker takes `siteBridge` only from this
  extension's content script in frame 0 of a seobandwagon.com page
  (`SBWSiteLinks.isBridgeSender`) and answers it with `answerSiteMessage()`,
  the function that now answers `externally_connectable` too, which stays in
  both builds. `status` still answers `{ ok: false }`, so the site falls back
  to `ping`. The bridge adds no install warning: the Chrome package's four
  are the same with and without it (Chromium 156.0.8078.4).
- **Fixed on the way:** the popup's "add Neon Night or Neon Day" strip showed
  as an empty bar (its padding and rule) whenever it had nothing to offer,
  because its `display: flex` beat `hidden`.
- **Tests:** `browser.test.js` (values, pages load `browser.js` first, the
  build's block), `build-targets.test.js` (the Edge package: no other browser,
  its manifest, files and links), `site-bridge.test.js`, `edge-words.test.js`,
  site-links' bridge sender and Edge cases, the Edge listing's rules in
  `listing-copy.test.js`, and the e2e `edge-bridge.spec.mjs`: the Edge package
  loaded unpacked in Chromium, its pages, its warnings, and ping, status and
  connect through the bridge against a page served at seobandwagon.com by
  Playwright routing.
- **Store text:** `CHROMEWEBSTORE.md` gains the Edge column of "Other stores",
  a paste-ready Partner Center listing with its notes for certification, the
  bridge's content-script justification for submission D, and why Chrome needs
  no 1.13.6 submission.
- **Planned releases renumbered:** the checks panels are 1.13.7; Firefox's
  package, `web-ext lint` and `openPanel()` are 1.13.8.

## Changelog — v1.13.5 (2026-11-04)

The figures under Google results read right when the site counts them by
the month. From the website's change `337eaf4d`, a free account gets figures
for 20 searches a calendar month (UTC), not 20 a day; Pro and Enterprise stay
at 250 a day. The route's answer carries `allowance.period`, `"day"` or
`"month"`, the same field keyword data's route gives; it goes live with the
production deploy of 2026-11-05, and an answer from before then, with no
period, reads as the day.

- **The allowance line** in the panel and the popup: "Free plan: 16 of 20
  searches with new figures left this month (UTC)."; the panel folded,
  "Free plan: 16 of 20 left this month". Pro still reads "left today (UTC)".
- **At the limit:** "This month's 20 searches with new figures are used.
  Figures already looked up still show, and everything else works."; a bar
  with no figures, "No figures: this month's limit is reached", and its
  Upgrade says "More searches with figures on Pro." (was "a day on Pro").
- **No "day's allowance":** "Load figures for sources" counts "one search of
  your allowance".
- **The Options card** "Figures under Google results": "Free accounts get
  figures for 20 searches a month, Pro for 250 a day." The consent words
  (`serpFigures`, version 2) are unchanged: what is sent did not change.
- **Store text:** the description's results-page paragraph says "A free
  account gets a monthly allowance of figures" (was "a daily allowance"):
  `docs/CWS-LISTING.md` §2; text 8 of "To paste with the combined submission
  (1.13.5)" in `CHROMEWEBSTORE.md`.
- **No permission, host, content-script or data-use change.**
- **Planned releases moved up one:** the checks panels are 1.13.6, build
  targets 1.13.7 and the Connect bridge 1.13.8.

## Changelog — v1.13.4 (2026-11-04)

Keyword data's allowance reads right when the site counts it by the month.
The owner ruled on 2026-11-04 that free keyword data is 20 searches a month
(10, plus 10 for installing the extension), and the website now counts it by
the calendar month in UTC and answers `allowance.period: "month"` (website
change `93f3b985`); Pro stays at 100 a day. 1.13.3 read only `day` and
`week`, so a free user would have read "20 left today (UTC)".

- **The allowance line** under the keyword strip and in the popup: "Free
  plan: 16 of 20 searches with new keyword data left this month (UTC)." A
  daily allowance still reads "left today (UTC)", a weekly one "left this
  week (UTC)"; a period the extension doesn't know reads as the day.
- **At the limit:** "This month's 20 searches with new keyword data are
  used. Keyword data already looked up still shows, and everything else
  works.", with the upgrade on Free as before.
- **"Your plan's allowance", not "daily":** the first-use note on Google,
  the Options card "Keyword data for your searches" and the "With the page
  (each search with new keyword data counts against your plan's allowance)"
  setting. The consent words (`keywordData`, version 1) are unchanged: what
  is sent did not change.
- **Store text:** the description's KEYWORD DATA paragraph now ends "and your
  plan's allowance applies, with what is left shown under the strip"
  (`docs/CWS-LISTING.md` §2; text 8 of "To paste with the combined
  submission (1.13.5)" in `CHROMEWEBSTORE.md`).
- **No permission, host, content-script or data-use change.**
- **Planned releases moved up one:** the checks panels are 1.13.5, build
  targets 1.13.6 and the Connect bridge 1.13.7.

## Changelog — v1.13.3 (2026-11-03)

Study mode for SEO Bandwagon's AI Overview inclusion study (pilot
2026-11-30; outside testers start from the store on 2026-12-07), and the AI
Overview's sources read on a signed-out page. It follows the combined
submission, which uploads 1.13.2. Study mode is for invited testers and off
until their own yes in Options; the export changes reach every results page.

- **Options:** a section "AI Overview study" with the card "For invited
  testers of the AI Overview study" (the consent module's `aioStudy`, Firefox's
  `searchTerms`, `browsingActivity` and `websiteContent`), accepted with "Turn
  on study sends" and ended with "Turn off study sends". Its words say the
  export holds the result count, that the extension never sends a request to
  Google itself, and that Google's personalization parameter is off
  (`hl=en`, `gl=us`, `pws=0`). The figures flow's
  words now read "Never your search terms with them, and never a request to
  Google." (their version stays 2, so no one is asked again).
- **The STUDY tab:** in the popup, only after that yes. It asks
  seobandwagon.com `GET /api/v1/aio-study/today` (key scope `study`) and lists
  the day's terms as To do, Carried over and Sent, each with a Search button,
  and a "Google stopped me" button (`POST /api/v1/aio-study/stop`), shown while
  the day has a term. It draws the day as UTC. Its states: not available yet,
  connect (a Connect button), reconnect (a key without the study scope, a
  Reconnect button), join on seobandwagon.com (`/dashboard/aio-study`),
  paused this week, and turn on study sends. The site limits an account to a
  few requests a minute (today, captures and stop share it), so the tab asks
  for the list once per opening (clicking its pill while it shows draws
  nothing), the worker keeps the list for five minutes on the same UTC day,
  and asks afresh only after a refusal that says the list is stale or after a
  stop. A rate-limited or unavailable answer is shown but never replaces a
  list the worker keeps; a results page whose list could not be had says so
  and keeps Send to study on, and the worker checks the list again when it is
  clicked.
- **Google stopped me asks for a second click**, in the panel and in the STUDY
  tab, because a stop moves the day's other terms to tomorrow: the first
  click changes the button to "Click again to end today's searches" for five
  seconds, and a second within that time records the stop. In the panel only a
  real click counts.
- **Search** opens the term in a private window (`chrome.windows.create` with
  `incognito: true`) at `https://www.google.com/search?q=<term>&hl=en&gl=us&pws=0`.
  If the extension is not allowed in private windows, or the window comes
  back not private, it refuses (and closes such a window) and says how to
  switch on Allow in Incognito, with a button to the extension's Details
  page; it never opens a normal window. The worker remembers the tab in
  `chrome.storage.session`, cleared on Connect and Disconnect and when the tab
  closes.
- **In a study tab** the overlay's panel sits at the top whatever the
  placement setting and shows even with "Show on Google results" off. Its
  "AI Overview study" group shows the term, the AI Overview's state, Send to
  study and Google stopped me. Figures and keyword data never load or send
  there (the overlay never asks, and the worker refuses for that tab whatever
  the settings); the popup on that tab says they are off in a study search.
- **Send to study** (a real click only) posts `{ term_id, csv }` to `POST
  /api/v1/aio-study/captures`: the overlay's own CSV export of that page, with
  no figures, no keyword data and no "Your site" marks. Only from the tab the
  study opened, only for a term on today's list not yet sent, only while the
  tab still shows the study's search (same words, page 1, `hl=en`, `gl=us`,
  `pws=0`, not another Google tab such as Videos or News, and none of `tbs`,
  `lr`, `cr`, `num`, `nfpr`, `filter`, `uule` or `near`, which change the
  results; `safe` is allowed, since a network can force SafeSearch), at most
  262,144 bytes. A term the list names twice (one carried over by a stop and the
  same term assigned that week) is opened and sent by its first entry not yet
  sent, and marked sent one entry at a time, as the site fills the older one
  first. The answers: Sent to the study, Already sent today, not on your list,
  open the term again, too large, couldn't be read, too many sends (wait a
  minute), reconnect, join, not available.
- **The export, every results page:** `Search features` lists `AI Overview`
  wherever the overview sits (1.13.2 missed it outside `#search` and
  `#center_col`, as on the saved "how does seo work" page). An expanded People
  also ask answer that holds its own AI answer is no longer read as the AI
  Overview (its text, links and redirect count came from it in 1.13.2; the
  saved tankless page). `AI Overview citations` also lists pages read from
  Google's hidden source records (signed out, the overview's links are `/goto`
  redirects, and each source chip, inline link and video card carries a hidden
  record with the real address) and, for a side-panel source card whose page
  is hidden and whose site has no page read, the card's site as its origin.
  The sources are read in one walk over the overview, so a source's link and
  its record come side by side in the overview's own order, and an address on
  `gstatic.com`, `googleusercontent.com`, `ytimg.com` or `ggpht.com`, or that
  ends in a picture, style sheet or script (`.jpg`, `.jpeg`, `.png`, `.gif`,
  `.webp`, `.svg`, `.ico`, `.css`, `.js`), is not read as a page.
- **Two columns** are appended after `Extension version`: `AI Overview
  citations read from` (`link`, `record` or `card site`, joined by " | ", one
  per citation) and `AI Overview citation titles (JSON)` (a JSON array of
  strings, empty where there are none; a card's title can hold " | ", so it is
  not joined).
- **The citations, text, state and redirect count** read only the AI Overview
  boxes that are shown, which closes 1.13.2's known gap, a hidden stale box's
  links listed.
- **The overlay's AI Overview sources table and the popup's "cites N pages"
  count** include the record pages on signed-out pages (figures for them only
  on the person's click, as before; the consent words already cover "the
  pages an AI Overview cites").
- **Measured** on the three saved private-window pages (2026-11-03): 27
  sources, 23 with page addresses, 4 card sites. The fixture is
  `tests/fixtures/serp-google-aio-signed-out.html`.
- **Promises reworded** to exclude the study: README's "Extracted results and
  PAA questions never leave the browser at all", `CHROMEWEBSTORE.md`'s "The
  CSV and clipboard exports stay entirely on the device" and the data-use
  texts. README gains "What's sent (1.13.3), the AI Overview study".
- **Data use: new.** For invited testers who turn on study sends, on Send to
  study, the study's search term and that results page's export (the results'
  positions, addresses, sites, titles, snippets, breadcrumbs, dates and
  ratings, the page's features, related searches and People also ask
  questions, the result count, the AI Overview's text and sources, Google's country and
  language, the capture time, the extension version), to the study and apart
  from the account; and a stop record on Google stopped me (a note that
  Google stopped them that day). The dashboard texts are in
  `CHROMEWEBSTORE.md`, "To paste with the combined submission (1.13.5)"; the
  single purpose (998 of 1,000) is unchanged.
- **No permission or host.** One script (`src/lib/aio-study.js`) joins the
  Google content-script entry. The install warning is unchanged:
  `getPermissionWarningsByManifest` (Chromium 156.0.8078.4) gives the same four
  warnings for 1.13.2's and 1.13.3's manifests.
- **Planned releases moved up one:** the checks panels are 1.13.4, build
  targets 1.13.5 and the Connect bridge 1.13.6.

## Changelog — v1.13.2 (2026-11-02)

The results export carries the AI Overview, for SEO Bandwagon's AI Overview
inclusion study (pilot 2026-11-30). Four columns are appended at the very
end of the results CSV and the clipboard export, on every row, so a file
from before reads the same up to its last column. They are read from the
results page when the export is run, or when a page is added to Collect
pages; nothing new is sent anywhere. Joins
1.10.3 to 1.13.1 in the combined submission, which now uploads 1.13.2.

- **AI Overview state:** `none` (the page has no AI Overview), `loaded` (it
  has one, with text) or `empty` (the box is there and held no text).
- **AI Overview text:** the overview's answer as plain text, whitespace
  collapsed and cut at 20,000 characters. Left out: its heading, the "AI
  Mode reply for" line, the source chips and the source cards.
- **AI Overview citations via Google redirect:** how many of the overview's
  links go through a Google redirect (`/goto`, `/url`), each link counted
  once (a signed-out token is unique to its link, so one source linked twice
  can count twice). The existing AI Overview citations column can only name
  the direct links, so this is the count of links it cannot.
- **Extension version:** the version of the extension that took the capture,
  so a file says what wrote it. Empty outside an extension.
- **Collect pages** now copies the page-level fields through
  `SBWSerp.collectContext`, the one list of them, so each page's rows keep
  their own page's values and a new page-level column can't be left out.
- **No permission, host, content-script, data-use or listing change.**
  Nothing new is sent anywhere.

## Changelog — v1.13.0 (2026-11-02)

Keyword data on Google, into the account (#68): the last of the four
releases that finish the Google results page (owner, 2026-11-01: "Keywords
Everywhere and SEOQuake both have much better SERP features and that is
unacceptable"). Neither of them gives People Also Ask a volume, and Keywords
Everywhere charges credits for the volume itself. Uploaded with 1.10.3 to
1.12.0 as one store submission (owner, 2026-11-02).

- **The strip** (`src/overlay/serp-keywords.js`, `src/lib/serp-keywords.js`):
  above the results, under the search box and under any top ads (which it
  never moves), and above the panel when the panel is at the top. For the
  search: DataForSEO's monthly searches, difficulty (0 to 100), cost per
  click, competition and the 12-month trend as a line, each labelled as
  DataForSEO's with the market in the tooltip. On a click on "Show keyword
  data" (the default: each search with new data counts against the day's
  allowance) or with the page, by setting.
- **Related searches and People Also Ask** each get their volume in the same
  request, the search first, 50 keywords at most, lowercased with their
  punctuation kept (longer than Google Ads takes, 80 characters or 10 words
  in the site's lookup form, is left out and counted): a small label beside each
  on Google's page, and a list in the strip with CPC, difficulty and "+ Add".
  Questions People Also Ask opens later are asked for on a click ("Get
  volumes for N more"), never by themselves. A search with an operator
  (`site:`, `inurl:`…) gets no strip.
- **"Add to my keywords"** (`POST /api/v1/keywords`) for the search or any
  related search or question: added; already tracked; with several trackers,
  "which one?" with a button each (the choice is sent with its id); with
  none, a link to making one on the dashboard (`/dashboard/rank-tracker`).
- **Rank history:** if the account's tracker already tracks the search
  (`tracked` in the answer), the tracked site's result shows its latest
  position, the change since the first and a line on its bar, and the strip
  says it too; labelled as the user's own tracker's, not DataForSEO's.
- **The market:** `gl` from the address, else the Google's own country
  (google.co.uk is `gb`); `hl` from the address, else the page's language.
- **Matched to the website as built** (change `1d2ba972`): each keyword goes
  as Google shows it, lowercased with its punctuation kept, since the site
  reads it in its own lookup form and the rank tracker tracks it as sent
  ("c# jobs" stays itself; two texts with one lookup form are asked once);
  competition is Google Ads' 0 to 1; each figure carries the day it was
  bought; a country DataForSEO has no keyword data for
  (`unsupported_market`), and a `gl` or `hl` the site doesn't know (a 400),
  say so; adding at the plan's tracked-keyword limit (a 403 that is not the
  key's scope) offers the upgrade, not Reconnect, and a tracker deleted
  since it was offered says so; trackers are offered by their label
  ("United States, mobile"); `hl` keeps its region (`pt-BR`, `zh-TW`), since
  the rank tracker files them apart, and is asked once more without it if
  the site doesn't know the region.
- **Found in review before release, and fixed:** a page script (or another
  extension) could click "Show keyword data", "Try again" or "Get volumes"
  and send the search with no person's click, and before the yes, open the
  disclosure with the focus on its yes, so the next Space typed elsewhere
  said yes: every button that sends now needs a trusted click, and the yes
  takes the focus only inside the person's own click. A pending retry was
  never cancelled, and a server error was retried, so one click could send
  four times: only a 429, a busy site or offline is retried, the same
  request (never questions opened since), and any new send, "Not now", a
  withdrawal or an account change cancels it. "Not now" now ends the
  click's intent, so a yes given in another tab sends nothing here; on a
  click (the default), a change made elsewhere never sends. Answers for a
  previous account are dropped, in the strip and in the worker. A search
  answered from the session no longer repeats an older answer's "DataForSEO
  didn't answer"; null stand-ins sent with the limit, the ceiling or a
  failure are not kept as "no data", so after a failure "Get volumes"
  offers them again.
- **Consent** (`keywordData` in `src/lib/consent.js`, Firefox's
  `searchTerms`): the search's words leave the browser for the first time, so
  nothing is sent without a key ("Connect free", up front: the worker reads
  whether a key and the yes exist, sending nothing) or before the yes of its
  own first-use disclosure on the results page, which only a real click can
  give (`isTrusted`; a page script's click is ignored), or of its card in
  Options (with Stop). On a browser that must ask for itself (Firefox's
  prompt needs an extension page), the yes on Google sends the person to
  Options. The figures' yes is not keyword data's, nor the other way round.
- **Limits:** the plan and the day's allowance under the strip; at the limit
  or paused at the monthly ceiling it says so and offers the upgrade where it
  helps, with the cached keyword data still shown; a key from before the
  `keywords` scope (403) says Reconnect; offline, busy and a 429 each have
  their own words and are asked again after Retry-After or 30, 60, 90 s.
  Nothing else on the page stops working.
- **The worker** (`src/lib/serp-keywords-service.js`): one
  `POST /api/v1/keywords/metrics` a search, the session's keyword data kept
  by keyword and market in `chrome.storage.session` (so the same search
  again sends nothing, and a new question is asked alone, the search still
  first); a 429 holds every request until Retry-After; a new account forgets
  the old one's keyword data and rank history.
- **Exports:** the results CSV and Copy results gain the search's volume,
  CPC, competition, difficulty and trend, the related searches and People
  Also Ask with their volumes (page-level, on every row) and "Your rank
  tracker position" on the tracked site's row; "Export keywords CSV" (strip
  and popup) gives one row a keyword with its source and figures.
- **Settings and popup:** "Google results" gains keyword data on or off and
  on a click or with the page; the popup on a results page gains a Keyword
  data block (its state, the search's figures, the allowance, "Show keyword
  data on the page") and "Download keywords CSV".
- **Install warning:** unchanged (`getPermissionWarningsByManifest`,
  Chromium 156.0.8078.4: the same four warnings before and after; a control
  host added to the content script changes them). Two files join the
  existing Google content-script entry; no permission, host or match.
- **Data use: new** — the search's words with its related searches and
  People Also Ask questions, and a search added to the rank tracker; Web
  history and Website content's texts, the Google results justification,
  the single purpose and the description change (`CHROMEWEBSTORE.md`, "To
  paste with the combined submission (1.13.5)"). seobandwagon.com/privacy
  must say so before the upload (the website's).
- **Not in 1.13.0:** "Add to my content keywords" (no such list on the site
  yet); the website routes themselves (built in parallel against the
  contract; no live call to production was made from the extension).

## Changelog — v1.12.0 (2026-11-02)

Analyze on Google, and the results table: the owner's choice of 2026-11-01
("Stay on Google": "the result opens a row under it, on Google, with that
page's checks"; "Analyze top 10 fills the whole table at once") and the
table asked for on 2026-10-17 and 2026-10-23. Store submission C, with
1.13.0. Built on 1.11.0 (#147), which goes first.

- **Analyze opens the page's checks under the result** (`src/lib/serp-page-check.js`,
  `src/lib/page-row.js`): title and description in characters and Google's
  pixels (`src/lib/serp-preview.js`), H1, words, schema types, canonical,
  indexable with the reason (status, robots or Googlebot meta, X-Robots-Tag,
  canonical elsewhere), status and redirect, hreflang, technologies, the AI
  crawlers the site's robots.txt blocks for that page (`src/lib/robots-ai.js`:
  eleven crawlers, read as RFC 9309 reads them), llms.txt, and the on-page
  checklist. Each item has its detail on hover; a missing title, a cut one,
  a canonical elsewhere and a page that can't be indexed are flagged.
- **How it reads the page:** the worker fetches the page from the user's
  browser, without cookies, three at a time, under the optional all-sites
  access (asked once from 1.10.2's window, whose words now say what
  happens), and its site's robots.txt and llms.txt once a session, however
  many of the site's pages are checked at once. The HTML goes to an
  offscreen document (`src/offscreen/`, reason `DOM_PARSER`; the new
  `offscreen` permission adds no install warning, measured) that runs the
  popup's analyzer on it with a `<base>` of the page's address; on Firefox
  the background page has a DOM parser and reads it itself. No tab opens.
  A page is kept for the session. Google's search and redirect pages are
  never fetched, and a result Google hides from a signed-out user asks to
  sign in to Google or open it. "Full report" opens the page in a new tab
  with the popup's analysis of it as drawn (1.8.4's flow).
- **Never a local address** (found by the security review before release):
  a result, its redirect or a pinned address on loopback, a private, link-
  local or CGNAT range, an IPv6 local range, a bare number, a one-word host
  or a `.local`/`.internal`-style name is not fetched, and a page that
  redirects to one is not read, nor that site's robots.txt. robots.txt rules
  are matched by a linear wildcard matcher (rules cut at 2 KB, paths at
  4 KB), never compiled into a regular expression a hostile file could make
  backtrack.
- **Found in review before release, and fixed:** a redirect is followed
  by the browser before the extension can see where it goes, so while
  Analyze reads pages, `declarativeNetRequest` session rules (seven small
  ones: Chrome refused a single pattern past its 2 KB compiled limit)
  block the extension's own requests to local and private addresses on
  every hop, trailing dots and 224 and up included, and are removed after;
  if Chrome won't take them, nothing is read. A test holds the rules to the
  code's own check on one list of addresses, and a probe in Chrome showed
  every local form blocked and public names through. Two tabs analyzing one page each hear back. A pinned page's and an
  AI Overview source's address goes without any part of the search, like a
  result's. Google's home, Maps, Books and Scholar searches are never
  fetched. A page's own relative `<base href="/">` and a Google link's
  `srsltid=` no longer read as "canonical points elsewhere".
  `X-Robots-Tag: max-image-preview:large, noindex` is a noindex. An age
  under a year ("11m") is read, sorting is the same whatever the order, the
  CSV writes "2 of 3" (never a date), the pinned row's description is its
  own, robots.txt is kept to 128 KB and 100 sites a session, and a page is
  read in its own character set.
- **Analyze top 10** in the panel; its line counts what is checked, waiting
  or hidden.
- **The results table** (`src/lib/serp-table.js`) in the panel, at the top
  or the bottom with it: 22 columns, chosen in settings ("Results table"),
  sorted by a click on a header (`aria-sort`), marked ▲ above or ▼ below the
  search's median or the pinned page, only where higher is better, with the
  comparison on hover; "Export table CSV" carries the same columns, figures
  named for their source.
- **Your page pinned:** a typed address becomes the first row, checked from
  its HTML and, with figures on, given its figures on the Pin click.
- **AI Overview sources** in their own table, with figures and checks on a
  click and their own CSV.
- **Consent:** the figures' words now name a pinned page and the AI
  Overview's sources, sent only on the user's click; their version is 2, so
  anyone who accepted 1.11.0's words is asked again.
- **Data use:** the page fetches go to the result's own site, never to us.
  New to us only on a click: a pinned page's address and the AI Overview's
  sources, for their figures. Dashboard texts: `CHROMEWEBSTORE.md`, "To
  paste with submission C".
- **Not in 1.12.0:** the account's own site as the pinned page waits for
  1.14.0. 1.10.2's background-tab Analyze (`src/lib/serp-analyze.js`) is no
  longer called by the overlay; its worker handlers stay until a cleanup.

## Changelog — v1.11.0 (2026-11-01)

Figures under every Google result, and the results page redrawn: the owner's
"I would really like to have metrics on the SERP page. Keywords Everywhere and
SEOQuake both have much better SERP features and that is unacceptable"
(2026-11-01), and the 2026-10-23 complaint about the colours. The last of
store submission B (1.10.3, 1.10.4 and 1.11.0 go up as one upload of 1.11.0).
Spec: the vault's `03_Wiki/Extension_Roadmap_To_2_0_Design.md`, "1.11.0".

- **Figures** (`src/lib/serp-figures.js`, `src/lib/serp-figures-service.js`).
  Each bar's second row shows the figures chosen in settings: the page's
  referring domains, backlinks, rank, estimated traffic and ranking keywords;
  the site's rank, referring domains, traffic and ranking keywords; the
  domain's age with registrar, created and expiry on hover; the user's own
  on-page checklist where they captured that page. DataForSEO's figures are
  labelled so, rank on its 0 to 100 scale, with the date bought on hover;
  domain age is RDAP's. The overlay asks the worker; the worker sends
  nothing without a key and the figures accepted, answers what this session
  already has, and sends the rest 10 results a call to
  `POST /api/v1/serp/metrics` (website change `38ac1980`). A result asked
  for once is not asked again on its own: Google redrawing the page can't
  spend the account's 30 calls a minute, and a 429 holds every call until
  its Retry-After. Figures are kept in `chrome.storage.session` only, and
  cleared with the account's other caches on Connect and Disconnect.
- **Every answer has its words:** signed out of SEO Bandwagon, "Connect free
  to see figures"; not accepted, "Turn on figures" (opens Options); a key
  without the `serp` scope (403), Reconnect; 429, the site busy and offline
  each their own; signed out of Google, a result known only by its site gets
  the site's figures and "sign in to Google to see page figures", sent with
  `url: null`, never resolved through Google. The panel shows the plan and
  what is left of the day's allowance; at the limit the bars and panel say
  so and offer the upgrade (not on Pro), and paused at the monthly ceiling
  they say that, with cached figures still shown and everything else working.
- **The panel.** The toolbar is one collapsible SEO Bandwagon panel with
  groups (Figures, Export, People also ask, Collect pages, Location), below
  the results or above them by setting (#53); above, it pushes them down. It
  is in the page's flow, never over Google's content; group titles aren't
  `<h3>`, which the parser would read as results. A page without `#search`
  gets the panel beside `#rso`.
- **The look** (`src/overlay/serp-overlay.css`). The extension's tokens,
  set on our own elements only, in Match Google (Google's own light or dark
  page, read from its background, in Google's font), Night and Day. Every
  text colour meets WCAG AA, checked from the stylesheet in a test; Analyze
  is the text colour in a pink outline (it was white on pink, 3.3:1). Pink
  is the rule down each bar's edge, never a ground behind text. Space
  Grotesk is no longer named: google.com can't load our font files.
- **A rescan loop found while building:** our own bars and buttons changing
  scheduled the next rescan, so a page whose figures could not load asked
  again and redrew every half second. The observer now ignores our own
  nodes (the copy textarea and download link included), and a test fails if
  either fix is removed.
- **Found in review before release:** a result on one of Google's own hosts
  (Books, Scholar) carries the search in its link (`dq=`, `q=`), so those
  addresses go without their query string, and on any site a parameter
  holding the search's words is left out: the search never leaves. A 429,
  a busy site or no connection is asked again on its own (after Retry-After,
  or 30, 60 and 90 s) with "Try again" meanwhile, and folding, moving or
  restyling the panel never re-sends anything. Descriptions such as "For 30
  years — …" or "1.10.20 — …" are no longer cut as dates: months must be
  whole names, numeric dates real ones with a four-digit year. In Search
  Console another tab's name wins over a query word ("Søkeutseende"). A new
  account clears the old one's figures from open pages and from collected
  rows.
- **Settings** (`src/lib/serp-settings.js`, `src/lib/serp-settings-ui.js`):
  "Google results" in Options and in the popup: the overlay on or off, the
  panel's place, the look, figures on or off, loaded with the page (default)
  or on a click, and which of the eleven figures show. Changes reach an open
  results page at once (`storage.onChanged`).
- **The popup on a results page** (`src/popup/serp-panel.js`): what the
  search shows (AI Overview, local pack, People also ask, ads with their
  count, shopping, videos, and featured snippet, top stories, images,
  knowledge panel and related searches when there), the AI Overview's
  sources and your sites in the results, the exports (results, CSV, People
  also ask, AI Overview sources), the account, the figures' consent, plan
  and allowance with the one button that helps, and the settings.
- **Exports** gain, after "Place name": Result type (web, video, forum,
  social, pdf), Your site, Search features, AI Overview citations, the
  page's and the site's figures (named "(DataForSEO)"), figures fetched,
  domain age, registered, registrar and expires (named "(RDAP)"), your
  on-page checklist and when it was captured. Collect carries them too.
- **Your own sites:** a list in Options (up to 50, one a line, kept in this
  browser); their bars read "Your site". 1.14.0 fills it from the account.
- **Other Googles:** 20 more domains (Brazil, Mexico, Japan, Poland,
  Sweden, Norway, Denmark, Finland, Belgium, Austria, Switzerland, Ireland,
  New Zealand, South Africa, Portugal, Turkey, Singapore, the Philippines,
  Argentina, Indonesia). Measured first with `getPermissionWarningsByManifest`
  (Chrome for Testing 156): the same four warnings with 10 and with 30 hosts,
  since Chrome names every `www.google.*` host as www.google.com; a control
  with a non-Google host changed the first to "a number of websites". Dates
  ("28. März 2025", "vor 6 Tagen", "2025年3月28日"…), star ratings
  ("Bewertung: 4,5 von 5"…) and ad labels ("Anzeige ·", "Annonces",
  "広告"…) are read in each one's language; Search Console's tab names and
  row actions too. The popup's and new tab's host lists are held to the
  manifest's by a test.
- **The consent module** (`src/lib/consent.js`, moved from 1.10.7): each
  flow (saved analyses; the result addresses) names the Firefox data
  categories it needs; every send checks the category granted (Firefox's
  answer, or on Chrome and Edge the switch that flow already has) and the
  flow accepted (connecting a key for analyses; "Send result addresses and
  show figures" in Options for the figures, recorded with the version of the
  words accepted). `SBW.syncCapture` asks it before every capture.
- **Data use: new.** The address and site of each result on a Google results
  page, sent only with an account and after the specific action above;
  never the search terms. Disclosed in Options before the first send, in
  `README.md`, `docs/CWS-LISTING.md` §5 and seobandwagon.com/privacy (its
  own website PR). The dashboard texts to change are in `CHROMEWEBSTORE.md`
  under "To paste with submission B".
- **Not in 1.11.0:** the store screenshot of the results page (screenshot 4
  shows 1.9.4's bars) is to re-shoot before the upload; highlighting every
  Search Console property the account granted waits for 1.14.0; the live
  check against production's route waits for its deploy and the owner's yes.

## Changelog — v1.10.4 (2026-11-01)

The score and the page analysis tell the truth: the second of store
submission B (with 1.10.3 and 1.11.0, one upload of 1.11.0), and before
1.12.0 because 1.12.0 shows these same checks in a row under each Google
result. Built from the audit's rows 1 to 9 in the vault's
`03_Wiki/Extension_Roadmap_To_2_0_Design.md`. The score is an on-page
checklist: 100 minus the points its issues cost.

- **One list of checks** (`lib/content-analysis.js`, `CHECKS`). The score,
  the four sub-scores (`src/lib/sub-scores.js`), the page-checks panel's rows
  (`pageChecks`) and the new tab's next fix now read the same 18 checks, each
  with its group, its points (they add up to 100) and its issues. Until now
  the sub-scores were 14 checks of their own beside the score's 11, so https,
  mixed content and noindex counted in the sub-scores only, and an http or
  noindex page could score 100. Points: indexable 15, title 12, words 10,
  description 8, H1 8, image alt 6, https 5, canonical 5, internal links 5,
  structured data 5, viewport 4, readability 4, mixed content 3, language 2,
  duplicate tags 2, Open Graph 2, DOM size 2, charset 2. A group's sub-score
  is the points it kept of the points of its checks that apply; a check whose
  facts a page (or an older capture) lacks doesn't apply. Popup, panel and
  new tab load `lib/content-analysis.js` as a classic script.
- **Words in every language.** Text cleaning kept ASCII only, so a Russian or
  Japanese page counted 0 words and read "Thin content". Letters, marks and
  digits of every script count; Japanese, Chinese and Thai are split with
  `Intl.Segmenter`. An English page's count is unchanged (789 on the saved
  guide before and after). Keyword density and n-grams (export only) use the
  same words. Readability is scored only for English: the page's `lang`, or
  without one, its commonest words. A wide (CJK) character counts two toward a
  title's or description's length.
- **Structured data:** JSON-LD, Microdata and RDFa all count (a Microdata or
  RDFa page lost 10 points for "no schema").
- **Every issue shows its fix and the points it costs** in the popup. The fix
  text (`ISSUES`) moved from `src/lib/sbw-data.js` to the checks, so the
  popup and the new tab read the same words; the new tab's next fix says its
  cost too.
- **Meta tags:** the canonical as its URL, "Points to itself" or "Points
  elsewhere" (it said "Set"); the `googlebot` meta read with `robots` (`none`
  is noindex), and an Indexable row; duplicate title, description and
  canonical tags flagged, and canonicals that disagree; `lang`, viewport and
  charset checked.
- **Search-result preview** cut by pixel width (`src/lib/serp-preview.js`):
  Google's desktop fonts measured on an `OffscreenCanvas`, about 600 px of
  title and 920 px of description, cut with " ..." at a word. It cut at 60
  and 155 characters.
- **Core Web Vitals to the spec:** INP is the worst interaction ignoring one
  in 50 (it was the longest event of any kind, usually blank), CLS the largest
  session window (it summed every shift), LCP the last entry before the page
  was first hidden, TTFB from navigation start. A value the visit didn't give
  reads "No data", and the badge reads NO DATA or "2 OF 3 GOOD", never GOOD
  with nothing measured. A page loaded in a background tab (Analyze on Google)
  gets "No data" for LCP, FCP and CLS, with the reason, never a wrong value;
  a prerendered page, hidden until it is shown, is not taken for one.
  The section says the numbers are measured on this visit, not Google's field
  data.
- **Headings:** the full ordered H1 to H6 tree (it showed the first four of H1
  to H3), indented, with skipped levels ("skips H3, H4") and empty headings
  flagged, in the popup and the CSV and outline exports. A heading that is
  only an image reads its alt, so a logo H1 is no longer "Missing H1".
- **Images and words:** `alt=""` is decorative, counted apart and not
  missing; the word count reads the body when the main region holds under 100
  words and the body twice as many (the render check's raw-HTML count does
  the same, so it doesn't flag JavaScript content that isn't).
- **Tech stack** probed in the page's own world: the content script asks the
  service worker, which runs one `chrome.scripting.executeScript` with
  `world: 'MAIN'` in that frame (`SEOBWExtraction.probeTechGlobals`, booleans
  and counts only). The isolated world can't see a page's globals, so the
  Facebook Pixel, Nuxt and Vue were never found. Tag Manager is its own entry,
  apart from Analytics; `cdnjs.cloudflare.com` no longer reads as the site
  being on Cloudflare; React DevTools' global no longer reads as React; jQuery
  and AngularJS are named. A page element whose id matches a global
  (`<a id="next">` is `window.next`) doesn't count as that global.
- **One analysis path on any `Document`** (`SEOBWAnalysis.analyzeDocument`):
  the live page and a parsed one (no window, not laid out; pass the page's
  URL) take the same code, as 1.12.0's offscreen analysis will. The organic
  grade study's scorer (`research/organic-grade/score-core.js`) calls it too
  and holds no copy of a point value; mixed content, which lived in
  `analyzer.js`, is part of that path now.
- **Tests:** saved pages in `tests/fixtures/pages/` (Russian, Japanese,
  Microdata, RDFa, noindex, duplicate tags, a heading tree with skips, a tiny
  main region; the English guide served at http) through the popup's own
  injection in jsdom and the real popup rendered on each
  (`tests/unit/saved-pages.test.js`); `tests/e2e/analysis.spec.mjs` in
  Chromium for the main-world probe and a background tab's Web Vitals, added
  to CI's offline e2e. Before and after on those pages: Russian 90 (0 words) →
  100, Japanese 82 (0 words, "Description too short") → 100, Microdata and
  RDFa 90 → 100, the guide at http 100 → 95, noindex 100 → 85, duplicate
  tags 100 → 85, image-only H1 90 → 100, tiny main region 80 → 100.
- No permission, host, content-script or install-warning change (the manifest
  differs by its version only). **Data use:** nothing new is sent; a synced
  capture's `meta`, `headings`, `images` and `content` carry the new on-page
  facts of the same page (canonical target, googlebot, lang, viewport,
  charset, tag counts, structured-data counts, language, decorative-image and
  heading-flag counts). The content hash is still taken from 1.10.3's text
  (the first main region, ASCII only): the site's report says "content
  changed" when two captures' hashes differ, so a new hash would have marked
  every page changed once. Moving it to every language needs the report to
  compare one kind of hash only (a website change). `meta.robots` stays the
  first robots tag, as the render check reads the raw HTML; a `<noscript>`'s
  contents are left out, as the live page reads them as text.

## Changelog — v1.10.3 (2026-11-01)

The account features work for a normal user: the first of store submission
B (with 1.10.4 and 1.11.0, one upload of 1.11.0), and before 1.11.0 because
its figures need "connected" to be true on every device. Built from the
audit's rows 31 to 38 in the vault's `03_Wiki/Extension_Roadmap_To_2_0_Design.md`.

- **Connected on every device** (`src/lib/api.js`, `src/lib/sbw-data.js`).
  `SBW.hasApiKey` is exported. `accountState()` called it and caught the
  TypeError, so a second device (the key arrives through `chrome.storage.sync`,
  the key's status in `chrome.storage.local` does not) read "Signed out" and
  the new tab hid its rank and task cards. "Connected" now means a stored key
  that verified (`sbwKeyStatus` 'valid', written on the key's first answered
  call); a key with no status is a new state, `unverified` ("Checking key" on
  the new tab), and the new tab checks it with one `/v1/me` before asking for
  its cards. Overlapping paints share one `/v1/me` and one progress request.
  A stale 'valid' with no key (Disconnect on another device) is signed out.
- **Caches cleared on Connect** (`SBW.clearAccountCaches`): the key status,
  the `/v1/me` answer, the chosen citations business, the new tab's progress
  and the popup's page-history entries. The Connect handler, Options (Save,
  Verify, Disconnect) and the Citations tab's Disconnect call it, and the
  worker calls it whenever the key or API address changes in sync storage,
  which covers a change made on another device.
- **429, 503 and offline are not "signed out"**
  (`SBWCitations.signedInAfterVerify`). Only a 401 or no key shows the
  Connect screen in the Citations tab and the side panel; otherwise the next
  call says "Rate limited", "temporarily unavailable" or "Can't reach".
- **Capture sync** (`src/lib/sync-state.js`). A capture refused for the key
  (401, or 403 for a key without the scope) is put back in the queue on the
  key's first good answer after a reconnect (`releaseAuthSkipped`,
  `requeueAuthSkipped`) and sent at once after a Connect; until now it was
  skipped for good. Any other 4xx is `failed` with `rejected` and not retried
  (a 400 was posted five times over a day). The drainer stops on a 403 too.
  Options and the side panel now load `sync-state.js`, so a reconnect there
  requeues as well.
- **Page history** (`src/lib/domain-history.js`, the popup's strip). Only
  captures whose own URL is this page count (http/https, `www.` and a trailing
  slash are one page); the captures route falls back to other pages on the
  domain, which the strip showed as this URL's history. The line reads "This
  page: N earlier captures · last S (±d)" under "Page history". The "Domain
  avg" line is dropped, not relabelled: `domain_stats` pools every account's
  captures of the host (no user column), the figure 1.10.2 took off the
  results bar, and dropping it needs no website change and sends one request
  fewer (`SBW.quickDomain` is gone).
- **Citations, NAP check** (`src/lib/nap-extract.js`, new;
  `src/lib/nap-compare.js`). The extractor reads every schema.org
  LocalBusiness and Organization subtype, a `@type` array, prefixed type names,
  `@graph` and `mainEntity`, and prefers the node with an address or phone over
  the directory's own Organization. The website is the business's own: a
  JSON-LD or Microdata `url` on the directory's site, and the fallback's
  `location.href`, no longer count; a link labelled as the website or whose
  text is an address does, including through the directory's redirector
  (`/biz_redir?url=`). The compare is by host, without scheme, `www.`, path or
  query, and a website missing on either side is not compared. Unit-tested on
  hand-built listings.
- **Citations, filing.** REPORT runs the NAP check first and files with its
  score, so no citation is filed unchecked (until now, as "active"); a page
  the check can't read is not filed and says why. The roadmap asked for an
  "unverified" status; the site's `CITATION_STATUSES` has none, so that waits
  for the website. Copy: the signed-out screen no longer says proof is filed
  with the citation (proof is a download), the picker no longer says every
  proof is filed, REPORT reads "Check this listing and file it with your
  citations", a field the listing lacks is "not on this listing" rather than
  "differs", and "Last 3 checks" is "Latest citations · this business",
  newest first (it was the first three by priority rank).
- **Side panel.** The average is a number: the site sends `nap_match_score`
  as a string, and two of them were joined into "NaN%"
  (`SBWCitations.averageNapPct`). A campaign the engine failed (a 201 with
  `status: 'failed'`) says "Campaign failed", after the list reloads too;
  until now it said "Campaign complete". Approve/Hold/Reject show only on
  qualified outlets, Approve/Reject on held, none on approved or candidate
  (the route changes only qualified and held). Link Building's not-connected
  screen names outlets, pitches and results, and follows the mode toggle.
- **Options.** The Advanced API address no longer accepts
  `*--seobandwagon.netlify.app` (the site left Netlify on 2026-10-05).
- **Tests.** Unit tests for each item, including a second device built on
  the shipped `api.js` with the site's answers stubbed; a new offline e2e
  spec, `tests/e2e/account.spec.mjs`, loads the extension into a fresh
  profile, puts a key in `chrome.storage.sync` and checks the new tab's
  cards, the side panel's average, campaign and review buttons, a 429 and the
  signed-out words, with every request answered from stubs (run on every PR).
- No permission, host, content-script or install-warning change. Less is
  sent: the popup's domain lookup is gone. No data-use answer changes.

## Changelog — v1.10.2 (2026-11-01)

The Google results page shows the right numbers, and Analyze stays on Google
(owner, 2026-11-01: "Make sure that the SERP feature gets addressed, it
doesn't show correct numbers and our analyze buttons don't quite work the way
I want them to"; asked what Analyze should do, "Stay on Google"). Store
submission A, alone. Built from the audit of 1.10.1 in the vault's
`03_Wiki/Extension_Roadmap_To_2_0_Design.md`.

- **The pooled figure goes** (`src/overlay/serp-overlay.js`). Each bar showed
  "Score N · M captures" from `POST /api/domain/quick-batch`: our on-page grade
  averaged over the whole host and every account's captures, "No score yet ·
  0 captures" for nearly every site, read beside a ranking as if it were a
  ranking factor. The bar now shows the result's **organic position**
  (`#3`), and its tooltip the **position counting everything on the page**
  (each ad, the AI Overview, People also ask, maps, videos and any other
  block: `assignPagePositions` in `src/lib/serp.js`, read from the page's own
  blocks rather than a list of features, one level into blocks Google wraps
  several results in). Both are the same numbers as Copy results, the CSV and
  Collect. The bar sits **below the whole result** (its `[data-rpos]` unit
  with the sitelinks, or the block holding the description: `row._end`), not
  between title and description. It sends nothing: the stats queue, its
  page cache, `src/lib/serp-stats.js` with its 10-minute worker cache and the
  worker's `serpStats` handler are gone (`api.js`'s `quickBatch` stays,
  uncalled). So the audit's stale-cache and 403/429 findings on the bar have
  nothing left to act on; the 403/429 words move to 1.11.0's figures.
- **Positions are right** (`src/lib/serp.js`). People also ask is a rejected
  container (`.related-question-pair`, `[data-initq]`, `[jsname="yEVEwb"]`),
  so an opened question's source adds no result. A result whose Google
  redirect the parser can't place keeps its slot as `siteUnknown` ("unknown
  site" on the bar, no URL or domain in the export) when it has a URL line or
  a site name; a link with neither is still a sitelink and dropped. Until now
  it was dropped and every later position moved up. "Absolute position
  (approx.)" counts the organic results on the earlier pages a person added to
  Collect (`SBWSerpCollect.earlierOrganic`, 10 for a page not added), not
  `start` + position.
- **Analyze stays on Google** (`src/lib/serp-analyze.js`, new). The click goes
  to the worker (`serpAnalyze`), which opens the result in a background tab
  beside the results page (`active: false`), waits for the page it lands on
  (past Google's redirects, and only a committed http(s) page), analyzes that
  tab by its ID with the popup's own analyzer files and `analyze` message
  (`analyzeTabById`, the same `SBWAnalysisErrors` words), stores it in the tab
  cache, badges the tab and saves the capture as the popup does. The outcome
  goes back to the results page (`serpAnalysis`), which puts one line under
  the result: "On-page checklist: 82/100 (B) · 3 issues" with **Open report**
  (switches to the tab and opens the popup on its stored analysis), or what
  went wrong with **Open tab**. Its tooltip says the checklist is not a
  ranking factor. Without the optional all-sites access the first click opens
  the extension's own small window (`src/access/access.html`, with
  `ALL_URLS_REASON`): Allow analyzes every waiting result, Not now (or
  closing it) tells the page. A second click on the same result reuses its
  tab (`serpAnalyzeTabs` in session storage); several quick clicks each get
  their own tab and line. The context menu's "Analyze linked page" and the new
  tab's scan box keep `src/lib/analyze-link.js`. 1.12.0 replaces the tab with
  a row built from the page's HTML.
- **Collect** matches repeats on the result's link (`matchKey`: the URL when
  Google shows it, else the href Google rendered, which the overlay now sends
  as `link`). Signed out, two results from one site share their home address
  and the second was dropped (the audit's 3 rows in, 2 kept). Exports gain
  **Position counting everything**, **URL known** ("yes", "site only", "no")
  and **Place name** (the canonical name inside a `w+CAIQICI…` uule,
  `placeFromUule`; the Location column keeps the encoded string), appended
  after "Collection notes" so no column moves.
- **Location tools.** Six of the 54 metro names are not in Google's geotargets
  list (developers.google.com, the 2026-10-06 file, checked name by name):
  Dallas-Fort Worth, Fort Myers-Cape Coral, Minneapolis-St. Paul,
  Raleigh-Durham, Sarasota-Bradenton and Tampa-St. Petersburg, so a search with
  their uule silently used the searcher's own place. Each is now its principal
  city, an active City target, in the label and the uule. "San Francisco Bay
  Area" (a Region) and "St. George" (a City) are in the list as written.
  "Compare in two tabs" asks the worker (`serpOpenSearches`, only `/search`
  on the overlay's own hosts, read from the manifest) to open both; two
  `window.open` calls from one click opened one.
- **Web results only** accepts Google's Web filter as `udm=14` or `udm=web`
  (it looked for `udm=web` only), and Collect keys both as one filter. Which
  one Google's tab row writes today is not settled: the press since May 2024
  says `udm=14`, one 2026 source says the tab now writes `udm=web`. The live
  page that would have settled it answered with a CAPTCHA.
- **India.** `https://www.google.co.in/search*` replaces
  `https://www.google.in/search*`, which only redirects, in the content-script
  matches, the popup's and `sbw-data.js`'s host lists.
  `chrome.management.getPermissionWarningsByManifest` (Chrome for Testing
  151) gives the same four warnings for 1.10.1's manifest, this one, and one
  without India: "Read and change your data on search.google.com,
  seobandwagon.com, and www.google.com", "Replace the page you see when opening
  a new tab", "Read your browsing history", "Manage your apps, extensions, and
  themes".
- **No-results notice.** A page with result headings that yields no rows says
  so in the toolbar, not only in the console (#44), and the notice goes once
  a rescan reads results.
- **Search Console.** Tab switches reach the runner through the worker's
  `webNavigation.onHistoryStateUpdated` (`gscNavigated`). The runner's patch
  of `history.pushState` never fired: it ran in the content script's isolated
  world, which the page's own calls don't reach. A row's search opens with
  `pws=0` and, for a property on a country-code domain, that country's `gl`
  (`propertyCountry`, read from `resource_id`; `uk` is `gb`, generic endings
  such as .co, .io, .eu name none).
- **Verified** with `npm test`, the offline Collect spec (which now also pins
  the approximate count), and a stand-in for live Google: the unpacked build
  in a visible Chromium 156 on the saved `seo bandwagon` page, served at
  `www.google.com/search` by a local HTTPS server that answered every host,
  so nothing reached the network. Bars #1–#5 read 1, 3, 5, 6 and 7 counting
  everything, each below its result; Analyze kept Google the active, focused
  tab, opened one background tab per result, reused it on a second click and
  put the checklist line under each result; the access window showed the
  reason and Not now closed it. A live Google search in that Chromium got a
  CAPTCHA and was not retried. Chrome's own permission prompt can't be
  clicked from automation, so the granted half ran on a copy whose manifest
  grants `<all_urls>` at install.
- No new permission (the access window uses `chrome.windows`, which needs
  none); no install-warning change. **Data use:** less is sent, since the bare
  result domains no longer go to `quick-batch`; an Analyze capture is saved
  and synced as the popup's always was.

---

## Changelog — v1.10.1 (2026-10-27)

With Neon Night or Neon Day on, the new tab still showed the AUTO / NIGHT / DAY
switch at the top right, and clicking it did nothing (seen 2026-10-27 in Chrome
for Testing 151). `newtab.js` sets `hidden` on the switch and leaves it unbound
when a theme decides the page's look, but `.sp-appearance { display:
inline-flex }` in `popup.css` beat the browser's own `[hidden] { display: none
}`: an author `display` always does. Written as 1.9.6 (#137) and rebuilt on
1.10.0, which merged first.

- **`.sp-appearance[hidden] { display: none; }`**, beside the rule, as
  `.credits[hidden]` already does. Only the new tab ever sets `hidden` on the
  switch; the popup has none, and the side panel, page-checks panel and
  settings show theirs as before.
- **`tests/unit/appearance-hidden.test.js`** loads each page that has the
  switch with the sheets it links and checks it shows, and hides once `hidden`
  is set. jsdom's `getComputedStyle` lets `[hidden]` win regardless, so the
  test resolves `display` from the page's own rules by specificity and order;
  it fails without the new rule.
- No permission, host or content-script change; no data-use change.

---

## Changelog — v1.10.0 (2026-10-27)

Part C of the rank-drops design: the signed-in new tab answers "what moved,
which page, what to fix" at a glance. The site's progress feed has carried the
drops since website PR 3 (keepkalm/platform#518, `rankTracking.drops`), and
the installed 1.9.x tab already sent each rank-drop task to its drop page.
Built now, ahead of the Google results page work, and numbered as the next
minor (owner, 2026-10-27: "build part C").

- **Rank changes lead** (`src/newtab/newtab.js`, `[data-layout='account']`
  in `newtab.css`). One tracker at a time; with several, a switcher, opening
  on the one with the most drops (the feed keeps at most 5 a tracker, so ties
  go to the best lost position, then the feed's order; `trackerOrder`). Each
  drop: the keyword, from → to as the feed gives it (a drop is the window's
  start against now, owner ruling 2026-10-27, "down overall is down"; `to`
  null reads "out"), the page that lost it in full, "Google now ranks …
  instead" when the pages swapped, who holds the old position (`tookSpot`),
  "Next fix for this page" when that exact page has a capture (`fix`, shown
  with this extension's own title for the issue), and "Analyze this drop on
  seobandwagon.com →" (`analyzePath` through `progressLink`). Then the
  tracker's gains. Page addresses are linked only when they are http(s)
  (`webHref`).
- **Tasks beside, recent audits below.** The side column holds Tasks and has
  room for 1.14.0's top opportunities. Each recent audit shows the full
  address, the first two issues and the date, signed in or out
  (`auditDetail`); signed in, Latest capture and Next fix give way to them,
  since the audit rows and Tasks carry the same facts. The scan box stays,
  smaller.
- **No "Ask about this drop" link yet.** It opens the drop page's chat,
  which is part D and not built; the Analyze link already opens that page.
- **The `to` label** is "out" / "Out of the checked results now": the feed's
  tracker summary carries no `depth`, so the tab doesn't name a number.
- Signed out, or with the feed unavailable, the page is 1.9.5's layout with
  the new audit rows. The wallpaper stays at the window's foot on a page
  taller than the window (`background-attachment: fixed`).
- No permission, host or content-script change; no data-use change: the same
  `GET /api/extension/progress` request, at most one every 10 minutes.

---

## Changelog — v1.9.5 (2026-10-26)

People who installed the extension for its page checks found their new tab
replaced by our dashboard ("hijacked", owner, 2026-10-26). The original design
showed the dashboard only to people who installed one of our two Chrome themes,
and detected the theme with `management`; on 2026-10-18 the new tab came back
without the detection (owner ruling 2026-09-07 had declined both). 1.9.5 puts
the detection back (owner ruling 2026-10-26: "add the management permission and
build it").

- **The new tab follows the theme** (`src/lib/newtab-gate.js`). With Neon Night
  or Neon Day installed and on (found by store id, or by name for an unpacked
  copy), the dashboard shows in that theme's Night or Day; the saved Night/Day
  choice for the popup and panel is left alone (`SBWTheme.pin`). Without one,
  the page hands its tab to `chrome://new-tab-page/` before anything paints, so
  the person sees Chrome's own new tab, with an empty address bar (checked in
  Chrome 156).
- **A setting**: New tab, in settings: with a Neon theme (default), Always, or
  Never.
- **Chrome's usual items, optional**: a search box that searches with the
  person's own default engine (`chrome.search`) and their most visited sites
  (`chrome.topSites`), below the dashboard. Both are `optional_permissions`,
  asked for from the checkbox.
- **The prompt**: the popup shows "Your dashboard on every new tab: add Neon
  Night or Neon Day" until a theme is on or "Not now"; settings say which theme
  was found.
- **Install warnings** (measured with `getPermissionWarningsByManifest`): 1.9.4's
  three plus "Manage your apps, extensions, and themes". The optional
  permissions add none. As with 1.9.0, existing copies turn off on the update
  until the user accepts.
- **Chrome's own "Change back to Google?" dialog** still appears on the first new
  tab after install, even when the tab is handed to Chrome's own; its "Change it
  back" disables the extension (Chromium `extension_settings_overridden_dialog.cc`).

---

## Changelog — v1.9.4 (2026-10-23)

Clicking the icon on a page Chrome never lets an extension script (its own
pages, the new tab, other extensions' pages, the Chrome Web Store) left an
entry on `chrome://extensions` → Errors: "Analysis error: Could not establish
connection. Receiving end does not exist" (#129, from the owner's browser).
The popup swallowed the failed injection as "already injected", then sent the
analyze message to a tab with nothing listening, and logged Chrome's refusal
with `console.error`.

- **Those pages are named by address before anything is tried**
  (`SBWAnalysisErrors.unreadablePage`): the popup says why in plain words, with
  its own line for the Chrome Web Store and for a file while "Allow access to
  file URLs" is off, and logs nothing. Before, it said "Try refreshing", which
  can't help there.
- **A web page that still refuses the analyzer logs the injection's own
  error**, not the "Receiving end does not exist" that followed it.
- The side panel's Scan (`analyzeTab`) uses the same check, so a Chrome Web
  Store tab gets the store's line instead of "Reload it, then scan again".
- No permission, host or content-script change; no data-use change.

---

## Changelog — v1.9.3 (2026-10-21)

Signed in, Google links results directly instead of through `/goto`, and on
that layout two things on the "seo bandwagon" page counted as organic results
(`tests/fixtures/serp-google-social-profiles.html`, saved signed in): the five
sitelinks under result 1 and the AI Overview's own "AI Mode reply for seo
bandwagon" heading. `parseResults` returned 11 rows: seobandwagon.com seven
times, then LinkedIn at 8 instead of 2. Signed out the same blocks link through
`/goto` with no breadcrumb and were dropped only because they can't be placed,
so signed-out exports looked right.

- **Sitelinks count as part of their result**, as DataForSEO counts them. They
  sit in a table beside the result's title block rather than inside it, so the
  1.0 containment check missed them. Google wraps a result and its sitelinks in
  one `[data-rpos]` unit, an attribute rather than an obfuscated class, so a
  second h3 in an accepted result's unit is skipped. Where a page has no
  `data-rpos` (the 2026-09-16 commercial fixture), a block with no URL line and
  no site name on the same site as the result just above is a sitelink; a real
  second result from that site has both and is kept.
- **The AI Overview is left out.** Signed in, it sits inside `#rso` as
  `[data-subtree="aimc"]`, and its heading has no link, so it borrowed the
  answer's first citation. That container joins the rejected surfaces.
- The commercial, `/goto` and `site:` fixtures return exactly what they did in
  1.9.2; the commercial page's results are now pinned by a test.

---

## Changelog — v1.9.2 (2026-10-21)

Signed out, Google shows a social profile as "LinkedIn · SEO Bandwagon" over
"200+ followers": no URL breadcrumb, and a `/goto` link that can't be decoded.
`resolveResultUrl` placed such a result by its site name only for Reddit,
YouTube and Quora, so LinkedIn, Facebook and Instagram profiles were dropped
from the overlay, Copy and both exports, and every later position moved up.
Seen live on 2026-10-21 for "seo bandwagon" in Brave: page 1 showed LinkedIn
second, and the export held 4 rows, none of them linkedin.com, facebook.com or
instagram.com, which paid rank checks of the same search place at 2, 3 and 5.

- **`SITE_NAME_DOMAINS`** adds linkedin, facebook, instagram, tiktok and
  pinterest, each a name that maps to exactly one site. The row carries the
  site's origin and `urlResolved: false`, as Reddit's does.
- A name that is not one known site is still dropped rather than guessed.

---

## Changelog — v1.9.1 (2026-10-18)

The new tab page's account cards. Owner ruling 2026-10-18, verbatim: "Option
A: derive tasks from rank data and audits, as the endpoint plan recommends.
Build the progress endpoint that way."

- **Rank tracking** (signed in): per tracker, how many keywords sit in the top
  10 and the top 3 and how many moved up or down over 7 days, and the biggest
  movers, from the site's new `GET /api/extension/progress` (scope `progress`).
- **Tasks** (signed in): the next fix from the latest capture first, then the
  tasks the site derives from rank data: a keyword that left the top 10,
  failed or repeatedly missed checks, a tracker with no Search Console
  property. The separate Next fix card hides while Tasks is on screen.
- **At most one request every 10 minutes**: `accountProgress()` keeps each
  answer, refusal or 404 in `chrome.storage.session` (`sbwProgress`); a network
  failure is retried after a minute, so a request cut off when the tab moves
  on does not hide the cards for ten. Signed out, or with sync off, nothing is
  sent.
- **Works whichever ships first**: a 403 (a key minted before the `progress`
  scope) shows Reconnect, linking to the api-keys page; a 404 or a network
  failure (a site without the route) leaves only the local cards, as in 1.9.0.
- Links go through `siteUrl()` with a new `new_tab` surface.

---

## Changelog — v1.9.0 (2026-10-18)

A feature: the new tab page. Owner ruling 2026-10-18, verbatim: "Reverse the
2026-09-07 ruling: port the designed new-tab page into the main extension,
showing progress and tasks, and scope the API endpoint it needs." The
2026-09-07 ruling had declined the new-tab override and `management`; the new
tab page needs only the first, so `management` stays out.

- **What it shows**: up to five recent audits (newest capture per page, with
  the change since that page's previous capture), the latest capture's score,
  grade and "N of 14 checks", a local history line, and the **next fix**: the
  analyzer's first issue on that capture, with fix text built from the page's
  own numbers and a tool link where one fits. Ported from the Chrome-theme
  design package's new tab onto the shipped tokens, like the panel was.
- **No request on open**: `recentAudits()` reads the newest 50 `capture_*`
  keys (`chrome.storage.local.getKeys()` where Chrome has it), so a new tab
  opens without reading every stored capture. The design's account history
  line was not ported: it would send a request on every new tab, and the popup
  already shows it. Account-level progress and tasks need a website endpoint,
  scoped but not built.
- **Scan box**: a typed site opens in the same tab through the 1.8.4
  analyze flow (`analyzeResult`, now with `sameTab`; `analyze-link.js`
  `open(url, { tabId })`), and the popup analyzes it. A person's submit starts
  it. Words that are not an address get "Type a site address", never a search
  (Chrome Web Store: a new tab page must not change the user's search).
- **Appearance**: Night, Day and Auto, shared with the popup, panels and
  options. The page draws the Neon Night and Neon Day 1.0.1 wallpapers
  (seobw-themes, 3840 × 1080) as WebP, 53 KB and 68 KB, bottom-centred and
  unscaled the way Chrome places a theme's, because an extension's new tab
  hides the theme's own wallpaper. A footer link names the matching theme.
- **Install warning**: 1.9.0 adds "Replace the page you see when opening a new
  tab", so the update disables existing installs until the user accepts it
  (CHROMEWEBSTORE.md, Permissions Justification).

---

## Changelog — v1.8.4 (2026-10-17)

A fix on Google results pages. No permission, host or content-script change;
nothing new is sent.

- **Analyze runs the analysis**: each result bar's Analyze link opened the
  result in a new tab and stopped there; the popup analyzed it only after a
  separate click on the icon. A plain click now asks the worker to open the
  result and, once the page it lands on has loaded, opens the popup on it,
  which analyzes it. Ctrl/Cmd/Shift/Alt and middle clicks stay plain links,
  and an overlay orphaned by an extension reload falls back to the link.
- **One flow for both entry points**: `src/lib/analyze-link.js` opens the tab,
  waits for `complete` on a page that is not Google's redirect (`/goto`,
  `/url` on a Google host; a signed-out results page links every result
  through one), opens the popup 500 ms later, and stops waiting after 60 s.
  The context menu's "Analyze linked page" now uses it too, so a `/goto` link
  there no longer opens the popup on Google's redirect page.
- **A person starts every scan** (owner's rule 2026-10-14) still holds: each
  analysis follows one click on one result. Without "access to all sites"
  the popup on the new tab offers "Allow access to analyze other tabs"
  (S29); after that grant, Analyze runs straight through.

---

## Changelog — v1.8.3 (2026-10-17)

A development fix; the store package is the same as 1.8.2's apart from the
version. No permission, host or content-script change; data use unchanged.

- **An unpacked copy has the store ID**: `extension/manifest.json` carries the
  store item's public key as `"key"` (owner ruling 2026-10-17), read from the
  1.7.7 package Google's update server serves; its SHA-256 gives
  `dphmaddiedhkejfhabkfdenfphjljioj`. Before, Chrome derived an unpacked
  copy's ID from its folder path (`cmhdcep…` for the main checkout), so
  `seobandwagon.com/dashboard/api-keys`, which pings the store ID over
  `externally_connectable`, answered "Extension not detected" to a running
  copy ("Could not establish connection. Receiving end does not exist."),
  and settings were lost whenever the extension was loaded from another
  folder (seen 2026-10-01 and 2026-10-17).
- **The store package leaves it out**: `scripts/build-zip.mjs`'s
  `packageManifest` drops the `"key"` line and keeps every other byte of the
  manifest; it throws if the key is not on a line of its own. `check:zip`
  fails if the packaged manifest carries `"key"`.
- An unpacked copy and the store copy can no longer sit in one profile
  together, and the first load after this starts with empty settings
  (stored under the old ID). README → "Load unpacked" says so.

---

## Changelog — v1.8.2 (2026-10-16)

A fix for signed-out users on Google. No permission, host or content-script
change; data use unchanged.

- **"Connect your account" no longer opens a blocked page**: signed out (no
  API key, or a rejected one), each result's bar on a Google results page
  links "Connect your account". The link pointed at the extension's Options
  page, `chrome.runtime.getURL('src/options/options.html')`, but the overlay
  is a content script, so the click is a navigation from google.com to an
  extension page, which Chrome blocks unless the page is web-accessible.
  Every click landed on "… is blocked / This page has been blocked by Chrome /
  ERR_BLOCKED_BY_CLIENT". Users reported it as an error when they log in.
  The link now opens `seobandwagon.com/dashboard/api-keys` (tagged
  `utm_campaign=serp_overlay`, a new surface), which signs the user in if
  needed and connects the extension in one click through
  `externally_connectable`. The worker builds the URL from the stored API
  URL, so staging and localhost keep working, and sends it with the
  overlay's `no_key`/`unauthorized` reply (`src/lib/serp-stats.js`). Without
  a usable URL the bar shows the words unlinked. Options stays
  non-web-accessible on purpose: a web-accessible page lets any site detect
  the extension.
- **Guard**: `tests/unit/web-page-links.test.js` (new) fails when a content
  script or an injected file builds a `chrome-extension://` URL, or when the
  manifest makes anything web-accessible.
- Live, in Chromium with the unpacked extension and a fixture results page
  served at a google.com/search URL: 1.8.1's link landed on
  `chrome-error://chromewebdata/` reading "… is blocked … ERR_BLOCKED_BY_CLIENT";
  1.8.2's opened the connect page. Production answers that URL, signed out,
  with a 307 to `/auth/signin` carrying it as `callbackUrl`.

## Changelog — v1.8.1 (2026-10-14)

A lighter package. No permission, host, content-script or behaviour change.

- **Comments stay out of the store zip**: about 29% of the shipped code was
  comments (241 KB of 824 KB in 1.8.0), and every user downloads every byte.
  `npm run zip` now runs `scripts/build-zip.mjs` (new): JavaScript and CSS go
  through esbuild's parser with no minification, so names, line structure and
  formatting stay readable for store review and only comments (and quote
  style) change; HTML comments are removed; the manifest, icons and fonts
  are copied byte for byte. The zip is 222 KB, down from 327 KB (858 KB →
  629 KB unpacked). The source keeps its comments; `KEEP_COMMENTS=1` packages
  it as is. esbuild is a dev dependency only. A test builds the package and
  checks its file list, that comments are gone, that code that looks like a
  comment (URLs, regular expressions) survives, and that binary files are
  untouched. Live checks on the stripped package matched 1.8.0 throughout.
- **Dead code**: the worker's `getLocalCaptures` message handler (nothing has
  sent it since History reads storage itself) and the popup's unused
  `dataRowHtml` helper are removed.

## Changelog — v1.8.0 (2026-10-14)

The first feature of the 1.8 line: **collect Google results pages (#45)**.
No permission, host or content-script change.

Google ignores `&num=` (tested 2026-10-13), so checking a keyword's top 50
means five pages, and every page numbers its results from 1. Pages also
overlap and reshuffle between loads. The issue proposed a "Capture top N"
action that walked the pages itself; the owner's rule (2026-10-14) is a
human in the loop, since Google's terms rule out automated scraping, so
nothing here loads or walks a page on its own:

- **Add page N** (the overlay's new "Collect pages" row) adds the page you're
  on. **Next page →** is Google's own Next link (`#pnnext`); **Web results
  only** looks up Google's own Web tab link when clicked (`udm=web` today;
  it sits in the tab row's "More" menu, filled in after load) and its pages
  collect separately.
- `src/lib/serp-collect.js` (new) keys a collection by query, `gl`, `hl`,
  `uule` and `udm`, keeps up to 10 pages ordered by Google's offset, and
  combines them: deduped by URL in page order (a repeat from an earlier page
  is left out and counted), an exact absolute position while every earlier
  page was added (blank after a gap, with a note), and, when a page is added
  again, which results moved and from where (the second pass that shows how
  stable the page is). The worker keeps collections in
  `chrome.storage.session` (`serpCollect`, 20 searches per session); a
  content script can't use session storage itself (#50).
- **Copy collected** / **Export collected CSV**; the popup on a results page
  says what's been collected for that search. Every export gains
  **Absolute position** (on page 1 alone, the position; blank on a later
  page on its own) and **Collection notes**, after the existing columns. The
  overlay's Copy results now builds its table from the CSV's own column list
  (`SBWSerp.resultsToTsv`) instead of a second copy of it.
- Live, `best crm for nonprofits`, signed out, five pages added by click:
  47 results parsed, 8 repeats left out, 38–39 unique results with exact
  positions 1…N. Two runs minutes apart swapped #1 and #2 and held 8 vs 9
  results on page 1, which is the reshuffling #45 described. The Web tab
  parsed 10 of 10.

## Changelog — v1.7.9 (2026-10-14)

Fixes from the 2026-10-12 static review (S1–S63), each confirmed at runtime
on 1.7.8 before it was fixed (`harness/verify179.mjs`, `verify-idle.mjs`,
local fixture pages). No permission, host or content-script change.

- **Non-HTML tabs say what they are; a failed analysis says so (#89, #63;
  S32)**: on a raw SVG the analysis threw (no `document.body`) and
  `analyzePage().then(sendResponse)` had no `.catch`, so the popup sat on
  "Analyzing page…" for good; a PDF was scored as a page (25, "Missing
  title"). The analyzer now answers `{ error: 'not-html', kind }` for a PDF,
  SVG, image, XML (sitemaps, feeds), JSON or text tab and `{ error:
  'analysis-failed' }` when it throws; the popup and the page-checks panel
  show "NOT A WEB PAGE · This tab shows a PDF…" or "COULDN'T FINISH THE
  ANALYSIS" (`src/lib/analysis-errors.js`, new, injected with the analyzer in
  all four lists). The listener also stopped returning `true` for messages it
  doesn't answer.
- **Tracking links (#92; S43)**: a correct page opened as
  `/en?utm_source=…` read **NOT INDEXABLE** ("canonical points to another
  URL"), "Missing self-referencing hreflang", and NO RETURN on every
  alternate, because the comparisons used the raw URL. `utm_*`, `gclid`,
  `fbclid`, `msclkid`, `srsltid` and similar are dropped before comparing
  (`TRACKING_PARAMS`, the same list in `hreflang.js` and `redirect-chain.js`;
  a test keeps them equal). Other query strings still count. Raw-HTML
  hreflang hrefs decode `&amp;`.
- **The page's own hreflang entries read SELF (#91; S42)**, not UNREACHABLE
  (they were never fetched, so had no record).
- **"View as" shows the switched analysis (#93; S44)**: the 5-minute tab cache
  was cleared only on a URL change, and the UA switch reloads the same URL.
  It's now cleared on any reload and by the switch itself.
- **Visible text (#87)**: headings, the outline, link anchors, keyword density,
  n-grams and word counts read `textContent`, which joins the text either side
  of a `<br>` or two blocks ("SEO thatactually works" on seobandwagon.com).
  `visibleText()` in `lib/dom-extraction.js` treats `<br>` and block edges as
  spaces.
- **Local captures make room by size (#90; S36)**: measured 17–77 KB per
  capture (35 KB average), so `chrome.storage.local`'s 10 MB filled at ~290,
  under the 500 cap, and every save after that failed with only a
  `console.error`. `autoSaveLocal` now removes the oldest captures before
  writing until the new one fits in 8 MB and at most 500 remain.
- **History search (#62)**: every typed word must appear in the URL, host or
  title, with spaces, hyphens, underscores, dots and slashes alike ("local
  seo" finds `/local-seo`); an empty result says "No captures match …".
- **Ads by whole-word label (#94; S5)**: `[aria-label*="Ads" i]` also matched
  "Downloads", "Threads", "Leads"; the label must now contain "Ads" or
  "Sponsored" as a word.
- **Test debt**: `.nvmrc` and `engines` pin Node 20–24 (on 25+ Node's own
  `localStorage` shadows jsdom's and `theme-mode.test.js` fails).
- **A person starts every scan (S55, S53, S29, S34)**: owner's rule, 2026-10-14
  — Google's terms rule out automated scraping, so nothing reads a page
  without a click. The side panel's Page checks analyzed, saved and (signed
  in) synced every page on each tab switch and page load; once "access to all
  sites" was granted that was every page browsed. It now shows a result
  already taken for the page or waits for "Scan this page"; opening the panel
  (a click) still scans the tab it opened on. Live: with access, a reload and
  a navigation added no capture; the click added one. Where the extension has
  no access to a tab (the panel on a tab whose icon wasn't clicked, S53; the
  tab "Analyze linked page" opens, S29) the panel and the popup offer "Allow
  access to analyze other tabs", which requests the existing optional
  `<all_urls>` from that click; the consent text (`ALL_URLS_REASON`) and the
  listing say so. The worker's `openSidePanel` fallback, which could never
  open anything, is gone (S34); the context menu's `openPopup()` calls catch
  their rejection.

Checked and **not** confirmed, so not changed: S41 (a redirect hop missed when
a navigation wakes the worker: the hop was captured after a 32 s idle stop)
and S40 (a long hreflang check outliving the worker: 40 alternates at 9 s
each, 180 s, worker alive throughout and all 40 answered).

## Changelog — v1.7.8 (2026-10-13)

Full-page proof off the popup, from the 2026-10-12 test pass and the 1.7.7
smoke test. No permission, host or content-script change.

- **A capture outlives the popup (#48)**: `runScreenshot()` drove the scroll
  loop, the canvas and the finished blob from the action popup, which closes
  on any click away or tab switch. A long page (10–20 s) was lost, and so was
  a proof not yet downloaded. The loop (`src/lib/fullpage-capture.js`, moved
  from `src/popup/`) now runs in the service worker with an `OffscreenCanvas`
  drawer; `src/lib/fullpage-runs.js` (new) keeps one capture per tab the way
  `link-check-runs.js` keeps link checks, mirrors its state to
  `chrome.storage.session`, and stores the finished image in IndexedDB
  (`src/lib/proof-store.js`, new: a Blob of several MB doesn't fit session
  storage). The Citations tab talks to it over a `fullpage-proof` port and
  reattaches when reopened. A capture Chrome stops mid-run is reported as
  interrupted (the page's watchdog has already restored it). Cancel, the ✕ on
  a result, a new capture or closing the tab removes it; proofs are cleared
  on browser start and on update. Live (headless Chromium, popup closed 2.5 s
  into the capture): seobandwagon.com/ and a Wikipedia article both finished,
  the page was scrolled back, and the reopened popup read the image.
- **Smaller proofs, with a time estimate (#51)**: full-page proofs are JPEG at
  quality 0.85 (white under every frame, so nothing needs alpha): 1.6 MB →
  1.06 MB for seobandwagon.com/ (1366×10436) and 4.36 MB → 2.6 MB for the
  Wikipedia article (1366×11327), with text still crisp. Less than the 5–10×
  hoped for: these pages are mostly text and gradients. WebP was ruled out:
  it can't encode images taller than 16,383 px, and proofs go to 32,766. The
  progress line adds the time left ("Capturing 3 of 14 · about 6 s left"),
  first at the 550 ms capture pace, then from the frames' real average (live:
  7.7 s estimated, 7.9 s taken). The popup says the capture keeps going if
  it closes. The download is `citation-<host>-<date>.jpg`; the visible-area
  proof stays PNG.
- **Switching tabs says so at once (#64)**: Chrome runs no animation frames in
  a background tab, so the page helper's two `requestAnimationFrame` waits
  never ended, and the capture stopped 6 s later with "The page stopped
  responding". Each wait is now capped at 100 ms, and the loop checks the
  active tab before every scroll as well as before every capture. Live: the
  error is recorded as soon as the tab changes, with the right message.

## Changelog — v1.7.7 (2026-10-13)

Small correctness fixes from the 2026-10-12 test pass. No permission, host or
content-script change.

- **Signed out, the results overlay sends nothing; its stats cache works
  (#50)**: the overlay cached domain stats in `chrome.storage.session` from
  the content script, which Chrome refuses ("Access to storage is not allowed
  from this context", once per bar), so every read missed and every results
  page re-asked every domain. It also reached the API through a generic
  `sbwFetch` bridge that skipped the "no key, no request" rule, so a
  signed-out user's result domains were POSTed to `/domain/quick-batch`
  anyway and answered 401, contrary to `docs/CWS-LISTING.md` §5. The overlay
  now sends `{ action: 'serpStats', domains }` to the worker and keeps a
  per-page map; the worker (`src/lib/serp-stats.js`, new) caches per domain
  for 10 minutes in session storage and calls `SBW.quickBatch`, which returns
  `no_key` without a request. The `sbwFetch` bridge is gone (the overlay was
  its only caller). Live, signed out: 1.7.6 POSTed and logged 9 storage
  errors on one page; 1.7.7 sends nothing and logs none. Bars still read
  "Connect your account".
- **Side panel "Page checks →" opens (#49)**: `setOptions` alone doesn't
  replace a panel open for the whole window, so the click did nothing; it
  now also calls `sidePanel.open({ tabId })`, as `panel.js`'s `openPanel()`
  does. Live: the page-checks panel opens ("13 of 14 passed").
- **The popup on a results page says what the overlay read (#56)**: it asks
  the overlay (`serpStatus`) and shows "Found N results…" with where the
  toolbar is, or "Couldn't read the results on this page", instead of always
  promising a bar under each result.
- **Approximate absolute position (#45, the patch-sized part)**: results
  exports gain an "Absolute position (approx.)" column, last so existing
  columns don't move: Google's `start` offset plus the position on the page.
  `buildSearchUrl` no longer emits `num`, which Google ignores.
- **Flash text cleared (#54)**: a Copy button's text no longer reads "Copy
  PAA (9)Copied" after the flash ends.
- **Export names no longer collide (#55)**: `SBWCsv.csvFilename` (links,
  hreflang, redirects, render diff, structured data, headings, images) adds
  the page's path slug and the UTC time to the second; the analysis JSON uses
  it too; SERP CSVs add `-p<page>` and seconds.
- Tests: `serp-stats.test.js` (8, including the real `SBW.quickBatch` with no
  key: no fetch); the overlay test stub now refuses `chrome.storage.session`
  like a real content script (the permissive stub is how #50 passed); 19 of
  the updated overlay, parser and CSV tests fail on 1.7.6.

---

## Changelog — v1.7.6 (2026-10-13)

Link check outlives the popup, from the 2026-10-12 test pass. No permission,
host or content-script change.

- **A check keeps going when the popup closes (#47)**: the action popup
  closes on any click away or tab switch, and the worker aborted the run on
  the port's disconnect; reopening showed "Check N links" again with every
  result gone. Runs now belong to the worker, one per tab
  (`src/lib/link-check-runs.js`, new): the popup attaches on open and detaches
  on close, progress is mirrored to `chrome.storage.session` at most every
  500 ms (each write also keeps the worker from idling out), and a reopened
  popup shows the progress so far or the finished results. If Chrome stopped
  the worker mid-run, the next attach resumes the links not yet checked. Only
  Cancel, "Check again" (new, on the results) or closing the tab ends a run. The
  port protocol is now `attach` / `start` / `cancel` → `state` / `progress` /
  `done` / `cancelled` / `error`; `preview/stub.js` speaks it, with a new
  `link-check-reattach` state. Live: popup closed at 50 of 300 links, the
  worker's saved run went on 92 → 152 → 297 with no popup open.
- **Chrome Web Store links read "Can't check" (#46)**: Chrome never lets an
  extension fetch the Web Store, so every such link failed as a broken
  NETWORK result (5 on seobandwagon.com/seo-chrome-extension, including our
  own install link). `SBWLinkCheck.isUncheckable` skips them without a
  request; they get their own chip and a note, and never count as broken.
- **Faster (#52)**: 4 requests per host and 10 overall (was 2 and 6), and the
  GET retry after a failed or refused HEAD gets its own 10 s timeout instead
  of whatever the HEAD left. Live, 300 links on Wikipedia's SEO article:
  4.0–5.0 s (1.7.5: 6.0 s warm, 17.1 s cold).
- Tests: `link-check-runs.test.js` (12) and three `link-check.test.js` cases
  for #46. Each runner behavior was checked by breaking it on purpose:
  aborting on detach, skipping resume, and fetching Web Store links each fail
  the tests meant to catch them.

---

## Changelog — v1.7.5 (2026-10-12)

SERP overlay and full-page proof fixes from the 2026-10-12 test pass
(issues #41–#56). No permission, host or content-script change.

- **Results linked through Google's redirects (#41)**: on signed-out results
  pages Google links its own properties directly and every other site through
  an opaque `/goto?url=CAES…` token, with the destination nowhere in the
  markup. `parseResults` (`src/lib/serp.js`) required `a[href^="http"]`, so it
  read none of them: "Copy results (0)", no bars, a header-only CSV. It now
  accepts `/goto` and `/url` links and resolves them in order: `/url?q=`,
  then `data-curl`/`data-surl`, then the origin in the `<cite>` breadcrumb,
  then a short site-name map (Reddit, YouTube, Quora). A row known only by its
  origin carries `urlResolved: false`, dedupes on the redirect so two pages on
  one site aren't merged, and its bar's Analyze link opens Google's own link
  (non-enumerable `row._href`). Live, signed out, page 1: "rank tracking
  software" 0 → 9 of 9 results, "seo chrome extension" 0 → 7 of 10 (the rest
  are Google properties, #42).
- **Google's own properties are results (#42)**: `bareDomain` dropped every
  `*.google.*` host as "internal", so Chrome Web Store listings (ours
  included), Search Console, Search Central, support.google.com and the rest
  never appeared and every later result moved up. Internal now means Google's
  navigation only: the accounts/consent/myaccount/policies/webcache/maps hosts,
  and search, redirect, settings and vertical paths (`/search`, `/url`,
  `/goto`, `/imgres`, `/maps`, `/intl`, the homepage, …) on `google.<tld>`.
  Live, page 1: "seo stats chrome" 0 → 9 of 9 results (with #41), "seo chrome
  extension" 9 of 10, "google search console" 8 of 9.
- **Copy PAA and Copy results copy again (#37)**: both always flashed "Copy
  failed". `navigator.clipboard.writeText()` rejects in a content script
  ("NotAllowedError: Write permission denied"), since the isolated world
  doesn't inherit the page's clipboard grant, and the error was discarded.
  `copyText` (`src/overlay/serp-overlay.js`) now copies with
  `execCommand('copy')` through an off-screen textarea, which needs only the
  click's user activation, then restores focus and the page's selection; the
  async API stays as a second try, and a failure is logged. The
  `clipboardWrite` permission would also have fixed it, but it carries the
  "Modify data you copy and paste" warning, which disables the extension on
  update until each user accepts it. Verified live, signed out, with default
  permissions: Copy PAA 4 → 9 questions after expanding, Copy results the
  full table. `MANUAL_SMOKE_TEST.md` now says to paste after every Copy.
- **Empty results are reported, not exported (#44)**: with 0 rows, "Copy
  results" flashed "Copied" over a header-only table and "Export CSV"
  downloaded a header-only file, which is how #41 went unnoticed; "Copy PAA"
  with no questions copied an empty string, wiping the clipboard. Now the
  buttons flash "No results found" / "No questions found" and touch neither
  the clipboard nor Downloads. A page that has result headings but yields no
  rows logs one console warning per page (heading and redirect-link counts),
  flagged on the document so a re-injected script stays quiet.
- **Full-page proof survives a page that shifts a few px (#43)**: the loop
  threw away the whole capture when a scroll landed more than 1px from the
  plan. After `fpHideFixed` takes a sticky header or fixed bar out of the
  layout a page can get a few px shorter, so the last scroll falls short:
  seobandwagon.com/seo-chrome-extension (asked 13429, got 13425, 18 frames
  lost) and the seobandwagon.com home page both failed every time. The loop
  (`src/popup/fullpage-capture.js`, `adjustFrame`) now reads each frame's rows
  from where the window actually is when they're on screen. On the last frame
  up to a quarter screen of rows that no longer exist stays white at the
  bottom; a frame whose rows would leave a gap mid-image still fails with the
  same message. Both pages now capture (1366×14242, 1366×10436), with no seam
  at the adjusted frame; Wikipedia still captures as before.
- `tests/fixtures/serp-google-goto-links.html` is a real signed-out page
  ("seo stats chrome", 2026-10-12); `tests/unit/serp.test.js` and
  `serp-overlay.test.js` add 27 tests, 20 of which fail on 1.7.4; `fullpage-capture.test.js` adds 7 for #43, 3 of which fail on 1.7.4 (1008 tests in all, 974 on 1.7.4).

---

## Changelog — v1.7.4 (2026-10-09)

Onboarding, and links to seobandwagon.com that GA4 can attribute. No
permission, host or content-script change.

- **Welcome tab**: on `runtime.onInstalled` with reason `install` only, one tab
  opens at `https://seobandwagon.com/seo-chrome-extension/welcome?ref=install`
  plus the UTM tags (campaign `install`). Updates, Chrome updates and
  shared-module updates open nothing.
- **Uninstall survey**: every `onInstalled` (install and update, so existing
  users get it on updating) calls `runtime.setUninstallURL` with
  `https://seobandwagon.com/seo-chrome-extension/uninstalled?ref=uninstall&v=<version>`
  plus the UTM tags (campaign `uninstall`). The version is the only thing it
  carries.
- **UTM tags**: every page of ours the extension opens carries
  `utm_source=chrome_extension&utm_medium=extension&utm_campaign=<surface>`,
  surface one of `popup`, `options`, `citations_tab`, `side_panel`, `install`,
  `uninstall`. Built by the new `src/lib/site-links.js`; only the privacy link
  was tagged before, and with the source alone.
- `tests/unit/site-links.test.js` covers the URLs and the install-reason
  rule, fails on an untagged static `href` to seobandwagon.com anywhere under
  `extension/src`, and on a script that opens one of our paths without
  `siteUrl()`.
- Both pages are website work (keepkalm/platform) and must answer 200 before
  1.7.4 is submitted.

---

## Changelog — v1.7.3 (2026-10-07)

1.7.2 was never submitted; 1.7.3 is 1.7.2 with the store listing's words
brought in line with what ships. No permission change.

- **Short description** (`extension/manifest.json` `description`, the store's
  summary): "a score with fixes" became "a score and the issues it finds". The
  popup lists issue labels such as "Missing H1" in check order, with no fix
  text (`lib/content-analysis.js`, `calculateSEOScore`).
- **Detailed description** (`docs/CWS-LISTING.md`): "a short list of fixes"
  became the issues it found, with the letter grade placed on the toolbar icon
  where it shows; "Every section exports a CSV" became the sections that do,
  plus the whole analysis as JSON.
- `tests/unit/listing-copy.test.js` now holds the short description equal to
  the listing doc's and keeps "fix" out of both.

---

## Changelog — v1.7.2 (2026-10-06)

Reviews are the extension's call to action (owner, 2026-10-05), plus the
full-page proof follow-ups deferred from 1.7.0. No permission change.

- **"Rate us"** in the popup footer and a "Rate it on the Chrome Web Store"
  line on the options page. Both read the store reviews URL from
  `src/lib/review-prompt.js`, the same one the one-time review prompt uses.
- **Full-page proof** (`src/popup/fullpage-capture.js`): progress reads
  "Building the image…" while the PNG is encoded, and a Cancel pressed then
  now cancels. Every message to the page is bounded at 6 s, so a tab whose
  helper died, for example after an extension update, ends with "The page
  stopped responding" instead of a capture that never finishes.
- **Capped-page label** (`src/lib/fullpage-plan.js`): the captured height
  rounds down and the page height rounds up, so it can never read
  "first 32,800 of 32,800 px".

---

## Changelog — v1.7.1 (2026-10-01)

Fixes from the first real-browser check of full-page proof, on a Datanyze
company page. No permission change.

- **Cookie banners no longer repeat down the proof.** Fixed and sticky elements
  were hidden after the first frame with `visibility: hidden`, but banners that
  set `visibility: visible` on their own text still drew it, without its
  background, over every frame. Hidden elements now also get `opacity: 0`,
  which nothing inside them can override (`src/content/page-scroller.js`).
- **No scrollbar strip at each frame's edge.** macOS shows its overlay
  scrollbar for a moment after every scroll; the page's scrollbar is now hidden
  (`scrollbar-width: none`) while the capture runs and restored afterwards.

---

## Changelog — v1.7.0 (2026-10-01)

The first feature minor since 1.6.0.

- **Full-page proof screenshots.** The Citations tab's SCREENSHOT tile now
  scrolls the page and stitches every frame into one PNG, instead of saving only
  what is on screen; "Visible area only" keeps the old one-frame capture. Three
  new modules: `src/lib/fullpage-plan.js` (the frame planner and the proof
  label), `src/content/page-scroller.js` (injected on demand to measure and
  scroll the page, hide fixed and sticky elements after the first frame, and put
  everything back) and `src/popup/fullpage-capture.js` (the capture loop, with
  progress, Cancel and a tab check before every frame). The proof stays a local
  PNG download; nothing is uploaded.
- **No permission change.** The page helper is injected with the existing
  `activeTab` + `scripting`; no new permission, host permission or content-script
  match, and the service worker is unchanged.
- **Limits, stated honestly.** Chrome allows two screenshots a second, so frames
  are spaced at least 550 ms apart, with one retry after a second on the
  rate-limit error. The stitched image is capped at 32,767 px tall and 100M
  pixels in all; a taller page is captured from the top and labelled
  `FULL PAGE · first N of M px`, and a page too large to stitch offers "Capture
  visible area instead". A page that scrolls inside a panel is labelled
  `VIEWPORT · page scrolls inside a panel`, not passed off as full page.

---

## Changelog — v1.6.1 (2026-09-24)

The first submission since 1.2.0. 1.6.0 was uploaded as a dashboard draft but
never published (it lacked six permission justifications), so the store goes
from 1.2.0 straight to 1.6.1; everything in the 1.6.0 changelog below ships
with it. Fixes since the 1.6.0 bump, and no permission changes:

- **Search Console compare mode is two inline badges and nothing else** (#13,
  `cd5df0e`). A percent-change badge on each metric card and inside each changed
  cell; the sort, filter and copy tools are gone.
- **Search Console row icons stay on the Queries tab** (#20, `0f401c5`). Tab
  detection fails closed: when the extension cannot tell which tab is showing,
  it adds nothing. It re-checks on every in-page navigation, and icons are
  removed as soon as the report leaves Queries.
- **The SERP export captures what the results page actually shows** (#22,
  `7823bba`). Each row carries the description, date, rating, site name,
  display URL and breadcrumb, plus the search's context (query, country,
  language, location, page, result stats, related searches, People also ask).
  Built against two real saved Google results pages, now the test fixtures.
- **Version bookkeeping.** `npm run bump`, the CI bump check and the version
  test above; `package.json` and `package-lock.json` now match the manifest.

---

## Changelog — v1.6.0 (2026-09-06)

- **Appearance (2026-09-07)** — Night / Day / Auto for the popup, both side
  panels and Settings, from one stored key. Two matching Chrome themes ship as
  separate Web Store items (now in their own repo, seo-bandwagon/seobw-themes).
- **Page-checks panel (2026-09-08)** — a second side panel showing the current
  page's checks, opened per tab from the existing panel's footer. No manifest
  change, no new permission. The 14 checks moved to `src/lib/sub-scores.js` so
  the popup and the panel cannot disagree.

Extension competitor-parity work (Phase 3 of the SDD plan). Adds a broken-link
checker, an indexability panel (redirect chain, headers, X-Robots-Tag),
hreflang validation with return-tag checks, a raw-HTML-vs-rendered-DOM
comparison with a per-tab user-agent switcher, structured-data validation
(JSON-LD/Microdata/RDFa) with rich-result eligibility, a re-enabled and
rewritten SERP overlay (stats bar, results/PAA export, location simulator), a
right-click "SEO Bandwagon tools" menu, CSV export for headings/images/links,
nofollow/UGC/sponsored link surfacing, and a one-time review prompt. New
manifest permissions: `webRequest`, `webNavigation`,
`declarativeNetRequestWithHostAccess`, and the optional `<all_urls>` host
permission (requested on first use, never at install); a new content-script
match on Google's own results pages.

- **Broken-link checker** (`src/popup/link-check.js`, new "LINK CHECK" section
  in the SEO Analysis tab) — collects every `a[href]` on the page
  (`collectLinks` in `src/content/analyzer.js`, capped at 300, deduped by
  normalized URL) and probes each one from the background service worker
  (`HEAD`, retried once as `GET` on a 405/501 or a network error; 10 s
  timeout; per-host concurrency 2, global concurrency 6 — see
  `src/lib/link-check.js`). Results group into ok/redirect/4xx/5xx/timeout/
  network chips, can be highlighted on the page (`highlight` action, type
  `broken`), and export to CSV (`src/lib/csv.js`, RFC 4180, UTF-8 BOM).
  The check never runs on its own — it starts only from a real click on
  "Check N links".
- **Optional `<all_urls>` permission** (`src/lib/perms.js`) — requested only
  when you click "Allow access to check other sites" in the Link Check,
  Indexability or Hreflang section, never at install and never automatically.
  Revocable any time from the extensions page.
- **Indexability panel** (`src/popup/indexability.js`, new "INDEXABILITY"
  section in the SEO Analysis tab, directly after "Page Meta") — the
  background service worker observes the current tab's main-frame redirect
  chain, final status, and a fixed set of response headers via
  `chrome.webRequest`/`chrome.webNavigation` (`X-Robots-Tag`, `Cache-Control`,
  `Content-Type`, `Link`, and whether HSTS/CSP are present — see
  `src/lib/redirect-chain.js`), only once you've granted the same optional
  `<all_urls>` permission — the same permission card as Link Check's shows
  when it hasn't been. Combines that with the page's DOM `meta[robots]`/
  canonical to render an indexable/not-indexable verdict, shows the hop-by-hop
  chain (with client-side-redirect and loop detection), lets you trace a
  different URL from a background tab, and exports the captured hops to CSV.
  Nothing captured is sent anywhere; it lives in `chrome.storage.session` and
  clears when the tab closes.
- **Hreflang validation with return tags** (`src/popup/hreflang.js`, new
  "HREFLANG" section directly after Indexability; `src/lib/hreflang.js`) —
  the content script's `analyzeHreflang()` now runs every declared
  `<link rel="alternate" hreflang>` tag through BCP 47 canonical-form
  validation (a wrong-case tag like `EN-us` is told apart from a
  structurally invalid one), and flags duplicate language tags, the same
  URL declared under multiple tags, relative hrefs, a protocol that differs
  from the page, and the existing missing-x-default/missing-self-reference
  checks. A page with no hreflang tags gets a one-line note in Page Meta
  instead of an empty section. "Check return tags (N)" — gated on the same
  optional `<all_urls>` permission, requested only on click — fetches each
  declared alternate from the background worker (capped at 50 URLs, 2 per
  host / 4 global concurrency, 10 s timeout, at most 256 KB of body read per
  page) and reports whether each one's own hreflang set links back to this
  page (yes / no / unreachable), exporting to CSV.
- **HTML vs rendered DOM diff + user-agent switcher** (`src/popup/
  render-check.js`, new "RENDERING" section directly after Hreflang;
  `src/lib/html-diff.js`, `src/lib/ua-switch.js`) — "Compare raw HTML with
  rendered DOM" fetches the current tab's own URL a second time from the
  background worker (unrendered; same optional `<all_urls>` gate, 10 s
  timeout, 1 MB body cap) and diffs it field-by-field against the page's
  already-computed analysis (title, meta description, canonical, robots,
  H1–H6 counts, link/image/JSON-LD counts, approximate word count, hreflang
  count), rendering a static/hydrated/JavaScript-rendered verdict and
  exporting the row table to CSV. "View as" adds a preset selector
  (Googlebot Desktop, Googlebot Smartphone, Bingbot, iPhone Safari, or
  Default) that rewrites the User-Agent header for exactly the current tab
  via a `declarativeNetRequest` session rule and reloads it — for testing
  server-side rendering and cloaking, never for bypassing a paywall or
  "seeing Google as a bot." The rule is removed the moment you switch back
  to Default or close the tab; a badge chip on the section header shows
  when an override is still active. New manifest permission:
  `declarativeNetRequestWithHostAccess` (works with the same optional
  `<all_urls>` grant; no static rulesets ship with the extension).
- **Structured data validation** (`src/popup/structured-data.js`, new
  "STRUCTURED DATA" section directly after Rendering; `src/lib/
  structured-data.js`) — the content script now extracts every JSON-LD
  `<script>` block (flattening `@graph` and top-level arrays recursively — a
  `@graph` member that's itself an array or that nests its own `@graph` is
  flattened too — capturing a parse error as its own item rather than
  dropping the whole block, and stripping a wrapping HTML comment or CDATA
  section first), every WHATWG microdata `[itemscope]` tree (nested
  itemscopes become nested items; properties referenced via `itemref`
  elsewhere in the document are resolved in too; `content`/`href`/`src`/
  `datetime` attribute value rules, with `href`/`src` resolved to an
  absolute URL the same way the browser resolves them), and every basic
  RDFa Lite `[typeof]` tree, then validates each item's properties against a
  required/recommended table for Article (incl. NewsArticle/BlogPosting),
  Product, LocalBusiness (and around 100 subtypes it recognizes — Plumber,
  Electrician, Restaurant, Dentist, and the rest of schema.org's own
  LocalBusiness tree), Organization, Person, BreadcrumbList, FAQPage, HowTo,
  Recipe, Event, VideoObject, Review/AggregateRating, WebSite, WebPage, and
  JobPosting — plus specific shape checks (a genuinely unrecognized `@type`
  — as opposed to a real schema.org type we just don't have a
  required-property list for yet, which gets a note instead — every offer
  in an `offers` array missing `price`/`priceCurrency` (or `lowPrice` for an
  `AggregateOffer`), a non-ISO-8601 `datePublished`, an `image` that isn't a
  URL or ImageObject, a BreadcrumbList item without `position`, a FAQPage
  `mainEntity` without `acceptedAnswer`). "Eligible for" lists a Google
  rich-result feature only when that item's required properties are all
  present, **and only for rich results Google currently shows** — never
  "will get." FAQPage and HowTo are validated as markup like any other type,
  but Google retired both rich results, so a complete item there shows
  "Valid markup; Google no longer shows a rich result for this type" instead
  of appearing in Eligible for. No fetch, no permission: everything here
  reads only the current page's own already-loaded DOM. Items export to
  CSV; each item's underlying data copies as JSON — but only type names and
  property NAMES are ever saved to a synced capture, never property VALUES.
  The popup footer's new "About & credits" link opens a small in-popup panel
  (`src/lib/credits.js`) crediting schema.org (CC BY-SA 3.0) and Google
  Search Central's structured-data documentation (CC BY 4.0) for the
  required/recommended tables, with a source link per type category;
  Google tools are named nominatively, no logos.
- **SERP overlay, re-enabled and rewritten** (`src/overlay/serp-overlay.js`,
  `src/overlay/serp-overlay.css`, new `src/lib/serp.js`) — registered as a
  content script on `google.com` and nine other Google TLDs' `/search`
  pages, additive only: a `.sbw-serp-bar` appends under each organic result
  (never inside the title/URL area, never near an ad — the parser excludes
  `[data-text-ad]`/`#tads`/`#bottomads`/`[aria-label*="Ads"]` blocks
  outright) showing the domain and a stats lookup, and a `.sbw-serp-tools`
  toolbar appends once after the results container with **Copy results
  (N)** (TSV), **Export CSV**, **Copy PAA (N)**, and a location simulator.
  The stats lookup sends only bare domain names (deduped, capped at 20) to
  `POST /api/domain/quick-batch` through the background worker's existing
  bridge — never the query, never a title or snippet — cached in
  `chrome.storage.session` for 10 minutes; a signed-out/rejected key shows
  "Connect your account" once, with no retry. Results and PAA questions
  stay entirely client-side (clipboard/CSV). The location simulator builds
  a Google search URL (`uule`, `gl`, `hl`, optional `pws=0`) from a
  54-metro preset list or a typed canonical name, and opens it — or two
  locations at once via "Compare in two tabs" — described as "opens a
  search with location parameters," never as seeing Google as a bot. The
  old `/serp/collect` and `/analyze` calls, and the analyzer bootstrap that
  ran on Google's own results pages, are deleted outright, not disabled;
  the popup now shows a one-line notice on a Google results page instead
  of running the normal page analyzer there.
- **Context-menu SEO tools** (`src/lib/tool-links.js`, `src/background/
  service-worker.js`, new "SEO Bandwagon tools" submenu) — Open in Google
  Search Console (URL inspection), Open in Wayback Machine, Open in
  PageSpeed Insights, Test with Rich Results Test, `site:` search for this
  domain, Search Google for the selected text in quotes (selection only,
  capped at 200 characters), and Open sitemap.xml / robots.txt. Every URL
  is built from `new URL(pageUrl)` — never a string-split of the origin —
  with every user-controlled part percent-encoded; a non-http(s) page makes
  the click do nothing. The same seven page-scoped items (everything but
  the selection search) also render as a small TOOLS row under the popup
  header (`src/popup/tools.js`). Nothing is fetched by the extension for
  any of these — each just opens a new tab. Google's own tools here are
  named nominatively, no logos, and get their own "About & credits" rows
  alongside PageSpeed Insights and the Wayback Machine
  (`src/lib/credits.js`).
- **Headings outline export + ARIA heading support** — no H7 (H1-H6 is the
  HTML spec; Detailed's "H7" is a quirk, not implemented). Instead, the
  existing Headings section gets "Export CSV" (level, text, document order)
  and "Copy outline" (the same outline as indented plain text to your
  clipboard) buttons; `lib/dom-extraction.js`'s heading extraction now also
  builds a combined, document-order outline that includes
  `[role="heading"][aria-level]` elements the plain H1-H6 arrays ignore
  (an empty aria-level defaults to 2, per WAI-ARIA; role=heading without
  aria-level is skipped entirely, since the selector itself requires the
  attribute to be present; and an out-of-range numeric value clamps into
  1-6). Fix round 1: an `aria-level` present on a real h1-h6 tag now wins
  over the tag name (`<h2 role="heading" aria-level="3">` is level 3, not
  2), and the outline is capped at 500 entries.
- **Images and Links CSV export** — the existing Links & Images section
  gets its own "Export images CSV" (src, alt, has-alt, lazy-loaded,
  width/height where set) and "Export links CSV" (URL, anchor text, rel,
  internal/external) buttons, backed by new `list` fields on
  `extractImages()`/`extractLinks()` (`lib/dom-extraction.js`) — the JSON
  export in the footer is untouched.
- **Nofollow/UGC/sponsored surfacing** — `extractLinks()` now counts `ugc`
  and `sponsored` rel values separately from plain `nofollow` (previously
  only `nofollow` was counted, and the existing Highlight button already
  treats all three as one family), and captures the first 50 matching
  anchors (`{ url, text, rel }`). The Links & Images section shows
  "Nofollow N · UGC N · Sponsored N" plus a "Total links with any of
  nofollow/ugc/sponsored: N" line (fix round 1 — the three per-token counts
  can double-count a single anchor carrying more than one token) and an
  expandable list next to the existing "Nofollow" highlight button. Fix
  round 1 also switched the `rel` check from a substring search to real
  space-separated token matching (`rel="NOFOLLOW"` now counts, `rel="me
  nofollowing"` no longer does) and made the Highlight button use the exact
  same token function, so the highlighted set and the counted set can never
  disagree.
- **One-time review prompt** (`src/lib/review-prompt.js`, `src/popup/
  review.js`, new `.review-strip`) — after the 5th analysis (cached-hit or
  fresh, either counts), a one-line strip offers "Leave a review" (opens
  the Chrome Web Store listing's reviews tab) or "No thanks"; both persist
  `prompted: true` to `chrome.storage.local` before doing anything else, so
  it never shows twice. Deliberately never gated on this analysis's score,
  grade, or whether the page could even be read — the strip's visibility
  is a pure function of stored state (`analyses`/`prompted`), checked even
  from the "can't read this page" and Google-SERP-notice branches.
- **Search Console compare-mode math against the live table** (folded in from the unshipped 1.5.3). The column
  pairing had been built from a two-column fixture; the real report has three
  columns per metric (Last, Previous, Difference), two-line headers, an extra
  leading header cell the body rows lack, and deselected metrics kept in the
  DOM as `display:none`. Result: impressions 10 → 11 rendered as "+9 (+900%)"
  (Previous paired with Difference), every "new" query read "-100%", and a
  phantom Clicks metric appeared. Detection now reads headers with the
  spacing walker, skips hidden columns, and calibrates header→body indices
  against the rows themselves (the Difference column must equal current −
  previous). The sorted copy's label is the value alone, without Google's
  "Copy URL to clipboard / Open in new tab / Inspect URL" hover labels.


- **Appearance: Night / Day / Auto + two Chrome themes** (`src/lib/theme-mode.js`,
  `src/styles/popup.css` token blocks; the themes moved to their own repo,
  seo-bandwagon/seobw-themes, on 2026-10-01). The extension's own pages
  follow a stored choice, else the OS setting, via `<html data-theme>`; the
  control sits in the side panel header and on the options page. Two Web Store
  theme items (Neon Night, Neon Day — `bandwagon-neon-*`, listing text in
  `store/LISTING.md`, both in that repo) match them. Scoped deliberately: no new-tab
  override and no `management` permission (the design's fuller 1.7.0 plan);
  the extension cannot tell which theme is installed, so the theme links on
  the options page are the only cross-promotion, and they stay hidden until
  the item ids exist. Brand fonts bundled locally (OFL). No permission changes.

## Changelog — v1.5.2 (2026-09-06)
- **Search Console row actions: Queries tab only.** The "Open in Google
  Search" / private-window icons now render only on the Queries dimension
  (`breakdown=query`, or the default tab when the header reads "Top
  queries") and are removed in place when the report switches to Pages,
  Countries, Devices, Dates or Search appearance — a page URL is not a
  search. Fixes the search string on the Pages tab picking up Search
  Console's own hover-action labels ("Copy URL to clipboard Open in new tab
  Inspect URL"): the value is now the first text node in the cell, and
  titles that read like an action label are skipped.

- **Search Console compare-mode math.** Scoped to 1.5.1 but pushed to its branch twenty minutes after that PR was squash-merged, so it never reached `main`; lands here. When a Performance report compares two
  date ranges, adds percent change to the metric summary cards and a "%
  change" table column (direction-aware colour; a lower Average position
  counts as good). Reduced on 2026-09-06 to two inline badges only — the
  metric cards and a small percent inside each row's Difference cell — after
  the owner ruled the earlier toolbar/sort/filter/TSV layer redid too much of
  Google's own UI ("we just wanted a little icon and a little number"). `src/lib/gsc-compare.js`, loaded after `gsc-inject.js` in
  `manifest.json`. Pure math + detection are unit-tested against fixture
  tables (no live GSC DOM available); everything computes client-side and
  nothing is sent anywhere.

## Changelog — v1.5.0 (2026-09-03)

Repoints the extension from CitationForge's own backend to the SEO Bandwagon
site API (`seobandwagon.com/api`) and adds account sync throughout:

- **Unified API client** (`src/lib/api.js`, `SBW` namespace) replaces the old
  `citationforge-api.js`; every network call goes through `sbwFetch` with a
  consistent `{ ok, status, data, code }` result shape.
- **Capture sync + retry** — a `chrome.alarms`-driven drainer (`sbw-sync`,
  every 15 min) posts locally-saved captures to `POST /api/v1/captures` with
  exponential backoff (15 min → 6 hr, 5 attempts), tracked per-capture via
  `src/lib/sync-state.js`; sync-status badges (synced/pending/failed/duplicate)
  on the History page. Captures saved by a pre-1.5.0 install are opt-in, not
  automatic: `SBW.markLegacyPending()` stamps them `skipped`/`legacy` rather
  than `pending` so a 1.4.0 upgrader's local backlog isn't silently bulk-
  uploaded the first time the drainer alarm fires; the History page's
  "Include them in sync" banner (`SBWSync.unskipLegacy()`) is the only thing
  that opts them in.
- **Domain history strip** (`src/lib/domain-history.js`) — the popup's SEO
  Analysis tab now shows this domain's and URL's capture history under the
  score ring, backed by `SBW.quickDomain` / `SBW.capturesForUrl`.
- **Citations re-pointed** to `/api/citations/*` (businesses, stats, citations,
  campaigns) instead of the retired CitationForge backend.
- **Link Building side panel** — outlets (qualified prospects), pitches
  (draft/approved with approve/reject), and results (funnel, spend,
  placements), plus "Add current tab as outlet" from the popup.
- **Options page** rebuilt — verify/connect/disconnect a key, dashboard
  shortcut links, and an Advanced section for pointing at a local dev API
  (`optional_host_permissions` requested only if you use it).
- **Chrome extension "Connect" flow** — `externally_connectable` lets
  seobandwagon.com/dashboard/api-keys hand the extension a key directly via
  `chrome.runtime.connect`/`sendMessage`, without copy-paste.
- **Permissions diet** — dropped `identity` and the unused Google OAuth
  `oauth2` block (account connection is an API key, not OAuth); dropped the
  hardcoded `http://localhost:8000/*` host permission in favor of the
  Options-gated optional one above.

**Deferred to later versions:**
- Proof-screenshot upload/storage — still local-download-only; needs object
  storage on the site side before screenshots can attach to a filed citation.
- SERP overlay re-enable — moved to v1.6.0, bundled with the Google
  content-script work below (see "v1.6 — feature candidates").
- Moving `lib/content-analysis.js` / `lib/dom-extraction.js` under `src/lib/`
  — they're a runtime dependency of `src/content/analyzer.js` (injected before
  it) and currently ship from the repo root; not moved this release to keep
  the diff scoped to the API migration.
- Unify `SBW.ct.*` (throws `CtError`) and `SBW.lb.*` (returns `{ ok, code }`)
  onto one non-throwing convention (~21 call sites, counted across
  `src/sidepanel/sidepanel.js`, `src/popup/citations-tab.js`, and
  `src/popup/popup.js`) — flagged during Task 4's review as an
  accepted-for-now inconsistency between the two namespaces.

---

## Where we are — v1.10.1 (31 Oct 2026)

Checked against the code at `292686a` (1.9.4), not only the changelogs above;
the new tab's 1.9.5 to 1.10.1 changes are from their changelogs and the code at
`d8810aa`.
Which version the store serves is in `CHROMEWEBSTORE.md`, Version History.

- **SEO Analysis tab** — score ring + four sub-scores (14 checks,
  `src/lib/sub-scores.js`), issues, page meta with SERP
  preview, Core Web Vitals (LCP/INP/CLS/FCP/TTFB), headings (with outline export),
  links & images with on-page highlighting and CSV export, nofollow/UGC/sponsored
  surfacing, content stats + n-grams, tech stack detection, technical panel,
  domain-history strip. `src/content/analyzer.js`. A PDF, SVG, image, feed or
  text tab says what it is (1.7.9); a page Chrome never lets an extension
  read says why before anything is tried (1.9.4, `src/lib/analysis-errors.js`).
- **Link Check** — probes every link on the page, groups results by status,
  highlights broken ones, exports CSV. The run belongs to the service worker,
  so it keeps going when the popup closes (1.7.6); Chrome Web Store links read
  "Can't check". `src/popup/link-check.js`, `src/lib/link-check.js`,
  `src/lib/link-check-runs.js`.
- **Indexability** — redirect chain, response headers, X-Robots-Tag and a
  computed verdict for the current tab or any traced URL. `src/popup/indexability.js`,
  `src/lib/redirect-chain.js`.
- **Hreflang** — tag validity, duplicates, x-default/self-reference, and
  fetched return-tag reciprocity. `src/popup/hreflang.js`, `src/lib/hreflang.js`.
- **Rendering** — raw-HTML-vs-rendered-DOM diff and a "View as" user-agent
  switcher. `src/popup/render-check.js`, `src/lib/html-diff.js`, `src/lib/ua-switch.js`.
- **Structured Data** — JSON-LD/Microdata/RDFa extraction, required/recommended
  property validation, rich-result eligibility, and an About & credits panel.
  `src/popup/structured-data.js`, `src/lib/structured-data.js`, `src/lib/credits.js`.
- **Citations tab** — directory takeover header (40 curated directories
  auto-detected), client-side NAP extraction (JSON-LD → microdata → heuristic)
  and weighted match scoring, proof screenshot capture (full page by default, with a visible-area
  option; local download only),
  one-click citation filing against the SEO Bandwagon API. The full-page
  capture runs in the service worker and survives the popup closing; proofs
  are JPEG with a time estimate (1.7.8).
  `src/popup/citations-tab.js`, `src/lib/nap-compare.js`, `src/content/nap-extractor.js`,
  `src/lib/fullpage-runs.js`.
- **Side panel** — Citations mode (businesses / campaigns / citations) and
  Link Building mode (outlets / pitches / results), CSV export. `src/sidepanel/`.
- **SERP overlay** — stats bar under each organic result on Google's own
  results pages (signed in only; signed out it sends nothing, 1.7.7),
  results/PAA export (22 columns: description, date, rating,
  site name, breadcrumb, the search's context, an approximate absolute
  position, and the two Collect pages columns), location simulator.
  **Collect pages** (1.8.0): a person adds each results page by click and the
  pages combine into one deduped list with exact absolute positions.
  **Analyze** on a result opens it and runs the analysis (1.8.4,
  `src/lib/analyze-link.js`). Social profiles, signed-in sitelinks and the AI
  Overview are placed or left out as Google means them (1.9.2, 1.9.3).
  `src/overlay/serp-overlay.js`, `src/lib/serp.js`, `src/lib/serp-collect.js`.
- **New tab page** (1.9.0, 1.9.1, 1.9.5, 1.10.0, 1.10.1) — shown only with
  the Neon Night or Neon Day theme on (found with `management`, 1.9.5; a New
  tab setting: with a Neon theme, Always or Never), otherwise the tab is handed
  to Chrome's own. Signed in it leads with rank drops for one tracker at a time
  (1.10.0), with Tasks beside and recent audits below; signed out, recent
  audits, the latest capture's checks, the next fix and a scan box. One
  `GET /api/extension/progress` request (scope `progress`) at most every 10
  minutes. `src/newtab/`, `src/lib/newtab-gate.js`.
- **Onboarding links** (1.7.4) — a first install opens the welcome page on
  seobandwagon.com; removing the extension opens a one-question survey; every
  link to the site carries UTM tags (`src/lib/site-links.js`). An update opens
  nothing yet (1.15.0 below).
- **Reviews** — a one-time prompt after the fifth analysis (1.6.0) and "Rate
  us" in the popup footer and on the options page (1.7.2).
- **Tools** — right-click "SEO Bandwagon tools" menu and a matching popup row
  (Search Console, PageSpeed Insights, Rich Results Test, Wayback Machine,
  `site:` search, sitemap.xml/robots.txt). `src/lib/tool-links.js`.
- **Capture sync** — local-first storage with account sync, retry, and History
  page controls. `src/lib/sync-state.js`, `src/history/`.
- **Options page** — connect/verify/disconnect a key, dashboard links, Advanced
  local-dev endpoint. `src/options/`.
- **GSC row actions (1.5.1) + compare mode (1.5.2)** — two icons on every row of
  a Search Console Performance report's Queries tab (open in Google Search, and
  in a private window), plus inline percent-change badges
  when a report compares two date ranges. `src/lib/gsc-inject.js`, `src/lib/gsc-compare.js`, `src/content/gsc-serp.js`.
- **Page-checks panel** — a second side panel with the current page's checks,
  pass/warn/fail counts and the tools row. `src/panel/`.
- **Appearance** — Night / Day / Auto for the popup, side panels and options,
  bundled brand fonts, and two matching Chrome theme items (Neon Night
  `bomhiblgnbmpgbddhocomnbijdkmpbhl`, Neon Day `ldifldabjbffldoekbebpickddaiiggm`).
- **Brand system** — Bandwagon Pink on Midnight Navy, tokens throughout
  `src/styles/popup.css`.
- **Dev harness** — `preview/index.html` renders every UI state against the real
  render code with stubbed APIs; `preview/verify.html` asserts all of them plus
  shell-drift checks. (The harness server config lives in
  `citation-forge/.claude/launch.json` — dev-only, users never see it, left there
  on purpose.)

Open design questions are tracked in `preview/DESIGN-GAPS.md`.

---

## Competitive position (researched Aug 2026)

*2026-11-17: the professional review against Detailed, and where each of its
recommendations sits, is under "The road ahead" above and in the vault
design page; the August figures below are not current.*

Compared against the four most-installed on-page extensions (verified against
Chrome Web Store listings Aug 13, 2026): **SEOquake** (1M, 4.5★, Semrush),
**Detailed** (600K, 4.9★, now an Ahrefs property), **Ahrefs SEO Toolbar** (400K,
4.4★, metrics gated behind paid Ahrefs), **SEO Minion** (200K, 4.0★, **no longer
free** — requires a Keywords Everywhere Silver+ plan). Full matrix and sources in
`docs/archive/website/COMPARISON-PAGE.md`.

**Only we have:** local-SEO citation tooling (NAP checks, proof screenshots,
citation filing), in-browser Core Web Vitals, tech stack detection, and a
composite score — free, no account gate.

**Table-stakes gaps** (broken links, redirects/headers, hreflang, SERP overlay
and export, location simulator) were the v1.6 candidates and all closed in
1.6.0. What comes next is under "Feature candidates, still open" below.

---

## Work plan — fixes from the 2026-10-12 test pass (closed)

A full runtime test of 1.7.1 (installed build, re-checked against `main` at
1.7.4) filed #41–#56 and diagnosed #37. Every fix it called for shipped,
1.7.5 to 1.7.9; the list stays as the record. What it left open moved to
"Still open" below.

**Done in 1.7.5.**
- [x] #41 results behind Google `/goto` redirects (breadcrumb origin; no new permission)
- [x] #42 Google's own properties (Chrome Web Store, Search Console…) count as results
- [x] #37 Copy PAA / Copy results copy (no `clipboardWrite`, on purpose)
- [x] #44 "No results found" instead of empty copies and exports
- [x] #43 full-page proof survives a page that lands a few px off

**Link check survives the popup: done in 1.7.6.**
- [x] #47 run the check in the service worker keyed by tab + URL, keep it
      going when the popup closes, persist progress in
      `chrome.storage.session`, reattach on reopen
- [x] #46 classify Chrome Web Store links as "can't check", not NETWORK
- [x] #52 raise per-host / global concurrency, dedupe `#fragment` variants,
      separate HEAD and GET timeouts

**Small correctness fixes: done in 1.7.7.**
- [x] #50 SERP stats cache (`storage.session` from a content script) and the
      signed-out "no request" guard the 1.6.0 changelog promises
- [x] #49 side panel "Page checks →" when the panel is open window-wide
- [x] #45 (part) an approximate absolute-position column; drop the dead `num`
      param from `buildSearchUrl`
- [x] #56 popup text on a SERP reflects what the overlay actually read
- [x] #54 flash label leaves stale `textContent`
- [x] #55 export filenames: page number, path slug, seconds

**Full-page proof off the popup: done in 1.7.8.**
- [x] #48 move the scroll-and-stitch loop out of the popup (service worker
      or offscreen document) so a click away doesn't kill it
- [x] #51 JPEG/WebP proofs and an up-front time estimate (with #48)
- [x] #64 a tab switch mid-capture says so, at once

**Verified static-review fixes: done in 1.7.9.**
- [x] #89 / #63 non-HTML tabs and a failed analysis (S32)
- [x] #92 tracking parameters in hreflang and canonical compares (S43)
- [x] #91 the page's own hreflang entries (S42)
- [x] #93 "View as" shows the switched analysis (S44)
- [x] #87 visible text across `<br>` and blocks
- [x] #90 local captures make room by size (S36)
- [x] #62 History search
- [x] #94 ads by whole-word label (S5)
- [x] S29 / S53 / S34 / S55: ask for access from a click; the side panel
      scans only on a click (owner's decision 2026-10-14: a human in the loop)
- Not confirmed at runtime, left as is: S40, S41.
- [x] Pin Node for local runs (`.nvmrc` / `engines`), test debt from the pass.
- [x] The 63-item static review from the same pass (S1–S63): the items
      still open were checked at runtime for 1.7.9; confirmed ones became
      #89–#94 and were fixed.
- [x] #36 canary (production's capture endpoint stopped answering 401 on
      2026-10-05): website side; closed 2026-10-22.

**Feature candidates:** 1.8.0 took *Capture top N* (#45), built as Collect
pages, and 1.9.0 took the new tab page. The rest are under "Feature
candidates, still open" below.

## Still open (checked against `292686a`, 1.9.4)

**Decisions for the owner**
- #53 toolbar placement: the 1.6.0 changelog chose "after the results" on
  purpose; revisit only with the owner.
- #41 full destination URLs: resolving `/goto` tokens needs
  `https://www.google.com/*` host access in the service worker. Check the
  install-warning impact before choosing it; since 1.7.5 a signed-out row
  carries the site's origin (`urlResolved: false`).

**Release tooling**
- [ ] `scripts/cws-publish.mjs` stops a submission only on `PENDING_REVIEW`.
      While a version is `STAGED` (approved, waiting for Publish) or a listing
      update is in review, the store itself refuses the upload with HTTP 400
      "You may not edit or publish an item that is in review" (seen
      2026-10-27), so nothing is overwritten; the script should say so before
      uploading. *Corrected 2026-10-31: 2026-10-23 thought the upload would go
      through.*

**Test debt**
- [ ] An e2e check of the SERP Copy buttons **without** pre-granted clipboard
      permissions (granting them is how #37 hid). `tests/e2e` has none yet.
- [ ] Refresh the real-SERP fixtures when Google's markup moves; the
      overlay's console warning (#44) is the signal. 1.9.3 added a signed-in
      fixture (`serp-google-social-profiles.html`).

## Maintenance lane (patch bumps)

Follow-ups from `preview/DESIGN-GAPS.md`; none of these bump the minor:

- [ ] Copy pass on signed-out proof strip and empty states. Partly true
      already: no screen says CitationForge any more, the "Start free" link is
      gone (signed out, "Create one" opens `/dashboard/api-keys`), and the
      strip's "40 Directories" matches the 40 entries in
      `src/lib/directory-matcher.js`. The words themselves have not had the
      pass.
- [ ] Keyboard shortcut for Check NAP (extend `commands` in manifest; today it
      holds only `analyze-current`)
- [ ] Real directory favicons in the takeover header (cache via
      `https://www.google.com/s2/favicons`) — cosmetic; the mark is still the
      directory's first letter
- [ ] Scroll NAP result card into view on completion. "Partially done" since
      1.5.0: `renderResult()` scrolls the result zone with
      `block: 'nearest'`; what was left undone was never written down, so
      check it in a real popup before closing it.
- [ ] Move `lib/content-analysis.js` / `lib/dom-extraction.js` under `src/lib/`
      (deferred from 1.5.0 — see changelog above; since #14 they sit in
      `extension/lib/`). Internal: the injected-file lists in four places
      change with it.

## v1.6 — feature candidates (done)

All six shipped in v1.6.0: SERP overlay (with export and the location
simulator), broken-link checker, redirect tracer + headers (Indexability panel),
and hreflang return-tag validation. See "Changelog — v1.6.0" and "Where we are —
v1.7.0" above.

## v1.7 — feature candidates (done)

1.7.0 shipped full-page proof screenshots, 1.8.0 *Capture top N* (#45) as
**Collect pages** (a person adds each page by click, no automatic paging),
and 1.9.0 the **new tab page** (owner ruling 2026-10-18, reversing the
2026-09-07 decline), with the account-level progress and tasks in 1.9.1 once
the site's `GET /api/extension/progress` existed.

## Feature candidates, still open

Each has an issue. None is started in the code at `292686a`. Each now has a
place on "The road ahead" above: #68 in 1.13.0, #67 in 1.17.0, #69–#71 in
1.21.0 (1.15.0 and 1.18.0 until 2026-11-17). On 2026-12-01 the owner had
#67 and #69–#71 evaluated and closed, unbuilt ("I want these evaluated and
closed"): the road above tracks them, and each closed issue keeps its
acceptance criteria.

- **Search Console row actions, account-backed (#67)** — "add this keyword to
  my rank tracker" on the Queries tab and "send this page to my captures" on
  the Pages tab, shown only with an API key connected and data collection on.
  Needs a site endpoint and a data-use disclosure change. *2026-12-05: the
  site has `POST /api/v1/keywords` since 1.13.0 ("Add to my keywords", scope
  `keywords`, which extension keys carry); the Queries tab's action and the
  Pages tab's captures action are still unbuilt.* *2026-12-26: the Queries
  tab's shipped in 1.22.0; the Pages tab's is still unbuilt.*
- **Keyword difficulty / volume in SERP overlay (#68)** — via DataForSEO
  through the SEO Bandwagon API (the CitationForge backend it once named is
  retired). SEOquake gets this from Semrush.
- **Citation remediation flow (#69)** — the `FIX ON THIS SITE` concept from
  the design mockups: corrected-NAP copy block + deep link to each
  directory's edit page
- **Citation delete/undo endpoint (#70)** — enables the `Undo` affordance from
  mockups
- **Campaign step progress in side panel (#71)** — surface the 4-step pipeline
  status per running campaign

## Non-goals

- **An authority score of our own** (a DA/PA/DR of our making): it needs a
  proprietary link index, and the Bandwagon Score stays an April Fool's joke.
  Link figures from DataForSEO, labelled as theirs, are in from 1.11.0 (owner,
  2026-10-17, 2026-10-23 and 2026-11-01); this non-goal used to rule out all authority
  metrics.
- **A runtime build step or runtime dependencies** — the extension ships as
  plain files from `extension/` with no bundler and no npm packages, and that is
  a feature. Keep it. npm is dev-only (tests, `bump`, `zip`, CI).

---

## Platform work (tracked elsewhere)

SaaS-side items (the onboarding page, the fixes list, the endpoints the
extension calls) are built in the website repo, keepkalm/platform; designs,
decisions and measurements are in the SEO Bandwagon Obsidian vault (see
CLAUDE.md → Findings), not in Notion any more. The old extension
data-capture phases (content/meta/links capture, `/v1/captures` API, Supabase
tables, `/captures` dashboard) shipped and remain live.

The 2026-09-03 reconciliation notes (how 1.5.0 merged the April `origin/main`
with the 1.4.0 tree) are in `docs/archive/2026-09-03-reconciliation.md`.
