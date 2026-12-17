"""A failed weekly source must expire during daily refreshes too. No source requests."""
import datetime as dt
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_jobs as jobs  # noqa: E402


MONDAY = dt.date(2026, 12, 7)
OPENING = {"title": "Bus Driver", "url": "https://example.org/original", "location": "Example", "part_time": True,
           "first_seen": "2026-12-01"}
WEEKLY = {"name": "Weekly", "slug": "weekly", "weekly": True, "scraper": "weekly.Sample"}
DAILY = {"name": "Daily", "slug": "daily", "scraper": "daily.Sample"}


def prior():
    return {"tracking_since": "2026-12-01",
            "employers": [{"slug": "weekly", "fetched": MONDAY.isoformat(), "jobs": [OPENING]}]}


def refresh(old, age, *, daily=False, only=None, fail=False):
    seen = []

    def harvest(source):
        seen.append(source)
        if fail and source == WEEKLY["scraper"]:
            raise TimeoutError()
        return [dict(OPENING, url="https://example.org/current")] if source == WEEKLY["scraper"] else []

    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "scrapers").mkdir()
        (root / "scrapers/base.py").touch()
        manual = root / "manual"
        manual.mkdir()
        (manual / "jobs.json").write_text(json.dumps({"repo": "fixture", "sectors": {}, "employers": [WEEKLY, DAILY]}))
        (root / "jobs.json").write_text(json.dumps(old))
        rules = (["weekly"], re.compile("Driver"), re.compile("Mechanic"))
        with (patch.object(sys, "path", list(sys.path)), patch.object(jobs.time, "sleep"),
              patch.multiple(jobs, KJ=root, MANUAL=manual, OUT=root, harvest=harvest, log=lambda _: None,
                             kannapolis_today=lambda: MONDAY + dt.timedelta(days=age), school_bus_rules=lambda: rules),
              patch.object(jobs, "write_json") as save):
            jobs.main(only=only, daily=daily)
            save.assert_called_once()
            return save.call_args.args[1], seen


class JobsStaleTests(unittest.TestCase):
    def test_failed_weekly_source_expires_during_daily_run_without_an_extra_request(self):
        failed, _ = refresh(prior(), 7, fail=True)
        previous = failed["employers"][0]
        self.assertTrue(previous["error"])
        self.assertEqual(previous["jobs"], [OPENING])
        for age in range(8, 14):
            failed, reads = refresh(failed, age, daily=True)
            row = failed["employers"][0]
            self.assertEqual(reads, [DAILY["scraper"]])
            self.assertEqual((row["error"], row["fetched"]), (previous["error"], previous["fetched"]))
            self.assertEqual(row["jobs"], [])
            self.assertEqual(failed["school_bus"]["districts"][0]["jobs"], [])
        recovered, _ = refresh(failed, 14)
        row = recovered["employers"][0]
        self.assertNotIn("error", row)
        self.assertEqual([j["url"] for j in row["jobs"]], ["https://example.org/current"])

    def test_selected_employer_refresh_applies_the_same_window_to_a_skipped_failed_source(self):
        failed, _ = refresh(prior(), 6, fail=True)
        for age, expected in ((7, [OPENING]), (8, [])):
            data, reads = refresh(failed, age, only=["daily"])
            self.assertEqual(reads, [DAILY["scraper"]])
            self.assertEqual(data["employers"][0]["jobs"], expected)

    def test_failed_rows_need_a_provable_last_good_date(self):
        for fetched in (None, "not available", "2026-12-17"):
            with self.subTest(fetched=fetched):
                stale = prior()
                stale["employers"][0].update(fetched=fetched, error="prior timeout")
                for options in ({"daily": True}, {"fail": True}):
                    data, _ = refresh(stale, 8, **options)
                    self.assertEqual(data["employers"][0]["jobs"], [])

    def test_unavailable_filter_cannot_keep_advertising_a_failed_employers_expired_opening(self):
        initial, _ = refresh(prior(), 0, daily=True)
        with patch.object(jobs, "school_bus", side_effect=RuntimeError("missing filter")):
            recent, _ = refresh(initial, 7, fail=True)
            expired, reads = refresh(recent, 8, daily=True)
        day7 = recent["school_bus"]["districts"][0]
        day8 = expired["school_bus"]["districts"][0]
        self.assertEqual([j["url"] for j in day7["jobs"]], [OPENING["url"]])
        self.assertEqual((day8["jobs"], expired["employers"][0]["jobs"]), ([], []))
        self.assertTrue(day7["error"] and day8["error"])
        self.assertEqual(day8["fetched"], MONDAY.isoformat())
        self.assertEqual(reads, [DAILY["scraper"]])

    def test_a_saved_filter_result_cannot_revive_a_replaced_or_reclassified_role(self):
        initial, _ = refresh(prior(), 0, daily=True)
        with patch.object(jobs, "school_bus", side_effect=RuntimeError("missing filter")):
            replaced, _ = refresh(initial, 1)
            unchanged, _ = refresh(initial, 8, daily=True)
            initial["employers"][0]["jobs"][0]["title"] = "Bus Mechanic"
            changed, _ = refresh(initial, 8, daily=True)
        self.assertEqual(unchanged["school_bus"], initial["school_bus"])
        self.assertEqual(changed["school_bus"]["districts"][0]["jobs"], [])
        self.assertEqual(replaced["school_bus"]["districts"][0]["jobs"], [])
        self.assertEqual(len(replaced["employers"][0]["jobs"]), 1)
        recovered, _ = refresh(replaced, 2)
        self.assertEqual([j["url"] for j in recovered["school_bus"]["districts"][0]["jobs"]],
                         ["https://example.org/current"])

    def test_healthy_untouched_employer_never_loses_openings_due_to_a_partial_run(self):
        data, _ = refresh(prior(), 8, daily=True)
        self.assertEqual(data["employers"][0]["jobs"], [OPENING])
