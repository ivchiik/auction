// Card library: browse the shared collection cards, compare their ratings and edit the Studio
// rating through the JSON API. Plain DOM code with no libraries. Text from the API is only ever
// written with textContent.
//
// Every card shows three ratings side by side:
// - Imported: the rating the card arrived with, its basis and its date. Edits never change it. A
//   card that only discovery pools show is new, so its first score stands in for it.
// - New games: the score new games on the phone use, worked out from the card's graded profile.
//   The card detail carries it as "profile" when the server has one. The grade sandbox under it
//   previews other grades on this page only.
// - Studio: the local rating edited here, with its own history. The phone never reads it.

import { fillAvatars, fillDetailPhoto } from "./photo-view.js";

const PAGE_SIZE = 8;
const MAX_PAGE = 10_000;
const MAX_SEARCH_LENGTH = 80;
const SEARCH_DELAY_MS = 250;
const MIN_RATING = 40;
const MAX_RATING = 99;
const AVATAR_TONES = 5;
// The groups fill rows of at most this many at each width in library.css, fuller rows first and
// every row edge to edge: wide screens, then tablets and most phones, then the narrowest phones.
// Each entry names the CSS property that carries a group's span at that width.
const GROUP_LAYOUTS = [
  ["--span-wide", 6],
  ["--span-medium", 4],
  ["--span-narrow", 3],
];
// Columns in the group grid. Every row size up to six divides it, so each row splits it evenly.
const GROUP_GRID_COLUMNS = 60;
// What each group holds, under the group picker. A group missing here shows no note. The number of
// discovery pools is added from the library itself.
const GROUP_NOTES = {
  food:
    "Dishes and drinks. Their imported ratings are Auction's first editorial grades for flavor, " +
    "texture and originality.",
  ufc:
    "Fighters judged over whole careers. Their imported ratings are Auction's first editorial " +
    "grades for peak, technique and legacy.",
  actors:
    "Actors in drama, comedy and action. Their imported ratings are Auction's first editorial " +
    "grades for performance, range and screen presence.",
  animals:
    "Animals of land, ocean and sky. Their imported ratings are Auction's first editorial " +
    "grades for adaptability, power and agility.",
  characters:
    "Characters from the original casts, also split into heroes and villains by the side their " +
    "source published. Each keeps its cast's imported rating, and one edit reaches the cast and " +
    "its side filter.",
  cars:
    "Cars from the original packs and the Dream Garage remix. A car is one card wherever it " +
    "appears and keeps its source pack's imported rating.",
  songs:
    "Songs from the original packs and the Festival Set remix, each song once, with its source " +
    "pack's imported rating.",
  movies: "Films from the original movie packs, with their imported ratings.",
  nba: "Players from the original NBA packs, with their imported ratings.",
  nfl: "Players from the original NFL packs, with their imported ratings.",
  f1: "Drivers and teams from the original Formula 1 packs, with their imported ratings.",
};
// Position ids that read poorly as written, by group. Keys are lower case without punctuation, so
// "off-road" and "offRoad" both find "offroad". Other positions are capitalized as written.
const POSITION_NAMES = {
  animals: { sea: "Ocean" },
  cars: { sport: "Sports car", hyper: "Hypercar", offroad: "Off-road" },
  songs: { hiphop: "Hip-hop" },
  nba: {
    pg: "Point guard",
    sg: "Shooting guard",
    sf: "Small forward",
    pf: "Power forward",
    c: "Center",
  },
  nfl: {
    qb: "Quarterback",
    rb: "Running back",
    wr: "Wide receiver",
    te: "Tight end",
    def: "Defense",
  },
};
// A character card's position is the side its source published. The list tags these two; the word
// tells the sides apart and the tag's fill only helps (see library.css).
const SIDES = new Set(["hero", "villain"]);
// A side filter's id is its pack's id plus one of these, so "characters-naruto-heroes" lists the
// heroes of "characters-naruto". The pack picker shows each filter under its pack.
const SIDE_PACK_ENDINGS = ["-heroes", "-villains"];
// Where saved ratings go, shown in the top bar and in the strip under the title.
const MODES = {
  practice: { label: "Practice database", text: "Edits last until this server stops." },
  local: { label: "Local database", text: "Edits are saved on this computer." },
  offline: { label: "Server not reachable", text: "Start the local server, then try again." },
  error: { label: "Library unavailable", text: "The server answered without the card library." },
};
// What the card detail's profile can be: missing, sent but unreadable, or ready to show.
const NO_PROFILE = { kind: "none" };
const BAD_PROFILE = { kind: "invalid" };
// Same width as the one-column layout in styles.css.
const oneColumn = window.matchMedia("(max-width: 959px)");
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const countFormat = new Intl.NumberFormat("en-GB");

const byId = (id) => document.getElementById(id);
const layout = byId("layout");
const connection = byId("connection");
const storage = byId("storage");
const apiLink = byId("api-link");
const groupPicker = byId("group-picker");
const groupField = byId("groups");
const groupOptions = byId("group-options");
const groupNote = byId("group-note");
const filtersForm = byId("filters");
const searchInput = byId("search");
const packSelect = byId("pack");
const cardList = byId("cards");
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
const profileBody = byId("profile-body");
const profileEmpty = byId("profile-empty");
const whatIfFields = byId("whatif-fields");
const metricList = byId("profile-metrics");
const resetButton = byId("whatif-reset");
const useButton = byId("whatif-use");
const detailPhoto = byId("detail-photo");

const state = {
  groups: [], // from GET /api/library, in its order; empty until it loads
  practice: false, // true when the server keeps its database in memory
  group: "",
  pack: "",
  q: "",
  page: 1,
  total: 0,
  cards: [],
  selectedId: null,
  detail: null, // the card in the editor; null while loading, so nothing can be saved
  saving: false,
};
// The grade sandbox under New games. Its grades belong to one card and start over whenever another
// card is chosen, so a preview can never reach another card's form.
const whatIf = {
  id: null, // the card the grades belong to
  profile: null, // that card's readable profile, or null when it has none
  grades: [], // the grades on screen, in the profile's order
};
const controllers = { library: null, list: null, detail: null, photos: null, photo: null };
let searchTimer = 0;
let listActionHandler = null;
// A card named in the address (?card=) opens when the first list shows it.
let wantedId = null;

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

// The API takes plain single-line text, so pasted tabs and line breaks become spaces.
const singleLine = (text) => text.replace(/\p{Cc}+/gu, " ").trim();

const formatDate = (format, value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format.format(date);
};

const count = (value, noun) => `${countFormat.format(value)} ${noun}${value === 1 ? "" : "s"}`;

const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const listItem = (text, className = "") =>
  Object.assign(document.createElement("li"), { textContent: text, className });

// Reads a key of a fixed lookup table, never one inherited from Object (such as "constructor").
const lookup = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined);

const isText = (value) => typeof value === "string" && value.trim() !== "";

const isGrade = (value) => Number.isInteger(value) && value >= MIN_RATING && value <= MAX_RATING;

// "94" gives 94; anything else, such as "9" on the way to "94", "9.5" or "100", gives null.
const wholeGrade = (text) => {
  const value = /^\d+$/.test(String(text).trim()) ? Number(text) : NaN;
  return isGrade(value) ? value : null;
};

// Points are kept in hundredths, so 92 × 30% is 2760, shown as 27.60. Grades and weights are whole
// numbers, so every figure on screen is exact.
const hundredths = (value) => `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;

// The rounding new games use: half a point and more rounds up, so 9350 hundredths give 94.
const roundedScore = (total) => Math.floor((total + 50) / 100);

// "3 above imported", "2 below the game score" or "same as imported".
const comparedTo = (value, reference, name) => {
  const delta = value - reference;
  if (delta === 0) return `same as ${name}`;
  return `${countFormat.format(Math.abs(delta))} ${delta > 0 ? "above" : "below"} ${name}`;
};

// "sea" in Animals reads "Ocean" and "offroad" in Cars "Off-road"; "dessert" reads "Dessert".
const positionName = (group, position) => {
  const text = String(position ?? "");
  const key = text.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const named = lookup(lookup(POSITION_NAMES, group) ?? {}, key);
  if (named) return named;
  const words = text.replace(/[-_]+/g, " ").trim();
  return capitalized(words);
};

// "hero" or "villain" for a character card, "" for every other position.
const sideOf = (position) => {
  const key = String(position ?? "").toLowerCase();
  return SIDES.has(key) ? key : "";
};

const currentGroup = () => state.groups.find((group) => group.id === state.group);

const groupName = (id) => state.groups.find((group) => group.id === id)?.name ?? id;

// A discovery pool's id is its group, "-pool-" and its own words, such as "food-pool-street-food".
const isPoolPack = (group, packId) => packId.startsWith(`${group}-pool-`);

// Every imported card is in at least one of its group's own packs. A card that only discovery
// pools show was added with them, so it has a first score instead of an imported rating.
const isAddition = (detail) =>
  detail.packs.length > 0 && detail.packs.every((pack) => isPoolPack(detail.group, pack.id));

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

const reachableMode = () => (state.practice ? "practice" : "local");

const setMode = (mode) => {
  const { label, text } = MODES[mode];
  storage.dataset.mode = mode;
  connection.classList.toggle("is-offline", mode === "offline" || mode === "error");
  setText("connection-label", label);
  setText("storage-label", `${label}.`);
  setText("storage-text", text);
};

// ---- Address ----

// Restores the group, pack, search, page and card from the address, skipping unknown values.
const readAddress = () => {
  const params = new URLSearchParams(window.location.search);
  const group = state.groups.find((item) => item.id === params.get("group")) ?? state.groups[0];
  const pack = params.get("pack");
  const page = Number(params.get("page"));
  state.group = group?.id ?? "";
  state.pack = group?.packs.some((item) => item.id === pack) ? pack : "";
  state.q = singleLine(params.get("q") ?? "").slice(0, MAX_SEARCH_LENGTH);
  state.page = Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
  wantedId = params.get("card");
};

// Keeps the address in step with the list, so a reload reopens the same view.
const writeAddress = () => {
  const params = new URLSearchParams();
  if (state.group && state.group !== state.groups[0]?.id) params.set("group", state.group);
  if (state.pack) params.set("pack", state.pack);
  if (state.q) params.set("q", state.q);
  if (state.page > 1) params.set("page", state.page);
  if (state.selectedId) params.set("card", state.selectedId);
  const query = params.toString();
  try {
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  } catch {
    // Safari limits how often a page may rewrite its address. The page works without it.
  }
};

// ---- Groups and packs ----

const groupInputs = () => Array.from(groupField.querySelectorAll('input[name="group"]'));

// Columns each group spans in rows of at most perRow groups: fuller rows first, every row filled
// edge to edge. Eleven groups in rows of six give a row of six (span 10) and a row of five (span
// 12); in rows of four, two rows of four (span 15) and a row of three (span 20).
const groupSpans = (total, perRow) => {
  const rowCount = Math.max(1, Math.ceil(total / perRow));
  return Array.from({ length: rowCount }).flatMap((_, row) => {
    const size = Math.floor(total / rowCount) + (row < total % rowCount ? 1 : 0);
    return Array.from({ length: size }, () => GROUP_GRID_COLUMNS / size);
  });
};

// The group's note, then how many discovery pools it has, counted from the library itself.
const poolNote = (pools) => {
  if (pools === 0) return "";
  if (pools === 1) return "Its discovery pool draws a themed five-pick draft from these cards.";
  const many = `Its ${countFormat.format(pools)} discovery pools`;
  return `${many} draw themed five-pick drafts from these cards.`;
};

const renderGroupNote = () => {
  const group = currentGroup();
  const pools = group ? group.packs.filter((pack) => isPoolPack(group.id, pack.id)).length : 0;
  const note = [lookup(GROUP_NOTES, state.group) ?? "", poolNote(pools)].filter(Boolean).join(" ");
  groupNote.textContent = note;
  groupNote.hidden = !note;
};

const renderGroups = () => {
  const template = byId("group-template").content.firstElementChild;
  const layouts = GROUP_LAYOUTS.map(([property, perRow]) => [
    property,
    groupSpans(state.groups.length, perRow),
  ]);
  const options = state.groups.map((group, index) => {
    const option = template.cloneNode(true);
    const input = option.querySelector("input");
    // Set through the style object, which the Content Security Policy allows.
    for (const [property, spans] of layouts) option.style.setProperty(property, spans[index]);
    input.value = group.id;
    input.checked = group.id === state.group;
    input.setAttribute("aria-label", `${group.name}, ${count(group.count, "card")}`);
    option.querySelector(".lib-group-name").textContent = group.name;
    option.querySelector(".lib-group-count").textContent = countFormat.format(group.count);
    return option;
  });
  groupOptions.replaceChildren(...options);
  groupPicker.hidden = options.length === 0;
  renderGroupNote();
};

const sideEnding = (id) => SIDE_PACK_ENDINGS.find((ending) => id.endsWith(ending)) ?? "";

// The id of the pack a side filter narrows, or "" for any other pack. One level only, so every
// pack is listed either on its own or under a pack that is.
const filteredPackId = (id, ids) => {
  const ending = sideEnding(id);
  const base = ending ? id.slice(0, -ending.length) : "";
  return base && ids.has(base) && !sideEnding(base) ? base : "";
};

const packOption = (pack) =>
  new Option(`${pack.title} · ${countFormat.format(pack.count)}`, pack.id);

const optionSection = (label, children) => {
  const section = document.createElement("optgroup");
  section.label = label;
  section.append(...children);
  return section;
};

// Packs in the API's order. A pack with side filters becomes a labelled section: the pack itself
// (all its cards), then its filters (heroes, then villains). Every option keeps its full title,
// such as "Naruto · Heroes", so the closed picker still names the pack. Discovery pools follow in
// a section of their own; when a group has them, its plain packs get a section too.
const renderPacks = () => {
  const group = currentGroup();
  const packs = group?.packs ?? [];
  const pools = packs.filter((pack) => isPoolPack(state.group, pack.id));
  const regular = packs.filter((pack) => !isPoolPack(state.group, pack.id));
  const ids = new Set(regular.map((pack) => pack.id));
  const filters = new Map();
  for (const pack of regular) {
    const base = filteredPackId(pack.id, ids);
    if (base) filters.set(base, [...(filters.get(base) ?? []), pack]);
  }
  const entries = regular
    .filter((pack) => !filteredPackId(pack.id, ids))
    .map((pack) =>
      filters.has(pack.id)
        ? optionSection(pack.title, [packOption(pack), ...filters.get(pack.id).map(packOption)])
        : packOption(pack)
    );
  const plain = filters.size > 0 || pools.length === 0 || entries.length === 0;
  packSelect.replaceChildren(
    new Option(`All cards · ${countFormat.format(group?.count ?? 0)}`, ""),
    ...(plain ? entries : [optionSection("Packs", entries)]),
    ...(pools.length > 0 ? [optionSection("Discovery pools", pools.map(packOption))] : [])
  );
  packSelect.value = state.pack;
};

const loadLibrary = async () => {
  const signal = freshSignal("library");
  showListMessage("Loading cards…");
  try {
    const library = await api("/api/library", { signal });
    if (signal.aborted) return;
    state.groups = library.groups;
    state.practice = library.practice === true;
    setMode(reachableMode());
    setText(
      "library-count",
      `${count(library.groups.length, "group")} · ${count(library.total, "card")}`
    );
    readAddress();
    renderGroups();
    renderPacks();
    searchInput.value = state.q;
    searchInput.disabled = false;
    packSelect.disabled = false;
    if (!state.group) {
      showListMessage("The library has no groups yet.");
      showPanelMessage("No card selected.");
      return;
    }
    loadList();
  } catch (error) {
    if (signal.aborted) return;
    setMode(error.status ? "error" : "offline");
    showListMessage(`The card library could not be loaded. ${errorText(error)}`, {
      label: "Try again",
      run: loadLibrary,
    });
    showPanelMessage("No card selected.");
  }
};

// ---- Card list ----

const pageCount = () => Math.max(1, Math.ceil(state.total / PAGE_SIZE));
const hasFilters = () => Boolean(state.pack || state.q);
const rows = () => Array.from(cardList.querySelectorAll(".row"));

const listUrl = () => {
  const params = new URLSearchParams({ group: state.group });
  if (state.pack) params.set("pack", state.pack);
  if (state.q) params.set("q", state.q);
  params.set("page", state.page);
  params.set("pageSize", PAGE_SIZE);
  return `/api/cards?${params}`;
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
  // New buttons replace the old ones, so keep keyboard focus on the same card.
  const focusedId = cardList.contains(document.activeElement)
    ? document.activeElement.dataset.id
    : null;
  const template = byId("row-template").content.firstElementChild;
  cardList.replaceChildren(
    ...state.cards.map((card) => {
      const item = template.cloneNode(true);
      const row = item.querySelector(".row");
      const avatar = item.querySelector(".avatar");
      const position = positionName(card.group, card.position);
      const side = sideOf(card.position);
      row.dataset.id = card.id;
      row.setAttribute(
        "aria-label",
        [card.name, card.subtitle, position, `Studio rating ${card.rating}`]
          .filter(Boolean)
          .join(", ")
      );
      avatar.textContent = initials(card.name);
      avatar.classList.add(`tone-${avatarTone(card.id)}`);
      item.querySelector(".row-name").textContent = card.name;
      item.querySelector(".lib-row-subtitle").textContent = card.subtitle;
      item.querySelector(".row-pos").textContent = position;
      // A hero or villain is tagged in the position column, or before the subtitle where a narrow
      // list hides that column.
      if (side) {
        row.dataset.side = side;
        item.querySelector(".lib-row-side").textContent = position;
      }
      item.querySelector(".row-rating").textContent = card.rating;
      return item;
    })
  );
  cardList.hidden = state.cards.length === 0;
  markSelected();
  // Photos cover the monograms once they load; a card without one keeps the letters.
  fillAvatars(rows(), freshSignal("photos"));
  const focusedRow = focusedId && rows().find((row) => row.dataset.id === focusedId);
  focusedRow?.focus();
};

const renderPager = () => {
  const first = (state.page - 1) * PAGE_SIZE + 1;
  const last = first + state.cards.length - 1;
  setText(
    "summary",
    state.total ? `${first}–${last} of ${count(state.total, "card")}` : "No cards"
  );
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
  cardList.setAttribute("aria-busy", "true");
  try {
    const result = await api(url, { signal });
    if (signal.aborted) return;
    setMode(reachableMode());
    Object.assign(state, { cards: result.cards, total: result.total, page: result.page });
    if (state.cards.length === 0 && state.page > pageCount()) {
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
      showListMessage("No cards match these filters.", {
        label: "Clear filters",
        run: clearFilters,
      });
    } else {
      showListMessage("No cards in this group yet.");
    }
    if (!keepSelection) followList();
    writeAddress();
  } catch (error) {
    if (signal.aborted) return;
    setMode(error.status ? reachableMode() : "offline");
    state.cards = [];
    renderRows();
    pager.hidden = true;
    showListMessage(`Cards could not be loaded. ${errorText(error)}`, {
      label: "Try again",
      run: () => loadList(),
    });
    if (!state.selectedId) showPanelMessage("No card selected.");
  } finally {
    if (!signal.aborted) cardList.removeAttribute("aria-busy");
  }
};

// The editor keeps its card while that card is listed, has unsaved edits or fills a phone screen.
// Otherwise it opens the card named in the address or the first card shown, or nothing.
const followList = () => {
  if (state.saving || isDirty() || (oneColumn.matches && layout.dataset.view === "editor")) return;
  if (state.cards.some((card) => card.id === state.selectedId)) return;
  const next = state.cards.find((card) => card.id === wantedId) ?? state.cards[0];
  wantedId = null;
  if (next) selectCard(next.id);
  else clearSelection();
};

const changeGroup = (group) => {
  if (group === state.group) return;
  // Groups never mix: a refused switch puts the choice back; an accepted one drops the old group's
  // card, rows and pending requests before the new group loads.
  if (
    state.saving ||
    (isDirty() &&
      !window.confirm(
        `You have an unsaved rating change for ${state.detail.name}. Discard it and switch group?`
      ))
  ) {
    for (const input of groupInputs()) input.checked = input.value === state.group;
    return;
  }
  clearTimeout(searchTimer);
  clearSelection();
  Object.assign(state, { group, pack: "", q: singleLine(searchInput.value), page: 1, cards: [] });
  renderGroupNote();
  renderPacks();
  renderRows();
  pager.hidden = true;
  showListMessage("Loading cards…");
  loadList();
};

const applyFilters = () => {
  if (!state.group) return;
  clearTimeout(searchTimer);
  state.pack = packSelect.value;
  state.q = singleLine(searchInput.value);
  state.page = 1;
  loadList();
};

const clearFilters = () => {
  searchInput.value = "";
  packSelect.value = "";
  applyFilters();
};

const goToPage = (target) => {
  if (target < 1 || target > pageCount()) return;
  state.page = target;
  loadList();
};

// ---- Editor panel ----

const setPanelBusy = (busy) => {
  panel.setAttribute("aria-busy", String(busy));
  editorFields.disabled = busy;
  whatIfFields.disabled = busy;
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
  setText("history-heading", history.length ? "Studio rating history" : "No Studio edits yet");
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

// ---- Game profile ----

const isMetric = (metric) =>
  metric !== null &&
  typeof metric === "object" &&
  isText(metric.label) &&
  isGrade(metric.value) &&
  Number.isSafeInteger(metric.weight) &&
  metric.weight > 0 &&
  typeof metric.basis === "string";

const isFact = (fact) =>
  fact !== null && typeof fact === "object" && isText(fact.label) && isText(fact.value);

// The detail's profile in a shape this page can rely on: NO_PROFILE when the server sent none,
// BAD_PROFILE when its grades cannot be read, otherwise the profile with trimmed text.
const readProfile = (profile) => {
  if (profile === undefined || profile === null) return NO_PROFILE;
  const metrics = Array.isArray(profile?.metrics) ? profile.metrics : [];
  if (typeof profile !== "object" || metrics.length === 0 || !metrics.every(isMetric)) {
    return BAD_PROFILE;
  }
  const facts = Array.isArray(profile.facts) ? profile.facts.filter(isFact) : [];
  return {
    kind: "ready",
    role: isText(profile.role) ? profile.role.trim() : "",
    facts: facts.map(({ label, value }) => ({ label: label.trim(), value: value.trim() })),
    metrics: metrics.map(({ label, value, weight, basis }) => ({
      label: label.trim(),
      value,
      weight,
      basis: basis.trim(),
    })),
    // The score new games use. The grades below always show how it adds up.
    rating: isGrade(profile.rating) ? profile.rating : null,
    method: isText(profile.method) ? profile.method.trim() : "",
    source: isText(profile.source) ? profile.source.trim() : "",
  };
};

const bundledGrades = (profile) => profile.metrics.map((metric) => metric.value);

// Grades times weights, added up in hundredths of a point.
const weightedTotal = (grades, metrics) =>
  metrics.reduce((sum, metric, index) => sum + grades[index] * metric.weight, 0);

// The score new games use for this card, or null when the server sent no readable profile.
const gameScore = (profile) => {
  if (profile.kind !== "ready") return null;
  return profile.rating ?? roundedScore(weightedTotal(bundledGrades(profile), profile.metrics));
};

const sameGrades = (a, b) =>
  a !== null &&
  b.kind === "ready" &&
  a.metrics.length === b.metrics.length &&
  a.metrics.every(
    (metric, index) =>
      metric.label === b.metrics[index].label &&
      metric.value === b.metrics[index].value &&
      metric.weight === b.metrics[index].weight
  );

// The sandbox starts from the bundled grades of the card on screen.
const startWhatIf = (id, profile) => {
  whatIf.id = id;
  whatIf.profile = profile.kind === "ready" ? profile : null;
  whatIf.grades = whatIf.profile ? bundledGrades(whatIf.profile) : [];
  setText("whatif-status", "");
};

const forgetWhatIf = () => {
  whatIf.id = null;
};

const isPreview = () =>
  whatIf.profile !== null &&
  whatIf.grades.some((grade, index) => grade !== whatIf.profile.metrics[index].value);

const previewScore = () => roundedScore(weightedTotal(whatIf.grades, whatIf.profile.metrics));

const RESET_STATUS = "Back to the game's grades.";

// Read aloud through the status line after a grade changes.
const previewStatus = () => {
  if (!isPreview()) return RESET_STATUS;
  const score = previewScore();
  const change = comparedTo(score, gameScore(whatIf.profile), "the game score");
  return `Preview ${score}, ${change}. Nothing is saved.`;
};

// The copy button puts the preview in the Studio form, which still needs a reason to save. It
// stays off while a card loads or saves, and when the Studio rating already has that value.
const renderUseButton = () => {
  const studio = state.detail?.rating;
  const score = whatIf.profile ? previewScore() : null;
  const isCurrent = score !== null && score === studio;
  const blocked =
    score === null || !state.detail || state.saving || whatIf.id !== state.detail.id || isCurrent;
  useButton.setAttribute("aria-disabled", String(blocked));
  if (score === null) useButton.textContent = "Copy to the Studio form";
  else if (isCurrent) useButton.textContent = `Studio rating is already ${score}`;
  else useButton.textContent = `Copy ${score} to the Studio form`;
};

// Points, totals and buttons for the grades on screen. Status text changes only when asked, so a
// slider drag is read out once, when it ends.
const updateWhatIf = ({ status } = {}) => {
  const { profile, grades } = whatIf;
  if (!profile) return;
  const changed = isPreview();
  const total = weightedTotal(grades, profile.metrics);
  const bundled = weightedTotal(bundledGrades(profile), profile.metrics);
  for (const item of metricList.children) {
    const index = Number(item.dataset.index);
    const metric = profile.metrics[index];
    const differs = grades[index] !== metric.value;
    item.toggleAttribute("data-changed", differs);
    item.querySelector(".lib-points-value").textContent = hundredths(grades[index] * metric.weight);
    item.querySelector(".lib-metric-was").textContent = differs ? `Was ${metric.value}.` : "";
  }
  whatIfFields.dataset.state = changed ? "preview" : "bundled";
  setText("total-label", changed ? "Preview total" : "Weighted total");
  setText("whatif-total", hundredths(total));
  setText("total-was", changed ? `was ${hundredths(bundled)}` : "");
  setText("score-label", changed ? "Preview score" : "Game score");
  setText("whatif-score", roundedScore(total));
  setText("score-was", changed ? `was ${roundedScore(bundled)}` : "");
  resetButton.setAttribute("aria-disabled", String(!changed));
  renderUseButton();
  if (status !== undefined) setText("whatif-status", status);
};

// Puts the sandbox grades back into both controls of every row.
const syncControls = () => {
  for (const item of metricList.children) {
    const grade = String(whatIf.grades[Number(item.dataset.index)]);
    const number = item.querySelector(".lib-grade");
    number.value = grade;
    number.removeAttribute("aria-invalid");
    item.querySelector(".lib-grade-range").value = grade;
  }
};

const renderMetrics = () => {
  const template = byId("metric-template").content.firstElementChild;
  metricList.replaceChildren(
    ...whatIf.profile.metrics.map((metric, index) => {
      const item = template.cloneNode(true);
      const basis = item.querySelector(".lib-metric-basis");
      item.dataset.index = String(index);
      basis.id = `metric-basis-${index}`;
      item.querySelector(".lib-metric-name").textContent = metric.label;
      item.querySelector(".lib-weight-value").textContent = `${metric.weight}%`;
      item.querySelector(".lib-basis-text").textContent = metric.basis;
      for (const input of item.querySelectorAll("input")) {
        input.value = String(whatIf.grades[index]);
        input.setAttribute("aria-label", `${metric.label} grade`);
        input.setAttribute("aria-describedby", basis.id);
      }
      return item;
    })
  );
};

const factItem = ({ label, value }) => {
  const item = make("div");
  item.append(make("dt", "", label), make("dd", "", value));
  return item;
};

// Lines that only show if the profile disagrees with itself; the core checks profiles, so these
// should never appear.
const profileWarning = (profile) => {
  const weights = profile.metrics.reduce((sum, metric) => sum + metric.weight, 0);
  const rounded = roundedScore(weightedTotal(bundledGrades(profile), profile.metrics));
  const problems = [];
  if (weights !== 100) problems.push(`These weights add up to ${weights}%, not 100%.`);
  if (profile.rating !== null && profile.rating !== rounded) {
    problems.push(`The bundled score is ${profile.rating}, but these grades round to ${rounded}.`);
  }
  return problems.join(" ");
};

const renderProfile = (detail, profile) => {
  const ready = profile.kind === "ready";
  profileBody.hidden = !ready;
  profileEmpty.hidden = ready;
  if (!ready) {
    profileEmpty.textContent =
      profile.kind === "invalid"
        ? "This card's game profile could not be read, so there is nothing to show or preview."
        : "This server sent no game profile for this card, so there is nothing to show or preview.";
    metricList.replaceChildren();
    return;
  }
  setText("profile-role", profile.role);
  byId("profile-role").parentElement.hidden = !profile.role;
  byId("profile-facts").replaceChildren(...profile.facts.map(factItem));
  renderMetrics();
  updateWhatIf();
  setText("method-title", `How ${groupName(detail.group)} is scored.`);
  setText("profile-method", profile.method);
  byId("profile-method").parentElement.hidden = !profile.method;
  setText("profile-source", profile.source);
  byId("profile-source").parentElement.hidden = !profile.source;
  const warning = profileWarning(profile);
  setText("profile-warning", warning);
  byId("profile-warning").hidden = !warning;
};

// ---- Ratings side by side ----

// One or two sentences on how the Studio rating relates to the imported one, then which score new
// games use. A new card has its first score instead of an imported rating.
const explain = ({ rating, originalRating, history }, game, isNew) => {
  const origin = isNew ? "its first score" : "the imported rating";
  let studio;
  if (history.length === 0) {
    studio = `Not edited yet, so the Studio rating is ${origin}.`;
  } else {
    const edits = count(history.length, "saved edit");
    studio =
      rating === originalRating
        ? `Back to ${origin} after ${edits}.`
        : `Changed by ${edits}. ${capitalized(origin)} stays as it was.`;
  }
  if (game === null) return studio;
  const games =
    game === rating
      ? `New games score it ${game} too.`
      : `New games score it ${game} instead, from the grades below.`;
  return `${studio} ${games}`;
};

const renderScores = (detail, profile, isNew) => {
  const game = gameScore(profile);
  const gameValue = byId("detail-game");
  setText("original-label", isNew ? "First score" : "Imported");
  setText("detail-original", detail.originalRating);
  setText("original-note", formatDate(dayFormat, detail.sourceDate));
  if (game === null) {
    const dash = make("span", "", "–");
    dash.setAttribute("aria-hidden", "true");
    gameValue.replaceChildren(dash, make("span", "visually-hidden", "None"));
    setText("game-note", profile.kind === "invalid" ? "Profile unreadable" : "No profile sent");
  } else {
    gameValue.textContent = game;
    const reference = isNew ? "first score" : "imported";
    setText("game-note", capitalized(comparedTo(game, detail.originalRating, reference)));
  }
  setText("detail-current", detail.rating);
  setText(
    "current-note",
    detail.history.length ? count(detail.history.length, "saved edit") : "Not edited"
  );
  setText("detail-explain", explain(detail, game, isNew));
};

// ---- Packs and saving ----

const poolCount = (detail) =>
  detail.packs.filter((pack) => isPoolPack(detail.group, pack.id)).length;

// Where one save shows: "the pack", "both packs", "all 3 packs", "2 packs and 3 discovery pools".
const reachText = (packs, pools) => {
  const several = (value, noun) => {
    if (value === 1) return `the ${noun}`;
    return value === 2 ? `both ${noun}s` : `all ${countFormat.format(value)} ${noun}s`;
  };
  if (pools === 0) return several(packs, "pack");
  if (packs === 0) return several(pools, "discovery pool");
  return `${count(packs, "pack")} and ${count(pools, "discovery pool")}`;
};

// "In 2 packs", "In 1 discovery pool" or "In 2 packs and 3 discovery pools".
const membershipTitle = (packs, pools) => {
  const parts = [];
  if (packs > 0 || pools === 0) parts.push(count(packs, "pack"));
  if (pools > 0) parts.push(count(pools, "discovery pool"));
  return `In ${parts.join(" and ")}`;
};

// A discovery pool carries a tag after its title, so the list tells it from a pack in words.
const packItem = (group, pack) => {
  const item = listItem(pack.title);
  if (isPoolPack(group, pack.id)) item.append(" ", make("span", "lib-pool-tag", "Discovery pool"));
  return item;
};

// Every pack that lists a card shares its one Studio rating, so a save reaches all of them.
const renderFormNote = () => {
  const detail = state.detail;
  const pools = detail ? poolCount(detail) : 0;
  const packs = (detail?.packs.length ?? 0) - pools;
  const where = state.practice ? "the practice database" : "the local database";
  const reach = packs + pools > 0 ? ` to ${reachText(packs, pools)} below,` : "";
  setText("form-note", `Saves${reach} in ${where}. The phone keeps its game score.`);
};

// keepDraft leaves the typed rating and reason alone (used to reload after a conflict).
const showDetail = (detail, { keepDraft = false } = {}) => {
  state.detail = detail;
  const profile = readProfile(detail.profile);
  const isNew = isAddition(detail);
  const pools = poolCount(detail);
  setText("detail-group", groupName(detail.group));
  setText("detail-position", positionName(detail.group, detail.position));
  setText("detail-name", detail.name);
  setText("detail-subtitle", detail.subtitle);
  fillDetailPhoto(detailPhoto, detail, freshSignal("photo"), () => state.detail?.id === detail.id);
  setText("detail-rating", detail.rating);
  setText("detail-note", detail.note);
  byId("detail-note").hidden = !detail.note;
  renderScores(detail, profile, isNew);
  setText("imported-title", isNew ? "First score" : "Imported");
  setText("basis-label", isNew ? "Score basis" : "Rating basis");
  setText("source-label", isNew ? "Graded" : "Source date");
  setText("detail-basis", detail.ratingBasis);
  const source = byId("detail-source");
  source.dateTime = detail.sourceDate;
  source.textContent = formatDate(dayFormat, detail.sourceDate);
  setText("packs-title", membershipTitle(detail.packs.length - pools, pools));
  const packs = detail.packs.map((pack) => packItem(detail.group, pack));
  byId("detail-packs").replaceChildren(
    ...(packs.length ? packs : [listItem("Not in any pack", "is-empty")])
  );
  setText("detail-id", detail.id);
  // A save or a reload of the same card keeps the sandbox grades; anything else starts over.
  if (whatIf.id !== detail.id || !sameGrades(whatIf.profile, profile)) {
    startWhatIf(detail.id, profile);
  }
  renderProfile(detail, profile);
  renderFormNote();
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
    renderUseButton();
    if (panelBody.hidden) showPanelMessage("Loading card…");
    setPanelBusy(true);
  }
  try {
    const detail = await api(`/api/cards/${encodeURIComponent(id)}`, { signal });
    if (signal.aborted) return;
    setMode(reachableMode());
    showDetail(detail, { keepDraft });
  } catch (error) {
    if (signal.aborted) return;
    if (!error.status) setMode("offline");
    state.detail = null;
    showPanelMessage(`This card could not be loaded. ${errorText(error)}`, true);
  }
};

const clearSelection = () => {
  freshSignal("detail");
  state.selectedId = null;
  state.detail = null;
  forgetWhatIf();
  markSelected();
  showPanelMessage("No card selected.");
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

const selectCard = (id, { explicit = false } = {}) => {
  if (state.saving) return;
  if (id !== state.selectedId) {
    if (
      isDirty() &&
      !window.confirm(`You have an unsaved rating change for ${state.detail.name}. Discard it?`)
    ) {
      return;
    }
    state.selectedId = id;
    forgetWhatIf();
    markSelected();
    loadDetail(id);
    writeAddress();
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
    ratingProblem = `${state.detail.name} already has a Studio rating of ${rating}.`;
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
  renderUseButton();
};

const saveRating = async () => {
  if (state.saving || !state.detail) return;
  const change = readChange();
  if (!change) return;
  // Taken from the card on screen; choosing another card is blocked until this finishes.
  const { id, revision } = state.detail;
  setSaving(true);
  setStatus("");
  try {
    const detail = await api(`/api/cards/${encodeURIComponent(id)}/rating`, {
      method: "PATCH",
      body: { ...change, revision },
    });
    setMode(reachableMode());
    showDetail(detail);
    const pools = poolCount(detail);
    const packs = detail.packs.length - pools;
    const reach = packs + pools > 1 ? ` in ${reachText(packs, pools)}` : "";
    setStatus(`Saved. ${detail.name} now has a Studio rating of ${detail.rating}${reach}.`);
    loadList({ keepSelection: true });
  } catch (error) {
    if (!error.status) setMode("offline");
    if (error.status !== 409) {
      setStatus(`Not saved. ${errorText(error)}`, true);
      return;
    }
    await loadDetail(id, { keepDraft: true });
    setStatus(
      "This card changed after you opened it. The latest rating is shown above; check it, then save again.",
      true
    );
    loadList({ keepSelection: true });
  } finally {
    setSaving(false);
  }
};

// ---- Grade sandbox ----

// The row of a grade control, with its place in the profile, or null outside the sandbox.
const metricOf = (input) => {
  const item = input.closest(".lib-metric");
  if (!item || !whatIf.profile || whatIf.id !== state.detail?.id) return null;
  return { item, index: Number(item.dataset.index) };
};

// announce reads the result out, but only when the grade really moved.
const setGrade = (index, grade, { announce }) => {
  const moved = whatIf.grades[index] !== grade;
  whatIf.grades[index] = grade;
  updateWhatIf(announce && moved ? { status: previewStatus() } : {});
};

// Copies the preview into the Studio form without saving: the reason is still needed, and the
// usual save checks still apply.
const usePreview = () => {
  if (useButton.getAttribute("aria-disabled") === "true") return;
  if (!state.detail || state.saving || !whatIf.profile || whatIf.id !== state.detail.id) return;
  const score = previewScore();
  if (score === state.detail.rating) return;
  ratingInput.value = String(score);
  setFieldError(ratingInput, "");
  setStatus(`${score} is in the form, not saved yet. Add a reason, then save.`);
  reasonInput.focus();
};

metricList.addEventListener("input", (event) => {
  const found = metricOf(event.target);
  if (!found) return;
  const { item, index } = found;
  const number = item.querySelector(".lib-grade");
  if (event.target === number) {
    // Typing passes through values such as "9" on the way to "94". Only a whole grade from 40 to
    // 99 counts; meanwhile the field is marked and the last good grade stays in use.
    const grade = wholeGrade(number.value);
    if (grade === null) {
      number.setAttribute("aria-invalid", "true");
      return;
    }
    number.removeAttribute("aria-invalid");
    item.querySelector(".lib-grade-range").value = String(grade);
    setGrade(index, grade, { announce: true });
    return;
  }
  const grade = wholeGrade(event.target.value);
  if (grade === null) return;
  number.value = String(grade);
  number.removeAttribute("aria-invalid");
  // A drag sends many of these; its result is read out once, on change.
  setGrade(index, grade, { announce: false });
});

metricList.addEventListener("change", (event) => {
  const found = metricOf(event.target);
  if (!found) return;
  const { item, index } = found;
  if (event.target.classList.contains("lib-grade-range")) {
    setText("whatif-status", previewStatus());
    return;
  }
  // Leaving a grade that is not a whole number from 40 to 99 puts the last good one back.
  const number = item.querySelector(".lib-grade");
  number.value = String(whatIf.grades[index]);
  number.removeAttribute("aria-invalid");
});

resetButton.addEventListener("click", () => {
  if (resetButton.getAttribute("aria-disabled") === "true" || !whatIf.profile) return;
  whatIf.grades = bundledGrades(whatIf.profile);
  syncControls();
  updateWhatIf({ status: RESET_STATUS });
});

useButton.addEventListener("click", usePreview);

// ---- Events ----

groupField.addEventListener("change", (event) => changeGroup(event.target.value));

cardList.addEventListener("click", (event) => {
  const row = event.target.closest(".row");
  if (row) selectCard(row.dataset.id, { explicit: true });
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

packSelect.addEventListener("change", applyFilters);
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

loadLibrary();
