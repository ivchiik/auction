// Shared shapes of the rating enrichment. Group modules (<group>.ts) return a GroupPlan for the
// source entries of their group; the core (index.ts) validates every plan, works out the weighted
// ratings and builds the fresh and discovery packs from them. Type-only, so any module may import
// it without creating an import cycle.
import type { EnrichmentGroup } from "./sourceTypes";

/** One graded axis of a profile. */
export interface Metric {
  label: string;
  /** Whole grade from 40 to 99. */
  value: number;
  /** Positive whole share of the rating; a profile's weights add up to 100. */
  weight: number;
  /** Short, human-readable reason for the grade. */
  basis: string;
}

/** One useful descriptor or stat, with its units ("Debut", "1940"). Never empty. */
export interface Fact {
  label: string;
  value: string;
}

/** How one entry is rated: its specialist role, what is known about it and its graded axes. */
export interface Profile {
  /** Canonical Studio id of the entry ("food--tiramisu"). */
  id: string;
  /** The specialist type the weights are written for ("Plated dessert", "Pressure fighter"). */
  role: string;
  /** At least two, with different labels. */
  facts: Fact[];
  /** At least four, with different labels; five to seven is the norm. */
  metrics: Metric[];
  /** Concise, honest provenance for the observations and subjective judgements. No URLs. */
  source: string;
}

/** A new editorial card of a group. Its id is group + "--" + slug, and it needs a profile. */
export interface ExtraEntry {
  /** Lowercase words joined by single hyphens. */
  slug: string;
  name: string;
  subtitle: string;
  note: string;
  position: string;
}

/** A single-position, five-pick draft over chosen entries of one group. */
export interface PoolRule {
  /** Lowercase words joined by single hyphens; unique in the group. */
  slug: string;
  /** Short and specific. */
  title: string;
  /** What the chooser groups pools under ("Era", "Style"). */
  section: string;
  /** One sentence explaining which entries are eligible. */
  description: string;
  /** Canonical ids of the eligible entries, each once. */
  ids: string[];
}

/** What a group module returns for its entries. */
export interface GroupPlan {
  /** One per source entry and one per addition. */
  profiles: Profile[];
  additions: ExtraEntry[];
  pools: PoolRule[];
  /** How ratings are built in this group, readable in pack details; never one entry's grades. */
  method: string;
}

/** Two key skills of a role counted together: its metric's grade is the lower of their grades. */
export interface Specialty {
  /** Also the label of its own metric ("Tactical execution"). */
  name: string;
  /** Labels of the two metrics it reads. */
  skills: readonly [string, string];
  /** Why the role needs both, in one sentence. */
  reason: string;
}

/** A validated profile with its weighted rating and the imported rating it sits beside. */
export interface RatingProfile extends Profile {
  /** Character rosters only: the last metric is this specialty. */
  specialty?: Specialty;
  /** Math.floor((sum(value * weight) + 50) / 100). */
  rating: number;
  /** The imported rating; for an addition, its first calculated rating. */
  originalRating: number;
  /** The imported basis line; for an addition, its first weighted basis. */
  originalBasis: string;
  /** Day the imported rating was compiled, or the day an addition was graded (YYYY-MM-DD). */
  sourceDate: string;
  /** The group's rating method. */
  method: string;
}

/** A discovery pool as the chooser lists it. Never carries a grade. */
export interface DiscoveryPool {
  /** group + "-pool-" + slug ("food-pool-street-classics"). */
  id: string;
  group: EnrichmentGroup;
  title: string;
  section: string;
  description: string;
  /** Eligible cards. */
  count: number;
  /** Most seats the pool can deal for (2 to 4). */
  maxSeats: number;
}

/** A pack of the enriched library: each source pack, then each single discovery pool. */
export interface EnrichedLibraryPack {
  id: string;
  title: string;
}

/** One entry of the enriched library, with its imported (original) rating. */
export interface EnrichedLibraryItem {
  id: string;
  group: EnrichmentGroup;
  name: string;
  subtitle: string;
  note: string;
  position: string;
  rating: number;
  ratingBasis: string;
  sourceDate: string;
  /** Original memberships first, then discovery pools. */
  packIds: string[];
}

export interface EnrichedLibrary {
  packs: readonly EnrichedLibraryPack[];
  items: readonly EnrichedLibraryItem[];
}
