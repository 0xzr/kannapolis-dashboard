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

import common
from common import MANUAL, USER_AGENT, kannapolis_today, log, write_json

API = "https://cabarrus-cep.bc.sirsidynix.net/wp-json/tribe/events/v1/events"
DAYS = 28
PER_PAGE = 50
MAX_PAGES = 24  # up to 1,200 listed occurrences, even if the service omits totals
CODE = re.compile(r"\s*\((KAN|AFT|CON|HAR|MID|MTP)\)\s*$")
# Distinguish notices from ordinary titles such as "Closing Ceremony" or "A Close Look".
CLOSURE = re.compile(
    r"\b(?:CLOSED(?![\s-]+CAPTION(?:S|ING|ED)?\b)|CLOSURE|CLOS(?:ES?|ING)(?=\s+(?:AT|EARLY|FOR|TODAY|TOMORROW)\b|$))\b", re.I
)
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
    title = text(ev["title"])
    m = CODE.search(title)
    if m:
        return m.group(1)
    venue = ev.get("venue") or {}
    vid = venue.get("id") if isinstance(venue, dict) else None
    if isinstance(vid, str) and vid.isdecimal():
        vid = int(vid)
    for code, b in branches.items():
        if vid in b.get("venue_ids", []):
            return code
    # No branch suffix or venue: a notice like "KAN closes at 5 PM"
    # still applies to that branch alone, not the whole county.
    for code, branch in branches.items():
        for label in (code, branch.get("short"), branch.get("name")):
            if label and title.casefold().startswith(label.casefold() + " "):
                predicate = re.sub(r"^will (?:be )?", "", title[len(label) + 1:], flags=re.I)
                if CLOSURE.match(predicate):
                    return code
    return None


def old_notices(today: dt.date, start: dt.date) -> dict[dt.date, set[str]]:
    """Use old dates and permalinks as lookup hints, never as current closure evidence."""
    days = {}
    try:
        saved = json.loads((common.OUT / "library.json").read_text())
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        saved = None
    rows = saved.get("events") if isinstance(saved, dict) else None
    if not isinstance(rows, list):
        log("library: cannot recheck older closures because the saved calendar is unreadable")
        return {}
    for row in rows:
        if not isinstance(row, dict) or row.get("closure") is not True:
            continue
        try:
            first = dt.date.fromisoformat(row["start"][:10])
            last = dt.date.fromisoformat(row["end"][:10])
        except (KeyError, TypeError, ValueError):
            continue
        if first < start and last >= today:
            links = days.setdefault(first, set())
            if isinstance(row.get("url"), str) and row["url"]:
                links.add(row["url"])
    return days


def event_details(ev: dict) -> tuple[str, set[str], bool]:
    title = CODE.sub("", text(ev["title"]))
    cats = {html.unescape(c["name"]) for c in ev.get("categories", [])}
    # "ALL LIBRARIES CLOSED", "ALL LIBRARIES CLOSE AT 5PM": notices, not programs.
    return title, cats, bool(CLOSURE.search(title)) and not cats - {"Special Events"}


def calendar_range(start: dt.date, end: dt.date, budget: int, *, historical: bool = False) -> tuple[list[dict], int]:
    q = urllib.parse.urlencode({"start_date": start.isoformat(), "end_date": end.isoformat(),
                                "per_page": PER_PAGE, "status": "publish"})
    url, raw = f"{API}?{q}", []
    seen, occurrences = set(), set()
    totals = {}
    while url:
        seen.add(url)
        page = get(url)
        rows = page.get("events") if isinstance(page, dict) else None
        # An old notice can be withdrawn, leaving that whole date empty.
        # Only a confirmed zero on the first page establishes that.
        if historical and not raw and rows == [] and str(page.get("total")) == "0" and not page.get("next_rest_url"):
            if str(page.get("total_pages", 0)) in {"0", "1"}:
                return [], 1
        if not isinstance(rows, list) or not rows:
            raise RuntimeError("library: incomplete calendar page")
        for field in ("total", "total_pages"):
            if field in page:
                count = int(page[field])
                if totals.setdefault(field, count) != count:
                    raise RuntimeError("library: calendar changed during pagination")
        for ev in rows:
            # Distinct recurring sessions can share a public URL.
            if ev.get("id") is not None:
                occurrence = (ev["id"], ev.get("start_date"))
                if occurrence in occurrences:
                    raise RuntimeError("library: repeated event during pagination")
                occurrences.add(occurrence)
            raw.append(ev)
        url = page.get("next_rest_url")
        if url:
            if url in seen:
                raise RuntimeError("library: repeated calendar page")
            if "total_pages" in totals and len(seen) >= totals["total_pages"]:
                raise RuntimeError("library: unexpected extra calendar page")
            if len(seen) >= budget:
                raise RuntimeError("library: calendar exceeds the page limit")
            time.sleep(2)  # be polite between pages
    if totals.get("total_pages", len(seen)) != len(seen) or totals.get("total", len(raw)) != len(raw):
        raise RuntimeError("library: incomplete calendar results")
    return raw, len(seen)


def calendar_events(today: dt.date) -> list[dict]:
    start = today - dt.timedelta(days=7)
    raw, pages = calendar_range(start, today + dt.timedelta(days=DAYS), MAX_PAGES)
    # Some calendars return events spanning the first day, some only
    # events starting within the range. Never publish a duplicate.
    present = {(ev.get("id", ev.get("url")), ev.get("start_date")) for ev in raw}
    for day, links in sorted(old_notices(today, start).items()):
        if pages >= MAX_PAGES:
            raise RuntimeError("library: calendar exceeds the page limit")
        time.sleep(2)
        old, count = calendar_range(day, day + dt.timedelta(days=1), MAX_PAGES - pages, historical=True)
        pages += count
        for ev in old:
            if ev.get("hide_from_listings") or ev.get("status") != "publish":
                continue
            first = ev["start_date"][:10]
            # A shifted notice can still appear on this bounded response.
            # Do not import other days' listings or duplicate the regular window.
            if first != day.isoformat() and (first >= start.isoformat() or ev.get("url") not in links):
                continue
            _, _, closure = event_details(ev)
            if not closure:
                continue
            key = ev.get("id", ev.get("url")), ev["start_date"]
            if key not in present:
                raw.append(ev)
                present.add(key)
    return raw


def main() -> None:
    info = json.loads((MANUAL / "library.json").read_text())
    branches = info["branches"]
    today = kannapolis_today()
    raw = calendar_events(today)
    events = []
    for ev in raw:
        if ev.get("hide_from_listings") or ev.get("status") != "publish":
            continue
        try:
            start = dt.datetime.fromisoformat(ev["start_date"][:16])
            end = dt.datetime.fromisoformat(ev["end_date"][:16])
        except (KeyError, TypeError, ValueError) as exc:
            raise RuntimeError("library: invalid program time") from exc
        if end < start:
            raise RuntimeError("library: program ends before it starts")
        if end.date() < today:
            continue
        title, cats, closure = event_details(ev)
        venue = ev.get("venue") if isinstance(ev.get("venue"), dict) else {}
        code = branch_of(ev, branches)
        events.append({
            "title": title,
            "branch": code,
            "venue": text(venue.get("venue", "")) if venue else "",
            "start": start.isoformat(timespec="minutes"),
            "end": end.isoformat(timespec="minutes"),
            "all_day": bool(ev.get("all_day")),
            "audience": [k for k, _, names in AUDIENCES if cats & names],
            "special": bool({"Special Events", "Special Presenter"} & cats) or bool(ev.get("featured")),
            "closure": closure,
            "summary": text(ev.get("excerpt") or ev.get("description"))[:220],
            "url": ev["url"],
        })
    events.sort(key=lambda e: (e["start"], e["title"], e["branch"] or "", e["end"], e["url"]))
    local = [e for e in events if e["branch"] in info["kannapolis_branches"]]
    if not events:
        raise RuntimeError("library: the events calendar returned no upcoming events")
    log(f"library: {len(events)} events in the next {DAYS} days, {len(local)} at Kannapolis branches "
        f"({sum(e['branch'] == 'KAN' for e in events)} KAN, {sum(e['branch'] == 'AFT' for e in events)} AFT)")
    write_json("library.json", {**info, "audiences": [{"key": k, "label": l} for k, l, _ in AUDIENCES],
                                "days": DAYS, "events": events})


if __name__ == "__main__":
    main()
