# Auction Open Data

Use [the explorer](http://127.0.0.1:4320/) to search 12 categories on your computer. This is a local, read-only preview. If the links do not open yet, [start the service](#start-the-local-service).

**Which Georgian desserts are in the collection, and how do their editorial scores compare?**

1. [Open Georgian desserts in the explorer](http://127.0.0.1:4320/#category=food&country=Georgia&type=dessert&record=food--churchkhela) or [see the JSON](http://127.0.0.1:4320/api/v1/food?country=Georgia&type=dessert). The December 20 snapshot includes seven results.
2. Find `food--churchkhela`. Look at its `facts` and compare the three scores under `rating`.
3. Change `type=dessert` to `type=starter`. The country filter stays in place.
4. [Download the desserts as CSV](http://127.0.0.1:4320/api/v1/food?country=Georgia&type=dessert&format=csv) for a spreadsheet or [as JSON](http://127.0.0.1:4320/api/v1/food?country=Georgia&type=dessert&format=json) for an application. Downloads include every match across pages.

The browser address remembers the filters and selected record. Bookmark it to reopen that view on the same computer. The explorer's **Copy URL** button gives you the corresponding API request. Use **Open record JSON** to see just the selected item.

## Start the local service

Use the same Node setup as [Catalog Studio](README.md). From the repository root, run these commands once to install the locked dependencies.

```sh
npm ci
npm --prefix backend ci
```

For the persistent catalog, prepare the [private pictures](../docs/PHOTOS.md#maintaining-the-library) first. You can also use the temporary command below to explore the metadata without any image files.

```sh
npm --prefix backend run open-data
```

Open the [explorer](http://127.0.0.1:4320/), the [category directory](http://127.0.0.1:4320/api/v1/categories) or the [OpenAPI description](http://127.0.0.1:4320/openapi.yaml). Use **Control+C** in the server terminal to stop it. The service only listens on the local computer. You don't need an account, a cloud database or an API key.

For a fresh, temporary catalog alongside the regular service, use a separate port.

```sh
AUCTION_PORT=4321 AUCTION_DB=:memory: npm --prefix backend run open-data
```

| Service         | Default port | Data                                                                   |
| --------------- | -----------: | ---------------------------------------------------------------------- |
| Catalog Studio  |         4317 | Editable saved ratings and history                                     |
| Practice Studio |         4318 | Edits for one practice session when launched with the practice command |
| Open Data       |         4320 | Read-only snapshot from its own database under `.work/open-data`       |

The API builds its snapshot when it starts. An existing Studio edit stays in its own database. There is no automatic connection to the running editor or game. The [snapshot lab](SNAPSHOT-LAB.md) shows how to open the same disposable database first in Studio and then in Open Data. If you need a snapshot of a different local catalog, use the `AUCTION_DB` option with an offline copy inside `.work`. Never copy a database folder while its owner is writing to it. The launcher acquires an exclusive lock.

### Where the pictures live

The on-disk database indexes all 3,114 private objects. Their files use about **335.4 MiB** in total, plus filesystem overhead. The mobile build includes 1,725 of these for offline play. The other 1,389 also have verified private copies. The service makes no requests to their hosts. The in-memory command skips this storage step.

| Location                               | Purpose                                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `open_photos` and `open_photo_aliases` | Connect each credit and description to exact IDs in the catalog.                                            |
| `open_media`                           | Store each active photo's key, byte size, content type, original source, upstream address and display fit.  |
| `.work/open-media/objects/`            | Store the actual files, named from their content. Identical files with the same extension share one object. |
| `open_photo_reviews`                   | Preserve the existing Open Data review state for a specific version. New versions start as `unreviewed`.    |
| `.work/open-media/rights/`             | Store the separate decision history that controls the approved photo feed.                                  |

At startup the importer checks the objects against [the manifest](../assets/card-photos/objects.json). An unexpected change or missing object stops the import. Keep the private image archive for recovery. The two JSON files in `assets/card-photos/` contain the catalog and the expected size, format and digest of each picture.

Port 4320 still provides descriptive metadata only. On the review Mac, join `photo.id` to `id` from the separate [approved photo feed](http://127.0.0.1:4325/api/v1/photos) and use that entry's `imageUrl` and credit. If the ID is absent, show a placeholder. An empty list is correct when no files have been approved. This feed checks the [Photo rights history](../docs/PHOTO-RIGHTS.md) independently of the Open Data review field. Neither service is a public host.

For a local copy with separate files and developer URLs, see the [private photo review](../docs/PHOTOS.md). Its read-only preview uses port 4323. You can join an Open Data record's `photo.id` to the preview's `id`. The private image snapshot is excluded from Git and from the developer kit.

## Make a request

```sh
curl -fsS 'http://127.0.0.1:4320/api/v1/food?country=Georgia&type=dessert'
curl -fsS 'http://127.0.0.1:4320/api/v1/records/food--pkhali'
curl -fsS 'http://127.0.0.1:4320/api/v1/football/players?club=Barcelona&era=current'
```

Run this example in the browser console on the explorer page, or in Node. A page on another port cannot read the API directly from a browser. The preview keeps browser access on the same origin.

```js
const url = "http://127.0.0.1:4320/api/v1/food?country=Georgia&type=dessert";
const response = await fetch(url);
if (!response.ok) throw new Error((await response.json()).error);
const result = await response.json();
console.table(
  result.items.map(({ name, rating }) => ({
    name,
    imported: rating.original,
    studio: rating.studio,
    editorial: rating.editorial,
  }))
);
```

Keep the `id` from the response for later lookups. Football uses one record per player **per era**. Two players can share a name, and a player can appear in both eras. Names are for searching.

### Use the JavaScript client

Save [client.mjs](http://127.0.0.1:4320/client.mjs) and [client.d.mts](http://127.0.0.1:4320/client.d.mts) in one directory. The second file provides TypeScript declarations. The client uses the built-in `fetch` and has no package dependencies. It works with the running local service. The files alone contain no records.

Open a terminal in that directory, run `node` and paste the following lines. The first request gives you all seven desserts. The second uses the exact ID of the first result to fetch the details for Churchkhela.

```js
const { createClient } = await import("./client.mjs");
const api = createClient();
const filters = { category: "food", country: "Georgia", type: "dessert" };
const page = await api.list(filters);
console.table(page.items.map(({ name, rating }) => ({ name, score: rating.editorial })));
const { item } = await api.get(page.items[0].id);
console.table(item.facts);
console.log(api.exportUrl(filters, "csv"));
```

Use `await api.categories()` to discover the available groups and pack IDs. Use `api.listUrl(filters)` to inspect the URL without making a request. The export URL keeps the filters and drops pagination. If you started the service on another port, pass its full base address to `createClient`, including `/api/v1`.

### Choose a route

| Request under `/api/v1`                                                      | What it returns                                          |
| ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| [`/categories`](http://127.0.0.1:4320/api/v1/categories)                     | The category directory, membership IDs and counts        |
| [`/records`](http://127.0.0.1:4320/api/v1/records)                           | A page across all categories                             |
| [`/records/food--pkhali`](http://127.0.0.1:4320/api/v1/records/food--pkhali) | One item with an exact ID                                |
| [`/food`](http://127.0.0.1:4320/api/v1/food)                                 | One category. You can also use `/records?category=food`. |
| [`/food/food--pkhali`](http://127.0.0.1:4320/api/v1/food/food--pkhali)       | Exact ID restricted to one category                      |
| [`/records?format=json`](http://127.0.0.1:4320/api/v1/records?format=json)   | Complete local JSON download                             |
| [`/records?format=csv`](http://127.0.0.1:4320/api/v1/records?format=csv)     | Complete local CSV download                              |

All lists accept `q` for a name or subtitle, `membership` for a pack or pool ID, and `position` for a role code. Filters apply together. A dish that belongs to five packs is one item. Membership totals overlap. Search ignores case and accents. For example, [odegaard](http://127.0.0.1:4320/api/v1/football/players?q=odegaard) finds both eras. Use at most 80 characters for a search, supply each filter once and omit empty filters.

Pages start at `page=1&pageSize=20`. The largest page number is 10,000 and the maximum page size is 100. The `total` field counts all matches. To download them together, omit both pagination fields and use `format=json` or `format=csv`. Prefer JSON for an exact nested copy. The CSV includes the snapshot ID, review status and four JSON columns for `memberships`, `facts`, `rating` and `photo`. The server prefixes potential spreadsheet formulas with an apostrophe.

### Try each category

| Category   | Records | Example                                                                           |
| ---------- | ------: | --------------------------------------------------------------------------------- |
| Football   |     971 | [Barcelona players](http://127.0.0.1:4320/api/v1/football/players?club=Barcelona) |
| Food       |     207 | [Georgian table](http://127.0.0.1:4320/api/v1/food?country=Georgia)               |
| UFC        |     147 | [Featherweight](http://127.0.0.1:4320/api/v1/ufc/fighters?division=Featherweight) |
| Actors     |     122 | [Search by name](http://127.0.0.1:4320/api/v1/actors?q=Keanu)                     |
| Animals    |     142 | [Ocean](http://127.0.0.1:4320/api/v1/animals?habitat=ocean)                       |
| Characters |     138 | [Heroes](http://127.0.0.1:4320/api/v1/characters?position=hero)                   |
| Cars       |     177 | [Ferrari](http://127.0.0.1:4320/api/v1/cars?brand=Ferrari)                        |
| Songs      |     181 | [Artist search](http://127.0.0.1:4320/api/v1/songs?q=Michael%20Jackson)           |
| Movies     |     195 | [Horror](http://127.0.0.1:4320/api/v1/movies?genre=horror)                        |
| NBA        |     422 | [Point guards](http://127.0.0.1:4320/api/v1/nba?position=pg)                      |
| NFL        |     387 | [Quarterbacks](http://127.0.0.1:4320/api/v1/nfl?position=qb)                      |
| Formula 1  |      80 | [Drivers](http://127.0.0.1:4320/api/v1/f1?position=driver)                        |

The current snapshot covers the **3,169 editable Studio records**. The 86 additional soccer appearances in the [photo inventory](../docs/PHOTOS.md) are references from older game packs. They do not become separate editable players. A shared photo can describe more than one entry.

Use `/football/players` and `/ufc/fighters` as short descriptions of what the two categories contain. These paths support the same filters and individual record lookups as `/football` and `/ufc`. Try [Pedri](http://127.0.0.1:4320/api/v1/football/players/current--pedri) or [Ilia Topuria](http://127.0.0.1:4320/api/v1/ufc/fighters/ufc--ilia-topuria).

- Football takes `era=current` or `era=alltime` and a full club name in `club`. A result means the club appears on the stored card. It does not establish today's roster.
- Food takes a menu position in `type` and whole words from the origin description in `country`. Georgia also includes the Georgian table pool.
- UFC accepts an exact division, and Cars takes the brand in the subtitle. Case and accents do not matter for either.
- Animals accepts `habitat=land`, `sky`, `sea` or `ocean`. Movies accepts `genre=horror`, `action`, `scifi` or `comedy` based on the original packs.

### Read a result

| Field              | Meaning                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `version`          | The API contract, currently `v1`                                                                                      |
| `snapshot`         | Fingerprint of the loaded records. If it changes between pages, restart that download.                                |
| `sourceDate`       | Date on the source record. Sports data describes that snapshot.                                                       |
| `facts`            | Catalog descriptions, measurements and editorial observations. Keep the original labels and units.                    |
| `rating.original`  | Imported score, retained for comparison                                                                               |
| `rating.studio`    | Score saved in the database used at startup                                                                           |
| `rating.editorial` | Weighted Auction score when a model exists. A missing model is represented by `null`.                                 |
| `rating.metrics`   | Component grades, weights out of 100 and the reasons behind them                                                      |
| `photo`            | Credit, source, subject or related label, license description and review state. The API does not deliver image files. |

Try [Pkhali](http://127.0.0.1:4320/api/v1/food/food--pkhali). Its original score is 88. A fresh database starts with the same Studio score. The editorial score is 90. Multiply each of the six values by its percentage weight, add them together, divide by 100 and round once.

```text
(91 × 25 + 82 × 15 + 90 × 10 + 92 × 20 + 88 × 15 + 94 × 15) ÷ 100 = 89.75
```

These are game judgments. Use `facts` without the `rating` object if you only want the recorded descriptions. Football's separate role experiment remains in the Studio review page, so this API returns `null` for football's editorial score.

### Understand a failed request

- A valid search with no matches returns HTTP 200 and an empty `items` array.
- HTTP 400 means the query needs fixing. For example, the player records lack a reliable nationality field, so asking for `nationality` produces an error. Use `club` for club membership.
- HTTP 404 means the route or exact ID could not be found. Use the category directory and check the ID, including any era prefix.
- HTTP 405 means the request used an unsupported method. Open Data accepts GET and HEAD. Studio handles edits separately.

## Reuse and release

See the [photo rights guide](../docs/PHOTO-RIGHTS.md) for the difference between app display and developer reuse, two source examples and a permission request template.

This local preview has no public host. Code, datasets and individual images need separate release decisions. A catalog credit or a successful download does not grant permission to redistribute the underlying work. Treat the database, JSON and CSV files as local review material until their sources have been checked.

The API omits internal rating history, edit reasons, private storage keys, image delivery fields and Studio's write actions. Credits are preserved verbatim and may contain attribution links or file names. Check `photo.kind` to distinguish related pictures from subject pictures. Keep the attribution with each record. A later release can include only cleared data and approved media.

Before making a public release, decide on a code license and the terms for the accepted data, review each included source, document corrections and serve an approved snapshot separately from the editor. The mobile game still uses its bundled catalog and offline saves.
