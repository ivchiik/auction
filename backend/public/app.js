// Catalog studio: browse the local player catalog and edit draft ratings through the JSON API.
// Plain DOM code with no libraries. Text from the API is only ever written with textContent.

import { fillAvatars, fillDetailPhoto } from "./photo-view.js";

const PAGE_SIZE = 8;
const SEARCH_DELAY_MS = 250;
const MIN_RATING = 40;
const MAX_RATING = 99;
const AVATAR_TONES = 5;
const POSITION_NAMES = {
  gk: "Goalkeeper",
  cb: "Centre-back",
  fb: "Full-back",
  mid: "Midfielder",
  w: "Winger",
  st: "Striker",
};
const ERA_NAMES = { current: "Current", alltime: "All-time" };
// Same width as the one-column layout in styles.css.
const oneColumn = window.matchMedia("(max-width: 959px)");
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

const byId = (id) => document.getElementById(id);
const layout = byId("layout");
const connection = byId("connection");
const apiLink = byId("api-link");
const filtersForm = byId("filters");
const searchInput = byId("search");
const poolSelect = byId("pool");
const positionSelect = byId("position");
const eraInputs = document.querySelectorAll('input[name="era"]');
const playerList = byId("players");
const listMessage = byId("list-message");
const listAction = byId("list-action");
const pager = byId("pager");
const prevButton = byId("prev");
const nextButton = byId("next");
const panel = byId("panel");
const panelMessage = byId("panel-message");
const panelRetry = byId("panel-retry");
const panelBody = byId("panel-body");
const editor = byId("editor");
const editorFields = byId("editor-fields");
const ratingInput = byId("rating");
const reasonInput = byId("reason");
const saveButton = byId("save");
const formStatus = byId("form-status");
const detailPhoto = byId("detail-photo");

const state = {
  era: "current",
  pool: "",
  position: "",
  q: "",
  page: 1,
  total: 0,
  players: [],
  selectedId: null,
  detail: null, // the player in the editor; null while loading, so nothing can be saved
  saving: false,
};
const controllers = { list: null, detail: null, photos: null, photo: null };
let searchTimer = 0;
let listActionHandler = null;

// ---- Small helpers ----

const setText = (id, value) => {
  byId(id).textContent = value;
};

// The API takes plain single-line text, so pasted tabs and line breaks become spaces.
const singleLine = (text) => text.replace(/\p{Cc}+/gu, " ").trim();

const formatDate = (format, value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format.format(date);
};

const listItem = (text, className = "") =>
  Object.assign(document.createElement("li"), { textContent: text, className });

// A new request of one kind cancels the previous one, so a slow old answer can never win.
const freshSignal = (kind) => {
  controllers[kind]?.abort();
  controllers[kind] = new AbortController();
  return controllers[kind].signal;
};

const api = async (path, { method = "GET", body, signal } = {}) => {
  const headers = { Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(path, {
    method,
    headers,
    signal,
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  const error = new Error(data?.error ?? `The server answered with status ${response.status}.`);
  error.status = response.status;
  throw error;
};

const errorText = (error) =>
  error.status
    ? error.message
    : "The local server did not answer. Check that it is running, then try again.";

const setConnected = (connected) => {
  connection.classList.toggle("is-offline", !connected);
  setText("connection-label", connected ? "Local database" : "Server not reachable");
};

// ---- Player list ----

const pageCount = () => Math.max(1, Math.ceil(state.total / PAGE_SIZE));
const hasFilters = () => Boolean(state.pool || state.position || state.q);
const rows = () => Array.from(playerList.querySelectorAll(".row"));

const listUrl = () => {
  const params = new URLSearchParams({ era: state.era });
  if (state.pool) params.set("pool", state.pool);
  if (state.position) params.set("position", state.position);
  if (state.q) params.set("q", state.q);
  params.set("page", state.page);
  params.set("pageSize", PAGE_SIZE);
  return `/api/players?${params}`;
};

const initials = (name) => {
  const words = name.split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
};

const avatarTone = (id) =>
  Array.from(id).reduce((sum, char) => sum + char.codePointAt(0), 0) % AVATAR_TONES;

const markSelected = () => {
  for (const row of rows()) {
    if (row.dataset.id === state.selectedId) row.setAttribute("aria-current", "true");
    else row.removeAttribute("aria-current");
  }
};

const renderRows = () => {
  // New buttons replace the old ones, so keep keyboard focus on the same player.
  const focusedId = playerList.contains(document.activeElement)
    ? document.activeElement.dataset.id
    : null;
  const template = byId("row-template").content.firstElementChild;
  playerList.replaceChildren(
    ...state.players.map((player) => {
      const item = template.cloneNode(true);
      const row = item.querySelector(".row");
      const avatar = item.querySelector(".avatar");
      const position = POSITION_NAMES[player.position] ?? player.position;
      row.dataset.id = player.id;
      row.setAttribute(
        "aria-label",
        `${player.name}, ${player.club}, ${position}, rating ${player.rating}`
      );
      avatar.textContent = initials(player.name);
      avatar.classList.add(`tone-${avatarTone(player.id)}`);
      item.querySelector(".row-name").textContent = player.name;
      item.querySelector(".row-sub").textContent = player.club;
      item.querySelector(".row-club").textContent = player.club;
      item.querySelector(".row-pos").textContent = player.position.toUpperCase();
      item.querySelector(".row-rating").textContent = player.rating;
      return item;
    })
  );
  playerList.hidden = state.players.length === 0;
  markSelected();
  // Photos cover the monograms once they load; a player without one keeps the letters.
  fillAvatars(rows(), freshSignal("photos"));
  const focusedRow = focusedId && rows().find((row) => row.dataset.id === focusedId);
  focusedRow?.focus();
};

const renderPager = () => {
  const first = (state.page - 1) * PAGE_SIZE + 1;
  const last = first + state.players.length - 1;
  const noun = state.total === 1 ? "player" : "players";
  setText("summary", state.total ? `${first}–${last} of ${state.total} ${noun}` : "No players");
  setText("page-label", `Page ${state.page} of ${pageCount()}`);
  prevButton.setAttribute("aria-disabled", String(state.page <= 1));
  nextButton.setAttribute("aria-disabled", String(state.page >= pageCount()));
  pager.hidden = false;
};

const showListMessage = (text, action = null) => {
  listMessage.hidden = !text;
  setText("list-message-text", text);
  listAction.hidden = !action;
  listAction.textContent = action?.label ?? "";
  listActionHandler = action?.run ?? null;
};

// keepSelection: refresh rows only (after a save); otherwise the editor follows the new list.
const loadList = async ({ keepSelection = false } = {}) => {
  const signal = freshSignal("list");
  const url = listUrl();
  apiLink.href = url;
  playerList.setAttribute("aria-busy", "true");
  try {
    const result = await api(url, { signal });
    if (signal.aborted) return;
    setConnected(true);
    Object.assign(state, { players: result.players, total: result.total, page: result.page });
    if (state.players.length === 0 && state.page > pageCount()) {
      // The list is now shorter than the page asked for, so show its last page instead.
      state.page = pageCount();
      loadList({ keepSelection });
      return;
    }
    renderRows();
    renderPager();
    if (state.total > 0) {
      showListMessage("");
    } else if (hasFilters()) {
      const action = { label: "Clear filters", run: clearFilters };
      showListMessage("No players match these filters.", action);
    } else {
      showListMessage("No players in this era yet.");
    }
    if (!keepSelection) followList();
  } catch (error) {
    if (signal.aborted) return;
    setConnected(Boolean(error.status));
    state.players = [];
    renderRows();
    pager.hidden = true;
    showListMessage(`Players could not be loaded. ${errorText(error)}`, {
      label: "Try again",
      run: () => loadList(),
    });
    if (!state.selectedId) showPanelMessage("No player selected.");
  } finally {
    if (!signal.aborted) playerList.removeAttribute("aria-busy");
  }
};

// The editor keeps its player while that player is listed, has unsaved edits or fills a phone
// screen. Otherwise it opens the first player shown, or nobody when the list is empty.
const followList = () => {
  if (state.saving || isDirty() || (oneColumn.matches && layout.dataset.view === "editor")) return;
  if (state.players.some((player) => player.id === state.selectedId)) return;
  if (state.players.length > 0) selectPlayer(state.players[0].id);
  else clearSelection();
};

const applyFilters = () => {
  const era = document.querySelector('input[name="era"]:checked')?.value ?? "current";
  if (era !== state.era) {
    // Eras never mix: a refused switch puts the radio back; an accepted one drops the old era's
    // player, rows and pending requests before the new era loads.
    if (
      state.saving ||
      (isDirty() &&
        !window.confirm(
          `You have an unsaved rating change for ${state.detail.name}. Discard it and switch era?`
        ))
    ) {
      for (const input of eraInputs) input.checked = input.value === state.era;
      return;
    }
    clearSelection();
    state.players = [];
    renderRows();
    pager.hidden = true;
    showListMessage("Loading players…");
  }
  clearTimeout(searchTimer);
  state.era = era;
  state.pool = poolSelect.value;
  state.position = positionSelect.value;
  state.q = singleLine(searchInput.value);
  state.page = 1;
  loadList();
};

const clearFilters = () => {
  searchInput.value = "";
  poolSelect.value = "";
  positionSelect.value = "";
  applyFilters();
};

const goToPage = (target) => {
  if (target < 1 || target > pageCount()) return;
  state.page = target;
  loadList();
};

const loadPools = async () => {
  try {
    const { pools } = await api("/api/pools");
    poolSelect.append(...pools.map((pool) => new Option(pool.name, pool.id)));
  } catch (error) {
    console.warn("Categories could not be loaded.", error);
  }
};

// ---- Editor panel ----

const setPanelBusy = (busy) => {
  panel.setAttribute("aria-busy", String(busy));
  editorFields.disabled = busy;
};

const showPanelMessage = (text, canRetry = false) => {
  setPanelBusy(false);
  panelBody.hidden = true;
  panelMessage.hidden = false;
  setText("panel-message-text", text);
  panelRetry.hidden = !canRetry;
};

const setFieldError = (input, message) => {
  setText(`${input.id}-error`, message);
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
};

const setStatus = (message, isError = false) => {
  formStatus.textContent = message;
  formStatus.classList.toggle("is-error", isError);
};

const resetForm = () => {
  ratingInput.value = state.detail.rating;
  reasonInput.value = "";
  setFieldError(ratingInput, "");
  setFieldError(reasonInput, "");
  setStatus("");
};

const isDirty = () =>
  state.detail !== null &&
  (ratingInput.value.trim() !== String(state.detail.rating) || reasonInput.value.trim() !== "");

const renderHistory = (history) => {
  const template = byId("history-template").content.firstElementChild;
  setText("history-heading", history.length ? "Rating history" : "No rating changes yet");
  // The API sends the newest change first.
  byId("history-list").replaceChildren(
    ...history.map((entry) => {
      const item = template.cloneNode(true);
      const time = item.querySelector(".history-time");
      item.querySelector(".history-spoken").textContent =
        `Changed from ${entry.previousRating} to ${entry.rating}`;
      item.querySelector(".history-from").textContent = entry.previousRating;
      item.querySelector(".history-to").textContent = entry.rating;
      item.querySelector(".history-reason").textContent = entry.reason;
      time.dateTime = entry.changedAt;
      time.textContent = formatDate(timeFormat, entry.changedAt);
      return item;
    })
  );
};

// keepDraft leaves the typed rating and reason alone (used to reload after a conflict).
const showDetail = (detail, { keepDraft = false } = {}) => {
  state.detail = detail;
  setText("detail-position", detail.position.toUpperCase());
  setText("detail-era", ERA_NAMES[detail.era] ?? detail.era);
  setText("detail-name", detail.name);
  setText("detail-club", detail.club);
  fillDetailPhoto(detailPhoto, detail, freshSignal("photo"), () => state.detail?.id === detail.id);
  setText("detail-rating", detail.rating);
  setText("detail-original", detail.originalRating);
  setText("detail-basis", detail.ratingBasis);
  setText("detail-note", detail.note);
  byId("detail-note").hidden = !detail.note;
  const source = byId("detail-source");
  source.dateTime = detail.sourceDate;
  source.textContent = formatDate(dayFormat, detail.sourceDate);
  const pools = detail.pools.map((pool) => listItem(pool.name));
  byId("detail-pools").replaceChildren(
    ...(pools.length ? pools : [listItem("Not in any category", "is-empty")])
  );
  renderHistory(detail.history);
  if (!keepDraft) resetForm();
  setPanelBusy(false);
  panelMessage.hidden = true;
  panelBody.hidden = false;
};

const loadDetail = async (id, { keepDraft = false } = {}) => {
  const signal = freshSignal("detail");
  if (!keepDraft) {
    state.detail = null;
    if (panelBody.hidden) showPanelMessage("Loading player…");
    setPanelBusy(true);
  }
  try {
    const detail = await api(`/api/players/${encodeURIComponent(id)}`, { signal });
    if (!signal.aborted) showDetail(detail, { keepDraft });
  } catch (error) {
    if (signal.aborted) return;
    state.detail = null;
    showPanelMessage(`This player could not be loaded. ${errorText(error)}`, true);
  }
};

const clearSelection = () => {
  freshSignal("detail");
  state.selectedId = null;
  state.detail = null;
  markSelected();
  showPanelMessage("No player selected.");
};

// On one-column screens the editor replaces the list after an explicit choice.
const openEditor = () => {
  if (!oneColumn.matches) return;
  layout.dataset.view = "editor";
  window.scrollTo(0, 0);
  byId("back").focus({ preventScroll: true });
};

const closeEditor = () => {
  layout.dataset.view = "list";
  const row = rows().find((item) => item.dataset.id === state.selectedId);
  if (row) {
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  } else {
    window.scrollTo(0, 0);
  }
};

const selectPlayer = (id, { explicit = false } = {}) => {
  if (state.saving) return;
  if (id !== state.selectedId) {
    if (
      isDirty() &&
      !window.confirm(`You have an unsaved rating change for ${state.detail.name}. Discard it?`)
    ) {
      return;
    }
    state.selectedId = id;
    markSelected();
    loadDetail(id);
  }
  if (explicit) openEditor();
};

// Returns the change to send, or null after showing what needs fixing.
const readChange = () => {
  const text = ratingInput.value.trim();
  const rating = /^\d+$/.test(text) ? Number(text) : NaN;
  const reason = singleLine(reasonInput.value);
  let ratingProblem = "";
  if (!(rating >= MIN_RATING && rating <= MAX_RATING)) {
    ratingProblem = `Enter a whole number from ${MIN_RATING} to ${MAX_RATING}.`;
  } else if (rating === state.detail.rating) {
    ratingProblem = `${state.detail.name} is already rated ${rating}.`;
  }
  const reasonProblem = reason ? "" : "Add a short reason for the change.";
  setFieldError(ratingInput, ratingProblem);
  setFieldError(reasonInput, reasonProblem);
  if (ratingProblem) ratingInput.focus();
  else if (reasonProblem) reasonInput.focus();
  return ratingProblem || reasonProblem ? null : { rating, reason };
};

const setSaving = (saving) => {
  state.saving = saving;
  saveButton.setAttribute("aria-disabled", String(saving));
  saveButton.textContent = saving ? "Saving…" : "Save rating";
  ratingInput.readOnly = saving;
  reasonInput.readOnly = saving;
};

const saveRating = async () => {
  if (state.saving || !state.detail) return;
  const change = readChange();
  if (!change) return;
  // Taken from the player on screen; choosing another player is blocked until this finishes.
  const { id, revision } = state.detail;
  setSaving(true);
  setStatus("");
  try {
    const detail = await api(`/api/players/${encodeURIComponent(id)}/rating`, {
      method: "PATCH",
      body: { ...change, revision },
    });
    showDetail(detail);
    setStatus(`Saved. ${detail.name} is now rated ${detail.rating}.`);
    loadList({ keepSelection: true });
  } catch (error) {
    if (error.status !== 409) {
      setStatus(`Not saved. ${errorText(error)}`, true);
      return;
    }
    await loadDetail(id, { keepDraft: true });
    setStatus(
      "This player changed after you opened it. The latest rating is shown above; check it, then save again.",
      true
    );
    loadList({ keepSelection: true });
  } finally {
    setSaving(false);
  }
};

// ---- Review link ----

// A local server started before the review page was added still serves this dashboard from disk
// but answers /review with 404, so the link stays hidden unless the running server has the page.
const checkReviewLink = async () => {
  const link = document.querySelector('a[href="/review"]');
  if (!link) return;
  link.hidden = true;
  try {
    const response = await fetch("/review", { method: "HEAD" });
    link.hidden = !response.ok;
  } catch {
    // The server did not answer, so the link stays hidden.
  }
};

// ---- Events ----

playerList.addEventListener("click", (event) => {
  const row = event.target.closest(".row");
  if (row) selectPlayer(row.dataset.id, { explicit: true });
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (singleLine(searchInput.value) !== state.q) applyFilters();
  }, SEARCH_DELAY_MS);
});

filtersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  applyFilters();
});

for (const control of [poolSelect, positionSelect, ...eraInputs]) {
  control.addEventListener("change", applyFilters);
}

prevButton.addEventListener("click", () => goToPage(state.page - 1));
nextButton.addEventListener("click", () => goToPage(state.page + 1));
listAction.addEventListener("click", () => listActionHandler?.());
byId("back").addEventListener("click", closeEditor);

panelRetry.addEventListener("click", () => {
  if (state.selectedId) loadDetail(state.selectedId);
});

editor.addEventListener("submit", (event) => {
  event.preventDefault();
  saveRating();
});

// The reason is a single line, so Enter saves instead of starting a new line.
reasonInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    editor.requestSubmit();
  }
});

for (const input of [ratingInput, reasonInput]) {
  input.addEventListener("input", () => {
    setFieldError(input, "");
    setStatus("");
  });
}

window.addEventListener("beforeunload", (event) => {
  if (!isDirty()) return;
  event.preventDefault();
  event.returnValue = "";
});

loadPools();
checkReviewLink();
// Reads the controls, so values a browser restores on reload are respected.
applyFilters();
