"""Saved occurrences guide the query; only the fresh calendar decides whether they still apply."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_library as lib  # noqa: E402
import common  # noqa: E402


TODAY = dt.date(2026, 12, 26)


def program(n):
    return {"id": n, "status": "publish", "title": "Story time (KAN)", "url": f"https://example.org/event/{n}",
            "start_date": "2026-12-29 11:00:00", "end_date": "2026-12-29 12:00:00"}


class LibraryHorizon(unittest.TestCase):
    def collect(self, saved, reply):
        self.writer = Mock()
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)
            (dest / "library.json").write_text(json.dumps({"events": saved}))
            with patch.object(common, "OUT", dest), patch.multiple(
                lib, time=Mock(), get=reply, kannapolis_today=lambda: TODAY, write_json=self.writer, log=Mock()
            ):
                lib.main()
        self.writer.assert_called_once()
        return self.writer.call_args.args[1]["events"]

    def test_running_closure_is_queried_at_the_source_even_after_seven_days(self):
        before = {"start": "2026-12-04T12:00", "end": "2027-01-02T12:00", "closure": True}
        current = {**program(2), "title": "KAN CLOSED", "start_date": "2026-12-04 12:00:00",
                   "end_date": "2026-12-31 15:00:00"}
        for withdrawn in (False, True):
            def feed(url):
                first = parse_qs(urlsplit(url).query)["start_date"][0]
                rows = [program(1)]
                if not withdrawn and first <= current["start_date"][:10]:
                    rows.append(current)
                return {"events": rows}

            rows = self.collect([before], feed)
            self.assertEqual([r["end"] for r in rows if r["closure"]],
                             [] if withdrawn else ["2026-12-31T15:00"])

    def test_completed_programs_and_incomplete_records_do_not_expand_the_query(self):
        rows = [None, {"closure": True}, {"start": "2026-12-01", "end": "2026-12-10", "closure": True},
                {"start": "2026-12-01", "end": "2026-12-30", "closure": False}]
        feed = Mock(return_value={"events": [program(1)]})
        self.collect(rows, feed)
        self.assertEqual(parse_qs(urlsplit(feed.call_args.args[0]).query)["start_date"], ["2026-12-19"])

    def test_unknown_page_count_has_a_budget_and_never_writes_a_truncated_calendar(self):
        def replies(limit):
            page = 0

            def feed(_):
                nonlocal page
                page += 1
                self.assertLessEqual(page, limit)
                out = {"events": [program(page)]}
                if page < limit:
                    out["next_rest_url"] = f"page{page + 1}"
                return out

            return Mock(side_effect=feed)

        # A genuine two-page calendar without totals is still readable.
        self.assertEqual(len(self.collect([], replies(2))), 2)
        with patch.object(lib, "MAX_PAGES", 2):
            changing = replies(3)
            with self.assertRaisesRegex(RuntimeError, "library:"):
                self.collect([], changing)
            self.assertEqual(changing.call_count, 2)
            self.writer.assert_not_called()
