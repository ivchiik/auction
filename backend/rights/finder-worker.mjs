// Photo finder worker: builds one matcher request, runs backend/rights/photo_match.py once without
// a shell and checks its single JSON answer.
//
// stdin  {version: 1, mode: "local" | "search", card, peers, files}
// stdout {version: 1, candidates: [at most 3 distinct options], notes, stats: {examined, duplicates}}
//
// Option files arrive by digest in finder/objects/<sha256>.<format>; each one is checked again here
// (regular file, size, SHA-256 and format) before it is listed. A score is a ranking point within
// one run, never a probability. "search" lets the matcher look outside this computer and is only
// sent when a reviewer asks for it on an eligible card. Characters and movies never use it.
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { normalize } from "./accuracy.mjs";
import { checkImageFile, cleanCandidate, isObject, plain } from "./finder-store.mjs";

// Categories whose pictures may only come from the owner. No outside discovery, ever.
export const RESTRICTED = new Set(["characters", "movies"]);
export const MAX_PEERS = 80;
export const MAX_OPTIONS = 3;
export const TIMEOUTS = { local: 10 * 60 * 1000, search: 20 * 60 * 1000 };
const MAX_STDOUT_BYTES = 1024 * 1024;
const STDERR_TAIL = 4_000;
const KILL_GRACE_MS = 5_000;
const MAX_NOTES = 20;

export const defaultWorker = (repoDir) => ({
  command: join(repoDir, ".work", "match21", "venv", "bin", "python"),
  args: [join("backend", "rights", "photo_match.py")],
  cwd: repoDir,
  requires: [join(repoDir, "backend", "rights", "photo_match.py")],
});

// Why the matcher cannot run, or null.
export const workerProblem = (worker) => {
  if (!worker?.command || !existsSync(worker.command)) {
    return "The local photo matcher is not installed in .work/match21 yet.";
  }
  const missing = (worker.requires ?? []).some((path) => !existsSync(path));
  return missing ? "The matcher script backend/rights/photo_match.py is missing." : null;
};

const bigrams = (text) => {
  const padded = ` ${text} `;
  const grams = new Map();
  for (let at = 0; at < padded.length - 1; at += 1) {
    const gram = padded.slice(at, at + 2);
    grams.set(gram, (grams.get(gram) ?? 0) + 1);
  }
  return grams;
};

const dice = (a, b) => {
  let shared = 0;
  let total = 0;
  for (const [gram, count] of a) {
    total += count;
    shared += Math.min(count, b.get(gram) ?? 0);
  }
  for (const count of b.values()) total += count;
  return total ? (2 * shared) / total : 0;
};

// Other cards of the same category with the closest names first (other versions of the same name
// lead), so the matcher can tell look-alikes apart.
export const peersOf = (item, items, limit = MAX_PEERS) => {
  const name = normalize(item.name);
  const grams = bigrams(name);
  return items
    .filter((other) => other.category === item.category && other.cardId !== item.cardId)
    .map((other) => {
      const otherName = normalize(other.name);
      return { other, score: (otherName === name ? 2 : 0) + dice(grams, bigrams(otherName)) };
    })
    .sort((a, b) => b.score - a.score || (a.other.cardId < b.other.cardId ? -1 : 1))
    .slice(0, limit)
    .map(({ other }) => ({ cardId: other.cardId, name: other.name, subtitle: other.subtitle }));
};

export const buildRequest = ({ mode, item, peers, files }) => ({
  version: 1,
  mode,
  card: {
    cardId: item.cardId,
    name: item.name,
    subtitle: item.subtitle,
    category: item.category,
    sha256: item.sha256,
    label: item.label,
    fingerprint: item.fingerprint,
  },
  peers,
  files: files.map((file) => ({
    path: file.path,
    title: file.title,
    source: file.source,
    credit: file.credit,
    license: file.license,
    origin: file.origin,
    ...(file.cardId ? { cardId: file.cardId } : {}),
  })),
});

// Runs the matcher once. Resolves {ok, stdout, stderr} or {ok: false, error, stderr}; never throws.
export const runWorker = (worker, request, timeoutMs) =>
  new Promise((resolve) => {
    let child;
    try {
      child = spawn(worker.command, worker.args ?? [], {
        cwd: worker.cwd,
        env: worker.env ?? process.env,
        shell: false,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
    } catch (error) {
      resolve({ ok: false, error: "The photo matcher could not start.", stderr: error.message });
      return;
    }
    const chunks = [];
    let size = 0;
    let stderr = "";
    let failure = null;
    let killer = null;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killer);
      resolve(value);
    };
    const stop = (reason) => {
      if (failure) return;
      failure = reason;
      child.kill("SIGTERM");
      killer = setTimeout(() => child.kill("SIGKILL"), KILL_GRACE_MS);
    };
    const timer = setTimeout(
      () => stop("The photo matcher ran past its time limit and was stopped."),
      timeoutMs
    );
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_STDOUT_BYTES) stop("The photo matcher answered with too much output.");
      else chunks.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-STDERR_TAIL);
    });
    child.on("error", (error) => {
      finish({ ok: false, error: "The photo matcher could not start.", stderr: error.message });
    });
    child.on("close", (code, signal) => {
      if (failure) return finish({ ok: false, error: failure, stderr });
      if (code !== 0) {
        const how = signal ? `signal ${signal}` : `exit code ${code}`;
        return finish({ ok: false, error: `The photo matcher stopped with ${how}.`, stderr });
      }
      return finish({ ok: true, stdout: Buffer.concat(chunks).toString("utf8"), stderr });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(request));
  });

// Replaces every private folder in a text, longest first.
export const redactor = (paths) => {
  const list = [...new Set(paths.filter((path) => typeof path === "string" && path.length > 1))];
  list.sort((a, b) => b.length - a.length);
  return (text) =>
    list.reduce((out, path) => out.split(path).join("[private folder]"), String(text));
};

// Checks the matcher's answer. A broken answer is refused whole; an option whose file does not
// verify is left out with a note.
export const parseOutput = async (text, objectsDir, redact) => {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { problem: "The photo matcher did not answer with JSON." };
  }
  const shaped =
    isObject(data) &&
    data.version === 1 &&
    Array.isArray(data.candidates) &&
    Array.isArray(data.notes) &&
    isObject(data.stats);
  if (!shaped) return { problem: "The photo matcher's answer does not follow version 1." };
  const { examined, duplicates } = data.stats;
  if (![examined, duplicates].every((count) => Number.isInteger(count) && count >= 0)) {
    return { problem: "The photo matcher's counts are not whole numbers." };
  }
  if (!data.notes.every((note) => typeof note === "string")) {
    return { problem: "The photo matcher's notes are not text." };
  }
  if (data.candidates.length > MAX_OPTIONS) {
    return { problem: "The photo matcher returned more than three options." };
  }
  const notes = data.notes
    .slice(0, MAX_NOTES)
    .map((note) => plain(redact(note), 500))
    .filter(Boolean);
  const candidates = [];
  const seen = new Set();
  for (const raw of data.candidates) {
    const option = cleanCandidate(raw, redact);
    if (!option) return { problem: "An option from the photo matcher breaks the contract." };
    if (seen.has(option.sha256)) return { problem: "The photo matcher listed one picture twice." };
    seen.add(option.sha256);
    const path = join(objectsDir, `${option.sha256}.${option.format}`);
    const file = await checkImageFile(objectsDir, path, { digest: option.sha256 });
    if (file.problem) notes.push(`One option was left out because its file ${file.problem}.`);
    else candidates.push(option);
  }
  candidates.sort((a, b) => b.score - a.score);
  return { candidates, notes, stats: { examined, duplicates } };
};
