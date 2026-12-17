"""City Water & Sewer: the hand-checked snapshot in data/manual/watersewer.json (water quality report, wastewater
collections report, rates, services) plus a weekly look at the City's Water & Sewer page for newer reports.

The reports are PDFs published once a year with tables that change layout, so their numbers are transcribed by
hand (see the manual file's _source). This step reads the page's report links: when a newer Water Quality Report
or Wastewater Collections Report is posted, the widget says so and links to it until the snapshot is updated.
If the page can't be read, the snapshot is published as is.

It also reads the official compliance record: EPA's ECHO report for the system (PWSID NC0180065), which carries the
violations North Carolina (DEQ's Public Water Supply Section, enforcing the federal Safe Drinking Water Act) records,
with the State's actions on each. If ECHO can't be read, the last record read is kept."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

SITE = "https://www.kannapolisnc.gov"


def page_links(url: str) -> list[tuple[str, str]]:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        page = r.read().decode("utf-8", "ignore")
    out = []
    for href, label in re.findall(r'<a[^>]+href="([^"#]+)"[^>]*>(.*?)</a>', page, re.S):
        label = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", label))).strip()
        href = html.unescape(href)
        if href.startswith("/"):
            href = SITE + urllib.parse.quote(urllib.parse.unquote(href), safe="/?=&.-_%")
        out.append((label, href))
    return out


def newer_reports(info: dict, links: list[tuple[str, str]]) -> list[dict]:
    """Reports on the page newer than the snapshot's: a Water Quality Report for a later year, a Wastewater
    Collections Report for a later fiscal year."""
    found = []
    q = [(int(m.group(1)), h) for l, h in links if (m := re.match(r"(20\d\d) Water Quality Report", l))]
    if q and max(q)[0] > info["quality"]["year"]:
        y, h = max(q)
        found.append({"what": f"{y} Water Quality Report", "url": h})
    ww = [(m.group(1), h) for l, h in links if (m := re.search(r"Wastewater Annual Collections Report FY (20\d\d-\d\d)", l))]
    if ww and max(ww)[0] > info["sewer"]["fy"]:
        fy, h = max(ww)
        found.append({"what": f"Wastewater Collections Report FY {fy}", "url": h})
    return found


PWSID = "NC0180065"
ECHO_API = f"https://echodata.epa.gov/echo/dfr_rest_services.get_dfr?p_id={PWSID}&output=JSON"
ECHO_PAGE = f"https://echo.epa.gov/detailed-facility-report?fid={PWSID}"


def mdy(s: str | None) -> str | None:
    """ECHO's "04/28/2026" -> "2026-04-28"."""
    try:
        return dt.datetime.strptime(s.strip(), "%m/%d/%Y").date().isoformat() if isinstance(s, str) else None
    except ValueError:
        return None


def epa_record() -> dict:
    """Drinking water violations on record (SDWIS through ECHO), newest first, each with the State's actions."""
    with urllib.request.urlopen(urllib.request.Request(ECHO_API, headers={"User-Agent": USER_AGENT}), timeout=90) as r:
        res = json.loads(r.read())["Results"]
    # A missing response section is not an explicitly empty violations list.
    sources = res.get("ViolationsEnforcementActions", {}).get("Sources")
    if not isinstance(sources, list) or not sources:
        raise ValueError("no ECHO source records")
    viols = []
    for src in sources:
        if not isinstance(src.get("Violations"), list):
            raise ValueError("no ECHO violations list")
        for v in src["Violations"]:
            if not v:
                raise ValueError("empty ECHO violation row")
            if not v.get("ViolationID"):
                continue  # enforcement rows with no violation attached (old orders)
            begin = mdy(v.get("CompliancePeriodBeginDate"))
            category = v.get("ViolationCategoryDesc")
            if not begin or not isinstance(category, str) or not category.strip():
                raise ValueError("missing ECHO violation date or category")
            viols.append({"id": v["ViolationID"], "begin": begin, "end": mdy(v.get("CompliancePeriodEndDate")),
                          "rule": v.get("FederalRule"), "category": category, "status": v.get("Status"),
                          "resolved": mdy(v.get("ResolvedDate")),
                          "actions": sorted(({"date": mdy(e.get("EnforcementDate")), "what": e.get("EnforcementActionTypeDesc"), "agency": e.get("Agency")}
                                             for e in v.get("EnforcementActions") or []), key=lambda e: e["date"] or "")})
    extract = next((mdy(x.get("SystemExtractDate")) for x in (res.get("SystemExtractDates") or {}).get("Dates", []) if x.get("EPASystem") == "SDWIS"), None)
    if not extract:
        raise ValueError("missing SDWIS extract date")
    return {"pwsid": PWSID, "url": ECHO_PAGE, "data_as_of": extract, "violations": sorted(viols, key=lambda v: v["begin"] or "", reverse=True)}


def saved_record() -> dict | None:
    """Only a dated record from this same system is a usable fallback."""
    prev = OUT / "watersewer.json"
    if not prev.exists():
        return None
    try:
        record = json.loads(prev.read_text())["epa"]
        if record is None:
            return None
        if record["pwsid"] != PWSID or not isinstance(record["violations"], list):
            raise ValueError
        if dt.date.fromisoformat(record["data_as_of"]).isoformat() != record["data_as_of"]:
            raise ValueError
        for row in record["violations"]:
            if dt.date.fromisoformat(row["begin"]).isoformat() != row["begin"]:
                raise ValueError
            if not isinstance(row["category"], str) or not row["category"].strip() or not isinstance(row["actions"], list):
                raise ValueError
        return record
    except (KeyError, OSError, TypeError, ValueError):
        log("watersewer: couldn't read saved EPA record")
        return None


def main() -> None:
    info = json.loads((MANUAL / "watersewer.json").read_text())
    info.pop("_source", None)
    try:
        links = page_links(info["page"])
        newer = newer_reports(info, links)
        log(f"watersewer: {len(links)} links on the City page; " + (", ".join(n["what"] for n in newer) + " posted" if newer else "no newer reports"))
    except Exception as e:  # keep the snapshot
        newer = []
        log(f"watersewer: couldn't read the City page ({e}); publishing the snapshot")
    previous = saved_record()
    try:
        epa = epa_record()
        if previous and epa["data_as_of"] < previous["data_as_of"]:
            raise ValueError(f"older SDWIS extract from {epa['data_as_of']}")
        log(f"watersewer: EPA record (data as of {epa['data_as_of']}): {len(epa['violations'])} violations on record")
    except Exception as e:  # keep the last record read
        epa = previous
        log(f"watersewer: couldn't read EPA's record ({e}); {'keeping the last one' if epa else 'none published'}")
    write_json("watersewer.json", {**info, "newer": newer, "epa": epa})


if __name__ == "__main__":
    main()
