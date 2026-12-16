"""The Kameron Marlowe, George Clinton and NC Music Hall of Fame windows cite what their daily harvesters read
(data/manual/sources.csv rows tagged with each window's id, which build the window's Sources line and About the
Data), and the README's generated sources table is in step with the registry. Offline."""
import csv
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "etl"))
import build_marlowe  # noqa: E402
import build_ncmhof  # noqa: E402
import readme_sources  # noqa: E402


def urls(widget: str) -> list[str]:
    with open(ROOT / "data" / "manual" / "sources.csv", newline="") as f:
        return [r["url"] for r in csv.DictReader(f) if widget in r["widgets"].split()]


class HometownMusicSourcesTest(unittest.TestCase):
    def cites(self, widget: str, endpoint: str):
        self.assertTrue(any(u.startswith(endpoint) for u in urls(widget)), f"{widget}: no source row for {endpoint}")

    def test_marlowe(self):
        info = json.loads((ROOT / "data" / "manual" / "marlowe.json").read_text())
        self.cites("marlowe", build_marlowe.LOOKUP)
        self.cites("marlowe", build_marlowe.FEED.format(info["youtube_channel"]))
        self.cites("marlowe", build_marlowe.SEATED.format(info["seated_artist"]))

    def test_clinton(self):
        info = json.loads((ROOT / "data" / "manual" / "clinton.json").read_text())
        self.cites("clinton", build_marlowe.LOOKUP)  # build_clinton reads Apple and YouTube with build_marlowe's helpers
        self.cites("clinton", build_marlowe.FEED.format(info["youtube_channel"]))

    def test_ncmhof(self):
        for path in ("/wp-json/wp/v2/portfolio", "/wp-json/tribe/events/v1/events", "/wp-json/wp/v2/posts", "/2009-inductees/"):
            self.cites("ncmhof", build_ncmhof.B + path)
        self.cites("ncmhof", "https://itunes.apple.com/lookup")

    def test_readme_table_in_step(self):
        self.assertIn(readme_sources.table(), (ROOT / "README.md").read_text())


if __name__ == "__main__":
    unittest.main()
