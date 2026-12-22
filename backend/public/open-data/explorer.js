// Auction Open Data explorer: browse the local, read-only API by category, pack or pool, search
// and category filters, read one record in full and copy the exact request behind the view.
// Plain DOM code with no libraries. Every request and address comes from client.mjs, and text
// from the API is only ever written with textContent.
//
// The view lives in the address after "#", so a reload or a shared local link opens the same
// list and record. Only the newest list request may draw, and each new one cancels the last. The
// record on show always comes from the current page of that list, never from a separate request.

import { createClient, OpenDataError } from "./client.mjs";

const SEARCH_DELAY_MS = 250;
const COPY_MESSAGE_MS = 2_500;
const DEFAULT_CATEGORY = "food";
const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [20, 50, 100];
const MAX_PAGE = 10_000;
const MAX_VALUE_LENGTH = 120;
const MAX_SUGGESTIONS = 400;
const ALL = "all";
const NARROW_SCREEN = "(max-width: 759px)";
const START_COMMAND = "npm --prefix backend run open-data";
const DETAIL_PLACEHOLDER =
  "Choose a record to see its exact ID, packs, facts, scores and photo credit.";

/** Filters that belong to one category, in the order they are shown and sent. */
const CATEGORY_FILTERS = {
  football: [
    { name: "club", label: "Club", kind: "text", placeholder: "Full club name" },
    {
      name: "era",
      label: "Era",
      kind: "select",
      options: [
        ["current", "Current"],
        ["alltime", "All-time"],
      ],
    },
  ],
  food: [
    {
      name: "country",
      label: "Country",
      kind: "text",
      placeholder: "A word of the origin",
      maxLength: 80,
    },
    {
      name: "type",
      label: "Menu type",
      kind: "select",
      options: [
        ["breakfast", "Breakfast"],
        ["starter", "Starter"],
        ["soup", "Soup"],
        ["main", "Main"],
        ["side", "Side"],
        ["dessert", "Dessert"],
        ["drink", "Drink"],
      ],
    },
  ],
  cars: [{ name: "brand", label: "Brand", kind: "text", placeholder: "Brand name" }],
  ufc: [{ name: "division", label: "Division", kind: "text", placeholder: "Exact division" }],
  animals: [
    {
      name: "habitat",
      label: "Habitat",
      kind: "select",
      options: [
        ["land", "Land"],
        ["sky", "Sky"],
        ["sea", "Sea and ocean"],
      ],
    },
  ],
  movies: [
    {
      name: "genre",
      label: "Genre",
      kind: "select",
      options: [
        ["horror", "Horror"],
        ["action", "Action"],
        ["scifi", "Science fiction"],
        ["comedy", "Comedy"],
      ],
    },
  ],
};

const factValues = (item, label) =>
  item.facts.filter((fact) => fact.label === label).map((fact) => fact.value);

/** Suggestions for the text filters, collected from records the API has returned. */
const SUGGESTIONS = {
  position: (item) => [item.position],
  club: (item) => (item.club ?? "").split("/"),
  brand: (item) => [item.subtitle.split(" · ")[0]],
  division: (item) => factValues(item, "Division"),
  country: (item) => factValues(item, "Origin"),
};

const client = createClient(new URL("/api/v1", window.location.origin).href);
const numbers = new Intl.NumberFormat("en");
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const state = {
  category: DEFAULT_CATEGORY,
  /** Filter name -> trimmed value; empty filters are absent. */
  filters: {},
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  selectedId: null,
};
let directory = null;
let lastList = null;
let listController = null;
/** The record the detail pane shows, so an unchanged one is not drawn again. */
let shownItem = null;
let searchTimer = 0;
/** "food:type" -> the values seen for that filter. */
const suggestions = new Map();
const copyTimers = new Map();

// ---- Small helpers ----

const $ = (id) => document.getElementById(id);

const el = (tag, className = null, text = null) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
};

const option = (value, text = null) => {
  const node = el("option", null, text);
  node.value = value;
  return node;
};

const count = (value) => numbers.format(value);
const plural = (value, one, many) => `${count(value)} ${value === 1 ? one : many}`;
const isNarrow = () => window.matchMedia(NARROW_SCREEN).matches;

const categoryName = (id) =>
  directory?.categories.find((category) => category.id === id)?.name ?? id;

/** Food lists its menu position as "type"; every other category calls it "position". */
const roleFilter = (category) => (category === "food" ? "type" : "position");

const filterNames = (category) => [
  "q",
  "membership",
  ...(category === "food" ? [] : ["position"]),
  ...(CATEGORY_FILTERS[category] ?? []).map(({ name }) => name),
];

const isAllowedValue = (category, name, value) => {
  const filter = (CATEGORY_FILTERS[category] ?? []).find((entry) => entry.name === name);
  return filter?.kind !== "select" || filter.options.some(([choice]) => choice === value);
};

/** The filters of the view, without pages, for downloads. */
const currentFilters = () => {
  const filters = { category: state.category === ALL ? null : state.category };
  for (const name of filterNames(state.category)) {
    if (state.filters[name]) filters[name] = state.filters[name];
  }
  return filters;
};

/** The filters of the view with its page, leaving out the API's defaults. */
const pagedFilters = () => ({
  ...currentFilters(),
  ...(state.page > 1 ? { page: state.page } : {}),
  ...(state.pageSize !== DEFAULT_PAGE_SIZE ? { pageSize: state.pageSize } : {}),
});

const errorMessage = (error) => {
  if (error instanceof OpenDataError) {
    return error.status === 0
      ? `The local API is not answering. Start it with ${START_COMMAND}, then try again.`
      : error.message;
  }
  console.error(error);
  return "Something went wrong in the explorer. Reload the page to try again.";
};

// ---- The view in the address ----

const writeHash = () => {
  const params = new URLSearchParams({ category: state.category });
  for (const [name, value] of Object.entries(currentFilters())) {
    if (name !== "category") params.set(name, value);
  }
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== DEFAULT_PAGE_SIZE) params.set("pageSize", String(state.pageSize));
  if (state.selectedId) params.set("record", state.selectedId);
  const hash = `#${params}`;
  if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
};

const readHash = () => {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const category = params.get("category");
  const known = category === ALL || directory.categories.some((entry) => entry.id === category);
  const fallback = directory.categories.some((entry) => entry.id === DEFAULT_CATEGORY)
    ? DEFAULT_CATEGORY
    : ALL;
  state.category = known ? category : fallback;
  state.filters = {};
  for (const name of filterNames(state.category)) {
    const value = (params.get(name) ?? "").trim().slice(0, MAX_VALUE_LENGTH);
    if (value && isAllowedValue(state.category, name, value)) state.filters[name] = value;
  }
  const page = Number(params.get("page"));
  state.page = Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
  const pageSize = Number(params.get("pageSize"));
  state.pageSize = PAGE_SIZES.includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE;
  state.selectedId = params.get("record") || null;
};

/** The request bar, its links and the address all follow the current view. */
const syncQuery = () => {
  const url = client.listUrl(pagedFilters());
  $("query-url").textContent = url;
  $("open-json").href = url;
  $("download-csv").href = client.exportUrl(currentFilters(), "csv");
  $("download-json").href = client.exportUrl(currentFilters(), "json");
  writeHash();
};

// ---- Controls ----

const renderCategories = () => {
  const entries = [
    { id: ALL, name: "All categories", count: directory.total },
    ...directory.categories,
  ];
  $("category-list").replaceChildren(
    ...entries.map((entry) => {
      const label = el("label", "category");
      const input = el("input");
      input.type = "radio";
      input.name = "category";
      input.value = entry.id;
      input.checked = entry.id === state.category;
      input.setAttribute(
        "aria-label",
        `${entry.name}, ${plural(entry.count, "record", "records")}`
      );
      const body = el("span", "category-body");
      body.append(el("span", null, entry.name), el("span", "category-count", count(entry.count)));
      label.append(input, body);
      return label;
    })
  );
};

const membershipOptions = (memberships) => {
  const names = new Map();
  for (const { name } of memberships) names.set(name, (names.get(name) ?? 0) + 1);
  return memberships.map(({ id, name, count: size }) =>
    option(
      id,
      names.get(name) > 1 ? `${name} (${id}) · ${count(size)}` : `${name} · ${count(size)}`
    )
  );
};

const renderMemberships = () => {
  const select = $("membership");
  const children = [option("", "All packs and pools")];
  for (const category of directory.categories) {
    if (category.memberships.length === 0) continue;
    if (state.category === ALL) {
      const group = el("optgroup");
      group.label = category.name;
      group.append(...membershipOptions(category.memberships));
      children.push(group);
    } else if (category.id === state.category) {
      children.push(...membershipOptions(category.memberships));
    }
  }
  select.replaceChildren(...children);
  const wanted = state.filters.membership ?? "";
  select.value = wanted;
  // An id from the address that this list does not offer stays visible, so the view is honest.
  if (select.value !== wanted) {
    select.append(option(wanted, wanted));
    select.value = wanted;
  }
};

const renderCategoryFilters = () => {
  const fields = (CATEGORY_FILTERS[state.category] ?? []).map((filter) => {
    const field = el("div", "field");
    const id = `filter-${filter.name}`;
    const label = el("label", null, filter.label);
    label.htmlFor = id;
    let control;
    if (filter.kind === "select") {
      control = el("select");
      control.append(
        option("", `Any ${filter.label.toLowerCase()}`),
        ...filter.options.map(([value, text]) => option(value, text))
      );
      field.append(label, control);
    } else {
      control = el("input");
      control.type = "text";
      control.maxLength = filter.maxLength ?? MAX_VALUE_LENGTH;
      control.autocomplete = "off";
      control.spellcheck = false;
      control.placeholder = filter.placeholder;
      control.setAttribute("list", `suggest-${filter.name}`);
      const list = el("datalist");
      list.id = `suggest-${filter.name}`;
      field.append(label, control, list);
    }
    control.id = id;
    control.name = filter.name;
    control.value = state.filters[filter.name] ?? "";
    return field;
  });
  $("category-filters").replaceChildren(...fields);
};

const renderSuggestions = () => {
  for (const name of Object.keys(SUGGESTIONS)) {
    const list = $(`suggest-${name}`);
    if (!list) continue;
    const values = new Set();
    for (const [key, seen] of suggestions) {
      const [category, filter] = key.split(":");
      if (filter === name && (state.category === ALL || category === state.category)) {
        for (const value of seen) values.add(value);
      }
    }
    list.replaceChildren(...[...values].sort(collator.compare).map((value) => option(value)));
  }
};

const rememberSuggestions = (items) => {
  for (const item of items) {
    for (const [name, pick] of Object.entries(SUGGESTIONS)) {
      const key = `${item.category}:${name}`;
      const seen = suggestions.get(key) ?? new Set();
      suggestions.set(key, seen);
      for (const value of pick(item)) {
        const text = value.trim();
        if (text && seen.size < MAX_SUGGESTIONS) seen.add(text);
      }
    }
  }
  renderSuggestions();
};

const renderControls = () => {
  for (const input of $("category-list").querySelectorAll("input")) {
    input.checked = input.value === state.category;
  }
  $("search").value = state.filters.q ?? "";
  $("position").value = state.filters.position ?? "";
  $("position-field").hidden = state.category === "food";
  $("page-size").value = String(state.pageSize);
  renderMemberships();
  renderCategoryFilters();
  renderSuggestions();
  syncQuery();
};

// ---- Results ----

const setBusy = (busy) => {
  const list = $("results-list");
  list.setAttribute("aria-busy", String(busy));
  list.inert = busy;
  if (busy) $("results-summary").textContent = "Loading records…";
};

const showListError = (error) => {
  lastList = null;
  $("results-list").replaceChildren();
  $("results-empty").hidden = true;
  $("pager").hidden = true;
  $("results-summary").textContent = "The request failed.";
  $("results-error-text").textContent = errorMessage(error);
  $("results-error").hidden = false;
};

const renderResult = (item) => {
  const button = el("button", "result");
  button.type = "button";
  button.dataset.id = item.id;
  if (item.id === state.selectedId) button.setAttribute("aria-current", "true");
  const meta = [state.category === ALL ? categoryName(item.category) : "", item.subtitle]
    .filter(Boolean)
    .join(" · ");
  button.append(
    el("span", "result-name", item.name),
    el("span", "result-meta", meta || item.id),
    el("span", "result-tag", item.position)
  );
  button.setAttribute(
    "aria-label",
    [item.name, meta, `role ${item.position}`].filter(Boolean).join(", ")
  );
  const row = el("li");
  row.append(button);
  return row;
};

const renderResults = (result) => {
  lastList = result;
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const first = (result.page - 1) * result.pageSize + 1;
  const last = first + result.items.length - 1;
  $("results-error").hidden = true;
  $("results-list").replaceChildren(...result.items.map(renderResult));
  $("results-empty").hidden = result.total !== 0;
  $("pager").hidden = result.total === 0;
  $("results-summary").textContent =
    result.total === 0
      ? "No matches."
      : `${plural(result.total, "record", "records")} · showing ${count(first)}–${count(last)}`;
  $("page-status").textContent = `Page ${count(result.page)} of ${count(pages)}`;
  $("prev-page").disabled = result.page <= 1;
  $("next-page").disabled = result.page >= pages;
};

const markSelected = () => {
  for (const button of $("results-list").querySelectorAll("button.result")) {
    if (button.dataset.id === state.selectedId) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
};

const loadList = async ({ focusResults = false } = {}) => {
  window.clearTimeout(searchTimer);
  listController?.abort();
  const controller = new AbortController();
  listController = controller;
  setBusy(true);
  try {
    const result = await client.list(pagedFilters(), { signal: controller.signal });
    if (controller !== listController) return;
    const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
    if (result.page > pages) {
      // An old address past the last page: show the last page instead.
      state.page = pages;
      syncQuery();
      loadList({ focusResults });
      return;
    }
    // Keep the chosen record if this page has it, else choose the first row. Only a click on a
    // row moves focus or scrolls to the record.
    const chosen =
      result.items.find((item) => item.id === state.selectedId) ?? result.items[0] ?? null;
    state.selectedId = chosen?.id ?? null;
    renderResults(result);
    showDetail(chosen);
    writeHash();
    rememberSuggestions(result.items);
    if (focusResults) $("results-heading").focus();
  } catch (error) {
    if (controller !== listController || error?.name === "AbortError") return;
    showListError(error);
    state.selectedId = null;
    showDetail(null);
    writeHash();
  } finally {
    if (controller === listController) {
      listController = null;
      setBusy(false);
    }
  }
};

// ---- Record detail ----

const section = (title, ...children) => {
  const node = el("section", "detail-section");
  node.append(el("h3", "kicker", title), ...children);
  return node;
};

/** A definition list from [label, value, isCode] rows, showing null and empty values as such. */
const factList = (rows) => {
  const list = el("dl", "facts");
  for (const [label, value, isCode = false] of rows) {
    const detail = el("dd");
    if (value === null) detail.append(el("code", null, "null"));
    else if (value === "") detail.append(el("span", "muted", "none"));
    else if (isCode) detail.append(el("code", null, value));
    else detail.textContent = String(value);
    list.append(el("dt", null, label), detail);
  }
  return list;
};

const scoreCell = (label, value, field) => {
  const cell = el("div", value === null ? "score score-null" : "score");
  const note = el("dd", "score-note");
  note.append(el("code", null, field));
  cell.append(el("dt", null, label), el("dd", "score-value", value ?? "null"), note);
  return cell;
};

const filterButton = (item, name, value) => {
  const button = el("button", "button button-small");
  button.type = "button";
  button.dataset.category = item.category;
  button.dataset.filterName = name;
  button.dataset.filterValue = value;
  button.append(el("code", null, `${name}=${value}`));
  button.setAttribute(
    "aria-label",
    `Show ${categoryName(item.category)} records with ${name} ${value}`
  );
  return button;
};

const quickFilters = (item) => {
  const filters = [[roleFilter(item.category), item.position]];
  if (item.category === "football") {
    for (const club of (item.club ?? "").split("/")) filters.push(["club", club.trim()]);
    if (item.era) filters.push(["era", item.era]);
  }
  if (item.category === "cars") filters.push(["brand", item.subtitle.split(" · ")[0].trim()]);
  if (item.category === "ufc") {
    for (const division of factValues(item, "Division")) filters.push(["division", division]);
  }
  return filters.filter(([name, value]) => value && isAllowedValue(item.category, name, value));
};

const ratingSection = ({ rating }) => {
  const scores = el("dl", "scores");
  scores.append(
    scoreCell("Imported", rating.original, "rating.original"),
    scoreCell("Studio", rating.studio, "rating.studio"),
    scoreCell("Editorial", rating.editorial, "rating.editorial")
  );
  const parts = [
    scores,
    el(
      "p",
      "muted",
      "Imported is the score the catalog arrived with. Studio is the score saved in the local " +
        "Studio database. Editorial is the weighted Auction score; null means no model."
    ),
    factList([
      ["Rating role", rating.role],
      ["Basis", rating.source],
      ["Method", rating.method],
    ]),
  ];
  if (rating.metrics.length === 0) {
    parts.push(el("p", "muted", "No component grades."));
  } else {
    const list = el("ul", "metrics");
    for (const metric of rating.metrics) {
      const row = el("li", "metric");
      const value = el("span", "metric-value", metric.value);
      value.setAttribute("aria-label", `grade ${metric.value}`);
      const weight = el("span", "metric-weight", `${metric.weight}%`);
      weight.setAttribute("aria-label", `weight ${metric.weight} percent`);
      row.append(el("span", "metric-label", metric.label), value, weight);
      if (metric.basis) row.append(el("p", "metric-basis", metric.basis));
      list.append(row);
    }
    parts.push(el("p", "kicker", "Component grades"), list);
  }
  return section("Scores", ...parts);
};

const photoSection = ({ photo }) => {
  if (photo === null) return section("Photo credit", el("p", "muted", "No photo metadata."));
  return section(
    "Photo credit",
    factList([
      ["Kind", photo.kind === "subject" ? "Subject picture" : "Related picture"],
      ["Label", photo.label],
      ["Credit", photo.credit],
      ["License", photo.license],
      ["License address", photo.licenseUrl, true],
      ["Source", photo.source],
      ["Review", photo.redistribution],
      ["Photo ID", photo.id, true],
    ]),
    el("p", "muted", "Metadata only. The API serves no image files.")
  );
};

const renderDetail = (item) => {
  const back = el("button", "button button-small back-button", "Back to results");
  back.type = "button";
  back.dataset.action = "back";

  const name = el("h3", "detail-name", item.name);
  name.id = "detail-name";
  name.tabIndex = -1;
  const eyebrow = [categoryName(item.category), item.position, item.era ?? ""]
    .filter(Boolean)
    .join(" · ");

  const idRow = el("div", "id-row");
  const copy = el("button", "button button-small", "Copy ID");
  copy.type = "button";
  copy.dataset.copy = item.id;
  copy.setAttribute("aria-label", `Copy the ID ${item.id}`);
  const status = el("span", "muted");
  status.id = "id-status";
  status.setAttribute("role", "status");
  idRow.append(el("code", null, item.id), copy, status);

  const actions = el("div", "detail-actions");
  const json = el("a", "button button-small", "Open record JSON");
  json.href = client.recordUrl(item.id);
  json.target = "_blank";
  json.rel = "noopener";
  actions.append(json, ...quickFilters(item).map(([key, value]) => filterButton(item, key, value)));

  const memberships = el("ul", "chips");
  for (const membership of item.memberships) {
    const chip = el("button", "chip");
    chip.type = "button";
    chip.dataset.category = item.category;
    chip.dataset.filterName = "membership";
    chip.dataset.filterValue = membership.id;
    chip.setAttribute("aria-label", `Show records in ${membership.name}, ${membership.id}`);
    chip.append(el("span", null, membership.name), el("code", null, membership.id));
    const row = el("li");
    row.append(chip);
    memberships.append(row);
  }

  $("detail-body").replaceChildren(
    back,
    el("p", "detail-eyebrow", eyebrow),
    name,
    ...(item.subtitle ? [el("p", "detail-subtitle", item.subtitle)] : []),
    idRow,
    actions,
    section(
      "Record",
      factList([
        ["Category", item.category, true],
        ["Position", item.position, true],
        ...(item.category === "football"
          ? [
              ["Era", item.era],
              ["Club", item.club],
            ]
          : []),
        ["Source date", item.sourceDate],
      ])
    ),
    ratingSection(item),
    section(
      "Facts",
      item.facts.length === 0
        ? el("p", "muted", "No recorded facts.")
        : factList(item.facts.map(({ label, value }) => [label, value]))
    ),
    section(
      `Packs and pools (${count(item.memberships.length)})`,
      item.memberships.length === 0 ? el("p", "muted", "In no pack or pool.") : memberships
    ),
    photoSection(item)
  );
};

const renderDetailMessage = (message) => {
  $("detail-body").replaceChildren(el("p", "placeholder", message));
};

/**
 * Show a record from the current list, or clear the pane for null. An unchanged record stays as
 * it is, with its focus and scroll. A new one starts at the top of the pane, without moving the
 * page, and focus inside the old one moves to the new name.
 */
const showDetail = (item) => {
  if (item && shownItem && JSON.stringify(item) === JSON.stringify(shownItem)) return;
  const pane = $("detail");
  const hadFocus = $("detail-body").contains(document.activeElement);
  const isNew = item?.id !== shownItem?.id;
  shownItem = item;
  if (item) renderDetail(item);
  else renderDetailMessage(DETAIL_PLACEHOLDER);
  if (isNew) pane.scrollTop = 0;
  if (hadFocus && item) $("detail-name").focus({ preventScroll: true });
};

const selectRecord = (item) => {
  state.selectedId = item.id;
  markSelected();
  showDetail(item);
  writeHash();
  if (isNarrow()) {
    $("detail").scrollIntoView({ block: "start" });
    $("detail-name").focus({ preventScroll: true });
  }
};

// ---- Changing the view ----

const updateFilter = (name, rawValue, immediate) => {
  const value = rawValue.trim();
  if (value) state.filters[name] = value;
  else delete state.filters[name];
  state.page = 1;
  syncQuery();
  if (immediate) {
    loadList();
    return;
  }
  // The shown rows no longer match what is typed. Cancel the request for them now and keep them
  // inert until the answer for the new value arrives.
  window.clearTimeout(searchTimer);
  listController?.abort();
  listController = null;
  setBusy(true);
  searchTimer = window.setTimeout(loadList, SEARCH_DELAY_MS);
};

const selectCategory = (category) => {
  state.category = category;
  state.filters = {};
  state.page = 1;
  renderControls();
  loadList();
};

/** A filter from the record detail: that record's category with only this filter. */
const applyFilter = (category, name, value) => {
  state.category = category;
  state.filters = { [name]: value };
  state.page = 1;
  renderControls();
  loadList({ focusResults: isNarrow() });
};

const resetFilters = () => {
  state.filters = {};
  state.page = 1;
  renderControls();
  loadList();
  $("search").focus();
};

const goToPage = (page) => {
  state.page = Math.min(Math.max(page, 1), MAX_PAGE);
  syncQuery();
  loadList({ focusResults: true });
};

const copyText = async (text, status) => {
  window.clearTimeout(copyTimers.get(status));
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = "Copied.";
  } catch {
    status.textContent = "Copy failed. Select the text and copy it instead.";
  }
  copyTimers.set(
    status,
    window.setTimeout(() => {
      status.textContent = "";
    }, COPY_MESSAGE_MS)
  );
};

// ---- Start ----

const loadDirectory = async () => {
  $("results-error").hidden = true;
  $("catalog-summary").textContent = "Loading the catalog…";
  try {
    directory = await client.categories();
  } catch (error) {
    $("catalog-summary").textContent = "The catalog could not be loaded.";
    showListError(error);
    return false;
  }
  $("catalog-summary").textContent =
    `${plural(directory.total, "record", "records")} across ` +
    `${plural(directory.categories.length, "category", "categories")}. Pick a category, ` +
    "search or narrow by pack, then copy the exact request.";
  $("snapshot-id").textContent = directory.snapshot.slice(0, 12);
  $("snapshot-id").title = directory.snapshot;
  return true;
};

const showView = () => {
  readHash();
  renderCategories();
  renderControls();
  loadList();
};

const start = async () => {
  if (await loadDirectory()) showView();
};

const wireEvents = () => {
  $("category-list").addEventListener("change", (event) => {
    if (event.target.name === "category") selectCategory(event.target.value);
  });

  const form = $("filters");
  form.addEventListener("input", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.name) {
      updateFilter(target.name, target.value, false);
    }
  });
  form.addEventListener("change", (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.name) {
      updateFilter(target.name, target.value, true);
    }
  });
  // Enter asks right away instead of waiting for the typing pause.
  form.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      loadList();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadList();
  });

  $("reset").addEventListener("click", resetFilters);
  $("empty-reset").addEventListener("click", resetFilters);
  $("retry").addEventListener("click", () => (directory ? loadList() : start()));
  $("prev-page").addEventListener("click", () => goToPage(state.page - 1));
  $("next-page").addEventListener("click", () => goToPage(state.page + 1));
  $("page-size").addEventListener("change", (event) => {
    const size = Number(event.target.value);
    state.pageSize = PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
    state.page = 1;
    syncQuery();
    loadList();
  });
  $("copy-url").addEventListener("click", () =>
    copyText(client.listUrl(pagedFilters()), $("copy-status"))
  );

  const list = $("results-list");
  list.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button.result") : null;
    const item = lastList?.items.find((entry) => entry.id === button?.dataset.id);
    if (item) selectRecord(item);
  });
  // Up and down move between results, Home and End to the first and last.
  list.addEventListener("keydown", (event) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = [...list.querySelectorAll("button.result")];
    const index = buttons.indexOf(document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    const steps = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 };
    buttons[Math.min(Math.max(steps[event.key], 0), buttons.length - 1)].focus();
  });

  $("detail-body").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button) return;
    if (button.dataset.filterName) {
      applyFilter(button.dataset.category, button.dataset.filterName, button.dataset.filterValue);
    } else if (button.dataset.copy) {
      copyText(button.dataset.copy, $("id-status"));
    } else if (button.dataset.action === "back") {
      // An inert list takes no focus, so the heading stands in while it loads.
      const current = list.inert ? null : list.querySelector('[aria-current="true"]');
      (current ?? $("results-heading")).focus();
    }
  });

  window.addEventListener("hashchange", () => {
    if (directory) showView();
  });
};

wireEvents();
start();
