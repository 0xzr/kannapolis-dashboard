"""Charging an electric car at home (a card in the Gas Prices window; Brad, Dec. 19, 2026: "how much cost to fill
electric car … full charge, half charge costs").

The price of electricity: the U.S. Energy Information Administration's Electric Power Monthly, Table 5.6.A, the
average price North Carolina homes paid (Residential, cents per kWh, every rider and fee included), read daily; it
changes once a month. Duke Energy's own rate sheets refuse automated readers, and a base rate alone would leave out
the riders, so the state average is the honest number, and it's labeled as one.

The cars: data/manual/ev.json, copied by hand. First choice, EPA's fueleconomy.gov: each car's range and the electricity
it draws from the wall per 100 miles (charging losses included); a full charge = kWh/100 mi x range / 100. While that
site was down (Dec. 2026), the carmakers' own pages: EPA-estimated range and battery capacity; a full charge = the
battery's kWh (what it holds; the wall gives a little more).
"""
from __future__ import annotations

import html
import json
import re
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

EIA = "https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a"


def cells(row: str) -> list[str]:
    return [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"(?s)<t[hd][^>]*>(.*?)</t[hd]>", row)]


def read_eia() -> dict:
    req = urllib.request.Request(EIA, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        page = r.read().decode("utf-8", "replace")
    rows = [cells(x) for x in re.findall(r"(?s)<tr[^>]*>(.*?)</tr>", page)]
    groups = next(r for r in rows if r[:2] == ["", "Residential"])  # Residential, Commercial, ...
    months = next(r for r in rows if r and r[0].startswith("Census Division"))
    nc = next(r for r in rows if r and r[0] == "North Carolina")
    if groups[1] != "Residential" or len(nc) != len(months):
        raise ValueError("Table 5.6.A changed shape")
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", page)))
    released = re.search(r"Release Date: ([A-Z][a-z]+ \d{1,2}, \d{4})", text)
    return {"cents": float(nc[1]), "month": months[1], "year_ago": float(nc[2]), "released": released.group(1) if released else None}


def main() -> None:
    info = json.loads((MANUAL / "ev.json").read_text())
    prev = OUT / "ev.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    try:
        power = read_eia()
        log(f"ev: NC homes paid {power['cents']}¢ a kWh in {power['month']} (EIA, released {power['released']})")
    except Exception as e:  # noqa: BLE001
        if not old.get("power"):
            log(f"ev: couldn't read EIA's Table 5.6.A ({e}) FAILED, and no earlier copy")
            return
        log(f"ev: couldn't read EIA's Table 5.6.A ({e}) FAILED; keeping {old['power']['month']}")
        power = old["power"]
    cars = []
    for c in info["cars"]:
        if not c.get("range"):
            continue  # not copied yet
        if c.get("kwh_100mi"):  # EPA's wall figure, charging losses included
            kwh, basis = c["kwh_100mi"] * c["range"] / 100, "wall"
        elif c.get("battery_kwh"):  # the carmaker's battery capacity: what the battery holds
            kwh, basis = c["battery_kwh"], "battery"
        else:
            continue
        cars.append({**c, "basis": basis, "kwh_full": round(kwh, 1), "full": round(kwh * power["cents"] / 100, 2),
                     "per_mile": round(kwh / c["range"] * power["cents"] / 100, 4)})
    write_json("ev.json", {**{k: v for k, v in info.items() if not k.startswith("_") and k != "cars"},
                           "power": {**power, "url": EIA}, "cars": cars})


if __name__ == "__main__":
    main()
