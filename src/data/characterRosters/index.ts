// Character rosters: Marvel, DC, Attack on Titan and Mortal Kombat, in full, by side and, for the
// comics, by team shape. Every roster is built from its own id ("roster-marvel-heroes--duelist")
// and never joins PACKS, so pack lists, dailies, the Library and the catalog summary stay as they
// were while a saved draft or history entry of a roster still resolves after a cold start.
//
// A character is one card everywhere: the same id, name, text and rating in every roster of one
// scoring. The two Attack on Titan scorings share ids but never a table. Only what `toPublicCard`
// lets through is seen while bidding, so nothing below puts a role, count or rank in a card's text.
//
// catalog.ts resolves rosters through this module, so no import below may lead back to catalog.ts,
// directly or through a barrel: that would create an import cycle.
import { hashString, MIN_SEATS, type SlotRule } from "engine";

import type { Fact, RatingProfile } from "../enrichment/types";
import { maxSeatsForPack } from "../packRules";
import { foldName } from "../soccerPools/builder";
import { RatingSource, TopicId, type CatalogCard, type ContentPack } from "../types";
import { DC_ROWS, FIGHTER_ROWS, MARVEL_ROWS, SQUAD_ROWS, TITAN_ROWS } from "./entries";
import { COMICS_ROLE_ORDER, COMICS_ROLES, TEAM_POSITIONS } from "./roles";
import { gradeComics, gradeSquad, type RosterGrade } from "./scoring";
import {
  RosterScoring,
  type ComicsRoleId,
  type ComicsRow,
  type ComicsSide,
  type RosterChoice,
  type RosterGroup,
  type RosterShape,
  type RosterShapeChoice,
  type RosterWorld,
  type RosterWorldId,
  type TitanSide,
} from "./types";

/** Day the rosters were scored. Stamped on every roster version. */
export const CHARACTER_ROSTERS_DATE = "2026-12-22";

/** Every roster pack id starts with this, and no other pack id does. */
const ROSTER_PREFIX = "roster-";
/** Between a roster and its team shape. World and side slugs never contain it. */
const SHAPE_SEPARATOR = "--";
/** The position of every card in a roster without separate spots, as in the other casts. */
const CHARACTER_POSITION = "character";
const BUDGET = 20;
const PICKS = 5;

type RosterSide = Exclude<ComicsSide | TitanSide, "other">;

interface ScoringCopy {
  name: string;
  /** Under the title in setup, history and share text, so a score is never mistaken for power. */
  subtitle: string;
  ratingLabel: string;
  note: string;
  method: string;
  /** Day the numbers behind the scores were compiled. */
  sourceDate: string;
  ratingSource: RatingSource;
}

const SCORING: Record<RosterScoring, ScoringCopy> = {
  [RosterScoring.TeamAbility]: {
    name: "Team ability",
    subtitle: "Team ability, weighted by role",
    ratingLabel: "Six power stats weighted by role, plus a specialty",
    note: "Six published power stats, weighted by each character's role, plus a specialty that needs two of them together. Marvel and DC share this scale.",
    method:
      "Six published power stats (intelligence, strength, speed, durability, power and combat) each become a grade from 40 to 99. The curve rewards the top: 50 becomes 62, 80 becomes 82 and 100 becomes 99. The character's role weights those grades for 80% of the score. The role's specialty is the other 20%: it counts the lower of two key grades, so both have to be strong. The total is rounded once. Roles and weights are Auction's editorial calls. A score is the same in every roster, and fame adds nothing.",
    sourceDate: "2020-08-26",
    ratingSource: RatingSource.Editorial,
  },
  [RosterScoring.FanFavorites]: {
    name: "Fan favorites",
    subtitle: "Fan favorites, not power",
    ratingLabel: "How many fans picked them as a favorite",
    note: "Scored by how many fans picked each character as a favorite. It measures popularity, not power.",
    method:
      "Each score comes from the number of fans who had picked the character as a favorite, on a logarithmic scale from 40 to 99 with the most picked at 99. It says how loved a character is, not how strong.",
    sourceDate: "2026-12-22",
    ratingSource: RatingSource.PublishedMetric,
  },
  [RosterScoring.SquadSkills]: {
    name: "Squad skills",
    subtitle: "Squad skills, weighted by role",
    ratingLabel: "Four squad skills weighted by role, plus a specialty",
    note: "Combat, initiative, wits and teamwork, weighted by squad role. A separate scale from fan favorites, so the two never mix.",
    method:
      "Combat, initiative, wits and teamwork each become a grade from 40 to 99, read against 11, the highest skill supplied. The character's squad role weights those grades for 80% of the score. The role's specialty is the other 20%: it counts the lower of two key grades, so both have to be strong. The total is rounded once. Roles and weights are Auction's editorial calls. Only characters with all four skills are here, because a missing skill is never guessed.",
    sourceDate: "2026-12-22",
    ratingSource: RatingSource.Editorial,
  },
  [RosterScoring.CriticRanking]: {
    name: "Critic ranking",
    subtitle: "Critic ranking, not power",
    ratingLabel: "One critic's ranking of all 77 fighters",
    note: "Scored by one critic's ranking of all 77 fighters. It is an opinion, not a power rating.",
    method:
      "One published ranking puts all 77 fighters in order. First place becomes 99 and last place 40, with equal steps between them, rounded, so some neighbors tie. It is one critic's opinion, not a measure of power.",
    sourceDate: "2023-10-10",
    ratingSource: RatingSource.PublishedMetric,
  },
};

const PERMISSION =
  "Names, editions and numbers as supplied for Auction. Portraits are not part of them: a card is drawn unless this build includes a portrait cleared for it.";

/** One character in one scoring. */
interface Member {
  card: CatalogCard;
  side: RosterSide | null;
  role: ComicsRoleId | null;
  /** Weighted scorings only: what the rating sheet shows after the reveal. */
  grade: RosterGrade | null;
  originalRating: number;
  originalBasis: string;
  facts: Fact[];
  source: string;
}

const once = <T>(build: () => T): (() => T) => {
  let built: { value: T } | null = null;
  return () => (built ??= { value: build() }).value;
};

/** "40427" -> "40,427", without depending on Intl. */
const groupDigits = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const cardOf = (
  scoring: RosterScoring,
  key: string,
  series: string,
  [name, edition]: readonly [string, string],
  sourceIndex: number,
  rated: { rating: number; basis: string; side: CatalogCard["side"] }
): CatalogCard => ({
  id: `roster--${key}`,
  name,
  subtitle: series,
  note: `Edition: ${edition}.`,
  position: CHARACTER_POSITION,
  rating: rated.rating,
  ratingBasis: rated.basis,
  ratingSource: SCORING[scoring].ratingSource,
  accentColor: null,
  image: null,
  side: rated.side,
  sourceIndex,
});

const publishedSide = (side: ComicsSide): CatalogCard["side"] => (side === "neutral" ? null : side);

const SIDE_FACTS: Record<ComicsSide, string> = {
  hero: "Hero",
  villain: "Villain",
  neutral: "Neutral",
};

const comicsMembers = (series: string, rows: readonly ComicsRow[]): Member[] =>
  rows.map(([key, name, edition, side, role, original, , stats], index) => {
    const grade = gradeComics(role, stats);
    return {
      card: cardOf(RosterScoring.TeamAbility, key, series, [name, edition], index, {
        rating: grade.rating,
        basis: grade.basis,
        side: publishedSide(side),
      }),
      side,
      role,
      grade,
      originalRating: original,
      originalBasis: "Plain average of the six published power stats, 0 to 100",
      facts: [
        { label: "Publisher", value: series },
        { label: "Edition", value: edition },
        { label: "Side", value: SIDE_FACTS[side] },
        { label: "Specialty", value: grade.specialty.name },
      ],
      source:
        "Six published power stats, as supplied for this roster. Auction editorial chose the role, its weights and its specialty.",
    };
  });

const TITAN_SERIES = "Attack on Titan";

const MARVEL = once(() => comicsMembers("Marvel Comics", MARVEL_ROWS));
const DC = once(() => comicsMembers("DC Comics", DC_ROWS));

/** Both comics casts in one name order, so the order says nothing about publisher or rating. */
const COMICS = once(() =>
  [...MARVEL(), ...DC()]
    .map((member) => ({ member, name: foldName(member.card.name) }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map(({ member }) => member)
);

const unweighted = { role: null, grade: null, originalRating: 0, originalBasis: "", source: "" };

/** Sides stay out of the cards: for this cast they give the story away. */
const TITANS = once(() =>
  TITAN_ROWS.map(([key, name, edition, side, favorites, rating], index): Member => ({
    ...unweighted,
    card: cardOf(RosterScoring.FanFavorites, key, TITAN_SERIES, [name, edition], index, {
      rating,
      basis: `Fan favorites: picked by ${groupDigits(favorites)} fans, on a logarithmic 40–99 scale`,
      side: null,
    }),
    side: side === "other" ? null : side,
    facts: [],
  }))
);

const SQUAD = once(() => {
  const identities = new Map(TITAN_ROWS.map((row) => [row[0], row]));
  return SQUAD_ROWS.flatMap(([key, role, roleScore, skills], index): Member[] => {
    const identity = identities.get(key);
    if (!identity) return [];
    const [, name, edition] = identity;
    const grade = gradeSquad(role, skills);
    return [
      {
        card: cardOf(RosterScoring.SquadSkills, key, TITAN_SERIES, [name, edition], index, {
          rating: grade.rating,
          basis: grade.basis,
          side: null,
        }),
        side: null,
        role: null,
        grade,
        originalRating: roleScore,
        originalBasis: "The same four skills and role weights, before the specialty was added",
        facts: [
          { label: "Edition", value: edition },
          { label: "Specialty", value: grade.specialty.name },
        ],
        source:
          "Four squad skills, as supplied for this roster. Their guidebook pages have not been checked yet. Auction editorial chose the role, its weights and its specialty.",
      },
    ];
  });
});

const FIGHTERS = once(() =>
  FIGHTER_ROWS.map(([key, name, edition, side, rank, rating], index): Member => ({
    ...unweighted,
    card: cardOf(RosterScoring.CriticRanking, key, "Mortal Kombat", [name, edition], index, {
      rating,
      basis: `Critic ranking: number ${rank} of ${FIGHTER_ROWS.length}, on a 40–99 scale`,
      side: publishedSide(side),
    }),
    side,
    facts: [],
  }))
);

const SIDE_WORDS: Record<RosterSide, { slug: string; title: string; listed: string }> = {
  hero: { slug: "heroes", title: "Heroes", listed: "listed as heroes" },
  villain: { slug: "villains", title: "Villains", listed: "listed as villains" },
  neutral: { slug: "neutrals", title: "Neutrals", listed: "listed as neutral" },
  paradis: { slug: "paradis", title: "Paradis", listed: "on the Paradis side" },
  marley: { slug: "marley", title: "Marley", listed: "on the Marley side" },
};

interface CastPlan {
  world: RosterWorldId;
  scoring: RosterScoring;
  /** Id of the full cast ("roster-marvel"); a side adds "-heroes". */
  id: string;
  title: string;
  /** Leads a side's title: "Marvel Heroes". */
  shortTitle: string;
  sides: readonly RosterSide[];
  members: () => readonly Member[];
}

const COMICS_SIDES: readonly RosterSide[] = ["hero", "villain", "neutral"];

const castPlan = (
  world: RosterWorldId,
  scoring: RosterScoring,
  titles: readonly [title: string, shortTitle: string],
  sides: readonly RosterSide[],
  members: () => readonly Member[],
  id = `${ROSTER_PREFIX}${world}`
): CastPlan => ({
  world,
  scoring,
  id,
  title: titles[0],
  shortTitle: titles[1],
  sides,
  members,
});

const CASTS: readonly CastPlan[] = [
  castPlan("marvel", RosterScoring.TeamAbility, ["Marvel Comics", "Marvel"], COMICS_SIDES, MARVEL),
  castPlan("dc", RosterScoring.TeamAbility, ["DC Comics", "DC"], COMICS_SIDES, DC),
  castPlan(
    "marvel-vs-dc",
    RosterScoring.TeamAbility,
    ["Marvel vs DC", "Marvel vs DC"],
    COMICS_SIDES,
    COMICS
  ),
  castPlan(
    "attack-on-titan",
    RosterScoring.FanFavorites,
    [TITAN_SERIES, `${TITAN_SERIES}:`],
    ["paradis", "marley"],
    TITANS
  ),
  castPlan(
    "attack-on-titan",
    RosterScoring.SquadSkills,
    [`${TITAN_SERIES}: Squad skills`, ""],
    [],
    SQUAD,
    `${ROSTER_PREFIX}attack-on-titan-squad`
  ),
  castPlan(
    "mortal-kombat",
    RosterScoring.CriticRanking,
    ["Mortal Kombat", "Mortal Kombat"],
    COMICS_SIDES,
    FIGHTERS
  ),
];

/** A cast in full or one side of it, before any team shape. */
interface BasePlan {
  cast: CastPlan;
  side: RosterSide | null;
  id: string;
  title: string;
}

const sideIdOf = (cast: CastPlan, side: RosterSide): string =>
  `${cast.id}-${SIDE_WORDS[side].slug}`;

const BASES: ReadonlyMap<string, BasePlan> = new Map(
  CASTS.flatMap((cast): BasePlan[] => [
    { cast, side: null, id: cast.id, title: cast.title },
    ...cast.sides.map((side) => ({
      cast,
      side,
      id: sideIdOf(cast, side),
      title: `${cast.shortTitle} ${SIDE_WORDS[side].title}`,
    })),
  ]).map((base) => [base.id, base])
);

const SHAPES: readonly RosterShape[] = ["any", "balanced", ...COMICS_ROLE_ORDER];

const isShape = (value: string): value is RosterShape =>
  (SHAPES as readonly string[]).includes(value);

const membersOf = (base: BasePlan): readonly Member[] =>
  base.side
    ? base.cast.members().filter((member) => member.side === base.side)
    : base.cast.members();

/** Changes whenever a dealt card, its position or its rating does, so older saves drop out. */
const versionOf = (slots: readonly SlotRule[], cards: readonly CatalogCard[]): string => {
  const playable = JSON.stringify({
    budget: BUDGET,
    slots,
    cards: cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${CHARACTER_ROSTERS_DATE}.${hashString(playable).toString(36)}`;
};

const layoutOf = (
  shape: RosterShape,
  members: readonly Member[]
): { slots: SlotRule[]; cards: CatalogCard[] } => {
  if (shape === "balanced") {
    return {
      slots: TEAM_POSITIONS.map((position) => ({ id: position, count: 1, accepts: [position] })),
      cards: members.flatMap(({ card, role }) =>
        role ? [{ ...card, position: COMICS_ROLES[role].position }] : []
      ),
    };
  }
  return {
    slots: [{ id: CHARACTER_POSITION, count: PICKS, accepts: [CHARACTER_POSITION] }],
    cards: members
      .filter((member) => shape === "any" || member.role === shape)
      .map((member) => member.card),
  };
};

const shapeTitleOf = (shape: RosterShape): string =>
  shape === "any"
    ? "Any five"
    : shape === "balanced"
      ? "Balanced team"
      : COMICS_ROLES[shape].plural;

const buildPack = (base: BasePlan, shape: RosterShape, id: string): ContentPack => {
  const { cast } = base;
  const copy = SCORING[cast.scoring];
  const { slots, cards } = layoutOf(shape, membersOf(base));
  const title = shape === "any" ? base.title : `${base.title}: ${shapeTitleOf(shape)}`;
  const total = cast.members().length;
  return {
    id,
    version: versionOf(slots, cards),
    topic: TopicId.Characters,
    title,
    subtitle: copy.subtitle,
    noun: "characters",
    ratingLabel: copy.ratingLabel,
    budget: BUDGET,
    slots,
    cards,
    provenance: {
      publisher: "Auction character rosters",
      siteUrl: "",
      dataUrl: "",
      poolPath: `character-rosters/${cast.world}`,
      siteMode: `Auction character roster: ${title}`,
      snapshotDate: copy.sourceDate,
      selection: `${cards.length} of the ${total} characters in ${cast.title}.`,
      sourceEntryCount: total,
      ratingMethod: copy.method,
      permission: PERMISSION,
    },
  };
};

/** Built once each, so a roster is always the same object. Null when it cannot seat two. */
const BUILT = new Map<string, ContentPack | null>();

const packOf = (base: BasePlan, shape: RosterShape): ContentPack | null => {
  if (shape !== "any" && base.cast.scoring !== RosterScoring.TeamAbility) return null;
  const id = shape === "any" ? base.id : `${base.id}${SHAPE_SEPARATOR}${shape}`;
  const known = BUILT.get(id);
  if (known !== undefined) return known;
  const pack = buildPack(base, shape, id);
  const playable = maxSeatsForPack(pack) >= MIN_SEATS ? pack : null;
  BUILT.set(id, playable);
  return playable;
};

const parsePackId = (packId: string): { base: BasePlan; shape: RosterShape } | null => {
  if (!packId.startsWith(ROSTER_PREFIX)) return null;
  const [baseId, shape = "any", ...rest] = packId.split(SHAPE_SEPARATOR);
  const base = BASES.get(baseId);
  // "any" is the roster's own id, so it is never written out.
  if (!base || rest.length > 0 || !isShape(shape) || packId.endsWith(`${SHAPE_SEPARATOR}any`)) {
    return null;
  }
  return { base, shape };
};

/** A roster from its saved id ("roster-dc-villains"); null for every other id. */
export const resolveCharacterRosterPack = (packId: string): ContentPack | null => {
  const plan = parsePackId(packId);
  return plan ? packOf(plan.base, plan.shape) : null;
};

const profilesOf = (scoring: RosterScoring, members: () => readonly Member[]) =>
  once(
    (): ReadonlyMap<string, RatingProfile> =>
      new Map(
        members().flatMap(({ card, grade, facts, source, originalRating, originalBasis }) => {
          if (!grade) return [];
          const { sourceDate, method } = SCORING[scoring];
          const { role, metrics, specialty, rating } = grade;
          return [
            [
              card.id,
              {
                id: card.id,
                role,
                facts,
                metrics,
                specialty,
                source,
                rating,
                originalRating,
                originalBasis,
                sourceDate,
                method,
              },
            ] as const,
          ];
        })
      )
  );

const PROFILES: Partial<Record<RosterScoring, () => ReadonlyMap<string, RatingProfile>>> = {
  [RosterScoring.TeamAbility]: profilesOf(RosterScoring.TeamAbility, COMICS),
  [RosterScoring.SquadSkills]: profilesOf(RosterScoring.SquadSkills, SQUAD),
};

/**
 * How a card of a weighted roster is scored. Null for fan favorites and the critic ranking, whose
 * one number has no parts to show, and for a card the roster does not deal.
 */
export const getCharacterRosterProfile = (packId: string, cardId: string): RatingProfile | null => {
  const plan = parsePackId(packId);
  const pack = plan ? packOf(plan.base, plan.shape) : null;
  if (!plan || !pack?.cards.some((card) => card.id === cardId)) return null;
  return PROFILES[plan.base.cast.scoring]?.().get(cardId) ?? null;
};

/** "a, b and c" */
const listOf = (items: readonly string[]): string =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const describeCast = (base: BasePlan): string => {
  const { cast } = base;
  const members = cast.members();
  if (cast.scoring === RosterScoring.SquadSkills) {
    return `The ${members.length} characters with all four skills.`;
  }
  if (cast.scoring === RosterScoring.FanFavorites) {
    return `All ${members.length} characters, whatever side they are on.`;
  }
  const counts = cast.sides.map((side) => ({
    side,
    count: members.filter((member) => member.side === side).length,
    hasTable: resolveCharacterRosterPack(sideIdOf(cast, side)) !== null,
  }));
  const tally = listOf(counts.map(({ side, count }) => `${count} ${SIDE_WORDS[side].slug}`));
  const short = counts.filter((entry) => !entry.hasTable);
  return short.length > 0
    ? `${tally}. The ${listOf(short.map(({ side }) => SIDE_WORDS[side].slug))} are too few for their own table.`
    : `${tally}.`;
};

const describeSide = (side: RosterSide, count: number): string => {
  const line = `The ${count} ${SIDE_WORDS[side].listed}.`;
  return side === "paradis" || side === "marley" ? `${line} Contains story spoilers.` : line;
};

const choicesOf = (cast: CastPlan): RosterChoice[] =>
  [...BASES.values()]
    .filter((base) => base.cast === cast)
    .flatMap((base) => {
      const pack = packOf(base, "any");
      if (!pack) return [];
      const { side } = base;
      return [
        {
          pack,
          title: side
            ? SIDE_WORDS[side].title
            : cast.scoring === RosterScoring.SquadSkills
              ? "The squad"
              : "Everyone",
          description: side ? describeSide(side, pack.cards.length) : describeCast(base),
        },
      ];
    });

const WORLD_ORDER: readonly { id: RosterWorldId; title: string }[] = [
  { id: "marvel", title: "Marvel Comics" },
  { id: "dc", title: "DC Comics" },
  { id: "marvel-vs-dc", title: "Marvel vs DC" },
  { id: "attack-on-titan", title: TITAN_SERIES },
  { id: "mortal-kombat", title: "Mortal Kombat" },
];

const WORLDS = once((): readonly RosterWorld[] =>
  WORLD_ORDER.map(({ id, title }) => ({
    id,
    title,
    groups: CASTS.filter((cast) => cast.world === id).map((cast): RosterGroup => ({
      scoring: cast.scoring,
      name: SCORING[cast.scoring].name,
      note: SCORING[cast.scoring].note,
      choices: choicesOf(cast),
    })),
  }))
);

/** The Characters chooser's rosters, each side able to seat two or more. The same list every time. */
export const getRosterWorlds = (): readonly RosterWorld[] => WORLDS();

const describeShape = (shape: RosterShape): string => {
  if (shape === "any") return "Five picks from the whole roster, whatever their role.";
  if (shape === "balanced") {
    return "One defender, powerhouse, attacker, strategist and all-rounder each.";
  }
  const { name, skills } = COMICS_ROLES[shape].specialty;
  return `Specialty: ${name}, from ${skills[0].toLowerCase()} and ${skills[1].toLowerCase()}.`;
};

/**
 * The team shapes a roster can deal: any five, a balanced team and each specialist role with cards
 * enough for two seats. Empty for a roster without roles, where any five is the only way to play.
 */
export const getRosterShapes = (packId: string): readonly RosterShapeChoice[] => {
  const base = BASES.get(packId);
  if (!base || base.cast.scoring !== RosterScoring.TeamAbility) return [];
  return SHAPES.flatMap((shape) => {
    const pack = packOf(base, shape);
    return pack
      ? [{ shape, pack, title: shapeTitleOf(shape), description: describeShape(shape) }]
      : [];
  });
};

/** Distinct characters across every roster, for the About text. */
export const CHARACTER_ROSTER_COUNT =
  MARVEL_ROWS.length + DC_ROWS.length + TITAN_ROWS.length + FIGHTER_ROWS.length;

export { RosterScoring } from "./types";

// types
export type {
  RosterChoice,
  RosterGroup,
  RosterShape,
  RosterShapeChoice,
  RosterWorld,
  RosterWorldId,
} from "./types";
