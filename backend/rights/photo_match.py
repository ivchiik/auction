#!/usr/bin/env python3
"""Catalog Studio photo finder: ranks candidate pictures for one card.

Contract. Node runs `.work/match21/venv/bin/python backend/rights/photo_match.py` from the repo
root (no shell) and writes one JSON request to stdin:

  {"version": 1, "mode": "local" | "search",
   "card": {"cardId", "name", "subtitle", "category", "sha256", "label", "fingerprint"},
   "peers": [{"cardId", "name", "subtitle"}],                  # same category, up to 80
   "files": [{"path", "title", "source", "credit", "license", "origin", "cardId"?}]}

It reads one JSON answer from stdout:

  {"version": 1,
   "candidates": [{"sha256", "format", "width", "height", "title", "source", "credit",
                   "license", "origin", "score", "confidence", "reasons"}],
   "notes": [...], "stats": {"examined", "duplicates"}}

Exit status: 0 answered, 2 invalid request, 1 internal error (short message on stderr).

Rules kept here:
- Local files must be regular JPEG, PNG or WebP files under .work/open-media/finder/. Candidate
  bytes are stored unchanged as finder/objects/<sha256>.<format>. Answers never contain paths.
- The network is used only in "search" mode, only for real-world categories, only with the card's
  public subject, category words and year, and only against Wikimedia Commons and Openverse, with
  downloads from a fixed list of public image hosts. When those find few pictures, one exact-title
  English Wikipedia request lists the Commons files on the subject's same-name article: another
  way to find pictures, never evidence of who they show. Characters and movies never search
  online: they compare pictures the owner supplied privately.
- score is 0-100 ranking points, not a probability. confidence is a gate: "high" needs agreeing
  visual, metadata and provenance evidence without conflicts and still only means "may be
  shortlisted as proposed". Nothing here confirms a picture, writes game data or grants reuse.
"""

from __future__ import annotations

import hashlib
import html
import http.client
import io
import json
import math
import os
import re
import ssl
import stat
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import warnings
from collections import Counter
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

VERSION = 1
REPO_ROOT = Path(__file__).resolve().parents[2]
FINDER_DIR = REPO_ROOT / ".work" / "open-media" / "finder"
MODEL_DIR = REPO_ROOT / ".work" / "match21" / "model"
MODEL_FILES = (
    "vision_model_quantized.onnx",
    "text_model_quantized.onnx",
    "tokenizer.json",
    "preprocessor_config.json",
)
MODEL_THREADS = 3
CONTEXT = 77
PAD_TOKEN = "<|endoftext|>"
CLIP_SIDE = 224
CLIP_MEAN = (0.48145466, 0.4578275, 0.40821073)
CLIP_STD = (0.26862954, 0.26130258, 0.27577711)
EMBED_BATCH = 16

# Request limits.
MAX_REQUEST_BYTES = 4_000_000
MAX_TEXT = 500
MAX_PEERS = 80
MAX_FILES = 200
ALTERNATIVES = 12
TOP_CANDIDATES = 3

# Pictures.
FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
EXTENSIONS = frozenset({".jpg", ".jpeg", ".png", ".webp"})
IMAGE_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})
MAX_LOCAL_BYTES = 30_000_000
MAX_IMAGE_BYTES = 8_000_000
MAX_PIXELS = 40_000_000
ANALYSIS_SIDE = 768
CARD_SIZE = (180, 240)  # portrait card art in pixels, width x height
ORIENTATION_TAG = 0x0112
QUALITY_MIN = 0.55

# Network: two fixed search APIs, one article fallback; downloads only from public image hosts.
USER_AGENT = "AuctionPhotoFinder/1.0 (https://github.com/ivchiik/auction)"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
OPENVERSE_API = "https://api.openverse.org/v1/images/"
WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php"  # the article fallback only, never a search
API_HOSTS = frozenset({"commons.wikimedia.org", "api.openverse.org", "en.wikipedia.org"})
IMAGE_HOSTS = frozenset({"upload.wikimedia.org", "thumb.wikimedia.org", "live.staticflickr.com"})
WIKIMEDIA_IMAGE_HOSTS = frozenset({"upload.wikimedia.org", "thumb.wikimedia.org"})
IMAGE_ACCEPT = "image/jpeg, image/png, image/webp"
REQUEST_TIMEOUT_S = 12
SEARCH_BUDGET_S = 75
RETRY_WAIT_S = 1.5
API_INTERVAL_S = 1.0
IMAGE_INTERVAL_S = 0.25
MAX_API_BYTES = 3_000_000
MAX_API_CALLS = 6
MAX_DOWNLOADS = 24
MAX_REDIRECTS = 3
RESULTS_PER_QUERY = 15
ENOUGH_LEADS = 8
FEW_LEADS = 3  # fewer new search leads than this also lists the subject's article pictures
ARTICLE_IMAGES = 40  # files listed from the article in its one request
ARTICLE_LEADS = 10
ARTICLE_MIN_S = 10  # search time left for the article request and a few downloads
THUMB_WIDTH = 960  # a standard Wikimedia thumbnail step
COMMONS_MIME = frozenset({"image/jpeg", "image/png", "image/webp", "image/tiff"})
SKIPPED_FILETYPES = frozenset({"gif", "svg", "tif", "tiff", "bmp"})

# Visual evidence in CLIP ViT-B/32 cosine units. Calibrate against reviewed cards.
LOGIT_SCALE = 100.0
KIND_FIT = 0.5  # share of "the right kind of picture" against scene/object/artwork distractors
GAIN_MIN = 0.012  # the named prompt must beat the generic prompt by this much...
GAIN_FULL = 0.03
MARGIN_MIN = 0.005  # ...and beat the closest alternative subject by this much
PEER_CONFLICT = 0.015
GROUP_MIN = 0.6
DISTRACTOR_MIN = 0.5
FADE_FIT = 0.25
FADE_GAIN = 0.02
AGREE_COS = 0.88  # two different pictures plausibly show the same subject
DUPLICATE_COS = 0.965  # the same picture: repost, crop or re-encode
DHASH_BITS = 6
ASPECT_SAME = 0.12

# Ranking points (0-100) and confidence gates.
HIGH_SCORE = 70
MEDIUM_SCORE = 45
SAME_FAMILY_PENALTY = 6
MAX_REASONS = 10

AUTO = object()


class RequestError(ValueError):
    """The request is invalid; nothing was examined."""


class Refused(Exception):
    """A URL, redirect or answering host outside the network policy."""


class FetchError(Exception):
    """One network step failed; the run continues without it."""

    def __init__(self, message, status=None, *, retry=False, budget=False):
        super().__init__(message)
        self.status = status
        self.retry = retry
        self.budget = budget


class ImageRejected(Exception):
    """A file or download that is not a usable picture; the message is a tally key."""


# Text helpers -----------------------------------------------------------------------------------

CONTROL = re.compile(r"[\x00-\x1f\x7f]")
YEAR = re.compile(r"(?<!\d)(18[89]\d|19\d\d|20\d\d)(?!\d)")
SHA256 = re.compile(r"[0-9a-f]{64}")
STOPWORDS = frozenset({"the", "a", "an", "of", "and", "de", "la", "le", "el", "al", "da", "di"})


def clean(value, limit=MAX_TEXT):
    if not isinstance(value, str):
        return ""
    return " ".join(CONTROL.sub(" ", value).split())[:limit]


def normalize(value):
    """Comparison form: no accents, case or punctuation."""
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = "".join(char for char in text if not unicodedata.combining(char)).lower()
    return " ".join(re.sub(r"[\W_]+", " ", text).split())


def has_phrase(haystack, phrase):
    return bool(phrase) and f" {phrase} " in f" {haystack} "


def drop_phrase(haystack, phrase):
    return re.sub(rf"(?<!\S){re.escape(phrase)}(?!\S)", " ", haystack) if phrase else haystack


def lead(text):
    return (text or "").split(" · ")[0].strip()


def strip_html(value, limit=MAX_TEXT):
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        value = str(value)
    if not isinstance(value, str):
        return ""
    return clean(html.unescape(re.sub(r"<[^>]*>", " ", value)), limit)


def clamp(value, low=0.0, high=1.0):
    return max(low, min(high, value))


def softmax(values):
    scaled = np.asarray(values, dtype=np.float64) * LOGIT_SCALE
    scaled = np.exp(scaled - scaled.max())
    return scaled / scaled.sum()


def unit(vector):
    vector = np.asarray(vector, dtype=np.float32)
    return vector / max(float(np.linalg.norm(vector)), 1e-12)


def first_year(text):
    match = YEAR.search(text or "")
    return int(match.group(1)) if match else None


def article(noun):
    return f"an {noun}" if noun[:1].lower() in "aeiou" else f"a {noun}"


def quoted(text):
    return '"' + text.replace('"', " ").strip() + '"'


def public_text(value):
    """Request text safe to echo: never a local path."""
    text = clean(value)
    lowered = text.lower()
    if text.startswith(("/", "~", "\\")) or lowered.startswith("file:") or "/.work/" in text:
        return ""
    if re.match(r"^[a-z]:[\\/]", lowered):
        return ""
    return text


# Request ----------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Card:
    card_id: str
    name: str
    subtitle: str
    category: str
    sha256: str


@dataclass(frozen=True)
class Peer:
    card_id: str
    name: str
    subtitle: str


@dataclass(frozen=True)
class FileRef:
    path: str
    title: str
    source: str
    credit: str
    license: str
    origin: str
    card_id: str


@dataclass(frozen=True)
class Request:
    mode: str
    card: Card
    peers: tuple
    files: tuple
    invalid_files: int


def parse_request(raw):
    if not isinstance(raw, dict):
        raise RequestError("the request must be a JSON object")
    if raw.get("version") != VERSION:
        raise RequestError("unsupported request version")
    mode = raw.get("mode")
    if mode not in ("local", "search"):
        raise RequestError('mode must be "local" or "search"')
    item = raw.get("card")
    if not isinstance(item, dict):
        raise RequestError("card must be an object")
    for key in ("cardId", "name", "subtitle", "category", "sha256", "label", "fingerprint"):
        if key in item and not isinstance(item[key], str):
            raise RequestError(f"card.{key} must be a string")
    card = Card(
        card_id=clean(item.get("cardId")),
        name=clean(item.get("name")),
        subtitle=clean(item.get("subtitle")),
        category=clean(item.get("category")).lower(),
        sha256=clean(item.get("sha256")).lower(),
    )
    if not (card.card_id and card.name and card.category):
        raise RequestError("card.cardId, card.name and card.category are required")
    if card.sha256 and not SHA256.fullmatch(card.sha256):
        raise RequestError("card.sha256 must be 64 hexadecimal characters or empty")
    peers_raw, files_raw = raw.get("peers", []), raw.get("files", [])
    if not isinstance(peers_raw, list) or not isinstance(files_raw, list):
        raise RequestError("peers and files must be arrays")
    peers = []
    for entry in peers_raw[:MAX_PEERS]:
        if isinstance(entry, dict):
            name, peer_id = clean(entry.get("name")), clean(entry.get("cardId"))
            if name and peer_id != card.card_id:
                peers.append(Peer(peer_id, name, clean(entry.get("subtitle"))))
    files, invalid = [], max(0, len(files_raw) - MAX_FILES)
    for entry in files_raw[:MAX_FILES]:
        path = entry.get("path") if isinstance(entry, dict) else None
        if not isinstance(path, str) or not path or "\x00" in path:
            invalid += 1
            continue
        files.append(
            FileRef(
                path=path,
                title=public_text(entry.get("title")),
                source=public_text(entry.get("source")),
                credit=public_text(entry.get("credit")),
                license=public_text(entry.get("license")),
                origin=normalize(entry.get("origin")).replace(" ", "-")[:40],
                card_id=clean(entry.get("cardId")),
            )
        )
    return Request(mode, card, tuple(peers), tuple(files), invalid)


# Subject: what the picture must show, per category ---------------------------------------------

# Real-world categories may search online; characters, movies and unknown categories never do.
PEOPLE = {
    "football": "footballer",
    "soccer": "footballer",
    "nba": "basketball player",
    "nfl": "American football player",
    "ufc": "mixed martial arts fighter",
    "actors": "actor",
    "f1": "racing driver",
}
SPORTS = {"nba": "basketball", "nfl": "American football", "football": "football"}
SEARCHABLE = frozenset({*PEOPLE, "songs", "cars", "food", "animals"})
LOCAL_ONLY = frozenset({"characters", "movies"})
KINDS = {"songs": "artist", "cars": "car", "animals": "animal", "movies": "movie"}
VERSIONED_KINDS = frozenset({"car", "movie", "team_car"})
REAL_KINDS = frozenset({"person", "artist", "car", "team_car", "team", "dish", "drink", "animal"})
DRIVER_NUMBER = re.compile(r"#\s*\d")
TEAM_NAME = re.compile(r"\b(f1|racing|team|scuderia|motorsport)\b", re.I)
DRINK = re.compile(
    r"\b(drink|cocktail|coffee|espresso|latte|tea|beer|ale|lager|wine|juice|smoothie|soda|"
    r"lemonade|liqueur|whisky|whiskey|vodka|rum|gin|tequila|mezcal|sake|milkshake|cola|chai|"
    r"matcha|kombucha|cider|brandy|cognac|champagne|prosecco|spritz|mojito|margarita|martini|"
    r"negroni)\b",
    re.I,
)
MULTI = re.compile(r"\b(and|with|vs|versus|team photo|squad|line up|lineup|teammates)\b")

PEOPLE_DISTRACTORS = (
    ("an empty venue", "a photo of an empty stadium or arena", "scene"),
    ("a crowd", "a photo of a large crowd of spectators", "scene"),
    ("a building", "a photo of a building exterior", "scene"),
    ("an object", "a photo of a trophy, a shirt or a piece of equipment", "object"),
    ("a drawing or painting", "a drawing or painting of a person", "artwork"),
    ("a statue or wax figure", "a statue or wax figure of a person", "artwork"),
)
DISTRACTORS = {
    "artist": (
        ("an album cover", "an album cover with printed text", "artwork"),
        ("an empty stage", "a photo of an empty concert stage with lights", "scene"),
        ("a crowd", "a photo of a concert crowd seen from behind", "scene"),
        ("an instrument", "a photo of a musical instrument on its own", "object"),
        ("a drawing or painting", "a drawing or painting of a person", "artwork"),
    ),
    "car": (
        ("a car interior", "a photo of a car interior and dashboard", "component"),
        ("an engine", "a photo of a car engine bay", "component"),
        ("a wheel or badge close-up", "a close-up photo of a car wheel or badge", "component"),
        ("a toy or scale model", "a photo of a toy or scale model car", "artwork"),
        ("a drawing or advert", "a drawing or printed advertisement of a car", "artwork"),
        ("a street scene", "a photo of a busy street or parking lot", "scene"),
    ),
    "team_car": (
        ("a driver portrait", "a portrait photo of a racing driver", "object"),
        ("a pit garage", "a photo of a pit garage with mechanics", "scene"),
        ("a road car", "a photo of an ordinary road car on a street", "object"),
        ("a grandstand", "a photo of a grandstand full of spectators", "scene"),
        ("a scale model", "a photo of a scale model racing car", "artwork"),
    ),
    "team": (
        ("an empty venue", "a photo of an empty stadium or arena", "scene"),
        ("a page of text", "a scanned document or page of text", "object"),
    ),
    "dish": (
        ("raw ingredients", "a photo of raw ingredients before cooking", "component"),
        ("a market stall", "a photo of fresh produce at a market stall", "component"),
        ("a restaurant front", "a photo of a restaurant front or sign", "scene"),
        ("a menu or package", "a photo of a menu, label or packaged product", "object"),
        ("a kitchen", "a photo of a kitchen with cooks", "scene"),
        ("a drawing", "a drawing or painting of food", "artwork"),
    ),
    "drink": (
        ("bottles on a shelf", "a photo of bottles on a shop shelf", "object"),
        ("a bar or cafe", "a photo of a bar or cafe interior", "scene"),
        ("raw ingredients", "a photo of raw fruit, leaves or beans", "component"),
        ("a menu or label", "a photo of a menu or product label", "object"),
        ("a drawing", "a drawing or advertisement of a drink", "artwork"),
    ),
    "animal": (
        ("an empty landscape", "a photo of a landscape with no animals", "scene"),
        ("a zoo sign or enclosure", "a photo of a zoo sign or an empty enclosure", "scene"),
        ("a drawing", "a drawing or illustration of an animal", "artwork"),
        ("a skeleton or specimen", "a photo of a skeleton or museum specimen", "artwork"),
        ("a toy", "a photo of a stuffed toy animal", "artwork"),
    ),
    "movie": (
        ("a cinema building", "a photo of a cinema building", "scene"),
        ("a premiere event", "a photo of people at a film premiere red carpet", "scene"),
        ("discs on a shelf", "a photo of DVD cases on a shelf", "object"),
        ("fan art", "an amateur fan drawing", "artwork"),
    ),
    "character": (
        ("cosplay", "a photo of a person in a cosplay costume", "variant"),
        ("a toy or figure", "a photo of an action figure or toy", "variant"),
        ("merchandise", "a photo of merchandise in a shop", "variant"),
        ("fan art", "an amateur fan drawing sketch", "variant"),
        ("a convention crowd", "a photo of a crowd at a fan convention", "scene"),
    ),
    "thing": (
        ("a page of text", "a scanned document or page of text", "object"),
        ("a logo", "a logo on a plain background", "object"),
    ),
}
# (single prompt, group prompt, rule): "block" penalises and stops high, "review" only stops
# high, "note" just says so.
GROUPS = {
    "person": ("a photo of one person", "a photo of a group of several people", "block"),
    "artist": ("a photo of one person", "a photo of a group of several people", "review"),
    "character": (
        "an image of a single character",
        "an image of a group of several characters",
        "block",
    ),
    "car": ("a photo of one car", "a photo of many cars parked together", "review"),
    "team_car": ("a photo of one racing car", "a photo of several racing cars together", "review"),
    "team": ("a photo of one player", "a photo of a whole team posing together", "note"),
    "dish": ("a photo of one dish", "a photo of a table with many different dishes", "review"),
    "drink": ("a photo of one drink", "a photo of many different drinks", "review"),
    "animal": ("a photo of one animal", "a photo of a herd or flock of animals", "note"),
    "movie": ("a single image", "a collage of many different images", "note"),
    "thing": ("a photo of a single object", "a photo of many different things", "note"),
}
KIND_LABELS = {
    "artist": "a musician",
    "car": "a car",
    "team_car": "a Formula One car",
    "team": "a team",
    "dish": "a dish",
    "drink": "a drink",
    "animal": "an animal",
    "movie": "a film image",
    "character": "a character image",
    "thing": "the right kind of subject",
}


@dataclass(frozen=True)
class Subject:
    category: str
    kind: str
    display: str  # what the picture should show, e.g. the song's artist or "Make Model"
    kind_label: str
    phrases: tuple  # normalized phrases that name the subject
    parts: tuple  # phrases that together also name it (car make + model)
    tokens: frozenset
    surname: str
    year: int | None
    year_tolerance: int | None  # None: years are not checked
    searchable: bool
    queries: tuple
    prompts: tuple
    generic: str
    alternatives: tuple  # (shown name, prompt) of the closest other subjects
    rivals: tuple  # (shown name, normalized phrase) that conflict when named instead
    distractors: tuple  # (label, prompt, type)
    single: str
    group: str
    group_rule: str


def team_kind(category, name, subtitle, peers):
    """F1 team cards target the team's car; other team cards the team. None for players."""
    if category not in PEOPLE or DRIVER_NUMBER.search(subtitle):
        return None
    key = normalize(name)
    heads = {normalize(lead(peer.subtitle)) for peer in peers} - {""}
    named_by_peers = any(key == head or key.startswith(f"{head} ") for head in heads)
    if named_by_peers or (category == "f1" and TEAM_NAME.search(name)):
        return "team_car" if category == "f1" else "team"
    return None


def kind_of(card, peers):
    if card.category in PEOPLE:
        return team_kind(card.category, card.name, card.subtitle, peers) or "person"
    if card.category == "food":
        return "drink" if DRINK.search(f"{card.name} {card.subtitle}") else "dish"
    if card.category == "characters":
        return "character"
    return KINDS.get(card.category, "thing")


def display_of(kind, name, subtitle):
    head = lead(subtitle)
    if kind == "artist" and head:
        return head
    if kind == "car" and head and not YEAR.search(head):
        return name if normalize(name).startswith(normalize(head)) else f"{head} {name}"
    return name


def context_of(kind, card):
    if kind in ("person",):
        return PEOPLE[card.category]
    if kind == "team":
        return SPORTS.get(card.category, "sports")
    if kind == "character":
        head = lead(card.subtitle)
        return "" if YEAR.search(head) else head
    return ""


def named_prompt(kind, display, year, context):
    if kind == "person":
        return f"a photo of {display}, {context}"
    if kind == "artist":
        return f"a photo of {display}, the musician"
    if kind == "car":
        return f"a photo of a {year} {display}" if year else f"a photo of a {display}"
    if kind == "team_car":
        season = f" {year}" if year else ""
        return f"a photo of the {display}{season} Formula One car"
    if kind == "team":
        return f"a photo of the {display} {context} team"
    if kind == "dish":
        return f"a photo of {display}, a prepared dish"
    if kind == "drink":
        return f"a photo of {display}, a drink"
    if kind == "animal":
        return f"a photo of {article(display)}"
    if kind == "movie":
        return f"a still from the film {display}" + (f" ({year})" if year else "")
    if kind == "character":
        return f"an image of {display} from {context}" if context else f"an image of {display}"
    return f"a photo of {display}"


def second_prompt(kind, display, year, context):
    return {
        "person": f"a portrait photo of {display}",
        "artist": f"a photo of {display} performing on stage",
        "car": f"a photo of the {display} car",
        "team_car": f"a {display} Formula One racing car on track",
        "dish": f"a plate of {display}",
        "drink": f"a glass of {display}",
        "animal": f"a wildlife photo of {article(display)}",
        "movie": f"the poster of the film {display}",
        "character": f"official artwork of {display}",
    }.get(kind, named_prompt(kind, display, year, context))


def generic_prompt(kind, context):
    if kind == "person":
        return f"a photo of {article(context)}"
    if kind == "team":
        return f"a photo of {article(context)} team"
    if kind == "character":
        return f"an image of a character from {context}" if context else "an image of a character"
    return {
        "artist": "a photo of a musician",
        "car": "a photo of a car",
        "team_car": "a photo of a Formula One racing car",
        "dish": "a photo of a plated dish of food",
        "drink": "a photo of a drink in a glass or cup",
        "animal": "a photo of an animal",
        "movie": "a film still or movie poster",
    }.get(kind, "a photo")


def closeness(name, other, same_head):
    a, b = normalize(name), normalize(other)
    score = SequenceMatcher(None, a, b).ratio()
    words_a, words_b = set(a.split()), set(b.split())
    if words_a and words_b:
        score += len(words_a & words_b) / len(words_a | words_b)
    if a == b:
        score += 2.0
    return score + (1.0 if same_head else 0.0)


def peer_subjects(card, kind, display, year, peers):
    """The closest other subjects: (closeness, shown name, year, head)."""
    own, own_head = normalize(display), normalize(lead(card.subtitle))
    seen, options = set(), []
    for peer in peers:
        # A peer has no category of its own: it belongs to the requesting card's category.
        peer_team = team_kind(card.category, peer.name, peer.subtitle, peers)
        if kind in ("team_car", "team") and peer_team is None:
            continue
        if kind == "person" and peer_team is not None:
            continue
        shown = display_of(kind, peer.name, peer.subtitle)
        peer_year = first_year(peer.subtitle) if kind in VERSIONED_KINDS else None
        key = (normalize(shown), peer_year)
        if not key[0] or key in seen:
            continue
        if key[0] == own and (kind not in VERSIONED_KINDS or peer_year == year):
            continue  # the same subject on another card (another pool or song)
        seen.add(key)
        head = lead(peer.subtitle)
        same_head = bool(own_head) and normalize(head) == own_head
        options.append((closeness(display, shown, same_head), shown, peer_year, head))
    options.sort(key=lambda option: -option[0])
    return options[:ALTERNATIVES]


def search_queries(kind, display, year):
    """Precise first, then broader. Only the public subject, category words and year."""
    phrase = quoted(display)
    if kind == "artist":
        pairs = (f"{phrase} concert", phrase)
    elif kind == "car":
        pairs = (f"{phrase} {year}", phrase) if year else (phrase, display)
    elif kind == "team_car":
        pairs = (f"{phrase} {year}" if year else phrase, f"{display} Formula One")
    else:
        pairs = (phrase, display)
    return tuple(dict.fromkeys(query.strip() for query in pairs if query.strip()))


def build_subject(card, peers):
    kind = kind_of(card, peers)
    year = first_year(card.subtitle)
    display = display_of(kind, card.name, card.subtitle)
    context = context_of(kind, card)
    phrase = normalize(display)
    words = phrase.split()
    parts = ()
    if kind == "car" and display != card.name:
        parts = (normalize(lead(card.subtitle)), normalize(card.name))
    options = peer_subjects(card, kind, display, year, peers)
    alternatives = tuple(
        (shown, named_prompt(kind, shown, peer_year, head if kind == "character" else context))
        for _, shown, peer_year, head in options
    )
    rivals = tuple(
        (shown, normalize(shown)) for _, shown, _, _ in options if normalize(shown) != phrase
    )
    distractors = list(DISTRACTORS.get(kind, PEOPLE_DISTRACTORS))
    if kind == "person" and card.category == "f1":
        distractors.append(("a racing car", "a photo of a racing car on a track", "object"))
    single, group, rule = GROUPS.get(kind, GROUPS["person"])
    searchable = card.category in SEARCHABLE and card.category not in LOCAL_ONLY
    tolerance = {"car": 0, "movie": 1, "team_car": 0}.get(kind)
    named_person = kind in ("person", "artist") and len(words) > 1
    return Subject(
        category=card.category,
        kind=kind,
        display=display,
        kind_label=article(context) if kind == "person" else KIND_LABELS.get(kind, "a picture"),
        phrases=(phrase,) if phrase else (),
        parts=parts,
        tokens=frozenset(words) - STOPWORDS,
        surname=words[-1] if named_person and len(words[-1]) > 3 else "",
        year=year,
        year_tolerance=tolerance if year else None,
        searchable=searchable,
        queries=search_queries(kind, display, year) if searchable else (),
        prompts=(
            named_prompt(kind, display, year, context),
            second_prompt(kind, display, year, context),
        ),
        generic=generic_prompt(kind, context),
        alternatives=alternatives,
        rivals=rivals,
        distractors=tuple(distractors),
        single=single,
        group=group,
        group_rule=rule,
    )


# Metadata evidence ------------------------------------------------------------------------------


@dataclass(frozen=True)
class Meta:
    level: str  # "exact" | "partial" | "none"
    rivals: tuple  # other subjects the text names
    multi: bool  # the title suggests several people
    year: str  # "match" | "conflict" | "unclear" | "n/a"
    year_seen: int | None


def read_metadata(subject, title, text, tags=""):
    strong = normalize(f"{title} {text}")
    weak = normalize(tags)
    words = set(strong.split())
    if any(has_phrase(strong, phrase) for phrase in subject.phrases) or (
        subject.parts and all(has_phrase(strong, part) for part in subject.parts)
    ):
        level = "exact"
    elif (
        any(has_phrase(weak, phrase) for phrase in subject.phrases)
        or (len(subject.tokens) > 1 and subject.tokens <= words)
        or has_phrase(strong, subject.surname)
    ):
        level = "partial"
    else:
        level = "none"
    rest = strong
    for phrase in subject.phrases:
        rest = drop_phrase(rest, phrase)
    rivals = tuple(shown for shown, phrase in subject.rivals if has_phrase(rest, phrase))
    multi = subject.group_rule == "block" and bool(MULTI.search(normalize(title)))
    verdict, seen = year_verdict(subject, strong, title)
    return Meta(level, rivals, multi, verdict, seen)


def named_years(subject, text, title):
    """Four-digit years next to the subject's name in the text, or in brackets in the title."""
    tokens = text.split()
    marks = [index for index, token in enumerate(tokens) if token in subject.tokens]
    years = [
        int(token)
        for index, token in enumerate(tokens)
        if YEAR.fullmatch(token)
        and token not in subject.tokens
        and any(abs(index - mark) <= 2 for mark in marks)
    ]
    years += [int(found) for found in re.findall(r"\((\d{4})\)", title) if YEAR.fullmatch(found)]
    return [found for found in years if str(found) not in subject.tokens]


def year_verdict(subject, strong, title):
    """Years written next to the subject's name (model year, season, release), not photo dates."""
    if subject.year is None or subject.year_tolerance is None:
        return "n/a", None
    years = named_years(subject, strong, title)
    if subject.kind == "car":
        # A model year in the title outranks the description, which can name a whole generation;
        # any other year next to the name there rules the match out.
        titled = named_years(subject, normalize(title), title)
        wrong = [found for found in titled if abs(found - subject.year) > subject.year_tolerance]
        if wrong:
            return "conflict", wrong[0]
        years = titled or years
    if not years:
        return "unclear", None
    if any(abs(found - subject.year) <= subject.year_tolerance for found in years):
        return "match", None
    return "conflict", years[0]


# Pictures ---------------------------------------------------------------------------------------


@dataclass
class Picture:
    order: int
    sha256: str
    fmt: str
    width: int
    height: int
    title: str = ""
    source: str = ""
    credit: str = ""
    license: str = ""
    origin: str = ""
    provider: str = "local files"
    family: str = ""
    keys: frozenset = frozenset()
    text: str = ""
    tags: str = ""
    restrictions: str = ""
    path: Path | None = None  # private; never written to the answer
    data: bytes | None = None  # downloaded bytes awaiting storage
    lead_for_card: bool = False
    owner: bool = False
    other_card: str = ""
    view: Image.Image | None = None
    card_view: Image.Image | None = None
    dhash: int = 0
    quality: float = 0.0
    quality_notes: tuple = ()
    emb: np.ndarray | None = None
    card_emb: np.ndarray | None = None
    visual: dict | None = None
    meta: Meta | None = None


def flatten(image):
    if image.mode in ("RGBA", "LA", "PA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        base = Image.new("RGB", rgba.size, (255, 255, 255))
        base.paste(rgba, mask=rgba.getchannel("A"))
        return base
    return image.convert("RGB")


def decode(data, max_pixels):
    """(format, width, height, analysis view). Never changes the stored bytes."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        try:
            image = Image.open(io.BytesIO(data))
            fmt = FORMATS.get(image.format or "")
            if fmt is None:
                raise ImageRejected("unreadable")
            width, height = image.size
            if width < 1 or height < 1 or width * height > max_pixels:
                raise ImageRejected("too large")
            if image.getexif().get(ORIENTATION_TAG, 1) in (5, 6, 7, 8):
                width, height = height, width
            if fmt == "jpg":
                image.draft("RGB", (ANALYSIS_SIDE, ANALYSIS_SIDE))
            image.load()
            view = flatten(ImageOps.exif_transpose(image) or image)
            view.thumbnail((ANALYSIS_SIDE, ANALYSIS_SIDE), Image.Resampling.LANCZOS)
        except ImageRejected:
            raise
        except Exception:  # any decoder failure on untrusted bytes means "not a usable picture"
            raise ImageRejected("unreadable") from None
    return fmt, width, height, view


def dhash(image):
    small = np.asarray(image.convert("L").resize((9, 8), Image.Resampling.BOX), dtype=np.int16)
    return int.from_bytes(np.packbits(small[:, 1:] > small[:, :-1]).tobytes(), "big")


def informative(value):
    return 8 <= value.bit_count() <= 56


def assess_quality(width, height, card):
    """0-1 usefulness at card size: resolution, crop, sharpness and exposure of the card crop."""
    notes = []
    short = min(width, height)
    if short >= 600:
        resolution = 1.0
    elif short >= 400:
        resolution = 0.85
    elif short >= 200:
        resolution = 0.55
        notes.append(f"Quality: only {short} px on the short side")
    else:
        resolution = 0.15
        notes.append(f"Quality: only {short} px, too small for the card")
    shape = 1.0
    if not 0.55 <= width / height <= 1.6:
        shape = 0.7
        notes.append("Quality: needs heavy cropping for the portrait card")
    gray = np.asarray(card.convert("L"), dtype=np.float32)
    edges = (
        4 * gray[1:-1, 1:-1] - gray[:-2, 1:-1] - gray[2:, 1:-1] - gray[1:-1, :-2] - gray[1:-1, 2:]
    )
    sharpness = clamp((float(edges.var()) - 20.0) / 300.0)
    exposure = 1.0
    mean, spread = float(gray.mean()), float(gray.std())
    if mean < 35 or mean > 225:
        exposure = 0.6
        notes.append("Quality: very dark or very bright")
    if spread < 12:
        exposure *= 0.5
        notes.append("Quality: almost flat, little detail")
    if sharpness < 0.15:
        notes.append("Quality: soft at card size")
    quality = resolution * shape * exposure * (0.55 + 0.45 * sharpness)
    if quality >= 0.7 and not notes:
        notes.append(f"Quality: {width}x{height}, clear at card size")
    return quality, tuple(notes)


def ingest(payload, max_pixels, order, **fields):
    """A Picture ready for comparison, or raises ImageRejected."""
    fmt, width, height, view = decode(payload, max_pixels)
    card = ImageOps.fit(view, CARD_SIZE, Image.Resampling.LANCZOS, centering=(0.5, 0.4))
    quality, notes = assess_quality(width, height, card)
    return Picture(
        order=order,
        sha256=hashlib.sha256(payload).hexdigest(),
        fmt=fmt,
        width=width,
        height=height,
        view=view,
        card_view=card,
        dhash=dhash(view),
        quality=quality,
        quality_notes=notes,
        **fields,
    )


def resolve_local(path_text, finder_real):
    """The real path of an allowed local picture, or None."""
    path = Path(path_text)
    if not path.is_absolute() or path.suffix.lower() not in EXTENSIONS:
        return None
    try:
        if path.is_symlink():
            return None
        real = Path(os.path.realpath(path))
    except (OSError, ValueError):
        return None
    return real if finder_real in real.parents else None


def read_file(real, max_bytes=MAX_LOCAL_BYTES):
    """Bytes of a regular file, opened without following a final link."""
    try:
        handle = os.open(real, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
    except OSError:
        raise ImageRejected("unreadable") from None
    with os.fdopen(handle, "rb") as file:
        info = os.fstat(file.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise ImageRejected("refused")
        if info.st_size > max_bytes:
            raise ImageRejected("too large")
        data = file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise ImageRejected("too large")
    return data


def store_object(objects_dir, sha, fmt, data):
    """Content-addressed, unchanged bytes; an existing object is kept."""
    objects_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    if objects_dir.is_symlink() or not objects_dir.is_dir():
        raise OSError("the objects folder is not a plain directory")
    target = objects_dir / f"{sha}.{fmt}"
    if target.is_file() and not target.is_symlink():
        return
    handle, temporary = tempfile.mkstemp(dir=objects_dir, prefix=".incoming-", suffix=f".{fmt}")
    try:
        with os.fdopen(handle, "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, target)
    except BaseException:
        Path(temporary).unlink(missing_ok=True)
        raise


def source_keys(*urls):
    """Identity of a source file, so a repost found elsewhere is not fetched twice."""
    keys = set()
    for url in urls:
        if not url:
            continue
        try:
            parts = urllib.parse.urlsplit(url)
        except ValueError:
            continue
        host = (parts.hostname or "").lower()
        path = urllib.parse.unquote(parts.path)
        file_page = re.search(r"/(?:wiki/)?File:([^/]+)$", path)
        upload = re.match(r"/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/]+)", path)
        flickr = re.match(r"/photos/[^/]+/(\d+)", path) or re.match(r"/\d+/(\d+)_", path)
        if host.endswith(("wikimedia.org", "wikipedia.org")) and (file_page or upload):
            keys.add("commons:" + normalize((file_page or upload).group(1)))
        elif host.endswith(("flickr.com", "staticflickr.com")) and flickr:
            keys.add("flickr:" + flickr.group(1))
        elif host:
            keys.add(host + path.rstrip("/").lower())
    return frozenset(keys)


def family_of(origin, credit, source, sha):
    """Independence group: the same author counts once, whichever site reposted the picture."""
    who = normalize(credit)
    if who:
        return f"credit:{who}"
    try:
        host = (urllib.parse.urlsplit(source).hostname or "") if source else ""
    except ValueError:
        host = ""
    return f"{origin or 'local'}:{host or sha[:16]}"


# Local CLIP model -------------------------------------------------------------------------------

DTYPES = {
    "tensor(float)": np.float32,
    "tensor(float16)": np.float16,
    "tensor(double)": np.float64,
    "tensor(int64)": np.int64,
    "tensor(int32)": np.int32,
}


@dataclass(frozen=True)
class Preprocess:
    size: int = CLIP_SIDE
    crop: int = CLIP_SIDE
    mean: tuple = CLIP_MEAN
    std: tuple = CLIP_STD
    resample: int = Image.Resampling.BICUBIC


def read_preprocess(path):
    """Standard CLIP preparation; the config may only adjust sizes and statistics."""
    try:
        config = json.loads(Path(path).read_text("utf-8"))
    except (OSError, ValueError):
        config = {}
    config = config if isinstance(config, dict) else {}

    def edge(value, *keys):
        if isinstance(value, dict):
            value = next((value[key] for key in keys if isinstance(value.get(key), int)), None)
        ok = isinstance(value, int) and not isinstance(value, bool) and 32 <= value <= 1024
        return value if ok else CLIP_SIDE

    def triple(value, default):
        ok = isinstance(value, list) and len(value) == 3
        ok = ok and all(isinstance(item, (int, float)) and 0 < item < 1 for item in value)
        return tuple(float(item) for item in value) if ok else default

    size = edge(config.get("size"), "shortest_edge", "height")
    code = config.get("resample", 3)
    return Preprocess(
        size=size,
        crop=edge(config.get("crop_size", size), "height", "shortest_edge"),
        mean=triple(config.get("image_mean"), CLIP_MEAN),
        std=triple(config.get("image_std"), CLIP_STD),
        resample=code if code in (0, 1, 2, 3, 4, 5) else Image.Resampling.BICUBIC,
    )


class OnnxClip:
    """CLIP image and text towers on onnxruntime (CPU); rows come back unit-normalized."""

    def __init__(self, vision, text, tokenizer, preprocess=Preprocess()):
        self.vision, self.text, self.tokenizer = vision, text, tokenizer
        self.preprocess = preprocess
        self.mean = np.asarray(preprocess.mean, dtype=np.float32)
        self.std = np.asarray(preprocess.std, dtype=np.float32)
        self.cache = {}

    def pixels(self, image):
        size, crop = self.preprocess.size, self.preprocess.crop
        width, height = image.size
        scale = size / min(width, height)
        resized = image.convert("RGB").resize(
            (max(crop, round(width * scale)), max(crop, round(height * scale))),
            Image.Resampling(self.preprocess.resample),
        )
        left, top = (resized.width - crop) // 2, (resized.height - crop) // 2
        array = np.asarray(resized.crop((left, top, left + crop, top + crop)), dtype=np.float32)
        return ((array / 255.0 - self.mean) / self.std).transpose(2, 0, 1)

    def embed_images(self, images):
        batch = np.stack([self.pixels(image) for image in images]).astype(np.float32)
        return self._run(self.vision, {"pixel_values": batch}, "image_embeds")

    def embed_texts(self, texts):
        missing = [text for text in dict.fromkeys(texts) if text not in self.cache]
        if missing:
            encoded = self.tokenizer.encode_batch(missing)
            ids = np.asarray([item.ids for item in encoded], dtype=np.int64)
            mask = np.asarray([item.attention_mask for item in encoded], dtype=np.int64)
            rows = self._run(self.text, {"input_ids": ids, "attention_mask": mask}, "text_embeds")
            self.cache.update(zip(missing, rows))
        return np.stack([self.cache[text] for text in texts])

    def _run(self, session, arrays, preferred):
        inputs = session.get_inputs()
        count = len(next(iter(arrays.values())))
        step = count
        for spec in inputs:
            dims = list(getattr(spec, "shape", None) or [])
            if dims and isinstance(dims[0], int) and dims[0] > 0:
                step = min(step, dims[0])
        names = [output.name for output in session.get_outputs()]
        chunks = []
        for start in range(0, count, max(1, step)):
            feed = {}
            for spec in inputs:
                value = self._input(spec.name, arrays, start, max(1, step))
                feed[spec.name] = value.astype(DTYPES.get(spec.type, np.float32), copy=False)
            chunks.append(self._pick(names, session.run(None, feed), preferred))
        rows = np.concatenate(chunks).astype(np.float32)
        if rows.ndim != 2 or rows.shape[0] != count:
            raise RuntimeError("unexpected model output shape")
        return rows / np.maximum(np.linalg.norm(rows, axis=1, keepdims=True), 1e-12)

    @staticmethod
    def _input(name, arrays, start, step):
        lowered = name.lower()
        for key, value in arrays.items():
            if key in lowered:
                return value[start : start + step]
        ids = arrays.get("input_ids")
        if ids is not None:
            part = ids[start : start + step]
            if "position" in lowered:
                return np.broadcast_to(np.arange(part.shape[1]), part.shape)
            if "token_type" in lowered:
                return np.zeros_like(part)
        raise RuntimeError("unsupported model input")

    @staticmethod
    def _pick(names, outputs, preferred):
        if preferred in names:
            return np.asarray(outputs[names.index(preferred)])
        for name, value in zip(names, outputs):
            if "embed" in name.lower():
                return np.asarray(value)
        for value in outputs:
            if np.ndim(value) == 2:
                return np.asarray(value)
        raise RuntimeError("the model has no embedding output")


def load_clip(model_dir):
    """(model, None) or (None, reason). A missing or broken model never stops local ranking."""
    paths = [Path(model_dir) / name for name in MODEL_FILES]
    if not all(path.is_file() for path in paths):
        return None, "The visual model files are missing"
    try:
        import onnxruntime
        from tokenizers import Padding, Tokenizer, Truncation
    except ImportError:
        return None, "The visual model runtime is not installed"
    try:
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = MODEL_THREADS
        options.inter_op_num_threads = 1
        options.log_severity_level = 3
        vision, text = (
            onnxruntime.InferenceSession(
                str(path), sess_options=options, providers=["CPUExecutionProvider"]
            )
            for path in paths[:2]
        )
        # tokenizers 1.x: configure the builder, then compile it into the encoder OnnxClip uses.
        tokenizer = Tokenizer.from_file(str(paths[2]))
        pad_id = tokenizer.compile().token_to_id(PAD_TOKEN)
        tokenizer.truncation = Truncation(max_length=CONTEXT)
        tokenizer.padding = Padding(
            length=CONTEXT, pad_id=pad_id if pad_id is not None else 0, pad_token=PAD_TOKEN
        )
        tokenizer = tokenizer.compile()
        preprocess = read_preprocess(paths[3])
    except Exception:  # a damaged or incompatible model degrades to ranking without it
        return None, "The visual model could not be loaded"
    return OnnxClip(vision, text, tokenizer, preprocess), None


def embed(model, subject, pictures):
    """Image-vs-text evidence for every picture, plus embeddings for picture-vs-picture checks."""
    texts = [
        *subject.prompts,
        subject.generic,
        *(prompt for _, prompt in subject.alternatives),
        *(prompt for _, prompt, _ in subject.distractors),
        subject.single,
        subject.group,
    ]
    vectors = np.stack([unit(row) for row in model.embed_texts(texts)])
    count, alternatives = len(subject.prompts), len(subject.alternatives)
    named = unit(vectors[:count].mean(axis=0))
    generic = vectors[count]
    others = vectors[count + 1 : count + 1 + alternatives]
    distractors = vectors[count + 1 + alternatives : -2]
    single, group = vectors[-2], vectors[-1]
    views = [picture.view for picture in pictures] + [picture.card_view for picture in pictures]
    rows = []
    for start in range(0, len(views), EMBED_BATCH):
        rows.extend(unit(row) for row in model.embed_images(views[start : start + EMBED_BATCH]))

    def kind_share(vector):
        """(name gain over the generic prompt, shares of right kind vs each distractor)."""
        named_sim, generic_sim = float(named @ vector), float(generic @ vector)
        shares = softmax([max(named_sim, generic_sim), *(distractors @ vector)])
        return named_sim - generic_sim, shares

    for index, picture in enumerate(pictures):
        picture.emb, picture.card_emb = rows[index], rows[len(pictures) + index]
        gain, shares = kind_share(picture.emb)
        card_gain, card_shares = kind_share(picture.card_emb)
        margin, peer = None, ""
        if alternatives:
            sims = others @ picture.emb
            best = int(np.argmax(sims))
            margin = float(named @ picture.emb) - float(sims[best])
            peer = subject.alternatives[best][0]
        label, kind, share = "", "", 0.0
        if len(distractors):
            # Similar distractors split their mass, so judge by type and name the strongest one.
            totals = {}
            for (_, _, kind_name), value in zip(subject.distractors, shares[1:]):
                totals[kind_name] = totals.get(kind_name, 0.0) + float(value)
            kind = max(totals, key=totals.get)
            top = max(
                (i for i, item in enumerate(subject.distractors) if item[2] == kind),
                key=lambda i: shares[1 + i],
            )
            label, share = subject.distractors[top][0], totals[kind]
        picture.visual = {
            "fit": float(shares[0]),
            "gain": gain,
            "margin": margin,
            "peer": peer,
            "distractor": (label, kind, share),
            "group": float(softmax([single @ picture.emb, group @ picture.emb])[1]),
            "fades": float(shares[0]) - float(card_shares[0]) > FADE_FIT
            or gain - card_gain > FADE_GAIN,
        }


# Network policy ---------------------------------------------------------------------------------


def check_url(url, hosts):
    """The lowercase host of an https URL on the allowlist; raises Refused otherwise."""
    try:
        parts = urllib.parse.urlsplit(url)
        port = parts.port
    except (ValueError, TypeError):
        raise Refused("not a valid URL") from None
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or parts.username or parts.password or port not in (None, 443):
        raise Refused("only plain https URLs are allowed")
    if host not in hosts:
        raise Refused("the host is not on the allowlist")
    return host


class RedirectGuard(urllib.request.HTTPRedirectHandler):
    """Follows at most MAX_REDIRECTS hops, each to an allowlisted https host; none for APIs."""

    max_redirections = MAX_REDIRECTS

    def __init__(self, hosts):
        super().__init__()
        self.hosts = frozenset(hosts)

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urljoin(req.full_url, newurl)
        try:
            if not self.hosts:
                raise Refused("API answers may not redirect")
            check_url(target, self.hosts)
        except Refused:
            if fp is not None:
                fp.close()
            raise
        return super().redirect_request(req, fp, code, msg, headers, newurl)


@dataclass(frozen=True)
class Reply:
    status: int
    url: str
    content_type: str
    body: bytes


class UrlTransport:
    """HTTPS GET with certificate checks, guarded redirects and a byte cap."""

    def get(self, url, *, redirect_hosts, accept, max_bytes, timeout):
        opener = urllib.request.build_opener(
            RedirectGuard(redirect_hosts),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()),
        )
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
        try:
            with opener.open(request, timeout=timeout) as response:
                length = response.headers.get("Content-Length", "")
                if length.isdigit() and int(length) > max_bytes:
                    raise FetchError("the answer is too large")
                body = response.read(max_bytes + 1)
                if len(body) > max_bytes:
                    raise FetchError("the answer is too large")
                return Reply(
                    response.status, response.geturl(), response.headers.get_content_type(), body
                )
        except urllib.error.HTTPError as error:
            error.close()
            retry = error.code in (500, 502, 504)
            raise FetchError(f"HTTP {error.code}", error.code, retry=retry) from None
        except (urllib.error.URLError, TimeoutError, OSError, http.client.HTTPException):
            raise FetchError("the service did not answer", retry=True) from None


class Net:
    """Paced, capped and time-budgeted access to the search APIs and the image hosts."""

    def __init__(self, transport=None, *, clock=time.monotonic, sleep=time.sleep):
        self.transport = transport or UrlTransport()
        self.clock, self.sleep = clock, sleep
        self.deadline = clock() + SEARCH_BUDGET_S
        self.ready_at = {}
        self.api_calls = 0
        self.downloads = 0

    def remaining(self):
        return self.deadline - self.clock()

    def _timeout(self, lane, interval):
        wait = self.ready_at.get(lane, 0.0) - self.clock()
        if wait > 0:
            if wait >= self.remaining() - 2:
                raise FetchError("the search time budget is used up", budget=True)
            self.sleep(wait)
        left = self.remaining()
        if left < 2:
            raise FetchError("the search time budget is used up", budget=True)
        self.ready_at[lane] = self.clock() + interval
        return min(REQUEST_TIMEOUT_S, left)

    def api(self, url):
        host = check_url(url, API_HOSTS)
        if self.api_calls >= MAX_API_CALLS:
            raise FetchError("the search request cap is reached", budget=True)
        timeout = self._timeout(host, API_INTERVAL_S)
        self.api_calls += 1
        reply = self.transport.get(
            url,
            redirect_hosts=frozenset(),
            accept="application/json",
            max_bytes=MAX_API_BYTES,
            timeout=timeout,
        )
        if check_url(reply.url or url, API_HOSTS) != host:
            raise Refused("another host answered")
        if reply.status != 200:
            raise FetchError(f"HTTP {reply.status}", reply.status)
        if "json" not in reply.content_type:
            raise FetchError("the answer is not JSON")
        try:
            data = json.loads(reply.body.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise FetchError("the answer is not JSON") from None
        if not isinstance(data, dict):
            raise FetchError("the answer is not a JSON object")
        return data

    def image(self, url):
        host = check_url(url, IMAGE_HOSTS)
        if self.downloads >= MAX_DOWNLOADS:
            raise FetchError("the download cap is reached", budget=True)
        timeout = self._timeout(f"image:{host}", IMAGE_INTERVAL_S)
        self.downloads += 1
        reply = self.transport.get(
            url,
            redirect_hosts=IMAGE_HOSTS,
            accept=IMAGE_ACCEPT,
            max_bytes=MAX_IMAGE_BYTES,
            timeout=timeout,
        )
        check_url(reply.url or url, IMAGE_HOSTS)
        if reply.status != 200:
            raise FetchError(f"HTTP {reply.status}", reply.status)
        if reply.content_type not in IMAGE_TYPES:
            raise FetchError("not a JPEG, PNG or WebP picture")
        return reply.body


# Providers --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Lead:
    url: str
    title: str
    source: str
    credit: str
    license: str
    origin: str
    provider: str
    family: str
    keys: frozenset
    text: str = ""
    tags: str = ""
    restrictions: str = ""


def https_or_blank(url):
    url = clean(url, 1000)
    return url if url.startswith("https://") else ""


def commons_thumb(url, width=None):
    """A Commons original as a standard-step thumbnail; '' for formats without such thumbs."""
    found = re.match(
        r"^https://upload\.wikimedia\.org/wikipedia/commons/([0-9a-f])/([0-9a-f]{2})/([^/?#]+)$",
        url,
    )
    if not found:
        return url
    first, pair, name = found.groups()
    if not name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
        return ""
    if width is not None and width <= THUMB_WIDTH:
        return url
    return f"https://upload.wikimedia.org/wikipedia/commons/thumb/{first}/{pair}/{name}/{THUMB_WIDTH}px-{name}"


def commons_leads(net, query):
    params = {
        "action": "query",
        "format": "json",
        "formatversion": "2",
        "generator": "search",
        "gsrsearch": f"{query} filetype:bitmap",
        "gsrnamespace": "6",
        "gsrlimit": str(RESULTS_PER_QUERY),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": str(THUMB_WIDTH),
        "iiextmetadatafilter": "Artist|Credit|LicenseShortName|UsageTerms|ImageDescription|"
        "ObjectName|Categories|Restrictions",
        "iiextmetadatalanguage": "en",
    }
    data = net.api(f"{COMMONS_API}?{urllib.parse.urlencode(params)}")
    return imageinfo_leads(data)


def api_error(data):
    """MediaWiki answers some failures with HTTP 200 and an "error" object: report them as
    trouble, never as an empty result, and never echo the service's own text."""
    if "error" not in data:
        return
    error = data.get("error")
    code = clean(error.get("code"), 80).lower() if isinstance(error, dict) else ""
    if code == "ratelimited":
        raise FetchError("the service rate limited the request", 429)
    if "busy" in code or code in ("maxlag", "readonly"):
        raise FetchError("the service is busy", 503)
    raise FetchError("the service reported an error")


def imageinfo_leads(data, *, shared_only=False):
    """Leads from a MediaWiki imageinfo answer. shared_only (an article on another wiki): only
    Commons files, with a Wikimedia thumbnail and their Commons description page."""
    api_error(data)
    query_part = data.get("query")
    pages = query_part.get("pages") if isinstance(query_part, dict) else None
    if not isinstance(pages, list):
        return [], set()
    pages = sorted(
        (page for page in pages if isinstance(page, dict)),
        key=lambda page: page["index"] if isinstance(page.get("index"), int) else 10**6,
    )
    thumb_hosts = WIKIMEDIA_IMAGE_HOSTS if shared_only else IMAGE_HOSTS
    leads, off_list = [], set()
    for page in pages:
        if shared_only and page.get("imagerepository") != "shared":
            continue  # the wiki's own upload, often non-free: never a lead
        infos = page.get("imageinfo")
        info = infos[0] if isinstance(infos, list) and infos and isinstance(infos[0], dict) else {}
        if info.get("mime") not in COMMONS_MIME:
            continue
        thumb = clean(info.get("thumburl"), 1000)
        try:
            check_url(thumb, thumb_hosts)
        except Refused:
            off_list.add(thumb)
            continue
        meta = info.get("extmetadata") if isinstance(info.get("extmetadata"), dict) else {}

        def value(key, limit=MAX_TEXT, meta=meta):
            entry = meta.get(key)
            return strip_html(entry.get("value") if isinstance(entry, dict) else "", limit)

        title = re.sub(r"^File:|\.[A-Za-z0-9]{2,5}$", "", clean(page.get("title")))
        page_url = https_or_blank(info.get("descriptionurl"))
        if page_url:
            try:
                check_url(page_url, {"commons.wikimedia.org"})
            except Refused:
                page_url = ""
        if shared_only and not page_url:
            continue  # credit and license must come from the file's own Commons page
        credit = value("Artist", 200) or value("Credit", 200)
        text = " ".join(
            (value("ObjectName"), value("ImageDescription", 600), value("Categories", 600))
        ).replace("|", " ")
        leads.append(
            Lead(
                url=thumb,
                title=title,
                source=page_url,
                credit=credit,
                license=value("LicenseShortName", 80) or value("UsageTerms", 120),
                origin="commons",
                provider=COMMONS_NAME,
                family=family_of("commons", credit, page_url, title),
                keys=source_keys(page_url, thumb),
                text=text,
                restrictions=value("Restrictions", 120).replace("|", ", "),
            )
        )
    return leads, off_list


def license_label(code, version):
    code, version = clean(code, 20).lower(), clean(version, 10)
    if not code:
        return ""
    if code == "cc0":
        return f"CC0 {version}".strip()
    if code == "pdm":
        return f"Public Domain Mark {version}".strip()
    return f"CC {code.upper()} {version}".strip()


def openverse_leads(net, query):
    params = {"q": query, "page_size": "20", "mature": "false"}
    data = net.api(f"{OPENVERSE_API}?{urllib.parse.urlencode(params)}")
    results = data.get("results")
    if not isinstance(results, list):
        return [], set()
    leads, off_list = [], set()
    for item in results[:RESULTS_PER_QUERY]:
        if not isinstance(item, dict) or item.get("mature") is True:
            continue
        if clean(item.get("filetype"), 10).lower() in SKIPPED_FILETYPES:
            continue
        url = clean(item.get("url"), 1000)
        url = re.sub(r"^https://farm\d+\.staticflickr\.com/", "https://live.staticflickr.com/", url)
        width = item.get("width") if isinstance(item.get("width"), int) else None
        url = commons_thumb(url, width)
        try:
            check_url(url, IMAGE_HOSTS)
        except Refused:
            off_list.add(url or clean(item.get("id")))
            continue
        source_name = normalize(item.get("source") or item.get("provider"))
        origin = "commons" if source_name == "wikimedia" else source_name.replace(" ", "-")
        landing = https_or_blank(item.get("foreign_landing_url"))
        credit = clean(item.get("creator"), 200)
        tags = item.get("tags") if isinstance(item.get("tags"), list) else []
        leads.append(
            Lead(
                url=url,
                title=clean(item.get("title")),
                source=landing,
                credit=credit,
                license=license_label(item.get("license"), item.get("license_version")),
                origin=origin or "openverse",
                provider="Openverse",
                family=family_of(origin or "openverse", credit, landing, clean(item.get("id"))),
                keys=source_keys(landing, url),
                tags=" ".join(clean(tag.get("name"), 60) for tag in tags if isinstance(tag, dict)),
            )
        )
    return leads, off_list


COMMONS_NAME = "Wikimedia Commons"
PROVIDERS = ((COMMONS_NAME, commons_leads), ("Openverse", openverse_leads))


def search_once(net, search, query):
    try:
        return search(net, query)
    except FetchError as error:
        if not error.retry or net.remaining() < RETRY_WAIT_S + 4:
            raise
        net.sleep(RETRY_WAIT_S)
        return search(net, query)


def trouble_text(error):
    if isinstance(error, Refused):
        return "refused an answer outside the network policy"
    if error.status == 429:
        return "rate limited, try again later"
    if error.status == 503:
        return "busy or rate limited, try again later"
    if error.budget:
        return "stopped at the search time or request budget"
    return "unavailable"


ARTICLE_NAME = "Wikipedia article fallback"
ARTICLE_UNSAFE = re.compile(r"[:|#<>\[\]{}]")  # namespaces, title lists, characters no title has


def article_titles(display):
    """The public subject as exact English Wikipedia titles: as shown and in sentence case
    ("Red panda"). None when it could be a namespace, a title list or a private path."""
    title = public_text(display)
    if not title or ARTICLE_UNSAFE.search(title) or len(title.encode("utf-8")) > 255:
        return ()
    return tuple(dict.fromkeys((title, title[:1].upper() + title[1:].lower())))


def rank_article_leads(subject, leads):
    """Pictures whose own title or caption names the subject (and its year) first; icons and
    unrelated pictures last. The article's title is never read as a caption."""

    def rank(item):
        meta = read_metadata(subject, item.title, item.text)
        level = {"exact": 0, "partial": 1}.get(meta.level, 2)
        return level, {"match": 0, "conflict": 2}.get(meta.year, 1), len(meta.rivals)

    return sorted(leads, key=rank)


def article_leads(net, subject):
    """The Commons files on the subject's same-name English Wikipedia article: one request for
    exact titles, never a search. Appearing there is no evidence of who a picture shows."""
    params = {
        "action": "query",
        "format": "json",
        "formatversion": "2",
        "redirects": "1",
        "titles": "|".join(article_titles(subject.display)),
        "generator": "images",
        "gimlimit": str(ARTICLE_IMAGES),
        "prop": "imageinfo",
        "iiurlwidth": str(THUMB_WIDTH),
        "iiprop": "url|size|mime|extmetadata",
        "iiextmetadatafilter": "Artist|Credit|LicenseShortName|ImageDescription",
    }
    data = net.api(f"{WIKIPEDIA_API}?{urllib.parse.urlencode(params)}")
    leads, off_list = imageinfo_leads(data, shared_only=True)
    return rank_article_leads(subject, leads), off_list


def article_allowed(net, subject, lead_count, limited):
    """Only real-world subjects with few new search leads, while the request and time budgets
    last and Wikimedia has not rate limited this run."""
    return (
        subject.searchable
        and subject.category not in LOCAL_ONLY
        and subject.kind in REAL_KINDS
        and lead_count < FEW_LEADS
        and COMMONS_NAME not in limited
        and bool(article_titles(subject.display))
        and net.api_calls < MAX_API_CALLS
        and net.remaining() >= ARTICLE_MIN_S
    )


def article_fallback(net, subject, owners, reposts):
    """(new leads, off-list URLs, reposts, note). Article pictures are Commons files: the same
    family as the Commons search, deduplicated by source keys, so a repost never adds weight."""
    try:
        leads, off_list = article_leads(net, subject)
    except (FetchError, Refused) as error:
        return [], set(), 0, f"{ARTICLE_NAME}: {trouble_text(error)}; continued without it."
    added, duplicates = [], 0
    for item in leads:
        if len(added) >= ARTICLE_LEADS:
            break
        seen = {owners[key] for key in item.keys if key in owners}
        if seen:
            if seen - {COMMONS_NAME} and not item.keys & reposts:
                reposts |= item.keys
                duplicates += 1
            continue
        owners.update(dict.fromkeys(item.keys, COMMONS_NAME))
        added.append(item)
    note = (
        f"{ARTICLE_NAME}: few search results, so the Commons pictures on the same-name article "
        f"were checked ({len(added)} new)."
    )
    return added, off_list, duplicates, note


def discover(net, subject, known_keys):
    """New leads from both providers, precise queries first, interleaved for source diversity.
    Few new leads add the Commons pictures of the subject's same-name Wikipedia article."""
    found = {name: [] for name, _ in PROVIDERS}
    owners = dict.fromkeys(known_keys, "local")
    trouble, off_list, reposts, duplicates = {}, set(), set(), 0
    limited = set()  # providers that answered 429: Wikimedia's blocks the article fallback
    for index, query in enumerate(subject.queries):
        for name, search in PROVIDERS:
            if name in trouble or (index and len(found[name]) >= ENOUGH_LEADS):
                continue
            try:
                leads, skipped = search_once(net, search, query)
            except (FetchError, Refused) as error:
                trouble[name] = trouble_text(error)
                if isinstance(error, FetchError) and error.status == 429:
                    limited.add(name)
                continue
            off_list |= skipped
            for item in leads:
                seen = {owners[key] for key in item.keys if key in owners}
                if seen:
                    if seen - {name} and not item.keys & reposts:
                        reposts |= item.keys  # found again elsewhere: one repost, counted once
                        duplicates += 1
                    continue
                owners.update(dict.fromkeys(item.keys, name))
                found[name].append(item)
    lists = [found[name] for name, _ in PROVIDERS]
    ordered = [item for row in zip_longest_lists(lists) for item in row]
    answered = [f"{name} ({len(found[name])} new)" for name, _ in PROVIDERS if name not in trouble]
    notes = [f"Searched {' and '.join(answered)}." if answered else "No search service answered."]
    notes += [f"{name}: {text}; continued without it." for name, text in trouble.items()]
    if article_allowed(net, subject, len(ordered), limited):
        added, skipped, repeated, note = article_fallback(net, subject, owners, reposts)
        ordered += added
        off_list |= skipped
        duplicates += repeated
        notes.append(note)
    if off_list:
        notes.append(
            f"{len(off_list)} results on hosts outside the download allowlist were skipped."
        )
    return ordered, notes, duplicates


def zip_longest_lists(lists):
    for index in range(max((len(row) for row in lists), default=0)):
        yield [row[index] for row in lists if index < len(row)]


# Grouping and judging ---------------------------------------------------------------------------


@dataclass
class Group:
    """One distinct picture: reposts, thumbnails and re-encodes count once."""

    members: list
    rep: Picture
    families: frozenset
    level: str = "none"
    rivals: tuple = ()
    multi: bool = False
    year: str = "n/a"
    year_seen: int | None = None
    owner_labelled: bool = False
    lead: bool = False
    owner: bool = False
    provenance: str = "none"
    corroboration: int = 0
    resembles: str = ""
    same_as_other: str = ""
    hard: bool = False
    soft: bool = False
    gates: dict = field(default_factory=dict)
    score: int = 0
    confidence: str = "low"
    lines: dict = field(default_factory=dict)


def same_picture(a, b):
    if a.sha256 == b.sha256:
        return True
    if abs(math.log((a.width / a.height) / (b.width / b.height))) > ASPECT_SAME:
        return False
    cosine = float(a.emb @ b.emb) if a.emb is not None and b.emb is not None else None
    if cosine is not None and cosine >= DUPLICATE_COS:
        return True
    close = informative(a.dhash) and informative(b.dhash)
    close = close and (a.dhash ^ b.dhash).bit_count() <= DHASH_BITS
    return close and (cosine is None or cosine >= AGREE_COS)


def provenance_of(picture):
    if picture.owner:
        return "owner"
    have = sum(bool(value) for value in (picture.source, picture.credit, picture.license))
    return "complete" if have == 3 else "partial" if have == 2 else "none"


def build_groups(pictures):
    parent = list(range(len(pictures)))

    def root(index):
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for i, first in enumerate(pictures):
        for j in range(i + 1, len(pictures)):
            if root(i) != root(j) and same_picture(first, pictures[j]):
                parent[root(j)] = root(i)
    clusters = {}
    for index, picture in enumerate(pictures):
        clusters.setdefault(root(index), []).append(picture)
    rank = {"owner": 3, "complete": 2, "partial": 1, "none": 0}
    groups = []
    for members in clusters.values():
        rep = max(
            members,
            key=lambda p: (
                not p.other_card,
                p.owner and p.lead_for_card,
                rank[provenance_of(p)],
                min(p.width, p.height),
                p.quality,
                -p.order,
            ),
        )
        groups.append(Group(members, rep, frozenset(p.family for p in members)))
    groups.sort(key=lambda group: group.rep.order)
    return groups


def gather(group):
    own = [p for p in group.members if not p.other_card]
    levels = {p.meta.level for p in own}
    group.level = "exact" if "exact" in levels else "partial" if "partial" in levels else "none"
    group.rivals = tuple(sorted({name for p in own for name in p.meta.rivals}))
    group.multi = any(p.meta.multi for p in own)
    years = {p.meta.year for p in own}
    if "conflict" in years:
        # A copy that names another year outweighs a copy that matches: stay on the safe side.
        group.year = "conflict"
        group.year_seen = next(p.meta.year_seen for p in own if p.meta.year == "conflict")
    elif "match" in years:
        group.year = "match"
    else:
        group.year = "unclear" if "unclear" in years else "n/a"
    group.owner_labelled = any(p.owner and p.lead_for_card for p in own)
    group.lead = any(p.lead_for_card and not p.owner for p in own)
    group.owner = any(p.owner for p in own)
    group.provenance = provenance_of(group.rep)


def cross_check(groups, negatives):
    """Independent pictures that agree support each other; pictures of rivals count against."""
    for group in groups:
        if group.rep.emb is None:
            continue
        families = set(group.families)
        for other in groups:
            if other is group or other.rep.emb is None or families & other.families:
                continue
            if float(group.rep.emb @ other.rep.emb) < AGREE_COS:
                continue
            if other.rivals and other.level != "exact":
                group.resembles = group.resembles or other.rivals[0]
            elif (other.level == "exact" or other.owner_labelled) and other.year != "conflict":
                group.corroboration += 1
                families |= other.families
        for name, emb in negatives:
            if float(group.rep.emb @ emb) >= AGREE_COS:
                group.resembles = group.resembles or name


def judge(group, subject, has_model):
    rep, visual = group.rep, group.rep.visual
    points, identity, conflicts = 0.0, [], []
    hard = soft = named_visual = beats_peers = kind_ok = False
    who = "who" if subject.kind in ("person", "artist", "character") else "which"
    if group.level == "exact":
        points += 20
        identity.append(f"Identity: the title or description names {subject.display}")
    elif group.level == "partial":
        points += 8
        identity.append(f"Identity: the title only partly matches {subject.display}")
    else:
        identity.append(f"Identity: the title does not name {subject.display}")
    if group.owner_labelled:
        points += 12
        identity.append("Identity: supplied by the owner for this card")
    elif group.lead:
        points += 4
        identity.append("Identity: collected as a lead for this card, not proof")
    if visual is None:
        identity.append("Identity: visual check not run, the model is unavailable")
    else:
        kind_ok = visual["fit"] >= KIND_FIT
        named_visual = kind_ok and visual["gain"] >= GAIN_MIN
        beats_peers = visual["margin"] is None or visual["margin"] >= MARGIN_MIN
        v_kind = clamp((visual["fit"] - 0.35) / 0.45)
        v_name = clamp(visual["gain"] / GAIN_FULL)
        v_peer = 0.5 if visual["margin"] is None else clamp((visual["margin"] + 0.01) / 0.03)
        points += 35 * (0.4 * v_kind + 0.35 * v_name + 0.25 * v_peer)
        if named_visual and beats_peers:
            rivals = len(subject.alternatives)
            versus = f"{rivals} close alternatives" if rivals else "a generic description"
            identity.append(f"Identity: the picture favours {subject.display} over {versus}")
        elif kind_ok:
            identity.append(
                f"Identity: shows {subject.kind_label}; the picture alone cannot confirm {who}"
            )
        else:
            identity.append("Identity: weak visual match")
        if visual["margin"] is not None and visual["margin"] <= -PEER_CONFLICT:
            points -= 12
            hard = True
            conflicts.append(f"Conflict: the picture looks more like {visual['peer']}")
        label, kind, share = visual["distractor"]
        if kind in ("artwork", "variant") and share >= DISTRACTOR_MIN:
            points -= 15
            soft = True
            tail = ", not a photo" if subject.kind in REAL_KINDS else ""
            conflicts.append(f"Conflict: looks like {label}{tail}")
        elif not kind_ok and kind in ("scene", "object", "component"):
            points -= 20
            soft = True
            conflicts.append(f"Conflict: looks more like {label}")
        if visual["group"] >= GROUP_MIN and subject.group_rule != "note":
            soft = True
            if subject.group_rule == "block":
                points -= 15
                many = "characters" if subject.kind == "character" else "people"
                conflicts.append(f"Conflict: several {many} in frame, whose card is unclear")
            elif subject.kind == "artist":
                conflicts.append("Check: several people, right for a band, check the artist")
            else:
                conflicts.append("Check: several subjects in frame")
        if visual["fades"]:
            points -= 6
            soft = True
            conflicts.append("Quality: the subject gets hard to recognise at card size")
    if group.rivals:
        if group.level == "exact":
            points -= 8
            soft = True
            conflicts.append(f"Check: the title also names {group.rivals[0]}")
        else:
            points -= 25
            hard = True
            conflicts.append(f"Conflict: the title names {group.rivals[0]}")
    if group.same_as_other:
        points -= 25
        hard = True
        conflicts.append(f"Conflict: the same picture is labelled for {group.same_as_other}")
    if group.multi:
        soft = True
        conflicts.append("Check: the title suggests several people")
    if group.year == "match":
        points += 5
        identity.append(f"Identity: the title's year matches {subject.year}")
    elif group.year == "conflict":
        points -= 25
        hard = True
        conflicts.append(f"Conflict: the title gives {group.year_seen}, the card is {subject.year}")
    elif subject.kind == "car" and subject.year is not None:
        # A car card is one model year; without that exact year written down, stay below high.
        soft = True
        conflicts.append(f"Check: the {subject.year} model year is not confirmed")
    if group.corroboration:
        points += 15 * min(1.0, group.corroboration / 2)
        identity.append(
            "Identity: an independent picture from another source agrees"
            if group.corroboration == 1
            else f"Identity: {group.corroboration} independent pictures from other sources agree"
        )
    if group.resembles:
        points -= 8
        soft = True
        conflicts.append(f"Check: resembles a picture of {group.resembles}")
    if (
        subject.kind == "car"
        and group.level == "none"
        and not group.owner_labelled
        and not group.corroboration
    ):
        # Similar-looking cars fool the visual check; without a caption or support, stay low.
        hard = True
        conflicts.append("Check: no caption or independent picture confirms the exact model")
    points += 15 * rep.quality
    sources = []
    if group.owner:
        points += 6
        sources.append("Source: supplied by the owner")
    elif group.provenance == "complete":
        points += 8
        sources.append(f"Source: {rep.provider}; credit and license recorded")
    else:
        points += 4 if group.provenance == "partial" else 0
        sources.append("Source: credit or license missing, limited provenance")
    if len(group.members) > 1:
        sources.append(f"Source: the same picture appeared {len(group.members)} times; counted once")
    group.hard, group.soft = hard, soft
    group.gates = {
        "meta": group.level == "exact" or group.owner_labelled,
        "visual": has_model
        and kind_ok
        and beats_peers
        and (named_visual or group.corroboration > 0),
        "provenance": group.provenance in ("complete", "owner"),
        "quality": rep.quality >= QUALITY_MIN,
        "some": group.level != "none" or group.owner_labelled or named_visual,
    }
    group.lines = {
        "identity": identity,
        "conflicts": conflicts,
        "quality": list(rep.quality_notes),
        "source": sources,
        "reuse": reuse_lines(rep),
    }
    group.score = round(clamp(points, 0, 100))
    group.confidence = gate(group)


def gate(group):
    gates = group.gates
    if (
        group.score >= HIGH_SCORE
        and all(gates[name] for name in ("meta", "visual", "provenance", "quality"))
        and not group.hard
        and not group.soft
    ):
        return "high"
    if group.score >= MEDIUM_SCORE and not group.hard and (gates["some"] or group.corroboration):
        return "medium"
    return "low"


def reuse_lines(picture):
    if picture.license:
        lines = [f"Reuse: labelled {picture.license} by the source, not a clearance"]
    elif picture.owner:
        lines = ["Reuse: owner-supplied; terms are not recorded here"]
    else:
        lines = ["Reuse: no license stated, not cleared"]
    if picture.restrictions:
        lines.append(f"Reuse: the source notes restrictions ({picture.restrictions})")
    return lines


PROMOTION = {
    "high": "Promotion: may be shortlisted as proposed; confirm before any use",
    "medium": "Promotion: needs review; not proposed automatically",
    "low": "Promotion: not proposed, weak evidence",
}


def reasons_of(group):
    lines = group.lines
    ordered = [*lines["identity"], *lines["conflicts"], *lines["quality"], *lines["source"]]
    ordered = ordered[: MAX_REASONS - len(lines["reuse"]) - 1]
    return [*ordered, *lines["reuse"], PROMOTION[group.confidence]]


def select(groups):
    """Best distinct pictures; a second pick from the same source family loses points."""
    pool = sorted(groups, key=lambda group: (-group.score, group.rep.order))
    picked = []
    while pool and len(picked) < TOP_CANDIDATES:

        def adjusted(group):
            shared = sum(1 for other in picked if other.families & group.families)
            return group.score - SAME_FAMILY_PENALTY * shared

        best = max(pool, key=lambda group: (adjusted(group), -group.rep.order))
        if adjusted(best) != best.score:
            best.score = max(0, adjusted(best))
            best.lines["source"].append("Source: same source as a higher pick")
            best.confidence = gate(best)
        picked.append(best)
        pool.remove(best)
    return picked


# Run --------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Config:
    finder_dir: Path = FINDER_DIR
    model_dir: Path = MODEL_DIR
    max_pixels: int = MAX_PIXELS


TALLY_NOTES = {
    "invalid": "{n} malformed file entries were ignored.",
    "refused": "{n} local files refused: outside the finder folder, a link, or not an image.",
    "too large": "{n} pictures over the size or pixel limit were skipped.",
    "unreadable": "{n} files or downloads could not be read as pictures.",
    "download refused": "{n} downloads were refused by the host policy.",
    "download failed": "{n} downloads failed; continued with the rest.",
    "not fetched": "{n} leads were not fetched within the download, rate or time budget.",
}


def label_of(ref, card, peers_by_id, subject):
    """(collected for this subject, other card's name) from a file's optional cardId."""
    if not ref.card_id:
        return False, ""
    if ref.card_id == card.card_id:
        return True, ""
    peer = peers_by_id.get(ref.card_id)
    if peer is None:
        return False, ""
    shown = display_of(subject.kind, peer.name, peer.subtitle)
    same = normalize(shown) == normalize(subject.display)
    if same and subject.kind in VERSIONED_KINDS:
        same = first_year(peer.subtitle) == subject.year
    return (True, "") if same else (False, peer.name)


def local_pictures(request, subject, config, tally):
    finder_real = Path(os.path.realpath(config.finder_dir))
    peers_by_id = {peer.card_id: peer for peer in request.peers if peer.card_id}
    pictures = []
    for ref in request.files:
        real = resolve_local(ref.path, finder_real)
        if real is None:
            tally["refused"] += 1
            continue
        lead_for_card, other = label_of(ref, request.card, peers_by_id, subject)
        owner = ref.origin == "supplied"
        try:
            picture = ingest(
                read_file(real),
                config.max_pixels,
                len(pictures),
                title=ref.title,
                source=ref.source,
                credit=ref.credit,
                license=ref.license,
                origin=ref.origin or "local",
                provider="the owner's files" if owner else "local research files",
                keys=source_keys(ref.source),
                path=real,
                lead_for_card=lead_for_card,
                owner=owner,
                other_card=other,
            )
        except ImageRejected as error:
            tally[str(error)] += 1
            continue
        picture.family = family_of(picture.origin, picture.credit, picture.source, picture.sha256)
        pictures.append(picture)
    return pictures


def online_pictures(net, subject, known, start, config, tally, notes):
    leads, found_notes, duplicates = discover(net, subject, known)
    notes.extend(found_notes)
    pictures = []
    for index, item in enumerate(leads):
        try:
            data = net.image(item.url)
        except Refused:
            tally["download refused"] += 1
            continue
        except FetchError as error:
            if error.budget or error.status == 429:
                tally["not fetched"] += len(leads) - index
                break
            tally["download failed"] += 1
            continue
        try:
            pictures.append(
                ingest(
                    data,
                    config.max_pixels,
                    start + len(pictures),
                    title=item.title,
                    source=item.source,
                    credit=item.credit,
                    license=item.license,
                    origin=item.origin,
                    provider=item.provider,
                    family=item.family,
                    keys=item.keys,
                    text=item.text,
                    tags=item.tags,
                    restrictions=item.restrictions,
                    data=data,
                )
            )
        except ImageRejected as error:
            tally[str(error)] += 1
    return pictures, duplicates


def candidate_of(group):
    rep = group.rep
    return {
        "sha256": rep.sha256,
        "format": rep.fmt,
        "width": rep.width,
        "height": rep.height,
        "title": rep.title or ("Supplied picture" if rep.owner else "Untitled picture"),
        "source": rep.source,
        "credit": rep.credit,
        "license": rep.license,
        "origin": rep.origin or "local",
        "score": group.score,
        "confidence": group.confidence,
        "reasons": reasons_of(group),
    }


def run(raw, config=None, *, clip=AUTO, net=None):
    """Answer one request. Raises RequestError for invalid input; never touches game data."""
    config = config or Config()
    request = parse_request(raw)
    card = request.card
    subject = build_subject(card, request.peers)
    tally = Counter(invalid=request.invalid_files)
    notes = []
    pictures = local_pictures(request, subject, config, tally)
    duplicates = 0
    if request.mode == "local":
        notes.append(f"Local check of {len(request.files)} files; no network was used.")
    elif card.category in LOCAL_ONLY:
        notes.append(
            f"Online discovery is disabled for {card.category}; only privately supplied "
            "pictures were compared and no reference page was fetched."
        )
    elif not subject.searchable or not subject.queries:
        notes.append(f"Online discovery is not set up for {card.category}; compared local files.")
    else:
        known = set().union(*(picture.keys for picture in pictures))
        found, duplicates = online_pictures(
            net or Net(), subject, known, len(pictures), config, tally, notes
        )
        pictures.extend(found)

    model, problem = None, "The visual model is unavailable"
    if pictures:
        model, problem = load_clip(config.model_dir) if clip is AUTO else (clip, problem)
    if model is not None:
        try:
            embed(model, subject, pictures)
        except Exception:  # a failing model run degrades to ranking without visual evidence
            model, problem = None, "The visual check failed"
            for picture in pictures:
                picture.emb = picture.card_emb = picture.visual = None
    if pictures and model is None:
        notes.append(f"{problem}; ranked by metadata, quality and provenance, so none is high.")
    for picture in pictures:
        picture.meta = read_metadata(subject, picture.title, picture.text, picture.tags)

    groups = build_groups(pictures)
    duplicates += sum(len(group.members) - 1 for group in groups)
    candidates, negatives, blocked = [], [], 0
    for group in groups:
        if card.sha256 and any(p.sha256 == card.sha256 for p in group.members):
            blocked += len(group.members)
            continue
        if all(p.other_card for p in group.members):
            if group.rep.emb is not None:
                negatives.append((group.rep.other_card, group.rep.emb))
            continue
        group.same_as_other = next((p.other_card for p in group.members if p.other_card), "")
        gather(group)
        candidates.append(group)
    if blocked:
        copies = {1: "", 2: " and 1 copy of it"}.get(blocked, f" and {blocked - 1} copies of it")
        notes.append(f"Skipped the card's current blocked photo{copies}.")
    cross_check(candidates, negatives)
    for group in candidates:
        judge(group, subject, model is not None)

    answer, unstored = [], 0
    for group in select(candidates):
        rep = group.rep
        try:
            data = rep.data if rep.data is not None else read_file(rep.path)
            if hashlib.sha256(data).hexdigest() != rep.sha256:
                raise ImageRejected("changed")
            store_object(config.finder_dir / "objects", rep.sha256, rep.fmt, data)
        except (OSError, ImageRejected):
            unstored += 1
            continue
        answer.append(candidate_of(group))

    notes += [text.format(n=tally[key]) for key, text in TALLY_NOTES.items() if tally[key]]
    if unstored:
        notes.append(f"{unstored} pictures could not be stored privately and were left out.")
    if not answer:
        notes.append("No candidate pictures were found.")
    elif all(item["confidence"] == "low" for item in answer):
        notes.append("No confident match: the best leads are low confidence and not proposed.")
    elif any(item["confidence"] == "high" for item in answer):
        notes.append("High confidence only allows shortlisting as proposed; nothing is confirmed.")
    notes.append(
        "Scores are ranking points, not probabilities. License labels come from the sources "
        "and grant no reuse."
    )
    return {
        "version": VERSION,
        "candidates": answer,
        "notes": notes,
        "stats": {"examined": len(pictures), "duplicates": duplicates},
    }


def main():
    try:
        raw = sys.stdin.buffer.read(MAX_REQUEST_BYTES + 1)
        if len(raw) > MAX_REQUEST_BYTES:
            raise RequestError("the request is too large")
        try:
            request = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise RequestError("the request is not valid JSON") from None
        answer = run(request)
    except RequestError as error:
        sys.stderr.write(f"photo_match: {error}\n")
        return 2
    except Exception as error:  # details could name private paths; report only the kind
        sys.stderr.write(f"photo_match: internal error ({type(error).__name__})\n")
        return 1
    sys.stdout.write(json.dumps(answer, ensure_ascii=False) + "\n")
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
