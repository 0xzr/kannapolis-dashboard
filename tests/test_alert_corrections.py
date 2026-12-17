"""Incomplete edition dates and saved obituary leads, using local Atom and JSON fixtures only."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts
import common


def edition(url, title, published=None, updated=None):
    dates = "".join(f"<{tag}>{stamp}</{tag}>" for tag, stamp in (("published", published), ("updated", updated)) if stamp)
    return f'<entry><link href="{url}"/><title>{title}</title>{dates}</entry>'


def read(*entries):
    return alerts.hits(('<feed xmlns="http://www.w3.org/2005/Atom">' + "".join(entries) + '</feed>').encode())


class AlertCorrectionsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.file = self.directory / "obit_hits.json"
        for guard in (patch.multiple(alerts, OUT=self.directory),
                      patch.multiple(common, OUT=self.directory, ROOT=self.directory.parent, PROBLEMS=[])):
            guard.start()
            self.addCleanup(guard.stop)
        self.day = (dt.datetime.now(alerts.ZONE).date() - dt.timedelta(days=3)).isoformat()
        self.saved = {"title": "Obituary notice", "date": self.day, "url": "https://example.org/obituary/1"}

    def test_a_dated_sibling_supplies_publication_not_the_later_edit(self):
        url = "https://www.wbtv.com/news/winter/"
        original = edition(url, "Winter show", "2026-12-11T01:00:00Z")
        other = edition("https://www.wcnc.com/show/", "Other outlet", "2026-12-11T18:00:00Z")
        for absent in (None, "unknown"):
            correction = edition(url, "New schedule", absent, "2026-12-12T20:00:00Z")
            for batch in ((original, other, correction), (correction, other, original)):
                self.assertEqual([(h["title"], h["date"]) for h in read(*batch)],
                                 [("New schedule", "2026-12-10"), ("Other outlet", "2026-12-11")])

    def test_different_page_and_explicit_new_publication_are_not_backdated(self):
        url = "https://www.wbtv.com/news/winter/"
        original = edition(url, "First", "2026-12-11T01:00:00Z")
        another = edition(url + "?id=7", "Other", updated="2026-12-12T20:00:00Z")
        issue = edition(url, "New issue", "2026-12-13T20:00:00Z")
        self.assertEqual([(h["title"], h["date"]) for h in read(issue, original, another)],
                         [("Other", "2026-12-12"), ("New issue", "2026-12-13")])

    def test_bad_saved_rows_do_not_block_valid_old_and_new_leads(self):
        other = {**self.saved, "url": "https://example.org/obituary/2"}
        self.file.write_text(json.dumps({"hits": [None, {}, self.saved, {**other, "date": "TBA"}]}))
        alerts.save_obit_hits([other])
        self.assertEqual(json.loads(self.file.read_text())["hits"], [self.saved, other])
        self.assertTrue(any("obituary" in line for line in common.PROBLEMS))

    def test_invalid_new_sibling_does_not_hide_a_valid_new_lead(self):
        alerts.save_obit_hits([{}, self.saved, {"url": None}])
        self.assertEqual(json.loads(self.file.read_text())["hits"], [self.saved])
        self.assertTrue(any("obituary" in line for line in common.PROBLEMS))

    def test_later_obituary_correction_replaces_stale_text_and_resists_replay(self):
        url = self.saved["url"]
        old = edition(url, self.saved["title"], self.day + "T12:00:00Z")
        newer = edition(url, "Corrected obituary notice", self.day + "T12:00:00Z", self.day + "T16:00:00Z")
        alerts.save_obit_hits(read(old))
        alerts.save_obit_hits(read(newer))
        corrected = self.file.read_bytes()
        leads = json.loads(corrected)["hits"]
        self.assertEqual([(r["title"], r["url"], r["date"]) for r in leads],
                         [("Corrected obituary notice", url, self.day)])
        alerts.save_obit_hits(read(old))
        self.assertEqual(self.file.read_bytes(), corrected)

    def test_legacy_obituary_can_be_corrected_but_cannot_be_replaced_by_an_undated_guess(self):
        self.file.write_text(json.dumps({"hits": [self.saved]}))
        url = self.saved["url"]
        correction = edition(url, "Corrected obituary details", self.day + "T12:00:00Z", self.day + "T16:00:00Z")
        alerts.save_obit_hits(read(correction))
        corrected = self.file.read_bytes()
        self.assertEqual(json.loads(corrected)["hits"][0]["title"], "Corrected obituary details")
        alerts.save_obit_hits([self.saved])
        self.assertEqual(self.file.read_bytes(), corrected)

    def test_unreadable_file_is_not_overwritten_with_an_empty_guess(self):
        for contents in ('{"hits":[{}]}', '{"hits":['):
            with self.subTest(contents=contents):
                self.file.write_text(contents)
                if contents.endswith("["):
                    with self.assertRaises(json.JSONDecodeError):
                        alerts.save_obit_hits([])
                else:
                    alerts.save_obit_hits([])
                self.assertEqual(self.file.read_text(), contents)

    def test_invalid_siblings_alone_do_not_lock_out_a_valid_new_lead(self):
        self.file.write_text(json.dumps({"hits": [{"url": "missing date"}]}))
        alerts.save_obit_hits([self.saved])
        self.assertEqual(json.loads(self.file.read_text())["hits"], [self.saved])

    def test_a_stale_update_cannot_borrow_a_future_issues_publication(self):
        url = self.saved["url"]
        first = edition(url, "First", updated="2026-12-11T01:00:00Z")
        second = edition(url, "Second", published="2026-12-12T19:00:00Z")
        self.assertEqual([(h["title"], h["date"]) for h in read(first, second)], [("Second", "2026-12-12")])


if __name__ == "__main__":
    unittest.main()
