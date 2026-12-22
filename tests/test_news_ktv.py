"""Refresh news puts a new Kannapolis news video on KTV's channel 8 even when another news step failed in that run.
Offline: the step's own script under the runner's bash, with a stand-in python and a local git repo."""

import os
import subprocess
import tempfile
import unittest
from pathlib import Path

from test_workflow_push import step_script

FAKE_PYTHON = """#!/bin/sh
echo "$*" >> "$CALLS"
if [ "$2" = ktv ]; then exit "${KTV_EXIT:-0}"; fi
if [ -n "$NEW_VIDEO" ]; then echo '{"videos": [{"id": "new"}]}' > data/generated/newsvideos.json; fi
exit "${NEWS_EXIT:-0}"
"""


class NewsKtvTest(unittest.TestCase):
    def run_news(self, news_exit=0, new_video=False, ktv_exit=0):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        d = Path(tmp.name)
        bin_ = d / "bin"
        bin_.mkdir()
        (bin_ / "python").write_text(FAKE_PYTHON)
        (bin_ / "python").chmod(0o755)
        repo = d / "repo"
        (repo / "data" / "generated").mkdir(parents=True)
        (repo / "data" / "generated" / "newsvideos.json").write_text('{"videos": []}\n')
        env = {
            "PATH": f"{bin_}{os.pathsep}{os.environ['PATH']}",
            "HOME": str(d),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
            "GIT_AUTHOR_NAME": "t",
            "GIT_AUTHOR_EMAIL": "t@example.com",
            "GIT_COMMITTER_NAME": "t",
            "GIT_COMMITTER_EMAIL": "t@example.com",
            "CALLS": str(d / "calls"),
            "NEWS_EXIT": str(news_exit),
            "KTV_EXIT": str(ktv_exit),
            "NEW_VIDEO": "1" if new_video else "",
        }
        for args in (["init", "-q"], ["add", "-A"], ["commit", "-qm", "start"]):
            subprocess.run(
                ["git", *args], cwd=repo, env=env, check=True, capture_output=True
            )
        r = subprocess.run(
            [
                "bash",
                "--noprofile",
                "--norc",
                "-eo",
                "pipefail",
                "-c",
                step_script("refresh-news.yml", "Read the news"),
            ],
            cwd=repo,
            env=env,
            capture_output=True,
            text=True,
        )
        calls = (d / "calls").read_text().splitlines() if (d / "calls").exists() else []
        return r.returncode, [c.split()[1:] for c in calls]

    def test_a_new_video_reaches_ktv_even_when_another_news_step_failed(self):
        code, calls = self.run_news(news_exit=1, new_video=True)
        self.assertEqual(calls[-1], ["ktv"])
        self.assertNotEqual(
            code, 0
        )  # the failed news step still fails the run (and reaches Harvester problems)

    def test_a_new_video_reaches_ktv(self):
        code, calls = self.run_news(new_video=True)
        self.assertEqual((code, calls[-1]), (0, ["ktv"]))

    def test_no_new_video_leaves_ktv_alone(self):
        for news_exit in (0, 1):
            with self.subTest(news_exit=news_exit):
                code, calls = self.run_news(news_exit=news_exit)
                self.assertEqual(len(calls), 1)
                self.assertEqual(code != 0, news_exit != 0)

    def test_a_failed_ktv_rebuild_fails_the_run(self):
        code, calls = self.run_news(new_video=True, ktv_exit=1)
        self.assertEqual(calls[-1], ["ktv"])
        self.assertNotEqual(code, 0)


if __name__ == "__main__":
    unittest.main()
