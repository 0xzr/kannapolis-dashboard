"""Kannapolis Time (a clock drawn as the sundial in Veterans Park; Brad, Dec. 19, 2026): its few facts and the
park's coordinates, from data/manual/sundial.json. The sun's position is worked out in the browser
(site/js/sections/sundial.js), so there's nothing to fetch."""
from __future__ import annotations

import json

from common import MANUAL, write_json


def main() -> None:
    info = json.loads((MANUAL / "sundial.json").read_text())
    for k in ("name", "lat", "lon", "about", "sources"):
        if not info.get(k):
            raise ValueError(f"sundial.json is missing {k}")
    write_json("sundial.json", {k: v for k, v in info.items() if not k.startswith("_")})


if __name__ == "__main__":
    main()
