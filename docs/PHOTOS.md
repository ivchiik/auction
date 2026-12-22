# Photos in Auction

## Which pictures appear in a game

Use [Photo accuracy](http://127.0.0.1:4325/accuracy) to compare each card with the picture assigned to it. [Photo rights](http://127.0.0.1:4325/) controls the separate developer download preview. A visual match never grants permission to distribute a file. Both desks are private and run on this Mac.

The phone reads a snapshot of eligible card IDs and picture versions. When a picture is hidden, the card keeps its name, description and initials. The player can still bid, open the roster and finish the draft. A replacement requires a new snapshot and mobile build. A decision in Studio never changes a score or rewrites a saved draft.

Tap a picture in the draft room to see it at its original proportions. The expanded view shows the subject, credit, source and license information. Closing the picture returns to the same lot. The photo sheet pauses the turn clock and computer moves while open. It does not reveal a rating.

The roster uses small thumbnails for direct matches. Open a pick after the reveal or in Collection to see the full picture and the rating explanation. Older games use the same photo lookup and keep their original scores.

In Catalog Studio, open [the library](http://127.0.0.1:4317/library) or [football](http://127.0.0.1:4317/). Select a row to see the larger picture and credits. Changing the rating leaves the image unchanged. Choose [Photo rights](http://127.0.0.1:4325/) to check a source, compare possible replacements, copy a permission request or record a decision. Follow the [review guide](PHOTO-RIGHTS.md) before approving an image.

## Find the right URL

| Use | Local address | Access |
| --- | --- | --- |
| Find and compare replacement candidates | [Photo finder](http://127.0.0.1:4326/) | [Private matching workspace](PHOTO-FINDER.md) |
| Compare pictures and decide what the game can show | [Photo accuracy](http://127.0.0.1:4325/accuracy) | Private editor on this Mac |
| Inspect every file in the portable snapshot | [Photo library](http://127.0.0.1:4323/) | Private, read only, includes unreviewed images |
| Check the current evidence and history | [Photo rights](http://127.0.0.1:4325/) | Private editor on this Mac |
| Read a picture in the simulator | [Example from the private store](http://127.0.0.1:4325/photos/p98ee27bffc4dc20cb7) | Private, includes unreviewed images |
| Check developer downloads | [Approved photos](http://127.0.0.1:4325/api/v1/photos) | Local preview of approved versions only |
| Get a record and its photo ID | [Open Data](http://127.0.0.1:4320/api/v1/records?category=food) | Local, metadata only |

Keep the private URLs, source files, evidence, spreadsheets and backups off public servers. The developer feed provides an individual download URL and attribution for each eligible photo. Match its `id` to the record's `photo.id`. If no entry matches, use a placeholder. All these URLs point back to the device that opens them.

## Private photo review on December 21, 2026

The review snapshot is in `artifacts/builds/Auction-Photos/` on the review machine. Git ignores this folder and the ZIP. This separate, portable archive includes a copy of each remote image so you can inspect it offline. It records the import date's data. Later decisions live in Photo rights.

With the private snapshot present, run `node backend/photo-preview/serve.mjs` from the repository root. Alternatively, extract the private ZIP and run `node serve.mjs` inside its folder. Use Node.js 22.14 or newer. Only one instance needs to run. Open the [photo library](http://127.0.0.1:4323/).

The preview listens only on this computer. The [photo API](http://127.0.0.1:4323/api/v1/photos) supports read-only local requests. Each `imageUrl` returns the checked file, `detailUrl` returns the record, and `originalUrl` is the upstream image address when available. Use the exact [card ID](http://127.0.0.1:4323/api/v1/photos?card=food--pkhali) or join [Open Data](../backend/OPEN-DATA.md) records by `photo.id`. The Open Data service on port 4320 still returns photo metadata only. Leave the preview private.

| File | Use |
| --- | --- |
| `images/` | 3,114 separate, byte-distinct files named by photo ID and format. |
| `photo-urls.csv` | One row per photo with the local URL, original image URL where available, credit, license, dimensions, SHA-256 digest and review flags. |
| `card-urls.csv` | Exact lookup for 10,531 card and pack IDs. This includes aliases. Several IDs can refer to the same photo. |
| `coverage.csv` | Per-category totals for photos, appearances, Open Data records and review flags. |
| `catalog.json` | Portable file paths and the full set of card associations. |
| `photo-urls.json` | A saved copy of the JSON response using port 4323. |
| `rights-review.csv` | Per-file review worksheet. See [how to check licenses and request permission](PHOTO-RIGHTS.md). |

All 3,066 external image addresses returned HTTP 200 during this check. Each of the 1,677 bundled files with an upstream URL matched its original byte for byte. The other 48 bundled images are original food illustrations. An external URL can change after this check.

### Review priorities

1. Check the [274 related pictures](http://127.0.0.1:4323/#flag=related) covering 312 appearances. The `check-subject` flag highlights three pictures that each show two characters.
2. Check expanded views for the 56 raster images whose shorter side is below 180 pixels. This is a review threshold. Wide vehicle photos account for 32 of them. The 118 images shared across multiple appearances include legitimate repeats such as two songs by the same artist.
3. Check the credits before sharing. For 1,296 photos the source field points directly to the image. Another flag covers 61 unknown or generic credits or license labels. All photos still have `redistribution` set to `unreviewed`. See the [Commons reuse guide](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) for files from Commons.

## Source inventory on December 21, 2026

The following counts include hidden images. The private catalog retains the files for comparison, credit history and correction. For the gameplay totals, see [the accuracy audit](PHOTO-ACCURACY.md).

| Group | Entries | Subject or supplied artwork | Related image | Bundled entries |
| --- | ---: | ---: | ---: | ---: |
| Food | 207 | 207 | 0 | 207 |
| UFC | 147 | 147 | 0 | 134 |
| Actors | 122 | 122 | 0 | 120 |
| Animals | 142 | 142 | 0 | 142 |
| Characters | 138 | 86 | 52 | 52 |
| Cars | 177 | 154 | 23 | 177 |
| Songs | 181 | 0 | 181 | 180 |
| Movies | 195 | 150 | 45 | 45 |
| NBA | 422 | 422 | 0 | 55 |
| NFL | 387 | 387 | 0 | 56 |
| Formula 1 | 80 | 69 | 11 | 56 |
| Soccer | 1,057 | 1,057 | 0 | 551 |
| **Total** | **3,255** | **2,943** | **312** | **1,775** |

These counts cover 2,198 library cards, 971 soccer records and 86 additional appearances in the original soccer packs. An entry can reuse a photo. All 3,114 distinct pictures are stored privately on the review Mac. The original catalog designates 1,725 pictures for offline use and 1,389 for loading on demand. The game filters these assignments before display. A failed request leaves the fallback visible so bidding can continue.

### What the captions mean

- Food includes 48 original AI-generated illustrations credited to Auction and OpenAI ImageGen. Other food pictures carry individual credits. The pictures illustrate the dish and serving suggestions.
- Songs can show the credited performer. Formula 1 teams can show their own car. The game labels both uses. A related place, object, vehicle family or different team is hidden. Films need matching artwork and characters need a clear picture of the subject.
- The December 21 update retired the football card with the stadium and the film card with the sailboat. Neither photo is part of the current review.

## Maintaining the library

The app and Studio read [the same catalog](../assets/card-photos/catalog.json). `byCard` maps an exact card or player ID to an entry in `photos`. Each entry records the display label, fit, subject or related status, credit, source and available license details. A file name selects a bundled picture. A network picture needs an HTTPS address. Only an original with a bundled file may have an empty address.

The [manifest](../assets/card-photos/objects.json) maps each photo ID to the expected SHA-256, format and byte count. The [database](../backend/OPEN-DATA.md#where-the-pictures-live) indexes the same files. The original bytes live in the Git-ignored folder `.work/open-media/objects/` under their digest and extension. The build reads the offline subset directly from this folder. Keep the private store backed up and outside source control. Losing the only copy of `.work/` would also lose the evidence and review history.

### Import or refresh

Keep the private snapshot's `catalog.json` and `images/` together under `artifacts/builds/Auction-Photos/`. For an existing installation with the evidence cache, run the following from the project root.

```sh
node backend/rights/sync.mjs
npm --prefix backend run rights
```

The first command works offline. It compares the catalog, snapshot and manifest, checks the files, imports missing objects from the snapshot and compiles the review set. It refuses to overwrite a damaged object. Keep the reported file for investigation and restore a verified copy from the private archive. The second command starts the local editor. If the editor is already running, reload the page after syncing.

For the first import without cached evidence, or when checking for source changes, run `node backend/rights/sync.mjs --refresh`. It submits public file and article titles to Wikimedia for metadata. No review notes go with the requests. It checks Commons credits and licenses and looks for possible replacements for real athletes, actors and artists. A proposed replacement is a link for review. The command does not download it, change a card, send an email or approve redistribution.

The evidence cache in `.work/open-media/evidence/` holds the responses, searches and check date. The initial snapshot uses December 21 in Tbilisi. New refresh dates and expiry checks use UTC. Unchanged source evidence can retain its earlier proof date. Keep the whole `.work/open-media/` folder private, including accuracy evidence and both decision histories. Refreshing this local collection never updates an installed mobile bundle. Rebuild to ship a changed manifest.

### Build with or without the private store

The public checkout includes an empty offline picture index. Run `node scripts/index-card-photos.mjs --no-media --check` to verify it. All catalog data and credits remain available.

On a computer with the private store, `node scripts/index-card-photos.mjs` generates the full index for local builds. Keep that version of `src/components/CardArt/photoAssets.ts` out of commits. To restore the public index, run `node scripts/index-card-photos.mjs --no-media`. This leaves the private files in place.

### Test the iOS simulator

Start the private desk with `npm --prefix backend run rights`. In another terminal, run these commands from the project root.

```sh
node scripts/index-card-photos.mjs
node scripts/index-card-photos.mjs --check
EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN=http://127.0.0.1:4325 npm run ios
```

The origin is fixed when the JavaScript bundle is built. Use the simulator on the same Mac. A physical phone's loopback address points to that phone. Keep the editor on loopback. A future device service needs a separate authorized HTTPS host with a read-only image route.

For an embedded image, the local file wins. With the simulator origin set, other pictures use `/photos/<photoId>` and an image cache key based on the expected file digest. If the service is down, an already cached file may remain available until the OS evicts it. Missing pictures do not block play. An invalid origin turns off network photos. A build without the setting keeps the previous upstream URL behavior.

### Update an entry

Use the exact player and era for soccer pools. The five older striker pools have explicit aliases because those IDs omit the era. Avoid matching by name alone. A player's photo does not establish their club, playing year or eligibility.

1. Review the actual picture at thumbnail size and in the expanded viewer. Record who or what is visible, including differences in car variants and group pictures.
2. Preserve the original credit, source page and license link. Use `contain` for complete artwork, vehicles and cutouts or `cover` for photographs that tolerate a square crop. Use `related` for an association and describe it in the label.
3. Keep the snapshot, catalog and manifest in sync. Follow [the accuracy workflow](PHOTO-ACCURACY.md) to refresh the display list. Run `node scripts/index-card-photos.mjs` to regenerate the static mobile file list, then run `node scripts/index-card-photos.mjs --check`. The index checks the catalog and the objects' headers, sizes and hashes without making network requests.
4. If remote hosts change, keep the two Studio pages' image policies aligned with the validated server list. Run `npm test` and `npm --prefix backend test`, then check the images on a device and in both Studio views. Rebuild the native release to include asset changes.

Individual credits and source links are available in the viewer and catalog, including Wikimedia Commons file pages, original supplied credits and official sports profiles. A working link or an attribution does not establish permission to redistribute a third-party image. Review rights and continued availability before any public release. This pass is for local testing.
