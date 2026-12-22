#!/usr/bin/env python3
"""Offline checks for the photo finder integration fixes: peers without a category, tokenizers 1.x
loading, MediaWiki errors answered with HTTP 200, and the Wikipedia article fallback.

Fakes stand in for the network, the model runtime and the tokenizer; nothing is downloaded.
"""

import json
import sys
import tempfile
import types
import unittest
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import photo_match as pm  # noqa: E402

COMMONS = "commons.wikimedia.org"
OPENVERSE = "api.openverse.org"
WIKIPEDIA = "en.wikipedia.org"
EXTERNAL_TEXT = "Upstream wording that must never be echoed"
BUSY = {"error": {"code": "cirrussearch-too-busy-error", "info": EXTERNAL_TEXT}}
NO_HITS = {"batchcomplete": True}
NO_RESULTS = {"result_count": 0, "results": []}
CONFIG = pm.Config(finder_dir=Path("/nonexistent/finder"), model_dir=Path("/nonexistent/model"))


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds


class Transport:
    """Canned JSON answers by API host; a request to any other host fails the test."""

    def __init__(self, answers):
        self.answers, self.urls = answers, []

    def get(self, url, *, redirect_hosts, accept, max_bytes, timeout):
        self.urls.append(url)
        host = urllib.parse.urlsplit(url).hostname
        if host not in self.answers:
            raise AssertionError(f"unexpected request to {host}")
        status, data = self.answers[host]
        return pm.Reply(status, url, "application/json", json.dumps(data).encode("utf-8"))

    def hosts(self):
        return [urllib.parse.urlsplit(url).hostname for url in self.urls]


def make_net(answers):
    clock = Clock()
    transport = Transport(answers)
    return pm.Net(transport, clock=clock, sleep=clock.sleep), transport


def subject_of(name, category, subtitle="", peers=()):
    return pm.build_subject(pm.Card("card-1", name, subtitle, category, ""), tuple(peers))


def wiki_file(name, *, repository="shared", thumb="", page="", mime="image/jpeg", caption=""):
    """One file page of a MediaWiki imageinfo answer, shaped like the live API's."""
    slug = name.replace(" ", "_")
    artist = '<a href="https://commons.wikimedia.org/wiki/User:Fixture">Fixture Photographer</a>'
    info = {
        "thumburl": thumb
        or f"https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/{slug}/960px-{slug}",
        "descriptionurl": page or f"https://commons.wikimedia.org/wiki/File:{slug}",
        "mime": mime,
        "width": 2400,
        "height": 1600,
        "extmetadata": {
            "Artist": {"value": artist},
            "LicenseShortName": {"value": "CC BY-SA 4.0"},
            "ImageDescription": {"value": caption},
        },
    }
    return {
        "ns": 6,
        "title": f"File:{name}",
        "missing": True,
        "known": True,
        "imagerepository": repository,
        "imageinfo": [info],
    }


def pages(*files):
    return {"batchcomplete": True, "query": {"pages": list(files)}}


def lead_titled(title):
    return pm.Lead("", title, "", "", "", "commons", pm.COMMONS_NAME, "", frozenset())


class PeerSubjectTests(unittest.TestCase):
    """Peers carry no category of their own: they share the requesting card's."""

    def test_team_card_compares_only_team_peers(self):
        peers = (
            pm.Peer("p1", "Driver One", "Alpha Racing · #1"),
            pm.Peer("p2", "Scuderia Beta", "Formula One team"),
        )
        subject = subject_of("Alpha Racing", "f1", "Formula One team", peers)
        self.assertEqual(subject.kind, "team_car")
        self.assertEqual([shown for shown, _ in subject.alternatives], ["Scuderia Beta"])

    def test_driver_card_compares_only_driver_peers(self):
        peers = (
            pm.Peer("p1", "Driver Two", "Gamma · #4"),
            pm.Peer("p2", "Gamma F1 Team", "Formula One team"),
        )
        subject = subject_of("Driver One", "f1", "Alpha Racing · #1", peers)
        self.assertEqual(subject.kind, "person")
        self.assertEqual([shown for shown, _ in subject.alternatives], ["Driver Two"])


class LoadClipTests(unittest.TestCase):
    def test_tokenizers_1_builder_is_configured_then_compiled(self):
        class Compiled:
            def __init__(self, truncation, padding):
                self.truncation, self.padding = truncation, padding

            def token_to_id(self, token):
                return 49407 if token == pm.PAD_TOKEN else None

        class Builder:
            def __init__(self):
                self.truncation = self.padding = None

            @classmethod
            def from_file(cls, path):
                return cls()

            def compile(self):
                return Compiled(self.truncation, self.padding)

        class Options:
            def __init__(self, **options):
                self.options = options

        tokenizers = types.ModuleType("tokenizers")
        tokenizers.Tokenizer = Builder
        tokenizers.Truncation = type("Truncation", (Options,), {})
        tokenizers.Padding = type("Padding", (Options,), {})
        runtime = types.ModuleType("onnxruntime")
        runtime.SessionOptions = types.SimpleNamespace
        runtime.InferenceSession = lambda path, sess_options, providers: object()
        with tempfile.TemporaryDirectory() as folder:
            for name in pm.MODEL_FILES:
                Path(folder, name).write_text("{}", "utf-8")
            with mock.patch.dict(sys.modules, {"tokenizers": tokenizers, "onnxruntime": runtime}):
                model, problem = pm.load_clip(folder)
        self.assertIsNone(problem)
        self.assertIsInstance(model.tokenizer, Compiled)
        self.assertEqual(model.tokenizer.truncation.options, {"max_length": pm.CONTEXT})
        self.assertEqual(
            model.tokenizer.padding.options,
            {"length": pm.CONTEXT, "pad_id": 49407, "pad_token": pm.PAD_TOKEN},
        )


class MediaWikiErrorTests(unittest.TestCase):
    def test_http_200_errors_are_trouble_not_empty_results(self):
        for code, status, text in (
            ("cirrussearch-too-busy-error", 503, "busy or rate limited, try again later"),
            ("ratelimited", 429, "rate limited, try again later"),
            ("internal_api_error_DBQueryError", None, "unavailable"),
        ):
            with self.subTest(code):
                with self.assertRaises(pm.FetchError) as caught:
                    pm.imageinfo_leads({"error": {"code": code, "info": EXTERNAL_TEXT}})
                error = caught.exception
                self.assertEqual((error.status, error.retry), (status, False))
                self.assertEqual(pm.trouble_text(error), text)
                self.assertNotIn(EXTERNAL_TEXT, str(error))
        self.assertEqual(pm.imageinfo_leads(NO_HITS), ([], set()))


class ArticleFallbackTests(unittest.TestCase):
    def test_busy_commons_and_rate_limited_openverse_still_find_article_pictures(self):
        local_thumb = (
            "https://upload.wikimedia.org/wikipedia/en/thumb/1/12/Local_poster.jpg/"
            "960px-Local_poster.jpg"
        )
        files = (
            wiki_file("Commons-logo.png", mime="image/png", caption="Wikimedia Commons logo"),
            wiki_file("Red panda in a tree.jpg", caption="A red panda resting on a branch"),
            wiki_file(
                "Local poster.jpg",
                repository="local",
                thumb=local_thumb,
                page="https://en.wikipedia.org/wiki/File:Local_poster.jpg",
            ),
            wiki_file("Wrong host.jpg", thumb="https://live.staticflickr.com/65535/1_abcdef.jpg"),
            wiki_file("Wrong page.jpg", page="https://en.wikipedia.org/wiki/File:Wrong_page.jpg"),
            wiki_file("Range map.svg", mime="image/svg+xml"),
        )
        net, transport = make_net(
            {COMMONS: (200, BUSY), OPENVERSE: (429, {}), WIKIPEDIA: (200, pages(*files))}
        )
        subject = subject_of("Red Panda", "animals")
        leads, notes, duplicates = pm.discover(net, subject, set())

        self.assertEqual(transport.hosts(), [COMMONS, OPENVERSE, WIKIPEDIA])  # busy: no retries
        self.assertEqual([item.title for item in leads], ["Red panda in a tree", "Commons-logo"])
        self.assertEqual(duplicates, 0)
        self.assertEqual(
            notes,
            [
                "No search service answered.",
                "Wikimedia Commons: busy or rate limited, try again later; continued without it.",
                "Openverse: rate limited, try again later; continued without it.",
                "Wikipedia article fallback: few search results, so the Commons pictures on the "
                "same-name article were checked (2 new).",
                "1 results on hosts outside the download allowlist were skipped.",
            ],
        )
        best = leads[0]
        self.assertEqual((best.provider, best.origin), ("Wikimedia Commons", "commons"))
        page = "https://commons.wikimedia.org/wiki/File:Red_panda_in_a_tree.jpg"
        self.assertEqual(best.source, page)
        self.assertEqual((best.credit, best.license), ("Fixture Photographer", "CC BY-SA 4.0"))
        self.assertEqual(best.family, pm.family_of("commons", best.credit, best.source, best.title))
        # The article's title is never caption evidence: the icon's own text names nothing.
        self.assertEqual(pm.read_metadata(subject, leads[1].title, leads[1].text).level, "none")

        asked = urllib.parse.urlsplit(transport.urls[-1])
        self.assertEqual(f"{asked.scheme}://{asked.netloc}{asked.path}", pm.WIKIPEDIA_API)
        self.assertEqual(
            dict(urllib.parse.parse_qsl(asked.query)),
            {
                "action": "query",
                "format": "json",
                "formatversion": "2",
                "redirects": "1",
                "titles": "Red Panda|Red panda",
                "generator": "images",
                "gimlimit": "40",
                "prop": "imageinfo",
                "iiurlwidth": "960",
                "iiprop": "url|size|mime|extmetadata",
                "iiextmetadatafilter": "Artist|Credit|LicenseShortName|ImageDescription",
            },
        )

    def test_zero_search_results_fall_back_with_source_key_dedup_and_cap(self):
        files = [wiki_file(f"Red panda {number:02d}.jpg") for number in range(14)]
        known = pm.source_keys("https://commons.wikimedia.org/wiki/File:Red_panda_00.jpg")
        quiet = {COMMONS: (200, NO_HITS), OPENVERSE: (200, NO_RESULTS)}
        net, transport = make_net({**quiet, WIKIPEDIA: (200, pages(*files))})
        leads, notes, duplicates = pm.discover(net, subject_of("Red Panda", "animals"), known)
        self.assertEqual(transport.hosts().count(WIKIPEDIA), 1)
        self.assertEqual(len(leads), pm.ARTICLE_LEADS)
        self.assertEqual((leads[0].title, leads[-1].title), ("Red panda 01", "Red panda 10"))
        self.assertEqual(duplicates, 1)  # the local copy: one repost, never fetched again
        self.assertEqual(notes[0], "Searched Wikimedia Commons (0 new) and Openverse (0 new).")
        self.assertIn("(10 new)", notes[1])

    def test_article_copy_of_a_commons_search_result_is_the_same_source(self):
        found = pages(dict(wiki_file("Red panda 01.jpg"), index=1))
        article = pages(wiki_file("Red panda 01.jpg"), wiki_file("Red panda 02.jpg"))
        net, _ = make_net(
            {COMMONS: (200, found), OPENVERSE: (200, NO_RESULTS), WIKIPEDIA: (200, article)}
        )
        leads, _, duplicates = pm.discover(net, subject_of("Red Panda", "animals"), set())
        self.assertEqual([item.title for item in leads], ["Red panda 01", "Red panda 02"])
        self.assertEqual(duplicates, 0)

    def test_article_fallback_is_skipped_when_restricted(self):
        limited = {"error": {"code": "ratelimited", "info": EXTERNAL_TEXT}}
        three = pages(*(dict(wiki_file(f"Red panda {n}.jpg"), index=n) for n in range(3)))
        quiet = {COMMONS: (200, NO_HITS), OPENVERSE: (200, NO_RESULTS)}
        cases = (
            ("enough search leads", "Red Panda", "animals", {**quiet, COMMONS: (200, three)}),
            ("commons HTTP 429", "Red Panda", "animals", {**quiet, COMMONS: (429, {})}),
            ("JSON rate limit", "Red Panda", "animals", {**quiet, COMMONS: (200, limited)}),
            ("not an exact title", "Make: Model", "cars", quiet),
            ("movies", "Card name", "movies", {}),
            ("characters", "Card name", "characters", {}),
            ("unknown category", "Card name", "gadgets", {}),
        )
        for label, name, category, answers in cases:
            with self.subTest(label):
                net, transport = make_net(answers)
                _, notes, _ = pm.discover(net, subject_of(name, category), set())
                self.assertNotIn(WIKIPEDIA, transport.hosts())
                self.assertFalse(any(pm.ARTICLE_NAME in note for note in notes))

    def test_article_fallback_respects_the_request_and_time_budgets(self):
        for budget in ("requests", "time"):
            with self.subTest(budget):
                net, transport = make_net({COMMONS: (200, BUSY), OPENVERSE: (429, {})})
                if budget == "requests":
                    net.api_calls = pm.MAX_API_CALLS - 2
                else:
                    net.deadline = net.clock() + pm.ARTICLE_MIN_S - 1
                pm.discover(net, subject_of("Red Panda", "animals"), set())
                self.assertEqual(transport.hosts(), [COMMONS, OPENVERSE])

    def test_article_titles_are_exact_public_titles(self):
        self.assertEqual(pm.article_titles("Red Panda"), ("Red Panda", "Red panda"))
        self.assertEqual(pm.article_titles("Tacos al pastor"), ("Tacos al pastor",))
        for unsafe in ("Category:Red pandas", "Red|Panda", "Red#Panda", "/finder/a.jpg", ""):
            with self.subTest(unsafe):
                self.assertEqual(pm.article_titles(unsafe), ())

    def test_article_pictures_rank_by_name_then_year(self):
        subject = subject_of("Model", "cars", "Make · 1987")
        leads = [lead_titled(title) for title in ("Highway sign", "Make Model 2023", "Make Model")]
        leads.append(lead_titled("Make Model 1987"))
        ranked = [item.title for item in pm.rank_article_leads(subject, leads)]
        expected = ["Make Model 1987", "Make Model", "Make Model 2023", "Highway sign"]
        self.assertEqual(ranked, expected)


class RunTests(unittest.TestCase):
    def request(self, mode, name, category, subtitle="", peers=()):
        return {
            "version": pm.VERSION,
            "mode": mode,
            "card": {"cardId": "card-1", "name": name, "subtitle": subtitle, "category": category},
            "peers": [
                {"cardId": f"p{index}", "name": peer, "subtitle": line}
                for index, (peer, line) in enumerate(peers)
            ],
            "files": [],
        }

    def test_search_with_peers_reports_busy_services_and_tries_the_article(self):
        net, transport = make_net(
            {COMMONS: (200, BUSY), OPENVERSE: (429, {}), WIKIPEDIA: (200, NO_HITS)}
        )
        peers = [("Scuderia Beta", "Formula One team")]
        raw = self.request("search", "Alpha Racing", "f1", "Formula One team", peers)
        result = pm.run(raw, CONFIG, clip=None, net=net)
        self.assertEqual(result["candidates"], [])
        self.assertEqual(transport.hosts(), [COMMONS, OPENVERSE, WIKIPEDIA])
        notes = " ".join(result["notes"])
        self.assertIn("Wikimedia Commons: busy or rate limited, try again later", notes)
        self.assertIn("Openverse: rate limited, try again later", notes)
        self.assertIn("Wikipedia article fallback: few search results", notes)
        self.assertNotIn(EXTERNAL_TEXT, notes)

    def test_local_mode_and_restricted_categories_use_no_network(self):
        for mode, category in (
            ("local", "animals"),
            ("search", "movies"),
            ("search", "characters"),
            ("search", "gadgets"),
        ):
            with self.subTest(mode=mode, category=category):
                net, transport = make_net({})
                raw = self.request(mode, "Card name", category)
                result = pm.run(raw, CONFIG, clip=None, net=net)
                self.assertEqual((transport.urls, result["candidates"]), ([], []))


if __name__ == "__main__":
    unittest.main()
