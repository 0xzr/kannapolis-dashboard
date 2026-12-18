"""Eat Cakes Bakery (141 West Ave): read its Bakesy storefront once a day, so starting prices, sizes, flavors, the
order policies and the featured product follow the bakery's own page.

Bakesy's storefront (bakesy.shop) is a JavaScript app: the page has no text until a browser runs it. Its data server
(api.bakesy.app) asks automated readers to stay out (robots.txt: Disallow /), so it isn't called directly: the public
page (bakesy.shop's robots.txt allows everything) is opened in headless Chromium with the dashboard's honest User-Agent
and read as a visitor sees it. That needs Playwright, so this step runs in the "Refresh jobs" workflow, which has it.

Hand-kept in data/manual/eatcakes.json: hours (the bakery's Facebook page), address (Explore Cabarrus), photos, how to
order, and the snapshot of everything read here, used until the first read and whenever a read fails (then the last
copy is kept and the failure goes to the Harvester problems issue).
"""
from __future__ import annotations

import json
import re

from common import MANUAL, OUT, USER_AGENT, log, write_json

PAGE = "https://bakesy.shop/b/eat-cakes-bakery"
SECTIONS = {"CAKES": "Cakes", "CUPCAKES": "Cupcakes", "CHEESECAKES": "Cheesecakes", "COOKIE CAKES": "Cookie cakes"}


def read_page() -> str:
    from playwright.sync_api import sync_playwright  # only here: the rest of the pipeline is standard library
    with sync_playwright() as p:
        b = p.chromium.launch()
        try:
            pg = b.new_page(user_agent=USER_AGENT)
            pg.goto(PAGE, timeout=60000)
            pg.wait_for_selector("text=Product Information", timeout=30000)
            pg.wait_for_timeout(1500)
            return pg.inner_text("body")
        finally:
            b.close()


def money(s: str) -> str:
    m = re.search(r"\$\s*(\d+(?:\.\d\d)?)", s)
    return f"${m.group(1).removesuffix('.00')}" if m else ""


def flavors(line: str) -> list[str]:
    items = [x.strip().rstrip(".") for x in line.split(":", 1)[1].split(",")]
    items = [re.sub(r"^(or|and) ", "", x) for x in items if x]
    if len(items) == 1 and " or " in items[0]:
        items = [x.strip() for x in items[0].split(" or ")]
    return [x[:1].upper() + x[1:] for x in items]


def parse(text: str, menu: list[dict]) -> dict:
    """Sizes, prices and flavors from the page's 'Product Information' section; policies; the featured product."""
    out: dict = {}
    info = text.split("Product Information", 1)[1]
    blocks = re.split(r"\n\S*\s*(CAKES|CUPCAKES|CHEESECAKES|COOKIE CAKES)\s*\n", "\n" + info)
    found = {}
    for head, body in zip(blocks[1::2], blocks[2::2]):
        sizes, flav = [], []
        for line in (x.strip(" \t•·-") for x in body.splitlines()):
            if re.search(r"starts at \$", line, re.I):
                size = re.split(r"[;:]", line)[0].strip()
                size = re.sub(r"(\d+) inch (\d)-layer", r"\1 inch, \2 layers", size)
                feeds = re.search(r"feeds ([\d–-]+)", line)
                sizes.append([size, f"from {money(line)}", f"feeds {feeds.group(1).replace('-', '–')}" if feeds else ""])
            elif re.match(r"(cake |cookie )?flavors\s*:", line, re.I):
                flav = flavors(line)
        found[SECTIONS[head]] = (sizes, flav)
    if len(found) < 4 or not all(f for _, f in found.values()):
        raise RuntimeError(f"the Product Information section didn't parse (found {sorted(found)})")
    new = []
    for m in menu:
        sizes, flav = found.get(m["title"], ([], []))
        new.append({**m, "sizes": sizes or m["sizes"], "flavors": flav or m["flavors"]})  # cupcakes: "by the dozen" has no size line
    out["menu"] = new
    pol = {}
    for key, label in (("Order Minimum", "Order minimum"), ("Typical Deposit", "Deposit"), ("Typical Lead Time", "Lead time")):
        m = re.search(rf"{key}\s*:?\s*\n?\s*([^\n]+)", text)
        if m:
            pol[label] = m.group(1).strip()
    rush = re.search(r"\$(\d+) rush fee", text)
    out["policy_values"] = {**pol, **({"Rush fee (cakes inside a week)": f"${rush.group(1)}"} if rush else {})}
    feat = re.search(r"Featured Products\s*\n+([^\n]+)\n+\$(\d+(?:\.\d\d)?)", text)
    if feat:
        out["featured_name"], out["featured_price"] = feat.group(1).strip(), f"${feat.group(2).removesuffix('.00')}"
    out["phone_seen"] = "704-933-2253" in text
    return out


def merge(base: dict, got: dict) -> dict:
    d = {**base, "menu": got["menu"]}
    vals = got["policy_values"]
    d["policies"] = [[k, vals.get(k, v) if k != "Deposit" else (f"{vals[k]}, by invoice" if k in vals else v)] for k, v in base["policies"]]
    if got.get("featured_name"):
        f = dict(base["featured"])
        if f.get("match", "").lower() not in got["featured_name"].lower():  # a different featured product: its own name, no hand-written detail or photo
            f = {"name": got["featured_name"], "detail": "", "photo": None}
        f["price"] = got["featured_price"]
        d["featured"] = f
    d["read"] = True
    return d


def main() -> None:
    base = json.loads((MANUAL / "eatcakes.json").read_text())
    last = OUT / "eatcakes.json"
    try:
        got = parse(read_page(), base["menu"])
    except Exception as e:  # noqa: BLE001 - one bakery's page shouldn't stop the run
        if last.exists():
            log(f"eatcakes: couldn't read the Bakesy page ({e}); keeping the last copy")
            return
        log(f"eatcakes: couldn't read the Bakesy page ({e}); writing the hand-kept snapshot")
        write_json("eatcakes.json", base)
        return
    if not got["phone_seen"]:
        log("eatcakes: the bakery's phone number is no longer on its Bakesy page; check data/manual/eatcakes.json")
    write_json("eatcakes.json", merge(base, got))


if __name__ == "__main__":
    main()
