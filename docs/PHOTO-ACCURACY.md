# Reviewing pictures in Auction

Start the private editor from the project root with `npm --prefix backend run rights`. On the review Mac, open [Photo accuracy](http://127.0.0.1:4325/accuracy). The editor uses the same private files as [Photo rights](PHOTO-RIGHTS.md). Verification here answers whether the card shows the right subject. It cannot grant a license.

## December 21, 2026 screening

The audit covered 3,255 assignments to 3,114 different files. Each row represents a card, even when several cards share a picture. Pack aliases are counted with their card. The table records the screening snapshot before any decisions made in the editor.

| Category | Direct image | Labeled context | Initials | Of those with initials, needs review |
| --- | ---: | ---: | ---: | ---: |
| Actors | 122 | 0 | 0 | 0 |
| Animals | 142 | 0 | 0 | 0 |
| Cars | 93 | 0 | 84 | 17 |
| Characters | 69 | 0 | 69 | 17 |
| Food | 203 | 0 | 4 | 4 |
| Formula 1 | 69 | 10 | 1 | 0 |
| Movies | 150 | 0 | 45 | 0 |
| NBA | 422 | 0 | 0 | 0 |
| NFL | 387 | 0 | 0 | 0 |
| Soccer | 1,055 | 0 | 2 | 2 |
| Songs | 0 | 179 | 2 | 1 |
| UFC | 147 | 0 | 0 | 0 |
| **Total** | **2,859** | **189** | **207** | **41** |

Start with the 41 uncertain cases. The other 166 hidden assignments are marked incorrect for their cards. These include 69 pictures that only illustrate a related topic, such as a film location or a different version of a car. These need a suitable replacement before they can represent the card. The private archive retains the original file and credit.

The review compared thumbnails, card names and descriptions, original assignments, photo captions, stored source records where available, and shared images. Checks included the exact file digest and 10,531 card and pack identifiers. The first pass distinguishes screened images from explicit reviewer verification. A portrait can look plausible and still be the wrong person. An image URL can change after the stored copy was checked.

The private audit exports are `artifacts/builds/Auction-photo-accuracy.csv` and `artifacts/builds/Auction-needs-review.csv`. The links open records on the review Mac. The files describe the initial pass. Use the editor for later changes.

## Review a card

If the picture shows the wrong subject, keep it hidden and use [Photo finder](PHOTO-FINDER.md) to look for a replacement. A proposed replacement has its own review record. The active photo retains its existing decision.

1. Open a card and compare its expected subject and subtitle with the picture, caption, source and reasons. Look at other cards using the image. A decision applies to one card and its pack IDs. Two cards sharing one photo can have different outcomes.
2. Leave uncertain cards in review. Mark an exact subject verified only after checking the actual picture. An incorrect or missing picture stays hidden. Only a matching artist or team car qualifies for related display.
3. Add a specific reason when the built-in reason needs more detail. To undo a decision, return the card to automatic screening. History keeps the earlier decision. A changed assignment or a damaged history can send a card back to review.
4. Use a game hold to stop display independently of the match. Releasing a hold leaves the accuracy check in place. Use [Photo rights](PHOTO-RIGHTS.md) separately for developer downloads.

For quick review, press **J** or **K** to navigate and **/** to search. Check the name in the detail panel before deciding. **V** verifies, **X** marks incorrect and **R** returns a picture to review. Each decision saves immediately. The next card opens automatically unless you clear the checkbox. After a search or filter change, select the result you want to review.

### What runs automatically

Every screening record identifies the card, category, name, subtitle, exact photo ID, source, address, label, kind, file hash and the pack IDs it covers. The editor checks those fields against the latest private review set and flags missing files, shared artwork, conflicting subjects, differences in captions, small files and possible cropping. A caption alone cannot verify a person. A credited artist can repeat across songs. Different versions of a car, movie or character may need different pictures.

If a new image has no matching screening evidence, it stays hidden until checked. A changed file or identity invalidates the previous match. The initial visual screen was a separate review of local thumbnails. The server does not send the archive to an image recognition service. The workflow retains unaffected decisions across exports.

For soccer, the game derives most pool IDs from the exact era and player slug. For example, a hold on a current player must also hide the picture in that player's current league pools. An all-time record may share the photo and still have its own decision. A conflicting explicit mapping blocks export.

### What to look for

- **Characters and movies.** Require a recognizable subject in the intended form, or artwork for that particular film. A forest, prop, location or animal used as a theme stays hidden. When the same artwork serves two characters, inspect each separately.
- **Sports and actors.** Compare the original record, exact name, role and context. Check aliases against the right player and era. A photo taken in another uniform does not establish a transfer or current club. A group shot can obscure the person even if the caption names them.
- **Songs and Formula 1.** A performer must match the credited artist. A team car must belong to the named constructor. Keep the descriptive caption. A hometown, predecessor team or unrelated performance fails the check.
- **Cars.** Compare the make, model, trim, generation and supporting year evidence. A date taken at an exhibition may say nothing about the car's year. Check for a model year in the original description before treating a date in the filename as a contradiction.
- **Food and animals.** Compare the visible dish or drink, or the species and its common or scientific name, with the source description. An ingredient, server or preparation scene may be too indirect. Illustrations retain their own credits.

## Preparing a mobile snapshot

After reviewing changes, run these commands from the project root on the Mac with the private collection.

```sh
node backend/rights/export-accuracy.mjs
node backend/rights/export-accuracy.mjs --check
node scripts/index-card-photos.mjs
node scripts/index-card-photos.mjs --check
```

The mobile snapshot in `assets/card-photos/accuracy.json` lists displayable assignments and the image versions they refer to. The generated offline index selects files to embed. Build and test the app after exporting. An existing installation keeps its bundled snapshot. The [photo guide](PHOTOS.md) explains how to run the iOS simulator or work without the private files.

Keep the entire `.work/open-media/` folder backed up privately. It contains the files, the review set, `accuracy-evidence.json`, and local history. Never include private reviewer notes in the game or the developer feed.
