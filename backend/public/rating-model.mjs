// The rating model behind the read-only review page. The page (in the browser) and the backend
// tests (in Node) both import this one file. It imports nothing, so the browser needs no other
// address, and it only reads the cards it is given.
//
// The ratings are independent editorial scouting estimates backed by evidence, not official
// measures. Every grade is a number from 1 to 99.
//
// How a card is scored:
// 1. Each group's grade is the weighted mean of its skills. Shooting weighs Finishing 50%, Shot
//    power 20%, Long shots 15%, Volleys 10% and Penalties 5%. Game reading weighs Tactical
//    intelligence 30%, Press resistance 40% and Spatial awareness 30%. These two are the same for
//    every outfield role and period. Every other group weighs its skills equally, except inside a
//    specialist's own part of a score (step 4).
// 2. A period's grade is the sum of group grade x role weight / 100. Weights are percentages.
// 3. Current players blend 60% this season so far ("first") with 40% last season ("second").
//    All-time players blend 50% whole career ("first"), 35% best three consecutive seasons
//    ("second") and 15% longevity.
// 4. A card may also be assigned a specialist role that builds on its standard role. It then
//    scores 80% of its specialist score plus 20% of its standard score from the same grades, so
//    each group weighs 80% of its specialist weight plus 20% of its standard weight. Longevity
//    counts once. A card without a specialist scores 100% in its standard role.
//    A specialist may also weigh a group's skills its own way, in its own 80% part only. The
//    Holding playmaker does this for Passing and Defending, while its 20% defensive midfield part
//    keeps equal skill weights there. Each skill adds up its points from both parts. Example:
//    Crossing counts 0% in the Holding playmaker's Passing, but the defensive midfield part's
//    20% x 21% Passing is split equally over five skills, so Crossing still counts 0.84% of the
//    score. That is 3.6% of the blended 23.4% Passing.
// 5. The score is rounded once, at the very end. There are no bonuses.

/** Freezes a value and everything inside it, so a page script cannot change the model by mistake. */
const freeze = (value) => {
  for (const inner of Object.values(value)) if (typeof inner === "object") freeze(inner);
  return Object.freeze(value);
};

/** Role codes, in display order. GK is scored on keeping grades, every other role on GROUPS. */
export const ROLES = freeze(["ST", "W", "CAM", "CM", "CDM", "FB", "CB", "GK"]);

/**
 * Outfield groups. A grade vector lists these 33 skills in this exact order. Only Shooting and
 * Game reading have `weights`: the percentage of each skill, summing to 100. Every other group
 * weighs its skills equally.
 */
export const GROUPS = freeze([
  {
    name: "Shooting",
    skills: ["Finishing", "Shot power", "Long shots", "Volleys", "Penalties"],
    weights: [50, 20, 15, 10, 5],
  },
  { name: "Movement", skills: ["Attacking positioning", "Reactions", "Off-ball movement"] },
  { name: "Passing", skills: ["Vision", "Short passing", "Long passing", "Crossing", "Curve"] },
  { name: "Ball control", skills: ["First touch", "Close control", "Composure"] },
  { name: "Dribbling", skills: ["Dribbling", "Agility", "Balance"] },
  { name: "Pace", skills: ["Acceleration", "Sprint speed"] },
  { name: "Defending", skills: ["Tackling", "Interceptions", "Marking", "Defensive awareness"] },
  { name: "Physical", skills: ["Strength", "Stamina", "Aggression"] },
  { name: "Aerial", skills: ["Jumping", "Heading accuracy"] },
  {
    name: "Game reading",
    skills: ["Tactical intelligence", "Press resistance", "Spatial awareness"],
    weights: [30, 40, 30],
  },
]);

/** Goalkeeper groups: six, each holding one skill of the same name. */
export const KEEPING = freeze(
  [
    "Shot stopping",
    "Positioning",
    "Handling",
    "One-on-ones",
    "Command of crosses",
    "Distribution",
  ].map((name) => ({ name, skills: [name] }))
);

/**
 * Percentage weight of each group, in GROUPS order (KEEPING order for GK). Each row sums to 100.
 * No standard role counts Game reading; so far only the Holding playmaker specialist does.
 */
export const WEIGHTS = freeze({
  ST: [30, 20, 5, 10, 5, 10, 0, 10, 10, 0],
  W: [17, 12, 15, 12, 20, 15, 1, 6, 2, 0],
  CAM: [15, 12, 25, 16, 15, 8, 2, 5, 2, 0],
  CM: [6, 7, 28, 16, 10, 5, 12, 12, 4, 0],
  CDM: [3, 3, 21, 12, 5, 6, 30, 14, 6, 0],
  FB: [3, 6, 18, 9, 10, 17, 21, 12, 4, 0],
  CB: [0, 0, 10, 8, 2, 10, 40, 15, 15, 0],
  GK: [30, 20, 15, 15, 10, 10], // provisional
});

/**
 * Specialist roles. A card names one in its optional `specialist` field. Each builds on one
 * outfield role, its `base`, which must be the card's own role. `weights` are percentages in
 * GROUPS order, summing to 100. A specialist score always blends with its base role.
 */
export const SPECIALISTS = freeze({
  CRF: { name: "Creative forward", base: "W", weights: [20, 15, 20, 20, 20, 5, 0, 0, 0, 0] },
  PM: { name: "Midfield playmaker", base: "CM", weights: [0, 10, 45, 25, 10, 0, 5, 5, 0, 0] },
  DLF: { name: "Deep-lying forward", base: "ST", weights: [30, 20, 15, 15, 5, 3, 0, 7, 5, 0] },
  HP: { name: "Holding playmaker", base: "CDM", weights: [0, 0, 24, 16, 0, 0, 32, 8, 0, 20] },
});

/**
 * Skill weights a specialist sets for some groups, by specialist code and then group name: the
 * percentage of each skill, in the group's skill order, summing to 100. They count only in the
 * specialist's own part of a score. Its base role's part keeps the usual skill weights, and so does
 * every group not listed here.
 */
const SPECIALIST_SKILL_WEIGHTS = freeze({
  HP: {
    Passing: [35, 40, 25, 0, 0], // Vision, Short passing, Long passing, Crossing, Curve
    Defending: [20, 30, 15, 35], // Tackling, Interceptions, Marking, Defensive awareness
  },
});

/** The specialist's percentage of a specialist score. Its base role's weights count for the rest. */
export const SPECIALIST_SHARE = 80;

const ERAS = ["current", "alltime"];
const SPECIALIST_CODES = Object.keys(SPECIALISTS);
const MIN_GRADE = 1;
const MAX_GRADE = 99;
// Every count below is a whole number for whole-number grades, so nothing is rounded before the
// one final division.
// - GROUP_SCALE: a skill's share of its group. Each skill takes its percentage of 300, or an equal
//   split. 300 is a multiple of 100 and every group size (1 to 5) divides it, so every share is a
//   whole number.
// - SHARE_SCALE: a group's weight in a score, in hundredths of a percent: part% x group weight%. A
//   standard 3% is 100 x 3 = 300, and a specialist group's 80% x 3% + 20% x 10% is 440.
// - PERIOD_SCALE: a skill's points, part% x group weight% x share of the group, added up over the
//   parts of a score. A period's grade is sum(grade x points) in these units.
// - RAW_SCALE: the raw rating, after the period blend percentages. The largest raw count,
//   99 x 300 x 10 000 x 100, is far below 2^53.
const GROUP_SCALE = 300;
const SHARE_SCALE = 100 * 100;
const PERIOD_SCALE = GROUP_SCALE * SHARE_SCALE;
const RAW_SCALE = PERIOD_SCALE * 100;

const isGrade = (value) => typeof value === "number" && value >= MIN_GRADE && value <= MAX_GRADE;

/** Own keys only, so an inherited name such as "toString" or "__proto__" is never a specialist. */
const isSpecialist = (code) => typeof code === "string" && Object.hasOwn(SPECIALISTS, code);

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

/** A skill's share of its group in GROUP_SCALE units: its percentage, else an equal split. */
const skillShare = (group, percentages, skill) =>
  percentages ? percentages[skill] * (GROUP_SCALE / 100) : GROUP_SCALE / group.skills.length;

/**
 * Each skill's points in a score, in PERIOD_SCALE units, grouped like `definitions`. Every part of
 * the score adds part% x its weight% for the group x the skill's share of the group. A part uses
 * its own skill weights for a group if it has them, else the group's usual ones. So a specialist's
 * skill weights and its base role's usual ones each count exactly, inside their own part only.
 */
const skillPoints = (definitions, parts) =>
  definitions.map((group, index) =>
    group.skills.map((_, skill) =>
      sum(
        parts.map(({ percent, weights, skillWeights }) => {
          const percentages = skillWeights?.[group.name] ?? group.weights;
          return percent * weights[index] * skillShare(group, percentages, skill);
        })
      )
    )
  );

/** Throws unless `grades` is an array of exactly `size` grades. Holes count as missing grades. */
const checkGrades = (label, grades, size) => {
  if (!Array.isArray(grades) || grades.length !== size) {
    throw new Error(`${label} must list exactly ${size} grades.`);
  }
  const bad = grades.findIndex((grade) => !isGrade(grade));
  if (bad !== -1) {
    throw new Error(
      `${label} grade ${bad + 1} must be a number from ${MIN_GRADE} to ${MAX_GRADE}.`
    );
  }
};

/**
 * Scores a review card, by default in its assigned specialist role, else in its own role. Another
 * role or specialist may be passed to compare: a role scores purely in that role, and a specialist
 * always blends with its own base role, whatever the card's role. A goalkeeper and an outfield
 * player can never swap, because their grade vectors differ, and no specialist is a goalkeeper.
 *
 * Each group's `weight` is its percentage of the score, blended for a specialist. Its `first` and
 * `second` are its grades as weighted in this score, so sum(group grade x group weight) / 100 is
 * the period grade. A group with 0% weight shows its usual mean instead. Skills carry `weight`,
 * their percentage share of the group as scored, when the group weighs its skills: Shooting and
 * Game reading always, and Passing and Defending when scored as a Holding playmaker. A blended
 * share may be fractional. `blend` holds the two unrounded scores behind a specialist score
 * ({ specialistRaw, standardRaw }), else null.
 * Throws an Error with a readable message for any invalid card or role.
 */
export const calculate = (card, role = card?.specialist ?? card?.role) => {
  if (typeof card !== "object" || card === null) throw new Error("A card must be an object.");
  const label = typeof card.id === "string" ? card.id : "Card";
  if (!ERAS.includes(card.era)) throw new Error(`${label}: era must be current or alltime.`);
  if (!ROLES.includes(card.role)) {
    throw new Error(`${label}: role must be one of ${ROLES.join(", ")}.`);
  }
  if (card.specialist !== undefined) {
    if (!isSpecialist(card.specialist)) {
      throw new Error(`${label}: specialist must be one of ${SPECIALIST_CODES.join(", ")}.`);
    }
    const { base } = SPECIALISTS[card.specialist];
    if (card.role !== base) {
      throw new Error(
        `${label}: specialist ${card.specialist} builds on ${base}, not ${card.role}.`
      );
    }
  }
  const specialist = isSpecialist(role) ? SPECIALISTS[role] : null;
  // The standard role scored: the role itself, or the base role a specialist builds on.
  const standard = specialist ? specialist.base : role;
  if (!ROLES.includes(standard)) {
    const codes = [...ROLES, ...SPECIALIST_CODES].join(", ");
    throw new Error(`${label}: the role to score as must be one of ${codes}.`);
  }
  if ((card.role === "GK") !== (standard === "GK")) {
    throw new Error(`${label}: a goalkeeper and an outfield player cannot swap roles.`);
  }

  const definitions = standard === "GK" ? KEEPING : GROUPS;
  const size = sum(definitions.map((group) => group.skills.length));
  checkGrades(`${label}: first`, card.first, size);
  checkGrades(`${label}: second`, card.second, size);
  if (card.era === "alltime" && !isGrade(card.longevity)) {
    throw new Error(`${label}: longevity must be a number from ${MIN_GRADE} to ${MAX_GRADE}.`);
  }

  // The parts of a score. A role is one part at 100%. A specialist is two: its own weights, with
  // any skill weights of its own, at SPECIALIST_SHARE%, and its base role's weights at the rest.
  const specialistPart = (percent) => ({
    percent,
    weights: specialist.weights,
    skillWeights: SPECIALIST_SKILL_WEIGHTS[role],
  });
  const standardPart = (percent) => ({ percent, weights: WEIGHTS[standard] });
  const parts = specialist
    ? [specialistPart(SPECIALIST_SHARE), standardPart(100 - SPECIALIST_SHARE)]
    : [standardPart(100)];
  const points = skillPoints(definitions, parts);

  let start = 0;
  const groups = definitions.map((group, index) => {
    const end = start + group.skills.length;
    const first = card.first.slice(start, end);
    const second = card.second.slice(start, end);
    start = end;
    // The group's weight in SHARE_SCALE units: whole numbers that sum to SHARE_SCALE.
    const share = sum(parts.map(({ percent, weights }) => percent * weights[index]));
    // What each skill counts for in the group: its points in this score, or for a group with 0%
    // weight its usual share, so that group still shows its usual mean.
    const counts =
      share > 0
        ? points[index]
        : group.skills.map((_, skill) => skillShare(group, group.weights, skill));
    const total = sum(counts);
    const ownWeights = share > 0 && parts.some(({ skillWeights }) => skillWeights?.[group.name]);
    const skills = group.skills.map((name, skill) => ({
      name,
      // Its percentage share of the group, which a specialist blend may make fractional.
      ...((group.weights || ownWeights) && { weight: (counts[skill] * 100) / total }),
      first: first[skill],
      second: second[skill],
    }));
    const grade = (grades) => sum(grades.map((value, skill) => value * counts[skill])) / total;
    return {
      name: group.name,
      // A percentage, whole for a role and with one decimal place for a specialist blend.
      weight: share / 100,
      first: grade(first),
      second: grade(second),
      skills,
    };
  });

  // Scores one set of skill points. A period's points: sum(grade x skill points), in PERIOD_SCALE
  // units. With whole-number grades every step stays a whole number until the single division into
  // a raw rating, so a true half such as 79.5 is never stored as 79.4999… and always rounds up. A
  // specialist's parts are added up per skill before this step, so longevity counts once.
  const rate = (pointsByGroup) => {
    const perSkill = pointsByGroup.flat();
    const periodPoints = (grades) => sum(grades.map((grade, skill) => grade * perSkill[skill]));
    const first = periodPoints(card.first);
    const second = periodPoints(card.second);
    const raw =
      card.era === "alltime"
        ? 50 * first + 35 * second + 15 * card.longevity * PERIOD_SCALE
        : 60 * first + 40 * second;
    return { first, second, raw };
  };
  const active = rate(points);
  const raw = active.raw / RAW_SCALE;

  return {
    overall: Math.round(raw),
    raw,
    first: active.first / PERIOD_SCALE,
    second: active.second / PERIOD_SCALE,
    groups,
    blend: specialist
      ? {
          specialistRaw: rate(skillPoints(definitions, [specialistPart(100)])).raw / RAW_SCALE,
          standardRaw: rate(skillPoints(definitions, [standardPart(100)])).raw / RAW_SCALE,
        }
      : null,
  };
};
