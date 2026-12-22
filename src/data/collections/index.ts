// The shared, editable collection. Editorial groups (food, UFC, actors, animals) keep their rows
// in <group>.json as [slug, name, subtitle, note, role, tags, a, b, c]; ratings, packs and items
// are derived here, so an edited grade reaches every pack that deals the entry. The Cars and Songs
// remixes (remixes.ts) reuse licensed snapshot cards with their source ratings. The Library's
// character cards are the snapshot's own, shared from src/data/characterPools.
import type { ContentPack } from "../types";
import actorRows from "./actors.json";
import animalRows from "./animals.json";
import { buildCollection } from "./builder";
import foodRows from "./food.json";
import { ACTORS, ANIMALS, COLLECTION_GROUPS, FOOD, UFC } from "./groups";
import { COLLECTION_REMIXES } from "./remixes";
import type { CollectionGroupId, CollectionItem } from "./types";
import ufcRows from "./ufc.json";

const COLLECTION = buildCollection(
  [
    { group: FOOD, rows: foodRows },
    { group: UFC, rows: ufcRows },
    { group: ACTORS, rows: actorRows },
    { group: ANIMALS, rows: animalRows },
  ],
  COLLECTION_REMIXES
);

/**
 * The 22 collection packs, registered after the 35 snapshot packs. The original twelve (Food,
 * then UFC) stay first in their order; then Actors, Animals, Cars and Songs.
 */
export const COLLECTION_PACKS: readonly ContentPack[] = COLLECTION.packs;

/** Every usable entry once, by canonical id ("food--tiramisu"), in Studio group order. */
export const COLLECTION_ITEMS: readonly CollectionItem[] = COLLECTION.items;

/** Rows or packs the builder had to leave out; the data tests keep this empty. */
export const COLLECTION_ISSUES: readonly string[] = COLLECTION.issues;

/** Studio order of the collection's groups: food, ufc, actors, animals, cars, songs. */
export const COLLECTION_GROUP_IDS: readonly CollectionGroupId[] = [
  ...COLLECTION_GROUPS.map((group) => group.id),
  ...COLLECTION_REMIXES.map((remix) => remix.id),
];

export { buildCollection, collectionBasis, collectionRating } from "./builder";
export { COLLECTION_GROUPS, COLLECTIONS_DATE } from "./groups";
export { COLLECTION_REMIXES } from "./remixes";

// types
export type { Collection, CollectionSource } from "./builder";
export type {
  CollectionGroup,
  CollectionGroupId,
  CollectionItem,
  CollectionMode,
  EditorialGroupId,
  LineupMode,
  RemixGroup,
  RemixGroupId,
  SingleMode,
} from "./types";
