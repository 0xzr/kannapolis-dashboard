"""A made-in-Kannapolis venue calendar, with only a mocked publisher and a temporary dataset."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_made as made
import common


def show(start, end, name="Concert"):
    return {"@type": "MusicEvent", "name": name, "startDate": start, "endDate": end}


class MakerCalendarTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / "generated"
        self.out.mkdir()
        self.path = self.out / "made.json"
        source = {"id": "venue", "name": "Local stage", "hours": [], "events_feed": "https://example.org/calendar"}
        (self.root / "made.json").write_text(json.dumps({"featured": "venue", "makers": [source]}))
        self.saved = {"id": "venue", "events": [{"name": "Earlier listing", "start": "2027-01-04T20:00"}],
                      "events_read": "2026-12-30"}

    def refresh(self, props, instant="2027-01-01T01:30:00+00:00"):
        utc = dt.datetime.fromisoformat(instant)

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return utc.astimezone(tz) if tz else utc.replace(tzinfo=None)

        class RunnerDate(dt.date):
            @classmethod
            def today(cls):
                return utc.date()

        html = '<script id="__NEXT_DATA__">' + json.dumps({"props": {"pageProps": props}}) + '</script>'
        with patch.multiple(common, ROOT=self.root, OUT=self.out, dt=SimpleNamespace(datetime=Clock), PROBLEMS=[]), \
                patch.multiple(made, MANUAL=self.root, OUT=self.out, dt=SimpleNamespace(date=RunnerDate, datetime=Clock)), \
                patch.object(made, "get", return_value=html):
            made.main()
        return json.loads(self.path.read_text())["makers"][0]

    def test_runner_midnight_is_not_midnight_at_the_stage(self):
        rows = [show("2026-12-31T20:00:00Z", "2026-12-31T22:00:00Z")]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
        self.assertEqual(maker["events_read"], "2026-12-31")
        self.assertEqual([e["start"] for e in maker["events"]], ["2026-12-31T20:00"])

    def test_a_show_crossing_the_year_is_kept_through_its_end_day(self):
        rows = [show("2026-12-31T20:00:00Z", "2027-01-01T01:00:00Z"),
                show("2026-12-31T19:00:00Z", "2026-12-31T22:00:00Z", "Earlier"),
                dict(show("2027-01-01T17:00:00Z", "2027-01-01T18:00:00Z"), eventStatus="EventCancelled")]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)}, "2027-01-01T05:15:00+00:00")
        self.assertEqual(maker["events_read"], "2027-01-01")
        self.assertEqual([(e["name"], e["end"]) for e in maker["events"]], [("Concert", "2027-01-01T01:00")])

    def test_missing_or_unreadable_bookings_do_not_relabel_the_previous_list(self):
        for props in ({}, {"bookingsJsonLdString": None}, {"bookingsJsonLdString": ""},
                      {"bookingsJsonLdString": "{}"}, {"bookingsJsonLdString": "not JSON"},
                      {"bookingsJsonLdString": "[{}]"}, {"bookingsJsonLdString": '[{"@type":"MusicEvent"}]'}):
            with self.subTest(props=props):
                self.path.write_text(json.dumps({"makers": [self.saved]}))
                maker = self.refresh(props)
                self.assertEqual(maker["events"], self.saved["events"])
                self.assertEqual(maker["events_read"], self.saved["events_read"])

    def test_incomplete_rows_do_not_block_valid_neighbors(self):
        rows = [{}, show("unknown", None), {"@type": "MusicEvent"},
                dict(show("2027-01-03T19:00:00Z", None), eventStatus=None)]
        maker = self.refresh({"bookingsJsonLdString": json.dumps(rows)})
        self.assertEqual([(e["name"], e["start"]) for e in maker["events"]], [("Concert", "2027-01-03T19:00")])

    def test_explicit_empty_calendar_clears_previous_list(self):
        self.path.write_text(json.dumps({"makers": [self.saved]}))
        maker = self.refresh({"bookingsJsonLdString": "[]"})
        self.assertEqual(maker["events"], [])
        self.assertEqual(maker["events_read"], "2026-12-31")


if __name__ == "__main__":
    unittest.main()
