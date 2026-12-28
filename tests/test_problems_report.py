"""etl/report_problems.py against a stand-in for the gh command (no network): which issue and comment it writes to. Offline."""
import contextlib
import datetime as dt
import io
import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import report_problems  # noqa: E402

BOT_APP, BOT_USER = "app/github-actions", "github-actions[bot]"  # how gh and the REST API name the workflow's token


def today() -> str:
    return dt.datetime.now(ZoneInfo("America/New_York")).date().isoformat()


class FakeGitHub:
    """Answers the gh calls report_problems makes, from issues and comments held in memory."""

    def __init__(self, issues=None, comments=None):
        self.issues = issues or []        # dicts: number, title, state, body, author
        self.comments = comments or []    # dicts: id, body, user, updated_at (UTC ISO), oldest first
        self.calls = []

    def __call__(self, *args, data=None):
        self.calls.append(args)
        if args[:2] == ("issue", "list"):
            fields = args[args.index("--json") + 1].split(",")
            return json.dumps([{k: (i[k] if k != "author" else {"login": i[k], "is_bot": True}) for k in fields} for i in self.issues])
        if args[:2] == ("issue", "create"):
            self.issues.append({"number": 1, "title": args[args.index("--title") + 1], "state": "OPEN", "body": data, "author": BOT_APP})
            return "https://github.com/o/r/issues/1\n"
        if args[:2] == ("issue", "edit"):
            self.issue(args[2])["body"] = data
        elif args[:2] in (("issue", "reopen"), ("issue", "close")):
            self.issue(args[2])["state"] = "OPEN" if args[1] == "reopen" else "CLOSED"
        elif args[:2] == ("issue", "comment"):
            body = data if "--body-file" in args else args[args.index("--body") + 1]
            self.comments.append({"id": 1000 + len(self.comments), "body": body, "user": {"login": BOT_USER},
                                  "updated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")})
        elif args[0] == "api" and args[1:3] == ("-X", "PATCH"):
            cid = int(args[3].rsplit("/", 1)[-1])
            next(c for c in self.comments if c["id"] == cid)["body"] = args[5].removeprefix("body=")
        elif args[0] == "api":  # GET .../issues/N/comments?per_page=..&since=..: oldest first, one page
            q = dict(re.findall(r"[?&](\w+)=([^&]*)", args[1]))
            rows = [c for c in self.comments if c["updated_at"] >= q.get("since", "")]
            return json.dumps(rows[:int(q.get("per_page", 30))])
        return ""

    def issue(self, num):
        return next(i for i in self.issues if str(i["number"]) == str(num))

    def posted(self):
        return [a for a in self.calls if a[:2] == ("issue", "comment") or a[:3] == ("api", "-X", "PATCH")]


def run(fake, problems=(), env=None, wait=0):
    """One report_problems run with these logged problems; returns what it printed. wait=0 posts a source failure on its
    first run (most tests here are about where it's posted); WaitADayTest uses the real wait."""
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "problems.txt")
        Path(path).write_text("".join(f"{p}\n" for p in problems), encoding="utf-8")
        base = {"GITHUB_WORKFLOW": "Refresh news", "GITHUB_RUN_ID": "7", "KDASH_PROBLEMS": path, "JOB_STATUS": "success"}
        out = io.StringIO()
        with mock.patch.dict(os.environ, {**base, **(env or {})}), mock.patch.object(report_problems, "gh", fake), \
                mock.patch.object(report_problems, "WAIT_HOURS", report_problems.WAIT_HOURS if wait is None else wait), contextlib.redirect_stdout(out):
            report_problems.main()
        return out.getvalue()


def standing_issue(state, issue_state="OPEN", author=BOT_APP, number=2):
    return {"number": number, "title": "Harvester problems", "state": issue_state, "author": author,
            "body": f"table\n\n<!-- kdash-state {json.dumps(state)} -->"}


def row(ok, date="2026-12-01", count=0):
    return {"ok": ok, "date": date, "run": "https://github.com/o/r/actions/runs/1", "count": 0 if ok else count or 1}


class SameDayCommentTest(unittest.TestCase):
    def test_edits_the_days_comment_when_the_issue_has_more_than_100_comments(self):
        old = [{"id": n, "body": f"old {n}", "user": {"login": BOT_USER}, "updated_at": "2026-12-01T12:00:00Z"} for n in range(120)]
        fake = FakeGitHub([standing_issue({"Refresh news": row(True)})], old)
        run(fake, ["news: Independent Tribune couldn't read (HTTP 503)"])
        run(fake, ["news: Independent Tribune couldn't read (HTTP 503)"])
        self.assertEqual([a[:2] for a in fake.posted()], [("issue", "comment"), ("api", "-X")])
        self.assertEqual(sum(f"kdash:Refresh news:{today()}" in c["body"] for c in fake.comments), 1)


class OnlyTheBotsOwnTest(unittest.TestCase):
    def test_an_outsiders_issue_with_the_same_title_is_left_alone(self):
        fake = FakeGitHub([standing_issue({"Refresh news": row(True)}, author="someone", number=99),
                           standing_issue({"Refresh news": row(True)})])
        out = run(fake, ["news: Independent Tribune couldn't read (HTTP 503)"])
        self.assertIn("issue #2", out)
        self.assertEqual(fake.issue(99)["body"], standing_issue({"Refresh news": row(True)})["body"])
        self.assertFalse(any(a[2:3] == ("99",) for a in fake.calls))

    def test_a_damaged_status_table_still_reports(self):
        for body in ('<!-- kdash-state {"Deploy site": 1} -->', "<!-- kdash-state {oops} -->", '<!-- kdash-state {"x": []} -->'):
            with self.subTest(body=body):
                fake = FakeGitHub([{**standing_issue({}), "body": body}])
                run(fake, ["news: Independent Tribune couldn't read (HTTP 503)"])
                self.assertEqual(len(fake.posted()), 1)
                self.assertIn('"Refresh news": {"ok": false', fake.issue(2)["body"])
                self.assertNotIn("Deploy site", fake.issue(2)["body"])

    def test_someone_elses_comment_carrying_the_days_marker_is_not_edited(self):
        bait = {"id": 5, "body": f"<!-- kdash:Refresh news:{today()} -->", "user": {"login": "someone"},
                "updated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}
        fake = FakeGitHub([standing_issue({"Refresh news": row(True)})], [bait])
        run(fake, ["news: Independent Tribune couldn't read (HTTP 503)"])
        self.assertEqual([a[:2] for a in fake.posted()], [("issue", "comment")])
        self.assertEqual(fake.comments[0]["body"], bait["body"])


class CancelledRunTest(unittest.TestCase):
    def test_a_cancelled_run_leaves_a_failure_standing(self):
        state = {"Deploy site": row(False, count=1), "Refresh news": row(True)}
        fake = FakeGitHub([standing_issue(state)])
        out = run(fake, env={"GITHUB_WORKFLOW": "Deploy site", "JOB_STATUS": "cancelled"})
        self.assertIn("status unchanged", out)
        self.assertEqual(fake.issue(2)["state"], "OPEN")
        self.assertEqual(fake.posted(), [])
        self.assertIn('"Deploy site": {"ok": false', fake.issue(2)["body"])

    def test_a_cancelled_run_still_reports_what_it_logged(self):
        fake = FakeGitHub([standing_issue({"Deploy site": row(True)})])
        run(fake, ["incidents: DriveNC couldn't read (HTTP 502)"], env={"GITHUB_WORKFLOW": "Deploy site", "JOB_STATUS": "cancelled"})
        self.assertEqual(len(fake.posted()), 1)
        self.assertIn('"Deploy site": {"ok": false', fake.issue(2)["body"])


class MultiLineMessageTest(unittest.TestCase):
    def test_a_message_with_line_breaks_is_one_problem(self):
        import common
        msgs = ['jobs: City of Kannapolis: TimeoutError: Page.goto: Timeout 60000ms exceeded.\nCall log:\n  - navigating to "https://www.governmentjobs.com/careers/kannapolis", waiting until "networkidle"\n; keeping the last list',
                'jobs: Cabarrus County: TimeoutError: Page.goto: Timeout 60000ms exceeded.\nCall log:\n  - navigating to "https://www.governmentjobs.com/careers/Cabarruscounty?page=3"\n; keeping the last list']
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "problems.txt")
            with mock.patch.dict(os.environ, {"KDASH_PROBLEMS": path}), mock.patch.object(common, "PROBLEMS", msgs):
                common._save_problems()
            lines = Path(path).read_text(encoding="utf-8").splitlines()
            self.assertEqual(len(lines), 2)
            self.assertTrue(lines[0].startswith("jobs: City of Kannapolis: TimeoutError") and lines[0].endswith("; keeping the last list"))
            fake = FakeGitHub([standing_issue({})])
            with mock.patch.dict(os.environ, {"GITHUB_WORKFLOW": "Refresh jobs", "KDASH_PROBLEMS": path, "JOB_STATUS": "success"}), \
                    mock.patch.object(report_problems, "gh", fake), mock.patch.object(report_problems, "WAIT_HOURS", 0), \
                    contextlib.redirect_stdout(io.StringIO()):
                report_problems.main()
            self.assertIn("**Refresh jobs**, " + today() + ": 2 problems", fake.comments[0]["body"])


class RowPerScopeTest(unittest.TestCase):
    def state(self, fake):
        return json.loads(report_problems.STATE_RE.search(fake.issue(2)["body"]).group(1))

    def test_a_clean_daily_run_leaves_the_weekly_runs_failure(self):
        fake = FakeGitHub([standing_issue({"Deploy site": row(True)})])
        jobs = {"GITHUB_WORKFLOW": "Refresh jobs"}
        run(fake, ["jobs: City of Kannapolis: TimeoutError: Page.goto: Timeout 60000ms exceeded.; keeping the last list"], env={**jobs, "KDASH_SCOPE": "everything"})
        out = run(fake, env={**jobs, "KDASH_SCOPE": "daily"})
        self.assertNotIn("closed", out)
        self.assertEqual(fake.issue(2)["state"], "OPEN")
        state = self.state(fake)
        self.assertFalse(state["Refresh jobs: everything"]["ok"])
        self.assertTrue(state["Refresh jobs: daily"]["ok"])

    def test_the_old_single_row_gives_way_to_the_scoped_rows(self):
        fake = FakeGitHub([standing_issue({"Refresh data": row(False, count=3), "Deploy site": row(True)})])
        out = run(fake, env={"GITHUB_WORKFLOW": "Refresh data", "KDASH_SCOPE": "daily"})
        self.assertIn("closed", out)
        self.assertEqual(sorted(self.state(fake)), ["Deploy site", "Refresh data: daily"])

    def test_a_one_off_list_keeps_a_row_only_while_it_fails(self):
        fake = FakeGitHub([standing_issue({"Deploy site": row(True)})])
        data = {"GITHUB_WORKFLOW": "Refresh data", "KDASH_SCOPE": "property  zoning"}
        run(fake, ["=== property FAILED: ArcGIS request failed after 4 tries"], env=data)
        self.assertFalse(self.state(fake)["Refresh data: property zoning"]["ok"])
        out = run(fake, env=data)
        self.assertIn("closed", out)
        self.assertEqual(sorted(self.state(fake)), ["Deploy site"])

    def test_workflows_without_a_scope_keep_their_rows(self):
        fake = FakeGitHub([standing_issue({"Deploy site": row(False, count=1)})])
        run(fake, env={"GITHUB_WORKFLOW": "Deploy site"})
        self.assertEqual(self.state(fake)["Deploy site"]["ok"], True)


def with_pending(issue, pending_text):
    return {**issue, "body": issue["body"] + f"\n<!-- kdash-pending {pending_text} -->"}


def pending_of(fake, number=2):
    return report_problems.read_pending(fake.issue(number)["body"])


class WaitADayTests(unittest.TestCase):
    """Upstream 8dec5a0: a source that couldn't be read is reported once it has failed for about a day; the fork reads the
    first-failure times safely and writes them so a site's error text can't break the issue body."""
    TRIB = "news: Independent Tribune couldn't read (HTTP 503)"

    def test_a_new_source_failure_waits_and_its_first_time_is_kept(self):
        fake = FakeGitHub([standing_issue({"Refresh news": row(True), "Deploy site": row(True)}, issue_state="CLOSED")])
        out = run(fake, [self.TRIB], wait=None)
        self.assertIn("reported if still failing", out)
        self.assertEqual(fake.posted(), [])
        self.assertEqual(fake.issue(2)["state"], "CLOSED")
        self.assertEqual(list(pending_of(fake)["Refresh news"]), [report_problems.key(self.TRIB)])

    def test_a_failure_older_than_a_day_is_posted(self):
        old = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=25)).isoformat(timespec="minutes")
        issue = with_pending(standing_issue({"Refresh news": row(True)}), json.dumps({"Refresh news": {report_problems.key(self.TRIB): old}}))
        fake = FakeGitHub([issue])
        run(fake, [self.TRIB], wait=None)
        self.assertEqual(len(fake.posted()), 1)
        self.assertEqual(pending_of(fake)["Refresh news"][report_problems.key(self.TRIB)], old)

    def test_a_crashed_run_is_posted_at_once(self):
        fake = FakeGitHub([standing_issue({"Deploy site": row(True)})])
        run(fake, env={"GITHUB_WORKFLOW": "Deploy site", "JOB_STATUS": "failure"}, wait=None)
        self.assertEqual(len(fake.posted()), 1)

    def test_a_healed_failure_drops_out(self):
        fake = FakeGitHub([standing_issue({"Refresh news": row(True)})])
        run(fake, [self.TRIB], wait=None)
        run(fake, [], wait=None)
        self.assertEqual(pending_of(fake)["Refresh news"], {})

    def test_with_no_issue_yet_a_waiting_failure_is_kept_in_a_closed_issue(self):
        fake = FakeGitHub()
        run(fake, [self.TRIB], wait=None)
        self.assertEqual(fake.posted(), [])
        self.assertEqual(fake.issue(1)["state"], "CLOSED")
        self.assertIn(report_problems.key(self.TRIB), pending_of(fake, 1)["Refresh news"])

    def test_a_damaged_pending_block_still_reports(self):
        for text in ("{oops}", "[]", '{"Refresh news": 1}', '{"Refresh news": {"k": "not a time"}}', '{"Refresh news": {"k": "2026-12-01T00:00"}}',
                     '{"Refresh news": {"k": 5}}'):
            with self.subTest(text=text):
                fake = FakeGitHub([with_pending(standing_issue({"Refresh news": row(True)}), text)])
                out = run(fake, [self.TRIB, "news: a step failed before its scrapers could report"], wait=None)
                self.assertIn("reported if still failing", out)
                self.assertEqual(len(fake.posted()), 1)  # the crash line, at once
                self.assertEqual(list(pending_of(fake)["Refresh news"]), [report_problems.key(self.TRIB), report_problems.key("news: a step failed before its scrapers could report")])

    def test_error_text_cannot_end_the_hidden_comment(self):
        bait = "news: City News couldn't read: --> **look here** <img src=x> } -->"
        fake = FakeGitHub([standing_issue({"Refresh news": row(True)})])
        run(fake, [bait], wait=None)
        body = fake.issue(2)["body"]
        pend = body[body.index("<!-- kdash-pending "):]
        self.assertEqual(pend.count("-->"), 1)
        self.assertNotIn("<img", pend)
        self.assertEqual(list(pending_of(fake)["Refresh news"]), [report_problems.key(bait)])
        run(fake, [bait], wait=None)  # read back unchanged: the first time stands, it isn't restarted
        self.assertEqual(len(pending_of(fake)["Refresh news"]), 1)


if __name__ == "__main__":
    unittest.main()
