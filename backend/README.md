# Learn backend development with Auction

**How can Pkhali score 88, 89 and 90 at the same time?** In Auction, each number answers a different question. This guide follows a real card from the browser through Node.js to PostgreSQL, then shows exactly what another developer can read.

| Start here                             | What you will do                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [First request](#start-the-servers)    | Start one practice server. Read a football card and find its ID.                                                                    |
| [Lessons 1–4](#1-read-a-card)          | Search, save and undo a rating. Follow the request into the database.                                                               |
| [Lessons 5–6](#5-compare-three-scores) | Calculate a dish's game score, then compare Studio's JSON with the developer API.                                                   |
| [Snapshot lab](SNAPSHOT-LAB.md)        | Make an isolated edit, reopen the same database in read-only mode and verify the exported result. Includes screenshots and answers. |
| [Developer reference](OPEN-DATA.md)    | Use the client, filters, downloads and OpenAPI description in your own project.                                                     |

Open this file in VS Code and press **Command+Shift+V** to preview the links. Run terminal commands from the Auction folder containing `src` and `backend`. You can complete the first three lessons in a browser without writing code.

[Read](#1-read-a-card) · [Filter](#2-filter-and-page) · [Save](#3-save-and-undo) · [Trace](#4-trace-the-code) · [Compare](#5-compare-three-scores) · [Query](#6-read-a-developer-snapshot) · [Errors](#learn-from-an-error) · [Football formulas](#try-a-rating-without-saving-anything) · [Tables](#where-the-data-comes-from) · [Quiz](#check-your-work)

## Start the servers

For replacement pictures, see the separate [Photo finder setup](../docs/PHOTO-FINDER.md). The rating lessons work without it.

**Start with Practice Studio.** Open [the practice library](http://127.0.0.1:4318/library). If it says **Practice database**, you can go straight to [Lesson 1](#1-read-a-card). If it says **Local database**, leave it alone. A port number only tells you where a server answers. The database setting determines which edits survive.

For a new checkout, install the locked dependencies once. These lessons were checked with Node.js 22.14.0 and npm. The backend uses the parent project's TypeScript tools and fonts. You can leave the mobile app closed.

```sh
npm ci
npm --prefix backend ci
```

If Practice Studio is offline, start it in one terminal and leave that terminal open.

```sh
AUCTION_PORT=4318 AUCTION_DB=:memory: npm --prefix backend start
```

Look for `Database: in memory` in Terminal. Then open [the practice catalog response](http://127.0.0.1:4318/api/library) and search for `"practice":true`. [Health](http://127.0.0.1:4318/api/health) tells you the service is reachable. Only the library response tells you whether Studio is temporary.

**Use the verified practice database for all saves in this README.** The separate snapshot lab creates its own folder for a restart exercise.

| Service on this Mac                              | What you can do                                                                                                          | Where changes go                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [Practice Studio · 4318](http://127.0.0.1:4318/) | Edit football and [library](http://127.0.0.1:4318/library) cards. Try the [rating review](http://127.0.0.1:4318/review). | Memory. A refresh keeps edits. Stopping this server loses them.         |
| [Saved Studio · 4317](http://127.0.0.1:4317/)    | Maintain the saved catalog.                                                                                              | `.work/auction-catalog` by default. Edits survive a restart.            |
| [Open Data · 4320](http://127.0.0.1:4320/)       | Search and download one read-only snapshot.                                                                              | `.work/open-data` by default. It does not follow either running editor. |

For Lesson 6, open a second terminal and start Open Data if [its category directory](http://127.0.0.1:4320/api/v1/categories) is unavailable.

```sh
npm --prefix backend run open-data
```

An on-disk Open Data launch [checks the private picture files](OPEN-DATA.md#where-the-pictures-live). Use the in-memory preview if you have only the source checkout. No account or cloud service is required.

Use [Photo accuracy](http://127.0.0.1:4325/accuracy) to check whether a picture shows the right subject and [Photo rights](http://127.0.0.1:4325/) for redistribution decisions. Start both from the project root with `node backend/rights/server.mjs`. The [accuracy guide](../docs/PHOTO-ACCURACY.md) explains how the game picks pictures. The [rights guide](../docs/PHOTO-RIGHTS.md) covers evidence and replacement suggestions.

<details>
<summary>When do I start the saved editor?</summary>

Only when you want to keep edits. Check [saved Studio health](http://127.0.0.1:4317/api/health) first. If it is offline, start it in another terminal.

```sh
npm --prefix backend start
```

The [saved library](http://127.0.0.1:4317/library) says **Local database**. Stopping a server with **Control+C** in its own terminal gives it time to close the database.

</details>

## 1. Read a card

An **API** is the set of requests the server understands. **GET** asks for data. **JSON** is the text format the server uses to send the answer. Try these requests by opening the links.

1. [Search for current Haaland](http://127.0.0.1:4318/api/players?era=current&q=Haaland). Find `players`, the list between square brackets. There is one match. Even a single search result comes back in a list.
2. [Open his current card](http://127.0.0.1:4318/api/players/current--erling-haaland). The server returns one object with extra fields such as `pools` and `history`. Write down the starting score and revision.
3. [Open his all-time card](http://127.0.0.1:4318/api/players/alltime--erling-haaland). Compare the two IDs. Why would saving a rating by name alone be risky?

| Field            | Current Haaland on a fresh copy | What it tells you                                    |
| ---------------- | ------------------------------- | ---------------------------------------------------- |
| `id`             | `current--erling-haaland`       | Which specific card the server should read or change |
| `originalRating` | 99                              | The imported score that the editor preserves         |
| `rating`         | 99                              | The editable score you see in Studio                 |
| `revision`       | 0                               | How many edits have been saved for this card         |
| `history`        | `[]`                            | No saved changes yet                                 |

Haaland's all-time ID is `alltime--erling-haaland` and his original all-time score is **93**. The name alone matches both cards.

**Try it from Terminal.** This is the same GET request as step 2. You can use it to check what the backend returns independently of what the page displays.

```sh
curl 'http://127.0.0.1:4318/api/players/current--erling-haaland'
```

## 2. Filter and page

[Open two current El Clásico wingers](http://127.0.0.1:4318/api/players?era=current&pool=clasico&position=w&pageSize=2). The path `/api/players` asks for a list. Everything after `?` describes the list you want. The `&` separates choices.

| Part           | Meaning                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------- |
| `era=current`  | Use current players. The other choice is `alltime`.                                       |
| `pool=clasico` | Keep one category. Look up more IDs in [the pools list](http://127.0.0.1:4318/api/pools). |
| `position=w`   | Keep wingers. Other choices are `gk`, `cb`, `fb`, `mid` and `st`.                         |
| `pageSize=2`   | Return up to two rows per page. The default is 8 and the maximum is 100.                  |
| `page=2`       | Ask for the next two rows. The first page is 1.                                           |

**Predict the result.** What should change when you open [page 2](http://127.0.0.1:4318/api/players?era=current&pool=clasico&position=w&pageSize=2&page=2)? What if you [remove the position filter](http://127.0.0.1:4318/api/players?era=current&pool=clasico&pageSize=2)?

<details>
<summary>Check the numbers</summary>

In this catalog, the first two pages show different names and the same `total` of **10**. That means five pages of two wingers. Removing the position filter gives **53** matching players, still with only two on the first page. This is called **pagination**.

</details>

**Your turn.** Starting from the first link, find Busquets among all-time El Clásico midfielders. Change the era, change the position, then add `&q=Busquets`. Compare your result with [the working query](http://127.0.0.1:4318/api/players?era=alltime&pool=clasico&position=mid&q=Busquets). The catalog uses `mid` for midfielders. The rating review distinguishes more specific roles such as `CDM`.

## 3. Save and undo

![How a score travels from the browser through Node.js to PostgreSQL and updates two categories](../design/exports/backend-lesson.png)

A **PATCH** asks the server to change part of a record. Try one save, then prove which records changed.

1. Confirm [the library](http://127.0.0.1:4318/library) says **Practice database**. Open [Practice Studio](http://127.0.0.1:4318/), choose **Current players**, search for **Haaland** and select him. Keep [the current card JSON](http://127.0.0.1:4318/api/players/current--erling-haaland) in a second tab.
2. In **New rating**, enter **98**. Type **Practising my first rating update** in **Reason for change**. Press **Save rating**. If you already changed this card, use a different valid score and remember where you started.
3. Refresh the JSON tab. Check `rating`, `originalRating`, `revision` and the newest item at the start of `history`. Your reason should be there.
4. Check [Manchester derby](http://127.0.0.1:4318/api/players?era=current&pool=manchester&q=Haaland) and [Premier League](http://127.0.0.1:4318/api/players?era=current&pool=premier-league&q=Haaland). Both show the same ID and new rating. [All-time Haaland](http://127.0.0.1:4318/api/players/alltime--erling-haaland) still has his own score.
5. Restore the starting score in Practice Studio with the reason **Restoring the starting score**. Refresh the JSON tab again. The score is back and the history records both saves.

| On a fresh practice copy | Editable rating | Original rating | Revision | History entries |
| ------------------------ | --------------: | --------------: | -------: | --------------: |
| Before                   |              99 |              99 |        0 |               0 |
| After saving 98          |              98 |              99 |        1 |               1 |
| After restoring 99       |              99 |              99 |        2 |               2 |

### Watch the request

If you want to see what the browser actually sent, open its developer tools and select **Network** before the first save. Select the request ending in `/rating`. In the request details, look for **PATCH** and the data sent to the server, often called the **payload**.

For the first change above, the address is `/api/players/current--erling-haaland/rating` and the JSON body looks like this.

```json
{ "rating": 98, "reason": "Practising my first rating update", "revision": 0 }
```

The ID in the path tells the server **which card**. The body gives the **new score**, **reason** and **version you saw**. The server expects a whole number from 40 to 99 and a single-line reason of 1 to 240 characters after trimming. A successful save returns the updated card with status **200**.

### Try a conflict

Open [Practice Studio](http://127.0.0.1:4318/) in two tabs. Load the same current card in both before saving anything. In tab A save a different score. Without refreshing tab B, try saving another score with a reason.

Tab B sends an old revision. The server returns **409** and leaves tab A’s edit in place. Studio reloads the latest card and keeps your draft for comparison. Read the latest rating before deciding whether to save again. You can refresh tab B to discard the draft and restore the starting score with a new save in tab A.

## 4. Trace the code

Open the linked files in order. Search for the function name in each file. Follow just one read and one write on your first pass.

| Step     | Where to look                                                | What to find                                                                                                             |
| -------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Start    | [server.ts](server.ts) → [db.ts](db.ts) → [seed.ts](seed.ts) | `start` opens a database. `openCatalog` calls `seedCatalog` to import the football data when the players table is empty. |
| Search   | [public/app.js](public/app.js)                               | `listUrl` builds the address from your filters. `loadList` asks for that page.                                           |
| Route    | [http.ts](http.ts)                                           | `handleRequest` matches the method and path. `readPlayerFilters` checks the filters before passing them along.           |
| Read     | [catalog.ts](catalog.ts)                                     | `listPlayers` counts all matches and fetches one page. `readDetail` fetches one card, its categories and its history.    |
| Submit   | [public/app.js](public/app.js)                               | The browser’s `saveRating` sends the PATCH with the revision currently on screen.                                        |
| Validate | [http.ts](http.ts)                                           | `readRatingChange` checks the score, reason and revision.                                                                |
| Write    | [catalog.ts](catalog.ts)                                     | The server’s `saveRating` compares revisions, updates the player and adds a history entry.                               |
| Display  | [public/app.js](public/app.js)                               | `showDetail` and `renderHistory` display the returned card.                                                              |

**SQL** is the language the backend uses to ask PostgreSQL for data. In `listPlayers`, find `WHERE p.era = $1`. The first value in `params` is `filters.era`. The database receives the query and its values separately. Find `ORDER BY`, `LIMIT` and `OFFSET`. With two players per page, page 2 skips two matching rows and takes the next two.

**A transaction** groups changes so they succeed or fail together. In the server’s `saveRating`, find `FOR UPDATE`, `UPDATE players` and `INSERT INTO rating_history`. The server locks this player while it checks the revision. If writing history fails, the rating change is rolled back too.

**Read a test as an example.** In [http.test.ts](http.test.ts), find `saves the rating, moves the revision on and records the history`. Look for the starting card, the request and the checks on the response. Then find `when two saves race` in [catalog.test.ts](catalog.test.ts) to see how the backend protects one card from conflicting changes.

## 5. Compare three scores

Open [Pkhali in the practice library](http://127.0.0.1:4318/library?group=food&q=pkhali&card=food--pkhali) and its [Studio record](http://127.0.0.1:4318/api/cards/food--pkhali). A fresh copy starts with two 88s. Only one is editable.

| On screen | Field in Studio JSON | Starting value | Meaning                                                                      |
| --------- | -------------------- | -------------: | ---------------------------------------------------------------------------- |
| Imported  | `originalRating`     |             88 | The score the card started with. Newer cards can label this **First score**. |
| New games | `profile.rating`     |             90 | The result of weighting the six grades. Fresh games use the bundled profile. |
| Studio    | `rating`             |             88 | The score saved in this editor's database.                                   |

**Try a calculation without saving.** Under **New games**, find **Flavor**. Change its grade from 91 to 95. Flavor counts for 25%, so the extra four points add one point to the total. The preview moves from 89.75 to 90.75 and rounds to 91. Refresh the JSON. The saved score and revision stayed the same. Press **Reset grades**.

**Now make a real save in practice.** Check for **Practice database**. Set **New rating** to 89, enter a reason and press **Save rating**. Refresh the Studio record. The three values are now 88, 90 and 89. In the [Full Course list](http://127.0.0.1:4318/api/cards?group=food&pack=food-full-course&q=pkhali) and the [Georgian Table list](http://127.0.0.1:4318/api/cards?group=food&pack=food-georgian-table&q=pkhali), find the same `food--pkhali` ID. Restore the starting Studio score with a second reason. On a fresh copy the revision is now 2.

### Try the Card library

The [library directory](http://127.0.0.1:4318/api/library) lists 2,198 cards in 11 groups. Football's 971 records have their own Studio routes. Open Data brings them together as 3,169 records across 12 categories.

- **Food and UFC.** Compare Tiramisu in [Desserts](http://127.0.0.1:4318/api/cards?group=food&pack=food-desserts&q=tiramisu) and [Full Course](http://127.0.0.1:4318/api/cards?group=food&pack=food-full-course&q=tiramisu). Open [Tiramisu's detail](http://127.0.0.1:4318/api/cards/food--tiramisu) and count its `profile.metrics`. Repeat with [Ilia Topuria](http://127.0.0.1:4318/api/cards/ufc--ilia-topuria). The profiles use five and six grades respectively.
- **Actors and Songs.** Find Jackie Chan's ID in [Action Stars](http://127.0.0.1:4318/api/cards?group=actors&pack=actors-action-stars&q=Jackie) and [Ensemble Cast](http://127.0.0.1:4318/api/cards?group=actors&pack=actors-ensemble-cast&q=Jackie). In [Songs](http://127.0.0.1:4318/library?group=songs) pick a track and inspect all its pack and pool links.
- **Characters.** Compare the [original cast](http://127.0.0.1:4318/api/cards?group=characters&pack=characters-naruto&pageSize=100), [Heroes](http://127.0.0.1:4318/api/cards?group=characters&pack=characters-naruto-heroes&pageSize=100) and [Villains](http://127.0.0.1:4318/api/cards?group=characters&pack=characters-naruto-villains&pageSize=100). The [pool builder](../src/data/characterPools/index.ts) splits 33 cards into 19 and 14. An ID appears in the full cast and one of these two sides. The same card can also belong to other discovery pools.
- **Animals, Cars, Movies, NBA, NFL and Formula 1.** Pick a group in the directory. Substitute its `id` in [this two-card query](http://127.0.0.1:4318/api/cards?group=animals&pageSize=2). Follow a card's ID to `/api/cards/<id>` to find the profile and history that the list omits.

Trace the library save in [public/library.js](public/library.js), [http.ts](http.ts) and [library.ts](library.ts). Search for `saveRating`, `CARD_RATING_PATH` and `saveCardRating` in that order. The body of `PATCH /api/cards/:id/rating` contains the same three values as the football exercise. The database updates one card even when seven lists show it.

## 6. Read a developer snapshot

[Start Open Data](#start-the-servers) on port 4320 and open [Pkhali in the explorer](http://127.0.0.1:4320/#category=food&q=pkhali&record=food--pkhali). Select **Open record JSON**. Compare the result with [Studio's JSON](http://127.0.0.1:4318/api/cards/food--pkhali).

| Look for         | Studio on 4318                                                                                  | Open Data on 4320                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| One dish         | [`/api/cards/food--pkhali`](http://127.0.0.1:4318/api/cards/food--pkhali)                       | [`/api/v1/records/food--pkhali`](http://127.0.0.1:4320/api/v1/records/food--pkhali) |
| Saved number     | `rating`                                                                                        | `item.rating.studio` in the snapshot database                                       |
| Starting number  | `originalRating`                                                                                | `item.rating.original`                                                              |
| Game score       | `profile.rating`                                                                                | `item.rating.editorial`                                                             |
| Related lists    | `packs`                                                                                         | `item.memberships`                                                                  |
| Edit information | `revision` and `history`                                                                        | Omitted                                                                             |
| Photo            | [Separate photo request](http://127.0.0.1:4318/api/photos?id=food--pkhali) with display address | `item.photo` with description, credit and review state                              |

A **revision** belongs to a single editable card. A **snapshot** identifies the complete set of records the API loaded at startup. A save in Practice Studio changes one revision. It cannot change a different database on port 4320. The [snapshot lab](SNAPSHOT-LAB.md) shows how to make a saved edit visible in the API.

### Ask for data from Node.js

In a spare terminal run `node`. At the `>` prompt, enter these lines one at a time. This is the same request the browser can make.

```js
const response = await fetch("http://127.0.0.1:4320/api/v1/food?country=Georgia&type=dessert");
response.status;
const page = await response.json();
page.total;
console.table(page.items.map((card) => [card.name, card.rating.editorial]));
```

`await` lets the request finish before you use its result. The first number should be **200**, the HTTP status. The second should be **7**, the number of matching desserts. `map` picks a name and one score from each record. Find Churchkhela at **91**. Enter `.exit` to leave Node.

Try the [same search in the explorer](http://127.0.0.1:4320/#category=food&country=Georgia&type=dessert&record=food--churchkhela). Compare the browser's **Copy URL** with the address you just used. Download CSV for a spreadsheet or JSON to keep the nested data. [The developer guide](OPEN-DATA.md) covers the reusable client and all category filters.

## Learn from an error

A status code tells you how the server handled the request. Open the first three examples in a browser. Use **Network** in developer tools to see the status.

| Try this                                                                                 | Result                          | How to interpret it                                                |
| ---------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------ |
| [A name with no matches](http://127.0.0.1:4318/api/players?era=current&q=zzznoplayerzzz) | 200 and an empty `players` list | The search worked. Zero cards matched.                             |
| [A page size of zero](http://127.0.0.1:4318/api/players?era=current&pageSize=0)          | 400                             | The request is invalid. Change `pageSize` to 2 and retry.          |
| [An unknown ID](http://127.0.0.1:4318/api/players/unknown)                               | 404                             | Get an exact ID from a search.                                     |
| Sending a save to the read-only API                                                      | 405                             | Open Studio to edit. Open Data accepts GET and HEAD.               |
| [Two editors send the same revision](#try-a-conflict)                                    | 409 on the second save          | Check the latest value before deciding whether to apply the draft. |

If the browser cannot connect, [check the server and port](#start-the-servers). A connection failure means you have no HTTP response yet. If Terminal says the port is in use, check the existing service before starting another copy.

## Try a rating without saving anything

**How can Sergio Busquets have a stored 90 and a review score of 95?** Open his [practice record](http://127.0.0.1:4318/api/players/alltime--sergio-busquets) beside the review. The 12-player football experiment calculates estimates in the browser. Its scores are separate from the weighted library profiles, so Open Data reports `item.rating.editorial` as `null` for a single football record.

1. Open the [12-player review](http://127.0.0.1:4318/review) and choose **Erling Haaland**. The original 99 comes from the imported card. The proposed 91 comes from two sets of skill grades.
2. Expand **Shooting**. Finishing contributes 50% of the shooting score and penalties contribute 5%. Multiply each grade by its share and add the five results to get 94.9. Shooting counts for 30% of a striker's total, so it contributes 28.47 points this season.
3. Try **Winger**. His score changes to 86 because the job changes. His skill grades stay the same.
4. Pick **Xavi**. Look for the career grade, three-season peak and longevity. These replace the two recent seasons used for current players.
5. Choose **Harry Kane**. The review combines 80% of his deep-lying forward score (89.553) and 20% of his striker score (88.094). The result rounds to **89**. Select **Striker** to see 88, then select **Deep-lying forward** to restore his assigned 89. His individual skill grades stay the same.
6. Choose **Sergio Busquets** and look at **Game reading**. He has 98 for each of the three career grades and 99 at his peak. Try **Defensive midfielder** and check the same three numbers. The weight drops from 16% to 0% and his estimate changes from 95 to 89. Other weights also change. Switch back to **Holding playmaker** to restore his assigned estimate.

In [the review data](public/review.json), compare the two strikers. Both have `"role": "ST"`. Kane also has `"specialist": "DLF"`. Haaland has no specialist field and keeps his standard 91. Follow `DLF` to [the role definitions](public/rating-model.mjs) to see how the same grades get different weights.

Now find `alltime--sergio-busquets` in [review.json](public/review.json). The last three numbers of `first` are tactical intelligence, press resistance and spatial awareness across his career. The last three of `second` describe his peak. For a current player these arrays describe this season and last season. Look up `HP` in the model and find the last group weight, 20. The specialist supplies 80% of the blend, so the group counts for 0.8 × 20% = 16% of each period. [See the complete calculation](../docs/SOCCER-RATINGS.md#game-reading).

Where is this saved? Open [the review data](http://127.0.0.1:4318/review.json) and compare it with [Haaland's database record](http://127.0.0.1:4318/api/players/current--erling-haaland). Node.js serves a file for the first request and reads a database row for the second. The browser uses [the formula](public/rating-model.mjs) to calculate the preview on your device. Changing a position sends no score to the database. Even if you edit a rating in Studio, the original number in this comparison stays the same.

See [the rating guide](../docs/SOCCER-RATINGS.md) for the weights, evidence and open questions.

## Where the data comes from

Auction imports a snapshot of its own football catalog. The [current roster notes](../docs/SOCCER-CURRENT.md) describe the squad research, reused ratings, estimates and gaps. The [all-time notes](../docs/SOCCER-LEGENDS.md) describe eligibility and editorial decisions. These are game scores. No live football service updates them. A club transfer or a correction needs a deliberate update.

There are 499 current cards, 472 all-time cards and nine categories. A category membership is a link between a card and a category. We count a player once per era even when that card has several links. The existing Starting XI packs are kept separately for reference.

Open [schema.sql](schema.sql). A table is a collection of rows with the same columns. A **primary key** identifies a row. A **foreign key** points to a row in another table. Start with Haaland in `players`. Look for his category links in `player_pools` and for edits in `rating_history`.

| Table             | What one row means                                                                   |
| ----------------- | ------------------------------------------------------------------------------------ |
| `players`         | One card, such as Haaland in the current era                                         |
| `pools`           | One category, such as the Premier League                                             |
| `player_pools`    | One link between a card and a category. Haaland's current card has two rows here.    |
| `reference_cards` | One of the 375 original Starting XI cards, including its rating and any photo credit |
| `rating_history`  | One saved edit with the old score, new score, reason and time                        |

Try finding `PRIMARY KEY (player_id, pool_id)`. That pair is unique. We can add Haaland to two different categories, and the database prevents us from putting him in the same category twice.

### Follow the library and photos

Open the second half of [schema.sql](schema.sql) and [openData.sql](openData.sql). Compare the football tables with Pkhali's route through the library.

| Find this                         | Where to look                                           | What to notice                                                                                              |
| --------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| One dish                          | `library_cards`                                         | `food--pkhali` has a single Studio score and revision.                                                      |
| Seven places to use it            | `library_groups`, `library_packs`, `library_card_packs` | The group is Food. Seven links connect the card to two packs and five discovery pools.                      |
| Why somebody changed it           | `library_rating_history`                                | Each saved edit has its own reason. The developer response omits this table.                                |
| Grades and descriptions           | `open_profiles`                                         | [prepareOpenData](openData.ts) imports profiles from the game's catalog. It leaves the Studio rating alone. |
| Which picture belongs to which ID | `open_photo_aliases`, `open_photos`                     | Several exact IDs can point to the same photo and credit.                                                   |
| Where to find the picture         | `open_media` and [openMedia.ts](openMedia.ts)           | Each private row points to a verified file. The source address remains available for credit and review.     |
| Whether it has been reviewed      | `open_photo_reviews`                                    | Review status belongs to a particular photo version. The developer API serves metadata only.                |

### How a request reaches the developer API

1. On startup, [server.ts](server.ts) opens the selected database via [db.ts](db.ts). The normal editor starts [http.ts](http.ts). The `--open-data` option starts a different server.
2. In [openData.ts](openData.ts), `prepareOpenData` builds the extra tables and `readOpenData` reads the records. The server keeps a fixed copy in memory for that run.
3. Follow a search from [the explorer](public/open-data/explorer.js) through [the client](public/open-data/client.mjs) into [openApi.ts](openApi.ts). [openQuery.ts](openQuery.ts) matches the filters. [openExport.ts](openExport.ts) writes CSV when requested.

Studio reads the database for an edit. Open Data searches the copy it loaded at startup. Restarting Open Data reloads its own database. Only an explicit handoff can bring in an edit from somewhere else.

## Local data and hosting

Auction runs PostgreSQL inside Node.js through PGlite. To back up saved Studio work, close the saved server cleanly before copying the whole `.work/auction-catalog` folder. Only one process can open that folder at a time. Git ignores it. The mobile app uses bundled data and [keeps the scores in a saved draft](../docs/ENRICHMENT.md).

The preview runs on this computer. Keep the editor and private database local. A public service still needs a reviewed dataset, a decision on licensing, hosting and a release process. [Open Data's release notes](OPEN-DATA.md#reuse-and-release) explain the boundary. No lesson uploads files or updates a phone.

## Check your work

Run these in a second terminal from the Auction folder. The tests use separate databases.

```sh
npm --prefix backend run typecheck
npm --prefix backend test
```

**Can you explain these without looking?**

- Why do two categories show the same changed rating while the all-time card stays at 93?
- Why does restoring the original score leave the revision at 2?
- Why can a player show 95 in the review and 90 in the database?
- Why can saving 89 in Studio leave a game's score at 90?
- Why does restarting the regular developer API leave a practice edit out of the response?

<details>
<summary>Compare your explanation</summary>

1. The categories point to one current card through `player_pools`. The all-time card has its own ID.
2. Both saves changed the record and created a history entry. The revision counts saved changes.
3. The browser calculates the estimate using the review file. The editor reads the saved rating from the database. Previewing a role never sends a PATCH.
4. Saving changes the Studio score. The game reads its bundled profile, which still calculates 90.
5. The regular API opens a separate database. The practice server keeps its edits in memory.

</details>

**Next experiment** — [Open one disposable database in Studio and then Open Data](SNAPSHOT-LAB.md). You can read the completed walkthrough first or repeat it with a fresh folder.
