// Auction photo library: local review gallery for the snapshot served by serve.mjs.
// Catalog strings are only written as text or attribute values. Outbound links are made for
// well-formed https URLs only, and local links must resolve to this server.
// Deep links: #photo=<id>, #flag=<flag>, #category=<key>, #q=<text>, #page=<n>, joined with &.

const ID_PATTERN = /^p[a-z0-9]{18}$/;
const SEARCH_DELAY_MS = 150;
const COPY_MESSAGE_MS = 2_500;
const CATEGORY_NAMES = {
  food: "Food",
  ufc: "UFC",
  actors: "Actors",
  animals: "Animals",
  characters: "Characters",
  cars: "Cars",
  songs: "Songs",
  movies: "Movies",
  nba: "NBA",
  nfl: "NFL",
  f1: "F1",
  football: "Football",
};
const FLAG_NAMES = {
  related: "Related",
  remote: "Remote in app",
  unavailable: "No photo",
  shared: "Shared",
  small: "Small",
  "check-subject": "Check subject",
  duplicate: "Duplicate",
  "no-original-url": "No original URL",
};
const FLAG_ORDER = Object.keys(FLAG_NAMES);
// The three states a reviewer must never confuse get a label on every tile.
const TILE_BADGES = ["related", "remote", "unavailable"];
const BADGE_CLASSES = {
  related: "badge-related",
  remote: "badge-remote",
  unavailable: "badge-missing",
};
const badge = (key) =>
  el("span", `badge ${Object.hasOwn(BADGE_CLASSES, key) ? BADGE_CLASSES[key] : ""}`, flagName(key));
const number = new Intl.NumberFormat("en");

const byId = (id) => document.getElementById(id);
const ui = {
  meta: byId("meta"),
  search: byId("search"),
  reset: byId("reset"),
  categories: byId("categories"),
  flags: byId("flags"),
  summary: byId("summary"),
  pageSize: byId("page-size"),
  status: byId("status"),
  empty: byId("empty"),
  grid: byId("grid"),
  pager: byId("pager"),
  prev: byId("prev"),
  next: byId("next"),
  pageLabel: byId("page-label"),
  notice: byId("notice"),
  dialog: byId("detail"),
  close: byId("detail-close"),
  eyebrow: byId("detail-eyebrow"),
  title: byId("detail-title"),
  figure: byId("detail-figure"),
  copy: byId("copy-url"),
  openFile: byId("open-file"),
  openJson: byId("open-json"),
  copyStatus: byId("copy-status"),
  cards: byId("detail-cards"),
  facts: byId("detail-facts"),
  json: byId("detail-json"),
  detailNotice: byId("detail-notice"),
};

const state = {
  entries: [],
  mixed: [],
  byPhotoId: new Map(),
  categoryChips: new Map(),
  flagChips: new Map(),
  notice: "",
  category: "",
  flag: "",
  query: "",
  page: 1,
  pageSize: window.matchMedia("(min-width: 720px)").matches ? 48 : 24,
  open: null,
  opener: null,
};
let searchTimer = 0;
let copyTimer = 0;

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
};

const humanize = (key) => {
  const text = String(key).replace(/[-_]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "Other";
};
const categoryName = (key) =>
  Object.hasOwn(CATEGORY_NAMES, key) ? CATEGORY_NAMES[key] : humanize(key);
const flagName = (key) => (Object.hasOwn(FLAG_NAMES, key) ? FLAG_NAMES[key] : humanize(key));
const flagRank = (key) => (FLAG_ORDER.includes(key) ? FLAG_ORDER.indexOf(key) : FLAG_ORDER.length);
const byFlagOrder = (a, b) => flagRank(a) - flagRank(b) || a.localeCompare(b);
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const primaryName = ({ photo, cards }) => cards[0]?.name || photo.label || photo.id;

// Outbound links: only well-formed https URLs without embedded credentials.
const httpsUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

// Local links: only URLs on this server's own origin.
const localUrl = (value) => {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value, location.href);
    return url.origin === location.origin ? url.href : null;
  } catch {
    return null;
  }
};

const link = (href, text) => {
  const anchor = el("a", "", text);
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
};

const linkOrText = (value, empty) => {
  if (typeof value !== "string" || !value) return empty;
  const href = httpsUrl(value);
  return href ? link(href, value) : value;
};

const list = (values) => (Array.isArray(values) ? values.filter((v) => typeof v === "string") : []);

const prepare = (photo) => {
  const cards = Array.isArray(photo.cards) ? photo.cards.filter(Boolean) : [];
  const aliases = list(photo.aliases);
  const issues = new Set(list(photo.flags));
  if (photo.kind === "related") issues.add("related");
  if (photo.origin === "remote") issues.add("remote");
  if (!photo.file) issues.add("unavailable");
  const categories = new Set(cards.length ? cards.map((card) => String(card.category)) : ["other"]);
  const words = [photo.id, photo.label, photo.credit, ...aliases];
  for (const card of cards) words.push(card.id, card.name);
  return {
    photo,
    cards,
    aliases,
    issues,
    categories,
    main: [...categories][0],
    imageUrl: photo.file ? localUrl(photo.imageUrl) : null,
    detailUrl: localUrl(photo.detailUrl),
    search: fold(words.filter((word) => typeof word === "string").join("\n")),
  };
};

// Spreads every category through the list so the first screen shows a mix: each category's
// first photo leads, then the rest follow in proportion to category size.
const interleave = (entries) => {
  const groups = new Map();
  for (const entry of entries) {
    if (!groups.has(entry.main)) groups.set(entry.main, []);
    groups.get(entry.main).push(entry);
  }
  return [...groups.values()]
    .flatMap((group, rank) => group.map((entry, i) => ({ entry, rank, key: i / group.length })))
    .sort((a, b) => a.key - b.key || a.rank - b.rank)
    .map(({ entry }) => entry);
};

const makeChip = (container, label, onPress) => {
  const button = el("button", "chip");
  button.type = "button";
  const count = el("span", "chip-count");
  button.append(el("span", "", label), count);
  button.addEventListener("click", onPress);
  container.append(button);
  return { button, count };
};

const setChip = ({ button, count }, value, active) => {
  count.textContent = number.format(value);
  button.setAttribute("aria-pressed", String(active));
  button.classList.toggle("is-empty", value === 0 && !active);
};

const choose = (key, value) => {
  state[key] = value;
  state.page = 1;
  update();
};

const buildChips = () => {
  const categories = [...new Set(state.entries.flatMap((entry) => [...entry.categories]))];
  const flags = [...new Set(state.entries.flatMap((entry) => [...entry.issues]))].sort(byFlagOrder);
  state.categoryChips.set(
    "",
    makeChip(ui.categories, "All", () => choose("category", ""))
  );
  for (const key of categories) {
    const chip = makeChip(ui.categories, categoryName(key), () => choose("category", key));
    state.categoryChips.set(key, chip);
  }
  state.flagChips.set(
    "",
    makeChip(ui.flags, "Any", () => choose("flag", ""))
  );
  for (const key of flags) {
    const chip = makeChip(ui.flags, flagName(key), () =>
      choose("flag", state.flag === key ? "" : key)
    );
    state.flagChips.set(key, chip);
  }
};

const inCategory = (entry) => !state.category || entry.categories.has(state.category);
const hasFlag = (entry) => !state.flag || entry.issues.has(state.flag);

// Facet counts: each row counts photos that match the search and the other row's choice.
const updateFacets = (matchesText) => {
  const categoryCounts = new Map([["", 0]]);
  const flagCounts = new Map([["", 0]]);
  const bump = (counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1);
  for (const entry of state.entries) {
    if (!matchesText(entry)) continue;
    if (hasFlag(entry)) {
      bump(categoryCounts, "");
      for (const key of entry.categories) bump(categoryCounts, key);
    }
    if (inCategory(entry)) {
      bump(flagCounts, "");
      for (const key of entry.issues) bump(flagCounts, key);
    }
  }
  for (const [key, chip] of state.categoryChips) {
    setChip(chip, categoryCounts.get(key) ?? 0, key === state.category);
  }
  for (const [key, chip] of state.flagChips) {
    setChip(chip, flagCounts.get(key) ?? 0, key === state.flag);
  }
};

const frame = (entry, large, badges) => {
  const box = el(large ? "figure" : "span", large ? "frame frame-large" : "frame");
  const note = (text, broken) => {
    box.replaceChildren(el("span", broken ? "frame-note is-broken" : "frame-note", text));
  };
  if (!entry.photo.file) note("No photo file in this snapshot");
  else if (!entry.imageUrl) note("Local file unavailable", true);
  else {
    const image = el("img");
    image.alt = large ? entry.photo.label || primaryName(entry) : "";
    image.decoding = "async";
    if (!large) image.loading = "lazy";
    image.addEventListener(
      "error",
      () => {
        note("Local file failed to load or verify", true);
        badges?.append(el("span", "badge badge-broken", "File failed"));
      },
      { once: true }
    );
    image.src = entry.imageUrl;
    box.append(image);
  }
  return box;
};

const tile = (entry) => {
  const item = el("li");
  const button = el("button", "tile");
  button.type = "button";
  const badges = el("span", "badges");
  for (const key of TILE_BADGES) {
    if (entry.issues.has(key)) badges.append(badge(key));
  }
  const count = entry.cards.length;
  const meta =
    count > 1 ? `${categoryName(entry.main)} · ${count} cards` : categoryName(entry.main);
  button.append(
    frame(entry, false, badges),
    el("span", "tile-name", primaryName(entry)),
    el("span", "tile-meta", meta),
    badges
  );
  button.addEventListener("click", () => openPhoto(entry.photo.id, button));
  item.append(button);
  return item;
};

const render = () => {
  const terms = fold(state.query).split(/\s+/).filter(Boolean);
  const matchesText = (entry) => terms.every((term) => entry.search.includes(term));
  const source = state.category ? state.entries : state.mixed;
  const visible = source.filter(
    (entry) => inCategory(entry) && hasFlag(entry) && matchesText(entry)
  );
  const pages = Math.max(1, Math.ceil(visible.length / state.pageSize));
  state.page = Math.min(Math.max(1, state.page), pages);
  const start = (state.page - 1) * state.pageSize;
  const shown = visible.slice(start, start + state.pageSize);
  ui.grid.replaceChildren(...shown.map(tile));
  const range = `${number.format(start + 1)}–${number.format(start + shown.length)}`;
  ui.summary.textContent = visible.length
    ? `${range} of ${number.format(visible.length)} photos`
    : "No photos match these filters.";
  ui.empty.hidden = visible.length > 0;
  ui.pager.hidden = pages < 2;
  ui.pageLabel.textContent = `Page ${number.format(state.page)} of ${number.format(pages)}`;
  ui.prev.disabled = state.page <= 1;
  ui.next.disabled = state.page >= pages;
  ui.reset.disabled = !state.category && !state.flag && !state.query;
  updateFacets(matchesText);
};

const writeHash = () => {
  const params = new URLSearchParams();
  if (state.category) params.set("category", state.category);
  if (state.flag) params.set("flag", state.flag);
  if (state.query) params.set("q", state.query);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.open) params.set("photo", state.open.photo.id);
  const hash = params.toString();
  history.replaceState(null, "", hash ? `#${hash}` : location.pathname);
};

const update = () => {
  render();
  writeHash();
};

const sizeText = ({ width, height, format, bytes }) => {
  const parts = [];
  if (width && height) parts.push(`${number.format(width)} × ${number.format(height)} px`);
  if (format) parts.push(String(format).toUpperCase());
  if (bytes) {
    const kb = bytes / 1024;
    parts.push(kb < 1024 ? `${number.format(Math.ceil(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`);
  }
  return parts.join(" · ") || "Unknown";
};

const fact = (term, ...values) => {
  const row = el("div", "fact");
  const value = el("dd");
  value.append(...values);
  row.append(el("dt", "", term), value);
  return row;
};

const line = (...parts) => {
  const node = el("span", "line");
  node.append(...parts);
  return node;
};

const facts = ({ photo, issues, aliases, imageUrl }) => [
  fact("Photo ID", el("code", "", photo.id)),
  fact("Label", photo.label || "None"),
  fact("Kind", photo.kind === "related" ? "Related image, not the card subject itself" : "Subject"),
  fact(
    "In the app",
    photo.origin === "remote"
      ? "Remote: the app needs internet for this photo. Shown here from the local review copy."
      : "Bundled with the app"
  ),
  fact("Local file", photo.file ? el("code", "", photo.file) : "None in this snapshot"),
  fact("Local URL (this server)", imageUrl ? el("code", "", imageUrl) : "None"),
  fact("Original URL (external)", linkOrText(photo.originalUrl, "None recorded")),
  fact("Size", sizeText(photo)),
  fact("Fit in app", photo.fit === "cover" ? "Cover" : "Contain"),
  fact("SHA-256", photo.sha256 ? el("code", "", photo.sha256) : "None"),
  fact(
    "License",
    line(photo.license || "Unknown"),
    ...(photo.licenseUrl ? [line(linkOrText(photo.licenseUrl, ""))] : [])
  ),
  fact("Credit", photo.credit || "None recorded"),
  fact("Source", linkOrText(photo.source, "None recorded")),
  fact("Redistribution", "Not reviewed yet"),
  fact("Issues", ...(issues.size ? [...issues].sort(byFlagOrder).map(badge) : ["None"])),
  fact("Aliases", ...(aliases.length ? aliases.map((alias) => el("code", "", alias)) : ["None"])),
];

const cardItem = (card) => {
  const item = el("li");
  item.append(el("span", "card-name", card.name || "Untitled card"));
  if (card.subtitle) item.append(el("span", "card-meta", card.subtitle));
  const meta = el("span", "card-meta");
  meta.append(`${categoryName(card.category)} · `, el("code", "", card.id));
  item.append(meta);
  return item;
};

const showDetail = (entry) => {
  const { photo, cards } = entry;
  const kind = photo.kind === "related" ? "Related image" : "Subject photo";
  ui.eyebrow.textContent = `${categoryName(entry.main)} · ${kind}`;
  ui.title.textContent = primaryName(entry);
  ui.figure.replaceChildren(frame(entry, true));
  ui.copy.disabled = !entry.imageUrl;
  ui.openFile.hidden = !entry.imageUrl;
  ui.openFile.href = entry.imageUrl ?? "";
  ui.openJson.hidden = !entry.detailUrl;
  ui.openJson.href = entry.detailUrl ?? "";
  clearTimeout(copyTimer);
  ui.copyStatus.textContent = "";
  ui.cards.replaceChildren(
    ...(cards.length ? cards.map(cardItem) : [el("li", "card-meta", "No cards use this photo.")])
  );
  ui.facts.replaceChildren(...facts(entry));
  ui.json.textContent = JSON.stringify(photo, null, 2);
  ui.detailNotice.textContent = state.notice;
};

const openPhoto = (id, opener) => {
  const entry = state.byPhotoId.get(id);
  ui.status.hidden = Boolean(entry);
  if (!entry) {
    ui.status.textContent = `No photo with the ID “${String(id).slice(0, 40)}” in this catalog.`;
    if (ui.dialog.open) ui.dialog.close();
    return;
  }
  if (!ui.dialog.open) state.opener = opener ?? null;
  state.open = entry;
  showDetail(entry);
  if (!ui.dialog.open) ui.dialog.showModal();
  ui.close.focus();
  writeHash();
};

const applyHash = () => {
  const params = new URLSearchParams(location.hash.slice(1));
  const category = params.get("category") ?? "";
  const flag = params.get("flag") ?? "";
  state.category = state.categoryChips.has(category) ? category : "";
  state.flag = state.flagChips.has(flag) ? flag : "";
  state.query = (params.get("q") ?? "").trim();
  state.page = Number.parseInt(params.get("page") ?? "1", 10) || 1;
  ui.search.value = state.query;
  ui.status.hidden = true;
  render();
  const id = params.get("photo");
  if (id) openPhoto(id);
  else if (ui.dialog.open) ui.dialog.close();
};

const start = (catalog) => {
  const photos = catalog.items.filter((photo) => ID_PATTERN.test(photo?.id));
  state.entries = photos.map(prepare);
  state.byPhotoId = new Map(state.entries.map((entry) => [entry.photo.id, entry]));
  state.mixed = interleave(state.entries);
  state.notice = typeof catalog.notice === "string" ? catalog.notice : "";
  buildChips();
  const photoCount = number.format(state.entries.length);
  const categories = state.categoryChips.size - 1;
  ui.meta.textContent = `${photoCount} photos · ${categories} categories · as of ${catalog.asOf}`;
  ui.notice.textContent = state.notice;
  applyHash();
};

const load = async () => {
  try {
    const response = await fetch("/api/v1/photos", { headers: { Accept: "application/json" } });
    const catalog = await response.json();
    if (!response.ok || !Array.isArray(catalog?.items)) {
      throw new Error(catalog?.message ?? `The API answered ${response.status}.`);
    }
    start(catalog);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    ui.meta.textContent = "Catalog unavailable";
    ui.summary.textContent = `The photo catalog did not load. ${reason}`;
  }
};

const turnPage = (delta) => {
  state.page += delta;
  update();
  ui.summary.focus({ preventScroll: true });
  ui.summary.scrollIntoView({ block: "start" });
};

ui.pageSize.value = String(state.pageSize);
ui.pageSize.addEventListener("change", () => {
  state.pageSize = Number(ui.pageSize.value) || 48;
  state.page = 1;
  update();
});
ui.search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = ui.search.value.trim();
    state.page = 1;
    update();
  }, SEARCH_DELAY_MS);
});
ui.reset.addEventListener("click", () => {
  clearTimeout(searchTimer);
  Object.assign(state, { category: "", flag: "", query: "", page: 1 });
  ui.search.value = "";
  update();
  ui.search.focus();
});
ui.prev.addEventListener("click", () => turnPage(-1));
ui.next.addEventListener("click", () => turnPage(1));
ui.close.addEventListener("click", () => ui.dialog.close());
// A click on the dialog element itself lands on the backdrop; the body covers the rest.
ui.dialog.addEventListener("click", (event) => {
  if (event.target === ui.dialog) ui.dialog.close();
});
ui.dialog.addEventListener("close", () => {
  clearTimeout(copyTimer);
  state.open = null;
  writeHash();
  const opener = state.opener;
  state.opener = null;
  (opener?.isConnected ? opener : ui.summary).focus();
});
ui.copy.addEventListener("click", async () => {
  const url = state.open?.imageUrl;
  if (!url) return;
  let message = "Local URL copied.";
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    message = "Copy is blocked here. Select the local URL in the record below.";
  }
  clearTimeout(copyTimer);
  ui.copyStatus.textContent = message;
  copyTimer = setTimeout(() => {
    ui.copyStatus.textContent = "";
  }, COPY_MESSAGE_MS);
});
window.addEventListener("hashchange", applyHash);

load();
