import assert from "node:assert/strict";
import { describe, it } from "node:test";

// The builder is tested on small fixtures through its own module, so these checks run on their
// own; soccerPools.test.ts runs the same rules over the shipped datasets.
import {
  ArtMatch,
  AUCTION_EDITORIAL,
  buildSoccerPoolPack,
  clubKey,
  clubsOfCard,
  createArtIndex,
  displayClubFor,
  findArtCard,
  findRatingCard,
  foldName,
  inferClubLeagues,
  isUsablePlayer,
  PoolEra,
  sharesClub,
  slugOfName,
  type ArtSources,
} from "../soccerPools/builder";
import { getSoccerPool, SOCCER_POOLS_DATE, type SoccerPool } from "../soccerPools/pools";
import type { SoccerPlayer } from "../soccerPools/types";
import { RatingSource, TopicId, type CatalogCard, type ContentPack } from "../types";

const pool = (id: string): SoccerPool => {
  const found = getSoccerPool(id);
  assert.ok(found, id);
  return found;
};

const card = (
  name: string,
  subtitle: string,
  position: string,
  host = "img.example"
): CatalogCard => ({
  id: `fixture--${slugOfName(name)}`,
  name,
  subtitle,
  note: "Fixture note.",
  position,
  rating: 80,
  ratingBasis: "editorial",
  ratingSource: RatingSource.Editorial,
  accentColor: "#123456",
  image: { uri: `https://${host}/${slugOfName(name)}.png`, host, credit: `Hosted by ${host}` },
  side: null,
  sourceIndex: 0,
});

const player = (
  name: string,
  club: string,
  position: SoccerPlayer["position"],
  pools: SoccerPlayer["pools"],
  rating = 80,
  extra: Partial<SoccerPlayer> = {}
): SoccerPlayer => ({ name, club, position, rating, pools, ...extra });

const CURRENT_ART = createArtIndex([
  card("Martin Ødegaard", "Arsenal · MID", "mid"),
  card("Ederson", "Fenerbahçe · GK", "gk"),
  card("Rodri", "Manchester City · MID", "mid"),
  card("Manuel Neuer", "Bayern Munich · GK", "gk"),
]);
const ALLTIME_ART = createArtIndex([
  card("Kaká", "São Paulo · Milan · Real Madrid, 2001-17", "mid"),
  card("Paolo Maldini", "AC Milan, 1984-2009", "fb"),
]);
const CURRENT_SOURCES: ArtSources = { sameEra: CURRENT_ART, otherEra: ALLTIME_ART };
const ALLTIME_SOURCES: ArtSources = { sameEra: ALLTIME_ART, otherEra: CURRENT_ART };

const ATTACKERS: ContentPack = {
  id: "soccer-attackers-current",
  version: "2026-11-24.1",
  topic: TopicId.Sports,
  title: "Attackers",
  subtitle: "Soccer · Current players",
  noun: "attackers",
  ratingLabel: "Licensed rating label",
  budget: 20,
  slots: [{ id: "attacker", count: 5, accepts: ["st", "w"] }],
  cards: [],
  provenance: {
    publisher: "Licensed game catalog",
    siteUrl: "",
    dataUrl: "",
    poolPath: "soccer.st.current + soccer.w.current",
    siteMode: "Soccer › Attackers › Current players",
    snapshotDate: "2026-11-24",
    selection: "Fixture.",
    sourceEntryCount: 0,
    ratingMethod: "Fixture.",
    permission: "Fixture.",
  },
};

describe("soccer pool names", () => {
  it("fold accents by hand so ids and matches agree on every engine", () => {
    assert.equal(foldName("Martin Ødegaard"), "martin odegaard");
    assert.equal(foldName("Kenan Yıldız"), "kenan yildiz");
    assert.equal(foldName("İlkay Gündoğan"), "ilkay gundogan");
    assert.equal(foldName("Rasmus Højlund"), "rasmus hojlund");
    assert.equal(foldName("Samuel Eto'o"), "samuel eto o");
    assert.equal(foldName("  Thomas   MÜLLER "), "thomas muller");
    assert.equal(foldName("Franz Beckenbauer"), "franz beckenbauer");
    assert.equal(foldName("Łukasz Piszczek"), "lukasz piszczek");
    assert.equal(slugOfName("Kylian Mbappé"), "kylian-mbappe");
    assert.equal(slugOfName("Alexander Sørloth"), "alexander-sorloth");
  });

  it("skip entries the contract does not allow instead of guessing", () => {
    const good = player("Erling Haaland", "Manchester City", "st", ["manchester"]);
    assert.ok(isUsablePlayer(good));
    for (const bad of [
      { ...good, rating: 39 },
      { ...good, rating: 100 },
      { ...good, rating: 80.5 },
      { ...good, rating: Number.NaN },
      { ...good, name: " ' " },
      { ...good, club: "  " },
      { ...good, position: "lw" as SoccerPlayer["position"] },
      { ...good, pools: undefined as unknown as SoccerPlayer["pools"] },
    ]) {
      assert.equal(isUsablePlayer(bad), false, JSON.stringify(bad));
    }
  });
});

describe("soccer pool photos", () => {
  it("reuse a full-name match from the same era, accents ignored", () => {
    const match = findArtCard(
      player("Martin Odegaard", "Arsenal", "mid", ["premier-league"]),
      CURRENT_SOURCES
    );
    assert.equal(match?.card.name, "Martin Ødegaard");
    assert.equal(match?.match, ArtMatch.Name);
  });

  it("need the clubs to agree for one-word names, so two Edersons never share a face", () => {
    const keeper = findArtCard(player("Ederson", "Fenerbahçe", "gk", ["germany"]), CURRENT_SOURCES);
    assert.equal(keeper?.match, ArtMatch.NameAndClub);
    assert.equal(
      findArtCard(player("Ederson", "Atalanta", "mid", ["serie-a"]), CURRENT_SOURCES),
      null
    );
    assert.equal(
      findArtCard(player("Rodri", "Manchester City", "mid", ["manchester"]), CURRENT_SOURCES)?.card
        .name,
      "Rodri"
    );
  });

  it("cross eras only when the clubs agree, and honour an explicit imageKey", () => {
    const legend = player("Manuel Neuer", "Bayern Munich", "gk", ["bundesliga", "germany"]);
    assert.equal(findArtCard(legend, ALLTIME_SOURCES)?.match, ArtMatch.NameAndClub);
    assert.equal(findArtCard({ ...legend, club: "Schalke 04" }, ALLTIME_SOURCES), null);
    const keyed = player("Ricardo Kaká", "AC Milan / Real Madrid", "mid", ["milan"], 90, {
      imageKey: "Kaká",
    });
    assert.equal(findArtCard(keyed, CURRENT_SOURCES)?.match, ArtMatch.ImageKey);
    assert.equal(findArtCard({ ...keyed, imageKey: undefined }, CURRENT_SOURCES), null);
  });

  it("leave an ambiguous spelling drawn rather than pick one of two cards", () => {
    const twins = createArtIndex([
      card("José Sá", "Wolves · GK", "gk"),
      card("Jose Sa", "Other · GK", "gk"),
    ]);
    const sources = { sameEra: twins, otherEra: createArtIndex([]) };
    assert.equal(
      findArtCard(player("José Sá", "Wolves", "gk", ["premier-league"]), sources)?.card.subtitle,
      "Wolves · GK"
    );
    assert.equal(findArtCard(player("Jose Sá", "Wolves", "gk", ["premier-league"]), sources), null);
  });
});

describe("soccer pool photo clubs", () => {
  const cardClubs = (subtitle: string) => clubsOfCard(card("Fixture", subtitle, "mid"));
  const sameClub = (club: string, subtitle: string) =>
    sharesClub(player("Danilo", club, "gk", []), card("Danilo", subtitle, "gk"));

  it("read every club of both XI subtitle formats, without positions, years or 'and more'", () => {
    assert.deepEqual(cardClubs("Liverpool · GK"), ["Liverpool"]);
    assert.deepEqual(cardClubs("Brighton & Hove Albion · GK"), ["Brighton & Hove Albion"]);
    assert.deepEqual(cardClubs("São Paulo · Milan · Real Madrid, 2001-17"), [
      "São Paulo",
      "Milan",
      "Real Madrid",
    ]);
    assert.deepEqual(cardClubs("Napoli · Juventus and more, 1961-83"), ["Napoli", "Juventus"]);
    assert.deepEqual(cardClubs("Schalke · Bayern Munich, 2005-present"), [
      "Schalke",
      "Bayern Munich",
    ]);
  });

  it("give each club one key, through its complete name or a deliberate alias only", () => {
    assert.equal(clubKey("Atletico Madrid"), clubKey("Atlético Madrid"));
    assert.equal(clubKey("Man Utd"), clubKey("Manchester United"));
    assert.equal(clubKey("Inter"), clubKey("Inter Milan"));
    assert.equal(clubKey("Milan"), clubKey("AC Milan"));
    assert.equal(clubKey("PSG"), clubKey("Paris Saint-Germain"));
    assert.notEqual(clubKey("Inter Miami"), clubKey("Inter Milan"));
    for (const shortForm of ["United", "Madrid", "Real", "City", "Sporting"]) {
      assert.equal(clubKey(shortForm), foldName(shortForm), `${shortForm} can mean several clubs`);
    }
  });

  // Different clubs that share a word, a bare "United" or "Madrid", or no club at all.
  const DIFFERENT_CLUBS: readonly (readonly [string, string])[] = [
    ["Manchester City", "Manchester United · GK"],
    ["Inter Milan", "AC Milan · ST"],
    ["Real Madrid", "Atlético Madrid · GK"],
    ["Inter Miami", "Inter Milan · CB"],
    ["Inter Milan", "São Paulo · Milan · Real Madrid, 2001-17"],
    ["Atlético Madrid", "Benfica · Madrid · United · PSG · Juventus and more, 2005-present"],
    ["Manchester United", "Montpellier · Barcelona · United and more, 1983-2003"],
    ["Free agent", "Free agent · ST"],
  ];

  it("never take a shared word for the same club", () => {
    for (const [club, subtitle] of DIFFERENT_CLUBS) {
      assert.equal(sameClub(club, subtitle), false, `${club} vs ${subtitle}`);
    }
  });

  // Genuine careers, written in full or through a deliberate alias on either side.
  const SAME_CLUB: readonly (readonly [string, string])[] = [
    ["Manchester United", "Manchester United · GK"],
    ["Manchester City / Manchester United", "Manchester United · GK"],
    ["Atletico Madrid", "Atlético Madrid · GK"],
    ["AC Milan / Real Madrid", "São Paulo · Milan · Real Madrid, 2001-17"],
    ["Inter Milan / Real Madrid", "Barcelona · Inter · Real Madrid and more, 1993-2011"],
    ["Paris Saint-Germain", "Milan · PSG · Manchester City, 2015-present"],
    ["Bayern Munich", "Kaiserslautern · Bayern · Inter, 1980-98"],
    ["Schalke 04 / Bayern Munich", "Schalke · Bayern Munich, 2005-present"],
    ["Borussia Dortmund", "Dortmund and more, 1985-98"],
    ["Man Utd", "Manchester United · ST"],
    ["Tottenham", "Tottenham Hotspur · W"],
    ["Inter Miami", "Barcelona · Inter Miami, 2008-25"],
  ];

  it("still match genuine career lines", () => {
    for (const [club, subtitle] of SAME_CLUB) {
      assert.equal(sameClub(club, subtitle), true, `${club} vs ${subtitle}`);
    }
  });

  it("leave a one-word name drawn unless its card names the very same club", () => {
    const xi = createArtIndex([
      card("Onana", "Manchester United · GK", "gk"),
      card("Giroud", "AC Milan · ST", "st"),
      card("Oblak", "Atlético Madrid · GK", "gk"),
    ]);
    const sources: ArtSources = { sameEra: xi, otherEra: createArtIndex([]) };
    assert.equal(
      findArtCard(player("Onana", "Manchester City", "gk", ["manchester"]), sources),
      null
    );
    assert.equal(findArtCard(player("Giroud", "Inter Milan", "st", ["milan"]), sources), null);
    assert.equal(findArtCard(player("Oblak", "Real Madrid", "gk", ["la-liga"]), sources), null);
    assert.equal(
      findArtCard(player("Onana", "Manchester United", "gk", ["manchester"]), sources)?.match,
      ArtMatch.NameAndClub
    );
    assert.equal(
      findArtCard(player("Giroud", "Milan", "st", ["milan"]), sources)?.card.subtitle,
      "AC Milan · ST"
    );
    assert.equal(
      findArtCard(player("Oblak", "Atletico Madrid", "gk", ["la-liga"]), sources)?.card.subtitle,
      "Atlético Madrid · GK"
    );
  });

  it("cross eras only onto the very same club", () => {
    const legends: ArtSources = {
      sameEra: createArtIndex([]),
      otherEra: createArtIndex([card("Jan Oblak", "Atlético Madrid · GK", "gk")]),
    };
    assert.equal(findArtCard(player("Jan Oblak", "Real Madrid", "gk", ["la-liga"]), legends), null);
    assert.equal(
      findArtCard(player("Jan Oblak", "Atlético Madrid", "gk", ["la-liga"]), legends)?.match,
      ArtMatch.NameAndClub
    );
    // Current players reaching back to a legend's career line, and a legend in its own era.
    assert.equal(
      findArtCard(player("Kaká", "Inter Milan", "mid", ["milan"]), CURRENT_SOURCES),
      null
    );
    assert.equal(
      findArtCard(player("Kaká", "Atlético Madrid", "mid", ["la-liga"]), CURRENT_SOURCES),
      null
    );
    assert.equal(
      findArtCard(player("Kaká", "AC Milan", "mid", ["milan"]), CURRENT_SOURCES)?.match,
      ArtMatch.NameAndClub
    );
    assert.equal(
      findArtCard(player("Kaká", "Real Madrid", "mid", ["la-liga"]), ALLTIME_SOURCES)?.match,
      ArtMatch.NameAndClub
    );
  });
});

describe("soccer pool rating credit", () => {
  it("come from the same player's same-era card at exactly the same rating", () => {
    const odegaard = player("Martin Odegaard", "Arsenal", "mid", ["premier-league"], 80);
    assert.equal(findRatingCard(odegaard, CURRENT_ART)?.name, "Martin Ødegaard");
    assert.equal(findRatingCard({ ...odegaard, rating: 81 }, CURRENT_ART), null, "changed rating");
    const maldini = player("Paolo Maldini", "AC Milan", "fb", ["milan", "serie-a"], 80);
    assert.equal(findRatingCard(maldini, ALLTIME_ART)?.name, "Paolo Maldini");
    const drawn = createArtIndex([
      { ...card("Kobbie Mainoo", "Manchester United · MID", "mid"), image: null },
    ]);
    assert.equal(
      findRatingCard(player("Kobbie Mainoo", "Manchester United", "mid", ["manchester"]), drawn)
        ?.name,
      "Kobbie Mainoo",
      "no photo needed"
    );
  });

  it("keep the photo rules for who is who, and never take the other era's number", () => {
    assert.equal(
      findRatingCard(player("Ederson", "Atalanta", "mid", ["serie-a"]), CURRENT_ART),
      null,
      "another Ederson"
    );
    assert.equal(
      findRatingCard(player("Ederson", "Fenerbahçe", "gk", ["germany"]), CURRENT_ART)?.name,
      "Ederson"
    );
    // Neuer the legend may wear his current card's photo, but not its rating.
    const legend = player("Manuel Neuer", "Bayern Munich", "gk", ["bundesliga", "germany"]);
    assert.equal(findArtCard(legend, ALLTIME_SOURCES)?.card.name, "Manuel Neuer");
    assert.equal(findRatingCard(legend, ALLTIME_SOURCES.sameEra), null);
    const kaka = player("Kaká", "AC Milan", "mid", ["milan"]);
    assert.equal(findArtCard(kaka, CURRENT_SOURCES)?.card.name, "Kaká");
    assert.equal(findRatingCard(kaka, CURRENT_SOURCES.sameEra), null);
  });
});

describe("soccer pool clubs", () => {
  const players = [
    player("Joshua Kimmich", "Bayern Munich", "mid", ["bundesliga", "germany"]),
    player("Pedri", "Barcelona", "mid", ["la-liga", "clasico"]),
    player("Toni Kroos", "Bayern Munich / Real Madrid", "mid", [
      "bundesliga",
      "la-liga",
      "clasico",
      "germany",
    ]),
    player("Andrea Pirlo", "AC Milan / Juventus", "mid", ["serie-a", "milan"]),
    player("Gianluigi Buffon", "Parma / Juventus", "gk", ["serie-a"]),
  ];
  const leagues = inferClubLeagues(players);

  it("learn club leagues from one-club players and the rivalries", () => {
    assert.equal(leagues.get("bayern munich"), "bundesliga");
    assert.equal(leagues.get("barcelona"), "la-liga");
    assert.equal(leagues.get("real madrid"), "la-liga");
    assert.equal(leagues.get("inter milan"), "serie-a");
    assert.equal(leagues.has("juventus"), false, "never guessed");
  });

  it("show only the clubs that put a career in this pool", () => {
    const kroos = players[2];
    assert.equal(displayClubFor(kroos, pool("clasico"), leagues), "Real Madrid");
    assert.equal(displayClubFor(kroos, pool("bundesliga"), leagues), "Bayern Munich");
    assert.equal(displayClubFor(kroos, pool("la-liga"), leagues), "Real Madrid");
    assert.equal(displayClubFor(kroos, pool("germany"), leagues), "Bayern Munich / Real Madrid");
    assert.equal(displayClubFor(players[3], pool("milan"), leagues), "AC Milan");
    // Only clubs known to be in the league are named; with none known the whole line stays.
    assert.equal(displayClubFor(players[3], pool("serie-a"), leagues), "AC Milan");
    assert.equal(displayClubFor(players[4], pool("serie-a"), leagues), "Parma / Juventus");
  });
});

describe("soccer pool packs", () => {
  const dataset: SoccerPlayer[] = [
    player("Erling Haaland", "Manchester City", "st", ["manchester", "premier-league"], 95, {
      note: "  Goals by the bucket.  ",
    }),
    player("Rodri", "Manchester City", "mid", ["manchester", "premier-league"], 90),
    player("Bruno Fernandes", "Manchester United", "mid", ["manchester", "premier-league"], 86),
    player("Phil Foden", "Manchester City", "w", ["manchester", "premier-league"], 87),
    player("Erling  HAALAND", "Manchester City", "st", ["manchester"], 70),
    player("Bad Rating", "Manchester United", "st", ["manchester"], 120),
    player("Bukayo Saka", "Arsenal", "w", ["premier-league"], 89),
    player("Amad Diallo", "Manchester United", "w", ["manchester", "premier-league"], 82),
  ];
  const build = (players = dataset, era = PoolEra.Current) =>
    buildSoccerPoolPack({
      pool: pool("manchester"),
      base: ATTACKERS,
      packId: "soccer-pool-manchester-attackers-current",
      era,
      players,
      art: era === PoolEra.Current ? CURRENT_SOURCES : ALLTIME_SOURCES,
      clubLeagues: inferClubLeagues(players),
    });

  it("hold only usable pool members the mode can seat, each once", () => {
    const pack = build();
    assert.deepEqual(
      pack.cards.map((entry) => entry.name),
      ["Erling Haaland", "Phil Foden", "Amad Diallo"]
    );
    assert.deepEqual(
      pack.cards.map((entry) => entry.sourceIndex),
      [0, 3, 7],
      "indexes point into the whole dataset"
    );
    assert.equal(new Set(pack.cards.map((entry) => entry.id)).size, pack.cards.length);
    assert.ok(pack.cards.every((entry) => entry.id.startsWith(`${pack.id}--`)));
    assert.equal(
      pack.provenance.selection,
      "Manchester City & Manchester United: 3 attackers out of 5 in the pool."
    );
  });

  it("are Auction editorial cards when no same-era card has the same rating", () => {
    const pack = build();
    const [haaland] = pack.cards;
    assert.equal(haaland.subtitle, "Manchester City · ST");
    assert.equal(haaland.note, "Goals by the bucket.");
    assert.equal(haaland.rating, 95);
    assert.equal(haaland.ratingBasis, AUCTION_EDITORIAL);
    assert.equal(haaland.ratingSource, RatingSource.Editorial);
    assert.equal(haaland.accentColor, null);
    assert.equal(pack.cards[1].note, "", "a missing note stays empty");
    assert.equal(pack.provenance.publisher, AUCTION_EDITORIAL);
    assert.equal(pack.provenance.siteUrl, "");
    assert.equal(pack.provenance.dataUrl, "");
    assert.equal(pack.provenance.snapshotDate, SOCCER_POOLS_DATE);
    assert.match(pack.provenance.ratingMethod, /Auction editorial/);
    assert.doesNotMatch(
      pack.provenance.ratingMethod,
      /\d/,
      "no numbers that could hint at ratings"
    );
    assert.notEqual(pack.ratingLabel, ATTACKERS.ratingLabel);
    const legends = build(dataset, PoolEra.AllTime);
    assert.equal(legends.cards[0].subtitle, "Manchester City");
    assert.equal(legends.cards[0].ratingBasis, `${AUCTION_EDITORIAL} · career`);
  });

  it("keep the mode's rules and name the pool and era in the subtitle", () => {
    const pack = build();
    assert.equal(pack.title, "Attackers");
    assert.equal(pack.subtitle, "Manchester derby · Current players");
    assert.equal(pack.noun, "attackers");
    assert.equal(pack.budget, 20);
    assert.equal(pack.topic, TopicId.Sports);
    assert.deepEqual(pack.slots, ATTACKERS.slots);
    assert.notEqual(pack.slots, ATTACKERS.slots, "a copy, so nothing can edit the shipped mode");
    assert.equal(build(dataset, PoolEra.AllTime).subtitle, "Manchester derby · All-time greats");
  });

  it("reuse a matching photo with its credit and draw the rest", () => {
    const art = createArtIndex([card("Phil Foden", "Manchester City · W", "w", "photos.example")]);
    const pack = buildSoccerPoolPack({
      pool: pool("manchester"),
      base: ATTACKERS,
      packId: "soccer-pool-manchester-attackers-current",
      era: PoolEra.Current,
      players: dataset,
      art: { sameEra: art, otherEra: createArtIndex([]) },
      clubLeagues: new Map(),
    });
    const foden = pack.cards.find((entry) => entry.name === "Phil Foden");
    assert.deepEqual(foden?.image, {
      uri: "https://photos.example/phil-foden.png",
      host: "photos.example",
      credit: "Hosted by photos.example",
    });
    assert.equal(pack.cards.find((entry) => entry.name === "Amad Diallo")?.image, null);
  });

  it("keep the same-era basis and source of an unchanged rating, and credit the rest fresh", () => {
    const sameEra = createArtIndex([
      {
        ...card("Erling Haaland", "Manchester City · ST", "st"),
        rating: 95,
        ratingBasis: "Fixture league: goals per 90",
        ratingSource: RatingSource.PublishedMetric,
      },
      { ...card("Phil Foden", "Manchester City · W", "w"), rating: 84 },
      {
        ...card("Omar Marmoush", "Manchester City · ST", "st"),
        rating: 81,
        ratingBasis: "editorial · fixture season",
        image: null,
      },
    ]);
    const otherEra = createArtIndex([
      {
        ...card("Amad Diallo", "Manchester United, 2021-26", "w", "legends.example"),
        rating: 82,
        ratingBasis: "editorial · career",
      },
    ]);
    const pack = buildSoccerPoolPack({
      pool: pool("manchester"),
      base: ATTACKERS,
      packId: "soccer-pool-manchester-attackers-current",
      era: PoolEra.Current,
      players: [
        player("Erling Haaland", "Manchester City", "st", ["manchester"], 95),
        player("Phil Foden", "Manchester City", "w", ["manchester"], 87),
        player("Omar Marmoush", "Manchester City", "st", ["manchester"], 81),
        player("Amad Diallo", "Manchester United", "w", ["manchester"], 82),
        player("Bryan Mbeumo", "Manchester United", "w", ["manchester"], 84),
      ],
      art: { sameEra, otherEra },
      clubLeagues: new Map(),
    });
    const credit = (name: string) => {
      const found = pack.cards.find((entry) => entry.name === name);
      assert.ok(found, name);
      return [found.rating, found.ratingBasis, found.ratingSource, found.image?.host ?? null];
    };
    const fresh = [AUCTION_EDITORIAL, RatingSource.Editorial];
    assert.deepEqual(credit("Erling Haaland"), [
      95,
      "Fixture league: goals per 90",
      RatingSource.PublishedMetric,
      "img.example",
    ]);
    assert.deepEqual(
      credit("Omar Marmoush"),
      [81, "editorial · fixture season", RatingSource.Editorial, null],
      "credited without a photo"
    );
    assert.deepEqual(
      credit("Phil Foden"),
      [87, ...fresh, "img.example"],
      "a changed rating keeps only the photo"
    );
    assert.deepEqual(
      credit("Amad Diallo"),
      [82, ...fresh, "legends.example"],
      "the other era lends a photo, never a rating"
    );
    assert.deepEqual(credit("Bryan Mbeumo"), [84, ...fresh, null]);
  });

  it("explain mixed credit in plain words, with no numbers before the reveal", () => {
    for (const era of [PoolEra.Current, PoolEra.AllTime]) {
      const { provenance } = build(dataset, era);
      assert.match(provenance.ratingMethod, /same as on their All players card/);
      assert.match(provenance.ratingMethod, /Every other rating is Auction editorial/);
      assert.doesNotMatch(provenance.ratingMethod, /\d/);
      for (const text of [provenance.ratingMethod, provenance.permission]) {
        assert.doesNotMatch(text, /set by hand|not those of/, text);
      }
    }
  });

  it("version by what play depends on, so saves survive note edits but not rating edits", () => {
    const pack = build();
    assert.equal(build().version, pack.version, "deterministic");
    assert.match(pack.version, new RegExp(`^${SOCCER_POOLS_DATE}\\.[0-9a-z]+$`));
    const renoted = dataset.map((entry) => ({ ...entry, note: "Edited." }));
    assert.equal(build(renoted).version, pack.version);
    const rerated = dataset.map((entry, index) => (index === 0 ? { ...entry, rating: 94 } : entry));
    assert.notEqual(build(rerated).version, pack.version);
  });
});
