import {
  PARTY_TOPICS,
  soccerPoolOfPackId,
  sportOfPack,
  SportId,
  TopicId,
  type ContentPack,
  type SoccerPoolGroup,
} from "data";
import { BotPersonality, Grade, type SlotRule } from "engine";

import type { TranslationResources } from "./locales/en";
import type { TranslationKey, TranslationValues } from "./types";

/** `t` from react-i18next, or any function with its shape (tests pass a stub). */
export type TranslateFn = (key: TranslationKey, values?: TranslationValues) => string;

export const topicNameKey = (topic: TopicId): TranslationKey => `topics.${topic}.name`;
export const topicBlurbKey = (topic: TopicId): TranslationKey => `topics.${topic}.blurb`;
export const topicDailyKey = (topic: TopicId): TranslationKey => `topics.${topic}.daily`;

export const sportNameKey = (sport: SportId): TranslationKey => `sports.${sport}.name`;
export const sportBlurbKey = (sport: SportId): TranslationKey => `sports.${sport}.blurb`;
export const sportHeadlineKey = (sport: SportId): TranslationKey => `sports.${sport}.headline`;
/** "players", "drivers", "fighters": who a sport's cards are. */
export const sportPeopleKey = (sport: SportId): TranslationKey => `sports.${sport}.people`;

type PositionEntry = Exclude<
  keyof TranslationResources["positions"],
  "slot" | "slotLabel_one" | "slotLabel_other" | "or"
>;

/**
 * Card position codes used by the content packs, mapped to their i18n entries. A Map, because a
 * plain object would also "contain" codes such as "constructor" through Object.prototype.
 */
const POSITION_ENTRIES = new Map<string, PositionEntry>([
  ["gk", "gk"],
  ["cb", "cb"],
  ["fb", "fb"],
  ["mid", "mid"],
  ["w", "w"],
  ["st", "st"],
  ["qb", "qb"],
  ["rb", "rb"],
  ["wr", "wr"],
  ["te", "te"],
  ["def", "def"],
  ["pg", "pg"],
  ["sg", "sg"],
  ["sf", "sf"],
  ["pf", "pf"],
  ["c", "c"],
  ["driver", "driver"],
  ["constructor", "constructors"],
  ["starter", "starter"],
  ["soup", "soup"],
  ["main", "main"],
  ["side", "side"],
  ["dessert", "dessert"],
  ["breakfast", "breakfast"],
  ["drink", "drink"],
  ["dish", "dish"],
  ["light", "light"],
  ["heavy", "heavy"],
  ["women", "women"],
  ["fighter", "fighter"],
  ["drama", "drama"],
  ["comedy", "comedy"],
  ["action", "action"],
  ["land", "land"],
  ["sea", "sea"],
  ["sky", "sky"],
  ["classic", "classic"],
  ["sport", "sport"],
  ["hyper", "hyper"],
  ["offroad", "offroad"],
  ["retro", "retro"],
  ["pop", "pop"],
  ["rock", "rock"],
  ["hiphop", "hiphop"],
  ["defender", "defender"],
  ["powerhouse", "powerhouse"],
  ["attacker", "attacker"],
  ["strategist", "strategist"],
  ["allrounder", "allrounder"],
  ["outdoors", "outdoors"],
  ["lounge", "lounge"],
  ["kitchen", "kitchen"],
  ["comfort", "comfort"],
  ["bonus", "bonus"],
  ["flight", "flight"],
  ["hotel", "hotel"],
  ["destination", "destination"],
  ["excursion", "excursion"],
  ["transfer", "transfer"],
  ["ride", "ride"],
  ["music", "music"],
  ["snack", "snack"],
  ["climate", "climate"],
  ["extra", "extra"],
  ["travel", "travel"],
  ["stealth", "stealth"],
  ["mind", "mind"],
  ["defense", "defense"],
  ["wildcard", "wildcard"],
  ["headliner", "headliner"],
  ["opener", "opener"],
  ["stage", "stage"],
  ["pass", "pass"],
  ["amenity", "amenity"],
  ["weapon", "weapon"],
  ["armor", "armor"],
  ["healing", "healing"],
  ["tool", "tool"],
  ["relic", "relic"],
  ["shelter", "shelter"],
  ["water", "water"],
  ["gear", "gear"],
  ["food", "food"],
  ["rescue", "rescue"],
  ["planner", "planner"],
  ["hacker", "hacker"],
  ["lookout", "lookout"],
  ["specialist", "specialist"],
  ["crust", "crust"],
  ["sauce", "sauce"],
  ["cheese", "cheese"],
  ["topping", "topping"],
  ["dip", "dip"],
  ["eggs", "eggs"],
  ["sweet", "sweet"],
  ["savory", "savory"],
  ["handheld", "handheld"],
  ["wrap", "wrap"],
  ["fries", "fries"],
  ["popcorn", "popcorn"],
  ["candy", "candy"],
]);

export interface PositionLabels {
  /** "GK", shown on tags and allocation chips. */
  short: string;
  /** "goalkeeper", for sentences and accessibility labels. */
  name: string;
  plural: string;
}

/** Words for a card position code; a code the app has no words for is shown as itself. */
export const positionLabels = (code: string, translate: TranslateFn): PositionLabels => {
  const entry = POSITION_ENTRIES.get(code);
  if (!entry) return { short: code.toUpperCase(), name: code, plural: code };
  return {
    short: translate(`positions.${entry}.short`),
    name: translate(`positions.${entry}.name`),
    plural: translate(`positions.${entry}.plural`),
  };
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Strikers or wingers" for the positions one slot accepts. */
export const describeAccepted = (accepts: readonly string[], translate: TranslateFn): string => {
  const plurals = accepts.map((code) => positionLabels(code, translate).plural);
  if (plurals.length <= 1) return capitalize(plurals[0] ?? "");
  return capitalize(
    translate("positions.or", {
      list: plurals.slice(0, -1).join(", "),
      last: plurals[plurals.length - 1],
    })
  );
};

/** Labels for a slot: its single position's words, or the accepted positions joined. */
export const slotLabels = (slot: SlotRule, translate: TranslateFn): PositionLabels => {
  if (slot.accepts.length === 1) return positionLabels(slot.accepts[0], translate);
  const labels = slot.accepts.map((code) => positionLabels(code, translate));
  return {
    short: labels.map((label) => label.short).join("/"),
    name: describeAccepted(slot.accepts, translate).toLowerCase(),
    plural: describeAccepted(slot.accepts, translate).toLowerCase(),
  };
};

/**
 * A lineup's allocation: "GK ×1 · CB ×2 · …" to read, and "1 goalkeeper, 2 centre-backs, …" to
 * hear. Single-slot packs have nothing to allocate and return null.
 */
export const describeLineup = (
  slots: readonly SlotRule[],
  translate: TranslateFn
): { text: string; label: string } | null => {
  if (slots.length < 2) return null;
  const parts = slots.map((slot) => {
    const labels = slotLabels(slot, translate);
    return {
      text: translate("positions.slot", { short: labels.short, count: slot.count }),
      label: translate("positions.slotLabel", {
        count: slot.count,
        name: labels.name,
        plural: labels.plural,
      }),
    };
  });
  return {
    // The no-break space keeps each "·" at the end of a line instead of starting the next one.
    text: parts.map((part) => part.text).join(" · "),
    label: parts.map((part) => part.label).join(", "),
  };
};

/**
 * How a pack's lineup is worded: a sports team, or in words for a Food menu, a UFC fight card, an
 * Actors cast, an Animals lineup, a Cars garage, a Songs set, a balanced Characters team or a
 * party pack.
 */
export enum LineupStyle {
  /** "The whole team", "Lineup: GK ×1 · CB ×2 · …" */
  Team = "team",
  /** "Five courses", "One starter, soup, main, side and dessert per player." */
  Menu = "menu",
  /** "Five fighters", "Two men from flyweight to lightweight, … per player." */
  FightCard = "fightCard",
  /** "Five actors", "Two dramatic leads, two comedy greats and one action star per player." */
  Cast = "cast",
  /** "Five animals", "Two land animals, two sea animals and one flying animal per player." */
  Wildlife = "wildlife",
  /** "Five cars", "One classic supercar, two sports cars, … per player." */
  Garage = "garage",
  /** "Five songs", "One '80s pop hit, one 2020s pop hit, … per player." */
  Set = "set",
  /** "Five characters", "One defender, powerhouse, attacker, … per player." */
  Squad = "squad",
  /** "Five roles", "One car, soundtrack, snack, … per player." */
  Party = "party",
}

/** Topics whose lineups are worded rather than charted, and the words they use. */
const TOPIC_LINEUP_STYLES: Partial<Record<TopicId, LineupStyle>> = {
  [TopicId.Food]: LineupStyle.Menu,
  [TopicId.Actors]: LineupStyle.Cast,
  [TopicId.Animals]: LineupStyle.Wildlife,
  [TopicId.Cars]: LineupStyle.Garage,
  [TopicId.Songs]: LineupStyle.Set,
  [TopicId.Characters]: LineupStyle.Squad,
  [TopicId.Lifestyle]: LineupStyle.Party,
  [TopicId.Powers]: LineupStyle.Party,
  [TopicId.Chaos]: LineupStyle.Party,
  [TopicId.PartyFood]: LineupStyle.Party,
};

export const lineupStyleOf = (pack: ContentPack): LineupStyle => {
  const topicStyle = TOPIC_LINEUP_STYLES[pack.topic];
  if (topicStyle) return topicStyle;
  return sportOfPack(pack) === SportId.UFC ? LineupStyle.FightCard : LineupStyle.Team;
};

/**
 * The big one-line headline over a menu-style chooser ("Build your menu.", "Build your cast."),
 * or null for topics that list their packs instead. Such topics open on a forest lineup card and
 * then one compact row per single pack.
 */
const MENU_HEADLINE_KEYS: Partial<Record<TopicId, TranslationKey>> = {
  [TopicId.Food]: "topics.food.headline",
  [TopicId.Actors]: "topics.actors.headline",
  [TopicId.Animals]: "topics.animals.headline",
  [TopicId.Cars]: "topics.cars.headline",
  [TopicId.Songs]: "topics.songs.headline",
};

export const topicMenuHeadlineKey = (topic: TopicId): TranslationKey | null =>
  MENU_HEADLINE_KEYS[topic] ?? null;

const NUMBER_KEYS: readonly TranslationKey[] = [
  "numbers.one",
  "numbers.two",
  "numbers.three",
  "numbers.four",
  "numbers.five",
  "numbers.six",
  "numbers.seven",
  "numbers.eight",
  "numbers.nine",
  "numbers.ten",
  "numbers.eleven",
  "numbers.twelve",
];

/** "five" for 5; digits past twelve. */
const spellNumber = (count: number, translate: TranslateFn): string => {
  const key = Number.isInteger(count) && count >= 1 ? NUMBER_KEYS[count - 1] : undefined;
  return key ? translate(key) : String(count);
};

/** "a, b and c" */
const joinWithAnd = (items: readonly string[], translate: TranslateFn): string =>
  items.length <= 1
    ? (items[0] ?? "")
    : translate("lineups.and", {
        list: items.slice(0, -1).join(", "),
        last: items[items.length - 1],
      });

/**
 * A menu or fight card's lineup as one sentence: "One starter, soup, main, side and dessert per
 * player." when every spot is single, otherwise "Two men from flyweight to lightweight, two men
 * from welterweight to heavyweight and one woman per player."
 */
export const describeFormation = (slots: readonly SlotRule[], translate: TranslateFn): string => {
  const labels = slots.map((slot) => slotLabels(slot, translate));
  if (slots.every((slot) => slot.count === 1)) {
    return translate("lineups.oneEach", {
      items: joinWithAnd(
        labels.map((label) => label.name),
        translate
      ),
    });
  }
  const items = slots.map((slot, index) =>
    slot.count === 1
      ? translate("lineups.countOne", { name: labels[index].name })
      : translate("lineups.countMany", {
          number: spellNumber(slot.count, translate),
          plural: labels[index].plural,
        })
  );
  return capitalize(translate("lineups.counted", { items: joinWithAnd(items, translate) }));
};

interface WordedLineupKeys {
  eyebrow: TranslationKey;
  cta: TranslationKey;
  positions: TranslationKey;
}

const WORDED_LINEUP_KEYS: Record<Exclude<LineupStyle, LineupStyle.Team>, WordedLineupKeys> = {
  [LineupStyle.Menu]: {
    eyebrow: "lineups.menu.eyebrow",
    cta: "lineups.menu.cta",
    positions: "lineups.menu.positions",
  },
  [LineupStyle.FightCard]: {
    eyebrow: "lineups.fightCard.eyebrow",
    cta: "lineups.fightCard.cta",
    positions: "lineups.fightCard.positions",
  },
  [LineupStyle.Cast]: {
    eyebrow: "lineups.cast.eyebrow",
    cta: "lineups.cast.cta",
    positions: "lineups.cast.positions",
  },
  [LineupStyle.Wildlife]: {
    eyebrow: "lineups.wildlife.eyebrow",
    cta: "lineups.wildlife.cta",
    positions: "lineups.wildlife.positions",
  },
  [LineupStyle.Garage]: {
    eyebrow: "lineups.garage.eyebrow",
    cta: "lineups.garage.cta",
    positions: "lineups.garage.positions",
  },
  [LineupStyle.Set]: {
    eyebrow: "lineups.set.eyebrow",
    cta: "lineups.set.cta",
    positions: "lineups.set.positions",
  },
  [LineupStyle.Squad]: {
    eyebrow: "lineups.squad.eyebrow",
    cta: "lineups.squad.cta",
    positions: "lineups.squad.positions",
  },
  [LineupStyle.Party]: {
    eyebrow: "lineups.party.eyebrow",
    cta: "lineups.party.cta",
    positions: "lineups.party.positions",
  },
};

/** The forest card's eyebrow and call to action: "Five courses" / "Draft a menu". */
export const lineupCopy = (
  style: LineupStyle,
  picks: number,
  translate: TranslateFn
): { eyebrow: string; cta: string } => {
  if (style === LineupStyle.Team) {
    return { eyebrow: translate("sport.lineupEyebrow"), cta: translate("sport.lineupCta") };
  }
  const keys = WORDED_LINEUP_KEYS[style];
  const eyebrow = translate(keys.eyebrow, {
    count: picks,
    number: spellNumber(picks, translate),
  });
  return { eyebrow: capitalize(eyebrow), cta: translate(keys.cta) };
};

/** Heading over a pack's roster rules: "Positions", "Courses", "Weight groups", "Roles"… */
export const lineupPositionsTitle = (style: LineupStyle, translate: TranslateFn): string =>
  style === LineupStyle.Team
    ? translate("topic.positions")
    : translate(WORDED_LINEUP_KEYS[style].positions);

/**
 * What a pack's roster is made of, for choosers and setup: "Lineup: GK ×1 · CB ×2 · …" for
 * sports lineups, a sentence for a menu or fight card, "Strikers or wingers" when one slot takes
 * several positions, null for one position.
 */
export const describePackPositions = (
  slots: readonly SlotRule[],
  translate: TranslateFn,
  style: LineupStyle = LineupStyle.Team
): { text: string; label: string } | null => {
  const lineup = describeLineup(slots, translate);
  if (lineup && style !== LineupStyle.Team) {
    const sentence = describeFormation(slots, translate);
    return { text: sentence, label: sentence };
  }
  if (lineup) {
    return {
      text: translate("sport.lineup", { slots: lineup.text }),
      label: translate("sport.lineup", { slots: lineup.label }),
    };
  }
  const [slot] = slots;
  if (!slot || slot.accepts.length < 2) return null;
  const text = describeAccepted(slot.accepts, translate);
  return { text, label: text };
};

/** "Starting XI" for All players, "Starting XI · El Clásico" for a soccer player pool. */
export const packTitleWithPool = (
  packId: string,
  title: string,
  translate: TranslateFn
): string => {
  const pool = soccerPoolOfPackId(packId);
  return pool ? translate("common.packInPool", { pack: title, pool: pool.name }) : title;
};

export const soccerPoolGroupKey = (group: SoccerPoolGroup): TranslationKey =>
  `sport.poolGroups.${group}`;

/**
 * Publisher of the packs Auction chose and rated itself (Food, UFC, Actors and Animals), as the
 * catalog writes it.
 */
const EDITORIAL_PUBLISHER = "Auction editorial";
/** Publisher of the lineups Auction mixed from snapshot cards (Dream Garage, Festival Set). */
const REMIX_PUBLISHER = "Auction remix";
/** Publisher of the full character rosters, which were supplied apart from the snapshot. */
const ROSTER_PUBLISHER = "Auction character rosters";

/**
 * Where a pack comes from: the licensed snapshot, Auction editorial, an Auction remix of snapshot
 * cards, a soccer player pool, a full character roster, or one of Auction's own party packs.
 */
export enum PackOrigin {
  Snapshot = "snapshot",
  Editorial = "editorial",
  Remix = "remix",
  Pool = "pool",
  Roster = "roster",
  Party = "party",
}

export const packOriginOf = (pack: ContentPack): PackOrigin => {
  if (PARTY_TOPICS.includes(pack.topic)) return PackOrigin.Party;
  if (soccerPoolOfPackId(pack.id)) return PackOrigin.Pool;
  if (pack.provenance.publisher === EDITORIAL_PUBLISHER) return PackOrigin.Editorial;
  if (pack.provenance.publisher === ROSTER_PUBLISHER) return PackOrigin.Roster;
  return pack.provenance.publisher === REMIX_PUBLISHER ? PackOrigin.Remix : PackOrigin.Snapshot;
};

/** "Food · Morning favorites" → "Morning favorites"; other subtitles stay whole. */
export const subtitleWithoutTopic = (subtitle: string, topicName: string): string => {
  const lead = `${topicName} · `;
  return subtitle.startsWith(lead) ? subtitle.slice(lead.length) : subtitle;
};

export const personalityNameKey = (personality: BotPersonality): TranslationKey =>
  `personalities.${personality}.name`;
export const personalityBlurbKey = (personality: BotPersonality): TranslationKey =>
  `personalities.${personality}.blurb`;

const GRADE_LINES: Record<Grade, TranslationKey> = {
  [Grade.APlus]: "verdict.gradeLine.aPlus",
  [Grade.A]: "verdict.gradeLine.a",
  [Grade.B]: "verdict.gradeLine.b",
  [Grade.C]: "verdict.gradeLine.c",
  [Grade.D]: "verdict.gradeLine.d",
  [Grade.F]: "verdict.gradeLine.f",
};

export const gradeLineKey = (grade: string): TranslationKey =>
  GRADE_LINES[grade as Grade] ?? GRADE_LINES[Grade.C];

export const isTopicId = (value: string): value is TopicId =>
  (Object.values(TopicId) as string[]).includes(value);

const parseDateKey = (dateKey: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
};

const format = (date: Date, options: Intl.DateTimeFormatOptions, fallback: string) => {
  try {
    return new Intl.DateTimeFormat("en-US", options).format(date);
  } catch {
    return fallback;
  }
};

/** "Tuesday, November 24" for a local date key. */
export const formatLongDate = (dateKey: string): string => {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  return format(date, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }, dateKey);
};

/** "August 26, 2020" for a date key that may be from another year. */
export const formatFullDate = (dateKey: string): string => {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  return format(date, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }, dateKey);
};

/** "Nov 24" for a local date key. */
export const formatShortDateKey = (dateKey: string): string => {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  return format(date, { month: "short", day: "numeric", timeZone: "UTC" }, dateKey);
};

/** "Nov 24" for a timestamp, in the device's zone. */
export const formatShortDate = (timestampMs: number): string =>
  format(
    new Date(timestampMs),
    { month: "short", day: "numeric" },
    new Date(timestampMs).toISOString().slice(0, 10)
  );
