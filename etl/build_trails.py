"""Greenways & Trails: the Carolina Thread Trail in and around Kannapolis (Brad, Dec. 26, 2026).

Read weekly from the Catawba Lands Conservancy's public map (https://catawbalands.org/where-we-conserve/map/, an ArcGIS
web map; its layers answer without a key):
  - the Thread Trail's segments around Kannapolis, each open or planned, with its route; a segment is "in Kannapolis"
    when most of its points fall inside the current city limits (boundaries.geojson);
  - the conservancy's public trailheads in Cabarrus County and its protected properties there (count and acres).
The trail details and the Thread Trail's own figures are hand-kept in data/manual/trails.json.
A failed read keeps the last copy.
"""
from __future__ import annotations

import html as htmllib
import json
import re
import time
import urllib.request

import arcgis
from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json

SVC = "https://services9.arcgis.com/RQ62G71gznBBWNMy/arcgis/rest/services"
SEGMENTS = f"{SVC}/CTT_Primary_Data_(Public)/FeatureServer/11/query"
TRAILHEADS = f"{SVC}/CLC_Trailheads(public)/FeatureServer/0/query"
PROPERTIES = f"{SVC}/CLC_PrimaryData_Public/FeatureServer/4/query"
AREA = "-80.76,35.38,-80.50,35.62"  # Kannapolis with Landis, China Grove's edge and north Concord


def inside(pt, rings) -> bool:
    x, y, hit = pt[0], pt[1], False
    for ring in rings:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                hit = not hit
    return hit


def city_rings() -> list:
    g = json.loads((OUT / "boundaries.geojson").read_text())
    cur = next(f for f in g["features"] if f["properties"].get("year") == "current")["geometry"]
    polys = cur["coordinates"] if cur["type"] == "MultiPolygon" else [cur["coordinates"]]
    return [ring for poly in polys for ring in poly]


def bbox(where: str = AREA) -> dict:
    return {"geometry": where, "geometryType": "esriGeometryEnvelope", "inSR": 4326, "spatialRel": "esriSpatialRelIntersects", "outSR": 4326}


def amenities(url: str) -> dict:
    """What a trail's page on the Thread Trail map lists: uses, difficulty, fees, pets, parking, restrooms, hours."""
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        page = r.read().decode("utf-8", "replace")
    out, heads = {}, list(re.finditer(r'DataGrid-heading[^>]*>\s*([^<]+?)\s*</div>', page))
    for i, m in enumerate(heads):
        chunk = page[m.end(): heads[i + 1].start() if i + 1 < len(heads) else m.end() + 3000]
        key = m.group(1).strip().lower()
        if key == "trail uses":
            out["uses"] = [htmllib.unescape(t).strip() for t in re.findall(r"<title[^>]*>([^<]+)</title>", chunk)]
        else:
            val = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.split(r"</div>", chunk)[0])).strip()
            if val:
                out[key] = htmllib.unescape(val)
    keep = {"uses": "uses", "difficulty": "difficulty", "fees": "fees", "pets": "pets", "parking spaces": "parking", "restrooms": "restrooms", "hours": "hours", "length": "length"}
    return {v: out[k] for k, v in keep.items() if out.get(k)}


def main() -> None:
    info = json.loads((MANUAL / "trails.json").read_text())
    prev = OUT / "trails.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    try:
        rings = city_rings()
        segs = arcgis._request(SEGMENTS, {"where": "1=1", "outFields": "Name,Miles,County,TrStatus,Surface,SegName", "returnGeometry": "true",
                                          "maxAllowableOffset": 0.00004, **bbox()})["features"]
        heads = arcgis._request(TRAILHEADS, {"where": "1=1", "outFields": "Trail,Address", "returnGeometry": "true", **bbox("-80.80,35.20,-80.30,35.65")})["features"]
        props = arcgis._request(PROPERTIES, {"where": "CountySimple='Cabarrus'", "outFields": "Tractname,Acres_Recorded,Method", "returnGeometry": "false"})["features"]
    except Exception as e:  # noqa: BLE001
        log(f"trails: couldn't read the Catawba Lands Conservancy's map ({e}); keeping the last copy")
        if old:
            write_json("trails.json", old)
        return
    out_segs = []
    for f in segs:
        a = f["attributes"]
        pts = [[round(x, 5), round(y, 5)] for path in f["geometry"]["paths"] for x, y in path]
        if len(pts) < 2:
            continue
        open_ = (a.get("TrStatus") or "").lower() == "open"
        out_segs.append({
            "name": (a.get("SegName") or a.get("Name") or "").strip(), "corridor": (a.get("Name") or "").strip(),
            "open": open_, "surface": a.get("Surface") or None, "miles": round(a.get("Miles") or 0, 3), "county": a.get("County"),
            "city": sum(inside(p, rings) for p in pts) * 2 > len(pts),
            "paths": [[[round(x, 5), round(y, 5)] for x, y in path] for path in f["geometry"]["paths"]],
        })
    if not out_segs:
        log("trails: the Thread Trail layer answered with no segments around Kannapolis; keeping the last copy")
        if old:
            write_json("trails.json", old)
        return
    tot = lambda pred: round(sum(s["miles"] for s in out_segs if pred(s)), 1)  # noqa: E731
    out = {k: v for k, v in info.items() if not k.startswith("_")}
    th = Thumbs("trails", width=520)  # the trail pages' photos, small (shown at most ~260 px wide)
    for item in out.get("trails", []) + out.get("preserves", []):
        if item.get("photo"):
            item["photo"] = {**item["photo"], "orig": item["photo"]["src"], "src": th.get(item["photo"]["src"])}
    th.prune()
    # each trail page's amenities (read with the routes; a page that fails keeps last week's)
    prev_am = {(x.get("seg") or x.get("name")): x.get("amenities") for x in old.get("trails", []) + old.get("preserves", [])}
    for item in out.get("trails", []) + out.get("preserves", []):
        if not item.get("page"):
            continue
        try:
            item["amenities"] = amenities(item["page"])
            time.sleep(1)
        except Exception as e:  # noqa: BLE001
            log(f"trails: couldn't read {item['page']} ({e}); keeping the last amenities")
            if prev_am.get(item.get("seg") or item.get("name")):
                item["amenities"] = prev_am[item.get("seg") or item.get("name")]
    out.update({
        "segments": out_segs,
        "miles": {"open_city": tot(lambda s: s["open"] and s["city"]), "open_area": tot(lambda s: s["open"]),
                  "planned_city": tot(lambda s: not s["open"] and s["city"]), "planned_area": tot(lambda s: not s["open"])},
        "trailheads": [{"trail": h["attributes"]["Trail"], "address": h["attributes"]["Address"], "lon": round(h["geometry"]["x"], 5), "lat": round(h["geometry"]["y"], 5)} for h in heads],
        "cabarrus": {"properties": len(props), "acres": round(sum(p["attributes"].get("Acres_Recorded") or 0 for p in props))},
    })
    write_json("trails.json", out)
    m = out["miles"]
    log(f"trails: {len(out_segs)} segments, {m['open_city']} mi open in Kannapolis, {m['planned_area']} mi planned around it; {len(heads)} trailheads")


if __name__ == "__main__":
    main()
