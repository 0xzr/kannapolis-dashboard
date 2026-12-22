"""Kannapolis Missing: children missing from Kannapolis and the towns next door, and the local news about missing people.

Brad, Dec. 21, 2026: NCMEC is the source ("NCMEC seems like the best source"), for "Kannapolis plus the neighboring
towns"; adults come through Local Headlines. Widget title "Kannapolis Missing".
  - Children: the National Center for Missing & Exploited Children's North Carolina RSS feed, which NCMEC offers for
    anyone to subscribe to (missingkids.org/gethelpnow/search/rss; www.missingkids.org allows automated readers,
    checked Dec. 21, 2026). Each case: name, age now, the date missing, "Missing From <town>, NC", the agency to call
    and its phone, NCMEC's poster and photo. Kept when the town is Kannapolis, China Grove, Landis or Concord. A case
    NCMEC takes down leaves the widget at the next read: nothing is ever marked found.
    The photo is shown from NCMEC's own address in the visitor's browser, never fetched here (api.missingkids.org,
    where the photos are, asks automated readers to stay out).
  - Adults (and children when the news covers them): Local Headlines' stories (alerts.json, built just before this)
    about a missing person: a headline that says missing or Silver/Amber/Endangered/Ashanti Alert, and not one that says
    the person was found or the alert was canceled, or that's about a suspect ("last seen" alone caught a manhunt).
  - Alerts (Brad, Dec. 21, 2026: "yes" to state alerts): the N.C. Center for Missing Persons' active Silver, AMBER,
    Missing Endangered, Ashanti and Missing Weather Alerts (nccmp.ncshp.gov; no robots.txt rules), each page's linked
    announcements read for the name, description, last-seen place, vehicle, the officer to call and the photo (built
    into the page; a small copy saved under thumbs/). Kept when the last-seen place names one of the four towns or
    their ZIP codes, or the reporting agency is one of their police departments. An alert the Center has cancelled
    (its own "cancelled" notice names the person) is dropped. Blue Alerts are left out: a manhunt, not a missing person.
Left out on purpose: NamUs (its robots.txt allows only its home and About/Contact pages), the Kannapolis Police
Department's Facebook and X (not readable without their approval or a paid API), and community flyers.
Runs with the news every 30 minutes.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from common import OUT, USER_AGENT, log, write_json

NCCMP = "https://nccmp.ncshp.gov"
ALERT_PAGES = {"Silver": "Silver Alert", "Amber": "AMBER Alert", "MissingEndangered": "Missing Endangered Alert",
               "Ashanti": "Ashanti Alert", "MissingWeather": "Missing Weather Alert"}
ZIPS = {"28081", "28082", "28083", "28023", "28088", "28025", "28026", "28027"}  # Kannapolis, China Grove, Landis, Concord
FEED = "https://www.missingkids.org/missingkids/servlet/XmlServlet?act=rss&LanguageCountry=en_US&orgPrefix=NCMC&state=NC"
TOWNS = ["Kannapolis", "China Grove", "Landis", "Concord"]
NEWS = re.compile(r"\b(missing|silver alert|amber alert|endangered alert|ashanti alert)\b", re.I)
OVER = re.compile(r"\b(found|located|safe|cancel+ed|dead|death|body|remains|suspects?|wanted|escaped?|fugitive)\b", re.I)  # over, or a manhunt, not a missing person


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def town_name(t: str) -> str:
    t = re.sub(r"\s+", " ", t).strip()
    return next((x for x in TOWNS if x.lower() == t.lower()), t.title())


def children() -> list[dict]:
    root = ET.fromstring(get(FEED))
    out = []
    for it in root.iter("item"):
        d = html.unescape(it.findtext("description") or "")
        d = re.sub(r"\s+", " ", d.replace("\r", " ")).strip()
        m = re.match(r"(.+?), Age Now: (\d+), Missing: (\d{2})/(\d{2})/(\d{4})\. Missing From (.+?), NC\. ANYONE HAVING INFORMATION SHOULD CONTACT: (.+?) \(North Carolina\) ([\d-]+)", d)
        if not m:
            if re.search(r"Missing From .{0,40}\b(" + "|".join(TOWNS) + r")\b", d, re.I):
                raise RuntimeError(f"missing: couldn't read a local case in NCMEC's feed; its wording may have changed: {d[:200]}")
            continue
        name, age, mo, day, yr, town, agency, phone = m.groups()
        town = town_name(town)
        if town not in TOWNS:
            continue
        enc = it.find("enclosure")
        pub = it.findtext("pubDate")
        out.append({
            "name": name.strip(), "age": int(age), "missing": f"{yr}-{mo}-{day}", "town": town,
            "agency": agency.strip(), "phone": re.sub(r"^1-", "", phone.strip()),
            "poster": (it.findtext("link") or "").strip().replace("http://", "https://"),
            "photo": enc.get("url").replace("http://", "https://") if enc is not None and enc.get("url") else None,
            "posted": parsedate_to_datetime(pub).date().isoformat() if pub else None,
        })
    return sorted(out, key=lambda c: c["missing"], reverse=True)


FIELDS = ["Name", "Gender", "Age", "Race", "Height", "Weight", "Hair Color", "Hair Length", "Eye Color", "Other Distinguishing Physical Characteristics", "Clothing Description",
          "Reporting Law Enforcement Agency", "Contact Information", "Location of Incident", "Vehicle Description", "Missing"]


# the NCIC color codes the alerts use, spelled out; anything else is shown as written
COLORS = {"BLK": "black", "BRO": "brown", "BLN": "blond", "GRY": "gray", "RED": "red", "WHI": "white", "SDY": "sandy", "BLU": "blue",
          "GRN": "green", "HAZ": "hazel", "MAR": "maroon", "PLE": "purple", "XXX": None, "UNK": None}


def color(c: str | None) -> str | None:
    if not c:
        return None
    c = c.strip()
    return COLORS.get(c.upper(), c.lower()) if c.upper() in COLORS else c.lower()


def plain_text(page: str) -> str:
    i = page.find("<main")
    body = page[i:] if i >= 0 else page
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"(?s)<(script|style)\b.*?</\1>|<[^>]+>", " ", body))).strip()


def alert_photo(page: str, aid: str) -> str | None:
    """The photo the announcement carries inside the page (a data: URI), saved small as thumbs/missing-alert-<id>.jpg."""
    m = re.search(r'src="data:image/(?:png|jpe?g|gif|webp);base64,([^"]{2000,})"', page)  # HTML-escaped (&#x2B; for +)
    if not m:
        return None
    name = f"missing-alert-{aid}.jpg"
    path = OUT / "thumbs" / name
    if not path.exists():
        try:
            import base64
            import io

            from PIL import Image

            im = Image.open(io.BytesIO(base64.b64decode(html.unescape(m.group(1)))))
            im.load()
            im = im.convert("RGB")
            if im.width > 480:
                im = im.resize((480, round(im.height * 480 / im.width)), Image.LANCZOS)
            path.parent.mkdir(parents=True, exist_ok=True)
            im.save(path, "JPEG", quality=84, optimize=True, progressive=True)
        except Exception as e:  # noqa: BLE001
            log(f"missing: couldn't save alert {aid}'s photo ({type(e).__name__}: {e})")
            return None
    return f"thumbs/{name}"


def read_alert(aid: str, kind: str) -> dict | None:
    page = get(f"{NCCMP}/Alerts/Announcement/{aid}").decode("utf-8", "replace")
    t = plain_text(page)
    if re.search(r"\bCANCEL+ED\b", t[:300]):
        who = re.search(r"Alert for (.+?)\. ", t)
        return {"id": aid, "cancelled": True, "name": who.group(1).strip() if who else ""}
    f = {}
    labels = "|".join(re.escape(x) for x in FIELDS + ["Make", "Model", "Year", "Color", "License Plate Number", "Licensing State"])
    for m in re.finditer(rf"({labels}): (.*?)(?= (?:{labels}): | About Us |$)", t):
        f.setdefault(m.group(1), m.group(2).strip())
    who = re.search(r"be on the lookout for (.+?)(?:,| who\b)", t)
    issued = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4}) (\d{1,2}:\d{2} [AP]M) --", t)
    car = " ".join(x for x in (color(f.get("Color")), f.get("Year"), f.get("Make"), f.get("Model")) if x and x.upper() not in ("UNK", "UNKNOWN", "N/A"))
    plate = f.get("License Plate Number")
    return {
        "id": aid, "kind": kind, "url": f"{NCCMP}/Alerts/Announcement/{aid}",
        "name": (who.group(1) if who else f.get("Missing", "")).strip().title(),
        "issued": f"{issued.group(3)}-{int(issued.group(1)):02d}-{int(issued.group(2)):02d}" if issued else None,
        "issued_time": issued.group(4) if issued else None,
        "age": f.get("Age"), "gender": f.get("Gender"),
        "looks": ", ".join(x for x in (f.get("Height"), f.get("Weight"), color(f.get("Hair Color")) and f"{color(f['Hair Color'])} hair",
                                      color(f.get("Eye Color")) and f"{color(f['Eye Color'])} eyes") if x),
        "marks": f.get("Other Distinguishing Physical Characteristics") if (f.get("Other Distinguishing Physical Characteristics") or "").upper() not in ("", "UNK", "UNKNOWN", "N/A", "NONE") else None,
        "clothing": f.get("Clothing Description") or None,  # the state's own words, as written
        "last_seen": f.get("Location of Incident") or None,
        "vehicle": (car + (f", plate {plate} ({f.get('Licensing State', '')})".replace(" ()", "") if plate and plate.upper() not in ("UNK", "UNKNOWN", "N/A") else "")) or None,
        "agency": f.get("Reporting Law Enforcement Agency"), "contact": f.get("Contact Information"),
        "phone": (re.search(r"\(?(\d{3})\)?[ .-]*(\d{3})[ .-]*(\d{4})", f.get("Contact Information") or "") or [None])[0],
        "photo": alert_photo(page, aid),
        "text": t[:2000],  # for the local test below; dropped before writing
    }


def is_local(a: dict) -> bool:
    where = f"{a.get('last_seen') or ''} {a.get('text', '')[:600]}"
    if re.search(r"\b(" + "|".join(TOWNS) + r")\b", a.get("last_seen") or "", re.I) or any(z in where for z in ZIPS):
        return True
    return bool(re.search(r"\b(" + "|".join(TOWNS) + r") Police\b", a.get("agency") or "", re.I))


SEEN = OUT / "missing_alerts_seen.json"  # alert ids already read and found not local: each page is ~2 MB (the photo is inside it)


def alerts() -> list[dict]:
    """Active state alerts for the four towns, newest first. An alert already read and found to be somewhere else isn't
    read again (where it happened doesn't change); a local one is read every time, for its updates (a photo added)."""
    known = set(json.loads(SEEN.read_text())) if SEEN.exists() else set()
    seen, out, gone, elsewhere = set(), [], set(), set()
    for page, kind in ALERT_PAGES.items():
        listing = get(f"{NCCMP}/{page}").decode("utf-8", "replace")
        for aid in re.findall(r'href="/Alerts/Announcement/(\d+)"', listing):
            if aid in seen:
                continue
            seen.add(aid)
            if aid in known:
                elsewhere.add(aid)
                continue
            time.sleep(0.5)
            a = read_alert(aid, kind)
            if not a:
                continue
            if a.get("cancelled"):
                gone.add(a["name"].lower())
                elsewhere.add(aid)  # a cancellation never needs reading twice either
            elif is_local(a):
                out.append(a)
            else:
                elsewhere.add(aid)
                if a.get("photo"):  # its photo was saved while reading: not needed
                    (OUT / a["photo"]).unlink(missing_ok=True)
    if elsewhere != known:  # only the ids still listed, so the file stays small
        SEEN.write_text(json.dumps(sorted(elsewhere)))
    out = [a for a in out if a["name"].lower() not in gone]
    for a in out:
        a.pop("text", None)
    return sorted(out, key=lambda a: (a["issued"] or "", a["id"]), reverse=True)


# ---- The person in a news story (Brad, Dec. 21, 2026: "extract a name and other info from a news story so the tile shows
# the name and info like the others"). The story is read once, only where the outlet's robots.txt allows it, and only
# what the reporting says in so many words is kept: the name after "the disappearance of", "searching for" and the like
# (and only if the surname comes up again in the story), an age given in years, the "last seen" sentence, and the
# number to call. Anything not found stays out, and the card falls back to the headline.
FACTS = OUT / "missing_story_facts.json"
_W = r"(?:[A-Z][a-z'’-]+|[A-Z]\.)"
NAME = rf"({_W}(?: {_W}){{0,2}} [A-Z][a-z'’-]+)"  # two to four words, a middle initial allowed; never runs past a period
_LEAD = r"(?:a |the )?(?:missing )?(?:\d{1,3}-year-old )?(?:(?:man|woman|teen(?:ager)?|girl|boy|person|child|adult),? (?:identified as |named )?)?"
WHO = re.compile(rf"(?:(?:disappearance of|searching for|search for|looking for|trying to find|help (?:finding|locating|to find|to locate)|identified as) {_LEAD}{NAME}"
                 rf"|{NAME},? (?:\d{{1,3}}, )?(?:was|who was) last seen)")
STOP = {"The", "Kannapolis", "Police", "Department", "Concord", "Rowan", "Cabarrus", "County", "North", "Carolina", "Sheriff", "Crime", "Stoppers"}


def robots_ok(url: str) -> bool:
    import urllib.robotparser
    from urllib.parse import urlsplit
    u = urlsplit(url)
    rp = urllib.robotparser.RobotFileParser()
    try:
        rp.parse(get(f"{u.scheme}://{u.netloc}/robots.txt").decode("utf-8", "replace").splitlines())
    except Exception:  # noqa: BLE001  no robots.txt to read: don't guess
        return False
    return rp.can_fetch(USER_AGENT, url)


def story_text(url: str) -> str:
    page = get(url).decode("utf-8", "replace")
    paras = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", x))).strip() for x in re.findall(r"(?s)<p\b[^>]*>(.*?)</p>", page)]
    return " ".join(x for x in paras if len(x) > 40)


ABBR = re.compile(r"(?:\b[A-Z]|\b(?:St|Dr|Mr|Mrs|Ms|Rd|Ave|Blvd|Hwy|Jr|Sr|Sgt|Lt|Capt|Det|Ofc|Inv|Dept|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec|N|S|E|W|U\.S))\.$")


def sentences(text: str) -> list[str]:
    out = []
    for piece in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"“])", text):
        if out and ABBR.search(out[-1]):  # "A.L. Brown", "Glenwood St. in": not the end of a sentence
            out[-1] += " " + piece
        else:
            out.append(piece)
    return out


def story_facts(text: str) -> dict:
    out = {}
    for m in WHO.finditer(text):
        name = (m.group(1) or m.group(2)).strip()
        words = name.split()
        if any(w in STOP for w in words) or len(words) < 2:
            continue
        if text.count(words[-1]) >= 2:  # the surname again, as a story does after naming someone
            out["name"] = name
            break
    sent = sentences(text)
    seen = next((x for x in sent if re.search(r"\blast seen\b", x, re.I)), None)
    if seen and len(seen) < 300:
        out["last_seen"] = seen
        short = re.search(r"\blast seen (.+?)(?:,? (?:but|and|according|police said|police say)\b|[.!?]?$)", seen, re.I)
        if short:
            out["seen"] = "Last seen " + short.group(1).rstrip(",. ")  # for the card: "Last seen in January 2022 near Glenwood Street in Kannapolis"
    age = next((x for x in sent if re.search(r"\b\d{1,3}[- ]years?[- ]old\b", x)), None)
    if age and "name" in out and (out["name"].split()[-1] in age or re.search(r"\b(he|she|they)\b", age, re.I)):
        n = re.search(r"\b(\d{1,3})[- ]years?[- ]old\b", age).group(1)
        out["age"] = f"{n} at the time" if re.search(r"at the time|when (he|she|they) (disappeared|went missing|was last seen)", age, re.I) else n
    call = next((x for x in sent if re.search(r"\b(call|contact)\b", x, re.I) and re.search(r"\(?\d{3}\)?[ .-]?\d{3}-\d{4}", x)), None)
    if call:
        out["phone"] = re.search(r"\(?\d{3}\)?[ .-]?\d{3}-\d{4}", call).group(0)
        out["call"] = call
    return out


def facts_for(story: dict, cache: dict) -> dict:
    for link in story.get("links", []):
        url = link["url"]
        if url in cache:
            return cache[url]
        try:
            if not robots_ok(url):
                cache[url] = {}
                continue
            time.sleep(0.5)
            cache[url] = story_facts(story_text(url))
            log(f"missing: read {link['outlet']}'s story for its facts: {cache[url] or 'none found'}")
            return cache[url]
        except Exception as e:  # noqa: BLE001  try the next outlet's story; the headline is shown either way
            log(f"missing: couldn't read {link['outlet']}'s story ({type(e).__name__}: {e})")
    return {}


def news() -> list[dict]:
    path = OUT / "alerts.json"
    if not path.exists():
        return []
    out = []
    for s in json.loads(path.read_text()).get("stories", []):
        if NEWS.search(s["title"]) and not OVER.search(s["title"]):
            out.append({k: s[k] for k in ("title", "date", "excerpt", "links", "image", "focus") if s.get(k)})
    cache = json.loads(FACTS.read_text()) if FACTS.exists() else {}
    for s in out:
        f = facts_for(s, cache)
        if f:
            s["person"] = f
    used = {l["url"] for s in out for l in s["links"]}
    cache = {k: v for k, v in cache.items() if k in used}  # stories no longer shown are forgotten
    if not FACTS.exists() or json.loads(FACTS.read_text()) != cache:
        FACTS.write_text(json.dumps(cache))
    return out


def keep_listed(kids: list[dict]) -> list[dict]:
    """A child stays listed until NCMEC's feed has left them out through the whole next day (Dec. 22, 2026: the feed
    GitHub's servers read dropped Rylei Morrow at 03:00, listed her at 03:30 and dropped her at 05:00 UTC, while it listed
    her every time from here). `listed` is the last day, in Kannapolis, the feed had them. Nothing is said about why a
    child leaves the list: never "found" (missing-persons-idea)."""
    from zoneinfo import ZoneInfo
    today = dt.datetime.now(ZoneInfo("America/New_York")).date()
    path = OUT / "missing.json"
    prev = json.loads(path.read_text()).get("children", []) if path.exists() else []
    now = {k.get("poster") or k["name"] for k in kids}  # NCMEC's poster link carries the case number
    out = [{**k, "listed": today.isoformat()} for k in kids]
    for k in prev:
        key = k.get("poster") or k["name"]
        if key not in now and k.get("listed") and (today - dt.date.fromisoformat(k["listed"])).days <= 1:
            out.append(k)
            log(f"missing: {k['name']} not in NCMEC's feed this time; kept (last listed {k['listed']})")
    return out


def main() -> None:
    kids = keep_listed(children())
    try:
        state = alerts()
    except Exception as e:  # noqa: BLE001  the alerts must not take the children down with them
        log(f"missing: couldn't read the state's alerts ({type(e).__name__}: {e}); keeping the last ones")
        path = OUT / "missing.json"
        state = json.loads(path.read_text()).get("alerts", []) if path.exists() else []
    data = {"towns": TOWNS, "alerts": state, "children": kids, "news": news()}
    path = OUT / "missing.json"
    if path.exists():
        prev = json.loads(path.read_text())
        stamp = prev.pop("generated", None)
        if prev == data and stamp == dt.date.today().isoformat():  # rewritten once a day even so, so About's Freshness stays true
            log(f"missing: no change ({len(kids)} children, {len(data['news'])} news stories)")
            return  # leave the file alone, so the 30-minute run has nothing to commit
    write_json("missing.json", data)
    for old in (OUT / "thumbs").glob("missing-alert-*.jpg"):  # photos of alerts no longer shown
        if f"thumbs/{old.name}" not in {a.get("photo") for a in state}:
            old.unlink()
    log(f"missing: {len(state)} state alerts; {len(kids)} children from {', '.join(TOWNS)} on NCMEC's list; {len(data['news'])} news stories")


if __name__ == "__main__":
    main()
