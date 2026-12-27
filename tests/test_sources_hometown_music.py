"""The Kameron Marlowe, George Clinton and NC Music Hall of Fame windows cite the sites their daily harvesters read
(data/manual/sources.csv rows tagged with each window's id, which build the window's Sources line and About the
Data). A row may cite the public page rather than the feed behind it (the owner's rows, Dec. 16, 2026: music.apple.com
for the iTunes Search API, the artist's own site for its Seated tour widget), so this matches by site. Offline."""
import csv
import json
import sys
import unittest
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "etl"))
import build_marlowe  # noqa: E402
import build_ncmhof  # noqa: E402


def site(url: str) -> str:
    return ".".join((urlsplit(url).hostname or "").split(".")[-2:])


def urls(widget: str) -> list[str]:
    with open(ROOT / "data" / "manual" / "sources.csv", newline="") as f:
        return [r["url"] for r in csv.DictReader(f) if widget in r["widgets"].split()]


class HometownMusicSourcesTest(unittest.TestCase):
    def cites(self, widget: str, *endpoints: str):
        """Some row for the window is on the same site as one of these (the harvester's endpoint first)."""
        have = {site(u) for u in urls(widget)}
        self.assertTrue(have & {site(e) for e in endpoints}, f"{widget}: no source row for {endpoints[0]}")

    def test_marlowe(self):
        info = json.loads((ROOT / "data" / "manual" / "marlowe.json").read_text())
        self.cites("marlowe", build_marlowe.LOOKUP)
        self.cites("marlowe", build_marlowe.FEED.format(info["youtube_channel"]))
        self.cites("marlowe", build_marlowe.SEATED.format(info["seated_artist"]), "https://www.kameronmarlowe.com/")

    def test_clinton(self):
        info = json.loads((ROOT / "data" / "manual" / "clinton.json").read_text())
        self.cites("clinton", build_marlowe.LOOKUP)  # build_clinton reads Apple and YouTube with build_marlowe's helpers
        self.cites("clinton", build_marlowe.FEED.format(info["youtube_channel"]))

    def test_ncmhof(self):
        self.cites("ncmhof", build_ncmhof.B + "/wp-json/wp/v2/portfolio")
        self.cites("ncmhof", "https://itunes.apple.com/lookup")

    def test_a_missing_site_is_caught(self):
        with self.assertRaises(AssertionError):
            self.cites("ncmhof", "https://cdn.seated.com/api/tour/x")


if __name__ == "__main__":
    unittest.main()
