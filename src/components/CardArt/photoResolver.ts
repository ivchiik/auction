import type { ImageSource } from "expo-image";

import type { DisplayCardPhoto } from "data";

// Where a cleared photo (getDisplayCardPhoto) loads from, as pure functions over the build's
// settings, so the rules can be tested without React Native. A bundled photo always wins. Network
// photos come from the private photo service only when a build opts in with its origin; then
// nothing else is contacted, and a photo the service cannot give keeps its monogram. Without the
// setting a photo loads from its own address, cached under its reviewed digest. A card's own image
// address is never loaded: a card without a cleared photo shows its monogram.

/** The photo service on this computer, for simulator builds. Exact origins only. */
export const LOOPBACK_PHOTO_ORIGINS: readonly string[] = [
  "http://127.0.0.1:4325",
  "http://localhost:4325",
];

/** The build's photo service setting, read once from EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN. */
export type PhotoOrigin =
  { status: "unset" } | { status: "invalid" } | { status: "ready"; origin: string };

/** The parts of an objects.json entry the app uses. */
export interface PhotoObject {
  sha256: string;
  format: "jpg" | "png" | "webp" | "svg";
}

export interface PhotoSourceOptions {
  origin: PhotoOrigin;
  /** assets/card-photos/objects.json: photo key to {sha256, format, bytes}. */
  objects: unknown;
  /** The bundled image for a catalog file name, or null when the build doesn't bundle it. */
  local: (file: string) => number | null;
}

/** A picture to load and its identity, for load state and expo-image recycling. */
export interface PhotoView {
  source: number | ImageSource;
  key: string;
}

const UNSET: PhotoOrigin = { status: "unset" };
const INVALID: PhotoOrigin = { status: "invalid" };
// https with a dotted host name and an optional port; no user, path, query or fragment.
const HTTPS_ORIGIN = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::(\d{1,5}))?$/;
const PHOTO_KEY = /^p[a-z0-9]{18}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const FORMATS: readonly PhotoObject["format"][] = ["jpg", "png", "webp", "svg"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The photo service origin a build sets, without its trailing slash. Only the exact loopback
 * origins or an https host name count; anything else set is invalid and turns network photos
 * off. Empty or missing is unset.
 */
export const parsePhotoOrigin = (raw: unknown): PhotoOrigin => {
  if (raw === undefined || raw === null) return UNSET;
  if (typeof raw !== "string") return INVALID;
  const text = raw.trim();
  if (text.length === 0) return UNSET;
  const origin = (text.endsWith("/") ? text.slice(0, -1) : text).toLowerCase();
  if (LOOPBACK_PHOTO_ORIGINS.includes(origin)) return { status: "ready", origin };
  const match = HTTPS_ORIGIN.exec(origin);
  if (!match) return INVALID;
  const port = match[1];
  if (port !== undefined && (port.startsWith("0") || Number(port) > 65_535)) return INVALID;
  return { status: "ready", origin };
};

/** The objects.json entry of a photo key, or null when it is missing or malformed. */
export const photoObjectOf = (objects: unknown, key: string): PhotoObject | null => {
  if (!isRecord(objects) || !PHOTO_KEY.test(key)) return null;
  const entry = Object.prototype.hasOwnProperty.call(objects, key) ? objects[key] : undefined;
  if (!isRecord(entry)) return null;
  const { sha256, format, bytes } = entry;
  if (typeof sha256 !== "string" || !SHA256.test(sha256)) return null;
  const known = FORMATS.find((value) => value === format);
  if (!known || typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes <= 0)
    return null;
  return { sha256, format: known };
};

/**
 * A cleared photo's picture: its bundled file first; with a ready origin, the photo service's
 * exact /photos/<key> when its object is the reviewed one, cached by content; with an invalid
 * origin, nothing; unset, its own address, cached under its reviewed digest so a replaced photo
 * never reuses the old copy. Null means the card shows its monogram.
 */
export const resolvePhotoView = (
  photo: DisplayCardPhoto,
  { origin, objects, local }: PhotoSourceOptions
): PhotoView | null => {
  const bundled = photo.file ? local(photo.file) : null;
  if (bundled !== null) return { source: bundled, key: `photo:${photo.key}` };
  if (origin.status === "ready") {
    const object = photoObjectOf(objects, photo.key);
    if (!object || object.sha256 !== photo.sha256) return null;
    return {
      source: { uri: `${origin.origin}/photos/${photo.key}`, cacheKey: `photo-${object.sha256}` },
      key: `photo:${photo.key}:${object.sha256}`,
    };
  }
  if (origin.status === "invalid" || photo.uri.length === 0 || !SHA256.test(photo.sha256)) {
    return null;
  }
  return {
    source: { uri: photo.uri, cacheKey: `remote-${photo.sha256}` },
    key: `photo:${photo.key}:${photo.sha256}`,
  };
};
