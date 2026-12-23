// Clusters: Home told as a few short stories, picked for the time and day, and a door to everything else.
// (Brad, Dec. 22–23, 2026: "telling a story with clusters"; "home probably has too many tiles, making it hard to read
// and use": about 20 tiles and five or six phone screens, not 77 and twenty.)
//
//   - Right now and Coming up: two tiles side by side at the top.
//   - Full clusters: Today and Have you seen them? always, plus the three that matter most right now. Each is its lead-in
//     (the cluster's name and a sentence or two from the data) and three tiles, in one 4×2 rectangle.
//   - Every other cluster: a compact cluster, one row of its lead-in, a medium tile and a small one (Brad, Dec. 23, 2026:
//     "I don't like the Everything Else at the bottom. make everything clusters").
//   - Any lead-in opens its cluster's page: all of the cluster's widgets, at the tab's address on the real site
//     (?page=<slug> here). Pages are built from the tabs' own widget lists (tabs.js DEFAULT_MEMBERS), so nothing is lost.
//   - ?at=2026-12-26T12:00 previews another time (Saturday lunch, a weekday morning).
import { tileDefList, buildTile, windowList, openWindow } from "kdash/os.js";
import { h } from "kdash/ui.js";
import { DEFAULT_MEMBERS } from "kdash/tabs.js";
import { shopOpen } from "kdash/sections/shop.js";
import { upcomingEvents, evTitle, fmtTime } from "kdash/sections/events.js";
import { nextTrains } from "kdash/sections/train.js";
import { SHAPED, D, fpFonts, frontPicks } from "/prototype/shapes/shaped.js";
import { frontPage } from "kdash/sections/frontpage.js";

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
    page: ["weather", "events", "library", "sundial", "parade"],
    lede: () => {
      const up = D("events") ? upcomingEvents(D("events")) : [];
      const t0 = new Date(NOW()); t0.setHours(0, 0, 0, 0);
      const today = up.filter((e) => +e._next === +t0), at = (e) => `${evTitle(e)}${e.time ? `, ${fmtTime(e.time)}` : ""}`;
      return [today[0] ? `${at(today[0])}.` : up[0] ? `Next up: ${at(up[0])}.` : "", today[1] ? `Also today: ${at(today[1])}.` : ""];
    } },
  { id: "around", row: [["gas", "m"], ["train", "s"]], name: "Transit", slug: "transportation", color: "var(--icon-3)",
    big: () => { const g = D("gas")?.grades.regular.stations[0]; return g ? { n: `$${g.price.toFixed(2)}`, label: `cheapest regular, ${g.name}` } : null; },
    home: [["trainTall", "tall", SHAPED.trainTall, "train"], ["gas", "m"], ["incidents", "m"]], page: "transportation",
    when: ({ hour, weekend }) => (weekend ? 4 : hour >= 6 && hour < 9 ? 9 : hour >= 15 && hour < 18 ? 8 : 5),
    lede: () => {
      const t = D("train") ? nextTrains(D("train"), { n: 1, now: NOW() })[0] : null;
      return [t ? `Next train: ${clock(t.time)} to ${t.to}.` : "Trains, buses, roads and gas."];
    } },
  { id: "schools", duo: [["calendarTall", "tall", () => SHAPED.calendarTall("kcs"), "kcs"], ["winterbreak", "s"]], row: [["winterbreak", "m"], ["kcs", "s"]], name: "Schools", slug: "schools", color: "#13914a",
    big: () => { const t = NOW().toISOString().slice(0, 10), e = D("kcs")?.events?.find((x) => x.date > t);
      return e ? { n: day(new Date(`${e.date}T12:00`), { month: "short", day: "numeric" }), label: `next on the KCS calendar: ${e.title}` } : null; },
    home: [["winterbreak", "l"], ["kcs", "s"], ["ccs", "s"]], page: "schools",
    when: ({ hour, weekend }) => (weekend ? 2 : hour >= 6 && hour < 9 ? 8 : hour >= 14 && hour < 17 ? 6 : 4),
    lede: () => {
      const k = D("kcs"), t = NOW().toISOString().slice(0, 10), e = k?.events?.find((x) => x.date > t);
      return ["Calendars, boards and buses for three school districts."];
    } },
  { id: "house", duo: [["pickupsTall", "tall", SHAPED.pickupsTall, "waste"], ["drought", "s"]], row: [["waste", "m"], ["drought", "s"]], name: "Utilities", color: "#1f8a8a",
    home: [["waste", "l"], ["water", "s"], ["drought", "s"]], page: ["waste", "utility", "water", "drought", "stormwater", "roads"],
    when: ({ hour, weekend }) => (nowLine(/pickup|trash|recycl/i) ? 8 : weekend ? 2 : hour < 10 ? 5 : 3),
    lede: () => [nowLine(/pickup|trash|recycl/i) ? `${nowLine(/pickup|trash|recycl/i)}.` : "Trash and recycling, water, and paying the bill.", "Drought and water restrictions too."] },
  { id: "eat", duo: [["eatNowTall", "tall", () => SHAPED.openNowTall(EAT, "Open now", "cup", "#d9822b"), "eatcakes"], ["editions", "s"]], row: [["eatcakes", "m"], ["editions", "s"]], name: "Food", slug: "food", color: "#d9822b",
    pic: () => { const g = D("eatcakes")?.gallery; const x = g?.[3] || g?.at(-1); return x ? [{ src: x.src, alt: x.alt }] : null; }, // not one the Eat Cakes tile beside it shows
    home: [["eatcakes", "l"], ["editions", "s"], ["bktea", "s"]], page: "food",
    when: ({ hour, weekend }) => (weekend ? 8 : hour >= 11 && hour < 14 ? 9 : hour >= 17 && hour < 20 ? 7 : 3),
    lede: () => { const o = openNow(EAT); return [o.length ? `Open now: ${listOf(o.slice(0, 3).map((s) => s.short || s.name))}.` : "Bakeries, bubble tea, a deli, and coffee with books."]; } },
  { id: "shops", duo: [["shopsNowTall", "tall", () => SHAPED.openNowTall([...DOWNTOWN, ...AROUND], "Open now", "bag", "#c2185b"), "ellestique"], ["surcee", "s"]], row: [["surcee", "m"], ["ellestique", "s"]], name: "Shop", slug: "shopping", color: "#c2185b", page: "shopping",
    pic: () => ["jems", "falls", "cookcattle", "sweetest"].map((id) => D(id)?.arrivals?.find((a) => a.image)).filter(Boolean).map((a) => ({ src: a.image, alt: a.name })), // shops not among the tiles beside it
    home: [["surcee", "tall", () => SHAPED.shopTall("surcee"), "surcee"], ["ellestique", "tall", () => SHAPED.shopTall("ellestique"), "ellestique"],
      ["spicetea", "tall", () => SHAPED.shopTall("spicetea"), "spicetea"]],
    when: ({ hour, weekend }) => (weekend ? 9 : hour >= 10 && hour < 18 ? 5 : 2),
    lede: () => { const o = openNow([...DOWNTOWN, ...AROUND]); const n = [...DOWNTOWN, ...AROUND].filter(D).length, d = DOWNTOWN.filter(D).length;
      return [`${n} local shops, ${d} of them downtown on West Avenue and Main.`, o.length ? `${o.length} open right now.` : ""]; } },
  { id: "work", duo: [["jobsTall", "tall", SHAPED.jobsTall, "jobs"], ["job-federal", "s"]], row: [["job-uncc", "m"], ["job-federal", "s"]], name: "Jobs", slug: "jobs", color: "var(--icon-7)", page: "jobs",
    big: () => { const e = (D("jobs")?.employers || []).filter((x) => x.jobs?.length); return { n: e.reduce((n, x) => n + x.jobs.length, 0).toLocaleString(), label: `openings at the ${e.length} employers we follow` }; },
    home: [["job-uncc", "l"], ["job-federal", "s"], ["job-ccs", "s"]],
    when: ({ hour, weekend, dow }) => (dow === 3 ? 9 : weekend ? 2 : hour < 12 ? 6 : 4), // Wednesdays: Work Wednesday
    lede: () => ["Checked every day, from each employer's own job board."] },
  { id: "government", duo: [["councilTall", "tall", SHAPED.councilTall, "council"], ["debt-service", "s"]], row: [["meetings", "m"], ["debt-service", "s"]], name: "City", slug: "city", color: "var(--icon-4)", page: "city",
    big: () => { const m = nextCouncil(); return m ? { n: day(new Date(m.start), { month: "short", day: "numeric" }), label: `next City Council meeting, ${clock(m.start.slice(11, 16))}` } : null; },
    home: [["council", "l"], ["debt-service", "s"], ["commissioners", "s"]], extra: ["development"],
    when: () => { const m = nextCouncil(); return m && new Date(m.start) - NOW() < 2 * 864e5 ? 9 : 3; },
    lede: () => { const m = nextCouncil(); return [m ? `${day(new Date(m.start), { weekday: "long" })}. The Council, the county boards, and who to call.` : "The Council, the county boards, and who to call."]; } },
  { id: "news", // the front page in a tile, and the News page the live site's newspaper (Brad, Dec. 23, 2026: "my live site news
    // tab is a beautiful newspaper layout. I want to keep that. maybe we need a new news widget"). Missing joined it (Brad,
    // Dec. 23, 2026: "I don't understand the Missing cluster, which also contains news"): the newspaper has its own Have You
    // Seen Them? box, so the faces sit beside the front page, in Missing's old place near the top, all day
    always: 2, name: "News", slug: "news", color: "var(--icon-5)",
    duo: [["frontTall", "tall", () => SHAPED.frontTile("tall"), "frontpage"], ["obits", "s"]], row: [["frontM", "m", () => SHAPED.frontTile("m"), "frontpage"], ["compass", "s"]],
    home: [["frontL", "l", () => SHAPED.frontTile("l"), "frontpage"], ["missingTall", "tall"]],
    big: () => { const f = frontPicks(); return f.count ? { n: f.count, label: `stories from ${f.outlets} local newsrooms` } : null; }, // the newspaper's own ears
    lede: () => ["Have you seen them? Call the number on their card."] },
  { id: "help", duo: [["foodTall", "tall", SHAPED.foodTall, "food"], ["ccm", "s"]], row: [["food", "m"], ["ccm", "s"]], name: "Help", color: "#6d8f3a",
    big: () => { const k = D("food")?.kannapolis; return k?.length ? { n: k.length, label: "places for food help in Kannapolis" } : null; },
    home: [["food", "l"], ["ccm", "s"], ["homeless", "s"]], page: ["food", "ccm", "homeless", "paratransit"],
    when: () => (nowLine(/food help|pantry/i) ? 5 : 2),
    lede: () => [nowLine(/food help/i) ? `${nowLine(/food help/i)}.` : "Food, shelter and rides, and who to call."] },
  { id: "tonight", duo: [["skyTall", "tall", SHAPED.skyTall, "sky"], ["crossword", "s"]], row: [["sky", "m"], ["crossword", "s"]], name: "Tonight", color: "var(--icon-6)",
    big: () => { const s = D("sky"); if (!s) return null; const [t, ap] = clock(s.sunset).split(" "); return { n: t, unit: ap, label: "sunset tonight" }; },
    home: [["sky", "l"], ["crossword", "s"], ["slide", "s"]], page: ["sky", "ktv", "crossword", "slide", "sundial"],
    when: ({ hour }) => (hour >= 17 ? 9 : hour >= 14 ? 4 : 2),
    lede: () => { const s = D("sky"); return s ? [`Dark by ${clock(s.dark)}. The moon is ${s.moon.phase.toLowerCase()}, ${s.moon.lit} lit.`] : []; } },
  { id: "play", duo: [["playTall", "tall", SHAPED.playTall, "events"], ["baseball", "s"]], row: [["parks", "m"], ["baseball", "s"]], name: "Fun", slug: "entertainment", color: "#2e7dd1",
    big: () => { const c = cdLine(/Ballers|opener/i); const m = c?.[1]?.match(/(\d+)\s*(\w+)/); return m ? { n: m[1], unit: m[2], label: `to the ${c[0]}` } : null; },
    home: [["parks", "l"], ["pickleball", "s"], ["baseball", "s"]], page: ["parks", "baseball", "pickleball", "putthaus", "skateland", "foxfire", "gem", "swanee", "oldarmor", "parade", "events"],
    when: ({ hour, weekend }) => (weekend ? 8 : hour >= 15 ? 5 : 2),
    lede: () => ["Parks, pickleball, putt-putt, skating and baseball."] },
  { id: "made", band: { lead: "tall", tiles: [["ncmhof", "l"], ["hometownTall", "tall", SHAPED.hometownTall, "clinton"]], areas: '"st b b a" "st b b a"' }, // tall, large, tall (Brad, Dec. 23, 2026)
    duo: [["hometownTall", "tall", SHAPED.hometownTall, "clinton"], ["clinton", "s"]], row: [["ncmhof", "m"], ["clinton", "s"]], name: "Hometown", color: "#a0522d",
    home: [["ncmhof", "l"], ["clinton", "s"], ["made", "s"]], page: ["made", "clinton", "marlowe", "ncmhof", "romanda", "ktown", "gem"],
    when: () => 2,
    lede: () => ["George Clinton, the Godfather of Funk, was born here.", "Local music, art and things made in town."] },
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
function ordered() {
  const n = NOW(), ctx = { hour: n.getHours(), dow: n.getDay(), weekend: n.getDay() === 0 || n.getDay() === 6 };
  const ranked = CLUSTERS.filter((c) => !c.always).map((c) => [c, c.when?.(ctx) ?? 0]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  return { full: [byId.get("today"), ranked[0], byId.get("news"), ranked[1], ranked[2]].filter(Boolean), rest: ranked.slice(3) };
}

// ---- tiles ----
// A lead-in carries the cluster's one big fact (a number from the data) or a picture already on the site (Brad, Dec. 23,
// 2026: lead-ins that earn their space), then a sentence, then the way into its page.
function leadIn(c, size) {
  const lines = c.lede().filter(Boolean), big = c.big?.(), pics = c.pic?.();
  const bigEl = big ? h("div", { class: "cl-big" }, h("b", {}, String(big.n)), big.unit ? h("span", { class: "cl-big-unit" }, big.unit) : null, h("span", { class: "cl-big-label" }, big.label)) : null;
  const picEl = pics?.length ? h("div", { class: `cl-pics n${Math.min(pics.length, 4)}` }, pics.slice(0, 4).map((p) => h("img", { src: /^(https?:|\/)/.test(p.src) ? p.src : `/${p.src}`, alt: p.alt || "", loading: "lazy" }))) : null;
  const kicker = h("h2", { class: "cl-kicker" }, c.name), more = h("p", { class: "cl-more" }, size === "s" ? "→" : "See all →");
  const body = size === "m"
    ? h("div", { class: "tile-body cl-story cl-story-m" }, h("div", { class: "cl-m-text" }, kicker, lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null, more), picEl || bigEl)
    : size === "s"
      ? h("div", { class: "tile-body cl-story" }, kicker, picEl || bigEl || (lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null), more)
      : h("div", { class: "tile-body cl-story" }, kicker, picEl, bigEl, lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null, picEl || bigEl ? null : lines.slice(1).map((l) => h("p", { class: "cl-sub" }, l)), more);
  const el = buildTile({ id: `story-${c.id}`, opens: "about", label: c.name, build: () => body }, size);
  if (!el) return null;
  el.classList.add("cl-story-tile");
  if (picEl) el.classList.add("cl-has-pic");
  el.style.setProperty("--cl", c.color);
  // the lead-in opens its cluster's page (before the tile's own button sees the tap)
  el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); go(c.id); } }, true);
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
  if (opens === "frontpage") { // the front page tile opens the News page (its headlines open their stories)
    const el = buildTile({ id, opens: "alerts", label: "Front page", build }, size);
    if (el) el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); go("news"); } }, true);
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
      h("button", { type: "button", class: "cl-more", onclick: () => go(c.id) }, "See all →")));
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

function draw() {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  let root = document.getElementById("stories");
  if (!root) document.getElementById("home").after(root = h("div", { id: "stories", "aria-label": "Widgets, in groups" }));
  const { full, rest } = ordered();
  let fullTurn = 0, compactTurn = 0, prevFull = null, prevCompact = null;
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
    const [tall] = c.duo, big = c.home.find(([, z]) => z === "l");
    const shown = new Set([big?.[0], tall[3], tall[0]]);
    const small = !shown.has(c.duo[1][0]) ? c.duo[1] : c.home.find(([id, z]) => z === "s" && !shown.has(id)) || c.duo[1]; // never one the block already shows
    return blockEl(c, "solo", place([[tall, "a"], [big && [big[0], "l", big[2], big[3]], "b"], [small, "c"]]),
      ['"st a b b" "c a b b"', '"b b a st" "b b a c"', '"c a b b" "st a b b"', '"b b st a" "b b c a"'][soloTurn++ % 4]);
  };
  const canSolo = (c) => c.duo && c.home.some(([, z]) => z === "l");
  const compactEls = [];
  const queue = [...rest];
  const FORMS = ["pair", "solo", "rows"];
  let form = 0, last = null;
  while (queue.length) {
    if (queue[0].band) { // a cluster with a band of its own (Hometown: tall, large, tall)
      const c = queue.shift(), st = leadIn(c, c.band.lead);
      if (st) st.style.setProperty("--a", "st");
      const grid = h("div", { class: "home-grid cl-grid cl-fixed cl-band-grid" }, st, place(c.band.tiles.map((t, i) => [t, ["b", "a", "c"][i]])));
      grid.style.setProperty("--areas", c.band.areas);
      compactEls.push(h("section", { class: "cl cl-compact cl-band", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid));
      last = "band"; continue;
    }
    let f = FORMS[form++ % FORMS.length];
    if (f === last) f = FORMS[form++ % FORMS.length];
    if (queue.length === 1) f = canSolo(queue[0]) && last !== "solo" ? "solo" : "row1"; // the last one: never a second solo running
    if (f === "solo") {
      const i = queue.findIndex(canSolo);
      if (i < 0) f = "rows"; else { compactEls.push(soloSection(queue.splice(i, 1)[0])); last = f; continue; }
    }
    if (f === "pair") {
      const i = queue.findIndex((c) => c.duo); // the tall half needs a tall tile
      if (i >= 0) {
        const t = queue.splice(i, 1)[0], m = queue.shift();
        const halves = [tallHalf(t), medHalf(m)];
        if (pairTurn++ % 2) halves.reverse(); // the tall half on the left, then on the right
        compactEls.push(h("div", { class: "cl-pair" }, halves)); last = f; continue;
      }
      f = "rows";
    }
    // rows (or the one left over without a tall tile): one-row clusters, stacked
    const two = queue.splice(0, f === "row1" ? 1 : 2);
    compactEls.push(...two.map((c) => section(c, true))); last = "rows";
  }
  const fullEls = full.map((c) => (c.id === "today" ? todaySection(c, defs) : section(c, false)));
  root.replaceChildren(...fullEls, ...compactEls);
  document.body.classList.add("proto-cl");
}

// ---- cluster pages ----
// No navigation bar (Brad, Dec. 23, 2026: "No bar at all"): Home scrolls, and a lead-in is the door to its cluster's page.
const pageNow = () => new URLSearchParams(location.search).get("page");
let homeY = 0, entered = false;
function go(page) {
  if (page && !pageNow()) { homeY = scrollY; entered = true; }
  const url = new URL(location.href);
  if (page) url.searchParams.set("page", page); else url.searchParams.delete("page");
  url.hash = "";
  history.pushState(null, "", url);
  route({ fresh: true });
}
const back = () => (entered ? history.back() : go(null)); // came from Home: back to it, where you were

function pageHead(c, extra = null) {
  return [h("button", { class: "pg-back", type: "button", onclick: back }, "← Home"),
    h("h1", { class: "pg-title", style: `--cl:${c.color}` }, c.name),
    ...c.lede().filter(Boolean).map((l, i) => h("p", { class: i ? "pg-sub" : "pg-lede" }, l)), extra];
}

/** A cluster's page: its lead-in sentences, then all of its widgets at their usual sizes; a tap opens the full window. */
function clusterPage(c) {
  if (c.id === "shops") return shopPage(c);
  if (c.id === "news" && D("frontpage")?.stories?.length) { // the live News tab's newspaper, as it is
    fpFonts();
    const data = new Proxy({}, { get: (_, k) => (typeof k === "string" ? D(k) : undefined) });
    return h("div", { class: "cl-page cl-page-news", style: `--cl:${c.color}` }, h("button", { class: "pg-back", type: "button", onclick: back }, "← Home"),
      frontPage(data, { open: (id) => openWindow(id, null) }));
  }
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  const ids = pageTiles(c, defs);
  return h("div", { class: "cl-page", style: `--cl:${c.color}` }, pageHead(c),
    h("p", { class: "pg-count" }, `${ids.length} widget${ids.length === 1 ? "" : "s"}`),
    h("div", { class: "home-grid pg-grid" }, ids.map((id) => buildTile(defs.get(id), defs.get(id).size || "m")).filter(Boolean)));
}

function shopPage(c) {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  const groups = [["downtown", "Downtown", DOWNTOWN], ["around", "Around town", AROUND.filter((id) => !D(id)?.online)], ["online", "Online, shipped to you", AROUND.filter((id) => D(id)?.online)]]
    .map(([g, name, ids]) => [g, name, ids.filter((id) => defs.has(id))]);
  // West Avenue's storefronts in street-number order (from their addresses: no map coordinates in the data)
  const west = DOWNTOWN.map((id) => [id, D(id)]).filter(([, s]) => s && /West Ave/.test(s.address))
    .map(([id, s]) => [id, s, parseInt(s.address, 10)]).sort((a, b) => a[2] - b[2]);
  const jump = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); };
  // each shop at a middle depth: a banner (details and six products) or its own extra-large tile; a tap opens the full window
  const shopCard = (id) => {
    const el = D(id)?.arrivals?.length ? buildTile({ id, opens: id, label: defs.get(id)?.label, build: () => SHAPED.shopBanner(id) }, "banner") : buildTile(defs.get(id), "xl");
    if (el) el.id = `pg-${id}`;
    return el;
  };
  return h("div", { class: "cl-page", style: `--cl:${c.color}` }, pageHead(c),
    h("nav", { class: "pg-jumps", "aria-label": "On this page" }, groups.map(([g, name]) => h("a", { href: `#pg-g-${g}`, onclick: jump(`pg-g-${g}`) }, name))),
    west.length ? h("section", { class: "pg-street", "aria-label": "West Avenue, by street number" },
      h("div", { class: "pg-street-h" }, "West Avenue, by street number"),
      h("ol", { class: "pg-fronts" }, west.map(([id, s, n]) => h("li", {}, h("a", { href: `#pg-${id}`, onclick: jump(`pg-${id}`) },
        s.logo ? h("img", { src: /^(https?:|\/)/.test(s.logo) ? s.logo : `/${s.logo}`, alt: "" }) : null, h("b", {}, n), h("span", {}, s.short || s.name)))))) : null,
    groups.map(([g, name, ids]) => h("section", { class: "pg-group", id: `pg-g-${g}` }, h("h2", {}, name), h("div", { class: "home-grid pg-grid" }, ids.map(shopCard).filter(Boolean)))));
}

function route({ fresh = false } = {}) {
  const c = byId.get(pageNow());
  const root = document.getElementById("stories");
  let pg = document.getElementById("cl-pagewrap");
  if (c) {
    if (!pg) root.after(pg = h("div", { id: "cl-pagewrap" }));
    pg.replaceChildren(clusterPage(c));
    root.hidden = true; pg.hidden = false;
    document.body.classList.add("cl-on-page");
    window.scrollTo(0, 0);
  } else {
    root.hidden = false; if (pg) { pg.hidden = true; pg.replaceChildren(); }
    document.body.classList.remove("cl-on-page");
    if (!fresh) window.scrollTo(0, homeY);
  }
}

// no prototype bar here (Brad, Dec. 23, 2026: "remove this bar"): the page looks like the site would
draw();
addEventListener("popstate", () => route());
route();
setInterval(() => { if (!pageNow()) draw(); }, 10 * 60e3);
window.__protoIds = () => tileDefList().map((t) => t.id); // a check: which widgets no page holds
