// The photo a game card may show. The raw lookup (cardPhoto.ts) answers for every mapping, for
// Catalog Studio, the backend and the coverage tests; the game reads only this gate. A card shows
// its photo when assets/card-photos/accuracy.json lists that exact card id with exactly the photo
// the catalog pairs it with, the reviewed uri, label, kind and source are still the catalog's own
// text, and the reviewed sha256 is the photo's object in objects.json. Anything else (an unlisted,
// stale, changed or malformed entry, an alias, an inherited key) keeps the drawn monogram. This
// is a display allowlist, not a licence decision.
//
// Character roster cards never use those three files. They pass the same gate with the portraits
// a build was given (rosterPortraits.ts): none, except in an approved build on one computer.
import photoAccuracy from "../../assets/card-photos/accuracy.json";
import photoCatalog from "../../assets/card-photos/catalog.json";
import photoObjects from "../../assets/card-photos/objects.json";
import { soccerPhotoKeyOf, toCardPhoto, type CardPhoto, type CardPhotoFit } from "./cardPhoto";
import {
  getRosterIdentity,
  isRosterCardId,
  type RosterIdentity,
} from "./characterRosters/identity";
import { ROSTER_PORTRAITS } from "./rosterPortraits";

/** The accuracy.json format this build reads; any other version clears no photo. */
export const PHOTO_ACCURACY_VERSION = 1;

/** A photo cleared for display: it passed the catalog checks and the accuracy review. */
export interface DisplayCardPhoto extends CardPhoto {
  /** The reviewed content digest, equal to the photo's object in objects.json. */
  sha256: string;
}

/** The three files the gate reads, as parsed JSON of any shape. */
export interface DisplayPhotoSources {
  /** catalog.json: {byCard, photos}. */
  catalog: unknown;
  /** accuracy.json: {version, allowed: {cardId: photoKey}, photos: {photoKey: review}}. */
  accuracy: unknown;
  /** objects.json: {photoKey: {sha256, format, bytes}}. */
  objects: unknown;
}

// Each must be the exact catalog text; uri is "" for an original made for this app.
const REVIEWED_FIELDS = ["uri", "label", "kind", "source"] as const;
const PHOTO_KEY = /^p[a-z0-9]{18}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const NONE: Readonly<Record<string, unknown>> = Object.freeze({});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Own keys only, so "constructor" or "__proto__" never reach Object.prototype.
const ownValue = (record: Record<string, unknown>, key: string): unknown =>
  Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

const recordAt = (value: unknown, key: string): Record<string, unknown> => {
  const found = isRecord(value) ? ownValue(value, key) : undefined;
  return isRecord(found) ? found : NONE;
};

/**
 * A lookup that clears a photo for one exact card id at a time. Each answer is checked once and
 * remembered; cards sharing a photo share one cleared object.
 */
export const createDisplayPhotoLookup = ({ catalog, accuracy, objects }: DisplayPhotoSources) => {
  const byCard = recordAt(catalog, "byCard");
  const photos = recordAt(catalog, "photos");
  const isCurrent = isRecord(accuracy) && ownValue(accuracy, "version") === PHOTO_ACCURACY_VERSION;
  const allowed = isCurrent ? recordAt(accuracy, "allowed") : NONE;
  const reviews = isCurrent ? recordAt(accuracy, "photos") : NONE;
  const objectsByKey = isRecord(objects) ? objects : NONE;
  const byPhoto = new Map<string, DisplayCardPhoto | null>();
  const byId = new Map<string, DisplayCardPhoto | null>();

  // The photo key the catalog itself pairs with an id: the id's own mapping, or for a soccer pool
  // card without one its player's. A broken own mapping never falls through to the player's.
  const pairedKeyOf = (cardId: string): unknown => {
    if (Object.prototype.hasOwnProperty.call(byCard, cardId)) return byCard[cardId];
    const playerKey = soccerPhotoKeyOf(cardId);
    return playerKey ? ownValue(byCard, playerKey) : undefined;
  };

  const clear = (key: string): DisplayCardPhoto | null => {
    if (!PHOTO_KEY.test(key)) return null;
    const raw = ownValue(photos, key);
    const review = ownValue(reviews, key);
    const photo = toCardPhoto(key, raw);
    if (!photo || !isRecord(raw) || !isRecord(review)) return null;
    for (const field of REVIEWED_FIELDS) {
      const reviewed = ownValue(review, field);
      if (typeof reviewed !== "string" || reviewed !== ownValue(raw, field)) return null;
    }
    const sha256 = ownValue(review, "sha256");
    const object = ownValue(objectsByKey, key);
    if (typeof sha256 !== "string" || !SHA256.test(sha256) || !isRecord(object)) return null;
    return ownValue(object, "sha256") === sha256 ? { ...photo, sha256 } : null;
  };

  const clearedPhotoOf = (key: string): DisplayCardPhoto | null => {
    const known = byPhoto.get(key);
    if (known !== undefined) return known;
    const photo = clear(key);
    byPhoto.set(key, photo);
    return photo;
  };

  return (cardId: string): DisplayCardPhoto | null => {
    if (typeof cardId !== "string" || cardId.length === 0) return null;
    const known = byId.get(cardId);
    if (known !== undefined) return known;
    const allowedKey = ownValue(allowed, cardId);
    const photo =
      typeof allowedKey === "string" && allowedKey === pairedKeyOf(cardId)
        ? clearedPhotoOf(allowedKey)
        : null;
    byId.set(cardId, photo);
    return photo;
  };
};

/** One approved portrait of a roster card, as scripts/index-roster-portraits.ts writes it. */
export interface RosterPortrait extends RosterIdentity {
  cardId: string;
  sha256: string;
  format: "jpg" | "png" | "webp";
  bytes: number;
  credit: string;
  /** A plain name, never an address. */
  source: string;
  license: string;
  fit: CardPhotoFit;
  /** Requires the bundled file; Metro answers with its asset id. */
  asset: () => number;
}

// "proster" starts both, so a portrait never shares a key or file name with a catalog photo.
const portraitKeyOf = (index: number): string => `proster${String(index).padStart(12, "0")}`;
const portraitFileOf = ({ sha256, format }: RosterPortrait): string => `proster${sha256}.${format}`;

/**
 * The same gate over a build's roster portraits. A portrait is offered to it only while its card
 * still has the exact name, series and edition the picture was matched to: the generated list is
 * not in the repository, so it can be older than the rosters. It has no address, so a portrait the
 * build doesn't bundle is a drawn card.
 */
export const createRosterPhotoLookup = (
  portraits: readonly RosterPortrait[],
  identityOf: (cardId: string) => RosterIdentity | null = getRosterIdentity
) => {
  const byCard: Record<string, string> = {};
  const photos: Record<string, unknown> = {};
  const reviews: Record<string, unknown> = {};
  const objects: Record<string, unknown> = {};
  portraits.forEach((portrait, index) => {
    const { cardId, name, series, edition, sha256, format, bytes } = portrait;
    const { credit, source, license, fit } = portrait;
    const current = identityOf(cardId);
    if (!current || current.name !== name) return;
    if (current.series !== series || current.edition !== edition) return;
    const key = portraitKeyOf(index);
    const reviewed = { uri: "", label: name, kind: "subject", source };
    byCard[cardId] = key;
    photos[key] = {
      ...reviewed,
      credit,
      license,
      licenseUrl: "",
      fit,
      file: portraitFileOf(portrait),
    };
    reviews[key] = { ...reviewed, sha256 };
    objects[key] = { sha256, format, bytes };
  });
  return createDisplayPhotoLookup({
    catalog: { byCard, photos },
    accuracy: { version: PHOTO_ACCURACY_VERSION, allowed: byCard, photos: reviews },
    objects,
  });
};

const catalogPhotoOf = createDisplayPhotoLookup({
  catalog: photoCatalog,
  accuracy: photoAccuracy,
  objects: photoObjects,
});
const rosterPhotoOf = createRosterPhotoLookup(ROSTER_PORTRAITS);

/**
 * The photo a game card shows, or null for its monogram. Every game surface (lot card, rosters,
 * verdict, rating and photo sheets) reads this, never the raw getCardPhoto. A roster card shows
 * only a portrait this build was given, whatever the catalog says; every other card shows only a
 * catalog photo.
 */
export const getDisplayCardPhoto = (cardId: string): DisplayCardPhoto | null =>
  isRosterCardId(cardId) ? rosterPhotoOf(cardId) : catalogPhotoOf(cardId);

const portraitAssets: ReadonlyMap<string, () => number> = new Map(
  ROSTER_PORTRAITS.map((portrait) => [portraitFileOf(portrait), portrait.asset])
);

/** The bundled image for a roster portrait's file name; null for any other file. */
export const rosterPortraitSource = (file: string): number | null =>
  portraitAssets.get(file)?.() ?? null;

/** How many roster characters show a portrait in this build, for the About text. */
export const ROSTER_PORTRAIT_COUNT = ROSTER_PORTRAITS.filter(({ cardId }) =>
  getDisplayCardPhoto(cardId)
).length;
