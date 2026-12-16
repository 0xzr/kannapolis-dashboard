"""Only synthetic school-year aggregates; no student-level, directory or network information."""
import csv
import json
import sys
import unittest
from io import StringIO
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_homeless as hm  # noqa: E402


class YearlyTotals(unittest.TestCase):
    def setUp(self):
        self.lea, self.enr, self.pop, self.res = [], [], [], []
        for year in (2021, 2022):
            dates = {"school_year_start": str(year), "school_year": f"{year}-{year+1}"}
            for id_, n in (("a", 12), ("b", 7)):
                key = {**dates, "leaid": id_}
                self.lea.append(dict(key, homeless_enrolled=str(n), homeless_status="reported",
                                     children_5_17_poverty="90", saipe_poverty_rate_pct="10.2"))
                self.enr.append(dict(key, enrollment="1000"))
                self.pop.append(dict(key, pop_total="3400", pop_5_17="1100"))
            for place, count in (("Family", 15), ("Shelter", 4)):
                self.res.append(dict(dates, residence=place, residence_detail=place, students=str(count)))
        self.files = {"lea_homeless": self.lea, "lea_enrollment": self.enr,
                      "lea_population": self.pop, "state_residence": self.res}

    def src(self, repo, path):
        data = self.files[path.removeprefix(hm.P).removesuffix(".csv")]
        text = StringIO()
        writer = csv.DictWriter(text, fieldnames=list(data[0]))
        writer.writeheader()
        writer.writerows(data)
        return text.getvalue()

    def collect(self):
        cfg = {"DISTRICTS": {d: {"name": d, "short": d} for d in ("a", "b")}, "COVID_YEARS": []}
        manual = MagicMock()
        manual.__truediv__.return_value.read_text.return_value = json.dumps(
            {"liaisons": {}, "directory": None, "state": {}, "checked": None})
        with patch.object(hm, "repo_constants", return_value=cfg), patch.object(hm, "repo_file", self.src), \
                patch.object(hm, "MANUAL", manual), patch.object(hm, "log"), patch.object(hm, "write_json") as put:
            self.put = put
            hm.main()
            put.assert_called_once()
            name, out = put.call_args.args
            self.assertEqual(name, "homeless.json")
            return out

    def test_exact_repeat_rows_leave_state_total_and_rates_intact(self):
        expected = self.collect()
        self.assertEqual(expected["state"][-1]["students"], 19)
        self.assertEqual(expected["state"][-1]["per_1000_enrolled"], 9.5)
        for feed in self.files.values():
            feed.append(feed[-1].copy())
        self.assertEqual(self.collect(), expected)

    def test_distinct_details_add_to_the_same_display_group_in_either_order(self):
        self.res.append({**self.res[-1], "residence_detail": "Shelter annex", "students": "6"})
        for _ in range(2):
            state = self.collect()["state"][-1]
            self.assertEqual(state["residence"], {"Family": 15, "Shelter": 10})
            self.assertEqual(state["students"], 25)
            self.res.reverse()

    def test_missing_detail_does_not_erase_a_reported_sibling(self):
        self.res.append({**self.res[-1], "residence_detail": "Shelter annex", "students": ""})
        for _ in range(2):
            state = self.collect()["state"][-1]
            self.assertEqual(state["residence"]["Shelter"], 4)
            self.assertEqual(state["students"], 19)
            self.res.reverse()

    def test_conflicting_duplicate_totals_do_not_overwrite_saved_data(self):
        for feed, field in ((self.res, "students"), (self.enr, "enrollment"), (self.lea, "homeless_enrolled"),
                            (self.pop, "pop_5_17")):
            with self.subTest(column=field):
                feed.append({**feed[-1], field: "51"})
                try:
                    with self.assertRaises(ValueError):
                        self.collect()
                    self.put.assert_not_called()
                finally:
                    feed.pop()

    def test_an_unreported_state_year_is_not_a_zero(self):
        self.res[-1]["students"] = self.res[-2]["students"] = ""
        out = self.collect()
        self.assertIsNone(out["state"][-1]["students"])
        self.assertIsNone(out["state"][-1]["per_1000_enrolled"])
        self.assertEqual(out["state"][0]["students"], 19)

    def test_reported_zero_remains_zero_per_thousand(self):
        self.res[-1]["students"] = self.res[-2]["students"] = "0"
        state = self.collect()["state"][-1]
        self.assertEqual((state["students"], state["per_1000_enrolled"]), (0, 0))

    def test_partially_reported_categories_follow_the_existing_sum_convention(self):
        self.res[-1]["students"] = ""
        self.assertEqual(self.collect()["state"][-1]["students"], 15)

    def test_unusable_values_do_not_make_non_numeric_rates(self):
        for raw in ("NaN", "Infinity", "-1", "", "not reported"):
            with self.subTest(raw=raw):
                self.assertIsNone(hm.num(raw))
        self.assertEqual(hm.num("10.2"), 10.2)

    def test_a_missing_configured_district_does_not_write_an_unrenderable_snapshot(self):
        self.lea[:] = [r for r in self.lea if r["leaid"] != "a"]
        with self.assertRaises(ValueError):
            self.collect()
        self.put.assert_not_called()

    def test_no_usable_state_series_never_replaces_the_stored_snapshot(self):
        for y in self.res:
            y["students"] = ""
        with self.assertRaises(ValueError):
            self.collect()
        self.put.assert_not_called()


if __name__ == "__main__":
    unittest.main()
