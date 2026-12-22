import type { Server } from "node:http";
import path from "node:path";

import type { PGlite } from "@electric-sql/pglite";

import { IN_MEMORY, openCatalog } from "./db";
import { createAppServer } from "./http";
import { acquireLock } from "./lock";

// Starts Catalog Studio and its JSON API on this computer only: npm --prefix backend start
// With --open-data it starts Auction Open Data instead, the read-only developer API, with its own
// port and database: npm --prefix backend run open-data
//
// Optional environment variables:
//   AUCTION_PORT  Port to listen on. Default 4317, or 4320 with --open-data. Use 0 to let the
//                 system pick a free port.
//   AUCTION_DB    Database to open. Default .work/auction-catalog, or .work/open-data with
//                 --open-data. Use ":memory:" for a throwaway database, or another folder inside
//                 .work (relative to the repository root).
//
// With --open-data and a database on disk, the bundled pictures are also staged privately into
// .work/open-media/objects (openMedia.ts). They are never served.

const OPEN_DATA = process.argv.includes("--open-data");
const HOST = "127.0.0.1";
const DEFAULT_PORT = OPEN_DATA ? 4320 : 4317;
const CONNECTION_GRACE_MS = 3_000;
const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

// Paths start from this file, so the server finds the same folder from any working directory.
const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const WORK_DIR = path.join(REPO_ROOT, ".work");
const DEFAULT_DB_PATH = path.join(WORK_DIR, OPEN_DATA ? "open-data" : "auction-catalog");
const MEDIA_OBJECT_DIR = path.join(WORK_DIR, "open-media", "objects");

const log = (message: string) => process.stdout.write(`${message}\n`);

const readPort = (): number => {
  const raw = process.env.AUCTION_PORT?.trim();
  if (!raw) return DEFAULT_PORT;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || port > 65_535) {
    throw new Error(`AUCTION_PORT must be a whole number from 0 to 65535, not "${raw}".`);
  }
  return port;
};

const readDbPath = (): string => {
  const raw = process.env.AUCTION_DB?.trim();
  if (!raw) return DEFAULT_DB_PATH;
  if (raw === IN_MEMORY) return IN_MEMORY;
  const dbPath = path.resolve(REPO_ROOT, raw);
  // Keep test databases inside the git-ignored .work folder.
  if (!dbPath.startsWith(WORK_DIR + path.sep)) {
    throw new Error(`AUCTION_DB must be ${IN_MEMORY} or a folder inside ${WORK_DIR}.`);
  }
  return dbPath;
};

/**
 * Auction Open Data for --open-data. The records are read once, so every answer comes from one
 * fixed snapshot. Loaded only in this mode, so the Studio start never depends on it. A database
 * on disk also stages the pictures into `objectDir`; an in-memory one gets null and stages none.
 * On failure the database is closed and the lock given back before the error stops the process.
 */
const createOpenDataServer = async (
  db: PGlite,
  releaseLock: () => void,
  objectDir: string | null
): Promise<Server> => {
  try {
    const { prepareOpenData, readOpenData } = await import("./openData");
    const { createOpenApi } = await import("./openApi");
    log("Reading the open data snapshot...");
    const media = await prepareOpenData(db, undefined, objectDir ? { objectDir } : undefined);
    if (media) {
      log(
        `Private media: ${media.objects} pictures stored (${media.added} new), ` +
          `${media.remote} remote references.`
      );
    }
    const records = await readOpenData(db);
    const server = createOpenApi(records);
    log(`Serving ${records.length} records from this database. The running Studio is separate.`);
    return server;
  } catch (error) {
    await db.close().catch(() => undefined);
    releaseLock();
    throw error;
  }
};

const start = async () => {
  const port = readPort();
  const dbPath = readDbPath();

  // A database folder gets a lock file, so a second server cannot open it at the same time.
  // The "exit" listener also gives the lock back when the process stops after an error.
  const isPractice = dbPath === IN_MEMORY;
  const releaseLock = isPractice ? () => {} : acquireLock(`${dbPath}.lock`);
  process.once("exit", releaseLock);

  log("Opening the catalog database. The first start imports the soccer files...");
  const db = await openCatalog(dbPath);
  // The Library page shows practice mode when edits will disappear with the server.
  const server = OPEN_DATA
    ? await createOpenDataServer(db, releaseLock, isPractice ? null : MEDIA_OBJECT_DIR)
    : createAppServer(db, { practice: isPractice });

  let closing = false;
  const shutdown = async (reason: string, exitCode: number) => {
    // npm can pass along a second copy of the same Control+C, so only the first one counts.
    if (closing) return;
    closing = true;
    log(`${reason}: closing the server and the database...`);
    // Unfinished requests get a short grace period before their connections are cut.
    const forceClose = setTimeout(() => server.closeAllConnections(), CONNECTION_GRACE_MS);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    clearTimeout(forceClose);
    await db.close();
    releaseLock();
    process.exit(exitCode);
  };

  for (const signal of SHUTDOWN_SIGNALS) {
    process.on(signal, () => void shutdown(signal, 0));
  }

  server.on("error", (error: NodeJS.ErrnoException) => {
    console.error(
      error.code === "EADDRINUSE"
        ? `Port ${port} is already in use. Is another Auction backend running? ` +
            "Stop it, or choose another port with AUCTION_PORT."
        : `The server could not start: ${error.message}`
    );
    void shutdown("Startup failed", 1);
  });

  server.listen(port, HOST, () => {
    const address = server.address();
    const actualPort = typeof address === "object" && address ? address.port : port;
    if (OPEN_DATA) {
      log(`Auction Open Data (local preview) is running at http://${HOST}:${actualPort}/api/v1`);
      log(`API description: http://${HOST}:${actualPort}/openapi.yaml`);
      log(`Explorer: http://${HOST}:${actualPort}/`);
    } else {
      log(`Auction Catalog Studio is running at http://${HOST}:${actualPort}/`);
      log(`Card library: http://${HOST}:${actualPort}/library`);
    }
    log(
      isPractice
        ? "Database: in memory. Changes disappear when the server stops."
        : `Database: ${path.relative(REPO_ROOT, dbPath)}`
    );
    log("Press Control+C to stop.");
  });
};

start().catch((error) => {
  console.error("The Auction backend could not start.", error);
  process.exit(1);
});
