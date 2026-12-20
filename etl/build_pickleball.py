"""Carolina Pickleball Club, 724 Chipola St (carolinapickleball.net; an Entertainment widget, Dec. 19, 2026).

The club's details are hand-kept from its own pages in data/manual/pickleball.json. The upcoming sessions are read
daily from its program pages (Beginner, Social, Competitive, Clinics): each program card (article.pb123-card) names
the program, and each of its sessions (div.pb123-session) has a name, a date and time ("Tue, Dec 22 | 6 PM - 8 PM")
and its own Register link. Its robots.txt allows these pages. The booking calendar itself (CourtReserve) asks robots
to stay out, so it is only linked. Four pages a day, 2 seconds apart; if a page can't be read, its last sessions
are kept.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

SITE = "https://carolinapickleball.net"
PAGES = {  # path: the kind of play, as the club's Programs page groups them
    "/programs/pickleball-123": "Beginner",
    "/programs/social-play": "Social",
    "/programs/competitive-play": "Competitive",
    "/programs/clinics": "Clinic",
}
MONTHS = {m: i + 1 for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])}
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
WHEN = re.compile(r"^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), ([A-Z][a-z]{2}) (\d{1,2}) \| (\d{1,2})(?::(\d\d))? ?(AM|PM) - (\d{1,2})(?::(\d\d))? ?(AM|PM)$")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def fetch(path: str) -> str:
    req = urllib.request.Request(SITE + path, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def clock(h: str, m: str | None, ap: str) -> str:
    hh = int(h) % 12 + (12 if ap == "PM" else 0)
    return f"{hh:02d}:{m or '00'}"


def day_of(dow: str, mon: str, d: int, today: dt.date) -> str | None:
    """The year isn't printed: the one (this year or next) where the weekday matches, not long past."""
    for y in (today.year, today.year + 1, today.year - 1):
        try:
            x = dt.date(y, MONTHS[mon], d)
        except ValueError:
            continue
        if DAYS[x.weekday()] == dow and x >= today - dt.timedelta(days=7):
            return x.isoformat()
    return None


def parse(page: str, kind: str, today: dt.date) -> list[dict]:
    out = []
    for card in page.split('<article class="pb123-card')[1:]:
        card = card.split("</article>")[0]
        program = re.search(r"<h3[^>]*>(.*?)</h3>", card, re.S)
        for s in card.split('<div class="pb123-session"')[1:]:
            name = re.search(r"<strong>(.*?)</strong>", s, re.S)
            when = re.search(r"<strong>.*?</strong>\s*<span>(.*?)</span>", s, re.S)
            link = re.search(r'class="pb123-session__link" href="([^"]+)"', s)
            m = WHEN.match(text(when.group(1))) if when else None
            if not (name and m):
                continue
            date = day_of(m[1], m[2], int(m[3]), today)
            if not date:
                log(f"pickleball: couldn't place {text(when.group(1))!r} on a calendar")
                continue
            out.append({"kind": kind, "program": text(program.group(1)) if program else None, "name": text(name.group(1)),
                        "date": date, "start": clock(m[4], m[5], m[6]), "end": clock(m[7], m[8], m[9]),
                        "url": html.unescape(link.group(1)) if link else None})
    return out


def main() -> None:
    info = json.loads((MANUAL / "pickleball.json").read_text())
    prev = OUT / "pickleball.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    today = dt.date.today()
    sessions: list[dict] = []
    for i, (path, kind) in enumerate(PAGES.items()):
        if i:
            time.sleep(2)
        try:
            found = parse(fetch(path), kind, today)
        except Exception as e:  # noqa: BLE001
            found = [s for s in old.get("sessions", []) if s["kind"] == kind]
            log(f"pickleball: couldn't read {path} ({e}) FAILED; keeping its last {len(found)} sessions")
        sessions += found
    sessions = sorted({(s["date"], s["start"], s["name"]): s for s in sessions if s["date"] >= today.isoformat()}.values(),
                      key=lambda s: (s["date"], s["start"]))
    log(f"pickleball: {len(sessions)} upcoming sessions" + (f", the next {sessions[0]['name']} on {sessions[0]['date']}" if sessions else ""))
    write_json("pickleball.json", {**{k: v for k, v in info.items() if not k.startswith("_")}, "sessions": sessions})


if __name__ == "__main__":
    main()
