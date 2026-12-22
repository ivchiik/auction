// The NBA plan: a profile for every current player card of the snapshot and every retired great,
// the greats as additions, and discovery pools by conference, division, rivalry, era, honours,
// style and draft class.
// - A current card's 2K27 overall is its anchor. A 2025-26 line adds scoring, playmaking and
//   rebounding on position scales, weighted by the role the card note (nbaPlayers) or the line's
//   own shape shows, plus availability from games played. A card without a line is graded on its
//   draft slot and league tenure instead; nothing absent is estimated from the anchor.
// - Retired greats (nbaLegends*) carry editorial grades anchored on public career records.
// - Pools select by snapshot team, historical franchise, role, era, award and draft class, never
//   by a grade.
import { MAX_GRADE, MIN_GRADE, TOTAL_WEIGHT, foldText } from "./model";
import { NBA_LEGENDS_EARLY } from "./nbaLegendsEarly";
import { NBA_LEGENDS_LATE } from "./nbaLegendsLate";
import { NBA_LEGENDS_MIDDLE } from "./nbaLegendsMiddle";
import {
  NBA_AVAILABILITY,
  NBA_DRAFT,
  NBA_LEGEND_SHARES,
  NBA_PLAYMAKING,
  NBA_POSITION_INFO,
  NBA_POSITION_SHARES,
  NBA_REBOUNDING,
  NBA_ROLE_SHAPES,
  NBA_SCORING,
  NBA_TENURE,
  NBA_UNDRAFTED_GRADE,
  isNbaPosition,
  nbaAllocate,
  nbaBand,
  nbaGrade,
  nbaOrdinal,
  nbaOrdinalValue,
  type NbaLegend,
  type NbaPosition,
  type NbaShares,
} from "./nbaModel";
import {
  NBA_AWARD_NAMES,
  NBA_CAREER_RECORDS,
  NBA_CURRENT_AWARDS,
  NBA_NOTE_TEAM_CONFLICTS,
  NBA_ROLE_TAGS,
  type CareerRecord,
  type NbaAward,
} from "./nbaPlayers";
import {
  NBA_CONFERENCE_TITLES,
  NBA_DIVISIONS,
  NBA_FRANCHISES,
  conferenceOf,
  divisionInfo,
  franchiseByKey,
  franchiseByName,
  type FranchiseKey,
  type NbaConference,
  type NbaFranchise,
} from "./nbaTeams";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, Fact, GroupPlan, Metric, PoolRule, Profile } from "./types";

const GROUP = "nba";
/** Day the scales, roles and legend grades were set. */
const GRADED_ON = "2026-12-20";
/** The snapshot's season, 2026-27, by its starting year. */
const SNAPSHOT_SEASON = 2026;
const SEASON_GAMES = 82;
/** Games a 2025-26 line needs before its per-game numbers take their full share. */
const FULL_SAMPLE_GAMES = 50;
const DEFAULT_BOX_WEIGHT = 35;
const MIN_BOX_WEIGHT = 3;
const AVAILABILITY_WEIGHT = 10;
const HONOURS_WEIGHT = 5;
/** Without a line: draft slot and tenure shares beside a 2K27 or an editorial anchor. */
const NO_LINE_WEIGHTS = { overall: [10, 10], editorial: [15, 20] } as const;
/** A line-shaped role needs its best skill at this grade, and leans on it by this share. */
const SPECIALIST_GRADE = 80;
const SPECIALIST_SHIFT = 16;
const AWARD_GRADES: Readonly<Record<NbaAward, number>> = {
  mvp: 97,
  finalsMvp: 94,
  dpoy: 90,
  roy: 84,
};
const EXTRA_AWARD_STEP = 2;
const NO_AWARD_GRADE = 60;
const LEGEND_SKILL_WEIGHT = 65;
const PEAK_WEIGHT = 20;
const LONGEVITY_WEIGHT = 15;
const MERGER_SEASON = 1976;
const MODERN_SEASON = 1992;
const MIN_POOL_SIZE = 10;
const MAX_METRIC_BASIS_LENGTH = 240;
const MAX_FACT_VALUE_LENGTH = 160;

const METHOD = [
  `NBA ratings are weighted averages of whole grades from ${MIN_GRADE} to ${MAX_GRADE}, weights adding up to ${TOTAL_WEIGHT}.`,
  "A current card's 2K27 overall is the anchor; the snapshot's own editorial grade stands in where 2K27 lacks the player.",
  `A 2025-26 line adds scoring, playmaking and rebounding on position scales, weighted by the role the card note or the line shows and cut below ${FULL_SAMPLE_GAMES} games, plus availability (${AVAILABILITY_WEIGHT}%).`,
  "A card without a line is graded on draft slot and league tenure instead; nothing missing is estimated.",
  `Major awards add ${HONOURS_WEIGHT}%.`,
  `Retired greats carry editorial grades for four skills (${LEGEND_SKILL_WEIGHT}%), career peak (${PEAK_WEIGHT}%) and longevity (${LONGEVITY_WEIGHT}%), anchored on public career records.`,
  "Lines, games, picks and awards are measured; scales, roles and legend grades are opinions.",
].join(" ");

const LEGENDS: readonly NbaLegend[] = [
  ...NBA_LEGENDS_EARLY,
  ...NBA_LEGENDS_MIDDLE,
  ...NBA_LEGENDS_LATE,
];

// Text helpers

const clip = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;

const sentenceBody = (text: string): string => text.trim().replace(/[.!\s]+$/, "");

const listWords = (words: readonly string[]): string =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

const metric = (label: string, value: number, weight: number, basis: string): Metric => ({
  label,
  value: Math.min(MAX_GRADE, Math.max(MIN_GRADE, Math.round(value))),
  weight,
  basis: clip(basis, MAX_METRIC_BASIS_LENGTH),
});

const fact = (label: string, value: string): Fact => ({
  label,
  value: clip(value, MAX_FACT_VALUE_LENGTH),
});

const seasonLabel = (start: number): string =>
  `${start}-${String((start + 1) % 100).padStart(2, "0")}`;

// Reading a current card

interface Line {
  points: number;
  rebounds: number;
  assists: number;
  games: number;
}

interface Draft {
  year: number | null;
  /** Null when the player went undrafted. */
  pick: number | null;
  fromNote: boolean;
}

interface Tenure {
  /** Season number in the league in 2026-27; 1 for a rookie. */
  season: number;
  source: string;
}

interface Current {
  entry: SourceEntry;
  position: NbaPosition;
  teamName: string;
  /** The subtitle's franchise; null when unknown or when the note reports a move. */
  team: NbaFranchise | null;
  movedTo: NbaFranchise | null;
  conference: NbaConference | null;
  overall: number | null;
  line: Line | null;
  tag: string | null;
  awards: NbaAward[];
  draft: Draft | null;
  tenure: Tenure | null;
}

const OVERALL_LINE = /2K27:\s*(\d+)\s*OVR/i;
const SEASON_LINE = /2025-26:\s*(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?),\s*(\d+)\s*gm\b/i;

const byFold = <T>(record: Readonly<Record<string, T>>): ReadonlyMap<string, T> =>
  new Map(Object.entries(record).map(([name, value]) => [foldText(name), value] as const));

const ROLE_TAGS = byFold(NBA_ROLE_TAGS);
const CAREERS = byFold(NBA_CAREER_RECORDS);
const CONFLICTS = byFold(NBA_NOTE_TEAM_CONFLICTS);
const AWARD_KEYS = Object.keys(NBA_AWARD_NAMES) as NbaAward[];
const AWARDS_BY_NAME: ReadonlyMap<string, NbaAward[]> = (() => {
  const map = new Map<string, NbaAward[]>();
  for (const award of AWARD_KEYS) {
    for (const name of NBA_CURRENT_AWARDS[award]) {
      const key = foldText(name);
      map.set(key, [...(map.get(key) ?? []), award]);
    }
  }
  return map;
})();

const readLine = (basis: string): Line | null => {
  const match = SEASON_LINE.exec(basis);
  if (!match) return null;
  const [points, rebounds, assists, games] = match.slice(1, 5).map(Number);
  if ([points, rebounds, assists, games].some((value) => !Number.isFinite(value))) return null;
  return games && games > 0
    ? { points: points ?? 0, rebounds: rebounds ?? 0, assists: assists ?? 0, games }
    : null;
};

/** A note's own pick wins ("Third overall pick.", "No. 53 in the 2026 draft"); else the record. */
const readDraft = (note: string, career: CareerRecord | null): Draft | null => {
  const second = /No\.\s*(\d+)\s+in the (\d{4}) draft/i.exec(note);
  if (second) return { year: Number(second[2]), pick: Number(second[1]), fromNote: true };
  const first = /\b([A-Za-z0-9]+)\s+(?:overall\s+)?pick(?![-\w])(?:\s+in the (\d{4}) draft)?/i.exec(
    note
  );
  const pick = first?.[1] ? nbaOrdinalValue(first[1]) : null;
  if (first && pick !== null) {
    const year = first[2] ? Number(first[2]) : (career?.draft?.year ?? null);
    return { year, pick, fromNote: true };
  }
  if (!career) return null;
  return career.draft
    ? { year: career.draft.year, pick: career.draft.pick, fromNote: false }
    : { year: null, pick: null, fromNote: false };
};

/** A note's own count wins ("Third season in the league.", "Rookie season."); else the debut. */
const readTenure = (
  note: string,
  career: CareerRecord | null,
  draft: Draft | null
): Tenure | null => {
  if (/\bRookie season\b/i.test(note)) return { season: 1, source: "card note" };
  const counted =
    /\b([A-Za-z0-9]+)\s+season in the league\b/i.exec(note) ?? /\b([A-Za-z]+)-year\b/i.exec(note);
  const fromNote = counted?.[1] ? nbaOrdinalValue(counted[1]) : null;
  if (fromNote !== null) return { season: fromNote, source: "card note" };
  const year = /\bYear (\d+)\b/.exec(note);
  if (year?.[1]) return { season: Number(year[1]), source: "card note" };
  if (career?.debut !== undefined) {
    return {
      season: Math.max(1, SNAPSHOT_SEASON - career.debut + 1),
      source: `public record of a ${seasonLabel(career.debut)} debut`,
    };
  }
  if (draft?.year === SNAPSHOT_SEASON) return { season: 1, source: "the 2026 draft" };
  return null;
};

const readCurrent = (entry: SourceEntry): Current | null => {
  const position = [entry.position, entry.card.position].find(isNbaPosition);
  if (!position) return null;
  const key = foldText(entry.name);
  const teamName = entry.subtitle.split(" · ")[0]?.trim() ?? "";
  const listed = franchiseByName(teamName);
  const conflict = CONFLICTS.get(key);
  const movedTo =
    conflict && entry.note.includes(conflict.cue) ? franchiseByKey(conflict.franchise) : null;
  let conference: NbaConference | null = listed ? conferenceOf(listed.key) : null;
  if (listed && movedTo && conferenceOf(movedTo.key) !== conference) conference = null;
  const overall = Number(OVERALL_LINE.exec(entry.ratingBasis)?.[1]);
  const career = CAREERS.get(key) ?? null;
  const draft = readDraft(entry.note, career);
  return {
    entry,
    position,
    teamName,
    team: movedTo ? null : listed,
    movedTo,
    conference,
    overall: Number.isInteger(overall) && overall > 0 ? overall : null,
    line: readLine(entry.ratingBasis),
    tag: ROLE_TAGS.get(key) ?? null,
    awards: AWARDS_BY_NAME.get(key) ?? [],
    draft,
    tenure: readTenure(entry.note, career, draft),
  };
};

// Current-player metrics

interface Shape {
  label: string;
  shares: NbaShares;
  box: number;
  fromNote: boolean;
}

const BOX_LABELS = ["2025-26 scoring", "2025-26 playmaking", "2025-26 rebounding"] as const;
const BOX_UNITS = ["points", "assists", "rebounds"] as const;
const SPECIALIST_WORDS = ["Scoring", "Playmaking", "Rebounding"] as const;

/** The note's role when it has one; else the line's strongest skill, if strong enough. */
const shapeOf = (current: Current, grades: readonly number[]): Shape => {
  const info = NBA_POSITION_INFO[current.position];
  const noted = current.tag ? NBA_ROLE_SHAPES[current.tag] : undefined;
  if (current.tag && noted) return { label: current.tag, ...noted, fromNote: true };
  const base = NBA_POSITION_SHARES[current.position];
  const best = Math.max(...grades);
  const index = grades.indexOf(best);
  if (best < SPECIALIST_GRADE) {
    return {
      label: `Rotation ${info.single}`,
      shares: base,
      box: DEFAULT_BOX_WEIGHT,
      fromNote: false,
    };
  }
  const shift = SPECIALIST_SHIFT / 2;
  const shares = base.map((share, at) =>
    at === index ? share + SPECIALIST_SHIFT : Math.max(1, share - shift)
  ) as unknown as NbaShares;
  return {
    label: `${SPECIALIST_WORDS[index] ?? "Scoring"} ${info.single}`,
    shares,
    box: DEFAULT_BOX_WEIGHT,
    fromNote: false,
  };
};

const anchorMetric = (current: Current, weight: number, reason: string): Metric => {
  if (current.overall !== null) {
    const held =
      current.overall < MIN_GRADE || current.overall > MAX_GRADE
        ? `, held to the ${MIN_GRADE}–${MAX_GRADE} range`
        : "";
    return metric(
      "2K27 overall",
      current.overall,
      weight,
      `2K27 overall of ${current.overall} as carried on the card, used one-for-one as the outside anchor${held}; ${reason}.`
    );
  }
  return metric(
    "Snapshot editorial grade",
    current.entry.rating,
    weight,
    `Not listed in 2K27, so the snapshot's own editorial grade of ${current.entry.rating}, as carried on the card, stands in as the anchor; ${reason}.`
  );
};

const honoursMetric = (current: Current): Metric => {
  const { awards } = current;
  if (awards.length === 0) {
    const scope = current.tenure?.season === 1 ? " yet, as a rookie" : " on the public record";
    return metric(
      "Major awards",
      NO_AWARD_GRADE,
      HONOURS_WEIGHT,
      `No MVP, Finals MVP, Defensive Player of the Year or Rookie of the Year award${scope}; every player without one gets the same grade.`
    );
  }
  const best = Math.max(...awards.map((award) => AWARD_GRADES[award]));
  const value = best + EXTRA_AWARD_STEP * (awards.length - 1);
  return metric(
    "Major awards",
    value,
    HONOURS_WEIGHT,
    `${listWords(awards.map((award) => NBA_AWARD_NAMES[award]))} on the public record: ${nbaBand(Math.min(MAX_GRADE, value))} honours; the best award sets the grade, each further kind adds ${EXTRA_AWARD_STEP}.`
  );
};

const lineMetrics = (current: Current, line: Line): { metrics: Metric[]; shape: Shape } => {
  const info = NBA_POSITION_INFO[current.position];
  const values = [line.points, line.assists, line.rebounds];
  const scales = [NBA_SCORING, NBA_PLAYMAKING, NBA_REBOUNDING];
  const grades = values.map((value, index) =>
    nbaGrade(scales[index]?.[current.position] ?? NBA_SCORING[current.position], value)
  );
  const shape = shapeOf(current, grades);
  const sample = Math.min(line.games, FULL_SAMPLE_GAMES) / FULL_SAMPLE_GAMES;
  const box = Math.max(MIN_BOX_WEIGHT, Math.round(shape.box * sample));
  const weights = nbaAllocate(shape.shares, box);
  const top = Math.max(...shape.shares);
  const low = Math.min(...shape.shares);
  const role = shape.label.toLowerCase();
  const reasons: string[] = [];
  if (sample < 1) {
    reasons.push(
      `the line covers ${line.games} games, under the ${FULL_SAMPLE_GAMES} needed for full weight, so the anchor carries the rest`
    );
  }
  if (shape.box < DEFAULT_BOX_WEIGHT) {
    reasons.push(
      `a ${role} keeps a smaller box-score share, as the box score under-measures the role`
    );
  }
  if (reasons.length === 0) reasons.push("it carries what the box score and awards leave");
  const boxMetrics = BOX_LABELS.map((label, index) => {
    const share = shape.shares[index] ?? 0;
    let emphasis = `a middle share for a ${role}`;
    if (share === top) emphasis = `the heaviest box-score share for a ${role}`;
    else if (share === low) emphasis = `the lightest box-score share for a ${role}`;
    const cut = sample < 1 ? `; weight cut to ${line.games} of ${FULL_SAMPLE_GAMES} games` : "";
    const grade = grades[index] ?? MIN_GRADE;
    return metric(
      label,
      grade,
      weights[index] ?? 1,
      `${values[index]} ${BOX_UNITS[index]} a game over ${line.games} games: ${nbaBand(grade)} for a ${info.single} on Auction's position scale; ${emphasis}${cut}.`
    );
  });
  const availability = nbaGrade(NBA_AVAILABILITY, line.games);
  return {
    shape,
    metrics: [
      anchorMetric(
        current,
        TOTAL_WEIGHT - box - AVAILABILITY_WEIGHT - HONOURS_WEIGHT,
        reasons.join("; ")
      ),
      ...boxMetrics,
      metric(
        "2025-26 availability",
        availability,
        AVAILABILITY_WEIGHT,
        `${line.games} of ${SEASON_GAMES} games played in 2025-26: ${nbaBand(availability)} availability on Auction's games scale.`
      ),
      honoursMetric(current),
    ],
  };
};

const draftMetric = (draft: Draft, weight: number): Metric => {
  if (draft.pick === null) {
    return metric(
      "Draft slot",
      NBA_UNDRAFTED_GRADE,
      weight,
      "Went undrafted (public draft record): the scale's undrafted point; it measures entry pedigree only, not what came after."
    );
  }
  const grade = nbaGrade(NBA_DRAFT, draft.pick);
  const year = draft.year === null ? "" : `${draft.year} draft, `;
  const source = draft.fromNote ? "card note" : "public draft record";
  return metric(
    "Draft slot",
    grade,
    weight,
    `${year}${nbaOrdinal(draft.pick)} overall pick (${source}): ${nbaBand(grade)} entry pedigree on Auction's draft scale, a measure of how the league valued him on arrival.`
  );
};

const tenureMetric = (tenure: Tenure, weight: number): Metric => {
  const grade = nbaGrade(NBA_TENURE, tenure.season);
  const lead =
    tenure.season === 1
      ? "A rookie in 2026-27"
      : `${nbaOrdinal(tenure.season)} season in the league in 2026-27`;
  return metric(
    "League tenure",
    grade,
    weight,
    `${lead} (${tenure.source}): ${nbaBand(grade)} track record on Auction's tenure scale, which stops rising after year sixteen.`
  );
};

const noLineMetrics = (current: Current): Metric[] => {
  const [draftShare, tenureShare] =
    current.overall !== null ? NO_LINE_WEIGHTS.overall : NO_LINE_WEIGHTS.editorial;
  const draftWeight = current.draft ? draftShare : 0;
  const tenureWeight = current.tenure ? tenureShare : 0;
  const anchorWeight = TOTAL_WEIGHT - draftWeight - tenureWeight - HONOURS_WEIGHT;
  const metrics = [
    anchorMetric(
      current,
      anchorWeight,
      "the card has no 2025-26 line, so no box-score skill or availability is graded and the anchor carries most of the rating"
    ),
  ];
  if (current.draft) metrics.push(draftMetric(current.draft, draftWeight));
  if (current.tenure) metrics.push(tenureMetric(current.tenure, tenureWeight));
  metrics.push(honoursMetric(current));
  return metrics;
};

const lineText = (line: Line): string =>
  `${line.points} pts, ${line.rebounds} reb, ${line.assists} ast in ${line.games} games`;

const currentFacts = (current: Current): Fact[] => {
  const { entry, team, movedTo, line, draft, tenure, awards, tag } = current;
  const facts = [fact("Position", NBA_POSITION_INFO[current.position].label)];
  if (movedTo) {
    facts.push(
      fact(
        "Team (snapshot)",
        `${current.teamName} on the card; the note reports a move to ${movedTo.name}`
      )
    );
  } else if (team) {
    const division = divisionInfo(team.division);
    facts.push(
      fact(
        "Team (snapshot)",
        `${team.name}, ${division.title}, ${NBA_CONFERENCE_TITLES[division.conference]}`
      )
    );
  } else if (current.teamName) {
    facts.push(fact("Team (snapshot)", current.teamName));
  }
  facts.push(fact("2025-26 line", line ? lineText(line) : "None on the card"));
  if (draft) {
    const year = draft.year === null ? "" : `${draft.year}, `;
    facts.push(
      fact("Draft", draft.pick === null ? "Undrafted" : `${year}${nbaOrdinal(draft.pick)} overall`)
    );
  }
  if (tenure && !line) {
    facts.push(
      fact(
        "League season, 2026-27",
        tenure.season === 1 ? "Rookie" : `${nbaOrdinal(tenure.season)} season`
      )
    );
  }
  if (awards.length > 0) {
    facts.push(fact("Major awards", listWords(awards.map((award) => NBA_AWARD_NAMES[award]))));
  }
  if (tag) facts.push(fact("Role in the card note", `${tag}: "${sentenceBody(entry.note)}."`));
  return facts;
};

const currentSource = (current: Current, shape: Shape | null): string => {
  const { line, draft, tenure } = current;
  const measured = line
    ? `Measured: the card's 2025-26 line (${lineText(line)}).`
    : "Measured: nothing for 2025-26, as the card carries no line; no box-score skill or availability is graded.";
  const record = [draft ? "draft slot" : "", tenure ? "league tenure" : "", "major awards"].filter(
    Boolean
  );
  const outside =
    current.overall !== null
      ? "Outside rating: the 2K27 overall on the card."
      : "Outside rating: none; the snapshot's own editorial grade stands in.";
  let role = "the positional role";
  if (shape?.fromNote) role = "the role read from the card note";
  else if (shape) role = "the role read from the line's shape";
  return [
    measured,
    `Public record: ${listWords(record)}, from the card note or league records.`,
    outside,
    `Judgement: Auction's position scales, weights and ${role} (${GRADED_ON}).`,
  ].join(" ");
};

const currentProfile = (current: Current): Profile => {
  const built = current.line ? lineMetrics(current, current.line) : null;
  const info = NBA_POSITION_INFO[current.position];
  let role = current.tag ?? (current.tenure?.season === 1 ? `Rookie ${info.single}` : info.label);
  if (built) role = built.shape.label;
  return {
    id: current.entry.id,
    role,
    facts: currentFacts(current),
    metrics: built ? built.metrics : noLineMetrics(current),
    source: currentSource(current, built?.shape ?? null),
  };
};

// Retired greats

const LEGEND_SKILLS = ["Scoring", "Playmaking", "Rebounding", "Defense"] as const;
const AWARD_FLAGS: readonly (readonly [string, string])[] = [
  ["M", "MVP"],
  ["D", "Defensive Player of the Year"],
  ["R", "Rookie of the Year"],
];

const legendId = (legend: NbaLegend): string => `${GROUP}--${legend.slug}`;

const legendClubs = (legend: NbaLegend): string =>
  legend.clubs ?? legend.franchises.map((key) => franchiseByKey(key).nickname).join(", ");

const legendProfile = (legend: NbaLegend): Profile => {
  const info = NBA_POSITION_INFO[legend.position];
  const [points = "", rebounds = "", assists = ""] = legend.line.split("/");
  const covers = legend.lineNote ? ` (${legend.lineNote})` : "";
  const weights = nbaAllocate(NBA_LEGEND_SHARES[legend.position], LEGEND_SKILL_WEIGHT);
  const anchors = [
    `${points} points a game${covers}`,
    `${assists} assists a game${covers}`,
    `${rebounds} rebounds a game${covers}`,
    legend.defense,
  ];
  const [, , , , peak, longevity] = legend.grades;
  const awards = AWARD_FLAGS.filter(([flag]) => legend.awards.includes(flag)).map(
    ([, name]) => name
  );
  const facts = [
    fact("Position", info.label),
    fact("Made his name with", legendClubs(legend)),
    fact("Career", `${legend.span[0]}–${legend.span[1]}`),
    fact("Career line", `${points} pts, ${rebounds} reb, ${assists} ast a game${covers}`),
  ];
  if (awards.length > 0) facts.push(fact("Major awards", listWords(awards)));
  return {
    id: legendId(legend),
    role: legend.role,
    facts,
    metrics: [
      ...LEGEND_SKILLS.map((label, index) => {
        const grade = legend.grades[index] ?? MIN_GRADE;
        return metric(
          label,
          grade,
          weights[index] ?? 1,
          `${nbaBand(grade)} ${label.toLowerCase()} for a ${info.single} over the career (editorial grade), anchored on ${anchors[index]}.`.replace(
            /^./,
            (first) => first.toUpperCase()
          )
        );
      }),
      metric(
        "Career peak",
        peak,
        PEAK_WEIGHT,
        `Editorial grade of the best stretch, anchored on ${legend.peak}.`
      ),
      metric(
        "Longevity",
        longevity,
        LONGEVITY_WEIGHT,
        `Editorial grade of staying power, anchored on ${legend.longevity}.`
      ),
    ],
    source: `Career facts: the public record (career averages, awards, titles). Judgement: every grade, peak and longevity included, is Auction editorial opinion of the whole career (${GRADED_ON}), not a measurement.`,
  };
};

const additionOf = (legend: NbaLegend): ExtraEntry => ({
  slug: legend.slug,
  name: legend.name,
  subtitle: `${legendClubs(legend)} · ${legend.position.toUpperCase()} · ${legend.span[0]}–${legend.span[1]}`,
  note: legend.note,
  position: legend.position,
});

// Pools

interface Rivalry {
  slug: string;
  title: string;
  keys: readonly FranchiseKey[];
}

const RIVALRIES: readonly Rivalry[] = [
  { slug: "celtics-lakers", title: "Celtics vs Lakers", keys: ["celtics", "lakers"] },
  { slug: "sixers-celtics", title: "76ers vs Celtics", keys: ["sixers", "celtics"] },
  { slug: "bulls-pistons", title: "Bulls vs Pistons", keys: ["bulls", "pistons"] },
  { slug: "knicks-pacers", title: "Knicks vs Pacers", keys: ["knicks", "pacers"] },
  { slug: "texas-triangle", title: "Texas triangle", keys: ["spurs", "rockets", "mavericks"] },
];

const PLAYMAKER_TAGS = ["Floor general", "Playmaking guard", "Point forward", "Hub center"];
const DEFENSE_TAGS = [
  "Rim protector",
  "Perimeter stopper",
  "Defensive wing",
  "Defensive forward",
  "Two-way big",
];
const SHOOTER_TAGS = ["Floor spacer", "Stretch big", "3-and-D wing"];
const GLASS_TAGS = [
  "Lob finisher",
  "Rebounding center",
  "Glass-cleaning forward",
  "Rebounding wing",
];

const buildPools = (currents: readonly Current[], legends: readonly NbaLegend[]): PoolRule[] => {
  const pools: PoolRule[] = [];
  const add = (
    slug: string,
    title: string,
    section: string,
    description: string,
    ids: readonly string[]
  ) => {
    const unique = [...new Set(ids)];
    if (unique.length >= MIN_POOL_SIZE)
      pools.push({ slug, title, section, description, ids: unique });
  };
  const currentIds = (test: (current: Current) => boolean) =>
    currents.filter(test).map((current) => current.entry.id);
  const legendIds = (test: (legend: NbaLegend) => boolean) => legends.filter(test).map(legendId);
  const tagged = (tags: readonly string[]) => (current: Current) =>
    current.tag !== null && tags.includes(current.tag);

  (["east", "west"] as const).forEach((conference) =>
    add(
      `${conference}-today`,
      `${NBA_CONFERENCE_TITLES[conference]}, snapshot`,
      "Conference",
      `Current players on ${NBA_CONFERENCE_TITLES[conference]} rosters, as the snapshot lists them.`,
      currentIds((current) => current.conference === conference)
    )
  );
  NBA_DIVISIONS.forEach((division) => {
    const teams = NBA_FRANCHISES.filter((franchise) => franchise.division === division.key);
    add(
      `${division.key}-today`,
      `${division.title}, snapshot`,
      "Division",
      `Current players of the ${listWords(teams.map((team) => team.nickname))}, as the snapshot's rosters stand.`,
      currentIds((current) => current.team?.division === division.key)
    );
  });
  RIVALRIES.forEach(({ slug, title, keys }) => {
    const names = listWords(keys.map((key) => franchiseByKey(key).nickname));
    add(
      slug,
      title,
      "Rivalry",
      `Today's ${names} by the snapshot's rosters, plus retired greats who made their names with ${keys.length === 2 ? "either franchise" : "any of them"}.`,
      [
        ...currentIds((current) => current.team !== null && keys.includes(current.team.key)),
        ...legendIds((legend) => legend.franchises.some((key) => keys.includes(key))),
      ]
    );
  });
  add(
    "pre-merger-legends",
    "Before the merger",
    "Era",
    `Retired greats whose pro careers began before the ${MERGER_SEASON} ABA–NBA merger.`,
    legendIds((legend) => legend.span[0] < MERGER_SEASON)
  );
  add(
    "merger-era-legends",
    "From the merger to 1991",
    "Era",
    `Retired greats whose careers began between ${MERGER_SEASON} and ${MODERN_SEASON - 1}.`,
    legendIds((legend) => legend.span[0] >= MERGER_SEASON && legend.span[0] < MODERN_SEASON)
  );
  add(
    "modern-legends",
    "Arrived 1992 or later",
    "Era",
    `Retired greats whose careers began in ${MODERN_SEASON} or later.`,
    legendIds((legend) => legend.span[0] >= MODERN_SEASON)
  );
  (
    [
      ["mvp-club", "MVP winners", "mvp", "M", "the league MVP award"],
      ["dpoy-club", "Defensive Players of the Year", "dpoy", "D", "Defensive Player of the Year"],
      ["roy-club", "Rookies of the Year", "roy", "R", "Rookie of the Year"],
    ] as const
  ).forEach(([slug, title, award, flag, words]) =>
    add(
      slug,
      title,
      "Honours",
      `Current players and retired greats who have won ${words}, by the public record.`,
      [
        ...currentIds((current) => current.awards.includes(award)),
        ...legendIds((legend) => legend.awards.includes(flag)),
      ]
    )
  );
  add(
    "floor-generals",
    "Floor generals",
    "Style",
    "Current players whose card notes cast them as playmakers, point forwards or hub centers, plus retired point guards who ran their offenses.",
    [...currentIds(tagged(PLAYMAKER_TAGS)), ...legendIds((legend) => legend.styles.includes("p"))]
  );
  add(
    "defense-first",
    "Defense first",
    "Style",
    "Current players whose card notes lead with defense: rim protectors, perimeter stoppers, defensive wings and two-way bigs.",
    currentIds(tagged(DEFENSE_TAGS))
  );
  add(
    "shooters",
    "Shooters",
    "Style",
    "Current floor spacers, stretch bigs and 3-and-D wings named in card notes, plus retired greats known for the jump shot.",
    [...currentIds(tagged(SHOOTER_TAGS)), ...legendIds((legend) => legend.styles.includes("s"))]
  );
  add(
    "glass-and-rim",
    "Glass and rim",
    "Style",
    "Current lob finishers and rebounders named in card notes, plus retired bigs who owned the glass or the paint.",
    [...currentIds(tagged(GLASS_TAGS)), ...legendIds((legend) => legend.styles.includes("g"))]
  );
  add(
    "class-of-2026",
    "Class of 2026",
    "Draft",
    "Current players drafted in 2026, by their card note or the public draft record.",
    currentIds((current) => current.draft?.year === SNAPSHOT_SEASON)
  );
  return pools;
};

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const currents = entries
    .map(readCurrent)
    .filter((current): current is Current => current !== null);
  const known = new Set(entries.map((entry) => foldText(entry.name)));
  const legends = LEGENDS.filter((legend) => !known.has(foldText(legend.name)));
  return {
    profiles: [...currents.map(currentProfile), ...legends.map(legendProfile)],
    additions: legends.map(additionOf),
    pools: buildPools(currents, legends),
    method: METHOD,
  };
};
