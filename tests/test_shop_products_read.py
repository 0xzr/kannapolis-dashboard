"""Shop products fresh at least weekly (Brad, Dec. 24, 2026): the day of the last good read is kept, on Kannapolis'
clock, and a shop past seven days without one is a FAILED line for the Harvester problems issue."""

import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_shops as shops  # noqa: E402

DAY = dt.date(
    2031, 6, 15
)  # far from any real run date, so only the patched Kannapolis day can produce it


class FakeThumbs:
    def __init__(self, *a, **k):
        pass

    def get(self, image):
        return image

    def prune(self):
        pass


class ProductsRead(unittest.TestCase):
    def run_shops(self, parse, old=None):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "manual").mkdir()
            (root / "out").mkdir()
            (root / "manual" / "x.json").write_text(
                json.dumps({"name": "Shop X", "site": "https://example.org"})
            )
            if old is not None:
                (root / "out" / "x.json").write_text(json.dumps(old))
            written, logs = {}, []
            with patch.multiple(
                shops,
                PARSERS={"x": parse},
                STATIC_SNAPSHOTS=[],
                MANUAL=root / "manual",
                OUT=root / "out",
                fetch=lambda *a, **k: "<html></html>",
                Thumbs=FakeThumbs,
                ktown_for=lambda info: [],
                kannapolis_today=lambda: DAY,
                log=logs.append,
                write_json=lambda name, body: written.__setitem__(name, body),
            ):
                shops.main()
            return written["x.json"], logs

    def test_a_good_read_is_dated_on_kannapolis_day(self):
        body, logs = self.run_shops(
            lambda html, site: ([{"name": "Jam", "url": "https://example.org/jam"}], [])
        )
        self.assertEqual(body["products_read"], DAY.isoformat())
        self.assertFalse([x for x in logs if "FAILED" in x])

    def test_a_failed_read_keeps_the_last_good_day_and_flags_only_past_a_week(self):
        def broken(html, site):
            raise RuntimeError("theme changed")

        for days, flagged in [(7, False), (8, True)]:
            with self.subTest(days=days):
                last = (DAY - dt.timedelta(days=days)).isoformat()
                body, logs = self.run_shops(
                    broken,
                    {"arrivals": [{"name": "Jam"}], "notes": [], "products_read": last},
                )
                self.assertEqual(body["products_read"], last)
                self.assertEqual([a["name"] for a in body["arrivals"]], ["Jam"])  # yesterday's products stay
                failed = [x for x in logs if "FAILED" in x]
                self.assertEqual(bool(failed), flagged, logs)
                if flagged:
                    self.assertIn("for 8 days", failed[0])

    def test_an_older_snapshot_without_a_read_day_falls_back_to_its_generated_day(self):
        def broken(html, site):
            raise RuntimeError("offline")

        body, logs = self.run_shops(
            broken,
            {
                "arrivals": [],
                "notes": [],
                "generated": (DAY - dt.timedelta(days=10)).isoformat(),
            },
        )
        self.assertEqual(
            body["products_read"], (DAY - dt.timedelta(days=10)).isoformat()
        )
        self.assertTrue([x for x in logs if "FAILED to refresh for 10 days" in x])


if __name__ == "__main__":
    unittest.main()
