// Card photo index. Run it after adding or removing photos:
//   node scripts/index-card-photos.mjs             check everything, then write the bundled lookup
//   node scripts/index-card-photos.mjs --check     check everything and that the lookup is current
//   node scripts/index-card-photos.mjs --no-media  for a checkout without the private pictures:
//                                                  check the three files, bundle no photos
//
// The pictures are not in the repository. Each is one object named by its content,
// "<sha256>.<format>", in the git-ignored private store .work/open-media/objects, and
// assets/card-photos/objects.json maps every photo key to its {sha256, format, bytes}, with no
// path or address. This checks catalog.json against the contract src/data/cardPhoto.ts reads
// (keep the two in step) and objects.json against the catalog, then reads every object: a plain
// file of exactly the recorded size and digest whose content really is its format. A copy still
// in assets/card-photos must be its object's exact bytes. assets/card-photos/accuracy.json decides
// which photos the game may show, by the rules of src/data/cardPhotoDisplay.ts (keep the two in
// step); an entry that clears nothing is a warning, and that card shows its monogram. It writes
// src/components/CardArt/photoAssets.ts: one static require per offline file of a cleared photo,
// pointing at that photo's object in the store, so Metro packs exactly the offline photos the
// game can show from one copy and the app loads each one only when it is first shown. Nothing is
// written while any error remains. --no-media reads nothing private and writes a lookup with no
// bundled photo.
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PHOTO_DIR = join(ROOT, "assets", "card-photos");
const CATALOG_PATH = join(PHOTO_DIR, "catalog.json");
const OBJECTS_PATH = join(PHOTO_DIR, "objects.json");
const ACCURACY_PATH = join(PHOTO_DIR, "accuracy.json");
const DATA_FILES = new Set(["catalog.json", "objects.json", "accuracy.json"]);
const OBJECT_DIR = join(ROOT, ".work", "open-media", "objects");
const OUTPUT_PATH = join(ROOT, "src", "components", "CardArt", "photoAssets.ts");
const REQUIRE_BASE = relative(dirname(OUTPUT_PATH), OBJECT_DIR).split("\\").join("/");
const OPTIONS = new Set(["--check", "--no-media"]);
const IS_CHECK = process.argv.includes("--check");
const IS_NO_MEDIA = process.argv.includes("--no-media");

// Same rules as src/data/cardPhoto.ts.
const FILE_PATTERN = /^p[a-z0-9]+\.(jpg|png|webp)$/;
const HTTPS_URL =
  /^https:\/\/((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?::\d{1,5})?(?:[/?#]\S*)?$/i;
const KINDS = new Set(["subject", "related"]);
const FITS = new Set(["cover", "contain"]);
const TEXT_FIELDS = ["uri", "credit", "source", "license", "label"];
const SOCCER_POOL_PREFIX = "soccer-pool-";
const SOCCER_ERAS = ["current", "alltime"];
// Same rules as src/data/cardPhotoDisplay.ts.
const ACCURACY_VERSION = 1;
const REVIEWED_FIELDS = ["uri", "label", "kind", "source"];
// Same rules as backend/photoObjects.ts and src/components/CardArt/photoResolver.ts.
const PHOTO_KEY = /^p[a-z0-9]{18}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const OBJECT_FIELDS = "bytes,format,sha256";
const LARGE_FILE_BYTES = 750 * 1024;
const MAX_LISTED = 40;
// Never through a link. Non-blocking, so a pipe cannot stall the check before it is refused.
const READ_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

// What may come before an SVG's root element, and active content an SVG picture never needs.
const SVG_PROLOG = /^(?:\s+|<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[^\]]*\])?\s*>)/i;
const SVG_ACTIVE = /<script[\s/>]|<[^>]*\son[a-z]+\s*=/i;

const isSvg = (bytes) => {
  let text = bytes.toString("utf8");
  if (text.includes("\u0000") || SVG_ACTIVE.test(text)) return false;
  if (text.startsWith("\ufeff")) text = text.slice(1);
  for (let match = SVG_PROLOG.exec(text); match; match = SVG_PROLOG.exec(text)) {
    text = text.slice(match[0].length);
  }
  return /^<svg[\s/>]/i.test(text);
};

/** How the content of each object format starts. Bundled files are jpg, png or webp only. */
const SIGNATURES = {
  jpg: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  png: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  webp: (bytes) =>
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP",
  svg: isSvg,
};

const errors = [];
const warnings = [];

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim().length > 0;
const isHttps = (value) => typeof value === "string" && HTTPS_URL.test(value);
const sha256Of = (bytes) => createHash("sha256").update(bytes).digest("hex");
const objectName = ({ sha256, format }) => `${sha256}.${format}`;
const own = (record, key) => (Object.hasOwn(record, key) ? record[key] : undefined);

/** A soccer pool card's player key, as src/data/cardPhoto.ts derives it, or null. */
const soccerPhotoKeyOf = (cardId) => {
  if (!cardId.startsWith(SOCCER_POOL_PREFIX)) return null;
  const split = cardId.indexOf("--");
  if (split < 0) return null;
  const packId = cardId.slice(0, split);
  const slug = cardId.slice(split + 2);
  if (slug.length === 0 || /\s/.test(slug)) return null;
  const era = SOCCER_ERAS.find((name) => packId.endsWith(`-${name}`));
  return era ? `${era}--${slug}` : null;
};

/** The whole content of a plain file, null for a link or anything else, undefined if missing. */
const readPlainFile = (path, size = null) => {
  let handle;
  try {
    handle = openSync(path, READ_FLAGS);
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    if (error.code === "ELOOP") return null;
    throw error;
  }
  try {
    const stats = fstatSync(handle);
    if (!stats.isFile()) return null;
    // A file of the wrong size is never read whole.
    return size === null || stats.size === size ? readFileSync(handle) : Buffer.alloc(0);
  } finally {
    closeSync(handle);
  }
};

const checkPhoto = (key, photo) => {
  const where = `photos["${key}"]`;
  if (!isRecord(photo)) {
    errors.push(`${where} is not an object`);
    return;
  }
  // An original made for this app has no address: its uri is exactly "" and its file is bundled.
  const isOriginal = photo.uri === "";
  for (const field of TEXT_FIELDS) {
    if (field === "uri" && isOriginal) continue;
    if (!isText(photo[field])) errors.push(`${where}.${field} must be a non-empty string`);
  }
  if (isOriginal && (typeof photo.file !== "string" || !FILE_PATTERN.test(photo.file))) {
    errors.push(`${where}.uri may be empty only for a photo with a bundled file`);
  }
  if (isText(photo.uri) && !isHttps(photo.uri.trim())) {
    errors.push(`${where}.uri must be an https address`);
  }
  if (typeof photo.licenseUrl !== "string") {
    errors.push(`${where}.licenseUrl must be a string (empty when there is none)`);
  } else if (photo.licenseUrl.trim() && !isHttps(photo.licenseUrl.trim())) {
    errors.push(`${where}.licenseUrl must be empty or an https address`);
  }
  if (isText(photo.source) && photo.source.includes("://") && !isHttps(photo.source.trim())) {
    errors.push(`${where}.source must be a plain name or an https address`);
  }
  if (!KINDS.has(photo.kind)) errors.push(`${where}.kind must be "subject" or "related"`);
  if (!FITS.has(photo.fit)) errors.push(`${where}.fit must be "cover" or "contain"`);
  if (photo.kind === "related" && isText(photo.label) && !photo.label.includes("·")) {
    warnings.push(`${where}.label should name the relation, like "Setting · Venice"`);
  }
  if (typeof photo.file !== "string") {
    errors.push(`${where}.file must be a string (empty for a remote-only photo)`);
  } else if (photo.file && !FILE_PATTERN.test(photo.file)) {
    errors.push(`${where}.file "${photo.file}" must match ${FILE_PATTERN}`);
  }
};

/** The checked objects.json entry of every photo key, after the coverage checks. */
const checkManifest = (objects, photos) => {
  const entries = new Map();
  for (const [key, entry] of Object.entries(objects)) {
    const where = `objects["${key}"]`;
    if (!PHOTO_KEY.test(key)) {
      errors.push(`${where}: a photo key is "p" and 18 lower-case letters or digits`);
      continue;
    }
    if (!Object.hasOwn(photos, key)) warnings.push(`${where} is not a photo in catalog.json`);
    if (!isRecord(entry) || Object.keys(entry).sort().join() !== OBJECT_FIELDS) {
      errors.push(`${where} must be exactly {sha256, format, bytes}`);
      continue;
    }
    const { sha256, format, bytes } = entry;
    if (typeof sha256 !== "string" || !SHA256.test(sha256)) {
      errors.push(`${where}.sha256 must be 64 lower-case hex digits`);
    } else if (!Object.hasOwn(SIGNATURES, format)) {
      errors.push(`${where}.format must be one of ${Object.keys(SIGNATURES).join(", ")}`);
    } else if (!Number.isSafeInteger(bytes) || bytes <= 0) {
      errors.push(`${where}.bytes must be a positive whole number`);
    } else {
      entries.set(key, { sha256, format, bytes });
    }
  }
  for (const key of Object.keys(photos)) {
    if (!Object.hasOwn(objects, key)) errors.push(`photos["${key}"] has no entry in objects.json`);
  }
  return entries;
};

/** Each bundled file name's owner key and object, after the duplicate and format checks. */
const checkBundled = (photos, entries) => {
  const owners = new Map();
  const bundled = new Map();
  for (const [key, photo] of Object.entries(photos)) {
    if (!isRecord(photo) || typeof photo.file !== "string" || !FILE_PATTERN.test(photo.file)) {
      continue;
    }
    const { file } = photo;
    if (owners.has(file)) {
      errors.push(`file "${file}" is used by both "${owners.get(file)}" and "${key}"`);
      continue;
    }
    owners.set(file, key);
    const object = entries.get(key);
    if (!object) continue;
    const extension = file.slice(file.lastIndexOf(".") + 1);
    if (object.format !== extension) {
      errors.push(`photos["${key}"].file "${file}" is ${extension}, its object ${object.format}`);
      continue;
    }
    bundled.set(file, object);
  }
  return { owners, bundled };
};

/**
 * The photo keys accuracy.json clears for display, as src/data/cardPhotoDisplay.ts decides: an
 * exact allowed id paired with exactly the photo the catalog gives it (its own mapping, or for a
 * soccer pool card without one its player's), a review whose fields are the catalog's own text,
 * and a reviewed sha256 that is the photo's checked object. An entry that clears nothing is a
 * warning: the game shows that card's monogram.
 */
const clearedPhotoKeys = (accuracy, byCard, photos, entries) => {
  const cleared = new Set();
  const reasons = new Map();
  const photoReason = (key) => {
    if (reasons.has(key)) return reasons.get(key);
    const photo = own(photos, key);
    const review = own(accuracy.photos, key);
    let reason = null;
    if (!PHOTO_KEY.test(key) || !isRecord(photo)) {
      reason = "is not a catalog photo";
    } else if (!isRecord(review)) {
      reason = "has no review in accuracy.json photos";
    } else {
      const changed = REVIEWED_FIELDS.filter(
        (field) =>
          typeof own(review, field) !== "string" || own(review, field) !== own(photo, field)
      );
      const sha256 = own(review, "sha256");
      if (changed.length > 0) {
        reason = `has a review that differs from catalog.json in ${changed.join(", ")}`;
      } else if (typeof sha256 !== "string" || !SHA256.test(sha256)) {
        reason = "has a review sha256 that is not 64 lower-case hex digits";
      } else if (entries.get(key)?.sha256 !== sha256) {
        reason = "has a review sha256 that is not its object in objects.json";
      }
    }
    reasons.set(key, reason);
    return reason;
  };
  const stale = [];
  for (const [cardId, key] of Object.entries(accuracy.allowed)) {
    const playerKey = Object.hasOwn(byCard, cardId) ? null : soccerPhotoKeyOf(cardId);
    const paired = playerKey ? own(byCard, playerKey) : own(byCard, cardId);
    let reason = null;
    if (typeof key !== "string" || paired === undefined) {
      reason = "is not a card the catalog maps";
    } else if (paired !== key) {
      reason = `lists ${key}, but catalog.json pairs it with ${paired}`;
    } else {
      reason = photoReason(key) && `lists ${key}, which ${photoReason(key)}`;
    }
    if (reason) stale.push(`accuracy.json allowed["${cardId}"] ${reason}; it shows its monogram`);
    else cleared.add(key);
  }
  return { cleared, stale };
};

/** Copies still in assets/card-photos: each must be its object's exact bytes. Returns the count. */
const checkRepositoryCopies = (owners, entries) => {
  let copies = 0;
  for (const name of readdirSync(PHOTO_DIR)) {
    if (DATA_FILES.has(name) || name.startsWith(".")) continue;
    if (!owners.has(name)) {
      warnings.push(`"${name}" in assets/card-photos is not a catalog photo and is not bundled`);
      continue;
    }
    const object = entries.get(owners.get(name));
    if (!object) continue;
    copies += 1;
    const content = readPlainFile(join(PHOTO_DIR, name));
    if (!content) {
      errors.push(`"${name}" in assets/card-photos is not a plain file`);
    } else if (content.length !== object.bytes || sha256Of(content) !== object.sha256) {
      errors.push(`"${name}" in assets/card-photos differs from its object in objects.json`);
    }
  }
  return copies;
};

/** Reads every photo's object in the private store once. Returns their total size. */
const checkObjects = (entries) => {
  let folder = null;
  try {
    folder = lstatSync(OBJECT_DIR);
  } catch {
    // Reported below.
  }
  if (!folder?.isDirectory()) {
    errors.push(
      "The private store .work/open-media/objects is missing or is not a plain folder. " +
        "For a checkout without photos, run with --no-media."
    );
    return 0;
  }
  const checked = new Map();
  let total = 0;
  for (const [key, object] of entries) {
    const name = objectName(object);
    if (checked.has(name)) {
      if (checked.get(name) !== object.bytes) errors.push(`photos["${key}"] object has two sizes`);
      continue;
    }
    checked.set(name, object.bytes);
    const where = `photos["${key}"] object`;
    let content;
    try {
      content = readPlainFile(join(OBJECT_DIR, name), object.bytes);
    } catch (error) {
      errors.push(`${where} could not be read (${error.code})`);
      continue;
    }
    if (content === undefined) {
      errors.push(`${where} is missing from the private store`);
    } else if (content === null) {
      errors.push(`${where} is a link or not a plain file`);
    } else if (content.length !== object.bytes) {
      errors.push(`${where} is not ${object.bytes} bytes`);
    } else if (sha256Of(content) !== object.sha256) {
      errors.push(`${where} does not match its sha256`);
    } else if (!SIGNATURES[object.format](content)) {
      errors.push(`${where} is not valid ${object.format}`);
    } else {
      total += object.bytes;
    }
  }
  return total;
};

const renderLookup = (bundled) => {
  const files = [...bundled.keys()].sort();
  const header = [
    "// Generated by scripts/index-card-photos.mjs from assets/card-photos/catalog.json,",
    "// objects.json and accuracy.json; do not edit. After changing photos, run the script again.",
    IS_NO_MEDIA
      ? "// Written with --no-media: this build bundles no photos."
      : "// Each file is a cleared photo's object in the private store .work/open-media/objects.",
    "",
  ];
  const entries = files.map(
    (file) => `  "${file}": () => require("${REQUIRE_BASE}/${objectName(bundled.get(file))}"),`
  );
  const table =
    files.length > 0
      ? [
          "// Metro bundles each file below; the require returns its asset id when it first runs.",
          "declare const require: (path: string) => number;",
          "",
          "/** Bundled photos by file name. Each file is required only when it is first shown. */",
          "const PHOTO_FILES: Readonly<Record<string, () => number>> = {",
          ...entries,
          "};",
        ]
      : [
          "/** Bundled photos by file name. Each file is required only when it is first shown. */",
          "const PHOTO_FILES: Readonly<Record<string, () => number>> = {};",
        ];
  return [
    ...header,
    ...table,
    "",
    "/** The bundled image for a catalog file name, or null when this build does not bundle it. */",
    "export const localPhotoSource = (file: string): number | null =>",
    "  Object.prototype.hasOwnProperty.call(PHOTO_FILES, file) ? PHOTO_FILES[file]() : null;",
    "",
  ].join("\n");
};

/** Formats with the repository's Prettier settings, so `npm run format:check` stays green. */
const formatted = async (source) => {
  try {
    const prettier = await import("prettier");
    const options = (await prettier.resolveConfig(OUTPUT_PATH)) ?? {};
    return await prettier.format(source, { ...options, filepath: OUTPUT_PATH });
  } catch (error) {
    warnings.push(`Prettier unavailable, wrote the lookup unformatted (${error.message})`);
    return source;
  }
};

const report = (title, lines) => {
  if (lines.length === 0) return;
  console.log(`\n${title} (${lines.length}):`);
  for (const line of lines.slice(0, MAX_LISTED)) console.log(`  - ${line}`);
  if (lines.length > MAX_LISTED) console.log(`  … and ${lines.length - MAX_LISTED} more`);
};

const readJson = (path, name, shape) => {
  let value = null;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    console.error(`Cannot read assets/card-photos/${name}: ${error.message}`);
    process.exit(1);
  }
  if (!isRecord(value)) {
    console.error(`${name} must be ${shape}`);
    process.exit(1);
  }
  return value;
};

const megabytes = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const main = async () => {
  const unknown = process.argv.slice(2).filter((option) => !OPTIONS.has(option));
  if (unknown.length > 0) {
    console.error(`Unknown option ${unknown.join(", ")}: use --check and/or --no-media.`);
    process.exit(1);
  }
  const catalog = readJson(CATALOG_PATH, "catalog.json", '{"byCard": {...}, "photos": {...}}');
  if (!isRecord(catalog.byCard) || !isRecord(catalog.photos)) {
    console.error('catalog.json must be {"byCard": {...}, "photos": {...}}');
    process.exit(1);
  }
  const objects = readJson(OBJECTS_PATH, "objects.json", "an object of photo keys");
  const accuracyShape = `{"version": ${ACCURACY_VERSION}, "allowed": {...}, "photos": {...}}`;
  const accuracy = readJson(ACCURACY_PATH, "accuracy.json", accuracyShape);
  if (
    own(accuracy, "version") !== ACCURACY_VERSION ||
    !isRecord(own(accuracy, "allowed")) ||
    !isRecord(own(accuracy, "photos"))
  ) {
    console.error(`accuracy.json must be ${accuracyShape}`);
    process.exit(1);
  }
  const { byCard, photos } = catalog;

  const mapped = new Set();
  for (const [cardId, key] of Object.entries(byCard)) {
    if (!cardId.trim()) errors.push("byCard has an empty card id");
    if (typeof key !== "string" || !Object.hasOwn(photos, key)) {
      errors.push(`byCard["${cardId}"] points to a photo that does not exist`);
      continue;
    }
    mapped.add(key);
  }
  for (const [key, photo] of Object.entries(photos)) {
    checkPhoto(key, photo);
    if (!mapped.has(key)) warnings.push(`photos["${key}"] is not used by any card`);
  }
  const entries = checkManifest(objects, photos);
  const { owners, bundled } = checkBundled(photos, entries);
  const copies = checkRepositoryCopies(owners, entries);
  // Only catalog photos' objects are read; an entry for anything else is a warning above.
  const photoEntries = new Map([...entries].filter(([key]) => Object.hasOwn(photos, key)));
  const stored = IS_NO_MEDIA ? 0 : checkObjects(photoEntries);
  // Every object is checked above; only the offline files of photos the game may show are bundled.
  const { cleared, stale } = clearedPhotoKeys(accuracy, byCard, photos, entries);
  warnings.push(...stale);
  const shown = new Map([...bundled].filter(([file]) => cleared.has(owners.get(file))));
  if (!IS_NO_MEDIA) {
    for (const [file, object] of shown) {
      if (object.bytes > LARGE_FILE_BYTES) {
        warnings.push(`"${file}" is ${(object.bytes / 1024).toFixed(0)} KB; consider resizing it`);
      }
    }
  }

  report("Warnings", warnings);
  if (errors.length > 0) {
    report("Errors", errors);
    console.error(`\nNo lookup written: fix the ${errors.length} error(s) above.`);
    process.exit(1);
  }

  const included = IS_NO_MEDIA ? new Map() : shown;
  const source = await formatted(renderLookup(included));
  const outputName = relative(ROOT, OUTPUT_PATH);
  if (IS_CHECK) {
    let current = "";
    try {
      current = readFileSync(OUTPUT_PATH, "utf8");
    } catch {
      // A missing lookup counts as out of date.
    }
    if (current !== source) {
      const command = `node scripts/index-card-photos.mjs${IS_NO_MEDIA ? " --no-media" : ""}`;
      console.error(`\n${outputName} is out of date: run ${command}`);
      process.exit(1);
    }
  } else {
    writeFileSync(OUTPUT_PATH, source);
  }

  const bundledBytes = [...included.values()].reduce((sum, object) => sum + object.bytes, 0);
  console.log(
    `\n${IS_CHECK ? "Checked" : "Wrote"} ${outputName}: ${included.size} bundled photos ` +
      `(${megabytes(bundledBytes)}) of ${bundled.size} offline files, for ${mapped.size} mapped ` +
      `photos and ${Object.keys(byCard).length} card ids. accuracy.json clears ${cleared.size} ` +
      `photos for ${Object.keys(accuracy.allowed).length - stale.length} card ids. ` +
      (IS_NO_MEDIA
        ? "Private store not read (--no-media)."
        : `${photoEntries.size} photos' objects verified (${megabytes(stored)} in all).`) +
      (copies > 0 ? ` ${copies} repository copies match their objects.` : "")
  );
};

await main();
