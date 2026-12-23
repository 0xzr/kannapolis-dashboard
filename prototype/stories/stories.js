// Clusters: Home told as a few short stories, picked for the time and day, and a door to everything else.
// (Brad, Dec. 22–23, 2026: "telling a story with clusters"; "home probably has too many tiles, making it hard to read
// and use": about 20 tiles and five or six phone screens, not 77 and twenty.)
//
//   - Right now and Coming up: two tiles side by side at the top.
//   - Full clusters: Today and Have you seen them? always, plus the three that matter most right now. Each is its lead-in
//     (the cluster's name and a sentence or two from the data) and three tiles, in one 4×2 rectangle.
//   - Every other cluster: just its lead-in tile, together at the foot of the page, a map of the whole site.
//   - Any lead-in opens its cluster's page: all of the cluster's widgets, at the tab's address on the real site
//     (?page=<slug> here). Pages are built from the tabs' own widget lists (tabs.js DEFAULT_MEMBERS), so nothing is lost.
//   - ?at=2026-12-26T12:00 previews another time (Saturday lunch, a weekday morning).
import { tileDefList, buildTile, windowList } from "kdash/os.js";
import { h } from "kdash/ui.js";
import { DEFAULT_MEMBERS } from "kdash/tabs.js";
import { shopOpen } from "kdash/sections/shop.js";
import { upcomingEvents, evTitle, fmtTime } from "kdash/sections/events.js";
import { nextTrains } from "kdash/sections/train.js";
import { SHAPED, D } from "/prototype/shapes/shaped.js";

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
// home: the three tiles beside the lead-in, [tile id, size, builder for a new shape, the window it opens];
//   they fill a 4×2 rectangle with the lead-in (tall): a large tile and two small, or a large and a tall, or a tall and two medium
// page: every tile on its page (default sizes), or a tab whose widget list it takes (minus what other clusters claim)
// when: how much the cluster matters at a time and day (0–10); it orders the clusters and picks which are full
const CLUSTERS = [
  { id: "today", name: "Today", color: "var(--icon-1)", always: 1,
    home: [["weather", "l"], ["eventsTall", "tall", SHAPED.eventsTall, "events"]],
    page: ["weather", "events", "library", "sundial", "parade"],
    lede: () => {
      const up = D("events") ? upcomingEvents(D("events")) : [];
      const t0 = new Date(NOW()); t0.setHours(0, 0, 0, 0);
      const today = up.filter((e) => +e._next === +t0), at = (e) => `${evTitle(e)}${e.time ? `, ${fmtTime(e.time)}` : ""}`;
      return [today[0] ? `${at(today[0])}.` : up[0] ? `Next up: ${at(up[0])}.` : "", today[1] ? `Also today: ${at(today[1])}.` : ""];
    } },
  { id: "around", name: "Getting around", slug: "transportation", color: "var(--icon-3)",
    home: [["trainTall", "tall", SHAPED.trainTall, "train"], ["gas", "m"], ["incidents", "m"]], page: "transportation",
    when: ({ hour, weekend }) => (weekend ? 4 : hour >= 6 && hour < 9 ? 9 : hour >= 15 && hour < 18 ? 8 : 5),
    lede: () => {
      const t = D("train") ? nextTrains(D("train"), { n: 1, now: NOW() })[0] : null, g = D("gas")?.grades.regular.stations[0];
      return [t ? `Next train: ${clock(t.time)} to ${t.to}.` : "", g ? `Cheapest gas: $${g.price.toFixed(2)} at ${g.name}.` : ""];
    } },
  { id: "missing", name: "Have you seen them?", color: "var(--icon-2)", always: 2,
    home: [["missing", "l"], ["headlinesTall", "tall", SHAPED.headlinesTall, "alerts"]], page: ["missing", "alerts"],
    lede: () => ["People from around Kannapolis are missing.", "If you have seen one of them, call the number on their card."] },
  { id: "schools", name: "School days", slug: "schools", color: "#13914a",
    home: [["winterbreak", "l"], ["kcs", "s"], ["ccs", "s"]], page: "schools",
    when: ({ hour, weekend }) => (weekend ? 2 : hour >= 6 && hour < 9 ? 8 : hour >= 14 && hour < 17 ? 6 : 4),
    lede: () => {
      const k = D("kcs"), t = NOW().toISOString().slice(0, 10), e = k?.events?.find((x) => x.date > t);
      return e ? [`Next on the Kannapolis City Schools calendar: ${e.title}, ${day(new Date(`${e.date}T12:00`))}.`] : ["Calendars, boards and buses for three school districts."];
    } },
  { id: "house", name: "Around the house", color: "#1f8a8a",
    home: [["waste", "l"], ["water", "s"], ["drought", "s"]], page: ["waste", "utility", "water", "drought", "stormwater", "roads"],
    when: ({ hour, weekend }) => (nowLine(/pickup|trash|recycl/i) ? 8 : weekend ? 2 : hour < 10 ? 5 : 3),
    lede: () => [nowLine(/pickup|trash|recycl/i) ? `${nowLine(/pickup|trash|recycl/i)}.` : "Trash and recycling, water, and paying the bill.", "Drought and water restrictions too."] },
  { id: "eat", name: "Eat & drink", slug: "food", color: "#d9822b",
    home: [["eatcakes", "l"], ["editions", "s"], ["bktea", "s"]], page: "food",
    when: ({ hour, weekend }) => (weekend ? 8 : hour >= 11 && hour < 14 ? 9 : hour >= 17 && hour < 20 ? 7 : 3),
    lede: () => { const o = openNow(EAT); return [o.length ? `Open now: ${listOf(o.slice(0, 3).map((s) => s.short || s.name))}.` : "Bakeries, bubble tea, a deli, and coffee with books."]; } },
  { id: "shops", name: "Shops", slug: "shopping", color: "#c2185b", page: "shopping",
    home: [["surcee", "tall", () => SHAPED.shopTall("surcee"), "surcee"], ["ellestique", "tall", () => SHAPED.shopTall("ellestique"), "ellestique"],
      ["spicetea", "tall", () => SHAPED.shopTall("spicetea"), "spicetea"]],
    when: ({ hour, weekend }) => (weekend ? 9 : hour >= 10 && hour < 18 ? 5 : 2),
    lede: () => { const o = openNow([...DOWNTOWN, ...AROUND]); const n = [...DOWNTOWN, ...AROUND].filter(D).length, d = DOWNTOWN.filter(D).length;
      return [`${n} local shops, ${d} of them downtown on West Avenue and Main.`, o.length ? `${o.length} open right now.` : ""]; } },
  { id: "work", name: "Work", slug: "jobs", color: "var(--icon-7)", page: "jobs",
    home: [["job-uncc", "l"], ["job-federal", "s"], ["job-ccs", "s"]],
    when: ({ hour, weekend, dow }) => (dow === 3 ? 9 : weekend ? 2 : hour < 12 ? 6 : 4), // Wednesdays: Work Wednesday
    lede: () => { const e = (D("jobs")?.employers || []).filter((x) => x.jobs?.length); return [`${e.reduce((n, x) => n + x.jobs.length, 0).toLocaleString()} openings at the ${e.length} employers we follow.`]; } },
  { id: "government", name: "Your government", slug: "city", color: "var(--icon-4)", page: "city",
    home: [["council", "l"], ["debt-service", "s"], ["commissioners", "s"]], extra: ["development"],
    when: () => { const m = nextCouncil(); return m && new Date(m.start) - NOW() < 2 * 864e5 ? 9 : 3; },
    lede: () => { const m = nextCouncil(); return [m ? `City Council meets ${day(new Date(m.start))}, ${clock(m.start.slice(11, 16))}.` : "The Council, the counties, and who to call."]; } },
  { id: "news", name: "In the news", slug: "news", color: "var(--icon-5)", page: "news",
    home: [["compass", "l"], ["quarry", "s"], ["obits", "s"]],
    when: ({ hour }) => (hour >= 6 && hour < 10 ? 6 : 5),
    lede: () => { const a = D("alerts")?.stories?.[0]; return [a ? `Latest: ${a.title}.` : "Local stories, the City's news, and obituaries."]; } },
  { id: "help", name: "Help nearby", color: "#6d8f3a",
    home: [["food", "l"], ["ccm", "s"], ["homeless", "s"]], page: ["food", "ccm", "homeless", "paratransit"],
    when: () => (nowLine(/food help|pantry/i) ? 5 : 2),
    lede: () => [nowLine(/food help/i) ? `${nowLine(/food help/i)}.` : "Food, shelter and rides, and who to call."] },
  { id: "tonight", name: "Tonight", color: "var(--icon-6)",
    home: [["sky", "l"], ["crossword", "s"], ["slide", "s"]], page: ["sky", "ktv", "crossword", "slide", "sundial"],
    when: ({ hour }) => (hour >= 17 ? 9 : hour >= 14 ? 4 : 2),
    lede: () => { const s = D("sky"); return s ? [`Sunset ${clock(s.sunset)}, dark by ${clock(s.dark)}.`, `The moon is ${s.moon.phase.toLowerCase()}, ${s.moon.lit} lit.`] : []; } },
  { id: "play", name: "Get out and play", slug: "entertainment", color: "#2e7dd1",
    home: [["parks", "l"], ["pickleball", "s"], ["baseball", "s"]], page: ["parks", "baseball", "pickleball", "putthaus", "skateland", "foxfire", "gem", "swanee", "oldarmor", "parade", "events"],
    when: ({ hour, weekend }) => (weekend ? 8 : hour >= 15 ? 5 : 2),
    lede: () => { const c = cdLine(/Ballers|opener/i); return [c ? `${c[0]} in ${c[1]}.` : "Parks, pickleball, putt-putt and skating."]; } },
  { id: "made", name: "Made in Kannapolis", color: "#a0522d",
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
  return { full: [byId.get("today"), ranked[0], byId.get("missing"), ranked[1], ranked[2]].filter(Boolean), rest: ranked.slice(3) };
}

// ---- tiles ----
function leadIn(c, size) {
  const lines = c.lede().filter(Boolean);
  const el = buildTile({ id: `story-${c.id}`, opens: "about", label: c.name,
    build: () => h("div", { class: "tile-body cl-story" }, h("h2", { class: "cl-kicker" }, c.name),
      lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null, size === "s" ? null : lines.slice(1).map((l) => h("p", { class: "cl-sub" }, l)),
      h("p", { class: "cl-more" }, size === "s" ? "→" : "See all →")) }, size);
  if (!el) return null;
  el.classList.add("cl-story-tile");
  el.style.setProperty("--cl", c.color);
  // the lead-in opens its cluster's page (before the tile's own button sees the tap)
  el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); go(c.id); } }, true);
  return el;
}
function tileFor([id, size, build, opens], defs) {
  if (build) { const el = buildTile({ id, opens, label: defs.get(opens)?.label, build }, size); if (el) el.dataset.tile = opens; return el; }
  return defs.has(id) ? buildTile(defs.get(id), size) : null;
}

// Right now and Coming up as two tiles side by side (Brad, Dec. 23, 2026). Their items are the app's own (moved from the
// bars it draws, so each still opens what it opened there); the bars are hidden.
function nowTiles() {
  const pick = (sel) => document.querySelector(`#now ${sel}`) || document.querySelector(`.now-tile ${sel}`); // a redraw reuses the lists already moved
  const now = pick(".now-items"), cd = pick(".cd-items");
  const tile = (cls, title, sub, list) => h("article", { class: `tile-w size-m now-tile ${cls}` },
    h("div", { class: "tile-body" }, h("div", { class: "now-tile-head" }, h("span", { class: "now-tile-dot", "aria-hidden": "true" }), h("h2", {}, title), sub ? h("span", { class: "tile-meta" }, sub) : null), list));
  return h("section", { class: "cl-now", "aria-label": "Right now and coming up" }, h("div", { class: "home-grid cl-now-grid" },
    now ? tile("nt-now", "Right now", day(NOW(), { weekday: "long", month: "long", day: "numeric" }), now) : null,
    cd ? tile("nt-cd", "Coming up", null, cd) : null));
}

function draw() {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  let root = document.getElementById("stories");
  if (!root) document.getElementById("home").after(root = h("div", { id: "stories", "aria-label": "Widgets, in groups" }));
  const { full, rest } = ordered();
  const ledes = rest.map((c) => leadIn(c, "s")).filter(Boolean); // before the Right now items move (some lead-ins read them)
  const fullEls = full.map((c) => {
    const st = leadIn(c, "tall");
    return h("section", { class: "cl", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` },
      h("div", { class: "home-grid cl-grid" }, st, c.home.map((t) => tileFor(t, defs)).filter(Boolean)));
  });
  root.replaceChildren(nowTiles(), ...fullEls,
    h("section", { class: "cl cl-index", "aria-label": "Everything else" }, h("h2", { class: "cl-index-h" }, "Everything else"), h("div", { class: "home-grid cl-index-grid" }, ledes)));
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
