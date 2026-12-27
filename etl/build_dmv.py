"""NCDMV near Kannapolis (a Transportation widget, Dec. 27, 2026: "we're going to need a local NCDMV widget").

The DMV offices of Cabarrus and Rowan counties within 16 miles of downtown Kannapolis, read daily from the API behind
NCDMV's own office finder (ncdot.gov/dmv/offices-services/locate-dmv-office): its search (GetSearchResults, the
finder's own request from downtown's point) gives each office's name, kind (Driver License, or Plate & Vehicle: a
License Plate Agency), address, phone, posted hours, services and notes; GetWaitTimes gives a driver license office's
average wait by hour for the day it's read, and yesterday's average wait. The finder's settings file gives the state
holidays the offices close for, and the offices whose popular times it hides. apps.ncdot.gov has no robots.txt; the
finder's own pages are allowed. The live wait-time service needs NCDMV's subscription key, so it isn't used. A
handful of requests a day, a second apart; if a read fails, the last copy is kept.
"""
from __future__ import annotations

import datetime as dt
import json
import math
import time
import urllib.request

from common import OUT, USER_AGENT, log, write_json

API = "https://apps.ncdot.gov/DMV/Locations/api/PublicSearch"
CONFIG = "https://www.ncdot.gov/dmv/offices-services/locate-dmv-office/Pages/assets/configDMVoffices.data"
FINDER = "https://www.ncdot.gov/dmv/offices-services/locate-dmv-office/Pages/dmv-offices.aspx"
HERE = (35.4874, -80.6217)  # downtown Kannapolis, the dashboard's center point
COUNTIES = {"Cabarrus", "Rowan"}
MILES = 16


def get(url: str, body: dict | None = None):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"User-Agent": USER_AGENT, "Accept": "application/json", **({"Content-Type": "application/json"} if body else {})})
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.loads(r.read().decode("utf-8", "replace"))
    return json.loads(d) if isinstance(d, str) else d  # the search answers with JSON inside a JSON string


def miles(lat: float, lon: float) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (HERE[0], HERE[1], lat, lon))
    a = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return round(3958.8 * 2 * math.asin(math.sqrt(a)), 1)


def office(x: dict, notes: dict) -> dict:
    loc = next((a for a in x.get("Addresses") or [] if (a.get("Type") or "").lower() == "location" and a.get("StreetName")), {})
    phone = next((c["Number"] for c in x.get("Contacts") or [] if (c.get("Type") or "").lower() == "phone"), None)
    kinds = [t["Type"] for t in x.get("OfficeTypes") or []]
    hours = [{"days": hh["day"], "open": hh["times"][0]["start"][:5], "close": hh["times"][0]["end"][:5]}
             for hh in x.get("OfficeHourStructure") or [] if hh.get("times")]
    addr = f"{loc.get('StreetName', '')}, {loc.get('City', '')}, NC {str(loc.get('Zip', ''))[:5]}".strip(", ")
    return {"id": x["ID"], "name": x["Name"].strip(), "kind": "license" if "license" in kinds else "plate", "kinds": kinds,
            "county": ", ".join(c["Name"] for c in x.get("Counties") or []), "address": addr, "street": loc.get("StreetName"),
            "city": loc.get("City"), "phone": phone, "hours": hours, "temp_hours": (x.get("TempHours") or "").strip() or None,
            "features": [f["Title"] for f in x.get("OfficeFeatures") or []], "notes": (x.get("Notes") or "").strip() or None,
            "message": notes.get(x["ID"]), "lat": x["Lat"], "lon": x["Long"], "miles": miles(x["Lat"], x["Long"]),
            "observes_holidays": bool(x.get("ObservesHolidays")), "queue": x.get("QFlowUnitID") or 0,
            "map": f"https://www.google.com/maps/search/?api=1&query={urllib.request.quote(x['Name'].strip() + ', ' + addr)}"}


ONLINE = "https://www.ncdot.gov/dmv/offices-services/online/Pages/default.aspx"  # NCDMV's Online Services


def online_errands() -> list[dict]:
    """The errands NCDMV's Online Services page links to (renew a license, order a driving record, renew a
    registration...): each link into its online services, once, not the logins (MyDMV, insurance companies)."""
    import html
    import re
    req = urllib.request.Request(ONLINE, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        page = r.read().decode("utf-8", "replace")
    out, seen = [], set()
    for href, text in re.findall(r'<a[^>]*href="(https://(?:payments\.ncdot\.gov|edmv[\w.-]*\.(?:ncdot\.gov|dot\.state\.nc\.us)|skiptheline\.ncdot\.gov)[^"]*)"[^>]*>(.*?)</a>', page, re.S):
        t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text))).strip()
        t = re.sub(r"[\u200b\u00a0\ufeff\ue000-\uf8ff]", " ", t).strip()  # icon-font glyphs and hidden spaces
        t = re.sub(r"^(?:info|gavel|done|accessible|directions_car)\s*", "", t)  # the icon names written before some links
        if not t or "log" in t.lower() or t in seen:
            continue
        seen.add(t)
        out.append({"title": t, "url": html.unescape(href)})
    return out


def area_roads(offices: list[dict], old: dict) -> dict:
    """The big roads (interstates, US and NC routes) around every office and downtown, for the window's little maps
    (Dec. 27, 2026: "some of those maps run out of roads"; the city's own set stops just past its limits).
    OpenStreetMap through Overpass, like City Roads; stored the same way (origin, scale, major) so the maps read it alike."""
    import urllib.parse
    from build_roads import MAJOR, OVERPASS, Q, get as overpass_get, simplify
    lats = [o["lat"] for o in offices] + [HERE[0]]
    lons = [o["lon"] for o in offices] + [HERE[1]]
    s, w, n, e = min(lats) - .06, min(lons) - .06, max(lats) + .06, max(lons) + .06
    kinds = {k: MAJOR[k] for k in ("motorway", "primary")}
    q = f'[out:json][timeout:120];way["highway"~"^({"|".join(kinds.values())})$"]({s},{w},{n},{e});out geom tags;'
    try:
        ways = json.loads(overpass_get(OVERPASS, urllib.parse.urlencode({"data": q}).encode()))["elements"]
    except Exception as ex:  # noqa: BLE001
        log(f"dmv: couldn't read the roads around the offices ({ex}); keeping the last set")
        return old.get("roads") or {}
    major: dict[str, list] = {k: [] for k in kinds}
    for wy in ways:
        hw = wy["tags"].get("highway", "")
        kind = next((k for k, v in kinds.items() if hw in v.split("|")), None)
        pts = [(g["lon"], g["lat"]) for g in wy.get("geometry", [])]
        if kind and len(pts) >= 2:
            major[kind].append([v for p in simplify(pts, 2.5e-4) for v in (round((p[0] - w) * Q), round((p[1] - s) * Q))])
    log(f"dmv: roads around the offices {', '.join(f'{k} {len(v)}' for k, v in major.items())}")
    return {"origin": [w, s], "scale": Q, "major": major}


def main() -> None:
    prev = OUT / "dmv.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    today = dt.date.today().isoformat()
    try:
        cfg = get(CONFIG)
        found = get(f"{API}/GetSearchResults", {"autoIncrement": False, "distance": MILES, "officeType": "license,plate",
                                                "searchTerm": f"{HERE[0]},{HERE[1]}", "lat": HERE[0], "lon": HERE[1]})
    except Exception as e:  # noqa: BLE001
        log(f"dmv: couldn't read NCDMV's office finder ({e}) FAILED; keeping the last copy")
        return
    notes = {m["id"]: m["Custom"] for m in cfg.get("customMessages") or []}
    hide = set(cfg.get("hidePopularTimes") or [])
    offices = sorted((office(x, notes) for x in found if any(c["Name"] in COUNTIES for c in x.get("Counties") or [])), key=lambda o: o["miles"])
    for o in offices:
        if o["kind"] != "license" or o["id"] in hide:
            continue
        time.sleep(1)
        try:
            w = get(f"{API}/GetWaitTimes/{o['id']}")
            o["waits"] = {"day": w.get("DayOfWeek"), "read": today, "yesterday": w.get("YesterdaysWaitTime"),
                          "hours": [{"hour": b["HourLabel"], "wait": b["AvgWait"]} for b in w.get("BusyData") or []]}
            if o["waits"]["day"] in ("Saturday", "Sunday"):  # offices close weekends: keep the last weekday's hours, labeled with its day
                kept = next((p.get("waits") for p in old.get("offices", []) if p["id"] == o["id"]), None)
                if kept and kept.get("day") not in ("Saturday", "Sunday"):
                    o["waits"] = kept
        except Exception as e:  # noqa: BLE001
            kept = next((p.get("waits") for p in old.get("offices", []) if p["id"] == o["id"]), None)
            log(f"dmv: couldn't read {o['name']}'s waits ({e}); keeping the last ones")
            if kept:
                o["waits"] = kept
    try:
        errands = online_errands()
    except Exception as e:  # noqa: BLE001
        errands = old.get("online") or []
        log(f"dmv: couldn't read NCDMV's Online Services page ({e}); keeping the last list")
    holidays = sorted(d for d in cfg.get("holidays") or [] if d >= today)
    log(f"dmv: {len(offices)} offices ({', '.join(o['name'] for o in offices)}); next holiday {holidays[0] if holidays else 'none listed'}")
    if not offices:
        log("dmv: no offices near Kannapolis in NCDMV's finder FAILED")
        return
    roads = area_roads(offices, old)
    write_json("dmv.json", {"roads": roads, "offices": offices, "holidays": holidays, "finder": FINDER, "read": today,
                            "online": errands,
                            "links": {"online": ONLINE,
                                      "appointments": "https://skiptheline.ncdot.gov/",  # driver license office appointments
                                      "mydmv": "https://payments.ncdot.gov/"}})  # myNCDMV


if __name__ == "__main__":
    main()
