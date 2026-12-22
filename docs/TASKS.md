# Delivery board

Codex is lead and reviewer. Claude Code Opus 5.6 / max is implementation owner.

| ID | Work | Acceptance | Status |
|---|---|---|---|
| DISC-01 | Inspect public site/pages and play flows | Rules, content map, UX findings and discrepancies written | Done — public pages, full core game and verdict, extra-mode setup/rules; coverage limits documented |
| BRAND-01 | Naming and visual direction | Editable Brilliant screens and tokens, reviewed for overflow | Done — five screens and original app icon; name Auction approved 2026-11-24 |
| APP-01 | Expo scaffold and primitives | Compatible deps, i18n/theme/nav, scripts and lint | Done — native shell booted on iOS/Android |
| GAME-01 | Pure auction engine and catalog | Rule tests, seeded bots, full valid drafts | Done — 20 packs, deterministic engine and review regressions included |
| UI-01 | Discover/setup/auction/results | Complete playable native loop aligned to design | Done — complete quick/daily loops and four-seat game verified natively |
| DAILY-01 | Daily/resume/history | Stable local daily, one attempt, persistence and recovery | Done — native persistence, daily/reveal, settings and sharing verified |
| POLISH-01 | Motion, haptics, share, rules/settings | All visible actions functional and accessible | Done — native persistence, daily/reveal, settings and sharing verified |
| LIB-01 | Broaden the playable library | Twenty curated packs, source provenance and all-pack simulations; see CATALOG-EXPANSION.md | Done — 20 packs / 664 cards registered, 9/9 expansion tests independently pass; expanded sports chooser opened on iPhone |
| QA-01 | Independent review and checks | TypeScript/lint/tests/compatibility green | Done — independent 124/124 tests, types/lint/format, Expo 20/20; review findings resolved |
| QA-02 | iOS and Android device testing | Actual flows and screenshots on both targets | Done for pitch — iPhone 17 Pro/SE via Expo Go and standalone Android; iOS standalone needs Xcode 26.4+ |
| PITCH-01 | Demo instructions and handoff | README, evidence, limitations and next phase | Done — APK, native screenshots, editable designs, run/demo/build notes and QA record |
| P3-01 | Clipped text | Fraunces descenders visible on Android/iOS, small phones, scaled text; audit similar bugs | Done — metric-derived line heights; formation wrapping and status-bar overlap also fixed; checked on 360 dp Android and iPhone SE |
| P3-02 | Average points | One-decimal roster averages after the reveal, in saved results and share text | Done — verdict tiles, rated rosters, Collection, history, share, spoken labels |
| P3-03 | Sports subcategories and Starting XI | Sport → mode choice; soccer attackers/midfielders/defenders and the $40 XI in current and all-time pools | Done — 35 packs / 2,409 cards; lineups first; full XI, NFL lineup and four-seat drafts completed on devices |
| P3-04 | Rename to Auction, no source name in the app | Visible name, metadata, share text and docs; neutrality guard | Done — `npm run check:neutral` scans the whole repository; legacy native identifiers kept for saves |
| P3-05 | Verification, Android preview, public upload | Gates, native checks, fresh APK, reviewed upload to `ivchiik/auction` | Done — 153/153 tests and guards, full drafts on iPhone and Android, APK 0.2.0, public repository with the source name scrubbed |

## Soccer player pools

The scope is soccer only. Keep All players and both eras. Let a player choose El Clásico, Manchester derby, Milan derby, Premier League, La Liga, Serie A, Bundesliga, Ligue 1 or German internationals. Current rivalry pools draw from both clubs' active squads for the season. All-time pools draw from their history. Apply the selection to the mode before dealing cards and only offer table sizes the selected pool can fill.

| ID | Work | Acceptance | Status |
|---|---|---|---|
| SOC-01 | Category selector | Editable Brilliant boards for the selected pool and grouped sheet | Done in `design/canvas/Soccer pools.bl` |
| SOC-02 | Rosters and draft integration | Eligible players, stable saves, category and era shown through results, original dailies preserved | Done — 499 current and 472 all-time entries, 77 playable pool variants |
| SOC-03 | Independent review and devices | Capacity and membership checks, iOS and Android play, review and verification notes | Done — 210 tests passed, iPhone SE simulator and 360 dp Android emulator verified. See QA.md for Expo version recommendations and device limits. |

Later work includes full source/catalog parity, full roster tournaments and Call Out, then online multiplayer if commissioned. Expand other sports only when requested.

## Local catalog

The [learning guide](../backend/README.md) covers Practice Studio, saved Studio and the read-only developer API. The [snapshot lab](../backend/SNAPSHOT-LAB.md) follows one edit through a disposable database. The game continues to run from bundled data.

| ID | Work | Acceptance | Status |
|---|---|---|---|
| CAT-01 | Import the soccer catalog | Preserve the two eras, nine categories, rating basis, history and original cards | Done for the local 2026-12-14 catalog |
| CAT-02 | Edit ratings in Catalog Studio | Search, filter, edit with a reason, detect stale versions and show history | Done locally with a separate practice mode |
| CAT-03 | Review and testing | Independent API checks, browser review, simulator exercise and repeatable tests | See [QA](QA.md) |
| CAT-04 | [Football rating pilot](SOCCER-RATINGS.md) | Compare six current and six all-time cards, inspect skill grades and preview other roles without saving | Proposals only. Review the weights and coverage before expanding. |
| CAT-05 | Specialist roles | Combine 80% specialist with 20% standard position and show the calculation | Read-only pilot. No changes to stored ratings or the phone game. |
| CAT-06 | [Game reading](SOCCER-RATINGS.md#game-reading) | Grade decisions, press resistance and space for 11 outfield players over two periods. Try the holding playmaker role on Busquets. | Pilot only. Test more defensive midfielders before expanding the weights. |
| CAT-07 | [Food and UFC](FOOD-UFC.md) | Seven Food packs, five UFC packs under Sports and shared rating edits in Studio | First iOS test build installed on 2026-12-19. Expanded with 36 dishes and drinks and 24 fighters. Verified that an in-progress draft survives the update. |
| CAT-08 | [Wider collection](COLLECTIONS.md) | Actors, Animals, Dream Garage and Festival Set with Studio support | Second iOS preview installed. The next revision retires the two experimental casts. |
| CAT-09 | [Character pools](COLLECTIONS.md#characters) | Four existing casts, eight side filters, shared original scores, Studio edits and history | See [QA](QA.md) for the latest checks and device coverage. |
| CAT-10 | [Character rosters](CHARACTER-ROSTERS.md) | Attack on Titan anime, Marvel Comics, DC Comics and Mortal Kombat games | The five new casts share the original cards and filters. All 444 characters and 325 specialty profiles work offline. All 444 images screened, 12 shortlisted, none cleared for play. Identity, edition and permission checks remain open. |
| CAT-11 | [Weighted ratings and discovery pools](ENRICHMENT.md) | Apply new scores to fresh games, preserve existing saves and explain ratings after reveal and in Studio | 2,198 cards across 11 groups. See [QA](QA.md) for verification and device limits. |
| CAT-12 | [Card photos](PHOTOS.md) | Show pictures and credits during bidding, after reveal and in Studio. Keep saved drafts intact. | Every entry has a private source assignment. The accuracy check controls which assignments the game shows. |
| CAT-13 | [Auction Open Data](../backend/OPEN-DATA.md) | Query a versioned catalog, keep photos in private storage and export filtered data without exposing edit history. | Local, read-only v1 preview. The service has its own database. Public licensing, hosting and game sync remain open. |
| CAT-14 | [Photo accuracy](PHOTO-ACCURACY.md) | Screen each assignment, hide uncertain or misleading pictures, record decisions separately from rights and export the mobile display list. | Tested on the local desk and iOS simulator. 3,048 displayable assignments, 166 mismatches and 41 uncertain. Physical installation and replacement sourcing remain separate. |
| CAT-15 | [Photo finder](PHOTO-FINDER.md) | Start from card details, compare distinct photos locally and review up to three suggestions. | Private Studio tool. Outside search covers real subjects. Characters and films use references and supplied material. Choosing a proposal leaves current photos, permission decisions and game exports unchanged. |
| CAT-16 | [Party packs](COLLECTIONS.md#party-packs) | Four quick-play topics with 14 five-slot lineups and funny low-scoring choices | 420 cards with weighted scores. Tested all 14 lineups in simulation and sample games on iOS and Android. Private iPhone package built. The paired phone was unavailable for installation. |

Future decisions include how to approve catalog releases, deliver them to the game and refresh rosters. No public editor, hosted database or live football feed is connected.
