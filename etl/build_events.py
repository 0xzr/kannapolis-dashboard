"""City of Kannapolis "Upcoming Events" calendar, from its public RSS feed (no key), plus the Kannapolis events Explore
Cabarrus (the county's visitors bureau) lists that the City's calendar doesn't (build_explore.py; Brad, Dec. 5, 2026), and the
dated programs and day trips on Parks & Recreation's Programs & Events page (https://www.kannapolisnc.gov/parksprograms).

https://www.kannapolisnc.gov/DesktopModules/Events/EventRSS.aspx?mid=650&tabid=56

The feed lists every occurrence separately (a holiday light show is ~40 items), so repeats are
merged into one "series": same title, location and start time → one entry with all its dates.
Times in the feed are Kannapolis local time (EventTimeZoneId = Eastern).
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, log, write_json

FEED = "https://www.kannapolisnc.gov/DesktopModules/Events/EventRSS.aspx?mid=650&tabid=56"
CALENDAR = "https://www.kannapolisnc.gov/Community/Calendar"
UA = USER_AGENT  # the City site accepts an honest, identifying User-Agent (checked 2026-11-18)
NS = {"e": "https://www.dnnsoftware.com/dnnevents"}
MEETING_WORDS = re.compile(r"\b(council|commission|board|committee|meeting|hearing)\b", re.I)
MIN_SERIES = 3  # merge only real runs of 3+ identical events
SEASON_GAP = 93  # even quarterly events fit; don't stretch this winter's run into next winter


def is_meeting(o: dict) -> bool:
    """Public meetings are never merged: each one has its own agenda and decisions."""
    return o["category"] == "Meetings" or bool(MEETING_WORDS.search(o["title"]))
TITLE_DATE = re.compile(r"\s+-\s+\d{1,2}/\d{1,2}/\d{4}(\s+\d{1,2}:\d{2}\s*[AP]M)?\s*$")


def fetch(retries: int = 3) -> bytes:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            with urllib.request.urlopen(urllib.request.Request(FEED, headers={"User-Agent": UA}), timeout=30) as r:
                return r.read()
        except Exception as e:
            last = e
    raise RuntimeError(f"Events feed fetch failed: {last}")


def occurrences(xml: bytes) -> list[dict]:
    out, skipped = [], 0
    for it in ET.fromstring(xml).iter("item"):
        g = lambda tag: (it.findtext(tag, namespaces=NS) or "").strip()  # noqa: E731
        begin = g("e:EventTimeBegin")
        title = TITLE_DATE.sub("", g("title")).strip()
        try:
            start = dt.datetime.strptime(begin, "%Y-%m-%d %H:%M:%S")
        except ValueError:
            skipped += 1
            continue
        if not title:
            skipped += 1
            continue
        length = g("e:Duration")
        duration = int(length) if length.isdecimal() else None
        out.append({
            "title": title,
            "category": g("e:Category") or None,
            "location": g("e:LocationName") or None,
            "start": start,
            "duration_min": duration or None,
            "all_day": g("e:AllDayEvent").lower() == "true",
            "canceled": g("e:Cancelled").lower() == "true",
            "url": g("link") or CALENDAR,
        })
    if skipped:
        log(f"events: couldn't read {skipped} City entries; retaining the valid ones")
    return out


def fmt_day(d: dt.date) -> str:
    return f"{d:%b} {d.day}"


def except_text(missing: list[dt.date]) -> str:
    """[Nov 26, Dec 24, Dec 25] -> 'Nov 26, Dec 24–25'."""
    runs: list[list[dt.date]] = []
    for d in missing:
        if runs and (d - runs[-1][-1]).days == 1:
            runs[-1].append(d)
        else:
            runs.append([d])
    parts = []
    for r in runs:
        if len(r) == 1:
            parts.append(fmt_day(r[0]))
        elif r[0].month == r[-1].month:
            parts.append(f"{fmt_day(r[0])}–{r[-1].day}")
        else:
            parts.append(f"{fmt_day(r[0])}–{fmt_day(r[-1])}")
    return ", ".join(parts)


def summarize(dates: list[dt.date], evening: bool) -> str:
    """Plain-language recurrence: 'Nightly, Nov 18 – Dec 30 (not Nov 26, Dec 24–25)'."""
    first, last = dates[0], dates[-1]
    span = f"{fmt_day(first)} – {fmt_day(last)}"
    gaps = [(b - a).days for a, b in zip(dates, dates[1:])]
    if all(g == 7 for g in gaps):
        return f"Every {first:%A}, {span}"
    days = (last - first).days + 1
    if days - len(dates) <= max(3, days // 8):  # (almost) every day
        scheduled = set(dates)
        missing = [d for i in range(days) if (d := first + dt.timedelta(days=i)) not in scheduled]
        word = "Nightly" if evening else "Daily"
        return f"{word}, {span}" + (f" (not {except_text(missing)})" if missing else "")
    return f"{len(dates)} dates, {span}"


STOP = {"the", "a", "an", "of", "and", "at", "in", "on", "with", "kannapolis", "presented", "by", "presents", "2026", "2027"}


def words(t: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", t.lower())) - STOP


def explore_events(city: list[dict], holiday: dict | None = None) -> list[dict]:
    """Kannapolis events from Explore Cabarrus (build_explore.py, which runs first), as this calendar's entries, tagged
    `source: "explore"`. One the City lists too (a City event on the same day whose title shares most of its words:
    "Kannapolis Christmas Parade" and "Christmas Parade") is left to the City's listing."""
    path = OUT / "explore.json"
    if not path.exists():
        return []
    # Compare against every City listing, including canceled dates. A second
    # listing must not silently reopen a City event the City has called off.
    dates_by_title = {}
    for c in city:
        dates_by_title.setdefault(c["title"], set()).update(c["dates"])
    city_words = [(dates, words(title)) for title, dates in dates_by_title.items()]

    # A county calendar can still list a holiday closure missing from the RSS.
    # Match the park's name as well as the show's, not unrelated holiday events.
    holiday = holiday or {}
    place = holiday.get("place")
    park = place.split(",")[0].strip().casefold() if isinstance(place, str) else ""
    shut = {d for d in holiday.get("closed") or [] if isinstance(d, str)}
    shut.update(c["date"] for c in holiday.get("weather_closed") or []
                if isinstance(c, dict) and isinstance(c.get("date"), str))

    def optional_text(value):
        return value.strip() if isinstance(value, str) and value.strip() else None

    out = []
    for e in json.loads(path.read_text()).get("events", []):
        try:
            start, end = dt.date.fromisoformat(e["start"]), dt.date.fromisoformat(e["end"])
            if end < start or not all(isinstance(e.get(k), str) and e[k].strip() for k in ("title", "url")):
                raise ValueError
            opening = dt.time.fromisoformat(e["from"]) if e.get("from") else None
            closing = dt.time.fromisoformat(e["to"]) if e.get("to") else None
        except (KeyError, TypeError, ValueError):
            log("events: couldn't read a county calendar entry; keeping the other dates")
            continue

        dur = None
        overnight = False
        if opening and closing:
            a, b = (x.hour * 60 + x.minute for x in (opening, closing))
            # An evening that runs past midnight is not a second event the next evening.
            # A single printed date gives the county parser start == end.
            # The earlier closing clock then belongs to the next morning.
            if end == start and b < a and start < dt.date.max:
                end += dt.timedelta(days=1)
            overnight = (end - start).days == 1 and b < a
            dur = (1440 + b - a) if overnight else (b - a if b > a else None)
        n = 1 if overnight else min((end - start).days, 90) + 1
        dates = [start + dt.timedelta(days=k) for k in range(n)]
        iso = [d.isoformat() for d in dates]
        w = words(e["title"])
        # A City date takes priority, not the rest of the county's run.
        covered = set()
        for ds, other in city_words:
            if w and other and not ds.isdisjoint(iso) and len(w & other) / min(len(w), len(other)) >= 0.6:
                covered.update(ds)
        venue = optional_text(e.get("venue"))
        if park and venue and venue.casefold() == park and w in (
                {"celebration", "lights"}, {"celebration", "lights", "winterland", "express"}):
            covered.update(shut)
        if covered:
            dates = [d for d in dates if d.isoformat() not in covered]
            if not dates:
                continue
            if len(dates) < n:  # a single overnight start is kept whole or skipped above
                start, end = dates[0], dates[-1]
                iso = [d.isoformat() for d in dates]
        clock = opening.strftime("%H:%M") if opening else None
        first = clock or "00:00"
        last = closing.strftime("%H:%M") if overnight else first
        ev = {"title": e["title"], "category": "Events", "location": venue, "time": clock, "duration_min": dur,
              "start": f"{start}T{first}", "end": f"{end}T{last}",
              "dates": iso, "count": len(dates), "canceled": False, "url": e["url"], "source": "explore",
              "admission": optional_text(e.get("admission"))}
        if len(dates) > 1:
            ev["recurrence"] = summarize(dates, evening=first >= "17:00")
        out.append(ev)
    return out


PROGRAMS = "https://www.kannapolisnc.gov/parksprograms"
MONTH_DATE = re.compile(r"\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s*(\d{4})\b")
CLOCK = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M\.?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M", re.I)


def _text(fragment: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def _mins(hh: str, mm: str | None, ap: str) -> int:
    return (int(hh) % 12 + (12 if ap.upper() == "P" else 0)) * 60 + int(mm or 0)


def parks_programs(city: list[dict], today: dt.date) -> list[dict]:
    """Dated programs and day trips from Parks & Recreation's Programs & Events page (Brad, Dec. 19, 2026: "make sure
    you have this event source"), which lists some the City's calendar feed doesn't: the adult day trips (a table:
    trip, date, register link, 'SOLD OUT' when full) and each program under an h3 with a date line. Tagged
    `source: "parks"`; one the calendar already has (same day, most title words shared) is left to the calendar."""
    req = urllib.request.Request(PROGRAMS, headers={"User-Agent": UA})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    found = []
    # the day-trip table: one row per trip
    for row in re.findall(r"<tr>(.*?)</tr>", page, re.S):
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if len(cells) < 2 or not (m := MONTH_DATE.search(_text(cells[1]))):
            continue
        title = _text(cells[0])
        link = re.search(r'href="([^"]+)"', cells[2] if len(cells) > 2 else "")
        found.append({"title": "Day trip: " + re.sub(r"\s*SOLD OUT\s*", " ", title, flags=re.I).strip(), "sold_out": "SOLD OUT" in title.upper(),
                      "date": m, "time": None, "category": "Day Trips", "location": "Day trip from Kannapolis",
                      "url": html.unescape(link.group(1)) if link else PROGRAMS})
    # programs: an h3, then paragraphs up to the next h3; kept only when one of them is a date
    for title, body in re.findall(r"<h3>(.*?)</h3>(.*?)(?=<h3>|</div>)", page, re.S):
        text = _text(body)
        if not (m := MONTH_DATE.search(text)):
            continue
        c = CLOCK.search(text)
        link = re.search(r'href="(https://anc\.apm\.activecommunities\.com[^"]+)"', body)
        loc = re.search(r"\bat the ([A-Z][A-Za-z.' ]+?(?:Center|Park|Theatre|Hall))\b", text)
        found.append({"title": _text(title), "sold_out": "SOLD OUT" in text.upper(), "date": m,
                      "time": (_mins(c.group(1), c.group(2), c.group(3)), _mins(c.group(4), c.group(5), c.group(6))) if c else None,
                      "category": "Programs", "location": loc.group(1) if loc else None,
                      "url": html.unescape(link.group(1)) if link else PROGRAMS})
    out = []
    for f in found:
        m = f["date"]
        day = dt.datetime.strptime(f"{m.group(1)} {m.group(2)} {m.group(3)}", "%B %d %Y").date()
        if day < today:
            continue
        w = words(f["title"])
        if any(day.isoformat() in c["dates"] and w and len(w & words(c["title"])) / min(len(w), len(words(c["title"])) or 1) >= 0.5 for c in city):
            continue
        hhmm = f"{f['time'][0] // 60:02d}:{f['time'][0] % 60:02d}" if f["time"] else None
        out.append({"title": f["title"], "category": f["category"], "location": f["location"], "time": hhmm,
                    "duration_min": (f["time"][1] - f["time"][0]) if f["time"] and f["time"][1] > f["time"][0] else None,
                    "start": f"{day.isoformat()}T{hhmm or '00:00'}", "end": f"{day.isoformat()}T{hhmm or '00:00'}",
                    "dates": [day.isoformat()], "count": 1, "canceled": False, "url": f["url"], "source": "parks",
                    "sold_out": f["sold_out"]})
    return out


RUN = "https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Run-Kannapolis"
RACE = re.compile(r"^(.+?)\s+-\s+(.+?)\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})$")


def roster(url: str) -> dict[str, dict]:
    """A Race Roster series page (the sign-up the City links; robots.txt keeps bots off only sign-up and sign-in pages):
    each race's name, full date, prices (5K, fun run...) and whether sign-up is open, keyed by ISO date."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    races = {}
    for block in page.split('class="registration-fees__pricing-container"')[1:]:
        name = re.search(r'<h4[^>]*>(.*?)(?:<span|</h4>)', block, re.S)
        status = re.search(r'<span class="label[^"]*">(.*?)</span>', block.split("</h4>")[0], re.S)
        when = re.search(r"Event date:</strong>\s*\w+,\s*(\w+ \d{1,2}, \d{4})", block)
        if not (name and when):
            continue
        day = dt.datetime.strptime(when.group(1), "%B %d, %Y").date()
        prices = [(_text(n), _text(v)) for n, v in re.findall(r"<h5[^>]*>(.*?)</h5>\s*<div[^>]*>(.*?)</div>", block, re.S)]
        races[day.isoformat()] = {"name": _text(name.group(1)), "status": _text(status.group(1)) if status else "Open",
                                  "prices": [f"{n} {v}" for n, v in prices if v.startswith("$")]}
    return races


def run_kannapolis(city: list[dict], today: dt.date) -> list[dict]:
    """The Run Kannapolis 5K series (Brad, Dec. 19, 2026: "keep an eye out here for next years run events"), from its
    City page (under a "<year> Run Kannapolis Series" heading, a table: "Name - Sponsor" in one cell, "Month Day" in the
    next) and the Race Roster series page it links for sign-up (Brad: "they use this site also"), which adds each
    race's year, prices and whether sign-up is open, and may list a race before the City page does. Upcoming races join
    the calendar (`source: "parks"`, category "Races"); when the next year's series is posted, its races appear on the
    next build. One the calendar already has is left to it."""
    req = urllib.request.Request(RUN, headers={"User-Agent": UA})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    head = re.search(r"(20\d\d)\s+Run Kannapolis Series", _text(page))
    if not head:
        log("events: Run Kannapolis page has no '<year> Run Kannapolis Series' line; its layout may have changed")
        return []
    year = int(head.group(1))
    signup = re.search(r'href="(https://raceroster\.com/series/[^"]+|https?://(?:www\.)?runkannapolis\.com[^"]*)"', page)
    link = html.unescape(signup.group(1)) if signup else RUN
    found: dict[str, dict] = {}
    for row in re.findall(r"<tr>(.*?)</tr>", page, re.S):
        m = RACE.match(" ".join(_text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)))
        if m:
            day = dt.datetime.strptime(f"{m.group(3)} {m.group(4)} {year}", "%B %d %Y").date().isoformat()
            found[day] = {"name": m.group(1).strip(), "sponsor": m.group(2).strip()}
    rr = {}
    if "raceroster.com/series/" in link:
        try:
            rr = roster(link)
        except Exception as e:
            log(f"events: Race Roster series page failed ({e}); the City page's races only")
    for day, r in rr.items():
        f = found.setdefault(day, {"name": r["name"], "sponsor": None})
        f.update({"status": r["status"], "prices": r["prices"]})
    out = []
    for day, f in sorted(found.items()):
        if dt.date.fromisoformat(day) < today:
            continue
        w = words(f["name"])
        if any(day in c["dates"] and w and len(w & words(c["title"])) / min(len(w), len(words(c["title"])) or 1) >= 0.5 for c in city):
            continue
        out.append({"title": f"{f['name']} (Run Kannapolis)", "category": "Races", "location": None, "time": None, "duration_min": None,
                    "start": f"{day}T00:00", "end": f"{day}T00:00", "dates": [day], "count": 1, "canceled": False, "url": link,
                    "source": "parks", "sponsor": f.get("sponsor"), "admission": ", ".join(f.get("prices") or []) or None,
                    "sold_out": False, "signup": f.get("status")})
    log(f"events: Run Kannapolis {year} series ({len(found)} races, {len(rr)} on Race Roster), {len(out)} upcoming")
    return out


def main() -> None:
    occ = occurrences(fetch())
    if not occ:
        raise RuntimeError("Events feed had no items; the City's feed may have changed.")
    groups: dict[tuple, list[dict]] = {}
    seen = set()
    city_listings = []
    # A shared calendar URL can describe more than one listing. Break ties
    # before grouping as well as before output so the representative is stable.
    for o in sorted(occ, key=lambda o: (o["start"], o["title"], o["url"], o["location"] or "",
                                         o["all_day"], o["canceled"], o["category"] or "",
                                         o["duration_min"] is None, o["duration_min"] or 0)):
        exact = tuple(o.items())
        if exact in seen:
            continue
        seen.add(exact)
        city_listings.append({"title": o["title"], "dates": [o["start"].date().isoformat()]})
        key = (o["title"].lower(), (o["location"] or "").lower(), o["start"].strftime("%H:%M"), o["all_day"])
        groups.setdefault(key, []).append(o)

    batches = []
    for items in groups.values():
        runs = []
        for o in items:
            if not runs or (o["start"] - runs[-1][-1]["start"]).days > SEASON_GAP:
                runs.append([])
            runs[-1].append(o)
        for run in runs:
            # Canceled dates count toward the original run length, but should
            # not classify the remaining dates as a set of public meetings.
            active = [o for o in run if not o["canceled"]]
            merge = len(run) >= MIN_SERIES and not any(is_meeting(o) for o in (active or run))
            batches.extend([run] if merge else [[o] for o in run])

    events = []
    for items in batches:
        live = [o for o in items if not o["canceled"]]
        visible = live or items
        first, last = visible[0], visible[-1]
        dates = sorted({o["start"].date() for o in live})
        ev = {
            "title": first["title"],
            "category": next((o["category"] for o in visible if o["category"]), None)
            or ("Meetings" if MEETING_WORDS.search(first["title"]) else "Events"),
            "location": next((o["location"] for o in visible if o["location"]), None),
            "time": None if first["all_day"] else first["start"].strftime("%H:%M"),
            "duration_min": first["duration_min"],
            "start": first["start"].strftime("%Y-%m-%dT%H:%M"),
            "end": last["start"].strftime("%Y-%m-%dT%H:%M"),
            "dates": [d.isoformat() for d in dates],
            "count": len(dates),
            "canceled": not live,
            "url": first["url"],
        }
        if len(dates) > 1:
            ev["recurrence"] = summarize(dates, evening=first["start"].hour >= 17)
        events.append(ev)
    # Nights the City closed the Celebration of Lights for weather (data/manual/parks.json holiday.weather_closed):
    # the calendar feed isn't updated for these, so take them out of the series and say why.
    holiday = json.loads((MANUAL / "parks.json").read_text()).get("holiday", {})
    closed = holiday.get("weather_closed", [])
    for ev in events:
        if closed and "celebration of lights" in ev["title"].lower():
            shut = [c for c in closed if c["date"] in ev["dates"]]
            if shut:
                closed_dates = {c["date"] for c in shut}
                ev["dates"] = [d for d in ev["dates"] if d not in closed_dates]
                ev["count"] = len(ev["dates"])
                ev["weather_closed"] = [{"date": c["date"], "why": c["why"]} for c in shut]
                ev["canceled"] = not ev["dates"]
                ev.pop("recurrence", None)
                if len(ev["dates"]) > 1:
                    ev["recurrence"] = summarize([dt.date.fromisoformat(d) for d in ev["dates"]], evening=(ev["time"] or "") >= "17:00")
    city = len(events)
    try:
        parks = parks_programs(events, dt.date.today())
    except Exception as e:  # the page is a bonus; the calendar still publishes
        log(f"events: Parks & Recreation programs page failed ({e}); left out this run")
        parks = []
    try:
        parks += run_kannapolis(events + parks, dt.date.today())
    except Exception as e:
        log(f"events: Run Kannapolis page failed ({e}); left out this run")
    events += parks
    events += explore_events(city_listings + parks, holiday)
    events.sort(key=lambda e: (e["start"], e["title"], e["url"], e.get("source", ""), e["location"] or "",
                               e["category"], e["time"] or "", e["end"], e["canceled"], e["dates"],
                               e["duration_min"] or 0, e.get("admission") or ""))
    merged = sum(1 for e in events if e["count"] > 1)
    log(f"events: {len(occ)} feed items -> {city} City events ({merged} repeating series), plus {len(parks)} from Parks & Recreation's programs page and {len(events) - city - len(parks)} from Explore Cabarrus")
    write_json("events.json", {"source": FEED, "calendar": CALENDAR, "feed_items": len(occ), "programs": PROGRAMS, "programs_count": len(parks),
                               "explore": "https://www.explorecabarrus.com/events/", "explore_count": len(events) - city - len(parks), "events": events})


if __name__ == "__main__":
    main()
