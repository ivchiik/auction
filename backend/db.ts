import { readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";

import { importLibrary } from "./library";
import { seedCatalog } from "./seed";

/** Pass this instead of a folder to get a throwaway in-memory catalog (tests use it). */
export const IN_MEMORY = ":memory:";

const SCHEMA_SQL = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

/**
 * Opens the catalog stored in the folder `path` (created on first use), or an in-memory one for
 * ":memory:". Tables are created when missing. The soccer players are copied from the app's data
 * files only while there are none; the card library (food, UFC, actors, animals, characters, cars,
 * songs, movies, NBA, NFL and Formula 1, with their discovery pools) is checked on every start and
 * only gains rows it lacks. Restarting never overwrites edited ratings.
 */
export const openCatalog = async (path: string): Promise<PGlite> => {
  // PGlite would treat ":memory:" as a folder name; "memory://" is its in-memory mode.
  const db = await PGlite.create(path === IN_MEMORY ? "memory://" : path);
  try {
    await db.exec(SCHEMA_SQL);
    const { rows } = await db.query<{ seeded: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM players) AS seeded"
    );
    if (!rows[0].seeded) await seedCatalog(db);
    // Separate from the players, so a catalog made before the library existed gets it too.
    await importLibrary(db);
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
};
