# How Auction scores a card

## At the table

Start a new game to play with the weighted ratings. An unfinished draft keeps the deck and scores it was dealt. That includes games paused before the reveal. A rematch starts a new game.

An old Daily attempt keeps its record for that date and topic. A new attempt still uses the original date, topic, opponent and pack draw. Daily draws from the same five topics. The extra pools belong to quick play.

Choose a pool to draft any five cards from that selection. Add a second filter to require **both** conditions. The table needs at least five different cards per player. Ten cards can seat two people, fifteen can seat three, and twenty can seat four. You can only combine two filters if doing so makes the selection smaller and still leaves enough cards to play.

For a fixed lineup, choose the original mode. Full Course still reserves a place for a starter, soup, main, side and dessert. A filtered pool of dishes plays by the five-pick rules even if it contains several courses.

## Try a two-player table

Open **Play → Food → Discovery pools**. Choose **Across Georgia** to see 50 cards. Add **Dumplings, Pies and Cheese Breads** to narrow the table to ten. Once both players have picked five, reveal the results and tap a pick to see its ingredients, score and reasons. Reopen the result in Collection to review it again. Older games keep their original scoring explanation where available.

The library covers 1,660 existing cards and 538 additions. Each card has four to six traits. The 56 existing selections and 272 discovery pools appear in Studio. The game also builds 333 two-filter selections on demand. A card can appear in several selections and counts once in the table below.

| Group | Cards | Added | Pools | Playable pairs | Example pair | Cards in pair |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| Food | 207 | 65 | 33 | 29 | Across Georgia + Dumplings, Pies and Cheese Breads | 10 |
| UFC | 147 | 51 | 17 | 20 | Boom Years + Kicking Arts | 11 |
| Actors | 122 | 50 | 27 | 10 | Sixties and seventies + World cinema | 13 |
| Animals | 142 | 70 | 30 | 86 | Land Realm + Carnivorans | 16 |
| Characters | 138 | 0 | 22 | 1 | Chase comedy + forties debuts in the same cast | 10 |
| Cars | 177 | 46 | 23 | 38 | The 1980s + German makers | 10 |
| Songs | 181 | 51 | 25 | 42 | Before 1980 + Bands and Groups | 15 |
| Movies | 195 | 45 | 26 | 18 | The eighties + Space and aliens | 15 |
| NBA | 422 | 55 | 24 | 29 | Eastern Conference, snapshot + Celtics vs Lakers | 11 |
| NFL | 387 | 58 | 26 | 45 | Dual threats and creators + AFC offense, all eras | 11 |
| Formula 1 | 80 | 47 | 19 | 15 | Debuts 1950–1965 + World champions | 10 |
| **Total** | **2,198** | **538** | **272** | **333** | | |

The 971 soccer records stay in the separate soccer catalog. The table above describes the December 20 library. The [four additional character rosters](CHARACTER-ROSTERS.md) arrived on December 22 and contain 444 distinct entries.

## Why a score changed

Each rating profile gives a card a role and explains which traits matter for that role. Each trait has a grade and a percentage weight. Multiply each grade by its weight, add those products and divide once by 100. Round to the nearest whole point, with an exact half rounding up. Rounding each contribution first can change the result.

The role, weights and editorial grades are Auction's judgments. A stat such as appearances or points is evidence for a grade. A 90 in an editorial category describes a judgment on the game scale. It does not mean the card ranks in the top ten percent of a measured population.

For example, Merab Dvalishvili's wrestling grade of 95 carries 30% of his score, adding 28.50 points. A five-point increase in his striking grade would add 0.50 points because striking counts for 10%. The [UFC 306 results](https://www.ufc.com/news/main-card-results-highlights-winner-interviews-ufc-306-omalley-vs-dvalishvili-noche-ufc-sphere) document his title win. The pressure wrestler weights are our interpretation of his style.

![Merab Dvalishvili's six weighted grades total 89.70, which rounds to 90. His original rating was 89.](../design/exports/score-guide.png)

## In Catalog Studio

The [local card library](http://127.0.0.1:4317/library) keeps the original score, the bundled game score and the locally saved score separate. Cards added with the weighted model use their first computed score as their starting value. Several packs can point to one card. Saving a local change from any of them updates the same revision history.

Preview a change to a trait and check the result. Copying a preview to the rating field still leaves an unsaved edit. Review the number, give a reason and save. Local edits do not rewrite a phone install or a draft. The [practice library](http://127.0.0.1:4318/library) forgets edits when its server stops.

Soccer keeps its existing player pools and [separate review model](SOCCER-RATINGS.md). The original source packs, including their credit and evidence fields, remain the reference for the other categories. The supplied character catalog is the only character source used here.

## Evidence and limits

The November 24 snapshot is frozen. Team names, season figures, standings, media scores and model specifications reflect the supplied editions. A historical player can be assessed by career evidence without inventing a comparable box score. A song's recording year and an album's release year can differ. A food tradition can have several regional versions.

These references provide spot checks for the content. They do not supply Auction grades or certify every card.

| Group | What to check |
| --- | --- |
| Food | [Georgia Travel on kubdari](https://georgia.travel/kubdari) explains the Svan connection and the diced filling. |
| UFC | [UFC's Georges St-Pierre profile](https://www.ufc.com/hof/georges-st-pierre-hall-of-fame) gives career context for the two weight classes. |
| Actors | [The Academy's 2023 ceremony](https://www.oscars.org/oscars/ceremonies/2023) identifies Michelle Yeoh and the film for which she won. |
| Animals | [NOAA Fisheries on killer whales](https://www.fisheries.noaa.gov/species/killer-whale) describes pods and differences in diet. The [San Diego Zoo elephant guide](https://animals.sandiegozoo.org/animals/elephant) describes the range of tasks a trunk can perform. |
| Cars | [Porsche's 959 history](https://www.porsche.com/stories/innovation/the-story-of-the-959-the-brilliant-classic-porsche-supercar/) describes its turbocharging and variable all-wheel drive. |
| Songs | The [Library of Congress recording entry for Thriller](https://www.loc.gov/item/90753548/) places Beat It on the 1982 album. [Apple Music's recording credit](https://music.apple.com/us/song/254344996) identifies the 1986 version of Walk This Way as Run-DMC featuring Aerosmith. |
| Movies | The [National Film Registry essays](https://www.loc.gov/programs/national-film-preservation-board/film-registry/descriptions-and-essays/) discuss the science fiction and noir influences in Blade Runner. |
| NBA | [The NBA's history of Kareem Abdul-Jabbar](https://www.nba.com/news/history-nba-legend-kareem-abdul-jabbar) describes his sky hook and career. |
| NFL | The [NFL's 100th anniversary roster](https://www.nfl.com/100/all-time-team/roster.html) lists historic players by position, including Joe Montana at quarterback. |
| Formula 1 | [Formula 1's Hall of Fame](https://www.formula1.com/en/drivers/hall-of-fame) identifies past drivers' champions by era. The [1962 Monaco results](https://www.formula1.com/en/results/1962/races/197/monaco/race-result) put Bruce McLaren in the Monaco winners pool. |
