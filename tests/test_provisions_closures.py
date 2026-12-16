"""Provisions' dated closures should reach the same hours consumed by all widgets."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_provisions as pom

PAGE = ("EVENTS 12/19/26 Contest 12/24/26 CLOSED 12/25/26 CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY "
        "TRIVIA CONTINUES IN 2027 We hope you'll visit")
MENU = "SANDWICH MENU & SIDES Melt — $8.49 Sandwich. Choose Your Sides Small plates Dip — $4.00 Fresh. The POM Charcuterie"


def refresh(page=PAGE, special=(), previous=()):
    with tempfile.TemporaryDirectory() as tmp:
        manual, out = Path(tmp) / "manual", Path(tmp) / "generated"
        manual.mkdir()
        out.mkdir()
        (manual / "provisions.json").write_text(json.dumps({"special": list(special)}))
        (out / "provisions.json").write_text(json.dumps({"events": list(previous)}))
        shops = SimpleNamespace(ktown_for=lambda info: [])
        with patch.dict(sys.modules, build_shops=shops), patch.multiple(pom, MANUAL=manual, OUT=out), \
                patch.object(pom, "fetch", side_effect=[page, MENU]), patch.object(pom, "log"), \
                patch.object(pom, "write_json") as write:
            pom.main()
        write.assert_called_once()
        return write.call_args.args[1]


class ProvisionsClosuresTest(unittest.TestCase):
    def test_holiday_events_become_dated_exceptions_and_keep_their_titles(self):
        data = refresh()
        self.assertEqual([(x["date"], x["closed"]) for x in data["special"]], [
            ("2026-12-24", True), ("2026-12-25", True), ("2027-01-01", True)])
        self.assertEqual(len(data["events"]), 4)
        self.assertIn("OPEN MIC", data["events"][-1]["title"])

    def test_partial_hours_and_unrelated_titles_do_not_mean_closed_all_day(self):
        data = refresh("EVENTS 1/1/27 CLOSED at 2 pm 1/2/27 Closed Caption Film 1/3/27 CLOSED EARLY "
                       "1/4/27 Staff party 1/5/27 Closed! 1/6/27 CLOSED 3 pm We hope you'll visit")
        self.assertEqual(data["special"], [{"date": "2027-01-05", "closed": True}])

    def test_editor_hours_win_and_duplicate_mentions_do_not_duplicate_exceptions(self):
        late = {"date": "2026-12-24", "open": "10:00", "close": "12:00"}
        data = refresh("EVENTS 12/24/26 CLOSED 12/25/26 Closed 12/25/26 CLOSED", [late])
        self.assertEqual(data["special"], [late, {"date": "2026-12-25", "closed": True}])

    def test_partial_saved_records_cannot_create_closures_or_hide_good_dates(self):
        rows = [None, {"date": "2027-02-29", "title": "Closed"}, {"title": "Closed"},
                {"date": "2027-02-28", "title": None}, {"date": "2027-03-01", "title": "Closed."}]
        self.assertEqual(pom.special_hours([], rows), [{"date": "2027-03-01", "closed": True}])

    def test_saved_closures_survive_an_outage_but_do_not_persist_after_removal(self):
        saved = [{"date": "2026-12-25", "title": "CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY"}]
        self.assertEqual(refresh(OSError("offline"), previous=saved)["special"], [{"date": "2026-12-25", "closed": True}])
        self.assertEqual(refresh("EVENTS 12/25/26 Music", previous=saved)["special"], [])


if __name__ == "__main__":
    unittest.main()
