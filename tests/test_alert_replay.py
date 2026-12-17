"""Replay editor corrections offline without changing the first outlet or publication day."""
import datetime as dt
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_alerts as alerts
import common


class AlertReplayTest(unittest.TestCase):
    lead = "https://www.wbtv.com/news/concert/"
    other = "https://www.wcnc.com/local/concert/"

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)
        self.path = self.out / "alerts.json"
        self.day = dt.datetime.now(alerts.ZONE).date() - dt.timedelta(days=5)
        for target in (patch.multiple(common, ROOT=self.out.parent, OUT=self.out, PROBLEMS=[]),
                       patch.multiple(alerts, OUT=self.out, HAND_ADDED=[]), patch.object(alerts, "add_pictures"),
                       patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": "https://example.org/feed"})):
            target.start()
            self.addCleanup(target.stop)

    def item(self, url, label="Saturday", day=0, edited=None):
        date = self.day + dt.timedelta(days=day)
        edit = "" if edited is None else f"<updated>{self.day + dt.timedelta(days=edited)}T18:00:00Z</updated>"
        return (f"<entry><title>Kannapolis winter concert: {label}</title><published>{date}T15:00:00Z</published>"
                f'{edit}<link href="{url}"/><content>Doors open {label}.</content></entry>')

    def refresh(self, *rows):
        body = ('<feed xmlns="http://www.w3.org/2005/Atom">' + "".join(rows) + "</feed>").encode()
        with patch.object(alerts, "fetch", return_value=body), patch.object(alerts, "wp_hits", return_value=[]) as fallback:
            alerts.main()
            fallback.assert_not_called()
        return json.loads(self.path.read_bytes())["stories"]

    def test_lead_correction_replaces_stale_text_but_not_the_story_date(self):
        first = self.item(self.lead)
        self.refresh(first, self.item(self.other, day=1))
        revised = self.item(self.lead, "Sunday", edited=2)
        story, = self.refresh(revised)
        self.assertEqual(story["title"], "Kannapolis winter concert: Sunday")
        self.assertEqual(story["links"][0]["title"], story["title"])
        self.assertEqual(story["excerpt"], "Doors open Sunday.")
        self.assertEqual(story["date"], self.day.isoformat())
        self.assertEqual([l["outlet"] for l in story["links"]], ["WBTV", "WCNC"])
        snapshot = self.path.read_bytes()
        for row in (revised, first, self.item(self.lead, "Friday", edited=1)):
            self.refresh(row)
            self.assertEqual(self.path.read_bytes(), snapshot)

    def test_alias_of_secondary_does_not_replace_lead_or_duplicate_outlet(self):
        self.refresh(self.item(self.lead), self.item(self.other, day=1))
        alias = "https://wcnc.com/local/concert?utm_source=feed"
        story, = self.refresh(self.item(alias, "Sunday", day=1, edited=2))
        self.assertEqual(story["title"], "Kannapolis winter concert: Saturday")
        self.assertEqual(story["excerpt"], "Doors open Saturday.")
        self.assertEqual([l["url"] for l in story["links"]], [self.lead, self.other])
        self.assertEqual(story["links"][1]["title"], "Kannapolis winter concert: Sunday")

    def test_distinct_query_is_not_evidence_for_overwriting_a_stored_edition(self):
        self.refresh(self.item(self.lead + "?id=1"))
        story = self.refresh(self.item(self.lead + "?id=2", "Sunday", edited=2))[0]
        self.assertEqual(story["title"], "Kannapolis winter concert: Saturday")

    def test_partial_amp_copy_does_not_erase_a_summary_or_attach_it_to_a_new_title(self):
        self.refresh(self.item(self.lead))
        alias = self.lead + "?outputType=amp"
        same = self.item(alias, edited=1).replace("Doors open Saturday.", "Most Read")
        self.assertEqual(self.refresh(same)[0]["excerpt"], "Doors open Saturday.")
        changed = self.item(alias, "Sunday", edited=2).replace("Doors open Sunday.", "")
        corrected, = self.refresh(changed)
        self.assertEqual(corrected["title"], "Kannapolis winter concert: Sunday")
        self.assertEqual(corrected["excerpt"], "")

    def test_legacy_row_can_accept_a_dated_correction(self):
        story, = self.refresh(self.item(self.lead))
        story["links"][0] = {k: story["links"][0][k] for k in ("title", "url", "outlet")}
        self.path.write_text(json.dumps({"stories": [story]}))
        updated, = self.refresh(self.item(self.lead, "Tuesday", edited=1))
        self.assertEqual(updated["title"], "Kannapolis winter concert: Tuesday")

    def test_date_only_prior_story_is_not_overwritten_by_an_older_or_ambiguous_row(self):
        story, = self.refresh(self.item(self.lead))
        story["links"][0] = {k: story["links"][0][k] for k in ("title", "url", "outlet")}
        self.path.write_text(json.dumps({"stories": [story]}))
        for row in (self.item(self.lead, "Monday", day=-2, edited=-1), self.item(self.lead, "Thursday")):
            self.assertEqual(self.refresh(row), [story])

    def test_unstamped_fallback_does_not_overwrite_a_confirmed_correction(self):
        saved = self.refresh(self.item(self.lead, "Friday", edited=1))
        fallback = {"title": "Kannapolis winter concert: Saturday", "date": self.day.isoformat(),
                    "excerpt": "Doors open Saturday.", "url": self.lead}
        with patch.dict(os.environ, {"GOOGLE_ALERTS_FEED": ""}), \
                patch.object(alerts, "wp_hits", return_value=[fallback]), patch.object(alerts, "add_pictures"):
            alerts.main()
        self.assertEqual(json.loads(self.path.read_bytes())["stories"], saved)


if __name__ == "__main__":
    unittest.main()
