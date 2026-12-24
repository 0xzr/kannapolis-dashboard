"""The Joe Davis Band, a power trio from Kannapolis (the Hometown Music widget; Brad, Dec. 24, 2026).

Read daily:
  - Apple's public catalog (the iTunes Search API's lookup): the band's releases, newest first, and the hand-picked
    songs' 30-second previews and Apple Music links (each found by title, on the band's own albums, live ones last).
  - The band's YouTube channel's public feed: the newest videos, without Shorts.
The band's own words, its three Bandcamp-only albums and the picks are hand-kept in data/manual/joedavis.json.
"""
from __future__ import annotations

import json
import re
import time

from build_marlowe import LOOKUP, album, albums, apple_link, art, get, videos
from common import MANUAL, OUT, log, write_json


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def main() -> None:
    info = json.loads((MANUAL / "joedavis.json").read_text())
    prev = OUT / "joedavis.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    out = {k: v for k, v in info.items() if not k.startswith("_")}
    try:
        rel = albums(info["apple_artist"])
        out["releases"] = [{**a, "title": re.sub(r" - (Single|EP)$", "", a["title"])} for a in rel]
        found = {}
        for a in sorted(rel, key=lambda a: ("live" in norm(a["title"]), a["single"], a["date"])):  # studio albums first, oldest first
            time.sleep(1)
            A = album(a["id"])
            for s in (A or {}).get("songs", []):
                k = norm(re.sub(r"\s*[\[(].*$", "", s["title"] or ""))
                for p in info["picks"]:
                    if norm(p) == k and p not in found and s.get("preview"):
                        found[p] = {"title": p, "album": A["title"], "preview": s["preview"], "url": s["url"], "art": art(next((r["art"] for r in rel if r["id"] == a["id"]), None), 200)}
        out["songs"] = [found[p] for p in info["picks"] if p in found] or old.get("songs", [])
        for p in info["picks"]:
            if p not in found:
                log(f"joedavis: no preview found for {p}")
        log(f"joedavis: {len(out['releases'])} releases on Apple Music, {len(found)} of {len(info['picks'])} picks with previews")
    except Exception as e:  # noqa: BLE001
        log(f"joedavis: couldn't read Apple's catalog ({e}); keeping the last copy")
        out["releases"], out["songs"] = old.get("releases", []), old.get("songs", [])
    try:
        out["videos"] = [v for v in videos(info["youtube_channel"]) if not re.fullmatch(r"[\d _.-]+", v["title"])]  # a camera file name isn't a title
        log(f"joedavis: {len(out['videos'])} videos from YouTube")
    except Exception as e:  # noqa: BLE001
        log(f"joedavis: couldn't read the YouTube feed ({e}); keeping the last copy")
        out["videos"] = old.get("videos", [])
    if not out.get("songs"):
        log("joedavis: no songs FAILED")
        return
    write_json("joedavis.json", out)


if __name__ == "__main__":
    main()
