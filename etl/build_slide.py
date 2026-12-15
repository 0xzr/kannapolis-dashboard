"""The Kannapolis Slide Puzzle (Brad, Dec. 15, 2026): sliding-tile puzzles made from photographs of Kannapolis, the
first David Roman's photo of the Dale Earnhardt statue in the snow. Hand-kept in data/manual/slide.json, one entry per
puzzle with its photographer's credit and where to buy the print; this checks each photo is there and writes the
puzzles newest first."""
from __future__ import annotations

import json

from common import MANUAL, ROOT, log, write_json


def main():
    src = json.loads((MANUAL / "slide.json").read_text())
    puzzles = []
    for p in src["puzzles"]:
        if not (ROOT / "site" / p["photo"]).is_file():
            raise SystemExit(f"slide {p['slug']}: no photo at site/{p['photo']}")
        if not (p.get("photographer") and p.get("buy")):
            raise SystemExit(f"slide {p['slug']}: every photo needs its photographer and where to buy it")
        puzzles.append({k: v for k, v in p.items() if not k.startswith("_")})
    puzzles.sort(key=lambda p: p["published"], reverse=True)  # newest first
    log(f"slide: {len(puzzles)} puzzle(s), newest {puzzles[0]['title']}")
    write_json("slide.json", {**{k: v for k, v in src.items() if not k.startswith("_") and k != "puzzles"}, "puzzles": puzzles})


if __name__ == "__main__":
    main()
