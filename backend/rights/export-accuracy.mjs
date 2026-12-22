#!/usr/bin/env node
// Builds the tracked accuracy snapshot assets/card-photos/accuracy.json for the game.
//
//   node backend/rights/export-accuracy.mjs           validate, then write if anything changed
//   node backend/rights/export-accuracy.mjs --check   validate and compare; never writes
//
// Offline, no server and no dependencies. Reads .work/open-media/{review.json,
// accuracy-evidence.json, accuracy/, objects/} and assets/card-photos/{catalog,objects}.json.
// The snapshot is {version: 1, allowed: {cardOrAliasId: photoId}, photos: {photoId: {sha256, uri,
// label, kind, source}}}: only verified, screened and related cards that are not held from the
// game, with their approved aliases. No reasons, notes or rights. Any problem exits non-zero and
// leaves the current snapshot untouched.
import { randomBytes } from "node:crypto";
import {
  closeSync,
  fsyncSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";

import {
  buildExport,
  buildIndex,
  exportText,
  loadEvidence,
  openDecisions,
  stagedFileProblem,
} from "./accuracy.mjs";
import { loadReview } from "./review.mjs";

const HERE = import.meta.dirname;
const MAX_LISTED = 12;

export const exportPaths = (repoDir = join(HERE, "..", "..")) => {
  const store = join(repoDir, ".work", "open-media");
  const assets = join(repoDir, "assets", "card-photos");
  return {
    reviewPath: join(store, "review.json"),
    evidencePath: join(store, "accuracy-evidence.json"),
    accuracyDir: join(store, "accuracy"),
    objectsDir: join(store, "objects"),
    catalogPath: join(assets, "catalog.json"),
    manifestPath: join(assets, "objects.json"),
    outputPath: join(assets, "accuracy.json"),
  };
};

const readPlain = (path, name) => {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) throw new Error(`${name} is missing.`);
  if (!stat.isFile()) throw new Error(`${name} is a link or not a regular file.`);
  return readFileSync(path, "utf8");
};

const readJson = (path, name) => {
  const text = readPlain(path, name);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} is not valid JSON (${error.message}).`);
  }
};

// Same folder, private temporary file, fsync, then rename over the old snapshot.
const writeAtomic = (path, text) => {
  const temp = join(dirname(path), `.accuracy-${randomBytes(6).toString("hex")}.tmp`);
  const fd = openSync(temp, "wx", 0o644);
  try {
    writeFileSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    renameSync(temp, path);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
};

// Returns {ok, changed, problems, warnings, counts, allowed, photos}. Throws only on I/O errors.
export const runExport = async (paths, { check = false } = {}) => {
  const refuse = (problems) => ({ ok: false, changed: false, problems, warnings: [] });
  let review;
  let catalog;
  let manifest;
  let current = null;
  try {
    review = loadReview(paths.reviewPath);
    catalog = readJson(paths.catalogPath, "assets/card-photos/catalog.json");
    manifest = readJson(paths.manifestPath, "assets/card-photos/objects.json");
    if (lstatSync(paths.outputPath, { throwIfNoEntry: false })) {
      current = readPlain(paths.outputPath, "assets/card-photos/accuracy.json");
    }
  } catch (error) {
    return refuse([error.message]);
  }
  const evidence = loadEvidence(paths.evidencePath);
  if (evidence.state !== "ready") {
    return refuse([evidence.problem ?? "accuracy-evidence.json is missing."]);
  }
  const decisions = await openDecisions(paths.accuracyDir);
  const fileProblem = (photo) => stagedFileProblem(paths.objectsDir, photo);
  const index = buildIndex({ review, evidence, decisions, fileProblem });
  const { problems, data } = buildExport(index, catalog, manifest);
  if (problems.length) return refuse(problems);

  const warnings = [];
  const count = (test) => index.items.filter(test).length;
  const stale = count((item) => item.evidence.state === "stale");
  const absent = count((item) => item.evidence.state === "absent");
  const held = count((item) => item.game === "hold");
  const damaged = count((item) => item.badges.includes("damaged"));
  if (stale) warnings.push(`${stale} cards have stale evidence and stay in review`);
  if (absent) warnings.push(`${absent} cards have no evidence yet`);
  if (index.orphans.length) {
    warnings.push(`${index.orphans.length} evidence records name no card (${index.orphans[0]}, …)`);
  }
  if (held) warnings.push(`${held} cards are held from the game`);
  if (damaged) warnings.push(`${damaged} cards have a damaged decision history and stay hidden`);

  const text = exportText(data);
  const changed = current !== text;
  const result = {
    ok: !(check && changed),
    changed,
    problems:
      check && changed ? ["accuracy.json is out of date. Run the export without --check."] : [],
    warnings,
    counts: index.counts,
    allowed: Object.keys(data.allowed).length,
    photos: Object.keys(data.photos).length,
  };
  if (!check && changed) writeAtomic(paths.outputPath, text);
  return result;
};

const isMain = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(import.meta.filename);
  } catch {
    return false;
  }
};

if (isMain()) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--check")) {
    console.error("Usage: node backend/rights/export-accuracy.mjs [--check]");
    process.exitCode = 2;
  } else {
    const check = args.includes("--check");
    runExport(exportPaths(), { check })
      .then((result) => {
        const lines = result.warnings.map((warning) => `Note: ${warning}.`);
        if (result.ok) {
          const counts = Object.entries(result.counts)
            .map(([status, n]) => `${status} ${n}`)
            .join(", ");
          const verb = check ? "is up to date" : result.changed ? "written" : "unchanged";
          lines.unshift(
            `assets/card-photos/accuracy.json ${verb}: ${result.allowed} card ids, ` +
              `${result.photos} photos. Cards: ${counts}.`
          );
          process.stdout.write(`${lines.join("\n")}\n`);
          return;
        }
        const listed = result.problems.slice(0, MAX_LISTED).map((problem) => `- ${problem}`);
        const more = result.problems.length - MAX_LISTED;
        if (more > 0) listed.push(`- …and ${more} more`);
        const title = check
          ? "Accuracy check failed."
          : "Accuracy export refused; the current snapshot is unchanged.";
        console.error([title, ...listed].join("\n"));
        process.exitCode = 1;
      })
      .catch((error) => {
        console.error(`Accuracy export failed: ${error.message}`);
        process.exitCode = 1;
      });
  }
}
