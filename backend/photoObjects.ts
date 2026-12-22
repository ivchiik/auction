import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, readFile, type FileHandle } from "node:fs/promises";
import path from "node:path";

// The private picture store, on this computer only. Every catalog photo's picture is one immutable
// object named by its content, "<sha256 hex>.<format>", in .work/open-media/objects (git-ignored).
// The tracked manifest assets/card-photos/objects.json maps each photo key to its
// {sha256, format, bytes} and holds no path or address. An object is used only once its size,
// digest and first bytes match that entry, so a changed, linked or unrelated file is never read as
// a photo. SVG objects are only checked as text: nothing here renders or runs them.

export const OBJECT_DIR = path.join(import.meta.dirname, "..", ".work", "open-media", "objects");
export const MANIFEST_PATH = path.join(
  import.meta.dirname,
  "..",
  "assets",
  "card-photos",
  "objects.json"
);

// Never through a link. Non-blocking, so a pipe cannot stall a read before it is refused.
const READ_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const SHA256 = /^[0-9a-f]{64}$/;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
// What may come before an SVG's root element: whitespace, the XML declaration, comments, a doctype.
const SVG_PROLOG = /^(?:\s+|<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[^\]]*\])?\s*>)/i;
// Active content an SVG picture never needs: script elements and event handler attributes.
const SVG_ACTIVE = /<script[\s/>]|<[^>]*\son[a-z]+\s*=/i;

export type ObjectFormat = "jpg" | "png" | "webp" | "svg";

/** True for UTF-8 text whose root element is <svg> and that carries no script or handler. */
const isSvg = (content: Buffer): boolean => {
  let text = content.toString("utf8");
  if (text.includes("\u0000") || SVG_ACTIVE.test(text)) return false;
  if (text.startsWith("\ufeff")) text = text.slice(1);
  for (let match = SVG_PROLOG.exec(text); match; match = SVG_PROLOG.exec(text)) {
    text = text.slice(match[0].length);
  }
  return /^<svg[\s/>]/i.test(text);
};

/** The type each format is recorded or sent as, and how its content must start. */
export const OBJECT_FORMATS: Readonly<
  Record<ObjectFormat, { type: string; matches: (content: Buffer) => boolean }>
> = {
  jpg: {
    type: "image/jpeg",
    matches: (content) => content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff,
  },
  png: { type: "image/png", matches: (content) => content.subarray(0, 8).equals(PNG_SIGNATURE) },
  webp: {
    type: "image/webp",
    matches: (content) =>
      content.subarray(0, 4).toString("latin1") === "RIFF" &&
      content.subarray(8, 12).toString("latin1") === "WEBP",
  },
  svg: { type: "image/svg+xml", matches: isSvg },
};

/** One manifest entry after its checks. */
export interface PhotoObject {
  sha256: string;
  format: ObjectFormat;
  bytes: number;
}

/** The checked bytes of an object, or what is wrong with it, phrased to follow "photo <id>". */
export type ObjectRead =
  { content: Buffer; problem?: never } | { content?: never; problem: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isFormat = (value: unknown): value is ObjectFormat =>
  typeof value === "string" && Object.hasOwn(OBJECT_FORMATS, value);

/** The manifest's entry for one photo key, or null when it is missing or breaks the contract. */
export const photoObjectOf = (manifest: unknown, key: string): PhotoObject | null => {
  if (!isRecord(manifest) || typeof key !== "string" || !Object.hasOwn(manifest, key)) return null;
  const entry = manifest[key];
  if (!isRecord(entry)) return null;
  const { sha256, format, bytes } = entry;
  if (typeof sha256 !== "string" || !SHA256.test(sha256) || !isFormat(format)) return null;
  if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes <= 0) return null;
  return { sha256, format, bytes };
};

/** "<sha256 hex>.<format>": the object's name in the store and its open_media key. */
export const objectKeyOf = ({ sha256, format }: PhotoObject): string => `${sha256}.${format}`;

/**
 * Reads one object and checks it against its entry: a plain file (never a link) of exactly the
 * recorded size, digest and format. File system errors other than a missing file or a link are
 * thrown as they are.
 */
export const readPhotoObject = async (
  objectDir: string,
  object: PhotoObject
): Promise<ObjectRead> => {
  let file: FileHandle;
  try {
    file = await open(path.join(objectDir, objectKeyOf(object)), READ_FLAGS);
  } catch (error: any) {
    if (error?.code === "ENOENT") return { problem: "has no picture in the private store" };
    if (error?.code === "ELOOP") return { problem: "has a stored picture that is a link" };
    throw error;
  }
  try {
    const stats = await file.stat();
    if (!stats.isFile()) return { problem: "has a stored picture that is not a plain file" };
    // The size is checked first, so a wrong file is never read whole.
    const content = stats.size === object.bytes ? await file.readFile() : null;
    if (!content || content.length !== object.bytes) {
      return { problem: "has a stored picture of the wrong size" };
    }
    if (createHash("sha256").update(content).digest("hex") !== object.sha256) {
      return { problem: "has a stored picture that does not match its digest" };
    }
    if (!OBJECT_FORMATS[object.format].matches(content)) {
      return { problem: `has a stored picture that is not valid ${object.format}` };
    }
    return { content };
  } finally {
    await file.close();
  }
};

let bundledManifest: Promise<Record<string, unknown>> | null = null;

/**
 * The tracked manifest, read once per process; a failed read is tried again next time. Throws
 * without a path when it is missing, is not JSON or is not an object of entries.
 */
export const readBundledManifest = (): Promise<Record<string, unknown>> => {
  bundledManifest ??= readFile(MANIFEST_PATH, "utf8")
    .then((text): Record<string, unknown> => {
      const manifest: unknown = JSON.parse(text);
      if (!isRecord(manifest)) throw new Error("not an object");
      return manifest;
    })
    .catch((error: any) => {
      bundledManifest = null;
      const reason = typeof error?.code === "string" ? error.code : "not valid";
      throw new Error(`assets/card-photos/objects.json could not be read (${reason})`);
    });
  return bundledManifest;
};
