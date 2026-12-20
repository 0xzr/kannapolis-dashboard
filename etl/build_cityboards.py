"""The City's appointed boards and commissions, for the Public Meetings window (Brad, Dec. 19, 2026: "account for the
city's boards and commissions"). What each does, when it meets and its members' names and terms are kept by hand in
data/manual/cityboards.json, from the City's Boards & Commissions page and the member lists (PDFs) it links: the lists
also carry members' home addresses, phones and emails, which are left out on purpose.

Each run reads the City's page and compares the member-list links with the ones the hand-kept file was taken from.
New lists come each July; when a link changes, the board is marked `list_changed` (the window says the list may be out
of date and links the City's) and the log says so, until the file is updated by hand."""
from __future__ import annotations

import html
import json
import re
import urllib.parse
import urllib.request

from common import MANUAL, USER_AGENT, log, write_json


def page_lists(url: str) -> set[str]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    return {urllib.parse.unquote(html.unescape(h)).split("?")[0].rsplit("/", 1)[-1].strip()
            for h in re.findall(r'href="([^"]*/Boards and Commissions/Documents/[^"]+\.pdf[^"]*)"', page, re.I)}


def main() -> None:
    info = json.loads((MANUAL / "cityboards.json").read_text())
    try:
        live = page_lists(info["page"])
    except Exception as e:  # the hand-kept boards still publish
        log(f"cityboards: the City's Boards & Commissions page failed ({e}); member lists not checked this run")
        live = None
    for b in info["boards"]:
        if not b.get("list") or live is None:
            continue
        name = urllib.parse.unquote(b["list"]).rsplit("/", 1)[-1].strip()
        if name not in live:
            b["list_changed"] = True
            log(f"cityboards: {b['name']}: the City's page no longer links '{name}' (now: {sorted(live)}); update data/manual/cityboards.json")
    write_json("cityboards.json", {k: v for k, v in info.items() if not k.startswith("_")})


if __name__ == "__main__":
    main()
