"""Jobs tab: current openings at each employer, harvested weekly with the scrapers from
https://github.com/bradspry/kannapolis-jobs (each one already filtered to the Kannapolis area).

Unlike every other step, this one needs third-party packages (requests, playwright + Chromium) and
a checkout of kannapolis-jobs, so it isn't part of run_all.py: the weekly "Refresh jobs" workflow runs
it on its own. Locally:

    git clone https://github.com/bradspry/kannapolis-jobs .kannapolis-jobs
    python3 etl/build_jobs.py              # every employer
    python3 etl/build_jobs.py kcs atrium   # just these (the rest keep last week's results)
    python3 etl/build_jobs.py --daily      # every employer not marked "weekly" (the daily run)

Employers, sectors and careers pages are machine-parsed into data/manual/jobs.json. An employer whose
harvest fails keeps its previous results, marked with the date they're from.
Each opening also carries first_seen: the date a harvest first found it (matched by its posting URL, or by
title and location when there's no URL), carried forward from the previous jobs.json. Openings already listed
when tracking began (tracking_since) have no first_seen, so the first run doesn't call everything new.
Note: the robots.txt of governmentjobs.com (City of Kannapolis, Cabarrus County), PeopleAdmin (UNC
Charlotte, RCCC, UNC, NC State, App State, UNCG) and UltiPro (Standard Process) asks automated
clients not to fetch; they're harvested anyway, once a week, by the owner's decision (Nov 2026): those nine are
marked "weekly" in data/manual/jobs.json and left out of the daily run (Dec 2026: everyone else daily)."""
from __future__ import annotations

import urllib.request
import html
import ast
import contextlib
import datetime as dt
import importlib
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import USER_AGENT, MANUAL, OUT, kannapolis_today, log, write_json  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
KJ = Path(os.environ.get("KANNAPOLIS_JOBS", ROOT / ".kannapolis-jobs"))
STALE_DAYS = 7  # a failing employer's last good openings are shown this long, then dropped
# Atrium, Food Lion and Chick-fil-A Supply catch their own request errors, print this line and hand back whatever they
# had read, so a timeout looked like "no openings" (Dec. 17, 2026: Chick-fil-A Supply's 2 openings vanished from the
# Jobs tab). kannapolis-jobs' page_ok() raises instead, "so it's never mistaken for no openings"; this does the same.
REQUEST_FAILED_RE = re.compile(r"^\s*Request failed\b.*$", re.MULTILINE)

# Same patterns as kannapolis-jobs' --part-time and --evening filters (run.py, which can't be imported
# here because it also loads the Indeed modules). Keep in step with that file.
PART_TIME_RE = re.compile(
    r"^(?=.*part[\s-]*time)"
    r"|^(?!.*therap)(?=.*(?<![A-Za-z])(?<!OT/)(?-i:P/?T)(?!/OT)(?![A-Za-z]))",
    re.IGNORECASE,
)
EVENING_RE = re.compile(
    r"(?<!\w)(?:evenings?|nights?|overnight|twilight"
    r"|swing\s*shift|closing\s*shift"
    r"|(?:2nd|second|3rd|third)\s*shift"
    r"|after[\s-]*school"
    r"|pm)(?!\w)"
    r"|\d\s*(?::\d{2})?\s*pm(?!\w)",
    re.IGNORECASE,
)


class _Echo:
    """The scraper's console output, passed through to the run's log and kept to be read afterwards."""

    def __init__(self, out):
        self.out, self.text = out, []

    def write(self, s: str) -> int:
        self.text.append(s)
        return self.out.write(s)

    def flush(self) -> None:
        self.out.flush()


def harvest(scraper_path: str) -> list[dict]:
    module, cls = scraper_path.rsplit(".", 1)
    scraper = getattr(importlib.import_module(f"scrapers.{module}"), cls)()
    echo = _Echo(sys.stdout)
    with contextlib.redirect_stdout(echo):
        found = list(scraper.fetch(""))
    if failed := REQUEST_FAILED_RE.search("".join(echo.text)):  # a partial list is not the employer's whole list either
        raise RuntimeError(f"{failed.group(0).strip()[:160]}: keeping the last list")
    seen, jobs = set(), []
    for j in found:
        url = (j.url or "").strip()  # left as the scraper gives it: first_seen is matched by URL
        # Some scrapers hand back raw HTML text (Corning: "Health &amp; Safety"); decoded here so the tab and jobs.rss show "&".
        title = re.sub(r"\s+", " ", html.unescape(j.title or "")).strip()
        if not title or url in seen:
            continue
        seen.add(url)
        sched = getattr(j, "schedule", "") or ""  # when the source says (Target); otherwise the title tells
        jobs.append({"title": title, "location": re.sub(r"\s+", " ", html.unescape(j.location or "")).strip(), "url": url,
                     "part_time": bool(PART_TIME_RE.search(title)) or bool(re.match(r"part[\s-]*time", sched, re.I)), "evening": bool(EVENING_RE.search(title)),
                     **({"department": dept} if (dept := re.sub(r"\s+", " ", html.unescape(getattr(j, "department", "") or "")).strip()) else {}),
                     **({"schedule": sched} if sched else {})})
    jobs.sort(key=lambda x: x["title"].lower())
    return jobs


def school_bus_rules() -> tuple[list[str], re.Pattern, re.Pattern]:
    """kannapolis-jobs' --school-bus filter, read from run.py without running it (run.py imports the
    Indeed modules): SCHOOL_BUS_MODULES (the districts, in report order), SCHOOL_BUS_RE and
    SCHOOL_BUS_EXCLUDE_RE. Reading them keeps this widget in step with the harvester."""
    tree = ast.parse((KJ / "run.py").read_text())
    found = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name, val = node.targets[0].id, node.value
            if name == "SCHOOL_BUS_MODULES":
                found[name] = list(ast.literal_eval(val))
            elif name in ("SCHOOL_BUS_RE", "SCHOOL_BUS_EXCLUDE_RE") and isinstance(val, ast.Call) and val.args:
                flags = re.IGNORECASE if "IGNORECASE" in ast.dump(val) else 0
                found[name] = re.compile(ast.literal_eval(val.args[0]), flags)
    missing = {"SCHOOL_BUS_MODULES", "SCHOOL_BUS_RE", "SCHOOL_BUS_EXCLUDE_RE"} - found.keys()
    if missing:
        raise RuntimeError(f"jobs: kannapolis-jobs run.py no longer defines {', '.join(sorted(missing))}")
    return found["SCHOOL_BUS_MODULES"], found["SCHOOL_BUS_RE"], found["SCHOOL_BUS_EXCLUDE_RE"]


def school_bus(employers: list[dict]) -> dict:
    """The School Bus Drivers widget: --school-bus run over the districts' openings already harvested."""
    modules, keep, drop = school_bus_rules()
    by_slug = {e["slug"]: e for e in employers}
    out = []
    for slug in modules:
        e = by_slug.get(slug)
        if not e:
            continue
        jobs = sorted((j for j in e["jobs"] if keep.search(j["title"]) and not drop.search(j["title"])), key=lambda j: j["title"].lower())
        out.append({"slug": slug, "name": e["name"], "short": e.get("short") or e["name"], "careers": e.get("careers"),
                    "fetched": e.get("fetched"), "error": bool(e.get("error")), "jobs": [{**{k: j[k] for k in ("title", "location", "url", "part_time")}, **{k: j[k] for k in ("first_seen", "evening", "department") if j.get(k)}} for j in jobs]})  # the optional fields jobs.js tags() reads (the New tag needs first_seen)
    log(f"jobs: school bus: {', '.join(f'{d['name']} {len(d['jobs'])}' for d in out)}")
    return {"districts": out, "filter": "--school-bus"}


def retained_school_bus(previous: dict | None, employers: list[dict]) -> dict | None:
    """Without the filter we can confirm previous matches, not classify new jobs.
    Never bring back an opening the employer list has already dropped."""
    if not isinstance(previous, dict) or not isinstance(previous.get("districts"), list):
        return None

    def identity(job):
        if not isinstance(job, dict):
            return None
        fields = job.get("url"), job.get("title"), job.get("location")
        return fields if all(isinstance(v, str) for v in fields) and fields[1] else None

    current = {e["slug"]: e for e in employers}
    districts = []
    for d in previous["districts"]:
        if not isinstance(d, dict) or not isinstance(d.get("slug"), str) or d["slug"] not in current:
            continue
        emp = current[d["slug"]]
        live = {identity(j) for j in emp["jobs"]} - {None}
        saved = d.get("jobs")
        matches = [j for j in saved if identity(j) in live] if isinstance(saved, list) else []
        # Keep the original check date. A failed read is still a warning.
        districts.append({**d, "jobs": matches, **({"error": True} if emp.get("error") else {})})
    return {**previous, "districts": districts}


def job_key(j: dict) -> str:
    return j.get("url") or f"{j['title'].lower()}|{j.get('location', '').lower()}"


def stamp(jobs: list[dict], old_jobs: list[dict], today: str, baseline: bool) -> None:
    """first_seen for each opening: kept from last time, today if it's new, None for the first run's baseline."""
    before = {job_key(j): j.get("first_seen") for j in old_jobs}
    for j in jobs:
        k = job_key(j)
        j["first_seen"] = before[k] if k in before else (None if baseline else today)


def recent_read(old: dict, today: str) -> bool:
    """Use the same grace period whether a failed source is retried or skipped."""
    try:
        age = dt.date.fromisoformat(today) - dt.date.fromisoformat(old.get("fetched"))
    except (TypeError, ValueError):
        return False
    return 0 <= age.days <= STALE_DAYS


# An employer's own careers page can say its job board is down (Dec. 22, 2026, from Lowes Foods' page: "Our
# careers site is temporarily unavailable. Please click here to complete a candidate interest form"). When a read fails,
# that page (the employer's `notice_page`) is read for such a notice; the sentence is kept word for word, with its link.
NOTICE = re.compile(r"(?is)([^<>.]*careers? (?:site|page|portal) is (?:temporarily |currently )?(?:unavailable|down|offline)[^<>]*?\.)(.{0,600})")


def site_notice(emp: dict) -> dict | None:
    """The notice as a dict; {} when the page was read and has none (or there is no page); None when it couldn't be read."""
    if not emp.get("notice_page"):
        return {}
    try:
        req = urllib.request.Request(emp["notice_page"], headers={"User-Agent": USER_AGENT})
        page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    except Exception:  # noqa: BLE001  no notice to read: the failure is shown as usual
        return None
    m = NOTICE.search(page)
    if not m:
        return {}
    flat = lambda x: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()
    rest = m.group(2)
    link = re.search(r'href="([^"]+)"[^>]*>(.*?)</a>', rest, re.S)
    tail = flat(re.split(r"</p>|</div>", rest, maxsplit=1)[0])
    text = re.sub(r"\s+([.,])", r"\1", f"{flat(m.group(1))} {tail}").strip()
    return {"text": text, "url": html.unescape(link.group(1)) if link else emp["notice_page"], "link_text": flat(link.group(2)) if link else None,
            "page": emp["notice_page"]}


def current_notice(emp: dict, old: dict) -> dict | None:
    """The employer's own "job board is down" notice now. Only when its page can't be read does the last read's notice
    stand (fork): a page read without the notice means the board is back, so a scraper failure then is reported, not
    hidden behind an old notice."""
    note = site_notice(emp)
    return old.get("notice") if note is None else (note or None)


def main(only: list[str] | None = None, daily: bool = False) -> None:
    if not (KJ / "scrapers" / "base.py").exists():
        raise SystemExit(f"jobs: no kannapolis-jobs checkout at {KJ} (git clone https://github.com/bradspry/kannapolis-jobs {KJ})")
    sys.path.insert(0, str(KJ))
    info = json.loads((MANUAL / "jobs.json").read_text())
    prev_file = OUT / "jobs.json"
    prev_all = json.loads(prev_file.read_text()) if prev_file.exists() else {}
    prev = {e["slug"]: e for e in prev_all.get("employers", [])}
    today = kannapolis_today().isoformat()  # Kannapolis's day: an evening run on UTC would date new jobs tomorrow
    tracking_since = prev_all.get("tracking_since") or today  # the first run with first_seen dates is the baseline
    out, failed = [], []
    for emp in info["employers"]:
        slug = emp["slug"]
        if emp.get("paused"):  # can't be read honestly (data/manual/jobs.json says why): not requested, no widget
            log(f"jobs: {emp['name']} paused ({emp['paused']}); skipped")
            continue
        if (only and slug not in only) or (daily and emp.get("weekly")):
            if slug in prev:
                old = prev[slug]
                saved = {**emp, **{k: old[k] for k in ("jobs", "fetched", "error") if k in old}}
                # A failed weekly check may be exactly seven days from the last good one.
                # Don't repeat those stale openings until the following week's attempt.
                if saved.get("error") and saved.get("jobs") and not recent_read(saved, today):
                    saved["jobs"] = []
                    log(f"jobs: {emp['name']}: expired last-known openings from {old.get('fetched')}")
                out.append(saved)
            continue
        t0 = time.time()
        had = len(prev.get(slug, {}).get("jobs", []))

        def read():
            jobs = harvest(emp["scraper"])
            if not jobs and had >= 3:  # a sudden zero is a scraper that read the page wrong (Dec 2, 2026: KCS on GitHub's servers), not every job filled
                raise RuntimeError(f"0 openings found, {had} last time: keeping the last list")
            return jobs
        try:
            try:
                jobs = read()
            except Exception as e:  # noqa: BLE001 — a slow moment at the site (Dec. 15, 2026: City and County timed out): once more after a pause
                log(f"jobs: {emp['name']}: {type(e).__name__}: {str(e)[:120]}; trying once more in 30 s")
                time.sleep(30)
                jobs = read()
            # An employer harvested for the first time since tracking began is its own baseline too.
            stamp(jobs, prev.get(slug, {}).get("jobs", []), today, baseline=tracking_since == today or slug not in prev)
            out.append({**emp, "jobs": jobs, "fetched": today})
            log(f"jobs: {emp['name']}: {len(jobs)} openings ({time.time() - t0:.0f}s)")
        except Exception as e:  # noqa: BLE001 — one employer's site changing mustn't stop the rest
            failed.append(slug)
            old = prev.get(slug, {})
            # A week of failed reads: its old openings are dropped rather than shown as current (Dec. 8, 2026); the
            # widget then links the careers site, and the next good read brings it back.
            fresh = recent_read(old, today)
            keep = old.get("jobs", []) if fresh else []
            row = {**emp, "jobs": keep, "fetched": old.get("fetched"), "error": f"{type(e).__name__}: {e}"[:300]}
            # the employer says its job board is down: say so, in its words, with its own way in; no old openings. If its page
            # can't be read this time (lowesfoods.com often times out), the notice from the last read stands.
            note = current_notice(emp, old)
            if note:
                row.update(jobs=[], notice=note)
                failed.pop()  # a known outage, by the employer's own word: not a harvester problem (Dec. 28, 2026: "quiet that daily alert")
                out.append(row)
                log(f"jobs: {emp['name']}: board down by its own notice (\"{note['text'][:120]}\"); last good read {old.get('fetched') or 'never'}")
                continue
            out.append(row)
            log(f"jobs: {emp['name']} FAILED ({type(e).__name__}: {str(e)[:160]}); "
                + (f"keeping results from {old['fetched']} ({len(keep)} openings)" if fresh else f"last good read {old.get('fetched') or 'never'}, outside the {STALE_DAYS}-day window: its openings are dropped, the careers site is linked"))
    for e in out:
        e.pop("scraper", None)
    total = sum(len(e["jobs"]) for e in out)
    log(f"jobs: {total} openings at {len(out)} employers" + (f"; failed: {', '.join(failed)}" if failed else ""))
    new = sum(1 for e in out for j in e["jobs"] if j.get("first_seen") == today)
    log(f"jobs: {new} new since the last harvest (tracking since {tracking_since})")
    try:  # the widget reads its rules from kannapolis-jobs' run.py; if those move, the harvest above is still written
        sb = school_bus(out)
    except Exception as e:  # noqa: BLE001
        log(f"jobs: school bus FAILED ({type(e).__name__}: {e}); keeping only prior matches still listed")
        sb = retained_school_bus(prev_all.get("school_bus"), out)
    write_json("jobs.json", {"repo": info["repo"], "sectors": info["sectors"], "tracking_since": tracking_since, "employers": out, "school_bus": sb})
    if len(failed) > len(info["employers"]) // 2:
        raise SystemExit(f"jobs: {len(failed)} of {len(info['employers'])} employers failed")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--daily"]
    main(args or None, daily="--daily" in sys.argv[1:])
