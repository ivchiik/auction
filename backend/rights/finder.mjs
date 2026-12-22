#!/usr/bin/env node
// Auction photo finder: a private, loopback-only studio for replacement photo research.
//
//   node backend/rights/finder.mjs           http://127.0.0.1:4326/ (AUCTION_FINDER_PORT)
//   node backend/rights/finder.mjs --seed    compare the prepared local seeds, one card at a time
//                                            (--force runs again, --card <id> runs one card)
//
// Node 22.14+, no dependencies. Reads every card from the photo accuracy index through openDesk and
// never writes a rights or accuracy decision, a game file or an export. Everything it learns stays
// in .work/open-media/finder/. The matcher (backend/rights/photo_match.py with the .work/match21
// Python) runs for one card at a time without a shell. Outside discovery happens only when a
// reviewer asks for it on an eligible card, and never for characters or movies. A chosen option is
// a private proposal, reversible, and promotes nothing.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { constants, realpathSync } from "node:fs";
import { lstat, open, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

import { normalize, sourceTitle } from "./accuracy.mjs";
import {
  CHOICES,
  CONFIDENCE,
  FORMATS,
  FinderError,
  MAX_UPLOAD_BYTES,
  MODES,
  checkImageFile,
  choiceState,
  httpsUrl,
  inboxCounts,
  isObject,
  listInbox,
  listUploads,
  openFinderStore,
  plain,
  saveUpload,
  sha256,
  sniffFormat,
  uploadCounts,
} from "./finder-store.mjs";
import {
  RESTRICTED,
  TIMEOUTS,
  buildRequest,
  defaultWorker,
  parseOutput,
  peersOf,
  redactor,
  runWorker,
  workerProblem,
} from "./finder-worker.mjs";
import { MIME } from "./review.mjs";
import { defaultPaths, openDesk } from "./server.mjs";

const HERE = import.meta.dirname;
const REPO = resolve(HERE, "..", "..");
const HOST = "127.0.0.1";
const DEFAULT_PORT = 4326;
const ACCURACY_DESK = "http://127.0.0.1:4325/accuracy";
const MAX_JSON_BYTES = 16 * 1024;
const MAX_CURRENT_BYTES = 64 * 1024 * 1024;
const MAX_PARALLEL_UPLOADS = 2;
const MAX_PREVIOUS = 30;
const MAX_INBOX_PER_RUN = 50;
// Categories whose subtitle tells versions apart (model year, release, credited artist).
const VERSIONED = new Set(["cars", "movies", "songs"]);
const SHOWN = ["verified", "screened", "related"];
const STATUS_LABELS = {
  verified: "Verified",
  screened: "Screened",
  related: "Related picture",
  review: "Waiting for review",
  incorrect: "Marked incorrect",
  missing: "Photo file missing",
};
const DEFAULT_REASONS = {
  propose: "Chosen as the replacement proposal.",
  reject: "Does not show this card well enough.",
  clear: "Reset to undecided.",
  undo: "Undid the last choice.",
};
const STATIC_ROUTES = {
  "/": ["finder.html", "text/html; charset=utf-8"],
  "/finder.css": ["finder.css", "text/css; charset=utf-8"],
  "/finder.js": ["finder.js", "text/javascript; charset=utf-8"],
};
const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");
// Pictures never run script or load anything, even when one is opened directly.
const IMAGE_CSP = "default-src 'none'; sandbox; style-src 'unsafe-inline'";
const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};
const POST_ROUTE = /^\/api\/finder\/cards\/([^/]+)\/(run|choice|uploads)$/;
const CARD_ROUTE = /^\/api\/finder\/cards\/([^/]+)$/;
const CURRENT_ROUTE = /^\/files\/current\/([^/]+)$/;
const OPTION_ROUTE = /^\/files\/options\/([a-f0-9]{64})$/;
const UPLOAD_ROUTE = /^\/files\/uploads\/([^/]+)\/([a-f0-9]{64})$/;
const CARD_ID = /^[a-z0-9][a-z0-9-]{0,199}$/;

export const defaultFinderPaths = (repoDir = REPO) => ({
  ...defaultPaths(repoDir),
  finderDir: join(repoDir, ".work", "open-media", "finder"),
});

const realOrSelf = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

// Opens the accuracy index (read-only use) and the private finder store.
export const openFinder = async ({
  finderDir,
  worker,
  timeouts = TIMEOUTS,
  now = Date.now,
  ...deskPaths
}) => {
  const desk = await openDesk({ ...deskPaths, now });
  const store = openFinderStore(finderDir);
  const folders = [store.paths.finderDir, REPO, homedir()];
  const redact = redactor([...folders, ...folders.map(realOrSelf)]);
  return { desk, store, worker, timeouts, now, redact, job: null, last: null, uploads: 0 };
};

/* Card views */

const hiddenWhy = (item) => {
  if (item.exported) return "";
  if (SHOWN.includes(item.status) && item.game === "hold") return "Held from the game";
  return STATUS_LABELS[item.status] ?? "Hidden";
};

// Everything the runs and choices say about one card's options.
const derive = (state, item) => {
  const runs = state?.runs.entries ?? [];
  const choice = choiceState(state?.choices.entries ?? []);
  const known = new Map();
  for (const run of runs) {
    if (!run.ok) continue;
    for (const option of run.candidates) {
      known.set(option.sha256, { ...option, run: run.run, mode: run.mode, at: run.at });
    }
  }
  const latest = runs.findLast((run) => run.ok) ?? null;
  const top = (latest?.candidates ?? []).map((option) => known.get(option.sha256));
  const proposal =
    choice.proposal && known.has(choice.proposal.sha256)
      ? { ...choice.proposal, stale: choice.proposal.fingerprint !== item.fingerprint }
      : null;
  // A strong option may be shortlisted automatically. It is never confirmed automatically.
  const shortlist =
    proposal && !proposal.stale
      ? null
      : (top.find((option) => option.confidence === "high" && !choice.rejected.has(option.sha256))
          ?.sha256 ?? null);
  const stateOf = (digest) => {
    if (proposal?.sha256 === digest) return proposal.stale ? "stale" : "proposed";
    if (choice.rejected.has(digest)) return "rejected";
    return digest === shortlist ? "shortlisted" : "open";
  };
  return {
    runs,
    last: runs.at(-1) ?? null,
    latest,
    top,
    known,
    choice,
    proposal,
    shortlist,
    stateOf,
  };
};

// Characters and movies compare only owner-supplied seeds. Others are held back.
const eligibleSeeds = (seeds, item) => {
  const all = seeds.byCard.get(item.cardId) ?? [];
  if (!RESTRICTED.has(item.category)) return { usable: all, held: 0 };
  const usable = all.filter((seed) => seed.origin === "supplied");
  return { usable, held: all.length - usable.length };
};

const summarize = (item, state, { seeds, references, uploads, inbox }) => {
  const derived = derive(state, item);
  const open = derived.top.filter((option) =>
    ["open", "shortlisted"].includes(derived.stateOf(option.sha256))
  );
  const restricted = RESTRICTED.has(item.category);
  const supplied = eligibleSeeds(seeds, item).usable.length + (uploads.get(item.cardId) ?? 0);
  const proposed = Boolean(derived.proposal && !derived.proposal.stale);
  const hidden = !item.exported;
  return {
    cardId: item.cardId,
    name: item.name,
    subtitle: item.subtitle,
    category: item.category,
    status: item.status,
    hidden,
    why: hiddenWhy(item),
    options: open.length,
    best: CONFIDENCE.find((level) => open.some((option) => option.confidence === level)) ?? null,
    proposed,
    stale: Boolean(derived.proposal?.stale),
    shortlisted: Boolean(derived.shortlist),
    restricted,
    supplied,
    reference: references.byCard.has(item.cardId),
    failed: Boolean(derived.last && !derived.last.ok),
    needsSupply:
      restricted &&
      hidden &&
      !supplied &&
      !inbox.get(item.category) &&
      !derived.known.size &&
      !proposed,
  };
};

const jobView = (ctx) => ({ busy: Boolean(ctx.job), job: ctx.job, last: ctx.last });

const listing = async (ctx, index) => {
  const [states, uploads, inbox] = await Promise.all([
    ctx.store.all(),
    uploadCounts(ctx.store.paths),
    inboxCounts(ctx.store.paths),
  ]);
  const seeds = ctx.store.seeds();
  const references = ctx.store.references();
  const sources = { seeds, references, uploads, inbox };
  const items = index.items.map((item) => summarize(item, states.get(item.cardId), sources));
  const counts = {
    all: items.length,
    hidden: 0,
    options: 0,
    shortlisted: 0,
    proposed: 0,
    supply: 0,
  };
  for (const item of items) {
    if (item.hidden) counts.hidden += 1;
    if (item.options) counts.options += 1;
    if (item.shortlisted) counts.shortlisted += 1;
    if (item.proposed || item.stale) counts.proposed += 1;
    if (item.needsSupply) counts.supply += 1;
  }
  return {
    asOf: ctx.desk.state.review.asOf,
    total: items.length,
    counts,
    seeds: { state: seeds.state, count: seeds.count },
    references: { state: references.state, count: references.byCard.size },
    problems: [...seeds.problems, ...references.problems].slice(0, 12),
    matcher: { problem: workerProblem(ctx.worker) },
    job: jobView(ctx),
    items,
  };
};

const optionView = (option, state) => ({
  sha256: option.sha256,
  format: option.format,
  width: option.width,
  height: option.height,
  title: option.title,
  source: option.source,
  link: httpsUrl(option.source),
  credit: option.credit,
  license: option.license,
  origin: option.origin,
  score: option.score,
  confidence: option.confidence,
  reasons: option.reasons,
  run: option.run,
  mode: option.mode,
  at: option.at,
  state,
  imageUrl: `/files/options/${option.sha256}`,
});

const detail = async (ctx, index, item) => {
  const { paths } = ctx.store;
  const state = await ctx.store.card(item.cardId);
  const derived = derive(state, item);
  const photo = index.photos.get(item.cardId);
  const { usable, held } = eligibleSeeds(ctx.store.seeds(), item);
  const uploads = await listUploads(paths, item.cardId);
  const inbox = await listInbox(paths, item.category);
  const seen = new Set(derived.runs.filter((run) => run.ok).flatMap((run) => run.inboxKeys));
  const inboxNew = inbox.filter((file) => !seen.has(file.key)).length;
  const restricted = RESTRICTED.has(item.category);
  const previous = [...derived.known.values()].filter(
    (option) =>
      !derived.choice.rejected.has(option.sha256) && (!restricted || option.origin === "supplied")
  ).length;
  const local = usable.length + uploads.length + Math.min(inboxNew, MAX_INBOX_PER_RUN) + previous;
  const view = (option) => optionView(option, derived.stateOf(option.sha256));
  const inTop = new Set(derived.top.map((option) => option.sha256));
  const { last } = derived;
  return {
    item: {
      cardId: item.cardId,
      name: item.name,
      subtitle: item.subtitle,
      category: item.category,
      status: item.status,
      statusLabel: STATUS_LABELS[item.status] ?? item.status,
      game: item.game,
      hidden: !item.exported,
      why: hiddenWhy(item),
      reasons: item.reasons,
      badges: item.badges,
      fingerprint: item.fingerprint,
    },
    current: {
      label: item.label,
      kind: item.kind,
      format: photo.format,
      width: photo.width,
      height: photo.height,
      credit: photo.credit,
      license: photo.license,
      link: httpsUrl(photo.source),
      sourceTitle: sourceTitle(photo.source),
      imageUrl: `/files/current/${item.cardId}`,
    },
    links: { accuracy: `${ACCURACY_DESK}#card=${item.cardId}` },
    reference: ctx.store.references().byCard.get(item.cardId) ?? null,
    policy: {
      restricted,
      search: !restricted,
      local: local > 0,
      matcher: workerProblem(ctx.worker),
    },
    sources: {
      seeds: usable.length,
      held,
      uploads: uploads.length,
      inbox: inbox.length,
      inboxNew,
      perRun: MAX_INBOX_PER_RUN,
      previous,
    },
    uploads: uploads.map((upload) => ({
      sha256: upload.sha256,
      format: upload.format,
      bytes: upload.bytes,
      title: upload.title,
      at: upload.at,
      imageUrl: `/files/uploads/${item.cardId}/${upload.sha256}`,
    })),
    run: last && {
      run: last.run,
      mode: last.mode,
      at: last.at,
      ok: last.ok,
      error: last.error,
      notes: last.notes,
      stats: last.stats,
      inputs: last.inputs,
      durationMs: last.durationMs,
    },
    options: derived.top.map(view),
    earlier: [...derived.known.values()].filter((o) => !inTop.has(o.sha256)).map(view),
    proposal: derived.proposal && {
      sha256: derived.proposal.sha256,
      at: derived.proposal.at,
      reason: derived.proposal.reason,
      stale: derived.proposal.stale,
    },
    choices: {
      revision: state.choices.entries.length,
      problem: state.choices.problem ?? state.runs.problem,
      undo: derived.choice.last && {
        revision: derived.choice.last.revision,
        action: derived.choice.last.action,
        sha256: derived.choice.last.sha256,
      },
      entries: state.choices.entries
        .map((entry) => ({
          revision: entry.revision,
          action: entry.action,
          sha256: entry.sha256,
          target: entry.target,
          reason: entry.reason,
          at: entry.at,
          current: entry.fingerprint === item.fingerprint,
        }))
        .reverse(),
    },
    job: jobView(ctx),
  };
};

/* Runs */

// Gathers the private pictures for one run: the card's seeds, supplied pictures, its earlier
// options (so a new search keeps earlier evidence) and up to 50 new inbox pictures.
export const prepareRun = async (ctx, item, mode, { inbox = true, uploads = true } = {}) => {
  const { paths } = ctx.store;
  const restricted = RESTRICTED.has(item.category);
  const counts = { seeds: 0, held: 0, uploads: 0, inbox: 0, previous: 0, refused: 0 };
  const files = [];
  const used = new Set();
  const add = async (root, file, kind) => {
    if (used.has(file.path)) return false;
    if ((await checkImageFile(root, file.path)).problem) {
      counts.refused += 1;
      return false;
    }
    used.add(file.path);
    files.push(file);
    counts[kind] += 1;
    return true;
  };
  const seedKey = [];
  const { usable, held } = eligibleSeeds(ctx.store.seeds(), item);
  counts.held = held;
  for (const seed of usable) {
    const { path, title, source, credit, license, origin } = seed;
    const file = { path, title, source, credit, license, origin, cardId: item.cardId };
    if (await add(paths.seedsDir, file, "seeds")) {
      seedKey.push([seed.relPath, title, source, credit, license, origin]);
    }
  }
  if (uploads) {
    for (const upload of await listUploads(paths, item.cardId)) {
      const file = { path: upload.path, title: upload.title, source: "", credit: "", license: "" };
      await add(paths.uploadsDir, { ...file, origin: "supplied", cardId: item.cardId }, "uploads");
    }
  }
  const state = await ctx.store.card(item.cardId);
  const { rejected } = choiceState(state.choices.entries);
  const earlier = new Map();
  for (const run of state.runs.entries.filter((entry) => entry.ok)) {
    for (const option of run.candidates) earlier.set(option.sha256, option);
  }
  const keep = [...earlier.values()]
    .filter((option) => !rejected.has(option.sha256))
    .filter((option) => !restricted || option.origin === "supplied")
    .slice(-MAX_PREVIOUS);
  for (const option of keep) {
    const { title, source, credit, license, origin } = option;
    const path = join(paths.objectsDir, `${option.sha256}.${option.format}`);
    const file = { path, title, source, credit, license, origin, cardId: item.cardId };
    await add(paths.objectsDir, file, "previous");
  }
  const inboxKeys = [];
  if (inbox) {
    const seen = new Set(
      state.runs.entries.filter((run) => run.ok).flatMap((run) => run.inboxKeys)
    );
    for (const entry of await listInbox(paths, item.category)) {
      if (inboxKeys.length >= MAX_INBOX_PER_RUN) break;
      if (seen.has(entry.key)) continue;
      const title = plain(entry.name.replace(/\.[^.]+$/, ""), 120);
      const file = { path: entry.path, title, source: "", credit: "", license: "" };
      if (await add(paths.inboxDir, { ...file, origin: "supplied" }, "inbox")) {
        inboxKeys.push(entry.key);
      }
    }
  }
  const key = createHash("sha256").update(JSON.stringify(seedKey)).digest("hex");
  return { mode, files, counts, inboxKeys, seedKey: key };
};

// Runs the matcher for one card and appends the checked result to the card's run log.
export const executeRun = async (ctx, index, item, prepared) => {
  const { mode } = prepared;
  const peers = peersOf(item, index.items);
  const request = buildRequest({ mode, item, peers, files: prepared.files });
  const started = ctx.now();
  const result = await runWorker(ctx.worker, request, ctx.timeouts[mode]);
  let parsed = null;
  let error = result.ok ? null : result.error;
  if (result.ok) {
    parsed = await parseOutput(result.stdout, ctx.store.paths.objectsDir, ctx.redact);
    if (parsed.problem) {
      error = parsed.problem;
      parsed = null;
    }
  }
  // Characters and movies list only pictures the owner supplied, whatever the matcher says.
  if (parsed && RESTRICTED.has(item.category)) {
    const kept = parsed.candidates.filter((option) => option.origin === "supplied");
    const dropped = parsed.candidates.length - kept.length;
    if (dropped) {
      const note = `${dropped} option(s) left out, since only owner-supplied pictures count here.`;
      parsed = { ...parsed, candidates: kept, notes: [...parsed.notes, note] };
    }
  }
  if (error && result.stderr?.trim()) {
    console.warn(
      `Photo matcher, ${item.cardId}\n${ctx.redact(result.stderr.trim()).slice(-2_000)}`
    );
  }
  return ctx.store.appendRun(item.cardId, {
    at: new Date(started).toISOString(),
    mode,
    fingerprint: item.fingerprint,
    ok: !error,
    error,
    inputs: { ...prepared.counts, files: prepared.files.length, peers: peers.length },
    inboxKeys: error ? [] : prepared.inboxKeys,
    seedKey: prepared.seedKey,
    candidates: parsed?.candidates ?? [],
    notes: parsed?.notes ?? [],
    stats: parsed?.stats ?? { examined: 0, duplicates: 0 },
    durationMs: Math.max(0, ctx.now() - started),
  });
};

const describeRun = (record) => {
  const count = record.candidates.length;
  if (!count) return "no usable option";
  const best = { high: "strong", medium: "possible", low: "weak" }[record.candidates[0].confidence];
  return `${count} option${count === 1 ? "" : "s"}, the best is a ${best} match`;
};

// node finder.mjs --seed. Serial, resumable, and choices are never touched.
export const runSeed = async (ctx, { force = false, cardId = null, log = () => {} } = {}) => {
  const index = ctx.desk.accuracy();
  if (!index) throw new Error(ctx.desk.state.problem ?? "The review set is unavailable.");
  const problem = workerProblem(ctx.worker);
  if (problem) throw new Error(problem);
  const seeds = ctx.store.seeds();
  for (const line of seeds.problems) log(`Seed skipped  ${line}`);
  const ids = [...seeds.byCard.keys()].filter((id) => !cardId || id === cardId).sort();
  const tally = { cards: ids.length, compared: 0, current: 0, skipped: 0, failed: 0 };
  for (const [at, id] of ids.entries()) {
    const step = `[${at + 1}/${ids.length}] ${id}`;
    const item = index.byCard.get(id);
    if (!item) {
      tally.skipped += 1;
      log(`${step}  not in the accuracy index, skipped`);
      continue;
    }
    const prepared = await prepareRun(ctx, item, "local", { inbox: false, uploads: false });
    if (!prepared.counts.seeds) {
      tally.skipped += 1;
      const { held, refused } = prepared.counts;
      log(`${step}  no usable seed (${held} held back, ${refused} refused)`);
      continue;
    }
    const state = await ctx.store.card(id);
    const done = state.runs.entries.some(
      (run) =>
        run.ok &&
        run.mode === "local" &&
        run.seedKey === prepared.seedKey &&
        run.fingerprint === item.fingerprint
    );
    if (done && !force) {
      tally.current += 1;
      log(`${step}  already compared, kept`);
      continue;
    }
    try {
      const record = await executeRun(ctx, index, item, prepared);
      tally[record.ok ? "compared" : "failed"] += 1;
      log(`${step}  ${record.ok ? describeRun(record) : `failed. ${record.error}`}`);
    } catch (error) {
      tally.failed += 1;
      log(`${step}  not saved. ${error.message}`);
    }
  }
  log(
    `Done. ${tally.compared} compared, ${tally.current} already current, ` +
      `${tally.skipped} skipped, ${tally.failed} failed.`
  );
  return tally;
};

/* HTTP */

const send = (req, res, status, type, body, headers = {}) => {
  res.writeHead(status, {
    ...BASE_HEADERS,
    "Content-Security-Policy": PAGE_CSP,
    "Content-Type": type,
    "Content-Length": body.length,
    ...headers,
  });
  res.end(req.method === "HEAD" ? undefined : body);
};

const sendJson = (req, res, status, value, headers) =>
  send(
    req,
    res,
    status,
    "application/json; charset=utf-8",
    Buffer.from(JSON.stringify(value)),
    headers
  );

const sendError = (req, res, status, error, message, headers) =>
  sendJson(req, res, status, { error, message }, headers);

const sendImage = (req, res, type, data) =>
  send(req, res, 200, type, data, {
    "Content-Security-Policy": IMAGE_CSP,
    "Content-Disposition": "inline",
  });

const readBody = (req, max) =>
  new Promise((done, fail) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= max) chunks.push(chunk);
    });
    req.on("end", () => done(size > max ? null : Buffer.concat(chunks)));
    req.on("error", fail);
  });

const mediaType = (req) =>
  String(req.headers["content-type"] ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();

// Changes come only from the finder's own page. Answers the refusal and returns true otherwise.
const refuseCrossSite = (req, res, host) => {
  const site = req.headers["sec-fetch-site"];
  if (req.headers.origin === `http://${host}` && (site === undefined || site === "same-origin")) {
    return false;
  }
  sendError(req, res, 403, "forbidden_origin", "Changes are accepted only from the finder page.");
  return true;
};

const readJson = async (req, res, host) => {
  if (refuseCrossSite(req, res, host)) return undefined;
  if (mediaType(req) !== "application/json") {
    sendError(req, res, 415, "unsupported_media_type", "Send application/json.");
    return undefined;
  }
  const raw = await readBody(req, MAX_JSON_BYTES);
  if (raw === null) {
    sendError(req, res, 413, "too_large", "The request is too large.", { Connection: "close" });
    return undefined;
  }
  try {
    const body = JSON.parse(raw.toString("utf8"));
    if (isObject(body)) return body;
  } catch {
    // Answered below.
  }
  sendError(req, res, 400, "invalid_json", "Send one JSON object.");
  return undefined;
};

const cardIdOf = (segment) => {
  try {
    const id = decodeURIComponent(segment);
    return CARD_ID.test(id) ? id : null;
  } catch {
    return null;
  }
};

const cardOf = (ctx, segment) => {
  const index = ctx.desk.accuracy();
  if (!index) return { error: [503, "review_unavailable", ctx.desk.state.problem] };
  const id = cardIdOf(segment);
  if (!id) return { error: [400, "invalid_id", "A card ID is lowercase a-z, 0-9 and -."] };
  const item = index.byCard.get(id);
  return item ? { index, item } : { error: [404, "card_not_found", "No card has this ID."] };
};

const unknownFields = (body, allowed) => Object.keys(body).filter((key) => !allowed.includes(key));

const startRun = async (req, res, ctx, host, segment) => {
  const body = await readJson(req, res, host);
  if (body === undefined) return undefined;
  const found = cardOf(ctx, segment);
  if (found.error) return sendError(req, res, ...found.error);
  const { index, item } = found;
  const extra = unknownFields(body, ["mode", "fingerprint"]);
  if (extra.length) {
    return sendError(req, res, 400, "invalid_request", `Unknown ${extra.join(", ")}.`);
  }
  if (!MODES.includes(body.mode)) {
    return sendError(req, res, 400, "invalid_request", "The mode is local or search.");
  }
  if (body.fingerprint !== item.fingerprint) {
    return sendError(req, res, 409, "stale_card", "The card or its photo changed. Reload it.");
  }
  if (body.mode === "search" && RESTRICTED.has(item.category)) {
    const message =
      "Outside discovery is off for characters and movies. Compare pictures the owner supplied.";
    return sendError(req, res, 409, "discovery_blocked", message);
  }
  const problem = workerProblem(ctx.worker);
  if (problem) return sendError(req, res, 503, "matcher_unavailable", problem);
  if (ctx.job) {
    const message = `The finder is working on ${ctx.job.name}. One card runs at a time.`;
    return sendError(req, res, 409, "busy", message);
  }
  const { cardId, name } = item;
  ctx.job = { cardId, name, mode: body.mode, startedAt: new Date(ctx.now()).toISOString() };
  let prepared;
  try {
    prepared = await prepareRun(ctx, item, body.mode);
  } catch (error) {
    ctx.job = null;
    throw error;
  }
  if (body.mode === "local" && !prepared.files.length) {
    ctx.job = null;
    const message = "There are no private pictures to compare for this card yet.";
    return sendError(req, res, 409, "nothing_to_compare", message);
  }
  const finished = (ok, message) => {
    const finishedAt = new Date(ctx.now()).toISOString();
    ctx.last = { cardId, name, mode: body.mode, ok, message, finishedAt };
  };
  ctx.running = executeRun(ctx, index, item, prepared)
    .then(
      (record) => finished(record.ok, record.ok ? describeRun(record) : record.error),
      (error) => {
        console.error(error);
        finished(false, "The run finished but could not be saved.");
      }
    )
    .finally(() => {
      ctx.job = null;
    });
  return sendJson(req, res, 202, jobView(ctx));
};

// Another card (a different name, category or version) already proposes this picture.
const proposedElsewhere = async (ctx, index, item, digest) => {
  for (const [cardId, state] of await ctx.store.all()) {
    const other = index.byCard.get(cardId);
    if (cardId === item.cardId || !other) continue;
    if (choiceState(state.choices.entries).proposal?.sha256 !== digest) continue;
    const same =
      normalize(other.name) === normalize(item.name) &&
      other.category === item.category &&
      (!VERSIONED.has(item.category) || other.subtitle === item.subtitle);
    if (!same) return other;
  }
  return null;
};

const CHOICE_FIELDS = ["expectedRevision", "fingerprint", "action", "sha256", "reason"];

// Returns the step to record, or [status, code, message] when it is refused.
const planChoice = async (ctx, index, item, derived, body, reason) => {
  if (body.action === "undo") {
    const last = derived.choice.last;
    if (!last) return [409, "nothing_to_undo", "There is no choice to undo."];
    return { action: "undo", sha256: null, target: last.revision };
  }
  const option = typeof body.sha256 === "string" ? derived.known.get(body.sha256) : undefined;
  if (!option) return [404, "option_not_found", "This picture is not one of this card's options."];
  const current = derived.stateOf(option.sha256);
  if (body.action === "propose") {
    if (current === "proposed") return [409, "no_change", "This option is already your proposal."];
    if (option.sha256 === item.sha256) {
      return [409, "same_picture", "This is the picture the card already has."];
    }
    if (option.confidence === "low" && !reason) {
      return [400, "reason_required", "A weak match needs your reason before you propose it."];
    }
    const clash = await proposedElsewhere(ctx, index, item, option.sha256);
    if (clash) {
      const message = `This picture is already proposed for ${clash.name} (${clash.subtitle}).`;
      return [409, "proposed_elsewhere", message];
    }
    const { objectsDir } = ctx.store.paths;
    const path = join(objectsDir, `${option.sha256}.${option.format}`);
    const file = await checkImageFile(objectsDir, path, { digest: option.sha256 });
    if (file.problem) return [409, "file_unverified", `The option's file ${file.problem}.`];
  } else if (body.action === "reject" && current === "rejected") {
    return [409, "no_change", "This option is already rejected."];
  } else if (body.action === "clear" && !["proposed", "stale", "rejected"].includes(current)) {
    return [409, "no_change", "This option is already undecided."];
  }
  return { action: body.action, sha256: option.sha256, target: null };
};

const recordChoice = async (req, res, ctx, host, segment) => {
  const body = await readJson(req, res, host);
  if (body === undefined) return undefined;
  const found = cardOf(ctx, segment);
  if (found.error) return sendError(req, res, ...found.error);
  const { index, item } = found;
  const extra = unknownFields(body, CHOICE_FIELDS);
  if (extra.length) {
    return sendError(req, res, 400, "invalid_request", `Unknown ${extra.join(", ")}.`);
  }
  if (!Number.isInteger(body.expectedRevision) || body.expectedRevision < 0) {
    return sendError(req, res, 400, "invalid_request", "Send the choice revision you reviewed.");
  }
  if (!CHOICES.includes(body.action)) {
    return sendError(
      req,
      res,
      400,
      "invalid_request",
      "The action is propose, reject, clear or undo."
    );
  }
  if (body.reason !== undefined && typeof body.reason !== "string") {
    return sendError(req, res, 400, "invalid_request", "The reason is text.");
  }
  if (body.fingerprint !== item.fingerprint) {
    return sendError(req, res, 409, "stale_card", "The card or its photo changed. Reload it.");
  }
  const state = await ctx.store.card(item.cardId);
  if (state.choices.problem) {
    const message = `This card's choices could not be read (${state.choices.problem}).`;
    return sendError(req, res, 409, "history_damaged", message);
  }
  if (body.expectedRevision !== state.choices.entries.length) {
    const message = "Someone recorded a newer choice. Reload the card.";
    return sendError(req, res, 409, "stale_revision", message);
  }
  const reason = plain(body.reason ?? "", 500);
  const plan = await planChoice(ctx, index, item, derive(state, item), body, reason);
  if (Array.isArray(plan)) return sendError(req, res, ...plan);
  try {
    await ctx.store.appendChoice(item.cardId, body.expectedRevision, {
      at: new Date(ctx.now()).toISOString(),
      ...plan,
      reason: reason || DEFAULT_REASONS[plan.action],
      fingerprint: item.fingerprint,
    });
  } catch (error) {
    if (!(error instanceof FinderError)) throw error;
    return sendError(req, res, error.status, error.code, error.message);
  }
  return sendJson(req, res, 200, await detail(ctx, index, item));
};

const uploadTitle = (header) => {
  let name = "";
  try {
    name = decodeURIComponent(String(header ?? ""));
  } catch {
    name = "";
  }
  const base = name.split(/[\\/]/).at(-1) ?? "";
  return plain(base.replace(/\.(jpe?g|png|webp)$/i, ""), 120) || "Supplied picture";
};

const receiveUpload = async (req, res, ctx, host, segment) => {
  if (refuseCrossSite(req, res, host)) return undefined;
  const type = mediaType(req);
  const format = Object.keys(FORMATS).find((key) => FORMATS[key] === type);
  if (!format) {
    return sendError(
      req,
      res,
      415,
      "unsupported_media_type",
      "Send one JPEG, PNG or WebP picture."
    );
  }
  const length = Number(req.headers["content-length"]);
  if (!Number.isInteger(length) || length <= 0) {
    return sendError(req, res, 411, "length_required", "Send the picture with its length.");
  }
  if (length > MAX_UPLOAD_BYTES) {
    const message = "A picture can be up to 20 MB.";
    return sendError(req, res, 413, "too_large", message, { Connection: "close" });
  }
  const found = cardOf(ctx, segment);
  if (found.error) return sendError(req, res, ...found.error);
  if (ctx.uploads >= MAX_PARALLEL_UPLOADS) {
    const message = "Other pictures are still being added. Try again in a moment.";
    return sendError(req, res, 429, "busy", message, { Connection: "close" });
  }
  ctx.uploads += 1;
  try {
    const data = await readBody(req, MAX_UPLOAD_BYTES);
    if (!data || data.length !== length) {
      return sendError(req, res, 400, "incomplete", "The picture did not arrive complete.");
    }
    if (sniffFormat(data) !== format) {
      const message = "The file's bytes are not the picture type it claims.";
      return sendError(req, res, 415, "type_mismatch", message);
    }
    const at = new Date(ctx.now()).toISOString();
    const saved = await saveUpload(
      ctx.store.paths,
      found.item.cardId,
      data,
      uploadTitle(req.headers["x-file-name"]),
      at
    );
    const view = await detail(ctx, found.index, found.item);
    return sendJson(req, res, 200, { saved, detail: view });
  } catch (error) {
    if (!(error instanceof FinderError)) throw error;
    return sendError(req, res, error.status, error.code, error.message);
  } finally {
    ctx.uploads -= 1;
  }
};

// The card's current picture from the shared private store, checked against its size and SHA-256.
const readCurrent = async (objectsDir, photo) => {
  const path = join(objectsDir, `${photo.sha256}.${photo.format}`);
  const [dir, file] = await Promise.all([lstat(objectsDir), lstat(path)]).catch(() => []);
  if (!dir?.isDirectory() || !file?.isFile()) return null;
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch(
    () => null
  );
  if (!handle) return null;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_CURRENT_BYTES || stat.size !== photo.bytes) return null;
    const data = await handle.readFile();
    return sha256(data) === photo.sha256 ? data : null;
  } finally {
    await handle.close();
  }
};

const optionFormat = async (ctx, digest) => {
  for (const state of (await ctx.store.all()).values()) {
    for (const run of state.runs.entries) {
      const option = run.ok && run.candidates.find((candidate) => candidate.sha256 === digest);
      if (option) return option.format;
    }
  }
  return null;
};

const serveFile = async (req, res, ctx, target) => {
  const missing = () =>
    sendError(req, res, 404, "file_unavailable", "This picture is unavailable.");
  const current = CURRENT_ROUTE.exec(target);
  if (current) {
    const found = cardOf(ctx, current[1]);
    if (found.error) return sendError(req, res, ...found.error);
    const photo = found.index.photos.get(found.item.cardId);
    const data = Object.hasOwn(MIME, photo.format)
      ? await readCurrent(ctx.desk.objectsDir, photo)
      : null;
    return data ? sendImage(req, res, MIME[photo.format], data) : missing();
  }
  const { objectsDir, uploadsDir } = ctx.store.paths;
  const option = OPTION_ROUTE.exec(target);
  if (option) {
    const format = await optionFormat(ctx, option[1]);
    if (!format) return missing();
    const path = join(objectsDir, `${option[1]}.${format}`);
    const file = await checkImageFile(objectsDir, path, { digest: option[1] });
    return file.data ? sendImage(req, res, FORMATS[format], file.data) : missing();
  }
  const upload = UPLOAD_ROUTE.exec(target);
  const cardId = upload && cardIdOf(upload[1]);
  if (!cardId) return sendError(req, res, 404, "not_found", "No such route.");
  const entry = (await listUploads(ctx.store.paths, cardId)).find((u) => u.sha256 === upload[2]);
  if (!entry) return missing();
  const file = await checkImageFile(uploadsDir, entry.path, {
    digest: entry.sha256,
    maxBytes: MAX_UPLOAD_BYTES,
  });
  return file.data ? sendImage(req, res, FORMATS[entry.format], file.data) : missing();
};

const route = async (req, res, ctx, staticDir, port) => {
  const host = String(req.headers.host ?? "").toLowerCase();
  if (host !== `${HOST}:${port}` && host !== `localhost:${port}`) {
    return sendError(req, res, 403, "forbidden_host", `Open http://${HOST}:${port}/ here.`);
  }
  const target = req.url ?? "";
  if (target.includes("?")) {
    return sendError(req, res, 400, "unsupported_query", "No route takes a query string.");
  }
  const post = POST_ROUTE.exec(target);
  if (post) {
    if (req.method !== "POST") {
      return sendError(req, res, 405, "method_not_allowed", "Use POST.", { Allow: "POST" });
    }
    const [, segment, action] = post;
    if (action === "run") return startRun(req, res, ctx, host, segment);
    if (action === "choice") return recordChoice(req, res, ctx, host, segment);
    return receiveUpload(req, res, ctx, host, segment);
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    const headers = { Allow: "GET, HEAD" };
    return sendError(req, res, 405, "method_not_allowed", "Use GET or HEAD here.", headers);
  }
  if (Object.hasOwn(STATIC_ROUTES, target)) {
    const [file, type] = STATIC_ROUTES[target];
    const body = await readFile(join(staticDir, file)).catch(() => null);
    if (!body) return sendError(req, res, 404, "not_found", `${file} is missing.`);
    return send(req, res, 200, type, body);
  }
  if (target === "/api/finder/job") return sendJson(req, res, 200, jobView(ctx));
  if (target === "/api/finder") {
    const index = ctx.desk.accuracy();
    if (!index) return sendError(req, res, 503, "review_unavailable", ctx.desk.state.problem);
    return sendJson(req, res, 200, await listing(ctx, index));
  }
  const card = CARD_ROUTE.exec(target);
  if (card) {
    const found = cardOf(ctx, card[1]);
    if (found.error) return sendError(req, res, ...found.error);
    return sendJson(req, res, 200, await detail(ctx, found.index, found.item));
  }
  if (target.startsWith("/files/")) return serveFile(req, res, ctx, target);
  return sendError(req, res, 404, "not_found", "No such route.");
};

// Builds the server. Callers choose the port; the Host header must name it on loopback.
export const createFinderServer = async ({ staticDir = HERE, worker, ...options } = {}) => {
  const ctx = await openFinder({
    ...defaultFinderPaths(),
    ...options,
    worker: worker ?? defaultWorker(REPO),
  });
  const server = createServer((req, res) => {
    route(req, res, ctx, staticDir, server.address()?.port).catch((error) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else sendError(req, res, 500, "internal_error", "The finder could not answer.");
    });
  });
  server.finder = ctx;
  return server;
};

const isMain = () => {
  try {
    return realpathSync(process.argv[1]) === realpathSync(import.meta.filename);
  } catch {
    return false;
  }
};

const USAGE =
  "Usage  node backend/rights/finder.mjs [--seed [--force] [--card <card ID>]]\n" +
  "Without --seed it serves the private photo finder on 127.0.0.1.";

const startCli = async (args) => {
  const cardAt = args.indexOf("--card");
  const cardId = cardAt >= 0 ? args[cardAt + 1] : null;
  const known = new Set(["--seed", "--force", "--card"]);
  const stray = args.filter((arg, at) => !known.has(arg) && !(cardAt >= 0 && at === cardAt + 1));
  if (stray.length || (cardAt >= 0 && !CARD_ID.test(cardId ?? ""))) throw new Error(USAGE);
  if (args.includes("--seed")) {
    const ctx = await openFinder({ ...defaultFinderPaths(), worker: defaultWorker(REPO) });
    const log = (line) => process.stdout.write(`${line}\n`);
    const tally = await runSeed(ctx, { force: args.includes("--force"), cardId, log });
    if (tally.failed) process.exitCode = 1;
    return;
  }
  if (args.length) throw new Error(USAGE);
  const port = Number(process.env.AUCTION_FINDER_PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("AUCTION_FINDER_PORT must be a port number from 1 to 65535.");
  }
  const server = await createFinderServer();
  server.on("error", (error) => {
    console.error(`The photo finder could not listen on ${HOST}:${port}. ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, HOST, () => {
    process.stdout.write(
      [
        `Auction photo finder (private, this computer only)  http://${HOST}:${port}/`,
        "Runs and choices stay in .work/open-media/finder. Nothing is published, and outside " +
          "discovery starts only when you press Find photos.",
        "",
      ].join("\n")
    );
  });
};

if (isMain()) {
  startCli(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
