// Auction photo finder page. Plain DOM and same-origin requests only. Nothing loads from outside
// this computer, and an outside page opens only when a link is followed.
const $ = (id) => document.getElementById(id);

const PAGE_SIZE = 150;
const POLL_MS = 1_500;
const SEARCH_DELAY_MS = 120;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_FILES_PER_BATCH = 12;
const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ACRONYMS = new Set(["f1", "nfl", "ufc", "nba"]);
const FILTERS = [
  { key: "hidden", label: "Hidden in game", test: (item) => item.hidden },
  { key: "options", label: "With options", test: (item) => item.options > 0 },
  { key: "shortlisted", label: "Shortlisted", test: (item) => item.shortlisted },
  { key: "proposed", label: "Proposed", test: (item) => item.proposed || item.stale },
  { key: "supply", label: "Need supplied photos", test: (item) => item.needsSupply },
  { key: "all", label: "All cards", test: () => true },
];
const CONFIDENCE = {
  high: { label: "Strong match", text: "Strong evidence that this shows the card." },
  medium: { label: "Possible match", text: "Some evidence. Compare it closely before choosing." },
  low: { label: "Weak match", text: "Little evidence. Propose it only with your reason." },
};
const RANK = { high: 0, medium: 1, low: 2 };
const SEVERITY = { incorrect: 0, missing: 1, review: 2 };
const OPTION_STATES = {
  shortlisted: "Shortlisted automatically. Not confirmed.",
  proposed: "Your replacement proposal",
  stale: "Proposed for an earlier version of this card. Choose again.",
  rejected: "Rejected",
  open: "",
};
const STATUS = {
  verified: "Verified",
  screened: "Screened",
  related: "Related",
  review: "Needs review",
  incorrect: "Incorrect",
  missing: "Missing",
};
const ORIGINS = {
  supplied: "Supplied by the owner",
  commons: "Wikimedia Commons",
  seed: "Prepared lead",
};
const ACTIONS = {
  propose: "Chose as replacement",
  reject: "Rejected",
  clear: "Reset to undecided",
  undo: "Undid a choice",
};
const MODES = { local: "Local comparison", search: "Outside search" };

const state = {
  list: null,
  filter: "hidden",
  category: "all",
  query: "",
  shown: PAGE_SIZE,
  visible: [],
  detail: null,
  selected: null,
  pending: false,
  job: null,
  pollTimer: null,
};

/* Helpers */

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};

const outsideLink = (url, text) => {
  const link = el("a", "", text);
  link.href = url;
  link.target = "_blank";
  link.rel = "noreferrer noopener";
  return link;
};

const fold = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const categoryName = (category) =>
  ACRONYMS.has(category)
    ? category.toUpperCase()
    : category.charAt(0).toUpperCase() + category.slice(1).replaceAll("-", " ");

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const timeOf = (iso) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

const facts = (list, rows) => {
  list.replaceChildren();
  for (const [term, value] of rows) {
    if (value === null || value === undefined || value === "") continue;
    list.append(el("dt", "", term));
    const dd = el("dd");
    if (value instanceof Node) dd.append(value);
    else dd.textContent = value;
    list.append(dd);
  }
};

const picture = (src, alt, note) => {
  const frame = el("div", "frame");
  const img = el("img");
  img.src = src;
  img.alt = alt;
  img.decoding = "async";
  img.loading = "lazy";
  img.addEventListener("error", () => frame.replaceChildren(el("p", "frame-note", note)));
  frame.append(img);
  return frame;
};

const api = async (path, options = {}) => {
  const response = await fetch(path, { cache: "no-store", ...options });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.message ?? `The finder answered ${response.status}.`);
    error.code = body?.error;
    throw error;
  }
  return body;
};

const post = (path, value) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });

const cardPath = (cardId, rest = "") => `/api/finder/cards/${encodeURIComponent(cardId)}${rest}`;

/* Queue */

const compareCards = (a, b) =>
  (b.options > 0) - (a.options > 0) ||
  (RANK[a.best] ?? 3) - (RANK[b.best] ?? 3) ||
  (SEVERITY[a.status] ?? 3) - (SEVERITY[b.status] ?? 3) ||
  a.name.localeCompare(b.name);

const searching = () => fold(state.query).split(" ").filter(Boolean);

// Search covers every card. Without a search the progress filter applies.
const baseItems = () => {
  const words = searching();
  const { items } = state.list;
  if (words.length) return items.filter((item) => words.every((w) => item.haystack.includes(w)));
  const filter = FILTERS.find((entry) => entry.key === state.filter) ?? FILTERS[0];
  return items.filter(filter.test);
};

const computeVisible = () => {
  const items = baseItems();
  const inCategory =
    state.category === "all" ? items : items.filter((item) => item.category === state.category);
  state.visible = [...inCategory].sort(compareCards);
  return items;
};

const renderMetrics = () => {
  const box = $("metrics");
  box.replaceChildren();
  for (const filter of FILTERS) {
    const button = el("button", "metric");
    button.type = "button";
    button.setAttribute("aria-pressed", String(!searching().length && state.filter === filter.key));
    button.append(
      el("span", "metric-count", String(state.list.counts[filter.key] ?? 0)),
      el("span", "metric-label", filter.label)
    );
    button.addEventListener("click", () => {
      state.filter = filter.key;
      state.query = "";
      $("search").value = "";
      state.shown = PAGE_SIZE;
      renderList();
    });
    box.append(button);
  }
};

const renderCategories = (items) => {
  const counts = new Map();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const box = $("categories");
  box.replaceChildren();
  const chip = (key, label, count) => {
    const button = el("button", "chip");
    button.type = "button";
    button.setAttribute("aria-pressed", String(state.category === key));
    button.append(el("span", "", label), el("span", "chip-count", String(count)));
    button.addEventListener("click", () => {
      state.category = key;
      state.shown = PAGE_SIZE;
      renderList();
    });
    box.append(button);
  };
  chip("all", "All categories", items.length);
  const sorted = [...counts].sort(([a], [b]) => a.localeCompare(b));
  for (const [category, count] of sorted) chip(category, categoryName(category), count);
};

const queueTags = (item) => {
  const tags = [];
  if (item.proposed) tags.push(["Proposed", "tag tag-proposed"]);
  else if (item.stale) tags.push(["Proposal outdated", "tag tag-warn"]);
  if (item.shortlisted) tags.push(["Shortlisted", "tag tag-shortlisted"]);
  if (item.options) {
    const best = CONFIDENCE[item.best]?.label.split(" ")[0] ?? "";
    const strong = item.best === "high" ? "tag tag-strong" : "tag";
    tags.push([`${plural(item.options, "option")} · ${best}`, strong]);
  }
  if (item.needsSupply) tags.push(["Needs supplied photos", "tag tag-warn"]);
  if (item.failed) tags.push(["Last run failed", "tag tag-warn"]);
  return tags;
};

const renderQueue = () => {
  const list = $("queue");
  list.replaceChildren();
  for (const item of state.visible.slice(0, state.shown)) {
    const li = el("li");
    const button = el("button", "queue-item");
    button.type = "button";
    button.dataset.card = item.cardId;
    if (item.cardId === state.selected) button.setAttribute("aria-current", "true");
    const status = item.hidden ? item.why : `Shown · ${STATUS[item.status] ?? item.status}`;
    button.append(
      el("span", "queue-name", item.name),
      el(
        "span",
        "queue-sub",
        [item.subtitle, categoryName(item.category)].filter(Boolean).join(" · ")
      ),
      el("span", "queue-sub", status)
    );
    const tags = queueTags(item);
    if (tags.length) {
      const box = el("span", "tags");
      for (const [text, className] of tags) box.append(el("span", className, text));
      button.append(box);
    }
    button.addEventListener("click", () => openCard(item.cardId));
    li.append(button);
    list.append(li);
  }
  $("more").hidden = state.visible.length <= state.shown;
};

const renderList = () => {
  if (!state.list) return;
  const items = computeVisible();
  renderMetrics();
  renderCategories(items);
  const where = state.category === "all" ? "" : ` in ${categoryName(state.category)}`;
  $("summary").textContent = searching().length
    ? `${plural(state.visible.length, "match", "matches")}${where} across all cards`
    : `${plural(state.visible.length, "card")}${where}`;
  renderQueue();
};

const loadList = async () => {
  const list = await api("/api/finder");
  for (const item of list.items) {
    item.haystack = fold(`${item.name} ${item.subtitle} ${item.category} ${item.cardId}`);
  }
  state.list = list;
  const seeds = list.seeds.state === "ready" ? plural(list.seeds.count, "prepared lead") : "";
  const refs = list.references.count ? plural(list.references.count, "reference page") : "";
  $("meta").textContent = [
    `${list.total.toLocaleString()} cards from the accuracy index`,
    list.asOf ? `review set of ${list.asOf}` : "",
    seeds,
    refs,
    list.matcher.problem ?? "",
  ]
    .filter(Boolean)
    .join(" · ");
  const problems = list.problems ?? [];
  $("problems").hidden = !problems.length;
  $("problems-summary").textContent =
    `${plural(problems.length, "prepared entry", "prepared entries")} could not be used`;
  $("problems-list").replaceChildren(...problems.map((line) => el("li", "", line)));
  state.job = list.job;
  renderList();
  if (state.job?.busy) schedulePoll();
};

/* Record */

const renderCurrent = (detail) => {
  const { item, current } = detail;
  const note = "The current file could not be shown.";
  $("current-figure").replaceChildren(
    picture(current.imageUrl, `Current photo for ${item.name}`, note)
  );
  $("current-state").textContent = item.hidden
    ? `Hidden in the game. ${item.why}.`
    : `Shown in the game as ${item.statusLabel.toLowerCase()}.`;
  $("current-reasons").replaceChildren(...item.reasons.map((reason) => el("li", "", reason)));
  const source = current.link
    ? outsideLink(current.link, current.sourceTitle || "Source page")
    : "";
  const size = current.width && current.height ? `${current.width} × ${current.height} px` : "";
  facts($("current-facts"), [
    ["Caption", current.label],
    ["Credit", current.credit],
    ["Terms", current.license],
    ["Size", size],
    ["Source", source],
  ]);
  $("current-links").replaceChildren(
    outsideLink(detail.links.accuracy, "Open in the accuracy desk")
  );
};

const renderReference = (detail) => {
  const box = $("reference");
  box.replaceChildren();
  const { reference, policy } = detail;
  if (reference) {
    const links = el("p", "links");
    links.append(outsideLink(reference.url, "Open the reference page"));
    box.append(links);
    if (reference.note) box.append(el("p", "", reference.note));
    box.append(
      el("p", "hint", "Reference only. It opens in your browser and is never downloaded.")
    );
  } else {
    box.append(el("p", "hint", "No reference page is recorded for this card."));
  }
  if (policy.restricted) {
    const text =
      "Characters and movies are reference only here. Outside discovery stays off, and only " +
      "pictures the owner supplied are compared.";
    box.append(el("p", "hint", text));
  }
};

const jobText = (job, cardId) => {
  if (!job?.busy) return "";
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(job.job.startedAt)) / 1000));
  if (job.job.cardId !== cardId) {
    return `The finder is busy with ${job.job.name}. One card runs at a time.`;
  }
  const verb = job.job.mode === "search" ? "Searching outside sources" : "Comparing local pictures";
  return `${verb} for this card… ${seconds} s`;
};

const renderJob = () => {
  const detail = state.detail;
  if (!detail) return;
  $("job").textContent = jobText(state.job, detail.item.cardId);
  const busy = Boolean(state.job?.busy) || state.pending;
  for (const button of $("find-actions").querySelectorAll("button")) {
    button.disabled = busy || button.dataset.allowed !== "true";
  }
};

const renderFind = (detail) => {
  const { policy, sources, run } = detail;
  const actions = $("find-actions");
  actions.replaceChildren();
  const add = (label, mode, allowed, primary) => {
    const button = el("button", primary ? "button button-primary" : "button", label);
    button.type = "button";
    button.dataset.allowed = String(allowed && !policy.matcher);
    button.addEventListener("click", () => startRun(mode));
    actions.append(button);
  };
  let why;
  if (policy.restricted) {
    why = policy.local
      ? "Compares the pictures the owner supplied for this card and ranks the best three."
      : "Private reference only. Add pictures the owner supplied below, then compare them here.";
    add("Compare supplied photos", "local", policy.local, true);
  } else {
    why =
      "Searches open sources with this card's public name and details, then ranks the best " +
      "three pictures. Nothing outside is contacted until you press Find photos.";
    add("Find photos", "search", true, true);
    add("Compare local pictures only", "local", policy.local, false);
  }
  $("find-why").textContent = policy.matcher ? `${why} ${policy.matcher}` : why;
  const parts = [
    sources.seeds && plural(sources.seeds, "prepared lead"),
    sources.uploads && plural(sources.uploads, "supplied photo"),
    sources.inbox && `${sources.inboxNew} new of ${plural(sources.inbox, "inbox picture")}`,
    sources.previous && plural(sources.previous, "earlier option"),
  ].filter(Boolean);
  const held = sources.held
    ? ` ${plural(sources.held, "lead")} held back, since only owner-supplied pictures count here.`
    : "";
  $("find-sources").textContent = parts.length
    ? `Private pictures ready for the next run · ${parts.join(" · ")}.${held}`
    : held.trim();
  if (!run) $("last-run").textContent = "";
  else if (run.ok) {
    const { examined, duplicates } = run.stats;
    $("last-run").textContent =
      `Last run ${timeOf(run.at)} · ${MODES[run.mode]} · ${plural(examined, "picture")} ` +
      `examined, ${plural(duplicates, "duplicate")} set aside.`;
  } else {
    $("last-run").textContent = `The last run on ${timeOf(run.at)} failed. ${run.error}`;
  }
  renderJob();
};

const choiceButton = (label, action, sha256, primary) => {
  const button = el("button", primary ? "button button-primary" : "button button-quiet", label);
  button.type = "button";
  button.disabled = state.pending;
  button.addEventListener("click", () => choose(action, sha256));
  return button;
};

const optionCard = (option, rank, detail, compact) => {
  const li = el("li", `option option-${option.confidence} option-${option.state}`);
  const confidence = CONFIDENCE[option.confidence];
  const title = option.title || "Untitled picture";
  const media = el("div", "option-media");
  if (!compact) {
    const alt = `Option ${rank} for ${detail.item.name}, ${title}`;
    media.append(picture(option.imageUrl, alt, "This option's file is unavailable."));
  }
  const crop = el("figure", "crop");
  const cropFrame = el("div", "crop-frame");
  const cropImg = el("img");
  cropImg.src = option.imageUrl;
  cropImg.alt = compact ? `${title}, at card size` : "";
  cropImg.loading = "lazy";
  cropFrame.append(cropImg);
  crop.append(cropFrame, el("figcaption", "", "At card size"));
  media.append(crop);

  const rankText = compact
    ? `Earlier option · ranking ${option.score} of 100`
    : `Option ${rank} · ranking ${option.score} of 100`;
  li.append(media, el("p", "option-rank", rankText), el("p", "option-title", title));
  li.append(el("p", `confidence confidence-${option.confidence}`, confidence.label));
  if (OPTION_STATES[option.state]) li.append(el("p", "option-state", OPTION_STATES[option.state]));

  const lanes = el("dl", "lanes");
  const lane = (term, ...content) => {
    const row = el("div");
    const dd = el("dd");
    dd.append(...content);
    row.append(el("dt", "", term), dd);
    lanes.append(row);
  };
  const reasons = el("ul");
  for (const reason of option.reasons) reasons.append(el("li", "", reason));
  lane("Identity", confidence.text, option.reasons.length ? reasons : "");
  const reuse = [
    option.credit ? `By ${option.credit}` : "Credit not recorded",
    option.license || "Terms not recorded",
    ORIGINS[option.origin] ?? option.origin,
    `${option.width} × ${option.height} px`,
  ].join(" · ");
  const source = option.link
    ? outsideLink(option.link, "Source page")
    : option.source
      ? el("span", "", option.source)
      : "";
  lane(
    "Reuse",
    `${reuse}. `,
    source,
    el("span", "hint", " Permission is decided in the rights desk.")
  );
  lane(
    "Promotion",
    option.state === "proposed"
      ? "Private proposal. Not in the game until the accuracy and rights desks accept it."
      : "Not in the game. Nothing here changes it."
  );
  li.append(lanes);

  const actions = el("div", "actions");
  if (option.state === "proposed")
    actions.append(choiceButton("Withdraw proposal", "clear", option.sha256));
  else if (option.state === "rejected")
    actions.append(choiceButton("Restore", "clear", option.sha256));
  else {
    const label =
      option.state === "stale" ? "Choose again as replacement" : "Choose as replacement";
    actions.append(choiceButton(label, "propose", option.sha256, true));
    if (option.state === "stale") actions.append(choiceButton("Withdraw", "clear", option.sha256));
    actions.append(choiceButton("Reject", "reject", option.sha256));
  }
  li.append(actions);
  return li;
};

const renderOptions = (detail) => {
  const { options, earlier, run, policy } = detail;
  $("options").replaceChildren(
    ...options.map((option, at) => optionCard(option, at + 1, detail, false))
  );
  let empty = "";
  if (!options.length) {
    if (run?.ok) empty = "The last run found no usable picture. Weak leads are not promoted.";
    else if (policy.restricted) empty = "No options yet. Add supplied photos, then compare them.";
    else empty = "No options yet. Press Find photos to look for some.";
  }
  $("options-empty").textContent = empty;
  $("options-empty").hidden = !empty;
  $("run-notes").replaceChildren(...(run?.notes ?? []).map((note) => el("li", "", note)));
  $("earlier-box").hidden = !earlier.length;
  $("earlier-summary").textContent = `Earlier options (${earlier.length})`;
  $("earlier").replaceChildren(
    ...earlier.map((option, at) => optionCard(option, at + 1, detail, true))
  );
};

const renderChoice = (detail) => {
  const { proposal, choices, options, earlier } = detail;
  const all = [...options, ...earlier];
  const titleOf = (sha256) => all.find((option) => option.sha256 === sha256)?.title || "an option";
  let text = "No replacement chosen yet.";
  if (proposal?.stale) {
    text = "Your proposal was for an earlier version of this card. Choose again or withdraw it.";
  } else if (proposal) {
    text =
      `Proposed replacement ${titleOf(proposal.sha256)}. It stays private until the accuracy ` +
      "and rights desks accept it.";
  }
  $("choice-state").textContent = text;
  $("undo").disabled = state.pending || !choices.undo;
  const history = $("history");
  history.replaceChildren();
  if (choices.problem) history.append(el("li", "", `History problem. ${choices.problem}`));
  for (const entry of choices.entries) {
    const li = el("li");
    const what = entry.action === "undo" ? `step ${entry.target}` : titleOf(entry.sha256);
    li.append(el("strong", "", `${ACTIONS[entry.action]} · ${what}`));
    const meta = [timeOf(entry.at), entry.reason, entry.current ? "" : "earlier card version"];
    li.append(el("div", "muted", meta.filter(Boolean).join(" · ")));
    history.append(li);
  }
};

const renderSupply = (detail) => {
  const list = $("uploads");
  list.replaceChildren();
  for (const upload of detail.uploads) {
    const li = el("li");
    const figure = el("figure");
    figure.append(
      picture(upload.imageUrl, upload.title, "Unavailable"),
      el("figcaption", "", upload.title)
    );
    li.append(figure);
    list.append(li);
  }
  const { inbox, inboxNew, perRun } = detail.sources;
  const folder = `.work/open-media/finder/inbox/${detail.item.category}/`;
  $("inbox-hint").textContent =
    `For many unlabelled pictures, place them in ${folder} on this computer. ` +
    `Each run takes up to ${perRun} new ones. ` +
    (inbox ? `${inboxNew} of ${inbox} are new for this card.` : "That folder is empty now.");
};

const renderDetail = () => {
  const detail = state.detail;
  $("record-empty").hidden = Boolean(detail);
  $("record-body").hidden = !detail;
  if (!detail) return;
  const { item } = detail;
  $("record-eyebrow").textContent =
    `${categoryName(item.category)} · ${STATUS[item.status] ?? item.status}`;
  $("record-title").textContent = item.name;
  $("record-sub").textContent = item.subtitle;
  renderCurrent(detail);
  renderReference(detail);
  renderFind(detail);
  renderOptions(detail);
  renderChoice(detail);
  renderSupply(detail);
};

const showError = (id, error) => {
  $(id).textContent = error ? error.message : "";
  $(id).hidden = !error;
  if (id === "choice-error") {
    $("reload").hidden = !["stale_card", "stale_revision"].includes(error?.code);
  }
};

const openCard = async (cardId, { focus = true } = {}) => {
  state.selected = cardId;
  if (location.hash !== `#card=${cardId}`) history.replaceState(null, "", `#card=${cardId}`);
  renderQueue();
  try {
    state.detail = await api(cardPath(cardId));
    state.job = state.detail.job;
    showError("choice-error", null);
    showError("find-error", null);
    $("saved").textContent = "";
    $("upload-status").textContent = "";
    renderDetail();
    if (focus) $("record-title").focus({ preventScroll: false });
  } catch (error) {
    state.detail = null;
    renderDetail();
    $("record-empty").hidden = false;
    $("record-empty").textContent = error.message;
  }
};

const step = (offset) => {
  if (!state.visible.length) return;
  const at = state.visible.findIndex((item) => item.cardId === state.selected);
  const next = at < 0 ? 0 : Math.min(state.visible.length - 1, Math.max(0, at + offset));
  if (next >= state.shown) {
    state.shown = next + 1;
    renderQueue();
  }
  openCard(state.visible[next].cardId);
};

/* Actions */

const setPending = (pending) => {
  state.pending = pending;
  if (state.detail) {
    renderChoice(state.detail);
    renderJob();
    for (const button of document.querySelectorAll(".option .actions button")) {
      button.disabled = pending;
    }
  }
};

const choose = async (action, sha256) => {
  const detail = state.detail;
  if (state.pending || !detail) return;
  const reason = $("reason").value.trim();
  setPending(true);
  showError("choice-error", null);
  try {
    state.detail = await post(cardPath(detail.item.cardId, "/choice"), {
      expectedRevision: detail.choices.revision,
      fingerprint: detail.item.fingerprint,
      action,
      ...(sha256 ? { sha256 } : {}),
      ...(reason ? { reason } : {}),
    });
    $("reason").value = "";
    renderDetail();
    $("saved").textContent = `${ACTIONS[action]}. Saved privately on this computer.`;
    await loadList();
    if (action === "propose" && $("advance").checked) step(1);
  } catch (error) {
    showError("choice-error", error);
  } finally {
    setPending(false);
  }
};

const startRun = async (mode) => {
  const detail = state.detail;
  if (state.pending || !detail || state.job?.busy) return;
  setPending(true);
  showError("find-error", null);
  try {
    state.job = await post(cardPath(detail.item.cardId, "/run"), {
      mode,
      fingerprint: detail.item.fingerprint,
    });
    schedulePoll();
  } catch (error) {
    showError("find-error", error);
  } finally {
    setPending(false);
  }
};

const poll = async () => {
  state.pollTimer = null;
  const wasFor = state.job?.job?.cardId;
  try {
    state.job = await api("/api/finder/job");
  } catch {
    schedulePoll();
    return;
  }
  renderJob();
  if (state.job.busy) {
    schedulePoll();
    return;
  }
  const last = state.job.last;
  await loadList().catch(() => {});
  if (state.detail && state.detail.item.cardId === wasFor) {
    await openCard(wasFor, { focus: false });
    if (last && !last.ok) showError("find-error", new Error(last.message));
    else if (last) $("saved").textContent = `Run finished. ${last.message}.`;
  }
};

function schedulePoll() {
  clearTimeout(state.pollTimer);
  state.pollTimer = setTimeout(poll, POLL_MS);
}

const upload = async () => {
  const detail = state.detail;
  const files = [...$("files").files];
  if (state.pending || !detail || !files.length) return;
  setPending(true);
  $("upload").disabled = true;
  const status = $("upload-status");
  const skipped = [];
  let added = 0;
  try {
    for (const [at, file] of files.slice(0, MAX_FILES_PER_BATCH).entries()) {
      if (!UPLOAD_TYPES.includes(file.type) || file.size > MAX_UPLOAD_BYTES) {
        skipped.push(file.name);
        continue;
      }
      status.textContent = `Adding ${at + 1} of ${Math.min(files.length, MAX_FILES_PER_BATCH)}…`;
      const result = await api(cardPath(detail.item.cardId, "/uploads"), {
        method: "POST",
        headers: { "Content-Type": file.type, "X-File-Name": encodeURIComponent(file.name) },
        body: file,
      });
      added += result.saved.duplicate ? 0 : 1;
      state.detail = result.detail;
    }
    const extra =
      files.length > MAX_FILES_PER_BATCH ? ` Only ${MAX_FILES_PER_BATCH} per batch.` : "";
    const skip = skipped.length
      ? ` Skipped ${skipped.join(", ")} (JPEG, PNG or WebP up to 20 MB).`
      : "";
    status.textContent = `${plural(added, "picture")} added privately.${skip}${extra}`;
    $("files").value = "";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setPending(false);
    renderDetail();
    $("upload").disabled = !$("files").files.length;
    loadList().catch(() => {});
  }
};

/* Wiring */

const openFromHash = () => {
  const match = /^#card=([a-z0-9][a-z0-9-]{0,199})$/.exec(location.hash);
  if (match && match[1] !== state.selected) openCard(match[1]);
  return Boolean(match);
};

let searchTimer = null;
$("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = $("search").value;
    state.shown = PAGE_SIZE;
    renderList();
  }, SEARCH_DELAY_MS);
});
$("reset").addEventListener("click", () => {
  Object.assign(state, { filter: "hidden", category: "all", query: "", shown: PAGE_SIZE });
  $("search").value = "";
  renderList();
});
$("more").addEventListener("click", () => {
  state.shown += PAGE_SIZE;
  renderQueue();
});
$("undo").addEventListener("click", () => choose("undo"));
$("next").addEventListener("click", () => step(1));
$("reload").addEventListener("click", () => state.selected && openCard(state.selected));
$("files").addEventListener("change", () => {
  $("upload").disabled = !$("files").files.length;
});
$("upload").addEventListener("click", upload);
window.addEventListener("hashchange", openFromHash);
document.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest?.("input, textarea, select")) return;
  if (event.key === "/") {
    event.preventDefault();
    $("search").focus();
  } else if (event.key === "j") step(1);
  else if (event.key === "k") step(-1);
});

loadList()
  .then(() => {
    if (!openFromHash() && state.visible.length)
      openCard(state.visible[0].cardId, { focus: false });
  })
  .catch((error) => {
    $("meta").textContent = "The cards could not be loaded.";
    $("load-error").textContent = error.message;
    $("load-error").hidden = false;
  });
