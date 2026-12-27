"""Road Ready Driving School, 1900 Derita Rd, Concord (roadreadync.com; a Transportation and Schools widget, Dec. 27, 2026).

The school's details and the NC license steps are hand-kept in data/manual/roadready.json. Its prices and its driver
education sessions are read daily from its public booking page on Acuity Scheduling, which its own Services & Booking
page embeds: the page carries the school's services as JSON (var BUSINESS = {...}), each with a name, price, length and
description. The "Classroom and Driving Package" ones are the sessions: one per month, in person and remote, their class
days named in the description ("Classes will be April 14, 15, 16, 17, 21, 22, 23, and 24"). Acuity's robots.txt allows
this page; roadreadync.com's allows our honest User-Agent (it names AI crawlers only). One request a day; if it can't be
read, the last copy is kept.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

BOOKING = "https://app.acuityscheduling.com/schedule.php?owner=29090653"
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
SESSION_CAT = "Classroom and Driving Package"


def text(s: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def fetch() -> dict:
    req = urllib.request.Request(BOOKING, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=30) as r:
        page = r.read().decode("utf-8", "replace")
    m = re.search(r"var BUSINESS = (\{.*?\});\s*\n", page, re.S)
    if not m:
        raise ValueError("no BUSINESS data on the booking page")
    return json.loads(m.group(1))


def money(p) -> int | None:
    try:
        v = float(p)
    except (TypeError, ValueError):
        return None
    return int(v) if v == int(v) else v


def year_for(month: int, today: dt.date, named: int | None) -> int:
    if named:
        return named
    return today.year if month >= today.month - 1 else today.year + 1


def class_days(t: dict, today: dt.date) -> tuple[str | None, list[str], str | None]:
    """The month (from the session's name, which is right where a description was copied from another month), its class
    days (from the description) and the class hours sentence."""
    name, desc = text(t.get("name")), text(t.get("description"))
    month = next((i + 1 for i, m in enumerate(MONTHS) if re.search(rf"\b{m}\b", name)), None)
    named_year = re.search(r"\b(20\d\d)\b", name)
    days_m = re.search(r"(?:dates? for this class (?:is|are)|[Cc]lass(?:es)? will be(?: on)?)\s+(?:(" + "|".join(MONTHS) + r")\s+)?([\d ,and.]+)", desc)
    if not month and days_m and days_m.group(1):
        month = MONTHS.index(days_m.group(1)) + 1
    if not (month and days_m):
        return None, [], None
    nums = [int(x) for x in re.findall(r"\d{1,2}", days_m.group(2))]
    y = year_for(month, today, int(named_year.group(1)) if named_year else None)
    days = []
    for d in nums:
        try:
            days.append(dt.date(y, month, d).isoformat())
        except ValueError:
            pass
    return MONTHS[month - 1], sorted(set(days)), hours_of(desc, days)


DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
RANGE = re.compile(r"(\d{1,2})(?::(\d\d))?\s?(am|pm|a|p)\b\.?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d\d))?\s?(am|pm|a|p)\b", re.I)


def hours_of(desc: str, days: list[str]) -> list[dict]:
    """Class hours, short: [{"when": "Wed–Fri", "time": "5–8 PM"}, {"when": "Sat", "time": "8 AM–2 PM"}]. Two ranges
    mean weekday evenings, then Saturday (as every session so far words it); one range covers every class day."""
    def t(h, m, ap):
        return f"{int(h)}{':' + m if m else ''}", "AM" if ap.lower().startswith("a") else "PM"
    ranges = []
    for r in RANGE.finditer(desc):
        (a, ap1), (b, ap2) = t(r[1], r[2], r[3]), t(r[4], r[5], r[6])
        ranges.append(f"{a}–{b} {ap2}" if ap1 == ap2 else f"{a} {ap1}–{b} {ap2}")
    wd = sorted({dt.date.fromisoformat(d).weekday() for d in days})
    span = lambda ds: DOW[ds[0]] if len(ds) == 1 else (f"{DOW[ds[0]]}–{DOW[ds[-1]]}" if ds == list(range(ds[0], ds[-1] + 1)) else ", ".join(DOW[d] for d in ds))
    if len(ranges) >= 2 and 5 in wd:
        return [{"when": span([d for d in wd if d < 5]), "time": ranges[0]}, {"when": "Sat", "time": ranges[1]}]
    if ranges:
        return [{"when": span(wd), "time": ranges[0]}]
    return []



def main() -> None:
    info = json.loads((MANUAL / "roadready.json").read_text())
    prev = OUT / "roadready.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    today = dt.date.today()
    try:
        b = fetch()
    except Exception as e:  # noqa: BLE001
        log(f"roadready: couldn't read the booking page ({e}) FAILED; keeping the last copy")
        if old:
            write_json("roadready.json", {**{k: v for k, v in info.items() if not k.startswith("_")},
                                          **{k: old[k] for k in ("services", "sessions", "age_rule", "read") if k in old}})
        return
    types = b.get("appointmentTypes") or {}
    services, sessions = [], {}
    for cat, ts in types.items():
        for t in ts:
            if not t.get("active", True) or t.get("private"):
                continue
            name, price = text(t.get("name")), money(t.get("price"))
            if cat == SESSION_CAT:
                month, days, hours = class_days(t, today)
                if not days:
                    log(f"roadready: couldn't find the class days in {name!r}")
                    continue
                mode = "Remote" if re.search(r"remote", name, re.I) else "In person"
                key = days[0][:7]
                s = sessions.setdefault(key, {"month": month, "days": days, "hours": hours, "price": price, "modes": []})
                if mode == "In person":  # the in-person listing's days and hours win where the two differ
                    if s["days"] != days:
                        log(f"roadready: {month}'s remote and in-person class days differ; using in person's")
                    s.update(days=days, hours=hours or s["hours"])
                if mode not in s["modes"]:
                    s["modes"].append(mode)
            else:
                services.append({"name": re.sub(r"\s+", " ", name).strip(), "price": price, "minutes": t.get("duration"),
                                 "desc": text(t.get("description"))})
    upcoming = sorted((s for s in sessions.values() if s["days"][-1] >= today.isoformat()), key=lambda s: s["days"][0])
    for s in upcoming:
        s["modes"].sort(key=lambda m: m != "In person")
        s["start"], s["end"] = s["days"][0], s["days"][-1]
    age = text(b.get("description"))
    log(f"roadready: {len(services)} services, {len(upcoming)} upcoming sessions"
        + (f", the next starting {upcoming[0]['start']}" if upcoming else ""))
    if not upcoming:
        log("roadready: no upcoming driver education sessions on the booking page FAILED (check data/manual/roadready.json)")
    write_json("roadready.json", {**{k: v for k, v in info.items() if not k.startswith("_")},
                                  "services": services, "sessions": upcoming, "age_rule": age, "read": today.isoformat()})


if __name__ == "__main__":
    main()
