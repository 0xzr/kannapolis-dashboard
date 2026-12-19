"""RomanDA Photography: David Roman's Kannapolis-area photography (romandaphotography.com, on Zenfolio). Featured with
his blessing (his message to Brad, Dec. 13, 2026, with the parade gallery's link: "I have it set to allow ordering
photos or downloading - no logo - images for a small fee").

Read daily from Zenfolio's public API (api.zenfolio.com, version 1.8, no key): LoadGroupHierarchy lists his galleries;
only the PORTFOLIO folder is used (his customers' and wedding galleries are left out). Each gallery's photos are loaded
with LoadPhotoSet only when its photo list changed (PhotoListCn), to date it from the photos' file names
("20261212-DSC_4475.jpg": taken Dec. 12, 2026) and pick the photos the widget shows.

Pictures: the watermarked 800-pixel previews his site shows every visitor (size 4), made into small thumbnails
(common.Thumbs); each links to its own page on his site, where it can be ordered or downloaded without the logo.
Nothing larger is copied. Hand-kept facts (his bio, links, where to find him) are in data/manual/romanda.json.

Politeness: one hierarchy request a day plus one per changed gallery, 2 seconds apart (his robots.txt asks for a
2-second crawl delay), with the kdash User-Agent. Keeps the last copy if Zenfolio can't be read."""
from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json

API = "https://api.zenfolio.com/api/1.8/zfapi.asmx"
LOGIN = "romandaphotography"
FOLDER = "PORTFOLIO"  # the folder his site's PORTFOLIO menu opens (/f323763299)
Z = "{http://www.zenfolio.com/api/1.8}"
PICKS = 24  # photos shown from the newest gallery, spread through it in the order he posted them
COVERS = 4  # photos shown for each other gallery: its title photo and three more
SHOT = re.compile(r"^(20\d\d)(\d\d)(\d\d)[-_]")


def call(method: str, **params) -> ET.Element:
    url = f"{API}/{method}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": "identity"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return ET.fromstring(r.read())


def text(e: ET.Element, tag: str) -> str | None:
    x = e.find(Z + tag)
    return x.text.strip() if x is not None and x.text else None


def preview(photo: ET.Element) -> str | None:
    """The 800-pixel watermarked preview his gallery pages show (Zenfolio size 4)."""
    core, host = text(photo, "UrlCore"), text(photo, "UrlHost")
    return f"https://{host}{core}-4.jpg" if core and host else None


def photo(p: ET.Element) -> dict | None:
    src = preview(p)
    if not src:
        return None
    w, hgt = int(text(p, "Width") or 3), int(text(p, "Height") or 2)
    return {"orig": src, "url": text(p, "PageUrl"), "w": w, "h": hgt}


def shown(photos: list[dict], th: Thumbs) -> list[dict]:
    """The photos the widget shows, each with its small thumbnail (`src`) beside the preview it came from."""
    return [{**p, "src": th.get(p["orig"])} for p in photos]


def taken(name: str | None) -> str | None:
    m = SHOT.match(name or "")
    if not m:
        return None
    try:
        return dt.date(int(m[1]), int(m[2]), int(m[3])).isoformat()
    except ValueError:
        return None


def spread(items: list, n: int) -> list:
    """n items evenly through the list, first and last included."""
    if len(items) <= n:
        return items
    return [items[round(i * (len(items) - 1) / (n - 1))] for i in range(n)]


def main() -> None:
    prev = OUT / "romanda.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    known = {g["id"]: g for g in old.get("galleries", [])}
    info = json.loads((MANUAL / "romanda.json").read_text())
    try:
        tree = call("LoadGroupHierarchy", loginName=LOGIN)
    except Exception as e:  # noqa: BLE001
        log(f"romanda: couldn't read Zenfolio ({e}); keeping the last copy")
        return
    folder = next((g for g in tree.iter(Z + "Group") if text(g, "Title") == FOLDER), None)
    if folder is None:
        log(f"romanda: no {FOLDER} folder in the Zenfolio hierarchy FAILED; keeping the last copy")
        return
    # his galleries in PORTFOLIO, and in its folders (Dec. 19, 2026 he moved the parade into PORTFOLIO > Kannapolis,
    # with Cruise-Ins beside it): each keeps its folder's name, since some titles ("Misc Shots") need it
    def galleries_in(group: ET.Element, where: str | None = None) -> list[tuple[ET.Element, str | None]]:
        out = []
        for e in list(group.find(Z + "Elements") if group.find(Z + "Elements") is not None else []):
            if e.tag == Z + "PhotoSet" and text(e, "Type") == "Gallery":
                out.append((e, where))
            elif e.tag == Z + "Group":
                out += galleries_in(e, text(e, "Title"))
        return out
    sets = galleries_in(folder)
    th = Thumbs("romanda", width=480)
    galleries: list[dict] = []
    for s, where in sets:
        gid, cn = text(s, "Id"), text(s, "PhotoListCn")
        was = known.get(gid)
        g = {"id": gid, "title": text(s, "Title"), "folder": where, "url": text(s, "PageUrl"), "count": int(text(s, "PhotoCount") or 0), "cn": cn}
        if was and was.get("cn") == cn and was.get("covers"):  # unchanged since the last read
            g.update({k: was.get(k) for k in ("date", "covers", "picks")})
            galleries.append(g)
            continue
        time.sleep(2)
        try:
            full = call("LoadPhotoSet", photoSetId=gid, level="Level1", includePhotos="true")
        except Exception as e:  # noqa: BLE001
            log(f"romanda: couldn't read the gallery {g['title']} ({e}); keeping the last copy")
            if was:
                galleries.append(was)
            continue
        photos = [p for p in full.iter(Z + "Photo") if text(p, "IsVideo") != "true"]
        days = sorted(d for d in (taken(text(p, "FileName")) for p in photos) if d)
        g["date"] = days[-1] if days else None
        title_photo = s.find(Z + "TitlePhoto")
        cover_id = text(title_photo, "Id") if title_photo is not None else None
        rest = [p for p in photos if text(p, "Id") != cover_id]
        chosen = ([title_photo] if title_photo is not None else []) + spread(rest, COVERS - (title_photo is not None))
        g["covers"] = [x for x in (photo(p) for p in chosen) if x]
        # every gallery keeps its picks (addresses only), so one that becomes the newest needs no extra read
        g["picks"] = [x for x in (photo(p) for p in spread(photos, PICKS)) if x]
        galleries.append(g)
        log(f"romanda: {g['title']}: {g['count']} photos, taken through {g['date'] or 'an unknown date'}")
    if not galleries:
        log("romanda: no galleries read FAILED; keeping the last copy")
        return
    galleries.sort(key=lambda g: g.get("date") or "", reverse=True)  # newest first; undated ones last, in his order
    for i, g in enumerate(galleries):  # thumbnails only for what's shown: covers, and the newest gallery's picks
        g["covers"] = shown(g["covers"], th)
        g["picks"] = shown(g["picks"], th) if not i else [{k: v for k, v in p.items() if k != "src"} for p in g["picks"]]
    th.prune()
    write_json("romanda.json", {**{k: v for k, v in info.items() if not k.startswith("_")}, "galleries": galleries,
                                "photos": sum(g["count"] for g in galleries)})


if __name__ == "__main__":
    main()
