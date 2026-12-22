/**
 * Records taken out of play on 2026-12-21, by Studio id: a soccer player's "<era>--<name>" or a
 * library card's "<group>--<name>". New games, pools, counts, the Library, the Studio, Open Data
 * and the photo catalog leave them out. Their data rows stay, so a draft saved before the
 * retirement still resumes and reveals with them (ContentPack.beforeRetirement), and history keeps
 * them as it recorded them.
 */
export const RETIRED_RECORD_IDS: readonly string[] = ["current--ivan-sutalo", "movies--flow"];

const RETIRED = new Set(RETIRED_RECORD_IDS);

export const isRetiredRecord = (id: string): boolean => RETIRED.has(id);
