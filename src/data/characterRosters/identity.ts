// Who each roster card is, by its exact id. The portrait gate (cardPhotoDisplay.ts) and its import
// script compare a reviewed picture with this. It reads the generated rows alone, so the script can
// load it without the catalog.
import { DC_ROWS, FIGHTER_ROWS, MARVEL_ROWS, TITAN_ROWS } from "./entries";

/** What a roster card says about its character, before any rating. */
export interface RosterIdentity {
  name: string;
  /** "Marvel Comics": the card's subtitle. */
  series: string;
  edition: string;
}

type IdentityRow = readonly [key: string, name: string, edition: string, ...rest: unknown[]];

/** Every roster card id starts with this, and no other card id does. */
const CARD_PREFIX = "roster--";

const CASTS: readonly (readonly [series: string, rows: readonly IdentityRow[]])[] = [
  ["Marvel Comics", MARVEL_ROWS],
  ["DC Comics", DC_ROWS],
  ["Attack on Titan", TITAN_ROWS],
  ["Mortal Kombat", FIGHTER_ROWS],
];

let identities: ReadonlyMap<string, RosterIdentity> | null = null;

export const isRosterCardId = (cardId: unknown): boolean =>
  typeof cardId === "string" && cardId.startsWith(CARD_PREFIX);

/** A roster card's current name, series and edition; null for every id no roster deals. */
export const getRosterIdentity = (cardId: string): RosterIdentity | null => {
  identities ??= new Map(
    CASTS.flatMap(([series, rows]) =>
      rows.map(
        ([key, name, edition]) => [`${CARD_PREFIX}${key}`, { name, series, edition }] as const
      )
    )
  );
  return identities.get(cardId) ?? null;
};
