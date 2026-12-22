// Raw photo lookup: the picture mapped to a card and its credit, read from
// assets/card-photos/catalog.json. It never touches ratings, packs, game state or saves, and an
// entry that breaks the contract below is ignored. What the game may show is decided on top of
// this by the accuracy gate in cardPhotoDisplay.ts.
import photoCatalog from "../../assets/card-photos/catalog.json";

/** "subject" shows the card itself; "related" shows something linked to it, never the card. */
export type CardPhotoKind = "subject" | "related";

/** "cover" for editorial photos; "contain" for posters, cut-outs and vehicles. */
export type CardPhotoFit = "cover" | "contain";

/** One photo as the catalog lists it. */
export interface CardPhotoEntry {
  /**
   * https address of the picture; a bundled photo keeps it as its original. An original made for
   * this app has no address: "" there, and only alongside a bundled file.
   */
  uri: string;
  /** The photographer or author, as the source credits them. */
  credit: string;
  /** Where the picture comes from: an https page or a plain name. */
  source: string;
  license: string;
  /** https address of the license text, or empty. */
  licenseUrl: string;
  /** What the picture shows: "Adjarian khachapuri", or "Artist · Nina Simone" when related. */
  label: string;
  kind: CardPhotoKind;
  fit: CardPhotoFit;
  /** Bundled file in assets/card-photos ("p1a2b3.jpg"), or empty for a remote-only picture. */
  file: string;
}

/** A photo that passed every check, with its catalog key. */
export interface CardPhoto extends CardPhotoEntry {
  key: string;
}

/** Bundled photo file names: lower case, a leading "p" and a jpg, png or webp extension. */
export const CARD_PHOTO_FILE_PATTERN = /^p[a-z0-9]+\.(jpg|png|webp)$/;

const KINDS: readonly CardPhotoKind[] = ["subject", "related"];
const FITS: readonly CardPhotoFit[] = ["cover", "contain"];
// Absolute https only: a dotted host name, an optional port, then a path, query or fragment.
// No user info, spaces or other schemes.
const HTTPS_URL =
  /^https:\/\/((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?::\d{1,5})?(?:[/?#]\S*)?$/i;
const SOCCER_POOL_PREFIX = "soccer-pool-";
const SOCCER_ERAS = ["current", "alltime"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Own keys only, so ids such as "constructor" or "__proto__" never reach Object.prototype.
const ownValue = (record: Record<string, unknown>, key: string): unknown =>
  Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;

const textOf = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
};

/** True for an absolute https address with a real host name. */
export const isHttpsUrl = (value: unknown): value is string =>
  typeof value === "string" && HTTPS_URL.test(value);

/** "https://www.example.org/wiki/x" -> "example.org": the short name a link shows. */
export const photoLinkHost = (url: string): string | null => {
  const host = HTTPS_URL.exec(url)?.[1];
  return host ? host.toLowerCase().replace(/^www\./, "") : null;
};

/**
 * A soccer pool card's player key: "soccer-pool-clasico-attackers-current--lionel-messi" ->
 * "current--lionel-messi" ("alltime--" for an all-time pool). Null for every other id.
 */
export const soccerPhotoKeyOf = (cardId: string): string | null => {
  if (!cardId.startsWith(SOCCER_POOL_PREFIX)) return null;
  const split = cardId.indexOf("--");
  if (split < 0) return null;
  const packId = cardId.slice(0, split);
  const slug = cardId.slice(split + 2);
  if (slug.length === 0 || /\s/.test(slug)) return null;
  const era = SOCCER_ERAS.find((name) => packId.endsWith(`-${name}`));
  return era ? `${era}--${slug}` : null;
};

/** The photo stored under `key`, or null when any field breaks the catalog contract. */
export const toCardPhoto = (key: string, raw: unknown): CardPhoto | null => {
  if (!isRecord(raw)) return null;
  // Exactly "" marks an original made for this app; it needs a bundled file (checked below).
  const uri = raw.uri === "" ? "" : textOf(raw.uri);
  const credit = textOf(raw.credit);
  const source = textOf(raw.source);
  const license = textOf(raw.license);
  const label = textOf(raw.label);
  const licenseUrl = typeof raw.licenseUrl === "string" ? raw.licenseUrl.trim() : null;
  const file = typeof raw.file === "string" ? raw.file : null;
  const kind = KINDS.find((value) => value === raw.kind);
  const fit = FITS.find((value) => value === raw.fit);
  if (uri === null || !credit || !source || !license || !label || licenseUrl === null) return null;
  if (file === null || !kind || !fit) return null;
  // A photo without an address must be a bundled file; any address must be https.
  if (uri.length > 0 ? !isHttpsUrl(uri) : file.length === 0) return null;
  if (licenseUrl.length > 0 && !isHttpsUrl(licenseUrl)) return null;
  // A source written as an address must be https too; a plain name is shown as text.
  if (source.includes("://") && !isHttpsUrl(source)) return null;
  if (file.length > 0 && !CARD_PHOTO_FILE_PATTERN.test(file)) return null;
  return { key, uri, credit, source, license, licenseUrl, label, kind, fit, file };
};

/**
 * A lookup over one catalog. A card's exact game or Studio id comes first, then a soccer pool
 * card's player key; names are never matched. Each answer is checked once and remembered.
 */
export const createCardPhotoResolver = (catalog: unknown) => {
  const byCard: Record<string, unknown> =
    isRecord(catalog) && isRecord(catalog.byCard) ? catalog.byCard : {};
  const photos: Record<string, unknown> =
    isRecord(catalog) && isRecord(catalog.photos) ? catalog.photos : {};
  const resolved = new Map<string, CardPhoto | null>();
  return (cardId: string): CardPhoto | null => {
    if (typeof cardId !== "string" || cardId.length === 0) return null;
    const known = resolved.get(cardId);
    if (known !== undefined) return known;
    let photo: CardPhoto | null = null;
    for (const id of [cardId, soccerPhotoKeyOf(cardId)]) {
      if (!id) continue;
      const key = ownValue(byCard, id);
      if (typeof key !== "string" || key.length === 0) continue;
      photo = toCardPhoto(key, ownValue(photos, key));
      if (photo) break;
    }
    resolved.set(cardId, photo);
    return photo;
  };
};

/**
 * The bundled catalog's raw photo for a card id, or null: every mapping, for Catalog Studio, the
 * backend and coverage checks. Game screens show only getDisplayCardPhoto (cardPhotoDisplay.ts).
 */
export const getCardPhoto = createCardPhotoResolver(photoCatalog);
