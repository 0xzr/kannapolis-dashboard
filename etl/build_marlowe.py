"""Kameron Marlowe, country singer from Kannapolis (the Hometown Music widget; Brad, Dec. 14, 2026).

Read daily:
  - Apple's public catalog (the iTunes Search API's lookup, https://itunes.apple.com/lookup): his albums and EPs, newest
    first, and the featured album's songs with their 30-second previews (a song not yet out has none) and links to
    Apple Music, as Apple's terms allow for promoting the music.
  - His YouTube channel's public feed (https://www.youtube.com/feeds/videos.xml): the newest videos, without the
    Shorts (their links go to /shorts/) and the channel's auto-made "Station" playlist.
  - His shows: the tour list on his official site (kameronmarlowe.com/#tour) is Seated's widget, which reads Seated's
    public feed (https://cdn.seated.com/api/tour/<artist>?include=tour-events); read the same way, with the dashboard's
    honest User-Agent (Brad, Dec. 14, 2026), with each show's ticket link (link.seated.com/<id>, the widget's button).
Which shows are the album release shows, and the hometown facts, are hand-kept in data/manual/marlowe.json, each with its source.
"""
from __future__ import annotations

import html
import json
import re
import time
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

LOOKUP = "https://itunes.apple.com/lookup"
FEED = "https://www.youtube.com/feeds/videos.xml?channel_id={}"
VIDEOS = 8
SEATED = "https://cdn.seated.com/api/tour/{}?include=tour-events"


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def art(url: str | None, px: int = 600) -> str | None:
    """Apple's artwork at the size the page shows it ("…/100x100bb.jpg" -> "…/600x600bb.jpg")."""
    return re.sub(r"/\d+x\d+bb\.(jpg|png)$", f"/{px}x{px}bb.jpg", url) if url else None


def apple_link(url: str | None) -> str | None:
    """Apple Music's own link, without the iTunes API's tracking ("?uo=4")."""
    return url.split("?")[0] if url else None


def albums(artist: int) -> list[dict]:
    j = json.loads(get(f"{LOOKUP}?id={artist}&entity=album&limit=200&sort=recent"))
    out = []
    for r in j.get("results", []):
        if r.get("wrapperType") != "collection" or r.get("artistId") != artist:
            continue
        out.append({"id": r["collectionId"], "title": r["collectionName"], "date": (r.get("releaseDate") or "")[:10],
                    "tracks": r.get("trackCount"), "art": art(r.get("artworkUrl100"), 300), "url": apple_link(r.get("collectionViewUrl")),
                    "single": r.get("trackCount", 0) <= 3 or r["collectionName"].endswith(" - Single")})
    return sorted(out, key=lambda a: a["date"], reverse=True)


def album(cid: int) -> dict | None:
    j = json.loads(get(f"{LOOKUP}?id={cid}&entity=song&limit=200"))
    res = j.get("results", [])
    head = next((r for r in res if r.get("wrapperType") == "collection"), None)
    if not head:
        return None
    songs = [{"n": r.get("trackNumber"), "title": r.get("trackName"), "date": (r.get("releaseDate") or "")[:10] or None,
              "preview": r.get("previewUrl"), "url": apple_link(r.get("trackViewUrl")), "ms": r.get("trackTimeMillis")}
             for r in res if r.get("wrapperType") == "track"]
    songs.sort(key=lambda s: (s["n"] or 99))
    return {"id": cid, "title": head["collectionName"], "date": (head.get("releaseDate") or "")[:10], "tracks": head.get("trackCount"),
            "art": art(head.get("artworkUrl100")), "url": apple_link(head.get("collectionViewUrl")), "label": head.get("copyright"), "songs": songs}


def videos(channel: str) -> list[dict]:
    s = get(FEED.format(channel)).decode("utf-8", "replace")
    out = []
    for e in re.findall(r"<entry>(.*?)</entry>", s, re.S):
        link = re.search(r'<link rel="alternate" href="([^"]+)"', e)
        title = html.unescape(re.search(r"<title>(.*?)</title>", e, re.S).group(1))
        if (link and "/shorts/" in link.group(1)) or re.search(r"'s Station$", title):
            continue
        views = re.search(r'views="(\d+)"', e)
        out.append({"id": re.search(r"<yt:videoId>(.*?)<", e).group(1), "title": title,
                    "date": re.search(r"<published>(.{10})", e).group(1), "views": int(views.group(1)) if views else None})
    return out[:VIDEOS]


def shows(artist: str, release: list[str]) -> list[dict]:
    j = json.loads(get(SEATED.format(artist)))
    out = []
    for e in j.get("included", []):
        if e.get("type") != "tour-events":
            continue
        a = e["attributes"]
        out.append({"date": a.get("starts-at-date-local"), "city": (a.get("formatted-address") or "").strip(), "venue": (a.get("venue-name") or "").strip(),
                    "note": (a.get("details") or "").strip() or None, "sold_out": bool(a.get("is-sold-out")), "tickets": f"https://link.seated.com/{e['id']}",
                    "release": a.get("starts-at-date-local") in release})
    return sorted((s for s in out if s["date"]), key=lambda s: s["date"])


def main() -> None:
    info = json.loads((MANUAL / "marlowe.json").read_text())
    prev = OUT / "marlowe.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    out = {k: v for k, v in info.items() if not k.startswith("_")}
    try:
        out["albums"] = albums(info["apple_artist"])
        time.sleep(2)
        out["album"] = album(info["apple_album"])
        log(f"marlowe: {len(out['albums'])} releases on Apple Music; {out['album']['title']} ({out['album']['date']}): "
            f"{sum(1 for s in out['album']['songs'] if s['preview'])} of {len(out['album']['songs'])} songs out")
    except Exception as e:  # noqa: BLE001
        log(f"marlowe: couldn't read Apple's catalog ({e}); keeping the last copy")
        out["albums"], out["album"] = old.get("albums", []), old.get("album")
    try:
        out["videos"] = videos(info["youtube_channel"])
        log(f"marlowe: {len(out['videos'])} videos from YouTube")
    except Exception as e:  # noqa: BLE001
        log(f"marlowe: couldn't read the YouTube feed ({e}); keeping the last copy")
        out["videos"] = old.get("videos", [])
    try:
        out["shows"] = shows(info["seated_artist"], info["release_shows"]["dates"])
        log(f"marlowe: {len(out['shows'])} shows from his site's tour list (Seated)")
    except Exception as e:  # noqa: BLE001
        log(f"marlowe: couldn't read his tour list ({e}); keeping the last copy")
        out["shows"] = old.get("shows", [])
    if not out.get("album"):
        log("marlowe: no album FAILED")
        return
    write_json("marlowe.json", out)


if __name__ == "__main__":
    main()
