// Clusters (Brad, Dec. 22–23, 2026): Home told as a few short stories, picked for the time and day, and every tab a
// cluster of the same name, its page the tab's own chapters (the bridge: "by using a bridge from the current to the
// future"). Off until switched on (?clusters=1 here; ?clusters=0 off again): index.html sets html.clusters, and main.js
// starts this when it's set. The tab bar and top bar are hidden then; the tab's own address (/city/ …) shows its cluster
// page. ?at=2026-12-26T12:00 previews another time.
//
//   - The site cluster first: the name, the Facebook Group, Feedback, the A–Z letters (the top bar's things).
//   - Full clusters: Today and News always, plus the three that matter most right now: the lead-in and its tiles in
//     one 4×2 rectangle. The rest compact: pairs, solos and rows, in turn.
//   - A lead-in (name, one big fact, a sentence, "See all →") opens its cluster's page.
import { tileDefList, buildTile, windowList, openWindow, chip, setTab } from "./os.js";
import { h } from "./ui.js";
import { DEFAULT_MEMBERS, TABS, tabFromUrl } from "./tabs.js";
import { shopOpen } from "./sections/shop.js";
import { upcomingEvents, evTitle, fmtTime } from "./sections/events.js";
import { nextTrains } from "./sections/train.js";
import { SHAPED, D, fpFonts, frontPicks } from "./sections/clustertiles.js";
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
    // full width on Home (Brad, Dec. 23, 2026): the lead-in, the next trains in a tall tile, gas and road incidents
    band: { lead: "tall", tiles: [["gas", "m"], ["trainTall", "tall", SHAPED.trainTall, "train"], ["incidents", "m"]], areas: '"st a b b" "st a c c"' }, // the bridge: the transportation tab's own chapters on its page
    row: [["gas", "m"], ["train", "s"]], name: "Transit", slug: "transportation", color: "var(--icon-3)",
    big: () => { const g = D("gas")?.grades.regular.stations[0]; return g ? { n: `$${g.price.toFixed(2)}`, label: `cheapest regular, ${g.name}` } : null; },
    home: [["trainTall", "tall", SHAPED.trainTall, "train"], ["gas", "m"], ["incidents", "m"]], page: "transportation",
    when: ({ hour, weekend }) => (weekend ? 4 : hour >= 6 && hour < 9 ? 9 : hour >= 15 && hour < 18 ? 8 : 5),
    lede: () => {
      const t = D("train") ? nextTrains(D("train"), { n: 1, now: NOW() })[0] : null;
      return [t ? `Next train: ${clock(t.time)} to ${t.to}.` : "Trains, buses, roads and gas."];
    } },
  { id: "schools", chapters: "schools",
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
        w && g("gl-missed", "waste", { icon: "trash", color: "#1f8a8a", title: "Missed a pickup?", big: w.missed?.phone || w.phone, label: "Call within 24 hours", action: { href: `tel:${(w.missed?.phone || w.phone).replace(/\D/g, "")}`, label: "Call" } }),
        u && g("gl-bill", "utility", { icon: "bill", color: "#2e7d5b", title: "Your bill", big: "Pay online", label: `or by phone, ${u.phones?.pay_by_phone}`, action: { href: u.portal, label: "Pay" } }),
        ["gl-water", "s", SHAPED.waterGlance, "water"],
        dr?.city && g("gl-drought", "drought", { icon: "gauge", color: "#2a78d6", title: "Water restrictions", big: dr.city.level === 0 ? "None" : dr.city.name, label: `since ${new Date(`${dr.city.effective}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` }),
        cm && g("gl-council", "meetings", { icon: "gavel", color: "#5c6bc0", title: "City Council", big: day(new Date(cm.start), { weekday: "short", month: "short", day: "numeric" }), label: `Next meeting, ${clock(cm.start.slice(11, 16))}` }),
        leaf ? g("gl-leaf", "waste", { icon: "leaf", color: "#b5651d", title: "Loose leaves", big: `Through ${new Date(`${leaf.end}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, label: "Rake to the curb, no bags" })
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
  { id: "fun", // the Entertainment tab, whole (Brad, Dec. 23, 2026: "for today, my thinking is Entertainment tab to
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
  const ranked = CLUSTERS.filter((c) => !c.always).map((c) => [c, c.when?.(ctx) ?? 0]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  return { full: [byId.get("today"), ranked[0], byId.get("news"), ranked[1], ranked[2]].filter(Boolean), rest: ranked.slice(3) };
}

// ---- tiles ----
// A lead-in carries the cluster's one big fact (a number from the data) or a picture already on the site (Brad, Dec. 23,
// 2026: lead-ins that earn their space), then a sentence, then the way into its page.
// Every lead-in alike (Brad, Dec. 23, 2026: "the Shop and Food lead-ins have images and aren't like the other info related
// lead-ins. I want them all to be consistent, ultimately leading people to the larger pages"): its name, one big fact, a
// sentence, "See all →". No pictures.
function leadIn(c, size) {
  const lines = c.lede().filter(Boolean), big = c.big?.(), pics = c.pic?.();
  const bigEl = big ? h("div", { class: "cl-big" }, h("b", {}, String(big.n)), big.unit ? h("span", { class: "cl-big-unit" }, big.unit) : null, h("span", { class: "cl-big-label" }, big.label)) : null;
  const picEl = pics?.length ? h("div", { class: `cl-pics n${Math.min(pics.length, 4)}` }, pics.slice(0, 4).map((p) => h("img", { src: /^(https?:|\/)/.test(p.src) ? p.src : `/${p.src}`, alt: p.alt || "", loading: "lazy" }))) : null;
  const kicker = h("h2", { class: "cl-kicker" }, c.name), more = h("p", { class: "cl-more" }, "See all →"); // every lead-in the same way into its page (Brad, Dec. 23, 2026)
  const body = size === "s"
      ? h("div", { class: "tile-body cl-story" }, kicker, picEl || bigEl || (lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null), more)
      : h("div", { class: "tile-body cl-story" }, kicker, picEl, bigEl, lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null,
        c.list?.()?.length ? [h("div", { class: "mini-head cl-list-head" }, "Inside"), h("ul", { class: "cl-list" }, c.list().map((t) => h("li", {}, t)))] : null, picEl || bigEl ? null : lines.slice(1).map((l) => h("p", { class: "cl-sub" }, l)), more);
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
  const grid = h("div", { class: "home-grid cl-grid cl-fixed cl-today-grid" }, lead, w, coming, ev);
  // mixed sizes (Brad, Dec. 23, 2026: "change up the today tile sizes"), two rows like every other full cluster (".. the today
  // cluster seems twice as tall as other clusters"): Today large, the weather and Coming up small, the events tall
  grid.style.setProperty("--areas", '"st st a b" "st st c b"');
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
    const names = ["a", "b", "c", "d", "e", "f"], els = c.glance().slice(0, 6).map((t, i) => { const el = tileFor(t, defs); if (el) el.style.setProperty("--a", names[i]); return el; }).filter(Boolean);
    const st = leadIn(c, "tall"); if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: "home-grid cl-grid cl-fixed cl-glance-grid" }, st, els);
    grid.style.setProperty("--areas", fullTurn++ % 2 ? '"a b c st" "d e f st"' : '"st a b c" "st d e f"');
    return h("section", { class: "cl cl-glance", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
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
