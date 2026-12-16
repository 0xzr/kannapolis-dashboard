"""Tonight's Sky: the Space Station's orbit file is read once a day, also on days with no visible passes. Offline."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_sky  # noqa: E402


def run(old: dict, asked: list) -> dict:
    """build_sky.main() over a previous sky.json, every source down (each URL asked for is noted); returns its sky.json."""
    wrote, saved = {}, (build_sky.OUT, build_sky.get, build_sky.write_json, build_sky.log)
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "sky.json").write_text(json.dumps(old))

        def down(url, accept="application/json"):
            asked.append(url)
            raise OSError("503 Service Unavailable")
        build_sky.OUT, build_sky.get, build_sky.log = Path(d), down, lambda *a: None
        build_sky.write_json = lambda name, data: wrote.__setitem__(name, data)
        try:
            build_sky.main()
        finally:
            build_sky.OUT, build_sky.get, build_sky.write_json, build_sky.log = saved
    return wrote["sky.json"]


class OrbitOnceADayTest(unittest.TestCase):
    def test_no_passes_keeps_the_days_read(self):
        read = dt.datetime.now(build_sky.ET).isoformat(timespec="minutes")
        asked = []
        sky = run({"passes": [], "orbit_read": read}, asked)
        self.assertEqual(sky["orbit_read"], read)
        run(sky, asked)  # the next half-hourly run
        self.assertNotIn(build_sky.OEM, asked)

    def test_passes_from_before_tracks_are_read_again(self):
        later = (dt.datetime.now(build_sky.ET) + dt.timedelta(hours=5)).isoformat(timespec="seconds")
        sky = run({"passes": [{"start": later, "max": 40}], "orbit_read": dt.datetime.now(build_sky.ET).isoformat(timespec="minutes")}, [])
        self.assertEqual(sky["orbit_read"], "")


if __name__ == "__main__":
    unittest.main()
