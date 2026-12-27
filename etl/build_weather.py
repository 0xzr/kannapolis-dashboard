"""Weather for Kannapolis from the National Weather Service API (api.weather.gov; free, no key).

The page fetches live weather itself (NWS allows browser requests). This step saves the API
endpoints for Kannapolis plus a snapshot, used as a fallback when the page is offline.
Raw NWS shapes are kept; the browser normalizes live and snapshot data the same way.
"""
from __future__ import annotations

import datetime as dt
import json
import math
import re
import time
import urllib.request

from common import OUT, USER_AGENT, log, write_json

LAT, LON = 35.4874, -80.6217  # Kannapolis city center (Cabarrus County, forecast zone NCZ072)
# A point inside the city limits on the Rowan County side (zone NCZ057), so an alert sent only for Rowan, where part of
# Kannapolis is, comes too (Brad, Dec. 27, 2026; the emergency banner, site/js/emergency.js). Checked against the current
# city limits (boundaries.geojson) and the weather service's /points answer.
ROWAN_LAT, ROWAN_LON = 35.535, -80.645
API = "https://api.weather.gov"
ALERTS = f"{API}/alerts/active?point={LAT},{LON}"
ALERTS_ROWAN = f"{API}/alerts/active?point={ROWAN_LAT},{ROWAN_LON}"


def get(url: str, retries: int = 3) -> dict:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(4 * attempt)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/geo+json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read())
        except Exception as e:
            last = e
    raise RuntimeError(f"NWS request failed ({url}): {last}")


def nws_time(value: object) -> dt.datetime | None:
    """A dated NWS instant, not a clock in the build machine's time zone."""
    stamp = r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:[0-5]\d)"
    if not isinstance(value, str) or not re.fullmatch(stamp, value, re.I):
        return None
    try:
        return dt.datetime.fromisoformat(value.upper().replace("Z", "+00:00"))
    except (ValueError, OverflowError):
        return None


def expiry(a: dict) -> dt.datetime | None:
    """Match weather.js: a CAP message needs a real event and a zoned validity limit."""
    if not (isinstance(a, dict) and isinstance(a.get("event"), str) and a["event"].strip()):
        return None
    if a.get("status") not in (None, "Actual", "Exercise", "System", "Test", "Draft"):
        return None
    if a.get("messageType") not in (None, "Alert", "Update", "Cancel", "Ack", "Error"):
        return None
    times = [nws_time(a[k]) for k in ("expires", "ends") if a.get(k) is not None]
    return min(times) if times and all(times) else None


def alert_key(a: dict) -> object:
    return a.get("id") or a.get("@id") or tuple(a.get(k) for k in ("event", "headline", "onset", "expires", "ends", "areaDesc"))


def alert_snapshot(previous: list) -> list:
    """Only complete feeds (including explicit empty lists) can replace every warning. Two points are read, the city
    center and the Rowan County side (Brad's emergency banner, Dec. 27, 2026), each alert once; one point not answering
    keeps the other's alerts plus the saved ones still in force, and neither answering raises (the saved list stays)."""
    rows, seen, missing = [], set(), 0
    for url in (ALERTS, ALERTS_ROWAN):
        try:
            raw = get(url)
        except RuntimeError as e:
            log(f"weather: couldn't read alerts at {url} ({e})")
            missing += 1
            continue
        got = raw.get("features") if isinstance(raw, dict) else None
        if not isinstance(got, list):
            missing += 1
            continue
        for f in got:
            props = f.get("properties") if isinstance(f, dict) else None
            if isinstance(props, dict):
                k = alert_key(props)
                try:
                    if k in seen:
                        continue
                    seen.add(k)
                except TypeError:
                    pass  # an unhashable field: kept once per list, and judged by expiry() below
            rows.append(f)
    if missing == 2:
        raise ValueError("no alert list")
    fresh = [f["properties"] for f in rows if isinstance(f, dict) and expiry(f.get("properties"))]
    if not missing and len(fresh) == len(rows) and all(a.get(k) is None or isinstance(a[k], str)
                                                       for a in fresh for k in ("description", "instruction")):
        return fresh

    log("weather: an alert list was missing or unreadable; keeping other unexpired warnings")
    key = alert_key

    replaced = []
    for a in fresh:
        if a.get("status") not in (None, "Actual") or a.get("messageType") in ("Ack", "Error"):
            continue
        replaced.append(key(a))
        if a.get("messageType") in ("Update", "Cancel") and isinstance(a.get("references"), list):
            replaced.extend(r.get("identifier") for r in a["references"] if isinstance(r, dict))
    now = dt.datetime.now(dt.timezone.utc)
    for old in previous:
        until = expiry(old)
        if not until or until <= now or old.get("status") not in (None, "Actual"):
            continue
        if old.get("messageType") not in (None, "Alert", "Update"):
            continue
        if key(old) not in replaced:
            fresh.append(old)
    return fresh


def forecast_periods(url: str) -> list[dict]:
    """Keep usable NWS periods before limiting the horizon, as weather.js does."""
    rows = get(url)["properties"]["periods"]
    if not isinstance(rows, list):
        raise ValueError("missing forecast periods")
    good = []
    for row in rows:
        temp = row.get("temperature") if isinstance(row, dict) else None
        if type(temp) not in (int, float) or not math.isfinite(temp):
            continue
        if nws_time(row.get("startTime")) is not None:
            good.append(row)
    if not good:
        raise ValueError("no usable forecast periods")
    return good


def forecast_snapshot() -> dict:
    pt = get(f"{API}/points/{LAT},{LON}")["properties"]
    station = get(pt["observationStations"])["features"][0]["properties"]
    urls = {
        "forecast": pt["forecast"],
        "hourly": pt["forecastHourly"],
        "alerts": ALERTS,
        "alertsRowan": ALERTS_ROWAN,
        "observation": f"{API}/stations/{station['stationIdentifier']}/observations/latest",
        "page": f"https://forecast.weather.gov/MapClick.php?lat={LAT}&lon={LON}",
    }
    forecast = forecast_periods(urls["forecast"])
    hourly = forecast_periods(urls["hourly"])[:48]
    try:
        observation = get(urls["observation"])["properties"]
    except (RuntimeError, KeyError, TypeError):
        observation = None  # stations occasionally have no recent report
    log(f"weather: {pt['gridId']} {pt['gridX']},{pt['gridY']}, station {station['stationIdentifier']}, "
        f"{len(forecast)} periods")
    return {
        "location": "Kannapolis, NC",
        "office": pt["gridId"],
        "station": {"id": station["stationIdentifier"], "name": station["name"]},
        "urls": urls,
        "snapshot": {"forecast": forecast, "hourly": hourly, "observation": observation},
    }


def main() -> None:
    try:
        old = json.loads((OUT / "weather.json").read_text())
    except FileNotFoundError:
        old = {}
    except ValueError:
        log("weather: unreadable saved snapshot")
        old = {}
    saved = old.get("snapshot") if isinstance(old, dict) else None
    previous = saved.get("alerts") if isinstance(saved, dict) else None
    previous = previous if isinstance(previous, list) else []
    try:
        data = forecast_snapshot()
    except (RuntimeError, KeyError, TypeError, IndexError, ValueError) as e:
        if not isinstance(saved, dict) or not old.get("generated") or not old.get("urls"):
            raise  # a first build still needs the point's forecast endpoints
        log(f"weather: couldn't read forecast ({e}); keeping the saved forecast date")
        data = old  # common.write_json preserves the original generated date
    try:
        alerts = alert_snapshot(previous)
    except (RuntimeError, ValueError) as e:
        log(f"weather: couldn't read alerts ({e}); keeping the saved list")
        alerts = previous
    data["snapshot"]["alerts"] = alerts
    write_json("weather.json", data)


if __name__ == "__main__":
    main()
