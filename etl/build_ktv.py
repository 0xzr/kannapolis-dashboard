"""KTV, Kannapolis Talk Television (Brad, Dec. 20, 2026): the videos already on the site as cable channels, each a
playlist running on a clock so everyone tuning in sees the same thing, in a '90s cable TV look (a scrolling guide
channel, a wood-grain cable box with channel keys; site/js/sections/ktv.js). This builds the lineup from the data the
other widgets already read, so it runs after them:

  2  KTV Guide (drawn in the browser)
  3  Earnhardt: vintage Dale Earnhardt from NASCAR's own YouTube channel, in a hand-set order (data/manual/ktv_earn.json)
  4  K-Town Connection: every episode (ktown.json)
  5  Government: the latest City Council meetings, the latest Cabarrus Commissioners meeting, the City's how-to video;
     City Council's live stream takes the channel over while a meeting is on (videos.json)
  6  Schools: the latest Cabarrus County Schools and Rowan-Salisbury Schools board meetings
  7  The Gem: the trailer for what's showing, then what's next in date order (gem.json)
  8  Kannapolis on TV: TV features about Kannapolis places that their widgets cite
  9  Hometown Music: Kameron Marlowe's newest videos and George Clinton's (his Tiny Desk concert, then his newest
     full concerts), from their widgets' YouTube feeds (marlowe.json, clinton.json); color bars if both are empty
  10 Kannapolis Church: Kannapolis churches' own Sunday services, in church-name order (data/manual/ktv_church.json)

A channel needs each video's running time. It's read once per video, from the video's public YouTube page
(lengthSeconds; whether its owner allows playing it on other sites) or Vimeo's public oEmbed, and kept in ktv.json
for the next run. Rowan County's Vimeo videos play only on the county's own site, so they aren't on KTV.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.request
from zoneinfo import ZoneInfo

from common import MANUAL, OUT, USER_AGENT, log, write_json

TZ = ZoneInfo("America/New_York")
EPOCH = "2026-01-01T00:00:00-05:00"  # every channel's playlist has run on a loop since this moment
GUIDE = 2


def song(title: str) -> str:
    """'Kameron Marlowe - Never Said Goodbye (Official Audio)' -> 'Never Said Goodbye'; a live one keeps (Live)."""
    t = re.split(r"\s[-–]\s", title, maxsplit=1)[-1]
    live = bool(re.search(r"\blive\b", t, re.I))
    t = re.sub(r"\s*[|(].*$", "", t).replace("“", "").replace("”", "").replace('"', "").strip() or title
    return f"{t} (live)" if live else t


def read(name: str) -> dict:
    p = OUT / f"{name}.json"
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        log(f"ktv: {name}.json missing or unreadable; its channel is thinner this run")
        return {}


def yt_id(url: str | None) -> str | None:
    m = re.search(r"(?:v=|youtu\.be/|embed/|shorts/|live/)([A-Za-z0-9_-]{11})", url or "")
    return m.group(1) if m else None


def vm_id(url: str | None) -> str | None:
    m = re.search(r"vimeo\.com/(?:video/)?(\d{6,})", url or "")
    return m.group(1) if m else None


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "en-US"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


class Lookup:
    """Running times, carried from the last ktv.json; a video not seen before is read once."""

    def __init__(self) -> None:
        self.known: dict = read("ktv").get("known", {}) if (OUT / "ktv.json").exists() else {}
        self.used: dict = {}
        self.fetched = 0

    def __call__(self, host: str, vid: str) -> dict:
        key = f"{host}:{vid}"
        info = self.known.get(key)
        if not info or not info.get("dur") and not info.get("restricted") and info.get("tries", 0) < 3:
            info = {"tries": (info or {}).get("tries", 0) + 1}
            try:
                if host == "vimeo":
                    o = json.loads(get(f"https://vimeo.com/api/oembed.json?url=https://vimeo.com/{vid}"))
                    info["dur"] = o.get("duration")
                    if o.get("domain_status_code") == 403:  # its owner lets it play only on their own site
                        info["restricted"] = True
                else:
                    page = get(f"https://www.youtube.com/watch?v={vid}")
                    m = re.search(r'"lengthSeconds":"(\d+)"', page)
                    info["dur"] = int(m.group(1)) if m and int(m.group(1)) else None
                    if '"playableInEmbed":false' in page:
                        info["restricted"] = True
                self.fetched += 1
                time.sleep(0.6)
            except Exception as e:  # noqa: BLE001
                log(f"ktv: couldn't read the running time of {key}: {e}")
        self.used[key] = info
        return info


def nice(d: str | None) -> str:
    return dt.date.fromisoformat(d).strftime("%b %-d, %Y") if d else ""


def main() -> None:
    now = dt.datetime.now(TZ)
    today = now.date().isoformat()
    look = Lookup()

    def item(url, title, date=None, meta=None, gl=None):
        host = "vimeo" if "vimeo.com" in (url or "") else "youtube"
        vid = vm_id(url) if host == "vimeo" else yt_id(url)
        if not vid:
            return None
        info = look(host, vid)
        if info.get("restricted") or not info.get("dur") or (date and date > today):
            return None  # can't play here, no running time yet, or a scheduled stream that hasn't happened
        it = {"host": host, "id": vid, "title": title, "dur": info["dur"]}
        if meta:
            it["meta"] = meta
        if gl:
            it["gl"] = gl
        return it

    def keep(xs):
        return [x for x in xs if x]

    # ---- 4 Government
    V = read("videos")
    council = keep(item(v["url"], f"City Council · {nice(v.get('date'))}", v.get("date"), "Regular meeting") for v in V.get("videos", []))
    C = read("commissioners")
    cab = keep(item(m["video"]["url"], f"Cabarrus Commissioners · {m['video'].get('kind') or m.get('kind')} · {nice(m['date'])}", m["date"], m.get("kind"))
               for m in C.get("meetings", []) if isinstance(m.get("video"), dict))
    U = read("utility")
    howto = keep(item(a["action"]["url"], "How to pay at the City's kiosk", None, "City of Kannapolis")
                 for a in U.get("ways", []) if isinstance(a.get("action"), dict) and "youtu" in a["action"].get("url", ""))
    up = []
    for m in read("meetings").get("meetings", []):
        if "council" in (m.get("category") or m.get("title") or "").lower() and m["start"][:10] >= today and not m.get("canceled"):
            up.append({"when": m["start"][:16], "what": f"City Council · {m['title']}", "note": "Streams on the City's YouTube"})
    for m in C.get("meetings", []):
        if m["date"] >= today and not m.get("canceled"):
            up.append({"when": f"{m['date']}T{m.get('time') or '18:00'}", "what": f"Cabarrus Commissioners · {m['kind']}", "note": "Recorded for YouTube"})
    up = sorted(up, key=lambda x: x["when"])[:6]
    live = [{"start": v["start"][:16], "id": yt_id(v["url"]), "title": v["title"]} for v in V.get("videos", [])
            if v.get("start") and v["start"][:10] >= today and yt_id(v.get("url"))]

    # ---- 5 Schools
    def board(name, label):
        B = read(name)
        vids = B.get("videos") or [m["video"] for m in B.get("meetings", []) if isinstance(m.get("video"), dict)]
        vids = sorted(vids, key=lambda v: v.get("date") or "", reverse=True)
        return keep(item(v["url"], f"{label} · {v.get('kind') or 'Board meeting'} · {nice(v.get('date'))}", v.get("date"), v.get("kind") or "Board meeting") for v in vids)

    ccs, rss = board("ccsboard", "Cabarrus County Schools"), board("rssboard", "Rowan-Salisbury Schools")

    # ---- 3 K-Town Connection
    K = read("ktown")
    ktown = keep(item(e["video"]["url"], e["title"], (e.get("published") or "")[:10] or None, f"Episode {e['ep']}" if e.get("ep") else "Episode")
                 for e in K.get("episodes", []) if isinstance(e.get("video"), dict))

    # ---- 6 The Gem: what's showing first, then what's next in date order (each matinee gone after its day)
    G = read("gem")
    mon = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}

    def day_of(text):
        m = re.search(r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})", text or "")
        if not m:
            return None
        mo = mon[m.group(1).lower()]
        y = now.year + (1 if mo < now.month - 6 else 0)
        return f"{y}-{mo:02d}-{int(m.group(2)):02d}"

    trailers = []
    for f in G.get("films", []):
        if f.get("trailer"):
            when = re.sub(r"\s*-\s*", " – ", (f.get("dates") or "").replace(".", ""))
            last = f.get("end") or day_of(re.split(r"[-–]", when)[-1])
            if not (last and last < today):
                showing = not f.get("start") or f["start"] <= today
                meta = " · ".join(x for x in ["Now showing" if showing else f"Coming {when}", f.get("rating"), when if showing else None] if x)
                it = item(f["trailer"]["url"], f["title"], None, meta, f["title"])
                if it:
                    trailers.append(("0" if showing else f.get("start") or "9", it))
        for x in f.get("extras") or []:
            if not x.get("trailer"):
                continue
            line = next((l for l in f.get("schedule") or [] if x["film"].lower() in l.lower()), "")
            day = day_of(line)
            if day and day < today:
                continue
            tm = re.match(r"\s*([\d:]+)\s*([ap])\.?m", line)
            at = ("noon" if tm.group(1) == "12" and tm.group(2) == "p" else f"{tm.group(1)} {tm.group(2).upper()}M") if tm else ""
            pretty = dt.date.fromisoformat(day).strftime("%a, %b %-d") if day else ""
            meta = f"{f['title'].rstrip('s')} · {pretty}{' at ' + at if at else ''}" if day else f["title"]
            it = item(x["trailer"]["url"], x["film"], None, meta, f"{x['film']} ({dt.date.fromisoformat(day).strftime('%b %-d')})" if day else x["film"])
            if it:
                trailers.append((day or "9", it))
    gem = [it for _, it in sorted(trailers, key=lambda t: t[0])]

    # ---- 7 Kannapolis on TV: the TV features about Kannapolis places that their widgets cite
    ontv = []
    for f, place in (("gem", "The Gem"), ("made", "Old Armor Beer Company"), ("jems", "3 Jems Boutique")):
        t = (OUT / f"{f}.json").read_text() if (OUT / f"{f}.json").exists() else ""
        for m in re.finditer(r'\{[^{}]*"channel":\s*"[^"]+"[^{}]*\}', t):
            o = json.loads(m.group(0))
            if "youtu" in o.get("url", ""):
                ontv.append(item(o["url"], o["title"], o.get("date"), f"{o['channel']} · {place}"))
                break
    ontv = keep(ontv)

    # ---- 9 Kannapolis Church: in church-name order, so no church comes first by our choice
    CHU = json.loads((MANUAL / "ktv_church.json").read_text())
    church = keep(item(x["url"], f"{x['church']} · {x['title']}", x["date"], f"{x['church']} · {nice(x['date'])}" + (f" · {x['at']}" if x.get("at") else ""))
                  for x in sorted(CHU["services"], key=lambda x: x["church"].lower()))
    # ---- 9 Hometown Music: Marlowe's songs in threes, a George Clinton set between them
    MA, CL = read("marlowe"), read("clinton")
    yt = lambda i: f"https://www.youtube.com/watch?v={i}"
    songs = keep(item(yt(v["id"]), v["title"], None, "Kameron Marlowe", "Kameron Marlowe: " + song(v["title"])) for v in MA.get("videos", [])[:9])
    songs = [s for s in songs if s["dur"] >= 90]  # songs, not a short announcement
    sets = []
    if (fv := CL.get("featured_video")) and fv.get("id"):
        sets.append(item(yt(fv["id"]), fv.get("title") or "George Clinton: NPR Music Tiny Desk Concert", None, "George Clinton", "George Clinton: Tiny Desk Concert"))
    sets += [item(yt(v["id"]), v["title"], None, "George Clinton", "George Clinton live: " + v["title"].split(" - ", 1)[-1]) for v in CL.get("videos", [])[:2]]
    sets = keep(sets)
    music = []
    for i in range(max(len(songs) // 3 + (len(songs) % 3 > 0), len(sets))):
        music += songs[i * 3:i * 3 + 3] + sets[i:i + 1]
    # ---- 10 Earnhardt: Kannapolis's own, vintage NASCAR footage in the file's order
    EARN = json.loads((MANUAL / "ktv_earn.json").read_text())
    earn = keep(item(x["url"], x["title"], None, "NASCAR", x.get("gl")) for x in EARN["videos"])
    church_up = [{"when": x["when"], "what": f"{x['church']} · {x['title']}", "note": "Streams live on its YouTube channel"}
                 for x in CHU.get("upcoming", []) if x["when"][:10] >= today]

    channels = [
        {"id": "earn", "num": 3, "call": "EARN", "name": "Dale Earnhardt", "loop": earn},
        {"id": "ktown", "num": 4, "call": "KTWN", "name": "K-Town Connection", "loop": ktown},
        {"id": "gov", "num": 5, "call": "GOVT", "name": "Government", "loop": council[:2] + cab[:1] + howto, "coming": up, "live": live},
        {"id": "schools", "num": 6, "call": "SCHL", "name": "Schools", "loop": ccs[:2] + rss[:2]},
        {"id": "gem", "num": 7, "call": "GEM", "name": "The Gem", "loop": gem},
        {"id": "ontv", "num": 8, "call": "KTV", "name": "Kannapolis on TV", "loop": ontv},
        {"id": "music", "num": 9, "call": "MUSC", "name": "Hometown Music", "loop": music, **({} if music else {"soon": "Kameron Marlowe and George Clinton: coming soon"})},
        {"id": "church", "num": 10, "call": "REL", "name": "Kannapolis Church", "loop": church, "coming": church_up},
    ]
    for c in channels:
        if not c["loop"] and not c.get("soon"):
            log(f"ktv: channel {c['num']} ({c['name']}) has nothing to play this run")
    write_json("ktv.json", {"generated": now.isoformat(timespec="minutes"), "epoch": EPOCH, "guide": GUIDE, "channels": channels,
                            "known": look.used})
    print(f"ktv: {sum(len(c['loop']) for c in channels)} videos on {len(channels)} channels; {look.fetched} running times read")


if __name__ == "__main__":
    main()
