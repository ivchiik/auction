// Loads the prepared photo review set (.work/open-media/review.json) and checks every record
// against the exact contract. One bad record refuses the whole set, so a decision never meets
// half-read data. Unknown extra keys are dropped; nothing here touches the network.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

export const ID_PATTERN = /^p[a-z0-9]{18}$/;
export const SHA256_PATTERN = /^[a-f0-9]{64}$/;
export const MIME = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  svg: "image/svg+xml",
};
const CARD_KEYS = ["id", "category", "name", "subtitle"];
const CANDIDATE_KEYS = ["title", "source", "previewUrl", "credit", "license", "licenseUrl"];
const TEXT_KEYS = ["label", "kind", "fit", "credit", "license", "source", "group", "attribution"];
const NULLABLE_KEYS = ["licenseUrl", "originalUrl", "proof"];
const LIST_KEYS = ["aliases", "flags", "checks"];
const PHOTO_KEYS = [
  "id",
  ...TEXT_KEYS,
  ...NULLABLE_KEYS,
  ...LIST_KEYS,
  "cards",
  "format",
  "width",
  "height",
  "bytes",
  "sha256",
  "candidates",
];
// The facts a decision is bound to. Any change makes earlier decisions stale.
export const RIGHTS_KEYS = [
  "id",
  "sha256",
  "bytes",
  "format",
  "credit",
  "license",
  "licenseUrl",
  "source",
  "originalUrl",
  "attribution",
  "proof",
];
const COMMONS_FILE = "https://commons.wikimedia.org/wiki/File:";
const PREVIEW_PREFIXES = ["https://upload.wikimedia.org/", "https://thumb.wikimedia.org/"];
const UNSAFE_URL_CHARS = /[\s\u0000-\u001f\u007f\\]/;

const isText = (value) => typeof value === "string";
const isTextList = (value) => Array.isArray(value) && value.every(isText);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isSizeOrNull = (value) => value === null || (Number.isFinite(value) && value > 0);
const hasPrefixUrl = (value, prefixes) =>
  isText(value) &&
  !UNSAFE_URL_CHARS.test(value) &&
  prefixes.some((prefix) => value.startsWith(prefix) && value.length > prefix.length);

const candidateProblem = (candidate) => {
  if (!isObject(candidate) || !CANDIDATE_KEYS.every((key) => isText(candidate[key]))) {
    return "candidates must be {title, source, previewUrl, credit, license, licenseUrl} strings";
  }
  if (!hasPrefixUrl(candidate.source, [COMMONS_FILE])) {
    return `candidate source must start with ${COMMONS_FILE}`;
  }
  if (!hasPrefixUrl(candidate.previewUrl, PREVIEW_PREFIXES)) {
    return "candidate previewUrl must be on upload.wikimedia.org or thumb.wikimedia.org";
  }
  return null;
};

// Returns why a record is unusable, or null when it matches the Photo contract.
export const photoProblem = (photo) => {
  if (!isObject(photo)) return "is not an object";
  if (!isText(photo.id) || !ID_PATTERN.test(photo.id)) return "id must match /^p[a-z0-9]{18}$/";
  if (!TEXT_KEYS.every((key) => isText(photo[key]))) {
    return `${TEXT_KEYS.join(", ")} must be strings`;
  }
  if (!NULLABLE_KEYS.every((key) => photo[key] === null || isText(photo[key]))) {
    return `${NULLABLE_KEYS.join(", ")} must be strings or null`;
  }
  if (!LIST_KEYS.every((key) => isTextList(photo[key]))) {
    return `${LIST_KEYS.join(", ")} must be lists of strings`;
  }
  const cardsOk = (card) => isObject(card) && CARD_KEYS.every((key) => isText(card[key]));
  if (!Array.isArray(photo.cards) || !photo.cards.every(cardsOk)) {
    return "cards must be {id, category, name, subtitle} strings";
  }
  if (!Object.hasOwn(MIME, photo.format)) return "format must be jpg, png, webp or svg";
  if (!isSizeOrNull(photo.width) || !isSizeOrNull(photo.height)) {
    return "width and height must be positive numbers";
  }
  if (!Number.isInteger(photo.bytes) || photo.bytes <= 0) return "bytes must be the file size";
  if (!isText(photo.sha256) || !SHA256_PATTERN.test(photo.sha256)) {
    return "sha256 must be 64 lowercase hex characters";
  }
  if (!Array.isArray(photo.candidates)) return "candidates must be a list";
  for (const candidate of photo.candidates) {
    const problem = candidateProblem(candidate);
    if (problem) return problem;
  }
  return null;
};

const pick = (value, keys) => Object.fromEntries(keys.map((key) => [key, value[key]]));

const pickPhoto = (photo) => ({
  ...pick(photo, PHOTO_KEYS),
  aliases: [...photo.aliases],
  flags: [...photo.flags],
  checks: [...photo.checks],
  cards: photo.cards.map((card) => pick(card, CARD_KEYS)),
  candidates: photo.candidates.map((candidate) => pick(candidate, CANDIDATE_KEYS)),
});

// Parses review.json text. Throws with a readable list of problems.
export const parseReview = (text, label = "review.json") => {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} is not valid JSON (${error.message}).`);
  }
  const problems = [];
  if (!isObject(data)) problems.push("the file must hold an object");
  if (data?.version !== 1) problems.push("version must be 1");
  if (!isText(data?.asOf)) problems.push("asOf must be a string");
  const items = Array.isArray(data?.items) ? data.items : [];
  if (!Array.isArray(data?.items)) problems.push("items must be a list");
  const seen = new Set();
  items.forEach((photo, index) => {
    const problem = photoProblem(photo);
    if (problem) problems.push(`items[${index}] ${problem}`);
    else if (seen.has(photo.id)) problems.push(`items[${index}] repeats id ${photo.id}`);
    else seen.add(photo.id);
  });
  if (problems.length) {
    const listed = problems.slice(0, 12).join("\n- ");
    throw new Error(`${label} refused (${problems.length} problems):\n- ${listed}`);
  }
  const photos = items.map(pickPhoto);
  return { asOf: data.asOf, items: photos, byId: new Map(photos.map((p) => [p.id, p])) };
};

// Reads review.json from disk; a link or non-file is refused.
export const loadReview = (path) => {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) {
    throw new Error("The review set .work/open-media/review.json is missing or not a file.");
  }
  return parseReview(readFileSync(path, "utf8"));
};

export const rightsSubject = (photo) => pick(photo, RIGHTS_KEYS);

// SHA-256 over the bound facts, in a fixed order.
export const fingerprint = (photo) =>
  createHash("sha256")
    .update(JSON.stringify(RIGHTS_KEYS.map((key) => photo[key])))
    .digest("hex");

// Copyable request text. The desk never sends it; the admin does, from their own mail. The scope
// matches the approval confirmations: Auction plus independent third-party developers.
export const permissionRequest = (photo) => {
  const where = photo.originalUrl ?? photo.source;
  const cards = [...new Set(photo.cards.map((card) => card.name))].join(", ");
  return [
    `Subject: Permission to use your photo "${photo.label}" in Auction and by other developers`,
    "",
    `Hello ${photo.credit || "there"},`,
    "",
    `We make Auction, a mobile party game for iOS and Android. We would like to use your photo ` +
      `"${photo.label}"${cards ? ` (for ${cards})` : ""}, listed at ${where} under ${photo.license}.`,
    "We also plan to offer it through our photo API to independent third-party developers, " +
      "who are not part of our team, for their own apps, games and websites.",
    "",
    "May we have your written permission, worldwide, for all of these:",
    "1. App use: showing the photo in Auction, including free, paid and other commercial " +
      "releases and app store listings.",
    "2. Hosting and download: storing the photo on our servers so that Auction and independent " +
      "third-party developers can download it through our API.",
    "3. Commercial redistribution by third parties: those developers may show and redistribute " +
      "the photo in their own free and commercial products.",
    "4. Adaptation and credit: cropping, resizing, compressing and converting the file format, " +
      "by us and by those developers, with the credit below.",
    "5. Grant: either you grant these rights to each developer directly, or you allow us to " +
      "sublicense them on the same terms.",
    "",
    `We would credit it exactly as: ${photo.attribution || photo.credit}`,
    "Please tell us if you prefer a different credit.",
    "",
    "Please also tell us any terms, end date or other constraints, such as regions, kinds of " +
      "product or a notice that must accompany the photo. If none apply, please say that the " +
      "permission has no time limit.",
    "",
    "If the photo shows a person, please confirm whether they (or their estate) agree to the use " +
      "of their likeness, or tell us whom we should ask.",
    "",
    "A short reply confirming each point, or your conditions, is all we need. Thank you.",
  ].join("\n");
};
