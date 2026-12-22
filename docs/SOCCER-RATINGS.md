# How Auction rates a footballer

[Open the local review](http://127.0.0.1:4317/review) · [Start the server](../backend/README.md) · [View the Brilliant design](../design/exports/rating-review.png)

This pilot compares 12 original cards with 12 estimates. The first grades were made on 15 December 2026. We added [Game reading](#game-reading) on 16 December. A position changes how much each skill matters. A category such as El Clásico decides who can appear in an auction. It has no effect on ability.

## Follow one calculation

For Erling Haaland, each shooting skill has its own share of the shooting score. Shooting itself is 30% of the striker's total. The last column is each skill’s share of the total for this position.

| Skill | 2026/27 grade | Share of shooting | Points toward shooting | Share of striker total |
|---|---:|---:|---:|---:|
| Finishing | 98 | 50% | 49.00 | 15% |
| Shot power | 96 | 20% | 19.20 | 6% |
| Long shots | 85 | 15% | 12.75 | 4.5% |
| Volleys | 94 | 10% | 9.40 | 3% |
| Penalties | 91 | 5% | 4.55 | 1.5% |
| **Total** | | **100%** | **94.90** | **30%** |

1. Multiply each grade by its share and add the five results. This gives 94.90 for shooting.
2. Multiply by the striker's 30% shooting weight to get 28.47 points.
3. Add the other eight groups. The result is 91.69 for 2026/27 so far. The same steps give 91.085 for 2025/26.
4. Combine both seasons. 60% of 91.69 plus 40% of 91.085 gives 91.448. Round once to get **91**.

As a winger the same player scores **86**. Dribbling carries 20% on the wing and 5% at striker. Trying a role in the review does not change which positions the game allows for that card.

## Current players

The recent season counts for 60% and the preceding season for 40%. Recent evidence varies in coverage. The current season is incomplete. A few goals or misses alone cannot establish how good a finisher is.

| Player | Role | Original | 2026/27 so far | 2025/26 | Proposal | Confidence |
|---|---|---:|---:|---:|---:|---|
| Erling Haaland | ST | 99 | 91.69 | 91.09 | **91** | Medium |
| Harry Kane | ST · Deep-lying forward | 99 | 88.50 | 90.40 | **89** | Medium |
| Deniz Undav | ST | 96 | 80.40 | 83.72 | **82** | Low |
| Lamine Yamal | W | 98 | 89.62 | 88.54 | **89** | Medium |
| Bukayo Saka | W | 82 | 86.63 | 85.71 | **86** | Low |
| Bruno Fernandes | CAM | 90 | 85.33 | 86.94 | **86** | Medium |

## All-time greats

Use 50% for performance over the whole senior career to date, 35% for the strongest run of three consecutive seasons and 15% for longevity. Consistency matters in the career estimate. Longevity measures how long the player sustained a high level. Peak seasons also count in the career estimate, so this deliberately gives them extra weight. The chosen windows and longevity grades are open for review.

| Player | Role | Original | Career | Peak | Peak seasons | Longevity | Proposal | Confidence |
|---|---|---:|---:|---:|---|---:|---:|---|
| Lionel Messi | W · Creative forward | 99 | 95.38 | 96.78 | 2010/11–2012/13 | 99 | **96** | Medium |
| Xavi | CM · Midfield playmaker | 95 | 92.10 | 94.07 | 2008/09–2010/11 | 97 | **94** | Medium |
| Sergio Busquets | CDM · Holding playmaker | 90 | 93.52 | 95.60 | 2010/11–2012/13 | 96 | **95** | Medium |
| Paolo Maldini | FB | 99 | 89.12 | 92.27 | 1992/93–1994/95 | 99 | **92** | Low |
| Sergio Ramos | CB | 94 | 89.66 | 93.44 | 2015/16–2017/18 | 96 | **92** | Medium |
| Manuel Neuer | GK | 96 | 93.10 | 97.40 | 2012/13–2014/15 | 97 | **95** | Low |

Period totals here use two decimal places for readability. The calculation uses full precision. Each skill uses a 1–99 scale. A score of 86–89 represents elite ability, 90–93 world class, 94–96 one of the best of a generation and 97–99 a historically exceptional player. These are targets for calibration. A pilot of 12 players cannot establish the distribution for the whole catalog.

## What matters at each position

Each row adds up to 100%. The shooting split above applies to every outfield player, in both periods and at every position. All standard positions give Game reading 0% in this pilot. Their remaining groups divide the weight equally among their skills. There are no points for fame, age, trophies or special abilities.

| Role | Shooting | Movement | Passing | Ball control | Dribbling | Pace | Defending | Physical | Aerial |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ST · Striker | 30 | 20 | 5 | 10 | 5 | 10 | 0 | 10 | 10 |
| W · Winger | 17 | 12 | 15 | 12 | 20 | 15 | 1 | 6 | 2 |
| CAM · Attacking midfielder | 15 | 12 | 25 | 16 | 15 | 8 | 2 | 5 | 2 |
| CM · Central midfielder | 6 | 7 | 28 | 16 | 10 | 5 | 12 | 12 | 4 |
| CDM · Defensive midfielder | 3 | 3 | 21 | 12 | 5 | 6 | 30 | 14 | 6 |
| FB · Full-back | 3 | 6 | 18 | 9 | 10 | 17 | 21 | 12 | 4 |
| CB · Centre-back | 0 | 0 | 10 | 8 | 2 | 10 | 40 | 15 | 15 |

Goalkeepers use a **provisional** set of weights. Shot stopping counts for 30%, positioning 20%, handling 15%, one-on-ones 15%, command of crosses 10% and distribution 10%. Neuer is the only goalkeeper in this sample. Compare different types of keeper before adopting these weights.

## Specialist roles and the 80/20 rule

[See Kane’s breakdown](../design/exports/rating-specialist.png)

We assign a role based on how the player plays. Four pilot cards use 80% of the specialist score and 20% of the standard position score. The other eight keep their full standard score. A higher preview never selects a role for a player.

| Player | Specialist · 80% | Standard · 20% | Combined | Estimate |
|---|---|---|---:|---:|
| Harry Kane | Deep-lying forward · 89.553 | Striker · 88.094 | 89.261 | **89** |
| Lionel Messi | Creative forward · 96.947 | Winger · 94.277 | 96.413 | **96** |
| Xavi | Midfield playmaker · 94.554 | Central midfielder · 89.408 | 93.525 | **94** |
| Sergio Busquets | Holding playmaker · 96.084 | Defensive midfielder · 88.757 | 94.618 | **95** |

For Kane, multiply 89.553 by 0.8 and 88.094 by 0.2. Add the results to get 89.2612 and round once to **89**. Rounding the two inputs first would give 90, which is one point too high. The comparison displays three decimal places. The model keeps full precision.

The same blend applies to the individual groups. Kane’s passing counts for 80% of 15% plus 20% of 5%, which is **13%** of his rating. His season scores already use those combined weights. The season formula and the role formula are two ways of explaining the same total. For all-time players, longevity still counts for 15% overall.

### Inside the specialist’s 80% share

| Specialist | Standard position | Shooting | Movement | Passing | Ball control | Dribbling | Pace | Defending | Physical | Aerial | Game reading |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Deep-lying forward | ST | 30 | 20 | 15 | 15 | 5 | 3 | 0 | 7 | 5 | 0 |
| Creative forward | W | 20 | 15 | 20 | 20 | 20 | 5 | 0 | 0 | 0 | 0 |
| Midfield playmaker | CM | 0 | 10 | 45 | 25 | 10 | 0 | 5 | 5 | 0 | 0 |
| Holding playmaker | CDM | 0 | 0 | 24 | 16 | 0 | 0 | 32 | 8 | 0 | 20 |

### Weights shown in the review after blending

| Role | Shooting | Movement | Passing | Ball control | Dribbling | Pace | Defending | Physical | Aerial | Game reading |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Deep-lying forward | 30 | 20 | 13 | 14 | 5 | 4.4 | 0 | 7.6 | 6 | 0 |
| Creative forward | 19.4 | 14.4 | 19 | 18.4 | 20 | 7 | 0.2 | 1.2 | 0.4 | 0 |
| Midfield playmaker | 1.2 | 9.4 | 41.6 | 23.2 | 10 | 1 | 6.4 | 6.4 | 0.8 | 0 |
| Holding playmaker | 0.6 | 0.6 | 23.4 | 15.2 | 1 | 1.2 | 31.6 | 9.2 | 1.2 | 16 |

Xavi’s passing and ball control together carry 64.8% as a midfield playmaker, compared with 44% as a standard central midfielder. Messi retains some weight on pace, physical and aerial play. Kane’s passing counts more while his pace counts less. Haaland still scores 91 as a striker.

The role menu lets you try any standard or specialist outfield option on any outfield card. Each specialist always uses its mapped standard position. For instance, previewing a creative forward uses winger as the 20% component, regardless of the card’s usual position. Goalkeepers keep their separate model. Changing players restores the next player’s assigned role.

## Game reading

[See Busquets in the Brilliant design](../design/exports/rating-game-reading.png)

All 11 outfield players have 33 skills in each period. The three additions form one group. A goalkeeper still has six separate grades. For now the new group affects only the holding playmaker role. A weight of 0% means the grades are available for comparison and contribute no points in that role.

| Skill | What to look for | Share of group | Share of each blended period |
|---|---|---:|---:|
| Tactical intelligence | Does the player know when to turn, hold or release the ball? Judge the decision separately from pass accuracy. | 30% | 4.8% |
| Press resistance | Can the player keep possession while an opponent actively closes in? Check what happens after the first touch. | 40% | 6.4% |
| Spatial awareness | Does the player spot a gap early enough to offer support or cover a teammate? Assess the position before a pass or interception. | 30% | 4.8% |

Grade these from repeated examples in similar situations. One clean touch alone cannot justify three high grades. Give press resistance the largest share because the holding player often receives the ball with a defender closing in. The [FIFA Training Centre](https://www.fifatrainingcentre.com/en/resources-tools/football-language/in-possession/receiving-the-ball/receiving-pressure/index.php) distinguishes direct, indirect and absent pressure. The weights and grades here are our estimates. Coverage varies, especially for older matches.

### Review the scouting estimates

The first six rows show **2026/27 so far / 2025/26**. The last five show **career / peak**. The links help explain what to watch for. Some cover earlier seasons or different competitions. The numbers come from editorial judgment and small differences should be treated with caution. In particular, evidence of dribbling or accurate passing alone gives us limited information about press resistance.

| Player | Tactical intelligence | Press resistance | Spatial awareness | Playing context |
|---|---:|---:|---:|---|
| Erling Haaland | 87 / 86 | 79 / 78 | 96 / 96 | [Premier League · timing runs](https://www.premierleague.com/en/news/4106641) |
| Harry Kane | 94 / 94 | 89 / 90 | 95 / 96 | [Bundesliga · role analysis](https://www.bundesliga.com/en/bundesliga/news/harry-kane-bayern-munich-most-complete-striker-world-football-34493/) |
| Deniz Undav | 82 / 84 | 78 / 80 | 84 / 86 | [Bundesliga · link play](https://www.bundesliga.com/en/bundesliga/news/who-is-deniz-undav-stuttgart-striker-brighton-germany-euro2024-25442) |
| Lamine Yamal | 88 / 87 | 93 / 92 | 89 / 87 | [UEFA · wing play](https://www.uefa.com/uefaeuro/history/news/0291-1bde164db7c4-e4b2f7db6f83-1000--euro-2024-technical-report/) |
| Bukayo Saka | 88 / 87 | 89 / 88 | 89 / 88 | [Premier League · one-on-ones](https://www.premierleague.com/es/news/4177561) |
| Bruno Fernandes | 93 / 93 | 86 / 87 | 92 / 92 | [Premier League · midfield roles](https://www.premierleague.com/en/news/4272700) |
| Lionel Messi | 97 / 99 | 98 / 99 | 97 / 99 | [FIFA · timing and space](https://www.fifatrainingcentre.com/en/fifa-world-cup-2026/how-argentina-create-the-conditions-for-messi-to-thrive.php) |
| Xavi | 98 / 99 | 97 / 99 | 99 / 99 | [UEFA · passing and control](https://www.uefa.com/uefachampionsleague/news/0253-0d7f8b86005d-6ed24fe221d4-1000--masterclass-xavi-on-passing-and-control/) |
| Sergio Busquets | 98 / 99 | 98 / 99 | 98 / 99 | [UEFA · reading the game](https://www.uefa.com/uefachampionsleague/news/01f1-0e789a96945b-f026b8f324a1-1000--pique-on-the-men-who-make-barcelona-tick/) |
| Paolo Maldini | 97 / 99 | 85 / 88 | 97 / 99 | [Milan · defensive roles](https://www.acmilan.com/en/news/articles/history/2020-08-27/tbt-the-first-without-paolo) |
| Sergio Ramos | 88 / 92 | 83 / 87 | 91 / 94 | [UEFA · passing decisions (PDF)](https://es.uefa.com/MultimediaFiles/Download/uefaorg/General/02/49/98/04/2499804_DOWNLOAD.pdf#page=18) |

### How Busquets reaches 95

1. In the specialist score, set aside 20% for Game reading. Divide the remaining 80% in the original 40/30/20/10 ratio for defending, passing, ball control and physical ability. This leaves 32%, 24%, 16% and 8%.
2. For the specialist's defending score, use defensive awareness 35%, interceptions 30%, tackling 20% and marking 15%. For passing, use short passing 40%, vision 35% and long passing 25%. The standard CDM still uses equal shares within these two groups.
3. Combine 80% specialist and 20% CDM. Game reading now contributes 16% of each period. For an all-time card, career and peak together supply 85% of the total, so the three skills together account for **13.6%** of the final estimate. Passing contributes 23.4% of each period. Crossing still has a small effect through the CDM portion, worth 20% × 21% × 20% = 0.84% of the period. This is about 3.6% of the blended passing score.
4. Busquets has 98 in all three new career grades and 99 at his peak. His blended career score is 93.5193, his peak is 95.5964 and his longevity is 96. The 50/35/15 calculation produces **94.618385**, rounded once to **95**. The role breakdown explains the same result. Use either calculation once.

| Busquets comparison | Unrounded estimate shown to three decimals | Rounded |
|---|---:|---:|
| Standard defensive midfielder | 88.757 | 89 |
| Earlier holding playmaker proposal without Game reading | 94.225 | 94 |
| Holding playmaker with Game reading | 94.618 | 95 |

The three grades account for about 0.39 points of the change. Most of the difference comes from giving the job its own weights. This estimate sits close to the rounding boundary. Lowering all three new grades by one point in both periods would give 94.482385 and round to 94.

The [observational study by Lapresa and colleagues](https://revista-apunts.com/wp-content/uploads/2020/05/52-62-140-ENG.pdf) describes how Busquets used his first touch to switch play. [A later analysis of his decisions under pressure](https://www.theguardian.com/football/2025/nov/20/sergio-busquets-inter-miami-data-retirement) supports his career assessment. Late-career evidence alone cannot establish a grade for 2010/11–2012/13.

Maldini keeps his **92** at full-back. His hypothetical holding playmaker score of 94.177 is close to Busquets’s. [Milan describes his move from left-back to central defence](https://www.acmilan.com/en/news/articles/history/2020-08-27/tbt-the-first-without-paolo). The pilot only permits the holding playmaker assignment on a CDM card. A high preview cannot demonstrate that a player regularly performed that role. Compare several established holding midfielders before extending this formula.

## Evidence and judgment

The original column comes from the imported Auction catalog. It stays fixed if a Studio user edits a rating. The [review file](../backend/public/review.json) holds the two sets of skill estimates and the references for each player. The [model](../backend/public/rating-model.mjs) lists every skill in order and calculates each score. The review runs in the browser without editing the game, database or saved history.

The linked reports, league statistics and retrospectives inform our judgment. They do not publish these grades. A goal tally cannot tell us the exact quality of a first touch. Older players have fewer comparable individual statistics. Recent player pages can change as matches are played. Read the notes as a dated snapshot. Medium confidence means there is useful supporting evidence with gaps. Low confidence flags limited minutes, historical gaps or a provisional formula.

- **Erling Haaland.** Ten goals in 12 league appearances by 30 November followed a 27-goal season. Movement and finishing stand out. The passing and defensive estimates have less evidence. [Premier League · 2026/27](https://www.premierleague.com/en/news/4737300) · [Premier League · 2025/26](https://www.premierleague.com/en/news/4591856/haaland-wins-202526-premier-league-golden-boot-award) · [Premier League · technical analysis](https://www.premierleague.com/en/news/4438397/opta-analysis-of-erling-haaland-goalscoring-statistics-at-start-of-2025-26-season)
- **Harry Kane.** Kane drops into midfield to link play as well as finishing chances. The Bundesliga analysis of his passing against Dortmund illustrates why the deep-lying forward role fits. [Bundesliga · role analysis](https://www.bundesliga.com/en/bundesliga/news/harry-kane-bayern-munich-most-complete-striker-world-football-34493/) · [Bundesliga · 2026/27](https://www.bundesliga.com/en/player/harry-kane/) · [Bundesliga · 2025/26](https://www.bundesliga.com/en/bundesliga/news/top-scorers-2025-26-harry-kane-guirassy-schick-burkardt-kleindienst-32768/)
- **Deniz Undav.** Nineteen Bundesliga goals last season carry weight. One goal in the newer 12 appearances warrants caution. The sample is too short to conclude that his finishing ability has permanently declined. [Bundesliga · 2026/27](https://www.bundesliga.com/en/player/deniz-undav/) · [Bundesliga · 2025/26](https://www.bundesliga.com/en/bundesliga/news/deniz-undav-signs-contract-extension-stuttgart-germany-world-cup-37640)
- **Lamine Yamal.** Barcelona reported ten goals and ten assists after his first 12 club games, following 16 goals and 11 assists in the previous league season. Close control and creation are his strongest areas. The periods cover different competitions. [Barcelona · 2026/27](https://www.fcbarcelona.com/en/football/first-team/news/4596623/lamine-yamals-double-digits) · [Barcelona · 2025/26](https://www.fcbarcelona.com/en/football/first-team/news/4514485/-202526/featured)
- **Bukayo Saka.** League analysis counted 53 carries ending in a shot or chance created during 2025/26. The newer sample covers seven starts and 598 minutes, so this proposed increase needs a longer look. [Premier League · early 2026/27](https://www.premierleague.com/en/news/4719712) · [Premier League · 2025/26](https://www.premierleague.com/en/news/4650977/just-how-important-is-saka-to-arsenalx/) · [Statsbench · seven-match sample](https://blog.statsbench.com/premier-league/players/bukayo-saka/)
- **Bruno Fernandes.** His 21 assists in 2025/26 and 31 chances created in the November league update point to sustained creativity. Vision and delivery carry most of his value in this attacking midfield role. [Premier League · 2026/27](https://www.premierleague.com/en/news/4737173/who-has-the-most-assists-so-far-this-season) · [Premier League · 2025/26](https://www.premierleague.com/en/news/4591818)
- **Lionel Messi.** Messi scored 672 goals for Barcelona. In 2019/20 he also led La Liga in assists and successful dribbles. The creative forward role gives more weight to how he created chances for others. [Barcelona · creation and dribbling](https://www.fcbarcelona.com/en/news/1744580/leo-messi-best-dribbler-in-la-liga) · [Barcelona · career records](https://www.fcbarcelona.com/en/card/2214377/leo-messi) · [Barcelona · peak seasons](https://www.fcbarcelona.com/en/news/1125678/messi-scores-40-goals-for-the-fifth-consecutive-season)
- **Xavi.** Barcelona describes how Xavi dictated play with precise passing and close control across his 767 appearances. Those two skills carry the most weight in his midfield playmaker role. [Barcelona · playing style](https://www.fcbarcelona.com/en/football/barca-legends/players/4231987/xavi) · [Barcelona · appearances](https://www.fcbarcelona.com/en/news/2345219/xavi-hernandez-2021-present) · [UEFA · Spain at EURO 2008](https://www.uefa.com/uefaeuro/history/news/0253-0d7bf41f947c-89e2a774fb12-1000--xavi-emerges-as-euro-s-top-man/)
- **Sergio Busquets.** Busquets made 722 Barcelona appearances across 15 seasons. Piqué highlighted his reading of play and range of passing. These drive his grade. Less evidence survives for his peak speed. [Barcelona · player profile](https://www.fcbarcelona.com/en/news/3569210/sergio-busquets/amp) · [Barcelona · career retrospective](https://www.fcbarcelona.com/en/football/first-team/news/4369754/sergio-busquets-to-retire-at-the-end-of-the-season) · [UEFA · reading the game](https://www.uefa.com/uefachampionsleague/news/01f1-0e789a96945b-f026b8f324a1-1000--pique-on-the-men-who-make-barcelona-tick/)
- **Paolo Maldini.** Milan records 902 matches across 25 seasons. The modern full-back formula rewards attacking output. Switching to centre-back shows how much his defensive strengths matter. Early individual data is scarce. [Milan · career totals](https://www.acmilan.com/en/club/legends/player/paolo-maldini) · [UEFA · European career](https://www.uefa.com/uefachampionsleague/news/024e-0e99786bb0fa-6f7268847500-1000--100-club-paolo-maldini/) · [FIGC · international career](https://www.figc.it/en/fans/news/happy-birthday-to-paolo-maldini-an-icon-in-italian-and-world-football-f26l4cy2)
- **Sergio Ramos.** Real Madrid records 671 appearances over 16 seasons. Aerial ability earns high marks. Even with his scoring record, finishing adds no points at centre-back, where defending carries 40%. [Real Madrid · career record](https://www.realmadrid.com/en-US/the-club/history/football-legends/sergio-ramos-garcia?pid=1384791177940) · [UEFA · career analysis](https://www.uefa.com/news/0253-0d8209d37771-871328b415a6-1000--happy-birthday-sergio-ramos/)
- **Manuel Neuer.** Over 500 competitive games for Bayern and the 2014 World Cup inform his assessment. One-on-ones and distribution capture some of his sweeping. The goalkeeper weights are provisional. [Bayern · career profile](https://fcbayern.com/en/teams/first-team/manuel-neuer) · [FIFA · World Cup career](https://www.fifa.com/en/tournaments/mens/worldcup/articles/neuer-germany-world-cup-journey) · [Bundesliga · sweeping and distribution](https://www.bundesliga.com/en/bundesliga/news/manuel-neuer-goalkeeper-who-revolutionised-goalkeeping-bayern-munich-20065)

## Decisions before extending the pilot

- **Assignment check.** Choose a role from match evidence before looking at the score. The creative forward preview would also lift Yamal from 89 to 91, but his assigned pilot role remains winger.
- **Role fit.** Compare Maldini at full-back and centre-back. Consider how well a single set of full-back weights captures defensive specialists. Check Xavi’s 94 against other midfield playmakers.
- **Data coverage.** Revisit short samples, especially Saka and Undav. Check the same competition, minutes played and the date of each observation before treating a change as lasting. Agree on what evidence a card needs before publishing a new rating.
