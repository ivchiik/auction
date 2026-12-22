// Auction photo rights desk. Talks only to this local server and builds every node with
// textContent, so record text can never become markup. Outside links need an explicit click.
const PAGE_SIZE = 24;
const STATUS_LABELS = {
  all: "All photos",
  unreviewed: "Unreviewed",
  approved: "Approved",
  hold: "On hold",
  rejected: "Rejected",
  replace: "Needs replacement",
  changed: "Changed since decision",
  expired: "Approval expired",
  damaged: "History damaged",
};
// Shown even at zero; the rest appear only when something needs attention.
const CORE_STATUSES = ["all", "unreviewed", "approved", "hold", "rejected", "replace"];
const DECISION_LABELS = {
  approved: "Approved",
  hold: "On hold",
  rejected: "Rejected",
  unreviewed: "Marked unreviewed",
};
const CONFIRM_LABELS = {
  worldwide:
    "worldwide hosting, API download and redistribution by independent developers " +
    "(direct grant or sublicense)",
  commercial: "free and commercial use, including in third-party products",
  adaptation: "adaptation by us and third-party developers",
  credits: "exact credits wherever a credit applies",
  likeness: "likeness",
};
const CANDIDATE_FILTERS = { with: "With candidates", without: "Without candidates" };
// Shareable record links: http://127.0.0.1:4325/#photo=<photo ID>. Never sent to the server.
const LINK_PREFIX = "#photo=";
const LINK_PATTERN = /^#photo=(p[a-z0-9]{18})$/;

const $ = (id) => document.getElementById(id);
const dialog = $("detail");
const form = $("decision-form");
const state = {
  items: [],
  counts: {},
  total: 0,
  query: "",
  status: "all",
  group: "",
  category: "",
  check: "",
  candidates: "",
  page: 0,
  record: null,
  openId: null,
  busy: false,
};

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const safeHttps = (value) => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

// An https link opening in a new tab, or plain text for anything else.
const linkOrText = (value, label = value) => {
  const href = safeHttps(value);
  if (!href) return el("span", "", label ?? "—");
  const link = el("a", "", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
};

const formatBytes = (bytes) =>
  bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const formatTime = (iso) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
const plural = (count, word) => `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;
const categoriesOf = (item) => [...new Set(item.cards.map((card) => card.category))];

const api = async (path, options) => {
  const response = await fetch(path, { cache: "no-store", credentials: "same-origin", ...options });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(body?.message || `The desk answered ${response.status}.`);
    error.code = body?.error;
    throw error;
  }
  return body;
};

/* List */

const tally = (lists) => {
  const map = new Map();
  for (const list of lists) for (const value of list) map.set(value, (map.get(value) ?? 0) + 1);
  return map;
};

const fillSelect = (select, allLabel, counts) => {
  const current = select.value;
  const options = [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([value, count]) => new Option(`${value || "(none)"} · ${count}`, value));
  select.replaceChildren(new Option(allLabel, ""), ...options);
  select.value = counts.has(current) ? current : "";
};

const renderFacets = () => {
  fillSelect($("group"), "All groups", tally(state.items.map((item) => [item.group])));
  fillSelect($("category"), "All categories", tally(state.items.map(categoriesOf)));
  fillSelect($("check"), "Any checks", tally(state.items.map((item) => item.checks)));
  const withCandidates = state.items.filter((item) => item.candidates > 0).length;
  const counts = { with: withCandidates, without: state.items.length - withCandidates };
  const select = $("candidates");
  const current = select.value;
  select.replaceChildren(
    new Option("Any", ""),
    ...Object.entries(CANDIDATE_FILTERS).map(
      ([value, label]) => new Option(`${label} · ${counts[value].toLocaleString("en")}`, value)
    )
  );
  select.value = current;
  state.group = $("group").value;
  state.category = $("category").value;
  state.check = $("check").value;
  state.candidates = select.value;
};

const renderMetrics = () => {
  const keys = Object.keys(STATUS_LABELS).filter(
    (key) => CORE_STATUSES.includes(key) || state.counts[key] > 0 || state.status === key
  );
  $("metrics").replaceChildren(
    ...keys.map((key) => {
      const count = key === "all" ? state.total : (state.counts[key] ?? 0);
      const button = el("button", `metric metric-${key}`);
      button.type = "button";
      button.dataset.status = key;
      button.setAttribute("aria-pressed", String(state.status === key));
      button.append(
        el("span", "metric-count", count.toLocaleString("en")),
        el("span", "metric-label", STATUS_LABELS[key])
      );
      return button;
    })
  );
};

const matches = (item) =>
  (state.status === "all" || item.status === state.status) &&
  (!state.group || item.group === state.group) &&
  (!state.category || item.cards.some((card) => card.category === state.category)) &&
  (!state.check || item.checks.includes(state.check)) &&
  (!state.candidates || (state.candidates === "with") === item.candidates > 0) &&
  (!state.query || item.search.includes(state.query));

const tile = (item) => {
  const button = el("button", "tile");
  button.type = "button";
  button.dataset.id = item.id;
  const frame = el("span", "frame");
  const image = el("img");
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener(
    "error",
    () => frame.replaceChildren(el("span", "frame-note is-broken", "File failed its check")),
    { once: true }
  );
  image.src = `/photos/${item.id}`;
  frame.append(image);
  const subtitle =
    item.cards.length > 1 ? plural(item.cards.length, "card") : item.cards[0]?.subtitle;
  const badges = el("span", "badges");
  badges.append(el("span", `badge badge-${item.status}`, STATUS_LABELS[item.status]));
  if (item.checks.length) badges.append(el("span", "badge", plural(item.checks.length, "check")));
  if (item.candidates > 0) {
    badges.append(el("span", "badge badge-candidates", plural(item.candidates, "candidate")));
  }
  button.append(
    frame,
    el("span", "tile-name", item.cards[0]?.name || item.label),
    el("span", "tile-meta", [item.group, subtitle].filter(Boolean).join(" · ")),
    badges
  );
  const li = el("li");
  li.append(button);
  return li;
};

const render = () => {
  const found = state.items.filter(matches);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages - 1);
  const start = state.page * PAGE_SIZE;
  const shown = found.slice(start, start + PAGE_SIZE);
  renderMetrics();
  $("grid").replaceChildren(...shown.map(tile));
  $("empty").hidden = found.length > 0 || state.total === 0;
  $("summary").textContent = found.length
    ? `Showing ${start + 1}–${start + shown.length} of ${plural(found.length, "photo")}`
    : "No photos to show";
  $("pager").hidden = pages < 2;
  $("page-label").textContent = `Page ${state.page + 1} of ${pages}`;
  $("prev").disabled = state.page === 0;
  $("next").disabled = state.page >= pages - 1;
  $("reset").disabled =
    !state.query &&
    state.status === "all" &&
    !state.group &&
    !state.category &&
    !state.check &&
    !state.candidates;
};

const showLoadError = (message, source) => {
  $("load-error").textContent = message;
  $("load-error").dataset.source = source;
  $("load-error").hidden = false;
};

const loadList = async () => {
  try {
    const data = await api("/api/rights");
    state.items = data.items.map((item) => ({
      ...item,
      search: [
        item.id,
        item.label,
        item.credit,
        item.license,
        item.group,
        ...item.cards.flatMap((card) => [card.id, card.name, card.subtitle]),
      ]
        .join("\n")
        .toLowerCase(),
    }));
    state.counts = data.counts;
    state.total = data.total;
    $("meta").textContent =
      `${plural(data.total, "photo")} · review set as of ${data.asOf} · ` +
      `today ${data.today} (UTC). Every decision is per file.`;
    $("load-error").hidden = true;
  } catch (error) {
    Object.assign(state, { items: [], counts: {}, total: 0 });
    $("meta").textContent = "The review set is not available.";
    showLoadError(error.message, "list");
  }
  renderFacets();
  render();
};

/* Detail */

const statusLine = (item) =>
  `${STATUS_LABELS[item.status]} · ${item.revision ? `revision ${item.revision}` : "no decisions yet"}`;

const fact = (term, ...values) => {
  const row = el("div", "fact");
  const dd = el("dd");
  dd.append(...values.map((value) => (typeof value === "string" ? el("span", "", value) : value)));
  row.append(el("dt", "", term), dd);
  return row;
};

const historyItem = (entry, candidates) => {
  const li = el("li", "history-item");
  const head = el("p", "history-head");
  head.append(
    el("span", `badge badge-${entry.decision}`, DECISION_LABELS[entry.decision]),
    el("span", "", `Revision ${entry.revision} · ${formatTime(entry.at)}`)
  );
  li.append(head, el("p", "history-reason", entry.reason));
  if (entry.evidence) li.append(el("p", "history-line", `Evidence: ${entry.evidence}`));
  if (entry.confirm) {
    const confirmed = Object.keys(entry.confirm).map((key) => CONFIRM_LABELS[key] ?? key);
    li.append(el("p", "history-line", `Confirmed: ${confirmed.join("; ")}.`));
  }
  if (entry.expiresAt) li.append(el("p", "history-line", `Expires after ${entry.expiresAt}.`));
  if (entry.replace) {
    const line = el("p", "history-line", "Needs replacement.");
    if (entry.candidate) {
      const title = candidates.find((item) => item.source === entry.candidate)?.title;
      line.append(" Candidate to check: ", linkOrText(entry.candidate, title ?? entry.candidate));
    }
    li.append(line);
  }
  const note = entry.current
    ? `Bound to the current file and rights details (credit ${entry.subject.credit}).`
    : "Made for an earlier file or rights details; it no longer applies.";
  li.append(el("p", entry.current ? "history-note" : "history-note is-stale", note));
  return li;
};

const candidateItem = (candidate) => {
  const li = el("li");
  const meta = el("p", "card-meta");
  meta.append(
    `${candidate.credit || "Unknown credit"} · `,
    linkOrText(candidate.licenseUrl, candidate.license)
  );
  const actions = el("p", "candidate-links");
  actions.append(
    linkOrText(candidate.source, "Commons page"),
    linkOrText(candidate.previewUrl, "Preview image")
  );
  li.append(el("span", "card-name", candidate.title), meta, actions);
  return li;
};

const resetForm = () => {
  form.reset();
  $("form-error").hidden = true;
  $("reload").hidden = true;
  syncForm();
};

// Shows the fields that belong to the chosen decision.
const syncForm = () => {
  const decision = form.elements.decision.value;
  $("approve-fields").hidden = decision !== "approved";
  $("reject-fields").hidden = decision !== "rejected";
  $("candidate").disabled = !$("replace").checked;
};

const fillDetail = (data) => {
  const { item, history, problem, request, today } = data;
  state.record = data;
  state.openId = item.id;
  $("detail-eyebrow").textContent = [item.group, item.kind, item.id].filter(Boolean).join(" · ");
  $("detail-title").textContent = item.label;
  $("detail-status").textContent = statusLine(item);
  $("detail-status").className = `detail-status badge badge-${item.status}`;
  $("detail-problem").hidden = !problem;
  $("detail-problem").textContent = problem
    ? `This photo's history failed its integrity check (${problem}). It stays out of the ` +
      "approved feed until the ledger folder is restored."
    : "";

  const image = el("img");
  image.alt = `Local file for ${item.label}`;
  image.src = item.imageUrl;
  image.addEventListener(
    "error",
    () =>
      $("detail-figure").replaceChildren(
        el(
          "span",
          "frame-note is-broken",
          "The staged file is missing or failed its SHA-256 check."
        )
      ),
    { once: true }
  );
  $("detail-figure").replaceChildren(image);
  $("open-file").href = item.imageUrl;

  $("detail-cards").replaceChildren(
    ...item.cards.map((card) => {
      const li = el("li");
      li.append(
        el("span", "card-name", card.name),
        el("span", "card-meta", [card.subtitle, card.category, card.id].filter(Boolean).join(" · "))
      );
      return li;
    })
  );
  const size = item.width && item.height ? `${item.width} × ${item.height} px · ` : "";
  $("detail-facts").replaceChildren(
    fact("Credit", item.credit || "—"),
    fact("License", linkOrText(item.licenseUrl, item.license || "—")),
    fact("Source", linkOrText(item.source)),
    fact("Original", item.originalUrl ? linkOrText(item.originalUrl) : "None recorded"),
    fact("Proof", item.proof ? linkOrText(item.proof) : "None supplied"),
    fact("File", `${item.format.toUpperCase()} · ${size}${formatBytes(item.bytes)}`),
    fact("SHA-256", el("code", "", item.sha256)),
    fact("Fingerprint", el("code", "", item.fingerprint)),
    fact("Flags", item.flags.join(", ") || "None")
  );
  $("detail-attribution").textContent = item.attribution || "No attribution recorded.";
  $("copy-attribution").disabled = !item.attribution;
  $("detail-checks").replaceChildren(
    ...(item.checks.length ? item.checks : ["No open checks"]).map((check) => el("li", "", check))
  );
  $("detail-candidates").replaceChildren(
    ...(item.candidates.length
      ? item.candidates.map(candidateItem)
      : [el("li", "card-meta", "No candidates were prepared for this photo.")])
  );
  $("request-text").value = request;
  $("copy-status").textContent = "";
  $("expires").min = today;
  $("candidate").replaceChildren(
    new Option("None yet", ""),
    ...item.candidates.map((candidate) => new Option(candidate.title, candidate.source))
  );
  $("detail-history").replaceChildren(
    ...(history.length
      ? history.toReversed().map((entry) => historyItem(entry, item.candidates))
      : [el("li", "card-meta", "No decisions yet. This photo is not in the approved feed.")])
  );
  $("submit").disabled = Boolean(problem);
  resetForm();
};

// Keeps the address on the open record, so it can be copied or opened from the private CSV.
const linkTo = (id) => {
  const hash = id ? `${LINK_PREFIX}${id}` : "";
  if (location.hash !== hash) history.replaceState(null, "", `${location.pathname}${hash}`);
};

const openDetail = async (id) => {
  try {
    fillDetail(await api(`/api/rights/${id}`));
    if (!dialog.open) dialog.showModal();
    linkTo(id);
    if ($("load-error").dataset.source === "detail") $("load-error").hidden = true;
  } catch (error) {
    showLoadError(error.message, "detail");
    if (dialog.open) linkTo(state.openId);
    else if (["photo_not_found", "invalid_id"].includes(error.code)) linkTo(null);
  }
};

// Opens the record named in the address (#photo=<photo ID>); clearing the address closes it.
const followLink = () => {
  if (!location.hash.startsWith(LINK_PREFIX)) {
    if (!location.hash && dialog.open) dialog.close();
    return;
  }
  const id = LINK_PATTERN.exec(location.hash)?.[1];
  if (!id) {
    showLoadError("This link does not name a photo ID.", "detail");
    linkTo(dialog.open ? state.openId : null);
  } else if (!dialog.open || state.openId !== id) {
    openDetail(id);
  }
};

const copy = async (text, done) => {
  try {
    await navigator.clipboard.writeText(text);
    $("copy-status").textContent = done;
  } catch {
    $("copy-status").textContent = "Copy was blocked. Select the text and press Ctrl+C or ⌘C.";
  }
};

const showFormError = (message, stale = false) => {
  $("form-error").textContent = message;
  $("form-error").hidden = false;
  $("reload").hidden = !stale;
};

const buildDecision = () => {
  const { item } = state.record;
  const decision = form.elements.decision.value;
  if (!decision) return "Choose a decision.";
  const body = {
    expectedRevision: item.revision,
    fingerprint: item.fingerprint,
    decision,
    reason: $("reason").value,
    evidence: $("evidence").value,
  };
  if (!body.reason.trim()) return "Write the reason for this decision.";
  if (decision === "approved") {
    if (!body.evidence.trim()) return "Approval needs evidence or a reference.";
    const boxes = [...form.querySelectorAll('input[name="confirm"]')];
    if (!boxes.every((box) => box.checked)) return "Confirm every point before approving.";
    body.confirm = Object.fromEntries(boxes.map((box) => [box.value, true]));
    if ($("expires").value) body.expiresAt = $("expires").value;
  }
  if (decision === "rejected") {
    body.replace = $("replace").checked;
    if (body.replace && $("candidate").value) body.candidate = $("candidate").value;
  }
  return body;
};

const submitDecision = async (event) => {
  event.preventDefault();
  if (state.busy || !state.record) return;
  const body = buildDecision();
  if (typeof body === "string") return showFormError(body);
  state.busy = true;
  $("submit").disabled = true;
  try {
    const data = await api(`/api/rights/${state.record.item.id}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    fillDetail(data);
    $("copy-status").textContent = `Recorded as revision ${data.item.revision}.`;
    $("detail-status").focus();
    await loadList();
  } catch (error) {
    const stale = ["stale_revision", "stale_photo"].includes(error.code);
    showFormError(error.message, stale);
  } finally {
    state.busy = false;
    $("submit").disabled = Boolean(state.record?.problem);
  }
};

/* Events */

$("metrics").addEventListener("click", (event) => {
  const button = event.target.closest(".metric");
  if (!button) return;
  state.status = button.dataset.status;
  state.page = 0;
  render();
});
$("search").addEventListener("input", (event) => {
  state.query = event.target.value.trim().toLowerCase();
  state.page = 0;
  render();
});
const FILTER_SELECTS = ["group", "category", "check", "candidates"];
for (const key of FILTER_SELECTS) {
  $(key).addEventListener("change", (event) => {
    state[key] = event.target.value;
    state.page = 0;
    render();
  });
}
$("reset").addEventListener("click", () => {
  Object.assign(state, { query: "", status: "all", page: 0 });
  $("search").value = "";
  for (const key of FILTER_SELECTS) {
    state[key] = "";
    $(key).value = "";
  }
  render();
  $("search").focus();
});
const turnPage = (step) => {
  state.page += step;
  render();
  $("summary").focus();
};
$("prev").addEventListener("click", () => turnPage(-1));
$("next").addEventListener("click", () => turnPage(1));
$("grid").addEventListener("click", (event) => {
  const button = event.target.closest(".tile");
  if (button) openDetail(button.dataset.id);
});

$("detail-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  linkTo(null);
  const id = state.openId;
  state.record = null;
  state.openId = null;
  const tileButton = [...$("grid").querySelectorAll(".tile")].find((b) => b.dataset.id === id);
  (tileButton ?? $("summary")).focus();
});
$("detail-status").tabIndex = -1;
form.addEventListener("change", syncForm);
form.addEventListener("submit", submitDecision);
$("reload").addEventListener("click", () => openDetail(state.record.item.id));
$("copy-request").addEventListener("click", () =>
  copy($("request-text").value, "Request copied. Send it from your own email.")
);
$("copy-attribution").addEventListener("click", () =>
  copy(state.record?.item.attribution ?? "", "Attribution copied.")
);
window.addEventListener("hashchange", followLink);

loadList().then(followLink);
