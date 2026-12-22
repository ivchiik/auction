# Soccer pools: current players (2026/27)

Data file: `src/data/soccerPools/current.ts`, export `CURRENT_PLAYERS` (a `readonly SoccerPlayer[]`
typed by `src/data/soccerPools/types.ts`). Compiled on 2026-12-14 from senior squads of the
2026/27 season as they stood on that day.

The counts below describe the original import. Since December 21, `CURRENT_PLAYERS` contains
499 active players. The original 500 rows remain in `CURRENT_PLAYERS_AS_IMPORTED` so a saved
Serie A draft that includes the retired Lazio record can still use its original pool.

## Shape

- 500 players, each listed once, grouped by club. A club line carries the club name and its pools
  (rivalry first, then league); a `germany` flag on a row adds the `germany` pool.
- Every player has exactly one club: the club they play for on 2026-12-14 (loanees appear at the
  club they are playing for). No player carries two leagues.
- Every rivalry player is also tagged with the rivalry's league (`clasico` + `la-liga`,
  `manchester` + `premier-league`, `milan` + `serie-a`), and every player at the six rivalry clubs
  is in the rivalry.
- Three German internationals play outside the five leagues (Ajax, Beşiktaş, Galatasaray). They
  are only in `germany`.
- Notes are short facts (transfers, captaincy, a Germany goal). They contain no digits, so they
  can never show a rating.
- No `imageKey` is needed. The 224 reused players match their existing cards by exact name, so
  their credited photos carry over. The 276 new players match no existing card in either era, so
  they get drawn cards. There are no cross-era matches.

## Ratings and positions

- **Reused players (224).** Anyone already in the current Starting XI pack keeps that pack's
  exact name, position, rating and club text. A player therefore rates the same in a pool as in
  All players. Some of those numbers come from the pack's stat blend and differ from reputation
  (Deniz Undav 96, Donyell Malen 90, Viktor Gyökeres 73, Liam Delap 57, Evanilson 51). They are
  kept for consistency, with the same rating basis credited after the reveal.
- **New players (276).** Auction editorial, set by hand on the same scale:
  - 90 and above: none among the new players;
  - 84–89: top starters (Mile Svilar 86, Bernardo Silva 85, Pulisic 84);
  - 78–83: solid starters;
  - 70–77: rotation;
  - 62–69: fringe and youth.
- **Positions.** Reused players keep the pack's position. New players get their club-listed
  position or the one they play this season. Versatile calls are listed under Flags.

## Sources and evidence

The squads were researched on 2026-12-14 through search-result summaries of the pages below.
Where summaries disagreed on a player's 2026/27 club, the player was left out. Four moves were
then confirmed on club announcements, and the three players added for them on UEFA and
Bundesliga pages.

Evidence classes, strongest first:

1. **Official club squad pages and club announcements:**
   - [Barcelona first-team squad](https://www.fcbarcelona.com/en/football/first-team/squad), with
     27 players. A second squad listing agrees.
   - [Real Madrid first-team players](https://www.realmadrid.com/en-US/football/first-team/players),
     plus the squad numbers published in August and the matchday squads of 27 Nov, 1 Dec and
     8 Dec 2026.
   - Manchester United's registered Premier League squad and under-21 list.
   - Manchester City's squad numbers and the season's transfer record.
   - The AC Milan and Inter rosters of 25 Nov 2026, and their starting XIs of 13 Dec 2026.
   - [FC Bayern on Nübel](https://fcbayern.com/en/news/2026/07/alexander-nubel-joins-besiktas) and
     [Ajax on Brandt](https://english.ajax.nl/articles/ajax-signs-julian-brandt).
   - Four moves:
     [Chema Andrés, VfB Stuttgart to Brighton](https://www.vfb.de/en/vfb/latest/news/professionals/2627/chema-wechselt-zu-brighton-hove-albion-/);
     [Lee Kang-in, Paris Saint-Germain to Atlético Madrid](https://www.psg.fr/en/content/pr-kang-in-lee-joins-atletico-madrid);
     [Kristjan Asllani, Inter to Al-Jazira on loan](https://www.inter.it/en/news/kristjan-asllani-to-al-jazira);
     [Breel Embolo, Rennes to Atlanta United](https://www.staderennais.com/en/news/breel-embolo-rejoint-les-etats-unis-et-sengage-avec-atlanta).
     Asllani and Embolo left the five leagues, so both are out.
2. **League, UEFA and federation lists:**
   - The players added for those moves: UEFA squad lists for
     [Paris Saint-Germain](https://www.uefa.com/uefachampionsleague/clubs/52747/squad/) (Maghnes
     Akliouche) and [Rennes](https://www.uefa.com/uefaeuropaleague/clubs/55031--rennes/squad/)
     (Boulaye Dia), and the Bundesliga's
     [Alexander Prass page](https://www.bundesliga.com/en/player/alexander-prass/) (Hoffenheim).
   - [Premier League squad numbers for 2026/27](https://www.premierleague.com/en/news/4725682/all-20-premier-league-clubs-squad-numbers-for-202627-season).
   - Lega Serie A squad pages ([Inter](https://en.legaseriea.it/team/INTER/squad),
     [Milan](https://en.legaseriea.it/team/milan/squad)).
   - Atalanta's UEFA Conference League list.
   - The [DFB data center](https://datencenter.dfb.de/en/competitions/bundesliga/seasons/2026-2027/teams/rb-leipzig)
     and
     [DFB squad news](https://www.dfb.de/news/fuellkrug-and-mohya-included-as-klopp-names-squad-for-serbia-and-netherlands).
3. **The existing current Starting XI pack.** This is the data snapshot of 2026-11-24, and no
   transfer window has opened since. It is the club source for reused players at clubs not
   covered by class 1, as long as no newer report contradicts it.
4. **2026/27 news and match reports**, mainly from bundesliga.com, hessenschau.de and
   [getfootballnewsgermany.com](https://www.getfootballnewsgermany.com/2026/germany-november-2026-squad/).
   These cover summer transfers, lineups, injuries, the Ligue 1 scoring chart of 30 Nov and
   Germany debuts.

## Coverage

These counts come from running the real pool builder (`buildSoccerPoolPack`) and the engine's
deck check (`maxSeatsForPack`) on this file. Seats are the largest table each mode can deal
(2–4); 0 means the mode is not offered for that pool.

| Pool | Players | Clubs | GK | CB | FB | MID | W | ST | Starting XI | Attackers | Midfielders | Defenders | Strikers |
| ---- | ------: | ----: | -: | -: | -: | --: | -: | -: | ----------: | --------: | ----------: | --------: | -------: |
| clasico | 53 | 2 | 5 | 9 | 9 | 15 | 10 | 5 | 4 | 3 | 3 | 4 | 0 |
| manchester | 46 | 2 | 4 | 9 | 8 | 14 | 8 | 3 | 3 | 2 | 2 | 4 | 0 |
| milan | 45 | 2 | 4 | 10 | 6 | 13 | 6 | 6 | 3 | 2 | 2 | 4 | 0 |
| premier-league | 149 | 19 | 18 | 28 | 22 | 40 | 24 | 17 | 4 | 4 | 4 | 4 | 3 |
| la-liga | 84 | 13 | 8 | 13 | 12 | 24 | 15 | 12 | 4 | 4 | 4 | 4 | 2 |
| serie-a | 105 | 10 | 12 | 21 | 16 | 25 | 16 | 15 | 4 | 4 | 4 | 4 | 3 |
| bundesliga | 88 | 13 | 10 | 17 | 12 | 22 | 14 | 13 | 4 | 4 | 4 | 4 | 2 |
| ligue-1 | 71 | 9 | 6 | 10 | 10 | 22 | 13 | 10 | 4 | 4 | 4 | 4 | 2 |
| germany | 44 | 21 | 5 | 7 | 6 | 11 | 9 | 6 | 3 | 3 | 2 | 3 | 0 |

How many players each mode needs:

| Mode | Per seat | Four seats | Two seats |
| ---- | -------- | ---------- | --------- |
| Starting XI | GK 1, CB 2, FB 2, MID 3, W 2, ST 1 | GK 4, CB 8, FB 8, MID 12, W 8, ST 4 | GK 2, CB 4, FB 4, MID 6, W 4, ST 2 |
| Attackers (W + ST), Midfielders, Defenders (GK + CB + FB) | 5 | 20 | 10 |
| Strikers extra | 5 strikers | 20 | 10 |

Clubs covered:

- **Premier League (19 of 20):** Arsenal, Aston Villa, Bournemouth, Brentford, Brighton & Hove
  Albion, Chelsea, Coventry City, Crystal Palace, Everton, Fulham, Ipswich Town, Leeds United,
  Liverpool, Manchester City, Manchester United, Newcastle United, Nottingham Forest, Sunderland,
  Tottenham Hotspur. Hull City has no player: the evidence for its squad was too thin.
- **La Liga (13 of 20):** Barcelona, Real Madrid, Atlético Madrid, Athletic Bilbao, Real Sociedad,
  Real Betis, Villarreal, Getafe, Sevilla, Levante, Deportivo La Coruña, Rayo Vallecano, Racing
  Santander.
- **Serie A (10 of 20):** AC Milan, Inter Milan, Napoli, Como, Atalanta, Roma, Lazio, Juventus,
  Bologna, Fiorentina.
- **Bundesliga (13 of 18):** Bayern Munich, Borussia Dortmund, Bayer Leverkusen, RB Leipzig, VfB
  Stuttgart, Eintracht Frankfurt, SC Freiburg, Hoffenheim, Mainz 05, Borussia Mönchengladbach,
  Köln, Werder Bremen, Augsburg.
- **Ligue 1 (9 of 18):** Paris Saint-Germain, Marseille, Lille, Lyon, Lens, Rennes, Nice, Paris FC,
  Monaco.

League membership follows the 2026/27 line-ups:

- **Premier League:** Coventry City, Hull City and Ipswich Town came up; West Ham, Burnley and
  Wolves went down.
- **La Liga:** Racing Santander, Deportivo La Coruña and Málaga came up.
- **Serie A:** Venezia, Frosinone and Monza came up.
- **Bundesliga:** Schalke, Elversberg and Paderborn came up; Wolfsburg, Heidenheim and St. Pauli
  went down.
- **Ligue 1:** Troyes and Le Mans came up.

## Rivalries

- **El Clásico.** Barcelona's whole official 27-player squad, and Real Madrid's 26 first-team
  players. Castilla's third goalkeeper is left out. Franco Mastantuono (on loan at Fiorentina)
  and Dani Carvajal (Getafe) count only for La Liga.
- **Manchester derby:**
  - Out: Tom Heaton and Dermot Mee (third and fourth United keepers), Marcus Bettinelli (third
    City keeper), and the youth players Tyler Fletcher and Floyd Samba.
  - Haaland, Šeško and Zirkzee are the only senior strikers, so the Starting XI stops at three
    seats.
- **Milan derby:**
  - Out: Lorenzo Torriani and Raffaele Di Gennaro (third keepers), and the Milan youth players
    listed only as Diawara, Vladimirov, Cissé and Comotto, whose full names could not be confirmed.
  - Neither club plays many wingers. Wingers and full-backs decide the three-seat Starting XI, and
    the Attackers and Midfielders modes stop at two.

## Germany

The pool holds active German senior internationals with at least one cap who have not retired
from the national team, in any league. Head coach: Jürgen Klopp. The players come from the
September, October and November 2026 squads, plus capped players who are active at their clubs.

| Position | Players |
| -------- | ------- |
| GK | ter Stegen (Ajax), Nübel (Beşiktaş), Baumann, Urbig, Leno (Fulham) |
| CB | Tah, Schlotterbeck, Anton, Thiaw (Newcastle), Bisseck (Inter), Jeltsch, Koch |
| FB | Raum, Mittelstädt, Brown, Treu, Baku, Henrichs |
| MID | Kimmich, Pavlović, Musiala, Bischof, Nmecha, Wirtz (Liverpool), Stiller, Amiri, Goretzka (Aston Villa), Ouédraogo, Andrich |
| W | Karl, Gnabry, Sané (Galatasaray), Adeyemi (Barcelona), Leweling, Führich, El Mala, Scherhant, Gruda |
| ST | Havertz (Arsenal), Undav, Füllkrug, Burkardt, Ebnoutalib, Beier |

Kept in their club league but not in `germany`:

- Manuel Neuer and Antonio Rüdiger: retired from international football.
- Matthias Ginter: said in September that his national-team career has most likely ended.
- Wael Mohya: first call-up in November, but no cap.
- Noah Atubolu and Finn Dahmen: no senior cap confirmed.

Left out entirely:

- Emre Can: long-term injury, and left out of Dortmund's Champions League list.
- Julian Brandt: joined Ajax in the summer, and the press describes him as a former international.
- Nick Woltemade: 2026/27 club not confirmed.

Robin Koch is Frankfurt's captain. He is injured until the new year but stays on the squad.

## Players from the current pack left out (27)

These players are at clubs outside the five leagues, at relegated clubs, or without a club. None
of them is a German international.

- **Goalkeepers:** Ederson (Fenerbahçe), Yann Sommer (Club Brugge), Diogo Costa (FC Porto),
  André Onana (Trabzonspor).
- **Defenders:** Iñigo Martínez (Al-Nassr), Theo Hernández (Al-Hilal).
- **Midfielders:** Lucas Paquetá (Flamengo), Christian Eriksen (Wolfsburg, relegated), Casemiro
  (Inter Miami).
- **Wingers:**
  - Mohamed Salah (Trabzonspor), Rafael Leão (Galatasaray), Kingsley Coman (Al-Nassr), Son
    Heung-min (LAFC);
  - Jarrod Bowen (West Ham United, relegated), Gabriel Martinelli (Al-Hilal), Leandro Trossard
    (Beşiktaş), Lionel Messi (Inter Miami).
- **Strikers:**
  - Victor Osimhen (Galatasaray), Robert Lewandowski (Chicago Fire), Ollie Watkins (Al-Hilal),
    Dušan Vlahović (Beşiktaş), Darwin Núñez (Al-Diriyah);
  - Santiago Giménez (FC Porto), Mateo Retegui (Al-Qadsiah), Cristiano Ronaldo (Al-Nassr), Karim
    Benzema (free agent), Vedat Muriqi (Fenerbahçe).

## Flags

### Versatile position calls

Each player below is listed at one legitimate position:

- **Luis Henrique: winger.** This is his listed position at Marseille; Inter use him as a right
  wing-back. It lifts the Milan Starting XI from two seats to three.
- **Defenders:** Gerard Martín, Piero Hincapié, Lucas Hernández and Hiroki Ito at centre-back.
  Matheus Nunes, Rico Lewis, Timothy Weah, Ivan Smolčić, Nicola Zalewski and Daniel Svensson at
  full-back.
- **Wingers:** Alexis Saelemaekers, Christian Pulisic and Lennart Karl.
- **Midfielders:** Alberto Moleiro, Charles De Ketelaere, Ismael Saibari, Konstantinos Karetsas
  and Maghnes Akliouche.
- **Striker:** Christopher Nkunku.

### Thinner evidence

These rest on a single squad list or report:

- Barcelona: Dominik Livaković.
- Real Madrid: Carlos Espí.
- Manchester United: Karl Darlow, Youri Tielemans and Andrey Santos.
- Arsenal: Kepa Arrizabalaga and Illan Meslier, both listed alongside David Raya.
- Mönchengladbach: Wael Mohya.
- Lazio: Ivan Šutalo, Danilo Doekhi and Alfonso Pedraza.
- Lille: Ayase Ueda.

Each was positively listed for 2026/27, and no source contradicted it.

### Absent from recent squads

Rodrygo is on Real Madrid's registered squad but missed the late-November and December
matchdays. Robin Koch is injured. Both are kept.

## Limits

- The squads are a snapshot of 2026-12-14. The January window will date them, so re-check before
  shipping after it.
- Coverage of mid-table and newly promoted clubs is thinner than the rivalry clubs and the top of
  each league. The missing clubs are listed above, and adding verified players there would only
  add depth.
- New ratings are editorial judgements. Existing players retain their snapshot ratings.
