# Food and UFC

This page covers the original lineups and their three starting grades. For new games, see [the expanded collection](ENRICHMENT.md) with 207 dishes and drinks, 147 fighters and weighted ratings for each style.

Choose **Food** on the home screen or open **Sports → UFC**. Each table seats two to four people or bots. Everyone has five picks. The two lineups cost $30 per seat and require particular kinds of cards. All other packs cost $20 per seat and let you choose any five cards in the pool.

The second iOS selection adds 36 food cards and 24 fighters, bringing these groups to 142 and 96 entries. See [all seven groups](COLLECTIONS.md) for the other lineups and how Studio handles shared cards.

| Pack | What you draft |
| --- | --- |
| Full Course | A starter, soup, main, side and dessert |
| Breakfast | Morning dishes |
| Desserts | Sweet dishes |
| Main Dishes | The main event |
| Street Food | Food and drinks sold at stalls and markets |
| Georgian Table | Georgian dishes and drinks across courses |
| Drinks | Nonalcoholic drinks |
| Fight Night | Two men from flyweight through lightweight, two men from welterweight through heavyweight and one woman |
| Men's Flyweight to Lightweight | Flyweight, bantamweight, featherweight and lightweight |
| Men's Welterweight to Heavyweight | Welterweight, middleweight, light heavyweight and heavyweight |
| Women's Divisions | Fighters across women's divisions |
| Pound for Pound | All fighters in this collection |

Try buying a dessert first in Full Course. Your dessert spot fills and you sit out the next dessert. Other seats can keep bidding. The game still reserves a dollar for each open spot after your purchase.

## How ratings work

The starting scores are Auction's editorial estimates. Each card has three grades from 40 to 99. Multiply by the weights below, add the results and round once to the nearest whole point. Half points round up.

| Group | 45% | 35% | 20% |
| --- | --- | --- | --- |
| Food | Flavor | Texture | Originality |
| UFC | Peak | Technique | Legacy |

The auction hides grades and ratings until the reveal. The same card keeps its starting score across packs. A fighter who competed at several weights gets a single representative historical division in this collection. The UFC scores are for all-time play and do not follow live standings.

## One card in several packs

The bundled [food](../src/data/collections/food.json) and [fighter](../src/data/collections/ufc.json) lists use one row per item. In order, the fields are a stable slug, name, subtitle, note, role, tags and the three grades above. [Pack rules](../src/data/collections/groups.ts) choose rows by role or tag. The mobile engine sees pack-specific IDs so the same item can play different roles across modes. The original 35 packs and the five Daily selections keep their own IDs and versions.

Studio stores the shared ID in `library_cards` and the links in `library_card_packs`. Changing a rating updates one row and adds one entry to `library_rating_history`. The original rating and its basis remain visible. See the [practice exercise](../backend/README.md#try-the-card-library). Studio edits stay on the Mac. Releasing revised ratings to the offline game requires a separate content update and build.

## Reference notes

For the expanded pool, culinary references include Georgia Travel on [elarji](https://georgia.travel/elarji), [khavitsi](https://georgia.travel/khavitsi) and [the potato and cheese filling in khabizgina](https://georgia.travel/ossetian-khachapuri). Division spot checks included UFC profiles for [Guram Kutateladze](https://www.ufc.com/athlete/guram-kutateladze), [Roman Dolidze](https://www.ufc.com/athlete/roman-dolidze?language_content_entity=en-uk) and [Loma Lookboonmee](https://www.ufc.com/athlete/loma-lookboonmee).

The notes and scores are original game content. Culinary spot checks used Georgia Travel's guides to [khachapuri](https://georgia.travel/rediscovering-khachapuri-georgias-must-try-classic), [khinkali](https://georgia.travel/khinkali), [shkmeruli](https://georgia.travel/shkmeruli) and [churchkhela](https://georgia.travel/churchkhela). Historical division checks included the UFC's [lightweight history](https://www.ufc.com/news/ufc-lightweight-title-lineage-khabib-mcgregor-penn-poirier-oliveira), [welterweight history](https://www.ufc.com/news/ufc-welterweight-title-lineage), [women's flyweight history](https://www.ufc.com/index.php/news/ufc-womens-flyweight-title-lineage) and profiles for [Ilia Topuria](https://www.ufc.com/athlete/ilia-topuria) and [Giga Chikadze](https://www.ufc.com/athlete/giga-chikadze).
