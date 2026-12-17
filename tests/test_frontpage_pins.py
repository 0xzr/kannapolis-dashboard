"""A pinned article can come back with a new tracking link or a corrected headline."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_frontpage as frontpage

URL = "https://www.salisburypost.com/2026/12/03/winter-music/"
PIN = {"url": URL, "date": "2026-12-03", "title": "Winter concert", "outlet": "Salisbury Post", "pinned": "2026-12-15"}


def publish(links, pins):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)
        (path / "frontpage_pins.json").write_text(json.dumps({"pins": pins}))
        stories = [{"title": "Updated concert schedule", "date": PIN["date"], "links": links}] if links else []
        (path / "alerts.json").write_text(json.dumps({"stories": stories}))
        with patch.multiple(frontpage, OUT=path, MANUAL=path, log=lambda line: None), \
                patch.object(frontpage, "write_json") as save:
            frontpage.main()
        return save.call_args.args[1]["stories"]


class PinsTest(unittest.TestCase):
    def test_same_article_marks_existing_reporting_instead_of_reviving_old_copy(self):
        for link in (URL, URL + "?utm_source=site", URL + "?outputType=amp", URL.rstrip("/").replace("www.", "")):
            with self.subTest(link=link):
                rows = publish([{"outlet": PIN["outlet"], "title": "Corrected", "url": link}], [PIN])
                self.assertEqual(len(rows), 1)
                self.assertEqual(rows[0]["pinned"], PIN["pinned"])
                self.assertEqual(rows[0]["title"], "Updated concert schedule")
                self.assertEqual(rows[0]["links"][0]["url"], link)

    def test_matching_secondary_outlet_keeps_lead_and_source_order(self):
        lead = {"title": "News", "outlet": "WBTV", "url": "https://www.wbtv.com/music/"}
        other = {"title": "Corrected", "outlet": PIN["outlet"], "url": URL + "?utm_medium=rss"}
        rows = publish([lead, other], [PIN])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["pinned"], PIN["pinned"])
        self.assertEqual([link["outlet"] for link in rows[0]["links"]], ["WBTV", "Salisbury Post"])

    def test_pin_copy_survives_if_no_article_or_only_a_distinct_edition_exists(self):
        for link in (None, URL + "?id=7", URL.replace("/03/", "/04/"), URL.replace("salisburypost", "wbtv")):
            with self.subTest(link=link):
                rows = publish([{"title": "Another", "url": link, "outlet": "Paper"}] if link else [], [PIN])
                pinned = [s for s in rows if s.get("pinned")]
                self.assertEqual([row["title"] for row in pinned], [PIN["title"]])
                self.assertEqual(len(rows), 2 if link else 1)

    def test_aliases_of_an_expired_story_restore_only_one_copy(self):
        rows = publish([], [PIN, {**PIN, "url": URL + "?utm_campaign=winter"}])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["links"][0]["url"], URL)


if __name__ == "__main__":
    unittest.main()
