// Approved portraits for character roster cards, in builds on this computer only. Run it from the
// project root with `node --import tsx scripts/index-roster-portraits.ts` and:
//   --review <file>          check the private review, then enable what it approves
//   --review <file> --check  check that exactly those portraits are enabled; changes nothing
//   --no-media               enable none, as in the repository and every public build
//   --no-media --check       fail while any is enabled; changes nothing
//
// The review is {"version": 1, "records": [...]}, at most one record per card and only the fields
// in FIELDS, each once. A portrait is enabled when its record has match "verified" and gameUse
// "approved", the evidence for them, a credit, a source and a license; when its name, series and
// edition are the card's current ones; and when .work/roster-portraits/objects/<sha256>.<format>
// has exactly that content, size and type. A record with another decision is left out. The script
// reads decisions someone made. It never makes one, and nothing it checks is a permission.
//
// The app shows the credit, source and license as plain text. One that denies what it should state
// ("No license") or holds an address or a path is refused. So are Creative Commons and similar
// licenses, for now: they are shown with a link, and a roster portrait has none.
//
// Enabled portraits go to src/data/rosterPortraits.native.ts, which is git-ignored and which Metro
// picks over the empty src/data/rosterPortraits.ts. The file holds what the app shows, never the
// evidence or a decision. Any problem enables nothing: the file is removed, and every roster card
// is drawn until the review is sound. A running Metro doesn't notice a new file, so restart it.
// Run --no-media before a build that leaves this computer.
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import type { RosterPortrait } from "../src/data/cardPhotoDisplay";
import { getRosterIdentity } from "../src/data/characterRosters/identity";
import { mentionsSource } from "./sourcePatterns.mjs";

/** What the app gets of an approved record; the generated file adds each portrait's require. */
type Portrait = Omit<RosterPortrait, "asset">;
type Picture = Pick<Portrait, "sha256" | "format" | "bytes">;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OBJECT_DIR = join(ROOT, ".work", "roster-portraits", "objects");
const OUTPUT_PATH = join(ROOT, "src", "data", "rosterPortraits.native.ts");
const OUTPUT_NAME = relative(ROOT, OUTPUT_PATH);
const REQUIRE_BASE = relative(dirname(OUTPUT_PATH), OBJECT_DIR).split("\\").join("/");

const REVIEW_VERSION = 1;
const IDENTITY_FIELDS = ["name", "series", "edition"] as const;
/** Shown in the app with the portrait, before the reveal too. */
const SHOWN_FIELDS = ["credit", "source", "license"] as const;
const FIELDS: readonly string[] = [
  "cardId",
  ...IDENTITY_FIELDS,
  "sha256",
  "format",
  "bytes",
  "match",
  "gameUse",
  "evidence",
  ...SHOWN_FIELDS,
  "fit",
];
const MATCHES = ["verified", "review", "incorrect"] as const;
const GAME_USES = ["approved", "pending", "hold"] as const;
const FITS = ["cover", "contain"] as const;
const FORMATS = ["jpg", "png", "webp"] as const;

const SHA256 = /^[0-9a-f]{64}$/;
const MAX_TEXT = 200;
const MAX_LISTED = 40;
/** Something typed so the field isn't empty, or a decision given as its own evidence. */
const PLACEHOLDER =
  /^(?:approved|n\/?a|no|none|null|ok|pending|tb[acd]|todo|unknown|verified|yes)$/i;
/** Words that deny or leave open what a field should state: "No license", "Not documented". */
const DENIAL_WORDS = [
  // But "No. 12" is a number, and "Shingeki no Kyojin" a title.
  String.raw`no(?!\.\s*\d|\s+kyojin)`,
  String.raw`\p{L}+n['’]t`,
  "not|none|never|nothing|nobody|cannot|without",
  "missing|lack(?:s|ing)?|pending|awaiting|on hold|n/a|tb[acd]|todo",
  String.raw`to\s+be\s+confirmed`,
  "denied|refused|rejected|declined|prohibited|revoked|withdrawn|expired|incorrect",
  "un(?:approved|attributed|authori[sz]ed|certain|clear(?:ed)?|confirmed|credited)",
  "un(?:decided|documented|identified|known|licen[cs]ed|verified)",
];
const DENIAL = new RegExp(`(?<!\\p{L})(?:${DENIAL_WORDS.join("|")})(?![\\p{L}\\p{M}])`, "iu");
/** Creative Commons by any of its names, and other public licenses that are shown with a link. */
const LINKED_LICENSE =
  /creative[\W_]*commons|share[\W_]*alike|(?<!\p{L})(?:cc(?:by|(?!\p{L}))|by-(?:sa|nc|nd)|by\s+(?:sa|nc|nd)(?![\p{L}\p{M}])|attribution[\W_]+(?:\d|non[\W_]*commercial|no[\W_]*deriv)|gnu|gfdl|[al]?gpl|(?:public|free art|open(?: \p{L}+)?) licen[cs]e)/iu;
/**
 * A link or any other scheme, a web or mail address, a path, markup or a line break. A slash only
 * separates names when it has spaces around it.
 */
const UNSAFE_TEXT =
  /[a-z][\w+.-]*:\S|\bwww\.|\b[\w-]+\.(?:com|org|net|io|co|gov|edu)\b|\S@\S|(?<!\s)\/|\/(?!\s)|[\\<>]|\.(?:jpe?g|png|webp|gif|svg|pdf)\b|\p{Cc}/iu;
/** Any other domain or file name, such as "example.tv", but not initials: "J.R. Test", "J.Test". */
const DOTTED_NAME = /\.(?:\p{Ll}{2}|\p{Lu}{2})|\p{L}{2}\.\p{L}{2}/u;
const RATING_TERM = /\b(?:rat(?:ed|ings?)|scor(?:ed|es?|ing)|rank(?:ed|ings?|s)?|favou?rites?)\b/i;
// Never through a link. Non-blocking, so a pipe cannot stall the check before it is refused.
const READ_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/** How the content of each format starts. */
const SIGNATURES: Record<Portrait["format"], (bytes: Buffer) => boolean> = {
  jpg: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  png: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  webp: (bytes) =>
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP",
};

// Card ids and field names only: nothing private from the review is ever printed.
const problems: string[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  values.find((entry) => entry === value) ?? null;

/** What stops the evidence, or a text the app shows, from supporting an approval; or null. */
const statementProblem = (value: unknown): string | null => {
  if (typeof value !== "string" || !/\p{L}/u.test(value) || PLACEHOLDER.test(value.trim())) {
    return "is missing";
  }
  if (DENIAL.test(value)) {
    return "reads as missing, refused or undecided (a word like no, not, unknown or expired)";
  }
  return LINKED_LICENSE.test(value)
    ? "names Creative Commons (CC) or a similar license. Those are shown with a link, which a " +
        "roster portrait cannot have, so keep the record on hold"
    : null;
};

const shownTextProblem = (value: unknown): string | null => {
  const problem = statementProblem(value);
  if (problem) return problem;
  const text = String(value).trim();
  if (text.length > MAX_TEXT) return `is longer than ${MAX_TEXT} characters`;
  if (UNSAFE_TEXT.test(text) || DOTTED_NAME.test(text)) {
    return "must be plain text, without an address or a path";
  }
  if (RATING_TERM.test(text)) return "mentions a rating, and players can read it before the reveal";
  return mentionsSource(text) ? "names the card-data source" : null;
};

/** Reads the stored file once; null when it is exactly the reviewed picture. */
const pictureProblem = ({ sha256, format, bytes }: Picture): string | null => {
  let handle: number;
  try {
    handle = openSync(join(OBJECT_DIR, `${sha256}.${format}`), READ_FLAGS);
  } catch {
    return "its picture is missing from .work/roster-portraits/objects, or is a link";
  }
  try {
    const stats = fstatSync(handle);
    if (!stats.isFile()) return "its picture is not a plain file";
    if (stats.size !== bytes) return `its picture is not ${bytes} bytes`;
    const content = readFileSync(handle);
    if (createHash("sha256").update(content).digest("hex") !== sha256) {
      return "its picture does not match its sha256";
    }
    return SIGNATURES[format](content) ? null : `its picture is not a ${format} file`;
  } finally {
    closeSync(handle);
  }
};

/** The portrait of one approved record. Null without a problem means it is not approved. */
const readRecord = (raw: unknown, index: number, seen: Set<string>): Portrait | null => {
  const cardId = isRecord(raw) && typeof raw.cardId === "string" ? raw.cardId : "";
  const card = getRosterIdentity(cardId);
  if (!isRecord(raw) || !card) {
    problems.push(`records[${index}]: cardId is not the id of a roster card`);
    return null;
  }
  const found: string[] = [];
  const finish = (portrait: Portrait | null) => {
    problems.push(...found.map((problem) => `records[${index}] ${cardId}: ${problem}`));
    return portrait;
  };

  if (seen.has(cardId)) found.push("the card already has a record");
  seen.add(cardId);
  // A field this script doesn't know may be a condition it would otherwise ignore.
  const unknown = Object.keys(raw).filter((field) => !FIELDS.includes(field));
  if (unknown.length > 0) found.push(`unknown fields: ${unknown.join(", ")}`);
  for (const field of IDENTITY_FIELDS) {
    if (raw[field] !== card[field]) found.push(`${field} is not the card's current ${field}`);
  }
  const match = oneOf(MATCHES, raw.match);
  const gameUse = oneOf(GAME_USES, raw.gameUse);
  if (!match) found.push(`match must be one of ${MATCHES.join(", ")}`);
  if (!gameUse) found.push(`gameUse must be one of ${GAME_USES.join(", ")}`);
  if (match !== "verified" || gameUse !== "approved") return finish(null);

  const evidence = statementProblem(raw.evidence);
  if (evidence) found.push(`evidence for the match and the approval ${evidence}`);
  for (const field of SHOWN_FIELDS) {
    const problem = shownTextProblem(raw[field]);
    if (problem) found.push(`${field} ${problem}`);
  }
  const fit = oneOf(FITS, raw.fit);
  const format = oneOf(FORMATS, raw.format);
  const { sha256, bytes } = raw;
  if (!fit) found.push(`fit must be one of ${FITS.join(", ")}`);
  if (!format) found.push(`format must be one of ${FORMATS.join(", ")}`);
  if (typeof sha256 !== "string" || !SHA256.test(sha256)) {
    found.push("sha256 must be 64 lower-case hex digits");
    return finish(null);
  }
  if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes <= 0) {
    found.push("bytes must be a positive whole number");
    return finish(null);
  }
  const picture = format ? pictureProblem({ sha256, format, bytes }) : null;
  if (picture) found.push(picture);
  if (!fit || !format || found.length > 0) return finish(null);
  const [credit, source, license] = SHOWN_FIELDS.map((field) => String(raw[field]).trim());
  return { cardId, ...card, sha256, format, bytes, credit, source, license, fit };
};

interface Review {
  /** By card id, so the same review always writes the same file. */
  portraits: Portrait[];
  records: number;
}

const NO_REVIEW: Review = { portraits: [], records: 0 };

/** The strings of valid JSON, with the colon that follows a field name, and its braces. */
const JSON_TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|[{}]/g;

/**
 * The line where an object of this valid JSON repeats one of its fields, or null. JSON.parse keeps
 * only the last one, so an "approved" could hide the "hold" before it.
 */
const repeatedFieldLine = (text: string): number | null => {
  const open: Set<string>[] = [];
  for (const match of text.matchAll(JSON_TOKEN)) {
    const [token, name, colon] = match;
    if (token === "{") open.push(new Set());
    else if (token === "}") open.pop();
    else if (colon) {
      // Compared as JSON reads them: an escaped letter is the same letter.
      const field: string = JSON.parse(name);
      const fields = open.at(-1);
      if (fields?.has(field)) return text.slice(0, match.index).split("\n").length;
      fields?.add(field);
    }
  }
  return null;
};

const readReview = (path: string): Review => {
  let text: string;
  let review: unknown;
  try {
    text = readFileSync(path, "utf8");
    review = JSON.parse(text);
  } catch {
    // The parser's own message can quote the file.
    problems.push("the review cannot be read as JSON");
    return NO_REVIEW;
  }
  const repeated = repeatedFieldLine(text);
  if (repeated !== null) {
    problems.push(`line ${repeated} of the review repeats a field, which hides its first value`);
    return NO_REVIEW;
  }
  if (
    !isRecord(review) ||
    review.version !== REVIEW_VERSION ||
    !Array.isArray(review.records) ||
    Object.keys(review).length !== 2
  ) {
    problems.push(`the review must be exactly {"version": ${REVIEW_VERSION}, "records": [...]}`);
    return NO_REVIEW;
  }
  const seen = new Set<string>();
  const portraits = review.records
    .map((record, index) => readRecord(record, index, seen))
    .filter((portrait) => portrait !== null)
    .sort((a, b) => (a.cardId < b.cardId ? -1 : 1));
  return { portraits, records: review.records.length };
};

const render = (portraits: readonly Portrait[]): string =>
  [
    "// Generated by scripts/index-roster-portraits.ts for builds on this computer. It is git-ignored:",
    "// never commit or share it. To remove it, run the script with --no-media.",
    'import type { RosterPortrait } from "./cardPhotoDisplay";',
    "",
    "// Metro bundles each file below; the require returns its asset id when it first runs.",
    "declare const require: (path: string) => number;",
    "",
    "export const ROSTER_PORTRAITS: readonly RosterPortrait[] = [",
    ...portraits.flatMap((portrait) => [
      "  {",
      ...Object.entries(portrait).map(
        ([field, value]) => `    ${field}: ${JSON.stringify(value)},`
      ),
      `    asset: () => require("${REQUIRE_BASE}/${portrait.sha256}.${portrait.format}"),`,
      "  },",
    ]),
    "];",
    "",
  ].join("\n");

/** What is enabled now: the generated file's text, or null when there is none. */
const readEnabled = (): string | null => {
  try {
    return readFileSync(OUTPUT_PATH, "utf8");
  } catch {
    return null;
  }
};

const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const readOptions = () => {
  const usage = "Use --review <file> or --no-media, each with an optional --check.";
  try {
    const { values } = parseArgs({
      options: {
        review: { type: "string" },
        "no-media": { type: "boolean" },
        check: { type: "boolean" },
      },
    });
    if (!values.review === !values["no-media"]) return stop(usage);
    return { review: values.review ?? null, isCheck: !!values.check };
  } catch {
    return stop(usage);
  }
};

const main = () => {
  const { review, isCheck } = readOptions();
  const { portraits, records } = review === null ? NO_REVIEW : readReview(review);

  if (problems.length > 0) {
    if (!isCheck) rmSync(OUTPUT_PATH, { force: true });
    const listed = problems.slice(0, MAX_LISTED).map((problem) => `  - ${problem}`);
    if (problems.length > MAX_LISTED) listed.push(`  … and ${problems.length - MAX_LISTED} more`);
    stop(
      `Problems (${problems.length}):\n${listed.join("\n")}\n` +
        (isCheck
          ? "Nothing was changed."
          : "No portrait is enabled: every roster card is drawn until these are fixed.")
    );
  }

  const expected = portraits.length > 0 ? render(portraits) : null;
  if (isCheck) {
    if (readEnabled() !== expected) {
      stop(
        expected === null
          ? `${OUTPUT_NAME} enables portraits it should not. Run this again without --check.`
          : `${OUTPUT_NAME} is missing or out of date. Run this again without --check.`
      );
    }
  } else if (expected === null) {
    rmSync(OUTPUT_PATH, { force: true });
  } else {
    writeFileSync(OUTPUT_PATH, expected);
  }

  const megabytes = portraits.reduce((sum, { bytes }) => sum + bytes, 0) / (1024 * 1024);
  console.log(
    portraits.length > 0
      ? `${isCheck ? "Checked" : "Enabled"} ${portraits.length} portraits ` +
          `(${megabytes.toFixed(1)} MB) in ${OUTPUT_NAME}. ` +
          `${records - portraits.length} other records are not verified and approved.` +
          (isCheck ? "" : " Restart Metro if it is running.")
      : "No portrait is enabled: every roster card is drawn." +
          (records > 0 ? ` None of the ${records} records is verified and approved.` : "")
  );
};

main();
