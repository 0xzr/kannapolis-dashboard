// Clusters (Brad, Dec. 22–23, 2026): Home told as a few short stories, picked for the time and day, and every tab a
// cluster of the same name, its page the tab's own chapters (the bridge: "by using a bridge from the current to the
// future"). The default since Dec. 23, 2026 (?clusters=0 brings back the tabs in that browser): index.html sets html.clusters, and main.js
// starts this when it's set. The tab bar and top bar are hidden then; the tab's own address (/city/ …) shows its cluster
// page. ?at=2026-12-26T12:00 previews another time.
//
//   - The site cluster first: the name, the Facebook Group, Feedback, the A–Z letters (the top bar's things).
//   - Full clusters: Today and News always, plus the three that matter most right now: the lead-in and its tiles in
//     one 4×2 rectangle. The rest compact: pairs, solos and rows, in turn.
//   - A lead-in (name, one big fact, a sentence, "See all →") opens its cluster's page.
import { tileDefList, buildTile, windowList, openWindow, chip, setTab, storyToday, timelyNow } from "./os.js";
import { h } from "./ui.js";
import { DEFAULT_MEMBERS, TABS, tabFromUrl } from "./tabs.js";
import { shopOpen } from "./sections/shop.js";
import { upcomingEvents, evTitle, fmtTime } from "./sections/events.js";
import { nextTrains, countdown } from "./sections/train.js";
import { SHAPED, VIZ, D, fpFonts, frontPicks, watchViz } from "./sections/clustertiles.js";
import { sunDay, sunAt } from "./sections/sundial.js";
import { trendText, usd } from "./sections/gas.js";
import { status as roadStatus, leadEvent, signsNear, roadLabel, place, subtypeLabel, nearestCamera } from "./sections/incidents.js";
import { serviceStatus } from "./sections/transit.js";
import { pantryStatus } from "./sections/ccm.js";
import { gemLineup } from "./sections/gem.js";
import { albumState } from "./sections/marlowe.js";
import { birthdays } from "./sections/ncmhof.js";
import { frontPage } from "./sections/frontpage.js"; // News's sections, for its lead-in
import { renderIndex } from "./sections/siteindex.js";
import { trackCluster, trackLetter, trackPageView } from "./analytics.js";

const AT = new URLSearchParams(location.search).get("at");
const NOW = () => (AT ? new Date(AT) : new Date());
const clock = (hm) => { const [hh, mm] = hm.split(":").map(Number); return `${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`; };
const day = (d, o = { weekday: "long", month: "short", day: "numeric" }) => d.toLocaleDateString("en-US", o);
const listOf = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const DOWNTOWN = ["eatcakes", "spicetea", "ellestique", "falls", "jems", "cardiacs", "lennon", "halfmoon"]; // West Ave and South Main
const AROUND = ["girlgrind", "surcee", "sweetest", "cookcattle", "dixie", "marketplace", "ktownmerch", "oldarmormerch"];
const EAT = ["eatcakes", "girlgrind", "editions", "provisions", "bktea", "southerntea", "gaelicalley", "douglas", "venividivici", "whataburger"];
// a Right now or Coming up item, by its words (the app's own lines, so a lead-in never says something they don't)
const nowLine = (re) => [...document.querySelectorAll(".now-item")].map((b) => b.textContent.trim()).find((t) => re.test(t));
const cdLine = (re) => [...document.querySelectorAll(".cd-item")].map((b) => [b.querySelector(".cd-label")?.textContent, b.querySelector("b")?.textContent]).find(([l]) => re.test(l || ""));
const openNow = (ids) => ids.map(D).filter((s) => s?.hours).filter((s) => { try { return shopOpen(s, NOW()).open; } catch { return false; } });

// ---- the clusters ----
// Names: one short word, the live site's tab names where a tab exists (Brad, Dec. 23, 2026: the long names "will be a
//   challenge for returning users"); the ledes keep the friendly phrasing.
// row: the two tiles of its compact form (a medium and a small), when it isn't one of the five full clusters
// duo: or a tall tile and a small one: two such clusters sit side by side, each a 2×2 block (Brad, Dec. 23, 2026: "it's
//   okay to use tall tiles. I like them")
// home: the three tiles beside the lead-in, [tile id, size, builder for a new shape, the window it opens];
//   they fill a 4×2 rectangle with the lead-in (tall): a large tile and two small, or a large and a tall, or a tall and two medium
// page: every tile on its page (default sizes), or a tab whose widget list it takes (minus what other clusters claim)
// when: how much the cluster matters at a time and day (0–10); it orders the clusters and picks which are full
const CLUSTERS = [
  { id: "today", name: "Today", color: "var(--icon-1)", always: 1,
    big: () => { const t0 = new Date(NOW()); t0.setHours(0, 0, 0, 0); const n = D("events") ? upcomingEvents(D("events")).filter((e) => +e._next === +t0).length : 0;
      return n ? { n, label: n === 1 ? "thing happening today" : "things happening today" } : null; },
    home: [["weather", "l"], ["eventsTall", "tall", SHAPED.eventsTall, "events"]],
    page: ["weather", "events", "sky", "sundial", "library", "parade"],
    lede: () => {
      const up = D("events") ? upcomingEvents(D("events")) : [];
      const t0 = new Date(NOW()); t0.setHours(0, 0, 0, 0);
      const today = up.filter((e) => +e._next === +t0), at = (e) => `${evTitle(e)}${e.time ? `, ${fmtTime(e.time)}` : ""}`;
      return [today[0] ? `${at(today[0])}.` : up[0] ? `Next up: ${at(up[0])}.` : "", today[1] ? `Also today: ${at(today[1])}.` : ""];
    } },
  { id: "transportation", chapters: "transportation",
    // glance tiles with pictures, the trial (Brad, Dec. 23, 2026: "beautiful and possibly gauges and graphs and useful";
    // "yes" to Transit first): each fact and picture from what its window shows. While it has glance(), Home draws
    // these in place of the band below.
    glance: () => {
      const now = NOW(), g = D("gas"), tr = D("train"), inc = D("incidents"), t = D("transit"), cm = D("commute");
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const reg = g?.grades?.regular, nc = g?.area?.["North Carolina"]?.average_price, us = g?.area?.["United States"]?.average_price;
      const train = tr ? nextTrains(tr, { n: 1, now })[0] : null, mins = train ? (train.at - now) / 60e3 : 0;
      const road = inc ? roadStatus(inc, now) : null, [roadBig, roadSub] = road ? road.text.split(" · ") : [];
      // a crash or closure on I-85 with a lit sign near it: the Roads tile becomes a hero, the sign itself, saying what
      // NCDOT's sign says (Brad, Dec. 23, 2026: "let's explore: The Roads tile becomes a hero")
      const lead = roadAlert(now), sign = lead ? signsNear(lead, inc)[0] : null, cam = lead ? nearestCamera(lead, inc) : null;
      const bus = t?.rider?.hours ? serviceStatus(t.rider.hours, now) : null, hrs = t?.rider?.hours?.[[0, 6].includes(now.getDay()) ? "weekend" : "weekday"];
      const toMin = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
      const dayShort = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const out = cm?.totals, share = out ? out.commute_out / out.residents_working : 0;
      // a crash or full closure: one big Heads up! tile with all of it (what, where, since when, NCDOT's words, the sign,
      // the nearest camera), then gas and the next train; the cluster goes back to its six when it clears (Brad, Dec.
      // 23, 2026: "the head's up tile could be bigger, to include all relevant information, including closest camera,
      // then cluster returns to normal after clear")
      const six = [
        reg?.average && g.history?.length > 1 && tile("gl-gas", "gas", { hero: true, icon: "fuel", color: "#c0563a", title: "Fill 'er up", big: `$${(reg.average * 15).toFixed(2)}`,
          viz: VIZ.spark(g.history.map((d) => d.regular)), label: `15 gallons at ${usd(reg.average)}` }),
        reg?.average && nc && tile("gl-gasvs", "gas", { icon: "fuel", color: "#c0563a", title: reg.average < nc ? "Cheaper here" : "Pricier here", big: reg.average < nc ? `Save $${((nc - reg.average) * 15).toFixed(2)}` : `$${((reg.average - nc) * 15).toFixed(2)} more`, label: "a fill-up here vs. NC's average",
          viz: VIZ.bars([{ label: "Here", value: reg.average, text: usd(reg.average), mine: true }, { label: "NC", value: nc, text: usd(nc) }, us ? { label: "U.S.", value: us, text: usd(us) } : null].filter(Boolean)) }),
        train && tile("gl-train", "train", { hero: true, inside: mins < 60 ? `${Math.max(0, Math.round(mins))}m` : train.at.getDate() !== now.getDate() ? "Tmrw" : `${Math.floor(mins / 60)}:${String(Math.round(mins % 60)).padStart(2, "0")}`, icon: "train", color: "#1d4e89", title: "All aboard!", viz: VIZ.ring(1 - mins / 180),
          label: `${train.service} to ${train.to}, ${train.at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` }),
        road && tile("gl-roads", "incidents", { icon: "cone", color: "#e07b24", title: "Roads", viz: VIZ.lights(road.tone), big: road.tone === "unknown" ? "No update" : road.tone === "ok" ? "Smooth sailing" : roadBig, tone: road.tone,
          label: road.tone === "unknown" ? "NCDOT not read lately" : road.tone === "ok" ? `${road.text}, says NCDOT` : roadSub || "Kannapolis area, from NCDOT" }),
        bus && hrs && tile("gl-bus", "rider", { icon: "bus", color: "#041a71", title: "Rider buses", big: bus.running ? `Hop on, ${t.rider.fare || "$2"}` : bus.holiday ? "Holiday" : "Parked",
          viz: bus.holiday ? null : VIZ.day(hrs.map(toMin), now.getHours() * 60 + now.getMinutes()), label: bus.running ? `a ride, ${bus.short.replace(/^Running /, "")}` : bus.short.replace(/^Not running · /, "") }),
        out && tile("gl-commute", "commuting", { icon: "road", color: "#6a5acd", title: "Out the door", big: `${Math.round(share * 10)} in 10`, viz: VIZ.people(Math.round(share * 10)),
          label: `of us work out of town (${out.commute_out.toLocaleString()}); ${out.commute_in.toLocaleString()} come in (Census, ${cm.year})` }),
      ].filter(Boolean);
      // a crash or full closure: one big Heads up! tile with all of it (what, where, since when, NCDOT's words, the sign,
      // the nearest camera), alone beside the lead-in so people can focus; the cluster goes back to its six when it
      // clears (Brad, Dec. 23, 2026: "the head's up tile could be bigger, to include all relevant information, including
      // closest camera, then cluster returns to normal after clear"; "in this crash case, people need to focus. Hide fill
      // 'er up and All aboard")
      if (lead && heat(byId.get("transportation"))?.level === "focus") return [["gl-alert", "s", () => SHAPED.roadAlert({ e: lead, inc, sign, cam, now, more: signsNear(lead, inc).length - 1 }), "incidents"]];
      return six;
    },
    // full width on Home (Brad, Dec. 23, 2026): the lead-in, the next trains in a tall tile, gas and road incidents
    band: { lead: "tall", tiles: [["gas", "m"], ["trainTall", "tall", SHAPED.trainTall, "train"], ["incidents", "m"]], areas: '"st a b b" "st a c c"' }, // the bridge: the transportation tab's own chapters on its page
    row: [["gas", "m"], ["train", "s"]], name: "Transit", slug: "transportation", color: "var(--icon-3)",
    // during a crash or closure the lead-in leads with it: the road, then DriveNC's own kind of event and where (Brad,
    // Dec. 23, 2026: Transit's lead-in "could lead with the crash instead"); the rest of the time, gas
    big: () => {
      const e = roadAlert();
      if (e) return { n: roadLabel(e), label: [e.full_closure ? "all lanes closed" : subtypeLabel(e).toLowerCase(), place(e) ? `near ${place(e)}` : ""].filter(Boolean).join(", ") };
      const g = D("gas")?.grades.regular.stations[0]; return g ? { n: `$${g.price.toFixed(2)}`, label: `cheapest regular, ${g.name}` } : null;
    },
    home: [["trainTall", "tall", SHAPED.trainTall, "train"], ["gas", "m"], ["incidents", "m"]], page: "transportation",
    // a crash or closure happening now puts Transit right under Today, its Roads tile the sign (Brad, Dec. 23, 2026: "I
    // expected to see a crash at the top of the page")
    when: ({ hour, weekend }) => (weekend ? 4 : hour >= 6 && hour < 9 ? 9 : hour >= 15 && hour < 18 ? 8 : 5),
    lede: () => {
      const t = D("train") ? nextTrains(D("train"), { n: 1, now: NOW() })[0] : null;
      return [t ? `Next train: ${clock(t.time)} to ${t.to}.` : "Trains, buses, roads and gas."];
    } },
  { id: "schools", chapters: "schools",
    // glance tiles with pictures (Brad, Dec. 23, 2026: "Continue on with glance tile work"): each district's next change
    // (back in class, or the next day off), the year's progress, the school day's hours, the KCS Board's next meeting.
    // A day without students: a weekend, or inside a holiday, break or workday on the district's own calendar.
    glance: () => {
      const now = NOW(), key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const off = (K, d) => { const k = key(d); return d.getDay() === 0 || d.getDay() === 6 || k < K.first_day || k > K.last_day
        || K.events.some((e) => ["holiday", "break", "workday"].includes(e.kind) && k >= e.date && k <= (e.end || e.date)); };
      const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
      const short = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
      const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), wd = (d) => d.toLocaleDateString("en-US", { weekday: "long" });
      const t0 = new Date(now); t0.setHours(12, 0, 0, 0);
      const district = (k, icon) => {
        const K = D(k); if (!K?.events || key(t0) > K.last_day) return null;
        const color = K.color || "#13914a", name = K.id?.toUpperCase?.() || k.toUpperCase();
        if (off(K, t0) && key(t0) >= K.first_day) { // out now: back when, and how much of the time off is gone
          let a = t0; while (off(K, add(a, -1)) && key(add(a, -1)) >= K.first_day) a = add(a, -1);
          let b = t0; while (off(K, b)) b = add(b, 1);
          const left = Math.round((b - t0) / 864e5), all = Math.round((b - a) / 864e5);
          return tile(`gl-${k}`, k, { icon, color, title: `${name} back in class`, ...(k === "kcs" ? { hero: true, inside: String(left) } : { big: `${left} sleep${left === 1 ? "" : "s"}` }),
            viz: VIZ.ring(1 - left / all), label: k === "kcs" ? `sleep${left === 1 ? "" : "s"} till ${wd(b)}, ${md(b)}` : `till ${wd(b)}, ${md(b)}` });
        }
        let b = t0; while (!off(K, b) || [0, 6].includes(b.getDay())) b = add(b, 1); // the next weekday off
        const ev = K.events.find((e) => key(b) >= e.date && key(b) <= (e.end || e.date)), left = Math.round((b - t0) / 864e5);
        return tile(`gl-${k}`, k, { icon, color, title: `${name}: next day off`, big: md(b), viz: VIZ.ring(1 - Math.min(left, 30) / 30), label: `${wd(b)}: ${ev?.title || "no school"}` });
      };
      const kcs = D("kcs"), board = D("kcsboard");
      const nextIn = (K) => { let b = add(t0, 1); while (off(K, b)) b = add(b, 1); return b; }; // the next day with students
      let done = 0; if (kcs?.first_day) for (let d = new Date(`${kcs.first_day}T12:00`); d < t0; d = add(d, 1)) if (!off(kcs, d)) done++;
      const total = kcs?.student_days, elem = kcs?.times?.find((x) => /elementary/i.test(x.school)), high = kcs?.times?.find((x) => /high/i.test(x.school));
      const hm = (x) => { const [a, b] = x.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")}`; }, mins = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
      const meet = board?.meetings?.find((m) => m.date >= key(t0));
      return [
        district("kcs", "school"), district("ccs", "school"), district("rss", "school"),
        total && done <= total && tile("gl-schoolyear", "kcs", { icon: "events", color: "#13914a", title: "School year", big: Math.abs(done / total - 0.5) < 0.03 ? "Halfway there!" : `${Math.round((done / total) * 100)}% done`,
          viz: VIZ.ticks(done, total), label: `KCS: ${done} of ${total} days, a mark each` }),
        elem && tile("gl-bell", "kcs", { icon: "school", color: "#13914a", title: "School bells", big: off(kcs, t0) ? "Silent" : `${hm(elem.start)}–${hm(elem.end)}`,
          viz: VIZ.day([mins(elem.start), mins(elem.end)], now.getHours() * 60 + now.getMinutes()), label: off(kcs, t0) ? `ring again ${md(nextIn(kcs))} at ${hm(elem.start)} (KCS elementary)` : `KCS elementary${high ? `; high ${hm(high.start)}–${hm(high.end)}` : ""}` }),
        meet && tile("gl-kcsboard", "kcsboard", { icon: "gavel", color: "#5c6bc0", title: "KCS Board", viz: VIZ.month(new Date(`${meet.date}T12:00`), now), big: short(new Date(`${meet.date}T12:00`)), label: `${meet.kind}, ${hm(meet.time)} PM` }),
      ].filter(Boolean);
    },
    // full width on Home (Brad, Dec. 23, 2026): the lead-in, the KCS calendar in a tall tile, Winter Break large
    band: { lead: "tall", tiles: [["winterbreak", "l"], ["calendarTall", "tall", () => SHAPED.calendarTall("kcs"), "kcs"]], areas: '"st a b b" "st a b b"' }, // the bridge: the schools tab's own chapters on its page
    duo: [["calendarTall", "tall", () => SHAPED.calendarTall("kcs"), "kcs"], ["winterbreak", "s"]], row: [["winterbreak", "m"], ["kcs", "s"]], name: "Schools", slug: "schools", color: "#13914a",
    big: () => { const t = NOW().toISOString().slice(0, 10), e = D("kcs")?.events?.find((x) => x.date > t);
      return e ? { n: day(new Date(`${e.date}T12:00`), { month: "short", day: "numeric" }), label: `next on the KCS calendar: ${e.title}` } : null; },
    home: [["winterbreak", "l"], ["kcs", "s"], ["ccs", "s"]], page: "schools",
    when: ({ hour, weekend }) => (weekend ? 2 : hour >= 6 && hour < 9 ? 8 : hour >= 14 && hour < 17 ? 6 : 4),
    lede: () => {
      const k = D("kcs"), t = NOW().toISOString().slice(0, 10), e = k?.events?.find((x) => x.date > t);
      return ["Calendars, boards and buses for three school districts."];
    } },
  // Each cluster answers one question a person asks, with its best tiles (Brad, Dec. 23, 2026: "make sure clusters contain
  // the best, most logical tiles"): Jobs near Kannapolis first; Utilities the trash, the bill, the water; Food what's open
  // and the health grades; City the Council, its meetings, its notices.
  { id: "city",
    // the trial of glance tiles (Brad, Dec. 23, 2026: "try it on one cluster first"): six small tiles, one fact each
    glance: () => {
      const w = D("waste"), u = D("utility"), dr = D("drought"), cm = nextCouncil();
      const t = new Date(NOW()), ymdNow = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
      const leaf = w?.leaf_season && ymdNow >= w.leaf_season.start && ymdNow <= w.leaf_season.end ? w.leaf_season : null;
      const g = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      return [
        w && g("gl-missed", "waste", { icon: "trash", color: "#1f8a8a", title: "Trash left behind?", big: w.missed?.phone || w.phone, label: "Call within 24 hours", action: { href: `tel:${(w.missed?.phone || w.phone).replace(/\D/g, "")}`, label: "Call" } }),
        u && g("gl-bill", "utility", { icon: "bill", color: "#2e7d5b", title: "Your bill", big: "Pay online", label: `or by phone, ${u.phones?.pay_by_phone}`, action: { href: u.portal, label: "Pay" } }),
        ["gl-water", "s", SHAPED.waterGlance, "water"],
        dr?.city && g("gl-drought", "drought", { icon: "gauge", color: "#2a78d6", title: "Water the lawn?", hero: true, viz: VIZ.gauge(Object.keys(dr.levels || {}).length || 5, dr.city.level), big: dr.city.level === 0 ? "Go for it" : dr.city.name, label: `${dr.city.level === 0 ? "no water restrictions " : ""}since ${new Date(`${dr.city.effective}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` }),
        cm && g("gl-council", "meetings", { icon: "gavel", color: "#5c6bc0", title: "City Council", hero: true, viz: VIZ.page(new Date(cm.start)), label: `Pull up a chair, ${clock(cm.start.slice(11, 16))}` }),
        leaf ? g("gl-leaf", "waste", { icon: "leaf", color: "#b5651d", title: "Loose leaves", viz: VIZ.split(NOW() - new Date(`${leaf.start}T00:00`), new Date(`${leaf.end}T23:59`) - new Date(`${leaf.start}T00:00`)), big: `Through ${new Date(`${leaf.end}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, label: "Rake 'em to the curb, no bags" })
          : g("gl-bulky", "waste", { icon: "trash", color: "#8a6d3b", title: "Bulky items", big: "Every 2 weeks", label: "At the curb" }),
      ].filter(Boolean);
    },
    big: () => {
      const w = D("waste"); if (!w) return null;
      const t = new Date(NOW()); t.setHours(0, 0, 0, 0); const day = (d) => new Date(`${d}T12:00`), soon = (d) => day(d) >= t && day(d) - t < 14 * 864e5;
      const next = [...(w.delay_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: pickups run a day late`]),
        ...(w.yard_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: no yard-waste pickup`])].sort()[0];
      if (next) return { n: day(next[0]).toLocaleDateString("en-US", { month: "short", day: "numeric" }), label: next[1] };
      return { n: w.phone, label: "to report a missed pickup" };
    },
    duo: [["pickupsTall", "tall", SHAPED.pickupsTall, "waste"], ["utility", "s"]], row: [["waste", "m"], ["utility", "s"]], name: "City", slug: "city", color: "#1f8a8a",
    home: [["waste", "l"], ["utility", "s"], ["water", "s"]], page: "city", chapters: "city", // the City tab, whole (Brad, Dec. 23, 2026: Utilities renamed City, then the two City clusters merged)
    when: ({ hour, weekend }) => { const m = nextCouncil(); return Math.max(m && new Date(m.start) - NOW() < 2 * 864e5 ? 9 : 3, nowLine(/pickup|trash|recycl/i) ? 8 : weekend ? 2 : hour < 10 ? 5 : 3); },
    lede: () => ["Trash, water and your bill, the Council, and who to call."] },
  { id: "food", chapters: "food", // the bridge: the food tab's own chapters on its page
    // glance tiles with pictures (Brad, Dec. 23, 2026): the lead-in has what's open; these the health grades, and food
    // help (CCM's pantry by its own status, closings honored; the pantries in Kannapolis; what CCM did last year)
    glance: () => {
      const now = NOW(), ins = D("inspections"), ccm = D("ccm"), food = D("food");
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const last = (ins?.places || []).filter((p) => p.inspections?.length).map((p) => ({ p, i: p.inspections[0] }));
      const A = last.filter((x) => x.i.score >= 90).length, avg = last.length ? last.reduce((n, x) => n + x.i.score, 0) / last.length : 0;
      const hist = Array.from({ length: 11 }, (_, k) => last.filter((x) => Math.floor(x.i.score) === 90 + k).length);
      const newest = [...last].sort((a, b) => b.i.date.localeCompare(a.i.date))[0];
      const ps = ccm?.crisis_center ? pantryStatus(ccm, now) : null, mins = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
      const todayHours = ccm?.crisis_center?.hours.filter((r) => r.days.includes(now.getDay())).map((r) => [mins(r.open), mins(r.close)]) || [];
      const fed = ccm?.stats?.find((x) => /people fed/.test(x.label)), pop = D("census")?.geographies?.Kannapolis?.population;
      // after a closing, the first day with hours and no posted closing, by its date ("opens Mon, Jan 4")
      const reopen = () => { for (let i = 1; i <= 30; i++) { const d = new Date(now); d.setDate(d.getDate() + i);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (ccm.crisis_center.hours.some((r) => r.days.includes(d.getDay())) && !(ccm.closings || []).some((c) => c.start <= k && k <= c.end))
          return `opens ${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`; } return "see the window"; };
      return [
        last.length && tile("gl-grades", "inspections", { icon: "clipboard", color: "#4d8a6d", title: "Restaurant A's", hero: true, inside: `${A}`, viz: VIZ.ring(A / last.length),
          label: `of ${last.length} places to eat got an A` }),
        last.length && tile("gl-scores", "inspections", { icon: "clipboard", color: "#4d8a6d", title: "Kitchen scores", hero: true, big: avg.toFixed(1), viz: VIZ.cols(hist),
          label: "restaurant average" }),
        newest && tile("gl-inspected", "inspections", { icon: "clipboard", color: "#4d8a6d", title: newest.i.score === 100 ? "Perfect 100!" : "Just inspected", big: `${newest.i.score % 1 ? newest.i.score.toFixed(1) : newest.i.score}`,
          viz: VIZ.ring(newest.i.score / 100), label: `${newest.p.name}'s kitchen, ${new Date(`${newest.i.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` }),
        ps && tile("gl-pantry", "ccm", { icon: "basket", color: "#b5651d", title: "CCM food pantry", big: ps.open ? "Open" : ps.closing ? "Closed" : "Closed now",
          viz: VIZ.day(ps.closing ? [] : todayHours, now.getHours() * 60 + now.getMinutes()), label: ps.closing ? `${ps.closing.reason}; ${reopen()}` : ps.label }),
        food?.kannapolis?.length && tile("gl-pantries", "food", { icon: "basket", color: "#b5651d", title: "Food help", viz: VIZ.dots(food.kannapolis.length), big: `${food.kannapolis.length} places`, label: "in Kannapolis: pantries, meals, WIC, SNAP" }),
        fed && tile("gl-ccmfed", "ccm", { icon: "heart", color: "#b5651d", title: "Fed by CCM", big: fed.value,
          viz: pop ? VIZ.bars([{ label: "Fed", value: Number(fed.value.replace(/[^0-9]/g, "")), text: fed.value, mine: true }, { label: "Town", value: pop, text: pop.toLocaleString() }]) : null, label: pop && Number(fed.value.replace(/[^0-9]/g, "")) > pop ? `people in a year: more than live in Kannapolis (${pop.toLocaleString()})` : `people fed in ${ccm.impact?.year || "a year"}` }),
      ].filter(Boolean);
    },
    // Help folded in (Brad, Dec. 23, 2026: "Fold Help cluster tiles into Food cluster"): where to eat and where to get
    // food help, side by side; Homeless Students went to Schools' page, Paratransit to Transit's (their tabs')
    duo: [["eatNowTall", "tall", () => SHAPED.openNowTall(EAT, "Open now", "cup", "#d9822b"), "page:food"], ["food", "s"]],
    row: [["inspections", "m"], ["food", "s"]], name: "Food & Drink", slug: "food", color: "#d9822b",
    big: () => { const o = openNow(EAT).length, n = EAT.filter(D).length; return o ? { n: o, label: `of ${n} local places to eat open now` } : { n, label: "local places to eat" }; },
    home: [["eatNowTall", "tall", () => SHAPED.openNowTall(EAT, "Open now", "cup", "#d9822b"), "page:food"], ["inspections", "m"], ["food", "m"]], page: "food",
    extra: ["ccm"],
    when: ({ hour, weekend }) => (weekend ? 8 : hour >= 11 && hour < 14 ? 9 : hour >= 17 && hour < 20 ? 7 : 3),
    lede: () => { const o = openNow(EAT); return ["Where to eat, and where to get food help."]; } },
  { id: "shopping", // full width on Home (Brad, Dec. 23, 2026: "on home, Shop cluster should be full width"): the lead-in
    // and three shops, each a tall tile
    band: { lead: "tall", tiles: [["surcee", "tall", () => SHAPED.shopTall("surcee"), "surcee"], ["ellestique", "tall", () => SHAPED.shopTall("ellestique"), "ellestique"],
      ["spicetea", "tall", () => SHAPED.shopTall("spicetea"), "spicetea"]], areas: '"st b a c" "st b a c"' },
    duo: [["shopsNowTall", "tall", () => SHAPED.openNowTall([...DOWNTOWN, ...AROUND], "Open now", "bag", "#c2185b"), "page:shopping"], ["surcee", "s"]], row: [["surcee", "m"], ["ellestique", "s"]], name: "Shop", slug: "shopping", color: "#c2185b", page: "shopping", chapters: "shopping", // the Shopping tab's own chapters (Brad, Dec. 23, 2026)
    big: () => { const n = [...DOWNTOWN, ...AROUND].filter(D).length, d = DOWNTOWN.filter(D).length; return { n, label: `local shops, ${d} of them downtown` }; },
    home: [["surcee", "tall", () => SHAPED.shopTall("surcee"), "surcee"], ["ellestique", "tall", () => SHAPED.shopTall("ellestique"), "ellestique"],
      ["spicetea", "tall", () => SHAPED.shopTall("spicetea"), "spicetea"]],
    when: ({ hour, weekend }) => (weekend ? 9 : hour >= 10 && hour < 18 ? 5 : 2),
    lede: () => { const o = openNow([...DOWNTOWN, ...AROUND]); const n = [...DOWNTOWN, ...AROUND].filter(D).length, d = DOWNTOWN.filter(D).length;
      return [o.length ? `${o.length} open right now, on West Avenue, Main and around town.` : "On West Avenue, Main and around town."]; } },
  { id: "jobs", chapters: "jobs", // the bridge: the jobs tab's own chapters on its page
    // glance tiles with pictures (Brad, Dec. 23, 2026: "Transit looks amazing! Continue on with glance tile work"); the
    // lead-in has the total, so these: what's new, in which fields, where most, part-time, the jobless rate, KANDEX
    glance: () => {
      const now = NOW(), j = D("jobs"), u = D("unemployment"), st = D("stocks");
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens: opens.replace(/^page:/, ""), color: "#3a8f6a", ...o }), opens];
      const emps = (j?.employers || []).filter((e) => e.jobs?.length), all = emps.flatMap((e) => e.jobs);
      const day0 = new Date(now); day0.setHours(12, 0, 0, 0);
      const dayKey = (k) => { const d = new Date(day0); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
      const perDay = Array.from({ length: 14 }, (_, i) => all.filter((x) => x.first_seen === dayKey(13 - i)).length);
      const week = perDay.slice(7).reduce((a, b) => a + b, 0);
      const bySector = Object.entries(emps.reduce((m, e) => ((m[e.sector] = (m[e.sector] || 0) + e.jobs.length), m), {})).sort((a, b) => b[1] - a[1]);
      const sectorName = (k) => j.sectors[k]?.label || k, top = [...emps].sort((a, b) => b.jobs.length - a.jobs.length);
      const pt = all.filter((x) => x.part_time).length, eve = all.filter((x) => x.evening).length;
      const kan = u?.areas?.find((a) => a.id === "kannapolis"), last = (n) => u?.areas?.find((a) => a.name === n)?.rates.at(-1)?.rate;
      const monthName = (m) => new Date(`${m}-15T12:00`).toLocaleDateString("en-US", { month: "short" });
      const pct = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}%`;
      return [
        all.length && tile("gl-jobsnew", "page:jobs", { hero: true, icon: "briefcase", title: "Fresh jobs", big: `${week} new`, viz: VIZ.cols(perDay), label: `this week, about ${Math.round(week / 7)} a day` }),
        bySector.length && tile("gl-jobsfield", "page:jobs", { icon: "briefcase", title: "By field", big: `${bySector[0][1].toLocaleString()} in ${sectorName(bySector[0][0]).toLowerCase()}`,
          viz: VIZ.bars(bySector.slice(0, 3).map(([k, n], i) => ({ label: sectorName(k), value: n, text: n.toLocaleString(), mine: i === 0 })), { stack: true }) }),
        top.length && tile("gl-jobsmost", `job-${top[0].slug}`, { icon: "briefcase", title: "Hiring the most", big: top[0].jobs.length.toLocaleString(), label: `jobs open at ${top[0].name}`,
          viz: VIZ.split(top[0].jobs.length, all.length) }),
        all.length && tile("gl-jobspt", "page:jobs", { icon: "briefcase", title: "Part-time", big: `${pt.toLocaleString()} gigs`, viz: VIZ.split(pt, all.length),
          label: `of ${all.length.toLocaleString()}; ${eve.toLocaleString()} on evenings` }),
        kan?.rates?.length > 1 && tile("gl-unemp", "unemployment", { icon: "chart", color: "#3f7cc4", title: "Jobless rate", big: `${kan.rates.at(-1).rate}%`, tone: kan.rates.at(-1).rate < last("United States") ? "ok" : null,
          viz: VIZ.spark(kan.rates.slice(-24).map((r) => r.rate)), label: `${kan.rates.at(-1).rate < last("United States") ? "beats the U.S." : "vs. the U.S."} (${last("United States")}%); NC ${last("North Carolina")}%, ${monthName(kan.rates.at(-1).month)}` }),
        st?.index?.length > 1 && tile("gl-kandex", "stocks", { hero: true, icon: "growth", color: "#2e8b57", title: "KANDEX", big: `$${Math.round((st.index.at(-1) / st.baseline) * 1000).toLocaleString()}`,
          viz: VIZ.spark(st.index), label: "$1,000 that rode KANDEX since Jan. 2" }),
      ].filter(Boolean);
    },
    duo: [["jobsTall", "tall", SHAPED.jobsTall, "jobs"], ["job-atrium", "s"]], row: [["job-kcs", "m"], ["job-atrium", "s"]], name: "Jobs", slug: "jobs", color: "var(--icon-7)", page: "jobs",
    big: () => { const e = (D("jobs")?.employers || []).filter((x) => x.jobs?.length); return { n: e.reduce((n, x) => n + x.jobs.length, 0).toLocaleString(), label: `openings at the ${e.length} employers we follow` }; },
    home: [["job-kcs", "l"], ["jobsTall", "tall", SHAPED.jobsTall, "jobs"]],
    when: ({ hour, weekend, dow }) => (dow === 3 ? 9 : weekend ? 2 : hour < 12 ? 6 : 4), // Wednesdays: Work Wednesday
    lede: () => ["Checked every day, from each employer's own job board."] },
  { id: "news", // the front page in a tile, and the News page the live site's newspaper (Brad, Dec. 23, 2026: "my live site news
    // tab is a beautiful newspaper layout. I want to keep that. maybe we need a new news widget"). Missing joined it (Brad,
    // Dec. 23, 2026: "I don't understand the Missing cluster, which also contains news"): the newspaper has its own Have You
    // Seen Them? box, so the faces sit beside the front page, in Missing's old place near the top, all day
    always: 2, name: "News", slug: "news", color: "var(--icon-5)",
    duo: [["frontTall", "tall", () => SHAPED.frontTile("tall"), "frontpage"], ["obits", "s"]], row: [["frontM", "m", () => SHAPED.frontTile("m"), "frontpage"], ["compass", "s"]],
    home: [["frontL", "l", () => SHAPED.frontTile("l"), "frontpage"], ["missingTall", "tall"]],
    big: () => { const f = frontPicks(); return f.count ? { n: f.count, label: `stories from ${f.outlets} local newsrooms` } : null; }, // the newspaper's own ears
    // its sections, as today's newspaper has them (drawn out of sight, read from its own headings; Brad, Dec. 23, 2026: "you
    // could mention the various sections within news"); the Missing tile beside it asks "Have you seen them?" itself
    lede: () => (newsSections().length ? [] : ["Today's front page, arranged automatically from local newsrooms."]),
    list: () => newsSections() },
  { id: "fun",
    // glance tiles, the fun ones (Brad, Dec. 23, 2026: "think fun"; "more fun now. the target audience is always every day
    // citizens"): movie night at the Gem, the hometown album countdown, a Hall of Famer's birthday, the newest K-Town Connection, KTV,
    // pickleball. Each from its widget's own data.
    glance: () => {
      const now = NOW(), t0 = new Date(now); t0.setHours(0, 0, 0, 0);
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), wd = (d) => d.toLocaleDateString("en-US", { weekday: "long" });
      const sleeps = (n) => `${n} sleep${n === 1 ? "" : "s"}`;
      const gem = D("gem"), M = D("marlowe"), N = D("ncmhof"), ktv = D("ktv"), pb = D("pickleball");
      let film = null; try { film = gem ? gemLineup(gem).now : null; } catch { /* the window has it */ }
      const adult = gem?.prices?.find((p) => /adult/i.test(p.who))?.price, kid = gem?.prices?.find((p) => /kid/i.test(p.who))?.price;
      const al = M?.album?.date ? albumState(M.album, now) : null;
      let bd = null; try { bd = N?.inductees ? birthdays(N, now)[0] : null; } catch { /* the window has it */ }
      const kt = D("ktown")?.episodes?.[0], eps = (D("ktown")?.episodes || []).slice(0, 8).reverse(); // the last eight, oldest first: views of each
      return [
        film && tile("gl-gem", "gem", { icon: "film", color: "#b83b5e", title: "Movie night", viz: adult ? VIZ.ticket(adult) : null, big: film.title,
          label: [adult && `${adult} a ticket`, kid && `${kid} kids`].filter(Boolean).join(", ") + " at the Gem" }),
        al && !al.out && tile("gl-album", "marlowe", { hero: true, inside: String(al.days), icon: "guitar", color: "#b5651d", title: "Kameron's new album",
          viz: VIZ.ring(1 - Math.min(al.days, 60) / 60), label: `${al.days === 1 ? "sleep" : "sleeps"} till ${wd(new Date(`${M.album.date}T12:00`))}, ${md(new Date(`${M.album.date}T12:00`))}` }),
        bd && bd.days <= 31 && tile("gl-bday", "ncmhof", { icon: "cake", color: "#a0522d", title: bd.days === 0 ? "Happy birthday!" : "Birthday in the Hall", viz: VIZ.life(+bd.born.slice(0, 4), bd.died ? +String(bd.died).slice(0, 4) : null, 1900, now.getFullYear()), big: bd.name,
          label: `${bd.days === 0 ? "today" : bd.days === 1 ? "tomorrow" : `${wd(bd.on)}, ${md(bd.on)}`}${bd.died ? `, would be ${bd.years}` : `, turns ${bd.years}`}` }),
        kt && tile("gl-ktown", "ktown", { icon: "mic", color: "#7b2cbf", title: "Press play", big: `Episode ${kt.ep}`, viz: VIZ.cols(eps.map((e) => e.video?.views || 0)),
          label: `${kt.title.split(" | ")[0]}${kt.video?.views ? `: ${kt.video.views.toLocaleString()} views` : ""}` }),
        ktv?.channels?.length && tile("gl-ktv", "ktv", { icon: "tv", color: "#1b2f9e", title: "Grab the remote", viz: VIZ.keys(ktv.channels.length), big: `${ktv.channels.length} channels`,
          label: "of hometown TV: Earnhardt, K-Town, Swap 'N Shop…" }),
        pb && tile("gl-pickle", "pickleball", { icon: "paddle", color: pb.color || "#2e7d5b", title: "Pickleball", hero: true, viz: VIZ.dots(+pb.courts || 10, "court"), big: `${pb.courts || 10} courts`, label: "indoors, so rain can't stop you" }),
      ].filter(Boolean);
    },
     // the Entertainment tab, whole (Brad, Dec. 23, 2026: "for today, my thinking is Entertainment tab to
    // Entertainment cluster"): its chapters on its page as the tab has them; Hometown folded back in
    band: { lead: "tall", tiles: [["ktv", "l"], ["funTall", "tall", SHAPED.funTall, "page:fun"]], areas: '"st b b a" "st b b a"' }, // tall, large, tall
    duo: [["funTall", "tall", SHAPED.funTall, "page:fun"], ["baseball", "s"]], row: [["parks", "m"], ["baseball", "s"]], name: "Entertainment", slug: "entertainment", color: "#2e7dd1",
    big: () => { const c = cdLine(/Ballers|opener/i); const m = c?.[1]?.match(/(\d+)\s*(\w+)/); return m ? { n: m[1], unit: m[2], label: `to the ${c[0]}` } : null; },
    home: [["ktv", "l"], ["funTall", "tall", SHAPED.funTall, "page:fun"]],
    page: "fun", chapters: "fun",
    when: ({ hour, weekend }) => (hour >= 17 ? 9 : weekend ? 8 : hour >= 15 ? 5 : 2),
    lede: () => ["KTV, shows, hometown music, games and getting out."] },
];
const byId = new Map(CLUSTERS.map((c) => [c.id, c]));

function nextCouncil() {
  const now = NOW();
  return (D("meetings")?.meetings || []).filter((x) => x.category === "City Council" && !x.canceled && new Date(x.start) > now).sort((a, b) => a.start.localeCompare(b.start))[0];
}

/** Every tile on a cluster's page: its own list, or its tab's (less what clusters with their own lists claim). */
function pageTiles(c, defs) {
  let ids;
  if (Array.isArray(c.page)) ids = c.page;
  else {
    const claimed = new Set(CLUSTERS.filter((x) => Array.isArray(x.page) && x !== c).flatMap((x) => x.page));
    ids = (DEFAULT_MEMBERS[c.page] || []).filter((id) => !claimed.has(id) || c.page === "shopping");
    if (c.page === "jobs") ids = [...[...defs.keys()].filter((id) => id.startsWith("job-")), ...ids];
  }
  ids = [...ids, ...(c.extra || [])];
  return [...new Set(ids)].filter((id) => defs.has(id));
}

/** The clusters in order for now: the two always-there ones in their places, the rest by how much they matter. */
/** The newspaper's sections today, in its order: its own section headings, from a copy drawn out of sight. */
let newsSecs = null;
/** What's inside a cluster's page: its tab's chapters as they are today (pulse.js STORIES, via os.js), those with a
 *  widget the site has, a leading chapter first (Brad, Dec. 23, 2026: "the news lead-in shows what's inside; I think that
 *  is an effective strategy for lead-ins"). */
function inside(c) {
  try {
    const now = NOW(), day = now.toLocaleDateString("en-CA"), have = new Set(windowList().map((w) => w.id));
    const leads = (ch) => ch.leads === true || (ch.leads?.from && day >= ch.leads.from && day <= ch.leads.to);
    const chs = storyToday(c.page, now).filter((ch) => ch.ids?.some((id) => have.has(id)) && !/^About This Site$/.test(ch.name));
    return [...new Set([...chs.filter(leads), ...chs.filter((ch) => !leads(ch))].map((ch) => ch.name))];
  } catch { return []; }
}

function newsSections() {
  if (newsSecs) return newsSecs;
  try {
    const data = new Proxy({}, { get: (_, k) => (typeof k === "string" ? D(k) : undefined) });
    const page = frontPage(data, { open: () => {} });
    const skip = /Have You Seen Them/i; // beside it already, in its own tile
    const found = [...new Set([...page.querySelectorAll(".fp-section")].map((e) => e.textContent.trim()).filter((t) => t && !skip.test(t)))];
    const ORDER = ["In Brief", "More News", "From City Hall", "Around Cabarrus", "Columns", "Obituaries", "Public Notices", "Restaurant Grades"]; // a reader's order: news first, then the rest as drawn
    newsSecs = [...ORDER.filter((t) => found.includes(t)), ...found.filter((t) => !ORDER.includes(t))];
    newsSecs = newsSecs.map((t) => t.replace(/^Tonight's /, ""));
  } catch { newsSecs = []; }
  return newsSecs;
}

function ordered() {
  const n = NOW(), ctx = { hour: n.getHours(), dow: n.getDay(), weekend: n.getDay() === 0 || n.getDay() === 6 };
  const rank = (c) => { const ht = heat(c); return ht ? 100 + ht.score : c.when?.(ctx) ?? 0; }; // something timely outranks the hour
  const ranked = CLUSTERS.filter((c) => !c.always).map((c) => [c, rank(c)]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  // something urgent (a crash or closure: when 11) goes first, above Today (Brad, Dec. 23, 2026: "I expected to see a
  // crash at the top of the page")
  // what takes focus goes above Today, what's growing right under it, then News and the rest by the hour
  const focus = ranked.filter((c) => heat(c)?.level === "focus"), grow = ranked.filter((c) => heat(c)?.level === "grow"), calm = ranked.filter((c) => !heat(c));
  if (focus.length || grow.length) return { full: [...focus, byId.get("today"), ...grow, byId.get("news"), ...calm.slice(0, Math.max(0, 2 - grow.length))].filter(Boolean), rest: calm.slice(Math.max(0, 2 - grow.length)) };
  return { full: [byId.get("today"), ranked[0], byId.get("news"), ranked[1], ranked[2]].filter(Boolean), rest: ranked.slice(3) };
}

/** Rising, growing, taking focus (Brad, Dec. 23, 2026: "I want other tiles and clusters to work the same way. Rising,
 *  increasing size, gaining temporary focus"): a cluster's most timely widget right now, by the site's own timely
 *  scores (pulse.js, the ones behind Right now). Urgent (a crash, a weather warning, the Council meeting live) takes the
 *  cluster over and puts it above Today; 70 and up otherwise (Council meeting day, a holiday trash delay, a big event
 *  today) moves the cluster up under Today and doubles that widget's tile. Below 70, nothing changes. When it passes, so does the focus. */
const FOCUS = 90, GROW = 70;
let heatCache = null;
// Worked out for every cluster at once, so a widget grows in only one: never one Today already shows (its events, the
// weather, the sky), and otherwise the first cluster whose page holds it
function heat(c) {
  if (!heatCache || heatCache.at !== NOW().getTime()) {
    const T = timelyNow(), by = new Map(), claimed = new Set(byId.get("today")?.page || []);
    let have = new Set(); try { have = new Set(windowList().map((w) => w.id)); } catch { /* none */ }
    const hot = Object.entries(T).filter(([id, r]) => r?.score >= GROW && have.has(id) && !claimed.has(id)).sort((a, b) => b[1].score - a[1].score);
    for (const cl of CLUSTERS) {
      if (!cl.page || cl.always) continue;
      let ids; try { ids = new Set(storyToday(cl.page, NOW()).flatMap((ch) => ch.ids || [])); } catch { continue; }
      const pick = hot.find(([id]) => ids.has(id) && !claimed.has(id));
      if (!pick) continue;
      const best = { id: pick[0], score: pick[1].score, reason: pick[1].reason };
      // taking focus is for safety and the moment itself: what the rules mark urgent (a weather watch or warning, the
      // Council meeting live) and NCDOT's crash or full closure (a partial closure can last weeks). Anything else
      // timely, however high (a holiday trash delay scores 92), grows.
      best.level = best.score >= FOCUS && (pick[1].urgent || (best.id === "incidents" && roadAlert())) ? "focus" : "grow";
      claimed.add(best.id); by.set(cl.id, best);
    }
    heatCache = { at: NOW().getTime(), by };
  }
  return c ? heatCache.by.get(c.id) || null : null;
}

/** A crash or full closure around Kannapolis right now (NCDOT), or null: what puts Transit at the top. A partial
 *  closure or roadwork can last weeks, so it doesn't. */
function roadAlert(now = NOW()) {
  const inc = D("incidents"); if (!inc || roadStatus(inc, now).tone !== "bad") return null;
  const e = leadEvent(inc, now);
  return e && (e.kind === "incident" || (e.full_closure && e.kind !== "roadwork")) ? e : null;
}

// ---- tiles ----
// A lead-in carries the cluster's one big fact (a number from the data) or a picture already on the site (Brad, Dec. 23,
// 2026: lead-ins that earn their space), then a sentence, then the way into its page.
// Every lead-in alike (Brad, Dec. 23, 2026: "the Shop and Food lead-ins have images and aren't like the other info related
// lead-ins. I want them all to be consistent, ultimately leading people to the larger pages"): its name, one big fact, a
// sentence, "See all →". No pictures.
function leadIn(c, size) {
  const list = c.list ? c.list() : c.page ? inside(c) : [];
  const lines = list.length ? [] : c.lede().filter(Boolean), big = c.big?.(), pics = c.pic?.();
  const bigEl = big ? h("div", { class: "cl-big" }, h("b", {}, String(big.n)), big.unit ? h("span", { class: "cl-big-unit" }, big.unit) : null, h("span", { class: "cl-big-label" }, big.label)) : null;
  const picEl = pics?.length ? h("div", { class: `cl-pics n${Math.min(pics.length, 4)}` }, pics.slice(0, 4).map((p) => h("img", { src: /^(https?:|\/)/.test(p.src) ? p.src : `/${p.src}`, alt: p.alt || "", loading: "lazy" }))) : null;
  const kicker = h("h2", { class: "cl-kicker" }, c.name), more = h("p", { class: "cl-more" }, "See all →"); // every lead-in the same way into its page (Brad, Dec. 23, 2026)
  const body = size === "s"
      ? h("div", { class: "tile-body cl-story" }, kicker, picEl || bigEl || (lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null), more)
      : h("div", { class: "tile-body cl-story" }, kicker, picEl, bigEl, lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null,
        list.length ? [h("div", { class: "mini-head cl-list-head" }, "Inside"), h("ul", { class: "cl-list" }, list.map((t) => h("li", {}, t)))] : null, picEl || bigEl ? null : lines.slice(1).map((l) => h("p", { class: "cl-sub" }, l)), more);
  // opens "cluster-<id>": no window by that name (the tap goes to the page), but its showings count as the lead-in's
  const el = buildTile({ id: `story-${c.id}`, opens: `cluster-${c.id}`, label: c.name, build: () => body }, size);
  if (!el) return null;
  el.querySelector(".tile-open")?.setAttribute("aria-label", `Open the ${c.name} page`);
  el.classList.add("cl-story-tile");
  if (picEl) el.classList.add("cl-has-pic");
  el.style.setProperty("--cl", c.color);
  // the lead-in opens its cluster's page (before the tile's own button sees the tap)
  el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); trackCluster(c.id, "lead-in"); go(c.id); } }, true);
  return el;
}

// ---- varied arrangements (Brad, Dec. 23, 2026: the clusters all looked the same) ----
// On a desktop each cluster takes one of a few arrangements, in turn, so the page has a rhythm: the lead-in on the left,
// on the right, or across the top; compact rows the same. An arrangement that doesn't fit a cluster's tiles is skipped.
// Areas: "st" the lead-in, "a" the first tile, "b" and "c" the next ones.
// The lead-in can sit anywhere in its cluster (Brad, Dec. 23, 2026: "it's okay for the Lead-in tile to be located anywhere in
// the cluster, adding visual variety"): first column, second, third, last, across the top or along the bottom.
const FULL = {
  left: { lead: "tall", fits: { "l,s,s": ["st a a b", "st a a c"], "l,tall": ["st a a b", "st a a b"], "tall,m,m": ["st a b b", "st a c c"] } },
  mid: { lead: "tall", fits: { "l,s,s": ["a a st b", "a a st c"], "l,tall": ["a a st b", "a a st b"], "tall,m,m": ["a st b b", "a st c c"] } },
  right: { lead: "tall", fits: { "l,s,s": ["a a b st", "a a c st"], "l,tall": ["b a a st", "b a a st"], "tall,m,m": ["b b a st", "c c a st"] } },
  bottom: { lead: "m", fits: { "l,s,s": ["a a b c", "a a st st"] } },
  second: { lead: "tall", fits: { "l,s,s": ["b st a a", "c st a a"], "l,tall": ["b st a a", "b st a a"], "tall,m,m": ["b b st a", "c c st a"] } },
  top: { lead: "m", fits: { "l,s,s": ["st st a a", "b c a a"] } },
};
const FULL_ORDER = ["left", "mid", "bottom", "right", "second", "top"];
const COMPACT = {
  c1: { lead: "s", fits: { "m,s": ["st a a b"] } },
  c3: { lead: "m", fits: { "m,s": ["st st a a"] }, drop: 1 }, // the lead-in wide, beside the medium tile only
  c2: { lead: "s", fits: { "m,s": ["b a a st"] } },
};
function arrange(tiles, kinds, turn, order, prev) {
  const sig = tiles.map((t) => t[1]).join(",");
  const fits = order.map((_, k) => order[(turn + k) % order.length]).filter((name) => kinds[name].fits[sig]);
  const name = fits.find((n) => n !== prev) || fits[0]; // never the same arrangement twice in a row
  if (!name) return { lead: "tall", areas: null, tiles };
  const a = kinds[name];
  return { name, lead: a.lead, areas: a.fits[sig], tiles: a.drop ? tiles.slice(0, tiles.length - a.drop) : tiles };
}

function tileFor([id, size, build, opens], defs) {
  if (id === "missingTall") { // the Missing widget at its large size (three people), stacked in a tall tile
    const el = defs.has("missing") ? buildTile(defs.get("missing"), "l") : null;
    if (el) { el.classList.replace("size-l", "size-tall"); el.classList.add("cl-mp-tall"); }
    return el;
  }
  if (opens?.startsWith("page:")) { // a list of places (each row opens its own): the tile opens its cluster's page
    const to = opens.slice(5), name = byId.get(to)?.name || to;
    const el = buildTile({ id, opens: `cluster-${to}`, label: name, build }, size);
    if (el) {
      el.querySelector(".tile-open")?.setAttribute("aria-label", `Open the ${name} page`);
      el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); trackCluster(to, "list"); go(to); } }, true);
    }
    return el;
  }
  if (opens === "frontpage") { // the front page tile opens the News page (its headlines open their stories)
    const el = buildTile({ id, opens: "cluster-news", label: "Front page", build }, size);
    if (el) {
      el.querySelector(".tile-open")?.setAttribute("aria-label", "Open the News page: today's front page");
      el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); trackCluster("news", "front-page"); go("news"); } }, true);
    }
    return el;
  }
  if (build) { const el = buildTile({ id, opens, label: defs.get(opens)?.label, build }, size); if (el) el.dataset.tile = opens; return el; }
  return defs.has(id) ? buildTile(defs.get(id), size) : null;
}

// Right now and Coming up as two tiles side by side (Brad, Dec. 23, 2026). Their items are the app's own (moved from the
// bars it draws, so each still opens what it opened there); the bars are hidden.
function nowLists() {
  const pick = (sel) => document.querySelector(`#now ${sel}`) || document.querySelector(`.cl-today ${sel}`); // a redraw reuses the lists already moved
  return { now: pick(".now-items"), cd: pick(".cd-items") };
}

// Today: Right now is its lead-in, Coming up joins it (Brad, Dec. 23, 2026: "It seems Right Now tile and Today cluster are
// related").
/** Today's sky, three glance tiles (Brad, Dec. 23, 2026: "do all three and let me see"): the sun's day as an arc, the
 *  moon as it looks tonight, the space station's next pass across the sky. Sun times are worked out here (sundial.js,
 *  for the real sundial's spot downtown); the moon and the passes are the Sky widget's (sky.json, read each day). */
function skyTiles() {
  const now = NOW(), sky = D("sky"), S = D("sundial"), out = [];
  const t = (d) => d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  const hm = (x) => { const [a, b] = x.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")} ${a < 12 ? "AM" : "PM"}`; };
  if (S?.lat) {
    const lat = +S.lat, lon = +S.lon, day = sunDay(now, lat, lon);
    if (day.rise && day.set) {
      const len = day.set - day.rise, pts = Array.from({ length: 25 }, (_, i) => [i / 24, sunAt(new Date(+day.rise + (len * i) / 24), lat, lon).alt]);
      const after = now > day.set, tomorrow = after ? sunDay(new Date(+now + 864e5), lat, lon) : null;
      const light = `${Math.floor(len / 36e5)} hr ${Math.round((len % 36e5) / 6e4)} min of daylight`;
      out.push(["gl-sun", "sundial", { icon: "sundial", color: "#e0a020", title: after ? "Sunrise" : now < day.rise ? "Sunrise" : "Sunset",
        big: t(after ? tomorrow.rise : now < day.rise ? day.rise : day.set), viz: VIZ.sun(pts, (now - day.rise) / len, sunAt(now, lat, lon).alt),
        label: after ? "tomorrow morning" : now < day.rise ? light : `${sky?.date === now.toLocaleDateString("en-CA") && sky.dark ? `dark by ${hm(sky.dark)}; ` : ""}${light}` }]);
    }
  }
  if (sky?.moon && sky.date === now.toLocaleDateString("en-CA"))
    out.push(["gl-moon", "sky", { icon: "moon", color: "#8a9bd6", title: "Tonight's moon", hero: true, big: sky.moon.phase, viz: VIZ.moon(sky.moon.phase, sky.moon.lit),
      label: `${sky.moon.lit} lit${sky.moon.rise ? `, rises ${hm(sky.moon.rise)}` : ""}` }]);
  const pass = (sky?.passes || []).find((p) => new Date(p.start) > now);
  if (pass?.track?.length > 1) {
    const at = new Date(pass.start);
    out.push(["gl-iss", "sky", { icon: "ufo", color: "#4f8fd6", title: "Wave at the space station", viz: VIZ.dome(pass.track),
      big: `${at.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" })} ${t(at)}`,
      label: `${pass.minutes} min overhead, from the ${pass.from}` }]);
  }
  return out;
}

function todaySection(c, defs) {
  const { now, cd } = nowLists();
  // built like every other lead-in (Brad, Dec. 23, 2026: "the today tile, should look like other lead-in tiles"): the cluster's
  // tint, the color bar over its name, the lede (the date), its Right now lines in place of a big fact, "See all →"
  const lead = h("article", { class: "tile-w size-l cl-story-tile cl-today-lead", style: `--a:st; --cl:${c.color}` },
    h("div", { class: "tile-body cl-story" },
      h("h2", { class: "cl-kicker" }, c.name),
      h("p", { class: "cl-lede" }, day(NOW(), { weekday: "long", month: "long", day: "numeric" })),
      now ? h("div", { class: "cl-today-now" }, h("div", { class: "mini-head" }, "Right now"), now) : null,
      h("button", { type: "button", class: "cl-more", onclick: () => { trackCluster(c.id, "see-all"); go(c.id); } }, "See all →")));
  const coming = cd ? h("article", { class: "tile-w size-s now-tile nt-cd", style: "--a:c" },
    h("div", { class: "tile-body" }, h("div", { class: "now-tile-head" }, h("span", { class: "now-tile-dot", "aria-hidden": "true" }), h("h2", {}, "Coming up")), cd)) : null;
  const w = tileFor(["weather", "s"], defs), ev = tileFor(["eventsTall", "tall", SHAPED.eventsTall, "events"], defs);
  if (w) w.style.setProperty("--a", "a"); if (ev) ev.style.setProperty("--a", "b");
  const sky = skyTiles().map(([id, opens, o], i) => { const el = tileFor([id, "s", () => SHAPED.glance({ opens, ...o }), opens], defs); if (el) el.style.setProperty("--a", "def"[i]); return el; }).filter(Boolean);
  const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-today-grid${sky.length === 3 ? " cl-today-sky" : ""}` }, lead, w, coming, ev, sky.length === 3 ? sky : null);
  // mixed sizes (Brad, Dec. 23, 2026: "change up the today tile sizes"), two rows like every other full cluster (".. the today
  // cluster seems twice as tall as other clusters"): Today large, the weather and Coming up small, the events tall
  grid.style.setProperty("--areas", sky.length === 3 ? '"st st a b" "st st c b" "d e f b"' : '"st st a b" "st st c b"');
  return h("section", { class: "cl cl-today", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
}

// The top bar's things as a cluster of their own, first on the page (Brad, Dec. 23, 2026: "let's experiment with taking the
// things from the top bar and making them into a cluster"): the name and its dial, the A–Z Index, the Facebook Group and
// Feedback, each a small tile; the theme switch rides in the name's tile. The bar itself is hidden. Each tile works the
// bar's own button (the Index keeps its analytics, the theme its label).
/** Open the Index at a letter (the window's own "open at" for a link to one part of a window), or at the next letter that
 *  has entries (the Index has none under I, X or Y today). */
function indexAt(L) {
  trackLetter(L);
  openWindow("index", null, { via: "topbar", at: `ix-${L}` });
  if (document.getElementById(`ix-${L}`)) return;
  const next = [...document.querySelectorAll(".ix-letter")].map((e) => e.id.slice(3)).find((x) => x > L && x !== "#");
  if (next) openWindow("index", null, { via: "topbar", push: false, at: `ix-${next}` });
}

function siteSection() {
  // which letters have entries: the Index drawn once, out of sight, as its window draws it (Brad, Dec. 23, 2026: "just like
  // index window, letters in the tile should be disabled/dimmed if no entries exist for the letter")
  if (!document.querySelector(".ix-letter")) { try { renderIndex(); } catch { /* the Index draws when opened */ } }
  const lettered = new Set([...document.querySelectorAll(".ix-letter")].map((e) => e.id.slice(3)));
  const has = (L) => !lettered.size || lettered.has(L);
  const bar = (id) => document.getElementById(id);
  const mark = document.querySelector(".topbar .brand-mark")?.cloneNode(true);
  const themeLabel = () => bar("theme-toggle")?.querySelector(".theme-label")?.textContent || "Theme";
  const themeBtn = h("button", { type: "button", class: "st-theme", onclick: (e) => { bar("theme-toggle")?.click(); e.currentTarget.lastChild.textContent = themeLabel(); } },
    h("span", { "aria-hidden": "true" }, "◐ "), themeLabel());
  const tile = (cls, kids, attrs = {}) => h(attrs.href ? "a" : "button", { class: `tile-w size-s st-tile ${cls}`, ...(attrs.href ? {} : { type: "button" }), ...attrs }, kids);
  const fb = bar("group-btn"), fbIcon = fb?.querySelector("svg")?.cloneNode(true);
  return h("section", { class: "cl cl-site", id: "cl-site", "aria-label": "Kannapolis Talk", style: "--cl:var(--accent)" },
    h("div", { class: "home-grid cl-grid cl-site-grid" },
      h("div", { class: "tile-w size-s st-tile st-brand cl-story-tile" },
        h("div", { class: "st-brand-row" }, mark, h("div", {}, h("h1", { class: "st-name" }, "Kannapolis Talk"), h("p", { class: "st-sub" }, "Civic Dashboard")),
          // the Facebook Group inside the logo tile, right of the name (Brad, Dec. 23, 2026)
          h("a", { class: "st-fb-btn", href: fb?.href || "https://www.facebook.com/groups/ktalk", target: "_blank", rel: "noopener", "aria-label": "Kannapolis Talk Facebook Group (opens Facebook)" },
            fbIcon, h("span", {}, "Group")),
          // Feedback a button too, right of the Facebook Group (Brad, Dec. 23, 2026)
          // (main.js fills in its email on click: the page, and the widget if one is open)
          h("a", { class: "st-fd-btn", href: bar("feedback-btn")?.href || "#", "aria-label": "Feedback (email)", title: "Feedback: email an idea or a fix" }, h("span", { "aria-hidden": "true" }, "📬"), h("span", {}, "Feedback"))), themeBtn),
// the A–Z Index tile: every letter, each opening the Index at its letter (Brad, Dec. 23, 2026: "A-Z index tile should
      // contain the clickable letters of the index"); a letter with no entries goes to the next one that has some
      h("div", { class: "tile-w size-s st-tile st-index" },
        h("nav", { class: "st-abc", "aria-label": "A–Z Index: jump to a letter" }, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((L) => has(L)
          ? h("button", { type: "button", "aria-label": `Index: ${L}`, onclick: () => indexAt(L) }, L)
          : h("span", { "aria-hidden": "true" }, L))))));
}

function draw() {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  let root = document.getElementById("stories");
  if (!root) document.getElementById("home").after(root = h("div", { id: "stories", "aria-label": "Widgets, in groups" }));
  const { full, rest } = ordered();
  let fullTurn = 0, compactTurn = 0, prevFull = null, prevCompact = null;
  const glanceSection = (c) => {
    const ht = heat(c), names = ["a", "b", "c", "d", "e", "f"];
    let list = c.glance();
    if (ht && !(ht.level === "focus" && list.length === 1)) { // (a crash: Transit's glance() already gave its one big tile)
      const own = defs.get(ht.id), big = own ? buildTile(own, "l") : null;
      if (big) {
        big.classList.add("cl-hot-tile");
        big.prepend(h("span", { class: "cl-hot-tag" }, "Right now"));
        list = ht.level === "focus" ? [[ht.id, "l", null, ht.id, big]] : [[ht.id, "l", null, ht.id, big], ...list.filter((t) => t[3] !== ht.id && t[0] !== `gl-${ht.id}`).slice(0, 2)];
      }
    }
    const els = list.slice(0, 6).map((t, i) => { const el = t[4] || tileFor(t, defs); if (el) el.style.setProperty("--a", names[i]); return el; }).filter(Boolean);
    const st = leadIn(c, "tall"); if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-glance-grid${els.length === 1 ? " cl-glance-alert" : ""}${els.length === 3 ? " cl-glance-grow" : ""}` }, st, els);
    // one tile (a crash's Heads up!, or anything else taking focus): the whole cluster beside the lead-in; three (a
    // widget growing): it takes two columns and two rows, two glance tiles beside it
    const turn = fullTurn++ % 2;
    grid.style.setProperty("--areas", els.length === 1 ? (turn ? '"a a a st" "a a a st"' : '"st a a a" "st a a a"')
      : els.length === 3 ? (turn ? '"b a a st" "c a a st"' : '"st a a b" "st a a c"') : turn ? '"a b c st" "d e f st"' : '"st a b c" "st d e f"');
    return h("section", { class: `cl cl-glance${ht ? ` cl-hot cl-${ht.level}` : ""}`, id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  const section = (c, compact) => {
    const tiles = compact ? c.row : c.home;
    const lay = compact ? arrange(tiles, COMPACT, compactTurn++, ["c1", "c3", "c2"], prevCompact) : arrange(tiles, FULL, fullTurn++, FULL_ORDER, prevFull);
    if (compact) prevCompact = lay.name; else prevFull = lay.name;
    const names = ["a", "b", "c"];
    const els = lay.tiles.map((t, i) => { const el = tileFor(t, defs); if (el) el.style.setProperty("--a", names[i]); return el; }).filter(Boolean);
    const st = leadIn(c, lay.lead);
    if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: `home-grid cl-grid${lay.areas ? " cl-fixed" : ""}` }, st, els);
    if (lay.areas) grid.style.setProperty("--areas", lay.areas.map((r) => `"${r}"`).join(" "));
    return h("section", { class: `cl${compact ? " cl-compact" : ""}`, id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  // The compact clusters (Brad, Dec. 23, 2026: the side-by-side clusters were "like mirror images. and these sections follow
  // each other, making it look repetitive"): bands take turns among three forms, never the same twice running:
  //   pair  two clusters side by side, built differently: one a "tall half" (lead-in, small tile, tall tile), the other a
  //         "medium half" (a medium tile across one row, the lead-in and a small tile on the other)
  //   solo  one cluster, two rows: lead-in, small tile, tall tile and its large tile
  //   rows  two one-row clusters, stacked
  const blockEl = (c, kind, els, areas) => {
    const st = leadIn(c, "s");
    if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-${kind}-grid` }, st, els);
    grid.style.setProperty("--areas", areas);
    return h("section", { class: `cl cl-compact cl-duo cl-${kind}`, id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  const place = (list) => list.map(([t, n]) => { if (!t) return null; const el = tileFor(t, defs); if (el) el.style.setProperty("--a", n); return el; }).filter(Boolean);
  let tallTurn = 0, medTurn = 0, soloTurn = 0, pairTurn = 0;
  const tallHalf = (c) => { const [tall, small] = c.duo;
    return blockEl(c, "tallhalf", place([[tall, "a"], [small, "b"]]), ['"st a" "b a"', '"b a" "st a"', '"a st" "a b"', '"a b" "a st"'][tallTurn++ % 4]); };
  const medHalf = (c) => { const [m, small] = c.row;
    return blockEl(c, "medhalf", place([[m, "a"], [small, "b"]]), ['"a a" "st b"', '"st b" "a a"', '"a a" "b st"', '"b st" "a a"'][medTurn++ % 4]); };
  const soloSection = (c) => {
    const [tall] = c.duo, notTall = ([id, , b]) => id !== tall[3] && id !== tall[0] && !b; // a widget the tall tile isn't already
    const big = c.home.find((t) => t[1] === "l" && notTall(t)) || c.home.find(notTall);
    const shown = new Set([big?.[0], tall[3], tall[0]]);
    const small = [c.duo[1], ...c.home.filter(([, z]) => z === "s"), [c.row[1][0], "s"]].find((t) => t && !shown.has(t[0])) || null; // never one the block already shows
    return blockEl(c, "solo", place([[tall, "a"], [big && [big[0], "l", big[2], big[3]], "b"], [small, "c"]]),
      ['"st a b b" "c a b b"', '"b b a st" "b b a c"', '"c a b b" "st a b b"', '"b b st a" "b b c a"'][soloTurn++ % 4]);
  };
  // a cluster with a band of its own (Entertainment: tall, large, tall; Shop: three tall shops), full width
  const bandSection = (c) => {
    const st = leadIn(c, c.band.lead);
    if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: "home-grid cl-grid cl-fixed cl-band-grid" }, st, place(c.band.tiles.map((t, i) => [t, ["b", "a", "c"][i]])));
    grid.style.setProperty("--areas", c.band.areas);
    return h("section", { class: "cl cl-compact cl-band", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  const canSolo = (c) => c.duo && !c.band && !c.glance && c.home.some(([id, , b]) => id !== c.duo[0][3] && !b);
  const compactEls = [];
  const queue = [...rest];
  const FORMS = ["pair", "solo", "rows"];
  let form = 0, last = null;
  while (queue.length) {
    if (queue[0].glance) { compactEls.push(glanceSection(queue.shift())); last = "glance"; continue; }
    if (queue[0].band) { compactEls.push(bandSection(queue.shift())); last = "band"; continue; } // a band of its own, full width
    let f = FORMS[form++ % FORMS.length];
    if (f === last) f = FORMS[form++ % FORMS.length];
    if (queue.length === 1) f = canSolo(queue[0]) && last !== "solo" ? "solo" : "row1"; // the last one: never a second solo running
    if (f === "solo") {
      const i = queue.findIndex(canSolo);
      if (i < 0) f = "rows"; else { compactEls.push(soloSection(queue.splice(i, 1)[0])); last = f; continue; }
    }
    if (f === "pair") {
      const i = queue.findIndex((c) => c.duo && !c.band && !c.glance); // the tall half needs a tall tile
      const j = queue.findIndex((c, k) => k !== i && !c.band && !c.glance);
      if (i >= 0 && j >= 0) {
        const [t, m] = [queue[i], queue[j]];
        queue.splice(Math.max(i, j), 1); queue.splice(Math.min(i, j), 1);
        const halves = [tallHalf(t), medHalf(m)];
        if (pairTurn++ % 2) halves.reverse(); // the tall half on the left, then on the right
        compactEls.push(h("div", { class: "cl-pair" }, halves)); last = f; continue;
      }
      f = "rows";
    }
    // rows (or the one left over without a tall tile): one-row clusters, stacked; never the one with a band of its own
    const take = [];
    for (let k = 0; k < queue.length && take.length < (f === "row1" ? 1 : 2); k++) if (!queue[k].band && !queue[k].glance) take.push(queue[k]);
    if (!take.length) { queue.push(queue.shift()); continue; }
    take.forEach((c) => queue.splice(queue.indexOf(c), 1));
    compactEls.push(...take.map((c) => section(c, true))); last = "rows";
  }
  const fullEls = full.map((c) => (c.id === "today" ? todaySection(c, defs) : c.glance ? glanceSection(c) : c.band ? bandSection(c) : section(c, false)));
  root.replaceChildren(siteSection(), ...fullEls, ...compactEls);
  watchViz(root); // the glance pictures come in as they scroll into view
}

// ---- cluster pages ----
// No navigation bar (Brad, Dec. 23, 2026: "No bar at all"): Home scrolls, and a lead-in is the door to its cluster's page,
// at its tab's own address (/city/, /food/ …; Today, with no tab of its own, at /?page=today).
const pathOf = (c) => (c.slug ? `/${c.slug}/` : `/?page=${c.id}`);
const pageNow = () => {
  const q = new URLSearchParams(location.search).get("page");
  if (q && byId.has(q)) return q;
  const t = tabFromUrl();
  return t && t !== "home" && byId.has(t) ? t : null;
};
const START_HOME = !pageNow(); // opened on Home (its Right now and Coming up are Home's)
let homeY = 0, entered = false;
// A cluster with a tab of its own opens as that tab, drawn by the site as it always is (Brad, Dec. 23, 2026: the mobile
// pass found the pages drawn here twice as long on phones as the tabs, which carry their own phone layouts): its
// chapters, sizes and Right now, at its address, counted as a tab view. Today, with no tab, is drawn here.
const isTab = (id) => TABS.some((t) => t.id === id && id !== "home");
function go(page) {
  if (page && !pageNow()) { homeY = scrollY; entered = true; }
  if (!page && !START_HOME && !entered) { location.assign("/"); return; } // opened on a tab's page: Home fresh, with its own Right now
  if (page && isTab(page)) setTab(page); // the tab, its address pushed by the site
  else { if (!page) setTab("home", { push: false }); history.pushState(null, "", page ? pathOf(byId.get(page)) : "/"); }
  route({ fresh: true });
}
const back = () => (entered ? history.back() : go(null)); // came from Home: back to it, where you were

function pageHead(c, extra = null) {
  return [h("button", { class: "pg-back", type: "button", onclick: back }, "← Home"),
    h("h1", { class: "pg-title", style: `--cl:${c.color}` }, c.name),
    ...c.lede().filter(Boolean).map((l, i) => h("p", { class: i ? "pg-sub" : "pg-lede" }, l)), extra];
}

/** Today's page: its widgets at their usual sizes (every other cluster's page is its tab). */
function clusterPage(c) {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  const ids = pageTiles(c, defs);
  return h("div", { class: "cl-page", style: `--cl:${c.color}` }, pageHead(c),
    h("div", { class: "home-grid pg-grid" }, ids.map((id) => buildTile(defs.get(id), defs.get(id).size || "m")).filter(Boolean)));
}

function route({ fresh = false } = {}) {
  const c = byId.get(pageNow());
  const root = document.getElementById("stories");
  let pg = document.getElementById("cl-pagewrap"), head = document.getElementById("cl-tabhead");
  if (pg) { pg.hidden = true; pg.replaceChildren(); }
  if (head) head.remove();
  document.body.classList.remove("cl-on-page", "cl-on-tab");
  if (c && isTab(c.id)) { // the tab, under its cluster's heading
    document.getElementById("now")?.before(h("div", { id: "cl-tabhead", class: "cl-page", style: `--cl:${c.color}` }, pageHead(c)));
    root.hidden = true;
    document.body.classList.add("cl-on-page", "cl-on-tab");
    document.title = `${c.name} | Kannapolis Talk`;
    if (fresh) window.scrollTo(0, 0);
  } else if (c) { // Today
    if (fresh) trackPageView(c.name);
    if (!pg) root.after(pg = h("div", { id: "cl-pagewrap" }));
    pg.replaceChildren(clusterPage(c));
    root.hidden = true; pg.hidden = false;
    document.body.classList.add("cl-on-page");
    document.title = `${c.name} | Kannapolis Talk`;
    window.scrollTo(0, 0);
  } else {
    root.hidden = false;
    document.title = "Kannapolis Talk · Kannapolis, NC Civic Dashboard";
    if (!fresh) window.scrollTo(0, homeY);
  }
}

/** Clusters on: Home's stories, the page the address names, and a fresh Home every ten minutes. */
export function startClusters() {
  if (START_HOME) draw();
  else document.getElementById("home").after(h("div", { id: "stories", hidden: true })); // drawn when Home loads
  addEventListener("popstate", () => route());
  document.addEventListener("cl-go", (e) => { if (byId.has(e.detail)) go(e.detail); }); // the A–Z Index's words for a page
  route();
  setInterval(() => { if (!pageNow() && START_HOME) draw(); }, 10 * 60e3);
}
