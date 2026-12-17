"""Bid documents and addenda must not swap when a table cell is empty or moves."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_notices as notices  # noqa: E402

FIELDS = {
    "Bid #": "27-01", "Title": "Community center", "File": '<a href="/notice">Request</a>',
    "Due": "December 21, 2026 2 pm", "Addenda": '<a href="/answer">Answer</a>', "Status": "Open",
}


def table(fields, *, repeat_header=False):
    header = "<tr>" + "".join(f"<th>{name}</th>" for name in fields) + "</tr>"
    row = "<tr>" + "".join(f"<td>{value}</td>" for value in fields.values()) + "</tr>"
    return "<table>" + header + row + (header if repeat_header else "") + "</table>"


class BidDocumentTests(unittest.TestCase):
    def test_an_addendum_is_not_a_missing_bid_document(self):
        with tempfile.TemporaryDirectory() as tmp:
            page = table({**FIELDS, "File": ""})
            with (patch.multiple(notices, OUT=Path(tmp), fetch=lambda _: page, log=lambda _: None),
                  patch.object(notices, "write_json") as save):
                notices.main()
            [bid] = save.call_args.args[1]["bids"]
            self.assertIsNone(bid["document"])
            self.assertEqual(bid["addenda"], [{"label": "Answer", "url": notices.SITE + "/answer"}])

    def test_date_and_status_links_are_not_documents(self):
        fields = {**FIELDS, "File": "", "Due": '<a href="/date">December 21, 2026 2 pm</a>',
                  "Status": '<a href="/status">Open</a>'}
        [bid] = notices.bids(table(fields))
        self.assertIsNone(bid["document"])
        self.assertEqual([a["label"] for a in bid["addenda"]], ["Answer"])
        self.assertEqual(bid["due"], "2026-12-21T14:00")

    def test_title_link_and_multiple_addenda_still_work(self):
        fields = {**FIELDS, "Title": '<a href="/notice">Community center</a>', "File": "",
                  "Addenda": FIELDS["Addenda"] + '<a href="/plan">Plan</a>'}
        [bid] = notices.bids(table(fields))
        self.assertEqual(bid["document"]["url"], notices.SITE + "/notice")
        self.assertEqual([a["label"] for a in bid["addenda"]], ["Answer", "Plan"])

    def test_identified_columns_can_move_without_reclassifying_a_bid(self):
        fields = {name: FIELDS[name] for name in ("Bid #", "Title", "Addenda", "Status", "File", "Due")}
        self.assertEqual(notices.bids(table(fields)), notices.bids(table(FIELDS)))

    def test_repeated_column_header_does_not_become_a_bid(self):
        self.assertEqual(notices.bids(table(FIELDS, repeat_header=True)), notices.bids(table(FIELDS)))

    def test_file_repeated_in_title_is_not_an_addendum(self):
        page = table({**FIELDS, "Title": '<a href="/notice">Community center</a>'})
        [bid] = notices.bids(page)
        self.assertEqual([a["label"] for a in bid["addenda"]], ["Answer"])

    def test_legacy_and_title_only_layouts_preserve_separate_documents(self):
        expected = notices.bids(table(FIELDS))
        self.assertEqual(notices.bids(table(FIELDS).replace("Due</th>", "Deadline</th>")), expected)
        fields = {k: v for k, v in FIELDS.items() if k != "File"}
        fields["Title"] = '<a href="/notice">Community center</a>'
        [bid] = notices.bids(table(fields))
        self.assertEqual(bid["document"]["url"], notices.SITE + "/notice")
        self.assertEqual(bid["addenda"], expected[0]["addenda"])
