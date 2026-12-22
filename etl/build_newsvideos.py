"""Kannapolis news videos from the area's newsrooms, for KTV's news channel (8), by the rules Local Headlines uses.

Brad, Dec. 21, 2026: "keep an eye on feeds for news videos from our news sources and add to ktv news channel".
The newsrooms are Local Headlines' approved outlets (build_alerts.OUTLETS) that post their stories to YouTube; each
channel's public feed (youtube.com/feeds/videos.xml) holds only its 15 newest uploads, which at the busiest
stations is less than a day, so this runs with the news every 30 minutes and remembers what it found. Checked
Dec. 21, 2026: the Salisbury Post's channel stopped in June 2025 and Axios Charlotte's in 2021, the Charlotte
Observer's has none, and Spectrum News 1, the Charlotte Business Journal and The Charlotte Ledger have no channel
found; none is watched.
Picked automatically: a video (not a Short: those are upright) whose title names Kannapolis, or whose description
does in its first sentence (the story's lead), the way Local Headlines takes the city in a headline or a
Kannapolis dateline; crime stories included, as there. Kept 90 days, the newest 24.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import urllib.request
import xml.etree.ElementTree as ET

from common import OUT, USER_AGENT, log, write_json

# channel id -> outlet, each read from the outlet's own YouTube page (Dec. 21, 2026)
CHANNELS = {
    "UCXezD8l3_YFKIYlH5jBxvjA": "WBTV",             # youtube.com/@WBTVNews, "WBTV News - Charlotte"
    "UCXOE3YlluOUu_-5DdUUbAtw": "WSOC-TV",          # youtube.com/@WSOC, "WSOCTV9"
    "UC-RxXi2Xws6Uk22vp-sLbGA": "WCNC",             # youtube.com/@wcnc
    "UC6YN4FNhAKN3MDO5DbJSnOA": "Queen City News",  # youtube.com/@QueenCityNews
    "UCAOcZRonkJWS8UzBiWZePeA": "WFAE",             # youtube.com/@WFAENews, "WFAE News"
}
A = "{http://www.w3.org/2005/Atom}"
M = "{http://search.yahoo.com/mrss/}"
DAYS, MOST = 90, 24
# a station's name at the end of a title ("... | WBTV News"), not needed on its own channel
TAIL = re.compile(r"\s*[|–—-]\s*(wbtv( news)?|wsoc[- ]?tv( 9)?|channel 9|wcnc( charlotte)?|queen city news|wfae( 90\.7)?)\s*$", re.I)


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def about_kannapolis(title: str, desc: str) -> bool:
    lead = re.split(r"(?<=[.!?])\s|\n", desc.strip(), maxsplit=1)[0]
    return bool(re.search(r"\bkannapolis\b", f"{title} {lead}", re.I))


def main() -> None:
    path = OUT / "newsvideos.json"
    prev = json.loads(path.read_text()).get("videos", []) if path.exists() else []
    found = {v["id"]: v for v in prev}
    read = 0
    for cid, outlet in CHANNELS.items():
        try:
            root = ET.fromstring(get(f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}"))
        except Exception as e:  # noqa: BLE001
            log(f"newsvideos: couldn't read {outlet}'s YouTube feed ({e})")
            continue
        read += 1
        for e in root.findall(A + "entry"):
            link = e.find(A + "link").get("href", "")
            if "/shorts/" in link:
                continue
            vid = e.findtext("{http://www.youtube.com/xml/schemas/2015}videoId")
            title = (e.findtext(A + "title") or "").strip()
            desc = e.findtext(f"{M}group/{M}description") or ""
            if vid and vid not in found and about_kannapolis(title, desc):
                found[vid] = {"id": vid, "url": f"https://www.youtube.com/watch?v={vid}", "title": TAIL.sub("", title),
                              "outlet": outlet, "date": e.findtext(A + "published", "")[:10]}
                log(f"newsvideos: new from {outlet}: {title}")
    if not read:
        raise RuntimeError("newsvideos: no newsroom's YouTube feed could be read")
    cut = (dt.date.today() - dt.timedelta(days=DAYS)).isoformat()
    videos = sorted((v for v in found.values() if v["date"] >= cut), key=lambda v: v["date"], reverse=True)[:MOST]
    if path.exists() and videos == prev:
        log(f"newsvideos: nothing new ({len(videos)} kept; {read} of {len(CHANNELS)} feeds read)")
        return  # unchanged: leave the file alone, so the 30-minute run has nothing to commit
    write_json("newsvideos.json", {"videos": videos})
    log(f"newsvideos: {len(videos)} Kannapolis news videos")


if __name__ == "__main__":
    main()
