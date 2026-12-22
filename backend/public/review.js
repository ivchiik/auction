// Rating review: a read-only comparison of the player profiles in /review.json.
// rating-model.mjs does every calculation; this file loads the data once and renders it.
// Text from the data is only ever written with textContent, and nothing on this page is saved.

const MODEL_URL = "/rating-model.mjs";
const DATA_URL = "/review.json";
const ROLE_NAMES = {
  ST: "striker",
  W: "winger",
  CAM: "attacking midfielder",
  CM: "central midfielder",
  CDM: "defensive midfielder",
  FB: "full-back",
  CB: "centre-back",
  GK: "goalkeeper",
};
const ERAS = {
  current: { name: "Current", list: "list-current", group: "Current players" },
  alltime: { name: "All-time", list: "list-alltime", group: "All-time greats" },
};
// Labels for the period blend inside rating-model.mjs. Display only: the model does the maths.
const PERIODS = {
  current: { first: "2026/27", second: "2025/26", shares: [60, 40] },
  alltime: { first: "Career", second: "Peak", shares: [50, 35, 15] },
};
// The newest outfield group. It leads the breakdown on every outfield card and counts only in the
// roles that give it a weight.
const GAME_READING = "Game reading";
// One sentence under each Game reading skill. Display only.
const DEFINITIONS = {
  "Tactical intelligence": "Choosing the next action and when to take it.",
  "Press resistance": "Keeping possession when an opponent closes in.",
  "Spatial awareness": "Spotting space to receive or cover before a pass.",
};
// Same width as the one-column layout in review.css.
const oneColumn = window.matchMedia("(max-width: 959px)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const byId = (id) => document.getElementById(id);
const statusBox = byId("status");
const reloadButton = byId("reload");
const workspace = byId("workspace");
const roster = byId("roster");
const detail = byId("detail");
const quickPicker = byId("quick-player");
const hero = byId("hero");
const formula = byId("formula");
const roleField = byId("role-field");
const roleSelect = byId("role");
const previewNote = byId("preview-note");
const groupList = byId("groups");
const blendStrip = byId("blend");
const sourceList = byId("sources");
const guide = byId("guide");

const state = {
  calculate: null,
  outfieldRoles: [],
  specialists: {}, // SPECIALISTS from the model: code → { name, base, weights }
  specialistShare: 0, // the specialist's percentage of a blended score
  groups: [], // GROUPS from the model. Shooting and Game reading carry their own skill weights.
  weights: {}, // WEIGHTS from the model: role → group weights in GROUPS order
  readingRoles: [], // the role codes that give Game reading a weight, such as ["HP"]
  barMax: 1, // the largest weight in any option fills a whole bar
  entries: [], // { record, primary } in JSON order; primary is the score in the assigned role
  selected: null,
  role: "", // the option on screen; differs from the assigned role only during a preview
};

// ---- Small helpers ----

const setText = (id, value) => {
  byId(id).textContent = value;
};

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// A value with a label for screen readers, such as "2026/27 average 94.9".
const figure = (className, label, value) => {
  const node = make("span", className);
  node.append(make("span", "visually-hidden", `${label} `), value);
  return node;
};

const icon = (id) => byId(id).content.firstElementChild.cloneNode(true);
const isSpecialist = (role) => Object.hasOwn(state.specialists, role);
const roleName = (role) => ROLE_NAMES[role] ?? state.specialists[role]?.name.toLowerCase() ?? role;
// A player starts in their assigned specialist role if they have one, else their listed position.
const assignedRole = (record) => record.specialist ?? record.role;
const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// Intl rounds the number as written, so 94.05 shows as 94.1. toFixed(1) rounds the binary value,
// which sits just below 94.05, and would show 94.0.
const oneDecimalFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const oneDecimal = (value) => oneDecimalFormat.format(value);
// A blended weight can have one decimal place, such as 41.6%. Whole weights stay whole. A mixed
// skill share such as 32.307…% shows as 32.3%. Only the display rounds.
const weightFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const percent = (value) => `${weightFormat.format(value)}%`;
const threeDecimalFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const isText = (value) => typeof value === "string" && value.trim() !== "";
// "a holding playmaker", "an attacking midfielder".
const withArticle = (name) => `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`;
// "Crossing and curve", "Tackling, marking and interceptions".
const listText = ([first, ...rest]) => {
  const names = [first, ...rest.map((name) => name.toLowerCase())];
  return names.length < 2 ? first : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

// Only secure addresses become links; anything else stays plain text.
const httpsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
};

// ---- Loading ----

// An error whose message is written for the reader.
const loadError = (message) => Object.assign(new Error(message), { friendly: true });

const loadModel = async () => {
  try {
    return await import(MODEL_URL);
  } catch {
    throw loadError("The scoring model could not be loaded.");
  }
};

// The only request this page makes for data. "no-cache" asks the server for the latest file.
const loadRecords = async () => {
  const response = await fetch(DATA_URL, { cache: "no-cache" }).catch(() => null);
  if (!response) throw loadError("The local server did not answer. Check that it is running.");
  if (!response.ok) {
    throw loadError(`The review data could not be loaded (status ${response.status}).`);
  }
  // JSON never parses to undefined, so it marks a file that is not JSON.
  const records = await response.json().catch(() => undefined);
  if (records === undefined) throw loadError("The review data is not valid JSON.");
  return records;
};

const isGrades = (value) =>
  Array.isArray(value) && value.length > 0 && value.every(Number.isFinite);
const isSource = (source) =>
  Boolean(source) && isText(source.label) && typeof source.url === "string";

const isRecord = (record, roles) =>
  Boolean(record) &&
  isText(record.id) &&
  isText(record.name) &&
  Object.hasOwn(ERAS, record.era) &&
  roles.includes(record.role) &&
  Number.isFinite(record.original) &&
  isGrades(record.first) &&
  isGrades(record.second) &&
  typeof record.note === "string" &&
  isText(record.confidence) &&
  Array.isArray(record.sources) &&
  record.sources.every(isSource) &&
  (record.era === "current" || Number.isFinite(record.longevity)) &&
  (record.specialist === undefined || (record.role !== "GK" && isSpecialist(record.specialist)));

// Checks the data, then scores every player once in their assigned role.
const prepare = (records, { calculate, ROLES }) => {
  const valid =
    Array.isArray(records) &&
    records.length > 0 &&
    records.every((record) => isRecord(record, ROLES)) &&
    new Set(records.map((record) => record.id)).size === records.length;
  if (!valid) throw loadError("The review data is not in the expected format.");
  const entries = records.map((record) => ({ record, primary: calculate(record) }));
  if (!entries.every(({ primary }) => Number.isInteger(primary?.overall))) {
    throw loadError("The review data could not be scored.");
  }
  return entries;
};

// ---- Player list ----

const rosterItem = ({ record, primary }) => {
  const code = make("span", "", record.role);
  code.setAttribute("aria-hidden", "true");
  const role = make("span", "pick-role");
  role.append(code, make("span", "visually-hidden", `, ${roleName(record.role)},`));
  const button = make("button", "pick");
  button.type = "button";
  button.dataset.id = record.id;
  button.append(
    make("span", "pick-name", record.name),
    role,
    figure("pick-old", "original", String(record.original)),
    figure("pick-new", ", estimate", String(primary.overall))
  );
  const item = make("li");
  item.append(button);
  return item;
};

const renderRoster = () => {
  for (const [era, { list }] of Object.entries(ERAS)) {
    const entries = state.entries.filter(({ record }) => record.era === era);
    const listNode = byId(list);
    listNode.replaceChildren(...entries.map(rosterItem));
    listNode.closest("section").hidden = entries.length === 0;
  }
};

// Short options such as "Bruno Fernandes · CAM", so the iOS picker neither clips nor wraps them.
const renderQuickPicker = () => {
  const groups = Object.entries(ERAS).map(([era, { group }]) => {
    const optgroup = make("optgroup");
    optgroup.label = group;
    for (const { record } of state.entries) {
      if (record.era !== era) continue;
      optgroup.append(new Option(`${record.name} · ${record.role}`, record.id));
    }
    return optgroup;
  });
  quickPicker.replaceChildren(...groups.filter((optgroup) => optgroup.children.length > 0));
};

// ---- Player detail ----

// Such as "Striker · ST". A specialist shows its name alone, such as "Deep-lying forward", so the
// iOS picker does not clip it. The assigned role is the default option, so a form reset returns
// to it.
const roleOption = (role, assigned) => {
  const name = capitalized(roleName(role));
  return new Option(isSpecialist(role) ? name : `${name} · ${role}`, role, role === assigned);
};

const roleGroup = (label, roles, assigned) => {
  const optgroup = make("optgroup");
  optgroup.label = label;
  optgroup.append(...roles.map((role) => roleOption(role, assigned)));
  return optgroup;
};

// Outfield players can be previewed in every outfield and specialist role. Goalkeepers have no
// other role.
const renderRoleOptions = (record) => {
  roleField.hidden = record.role === "GK";
  if (roleField.hidden) return;
  const assigned = assignedRole(record);
  roleSelect.replaceChildren(
    roleGroup("Standard positions", state.outfieldRoles, assigned),
    roleGroup("Specialist roles", Object.keys(state.specialists), assigned)
  );
  roleSelect.value = assigned;
};

const term = (label, value, share) => {
  const node = make("span", "term");
  node.append(make("span", "term-label", label), make("span", "", `${value} × ${share}%`));
  return node;
};

// Period totals as the model blends them, e.g. "2026/27 91.7 × 60% + 2025/26 91.1 × 40%".
const renderFormula = (record, result, period) => {
  const [firstShare, secondShare, longevityShare] = period.shares;
  const isAllTime = record.era === "alltime";
  const peak = isAllTime && isText(record.peak) ? ` ${record.peak}` : "";
  const terms = [
    term(period.first, oneDecimal(result.first), firstShare),
    term(`${period.second}${peak}`, oneDecimal(result.second), secondShare),
  ];
  if (isAllTime) terms.push(term("Longevity", String(record.longevity), longevityShare));
  formula.replaceChildren(
    ...terms.flatMap((part, index) => (index === 0 ? [part] : [make("span", "plus", "+"), part]))
  );
};

const groupRow = (group, period, expandable) => {
  const name = make("span", "group-name");
  name.append(
    expandable ? icon("icon-chevron") : make("span", "chevron-space"),
    make("span", "", group.name)
  );
  const fill = make("span", "bar-fill");
  // Set through the style object, which the Content Security Policy allows.
  fill.style.width = `${(group.weight / state.barMax) * 100}%`;
  const bar = make("span", "bar");
  bar.setAttribute("aria-hidden", "true");
  bar.append(fill);
  const weight = make("span", "weight");
  weight.append(bar, figure("weight-value", "weight", `${weightFormat.format(group.weight)}%`));
  const row = make("span", "group-row");
  row.append(
    name,
    weight,
    figure("mean mean-first", `${period.first} average`, oneDecimal(group.first)),
    figure("mean", `${period.second} average`, oneDecimal(group.second))
  );
  return row;
};

// A weighted skill carries its share of the group as a percentage: always in Shooting (Finishing
// 50%) and Game reading (Press resistance 40%), and in a holding playmaker's Passing and Defending,
// where the share can be fractional. Skills in every other group have none and count equally.
const hasWeight = (skill) => Number.isFinite(skill.weight);

// A Game reading skill also shows its one-sentence definition on a line of its own.
const skillItem = (skill, period, groupName) => {
  const item = make("li", "skill");
  item.append(make("span", "skill-name", skill.name));
  if (Object.hasOwn(DEFINITIONS, skill.name)) {
    item.classList.add("has-definition");
    const definition = make("span", "skill-definition");
    definition.append(make("span", "visually-hidden", ", "), DEFINITIONS[skill.name]);
    item.append(definition);
  }
  if (hasWeight(skill)) {
    item.classList.add("is-weighted");
    item.append(figure("skill-weight", `share of ${groupName}`, percent(skill.weight)));
  }
  item.append(
    figure("grade grade-first", period.first, String(skill.first)),
    figure("grade", period.second, String(skill.second))
  );
  return item;
};

// Whether Game reading counts in the option on screen, such as "Game reading counts for 20% of
// the specialist score, or 16% of each period after the blend." At 0% its grades still show but
// change nothing.
const readingNote = (group, index) => {
  if (group.weight === 0) {
    const roles = state.readingRoles.map(roleName).map(withArticle);
    return roles.length > 0
      ? `These grades count only for ${roles.join(" or ")}.`
      : "These grades do not count in any role.";
  }
  const specialist = state.specialists[state.role];
  return specialist
    ? `Game reading counts for ${percent(specialist.weights[index])} of the specialist score, ` +
        `or ${percent(group.weight)} of each period after the blend.`
    : `Game reading counts for ${percent(group.weight)} of each period.`;
};

// A specialist may split a group its own way (a holding playmaker's Passing and Defending) while
// its base role splits it equally, so the shares on screen mix both. Explains the mix, such as
// "Passing is 23.4% of each period. The holding playmaker contributes 19.2%…".
// Display only: every share comes from the model.
const mixNote = (group, index) => {
  const specialist = state.specialists[state.role];
  if (!specialist || state.groups[index]?.weights || !group.skills.every(hasWeight)) return "";
  const own = (state.specialistShare * specialist.weights[index]) / 100;
  const equal = ((100 - state.specialistShare) * state.weights[specialist.base][index]) / 100;
  const sentences = [
    `${group.name} is ${percent(group.weight)} of each period.`,
    `The ${roleName(state.role)} contributes ${percent(own)} and the ` +
      `${roleName(specialist.base)} contributes ${percent(equal)}, split equally across skills.`,
  ];
  // Skills left out of the specialist's own split keep only their equal part, such as Crossing.
  const equalPart = equal / group.skills.length;
  const leftOut =
    equal > 0
      ? group.skills.filter(
          (skill) => Math.abs((skill.weight * group.weight) / 100 - equalPart) < 1e-9
        )
      : [];
  if (leftOut.length > 0) {
    const share = percent(leftOut[0].weight);
    const names = listText(leftOut.map((skill) => skill.name));
    sentences.push(
      leftOut.length === 1
        ? `${names} gets ${share}, all from the equal part.`
        : `${names} each get ${share}, all from the equal part.`
    );
  }
  return sentences.join(" ");
};

// The line under a group's grades, or "" for none.
const groupNote = (group, index) => {
  if (group.name === GAME_READING) return readingNote(group, index);
  if (!group.skills.some(hasWeight)) return "";
  const divide = `These percentages divide the ${group.name.toLowerCase()} score.`;
  const mix = mixNote(group, index);
  return mix ? `${divide} ${mix}` : divide;
};

// A group with one grade (every goalkeeper group) is a plain row; the rest open to show grades.
// A group with weighted skills, and Game reading, also explain their percentages below them.
const groupItem = (group, index, period, isOpen) => {
  const item = make("li", "group");
  const isReading = group.name === GAME_READING;
  item.classList.toggle("is-reading", isReading);
  // Game reading at 0% is not counted, which is not the same as a low grade.
  item.classList.toggle("is-inactive", isReading && group.weight === 0);
  const expandable = group.skills.length > 1;
  const row = groupRow(group, period, expandable);
  if (!expandable) {
    item.append(row);
    return item;
  }
  const summary = make("summary");
  summary.append(row);
  const skills = make("ul", "skills");
  skills.setAttribute("aria-label", `${group.name} grades`);
  skills.append(...group.skills.map((skill) => skillItem(skill, period, group.name)));
  const details = make("details");
  details.dataset.group = group.name;
  details.open = isOpen;
  details.append(summary, skills);
  const note = groupNote(group, index);
  if (note) details.append(make("p", "skills-note", note));
  item.append(details);
  return item;
};

const openGroups = () =>
  new Set(Array.from(groupList.querySelectorAll("details[open]"), (node) => node.dataset.group));

// A role preview keeps open groups open, so grades stay in view while the weights change. Game
// reading moves to the top and opens whenever it counts, as it does for a holding playmaker.
const renderGroups = (groups, period, keepOpen) => {
  const open = keepOpen ? openGroups() : new Set();
  const items = groups.map((group, index) => {
    if (group.name === GAME_READING && group.weight > 0) open.add(group.name);
    return groupItem(group, index, period, open.has(group.name));
  });
  const reading = groups.findIndex((group) => group.name === GAME_READING);
  if (reading > 0) items.unshift(...items.splice(reading, 1));
  groupList.replaceChildren(...items);
};

const sourceItem = ({ label, url }) => {
  const item = make("li");
  const href = httpsUrl(url);
  if (!href) {
    item.append(make("span", "source", label));
    return item;
  }
  const link = make("a", "source", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.append(make("span", "visually-hidden", " (opens in a new tab)"), icon("icon-external"));
  item.append(link);
  return item;
};

// Such as "Winger weights give 85" or "The deep-lying forward blend gives 90".
const optionText = (role) =>
  isSpecialist(role)
    ? `The ${roleName(role)} blend gives`
    : `${capitalized(roleName(role))} weights give`;

// A specialist pairs with one position. Previewed on a player from another position, such as a
// holding playmaker on a full-back, it is a comparison only and can never be assigned.
const previewText = (record, result, primary) => {
  const base = state.specialists[state.role]?.base;
  const isComparison = base !== undefined && base !== record.role;
  const sentences = [
    isComparison ? "Comparison only." : "Preview only.",
    `${optionText(state.role)} ${result.overall}.`,
  ];
  if (isComparison) {
    sentences.push(
      `It pairs with ${roleName(base)}, so it cannot be assigned to ` +
        `${withArticle(roleName(record.role))}.`
    );
  }
  sentences.push(
    `In the ${record.specialist ? "assigned" : "primary"} role, ${roleName(assignedRole(record))}, ` +
      `the estimate is ${primary.overall}.`,
    "Nothing is saved."
  );
  return sentences.join(" ");
};

// "W preview" for a standard role. A specialist's name is already in the kicker above it.
const scoreLabel = (isPreview) => {
  if (!isPreview) return "Estimate";
  return isSpecialist(state.role) ? "Preview" : `${state.role} preview`;
};

// Non-breaking spaces keep the share beside the role name when a narrow column wraps.
const shareLabel = (role, share) => `${capitalized(roleName(role))} · ${share}%`;

const blendPart = (label, value) => {
  const part = make("div", "blend-part");
  part.append(
    make("dt", "blend-label", label),
    make("dd", "blend-value", threeDecimalFormat.format(value))
  );
  return part;
};

// Only a specialist result is blended. The strip shows both unrounded parts and their total, such
// as "Deep-lying forward · 80%" 89.553, "Striker · 20%" 88.094 and "Before rounding" 89.261.
const renderBlend = ({ blend, raw }) => {
  const parts = [];
  if (blend) {
    const share = state.specialistShare;
    const { base } = state.specialists[state.role];
    parts.push(
      blendPart(shareLabel(state.role, share), blend.specialistRaw),
      blendPart(shareLabel(base, 100 - share), blend.standardRaw),
      blendPart("Before rounding", raw)
    );
  }
  blendStrip.replaceChildren(...parts);
  blendStrip.hidden = parts.length === 0;
};

const renderDetail = ({ keepOpen }) => {
  const { record, primary } = state.selected;
  const isPreview = state.role !== assignedRole(record);
  const result = isPreview ? state.calculate(record, state.role) : primary;
  const period = PERIODS[record.era];
  // A specialist option names itself in the kicker. Otherwise it keeps the listed position.
  const kickerRole = isSpecialist(state.role) ? state.role : record.role;

  setText("detail-era", ERAS[record.era].name);
  setText("detail-role", capitalized(roleName(kickerRole)));
  setText("detail-name", record.name);
  renderFormula(record, result, period);
  setText("detail-original", String(record.original));
  setText("detail-score", String(result.overall));
  setText("score-label", scoreLabel(isPreview));
  hero.classList.toggle("is-preview", isPreview);
  roleSelect.classList.toggle("is-preview", isPreview);
  previewNote.textContent = isPreview ? previewText(record, result, primary) : "";
  byId("provisional").hidden = state.role !== "GK";
  renderBlend(result);

  setText("head-first", period.first);
  setText("head-second", period.second);
  renderGroups(result.groups, period, keepOpen);

  setText("confidence", `${record.confidence} confidence`);
  setText("note", record.note);
  sourceList.replaceChildren(...record.sources.map(sourceItem));
  sourceList.hidden = record.sources.length === 0;
};

const select = (id, { reveal = false } = {}) => {
  const entry = state.entries.find(({ record }) => record.id === id);
  if (!entry) return;
  if (entry !== state.selected) {
    state.selected = entry;
    state.role = assignedRole(entry.record); // another player always starts in their assigned role
    for (const button of roster.querySelectorAll(".pick")) {
      button.setAttribute("aria-current", String(button.dataset.id === id));
    }
    quickPicker.value = id;
    renderRoleOptions(entry.record);
    renderDetail({ keepOpen: false });
  }
  // In one column the player sits below the list, so bring it into view.
  if (reveal && oneColumn.matches) {
    const behavior = reducedMotion.matches ? "auto" : "smooth";
    byId("detail-name").focus({ preventScroll: true });
    detail.scrollIntoView({ behavior, block: "start" });
  }
};

// ---- Start ----

const showError = (message) => {
  statusBox.classList.add("is-error");
  setText("status-text", `Couldn't load the review. ${message}`);
  reloadButton.hidden = false;
};

// Display only: the bar scale. A specialist weighs each group SPECIALIST_SHARE% by its own weight
// and the rest by its base role's, so Passing reaches 41.6% for a midfield playmaker, more than
// any standard weight. The largest weight in any option fills a whole bar.
const largestWeight = ({ WEIGHTS, SPECIALISTS, SPECIALIST_SHARE }) => {
  const blended = Object.values(SPECIALISTS).flatMap(({ base, weights }) =>
    weights.map(
      (weight, index) =>
        (SPECIALIST_SHARE * weight + (100 - SPECIALIST_SHARE) * WEIGHTS[base][index]) / 100
    )
  );
  return Math.max(...Object.values(WEIGHTS).flat(), ...blended);
};

const start = async () => {
  try {
    const [model, records] = await Promise.all([loadModel(), loadRecords()]);
    state.calculate = model.calculate;
    state.outfieldRoles = model.ROLES.filter((role) => role !== "GK");
    state.specialists = model.SPECIALISTS;
    state.specialistShare = model.SPECIALIST_SHARE;
    state.groups = model.GROUPS;
    state.weights = model.WEIGHTS;
    const reading = model.GROUPS.findIndex(({ name }) => name === GAME_READING);
    state.readingRoles = [...state.outfieldRoles, ...Object.keys(model.SPECIALISTS)].filter(
      (role) =>
        (isSpecialist(role) ? model.SPECIALISTS[role].weights : model.WEIGHTS[role])[reading] > 0
    );
    state.barMax = largestWeight(model);
    state.entries = prepare(records, model);
  } catch (error) {
    console.error("The rating review could not load.", error);
    showError(error.friendly ? error.message : "The scores could not be calculated.");
    return;
  }
  const count = state.entries.length;
  setText("profile-count", `${count} ${count === 1 ? "profile" : "profiles"}`);
  renderRoster();
  renderQuickPicker();
  statusBox.hidden = true;
  workspace.hidden = false;
  select(state.entries[0].record.id);
};

// ---- Events ----

roster.addEventListener("click", (event) => {
  const button = event.target.closest(".pick");
  if (button) select(button.dataset.id, { reveal: true });
});

quickPicker.addEventListener("change", () => select(quickPicker.value));

roleSelect.addEventListener("change", () => {
  const role = roleSelect.value;
  if (!state.selected || !(state.outfieldRoles.includes(role) || isSpecialist(role))) return;
  state.role = role;
  renderDetail({ keepOpen: true });
});

byId("guide-open").addEventListener("click", () => guide.showModal());
byId("guide-close").addEventListener("click", () => guide.close());
// A click on the dimmed backdrop lands on the dialog element itself.
guide.addEventListener("click", (event) => {
  if (event.target === guide) guide.close();
});
reloadButton.addEventListener("click", () => window.location.reload());

start();
