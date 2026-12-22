# All-time soccer pool roster

`src/data/soccerPools/legends.ts` exports `LEGEND_PLAYERS` (472 players) for the all-time era of the nine soccer pools, plus the `CLUBS` table that the registry reads. It depends only on `types.ts`. Written 2026-12-14.

## Criteria
- Famous senior careers, past and present. The 112 players shared with the all-time Starting XI keep that pack's spelling, position and rating. Auction assigned the other ratings using the players' career achievements and peak form. Ratings in the roster range from 82 to 99.
- Each person appears once. A row lists only the clubs that qualify for a pool. Pools and the club text (several clubs joined with " / ") are worked out when the module loads, so cross-memberships come from real spells: Zlatan Ibrahimović is in El Clásico, Manchester, Milan and four leagues.
- Rivalries: Barcelona/Real Madrid → El Clásico + La Liga; Manchester United/City → Manchester derby + Premier League; AC Milan/Inter Milan → Milan derby + Serie A.
- Premier League only from 1992/93. Manchester players from before then (Charlton, Best, Law, Bell, Trautmann…) are in the derby pool only.
- Bundesliga only from 1963/64. German internationals from before then are placed by the `DE` flag alone (Fritz Walter).
- Ligue 1 includes the French top flight before it was renamed in 2002 (Fontaine, Kopa, Platini at Saint-Étienne).
- German internationals: players capped by Germany or West Germany (`DE`), whatever their clubs.
- No youth-only spells, loans with no senior appearance, or managerial careers. Recent moves count when the player has joined the club (for example Modrić at AC Milan, De Bruyne at Napoli, Donnarumma at Manchester City).

## Counts per pool (gk / cb / fb / mid / w / st)
Target for four seats in every core mode: at least 4 / 8 / 8 / 20 / 8 / 4, with wingers plus strikers ≥ 20.

| Pool | Players | gk | cb | fb | mid | w | st |
|---|---|---|---|---|---|---|---|
| El Clásico | 145 | 9 | 15 | 17 | 47 | 25 | 32 |
| Manchester derby | 96 | 9 | 14 | 10 | 27 | 15 | 21 |
| Milan derby | 118 | 8 | 20 | 15 | 33 | 12 | 30 |
| Premier League | 166 | 13 | 26 | 13 | 44 | 27 | 43 |
| La Liga | 175 | 13 | 18 | 18 | 55 | 29 | 42 |
| Serie A | 194 | 13 | 28 | 23 | 55 | 23 | 52 |
| Bundesliga | 122 | 8 | 16 | 17 | 35 | 19 | 27 |
| Ligue 1 | 106 | 9 | 13 | 11 | 28 | 18 | 27 |
| German internationals | 82 | 8 | 13 | 10 | 26 | 11 | 14 |

## Limits
- Ratings, positions and the exact list of famous players are editorial choices. Positions are one per person: for example Cristiano Ronaldo and Messi are wingers, Kaká and Zidane midfielders.
- Club lists are curated highlights of qualifying senior careers. Some shorter spells may be absent.
- The Premier League, Manchester derby and Ligue 1 pools are thinner at full-back than elsewhere. They still meet the target.
- No player notes or image keys. Pictures come from the builder's same-player matching only.

## References
Public career histories (Wikipedia player and club pages), Ballon d'Or winners lists, the official Premier League and Bundesliga history pages and DFB national team records. Nothing was scraped or copied into the repository.
