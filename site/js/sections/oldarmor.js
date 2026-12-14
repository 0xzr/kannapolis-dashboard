// Old Armor Events: what's on at Old Armor Beer Company, the veteran-owned brewery at 211 West Avenue (Brad, Dec. 13,
// 2026: the fourth widget in Entertainment's Shows & Events). Trivia, karaoke, open mic, game watches and live music,
// from the calendar on the brewery's own Weekly Schedule page (oldarmorbeer.net/events-1, a BeatGig/Dusk venue
// calendar), read daily by etl/build_made.py for the Made in Kannapolis widget; the brewery's address, hours and
// links are that widget's too (data/generated/made.json, maker "old-armor").
import { h, fill } from "../ui.js";
import { upcomingShows, showDay, showTime, statusLine, hoursTable } from "./made.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const at = (s) => new Date(s); // the calendar's own clock time
const clock = (s) => at(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
/** The calendar writes some names in lower case ("open mic"): "Open Mic". */
export const eventName = (e) => (e.name === e.name.toLowerCase() ? e.name.replace(/\b\w/g, (c) => c.toUpperCase()) : e.name);

// Each kind of night its own emoji (Brad, Dec. 13, 2026), from the event's name, then the band's genre on the calendar
const EMOJI = [[/line danc/i, "🤠"], [/karaoke/i, "🎤"], [/open mic/i, "🎙️"], [/bingo/i, "🎵"], [/trivia/i, "🧠"], [/ugly sweater/i, "🧶"],
  [/piano/i, "🎹"], [/\bdj\b/i, "🎧"], [/bowl|football|playoff|\bbills\b|panthers/i, "🏈"], [/party/i, "🎉"], [/christmas|jingle/i, "🎄"],
  [/80s|2000s|y2k/i, "📼"]];
const GENRE = { rock: "🎸", country: "🤠", tribute: "🎸", pop: "🎶", dj: "🎧" };
export const eventEmoji = (e) => EMOJI.find(([re]) => re.test(e.name))?.[1] || GENRE[(e.genre || "").toLowerCase()] || "🎶";
const named = (e) => h("span", { class: "oa-name" }, h("span", { class: "oa-emoji", "aria-hidden": "true" }, eventEmoji(e)), " ", eventName(e));

/** Old Armor in Made in Kannapolis, or null. */
export const oldArmor = (made) => made?.makers?.find((m) => m.id === "old-armor") || null;

export function oldArmorTile(m, size, head, color) {
  const all = upcomingShows(m), [next, ...rest] = all;
  const top = head("beer", color, "Old Armor Events");
  const now = new Date(), live = next && at(next.start) <= now;
  const nextBlock = next ? h("div", { class: "gem-tile-now oa-next" }, h("img", { class: "oa-logo", src: "photos/local/old-armor-logo.png", alt: "", loading: "lazy" }),
    h("div", {}, h("div", { class: `bb-next-label${live ? " cm-live" : ""}` }, live ? "● On now" : showDay(next, now)),
      h("div", { class: "gem-tile-title" }, named(next)),
      h("div", { class: "tile-meta" }, `${showTime(next)}${next.free ? " · Free" : ""}`)))
    : h("p", { class: "tile-meta" }, "Nothing on the calendar right now.");
  const list = (n) => h("ul", { class: "ub-mini mk-shows" }, rest.slice(0, n).map((e) => h("li", {}, h("b", {}, `${showDay(e, now)} ${clock(e.start)}`), h("span", {}, named(e)))));
  const where = h("p", { class: "tile-meta oa-where" }, statusLine(m, "", { compact: true }), " · 211 West Ave");
  if (size === "s") return h("div", { class: "tile-body" }, top, nextBlock);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top" }, nextBlock, h("div", {}, h("div", { class: "mini-head bb-mh" }, "Coming up"), list(3))));
  if (size === "l") return h("div", { class: "tile-body" }, top, nextBlock, h("div", { class: "mini-head" }, "Coming up"), list(7), where);
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top" },
    h("div", {}, nextBlock, where), h("div", {}, h("div", { class: "mini-head bb-mh" }, "Coming up"), list(8))));
}

export function renderOldArmor(m) {
  const all = upcomingShows(m), now = new Date();
  // the calendar day by day, one long page (no folds)
  const days = [];
  for (const e of all) {
    const key = e.start.slice(0, 10), last = days.at(-1);
    if (last?.key === key) last.items.push(e); else days.push({ key, items: [e] });
  }
  fill(document.getElementById("oldarmor-body"),
    h("section", { class: "card el-hero oa-hero" }, h("img", { class: "oa-logo lg", src: "photos/local/old-armor-logo.png", alt: "Old Armor Beer Company shield, Estd 2017" }),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, "Veteran-owned brewery · 211 West Avenue"),
        h("h3", {}, m.name), h("p", {}, statusLine(m)),
        h("p", {}, `${all.length} things on the calendar${all.every((e) => e.free) ? ", all free to attend" : ""}: trivia, karaoke, open mic, game watches and live music on the Old Armor Stage.`)),
      h("div", { class: "el-hero-actions" }, ext(m.links.events, "📅 Weekly schedule ↗", "btn-primary"), ext(m.map, "Directions ↗", "pill-btn"))),

    h("h3", { class: "about-h" }, "Coming up"),
    h("div", { class: "card" }, h("ul", { class: "mk-show-rows oa-days", role: "list" }, days.map(({ key, items }) => {
      const d = at(`${key}T12:00`);
      return h("li", {},
        h("span", { class: "mk-show-date" }, h("small", {}, d.toLocaleDateString("en-US", { weekday: "short" })), h("b", {}, String(d.getDate())), h("small", {}, d.toLocaleDateString("en-US", { month: "short" }))),
        h("span", {}, items.map((e) => h("span", { class: `oa-item${at(e.start) <= now ? " live" : ""}` }, h("b", {}, named(e)),
          h("small", {}, [showTime(e), e.genre, e.free === false ? "Tickets" : e.free ? "Free" : null].filter(Boolean).join(" · "))))));
    }))),

    h("h3", { class: "about-h" }, "Hours"),
    h("div", { class: "card" }, hoursTable(m), h("p", { class: "tile-meta" }, m.address, " · ", ext(`tel:${m.phone.replace(/\D/g, "")}`, m.phone))),

    h("h3", { class: "about-h" }, "Good to know"),
    h("div", { class: "card" }, h("ul", {}, m.good_to_know.map((t) => h("li", {}, t))),
      h("p", { class: "el-links" }, ext(m.links.instagram, "Instagram ↗"), " · ", ext(m.links.facebook, "Facebook ↗"), " · ", ext(m.links.beers, "Beers ↗"), " · ", ext(m.site, "oldarmorbeer.net ↗"))),

    h("p", { class: "note" }, "From the calendar on Old Armor's own ", ext(m.links.events, "Weekly Schedule page"),
      " (booked through BeatGig/Dusk), read once a day; the brewery's hours and details are from its website, as in ", h("a", { href: "#made" }, "Made in Kannapolis"),
      ". Events can change: check the brewery's page before you go. 21+ to drink; please enjoy responsibly."));
}
