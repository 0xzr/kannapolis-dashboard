"""Aerial pictures under the little tile maps (Brad, Dec. 26, 2026: "I love the satellite maps").

For each little map in Greenways & Trails and Parks & Recreation (a trail, a group of short trails, a planned corridor,
a park, the Greenways & Trails tile), the map's frame is worked out here and a small picture of exactly that frame is
saved from the USGS National Map's orthoimagery (public domain; its ArcGIS export, no key):
https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer

The page draws each map over its picture in the same frame (data/generated/sat.json: { key: { src, bbox } }); a map
with no picture is drawn plain. The frames follow the page's own rules (site/js/sections/trails.js locator, parks.js
parkSpot, minimap.js projection), so keep them in step. Pictures are fetched once per frame (Thumbs, named by URL)
and the ones nothing uses any more are deleted.
"""
from __future__ import annotations

import json
import math
import re

from common import OUT, Thumbs, log, write_json

EXPORT = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export"


def projection_bbox(pts, pad=0.02, W=1000, aspect=0.45):
    """minimap.js projection(): the lon/lat box its W x H viewBox covers, for points fit with `pad` and `aspect`."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    k = math.cos(math.radians((y0 + y1) / 2))
    dx, dy = (x1 - x0) * k or 1e-6, (y1 - y0) or 1e-6
    H = round(W * aspect) if aspect else max(200, round(W * dy / dx))
    px = pad * W
    s = min((W - 2 * px) / dx, (H - 2 * px) / dy)
    ox, oy = (W - dx * s) / 2, (H - dy * s) / 2
    lon = lambda x: x0 + (x - ox) / (k * s)  # noqa: E731
    lat = lambda y: y0 + (H - y - oy) / s  # noqa: E731
    return [lon(0), lat(H), lon(W), lat(0)], H / W


def around(pts, grow, min_hw, min_hh):
    """trails.js: the trail's own extent, grown, at least min_hw x min_hh (half widths, degrees)."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    hw, hh = max((max(xs) - min(xs)) * grow, min_hw), max((max(ys) - min(ys)) * grow, min_hh)
    return [[cx - hw, cy - hh], [cx + hw, cy + hh]]


def corridor(s):
    return re.sub(r"\bAv\b\.?", "Avenue", re.sub(r"\bRd\b\.?", "Road", s or "")).strip()


def main() -> None:
    try:
        T = json.loads((OUT / "trails.json").read_text())
        P = json.loads((OUT / "parks.json").read_text())
    except (OSError, ValueError) as e:
        log(f"sat: no trails or parks data ({e}); nothing to do")
        return
    segs = T.get("segments", [])
    frames = {}  # key -> (frame points, pad, aspect)

    def open_group(names):
        pts = [p for s in segs if s.get("open") and s.get("name") in names for path in s["paths"] if len(path) > 1 for p in path]
        if pts:
            frames["open:" + "|".join(sorted(names))] = (around(pts, 0.8, 0.012, 0.007), 0.02, 0.45)

    # each open trail; the short ones together (trails.js shortTile: no page of its own and under a mile); Parks'
    # Bakers Creek & 8th Street loop
    manual = {t["seg"]: t for t in T.get("trails", [])}
    for city in (True, False):
        by = {}
        for s in segs:
            if s.get("open") and s.get("city") == city and s.get("name"):
                by[s["name"]] = by.get(s["name"], 0) + s["miles"]
        if not city:
            by = {n: m for n, m in by.items() if m >= 0.3}
        for n in by:
            open_group([n])
        short = [n for n, m in by.items() if not manual.get(n, {}).get("page") and (manual.get(n, {}).get("miles") or m) < 1]
        if len(short) > 1:
            open_group(short)
    open_group(sorted({s["name"] for s in segs if s.get("open") and s.get("name") and re.search(r"Bakers|8th", s["name"])}))

    # each planned corridor (trails.js plannedCorridors: 2 miles or more)
    by = {}
    for s in segs:
        if s.get("open"):
            continue
        n = corridor(s.get("corridor"))
        if n and not re.match(r"(?i)^(proposed trail$|from proposed)", n):
            by.setdefault(n, []).extend(p for path in s["paths"] if len(path) > 1 for p in path)
    for n, pts in by.items():
        if sum(s["miles"] for s in segs if not s.get("open") and corridor(s.get("corridor")) == n) >= 2:
            frames[f"plan:{n}"] = (around(pts, 0.8, 0.012, 0.007), 0.02, 0.45)

    # the Greenways & Trails tile's map (trails.js trailMap): the city's open trails, grown, data-shaped
    pts = [p for s in segs if s.get("open") and s.get("city") for path in s["paths"] for p in path]
    if pts:
        frames["tile:trails"] = (around(pts, 0.75, 0.04, 0.03), 0.04, None)

    # each park, close in (parks.js parkSpot)
    for p in P.get("parks", []):
        if p.get("lat"):
            frames[f"park:{p['name']}"] = ([[p["lon"] - 0.0018, p["lat"] - 0.0008], [p["lon"] + 0.0018, p["lat"] + 0.0008]], 0.02, 0.45)

    th, out = Thumbs("sat", width=640), {}
    for key, (frame, pad, aspect) in frames.items():
        bbox, ratio = projection_bbox(frame, pad=pad, aspect=aspect)
        w = 640 if key.startswith("park:") else 520  # parks close in: a little sharper
        url = f"{EXPORT}?bbox={','.join(f'{v:.5f}' for v in bbox)}&bboxSR=4326&imageSR=4326&size={w},{round(w * ratio)}&format=jpg&f=image"
        src = th.get(url)
        if src and not str(src).startswith("http"):
            out[key] = {"src": src, "bbox": [round(v, 6) for v in bbox]}
    th.prune()
    write_json("sat.json", {"source": "USGS National Map orthoimagery (public domain)", "maps": out})
    log(f"sat: {len(out)} of {len(frames)} little maps have an aerial picture")


if __name__ == "__main__":
    main()
