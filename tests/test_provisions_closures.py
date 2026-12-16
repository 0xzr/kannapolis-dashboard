"""Provisions' dated closures should reach the same hours consumed by all widgets."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import ANY, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_provisions as pom

PAGE = ("EVENTS 12/19/26 Contest 12/24/26 CLOSED 12/25/26 CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY "
        "TRIVIA CONTINUES IN 2027 We hope you'll visit")
MENU = "SANDWICH MENU & SIDES Melt — $8.49 Sandwich. Choose Your Sides Small plates Dip — $4.00 Fresh. The POM Charcuterie"


def refresh(page=PAGE, special=(), previous=(), menu=MENU, stored=None):
    with tempfile.TemporaryDirectory() as tmp:
        manual, out = Path(tmp) / "manual", Path(tmp) / "generated"
        manual.mkdir()
        out.mkdir()
        (manual / "provisions.json").write_text(json.dumps({"special": list(special)}))
        (out / "provisions.json").write_text(json.dumps({"events": list(previous), **(stored or {})}))
        shops = SimpleNamespace(ktown_for=lambda info: [])
        with patch.object(pom, "kannapolis_today", return_value=dt.date(2026, 12, 16), create=True), \
                patch.dict(sys.modules, build_shops=shops), patch.multiple(pom, MANUAL=manual, OUT=out), \
                patch.object(pom, "fetch", side_effect=[page, menu]), patch.object(pom, "log"), \
                patch.object(pom, "write_json") as write:
            pom.main()
        write.assert_called_once_with("provisions.json", ANY)
        return write.call_args.args[1]


class ProvisionsClosuresTest(unittest.TestCase):
    def test_holiday_events_become_dated_exceptions_and_keep_their_titles(self):
        data = refresh()
        self.assertEqual([(x["date"], x["closed"]) for x in data["special"]], [
            ("2026-12-24", True), ("2026-12-25", True), ("2027-01-01", True)])
        self.assertEqual(len(data["events"]), 4)
        self.assertIn("OPEN MIC", data["events"][-1]["title"])

    def test_partial_hours_and_unrelated_titles_do_not_mean_closed_all_day(self):
        data = refresh("EVENTS 1/1/27 CLOSED at 2 pm 1/2/27 Closed Caption Film 1/3/27 CLOSED EARLY "
                       "1/4/27 Staff party 1/5/27 Closed! 1/6/27 CLOSED 3 pm We hope you'll visit")
        self.assertEqual(data["special"], [{"date": "2027-01-05", "closed": True}])

    def test_editor_hours_win_and_duplicate_mentions_do_not_duplicate_exceptions(self):
        late = {"date": "2026-12-24", "open": "10:00", "close": "12:00"}
        data = refresh("EVENTS 12/24/26 CLOSED 12/25/26 Closed 12/25/26 CLOSED", [late])
        self.assertEqual(data["special"], [late, {"date": "2026-12-25", "closed": True}])

    def test_partial_saved_records_cannot_create_closures_or_hide_good_dates(self):
        rows = [None, {"date": "2027-02-29", "title": "Closed"}, {"title": "Closed"},
                {"date": "2027-02-28", "title": None}, {"date": "2027-03-01", "title": "Closed."}]
        self.assertEqual(pom.special_hours([], rows), [{"date": "2027-03-01", "closed": True}])

    def test_saved_closures_survive_an_outage_but_do_not_persist_after_removal(self):
        saved = [{"date": "2026-12-25", "title": "CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY"}]
        self.assertEqual(refresh(OSError("offline"), previous=saved)["special"], [{"date": "2026-12-25", "closed": True}])
        self.assertEqual(refresh("EVENTS 12/25/26 Music", previous=saved)["special"], [])


class ProvisionsRefreshTest(unittest.TestCase):
    def test_a_missing_or_unreadable_event_section_is_not_an_explicit_empty_calendar(self):
        saved = [{"date": "2026-12-25", "title": "Closed"}]
        for page in ["Our new home page", "EVENTS 2/31 Bad date", "EVENTS Loading..."]:
            with self.subTest(page=page):
                data = refresh(page, previous=saved)
                self.assertEqual(data["events"], saved)
                self.assertEqual(data["special"], [{"date": "2026-12-25", "closed": True}])
        data = refresh("EVENTS No upcoming events We hope you visit", previous=saved)
        self.assertEqual((data["events"], data["special"]), ([], []))

    def test_fresh_listing_replaces_the_saved_one_even_with_a_bad_neighbor(self):
        data = refresh("Upcoming Events 2/31 Bad row 12/23/26 New show 7 pm", previous=[
            {"date": "2026-12-20", "title": "Old show"}])
        self.assertEqual(data["events"], [{"date": "2026-12-23", "title": "New show", "time": "19:00"}])

    def test_leap_day_inference_cannot_abort_or_hide_neighboring_events(self):
        page = "EVENTS 12/19 Show 2/29 Film 1/4 Meet 7 pm"
        events = lambda y: [(x["date"], x["title"]) for x in pom.parse_events(page, dt.date(y, 12, 16))]
        self.assertEqual(events(2024), [("2024-12-19", "Show"), ("2025-01-04", "Meet")])
        self.assertEqual(events(2027), [("2027-12-19", "Show"), ("2028-02-29", "Film"), ("2028-01-04", "Meet")])
        self.assertEqual(pom.parse_events("EVENTS 2/29/27 Bad date", dt.date(2027, 1, 1)), [])

    def test_invalid_clock_is_not_normalized_into_a_different_time_or_a_closure(self):
        data = refresh("EVENTS 12/24/26 CLOSED 19:75 pm 12/25/26 Show 12:00 am")
        self.assertNotIn("time", data["events"][0])
        self.assertEqual(data["special"], [])
        self.assertEqual(data["events"][1]["time"], "00:00")

    def test_each_parsed_menu_section_can_refresh_independently(self):
        saved = {"sandwiches": [{"name": "Old sandwich"}], "small_plates": [{"name": "Old plate"}]}
        first = refresh(menu=MENU.split("Small plates")[0], stored=saved)
        self.assertEqual(first["small_plates"], saved["small_plates"])
        self.assertEqual(first["sandwiches"][0]["name"], "Melt")
        second = refresh(menu=MENU.split("Choose Your Sides")[1], stored=saved)
        self.assertEqual(second["sandwiches"], saved["sandwiches"])
        self.assertEqual(second["small_plates"][0]["name"], "Dip")
        empty = refresh(menu=MENU.replace("Dip — $4.00 Fresh.", "No small plates available"), stored=saved)
        self.assertEqual(empty["small_plates"], [])

    def test_price_at_end_of_section_does_not_require_a_description(self):
        menu = pom.parse_menu("SANDWICH MENU & SIDES Melt — $8.49 Choose Your Sides Small plates Dip — $4.00 The POM Charcuterie")
        self.assertEqual(menu["sandwiches"], [{"name": "Melt", "price": "$8.49", "desc": ""}])
        self.assertEqual(menu["small_plates"][0]["price"], "$4.00")

    def test_invalid_manual_hours_do_not_abort_or_mask_a_valid_holiday(self):
        morning = {"date": "2026-12-24", "open": "09:30", "close": "11:30", "label": "Holiday"}
        holiday = {"date": "2026-12-25", "closed": True}
        malformed = [None, {}, {"date": []}, {"date": "2027-02-29", "closed": True},
                     {"date": "2026-12-25"}, {"date": "2026-12-25", "closed": "no"},
                     {"date": "2026-12-25", "open": "09:00", "close": "29:00"}]
        data = refresh("EVENTS 12/24/26 CLOSED 12/25/26 CLOSED", special=[*malformed, morning])
        self.assertEqual(data["special"], [morning, holiday])
        self.assertEqual(pom.special_hours(None, [{"date": "2026-12-25", "title": "Closed"}]), [holiday])

    def test_only_explicit_full_day_qualifiers_are_treated_as_closures(self):
        def parsed(title):
            return refresh("EVENTS 12/25/26 " + title + " We hope you visit")["special"]

        for title in ["CLOSED ALL DAY", "Closed for Christmas!", "CLOSED FOR THE HOLIDAY",
                      "Closed for Christmas Day", "Closed for New Year’s Day."]:
            with self.subTest(title=title):
                self.assertEqual(parsed(title), [{"date": "2026-12-25", "closed": True}])
        for title in ["Closed all day except 2 pm", "CLOSED FOR LUNCH", "Closed for a midday break", "Closed for Christmas at noon",
                      "Closed to the public at 4 pm", "CLOSED FOR THE HOLIDAY OPEN 4 PM", "CLOSED EARLY"]:
            with self.subTest(title=title):
                self.assertEqual(parsed(title), [])


if __name__ == "__main__":
    unittest.main()
