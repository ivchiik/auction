// The rating enrichment: weighted profiles for the source entries of eleven groups, fresh
// re-rated copies of the legacy packs and discovery pools. catalog.ts owns the one runtime and
// exports its API through the data barrel; nothing here imports catalog.ts.
export { ENRICHMENT_DATE } from "./model";
export { createEnrichment } from "./registry";

// types
export type { Enrichment, EnrichmentInput } from "./registry";
export type { EnrichmentGroup, SourceEntry, SourcePack } from "./sourceTypes";
export type {
  DiscoveryPool,
  EnrichedLibrary,
  EnrichedLibraryItem,
  EnrichedLibraryPack,
  ExtraEntry,
  Fact,
  GroupPlan,
  Metric,
  PoolRule,
  Profile,
  RatingProfile,
  Specialty,
} from "./types";
