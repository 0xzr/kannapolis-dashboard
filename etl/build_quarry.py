"""Kannapolis Quarry (Brad, Dec. 19, 2026): the Dec. 17 Kannapolis Quarry blast, caught on public seismometers (EarthScope)
and confirmed by Martin Marietta. A one-time story, hand-kept in data/manual/quarry.json with the Gilead station's
recordings reduced for the chart; this checks it and writes it for the site."""
from __future__ import annotations

import json

from common import MANUAL, log, write_json


def main():
    src = json.loads((MANUAL / "quarry.json").read_text())
    w = src.get("wave") or {}
    for k in ("ground", "air"):
        if len(w.get(k, {}).get("min", [])) != len(w.get(k, {}).get("max", [])) or not w.get(k, {}).get("max"):
            raise SystemExit(f"quarry: the {k} recording is missing or uneven")
    if not w.get("closeup", {}).get("values"):
        raise SystemExit("quarry: the close-up recording is missing")
    if not all(s.get("label") for s in src.get("sources", [])):
        raise SystemExit("quarry: every source needs a label")
    log(f"quarry: {src['headline'][:60]}…, {len(src['stations'])} stations")
    write_json("quarry.json", {k: v for k, v in src.items() if not k.startswith("_")})


if __name__ == "__main__":
    main()
