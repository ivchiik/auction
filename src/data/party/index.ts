// The fourteen party packs, on four quick-play topics of their own. They never join PACKS, so
// dailies, the Library and the rating enrichment keep reading the same 57 packs. catalog.ts
// resolves them through this module, so no import below may lead back to catalog.ts.
import type { RatingProfile } from "../enrichment/types";
import { TopicId, type ContentPack } from "../types";
import { BREAKFAST } from "./breakfast";
import { buildPartyPack, buildPartyProfiles } from "./builder";
import { CINEMA } from "./cinema";
import { FAST_FOOD } from "./fast-food";
import { FESTIVAL } from "./festival";
import { HEIST } from "./heist";
import { HOUSE } from "./house";
import { INVENTORY } from "./inventory";
import { ISLAND } from "./island";
import { PIZZA } from "./pizza";
import { ROAD_TRIP } from "./road-trip";
import { STREET_FOOD } from "./street-food";
import { SUPERPOWERS } from "./superpowers";
import type { PartySpec } from "./types";
import { VACATION } from "./vacation";
import { ZOMBIES } from "./zombies";

/** Home order of the party topics, after the eight regular ones. */
export const PARTY_TOPICS: readonly TopicId[] = [
  TopicId.Lifestyle,
  TopicId.Powers,
  TopicId.Chaos,
  TopicId.PartyFood,
];

const SPECS: readonly PartySpec[] = [
  HOUSE,
  VACATION,
  ROAD_TRIP,
  SUPERPOWERS,
  FESTIVAL,
  INVENTORY,
  ZOMBIES,
  ISLAND,
  HEIST,
  PIZZA,
  BREAKFAST,
  FAST_FOOD,
  STREET_FOOD,
  CINEMA,
];

/** Every party pack, in topic order. */
export const PARTY_PACKS: readonly ContentPack[] = SPECS.map(buildPartyPack);

const ENTRIES = new Map(PARTY_PACKS.map((pack, index) => [pack.id, { pack, spec: SPECS[index] }]));

/** A party pack from its id ("party-road-trip"); null for every other id. */
export const resolvePartyPack = (packId: string): ContentPack | null =>
  ENTRIES.get(packId)?.pack ?? null;

/** By pack id, each built the first time one of the pack's results is opened. */
const PROFILES = new Map<string, ReadonlyMap<string, RatingProfile>>();

/** How a card of a party pack is scored; null for any other pack, or a card the pack lacks. */
export const getPartyProfile = (packId: string, cardId: string): RatingProfile | null => {
  const entry = ENTRIES.get(packId);
  if (!entry) return null;
  const profiles = PROFILES.get(packId) ?? buildPartyProfiles(entry.spec, entry.pack);
  PROFILES.set(packId, profiles);
  return profiles.get(cardId) ?? null;
};
