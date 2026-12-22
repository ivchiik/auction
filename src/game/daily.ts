import {
  DAILY_TOPIC_ORDER,
  getPack,
  isQuickPack,
  rulesForPack,
  SNAPSHOT_PACKS,
  toEngineCards,
  type ContentPack,
  type TopicId,
} from "data";
import {
  computeStreak,
  createDailyPlan,
  DraftMode,
  SeatKind,
  type CreateDraftInput,
  type DailyPlan,
  type Streak,
} from "engine";

import {
  DailyAttemptStatus,
  findDailyAttempt,
  finishedDateKeys,
  type DailyAttempt,
} from "./dailyRecords";
import type { GameData } from "./types";

export enum DailyTopicState {
  Available = "available",
  /** Started and still resumable as the active draft. */
  InProgress = "inProgress",
  /** Started, then ended without a result: the attempt is used. */
  Abandoned = "abandoned",
  Completed = "completed",
  /** No daily for this topic: Food is quick play only (or the date is not a valid day). */
  Unavailable = "unavailable",
}

/**
 * The packs each daily topic may deal: the quick $20, five-pick packs of the 35-pack licensed
 * snapshot, and nothing added later. Collection packs (Food, UFC) are quick play only, so every
 * daily, past or future, deals exactly the pack it did before they arrived.
 */
const DAILY_PACK_IDS: ReadonlyMap<string, readonly string[]> = new Map(
  DAILY_TOPIC_ORDER.map((topic) => [
    topic,
    SNAPSHOT_PACKS.filter((pack) => pack.topic === topic && isQuickPack(pack)).map(
      (pack) => pack.id
    ),
  ])
);

/** Pack ids a topic's daily is drawn from; empty for topics without a daily. */
export const getDailyPackIds = (topicId: TopicId): readonly string[] =>
  DAILY_PACK_IDS.get(topicId) ?? [];

export interface DailyTopicStatus {
  topicId: TopicId;
  state: DailyTopicState;
  plan: DailyPlan | null;
  pack: ContentPack | null;
  attempt: DailyAttempt | null;
}

export const getDailyTopicStatus = (
  data: GameData,
  dateKey: string,
  topicId: TopicId
): DailyTopicStatus => {
  // No pack ids (Food) means no plan, so the topic reads as unavailable.
  const plan = createDailyPlan(dateKey, topicId, getDailyPackIds(topicId));
  const attempt = findDailyAttempt(data.daily, dateKey, topicId);
  // An attempt keeps the pack it was played with, even if the catalog changes later.
  const pack = getPack(attempt?.packId ?? plan?.packId ?? "");
  if (!plan || !pack) return { topicId, state: DailyTopicState.Unavailable, plan, pack, attempt };
  if (!attempt) return { topicId, state: DailyTopicState.Available, plan, pack, attempt };
  if (attempt.status === DailyAttemptStatus.Finished) {
    return { topicId, state: DailyTopicState.Completed, plan, pack, attempt };
  }
  const isLive = data.session?.draft.id === attempt.draftId;
  return {
    topicId,
    state: isLive ? DailyTopicState.InProgress : DailyTopicState.Abandoned,
    plan,
    pack,
    attempt,
  };
};

export interface DailyBoard {
  dateKey: string;
  topics: DailyTopicStatus[];
  completed: number;
  total: number;
  streak: Streak;
}

export const getDailyBoard = (data: GameData, dateKey: string): DailyBoard => {
  const topics = DAILY_TOPIC_ORDER.map((topic) => getDailyTopicStatus(data, dateKey, topic));
  return {
    dateKey,
    topics,
    completed: topics.filter((topic) => topic.state === DailyTopicState.Completed).length,
    total: topics.length,
    streak: computeStreak(finishedDateKeys(data.daily), dateKey),
  };
};

/**
 * The fixed daily table: one human against the seeded opponent on the seeded deck. The draft id
 * is derived from date and topic, so the same daily can never exist twice.
 */
export const buildDailyDraftInput = (
  plan: DailyPlan,
  pack: ContentPack,
  names: { you: string; opponent: string }
): Omit<CreateDraftInput, "now"> => ({
  packId: pack.id,
  rules: rulesForPack(pack),
  pool: toEngineCards(pack),
  seats: [
    { id: "you", name: names.you, kind: SeatKind.Human },
    { id: "rival", name: names.opponent, kind: SeatKind.Bot, personality: plan.opponent },
  ],
  seed: plan.seed,
  mode: DraftMode.Daily,
  dailyKey: plan.dateKey,
  draftId: `daily-${plan.dateKey}-${plan.topicId}`,
});
