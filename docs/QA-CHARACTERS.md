# Character roster checks

The [shared character cards](QA.md#2026-12-22--shared-character-cards) use one list for all nine casts. All 426 tests passed after the update, including 35 chooser tests for the card list, draft options and About sheets.

The [verification log](QA.md#2026-12-22--character-rosters-and-specialties) records independent build, save and device checks. The [device checklist](#device-steps) below also covers cases for future testing.

Claude Code wrote the app code and ran these checks with `claude-opus-5-6` at maximum effort, without subagents or other models. See [Character rosters](CHARACTER-ROSTERS.md) for how the drafts and scores work.

## Initial roster build

These results are from the earlier December 22 build with 400 tests, run from the project root with Node 23.6.0. The repository formatting check flagged the pre-existing local `.mcp.json` file.

| Check | Command | Result |
| --- | --- | --- |
| Types, app and tests | `npm run typecheck` | No errors |
| Lint, whole repository | `npm run lint` | No problems |
| Formatting | `./node_modules/.bin/prettier --check` on `src`, `scripts`, `backend` and the root files | One warning, for `.mcp.json`. This change did not add or edit that file |
| No source name or link | `npm run check:neutral` | Passed |
| Bundled data against the supplied files | `node scripts/import-character-rosters.mjs --check` | Matches |
| Tests | Three parts, listed below | 400 passed, 0 failed, 0 skipped |

`npm test` passed 356 tests before this change. The other 44 are new, in the four files below. No existing test was edited. The final run was split into three parts that ran at the same time and together cover every test file:

```bash
./node_modules/.bin/tsx --test --test-reporter=spec "src/engine/__tests__/*.test.ts" "src/storage/__tests__/*.test.ts" "src/theme/__tests__/*.test.ts" "src/components/**/__tests__/*.test.ts" "src/screens/**/__tests__/*.test.ts"
./node_modules/.bin/tsx --test --test-reporter=spec "src/data/__tests__/*.test.ts"
./node_modules/.bin/tsx --test --test-reporter=spec "src/game/__tests__/*.test.ts"
```

They passed 110, 195 and 95 tests.

## What the new tests cover

**Data and scores**, `src/data/__tests__/characterRosters.test.ts`, 19 tests

- All 444 characters are present once, each with its own name.
- Every score is worked out again from the supplied numbers, separately from the app's code. Bruce Wayne's Batman comes to 87.04 and is rated 87.
- A character has the same score in every roster that uses the same scoring.
- Table sizes match the number of eligible characters. Selections too small for two players are not offered.
- Cards on the table carry only the name, series, edition, side and team spot. Attack on Titan cards leave out the side, because it gives the story away.

**Games and saves**, `src/game/__tests__/characterRosterGames.test.ts`, 10 tests

- All 71 selections are played to the end at every table size they offer, 169 games in total. One player too many is refused.
- The table view is checked after every move for scores, fan counts, ranks, roles and specialties.
- Half-played drafts are saved as text, read back and played on to the end. A draft whose roster, version or scores no longer match is dropped, and history and dailies are kept.
- Results keep the roster's name and what it is scored by, in history and in shared text.
- No roster appears in 400 days of dailies. A saved game of each of the 57 existing packs reopens unchanged.

**Choosing a roster after the card update**, `src/screens/topic/container/__tests__/`

- `characterModels.test.ts` checks the nine cards under All, eight under each side, the original four casts, the spoken rating line and the unchanged Movies cards.
- `rosterModels.test.ts` checks pinned sides, exact player limits, the Any five reset and the separation of fan ratings from squad skills.
- `detailModels.test.ts` checks source dates, artwork and rating explanations for the new rosters and the original packs.

**Score breakdown**, `src/components/RatedRoster/__tests__/buildRatingDetail.test.ts`, 6 tests

- The parts add up to the score for every weighted character in every roster. Existing packs keep their breakdown and show no specialty.

The existing tests also check the dailies against a list of packs written by hand, and open saves from earlier builds. They pass unedited.

## Scores by cast

| Cast | Characters | Lowest to highest | Median |
| --- | ---: | ---: | ---: |
| Marvel Comics | 166 | 52–97 | 76 |
| DC Comics | 129 | 50–98 | 78 |
| Marvel vs DC | 295 | 50–98 | 77 |
| Attack on Titan, fan favorites | 72 | 53–99 | 68 |
| Attack on Titan, squad skills | 30 | 67–90 | 81.5 |
| Mortal Kombat | 77 | 40–99 | 70 |

Adding the specialty moved comics scores by −6 to +4 points from the supplied role scores, and squad scores by −4 to +2.

## Scope of the checks

- Claude Code ran automated checks. Device controls through Argent were unavailable to that session. Codex checked the native builds separately.
- The independent save comparison used the local catalog as it stood immediately before this change. It includes work outside the last commit.
- The simulations check that drafts finish and follow the rules. Game balance still needs feedback from players.

## Device steps

Use an iPhone SE and a 360 dp wide Android phone, at the normal text size and at a large one.

1. Open **Play → Characters**. Check the nine individual cards under All and eight under each side filter. Check that the filtered cards open the chosen side, that Attack on Titan only appears under All, and that About this pack shows the correct source and method. Check for clipped names, scores and table sizes. Return to All.
2. Open **Marvel vs DC**, then choose **Heroes** and **Balanced team**. VoiceOver or TalkBack announces each choice. The button stays in view.
3. Set the table. Setup names the five spots and offers two to four players. **DC Villains: Balanced team** stops at three.
4. Bid on a few cards. Each shows a name, publisher, edition and team spot, with the rating hidden.
5. Close the app mid-draft and open it again. The draft resumes from Home.
6. Reveal the verdict and open a pick. It shows the role, six skills, the specialty with its two grades, and the sum.
7. Open **Attack on Titan**. Fan favorites and squad skills are separate groups. Marley offers two or three players.
8. Open the results from history and share one. The first line says what the roster is scored by.
9. Repeat a short draft in airplane mode.
10. Update over a build that has an unfinished draft and some history. Both are still there.

## Limits of the supplied data

- The guidebook pages behind the squad skills have not been checked. Grades are read against 11, the highest skill supplied.
- Twenty comics entries were corrected by hand before they were supplied.
- The critic ranking has one date, which does not say whether it is the publication or the retrieval date.
- Role weights alone lift five comics characters by 15 points or more. Review those roles first.
- An edition can contain a number that happens to equal the score, such as an issue number. Editions are shown as supplied.
- The December 22 build uses drawn cards for all 444 characters. See the [portrait review](CHARACTER-ROSTERS.md#portrait-review-on-december-22) for screening results and the steps for later local builds.
