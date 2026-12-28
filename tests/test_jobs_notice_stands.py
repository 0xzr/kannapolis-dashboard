"""An employer's "job board is down" notice (upstream 8dec5a0): the last read's notice stands only while the employer's page
can't be read. A page read without the notice means the board is back, so a scraper failure then is reported, not hidden
behind the old notice. No source requests."""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_jobs as jobs  # noqa: E402

OLD = {"notice": {"text": "Our job board is temporarily down.", "url": "https://example.org/apply", "link_text": None,
                  "page": "https://example.org/careers"}}
EMP = {"name": "Grocer", "slug": "grocer", "notice_page": "https://example.org/careers"}


class Page:
    def __init__(self, text):
        self.text = text

    def read(self):
        return self.text.encode()


class NoticeStandsTest(unittest.TestCase):
    def test_page_unreadable_keeps_the_last_notice(self):
        with mock.patch.object(jobs.urllib.request, "urlopen", side_effect=TimeoutError("timed out")):
            self.assertIsNone(jobs.site_notice(EMP))
            self.assertEqual(jobs.current_notice(EMP, OLD), OLD["notice"])

    def test_page_read_without_the_notice_drops_it(self):
        with mock.patch.object(jobs.urllib.request, "urlopen", return_value=Page("<html><p>Join our team</p></html>")):
            self.assertEqual(jobs.site_notice(EMP), {})
            self.assertIsNone(jobs.current_notice(EMP, OLD))

    def test_a_fresh_notice_wins(self):
        new = {**OLD["notice"], "text": "Applications are paused."}
        with mock.patch.object(jobs, "site_notice", return_value=new):
            self.assertEqual(jobs.current_notice(EMP, OLD), new)

    def test_no_notice_page_means_no_notice(self):
        self.assertEqual(jobs.site_notice({"name": "Plain"}), {})
        self.assertIsNone(jobs.current_notice({"name": "Plain"}, OLD))


if __name__ == "__main__":
    unittest.main()
