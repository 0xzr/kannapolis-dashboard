"""A malformed source must not block healthy newsrooms or act like three empty feeds."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_frontpage as front  # noqa: E402
from common import PROBLEM_RE  # noqa: E402


CITY = {"title": "Museum exhibit", "date": "2026-12-01", "url": "https://example.org/exhibit"}
COMPASS = {"title": "Concert series", "date": "2026-12-09", "url": "https://example.org/concert"}
ALERT = {"title": "Food drive", "date": "2026-12-15",
         "links": [{"title": "Food drive", "outlet": "News", "url": "https://example.org/food"}]}
SOURCES = {"news": ("items", CITY), "compass": ("posts", COMPASS), "alerts": ("stories", ALERT)}
PUBLISHED = {key: json.dumps({field: [row]}) for key, (field, row) in SOURCES.items()}
EMPTY = {key: json.dumps({field: []}) for key, (field, row) in SOURCES.items()}


def refresh(pages, *, pins=(), previous=False):
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for name, body in pages.items():
            (folder / (name + ".json")).write_text(body, encoding="utf-8")
        (folder / "frontpage_pins.json").write_text(json.dumps({"pins": pins}))
        if previous:
            (folder / "frontpage.json").write_text(json.dumps({"stories": [ALERT]}))
        logs = []
        with patch.multiple(front, OUT=folder, MANUAL=folder, log=logs.append), patch.object(front, "write_json") as save:
            front.main()
        if save.called:
            save.assert_called_once()
            assert save.call_args.args[0] == "frontpage.json"
            return save.call_args.args[1]["stories"], logs
        return None, logs


class FrontPageSources(unittest.TestCase):
    def test_one_unreadable_source_preserves_two_healthy_feeds_and_manual_pins(self):
        pin = {"title": "Past notice", "outlet": "Bulletin", "url": "https://example.org/pin", "date": "2026-10-01"}
        for source in SOURCES:
            for body in ("null", "[]", '{"generated":"2026-12-16"}', '{"items":'):
                with self.subTest(source=source, body=body):
                    rows, logs = refresh({**PUBLISHED, source: body}, pins=[pin])
                    self.assertEqual({s["title"] for s in rows if not s.get("pinned")},
                                     {r["title"] for k, (_, r) in SOURCES.items() if k != source})
                    self.assertEqual([s["title"] for s in rows if s.get("pinned")], [pin["title"]])
                    self.assertTrue(any(source + ".json" in msg and PROBLEM_RE.search(msg) for msg in logs))

    def test_unavailable_or_undated_only_input_is_not_permission_to_clear(self):
        undated = json.dumps({"items": [{**CITY, "date": None}]})
        for pages in ({}, {**EMPTY, "news": "{}"}, {**EMPTY, "news": undated}):
            with self.subTest(keys=list(pages)):
                rows, logs = refresh(pages, previous=True)
                self.assertIsNone(rows)
                self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_three_confirmed_empty_lists_can_clear_the_saved_page(self):
        rows, logs = refresh(EMPTY, previous=True)
        self.assertEqual(rows, [])
        self.assertFalse(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_recovery_does_not_duplicate_the_restored_edition(self):
        rows, _ = refresh(PUBLISHED, pins=[{**COMPASS, "outlet": "Compass"}])
        self.assertEqual(len(rows), 3)
        self.assertEqual([s["title"] for s in rows if s.get("pinned")], [COMPASS["title"]])
