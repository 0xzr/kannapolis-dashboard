"""The weekly Google Analytics report (Brad, Dec. 16, 2026): what visitors opened last week, Monday through Sunday, and
how that compares with the week before, written as Markdown for Brad to read. With --daily, the same for yesterday,
compared with the same day a week before (weekdays and weekends differ; Brad asked for a daily one the same day).

Read with the Google Analytics Data API as the read-only service account ga-reader@kannapolis-talk.iam.gserviceaccount.com
(a Viewer on property 565722171). The key is the JSON in GA_KEY (a secret) or the file GA_KEY_FILE
(default .secrets/ga-key.json, never committed).

Opens: each widget's window is sent as its own page view at /<widget id>/ (site/js/analytics.js). Showings: the
widget_view event, a tile at least half on screen for a second, once per tile, tab and page load (added Dec. 16, 2026).
Opens per showing needs the event parameter widget_id registered in GA as a custom dimension ("Widget"); until it is,
the report says so and lists opens alone. Opens mostly follow where Home puts a tile, so opens per showing is the
fairer measure of what people want, and small counts are noise: the report marks anything under 10 showings.

  python3 etl/ga_weekly.py            # last week's report to stdout
  python3 etl/ga_weekly.py --daily    # yesterday's
  python3 etl/ga_weekly.py --out f.md

Google searches come from Search Console (property https://kannapolistalk.com/), read view-only as Brad: Search Console
wouldn't add the service account, so it's his own sign-in (Google Cloud project kannapolis-talk, the "Kannapolis Talk
reports" OAuth app, scope webmasters.readonly), saved as GSC_TOKEN_FILE (default .secrets/gsc-token.json). Without that
file the section is left out. Search Console runs two or three days behind, so the daily report shows the latest week.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys
from zoneinfo import ZoneInfo

from google.analytics.data_v1beta import BetaAnalyticsDataClient
from google.analytics.data_v1beta.types import DateRange, Dimension, Filter, FilterExpression, Metric, OrderBy, RunReportRequest
from google.oauth2 import service_account

PROPERTY = "properties/565722171"
TABS = {"home", "city", "news", "schools", "food", "fun", "jobs", "transportation", "shopping", "entertainment"}
SITE = " | Kannapolis Talk"
FEW = 10  # under this many showings, a rate is noise


def client() -> BetaAnalyticsDataClient:
    raw = os.environ.get("GA_KEY")
    info = json.loads(raw) if raw else json.load(open(os.environ.get("GA_KEY_FILE", ".secrets/ga-key.json")))
    creds = service_account.Credentials.from_service_account_info(info, scopes=["https://www.googleapis.com/auth/analytics.readonly"])
    return BetaAnalyticsDataClient(credentials=creds)


def report(c, start: str, end: str, dims: list[str], metrics: list[str], event: str | None = None, limit: int = 250) -> list[tuple]:
    req = RunReportRequest(property=PROPERTY, date_ranges=[DateRange(start_date=start, end_date=end)],
                           dimensions=[Dimension(name=d) for d in dims], metrics=[Metric(name=m) for m in metrics],
                           order_bys=[OrderBy(metric=OrderBy.MetricOrderBy(metric_name=metrics[0]), desc=True)], limit=limit)
    if event:
        req.dimension_filter = FilterExpression(filter=Filter(field_name="eventName", string_filter=Filter.StringFilter(value=event)))
    rows = c.run_report(req).rows
    return [tuple(v.value for v in r.dimension_values) + tuple(float(v.value) for v in r.metric_values) for r in rows]


def opens(c, start: str, end: str) -> dict[str, dict]:
    """Widget opens by id, from the page views at /<id>/ (a widget's title changes with the day: "Upcoming City Council
    Meeting"; its id doesn't). Tab pages are left out."""
    out: dict[str, dict] = {}
    for path, title, views, users in report(c, start, end, ["pagePath", "pageTitle"], ["screenPageViews", "totalUsers"]):
        wid = path.strip("/")
        if not wid or "/" in wid or wid in TABS or not title.endswith(SITE):
            continue
        o = out.setdefault(wid, {"title": title.removesuffix(SITE), "opens": 0, "people": 0})
        o["opens"] += int(views)
        o["people"] += int(users)  # an approximation when a widget had two titles in the week
    return out


def showings(c, start: str, end: str) -> dict[str, int] | None:
    try:
        return {wid: int(n) for wid, n in report(c, start, end, ["customEvent:widget_id"], ["eventCount"], event="widget_view")}
    except Exception as e:  # noqa: BLE001 - the custom dimension isn't registered yet
        if "customEvent:widget_id" in str(e) or "not a valid dimension" in str(e):
            return None
        raise


def ways(c, start: str, end: str) -> dict[str, dict[str, int]]:
    """How each widget was opened (widget_open's via): tile, link inside the site, url (a shared link or bookmark),
    history (back/forward)."""
    out: dict[str, dict[str, int]] = {}
    for wid, via, n in report(c, start, end, ["customEvent:widget_id", "customEvent:via"], ["eventCount"], event="widget_open", limit=1000):
        out.setdefault(wid, {})[via] = int(n)
    return out


GSC_SITE = "https://kannapolistalk.com/"


def searches(start: str, end: str) -> dict | None:
    """Google searches that showed the site: totals, the top searches and pages. None without the sign-in."""
    path = os.environ.get("GSC_TOKEN_FILE", ".secrets/gsc-token.json")
    if not os.path.exists(path):
        return None
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    sc = build("searchconsole", "v1", credentials=Credentials.from_authorized_user_file(path), cache_discovery=False)
    q = lambda dims, n: sc.searchanalytics().query(siteUrl=GSC_SITE, body={"startDate": start, "endDate": end, "dimensions": dims, "rowLimit": n}).execute().get("rows", [])  # noqa: E731
    tot = q([], 1)
    return {"total": tot[0] if tot else {"clicks": 0, "impressions": 0, "position": 0}, "queries": q(["query"], 10), "pages": q(["page"], 5)}


def totals(c, start: str, end: str) -> dict[str, int]:
    r = report(c, start, end, [], ["totalUsers", "sessions", "screenPageViews"])
    return dict(zip(("people", "visits", "views"), (int(x) for x in r[0]))) if r else {"people": 0, "visits": 0, "views": 0}


def change(now: float, before: float) -> str:
    if not before:
        return "new" if now else ""
    if before < FEW:  # a percentage of a handful says nothing
        return f"was {before:g}"
    pct = round((now - before) / before * 100)
    return f"{'+' if pct > 0 else ''}{pct}%"


REPO_RAW = "https://raw.githubusercontent.com/bradspry/kannapolis-dashboard/main/data/generated/"


def site_data(name: str) -> dict:
    """One of the site's data files: the repo's copy when run in it, else the public one on GitHub (the AWS server
    keeps only this script)."""
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "generated", f"{name}.json")
    if os.path.exists(here):
        return json.load(open(here))
    import urllib.request
    req = urllib.request.Request(REPO_RAW + f"{name}.json", headers={"User-Agent": "kannapolis-talk-report/1.0 (+https://kannapolistalk.com)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def coming_up(today: dt.date, days: int = 14) -> list[str]:
    """City Council meetings and one-time City calendar events in the next two weeks (long runs like a nightly light
    show are left out: they aren't news on any one day)."""
    end = today + dt.timedelta(days=days)
    out = []
    try:
        for m in site_data("meetings").get("meetings", []):
            d = dt.date.fromisoformat(m["start"][:10])
            if today <= d < end and not m.get("canceled") and "Council" in m["title"]:
                out.append((d, f"{m['title']} meeting"))
        for ev in site_data("events").get("events", []):
            d = dt.date.fromisoformat(ev["start"][:10])
            if today <= d < end and len(ev.get("dates") or [1]) <= 3:
                out.append((d, ev["title"]))
    except Exception as ex:  # noqa: BLE001 - the calendar is a nice-to-have in the report
        return [f"(couldn't read the calendar: {str(ex)[:80]})"]
    return [f"{t} ({d:%a} {d:%b} {d.day})" for d, t in sorted(out)[:6]]


def suggest(c, s, e, ps, pe, today, now, before, shown, how, tapped, g) -> list[str]:
    """Suggestions for next week (Brad, Dec. 17, 2026), each from last week's numbers, and left out when those are too
    small to mean anything. Rules, not judgment: they point at something to look at, Brad decides."""
    tips = []
    # 1. What worked from a post: the widgets most opened from shared links.
    linked = sorted(((w, d.get("url", 0)) for w, d in how.items()), key=lambda x: -x[1])
    linked = [(w, n) for w, n in linked if n >= FEW][:3]
    if linked:
        names = ", ".join(f"{(now.get(w) or {}).get('title', w)} ({n})" for w, n in linked)
        tips.append(f"**What people opened from shared links:** {names}. That's what last week's posts and shares brought in.")
    # 2. What's coming up to post about or build for.
    soon = coming_up(today)
    if soon:
        tips.append("**Coming up in the next two weeks:** " + "; ".join(soon) + ".")
    # 3. The best days to post.
    days = report(c, s, e, ["dayOfWeekName"], ["totalUsers"])
    if days and sum(n for _, n in days) >= 50:
        top2 = sorted(days, key=lambda x: -x[1])[:2]
        tips.append(f"**Busiest days last week:** {top2[0][0]} ({int(top2[0][1])} visitors) and {top2[1][0]} ({int(top2[1][1])}).")
    # 4. Rising widgets: worth a bigger tile or a spot on Home.
    rising = [(w, o["opens"], before.get(w, {}).get("opens", 0)) for w, o in now.items()]
    rising = sorted((r for r in rising if r[1] >= 15 and r[1] >= 2 * max(r[2], 1)), key=lambda r: -r[1])[:3]
    if rising:
        tips.append("**Rising:** " + ", ".join(f"{now[w]['title']} ({b} → {n} opens)" for w, n, b in rising)
                    + ". If it isn't over yet, worth a bigger tile or a spot on Home.")
    # 5. Tiles shown a lot but rarely tapped: shrink, move, or leave (a tile that answers on its face, like Gas, is fine).
    if shown:
        quiet = sorted(((w, tapped(w) / n, n) for w, n in shown.items() if n >= 100), key=lambda x: x[1])
        quiet = [q for q in quiet if q[1] < 0.15][:3]
        if quiet:
            tips.append("**Seen often, rarely opened:** " + ", ".join(f"{(now.get(w) or before.get(w) or {}).get('title', w)} "
                        f"({r * 100:.0f} taps per 100 showings)" for w, r, n in quiet)
                        + ". If the tile already answers the question that's fine; otherwise a smaller tile or a lower spot.")
    # 6. Searches that showed the site but weren't clicked: a page that answers them.
    if g and g.get("queries"):
        missed = [r for r in g["queries"] if r["impressions"] >= 5 and not r["clicks"]][:3]
        if missed:
            tips.append("**Google showed the site for these but nobody clicked:** " + ", ".join(
                f"“{r['keys'][0]}” (position {r['position']:.0f})" for r in missed) + ". A page that answers them, or a clearer title, could help.")
    # 7. Coming back: returning visitors, week over week.
    ret = lambda a, b: int(sum(n for k, n in report(c, a, b, ["newVsReturning"], ["totalUsers"]) if k == "returning"))  # noqa: E731
    r_now, r_before = ret(s, e), ret(ps, pe)
    if r_now >= FEW or r_before >= FEW:
        tips.append(f"**Returning visitors:** {r_now} ({change(r_now, r_before) or 'no change'} from {r_before}). "
                    + ("" if r_now >= r_before else "If this keeps falling, a Home Screen nudge or a reason to come back daily could help."))
    return ["", "## Suggestions for next week", ""] + [f"- {t}" for t in tips] if tips else []


def main() -> None:
    today = dt.datetime.now(ZoneInfo("America/New_York")).date()
    daily = "--daily" in sys.argv
    if daily:  # yesterday, and the same day a week before
        start = end = today - dt.timedelta(days=1)
        pstart = pend = start - dt.timedelta(days=7)
        vs, top = f"vs. {pstart:%a} {pstart:%b} {pstart.day}", 10
    else:
        end = today - dt.timedelta(days=today.weekday() + 1)  # last Sunday
        start, pstart, pend = end - dt.timedelta(days=6), end - dt.timedelta(days=13), end - dt.timedelta(days=7)
        vs, top = "vs. week before", 15
    s, e, ps, pe = (d.isoformat() for d in (start, end, pstart, pend))
    c = client()
    t, pt = totals(c, s, e), totals(c, ps, pe)
    now, before = opens(c, s, e), opens(c, ps, pe)
    shown = showings(c, s, e)
    how = ways(c, s, e)
    tapped = lambda wid: how.get(wid, {}).get("tile", 0)  # noqa: E731 - only a tile tap follows a showing

    span = f"{start:%b} {start.day}–{end:%b} {end.day}, {end.year}"
    head = f"# Kannapolis Talk, {start:%A}, {start:%b} {start.day}, {start.year}" if daily else f"# Kannapolis Talk, week of {span}"
    before_name = f"last {pstart:%A}'s" if daily else "the week before's"
    out = [head, "",
           f"**{t['people']:,} visitors** ({change(t['people'], pt['people']) or 'no change'} from {before_name} {pt['people']:,}), "
           f"{t['visits']:,} visits, {t['views']:,} views.", ""]

    out += ["## Most opened widgets", "", f"| | Widget | Opens | People | {vs} | From shared links |" + (" Showings | Tile taps per 100 showings |" if shown else ""),
            "|---|---|---|---|---|---|" + ("---|---|" if shown else "")]
    ranked = sorted(now.items(), key=lambda kv: -kv[1]["opens"])
    for i, (wid, o) in enumerate(ranked[:top], 1):
        row = f"| {i} | {o['title']} | {o['opens']} | {o['people']} | {change(o['opens'], before.get(wid, {}).get('opens', 0))} | {how.get(wid, {}).get('url', 0)} |"
        if shown:
            n = shown.get(wid, 0)
            rate = f"{tapped(wid) / n * 100:.0f}" if n else "–"
            row += f" {n} | {rate}{' (few)' if 0 < n < FEW else ''} |"
        out.append(row)

    if shown:
        rated = [(wid, tapped(wid) / n, n) for wid, n in shown.items() if n >= FEW]
        title = lambda wid: now.get(wid, {}).get("title") or before.get(wid, {}).get("title") or wid  # noqa: E731
        best = sorted(rated, key=lambda x: -x[1])[:5]
        worst = sorted((r for r in rated if r[2] >= 50), key=lambda x: x[1])[:5]
        out += ["", "## Opened most often when shown", ""] + [f"- **{title(w)}**: {r * 100:.0f} taps per 100 showings ({n} showings)" for w, r, n in best]
        if worst:
            out += ["", "## Shown a lot, rarely opened (candidates to shrink or move)", ""] + \
                   [f"- **{title(w)}**: {r * 100:.0f} taps per 100 showings ({n} showings)" for w, r, n in worst]
    else:
        out += ["", "_Tile taps per showing: no showings in this period yet (the site sends them from Dec. 16, 2026)._"]
    names = {"url": "shared links or bookmarks", "tile": "tiles", "link": "links inside the site", "history": "back button", "more": "the More in Kannapolis footer"}
    via = {}
    for d in how.values():
        for k, n in d.items():
            via[k] = via.get(k, 0) + n
    if via:
        all_ = sum(via.values())
        out += ["", "## How widgets were opened", "", ", ".join(f"{names.get(k, k)} {n} ({n / all_ * 100:.0f}%)" for k, n in sorted(via.items(), key=lambda kv: -kv[1]))]

    rose = sorted(((w, o["opens"] - before.get(w, {}).get("opens", 0)) for w, o in now.items()), key=lambda x: -x[1])
    fell = sorted(((w, o["opens"] - now.get(w, {}).get("opens", 0)) for w, o in before.items()), key=lambda x: -x[1])
    least = 3 if daily else 5
    up = [f"{now[w]['title']} (+{d})" for w, d in rose[:5] if d >= least]
    down = [f"{before[w]['title']} (−{d})" for w, d in fell[:5] if d >= least]
    if up or down:
        out += ["", "## Biggest changes", ""] + ([f"- Up: {', '.join(up)}"] if up else []) + ([f"- Down: {', '.join(down)}"] if down else [])

    src: dict[str, float] = {}
    for name, n in report(c, s, e, ["sessionSource"], ["sessions"], limit=25):  # Facebook's four addresses as one
        name = "Facebook" if "facebook" in name else "Typed in, bookmarks or apps" if name == "(direct)" else name
        src[name] = src.get(name, 0) + n
    src = sorted(src.items(), key=lambda kv: -kv[1])[:8]
    dev = report(c, s, e, ["deviceCategory"], ["totalUsers"])
    count = lambda ev: int(sum(n for (n,) in report(c, s, e, [], ["eventCount"], event=ev)))  # noqa: E731
    launches, hints = count("homescreen_launch"), count("homescreen_hint")
    out += ["", "## Where visits came from", ""] + [f"- {name}: {int(n)}" for name, n in src]
    tot = sum(n for _, n in dev) or 1
    out += ["", "## Devices", "", ", ".join(f"{name} {n / tot * 100:.0f}%" for name, n in dev)]
    if daily:  # Search Console runs two or three days behind: its latest week
        gs, ge = (today - dt.timedelta(days=9)), (today - dt.timedelta(days=3))
    else:
        gs, ge = start, end
    try:
        g = searches(gs.isoformat(), ge.isoformat())
    except Exception as ex:  # noqa: BLE001 - the sign-in revoked or expired: say so, don't lose the report
        g, out = None, out + ["", f"_Google searches: couldn't read Search Console ({str(ex)[:120]}); the sign-in may need renewing._"]
    if g is not None:
        T = g["total"]
        out += ["", f"## Google searches ({gs:%b} {gs.day}–{ge:%b} {ge.day})", "",
                f"The site appeared in Google results {int(T['impressions'])} times and was clicked {int(T['clicks'])} "
                f"time{'s' if int(T['clicks']) != 1 else ''}" + (f"; average position {T['position']:.1f}." if T["impressions"] else ".")]
        if g["queries"]:
            out += ["", "Searches (Google leaves out rare ones):", ""] + [
                f"- “{r['keys'][0]}”: {int(r['impressions'])} shown, {int(r['clicks'])} clicked, position {r['position']:.0f}" for r in g["queries"]]
        if g["pages"]:
            out += ["", "Pages shown:", ""] + [
                f"- {r['keys'][0].replace(GSC_SITE, '/')}: {int(r['impressions'])} shown, {int(r['clicks'])} clicked" for r in g["pages"]]
    if not daily:
        out += suggest(c, s, e, ps, pe, today, now, before, shown, how, tapped, g)
    if launches or hints:  # the iPhone "Add to Home Screen" banner (site/js/homescreen.js), from Dec. 16, 2026
        out += ["", "## Home Screen", "", f"{launches} visit{'s' if launches != 1 else ''} opened from a Home Screen icon; "
                f"the iPhone banner was shown, or answered, {hints} time{'s' if hints != 1 else ''}."]
    out += ["", f"_Counts under {FEW} are noise; read trends over several weeks. Made by etl/ga_weekly.py{' --daily' if daily else ''}._"]

    text = "\n".join(out) + "\n"
    if "--out" in sys.argv:
        open(sys.argv[sys.argv.index("--out") + 1], "w").write(text)
    else:
        print(text)


if __name__ == "__main__":
    main()
