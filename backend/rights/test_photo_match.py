"""Offline tests for photo_match.py.

Generated pictures, a deterministic stand-in for the CLIP model and a fake network: no real data,
model or connection is used. Run from the repo root:

  .work/match21/venv/bin/python -m unittest discover -s backend/rights -p "test_photo_match.py"
"""

import hashlib
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import photo_match as pm  # noqa: E402

PALETTE = {
    "red": (235, 60, 60),
    "green": (60, 220, 60),
    "blue": (70, 90, 250),
    "yellow": (230, 220, 50),
    "magenta": (225, 60, 215),
    "gray": (170, 170, 170),
}
AXES = ("subject", "generic", "peer", "distractor", "artwork", "single", "group", "noise")
STRONG = {"subject": 1.0, "generic": 0.8, "single": 1.0}
AGREEING = {"subject": 1.0, "generic": 0.8, "single": 1.0, "noise": 0.6}
GROUP = {"subject": 0.6, "generic": 0.5, "group": 1.0, "single": 0.1}
SCENE = {"distractor": 1.0, "generic": 0.1}
LOOKALIKE = {"peer": 1.0, "generic": 0.8, "subject": 0.3, "single": 1.0}
ARTWORK = {"artwork": 1.0, "subject": 0.5, "generic": 0.4, "single": 1.0}

WIDE = (640, 600)  # a different shape, so a second picture can never pass as a repost

CARD = {
    "cardId": "p1",
    "name": "Player Alpha",
    "subtitle": "Fixture FC · Forward",
    "category": "football",
    "sha256": "",
    "label": "",
    "fingerprint": "fixture",
}
PEERS = [
    {"cardId": "p2", "name": "Player Beta", "subtitle": "Fixture FC · Forward"},
    {"cardId": "p3", "name": "Player Gamma", "subtitle": "Other FC · Keeper"},
]
CANDIDATE_KEYS = {
    "sha256",
    "format",
    "width",
    "height",
    "title",
    "source",
    "credit",
    "license",
    "origin",
    "score",
    "confidence",
    "reasons",
}


def picture_bytes(color, seed, size=(600, 800), fmt="PNG"):
    """A structured picture whose average colour is the palette colour (for the stand-in model)."""
    rng = np.random.default_rng(seed)
    width, height = size
    columns = rng.uniform(0.5, 1.0, 12)[np.minimum(np.arange(width) * 12 // width, 11)]
    rows = rng.uniform(0.8, 1.0, 10)[np.minimum(np.arange(height) * 10 // height, 9)]
    checker = (np.arange(height)[:, None] // 16 + np.arange(width)[None, :] // 16) % 2
    shade = np.outer(rows, columns) * np.where(checker, 1.0, 0.5)
    array = shade[..., None] * np.asarray(PALETTE[color], dtype=np.float64)
    out = io.BytesIO()
    options = {"quality": 92} if fmt == "JPEG" else {}
    Image.fromarray(array.clip(0, 255).astype(np.uint8), "RGB").save(out, format=fmt, **options)
    return out.getvalue()


def axis(name):
    vector = np.zeros(len(AXES))
    vector[AXES.index(name)] = 1.0
    return vector


class FakeClip:
    """Prompts map to axes by their role for the subject; pictures map by their colour."""

    def __init__(self, subject, looks):
        self.role = dict.fromkeys(subject.prompts, "subject")
        self.role[subject.generic] = "generic"
        self.role.update({prompt: "peer" for _, prompt in subject.alternatives})
        for _, prompt, kind in subject.distractors:
            self.role[prompt] = "artwork" if kind in ("artwork", "variant") else "distractor"
        self.role[subject.single], self.role[subject.group] = "single", "group"
        self.looks = looks

    def embed_texts(self, texts):
        return np.stack([axis(self.role.get(text, "noise")) for text in texts])

    def embed_images(self, images):
        rows = []
        for image in images:
            mean = np.asarray(image.convert("RGB"), dtype=np.float64).reshape(-1, 3).mean(axis=0)
            color = max(
                PALETTE,
                key=lambda name: float(np.dot(mean, PALETTE[name]))
                / float(np.linalg.norm(PALETTE[name])),
            )
            rows.append(sum(weight * axis(name) for name, weight in self.looks[color].items()))
        return np.stack(rows)


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


class FakeTransport:
    def __init__(self, routes):
        self.routes = routes
        self.calls = []

    def get(self, url, *, redirect_hosts, accept, max_bytes, timeout):
        self.calls.append((url, frozenset(redirect_hosts)))
        for prefix, answer in self.routes:
            if url.startswith(prefix):
                if isinstance(answer, Exception):
                    raise answer
                return answer(url) if callable(answer) else answer
        raise pm.FetchError("no route")


def json_reply(data, status=200, url=None):
    return lambda asked: pm.Reply(status, url or asked, "application/json", json.dumps(data).encode())


def image_reply(data, kind="image/png", url=None):
    return lambda asked: pm.Reply(200, url or asked, kind, data)


def fake_net(routes):
    clock = FakeClock()
    transport = FakeTransport(routes)
    return pm.Net(transport, clock=clock, sleep=clock.sleep), transport


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.finder = self.root / "finder"
        (self.finder / "seeds").mkdir(parents=True)
        self.config = pm.Config(finder_dir=self.finder, model_dir=self.root / "no-model")

    def put(self, name, data):
        path = self.finder / "seeds" / name
        path.write_bytes(data)
        return str(path)

    def entry(self, path, title="Player Alpha at training", **fields):
        item = {
            "path": path,
            "title": title,
            "source": "https://commons.wikimedia.org/wiki/File:Fixture_one.jpg",
            "credit": "Fixture Photographer",
            "license": "CC BY 4.0",
            "origin": "commons",
            "cardId": "p1",
        }
        item.update(fields)
        return item

    def request(self, files=(), mode="local", card=None, peers=None):
        return {
            "version": 1,
            "mode": mode,
            "card": card or CARD,
            "peers": PEERS if peers is None else peers,
            "files": list(files),
        }

    def answer(self, request, looks=None, net=None, clip=None):
        parsed = pm.parse_request(request)
        subject = pm.build_subject(parsed.card, parsed.peers)
        model = FakeClip(subject, looks) if looks is not None else clip
        result = pm.run(request, self.config, clip=model, net=net)
        text = json.dumps(result)
        for private in (str(self.root), os.path.realpath(self.root), ".work/"):
            self.assertNotIn(private, text)
        for item in result["candidates"]:
            self.assertEqual(set(item), CANDIDATE_KEYS)
            self.assertTrue(0 <= item["score"] <= 100)
            self.assertIn(item["confidence"], ("high", "medium", "low"))
            stored = self.finder / "objects" / f"{item['sha256']}.{item['format']}"
            self.assertTrue(stored.is_file())
            self.assertEqual(hashlib.sha256(stored.read_bytes()).hexdigest(), item["sha256"])
        return result

    @staticmethod
    def reasons(candidate):
        return " | ".join(candidate["reasons"])


class EvidenceTests(Base):
    def test_agreeing_evidence_can_reach_high_but_only_as_a_proposal(self):
        path = self.put("a.png", picture_bytes("red", 1))
        result = self.answer(self.request([self.entry(path)]), {"red": STRONG})
        [best] = result["candidates"]
        self.assertEqual(best["confidence"], "high")
        self.assertGreaterEqual(best["score"], pm.HIGH_SCORE)
        self.assertEqual((best["width"], best["height"], best["format"]), (600, 800, "png"))
        self.assertIn("names Player Alpha", self.reasons(best))
        self.assertIn("not a clearance", self.reasons(best))
        self.assertTrue(best["reasons"][-1].startswith("Promotion: may be shortlisted"))
        self.assertTrue(any("nothing is confirmed" in note for note in result["notes"]))

    def test_naming_only_without_the_model_cannot_be_high(self):
        path = self.put("a.png", picture_bytes("red", 1))
        result = pm.run(self.request([self.entry(path)]), self.config)  # model folder is missing
        [best] = result["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertIn("visual check not run", self.reasons(best))
        self.assertTrue(any("model files are missing" in note for note in result["notes"]))

    def test_model_that_cannot_recognise_the_name_cannot_be_high(self):
        path = self.put("a.png", picture_bytes("red", 1))
        generic_only = {"subject": 0.8, "generic": 0.8, "single": 1.0}
        [best] = self.answer(self.request([self.entry(path)]), {"red": generic_only})["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertIn("cannot confirm who", self.reasons(best))

    def test_dominant_group_is_ambiguous_for_a_person(self):
        path = self.put("a.png", picture_bytes("red", 1))
        [best] = self.answer(self.request([self.entry(path)]), {"red": GROUP})["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertIn("several people in frame", self.reasons(best))

    def test_unrelated_scene_is_low_and_says_so(self):
        path = self.put("a.png", picture_bytes("gray", 2))
        files = [self.entry(path, title="Stadium at night", credit="", license="", cardId="")]
        result = self.answer(self.request(files), {"gray": SCENE})
        [best] = result["candidates"]
        self.assertEqual(best["confidence"], "low")
        self.assertIn("looks more like an empty venue", self.reasons(best))
        self.assertEqual(best["reasons"][-1], "Promotion: not proposed, weak evidence")
        self.assertTrue(any("No confident match" in note for note in result["notes"]))

    def test_limited_provenance_cannot_be_high(self):
        path = self.put("a.png", picture_bytes("red", 1))
        files = [self.entry(path, credit="", license="")]
        [best] = self.answer(self.request(files), {"red": STRONG})["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertIn("limited provenance", self.reasons(best))
        self.assertIn("no license stated", self.reasons(best))

    def test_title_naming_a_peer_is_a_conflict(self):
        path = self.put("a.png", picture_bytes("red", 1))
        files = [self.entry(path, title="Player Beta warming up")]
        [best] = self.answer(self.request(files), {"red": STRONG})["candidates"]
        self.assertEqual(best["confidence"], "low")
        self.assertIn("the title names Player Beta", self.reasons(best))

    def test_picture_that_looks_like_a_closer_peer_is_a_conflict(self):
        path = self.put("a.png", picture_bytes("red", 1))
        [best] = self.answer(self.request([self.entry(path)]), {"red": LOOKALIKE})["candidates"]
        self.assertEqual(best["confidence"], "low")
        self.assertIn("looks more like Player", self.reasons(best))

    def test_artwork_of_a_real_person_is_not_a_photo(self):
        path = self.put("a.png", picture_bytes("magenta", 3))
        [best] = self.answer(self.request([self.entry(path)]), {"magenta": ARTWORK})["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertIn("not a photo", self.reasons(best))

    def test_car_year_mismatch_cannot_be_high(self):
        card = {**CARD, "cardId": "c1", "name": "Roadster One", "subtitle": "Fixturemake · 1965"}
        card["category"] = "cars"
        peers = [{"cardId": "c2", "name": "Roadster One", "subtitle": "Fixturemake · 1985"}]
        path = self.put("a.png", picture_bytes("red", 1))
        files = [self.entry(path, title="1985 Fixturemake Roadster One", cardId="c1")]
        [best] = self.answer(self.request(files, card=card, peers=peers), {"red": STRONG})[
            "candidates"
        ]
        self.assertEqual(best["confidence"], "low")
        self.assertIn("the title gives 1985, the card is 1965", self.reasons(best))

    def test_car_photo_date_away_from_the_name_is_not_a_model_year(self):
        subject = pm.build_subject(
            pm.Card("c1", "Roadster One", "Fixturemake · 1965", "cars", ""), ()
        )
        meta = pm.read_metadata(subject, "Fixturemake Roadster One parked at the show in 2015", "")
        self.assertEqual((meta.level, meta.year), ("exact", "unclear"))
        meta = pm.read_metadata(subject, "1966 Fixturemake Roadster One", "")
        self.assertEqual((meta.year, meta.year_seen), ("conflict", 1966))  # one year off is not it

    def test_car_title_year_must_be_exact_and_outranks_the_description(self):
        subject = pm.build_subject(
            pm.Card("c1", "Roadster One", "Fixturemake · 1965", "cars", ""), ()
        )
        meta = pm.read_metadata(subject, "1965 Fixturemake Roadster One", "")
        self.assertEqual((meta.year, meta.year_seen), ("match", None))
        described = "The Fixturemake Roadster One 1965 started the series."
        meta = pm.read_metadata(subject, "1966 Fixturemake Roadster One", described)
        self.assertEqual((meta.year, meta.year_seen), ("conflict", 1966))

    def test_car_without_its_exact_year_cannot_be_high(self):
        card = {**CARD, "cardId": "c1", "name": "Roadster One", "subtitle": "Fixturemake · 1965"}
        card["category"] = "cars"
        peers = [{"cardId": "c2", "name": "Roadster One", "subtitle": "Fixturemake · 1985"}]
        path = self.put("a.png", picture_bytes("red", 1))
        cases = (("Fixturemake Roadster One", "medium"), ("1965 Fixturemake Roadster One", "high"))
        for title, confidence in cases:
            with self.subTest(title=title):
                files = [self.entry(path, title=title, cardId="c1")]
                request = self.request(files, card=card, peers=peers)
                [best] = self.answer(request, {"red": STRONG})["candidates"]
                self.assertEqual(best["confidence"], confidence)
                unclear = confidence == "medium"
                self.assertEqual("1965 model year is not confirmed" in self.reasons(best), unclear)
                self.assertEqual("year matches 1965" in self.reasons(best), not unclear)

    def test_car_look_alike_without_caption_or_support_stays_low(self):
        card = {**CARD, "cardId": "c1", "name": "Roadster One", "subtitle": "Fixturemake · 1989"}
        card["category"] = "cars"
        path = self.put("a.png", picture_bytes("red", 1))
        for title in ("", "Othermake Grand Tourer at a car show"):
            with self.subTest(title=title):
                files = [self.entry(path, title=title, cardId="c1")]
                request = self.request(files, card=card, peers=[])
                [best] = self.answer(request, {"red": STRONG})["candidates"]
                self.assertGreaterEqual(best["score"], pm.MEDIUM_SCORE)  # points unchanged
                self.assertEqual(best["confidence"], "low")
                self.assertIn("confirms the exact model", self.reasons(best))

    def test_dish_against_its_raw_components(self):
        card = {**CARD, "cardId": "f1", "name": "Fixture Stew", "subtitle": "Slow-cooked"}
        card["category"] = "food"
        path = self.put("a.png", picture_bytes("green", 4))
        files = [self.entry(path, title="Fixture Stew ingredients", cardId="f1")]
        result = self.answer(self.request(files, card=card, peers=[]), {"green": SCENE})
        [best] = result["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertIn("looks more like raw ingredients", self.reasons(best))

    def test_independent_sources_corroborate_but_one_author_counts_once(self):
        first = self.put("a.png", picture_bytes("red", 1))
        second = self.put("b.png", picture_bytes("yellow", 5, WIDE))
        files = [
            self.entry(first, credit="Fixture Photographer"),
            self.entry(second, credit="Second Photographer", title="Player Alpha in 2020"),
        ]
        looks = {"red": STRONG, "yellow": AGREEING}
        result = self.answer(self.request(files), looks)
        self.assertEqual(len(result["candidates"]), 2)
        for item in result["candidates"]:
            self.assertIn("an independent picture from another source agrees", self.reasons(item))
        files[1]["credit"] = "Fixture Photographer"
        result = self.answer(self.request(files), looks)
        self.assertNotIn("independent picture", self.reasons(result["candidates"][0]))
        self.assertIn("same source as a higher pick", self.reasons(result["candidates"][1]))

    def test_owner_supplied_unlabelled_batch_is_compared_not_trusted(self):
        path = self.put("a.png", picture_bytes("red", 1))
        files = [self.entry(path, title="", credit="", license="", source="", origin="supplied")]
        files[0]["cardId"] = ""
        [best] = self.answer(self.request(files), {"red": STRONG})["candidates"]
        self.assertNotEqual(best["confidence"], "high")
        self.assertEqual(best["title"], "Supplied picture")
        self.assertIn("Source: supplied by the owner", self.reasons(best))

    def test_picture_labelled_for_a_different_peer_is_a_negative(self):
        mine = self.put("a.png", picture_bytes("red", 1))
        theirs = self.put("b.png", picture_bytes("red", 1, fmt="JPEG"))
        files = [self.entry(mine), self.entry(theirs, title="Player Beta", cardId="p2")]
        [best] = self.answer(self.request(files), {"red": STRONG})["candidates"]
        self.assertEqual(best["confidence"], "low")
        self.assertIn("the same picture is labelled for Player Beta", self.reasons(best))


class FileTests(Base):
    def test_reposts_and_reencodes_count_once(self):
        png = picture_bytes("red", 1)
        files = [
            self.entry(self.put("a.png", png)),
            self.entry(self.put("a.jpg", picture_bytes("red", 1, fmt="JPEG"))),
            self.entry(self.put("copy.png", png), credit="Another Uploader"),
            self.entry(self.put("b.webp", picture_bytes("blue", 6, fmt="WEBP")), title="Other"),
        ]
        result = self.answer(self.request(files), {"red": STRONG, "blue": SCENE})
        self.assertEqual(result["stats"], {"examined": 4, "duplicates": 2})
        self.assertEqual(len(result["candidates"]), 2)
        self.assertEqual(len({item["sha256"] for item in result["candidates"]}), 2)
        self.assertIn("appeared 3 times; counted once", self.reasons(result["candidates"][0]))
        self.assertEqual(result["candidates"][1]["format"], "webp")

    def test_current_blocked_photo_and_its_copies_are_rejected(self):
        png = picture_bytes("red", 1)
        card = {**CARD, "sha256": hashlib.sha256(png).hexdigest()}
        files = [
            self.entry(self.put("a.png", png)),
            self.entry(self.put("a.jpg", picture_bytes("red", 1, fmt="JPEG"))),
            self.entry(self.put("b.png", picture_bytes("blue", 6, WIDE))),
        ]
        result = self.answer(self.request(files, card=card), {"red": STRONG, "blue": AGREEING})
        self.assertEqual(len(result["candidates"]), 1)
        self.assertNotEqual(result["candidates"][0]["sha256"], card["sha256"])
        self.assertIn("Skipped the card's current blocked photo and 1 copy of it.", result["notes"])

    def test_only_regular_pictures_inside_the_finder_folder_are_read(self):
        outside = self.root / "outside.png"
        outside.write_bytes(picture_bytes("red", 1))
        link = self.finder / "seeds" / "link.png"
        link.symlink_to(outside)
        fake = self.put("fake.jpg", b"not a picture")
        files = [
            self.entry(str(outside)),
            self.entry(str(link)),
            self.entry(self.put("a.gif", picture_bytes("red", 1, fmt="GIF"))),
            self.entry("seeds/relative.png"),
            self.entry(str(self.finder / "seeds" / ".." / ".." / "outside.png")),
            self.entry(fake),
            {"path": 7},
        ]
        result = self.answer(self.request(files), {"red": STRONG})
        self.assertEqual(result["candidates"], [])
        self.assertEqual(result["stats"]["examined"], 0)
        notes = " ".join(result["notes"])
        self.assertIn("5 local files refused", notes)
        self.assertIn("1 files or downloads could not be read", notes)
        self.assertIn("1 malformed file entries", notes)

    def test_pixel_cap_is_enforced_before_decoding(self):
        self.config = pm.Config(self.finder, self.root / "no-model", max_pixels=10_000)
        files = [self.entry(self.put("a.png", picture_bytes("red", 1)))]
        result = self.answer(self.request(files), {"red": STRONG})
        self.assertEqual(result["candidates"], [])
        self.assertIn("1 pictures over the size or pixel limit were skipped.", result["notes"])

    def test_invalid_requests_are_refused(self):
        for broken in (
            [],
            {**self.request(), "version": 2},
            {**self.request(), "mode": "online"},
            {**self.request(), "card": {**CARD, "name": ""}},
            {**self.request(), "card": {**CARD, "sha256": "abc"}},
            {**self.request(), "card": {**CARD, "label": 3}},
            {**self.request(), "files": {}},
        ):
            with self.assertRaises(pm.RequestError):
                pm.run(broken, self.config, clip=None)


class SubjectTests(unittest.TestCase):
    def subject(self, name, subtitle, category, peers=()):
        card = pm.Card("x1", name, subtitle, category, "")
        return pm.build_subject(card, tuple(pm.Peer(*peer) for peer in peers))

    def test_songs_target_the_credited_artist_not_the_title(self):
        subject = self.subject(
            "Some Song",
            "Artist Alpha · 2021",
            "songs",
            [("s2", "Other Song", "Artist Alpha · 2019"), ("s3", "Third", "Artist Beta · 2020")],
        )
        self.assertEqual(subject.display, "Artist Alpha")
        self.assertEqual(subject.queries[0], '"Artist Alpha" concert')
        self.assertFalse(any("Some Song" in query for query in subject.queries))
        self.assertEqual([name for name, _ in subject.alternatives], ["Artist Beta"])
        self.assertIsNone(subject.year_tolerance)

    def test_f1_team_card_targets_the_team_car(self):
        peers = [("d1", "Driver One", "Fixture · #27"), ("t2", "Other Racing", "Formula 1 · Team")]
        team = self.subject("Fixture F1", "Formula 1 · Team", "f1", peers)
        self.assertEqual(team.kind, "team_car")
        self.assertEqual(team.queries[0], '"Fixture F1"')
        self.assertIn("Formula One car", team.prompts[0])
        self.assertEqual([name for name, _ in team.alternatives], ["Other Racing"])
        self.assertIn("a road car", [label for label, _, _ in team.distractors])
        driver = self.subject("Driver One", "Fixture · #27", "f1", [("t1", "Fixture F1", "")])
        self.assertEqual(driver.kind, "person")
        self.assertIn("a racing car", [label for label, _, _ in driver.distractors])
        self.assertEqual(driver.alternatives, ())

    def test_food_tells_dishes_from_drinks_and_cars_carry_the_year(self):
        self.assertEqual(self.subject("Fixture Spritz", "Aperitif", "food").kind, "drink")
        dish = self.subject("Fixture Stew", "Slow-cooked", "food")
        self.assertEqual((dish.kind, dish.distractors[0][0]), ("dish", "raw ingredients"))
        car = self.subject("Roadster One", "Fixturemake · 1965", "cars")
        self.assertEqual(car.display, "Fixturemake Roadster One")
        phrase = '"Fixturemake Roadster One"'
        self.assertEqual(car.queries, (f"{phrase} 1965", phrase))
        self.assertEqual((car.year, car.year_tolerance), (1965, 0))

    def test_characters_movies_and_unknown_categories_never_search(self):
        for category in ("characters", "movies", "board-games"):
            subject = self.subject("Fixture Name", "Fixture Series · 1999", category)
            self.assertFalse(subject.searchable)
            self.assertEqual(subject.queries, ())

    def test_people_queries_use_only_the_public_name(self):
        subject = self.subject("José Fixture", "Fixture FC · Forward", "football")
        self.assertEqual(subject.queries, ('"José Fixture"', "José Fixture"))
        self.assertEqual(pm.normalize("José  Fixture!"), "jose fixture")


COMMONS_THUMB = (
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Player_Alpha_2019.jpg/"
    "960px-Player_Alpha_2019.jpg"
)
FLICKR = "https://live.staticflickr.com/65535/123_abc_b.jpg"
COMMONS_ANSWER = {
    "query": {
        "pages": [
            {
                "title": "File:Player Alpha 2019.jpg",
                "index": 1,
                "imageinfo": [
                    {
                        "thumburl": COMMONS_THUMB,
                        "descriptionurl": "https://commons.wikimedia.org/wiki/File:Player_Alpha_2019.jpg",
                        "mime": "image/jpeg",
                        "extmetadata": {
                            "Artist": {"value": "<a href='//x'>Fixture Photographer</a>"},
                            "LicenseShortName": {"value": "CC BY-SA 4.0"},
                            "ImageDescription": {"value": "Player Alpha in 2019"},
                        },
                    }
                ],
            },
            {
                "title": "File:Elsewhere.jpg",
                "index": 2,
                "imageinfo": [{"thumburl": "https://images.example.org/x.jpg", "mime": "image/jpeg"}],
            },
        ]
    }
}
OPENVERSE_ANSWER = {
    "results": [
        {
            "id": "ov-1",
            "title": "Player Alpha warming up",
            "url": FLICKR,
            "creator": "Second Photographer",
            "license": "by",
            "license_version": "2.0",
            "foreign_landing_url": "https://www.flickr.com/photos/someone/123/",
            "source": "flickr",
            "filetype": "jpg",
        },
        {
            "id": "ov-2",
            "title": "Player Alpha 2019",
            "url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Player_Alpha_2019.jpg",
            "foreign_landing_url": "https://commons.wikimedia.org/wiki/File:Player_Alpha_2019.jpg",
            "source": "wikimedia",
            "width": 3000,
        },
        {"id": "ov-3", "title": "Player Alpha", "url": "https://images.example.org/y.jpg"},
    ]
}


class SearchTests(Base):
    def routes(self, commons=None, openverse=None):
        return [
            (pm.COMMONS_API, commons or json_reply(COMMONS_ANSWER)),
            (pm.OPENVERSE_API, openverse or json_reply(OPENVERSE_ANSWER)),
            (COMMONS_THUMB, image_reply(picture_bytes("red", 1, fmt="JPEG"), "image/jpeg")),
            (FLICKR, image_reply(picture_bytes("yellow", 5, WIDE, "JPEG"), "image/jpeg")),
        ]

    def test_search_works_without_uploads_and_labels_sources(self):
        net, transport = fake_net(self.routes())
        result = self.answer(self.request(mode="search"), {"red": STRONG, "yellow": AGREEING}, net)
        first, second = result["candidates"]
        self.assertEqual((first["origin"], first["credit"]), ("commons", "Fixture Photographer"))
        self.assertEqual(first["source"], "https://commons.wikimedia.org/wiki/File:Player_Alpha_2019.jpg")
        self.assertEqual(first["license"], "CC BY-SA 4.0")
        self.assertEqual((second["origin"], second["license"]), ("flickr", "CC BY 2.0"))
        self.assertIn("independent picture from another source agrees", self.reasons(first))
        self.assertEqual(result["stats"]["duplicates"], 1)
        notes = " ".join(result["notes"])
        self.assertIn("Searched Wikimedia Commons (1 new) and Openverse (1 new).", notes)
        self.assertIn("2 results on hosts outside the download allowlist were skipped.", notes)
        fetched = [url for url, _ in transport.calls]
        self.assertFalse(any("example.org" in url for url in fetched))
        self.assertTrue(all(url.startswith("https://") for url in fetched))
        api_calls = [hosts for url, hosts in transport.calls if "api" in url]
        self.assertTrue(api_calls and all(hosts == frozenset() for hosts in api_calls))
        self.assertIn("%22Player+Alpha%22", fetched[0])
        self.assertNotIn("p1", " ".join(url for url in fetched if "api" in url))

    def test_rate_limits_and_outages_fall_back_to_local_files(self):
        path = self.put("a.png", picture_bytes("red", 1))
        routes = self.routes(
            commons=json_reply({}, status=429),
            openverse=pm.FetchError("the service did not answer", retry=True),
        )
        net, transport = fake_net(routes)
        result = self.answer(self.request([self.entry(path)], "search"), {"red": STRONG}, net)
        self.assertEqual(len(result["candidates"]), 1)
        notes = " ".join(result["notes"])
        self.assertIn("Wikimedia Commons: rate limited, try again later", notes)
        self.assertIn("Openverse: unavailable", notes)
        self.assertIn("No search service answered.", notes)
        self.assertEqual(sum("openverse" in url for url, _ in transport.calls), 2)  # one retry

    def test_failed_downloads_degrade_gracefully(self):
        routes = self.routes()
        routes[2] = (COMMONS_THUMB, pm.FetchError("HTTP 404", 404))
        routes[3] = (FLICKR, image_reply(b"<html>", "text/html"))
        net, _ = fake_net(routes)
        result = self.answer(self.request(mode="search"), {"red": STRONG}, net)
        self.assertEqual(result["candidates"], [])
        self.assertIn("2 downloads failed; continued with the rest.", result["notes"])

    def test_answers_from_unexpected_hosts_are_refused(self):
        moved = json_reply(COMMONS_ANSWER, url="https://evil.example.org/w/api.php")
        bounced = image_reply(picture_bytes("red", 1), url="https://evil.example.org/a.png")
        routes = self.routes(commons=moved)
        routes[3] = (FLICKR, bounced)
        net, _ = fake_net(routes)
        result = self.answer(self.request(mode="search"), {"red": STRONG}, net)
        # Only the Commons file that Openverse also indexes survives, labelled with its real source.
        self.assertEqual([item["origin"] for item in result["candidates"]], ["commons"])
        notes = " ".join(result["notes"])
        self.assertIn("Wikimedia Commons: refused an answer outside the network policy", notes)
        self.assertIn("1 downloads were refused by the host policy.", notes)

    def test_local_only_categories_never_touch_the_network(self):
        for category in ("characters", "movies"):
            card = {**CARD, "category": category, "subtitle": "Fixture Series · 2001"}
            path = self.put(f"{category}.png", picture_bytes("red", 1))
            files = [self.entry(path, origin="supplied", title="Player Alpha")]
            net, transport = fake_net(self.routes())
            result = self.answer(self.request(files, "search", card, peers=[]), {"red": STRONG}, net)
            self.assertEqual(transport.calls, [])
            self.assertEqual(len(result["candidates"]), 1)
            self.assertIn(f"Online discovery is disabled for {category}", result["notes"][0])

    def test_local_mode_never_touches_the_network(self):
        net, transport = fake_net(self.routes())
        result = self.answer(self.request(mode="local"), {"red": STRONG}, net)
        self.assertEqual((transport.calls, result["candidates"]), ([], []))

    def test_time_budget_and_caps_stop_the_search(self):
        net, transport = fake_net(self.routes())
        net.deadline = net.clock() + 1
        result = self.answer(self.request(mode="search"), {"red": STRONG}, net)
        self.assertEqual((transport.calls, result["candidates"]), ([], []))
        self.assertIn("stopped at the search time or request budget", " ".join(result["notes"]))


class PolicyTests(unittest.TestCase):
    def test_check_url_accepts_only_plain_https_on_the_allowlist(self):
        self.assertEqual(pm.check_url(FLICKR, pm.IMAGE_HOSTS), "live.staticflickr.com")
        for url in (
            "http://upload.wikimedia.org/a.jpg",
            "https://user@upload.wikimedia.org/a.jpg",
            "https://upload.wikimedia.org:8443/a.jpg",
            "https://upload.wikimedia.org.example.org/a.jpg",
            "https://127.0.0.1/a.jpg",
            "file:///etc/hosts",
            "",
        ):
            with self.assertRaises(pm.Refused, msg=url):
                pm.check_url(url, pm.IMAGE_HOSTS)

    def test_redirects_stay_on_allowlisted_https_hosts(self):
        request = urllib.request.Request("https://upload.wikimedia.org/a.jpg")
        guard = pm.RedirectGuard(pm.IMAGE_HOSTS)
        moved = guard.redirect_request(request, None, 302, "Found", {}, FLICKR)
        self.assertEqual(moved.full_url, FLICKR)
        for target in ("https://evil.example.org/b.jpg", "http://upload.wikimedia.org/b.jpg"):
            with self.assertRaises(pm.Refused):
                guard.redirect_request(request, None, 302, "Found", {}, target)
        with self.assertRaises(pm.Refused):
            pm.RedirectGuard(frozenset()).redirect_request(request, None, 301, "Moved", {}, FLICKR)
        self.assertEqual(pm.RedirectGuard.max_redirections, pm.MAX_REDIRECTS)

    def test_source_keys_match_reposts_across_providers(self):
        page = pm.source_keys("https://commons.wikimedia.org/wiki/File:Player_Alpha_2019.jpg")
        self.assertEqual(page, pm.source_keys(COMMONS_THUMB))
        self.assertEqual(
            pm.source_keys("https://www.flickr.com/photos/someone/123/"), pm.source_keys(FLICKR)
        )
        original = "https://upload.wikimedia.org/wikipedia/commons/a/ab/Player_Alpha_2019.jpg"
        self.assertEqual(pm.commons_thumb(original), COMMONS_THUMB)
        self.assertEqual(pm.commons_thumb(original, width=800), original)
        self.assertEqual(pm.commons_thumb(original.replace(".jpg", ".svg")), "")
        self.assertEqual(pm.license_label("by-sa", "4.0"), "CC BY-SA 4.0")
        self.assertEqual(pm.license_label("cc0", "1.0"), "CC0 1.0")


class FakeSpec:
    def __init__(self, name, kind="tensor(float)", shape=None):
        self.name, self.type, self.shape = name, kind, shape


class FakeSession:
    def __init__(self, inputs, outputs):
        self.inputs, self.outputs, self.feeds = inputs, outputs, []

    def get_inputs(self):
        return self.inputs

    def get_outputs(self):
        return [FakeSpec(name) for name in self.outputs]

    def run(self, names, feed):
        self.feeds.append(feed)
        count = len(next(iter(feed.values())))
        embeds = np.tile(np.arange(1, 5, dtype=np.float32), (count, 1))
        return [np.ones((count, 3, 4)) if "hidden" in name else embeds for name in self.outputs]


class FakeEncoding:
    def __init__(self):
        self.ids, self.attention_mask = [49406] + [49407] * 76, [1, 1] + [0] * 75


class FakeTokenizer:
    def encode_batch(self, texts):
        return [FakeEncoding() for _ in texts]


class ModelTests(unittest.TestCase):
    def test_text_and_image_towers_are_fed_by_declared_inputs(self):
        text = FakeSession(
            [FakeSpec("input_ids", "tensor(int64)", ["batch", 77]), FakeSpec("attention_mask")],
            ["last_hidden_state", "text_embeds"],
        )
        vision = FakeSession(
            [FakeSpec("pixel_values", "tensor(float)", [1, 3, 224, 224])], ["image_embeds"]
        )
        model = pm.OnnxClip(vision, text, FakeTokenizer())
        rows = model.embed_texts(["a", "b", "a"])
        self.assertEqual(rows.shape, (3, 4))
        self.assertTrue(np.allclose(np.linalg.norm(rows, axis=1), 1.0))
        self.assertEqual(len(text.feeds), 1)  # cached prompts are not re-encoded
        self.assertEqual(text.feeds[0]["input_ids"].dtype, np.int64)
        self.assertEqual(text.feeds[0]["attention_mask"].dtype, np.float32)
        white = Image.new("RGB", (300, 200), (255, 255, 255))
        images = model.embed_images([white, white, white])
        self.assertEqual((images.shape, len(vision.feeds)), ((3, 4), 3))  # fixed batch of one
        pixels = vision.feeds[0]["pixel_values"]
        self.assertEqual((pixels.shape, pixels.dtype), ((1, 3, 224, 224), np.float32))
        self.assertAlmostEqual(float(pixels[0, 0, 0, 0]), (1 - pm.CLIP_MEAN[0]) / pm.CLIP_STD[0], 4)
        with self.assertRaises(RuntimeError):
            pm.OnnxClip(FakeSession([FakeSpec("mystery")], ["x"]), text, None).embed_images([white])

    def test_missing_or_broken_model_degrades(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(pm.load_clip(Path(folder))[0], None)
            for name in pm.MODEL_FILES:
                (Path(folder) / name).write_bytes(b"not a model")
            model, problem = pm.load_clip(Path(folder))
            self.assertIsNone(model)
            self.assertTrue(problem.startswith("The visual model"))

    def test_preprocessor_config_only_adjusts_sizes_and_statistics(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "preprocessor_config.json"
            path.write_text(json.dumps({"size": {"shortest_edge": 256}, "image_mean": [0.5] * 3}))
            config = pm.read_preprocess(path)
            self.assertEqual((config.size, config.crop, config.mean), (256, 256, (0.5,) * 3))
            path.write_text(json.dumps({"size": 99999, "image_std": [0, 0, 0], "resample": 9}))
            config = pm.read_preprocess(path)
            self.assertEqual((config.size, config.std), (pm.CLIP_SIDE, pm.CLIP_STD))


class CommandTests(unittest.TestCase):
    def call(self, payload):
        stdin = io.TextIOWrapper(io.BytesIO(payload))
        stdout, stderr = io.StringIO(), io.StringIO()
        with mock.patch.object(sys, "stdin", stdin), mock.patch.object(sys, "stdout", stdout):
            with mock.patch.object(sys, "stderr", stderr):
                return pm.main(), stdout.getvalue(), stderr.getvalue()

    def test_invalid_input_exits_with_status_two(self):
        for payload in (b"not json", b'{"version": 2}', b"\xff\xfe"):
            status, out, err = self.call(payload)
            self.assertEqual((status, out), (2, ""))
            self.assertTrue(err.startswith("photo_match: "))

    def test_a_request_without_files_answers_one_json_document(self):
        request = {"version": 1, "mode": "local", "card": CARD, "peers": [], "files": []}
        status, out, _ = self.call(json.dumps(request).encode())
        self.assertEqual(status, 0)
        answer = json.loads(out)
        self.assertEqual((answer["version"], answer["candidates"]), (1, []))
        self.assertEqual(answer["stats"], {"examined": 0, "duplicates": 0})


if __name__ == "__main__":
    unittest.main()
