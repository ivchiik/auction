import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, lstat, mkdir, open, rm, type FileHandle } from "node:fs/promises";
import path from "node:path";

import { CARD_PHOTO_FILE_PATTERN, type CardPhoto, type CardPhotoFit } from "../src/data/cardPhoto";
import {
  OBJECT_FORMATS,
  objectKeyOf,
  photoObjectOf,
  readBundledManifest,
  readPhotoObject,
} from "./photoObjects";

// Private picture storage for Auction Open Data, on this computer only. By default every checked
// catalog photo, bundled or remote-only, has its picture in the private object store already
// (photoObjects.ts): the object the manifest records is read, verified (size, sha256 and format)
// and listed in open_media, and nothing is written or downloaded. Given a folder of bundled files
// instead (tests and fixtures), each bundled file is copied once into the object folder as an
// immutable object named by its content ("<sha256 hex>.<extension>") and remote-only photos stay
// references. Nothing here is served, logged or exported. Paths are built only from checked file
// names and digests, never from ids or addresses, and the original files are only ever read.

const CHUNK_BYTES = 64 * 1024;
const HEAD_BYTES = 12;
// Never through a link. Non-blocking, so a pipe cannot stall the start before it is refused.
const READ_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// The type each extension is stored as and the first bytes its file must start with (the check
// photos.ts makes before serving), so a saved error page or any other non-image is refused.
const IMAGE_TYPES: Record<string, { type: string; matches: (head: Buffer) => boolean }> = {
  jpg: {
    type: "image/jpeg",
    matches: (head) => head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff,
  },
  png: { type: "image/png", matches: (head) => head.subarray(0, 8).equals(PNG_SIGNATURE) },
  webp: {
    type: "image/webp",
    matches: (head) =>
      head.subarray(0, 4).toString("latin1") === "RIFF" &&
      head.subarray(8, 12).toString("latin1") === "WEBP",
  },
};

export interface MediaDirs {
  /** The private object folder: .work/open-media/objects for the server. */
  objectDir: string;
  /**
   * A folder of the catalog's bundled files to stage into `objectDir` (created when missing), for
   * tests and fixtures. Without it, every photo's object must already be in `objectDir`.
   */
  photoDir?: string;
  /**
   * The object manifest (photo key to {sha256, format, bytes}) to verify against when there is no
   * `photoDir`: assets/card-photos/objects.json unless a test passes its own.
   */
  manifest?: unknown;
}

/** One open_media row. Private: never read by readOpenData, the API, exports or logs. */
export interface MediaRow {
  photo_id: string;
  /** "<sha256 hex>.<format>" in the object folder; null for a remote-only reference. */
  object_key: string | null;
  byte_size: number | null;
  content_type: string | null;
  fit: CardPhotoFit;
  /** The picture's https address, or "" for an original made for this app. */
  uri: string;
  /** The full source: an https page or a plain name. */
  source: string;
}

/** Counts only, for the one startup line. */
export interface MediaCounts {
  /** Distinct objects the photos use, each verified or written by this run. */
  objects: number;
  /** Objects this run wrote; the rest were already in place. Always 0 without a photo folder. */
  added: number;
  /** Photos listed as a reference only, nothing downloaded. Always 0 without a photo folder. */
  remote: number;
}

interface Content {
  digest: string;
  size: number;
}

interface StoredObject extends Content {
  key: string;
  type: string;
}

/** A plain file opened to read, or null when nothing is there. Links and folders are refused. */
const openPlainFile = async (filePath: string, what: string): Promise<FileHandle | null> => {
  let file: FileHandle;
  try {
    file = await open(filePath, READ_FLAGS);
  } catch (error: any) {
    if (error?.code === "ENOENT") return null;
    if (error?.code === "ELOOP") throw new Error(`has a ${what} that is a link`);
    throw error;
  }
  try {
    if ((await file.stat()).isFile()) return file;
    throw new Error(`has a ${what} that is not a plain file`);
  } catch (error) {
    await file.close();
    throw error;
  }
};

/** The sha256 and size of a whole open file, read in fixed chunks and copied to `copy` if given. */
const readContent = async (file: FileHandle, copy?: FileHandle): Promise<Content> => {
  const hash = createHash("sha256");
  const buffer = Buffer.alloc(CHUNK_BYTES);
  let size = 0;
  for (;;) {
    const { bytesRead } = await file.read(buffer, 0, CHUNK_BYTES, size);
    if (bytesRead === 0) return { digest: hash.digest("hex"), size };
    hash.update(buffer.subarray(0, bytesRead));
    if (copy) {
      for (let written = 0; written < bytesRead;) {
        written += (await copy.write(buffer, written, bytesRead - written)).bytesWritten;
      }
    }
    size += bytesRead;
  }
};

/**
 * True when the object is in place and still holds exactly `content`, false when it is missing.
 * A link, a folder or changed bytes stop staging, and the object is left exactly as it is.
 */
const hasObject = async (objectPath: string, content: Content): Promise<boolean> => {
  const object = await openPlainFile(objectPath, "staged copy");
  if (!object) return false;
  try {
    if ((await readContent(object)).digest === content.digest) return true;
  } finally {
    await object.close();
  }
  throw new Error("has a staged copy that no longer matches its picture; move that copy aside");
};

/**
 * Writes a missing object from `source`, already read once as `content`: copied into a read-only
 * temp file beside it, checked again, flushed and then hard-linked under its key, which never
 * replaces a file that appeared meanwhile. The temp name is always removed. True when this call
 * wrote the object, false when another start wrote the same object first.
 */
const writeObject = async (
  source: FileHandle,
  content: Content,
  objectPath: string
): Promise<boolean> => {
  const tempPath = path.join(path.dirname(objectPath), `.staging-${randomUUID()}`);
  try {
    const temp = await open(tempPath, "wx", 0o400);
    try {
      if ((await readContent(source, temp)).digest !== content.digest) {
        throw new Error("has a bundled file that changed while it was staged");
      }
      await temp.sync();
    } finally {
      await temp.close();
    }
    await link(tempPath, objectPath);
    return true;
  } catch (error: any) {
    if (error?.code === "EEXIST" && (await hasObject(objectPath, content))) return false;
    throw error;
  } finally {
    await rm(tempPath, { force: true });
  }
};

/**
 * The rows of every photo from objects already in the store: each photo's manifest entry names
 * its object, which must be a plain file of exactly the recorded size, digest and format. Each
 * distinct object is read once, whole, and nothing is written. Any photo without a matching object
 * stops the import.
 */
const verifyStoredMedia = async (
  photos: readonly CardPhoto[],
  objectDir: string,
  manifest: unknown
): Promise<{ rows: MediaRow[]; counts: MediaCounts }> => {
  let folder;
  try {
    folder = await lstat(objectDir);
  } catch (error: any) {
    if (error?.code === "ENOENT") {
      throw new Error("Open media: the private object folder is missing.");
    }
    throw new Error(`Open media: the private object folder could not be read (${error?.code}).`);
  }
  if (!folder.isDirectory()) {
    throw new Error("Open media: the object folder must be a plain folder, not a link.");
  }
  // The size each verified object was checked at, so another entry naming it is checked too.
  const verified = new Map<string, number>();
  const rows: MediaRow[] = [];
  for (const photo of photos) {
    const object = photoObjectOf(manifest, photo.key);
    if (!object) {
      throw new Error(`Open media: photo ${photo.key} has no entry in the photo object manifest.`);
    }
    const key = objectKeyOf(object);
    if (verified.get(key) !== object.bytes) {
      let problem: string | undefined;
      try {
        ({ problem } = await readPhotoObject(objectDir, object));
      } catch (error: any) {
        // File system errors carry the path, so only their code is passed on.
        problem = `could not be read (${error?.code ?? "unknown error"})`;
      }
      if (problem) throw new Error(`Open media: photo ${photo.key} ${problem}.`);
      verified.set(key, object.bytes);
    }
    rows.push({
      photo_id: photo.key,
      object_key: key,
      byte_size: object.bytes,
      content_type: OBJECT_FORMATS[object.format].type,
      fit: photo.fit,
      uri: photo.uri,
      source: photo.source,
    });
  }
  return { rows, counts: { objects: verified.size, added: 0, remote: 0 } };
};

/**
 * Stages the bundled file of every photo from `photoDir` and returns their open_media rows in
 * order, with counts. A file must be a plain file that starts like its extension's image type,
 * and each object is written once: one already in place is read again and must still match, or
 * staging stops without touching it. Files are read one at a time in fixed chunks. Remote-only
 * photos stay references.
 */
const stageFromFolder = async (
  photos: readonly CardPhoto[],
  objectDir: string,
  photoDir: string
): Promise<{ rows: MediaRow[]; counts: MediaCounts }> => {
  await mkdir(objectDir, { recursive: true, mode: 0o700 });
  if (!(await lstat(objectDir)).isDirectory()) {
    throw new Error("Open media: the object folder must be a plain folder, not a link.");
  }
  const byFile = new Map<string, StoredObject>();
  const keys = new Set<string>();
  let added = 0;

  const stageFile = async (file: string): Promise<StoredObject> => {
    const extension = CARD_PHOTO_FILE_PATTERN.exec(file)?.[1];
    const image = extension ? IMAGE_TYPES[extension] : undefined;
    if (!extension || !image) throw new Error("has a bundled file name outside the catalog rules");
    const source = await openPlainFile(path.join(photoDir, file), "bundled file");
    if (!source) throw new Error("has no bundled file");
    try {
      const head = Buffer.alloc(HEAD_BYTES);
      const { bytesRead } = await source.read(head, 0, HEAD_BYTES, 0);
      if (!image.matches(head.subarray(0, bytesRead))) {
        throw new Error(`has a bundled file that is not a ${extension} picture`);
      }
      const content = await readContent(source);
      const key = `${content.digest}.${extension}`;
      const objectPath = path.join(objectDir, key);
      if (!keys.has(key) && !(await hasObject(objectPath, content))) {
        if (await writeObject(source, content, objectPath)) added += 1;
      }
      keys.add(key);
      return { ...content, key, type: image.type };
    } finally {
      await source.close();
    }
  };

  const rows: MediaRow[] = [];
  for (const photo of photos) {
    let object: StoredObject | null = null;
    if (photo.file) {
      try {
        object = byFile.get(photo.file) ?? (await stageFile(photo.file));
        byFile.set(photo.file, object);
      } catch (error: any) {
        // File system errors carry the path, so only their code is passed on.
        const reason =
          typeof error?.code === "string" ? `could not be staged (${error.code})` : error?.message;
        throw new Error(`Open media: photo ${photo.key} ${reason}.`);
      }
    }
    rows.push({
      photo_id: photo.key,
      object_key: object?.key ?? null,
      byte_size: object?.size ?? null,
      content_type: object?.type ?? null,
      fit: photo.fit,
      uri: photo.uri,
      source: photo.source,
    });
  }
  const remote = rows.filter((row) => row.object_key === null).length;
  return { rows, counts: { objects: keys.size, added, remote } };
};

/**
 * The open_media rows of every photo (each already passed toCardPhoto), in order, with counts.
 * Without `photoDir` every photo, bundled or remote-only, must have its verified object in
 * `objectDir` (the server's default); with it, bundled files are staged from that folder and
 * remote-only photos stay references. Errors name the photo id only, never a path, address or
 * object key.
 */
export const stageOpenMedia = async (
  photos: readonly CardPhoto[],
  { objectDir, photoDir, manifest }: MediaDirs
): Promise<{ rows: MediaRow[]; counts: MediaCounts }> => {
  if (photoDir !== undefined) return stageFromFolder(photos, objectDir, photoDir);
  let entries = manifest;
  if (entries === undefined) {
    try {
      entries = await readBundledManifest();
    } catch (error: any) {
      throw new Error(`Open media: ${error.message}.`);
    }
  }
  return verifyStoredMedia(photos, objectDir, entries);
};
