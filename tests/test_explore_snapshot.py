"""County calendar refreshes: distinguish an unreadable page from a genuine change of venue."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_explore as explore
from common import PROBLEM_RE, kannapolis_today

A, B = (f"{explore.SITE}/events/{slug}/" for slug in ("concert", "market"))
DAY = kannapolis_today()
OLD = f"{DAY}T09:00:00+00:00"
NEW = f"{DAY}T08:00:00-04:00"  # noon UTC, not earlier than OLD


def sitemap(*entries):
    urls = "".join(f"<url><loc>{url}</loc><lastmod>{stamp}</lastmod></url>" for url, stamp in entries)
    return f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>'


def page(venue=explore.VENUE, city="Kannapolis", title="Concert"):
    when = DAY + dt.timedelta(days=5)
    return (f"<span>{when:%B %d, %Y}</span><h1>{title}</h1><p>{venue}</p><p>{city}</p>"
            "<p>Admission</p><p>Free</p><p>Time</p><p>7pm - 8pm</p>")


def refresh(previous, primary, secondary, pages):
    reads, logs, files = [], [], {}
    maps = dict(zip(explore.SITEMAPS, [primary, secondary]))

    def get(path):
        if path in maps:
            return maps[path]
        reads.append(path)
        return pages[path]

    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "explore.json").write_text(json.dumps(previous))
        with patch.multiple(explore, OUT=Path(tmp), get=get, log=logs.append, write_json=files.__setitem__), \
                patch.object(explore.time, "sleep") as pause:
            explore.main()
    return files["explore.json"], files["ballpark.json"]["events"], reads, logs, pause.call_count


class CountyRefreshTest(unittest.TestCase):
    def setUp(self):
        self.old = {"events": [explore.event(A, page())], "checked": {A: [OLD, True]}}

    def test_changed_unreadable_page_is_not_a_change_of_city_and_can_recover(self):
        first, second = sitemap((A, NEW)), sitemap((B, OLD))
        for broken in ("<h1>Calendar unavailable</h1>", page("", "")):
            with self.subTest(broken=broken):
                saved, park, _, logs, _ = refresh(self.old, first, second, {A: broken, B: page("Market", title="Market")})
                self.assertEqual(park, self.old["events"])
                self.assertEqual(saved["checked"], {A: [OLD, True], B: [OLD, True]})
                self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))
                _, park, reads, _, _ = refresh(saved, first, second, {A: page(title="Concert returns")})
                self.assertEqual(reads, [A])
                self.assertEqual([e["title"] for e in park], ["Concert returns"])

    def test_event_confirmed_elsewhere_still_leaves_both_calendars(self):
        result, park, _, _, _ = refresh(self.old, sitemap((A, NEW)), sitemap((B, OLD)),
                                        {A: page("Concord Hall", "Concord"), B: page("Hall", "Concord")})
        self.assertEqual(result["events"], [])
        self.assertEqual(park, [])
        self.assertEqual(result["checked"][A], [NEW, False])

    def test_county_address_can_be_one_line_without_matching_kannapolis_highway(self):
        result, _, _, _, _ = refresh({}, sitemap((A, NEW)), sitemap((B, OLD)), {
            A: page("Hall", "100 Main Street, Kannapolis, NC 28081"),
            B: page("Market", "100 Kannapolis Highway, Concord, NC 28025")})
        self.assertEqual([e["url"] for e in result["events"]], [A])

    def test_invalid_map_is_reported_without_losing_other_pages_or_prior_checks(self):
        saved, _, reads, logs, _ = refresh(self.old, "<html>Try later</html>", sitemap((B, NEW)), {B: page("Hall")})
        self.assertEqual(reads, [B])
        self.assertEqual(saved["checked"], {A: [OLD, True], B: [NEW, True]})
        self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_overlapping_maps_read_once_at_latest_revision_in_either_order(self):
        left, right = sitemap((A, NEW)), sitemap((A, OLD), (B, NEW))
        for pair in ((left, right), (right, left)):
            with self.subTest(pair=pair):
                saved, _, reads, _, pauses = refresh({}, *pair, {A: page(), B: page("Market")})
                self.assertCountEqual(reads, [A, B])
                self.assertEqual(pauses, 1)
                self.assertEqual(saved["checked"][A], [NEW, True])
                self.assertEqual([e["url"] for e in saved["events"]], [A, B])
                self.assertEqual(refresh(saved, *pair, {})[2], [])

    def test_archive_and_stale_revisions_do_not_trigger_a_read_or_roll_back_the_marker(self):
        current = {**self.old, "checked": {A: [NEW, True]}}
        result, park, reads, logs, _ = refresh(current, sitemap((A, OLD)), sitemap((explore.SITE + "/events/", NEW)), {})
        self.assertFalse(reads)
        self.assertFalse(any(PROBLEM_RE.search(msg) for msg in logs))
        self.assertEqual(result["checked"], current["checked"])
        self.assertEqual(park, current["events"])

    def test_malformed_row_cannot_discard_valid_siblings_or_previous_markers(self):
        first = sitemap((A, "unknown"), (B, NEW)).replace("<lastmod>", "<priority>1</priority><lastmod>")
        saved, _, reads, logs, _ = refresh(self.old, first, sitemap((B, OLD)), {B: page("Hall")})
        self.assertEqual(reads, [B])
        self.assertEqual(saved["checked"], {A: [OLD, True], B: [NEW, True]})
        self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_local_yesterday_cutoff_still_retires_expired_events_when_a_page_fails(self):
        end = dt.date.fromisoformat(self.old["events"][0]["end"])
        for offset in (1, 2):
            with patch.object(explore, "kannapolis_today", return_value=end + dt.timedelta(days=offset)):
                saved, park, _, _, _ = refresh(self.old, sitemap((A, NEW)), sitemap((A, NEW)), {A: "<h1>Unavailable</h1>"})
                self.assertEqual(park, self.old["events"] if offset == 1 else [])
                self.assertEqual(saved["events"], park)


if __name__ == "__main__":
    unittest.main()
