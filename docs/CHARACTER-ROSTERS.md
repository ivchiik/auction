# Character rosters

Open **Play → Characters** to see the nine cast cards together. Heroes and Villains each show eight casts. Attack on Titan appears under All because it groups people by faction. Each card shows how many players can draft, how many characters are available and how they are rated.

Marvel Comics, DC Comics, Marvel vs DC, Attack on Titan and Mortal Kombat offer 71 ways to play, including specialist drafts and nine balanced teams. Tap the card to choose options or tap **About this pack** for details. Each person has $20 to fill five spots. The table size depends on the number of eligible picks for each position. Looney Tunes, Dragon Ball, Naruto and Nintendo still go straight to setup and keep their original Daily rotation.

Try **Marvel vs DC → Heroes → Balanced team**. Everyone bids from the same mixed pool. Each team needs a defender, a powerhouse, an attacker, a strategist and an all-rounder. After the reveal, open a pick for the role, the two skills behind the specialty and the points each part contributed.

## Data and portraits

The supplied December 22 files contain the same 444 entries in the same order. One includes an extra image column. Keep the originals and all image links private. Each portrait needs an identity check, an edition check and a separate decision about its use.

The mobile app uses bundled records and offline card art. Run `node scripts/import-character-rosters.mjs --check` with the private review files to compare the bundled data. A public checkout can run the game and its tests without those files. These rosters are separate from the Studio editor.

### Portrait review on December 22

All 444 supplied files opened. Thumbnail screening found 348 without an obvious issue, 95 needing a closer look and one conflicting identity. The Scorpion card names Hanzo Hasashi and the supplied render shows a different person using that name. A character's first appearance alone does not date the artwork. Twelve candidates, three per series, are ready for a closer review. None has documented permission for game use. All five casts still use drawn cards.

### Using approved portraits in a local build

This importer supports plain-text attribution. Its text checks conservatively flag Creative Commons terms, including CC0, and some other public licenses for separate review. This is a limitation of this importer. A reviewer still has to read the actual permission and verify its scope. Each field must occur once. Negative wording can also flag valid records, so preserve the original evidence and investigate flagged records before use.

1. Keep the source, original bytes, attribution and review evidence private. Store each image in `.work/roster-portraits/objects/<sha256>.<format>` using `jpg`, `png` or `webp`. Check the exact person and edition against the actual image. Decide game use separately from any permission to redistribute the files.
2. Keep a private version 1 JSON review with one entry per card in `records`. The fields are listed in `scripts/index-roster-portraits.ts`. Only set `match` to `verified` and `gameUse` to `approved` after both checks. In `evidence`, record who confirmed each decision, when and where to find it. The app can show `credit`, `source` and `license` before the reveal. Use plain attribution without links, paths or scores.
3. Set `REVIEW` to the private JSON path. Run `node --import tsx scripts/index-roster-portraits.ts --review "$REVIEW"` and repeat with `--check` immediately before building. Recheck after changing a card, a file or a decision. A failed check leaves the current files alone. Stop the build and regenerate them. The generated `src/data/rosterPortraits.native.ts` stays local. Restart Metro after changing the list. The same card ID carries the photo across filters, team shapes and Marvel vs DC.
4. To return to the public default, run `node --import tsx scripts/index-roster-portraits.ts --no-media`, then repeat with `--check`. This affects only these new roster portraits. Rebuild the app to apply any change. Use fresh native build output whenever the set of images changes. Android can retain old files in `android/app/build/generated/res/react/release`. Check the packaged files as well as the visible cards before sharing a build.

## Which scores belong together

| Selection | Characters | Evidence |
| --- | ---: | --- |
| Marvel Comics | 166 | Intelligence, strength, speed, durability, power and combat |
| DC Comics | 129 | The same six attributes, so Marvel and DC can share one 295-card draft |
| Attack on Titan | 72 | Fan favourites for the full cast |
| Attack on Titan squad | 30 | Combat, initiative, wits and teamwork for a subset of the same 72 people |
| Mortal Kombat | 77 | The supplied critic ranking, which reflects one writer's preferences |

Four more Attack on Titan entries have different guidebook headings. Another 38 have no guidebook grades. A missing skill carries no penalty. Keep those 42 in the fan selection until comparable evidence exists. Factions and hero or villain tags describe different things.

The role weights and special attributes are Auction's editorial choices. Use the lower grade of the two skills that a specialty needs. This rewards someone who excels at both. A role accounts for 80% of the total and the specialty for 20%. Round once after combining the two contributions.

For example, Bruce Wayne's tactical ability depends on intelligence and combat. Both grades are 99. His role contributes 84.05 × 0.80 and his specialty contributes 99 × 0.20. The result is 87.04, which rounds to **87**. Terry McGinnis has his own profile. A filter never changes either character's score.

## Edition references

The following links identify editions for review. The supplied files determine roster membership.

| Request | Reference | Scope to check |
| --- | --- | --- |
| Attack on Titan | [TV anime cast](https://shingeki.tv/final/character/) | Use the anime. Keep season-specific forms and spoilers clear. |
| Marvel Comics | [Marvel Encyclopedia from DK](https://dk.com/en-us/products/9781465478900-marvel-encyclopedia) | Use comics continuity. Record the identity behind a shared alias. |
| DC Comics | [DC character directory](https://www.dc.com/characters) | Use comics continuity. Keep distinct people who use the same title separate. |
| Mortal Kombat | [Mortal Kombat 1 game roster](https://www.mortalkombat.com/en-us/roster) | Identify the game edition and separate playable fighters from assists. |

## Future submissions

Paste the series name and a list of the characters you want, or attach a spreadsheet. The [blank roster](character-roster.csv) has space for optional notes. A title and names are enough for an initial review. Keep any existing ratings, source notes and image credits with the original file.

## How to review a roster

1. Match people by identity and edition. Keep alternate spellings and aliases with the same entry when they describe the same person. Record a different version only if the material distinguishes it.
2. Keep a record of the source, edition, date and reason for each rating. Distinguish measured values from editorial judgments. A popularity score and a strength score answer different questions.
3. Check the side in the chosen edition. Leave ambiguous cases out of side-specific pools until reviewed. Preserve the original cast.
4. Count distinct eligible cards before offering a table. Five picks each require at least 10 cards for two players, 15 for three or 20 for four. Check the engine's deck rules as well.
5. Confirm a single Studio edit follows the same card into each eligible pool. Test saves, reveal privacy, credits and the offline fallback on iOS before shipping a new snapshot.
