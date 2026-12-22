import { readFile } from "node:fs/promises";
import path from "node:path";

import photoCatalog from "../assets/card-photos/catalog.json";
import {
  createCardPhotoResolver,
  getCardPhoto,
  photoLinkHost,
  type CardPhoto,
  type CardPhotoFit,
  type CardPhotoKind,
} from "../src/data/cardPhoto";
import {
  OBJECT_DIR,
  OBJECT_FORMATS,
  photoObjectOf,
  readBundledManifest,
  readPhotoObject,
} from "./photoObjects";

// Card photos for Catalog Studio, read-only. A photo comes from the phone's catalog through the
// same checks the phone uses (src/data/cardPhoto.ts), looked up by exact id only. A bundled file
// is served by the exact name the catalog lists, so an address can never pick another file, and a
// photo with a bundled file is never loaded from its original host. Once the repository's copy of
// a bundled file is gone, the same address is answered from the private object store
// (photoObjects.ts): only the object the manifest records for that photo, in the file's format.

export const PHOTO_DIR = path.join(import.meta.dirname, "..", "assets", "card-photos");
const PHOTO_ROUTE = "/photos/";
// What the img-src policy may list: an https origin with a plain host name and optional port.
const IMAGE_ORIGIN = /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/;

// The type each extension is sent as, and the first bytes that file must start with, so a saved
// error page or any other non-image is never served as a photo.
const IMAGE_FILES: Record<string, { type: string; matches: (bytes: Buffer) => boolean }> = {
  jpg: {
    type: "image/jpeg",
    matches: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  png: {
    type: "image/png",
    matches: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  webp: {
    type: "image/webp",
    matches: (bytes) =>
      bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
      bytes.subarray(8, 12).toString("latin1") === "WEBP",
  },
};

/** One photo as the Studio pages show it. Every field passed the catalog checks. */
export interface StudioPhoto {
  /** Where the page loads the picture: /photos/<file> for a bundled file, else its https uri. */
  src: string;
  kind: CardPhotoKind;
  fit: CardPhotoFit;
  /** What the picture shows, or how it relates to the card: "Setting · Venice". */
  label: string;
  credit: string;
  /** The source's short host ("example.org") when it is an address, else its plain name. */
  source: string;
  /** The source's https address, or empty for a plain name. */
  sourceUrl: string;
  license: string;
  /** https address of the license text, or empty. */
  licenseUrl: string;
}

export interface PhotoFile {
  content: Buffer;
  type: string;
}

/** Where a bundled file is read once the repository's copy is gone. */
export interface PhotoObjectStore {
  /** The private object folder: .work/open-media/objects unless a test passes its own. */
  dir: string;
  /** The object manifest (photo key to {sha256, format, bytes}), read when first needed. */
  manifest: () => Promise<unknown>;
}

export interface PhotoDirectory {
  /** The photo for an exact player or card id, or null. Names are never matched. */
  find: (id: string) => StudioPhoto | null;
  /**
   * A bundled file the catalog lists, or null for any other name, a missing file or a non-image.
   * A file missing from the folder is read from the object store, when there is one.
   */
  readPhoto: (name: string) => Promise<PhotoFile | null>;
  /** Sorted https origins of the remote-only photos, for the img-src policy. */
  imageOrigins: readonly string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toStudioPhoto = (photo: CardPhoto): StudioPhoto => {
  const sourceHost = photoLinkHost(photo.source);
  return {
    src: photo.file ? `${PHOTO_ROUTE}${photo.file}` : photo.uri,
    kind: photo.kind,
    fit: photo.fit,
    label: photo.label,
    credit: photo.credit,
    source: sourceHost ?? photo.source,
    sourceUrl: sourceHost ? photo.source : "",
    license: photo.license,
    licenseUrl: photo.licenseUrl,
  };
};

const originOf = (uri: string): string | null => {
  try {
    const { origin } = new URL(uri);
    return IMAGE_ORIGIN.test(origin) ? origin : null;
  } catch {
    return null;
  }
};

/**
 * The Studio's view of one photo catalog. Every mapped id is resolved once up front: the bundled
 * files of valid photos become the only names readPhoto serves, and the hosts of valid
 * remote-only photos become imageOrigins. `resolve` defaults to a fresh checked lookup. Without
 * `objects`, a file missing from `dir` is simply missing.
 */
export const createPhotoDirectory = (
  catalog: unknown,
  dir: string,
  resolve: (id: string) => CardPhoto | null = createCardPhotoResolver(catalog),
  objects?: PhotoObjectStore
): PhotoDirectory => {
  const byCard = isRecord(catalog) && isRecord(catalog.byCard) ? catalog.byCard : {};
  // Each bundled file name and the key of the photo that lists it.
  const files = new Map<string, string>();
  const origins = new Set<string>();
  for (const id of Object.keys(byCard)) {
    const photo = resolve(id);
    if (!photo) continue;
    if (photo.file) {
      if (!files.has(photo.file)) files.set(photo.file, photo.key);
    } else {
      const origin = originOf(photo.uri);
      if (origin) origins.add(origin);
    }
  }

  const find = (id: string): StudioPhoto | null => {
    const photo = typeof id === "string" ? resolve(id) : null;
    return photo ? toStudioPhoto(photo) : null;
  };

  /** Photo `key`'s stored object, only when it matches its entry and is in the file's format. */
  const readObject = async (key: string, extension: string): Promise<PhotoFile | null> => {
    if (!objects) return null;
    let manifest: unknown;
    try {
      manifest = await objects.manifest();
    } catch {
      return null;
    }
    const object = photoObjectOf(manifest, key);
    if (!object || object.format !== extension) return null;
    const { content } = await readPhotoObject(objects.dir, object);
    return content ? { content, type: OBJECT_FORMATS[object.format].type } : null;
  };

  const readPhoto = async (name: string): Promise<PhotoFile | null> => {
    const key = files.get(name);
    if (key === undefined) return null;
    const extension = name.slice(name.lastIndexOf(".") + 1);
    const image = IMAGE_FILES[extension];
    if (!image) return null;
    let content: Buffer;
    try {
      content = await readFile(path.join(dir, name));
    } catch (error: any) {
      if (error?.code === "ENOENT") return readObject(key, extension);
      if (error?.code === "EISDIR") return null;
      throw error;
    }
    return image.matches(content) ? { content, type: image.type } : null;
  };

  return { find, readPhoto, imageOrigins: [...origins].sort() };
};

/**
 * The catalog the phone bundles, read through the phone's own memoised lookup, with the private
 * object store behind the repository's photo folder.
 */
export const BUNDLED_PHOTOS = createPhotoDirectory(photoCatalog, PHOTO_DIR, getCardPhoto, {
  dir: OBJECT_DIR,
  manifest: readBundledManifest,
});
