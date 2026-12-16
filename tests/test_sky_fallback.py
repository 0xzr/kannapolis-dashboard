"""Tonight's Sky when the weather or space-weather feed is down: the last reading stays only while it still holds.
Offline: every source fails, and sky.json is written to memory."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_sky  # noqa: E402


def run(old: dict) -> dict:
    """build_sky.main() over a previous sky.json, with every source down; returns the sky.json it writes."""
    wrote, saved = {}, (build_sky.OUT, build_sky.get, build_sky.write_json, build_sky.log)
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "sky.json").write_text(json.dumps(old))

        def down(url, accept="application/json"):
            raise OSError("503 Service Unavailable")
        build_sky.OUT, build_sky.get, build_sky.log = Path(d), down, lambda *a: None
        build_sky.write_json = lambda name, data: wrote.__setitem__(name, data)
        try:
            build_sky.main()
        finally:
            build_sky.OUT, build_sky.get, build_sky.write_json, build_sky.log = saved
    return wrote["sky.json"]


class SkyFallbackTest(unittest.TestCase):
    def setUp(self):
        self.now = dt.datetime.now(build_sky.ET)
        self.today = self.now.date().isoformat()
        self.yesterday = (self.now.date() - dt.timedelta(days=1)).isoformat()
        self.clouds = {"percent": 10, "label": "Clear"}

    def kp_at(self, hours):
        return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=hours)).strftime("%Y-%m-%d %H:00:00")

    def test_clouds_read_today_stay_through_an_outage(self):
        self.assertEqual(run({"date": self.today, "clouds": self.clouds, "clouds_read": self.today})["clouds"], self.clouds)

    def test_another_nights_clouds_are_dropped(self):
        self.assertIsNone(run({"date": self.yesterday, "clouds": self.clouds, "clouds_read": self.yesterday})["clouds"])
        # the sun and moon read today, the clouds not: still another night's forecast
        self.assertIsNone(run({"date": self.today, "clouds": self.clouds, "clouds_read": self.yesterday})["clouds"])

    def test_a_storm_still_ahead_stays(self):
        storm = {"kp": 8.33, "at": self.kp_at(6), "scale": "G4"}
        self.assertEqual(run({"date": self.today, "aurora": storm})["aurora"], storm)

    def test_a_storm_that_has_passed_is_dropped(self):
        storm = {"kp": 8.33, "at": self.kp_at(-30), "scale": "G4"}
        self.assertIsNone(run({"date": self.yesterday, "aurora": storm})["aurora"])


if __name__ == "__main__":
    unittest.main()
