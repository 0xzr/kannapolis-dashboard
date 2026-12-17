"""Swanee refresh: never replace the last usable calendar with an incomplete archive response."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_swanee as swanee
import common

NEXT = swanee.API + "?page=2"
A = {"id": 1, "title": "Brass &amp; Keys", "start_date": "2026-12-31 20:00:00",
     "end_date": "2027-01-01 01:00:00", "description": "<p>Doors open at 7 pm</p>"}
B = {**A, "id": 2, "title": "Acoustic set"}


class SwaneeTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        (self.path / "swanee.json").write_text(json.dumps({"weekly": ["Jam night"]}))
        self.out = self.path / "generated" / "swanee.json"
        self.out.parent.mkdir()
        self.saved = '{"events":[{"title":"Saved show"}]}'
        self.out.write_text(self.saved)

    def refresh(self, *pages):
        self.requests = []

        def get(url):
            self.requests.append(url)
            self.assertLessEqual(len(self.requests), len(pages), "read beyond end of fixture")
            return pages[len(self.requests) - 1]

        with patch.multiple(swanee, MANUAL=self.path, get=get, log=lambda msg: None), \
                patch.multiple(common, ROOT=self.path, OUT=self.out.parent, log=lambda msg: None):
            swanee.main()
        return json.loads(self.out.read_text())

    def test_missing_or_truncated_archive_does_not_replace_a_good_snapshot(self):
        for page in ({}, {"events": []}, {"events": [], "total": 1}, {"events": [A], "total_pages": 2},
                     {"events": [A], "total": 2}, {"events": [{**A, "start_date": "TBA"}], "total": 1}):
            with self.subTest(page=page):
                with self.assertRaises(RuntimeError):
                    self.refresh(page)
                self.assertEqual(self.out.read_text(), self.saved)

    def test_confirmed_empty_archive_does_clear(self):
        data = self.refresh({"events": [], "total": 0, "total_pages": 0})
        self.assertEqual(data["events"], [])
        self.assertEqual(data["weekly"], ["Jam night"])

    def test_repeated_link_stops_before_fetching_the_same_page_twice(self):
        with self.assertRaises(RuntimeError):
            self.refresh({"events": [A], "next_rest_url": NEXT}, {"events": [B], "next_rest_url": NEXT})
        self.assertEqual(self.requests[1:], [NEXT])
        self.assertEqual(self.out.read_text(), self.saved)

    def test_result_count_does_not_mask_a_repeated_entry_or_changing_archive(self):
        for last in ({"events": [A], "total": 2}, {"events": [B], "total": 3}):
            with self.subTest(last=last):
                with self.assertRaises(RuntimeError):
                    self.refresh({"events": [A], "next_rest_url": NEXT, "total": 2}, last)
                self.assertEqual(self.out.read_text(), self.saved)

    def test_two_valid_pages_keep_both_simultaneous_shows_in_stable_order(self):
        for first, second in ((A, B), (B, A)):
            data = self.refresh({"events": [first], "total": 2, "total_pages": 2, "next_rest_url": NEXT},
                                {"events": [second], "total": 2, "total_pages": 2})
            self.assertEqual([e["title"] for e in data["events"]], ["Acoustic set", "Brass & Keys"])
            show = data["events"][1]
            self.assertEqual((show["start"], show["end"], show["doors"]),
                             ("2026-12-31T20:00", "2027-01-01T01:00", "7 pm"))
            self.assertEqual(self.requests[1:], [NEXT])

    def test_local_archive_bounds_use_one_kannapolis_date(self):
        today = dt.date(2026, 12, 31)
        with patch.object(swanee, "kannapolis_today", return_value=today) as clock:
            self.refresh({"events": [A], "total": 1})
        clock.assert_called_once_with()
        args = parse_qs(urlsplit(self.requests[0]).query)
        self.assertEqual(args["start_date"], [today.isoformat()])
        self.assertEqual(args["end_date"], [(today + dt.timedelta(days=270)).isoformat()])

    def test_recurring_id_on_distinct_dates_is_not_a_duplicate(self):
        later = {**A, "start_date": "2027-01-15 20:00:00", "end_date": None}
        data = self.refresh({"events": [later, A], "total": "2", "total_pages": "1"})
        self.assertEqual([e["start"] for e in data["events"]], ["2026-12-31T20:00", "2027-01-15T20:00"])

    def test_unbounded_chain_of_distinct_pages_without_totals_stops(self):
        with patch.object(swanee, "MAX_PAGES", 2), self.assertRaises(RuntimeError):
            self.refresh({"events": [A], "next_rest_url": NEXT},
                         {"events": [B], "next_rest_url": swanee.API + "?page=3"})
        self.assertEqual(self.requests[1:], [NEXT])
        self.assertEqual(self.out.read_text(), self.saved)

    def test_failed_second_page_never_publishes_the_first(self):
        for second in ({}, {"events": []}, {"events": [B], "total_pages": 3}, {"events": [B], "total": None}):
            with self.subTest(second=second), self.assertRaises(RuntimeError):
                self.refresh({"events": [A], "total": 2, "total_pages": 2, "next_rest_url": NEXT}, second)
            self.assertEqual(self.out.read_text(), self.saved)


if __name__ == "__main__":
    unittest.main()
