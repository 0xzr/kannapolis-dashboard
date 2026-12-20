"""Dixie Cleaners, 307 Jackson Park Rd (Brad, Dec. 20, 2026): hours, the free pickup-and-delivery route, services and
the Request a Pickup link, all hand-kept from the shop's own pages in data/manual/dixie.json. Nothing is fetched: the
pickup button goes to the shop's customer portal (SMRT), whose robots.txt disallows all robots, so it is only linked."""
from __future__ import annotations

import json

from common import MANUAL, write_json


def main() -> None:
    info = json.loads((MANUAL / "dixie.json").read_text())
    for k in ("name", "address", "phone", "hours", "pickup", "route", "services"):
        if not info.get(k):
            raise ValueError(f"dixie.json is missing {k}")
    write_json("dixie.json", {k: v for k, v in info.items() if not k.startswith("_")})


if __name__ == "__main__":
    main()
