"""Saved council recording links during an incomplete archive lookup. No external requests."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_meetings as city  # noqa: E402
import build_videos as recordings  # noqa: E402

TODAY = dt.date(2026, 12, 14)
ARCHIVE = dt.date(2026, 9, 7)
OLD = [{"section": "Previous item"}]
NEW = [{"section": "New item"}]


class RunnerDate(dt.date):
    @classmethod
    def today(cls):
        return TODAY + dt.timedelta(days=1)  # evening in NC; already tomorrow in UTC


def collect(when=ARCHIVE, previous=ARCHIVE, page=None, calendar=None):
    feed = f"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
        <entry><yt:videoId>example</yt:videoId><title>City Council - {when:%B %d, %Y}</title></entry></feed>""".encode()
    old = {"id": "example", "date": previous.isoformat(), "start": previous.isoformat() + "T14:30",
           "agenda": "agenda", "minutes": "minutes", "meeting_url": "meeting", "agenda_items": OLD}
    clock = SimpleNamespace(date=RunnerDate, datetime=dt.datetime, timedelta=dt.timedelta)
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "videos.json").write_text(json.dumps({"videos": [old]}))
        def get(path, params):
            return {"value": []} if params["$skip"] else page

        with (patch.multiple(city, get=get, kannapolis_today=lambda: TODAY, agenda_items=lambda _: NEW),
              patch.multiple(recordings, OUT=folder, get=lambda _: feed, dt=clock, council_meetings=lambda: calendar or {}),
              patch.object(recordings, "write_json") as save):
            recordings.main()
            return save.call_args.args[1]["videos"][0]


class RecordingArchiveTest(unittest.TestCase):
    def test_failed_lookup_preserves_synced_metadata_only_for_same_archived_recording(self):
        record = collect(page={})
        self.assertEqual(record["start"], "2026-09-07T14:30")
        self.assertEqual((record["agenda"], record["minutes"], record["meeting_url"]), ("agenda", "minutes", "meeting"))
        self.assertEqual(record["agenda_items"], OLD)

    def test_matching_new_archive_entry_wins_over_saved_metadata(self):
        event = {"id": 22, "eventName": "City Council", "startDateTime": "2026-09-07T16:00:00Z",
                 "publishedFiles": [{"fileId": 5, "type": "Agenda"}]}
        record = collect(page={"value": [event]})
        self.assertEqual(record["start"], "2026-09-07T16:00")
        self.assertEqual(record["agenda"], city.file_url(5))
        self.assertEqual(record["agenda_items"], NEW)

    def test_reused_recording_id_cannot_carry_another_meetings_agenda(self):
        record = collect(previous=ARCHIVE - dt.timedelta(days=1))
        self.assertIsNone(record["agenda"])
        self.assertFalse(record.get("agenda_items"))

    def test_authoritative_absence_does_not_restore_links(self):
        record = collect(page={"value": []})
        self.assertIsNone(record["agenda"])
        self.assertIsNone(record["meeting_url"])
        self.assertFalse(record.get("agenda_items"))

    def test_nearby_unmatched_calendar_entry_does_not_gain_archived_metadata(self):
        when = TODAY - dt.timedelta(days=1)
        record = collect(when, when)
        self.assertIsNone(record["agenda"])
        self.assertIsNone(record["minutes"])

    def test_refresh_tonights_agenda_even_after_utc_midnight(self):
        current = {TODAY.isoformat(): {"id": 19, "start": "2026-12-14T18:00", "agenda": {"url": "agenda"}}}
        record = collect(TODAY, TODAY, calendar=current)
        self.assertEqual(record["agenda_items"], NEW)


class RecordingHandoffTest(unittest.TestCase):
    CURRENT = [{"section": "Public Hearings", "items": ["Revised hearing"], "files": [None]}]
    SAVED = [{"section": "Public Hearings", "items": ["Previous hearing"], "files": [None]}]

    def refresh(self, first, second, *, standalone=False, replacement=False):
        import run_all

        date = TODAY.isoformat()
        event = {"id": 8, "eventName": "City Council", "startDateTime": date + "T18:00:00Z",
                 "publishedFiles": [{"fileId": 42, "type": "Agenda"}]}
        feed = b"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
            <entry><yt:videoId>example</yt:videoId><title>Council - December 14, 2026</title></entry></feed>"""

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)

            def save(name, data):
                (root / name).write_text(json.dumps(data))

            def calendar(path, params):
                self.assertEqual(path, "Events")
                return {"value": [] if params["$skip"] else [event]}

            save("videos.json", {"videos": [{"id": "example", "date": date,
                                            "agenda": city.file_url(42), "agenda_items": self.SAVED}]})
            read_calendar = recordings.council_meetings

            def recording_calendar():
                rows = read_calendar()
                if replacement:
                    rows[date]["agenda"]["url"] = city.file_url(43)
                return rows

            with (patch.multiple(city, OUT=root, get=calendar, write_json=save, kannapolis_today=lambda: TODAY),
                  patch.multiple(recordings, OUT=root, get=lambda _: feed, write_json=save,
                                 council_meetings=recording_calendar),
                  patch.object(city, "agenda_items", side_effect=[first, second]) as read):
                self.assertEqual(run_all.main(["meetings", "videos"]), 0)
                entry = json.loads((root / "meetings.json").read_text())["meetings"][0]
                if not isinstance(first, Exception):
                    self.assertIn("agenda_items", entry)
                    self.assertEqual(entry["agenda_items"], first)
                if standalone:
                    with patch.object(city, "agenda_items", return_value=second) as read:
                        self.assertEqual(run_all.main(["videos"]), 0)
                clip = json.loads((root / "videos.json").read_text())["videos"][0]
                return clip.get("agenda_items"), read.call_count

    def test_confirmed_agenda_and_withdrawal_cannot_be_undone_by_a_second_lookup_failure(self):
        for current in (self.CURRENT, None):
            with self.subTest(current=current):
                self.assertEqual(self.refresh(current, TimeoutError()), (current, 1))

    def test_an_unsuccessful_calendar_read_still_allows_the_recording_to_retry(self):
        self.assertEqual(self.refresh(TimeoutError(), self.CURRENT), (self.CURRENT, 2))

    def test_other_refreshes_do_not_reuse_a_calendar_from_an_earlier_run(self):
        self.assertEqual(self.refresh(self.CURRENT, None, standalone=True), (None, 1))

    def test_changed_agenda_file_is_read_independently(self):
        self.assertEqual(self.refresh(self.CURRENT, None, replacement=True), (None, 2))
