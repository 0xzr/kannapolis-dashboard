"""The Gem's listing dates, including the abbreviated months the theatre sometimes posts. Offline."""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_gem import parse_range  # noqa: E402

TODAY = dt.date(2026, 12, 16)


class GemDatesTest(unittest.TestCase):
    def test_full_month_names(self):
        self.assertEqual(parse_range("December 3-16", TODAY), ("2026-12-03", "2026-12-16"))
        self.assertEqual(parse_range("November 19 - December 2", TODAY), ("2026-11-19", "2026-12-02"))

    def test_abbreviated_months_across_the_new_year(self):
        self.assertEqual(parse_range("Dec. 17- Jan. 6", TODAY), ("2026-12-17", "2027-01-06"))
        self.assertEqual(parse_range("Jan. 9 - 22", TODAY), ("2027-01-09", "2027-01-22"))
        self.assertEqual(parse_range("Sept. 3 - Sept. 9", dt.date(2027, 8, 20)), ("2027-09-03", "2027-09-09"))

    def test_not_a_date(self):
        self.assertEqual(parse_range("Coming soon", TODAY), (None, None))
        self.assertEqual(parse_range("Ma 3-4", TODAY), (None, None))


if __name__ == "__main__":
    unittest.main()
