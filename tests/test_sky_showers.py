"""Tonight's Sky: each meteor shower's peak date from the AMS calendar, including one active across the new year. Offline."""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_sky import showers  # noqa: E402

# The calendar's cards as the AMS page laid them out on Dec. 16, 2026 (descriptions shortened)
CARD = """<div><span>PEAK NIGHT</span><span>{peak}</span><h3>{name}</h3><span>Active through</span><p>{active}</p>
<p>{desc}</p><span>The Moon will be</span><span>{moon}</span><span>% illuminated ·</span><span>on peak night (</span>
<span>{peak}, {year}</span><span>).</span><a>View shower details</a></div>"""
PAGE = "<html><body>" + "".join(CARD.format(**c) for c in (
    {"peak": "Dec 21–22", "name": "Ursids", "active": "December 17–26, 2026", "desc": "The Ursids are often neglected.", "moon": "89", "year": 2026},
    {"peak": "Jan 3–4", "name": "Quadrantids", "active": "December 28, 2026 to January 12, 2027",
     "desc": "Predictions for 2027 show a peak near 3:30 UT on January 4th.", "moon": "18", "year": 2027},
    {"peak": "Apr 21–22", "name": "Lyrids", "active": "April 14–30, 2027", "desc": "The Lyrids are a medium-strength shower.", "moon": "100", "year": 2027},
)) + "</body></html>"


class ShowerYearTest(unittest.TestCase):
    def peaks(self, today):
        return {s["name"]: s["peak"] for s in showers(PAGE, today)}

    def test_quadrantids_peak_in_the_new_year(self):
        for today in (dt.date(2026, 12, 16), dt.date(2026, 12, 30), dt.date(2027, 1, 2)):
            self.assertEqual(self.peaks(today)["Quadrantids"], "2027-01-03")

    def test_other_showers_unchanged(self):
        p = self.peaks(dt.date(2026, 12, 16))
        self.assertEqual(p["Ursids"], "2026-12-21")
        self.assertEqual(p["Lyrids"], "2027-04-21")


if __name__ == "__main__":
    unittest.main()
