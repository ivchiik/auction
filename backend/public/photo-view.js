// Card photos for the Studio pages. One cached, batched lookup (GET /api/photos) feeds two views:
// the list avatar, where a photo covers the monogram once it has loaded, and the open card's
// figure with its credits. Photos only decorate: a missing, broken or late photo leaves the
// monogram, and ratings, search and editing never wait for one. Text is set with textContent.

const MAX_IDS = 100; // the server's limit for one request
const KINDS = new Set(["subject", "related"]);
const FITS = new Set(["cover", "contain"]);
const LOCAL_SRC = /^\/photos\/p[a-z0-9]+\.(?:jpg|png|webp)$/;

// id -> photo, or null for none. The server's catalog is fixed while it runs.
const known = new Map();
// A server started before photos existed answers 404 once; after that the pages stop asking.
let unavailable = false;

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isHttps = (value) => typeof value === "string" && /^https:\/\/[^\s/?#]+/.test(value);
const isLink = (value) => value === "" || isHttps(value);

// Only the shape the server sends: a same-origin bundled file or an https remote-only original.
const readPhoto = (raw) => {
  if (typeof raw !== "object" || raw === null) return null;
  const { src, kind, fit, label, credit, source, sourceUrl, license, licenseUrl } = raw;
  if (!(typeof src === "string" && LOCAL_SRC.test(src)) && !isHttps(src)) return null;
  if (!KINDS.has(kind) || !FITS.has(fit)) return null;
  if (![label, credit, source, license].every(isText)) return null;
  if (!isLink(sourceUrl) || !isLink(licenseUrl)) return null;
  return { src, kind, fit, label, credit, source, sourceUrl, license, licenseUrl };
};

// Asks once for every id without an answer yet. Never throws: aborted or failed requests leave
// those ids unanswered, so a later render asks again.
const loadPhotos = async (ids, signal) => {
  const missing = [...new Set(ids)].filter((id) => !known.has(id));
  for (let start = 0; start < missing.length && !unavailable; start += MAX_IDS) {
    const batch = missing.slice(start, start + MAX_IDS);
    const params = new URLSearchParams();
    for (const id of batch) params.append("id", id);
    try {
      const response = await fetch(`/api/photos?${params}`, {
        headers: { Accept: "application/json" },
        signal,
      });
      if (response.status === 404) unavailable = true;
      if (!response.ok) return;
      const data = await response.json();
      const answers = new Map(
        (Array.isArray(data?.photos) ? data.photos : [])
          .filter((answer) => typeof answer?.id === "string")
          .map((answer) => [answer.id, answer.photo])
      );
      for (const id of batch) known.set(id, readPhoto(answers.get(id)));
    } catch {
      return;
    }
  }
};

const photoImage = (photo, className, alt, { lazy = false } = {}) => {
  const image = document.createElement("img");
  image.className = `${className} fit-${photo.fit}`;
  image.alt = alt;
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  if (lazy) image.loading = "lazy";
  // Set last, so the first request already follows the settings above.
  image.src = photo.src;
  return image;
};

const showAvatarPhoto = (avatar, photo) => {
  if (!avatar || !photo) return;
  avatar.classList.add("photo-slot");
  avatar.classList.toggle("is-related", photo.kind === "related");
  // The avatar is hidden from assistive technology; the row's label names the card.
  const image = photoImage(photo, "avatar-photo", "", { lazy: true });
  image.addEventListener("load", () => avatar.classList.add("has-photo"), { once: true });
  image.addEventListener("error", () => image.remove(), { once: true });
  avatar.append(image);
};

/**
 * Covers the monograms of `rows` (buttons with data-id and an .avatar) with their photos: known
 * ones at once, the rest after one batched request. Rows replaced meanwhile are left alone.
 */
export const fillAvatars = (rows, signal) => {
  const waiting = [];
  for (const row of rows) {
    const photo = known.get(row.dataset.id);
    if (photo === undefined) waiting.push(row);
    else showAvatarPhoto(row.querySelector(".avatar"), photo);
  }
  if (waiting.length === 0 || unavailable) return;
  loadPhotos(
    waiting.map((row) => row.dataset.id),
    signal
  ).then(() => {
    if (signal.aborted) return;
    for (const row of waiting) {
      if (row.isConnected) showAvatarPhoto(row.querySelector(".avatar"), known.get(row.dataset.id));
    }
  });
};

const creditLine = (label, value, url) => {
  const line = document.createElement("li");
  line.append(`${label} · `);
  if (!url) {
    line.append(value);
    return line;
  }
  const link = Object.assign(document.createElement("a"), {
    href: url,
    target: "_blank",
    rel: "noopener noreferrer",
    referrerPolicy: "no-referrer",
    textContent: value,
  });
  const hint = Object.assign(document.createElement("span"), {
    className: "visually-hidden",
    textContent: " (opens in a new tab)",
  });
  link.append(hint);
  line.append(link);
  return line;
};

// Draws the figure for card `id`, or hides it when there is no photo. Showing the same photo again
// (after a save) keeps the image; anything else replaces it at once, so no other card's photo
// can stay on screen.
const showDetailPhoto = (figure, id, name, photo) => {
  const frame = figure.querySelector(".photo-frame");
  if (photo && figure.dataset.photoId === id && figure.dataset.photoSrc === photo.src) return;
  frame.replaceChildren();
  delete figure.dataset.photoId;
  delete figure.dataset.photoSrc;
  figure.hidden = true;
  if (!photo) return;
  const related = photo.kind === "related";
  const alt = related ? `Related photo, not ${name}: ${photo.label}` : `Photo: ${photo.label}`;
  const image = photoImage(photo, "photo-image", alt);
  // A photo that fails takes its credits with it; the card reads as before.
  image.addEventListener(
    "error",
    () => {
      if (image.parentNode === frame) figure.hidden = true;
    },
    { once: true }
  );
  frame.append(image);
  figure.dataset.photoId = id;
  figure.dataset.photoSrc = photo.src;
  figure.classList.toggle("is-related", related);
  figure.querySelector(".photo-eyebrow").textContent = related ? "Related photo" : "In the photo";
  figure.querySelector(".photo-label").textContent = photo.label;
  const note = figure.querySelector(".photo-note");
  note.textContent = related ? `A related picture: it doesn't show ${name}.` : "";
  note.hidden = !related;
  figure
    .querySelector(".photo-credits")
    .replaceChildren(
      creditLine("Photo", photo.credit, ""),
      creditLine("Source", photo.source, photo.sourceUrl),
      creditLine("License", photo.license, photo.licenseUrl)
    );
  figure.hidden = false;
};

/**
 * Shows the open card's photo in `figure`: at once when known, otherwise after a request, and
 * then only while isCurrent() says that card is still the one open.
 */
export const fillDetailPhoto = (figure, { id, name }, signal, isCurrent) => {
  const photo = known.get(id);
  if (photo !== undefined || unavailable) {
    showDetailPhoto(figure, id, name, photo ?? null);
    return;
  }
  showDetailPhoto(figure, id, name, null);
  loadPhotos([id], signal).then(() => {
    if (!signal.aborted && isCurrent()) showDetailPhoto(figure, id, name, known.get(id) ?? null);
  });
};
