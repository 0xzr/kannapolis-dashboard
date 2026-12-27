// Road Ready Driving School, 1900 Derita Rd, Concord: veteran-owned driver education (Dec. 27, 2026: "adding a new
// widget for a driving school ... maybe near road widgets"). Its next driver ed sessions and prices (read daily from its
// public booking page), its lessons and road tests, the team, and North Carolina's steps from driver ed to a full license
// (NCDMV). From data/generated/roadready.json (etl/build_roadready.py; details hand-kept in data/manual/roadready.json).
import { h, fill, cardNow } from "../ui.js";
import { openWindow } from "../os.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const at = (s) => new Date(`${s}T12:00`);
const ymd = (d) => d.toLocaleDateString("en-CA");
const mon = (s) => at(s).toLocaleDateString("en-US", { month: "short" });
const logo = (R, cls = "") => h("span", { class: `rr-logo ${cls}` }, h("img", { src: R.logo, alt: R.logo_alt }));
const money = (n) => `$${Number(n).toLocaleString("en-US")}`;

/** Sessions whose classes haven't all passed. */
export function upcoming(R, now = cardNow()) {
  const d = ymd(now);
  return (R.sessions || []).filter((s) => s.end >= d);
}
/** "Jan 20–30", "Jun 30–Jul 2" */
const range = (s) => (mon(s.start) === mon(s.end) ? `${mon(s.start)} ${at(s.start).getDate()}–${at(s.end).getDate()}` : `${mon(s.start)} ${at(s.start).getDate()}–${mon(s.end)} ${at(s.end).getDate()}`);
const hours = (s) => (s.hours || []).map((x) => `${x.when} ${x.time}`).join(" · ");
/** "starts in 3 weeks", "in class now" */
function when(s, now = cardNow()) {
  const d = ymd(now);
  if (s.start <= d) return "Classes under way";
  const n = Math.round((at(s.start) - at(d)) / 864e5);
  return n === 1 ? "Starts tomorrow" : n < 14 ? `Starts in ${n} days` : `Starts in ${Math.round(n / 7)} weeks`;
}
const modes = (s) => h("span", { class: "rr-modes" }, s.modes.map((m) => h("span", { class: `rr-mode${m === "Remote" ? " remote" : ""}` }, m)));

/** The tile's road, seen from the side (Dec. 27, 2026: "car should be coming to a stop sign ... start braking as it
 *  comes to stop sign ... more traditional with yellow student driver-like sign on roof"): a white sedan with the school's
 *  green stripe and a yellow Student Driver sign on its roof drives in, brakes (its brake lights on, its nose dipping) to a
 *  full stop at the stop sign, waits, and drives on (style.css, .rr-road; transforms and opacity only; parked at the
 *  sign for reduced motion). */
// drawn after the school's own car (the owner's photo, Dec. 27, 2026: "their car shape"): a white sedan, its green swoosh and
// green phone and web stickers on the doors, wraparound taillights, and a yellow Student Driver sign with red letters
const CAR = '<svg viewBox="0 0 88 45" aria-hidden="true">'
  + '<path class="rr-paint" d="M3 39L2.5 32Q2.6 28.2 5 27.5L13 26.5 24 19.5Q27 18.6 32 18.6H46Q50 18.8 53 20.4L62 25.5 78 27.8Q84.5 29 85.4 31.5L85.6 37Q85.4 39.2 83 39.5Z"/>'
  + '<path d="M15.8 26.4 24.6 20.6Q26.5 20 28 20V26.4ZM29.5 20H40V26.4H29.5ZM41.5 20H46Q49.5 20.2 52 21.4L59.5 26.2 41.5 26.4Z" fill="#26323d"/>'
  + '<path d="M30.5 20.6 33 20.6 31 25.8H29.5ZM43 20.6H45L42.8 25.8H41.5Z" fill="#fff" opacity=".18"/>'
  + '<path d="M41 27 41.5 38" stroke="#c9ced6" stroke-width=".5"/><path d="M35 29.6h2.6M47.5 29.6h2.6" stroke="#aab0b8" stroke-width=".8" stroke-linecap="round"/>'
  + '<rect x="30.5" y="31" width="8.5" height="1.9" rx=".5" fill="#22c93a"/><rect x="45" y="31" width="10.5" height="1.9" rx=".5" fill="#22c93a"/>'
  + '<path d="M31 37.6Q45 30.2 62 34.2" stroke="#22c93a" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M38.5 35.4h9" stroke="#59606a" stroke-width=".9"/>'
  + '<path d="M2.7 29 7 28.4V31L2.6 31.4Z" fill="#c0182b"/><path d="M78.5 28.6 84 29.6 84.6 31 79 30.6Z" fill="#eef2f6" stroke="#9aa1aa" stroke-width=".4"/>'
  + '<path d="M11 39.5A9.5 9.5 0 0 1 29.5 39.5ZM61.5 39.5A9.5 9.5 0 0 1 80.5 39.5Z" fill="#14161a"/>'
  + '<rect x="31" y="13.4" width="15" height="5.2" rx="1" fill="#ffd60a" stroke="#3a3000" stroke-width=".5"/>'
  + '<rect x="33.5" y="14.4" width="10" height=".9" fill="#3a3000"/><rect x="32.4" y="16.1" width="12.2" height="1.6" fill="#d4161f"/></svg>';
// the instructor's arm, out of the near front window ("close side"), waving at every hard stop
// (Dec. 27, 2026: "an instructor's arm waving from the passenger window as it hard stops")
const tilt = () => { const el = h("i", { class: "rr-tilt" }); el.innerHTML = CAR; el.append(h("i", { class: "rr-arm" }, h("i", { class: "rr-hand" }))); return el; };
const road = () => h("div", { class: "rr-road", "aria-hidden": "true" },
  h("i", { class: "rr-asphalt" }, h("i", { class: "rr-line" })),
  h("i", { class: "rr-stop" }, h("i", { class: "rr-oct" }, "STOP")),
  h("i", { class: "rr-car" }, tilt(), h("i", { class: "rr-brake" }), h("i", { class: "rr-wheel a" }), h("i", { class: "rr-wheel b" })));

const svc = (R, re) => (R.services || []).find((x) => re.test(x.name));
function prices(R) {
  const s = upcoming(R)[0], lesson = svc(R, /extra/i), test = svc(R, /level 2/i);
  return h("ul", { class: "rr-prices", role: "list" },
    s ? h("li", {}, h("span", {}, "Driver ed, 30 + 6 hours"), h("b", {}, money(s.price))) : null,
    lesson ? h("li", {}, h("span", {}, "Extra lesson, 2 hours"), h("b", {}, money(lesson.price))) : null,
    test ? h("li", {}, h("span", {}, "Teen road test"), h("b", {}, money(test.price))) : null);
}
function nextClass(R, big) {
  const s = upcoming(R)[0];
  if (!s) return h("p", { class: "tile-meta" }, "No driver ed sessions posted right now: call the school.");
  return h("div", { class: `rr-next${big ? " big" : ""}` }, h("div", { class: "bb-next-label" }, "Next driver ed class"),
    h("b", {}, range(s)), h("span", { class: "rr-when" }, when(s)), big ? h("span", { class: "tile-meta" }, hours(s)) : null);
}
function sessionList(R, n) {
  return h("ul", { class: "rr-sessions", role: "list" }, upcoming(R).slice(0, n).map((s) => h("li", {},
    h("b", {}, range(s)), h("span", { class: "tile-meta" }, hours(s)), modes(s))));
}
/** The team on the tile, small portraits with their names (Dec. 27, 2026: "plenty of room in the middle tile for the
 *  about employees pictures and names"). */
const crew = (R) => h("ul", { class: "rr-crew", role: "list" }, R.team.map((p) => h("li", {},
  h("img", { src: p.photo, alt: "", loading: "lazy" }), h("span", {}, h("b", {}, p.name), h("small", {}, p.role)))));
const buttons = (R, compact) => h("div", { class: "el-btns" },
  ext(R.book, "🚗 Book ↗", `btn-primary${compact ? " compact" : ""}`),
  h("a", { class: `pill-btn${compact ? " compact" : ""}`, href: tel(R.phone) }, "📞 Call"));

export function roadreadyTile(R, size, head) {
  const top = h("div", { class: "lib-tile-head" }, head("steering", R.color, R.name), logo(R, "in-tile"));
  const where = h("p", { class: "tile-meta" }, "📍 ", R.address_short, " · veteran owned");
  if (size === "s") return h("div", { class: "tile-body" }, top, nextClass(R), where);
  if (size === "m") return h("div", { class: "tile-body rr-body" }, top, h("div", { class: "tile-split top" }, h("div", {}, nextClass(R), buttons(R, true)), prices(R)), road());
  if (size === "l") return h("div", { class: "tile-body rr-body" }, top, h("div", { class: "rr-l" },
    h("div", {}, nextClass(R, true), where, buttons(R, true)), prices(R)), crew(R), road());
  return h("div", { class: "tile-body rr-body" }, top, h("div", { class: "rr-xl" },
    h("div", {}, nextClass(R, true), where, prices(R), buttons(R, true)),
    h("img", { class: "rr-pic", src: R.car.src, alt: R.car.alt, loading: "lazy" }),
    h("div", {}, h("div", { class: "bb-next-label" }, "Coming up"), sessionList(R, 4))), road());
}

export function renderRoadready(R) {
  const list = upcoming(R), lesson = svc(R, /extra/i), btw = svc(R, /behind the wheel/i), teen = svc(R, /level 2/i), adult = svc(R, /18 and older/i);
  const svcRow = (x, title, what) => x ? h("li", {}, h("div", {}, h("b", {}, title), h("p", {}, what)),
    h("span", { class: "rr-price" }, money(x.price), h("small", {}, x.minutes >= 60 ? ` / ${x.minutes / 60} hours` : ` / ${x.minutes} min`))) : null;
  const btwTotal = btw && /\$(\d+)\s+for 6 hours/.exec(btw.desc);
  fill(document.getElementById("roadready-body"),
    h("section", { class: "card el-hero rr-hero" }, logo(R, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, R.kind), h("p", { class: "el-tagline" }, R.tagline),
        h("p", { class: "tile-meta" }, ext(R.map, `${R.address} ↗`), " · ", h("a", { href: tel(R.phone) }, `☎ ${R.phone}`)),
        h("p", { class: "tile-meta" }, R.where_note)),
      h("div", { class: "el-hero-actions" }, buttons(R), ext(R.map, "Directions ↗", "pill-btn")), road()),
    h("section", { class: "card" }, h("h3", {}, "Driver ed classes"),
      h("p", { class: "tile-meta" }, `30 hours in the classroom, then 6 hours behind the wheel, scheduled after class. ${list[0] ? money(list[0].price) : ""} for the package; each class is offered in person or remote. ${R.age_rule ? R.age_rule.split(". ")[0] + "." : ""}`),
      list.length ? h("ul", { class: "rr-sessions wide", role: "list" }, list.map((s) => h("li", {},
        h("div", { class: "rr-sess-when" }, h("b", {}, `${s.month}: ${range(s)}`), h("span", { class: "rr-when" }, when(s))),
        h("div", {}, h("span", {}, hours(s)), h("span", { class: "tile-meta rr-days" }, "Classes on ", s.days.map((d) => at(d).getDate()).join(", "))),
        modes(s)))) : h("p", {}, "No sessions posted right now: call the school."),
      h("p", { class: "tile-meta" }, "Read daily from the school's booking page. ", ext(R.book, "Sign up ↗"))),
    h("section", { class: "card" }, h("h3", {}, "Lessons and road tests"),
      h("ul", { class: "rr-svcs", role: "list" },
        svcRow(btw, "6 hours behind the wheel only", `For teens under 18 who finished the 30 hours of classroom elsewhere: three 2-hour drives${btwTotal ? `, $${btwTotal[1]} in all` : ""}.`),
        svcRow(lesson, "Extra driving lessons", "Teens and adults (adults need a learner permit): more time behind the wheel, and help with the 60 logged hours."),
        svcRow(teen, "Road test for a Level 2 license", h("span", {}, "Teens 16–17: take the road test at the school, then finish at a DMV office, the nearest ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); openWindow("dmv"); } }, "in Concord ›"), ".")),
        svcRow(adult, "Road test, 18 and older", "With a valid NC learner permit; your own car must pass a pre-trip inspection."))),
    h("section", { class: "card" }, h("h3", {}, "From driver ed to a full license"),
      h("ol", { class: "rr-steps", role: "list" }, R.steps.map((x) => h("li", {}, h("span", { class: "rr-step" }, x.level), h("div", {}, h("b", {}, `Ages ${x.age}`), h("p", {}, x.what))))),
      R.steps_notes.map((n) => h("p", { class: "tile-meta" }, n)),
      h("p", { class: "el-links" }, R.dmv.map((d, i) => [i ? " · " : "", ext(d.url, `${d.label} ↗`)]))),
    h("section", { class: "card" }, h("h3", {}, "Meet the team"),
      h("div", { class: "rr-team" }, R.team.map((p) => h("figure", {}, h("img", { src: p.photo, alt: `${p.name}, ${p.role}`, loading: "lazy" }), h("figcaption", {}, h("b", {}, p.name), h("span", {}, p.role))))),
      h("p", {}, R.owner_story),
      h("img", { class: "rr-car-pic", src: R.car.src, alt: R.car.alt, loading: "lazy" })),
    h("p", { class: "el-links" }, ext(R.site, "roadreadync.com ↗"), " · ", ext(R.facebook, "Facebook ↗"), " · ", h("a", { href: `mailto:${R.email}` }, R.email)),
    h("p", { class: "note" }, `${R.photo_credit}. The school's details are from its own site; its prices and class dates are read once a day from its booking page. The license steps are from `, ext(R.dmv_source, "NCDMV"), "."));
}
