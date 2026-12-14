"""George Clinton, born in Kannapolis (the Hometown Music widget; Brad, Dec. 14, 2026).

Read daily:
  - Apple's public catalog (the iTunes Search API): his classics' 30-second previews and Apple Music links (each found
    by title among the hand-listed artist's songs, on the hand-listed album), and the newest releases with him on them
    under George Clinton, Parliament or Funkadelic (his features included: Apple lists them under his name).
  - His YouTube channel's public feed (youtube.com/GeorgeClinton): the newest videos, without Shorts.
Hometown facts, honors, the Mothership and the shows are hand-kept in data/manual/clinton.json, each with its source.
"""
from __future__ import annotations

import json
import re
import time

from build_marlowe import LOOKUP, apple_link, art, get, videos
from common import MANUAL, OUT, log, write_json

NEW = 6


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


_albums: dict[int, list[dict]] = {}


def classic(c: dict) -> dict | None:
    """The song on its original album: the artist's albums from Apple's lookup, the album whose name starts with the
    hand-listed one (remasters and deluxe editions too, the plainest name first), then the song on it."""
    if c.get("track"):  # pinned by Apple's song id (a soundtrack's copy, when the original album isn't on Apple Music)
        r = next((r for r in json.loads(get(f"{LOOKUP}?id={c['track']}")).get("results", []) if r.get("previewUrl")), None)
        return r and {"title": c["title"], "artist": r["artistName"], "album": r["collectionName"], "preview": r["previewUrl"],
                      "url": apple_link(r.get("trackViewUrl")), "art": art(r.get("artworkUrl100"), 200)}
    if c["artist"] not in _albums:
        j = json.loads(get(f"{LOOKUP}?id={c['artist']}&entity=album&limit=200"))
        _albums[c["artist"]] = [r for r in j.get("results", []) if r.get("wrapperType") == "collection"]
        time.sleep(1)
    want = norm(c["title"])
    albums = []
    for name in [c["album"]]:
        albums += sorted((r for r in _albums[c["artist"]] if norm(r["collectionName"]).startswith(norm(name)) and "live" not in norm(r["collectionName"])),
                         key=lambda r: len(r["collectionName"]))
    for al in albums:
        res = json.loads(get(f"{LOOKUP}?id={al['collectionId']}&entity=song&limit=200")).get("results", [])
        time.sleep(1)
        songs = sorted((r for r in res if r.get("wrapperType") == "track" and r.get("previewUrl") and norm(r["trackName"]).startswith(want)),
                       key=lambda r: len(r["trackName"]))
        if songs:
            r = songs[0]
            return {"title": c["title"], "artist": r["artistName"], "album": r["collectionName"], "preview": r["previewUrl"],
                    "url": apple_link(r.get("trackViewUrl")), "art": art(r.get("artworkUrl100"), 200)}
    return None


def releases(artists: list[dict]) -> list[dict]:
    seen, out = set(), []
    for a in artists:
        j = json.loads(get(f"{LOOKUP}?id={a['id']}&entity=album&limit=50&sort=recent"))
        for r in j.get("results", []):
            if r.get("wrapperType") != "collection" or r["collectionId"] in seen:
                continue
            seen.add(r["collectionId"])
            out.append({"id": r["collectionId"], "title": re.sub(r" - (Single|EP)$", "", r["collectionName"]), "by": r["artistName"],
                        "kind": "Single" if r["collectionName"].endswith(" - Single") else "EP" if r["collectionName"].endswith(" - EP") else "Album",
                        "date": r.get("releaseDate", "")[:10], "tracks": r.get("trackCount"), "art": art(r.get("artworkUrl100"), 300),
                        "url": apple_link(r.get("collectionViewUrl"))})
        time.sleep(1)
    return sorted(out, key=lambda x: x["date"], reverse=True)[:NEW]


def main() -> None:
    info = json.loads((MANUAL / "clinton.json").read_text())
    prev = OUT / "clinton.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    out = {k: v for k, v in info.items() if not k.startswith("_")}
    try:
        found = []
        for c in info["classics"]:
            x = classic(c)
            if x:
                found.append(x)
            else:
                log(f"clinton: no preview found for {c['title']}")
            time.sleep(1)
        out["classics"] = found or old.get("classics", [])
        out["releases"] = releases(info["apple_artists"])
        log(f"clinton: {len(found)} of {len(info['classics'])} classics with previews; newest release {out['releases'][0]['title']} ({out['releases'][0]['date']})")
    except Exception as e:  # noqa: BLE001
        log(f"clinton: couldn't read Apple's catalog ({e}); keeping the last copy")
        out["classics"], out["releases"] = old.get("classics", []), old.get("releases", [])
    try:
        out["videos"] = videos(info["youtube_channel"])
        log(f"clinton: {len(out['videos'])} videos from YouTube")
    except Exception as e:  # noqa: BLE001
        log(f"clinton: couldn't read the YouTube feed ({e}); keeping the last copy")
        out["videos"] = old.get("videos", [])
    if not out.get("classics"):
        log("clinton: no classics FAILED")
        return
    write_json("clinton.json", out)


if __name__ == "__main__":
    main()
