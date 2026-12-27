#!/usr/bin/env python3
"""The weekly Google Analytics report, emailed to the owner from his server on Monday mornings (kdash-ga.timer; Dec. 16,
2026: by email from the server, since the site's repository is public), and with --daily yesterday's, every morning at
7:00 (kdash-ga-daily.timer, also Dec. 16). It runs the site's own etl/ga_weekly.py, fetched
fresh from the repository each time, and sends what it writes through Gmail.

Needs, in ~/kdash/.secrets/ (chmod 600, never in the repository):
  ga-key.json  the read-only service account's key (ga-reader, a Viewer on the Analytics property)
  gsc-token.json  the owner's view-only Search Console sign-in (etl/ga_weekly.py; without it, no Google searches section)
  mail.env     MAIL_FROM=<the owner's Gmail address>, MAIL_TO=<where the report goes>, and
               GMAIL_APP_PASSWORD=<a Gmail app password: myaccount.google.com/apppasswords>

Setup, beside refresh_timer.py in ~/kdash:
  python3.13 -m venv ~/kdash/ga-venv; ~/kdash/ga-venv/bin/pip install google-analytics-data google-api-python-client
  kdash-ga.service, kdash-ga.timer, kdash-ga-daily.service and kdash-ga-daily.timer to /etc/systemd/system/;
  sudo systemctl daemon-reload && sudo systemctl enable --now kdash-ga.timer kdash-ga-daily.timer
Log: journalctl -u kdash-ga (or -u kdash-ga-daily). `--dry-run` prints the report without sending it.
"""
import html
import os
import pathlib
import re
import smtplib
import subprocess
import sys
import tempfile
import urllib.request
from email.message import EmailMessage

HOME = pathlib.Path(__file__).resolve().parent
SCRIPT = "https://raw.githubusercontent.com/bradspry/kannapolis-dashboard/main/etl/ga_weekly.py"


def env() -> dict[str, str]:
    out = {}
    for line in (HOME / ".secrets" / "mail.env").read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip()
    return out


def to_html(md: str) -> str:
    """Just enough Markdown for the report: headings, bullets, tables, bold and italic."""
    def inline(s: str) -> str:
        s = html.escape(s)
        s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
        s = re.sub(r"`(.+?)`", r"<code>\1</code>", s)
        return re.sub(r"(?<!\w)_(.+?)_(?!\w)", r"<i>\1</i>", s)
    out, table, items = [], [], []
    def flush():
        if items:
            out.append("<ul>" + "".join(f"<li>{inline(i)}</li>" for i in items) + "</ul>")
            items.clear()
        if table:
            rows = [r for r in table if not re.fullmatch(r"\|[-|\s]+\|", r)]
            cells = [[c.strip() for c in r.strip("|").split("|")] for r in rows]
            td = 'style="padding:3px 8px;border-bottom:1px solid #ddd;text-align:left"'
            out.append('<table style="border-collapse:collapse">' + "".join(
                "<tr>" + "".join(f"<{'th' if i == 0 else 'td'} {td}>{inline(c)}</{'th' if i == 0 else 'td'}>" for c in row) + "</tr>"
                for i, row in enumerate(cells)) + "</table>")
            table.clear()
    for line in md.splitlines():
        if line.startswith("|"):
            table.append(line)
            continue
        if line.startswith("- "):
            items.append(line[2:])
            continue
        flush()
        if line.startswith("#"):
            n = len(line) - len(line.lstrip("#"))
            out.append(f"<h{n + 1}>{inline(line.lstrip('# '))}</h{n + 1}>")
        elif line.strip():
            out.append(f"<p>{inline(line)}</p>")
    flush()
    return '<div style="font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:15px">' + "\n".join(out) + "</div>"


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        script = pathlib.Path(tmp, "ga_weekly.py")
        if os.environ.get("GA_WEEKLY_FILE"):  # a copy to test with, before it's on GitHub
            script.write_bytes(pathlib.Path(os.environ["GA_WEEKLY_FILE"]).read_bytes())
        else:
            with urllib.request.urlopen(SCRIPT, timeout=60) as r:
                script.write_bytes(r.read())
        report = subprocess.run([sys.executable, str(script), *[a for a in sys.argv[1:] if a == "--daily"]], capture_output=True, text=True, timeout=600,
                                env={**os.environ, "GA_KEY_FILE": str(HOME / ".secrets" / "ga-key.json"),
                                     "GSC_TOKEN_FILE": str(HOME / ".secrets" / "gsc-token.json")})
    if report.returncode:
        text = f"The weekly report failed:\n\n{report.stderr[-3000:]}"
        subject = f"Kannapolis Talk {'daily' if '--daily' in sys.argv else 'weekly'} report: failed"
    else:
        text = report.stdout
        subject = text.splitlines()[0].lstrip("# ").strip()
    if "--dry-run" in sys.argv:
        print(subject, "\n", text, sep="")
        return
    cfg = env()
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = subject, cfg["MAIL_FROM"], cfg["MAIL_TO"]
    msg.set_content(text)
    if not report.returncode:
        msg.add_alternative(to_html(text), subtype="html")
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=60) as s:
        s.starttls()
        s.login(cfg["MAIL_FROM"], cfg["GMAIL_APP_PASSWORD"])
        s.send_message(msg)
    print("sent:", subject)


if __name__ == "__main__":
    main()
