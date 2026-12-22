# Verification log

The sections below are a dated record, oldest first. See the [Open Data checks](#2026-12-20--auction-open-data), [photo checks](#2026-12-20--card-photos) and [enrichment checks](#2026-12-20--weighted-ratings-and-discovery-pools) for current coverage. Earlier device and Expo Go results apply to the versions tested on those dates.

Interim native shell launch: the phase1 boot screen rendered its custom fonts and five-pack summary (148 cards) in both Expo Go clients via Metro8087. No launch error was observed. Developer onboarding overlays were dismissed. The playable UI is not implemented at this point, so this is startup evidence only.

Discovery: public Home, How to play, About, Daily, Ratings, Call Out, Contact and Privacy inspected. Full original soccer-attacker game versus The Accountant completed in simulator Safari, including pre-verdict and explicit reveal; details in SITE-AUDIT.md. This is website coverage, not coverage of our app.

Environment: iPhone 17 Pro / iOS 26.2 and Galaxy_S23_360dp Android emulator are booted. Argent 0.31.1 performs native interaction. Matching official Expo Go clients installed successfully: iOS 58.0.7 and Android 58.0.5, resolved from Expo's SDK 58 metadata. Installation alone is not app validation.

Implementation provenance: Claude Code 2.1.330, explicitly requested `claude-opus-5-5` with `--effort max` and `CLAUDE_CODE_EFFORT_LEVEL=max`; model identity confirmed in successful API output. Codex owns designs, specifications and review. Five Brilliant canvases plus icon exported successfully; final composition has no reported overflow.

## Independent interim engine check

2026-11-24, Codex: `npm test` passed 52/52 tests in 13 suites (1.78s), including 450 randomized single-position tables, 80 mixed-position drafts, bot behavior, ties, reserves, forced fills and malformed-save fuzzing. `npx tsc --noEmit -p tsconfig.test.json` passed. The initial sandbox run could not open tsx's IPC pipe; rerunning with the required local process permission passed. These are interim results before the opening-bid fix and remaining app implementation, not the final release gate.

Later interim gate: `npm run check` passed TypeScript (app + tests), ESLint, formatting and 71 tests in 18 suites. `npx expo install --check` reported dependencies up to date. Subsequent review corrections are being applied by Claude, so the final gate must be rerun after implementation.

Timer regression independently reproduced and verified by Codex: deliver cancelled turn-A callback after starting turn B. Before the fix, B expired immediately. After the generation guard, no expiration occurred and B retained 10,000ms. This is an injected scheduler test; AppState and modal integration still require device checks.

## Phase 1 final gate (Claude Code, 2026-11-24, after review fixes)

Run from the project root with Node 22.14.0 / npm 10.9.2. Details and rule interpretations: IMPLEMENTATION-PHASE1.md.
- `npm run check`: passed (app and test typecheck, ESLint with 0 problems, Prettier check, tests).
- `npm test`: 77 tests in 18 suites, 0 failures (~1.4 s). New since the 71-test run: $1/$2/$3 openings (with reserve and last-contender limits), exhausted-deck refusal, stale-turn guard, two late-cancelled-callback shot-clock regressions (confirmed to fail with the guard temporarily disabled), storage-unavailable status, daily result range and catalog checks.
- ESLint rule probe: a temporary file with `console.log`, an unused import and a literal inline style produced three errors (`console.warn` allowed); the file was deleted.
- `npx expo install --check`: dependencies up to date. `npx expo-doctor@latest`: 20/20 checks passed.
- `npx expo export --platform ios` and `--platform android`: bundled (963 and 958 modules) into git-ignored `.work/`. Bundling is not a device test.
- `npm audit`: 3 moderate findings (`minimatch` inside Expo's `@expo/fingerprint` tooling); the only fix offered downgrades to SDK 52, so it was not applied.
- Device gap: I ran no simulator or emulator in this session (`xcrun simctl` needed approval that was not granted). The only native evidence is Codex's Expo Go boot-screen launch above. No gameplay exists to test on device yet.

## Independent integration checks while phase 2 is being built

2026-11-24, Codex: `npx tsx --test --test-reporter=spec src/game/__tests__/*.test.ts src/storage/__tests__/*.test.ts` passed 42/42 tests in 10 suites. Coverage includes one-document save round trips, daily reservation and abandonment, midnight resume, idempotent reveal, invalid saved data, serialized writes, bot pacing and fresh-step guards, modal/background scheduling pauses, and hidden-rating projections. Expected injected storage errors were reported by the never-throw helpers. This is an interim logic check, not completed native acceptance.

Additional native target prepared: iPhone SE (3rd generation), iOS 18.5, for 375×667 layout checks. All three targets run matching Expo Go; full UI checks await the completed screen implementation.

Codex independently ran `npx tsx --test --test-reporter=spec src/data/__tests__/expandedCatalog.test.ts`: 9/9 passed, 0 skipped. This includes an exact comparison against the captured public data file, deterministic replays, 2/3/4-seat drafts for all fifteen expansion packs, and forced-fill coverage. The expansion is not yet registered in the running app; native pack navigation is still pending.

Clock persistence regression fixed by Opus and independently rechecked by Codex: create at 10,000ms, bid at 9,000ms now retains `updatedAt=10000` and survives save validation. `npx tsx --test --test-reporter=spec src/engine/__tests__/clockPersistence.test.ts` passed 8/8, including full games with backward/jittery clocks and rejected non-finite readings. System and device clocks were not changed.

## Phase 2 implementation gate (Claude Code, 2026-11-24)

Full UI and integration build; details in IMPLEMENTATION-PHASE2.md. Run from the project root with Node 22.14.0. REVIEW-PHASE2 findings (DST rollover, popTo leave path, bid context in the dock, "No bids yet" copy, Home fit, recorded daily pack and opponent, `sourceIndex` removal, stale comment) were addressed before this run.
- `npm run check`: passed (app and test typecheck, ESLint 0 problems, Prettier, tests).
- `npm test`: 124 tests in 28 suites, 0 failures (~2 s), including the parallel worker's expanded-catalog and clock suites.
- `npx expo install --check`: dependencies up to date (`expo-image` 58.0.18 added via `expo install`). `npx expo-doctor@latest`: 20/20.
- `npx expo export --platform ios` and `--platform android`: bundled, 1250 and 1246 modules, into git-ignored `.work/`. Bundling is not a device test.
- `npm audit`: unchanged, 3 moderate (`minimatch` inside Expo's `@expo/fingerprint`).
- Device gap: I ran no simulator or emulator (by instruction). All on-device behavior from TEST-PLAN.md is pending Codex's pass on iPhone 17 Pro, iPhone SE and Galaxy_S23_360dp.

## Sheet accessibility fix (Claude Code, 2026-11-24)

Fix for the REVIEW-PHASE2 native roster check: while any sheet is open, `AppScreen` and `TabBar` set `accessibilityElementsHidden` (iOS) and `importantForAccessibility="no-hide-descendants"` (Android). Both are restored when the last sheet closes. Details are in IMPLEMENTATION-PHASE2.md.
- `npm run check`: passed (app and test typecheck, ESLint 0 problems, Prettier, 124 tests in 28 suites, 0 failures).
- `npx expo export --platform ios` and `--platform android`: bundled, 1251 and 1247 modules, into git-ignored `.work/`. No dependency or native config changed.
- Device gap: I did not check this on a device (by instruction). Pending for Codex, on iOS and Android:
  - With the roster, rules and leave sheets open, the accessibility tree must not show `auction-leave`, `auction-rules`, `auction-roster` or the dock.
  - The same check for the Home discard, Daily preview, pack details, Setup, Verdict and Settings sheets, including the tab bar.
  - Everything comes back after closing with ✕, the backdrop and Android back.

## Independent native acceptance — 2026-11-24 (Codex, Expo Go)

Targets: iPhone 17 Pro / iOS 26.2, iPhone SE 3 / iOS 18.5, Galaxy_S23_360dp Android emulator. Native actions used Argent 0.31.1, reading fresh accessibility trees before each action; iOS screenshots used simctl because Argent's screenshot returned a stale white frame. No real accounts, messages, payments or system-clock changes.

- iPhone 17 Pro: completed a full NBA Point guards draft against The Shark. Verified opening bid payment, an opening skip decrement, free pass after an existing bid, hidden ratings in live/roster/pre-verdict views, explicit reveal, full result and native Share sheet (cancelled without sending). Result: Shark 439, You 423; spent $9/$8, remaining $11/$12. Full Expo Go process restart restored the exact revealed result; Collection contained one entry, with no duplicate.
- iPhone 17 Pro: completed Movies daily / Action all-time against Shark. Human spent $10, bot $7; final totals 482/489. Returning to Daily showed Played · 482 and a See the result action, with no second start. Animated intermediate score values were not treated as final scores.
- Android: four-seat setup with two people plus Accountant/Gambler; edited a long name and verified the configured name-length cap. The native keyboard kept the edited field visible and scrolling reached lower seats and clock control. Began a timed draft and observed both humans' turns.
- Android: roster left open well beyond ten seconds preserved the same Baby Driver lot and Player 2 turn; on close, the clock still had six seconds. Hardware Home / reopening Expo Go and its recent project retained the lot and remaining time. This confirms pause/resume, not yet an isolated single-expiry assertion.
- Android: save-and-leave returned to Home with Card 3 of 30; hardware Back exited to Expo Go rather than re-entering the disabled auction. Reopened project and Resume restored the same draft and enabled scheduling.
- Accessibility fix independently verified: iPhone daily preview hides underlying tabs; iPhone and Android roster sheets expose their content and close control while removing auction toolbar/dock from the accessibility tree. Android hardware Back dismisses the roster and restores controls.
- Visual review: revised iPhone auction keeps the current amount and leader visible in the pinned dock. Long movie titles and photo/fallback art render. A grammatical "You is leading" finding was sent to Opus for copy correction. Small-screen final screenshot checks remain below.

Standalone previews are being built separately. Expo Go observations above are not claimed as standalone release validation.

## Name-neutral copy fix (Claude Code, 2026-11-24)

This fixes the "You is leading" finding above, plus the doubled full stop in the turn banner's spoken label. Details are in IMPLEMENTATION-PHASE2.md. Only copy and labels changed.
- Rendered through i18next with the app's settings for "You", "The Shark" and "Ana". Examples:
  - "Leading: You"
  - "On the table: $4. Leading: You."
  - "Your move, You. $20 left · 5 spots to fill · 2 skips."
  - "Steph Curry goes to You for $1. Nobody else has room."
  - "Winner: You"
  - "Next move: You"
- `npm run typecheck`, `npm run lint` and `npm run format:check` all passed. `npm test` passed 124 tests in 28 suites with 0 failures.
- Device gap: I did not check this on a device (by instruction). The dock status, banner labels, forced-fill banner, verdict pill and Home resume line need checking on device.

## Final independent checks and standalone Android — 2026-11-24

- `npm run check`: passed independently by Codex after native review fixes (124 tests / 28 suites; 0 failures, skips or cancellations). App/test TypeScript, ESLint and Prettier all pass. `npx expo install --check`: dependencies up to date; `npx expo-doctor@latest`: 20/20 checks pass.
- Android Release ARM64 build: passed with Gradle 9.4.1 / JDK 21.0.7, 430 tasks, 9m33s. Initial Expo build failed on missing generated headers; explicit `generateCodegenArtifactsFromSchema` followed by `assembleRelease --no-configure-on-demand` resolved it without changing dependencies or native source. Commands in BUILD.md. APK installed and launched as `com.paddle.pitch`, independent of Metro.
- Standalone Android, 360dp: played a full Quarterbacks draft against Accountant with emulator Wi-Fi and mobile data disabled before starting. Designed initials artwork appeared for uncached photos. Restarted the app at card 6: Home restored the same card, turn, $13 balance and one remaining roster spot. Resumed and finished offline. Pre-verdict remained hidden; reveal gave Accountant 456 (spent $10) and You 406 (spent $8). Native share text contained these exact scores; cancelled without sending. Networking restored afterward.
- Android replay returned to the same Quarterbacks / Accountant setup. Back returned Home. Collection contained exactly one record. Haptics off and reduced motion on survived the mid-game process restart. Rules and reset sheets hid the background accessibility controls; Android Back dismissed rules. Cancelling reset preserved the record.
- iPhone SE, current bundle: completed a four-seat Quarterbacks game with all three bot types. Final scores: Shark 467 (spent $16), Accountant 445 ($14), You 404 ($10), Gambler 401 ($13). Pinned bid context, raises and pass remained reachable; card and roster content scroll on this 375×667 screen. Old pre-fix bundle screenshots were excluded from delivery. Confirmed reset on this disposable test installation produced the Collection empty state; no personal data was involved.
- Controlled iPhone 17 Pro two-human clock test: Player 2 started with two skips. After one ten-second expiry, Player 2 had one skip and was out of the card; You still had two skips and a fresh clock, on the same Drake Maye card. Rules open for eleven seconds preserved that state and nine seconds remained after closing. Backgrounding beyond a turn duration preserved the same turn with eight seconds on returning. Save-and-leave then returned Home.
- iPhone daily completion persisted after bundle reload: Collection showed two drafts (the earlier quick game and daily), with daily streak 1, and the daily row offered only See the result.
- iOS standalone: prebuild/CocoaPods succeeded; Release compilation failed in ExpoModulesJSI under installed Xcode 26.2 / Swift 6.2.3. Expo SDK 58 officially requires Xcode 26.4+. No standalone iOS artifact or TestFlight result is claimed. iOS gameplay validation above used Expo Go SDK 58.

Practical limits: no physical phone/haptic sensation check, full VoiceOver/TalkBack navigation, store signing/review, backend sync or online multiplayer validation. DST, malformed saves and races were exercised through isolated/injected tests rather than changing the host/device clock or corrupting personal storage. Public source coverage limits remain in SITE-AUDIT.md.

### Delivery verification

The final two copy-only corrections clarify remote-photo loading and name reset "Erase your saved games?". The final APK was rebuilt successfully (12 seconds, 13 executed / 417 up-to-date tasks), installed over the tested app, and launched. Codex verified both revised paragraphs/title in the native Android UI, cancelled reset, and left Home ready. Existing history/preferences were preserved. The new copy did not change gameplay behavior. Final `npm run check` was rerun after those edits: 124/124 tests, app/test typecheck, ESLint and formatting pass.

The iPhone SE reset empty state persisted after the subsequent bundle reload. Android history detail reproduced the exact 456/406 result and its original steal/overpay. Final screenshots in `artifacts/screenshots` are direct native captures; build archives are locally available and gitignored. No store publish, account creation, company contact or code push occurred.

## Phase 3 — Auction 0.2.0 (Claude Code, 2026-11-24, after Codex's usage limit)

Codex reached its usage limit at 17:27 while starting the native review. The main implementation worker stopped at 17:34 on a network error, after its own gate had passed (152 tests). Claude Code (Opus 5.5, maximum effort) finished the remaining work and ran the checks below with Node 22.14.0 / npm 10.9.2.

### Gate

- `npm run check`: passed. App and test typecheck, ESLint with 0 problems, Prettier, `check:neutral` ("no source name or link in the repository, no retired brand in the app") and 153 tests in 37 suites with 0 failures. New since phase 2: lineup engine and grade-reference tests, averages and share text, sports grouping and dailies, font metrics read from the bundled TTFs, the pinned card-privacy list, and the sport behind a saved pack id.

### Android release APK

- Built per BUILD.md with JDK 21.0.7: `npx expo prebuild --platform android --no-install`, the codegen pass, then `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`. BUILD SUCCESSFUL in 4 min 3 s.
- `aapt2 dump badging`: package `com.paddle.pitch`, versionCode 2, versionName 0.2.0, label "Auction", arm64-v8a. Checksum in `artifacts/builds/SHA256SUMS.txt` (local, git-ignored).
- The unpacked APK was searched for the source name and address in every spelling the guard knows: 0 hits in any file. "paddle" appears only in the native identifier and the internal `paddle.*.v1` storage keys.
- `adb install -r` over the 0.1.0 preview succeeded with the first-install time kept. Both 0.1.0 Collection records (Dragon Ball, Quarterbacks) are still there and now show "avg 91.2" (456 / 5). Home shows the Auction wordmark, and Sports → Soccer opens without Metro.

### Native checks

- **Android, 360 dp emulator (Expo Go):** Sports chooser, Soccer modes, Starting XI setup with three seats. A complete three-seat Starting XI draft (You, The Shark, The Accountant; 134 s, 32 human actions, forced $1 fills at the end) reached "Argue now." with the "g" intact, then the verdict: 942, 928 and 884 pts with averages 85.6, 84.4 and 80.4, grades, steal and overpay, and rated rosters tagged by position.
- **iPhone SE, 375 × 667 (Expo Go):** Sports and Soccer pages. A complete four-seat NFL full-lineup draft (42 cards, $30 each, a $24 limit at the start; 132 s, 22 human actions) reached "Argue now." and the verdict: 597 and 580 pts at the top, averages 85.3 and 82.9. Collection lists it with "avg 85.3" and the NFL glyph.
- **iPhone 17 Pro (Expo Go):** Sports chooser, all four sport pages, the current / all-time switch relabelling every mode, and the About sheet from the Starting XI card.
- **Accessibility:** each sport card, lineup card and mode row is one labelled button, with a separate "About the … pack" button. Labels read the era, positions, budget and picks, and spell a formation out ("1 goalkeeper, 2 centre-backs, …").

### Found on device and fixed

- Formation lines broke inside a slot ("ST" then "×1" on the next line). Slot tokens now use a no-break space, and each "·" stays at the end of its line.
- On screens without a header (Home, Daily, Collection, the revealed verdict), scrolled text ran under the status bar into the clock. AppScreen now starts the scroll view below the status bar.
- Soccer, NFL and F1 packs showed the generic Sports basketball in setup, the resume card, Collection and history. Those now use the sport's own glyph.

### Gaps

- The iOS standalone build still needs Xcode 26.4+ (unchanged).
- Not repeated this session: offline photo fallback, the shot clock, backgrounding and daily completion. Codex verified them before phase 3, and the phase 3 changes do not touch them.
- Simulators and an emulator only; no physical phones.

### Publication

- Published to the public repository https://github.com/ivchiik/auction (default branch `main`) at the user's request. The first commit `b821289` holds 327 files; the remote head matched the local one after the push.
- Before publishing, at the user's choice, every tracked file was scrubbed of the source's name and addresses: docs and generators say "the source site", and `npm run check:neutral` now scans the whole repository. All three generators were rerun afterwards and reproduced their 45 data modules byte for byte.
- The staged content was scanned for credentials, personal paths, e-mail addresses and the source's name; nothing was found. Commits use the account's GitHub noreply address, not a personal e-mail. Binaries stay local: `artifacts/builds/` (APK and source ZIP, with `SHA256SUMS.txt`) is git-ignored.

## 2026-12-14 — Standalone iPhone signing renewal

Xcode 27.2 built Auction 0.2.0 (2) for a physical iPhone using the existing generated workspace and the same Personal Team. The previous seven-day profile had expired. The commands below use local variables for the team and device identifiers.

```sh
NODE_ENV=production xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction \
  -configuration Release -destination 'generic/platform=iOS' -derivedDataPath .work/ios-dd27 \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$PERSONAL_TEAM_ID" CODE_SIGN_STYLE=Automatic \
  CODE_SIGN_IDENTITY="Apple Development" build
app=".work/ios-dd27/Build/Products/Release-iphoneos/Auction.app"
codesign --verify --deep --strict "$app"
shasum -a 256 "$app/main.jsbundle"
xcrun devicectl device info apps --device "$IPHONE_UDID" --bundle-id com.paddle.pitch --timeout 15
xcrun devicectl device install app --device "$IPHONE_UDID" "$app" --timeout 120
xcrun devicectl device info apps --device "$IPHONE_UDID" --bundle-id com.paddle.pitch --timeout 15 --json-output -
xcrun devicectl device info processes --device "$IPHONE_UDID" --search Auction.app/Auction --timeout 10
```

- Build and signature verification passed. The JavaScript bundle hash matched the November build. The renewed profile covered the same phone and app ID through December 21, 2026.
- After an initial CoreDevice 4016 error, the paired iPhone connected over Wi-Fi (`localNetwork`). Xcode installed the update in place. The app listing confirmed version 0.2.0 (2) at the new installation URL.
- The initial Argent launch of `com.paddle.pitch` returned CoreDevice 10002 with a security denial. The phone was unlocked, the embedded profile contained the signing certificate, and all requested entitlements matched. On-device developer trust and launch are pending verification.

## 2026-12-14 — Soccer player pools

Claude Code used Opus 5.5 at maximum effort for the implementation and tests. Codex designed the two Brilliant boards, reviewed the code and player data, and ran the independent checks. The physical iPhone install above predates this work.

### Scope and review

- The picker narrows Soccer only. All players keeps the original packs and daily rotation. The new squads are local selections for the 2026/27 season and historical careers. A rivalry takes players from either club, with no requirement to have appeared in a particular head-to-head fixture. The current and all-time lists are maintained separately.
- Cross-checked the six rivalry squads and sampled the other clubs. The [current squad notes](SOCCER-CURRENT.md) include the sources, gaps and transfer corrections for Chema Andrés, Lee Kang-in, Kristjan Asllani and Breel Embolo. The lists are curated and will need review after transfers.
- Reproduced false club matches involving Manchester City and United, AC Milan and Inter, and Real Madrid and Atlético. After the fix the three pairs all fail the photo check and a Liverpool control matches. Reused same-era ratings keep their original basis. New ratings are editorial.
- Reproduced all-time league cards showing unrelated clubs. The league lookup now uses the all-time club table. Thierry Henry shows Arsenal in the Premier League, Juventus in Serie A and Monaco in Ligue 1. A derby card still shows only the relevant club or clubs.

### Device checks

Local Expo Go sessions used these commands. The Android target was a read-only instance of Galaxy_S23_360dp.

```sh
npm start -- --localhost --port 8095 --go
CI=1 npm start -- --localhost --port 8096 --go --no-dev
~/Library/Android/sdk/platform-tools/adb -s emulator-5554 reverse tcp:8095 tcp:8095
~/Library/Android/sdk/platform-tools/adb -s emulator-5554 reverse tcp:8096 tcp:8096
```

- **iPhone SE simulator** — Claude used Argent and Expo Go to open `exp://127.0.0.1:8096`. Verified the All players default, chose El Clásico in Current players, switched to All-time greats, checked the Starting XI information and setup, then started a two-seat draft. The first lot was Barcelona full-back Dani Alves. The photo loaded, the rating stayed hidden and the bot countered a bid. This run used an intermediate roster. It did not finish the XI.
- **Android emulator, 360 dp** — Codex used Argent and Expo Go. On port 8095 verified the default selection, both ends of the option list, the separate league and national team rows for Germany, and the three-seat XI and two-seat midfield limits for current German internationals. An existing completed Starting XI remained readable.
- **Android gameplay** — On port 8096, completed Current players → Milan derby → Attackers against The Shark. Left after buying Samuel Chukwueze, restarted Expo Go and resumed with Francesco Pio Esposito on card two, $19 and four spots left. Both five-player rosters contained only AC Milan or Inter players. The accessibility labels and visual rosters kept ratings hidden until Reveal. The verdict showed 420 to 372, the category and the era. Play again retained the mode, pool, era and seats.
- Scrolling to the second roster before Reveal exposed a retained scroll offset that initially hid the result heading. The revealed screen now has a separate React key. The first small-screen checks also identified an orphan line in the formation and truncated seat status text.
- **Final Android check** — On port 8095 the heading and formation fit at the default font size. Switched Current players → All-time greats with El Clásico selected. The setup pill showed the era on a separate line. Completed a two-seat Attackers draft starting with Rivaldo. The roster included both clubs, with Ronaldo Nazário labelled Barcelona / Real Madrid. Scrolled to the second roster and tapped Reveal. The result opened at the top with the pool, era, winner and 470–444 scores visible. Expo Go reported unavailable haptics on this emulator.
- **Final iOS check** — Codex used Argent on the SE on port 8095. The earlier test draft belonged to a superseded roster and was rejected with the existing recovery notice. The revised title and XI formation each fit on one line. Selected El Clásico, changed eras, verified the three seat options and two-line setup label and started a new all-time XI. The first card showed Walter Samuel, Real Madrid. Checked the category and era in the draft room, scrolled the card to inspect the seat strip and confirmed the deciding status was readable. The bid controls stayed pinned. On short phones the lower card and seat panels require scrolling.

### Verification

- `npm run check` passed TypeScript and lint, then stopped at the formatting of the existing untracked local `.mcp.json`. The file was left alone. The complete rerun below excludes only that file from the formatting check.

```sh
npm run typecheck && npm run lint && npx prettier --check . '!.mcp.json' && npm run check:neutral && npm test && git diff --check
```

- Passed, 210 tests across 51 suites, zero failures or skips. The test suite exercises every offered pool and table size to completion twice with the same seed. This includes 72 core choices (nine pools, two eras, four modes) and five current Strikers variants, 206 choices including table size. It also checks membership and exclusions, credits, pre-reveal privacy, resume and malformed saves, history, sharing, daily stability, timers, budget and roster limits. Coverage by roster is in [current](SOCCER-CURRENT.md) and [all-time](SOCCER-LEGENDS.md).
- `npx expo install --check` exited 1. The online compatibility list recommends expo ~58.1.3, expo-image ~58.0.19, expo-splash-screen ~58.0.15, expo-status-bar ~58.0.6, react-native 0.88.2 and react-native-screens ~4.31.0. The earlier offline check used cached metadata and missed these differences. No project dependencies changed.
- Native coverage was limited to Expo Go on the simulator and emulator. No physical-device test or standalone distribution build of this feature was performed.

## Catalog Studio · 2026-12-15

The Node.js service and web editor are separate from the mobile app. Claude Code used `claude-opus-5-5` at maximum effort for the implementation. Codex designed the two Brilliant boards, reviewed the code and ran independent checks. All test edits used memory or a disposable database. The default catalog is reserved for local use.

### Database review

- Applied `backend/schema.sql` twice to a fresh in-memory PGlite instance. Both runs succeeded with five tables. Opened a separate in-memory database with `openCatalog` and ran `seedCatalog` again. The second pass added zero rows to every seeded table.
- Compared the full imported roster against the two source arrays in original order. Names, club text, positions, original and initial draft ratings, and sorted category IDs matched across all 500 current and 472 all-time records. There were nine pools, 1,889 links, 375 original cards and zero edits. The number of cards linked to an existing rating was 224 current and 112 all-time.
- Forced a history insert to fail with a temporary check constraint in memory. The score, revision and history remained unchanged. After removing that temporary check, two simultaneous calls to `saveRating` using revision zero yielded one save, one conflict and one history row.
- The editor uses the existing catalog as a snapshot. These checks establish that the import preserves the data. They do not independently verify player transfers or editorial ratings.

### Independent API and restart checks

Ran `AUCTION_PORT=4319 AUCTION_DB=.work/qa-studio-15dec npm --prefix backend start` twice, with a clean Control+C stop between runs. All requests were to the local loopback address.

- Used the game's roster counts as a separate reference. Compared 126 HTTP responses from `GET /api/players` with both eras, nine pools and seven position choices per pool, including all positions. All totals matched.
- Used `PATCH /api/players/current--erling-haaland/rating` on the disposable server. A change from 99 to 98 succeeded and trimmed the reason. A second edit based on revision 0 returned 409. Rating 101 and an empty reason each returned 400. The all-time record remained at 93 with an empty history.
- A second server on port 4320 using the same test database refused to open it. After restarting the first server, `GET /api/players/current--erling-haaland` reported 98, the original 99, revision 1 and exactly one matching history entry with the same timestamp.
- A separate, untracked lifecycle check initially stopped when the intentionally refused duplicate startup left a rejected promise in the test harness. Stopped its scratch process and reran with `node --unhandled-rejections=warn .work/node-http-smoke/smoke.mjs`. Verified health and fonts, the lock, a busy port, invalid path and port settings, disk writes, shutdown by SIGINT and SIGTERM, and a restart with the saved edit. The normal backend test suite uses Node's default rejection handling.

### Editor and final checks

- Codex compared the live 1360 × 920 Chrome page with the [Brilliant board](../design/exports/catalog-studio.png). The initial 360px Chrome screenshot cropped the page. The narrow-layout evidence comes from Safari on the simulators. A separate in-app browser session was unavailable.
- Claude tested the in-memory copy on port 4318 with Argent and iPhone SE (3rd generation) Safari. The current and all-time lists had 500 and 472 entries. Searching for Haaland, saving 93 to 94 with a reason, checking the history and list, and checking that current still showed 99 all passed. The practice database was restarted afterward. Both servers returned the original 99 and 93 with revision zero.
- Review identified an unsaved draft that could leave the editor on an old era. After Claude's fix, Codex used Argent and iPhone 17 simulator Safari. Changing 99 to 98 and cancelling the era switch preserved the draft and restored the current radio button. Confirming the switch discarded the draft and loaded the all-time list. No edit was saved.
- Claude adjusted the narrow pager and accessible labels. Codex verified the API label in the accessibility tree, next and previous buttons, current wingers (83), El Clásico wingers (10), the last two rows on page 2 with Next disabled, then all-time El Clásico wingers (25) with both filters retained and the page reset to 1. Long club lists are shortened in the list and shown on the detail card. VoiceOver audio, physical phones, Android browsers and landscape were not tested in this local web milestone.
- Final commands from the repository root with Node 22.14.0

```sh
npm --prefix backend run typecheck && npm --prefix backend test
npm run typecheck && npm run lint && npx prettier --check . '!.mcp.json' && npm run check:neutral && npm test && git diff --check
```

All passed. Backend tests ran 41 cases in 11 suites and game tests ran 210 cases in 51 suites. No failures or skips. The existing untracked local MCP configuration remains excluded from formatting. `npx expo install --check` again reported the six existing mobile dependency recommendations above. No mobile dependencies, application code or device builds changed in this milestone. No deployment or cloud account was involved.

## Football rating review · 2026-12-15

The [12-player pilot](SOCCER-RATINGS.md) is a separate browser view in Catalog Studio. Claude Code used Opus 5.5 with maximum effort for the page, scoring module, HTTP routes and automated tests. Codex prepared the player estimates, sources and Brilliant board, reviewed the implementation and checked the results independently.

### Calculation and safety

- Compared all 12 names, IDs, eras, eligible roles and original scores against the imported catalog. The pilot covers all eight roles with 672 skill grades, six longevity estimates and 30 source links. Arithmetic checks do not validate the scouting judgments or make the coverage comparable across eras.
- An independent implementation reproduced the weights and all 78 results for 11 outfield players in seven roles and one goalkeeper. The only proposed increase was Saka's 82 to 86. The largest proposed decrease was Undav's 96 to 81.
- A deterministic check generated 160,000 sets of integer grades across eight roles. Of 137 results that landed exactly halfway, one striker rounded down from 45.5 to 45. A second range of grades from 65 to 94 reproduced a 79.5 attacking midfielder rounding down to 79. Claude corrected the calculation by using scaled whole numbers until the final division and added a regression test. Both checks passed on rerun, covering 137 and 52 halfway results respectively. All 78 pilot results stayed the same.
- Local HTTP tests verified that only the five explicit review routes serve these files, that they have the expected content types, and that POST, PUT, PATCH and DELETE are refused. GET and HEAD on the editor, review and four assets returned 200 on port 4317. Compared SHA-256 hashes of all 972 ordered ID, rating and revision triples in each catalog before and after reloading the main service. Both matched. The in-memory practice service stayed running.

### Browser checks

- Codex compared the desktop Chrome rendering with the Brilliant board at 1360 pixels wide. The first version clipped the primary role label. Claude shortened labels and widened the selector. The desktop recheck showed the entire label. On the SE, Codex opened the final page directly from the main server, selected Bruno Fernandes and changed attacking midfielder to defensive midfielder. The full label was visible and the preview showed 79 alongside the primary estimate of 86.
- Claude tested in Safari on the iPhone SE (3rd generation) simulator using Argent against an isolated test server. The first request ran while the page script was still being written. After a reload, Haaland's 99 to 91 and Neuer's 96 to 95 with provisional goalkeeper weights were visible. Expanding Shooting showed Finishing at 98 and 97. Switching to winger gave 86 and lowered the shooting weight from 30% to 17%. The guide explained both period splits.
- Codex followed the Rating review link in Safari on the iPhone 17 simulator using the main service. Bruno Fernandes showed 90 to 86. Expanding Passing displayed vision, short passing, long passing and crossing under the 25% weight. The guide's close button scrolls with its title. Codex confirmed that scrolling to the bottom on the SE showed the complete final paragraph.
- The Android emulator reached Chrome's initial terms screen. No terms were accepted. The temporary emulator mapping to the test port was removed. Android browser interactions, physical phones and assistive technology audio remain unverified. This change introduces no mobile runtime code or new deployment.

### Commands

```sh
npm --prefix backend run typecheck && npm --prefix backend test
npm run typecheck && npm run lint && npx prettier --check . '!.mcp.json' && npm run check:neutral && npm test && git diff --check
```

All passed. The backend suite passed 59 tests in 13 suites and the game passed 210 tests in 51 suites. Neither suite skipped tests.

## Weighted shooting in the football pilot · 2026-12-15

Claude Code Opus 5.5 at maximum effort updated the read-only model, breakdown, scoring guide and tests. Codex revised the Brilliant board, reviewed the code and checked the grades independently. The specialist roles in the discussion section of the [rating guide](SOCCER-RATINGS.md) have no implementation in the review or game.

- The new split for finishing, shot power, long shots, volleys and penalties is 50%, 20%, 15%, 10% and 5%. Role weights, other groups, the two time windows, the goalkeeper model and all skill inputs stayed fixed. Of the 12 primary estimates only Undav's rounded result changed, from 81 to 82.
- Compared the model to separate calculations on all 78 pilot combinations, including raw scores. Also checked 160,000 generated integer grade sets across both eras and eight roles against a separately scaled per-skill calculation. All matched, including 126 exact halfway cases.
- Claude checked Haaland on iPhone SE simulator Safari with Argent. The list showed 91 for Haaland and 82 for Undav. The shooting row showed 94.9 and 94.1, and all five shares were visible after expanding and scrolling. Codex checked Kane in Safari on the iPhone 17 simulator. His striker score was 88. Switching to winger showed 85 and left Shooting expanded. The role weight changed from 30% to 17% while the five shares and both shooting grades, 91.8 and 95.3, stayed the same.
- One SE simulator swipe starting on a row appeared to stall. Codex repeated row swipes on both simulators successfully. Two swipes starting on Physical on the SE exposed all of Haaland’s evidence and all three source links above Safari’s toolbar.
- Identical before and after hashes for all 972 card IDs, scores and revisions in each local catalog confirmed that no rating changed. The in-memory practice edit remained intact. No Android browser, physical phone or screen reader audio check was performed for this revision.

Commands run from the repository root

```sh
npm --prefix backend run typecheck && npm --prefix backend test
npm run typecheck && npm run lint && npx prettier --check . '!.mcp.json' && npm run check:neutral && npm test && git diff --check
```

All passed. Backend tests passed 63 of 63 across 13 suites. Game tests passed 210 of 210 across 51 suites.

## Specialist roles in Rating review · 2026-12-15

The [80/20 pilot](SOCCER-RATINGS.md#specialist-roles-and-the-8020-rule) supersedes the shooting-only estimates above. Claude Code used Opus 5.5 at maximum effort for the scoring model, browser view and regression tests. Codex prepared the role assignments and Brilliant boards, reviewed the changes and verified the scores independently.

- Messi went from 94 to 96 as a creative forward, Xavi from 89 to 94 as a midfield playmaker and Kane from 88 to 89 as a deep-lying forward. The nine other estimates stayed the same, including Haaland at 91. All 672 individual grades stayed the same.
- Independent calculations matched the 12 defaults and 111 explicit role calculations, including the goalkeeper. A further 60,000 synthetic specialist cases and 160,000 standard cases had zero rounding errors, including 128 exact halves. Rounding before the 80/20 blend would have changed 11,432 of the specialist results.
- The initial data check caught the new specialist field and the first backend type check caught a line wrap in the test import. The revised tests cover invalid assignments, fixed roles even when another option scores higher, previews, goalkeeper isolation, longevity and exact halves.
- Claude used Argent in Safari on the iPhone SE (3rd generation) simulator. Kane showed 89.553 and 88.094 with a combined 89.261 before rounding. Selecting striker showed 88, hid the blend and displayed a preview note. Switching back restored 89 and cleared the note. The native role menu needs a scroll on the SE to reach the last option. Shooting and movement correctly kept their 30% and 20% weights in both roles.
- Codex used Argent in Safari on the iPhone 17 simulator. Messi showed 96 and Xavi showed 94. Passing at 41.6% filled its column without overflow. Selecting Neuer hid the selector and breakdown, showed the provisional goalkeeper note and gave 95. This round did not cover Android, a physical phone, screen reader audio or the native game UI.
- Before and after the checks, SHA-256 digests of all 972 ordered ID, rating and revision triples matched for each service. The main catalog on port 4317 still had zero revised cards. The practice catalog on port 4318 retained its one existing edit.

Commands run from the repository root

```sh
npm --prefix backend run typecheck && npm --prefix backend test
npm run typecheck && npm run lint && npx prettier --check . '!.mcp.json' && npm run check:neutral && npm test && git diff --check
```

All checks passed. Backend tests passed 72 of 72 across 13 suites. Game tests passed 210 of 210 across 51 suites.

## Game reading and holding playmaker · 2026-12-16

This round covers the [read-only pilot](SOCCER-RATINGS.md#game-reading). Claude Code used Opus 5.5 at maximum effort for the implementation and regression tests. Codex prepared the estimates, references and Brilliant boards, reviewed the model and page, and independently checked the calculations and browser behavior.

### Numbers and data

- Compared the before and after files. All 672 earlier grades, 12 original scores, positions, eras, peak windows and longevity grades stayed intact. The 66 additions give 11 outfield cards two sets of 33 skills. The remaining card has two sets of six goalkeeper skills.
- Independently reconstructed 12 defaults and 122 explicit role scores, including the keeper. All 134 matched, including period scores, group weights, skill means, both parts of each specialist blend and the effective passing and defending shares. Lowering each new grade by one at a time across both periods and all outfield options matched the expected change in all 726 cases.
- A separate arithmetic check used 160,000 generated standard cases and 80,000 specialist cases over both eras. All raw values and final rounded scores matched, including 150 exact halves. These checks validate the arithmetic. The individual scouting estimates still need football judgment.
- Only Busquets changed his assigned estimate. His previous CDM score of 88.757258… and holding playmaker score of 96.083666… give 94.618385. Lowering all six Game reading inputs by one gives 94.482385. The two results round to 95 and 94 respectively.
- Compared SHA-256 digests of all 972 ordered player IDs, ratings and revisions in each catalog on ports 4317 and 4318 before and after the browser checks. Both matched. The practice service retained its one existing edit.

### Browser review

- Claude used Argent in Safari on the iPhone SE (3rd generation) simulator. The check covered the score, selector and blend. Busquets showed 95, previewing defensive midfielder showed 89 without the blend, and restoring Holding playmaker brought back 95 with the original three figures. The 375-point layout fit. The native list needs a scroll to reach its final option.
- Codex used Argent in Safari on the iPhone 17 simulator. Busquets showed Game reading first at 16%, with all definitions, shares and grades visible. Passing showed 23.4%, with crossing and curve each at 3.6% of that group. Confirmed the revised explanation of period weights and the guide's 13.6% all-time share. Maldini opened at 92 as a full-back with the group at 0%. His hypothetical 94.177 showed a comparison warning. Selecting Neuer cleared the preview, specialist controls and outfield skills. His goalkeeper estimate stayed 95.
- Desktop Chrome at 1360 pixels showed the roster, Haaland at 91 and Game reading at 0% with both period averages. Reviewed the three Brilliant exports. A temporary DOM stand-in lacked the surrounding roster sections and failed to load the page. Actual Safari and Chrome rendered those sections correctly. No Android browser, physical phone, screen reader audio or native app UI check in this web-only revision.

### Automated checks

Commands run from the repository root

```sh
npm --prefix backend run typecheck && npm --prefix backend test
npm run typecheck && npm run lint && npx prettier --check . '!.mcp.json' && npm run check:neutral && npm test && git diff --check
```

The sandbox initially blocked the test runner's local IPC pipe. A formatting check also ran before the new test file had been formatted. The final run of both lines passed with local test ports and IPC available. Backend tests passed 76 of 76 across 13 suites. Game tests passed 210 of 210 across 51 suites.

## 2026-12-19 · Food and UFC · first iOS test build

Run from the repository root. Both typechecks, lint, formatting, neutrality and whitespace checks passed. Game tests passed 233/233 and backend tests passed 105/105. The first backend run exposed a malformed HTTP test request. Giving the test body its explicit byte length fixed the request with the same assertions.

```sh
npm run typecheck
npm run lint
./node_modules/.bin/prettier --check . '!.mcp.json'
npm run check:neutral
git diff --check
npm test
npm --prefix backend run typecheck
npm --prefix backend test
./node_modules/.bin/expo install --check
```

The last command exited 1. Expo recommends updates for expo, expo-image, expo-splash-screen, expo-status-bar, react-native and react-native-screens. This test build keeps the existing dependencies.

### Independent checks

The following commands used temporary local fixtures and drivers under ignored `.work/`. The checked-in regression suites are in `src/data/__tests__/collectionCatalog.test.ts`, `src/game/__tests__/collectionGames.test.ts` and `backend/library.test.ts`.

- `node --import tsx .work/dec19-audit.ts` checked 432 drafts across 12 packs, 2–4 seats and 12 seeds each. It checked budgets, roster composition, rating privacy, saving and revealing over 31,876 transitions and 6,480 picks. All 112 pre-change saves loaded unchanged and 1,825 Daily plans matched over 365 dates.
- `python3 .work/dec19-verify-studio.py 4329 exercise` checked a throwaway database. Each group, pack and card matched the game. A stale revision returned 409. In Chrome, searching for Tiramisu and saving 96 → 95 → 96 reached both packs. Ilia Topuria at 93 → 92 → 93 reached three. Checked rendering at 1360 and 375 pixels.
- `python3 .work/dec19-verify-studio.py 4317` and `python3 .work/dec19-verify-studio.py 4318` checked all 178 cards and 423 pack entries on the saved and practice servers. All 972 football rows had the same checksum before and after startup. Studio edits stay local.

### iOS

Both Release builds used the Auction workspace and scheme. The local environment supplied the simulator, team and paired device identifiers.

```sh
NODE_ENV=production xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$SIM" -derivedDataPath .work/dec19-sim-build -jobs 4 CODE_SIGNING_ALLOWED=NO build
NODE_ENV=production xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination 'generic/platform=iOS' -derivedDataPath .work/ios-dd27 -jobs 3 DEVELOPMENT_TEAM="$(cat .work/dec19-team)" CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" build
xcrun simctl install "$SIM" .work/dec19-sim-build/Build/Products/Release-iphonesimulator/Auction.app
xcrun simctl launch "$SIM" com.paddle.pitch
app=.work/ios-dd27/Build/Products/Release-iphoneos/Auction.app
codesign --verify --deep --strict "$app"
xcrun devicectl device install app --device "$(cat .work/dec19-phone)" "$app" --timeout 75 --json-output .work/dec19-install-result.json
xcrun devicectl device info apps --device "$(cat .work/dec19-phone)" --bundle-id com.paddle.pitch --timeout 15 --json-output .work/dec19-installed-after.json
```

The iPhone SE simulator completed Food → Full Course and Sports → UFC → Fight Night against The Shark. The second draft resumed after terminating the app following a bid. Both kept scores hidden until explicit reveal. Reviewed simulator screenshots and accessibility labels. VoiceOver remains untested. The signed Release bundle contained the new pack IDs. The paired iPhone 13 Pro Max accepted the in-place update and reported Auction 0.2.0 (2) at a new application path. Gameplay on the physical phone remains for the owner to try. Android was outside this iOS test round.

## 2026-12-19 · Expanded collections · second iOS test build

The preview has eight home topics, 59 packs and 3,567 pack entries. Of those packs, 24 use the Card library. All seven groups share 691 distinct cards across 1,158 pack entries. The 35 original packs retain their prior order and content. Food and UFC keep their first-build cards in order and append 60 more.

### Checks

Repeated the root commands in the previous section. TypeScript, ESLint, Prettier, neutrality and whitespace checks passed. The app passed 247 tests and the backend passed 112. The Expo check still reported the six version recommendations above. The following independent checks used temporary, local QA fixtures.

```sh
node --import tsx .work/dec19-first-baseline.ts
node --import tsx .work/dec19-two-drafts.ts
node --import tsx .work/dec19-two-audit.ts
python3 .work/dec19-two-api.py 4329 exercise
python3 .work/dec19-two-api.py 4317
python3 .work/dec19-two-api.py 4318
```

The first command captured the previous build before edits. All 124 existing draft saves loaded, 1,825 Daily plans matched over 365 dates and all twelve first-build collection drafts finished after reload. The compatibility check rejected 144 altered or unsupported variants. Across the 24 collection packs, 864 games with two to four seats took 63,531 transitions and filled 12,960 roster slots. Checked reserve, position counts, unique purchases, reveal privacy, save and history. Compared names, grades and credits for all 261 car and song entries to their sources.

On an isolated in-memory server, API and Chrome checks edited and restored one card in each group. The API rejected conflicting revisions. The editor fit at 320, 360, 375, 425, 600, 768, 820, 1024 and 1280 CSS pixels. Confirmed existing data matched the previous build before stopping both local servers, then backed up the closed database. Both restarted libraries matched all 691 mobile cards and all pack memberships. The 972 football records retained their previous checksum. No live delivery of Studio ratings to the phone is enabled.

### Native checks

Repeated the Release commands in the previous section using Xcode 27.2. Verified the paired phone's app listing before and after installation. On the iPhone SE simulator, the previous build bought Panna Cotta for $1 in Full Course. After the update, Resume opened card two with $29 left. The original dessert still appeared on the final roster. Played through both that reveal and a new Ensemble Cast reveal. Also selected four players for Wild Kingdom, opened both new character setups and checked Dream Garage, its pack details, and Festival Set. A second tap after the scroll settled opened Midnight Circuit. Reviewed the screenshots and the corrected accessibility label for The Cloud Watch. These checks do not include a VoiceOver session, a physical-phone playthrough or a new Android build.

The paired iPhone was running Auction during the final copy pass. To avoid interrupting it, the phone retained the installed 59-pack build. The simulator and local development IPA additionally simplify the rating caption and the pack information label. Verified “About The Cloud Watch” on the simulator and checked the group totals in Settings. The card data is identical. The IPA passed an archive check and signature verification after extraction. Both device builds use a development profile that expires on December 21, 2026 at 12:09 UTC.

```sh
mkdir -p .work/dec19-export/Payload
ditto .work/ios-dd27/Build/Products/Release-iphoneos/Auction.app .work/dec19-export/Payload/Auction.app
ditto -c -k --keepParent .work/dec19-export/Payload artifacts/builds/Auction-collections-ios.ipa
unzip -tq artifacts/builds/Auction-collections-ios.ipa
ditto -x -k artifacts/builds/Auction-collections-ios.ipa .work/dec19-export/check
codesign --verify --deep --strict .work/dec19-export/check/Payload/Auction.app
```

## 2026-12-19 · Character filters · iOS and Catalog Studio

This revision removes two experimental casts from play. The remaining 57 regular packs have 3,519 entries on eight home topics. The four existing character packs also have eight filtered variants. Like the soccer pools, these variants stay out of the headline count and the Daily draw. The 138 existing character cards have 80 hero tags, 58 villain tags and 90 credited image links. No additional cast or new image was added.

### Save and content checks

Temporary QA drivers and pre-change fixtures live in the ignored `.work` folder. These checks ran against the app's real catalog.

- `node --import tsx .work/dec19-third-baseline.ts` captured 136 prior drafts before removal. `node --import tsx .work/dec19-three-audit.ts` reloaded all 134 retained drafts exactly, including the soccer variants. Each of the two retired draft types closed with a notice. Both completed results survived in history. The 124 first-preview saves and 1,825 Daily plans matched over 365 dates.
- The same audit compared all 57 retained packs to their previous data and checked names, side, source, ratings, credits, IDs, membership and table size on the eight filtered pools. It simulated 1,104 games over the 22 collection packs, four casts and eight side filters, taking 77,888 steps and filling 16,140 spots. It checked budget reserve, position limits, duplicate purchases, hidden values, reveal and history.
- `python3 .work/dec19-three-migration.py 4330 before` saved three edits in an isolated database running the previous schema and content. After restart, `python3 .work/dec19-three-migration.py 4330 after` verified continued access to the retained edit. Search, individual reads and writes no longer returned the 48 retired cards. Reopening the database with the local Node driver confirmed 829 stored cards, including the archived 48, and all three revisions and history records.
- `python3 .work/dec19-three-api.py 4329 exercise` checked seven groups against an independent list made from the previous build. The API preserved shared edits and rejected stale revisions. In isolated Chrome, changing and restoring one rating per group worked. The character editor showed the changed rating in Heroes and the restored rating in the full cast. The page fit CSS widths of 320, 360, 375, 425, 600, 768, 820, 1024 and 1280.
- Checked both live databases with `python3 .work/dec19-two-api.py 4317` and `python3 .work/dec19-two-api.py 4318` before restart. Backed up the closed persistent database. After restart, `python3 .work/dec19-three-api.py 4317` and `python3 .work/dec19-three-api.py 4318` matched 781 active cards and 1,386 memberships in 34 packs. The 972 football records retained their checksum. Studio edits remain local to the chosen database.

### iOS release

Repeated the two Release build commands and install commands in the first December 19 section. The paired phone reports Auction 0.2.0 (2) at a new app bundle path after an in-place install. Verified the signature, checked the embedded bundle for the new filter and the absence of both retired pack IDs and titles, and compared the extracted IPA bundle with the installed build's input. The development profile expires December 21, 2026 at 12:09:52 UTC. No physical phone playthrough, VoiceOver session, Android rebuild or TestFlight upload was performed.

On the iPhone SE simulator, started a draft in a retiring pack on the previous build, then installed the update without uninstalling. The home screen explained that the old draft was cleared. Switched between all three filters, checked the 13-card Villains pool was restricted to two players, bid $1 and relaunched. Resume restored the same first card with the purchase and $19 remaining. Played through the hidden rosters and the deliberate reveal, which finished 392–344. Opened a Heroes information sheet after scrolling settled and selected four players on the 26-card Heroes pool. An earlier tap during scrolling did not open the sheet.

### Final checks · December 20, 2026

The first backend run still expected the retired packs. Updated those fixtures and added checks for the shared cards and migration. An explicit type on a test result resolved TS7022. The first simulator pass also found a repeated count in the About sheet. After the copy edit, rebuilt both Release targets, verified the shorter Heroes sheet on the SE, rechecked the archive and signature, and installed the final build while the phone app was closed.

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `./node_modules/.bin/prettier --check . '!.mcp.json'` | Passed |
| `npm run check:neutral` and `git diff --check` | Passed |
| `npm test` | 263 passed |
| `npm --prefix backend run typecheck` | Passed |
| `./node_modules/.bin/eslint backend/library.test.ts` and `./node_modules/.bin/prettier --check backend/library.test.ts` | Passed after the final test edit |
| `npm --prefix backend test` | 119 passed |
| `./node_modules/.bin/expo install --check` | Exited 1 with the same six version recommendations for expo, expo-image, expo-splash-screen, expo-status-bar, react-native and react-native-screens. Dependencies unchanged. |

The [roster requests](CHARACTER-ROSTERS.md) remain pending. These checks apply to the four existing casts only.

## 2026-12-20 · Weighted ratings and discovery pools

Scope covers [eleven groups](ENRICHMENT.md). Soccer's separate review pilot is unchanged. I checked the existing phase review notes before the final pass. The examples below use bundled ratings. Studio edits stay local.

### Games and saves

The permanent contracts are in `src/data/__tests__/enrichment.test.ts`, `src/game/__tests__/enrichedDrafts.test.ts` and `backend/enrichment.test.ts`. I also compared the result with copies of the previous game data. Commands starting with `.work` or naming a file inside it refer to local verification tools and fixtures excluded from the repository.

- `node --import tsx .work/enrich20-stage.ts` matched 1,660 distinct original cards across 56 non-soccer selections. There are 539 new cards. Of the originals, 1,528 now round to a different score.
- `node --import tsx .work/enrich20-qa.ts` matched 1,825 Daily plans over 365 days. For 31 distinct Daily packs I started, restored and finished both original and fresh versions, then checked the block on a duplicate entry. All 266 older save fixtures loaded unchanged and finished. Changing a stored pool rating invalidated the session.
- The same command exercised 56 re-rated selections, 272 single pools and 333 valid pairs. All 4,041 simulated games finished with 55,008 picks. Checks covered legal table sizes, hidden ratings, slot assignments, duplicate purchases, budgets and saving the result.
- `node --import tsx .work/enrich20-cold.ts` resolved all 605 discovery IDs in a new process in reverse order. Titles, cards, order and ratings matched.

### Local migration and browser

- `python3 .work/enrich20/migration.py 4330` checked a migrated copy of an older database. A prior edit and its revision survived. The 48 retired entries stayed out of search, details and rating updates.
- `python3 .work/enrich20/api.py 4329 exercise` tested shared records, save and restore in all eleven groups, stale-write conflicts and the baseline of 972 soccer rows. Writes targeted only the disposable copy.
- `bash .work/enrich20/qa-browser.sh` exercised the library in an isolated headless Chrome profile. A repeat run read an old Chrome port. `bash .work/enrich20/qa-clean.sh` passed with a fresh temporary profile. I checked the original score, weighted preview, reset, copy to editor, save and restore. The page fit widths 1,280, 1,024, 820, 768, 600, 425, 375, 360 and 320 CSS pixels. I reviewed captured screens at narrow and desktop widths.
- `python3 .work/dec19-three-api.py 4317` and `python3 .work/dec19-three-api.py 4318` verified the original 781 cards, zero revisions and unchanged soccer records before restart. No clients were connected. After a clean shutdown, `ditto .work/auction-catalog .work/enrich20/backup-db` saved a local backup. I restarted the saved library with `npm --prefix backend start` and practice with `AUCTION_PORT=4318 AUCTION_DB=:memory: npm --prefix backend start`.
- `python3 .work/enrich20/api.py 4317 && python3 .work/enrich20/api.py 4318` matched 2,199 details, 10,925 memberships across 328 selectable packs and the prior 972 soccer records on each server. These checks were read-only. I stopped the disposable instances on 4329 and 4330.

### Device interaction during development

- iPhone SE (3rd generation) simulator, local Release. I started Full Course on the old build and bought French Onion Soup for $1. After an in-place update the same purchase was present with $29 left. The original five picks totaled 430. Recomputing those picks with the fresh model would have given 437.
- On the updated simulator, Across Georgia and Dumplings, Pies and Cheese Breads produced a two-player table of ten. I restarted, resumed and finished the game, checked the private lineup and opened the revealed score details. From Collection after relaunch, Adjarian Khachapuri showed 95.10 rounded to 95 alongside its original 97. Movies Daily finished at 428 and offered See the result on return. Booksmart opened its rating details with the source date.
- Android Release, disposable Galaxy S23 emulator at 360dp. From Sports → UFC I narrowed Boom Years from 38 to 11 using Kicking Arts. Setup fixed the game at two players, five picks and $20 each. I played to a 435–397 verdict. Before reveal, the rows showed locks and prices. Afterwards Rafael dos Anjos showed 82.30 rounded to 82 and the original 81.
- The device checks used simulator and emulator input, screenshots and accessibility metadata. I did not run VoiceOver, TalkBack or a physical Android test.

### December 20 release checks

| Command | Result |
| --- | --- |
| `npm run typecheck` and `npm --prefix backend run typecheck` | Both passed, including the test types |
| `npm run lint` | Passed |
| `./node_modules/.bin/prettier --check . '!.mcp.json'` | Passed after formatting the unfinished files. A separate check of the local untracked tooling file `.mcp.json` still warns. I left that configuration alone. |
| `npm test` | 301 passed in 73 suites |
| `npm --prefix backend test` | 141 passed in 27 suites. Initially the pre-reveal wording check caught a reference to grades. Revised 14 descriptions across Food, Actors and Animals. The test is unchanged. |
| `npm run check:neutral` and `git diff --check` | Passed |
| `./node_modules/.bin/expo install --check` | Online check exited 1 with six recommendations for expo, expo-image, expo-splash-screen, expo-status-bar, react-native and react-native-screens. Left dependencies unchanged. |

I repeated the game audit after the copy changes. Both `cmp .work/enrich20/before-polish-packs.json .work/enrich20/packs.json` and `cmp .work/enrich20/before-polish-library.json .work/enrich20/library.json` passed. The entries, ratings, order and pool contents were identical.

I repeated the Release builds and simulator install in the [iOS commands](#ios) above. The final build kept the 428-point Daily result and reopened the saved Georgian game and its 95-point Adjarian Khachapuri breakdown. The Food chooser showed all 33 pools. I left this simulator on that chooser.

From `android`, `./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a` passed with Java 21. From the root, `adb -s emulator-5584 install -r android/app/build/outputs/apk/release/app-release.apk` and `adb -s emulator-5584 shell am start -n com.paddle.pitch/.MainActivity` both succeeded. The UFC history still showed 435–397 and Rafael's 82 after the update. I closed the temporary emulator.

The signed iPhone build passed `codesign --verify --deep --strict "$app"` and `unzip -tq artifacts/builds/Auction-enriched-ios.ipa`. After extracting it I verified the signature again and compared the JavaScript bundle against the build. The bundle contained the updated wording and excluded the retired casts. The pool identifiers are assembled at runtime from group, separator and slug. I verified those pieces and opened the assembled pool in the simulator.

The local development profile expires on December 21, 2026 at 16:09:52 in Tbilisi. The paired iPhone was unavailable in `xcrun devicectl list devices`. The app query returned CoreDevice error 4016. No update to the physical phone was confirmed.

## 2026-12-20 · Card photos

See [Photos in Auction](PHOTOS.md) for offline coverage, the difference between a subject and a related picture, and the attribution policy. Local evidence and temporary scripts are under ignored `.work/photos/` and `.work/enrich20/`. Nothing was published.

### Catalog and automated checks

| Command | Result |
| --- | --- |
| `node scripts/index-card-photos.mjs` and `node scripts/index-card-photos.mjs --check` | 1,727 bundled files, 1,389 remote-only images, 3,116 distinct references, 6,757 explicit IDs. Every bundled file matched its image signature. |
| `node --import tsx .work/photos/proof.ts` | 30,565 lookups across 803 pack versions and the catalog. All 10,535 distinct IDs resolved. The first pass exposed 67 missing IDs in the older striker packs. Added explicit aliases and regression coverage. All 1,389 remote addresses had a successful image response in the acquisition logs. |
| `npm run typecheck` and `npm --prefix backend run typecheck` | Both passed after narrowing an unknown JSON response in the new backend test. |
| `npm test` | 312 passed, 75 suites, no skips. |
| `npm --prefix backend test` | 149 passed, 30 suites, no skips. Includes exact image origins in both HTML policies, file allowlisting and read-only metadata. |
| `npm run lint`, `./node_modules/.bin/prettier --check . '!.mcp.json'`, `npm run check:neutral`, `git diff --check` | Passed. The untracked local tooling configuration was excluded as before. |

No dependencies changed. The six Expo compatibility recommendations from the same day's enrichment checks remain open.

### Studio and image verification

Used `AUCTION_DB=:memory: AUCTION_PORT=4329 npm --prefix backend start` for isolated edits. `bash .work/photos/qa3.sh` checked the list, detail, photo and credits in each of the 11 groups. The browser changed a rating and restored it in each group, checked weighted previews, cross-pack membership and horizontal overflow at nine viewport widths from 320 through 1280. It also checked the football page and decoded all 1,727 local images without errors.

The first Chrome run found a second image restriction in the HTML. Both pages now use the same exact image hosts as the server. The UFC links use their direct destinations, and Angela Mao's picture comes from [MUBI](https://mubi.com/en/cast/angela-mao). `bash .work/photos/diag3.sh` decoded all 24 sampled remote images across 12 providers, including all 14 corrected portraits. These tests checked image responses and representative visual matches. They cannot establish identity, licensing or future availability for every remote photo.

Checked for edits and active connections before reloading both local Studios. Backed up the closed database at `.work/photos/backup-db`. Ran `node .work/photos/full-api.mjs 4317` and `python3 .work/enrich20/api.py 4317`, then repeated both with port 4318. Both matched all 6,757 mappings and credits, the 972-player baseline, 2,199 library records and 10,925 appearances. The temporary server on 4329 was stopped.

### Native checks

Repeated the [iOS release commands](#ios) with fresh app output directories. The incremental builds retained six superseded thumbnails. After setting aside the old products and rebuilding, `node .work/photos/verify-package.mjs` confirmed exactly 1,727 photos, byte-for-byte, in the simulator app, signed device app and re-extracted IPA. `unzip -tq artifacts/builds/Auction-photos-ios.ipa` and `codesign --verify --deep --strict "$app"` passed, including signature verification after extraction.

The iPhone SE simulator retained the earlier verdict, 458 to 439, after an in-place install. Opened the saved Adjarian Khachapuri details, checked roster thumbnails, opened the lot picture, scrolled to the source, returned to bidding and completed the Food draft. After moving the picture beside the heading, verified Chakapuli in the final release, expanded the picture, closed it and played through another reveal. The fixed bid area remains available. Long descriptions scroll. These checks used simulator taps and screenshots. VoiceOver and TalkBack were not exercised.

On Android, used Java 21 and `./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a` from `android/`. The read-only Galaxy S23 emulator at 360dp reproduced a portrait pushed below the bid controls. After the layout change it resumed the same UFC lot, showed the full Rafael dos Anjos portrait and opened the enlarged photo with its UFC credit. The final Android rebuild also omitted the six obsolete thumbnails. Checked `aapt2 dump resources android/app/build/outputs/apk/release/app-release.apk` from build tools 36.0.0 against the manifest. All 1,727 image resources were present, with no extras in the card photo directory. Installed again with `adb -s emulator-5584 install -r android/app/build/outputs/apk/release/app-release.apk` and reopened the same UFC lot.

The signed iOS profile expires December 21, 2026 at 16:09:52 Tbilisi time. `xcrun devicectl list devices --timeout 15` showed the paired iPhone unavailable. `xcrun devicectl device info apps --device "$IPHONE_UDID" --bundle-id com.paddle.pitch --timeout 15` returned CoreDevice error 4016. The physical phone was not updated.

## 2026-12-20 — Auction Open Data

The [developer guide](../backend/OPEN-DATA.md) explains how to run the preview. The repeatable tests live in `backend/open*.test.ts`. The additional scripts under `.work/open-check/` are local verification tools.

### Database and storage

- Ran `node --import tsx .work/open-check/disk.ts` against a disposable database. Saved one test player score and one dish score, closed and reopened the database and reimported the index. All 3,171 records stayed identical. Both private edit reasons remained in Studio history and neither appeared in the read-only records.
- Ran `AUCTION_PORT=4322 AUCTION_DB=.work/open-check/disk-Hp05Oh npm --prefix backend run open-data`. Stopped that test process before running `node --import tsx .work/open-check/objects.ts`. All 3,116 private media rows matched the catalog. Compared 1,727 separate read-only files with their originals, byte for byte, across 82,938,916 bytes. Verified 1,389 remote references with no local object. Remote contents were not fetched or reviewed.
- The same launch reused every object on restart. A concurrent attempt with `AUCTION_PORT=0` and the same test database refused to open it. The first process kept its lock and responded with the edited score. Both existing Studios on ports 4317 and 4318 still answered HTTP 200. Neither was restarted.

### Developer API

Ran `npm --prefix backend run open-data` with the default settings on port 4320. Before shutting down the second test service, `node .work/open-check/private.cjs` confirmed that the exports differed only in the two test ratings and the resulting snapshot IDs. Checked that private notes and storage fields stayed out of the exports.

- `node .work/open-check/check.cjs 4320` checked the JSON schemas in the OpenAPI document, the directory, every membership filter, all 32 pages at 100 records per page, all 2,199 weighted profiles, every record's photo metadata and the read-only boundary. Counted 972 football records and 2,199 other cards, 337 packs and pools, 1,889 player memberships and 10,925 card memberships. The counts refer to this local snapshot.
- `python3 .work/open-check/check-csv.py 4320` matched JSON and CSV across all 3,171 records, including nested photo, fact, membership and rating columns. Repeated for Georgian desserts, Ferrari, Barcelona and an empty result.
- The in-memory preview used `AUCTION_PORT=4321 AUCTION_DB=:memory: npm --prefix backend run open-data`. The clean in-memory and on-disk datasets had the same snapshot ID.

### Explorer and developer kit

The first browser pass found a missing pager ID. A later run found that changing from Food to Cars left a food detail visible and an empty search still showed the old item. The final explorer selects from the returned page, retains the saved selection when present and clears the detail on empty results or errors. The food example in the client now uses the first page and guards against an empty result.

- Ran `bash .work/open-check/browser-flow.sh` and `bash .work/open-check/browser-extra.sh` with separate headless Chrome profiles against the real service. Checked all 12 categories, search, category filters, pack shortcuts, pagination, rapid filter changes, empty and error recovery, selected record after reload, matching download URLs and responses, mobile detail return and keyboard movement. Checked the copy action with a replacement clipboard in the test page. The system clipboard was not used.
- Checked browser widths from 320 to 1,440 CSS pixels with no horizontal page overflow. Inspected desktop and phone-size screenshots. These were browser layout checks. No screen reader or native device test was performed for this backend-only change.
- `node .work/open-check/links.mjs 4320` verified the 33 distinct links in the developer guide. Saved the two client files from the live service and compared them to the originals. Ran `./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --module NodeNext --target es2022 --types node --lib ES2022,DOM .work/open-check/use.mts` and `node --import tsx .work/open-check/use.mts` to check a standalone consumer, paging, export, cancellation and an unknown ID.
- `python3 .work/open-check/kit.py` packaged and verified a four-file ZIP containing the guide for client users, OpenAPI description, client and declarations. Ran the two guide examples and the example in the client header with Node from the extracted kit. All three found Churchkhela. No database, photos or catalog exports are in the kit.

### Final checks

| Commands | Result |
| --- | --- |
| `npm --prefix backend run typecheck`, `npm --prefix backend test` | Passed after narrowing the response header in the explorer test. 180 tests in 37 suites, no skips. |
| `npm run typecheck`, `npm test` | Passed. 312 tests in 75 suites, no skips. |
| `npm run lint`, `./node_modules/.bin/prettier --check . '!.mcp.json'`, `npm run check:neutral`, `git diff --check` | Passed. The existing local tool configuration is excluded from formatting. |

The service is a separate local snapshot. No public release, new dependencies, mobile build or changes to the live Studio databases were part of this check. The earlier Expo compatibility recommendations still apply. The snapshot contains photo descriptions and credits with redistribution marked unreviewed. No media is served by the developer API.

## 2026-12-20 — Backend learning guide

Verified the [six lessons](../backend/README.md) and [snapshot lab](../backend/SNAPSHOT-LAB.md) using the existing dependencies on Node.js 22.14.0. No app code or database schema changed. The disposable checks below used local scripts in `.work/course20/`. The lab itself needs only the commands and browser links in the guide.

1. Used `lesson_db=$(mktemp -d .work/lesson.XXXXXXXX)` and `AUCTION_PORT=4326 AUCTION_DB="$lesson_db" npm --prefix backend start`. In a new browser profile, `bash .work/course20/learn.sh` changed Pkhali's Flavor from 91 to 95. The preview moved from 89.75 to 90.75 and the revision stayed at zero. Reset the grades and saved 89 through Studio. `node .work/course20/edit.mjs` verified all seven memberships, HTTP 409 for a stale edit and 400 for an invalid score.
2. Closed only the lab editor. Ran `AUCTION_PORT=4327 AUCTION_DB="$lesson_db" npm --prefix backend run open-data`. The fresh browser check `bash .work/course20/read.sh` confirmed 88 imported, 89 Studio and 90 editorial. Compared the 3,171 records against the standard API on 4320. Only the edited score differed, the snapshot IDs differed and the private note was absent.
3. Closed the reader and relaunched the editor on the same folder. `bash .work/course20/restore.sh` confirmed the note survived, restored 88 and checked both history entries in reverse time order. Stopped the lab editor. The regular servers on 4317, 4318 and 4320 were left running.
4. `node .work/course20/guide-check.mjs` and its `editor` mode checked 77 distinct local HTTP links across the three backend documents, including intentional error examples. Checked repository links and anchors, the 12-player review calculations and the lesson's JavaScript snippet. It listed seven desserts.
5. `node --import tsx .work/course20/lessons.ts` verified both save and restore sequences and rejected edits in a separate in-memory server. `npm --prefix backend run typecheck` passed and `npm --prefix backend test` passed all 180 tests in 37 suites. This was a documentation and browser exercise. No new installation, phone update, public release or automatic sync was tested.

## Private photo gallery and URL audit, 2026-12-21

The [photo review](PHOTOS.md) covers the existing mobile catalog. The review files, private ZIP and disposable checks under `.work/audit21/` are outside version control. These checks used Node 22.14 and a separate local server.

- `node scripts/index-card-photos.mjs --check` and `node --import tsx .work/audit21/check-map.ts` checked 30,565 lookup instances across the inventory and 803 pack variants. All 10,535 unique IDs mapped to a photo. Compared the resulting IDs, names, subtitles, categories, captions, picture kinds and review states with `GET /api/v1/records?format=json` on port 4320. All 3,171 records matched, with 86 additional appearances in the mobile inventory.
- `node .work/audit21/audit.mjs` checked all 1,727 bundled copies against the local media store and retrieved 1,389 remote files. `node .work/audit21/links.mjs` rechecked the 1,679 external originals for bundled files. Every image request returned 200. Byte checks passed for all bundled originals. The other 48 files are local illustrations. Source-page content and redistribution permissions remain unverified.
- `bash .work/audit21/scan.sh`, `bash .work/audit21/spot.sh` and `node .work/audit21/manifest.mjs --deliver` checked dimensions, prepared the review snapshot and supported a visual spot check across all categories and the small and subject-review flags. This did not establish every subject's identity.
- `node --test backend/photo-preview/serve.test.mjs` passed 12 tests. With `node backend/photo-preview/serve.mjs` on port 4323, `node .work/audit21/http.mjs` checked all 3,116 file hashes, content types, detail responses and all 10,535 exact card queries. It also checked HEAD responses and private file isolation. `bash .work/audit21/pixels.sh` loaded all 3,116 through Chrome, including 10 SVGs, with no decode failures, fully transparent previews or identical 32-pixel preview samples.
- `bash .work/audit21/galleryfinal.sh` checked the grid at 1380, 375 and 320 CSS pixels, all 12 category counts, all eight issue counts, pagination, ID search, empty results, reset, direct links, detail views, Escape, focus return and the copied URL via a clipboard stub. No third-party resources loaded. Reviewed the screenshots. These were browser checks. No native phone, simulator or emulator was tested in this pass.
- From `artifacts/builds`, `unzip -tq Auction-Photos.zip` passed. From the repo root, `python3 .work/audit21/tables.py archive` verified every image digest, the exact 3,126-file ZIP inventory, CSV references and saved links. Extracted to a disposable folder and launched `AUCTION_PHOTO_PORT=4324 node "$target/Auction-Photos/serve.mjs"`. The same checks via `node .work/audit21/http.mjs 4324` passed on the standalone copy.
- `npm run typecheck`, `npm --prefix backend run typecheck`, `npm run lint`, `./node_modules/.bin/prettier --check . '!.mcp.json'`, `npm run check:neutral` and `git diff --check` passed. `npm test` passed 312 tests and `npm --prefix backend test` passed 180. The photo server tests run separately.
- `./node_modules/.bin/expo install --check` failed its online compatibility check. It recommends expo ~58.1.4, expo-image ~58.0.19, expo-splash-screen ~58.0.15, expo-status-bar ~58.0.6, react-native 0.88.2 and react-native-screens ~4.31.0. The offline check missed these warnings. No dependency versions, mobile game data, Studio databases or public hosting settings changed.

## Retiring two entries and reviewing reuse terms, 2026-12-21

The current [photo inventory](PHOTOS.md) supersedes the counts above. The private ZIP now includes a [permissions guide](PHOTO-RIGHTS.md) and a 3,114-row worksheet. No permission request was sent and no rights were granted or marked approved.

- Before changing the data, `node --import tsx .work/retire21/save.ts` and `node --import tsx .work/retire21/past.ts` recorded the old releases and draft fixtures. Afterward, `node --import tsx .work/retire21/check.ts` compared 803 pack variants and 16 saved states. Only Serie A defenders (49 to 48), Serie A Starting XI (105 to 104), Since 2020 (23 to 22) and European Cinema (47 to 46) changed. Pre-retirement drafts that bought either card kept their original results through completion, reveal and reload.
- `node scripts/index-card-photos.mjs --check` and `node --import tsx .work/retire21/map.ts` checked the native asset index, 30,559 card lookups, 10,531 distinct card IDs and all 3,114 photo references against the previous snapshot excluding only the two retired IDs. The bundle contains 1,725 local images, with 1,389 more available by URL.
- `node .work/retire21/studio.mjs before` captured the two Studio lists. Both had zero changed ratings before their local processes were refreshed. The on-disk catalogs were backed up after a clean stop. `node .work/retire21/studio.mjs after` compared Studio on port 4317, the practice catalog on 4318 and the independent snapshot on 4320. All 3,169 remaining records matched their previous values. `node --import tsx .work/retire21/stored.ts` used a copy of the older database and proved that the retired rows remained on disk, returned no details and refused rating updates. Only the two affected movie pack counts changed in the library.
- `node .work/retire21/check.cjs 4320` verified the OpenAPI responses, all 32 result pages, category and membership filters, profiles, credit fields and missing record routes. The current snapshot covers 971 football records and 2,198 library records, with 1,888 football and 10,923 library memberships.
- `node .work/retire21/http.mjs` checked the local gallery on 4323. Both obsolete image and detail routes returned 404 and their four alias lookups returned zero matches. All remaining detail responses, file hashes and alias lookups matched the exports. `python3 .work/retire21/tables.py archive` verified the updated 3,126-file archive including the guide and worksheet. `bash .work/retire21/review.sh` confirmed both searches were empty, the two license examples opened, and the related, small, subject-check and remote filters counted 274, 56, 3 and 1,389 photos respectively.
- `npm test` passed 326 tests, `npm --prefix backend test` passed 183 and `node --test backend/photo-preview/serve.test.mjs` passed 12. The total is 521 including 17 new retirement checks. `npm run typecheck`, `npm --prefix backend run typecheck`, `npm run lint`, `./node_modules/.bin/prettier --check . '!.mcp.json'`, `npm run check:neutral` and `git diff --check` passed.
- `node --import tsx .work/retire21/positions.cjs` reproduced the missing CB tag on an older saved pick. After the hook used the pre-retirement card list for positions, the check passed both retired picks and 152 active tags. The check used the English resources with a stubbed React memo and translation hook.
- These local checks used disposable scripts under `.work/retire21/`. They did not include a new native build, installation or device test. The existing Expo compatibility warnings above remain outside this catalog change.

## Private photo store and iOS upgrade, 2026-12-21

This pass used the local Mac, a separate iPhone SE simulator and temporary checks in `.work/media21/`. No physical phone, Android build, public host or production accounts were used. The private gallery remains a separate snapshot.

### Files and database

- `node .work/media21/prepare.mjs` compared all 3,114 files with the private gallery, their metadata and SHA-256 values. It staged 1,389 additional objects. The 1,725 existing offline pictures matched the copies in the app assets directory. Current objects total 351,699,584 bytes. Retired files outside the active manifest stay outside the delivery routes.
- `node .work/media21/studio.mjs before` recorded 3,169 rows each for the saved and practice Studios. Both had zero rating changes. `node --import tsx .work/media21/sql.mts --migrate` upgraded an isolated copy and repeated the import. All 3,114 rows had distinct object keys, exact sizes and matching media types, including 10 SVGs. All 3,169 catalog records matched the earlier snapshot.
- Backed up the on-disk databases and refreshed the local services after rechecking revisions. `node .work/media21/studio.mjs after`, `node .work/retire21/check.cjs 4320` and `node .work/media21/studio-img.mjs` passed before and after moving the originals. The links from football and the library worked. Each Studio returned all 1,725 offline photos with the expected hashes. Open Data still returned the same 3,169 records.
- `node scripts/index-card-photos.mjs` and `node scripts/index-card-photos.mjs --check` rebuilt and checked the embedded asset list from private objects. In an isolated directory without a store, normal generation stopped with a missing-store error. Explicit `--no-media` and `--no-media --check` created and validated an empty offline lookup. The full lookup remains in the working tree.
- `node .work/media21/media-files.mjs move` checked the private objects, gallery files, original assets and compiled bundle, then moved the 1,725 duplicate app images to the ignored rollback folder `.work/media21/legacy-originals/`. The two JSON files remain in `assets/card-photos/`. The regular asset check still passed.

### Simulator and cache

- Used `xcrun simctl` and `idb` on an isolated simulator. Started a Full Course game on the older release and bid on Pho. Built with `EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN=http://127.0.0.1:4325 NODE_ENV=production xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$(cat .work/media21/sim-id)" -derivedDataPath .work/media21/build -jobs 5 CODE_SIGNING_ALLOWED=NO build`. The native build and the subsequent rebuild without the originals both succeeded.
- Installing over the existing app preserved the Pho picture, the $4 high bid, the next player and the first card of 15. Finished the draft, saw food thumbnails with ratings hidden and revealed the final result. Screenshots include `ios-bid.png`, `ios-resumed.png`, `ios-before-reveal.png` and `ios-verdict.png`.
- Opened Guards & Wings. The downloaded Nate Ament image matched both the expected private file and cache key. With the photo service stopped and the app restarted, resuming showed the cached image. The next uncached card showed Grayson Allen's initials and permitted bidding. After service recovery and another resume, the correct picture loaded. The app cache held both checked files. The final rebuild resumed on card 2. Opening and dismissing the photo showed the credit, license and source while preserving the turn and hidden rating. Evidence includes `ios-offline.png`, `ios-uncached.png`, `ios-restored.png` and `ios-expanded.png`.
- `./node_modules/.bin/expo export --platform ios --output-dir .work/media21/expo-after --clear --max-workers 3` with the same origin and the earlier export without the origin both passed. `node .work/media21/media-files.mjs export expo-after` and `node .work/media21/media-files.mjs bundle` verified exactly 1,725 distinct offline pictures in each, with no unexpected on-demand files.

### Photo research and permissions

- `node .work/media21/lookup.mjs` retrieved public Wikimedia metadata. `node .work/media21/assemble.mjs` checked the 3,114 active files. All 1,677 Commons pages returned evidence. The address, license and credit fields matched on 1,667. Ten lacked a source author and 185 had a restrictions notice. These last two groups can overlap. The automated search proposed candidates for 941 distinct sports photos. No replacement or permission was applied.
- `node backend/rights/sync.mjs` ran twice offline with the same result. `node .work/media21/compare-review.mjs` compared every field and decision fingerprint with the first audit. Zero differences. `node .work/media21/live.mjs` used the refresh implementation on four records in an isolated store. Three real Wikimedia API calls checked six titles, two existing Commons sources matched and two alternate sources were suggested. All four missing files were imported from the local snapshot. The next run stayed offline. A simulated outage preserved the earlier evidence and review file.
- `node .work/media21/verify.mjs` checked every private image over HTTP and compared its SHA-256 and size. All 3,114 developer file routes returned 404. The real developer feed was empty. No one was contacted, no public copies were uploaded and no production grants were recorded.
- `bash .work/media21/browser.sh` checked desktop and 320-pixel layouts, search, the CC0 filter, pagination, details and Escape. No outside resource requests occurred. `bash .work/media21/direct.sh` checked the 941 and 2,173 candidate filter results, record links, reloads and the independent-developer request. `python3 .work/media21/finalcsv.py` checked all 3,114 unique spreadsheet IDs and local links. `bash .work/media21/sample.sh` used a disposable single-pixel fixture and separate ledger. Missing evidence and incomplete confirmations blocked approval. A complete test decision enabled the file, and a hold immediately removed the URL and blocked the file. A third decision flagged replacement and all three revisions appeared in the history.

### Checks

- `npm run typecheck`, `npm --prefix backend run typecheck`, `npm run lint`, `npm run check:neutral`, `git diff --check` and `./node_modules/.bin/prettier --check . '!.mcp.json'` passed. `npm run format:check` flagged only the existing `.mcp.json`. Its settings were left alone.
- `npm test` passed 341 mobile tests. `npm --prefix backend test` passed 191 backend tests. `node --test backend/photo-preview/serve.test.mjs` passed 12 gallery tests. `node --test backend/rights/*.test.mjs` passed 27 permission and sync tests, giving 571 passes in total. An interim run caught an error-message mismatch in the partial refresh test. The corrected implementation and final suite agree.
- `CI=1 ./node_modules/.bin/expo install --check` still flags six installed versions. The recommended versions were Expo ~58.1.4, expo-image ~58.0.19, expo-splash-screen ~58.0.15, expo-status-bar ~58.0.6, React Native 0.88.2 and react-native-screens ~4.31.0. No dependencies were upgraded.

## Physical iPhone build and Wi-Fi installation, 2026-12-21

The target was the previously paired iPhone 13 Pro Max. The app kept `com.paddle.pitch` and version 0.2.0 (2). This phone build leaves `EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN` unset. It bundles the 1,725 offline photos and uses the catalog's original network addresses for on-demand photos. The private editor still listens only on the Mac.

- Ran `node scripts/index-card-photos.mjs --check` and set the previous build product aside before each build. With the same local signing team, ran `NODE_ENV=production xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination 'generic/platform=iOS' -derivedDataPath .work/ios-dd27 -jobs 5 -allowProvisioningUpdates DEVELOPMENT_TEAM="$PERSONAL_TEAM_ID" CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" build`. Both builds passed `codesign --verify --deep --strict "$app"` and `node .work/media21/phone-audit.mjs`. Each had exactly the expected 1,725 image digests.
- `xcrun devicectl list devices` showed the paired phone using `localNetwork`. `xcrun devicectl device install app --device "$IPHONE_UDID" "$app" --timeout 130` installed the new app in place. `xcrun devicectl device info apps --device "$IPHONE_UDID" --bundle-id com.paddle.pitch --timeout 20` reported the same installation URL as the install response, distinct from the earlier installation. Its profile expires December 21 at 16:09:52 in Tbilisi.
- To renew signing, temporarily set aside only the matching cached Auction profile and restored it after the build. The fresh profile covers the same phone through December 28 at 03:04:11 in Tbilisi. `cmp` confirmed identical JavaScript in the two products. `unzip -tq artifacts/builds/Auction-iPhone-2026-12-21.ipa` passed. The archived executable, Info.plist, JavaScript and embedded profile matched the signed build.
- The first attempt to transfer the renewed build hit the 320-second timeout. The next app query reported CoreDevice 4016. A timeout alone cannot establish which profile is on the device.
- After Wi-Fi reconnected, the device query confirmed the first build was still installed. Retried with `caffeinate -i xcrun devicectl device install app --device "$IPHONE_UDID" "$app" --timeout 480`. The installation completed on the paired phone over `localNetwork`. The new app URL differed from the short-lived build and matched the install response. `xcrun devicectl device process launch --device "$IPHONE_UDID" --timeout 25 com.paddle.pitch` succeeded. Four seconds later, `xcrun devicectl device info processes --device "$IPHONE_UDID" --search Auction.app/Auction --timeout 20` found Auction running from the new installation. No uninstall or data reset was performed. Saved games and screen contents on the phone were not inspected.

## Photo accuracy and iOS upgrade, 2026-12-21

This pass follows the physical installation above. The [accuracy snapshot](PHOTO-ACCURACY.md) belongs to the newer build. The paired phone still has the earlier build.

### Local audit

- `bash .work/media21/charcheck.sh` covered 138 character assignments. `bash .work/media21/sheets21.sh` rendered the remaining 2,979 unique images from the private loopback server. `bash .work/media21/details21.sh` opened a larger comparison of 20 ambiguous images. This was a thumbnail screen with targeted larger checks. It cannot certify every identity or edition.
- `python3 .work/media21/independentAudit21.py` joined cards, photos, stored source records, earlier character findings, aliases and SHA-256 digests. All 3,114 objects matched the manifest. The independent snapshot expected 3,048 visible assignments and 207 hidden, covering 2,910 visible files. `python3 .work/media21/accuracyReport21.py` exported the 3,255 rows and 41 uncertain cases into the private build folder.
- `node --import tsx .work/media21/accuracyAll.ts` compared the display lookup to every expected mapping, including all 10,531 aliases and 41,988 card occurrences in original and fresh copies of 747 pack configurations. All 10,116 eligible IDs resolved to their expected picture. The remaining 415 returned null. Of the hidden pack occurrences, 186 had an old artwork address. Gameplay no longer uses that address.
- `node scripts/index-card-photos.mjs` and `node scripts/index-card-photos.mjs --check` verified the private objects and generated 1,536 offline image references (73.7 MiB). The raw archive and its credits were retained.

### iOS

- On the isolated Auction Image Review iPhone SE simulator, the earlier release showed an octopus for Killer Bee. Saved the first lot and ran `NODE_ENV=production EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN=http://127.0.0.1:4325 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$SIMULATOR_ID" -derivedDataPath .work/media21/build -jobs 5 CODE_SIGNING_ALLOWED=NO build`. Built successfully. `node .work/media21/qaAcc.mjs bundle` matched the 1,536 expected offline hashes with zero extras.
- Installed with `xcrun simctl install "$SIMULATOR_ID" "$app"` over the earlier test app. `python3 .work/media21/sim-acc.py home-resume @acc-resume describe` resumed on the same lot, turn, two $20 budgets, five open slots each and two skips each. The card now showed KB. Tapping the mark did not open the octopus. A $1 bid worked and the roster kept the rating hidden.
- `python3 -u .work/media21/accPlay.py` completed the draft. Hiruzen Sarutobi, Hashirama Senju and Neji Hyuga displayed initials. A visible subject still opened its full photo and credits. The pre-reveal roster showed initials alongside an allowed thumbnail. The explicit reveal produced scores of 394 and 391. Kabuto Yakushi was covered by direct lookup tests. This was a simulator UI check, not a VoiceOver test.
- Built the device version with the same release command as the previous installation, omitting `-allowProvisioningUpdates` and leaving the photo origin unset. `codesign --verify --deep --strict "$app"`, `node .work/media21/qaAcc.mjs ios` and `unzip -tq artifacts/builds/Auction-iPhone-2026-12-21-accuracy.ipa` passed. All 1,536 offline images matched with zero extras. The profile covers the paired device through December 28 at 03:04:11 in Tbilisi. This pass did not install the new build on a physical device or run Android.

### Accuracy desk and export

- An initial `node backend/rights/export-accuracy.mjs --check` rejected 3,776 derived soccer pool aliases. The exporter now checks exact player and era ownership. `node .work/media21/exportEnd21.mjs` used a disposable store. A hold hid five current IDs while retaining 15 all-time IDs for a shared photo. Releasing restored equality. The check-only command left the snapshot untouched, a conflicting mapping was refused and a changed subtitle invalidated only its matching card.
- Ran `node backend/rights/export-accuracy.mjs` then `node backend/rights/export-accuracy.mjs --check`. All fields, aliases and digests matched the independently prepared data used in both builds. Final counts were 2,859 screened, 189 related, 41 review, 166 incorrect, zero verified and zero missing. The offline index passed another `--check`. In a disposable copy, `node scripts/index-card-photos.mjs --no-media` produced zero embedded files and its `--check` passed. Regenerating the full index produced an identical file.
- `node .work/media21/accEndpoints.mjs` tested all assignments, shared photos, game holds, reversal, stale and cross-origin writes, persistence across restarts, damaged history and rights isolation. `bash .work/media21/acc-rapid.sh` reproduced repeated-key and fast navigation errors on a disposable desk. After the fixes, `bash .work/media21/acc-repeat-safe.sh` saved neither unintended decision. `bash .work/media21/acc-browser-final.sh` checked search, category filtering, blocked verification of a theme, next-card advance, verification, game hold, release and return to automatic screening. The browser made zero external resource requests. All test writes used separate folders.
- Reloaded the private rights server using `node backend/rights/server.mjs`. Both Studio pages on ports 4317 and 4318 linked to the accuracy desk. `node .work/media21/auditLiveAcc.mjs` matched 3,255 live entries including 162 detail checks. `bash .work/media21/acc-live-check.sh` opened the four reported records and checked 320, 768 and 1,440 pixel widths. All four were hidden and no horizontal overflow appeared. `node .work/media21/verify.mjs` matched all 3,114 private hashes and confirmed all 3,114 developer file routes were still blocked. The developer feed was empty. No public posting or permission grants occurred.
- `npm test` passed 356, `npm --prefix backend test` passed 191, `node --test backend/photo-preview/serve.test.mjs` passed 12 and `node --test backend/rights/*.test.mjs` passed 41. Total 600. `npm run typecheck`, `npm --prefix backend run typecheck`, `npm run lint`, `npm run check:neutral`, `git diff --check` and `./node_modules/.bin/prettier --check . '!.mcp.json'` passed. `CI=1 ./node_modules/.bin/expo install --check` still reports the six existing version differences listed above. No package or project settings changed.

## 2026-12-21 · Photo finder in Catalog Studio

The [private desk](PHOTO-FINDER.md) has its own loopback process and append-only records. The live accuracy queue has 169 hidden assignments after 41 decisions, including 38 approvals. The existing mobile export predates those decisions. No app export, mobile build, device install, rights change or public release was part of these tests.

- `npm test` passed 356 tests. `npm --prefix backend test` passed 191. Both `npm run typecheck` and `npm --prefix backend run typecheck` passed. `npm run lint` passed. `CI=1 ./node_modules/.bin/expo install --check` reported the same six existing version differences. No Expo dependencies changed.
- `node --test backend/photo-preview/serve.test.mjs backend/rights/*.test.mjs` passed 61 tests after initializing the empty rights folder in a test fixture. Tests include a failed worker, host checks, stale changes, reused proposals, per-card history, blocked discovery, damaged results and resuming local comparisons.
- `node backend/rights/finder.mjs --seed` compared 50 prepared pictures for 40 distinct cards, with no failures. A second run kept all 40. The prepared leads and [reference research](PHOTO-ACCURACY.md) are private inputs. Online searches can start without these files.
- `node .work/match21/verifyRead.mjs` checked 3,255 cards, all 169 hidden-card references, file digests and 97 rejected online requests for hidden character and movie records. The Hashirama card pointed to the official reference with no replacement. `python3 .work/match21/protected21.py` compared independent pre-run digests for 46 protected files, including every review decision and the three mobile photo manifests.
- `node .work/match21/serviceTest.mjs` and `bash .work/match21/choice.sh` exercised comparison, a proposal, persistence across a reload, rejection and both undo actions in a disposable copy. The first browser wait expired after 7.5 seconds during a 9.7 second model run. A longer wait passed. No real reviewer decision was made in those tests.
- `.work/match21/venv/bin/python -B .work/match21/reposts.py` tested distinct files of the same Fiat scene on two hosts. They counted once. The plated tacos and the FJ Cruiser each outranked an unrelated Fiat given a misleading title.
- `node backend/rights/finder.mjs` started the private service on port 4326. Studio on ports 4317 and 4318, the library on 4317 and photo accuracy on 4325 served links to it. `bash .work/match21/browser.sh` and `bash .work/match21/bounds.sh` found a 374 pixel wide queue at 320 pixels. After correcting the grid and file input, the pages fit 320, 360, 390, 768 and 1,440 pixels. Chrome loaded no external page resources. These are desktop Chrome viewport checks.
- `CARD=animals--red-panda bash .work/match21/online.sh` and `CARD=cars--model-t bash .work/match21/online.sh` started with zero leads, uploads, previous results or inbox photos. Commons search was busy and Openverse was rate limited. The article fallback still examined ten pictures for each and returned three distinct choices each. All three animal previews showed red pandas.
- A 1909 car appeared as a strong suggestion for 1908. The updated matcher checks the exact year, gives priority to a conflicting title and requires evidence beyond appearance for a car with no identifying text. `LEADS=1 CARD=cars--model-t bash .work/match21/online.sh` examined the earlier three plus 15 new Commons results. A picture labelled around 1908 led. A caption with a 1927 build date far from the car name was marked uncertain. A date printed in a caption is evidence for review and can still be wrong.
- `node backend/rights/finder.mjs --seed --force` repeated the 40 prepared comparisons after the fixes. `python3 .work/match21/rollup.py` verified 56 candidate files by digest across 42 cards, 41 of them hidden. Nine cards had a strong suggestion. No proposal was saved to the real desk. `bash .work/match21/results.sh` checked the updated options at phone and desktop sizes. No preview was broken.
- `.work/match21/venv/bin/python -B -m unittest discover -s backend/rights -p 'test_*.py'` passed 56 offline tests. These include model availability, subject targeting, duplicated photos, group shots, model years, restricted categories, provider outages and fallback limits. Fixtures and mock transports stay local. The separate checks in `.work/match21/` use private research data and are not part of a public checkout.
- `.work/match21/venv/bin/python -B .work/match21/measure.py` ran a fresh worker per card against a fixed set of eight-way choices from the private collection. For eight animals, eight dishes and 16 cars, the intended picture came first 23 times without captions and 31 times with source captions. It appeared among the first three 30 times without captions and 32 times with them. All 16 cases with the right picture withheld stayed at low confidence in each condition after tightening the car rules. These examples informed the rules. They do not measure accuracy on unseen images, people or fictional characters.
- `npm run check:neutral`, `git diff --check`, `./node_modules/.bin/eslint backend/rights/finder*.{js,mjs}` and `./node_modules/.bin/prettier --check backend/rights/finder* backend/public/index.html backend/public/library.html backend/rights/accuracy.html docs/PHOTO-FINDER.md` passed. The 664 automated tests above passed. No iOS simulator, Android emulator or physical phone test was run for this desktop tool.

## 2026-12-22 · Character rosters and specialties

Claude Code implemented the [character rosters](CHARACTER-ROSTERS.md) and the importer with `--model claude-opus-5-6 --effort max`. Both implementation logs report that model. The private comparison exports stay in the ignored working folder. The mobile app includes no portraits from the supplied spreadsheet.

### Independent catalog and engine checks

- `node scripts/import-character-rosters.mjs --check` matched the generated roster with the private inputs. The two review CSVs are local to this checkout. The generated data supports offline play without either file.
- `bash .work/character-review/recheck-local.sh` compared all 444 names, editions, sides, base ratings and 325 skill sets with those CSVs. It checked the 14 specialties and the combined rating of every profile. The role contributes 80% of its unrounded weighted total. The lower grade in the specialty pair contributes 20%. Bruce Wayne scored 87.04 before rounding to 87.
- The same local harness exercised 71 quick-play selections at every available table size. Across 169 combinations and 20 seeds each, 3,380 simulated games finished with five picks per player and nonnegative budgets. Sixty-one games tied for first place. For the first seed of every combination the harness restored a mid-game save, checked history before reveal and reopened the recorded result after reveal. It also checked 3,274 weighted profile appearances, including refusal to show a mismatched saved score.
- The harness reopened 48 temporary saves from the previous catalog and played them through to completion. The fingerprint of the previously sampled 144 packs, versions, card IDs and ratings stayed at `1798354426`. The four original casts retained their Daily order. The fixtures and inspection scripts are private local verification materials.
- `bash .work/character-review/recheck-lineups.sh` checked all 71 player limits and an additional 520 drafts across nine balanced selections. Every seat filled all five distinct positions. The crossover contained exactly the union of Marvel and DC and preserved each score.
- `node scripts/import-character-rosters.mjs --check --roles .work/character-review/reversed-names-test.csv` exited with 1 as expected. After swapping the names of Levi and Eren, the importer identified both mismatches. The untouched inputs still passed.
- `npm --prefix backend run typecheck` passed. The sandbox blocked the loopback test server in `npm --prefix backend test`. With local sockets available, `cd backend && node --import tsx --test --test-concurrency=1 *.test.ts` passed all 191 tests. The backend and Studio do not serve these rosters.
- `CI=1 ./node_modules/.bin/expo install --check` against the online version list reported the six previously recorded recommendations for Expo, Expo Image, Expo Splash Screen, Expo Status Bar, React Native and React Native Screens. Dependencies stayed unchanged.
- `npm run check` passed TypeScript and ESLint. Prettier flagged the existing untracked `.mcp.json` only, which stayed untouched. Ran the remaining commands separately. `npm run check:neutral` passed. The sandbox blocked the test runner's local pipe and the retry of `npm test` with local IPC available passed all 400 tests across 96 suites, with no skips.

### Independent device checks

- `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=CC659EE5-010A-48A5-AB8C-738C783C9B14" -derivedDataPath .work/media21/build -jobs 3 CODE_SIGNING_ALLOWED=NO build` succeeded. On a dedicated iPhone SE (3rd generation) simulator, `xcrun simctl install CC659EE5-010A-48A5-AB8C-738C783C9B14 .work/media21/build/Build/Products/Release-iphonesimulator/Auction.app` and `xcrun simctl launch CC659EE5-010A-48A5-AB8C-738C783C9B14 com.paddle.pitch` opened the Release build.
- Checked the five choices, Marvel vs DC (295) and Heroes (190) with `idb ui describe-all --json`, taps, swipes and simulator screenshots. The tap during scrolling left Any five selected. Completed that two-seat game against The Shark. Ratings stayed hidden on the first lot and before the reveal. The verdict was 376 to 361. Shadowcat's sheet showed Power 74 and Intelligence 89, Controlled power at 74, and 58.60 + 14.80 = 73.40, rounded to 73. This was a visual and accessibility tree check. No VoiceOver or physical phone test was run.
- `cd android && JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/jbr-21.0.7/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" EXPO_NO_TELEMETRY=1 NODE_ENV=production ./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a` succeeded. The iOS build predates the final accessibility hint for opening a roster. This Android build includes it.
- `emulator -avd Galaxy_S23_360dp -port 5586 -read-only -no-snapshot -no-audio -no-window -no-boot-anim` started an isolated Android 16 device. `adb -s emulator-5586 install -r android/app/build/outputs/apk/release/app-release.apk` installed the new APK and `adb -s emulator-5586 shell am start -W -n com.paddle.pitch/.MainActivity` opened it. At first launch under heavy load, Android showed wait dialogs for system processes and the launcher. Dismissed those and used taps, swipes and `adb -s emulator-5586 exec-out screencap -p` to verify the app. This run cannot establish launch performance.
- The 360 dp screen showed all five choices. Attack on Titan showed Everyone (72), Paradis (48) and Marley (17, two or three players), with a separate squad section. The crossover showed 295 characters, including 190 heroes. Selected Heroes and Balanced team, confirmed the check mark, title and five positions in setup, and started a two-seat game. Bought Static for $1. After `adb -s emulator-5586 shell am force-stop com.paddle.pitch` and a relaunch, Home offered Resume at card 2 of 15. The restored draft showed Darkhawk, $19 remaining and two skips. The roster kept Static in the Power spot at $1 and hid the rating. Both test devices were shut down. No TalkBack, large text, full Android verdict or physical phone check was performed in this pass.

### 2026-12-22 · Physical iPhone update

- The paired iPhone 13 Pro Max reported the same Auction installation recorded on December 21. Set the old local Xcode build product aside. Ran `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination 'generic/platform=iOS' -derivedDataPath .work/ios-dd27 -jobs 4 DEVELOPMENT_TEAM="$team_id" CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" build` with the same team. Xcode 27.2 built Auction 0.2.0 (2) successfully.
- For `app=.work/ios-dd27/Build/Products/Release-iphoneos/Auction.app`, `codesign --verify --deep --strict "$app"` passed. The embedded profile covered this phone and matched the prior app identifier and signing team. It expires December 28, 2026 at 03:04:11 Tbilisi time. The bundle contained all 444 character names and the latest roster hint. `node scripts/import-character-rosters.mjs --check`, `node scripts/index-card-photos.mjs --check` and `node .work/media21/qaAcc.mjs ios` passed with all 1,536 expected offline images and no extra catalog images.
- `caffeinate -i xcrun devicectl device install app --device "$IPHONE_UDID" "$app" --timeout 480` updated the app over the local network without uninstalling. `xcrun devicectl device info apps --device "$IPHONE_UDID" --bundle-id com.paddle.pitch --timeout 40` reported the new installation URL matching the receipt. `xcrun devicectl device process launch --device "$IPHONE_UDID" --timeout 25 com.paddle.pitch` succeeded. After five seconds, `xcrun devicectl device info processes --device "$IPHONE_UDID" --search Auction.app/Auction --timeout 25` confirmed one running process. No gameplay or inspection of personal saved data on this phone.

## 2026-12-22 · Shared character cards

The new casts now use the original Characters card and side filter. Claude Code implemented the change and a separate read-only session reviewed it, both with `--model claude-opus-5-6 --effort max`. The review found two wording issues. The team shape hint promised specialists on DC Villains, and most accessibility labels omitted the visible rating basis. The follow-up changed the hint and added the basis once per character card.

- `node scripts/import-character-rosters.mjs --check` matched the reviewed data. `bash .work/character-review/recheck-lineups.sh` checked all 71 player limits and 520 balanced drafts across nine formations. Every seat had the five required roles. The Marvel vs DC roster still matched the union of both casts.
- With `run=.work/character-review/pack-cards-19MFm77P`, `shasum -a 256 -c "$run/original-checksums"` matched all 213 baseline files in the engine, data, game and storage directories. The private harness `bash "$run/check-navigation.sh"` compared the topic lists and 12 original cast and filter combinations with captured pre-change outputs. React state, navigation and native services were simulated. The actual chooser code produced nine, eight and eight cards, reached all 71 selections across 177 setup transitions, and retained the original setup destinations, About text and player limits. It also checked the two Attack on Titan scoring groups, all 13 new About variants, the pinned sides, an explicit Any five reset and the reduced DC Villains table size.
- `CI=1 EXPO_NO_TELEMETRY=1 ./node_modules/.bin/expo install --check` flagged the same six version differences recorded above. Dependencies remained unchanged.

### iPhone SE, third generation

- `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$SIM" -derivedDataPath .work/media21/build -jobs 3 CODE_SIGNING_ALLOWED=NO build` succeeded on the dedicated test device. `xcrun simctl install "$SIM" .work/media21/build/Build/Products/Release-iphonesimulator/Auction.app` and `xcrun simctl launch "$SIM" com.paddle.pitch` kept the pending Marvel vs DC Heroes verdict visible on Home.
- Used `idb ui describe-all --json --udid "$SIM"`, taps, swipes and `xcrun simctl io "$SIM" screenshot` at default text size. Compared the original Dragon Ball and Naruto cards with the updated Marvel, DC, Attack on Titan and Mortal Kombat cards. Checked Marvel's About sheet and the shared filter. Villains opened DC Villains with that side fixed. The first automated tap near the sheet header missed Balanced team and left Any five selected, so setup still offered four players. With the choice fully visible, Balanced team was selected and both the summary and setup allowed only two or three. Under All, Attack on Titan showed the factions and the separate 30-character squad, which opened the matching setup screen.
- This simulator pass preceded the two wording fixes. Accessibility inspection covered labels only. No VoiceOver, TalkBack or large-text pass. Stopped only the test simulator with `xcrun simctl shutdown "$SIM"`.

### Final checks after review

- `node --import tsx --test --test-concurrency=2 --test-reporter=spec "src/**/__tests__/*.test.ts"` passed all 426 tests across 101 suites, including 35 chooser tests. No failures, skips or cancellations. The initial run before the new spoken-label test passed 425. ESLint caught two unused test bindings during development. After correction, `npm run typecheck`, `npm run lint`, `./node_modules/.bin/prettier --check src/screens/topic src/i18n README.md`, `npm run check:neutral` and `git diff --check` passed. Reran the navigation harness and all 213 checksums successfully.
- An independent Opus 5.6 Max review of the final wording and label excerpts confirmed both fixes. All 42 DC villains have an individual specialty grade. The absence of a specialist-only draft for this side reflects the number of eligible picks per role.

### Android and paired iPhone after review

- `cd android && JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/jbr-21.0.7/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" EXPO_NO_TELEMETRY=1 NODE_ENV=production ./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a` succeeded both before and after the wording changes. Checked the APK bundle for the new hint, card actions and removal of the separate roster panel.
- `emulator -avd Galaxy_S23_360dp -port 5586 -read-only -no-snapshot -no-audio -no-window -no-boot-anim` booted Android 16 at 1080 × 2340 and 480 dpi. `adb -s emulator-5586 install -r android/app/build/outputs/apk/release/app-release.apk` succeeded. Launched with `adb -s emulator-5586 shell am start -n com.paddle.pitch/.MainActivity`. The launcher, System UI and system process raised several unresponsive-process dialogs, and the first UI dump failed during startup. Waited for the app to regain focus between steps. This run provides no reliable timing data.
- Checked All, Heroes, Marvel Heroes (113), the fixed side, revised team shape hint, Any five and the matching two-to-four-player setup with taps, swipes and `adb -s emulator-5586 exec-out screencap -p`. After returning, `adb -s emulator-5586 shell uiautomator dump --compressed /sdcard/character-final.xml` showed both Marvel Heroes and DC Heroes (77) with the new rating basis exactly once. No screen reader was running. `adb -s emulator-5586 emu kill` stopped the disposable emulator.
- Repeated the [physical iPhone update](#2026-12-22--physical-iphone-update) commands above with the same team and development profile. Verified the Release bundle included the reviewed wording, all 444 names and no separate roster panel. `node .work/media21/qaAcc.mjs ios` matched all 1,536 approved offline images with no extras. The paired iPhone 13 Pro Max received the update in place. The device query matched the new installation receipt, and one Auction process was running five seconds after launch. The profile expires December 28, 2026. Gameplay and personal saved data on the physical phone were not inspected.

## 2026-12-22 — Roster portrait screening and offline builds

### Review inputs

- The supplied character tables matched on all shared fields. The 444 image links produced 444 distinct, decodable originals (320 JPEG, 79 WebP, 45 PNG). Thumbnail review found 348 without an obvious conflict, 95 for a closer check and one mismatched identity. The 12 candidates span the four series. All remain pending for game use, including the shortlist. Developer redistribution was not approved. The originals, evidence and offline review gallery stay in the ignored workspace.
- For these checks, `WORK` was `.work/roster-portraits/review-X6OtUojx`. Scripts inside it are private QA utilities. `bash "$WORK/cross-check.sh"`, `python3 "$WORK/ledger.py"` and `python3 "$WORK/verify.py"` confirmed 444 exact card IDs, names, series and editions across 3,565 appearances in 71 drafts. No card had an image URL or a visible new portrait. `bash "$WORK/check-gallery.sh"` decoded every original offline in an isolated Chrome profile. It checked search by alias, series and provider filters, the shortlist, modal navigation, pages and widths of 360, 390 and 1,180 pixels.
- `node --import tsx scripts/index-roster-portraits.ts --review "$WORK/review.json"` enabled zero. Repeated with `--check` for both `review.json` and `first-batch.json`. `node --import tsx scripts/index-roster-portraits.ts --no-media --check` passed. `node scripts/import-character-rosters.mjs --check` matched the reviewed data. `node scripts/index-card-photos.mjs --check` verified the existing 3,114 objects and 1,536 bundled photos.
- `.work/match21/venv/bin/python3 "$WORK/qa-neutral.py"` exercised the generator on a temporary checkout with neutral JPEG, PNG and WebP files. Verified single-card inclusion, local loading, no private evidence, no network fallback, incorrect or stale identity, mismatched bytes, missing fields, holds, removal and read-only checks. The harness selected the generated module directly. No real character portrait was approved for these tests.

### Native verification

- `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$SIM" -derivedDataPath .work/media21/build -jobs 3 CODE_SIGNING_ALLOWED=NO build` succeeded. On the dedicated iPhone SE simulator, used `xcrun simctl boot "$SIM"`, `xcrun simctl install "$SIM" .work/media21/build/Build/Products/Release-iphonesimulator/Auction.app` and `xcrun simctl launch "$SIM" com.paddle.pitch`. The preliminary stop command stalled and was ended before installation continued. The saved Marvel vs DC Heroes verdict survived. Checked the DC artwork notice and Shadowcat's 73-point rating, edition and specialty via `idb ui describe-all --json --udid "$SIM"`, taps, swipes and `xcrun simctl io "$SIM" screenshot`. Shut down the dedicated simulator.
- The preceding Android APK contained 189 additional original-catalog photos from earlier builds. Preserved the generated resources with `mv android/app/build/generated/res/react/release "$WORK/previous-generated-res"` before running `cd android && JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/jbr-21.0.7/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" EXPO_NO_TELEMETRY=1 NODE_ENV=production ./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a`. The fresh APK built successfully. `.work/match21/venv/bin/python3 "$WORK/check-bundles.py" ios android` found all 1,536 expected local catalog images on each platform, zero extra catalog matches, no pending images and no supplied image URLs or review digests in either JS bundle. The scan included decoded pixel comparisons for re-encoded Android PNGs. Use fresh generated resources when changing image sets.
- `emulator -avd Galaxy_S23_360dp -port 5586 -read-only -no-snapshot -no-audio -no-window -no-boot-anim`, `adb -s emulator-5586 install -r android/app/build/outputs/apk/release/app-release.apk` and `adb -s emulator-5586 shell am start -n com.paddle.pitch/.MainActivity` succeeded on Android 16, 360 dp wide. Used ADB taps, swipes and `adb -s emulator-5586 exec-out screencap -p` to check Marvel's artwork notice and start a two-player draft. After `adb -s emulator-5586 shell am force-stop com.paddle.pitch`, relaunched and resumed Crystal at card 1 of 15 with the same edition, initials, budget and hidden rating. Shut down with `adb -s emulator-5586 emu kill`.
- This device pass covers the zero-approval build. No real new portrait was shown on a device. No new physical-phone install, personal-save test, VoiceOver, TalkBack or large-text pass. `CI=1 EXPO_NO_TELEMETRY=1 ./node_modules/.bin/expo install --check` still reported six recommendations for Expo, expo-image, expo-splash-screen, expo-status-bar, React Native and react-native-screens. No dependency changes.

### Final checks after review

- Claude Code used `--model claude-opus-5-6 --effort max` for implementation, independent review and the corrections. The importer now refuses repeated JSON fields, negative approval text, addresses in display fields and credit terms that require unsupported links. `npm run check` includes the read-only roster check for a public build. Local approval records still require a human decision and fresh build output.
- `.work/match21/venv/bin/python3 "$WORK/review-regressions.py"` reproduced eight unexpected acceptances on an isolated test roster before the fixes. All eight were refused afterward. Initials and quoted text in valid notes still worked. Repeated the neutral JPEG, PNG and WebP checks, both real reviews and the original catalog checks. All passed. No native portrait list exists in the workspace.
- `node --import tsx --test --test-concurrency=1 --test-reporter=spec "src/**/__tests__/*.test.ts"` passed 450 tests in 105 suites, zero failures, skips or cancellations. The earlier pass before the importer corrections had 447. `npm run typecheck`, `npm run lint`, `npm run check:neutral` and `git diff --check` passed. `npm run format:check` flagged only the pre-existing local `.mcp.json`. `./node_modules/.bin/prettier --check package.json tsconfig.test.json eslint.config.js scripts/index-roster-portraits.ts $(find src -type f -newer "$WORK/initial-status" | sort)` passed.
- Repeated both native builds and the package inventory after the last runtime guard change for missing identities. Both builds passed with the same image counts and exclusions. Device interaction above was on the preceding zero-portrait builds. Subsequent review changes were confined to the importer, tests, package check and documentation.
- A further Opus 5.6 Max review found three wording cases. Before the correction, `.work/match21/venv/bin/python3 "$WORK/extended-review.py"` accepted a commercial prohibition, a pending confirmation and a spaced license abbreviation. After the correction, it refused all 11 negative fixtures. Repeated both real checks and all 450 tests, TypeScript, lint, scoped formatting, catalog verification and neutrality successfully. This text screening cannot verify permission by itself.

## 2026-12-22 — User-supplied portraits, personal device only

The user supplied a ZIP containing 444 images and a five-column file index. This private build uses those exact files. The user chose initials for Mortal Kombat's Scorpion because the supplied picture shows a different character behind the title. Marvel's Mac Gargan retains his own picture. No game-use approval for shared builds or redistribution was inferred. The shared roster, ratings, identity keys, save data and public photo decisions were left alone.

### Matching and validation

- With `WORK` set to the ignored local review directory, `.work/match21/venv/bin/python3 "$WORK/intake.py"` and `python3 "$WORK/selection.py" skip` matched 444 unique index rows to 444 current series/name pairs, original filenames and links. Decoded all 320 JPEG and 124 PNG files, including 365 byte matches and 79 pixel matches to previous WebP references. Created renamed copies, correcting 17 file extensions. Original ZIP unchanged.
- Claude Code `--model claude-opus-5-6 --effort max` wrote the private staging helper. A separate read-only review with the same settings found no blocking issue on this input. `node --import tsx "$WORK/stage.cjs"` temporarily populated the ignored native list with 443 local images. Repeated with `--check` before each build. `node --import tsx "$WORK/qa.cjs"` resolved the selected native module and matched each loaded asset's bytes to the intended card. Checked all 3,565 appearances across 71 options. The only two appearances without images were the Scorpion card in Mortal Kombat and Mortal Kombat Neutrals. All 1,693 Marvel vs DC appearances resolved. No original links or private review decisions were emitted into the list.
- `node --import tsx scripts/index-roster-portraits.ts --no-media --check` passed before staging and correctly refused the staged private build. `node scripts/import-character-rosters.mjs --check`, `node scripts/index-card-photos.mjs --check`, `npm run typecheck`, `npm run check:neutral` and `git diff --check` passed. The unchanged shared app passed 450 tests in 105 suites with `node --import tsx --test --test-concurrency=1 --test-reporter=spec "src/**/__tests__/*.test.ts"`. `CI=1 EXPO_NO_TELEMETRY=1 ./node_modules/.bin/expo install --check` reported the same six recommendations as above. No packages changed.

### iOS

- Preserved the previous products separately. With the photo origin unset, ran `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$SIM" -derivedDataPath .work/media21/build -jobs 3 CODE_SIGNING_ALLOWED=NO build` and `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination 'generic/platform=iOS' -derivedDataPath .work/ios-dd27 -jobs 3 DEVELOPMENT_TEAM="$team_id" CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" build`. Both builds passed. Used `.work/match21/venv/bin/python3 "$WORK/check-build.py" ios phone` for the two inventories. Both contained 443 private portraits, the original 1,536 local images, zero extra catalog images and no excluded portrait or supplied image URLs.
- Verified the signed phone app with `codesign --verify --deep --strict "$app"`. Used `security cms -D -i "$app/embedded.mobileprovision"` to check the development profile against the paired device, app and team. It expires on December 28, 2026 at 03:04:11 in Tbilisi. Packaged locally with `ditto "$app" "$WORK/signed/Payload/Auction.app"` and `(cd "$WORK/signed" && /usr/bin/zip -qyr ../Auction-Personal.ipa Payload)`. Compared all 2,155 archive members to the signed app. A sandboxed signature check reported a trust error. The original app and packaged copy both passed using the Mac's local signing services.
- `xcrun simctl boot "$SIM"`, `xcrun simctl install "$SIM" "$WORK/ios-private/Auction.app"` and `xcrun simctl launch "$SIM" com.paddle.pitch` succeeded on the dedicated iPhone SE simulator. Reopened the existing Marvel vs DC Heroes verdict, inspected Shadowcat, Catwoman and Multiple Man in the rated lineup and opened Catwoman's detail sheet with its full portrait and unchanged 65 points. Used `idb ui describe-all --json --udid "$SIM"`, taps, swipes and `xcrun simctl io "$SIM" screenshot`. Shut down the test simulator with `xcrun simctl shutdown "$SIM"`.

### Android and cleanup

- `cd android && JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/jbr-21.0.7/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" EXPO_NO_TELEMETRY=1 NODE_ENV=production ./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a` passed. `.work/match21/venv/bin/python3 "$WORK/check-build.py" android` matched 370 of the 443 portrait hashes or full RGBA arrays. The other 73 were PNGs re-encoded by the Android build. `.work/match21/venv/bin/python3 "$WORK/check-visible.py" android` matched all 443 with identical alpha masks and exact RGBA wherever alpha was nonzero. It found the original 1,536 local images, no excluded portrait, no supplied links and no extras from the catalog.
- `emulator -avd Galaxy_S23_360dp -port 5586 -read-only -no-snapshot -no-audio -no-window -no-boot-anim`, `adb -s emulator-5586 install -r "$WORK/android-private/build/outputs/apk/release/app-release.apk"` and `adb -s emulator-5586 shell am start -n com.paddle.pitch/.MainActivity` succeeded on Android 16 at 360 dp. Used ADB taps, swipes and `adb -s emulator-5586 exec-out screencap -p` to check the Mortal Kombat About sheet (76 of 77), a two-player auction with D'Vorah, the enlarged portrait and the personal-use note. `adb -s emulator-5586 shell am force-stop com.paddle.pitch`, relaunch and Resume returned to the same portrait, edition, turn and budget with the rating still hidden. `adb -s emulator-5586 emu kill` closed the disposable emulator.
- `python3 "$WORK/outputs.py" reserve "$platform"` and `python3 "$WORK/outputs.py" archive "$platform"` kept the phone, simulator and Android outputs separate from the earlier artifacts. After the private builds, moved the native override back to the ignored directory and reran the public `--no-media --check`, previous review check, card lookup and inventory checks. Both original test builds still contained zero new roster portraits and all 1,536 original offline photos. `npm run lint`, `npm run check:neutral` and `git diff --check` passed. No publication or external sharing.
- `xcrun devicectl list devices --timeout 20`, `xcrun devicectl device info apps --device "$target" --bundle-id com.paddle.pitch --timeout 18` and `xcrun xcdevice list --timeout 8` found the existing iPhone 13 Pro Max pairing unavailable. The signed package is local. No installation, personal save inspection or gameplay on the physical phone. No screen-reader or large-text pass.

## 2026-12-22 — Party packs

### Catalog and game checks

- All four new topics are quick play only. `node --import tsx "$WORK/simulation.cjs"` compared all 57 regular pack IDs, versions, fresh versions and sizes and each Daily candidate list to a baseline captured before editing. They matched. The listed catalog now covers 12 topics, 71 packs and 3,939 card appearances. There are 420 new choices across 14 packs. Smoky Barbecue Sauce appears in two different meals with separate IDs and grading criteria.
- The same local check ran 100 seeds per table size (two, three and four) in each pack, alternating human-only tables with bot opponents. All 4,200 drafts finished. Every pick appeared and sold across the runs, each roster filled exactly five distinct roles, and the engine totals equaled the sum of the individual scores. The 420 profiles passed validation. `node --import tsx "$WORK/labels.cjs"` checked all 14 chooser and detail descriptions against each other and distinct short labels inside each lineup. `WORK` is the ignored directory for this run.
- `npm run check` passed `npm run typecheck` and `npm run lint`, then stopped because `npm run format:check` flagged the pre-existing, untracked local `.mcp.json` only. Left local tooling configuration unchanged. `xargs ./node_modules/.bin/prettier --check < "$WORK/changes.txt"` passed for all 39 changed files under src. `npm run check:neutral`, `node --import tsx scripts/index-roster-portraits.ts --no-media --check`, `git diff --check` and `npm test` passed. 475 tests in 111 suites, no skips. The tsx runner needed access to its local pipe outside the sandbox.
- `EXPO_NO_TELEMETRY=1 CI=1 ./node_modules/.bin/expo install --check` used the cached map in the sandbox. The online check returned the same six version recommendations as before, for expo, expo-image, expo-splash-screen, expo-status-bar, react-native and react-native-screens. Dependencies unchanged.

### Private packages

- Claude Code used `--model claude-opus-5-6 --effort max` for implementation. To keep the previous portraits, `node --import tsx "$PORTRAITS/stage.cjs"`, `node --import tsx "$PORTRAITS/stage.cjs" --check` and `cmp src/data/rosterPortraits.native.ts "$PORTRAITS/rosterPortraits.native.ts"` reproduced the exact ignored override from the preceding check. `PORTRAITS` is the private December 22 intake folder. For each platform, `python3 "$WORK/outputs.py" reserve "$platform"` and `python3 "$WORK/outputs.py" archive "$platform"` protected the existing products. The photo origin was unset.
- iOS simulator and device release builds passed. Ran `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination "platform=iOS Simulator,id=$SIM" -derivedDataPath .work/media21/build -jobs 3 CODE_SIGNING_ALLOWED=NO build` and `NODE_ENV=production EXPO_NO_TELEMETRY=1 xcodebuild -workspace ios/Auction.xcworkspace -scheme Auction -configuration Release -destination 'generic/platform=iOS' -derivedDataPath .work/ios-dd27 -jobs 3 DEVELOPMENT_TEAM="$team_id" CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" build`.
- Android arm64 release passed with `cd android && JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/jbr-21.0.7/Contents/Home" ANDROID_HOME="$HOME/Library/Android/sdk" EXPO_NO_TELEMETRY=1 NODE_ENV=production ./gradlew :app:assembleRelease --offline --no-configure-on-demand --max-workers=2 -PreactNativeArchitectures=arm64-v8a`.
- `.work/match21/venv/bin/python3 "$WORK/check-build.py" ios`, the same command with `phone`, and `.work/match21/venv/bin/python3 "$WORK/check-visible.py" android` found all 443 intended portraits, 1,536 earlier offline images and no withheld portrait. Read each packaged JS bundle and matched the 14 titles and all 420 pick names. Archived the ignored override again and passed `node --import tsx scripts/index-roster-portraits.ts --no-media --check` and `node scripts/index-card-photos.mjs --check` in the normal checkout.
- `codesign --verify --deep --strict "$app"` and `security cms -D -i "$app/embedded.mobileprovision"` confirmed the previous team, application identifier and phone. The profile expires December 28, 2026 at 03:04 Tbilisi time. `ditto "$app" "$WORK/signed/Payload/Auction.app"`, signature verification of the copy and `(cd "$WORK/signed" && /usr/bin/zip -qyr ../Auction-Personal.ipa Payload)` produced the private archive. Verified all 2,155 files against the signed app before naming the package Auction-Party.ipa. `xcrun devicectl list devices --timeout 20` and `xcrun devicectl device info apps --device "$target" --bundle-id com.paddle.pitch --timeout 18` found the paired iPhone unavailable on both checks. No physical installation or publication.

### Native checks

- On the dedicated iPhone SE simulator, `xcrun simctl boot "$SIM"`, `xcrun simctl bootstatus "$SIM"`, `xcrun simctl install "$SIM" "$WORK/ios-private/Auction.app"` and `xcrun simctl launch "$SIM" com.paddle.pitch` succeeded. Used `idb ui describe-all --json --udid "$SIM"`, idb taps and swipes and `xcrun simctl io "$SIM" screenshot`. Opened Food & Drink. Played Pizza Lineup to the result with The Shark winning 445–386. The first UI driver missed the transient reveal button and timed out after the result was already visible. Opened Straight Ketchup manually, verified the $1 purchase and 46.50 rounded to 47. A second run with a longer pause between taps covered Street Food / Late-Night Snacks. Captured the hidden pre-verdict roster, tapped Reveal and saw the 402–364 result. Closed with `xcrun simctl shutdown "$SIM"`.
- Android 16 at 360 dp used `emulator -avd Galaxy_S23_360dp -port 5586 -read-only -no-snapshot -no-audio -no-window -no-boot-anim`, `adb -s emulator-5586 install -r "$WORK/android-private/build/outputs/apk/release/app-release.apk"` and `adb -s emulator-5586 shell am start -n com.paddle.pitch/.MainActivity`. Used ADB taps, swipes, `adb -s emulator-5586 shell uiautomator dump /sdcard/party-qa.xml` and `adb -s emulator-5586 exec-out screencap -p`. Opened all three other Party topics and the original Food menu. Checked the Dream House Upgrades About sheet and started a four-seat Heist Crew game. After `adb -s emulator-5586 shell am force-stop com.paddle.pitch`, relaunch and Resume restored Birthday Party Magician, The Gambler's $1 bid, the same turn, $30 budget and hidden rating. The flavor line scrolls on short screens. Closed with `adb -s emulator-5586 emu kill`. Only these sample games were exercised on devices. No screen reader or enlarged-text pass.

### Final review

- The first combined review reached Claude's response limit. Three narrower read-only reviews with `claude -p --model claude-opus-5-6 --effort max --strict-mcp-config --no-session-persistence --permission-mode dontAsk --tools "" --verbose --output-format stream-json` and `CLAUDE_CODE_MAX_OUTPUT_TOKENS=64000` covered the implementation, UI, tests and all 420 rows in two batches of 210. No blockers reported. The reviewers did not run tests.
- With the shared checkout restored, `npm run typecheck && npm run lint && ./node_modules/.bin/prettier --check . '!.mcp.json' && npm run check:neutral && node --import tsx scripts/index-roster-portraits.ts --no-media --check && git diff --check && npm test` passed, including 475 tests. Only the existing local tool configuration was excluded from the format step.

### December 22 public checkout

Tested a separate copy without private media, the original source snapshot or local tool settings. It reused the installed dependencies.

- `node scripts/index-card-photos.mjs --no-media --check` confirmed zero bundled card photos. `node --import tsx scripts/index-roster-portraits.ts --no-media --check` confirmed an empty portrait list.
- `npm run typecheck && npm run lint && npm run format:check && npm run check:neutral` passed.
- `node --import tsx --test --test-reporter=spec "src/**/__tests__/*.test.ts"` passed 473 tests. Two comparisons require the private source snapshot and skipped in this copy.
- `npm --prefix backend run typecheck` passed. The sandbox blocked localhost sockets on the first run. With loopback access, `npm --prefix backend test` passed all 191 tests and `node --test backend/rights/*.test.mjs backend/photo-preview/serve.test.mjs` passed all 61.
- With the photo review environment active, `python -B -m unittest discover -s backend/rights -p 'test_*.py'` passed all 56 offline tests.

These checks cover the public source. The device runs above used the private builds.
