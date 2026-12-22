// Auction photo accuracy desk: a fast local queue of card pictures. Plain DOM, no dependencies.
// Nothing leaves this computer and no outside image is requested; source pages open only when a
// link is followed. Deep link: /accuracy#card=<encoded card ID>. Keys: j/k, v, s, l, r, x, m, /.

const STATUS = {
  verified: ["Verified", "Reviewer confirmed"],
  screened: ["Screened", "Not verified"],
  related: ["Related", "Artist or team car"],
  review: ["Review", "Uncertain · hidden"],
  incorrect: ["Incorrect", "Wrong · hidden"],
  missing: ["Missing", "No file · hidden"],
};
const BADGES = {
  "low-res": "Low resolution",
  clipped: "May be clipped",
  shared: "Shared picture",
  "shared-clash": "Shared with another name",
  "caption-differs": "Caption differs",
  "check-subject": "Subject flagged",
  "source-names-card": "Source names card",
  "no-evidence": "No evidence",
  "stale-evidence": "Stale evidence",
  "evidence-conflict": "Evidence conflict",
  "file-missing": "File missing",
  "stale-decision": "Stale decision",
  damaged: "Damaged history",
  hold: "Game hold",
};
const EVIDENCE = {
  match: "Exact match of card, picture and digest",
  absent: "None for this card",
  stale: "Stale: the card or picture changed since",
  conflict: "Conflicting aliases, not used",
  invalid: "Evidence file refused, not used",
};
const ORIGIN = {
  reviewer: "reviewer decision",
  evidence: "screening evidence",
  machine: "automatic check",
};
const ACTIONS = [
  ["verified", "Verify", "v"],
  ["screened", "Screened", "s"],
  ["related", "Related", "l"],
  ["review", "Review", "r"],
  ["incorrect", "Incorrect", "x"],
  ["missing", "Missing", "m"],
  ["automatic", "Automatic", ""],
];
const REASONS = {
  verified: "Reviewer compared the picture with the card and confirmed the subject.",
  screened: "Visual screen: the picture appears to show this card. Not fully verified.",
  related: "Related picture allowed by policy, shown with its caption.",
  review: "Needs another look.",
  incorrect: "The picture does not show this card.",
  missing: "No usable picture for this card.",
  automatic: "Back to automatic screening.",
  hold: "Held from game use.",
  release: "Hold lifted. No rights granted.",
};
const GAME = {
  unchanged: "Unchanged: the game follows the accuracy status.",
  hold: "Held: this picture stays out of the game export.",
  release: "Released: the game follows the accuracy status.",
};
const RIGHTS = {
  unreviewed: "Unreviewed",
  approved: "Approved",
  hold: "On hold",
  rejected: "Rejected",
  replace: "Needs a replacement",
  changed: "Changed since its decision",
  expired: "Expired",
  damaged: "Damaged history",
};
const CATEGORY = { nba: "NBA", nfl: "NFL", f1: "F1", ufc: "UFC" };
const PAGE_SIZE = 120;
const LINK = "#card=";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
};
const fill = (node, children) => node.replaceChildren(...children.filter(Boolean));
const number = (value) => value.toLocaleString("en");
const plural = (value, noun) => `${number(value)} ${noun}${value === 1 ? "" : "s"}`;
const categoryLabel = (id) => CATEGORY[id] ?? `${id.charAt(0).toUpperCase()}${id.slice(1)}`;
const badge = (code, text = BADGES[code] ?? code) =>
  el("span", { className: `badge acc-badge acc-${code}`, textContent: text });
const statusBadge = (status) =>
  el("span", {
    className: `badge acc-status acc-${status}`,
    textContent: STATUS[status]?.[0] ?? status,
  });
const fact = (term, ...value) =>
  el("div", { className: "fact" }, el("dt", { textContent: term }), el("dd", {}, ...value));
const outLink = (href, text) =>
  /^https?:\/\//.test(href)
    ? el("a", { href, textContent: text, target: "_blank", rel: "noopener noreferrer" })
    : text;
const when = (at) =>
  new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
const wide = () => window.matchMedia("(min-width: 980px)").matches;

const state = {
  items: [],
  byId: new Map(),
  status: "review",
  category: "",
  badge: "",
  query: "",
  shown: PAGE_SIZE,
  current: null,
  detail: null,
  busy: false,
  loading: false,
  // Bumped by every navigation, so late replies for an earlier card change nothing on screen.
  view: 0,
};

const api = async (path, options) => {
  const response = await fetch(path, { cache: "no-store", credentials: "same-origin", ...options });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message ?? `The desk answered ${response.status}.`);
    error.code = data?.error;
    throw error;
  }
  return data;
};

/* Queue */

const passes = (item, skip) =>
  (skip === "status" || !state.status || item.status === state.status) &&
  (skip === "category" || !state.category || item.category === state.category) &&
  (!state.badge || item.badges.includes(state.badge)) &&
  (!state.query || item.search.includes(state.query));
const visible = () => state.items.filter((item) => passes(item));

const renderMetrics = () => {
  const pool = state.items.filter((item) => passes(item, "status"));
  const counts = Object.fromEntries(Object.keys(STATUS).map((status) => [status, 0]));
  for (const item of pool) counts[item.status] += 1;
  const entries = [
    ["", "All", "Every card", pool.length],
    ...Object.entries(STATUS).map(([status, [label, hint]]) => [
      status,
      label,
      hint,
      counts[status],
    ]),
  ];
  fill(
    $("metrics"),
    entries.map(([status, label, hint, count]) => {
      const button = el(
        "button",
        { type: "button", className: `metric acc-metric acc-metric-${status || "all"}` },
        el("span", { className: "metric-count", textContent: number(count) }),
        el("span", { className: "metric-label", textContent: label }),
        el("span", { className: "metric-hint", textContent: hint })
      );
      button.setAttribute("aria-pressed", String(state.status === status));
      button.addEventListener("click", () => {
        state.status = status;
        state.shown = PAGE_SIZE;
        render();
      });
      return button;
    })
  );
};

const renderCategories = () => {
  const counts = new Map();
  for (const item of state.items) {
    if (passes(item, "category")) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  const ids = [...new Set(state.items.map((item) => item.category))].sort();
  const options = ids.map((id) =>
    el("option", {
      value: id,
      textContent: `${categoryLabel(id)} (${number(counts.get(id) ?? 0)})`,
    })
  );
  fill($("category"), [el("option", { value: "", textContent: "All categories" }), ...options]);
  $("category").value = state.category;
};

const renderQueue = () => {
  const list = visible();
  const shown = list.slice(0, state.shown);
  $("summary").textContent = list.length
    ? `${plural(list.length, "card")}${list.length > shown.length ? `, ${number(shown.length)} shown` : ""}`
    : "No cards match. Change the filters or press Reset.";
  fill(
    $("queue"),
    shown.map((item) => {
      const button = el(
        "button",
        { type: "button", className: "queue-item" },
        el("span", { className: "queue-name", textContent: item.name }),
        el("span", {
          className: "queue-meta",
          textContent: `${item.subtitle} · ${categoryLabel(item.category)}`,
        }),
        el(
          "span",
          { className: "badges" },
          statusBadge(item.status),
          ...item.badges.map((c) => badge(c))
        ),
        el("span", { className: "queue-reason", textContent: item.reason })
      );
      button.dataset.id = item.cardId;
      if (item.cardId === state.current) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => openCard(item.cardId, { focus: true }));
      return el("li", {}, button);
    })
  );
  $("more").hidden = list.length <= shown.length;
};

const render = () => {
  renderMetrics();
  renderCategories();
  renderQueue();
};

const markCurrent = () => {
  for (const button of $("queue").querySelectorAll(".queue-item")) {
    if (button.dataset.id !== state.current) {
      button.removeAttribute("aria-current");
      continue;
    }
    button.setAttribute("aria-current", "true");
    if (wide()) button.scrollIntoView({ block: "nearest" });
  }
};

/* Record */

const syncBusy = () => {
  if (state.busy || state.loading) $("record-body").setAttribute("aria-busy", "true");
  else $("record-body").removeAttribute("aria-busy");
};

// Decisions apply only to the selected card once its own record has loaded, one write at a time.
const ready = () => !state.busy && !state.loading && state.detail?.item.cardId === state.current;

// A click acts only on the record it was drawn for. The second click of a double-click is ignored,
// so it cannot land on the next card's buttons after an automatic advance.
const onDecision = (action, value, shown) => (event) => {
  if (event.detail < 2) record(action, value, shown);
};

const setHash = (id) => {
  const hash = `${LINK}${encodeURIComponent(id)}`;
  if (location.hash !== hash) history.replaceState(null, "", `${location.pathname}${hash}`);
};

const renderDetail = (detail) => {
  state.detail = detail;
  const { item, photo, shared, rights, history: entries, problem } = detail;
  $("record-empty").hidden = true;
  $("record-body").hidden = false;
  $("record-eyebrow").textContent = `${categoryLabel(item.category)} · ${item.cardId}`;
  $("record-title").textContent = item.name;
  fill($("record-status"), [
    statusBadge(item.status),
    ` from the ${ORIGIN[item.origin] ?? item.origin} · `,
    item.exported ? "in the next game export" : "hidden from the game",
  ]);
  fill(
    $("record-badges"),
    item.badges.map((code) => badge(code))
  );

  const image = el("img", { src: photo.imageUrl, alt: `Picture captioned ${item.label}` });
  image.addEventListener("error", () => {
    const text = "The private file is unavailable or does not match its SHA-256.";
    fill($("record-figure"), [el("p", { className: "frame-note is-broken", textContent: text })]);
  });
  $("record-figure").className = `frame acc-frame acc-fit-${photo.fit}`;
  fill($("record-figure"), [image]);

  fill($("record-expected"), [
    fact("Name", item.name),
    fact("Subtitle", item.subtitle),
    fact("Category", categoryLabel(item.category)),
  ]);
  const kind =
    item.kind === "related"
      ? `Related picture. ${item.policy?.ok ? "Allowed" : "Not allowed"}: ${item.policy?.why ?? ""}`
      : "The subject itself";
  const size = photo.width && photo.height ? `${photo.width} × ${photo.height} px` : "Size unknown";
  fill($("record-actual"), [
    fact("Caption", item.label),
    fact("Kind", kind),
    fact("Source", outLink(item.source, photo.sourceTitle || item.source)),
    item.originalUrl && fact("File address", outLink(item.originalUrl, item.originalUrl)),
    fact("Credit", `${photo.credit || "None"} · ${photo.license}`),
    fact("File", `${size} · ${photo.format} · ${photo.fit}`),
  ]);

  fill(
    $("record-reasons"),
    item.reasons.map((reason) => el("li", { textContent: reason }))
  );
  const evidence = item.evidence;
  fill($("record-evidence"), [
    fact("State", EVIDENCE[evidence.state] ?? evidence.state),
    evidence.status && fact("Screened as", STATUS[evidence.status]?.[0] ?? evidence.status),
    evidence.reason && fact("Finding", evidence.reason),
    evidence.note && evidence.state !== "absent" && fact("Note", evidence.note),
  ]);

  const allowed = {
    verified: item.kind === "subject",
    screened: item.kind === "subject",
    related: item.kind === "related" && Boolean(item.policy?.ok),
  };
  fill(
    $("decisions"),
    ACTIONS.map(([value, label, key]) => {
      const button = el(
        "button",
        { type: "button", className: `button acc-action acc-${value}` },
        label,
        key ? el("kbd", { textContent: key }) : null
      );
      button.dataset.value = value;
      button.disabled = allowed[value] === false || Boolean(problem);
      if (key) button.setAttribute("aria-keyshortcuts", key);
      if (item.origin === "reviewer" && item.status === value) button.classList.add("is-current");
      button.addEventListener("click", onDecision("accuracy", value, detail));
      return button;
    })
  );

  $("game-state").textContent = GAME[item.game] ?? item.game;
  fill(
    $("game-actions"),
    [
      ["hold", "Hold from game", item.game === "hold"],
      ["release", "Release hold", item.game !== "hold"],
    ].map(([value, label, off]) => {
      const button = el("button", {
        type: "button",
        className: "button acc-game",
        textContent: label,
      });
      button.disabled = off || Boolean(problem);
      button.addEventListener("click", onDecision("game", value, detail));
      return button;
    })
  );
  fill($("rights-state"), [
    "Rights desk status: ",
    el("strong", { textContent: RIGHTS[rights.status] ?? rights.status }),
    ". ",
    el("a", { href: rights.link, textContent: "Open this picture in Photo rights" }),
  ]);

  fill(
    $("record-shared"),
    shared.length
      ? shared.map((card) =>
          el(
            "li",
            {},
            el("a", {
              className: "card-name",
              href: `${LINK}${encodeURIComponent(card.id)}`,
              textContent: card.name,
            }),
            el("p", { className: "card-meta" }, `${card.subtitle} · `, statusBadge(card.status))
          )
        )
      : [el("li", { className: "card-meta", textContent: "Only this card uses the picture." })]
  );
  fill(
    $("record-aliases"),
    item.aliases.map((alias) => el("li", {}, el("code", { textContent: alias })))
  );

  $("record-problem").hidden = !problem;
  $("record-problem").textContent = problem
    ? `Damaged history: ${problem}. New decisions are refused until it is repaired.`
    : "";
  fill(
    $("record-history"),
    entries.length
      ? [...entries].reverse().map((entry) =>
          el(
            "li",
            { className: "history-item" },
            el(
              "p",
              { className: "history-head" },
              `#${entry.revision}`,
              entry.action === "game"
                ? badge(entry.value === "hold" ? "hold" : "release", `Game ${entry.value}`)
                : entry.value === "automatic"
                  ? badge("automatic", "Automatic")
                  : statusBadge(entry.value),
              el("time", { dateTime: entry.at, textContent: when(entry.at) })
            ),
            el("p", { className: "history-reason", textContent: entry.reason }),
            entry.current
              ? null
              : el("p", {
                  className: "history-note is-stale",
                  textContent: "Made for an earlier version of this card or picture.",
                })
          )
        )
      : [el("li", { className: "history-item card-meta", textContent: "No decisions yet." })]
  );
};

// The record on screen stops accepting decisions at once; only the latest request may render.
const openCard = async (cardId, { focus = false } = {}) => {
  state.view += 1;
  const view = state.view;
  Object.assign(state, { current: cardId, detail: null, loading: true });
  syncBusy();
  setHash(cardId);
  markCurrent();
  $("form-error").hidden = true;
  $("reload").hidden = true;
  try {
    const detail = await api(`/api/accuracy/${encodeURIComponent(cardId)}`);
    if (view !== state.view) return;
    $("reason").value = "";
    renderDetail(detail);
    if (focus) $("record-title").focus();
  } catch (error) {
    if (view !== state.view) return;
    $("record-body").hidden = true;
    $("record-empty").hidden = false;
    $("record-empty").textContent = error.message;
  } finally {
    if (view === state.view) {
      state.loading = false;
      syncBusy();
    }
  }
};

const move = (step) => {
  const list = visible();
  if (!list.length) return;
  const at = list.findIndex((item) => item.cardId === state.current);
  const index = Math.min(Math.max(at + step, 0), list.length - 1);
  if (index >= state.shown) {
    state.shown += PAGE_SIZE;
    renderQueue();
  }
  openCard(list[index].cardId);
};

// One write at a time; the next card is chosen before the status moves it out of the filter. If
// the reviewer moves on before the reply, it updates the queue but not the record or the position.
const record = async (action, value, shown = state.detail) => {
  const { detail, view } = state;
  if (!ready() || detail !== shown) return;
  const { item } = detail;
  const list = visible();
  const at = list.findIndex((entry) => entry.cardId === item.cardId);
  const following = at >= 0 ? list[at + 1] : null;
  state.busy = true;
  syncBusy();
  $("form-error").hidden = true;
  $("reload").hidden = true;
  try {
    const next = await api(`/api/accuracy/${encodeURIComponent(item.cardId)}/decision`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        expectedRevision: item.revision,
        fingerprint: item.fingerprint,
        action,
        value,
        reason: $("reason").value.trim() || REASONS[value],
      }),
    });
    Object.assign(state.byId.get(item.cardId), {
      status: next.item.status,
      origin: next.item.origin,
      reason: next.item.reasons[0] ?? "",
      badges: next.item.badges,
      game: next.item.game,
    });
    const saved = action === "game" ? GAME[next.item.game] : STATUS[next.item.status][0];
    $("saved").textContent = `Saved for ${item.name}: ${saved}`;
    render();
    if (view !== state.view) return;
    $("reason").value = "";
    if (action === "accuracy" && $("advance").checked && following) {
      state.busy = false;
      await openCard(following.cardId);
    } else {
      renderDetail(next);
      markCurrent();
    }
  } catch (error) {
    const moved = view !== state.view;
    $("form-error").textContent = moved
      ? `Not saved for ${item.name}: ${error.message}`
      : error.message;
    $("form-error").hidden = false;
    const stale = ["stale_revision", "stale_card", "ledger_damaged"].includes(error.code);
    $("reload").hidden = moved || !stale;
  } finally {
    state.busy = false;
    syncBusy();
  }
};

/* Wiring */

const follow = () => {
  if (!location.hash.startsWith(LINK)) return false;
  let id;
  try {
    id = decodeURIComponent(location.hash.slice(LINK.length));
  } catch {
    return false;
  }
  if (!state.byId.has(id)) return false;
  if (id !== state.current) openCard(id, { focus: true });
  return true;
};

const load = async () => {
  try {
    const data = await api("/api/accuracy");
    state.items = data.items.map((item) => ({
      ...item,
      search: [item.name, item.subtitle, item.label, item.cardId, item.photoId, item.category]
        .join(" ")
        .toLowerCase(),
    }));
    state.byId = new Map(state.items.map((item) => [item.cardId, item]));
    const { evidence } = data;
    const screening =
      evidence.state === "ready"
        ? plural(evidence.items, "screening record")
        : evidence.state === "absent"
          ? "no screening evidence yet"
          : "screening evidence refused";
    $("meta").textContent =
      `Review set ${data.asOf} · ${plural(data.total, "card")} · ${screening} · ` +
      `checked ${data.today}`;
    const problems = [evidence.problem, ...data.problems].filter(Boolean);
    $("load-error").textContent = problems.join(" ");
    $("load-error").hidden = !problems.length;
    fill($("badge"), [
      el("option", { value: "", textContent: "Any badge" }),
      ...Object.entries(BADGES).map(([value, label]) =>
        el("option", { value, textContent: label })
      ),
    ]);
    render();
    if (!follow() && visible()[0]) openCard(visible()[0].cardId);
  } catch (error) {
    $("meta").textContent = "The cards could not be loaded.";
    $("load-error").textContent = error.message;
    $("load-error").hidden = false;
  }
};

$("search").addEventListener("input", (event) => {
  state.query = event.target.value.trim().toLowerCase();
  state.shown = PAGE_SIZE;
  render();
});
$("category").addEventListener("change", (event) => {
  state.category = event.target.value;
  state.shown = PAGE_SIZE;
  render();
});
$("badge").addEventListener("change", (event) => {
  state.badge = event.target.value;
  state.shown = PAGE_SIZE;
  render();
});
$("reset").addEventListener("click", () => {
  Object.assign(state, { status: "review", category: "", badge: "", query: "", shown: PAGE_SIZE });
  $("search").value = "";
  $("badge").value = "";
  render();
});
$("more").addEventListener("click", () => {
  state.shown += PAGE_SIZE;
  renderQueue();
});
$("reload").addEventListener("click", () => state.current && openCard(state.current));
$("decision-form").addEventListener("submit", (event) => event.preventDefault());
window.addEventListener("hashchange", follow);
document.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  if (event.target.closest?.("input, textarea, select")) {
    if (event.key === "Escape") event.target.blur();
    return;
  }
  if (event.key === "/") {
    event.preventDefault();
    $("search").focus();
  } else if (event.key === "j" || event.key === "k") {
    event.preventDefault();
    move(event.key === "j" ? 1 : -1);
  } else {
    // A held key repeats: only a fresh press decides, and only once this card has loaded.
    const action = ACTIONS.find(([, , key]) => key && key === event.key);
    if (!action) return;
    event.preventDefault();
    const button = $("decisions").querySelector(`[data-value="${action[0]}"]`);
    if (!event.repeat && ready() && button && !button.disabled) record("accuracy", action[0]);
  }
});

load();
