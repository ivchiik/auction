// The weighted rating model and the checks every profile passes before it rates a card. Pure
// functions only: no pack, group or catalog state lives here.
import { hashString, type SlotRule } from "engine";

import { foldName } from "../soccerPools/builder";
import type { CatalogCard } from "../types";
import type { Fact, Metric, Profile } from "./types";

/** Day the enrichment was graded, stamped on fresh and discovery packs and on added cards. */
export const ENRICHMENT_DATE = "2026-12-20";

export const MIN_GRADE = 40;
export const MAX_GRADE = 99;
/** The weights of one profile add up to this. */
export const TOTAL_WEIGHT = 100;
export const MIN_FACTS = 2;
export const MIN_METRICS = 4;

/** Lowercase words joined by single hyphens, so "--" can never appear inside a slug. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Saved history keeps a basis of up to 400 characters; the compact basis stays well inside. */
const MAX_BASIS_LENGTH = 300;
const BASIS_LEAD = "Auction editorial: ";

const MAX_LABEL_LENGTH = 60;
const MAX_ROLE_LENGTH = 80;
const MAX_FACT_VALUE_LENGTH = 160;
const MAX_METRIC_BASIS_LENGTH = 240;
const MAX_SOURCE_LENGTH = 500;

/** A link or a bare web address. Profile sources name where things come from, never link it. */
const URL_PATTERN = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|org|net|io|gov|edu|co)\b/i;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isText = (value: unknown, max = Number.POSITIVE_INFINITY): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;

export const hasUrl = (text: string): boolean => URL_PATTERN.test(text);

/** Lower case without accents or punctuation, for comparing names: "Crème Brûlée" -> "creme brulee". */
export const foldText = (text: string): string => foldName(text.normalize("NFD"));

/** An error's message for an issue line, whatever was thrown. */
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Version of an enriched pack. Changes whenever a dealt card, its position or its rating does, so
 * a saved draft of older content is discarded instead of resumed with different numbers.
 */
export const enrichedVersionOf = (
  budget: number,
  slots: readonly SlotRule[],
  cards: readonly CatalogCard[]
): string => {
  const playable = JSON.stringify({
    budget,
    slots,
    cards: cards.map((card) => [card.id, card.position, card.rating]),
  });
  return `${ENRICHMENT_DATE}.${hashString(playable).toString(36)}`;
};

/** The rating of a profile: the weighted grades in whole points, rounded half up once at the end. */
export const weightedRating = (metrics: readonly Pick<Metric, "value" | "weight">[]): number =>
  Math.floor(
    (metrics.reduce((total, metric) => total + metric.value * metric.weight, 0) +
      TOTAL_WEIGHT / 2) /
      TOTAL_WEIGHT
  );

/**
 * The basis shown at the verdict: "Auction editorial: Flavor 91 (30%) · Texture 84 (25%) · …".
 * A profile too long for one line keeps its first axes and counts the rest.
 */
export const compactBasis = (metrics: readonly Metric[]): string => {
  const parts = metrics.map((metric) => `${metric.label} ${metric.value} (${metric.weight}%)`);
  const full = `${BASIS_LEAD}${parts.join(" · ")}`;
  if (full.length <= MAX_BASIS_LENGTH) return full;
  let shown = parts.length - 1;
  const lineWith = (count: number) =>
    `${BASIS_LEAD}${[...parts.slice(0, count), `+${parts.length - count} more`].join(" · ")}`;
  while (shown > 1 && lineWith(shown).length > MAX_BASIS_LENGTH) shown -= 1;
  return lineWith(shown);
};

/** Numbers as written in card text ("1,000." -> "1000"). */
const numbersIn = (text: string): string[] =>
  (text.match(/\d[\d,.]*/g) ?? []).map((value) => value.replace(/[,.]+$/, "").replace(/,/g, ""));

/**
 * True when visible text states the number on its own. A number inside a career span ("1981-95")
 * or a word ("76ers", "80s") is a coincidence, as the catalog's privacy checks already allow.
 */
export const statesNumber = (text: string, value: number): boolean => {
  const standalone = text.replace(/\b\d{4}-\d{2}\b/g, "").replace(/\b\d+[a-z]+/gi, "");
  return numbersIn(standalone).includes(String(value));
};

export type Checked<T> = { ok: true; value: T } | { ok: false; problems: string[] };

const isGrade = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= MIN_GRADE && value <= MAX_GRADE;

const isWeight = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= TOTAL_WEIGHT;

const readFacts = (raw: unknown, problems: string[]): Fact[] => {
  if (!Array.isArray(raw)) {
    problems.push("facts must be a list");
    return [];
  }
  const facts: Fact[] = [];
  const labels = new Set<string>();
  raw.forEach((fact: unknown, index) => {
    if (!isRecord(fact) || !isText(fact.label, MAX_LABEL_LENGTH)) {
      problems.push(`fact ${index} needs a label of at most ${MAX_LABEL_LENGTH} characters`);
      return;
    }
    if (!isText(fact.value, MAX_FACT_VALUE_LENGTH)) {
      problems.push(
        `fact ${fact.label} needs a value of at most ${MAX_FACT_VALUE_LENGTH} characters`
      );
      return;
    }
    const key = foldText(fact.label);
    if (labels.has(key)) {
      problems.push(`fact ${fact.label} is listed twice`);
      return;
    }
    labels.add(key);
    facts.push({ label: fact.label.trim(), value: fact.value.trim() });
  });
  if (facts.length < MIN_FACTS) problems.push(`needs at least ${MIN_FACTS} different facts`);
  return facts;
};

const readMetrics = (raw: unknown, problems: string[]): Metric[] => {
  if (!Array.isArray(raw)) {
    problems.push("metrics must be a list");
    return [];
  }
  const metrics: Metric[] = [];
  const labels = new Set<string>();
  raw.forEach((metric: unknown, index) => {
    if (!isRecord(metric)) {
      problems.push(`metric ${index} must be an object`);
      return;
    }
    const { label, value, weight, basis } = metric;
    if (!isText(label, MAX_LABEL_LENGTH)) {
      problems.push(`metric ${index} needs a label of at most ${MAX_LABEL_LENGTH} characters`);
      return;
    }
    if (!isGrade(value)) {
      problems.push(`metric ${label} needs a whole grade from ${MIN_GRADE} to ${MAX_GRADE}`);
      return;
    }
    if (!isWeight(weight)) {
      problems.push(`metric ${label} needs a whole weight from 1 to ${TOTAL_WEIGHT}`);
      return;
    }
    if (!isText(basis, MAX_METRIC_BASIS_LENGTH)) {
      problems.push(
        `metric ${label} needs a basis of at most ${MAX_METRIC_BASIS_LENGTH} characters`
      );
      return;
    }
    const key = foldText(label);
    if (labels.has(key)) {
      problems.push(`metric ${label} is listed twice`);
      return;
    }
    labels.add(key);
    metrics.push({ label: label.trim(), value, weight, basis: basis.trim() });
  });
  if (metrics.length < MIN_METRICS) {
    problems.push(`needs at least ${MIN_METRICS} different metrics`);
  }
  const total = metrics.reduce((sum, metric) => sum + metric.weight, 0);
  if (metrics.length > 0 && total !== TOTAL_WEIGHT) {
    problems.push(`weights add up to ${total}, not ${TOTAL_WEIGHT}`);
  }
  return metrics;
};

/**
 * A profile as a group module returned it, checked and copied with trimmed text, or every
 * problem that keeps it from rating a card. Ids are checked against the group by the caller.
 */
export const checkProfile = (raw: unknown): Checked<Profile> => {
  if (!isRecord(raw)) return { ok: false, problems: ["must be an object"] };
  const problems: string[] = [];
  const { id, role, source } = raw;
  if (!isText(id)) problems.push("id must be text");
  if (!isText(role, MAX_ROLE_LENGTH)) {
    problems.push(`role must be text of at most ${MAX_ROLE_LENGTH} characters`);
  }
  if (!isText(source, MAX_SOURCE_LENGTH)) {
    problems.push(`source must be text of at most ${MAX_SOURCE_LENGTH} characters`);
  } else if (hasUrl(source)) {
    problems.push("source must not contain a web address");
  }
  const facts = readFacts(raw.facts, problems);
  const metrics = readMetrics(raw.metrics, problems);
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    value: {
      id: (id as string).trim(),
      role: (role as string).trim(),
      facts,
      metrics,
      source: (source as string).trim(),
    },
  };
};
