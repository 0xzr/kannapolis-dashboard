"""Cabarrus County Public Library: upcoming events at every branch, from the library's public events
calendar (The Events Calendar for WordPress, REST API, no key), with Kannapolis's two branches
(KAN = Kannapolis Library, AFT = Library and Active Living Center at Afton Ridge) flagged.

https://cabarrus-cep.bc.sirsidynix.net/wp-json/tribe/events/v1/events
robots.txt allows everything but /wp-admin/ (checked 2026-11-20). The catalog
(cabarrus.ent.sirsi.net) disallows all robots, so the ETL never touches it: the dashboard's search
box only sends a visitor's own search there.
Branch names, addresses and links are machine-parsed into data/manual/library.json."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import MANUAL, USER_AGENT, log, write_json

API = "https://cabarrus-cep.bc.sirsidynix.net/wp-json/tribe/events/v1/events"
DAYS = 28
PER_PAGE = 50
CODE = re.compile(r"\s*\((KAN|AFT|CON|HAR|MID|MTP)\)\s*$")
# Audience, from the calendar's categories (an event can be for several).
AUDIENCES = [
    ("kids", "Kids", {"Children", "Babies (Ages 0-Walking)", "Toddlers (Walking to 3 years)", "Preschool", "Ages 3-5",
                      "Ages 4-11", "Ages 6-11", "Ages 7-11", "Ages 7-12", "Ages 8-12", "Ages 9-13", "Story Time"}),
    ("teens", "Teens", {"Teens", "Tweens", "Teen and up (12+)", "Preteen and up (10+)"}),
    ("adults", "Adults", {"Adults", "Adult Literacy", "Job and Career", "Book Club"}),
    ("family", "All ages", {"All Ages", "Family"}),
]


def get(url: str, retries: int = 5) -> dict:  # the calendar sometimes returns a one-off 500
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"{url} failed: {last}")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def branch_of(ev: dict, branches: dict) -> str | None:
    m = CODE.search(html.unescape(ev["title"]))
    if m:
        return m.group(1)
    venue = ev.get("venue") or {}
    vid = venue.get("id") if isinstance(venue, dict) else None
    for code, b in branches.items():
        if vid in b.get("venue_ids", []):
            return code
    return None


def live(today: dt.date) -> list[dict]:
    q = urllib.parse.urlencode({"start_date": today.isoformat(), "end_date": (today + dt.timedelta(days=DAYS)).isoformat(),
                                "per_page": PER_PAGE, "status": "publish"})
    url, raw = f"{API}?{q}", []
    while url:
        page = get(url)
        raw += page.get("events", [])
        url = page.get("next_rest_url")
        if url:
            time.sleep(2)  # be polite between pages
    return raw


SNAPSHOT = MANUAL / "library_events.ics"


def ics_events(path, today: dt.date) -> list[dict]:
    """Events from the library's own iCal export (its calendar's "Export Events" .ics, downloaded in a browser), in
    the same shape as the REST API's. Used when the calendar site's Cloudflare check refuses our reader (Dec. 2026):
    the file is saved by hand to data/manual/library_events.ics, like the KCS board (Brad, Dec. 20, 2026)."""
    raw = re.sub(r"\r?\n[ \t]", "", path.read_text())
    def unesc(v: str) -> str:
        return v.replace("\\n", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\").strip()
    out = []
    for block in raw.split("BEGIN:VEVENT")[1:]:
        f = {}
        for line in block.split("END:VEVENT")[0].splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                f.setdefault(k.split(";")[0], (k, unesc(v)))
        def when(key):
            k, v = f.get(key, ("", ""))
            all_day = "VALUE=DATE" in k or len(v) == 8
            d = dt.datetime.strptime(v[:15], "%Y%m%dT%H%M%S") if not all_day else dt.datetime.strptime(v[:8], "%Y%m%d")
            return d, all_day
        if "DTSTART" not in f or "SUMMARY" not in f:
            continue
        start, all_day = when("DTSTART")
        end = when("DTEND")[0] if "DTEND" in f else start
        if start.date() < today:
            continue
        loc = f.get("LOCATION", ("", ""))[1]
        out.append({"title": f["SUMMARY"][1], "start_date": start.strftime("%Y-%m-%d %H:%M:%S"), "end_date": end.strftime("%Y-%m-%d %H:%M:%S"),
                    "all_day": all_day, "status": "publish", "categories": [{"name": c} for c in f.get("CATEGORIES", ("", ""))[1].split(",") if c],
                    "venue": {"venue": loc.split(",")[0]} if loc and loc != "NC" else {}, "description": f.get("DESCRIPTION", ("", ""))[1],
                    "url": f.get("URL", ("", ""))[1]})
    return out


def main() -> None:
    info = json.loads((MANUAL / "library.json").read_text())
    branches = info["branches"]
    today = dt.date.today()
    snapshot = None
    try:
        raw = live(today)
    except Exception as e:  # the calendar site's Cloudflare check refuses automated readers (Dec. 2026)
        if not SNAPSHOT.exists():
            raise
        raw = ics_events(SNAPSHOT, today)
        snapshot = (info.get("events_snapshot") or {}).get("saved")  # a checkout's file dates are the checkout's, so the date is kept by hand
        log(f"library: the events calendar refused us ({e}); using the hand-saved calendar file ({len(raw)} upcoming events)")
    events = []
    for ev in raw:
        if ev.get("hide_from_listings") or ev.get("status") != "publish":
            continue
        cats = {html.unescape(c["name"]) for c in ev.get("categories", [])}
        venue = ev.get("venue") if isinstance(ev.get("venue"), dict) else {}
        code = branch_of(ev, branches)
        events.append({
            "title": CODE.sub("", text(ev["title"])),
            "branch": code,
            "venue": text(venue.get("venue", "")) if venue else "",
            "start": ev["start_date"][:16].replace(" ", "T"),
            "end": ev["end_date"][:16].replace(" ", "T"),
            "all_day": bool(ev.get("all_day")),
            "audience": [k for k, _, names in AUDIENCES if cats & names],
            "special": bool({"Special Events", "Special Presenter"} & cats) or bool(ev.get("featured")),
            # "ALL LIBRARIES CLOSED", "ALL LIBRARIES CLOSE AT 5PM": shown as notices, not programs.
            "closure": bool(re.search(r"\bCLOS(ED|E|ING)\b", ev["title"], re.I)) and not cats - {"Special Events"},
            "summary": text(ev.get("excerpt") or ev.get("description"))[:220],
            "url": ev["url"],
        })
    events.sort(key=lambda e: (e["start"], e["title"]))
    local = [e for e in events if e["branch"] in info["kannapolis_branches"]]
    if not events:
        raise RuntimeError("library: the events calendar returned no upcoming events")
    log(f"library: {len(events)} events in the next {DAYS} days, {len(local)} at Kannapolis branches "
        f"({sum(e['branch'] == 'KAN' for e in events)} KAN, {sum(e['branch'] == 'AFT' for e in events)} AFT)")
    write_json("library.json", {**{k: v for k, v in info.items() if k != "events_snapshot"}, "audiences": [{"key": k, "label": l} for k, l, _ in AUDIENCES],
                                "days": DAYS, "events": events, "snapshot": snapshot})


if __name__ == "__main__":
    main()
