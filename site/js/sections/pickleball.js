// Carolina Pickleball Club, 724 Chipola St: indoor pickleball, 10 courts (Brad, Dec. 19, 2026: "new widget:
// https://carolinapickleball.net"). Open now or when it opens, the upcoming sessions (read daily from the club's program
// pages), what a court costs, memberships, the beginner path, juniors and groups. From data/generated/pickleball.json
// (etl/build_pickleball.py; the details hand-kept from the club's own pages in data/manual/pickleball.json).
import { h, fill, cardNow, CARD } from "../ui.js";
import { fmtClock } from "./made.js";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const mins = (t) => { const [hh, mm] = t.split(":").map(Number); return hh * 60 + mm; };
const ymd = (d) => d.toLocaleDateString("en-CA");
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const at = (s) => new Date(`${s}T12:00`);
const logo = (P, cls = "") => h("span", { class: `cp-logo ${cls}` }, h("img", { src: P.logo, alt: P.logo_alt }));
/** "6–8 PM", "9 AM–12 PM" */
const span = (a, b) => { const x = fmtClock(a), y = fmtClock(b); return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)}–${y}` : `${x}–${y}`; };
const hoursOn = (P, day) => P.hours.find((x) => x.days.includes(day));

/** Posted hours, not a live open/closed call, like every shop (Brad, Dec. 24, 2026: "switch Pickleball and Skateland to be
 *  consistent"): today's hours, or the day off and the next posted opening. */
export function openState(P, now = cardNow()) {
  const today = hoursOn(P, now.getDay());
  if (today) return { open: false, text: `○ Today ${fmtClock(today.open)} – ${fmtClock(today.close)}` };
  for (let i = 1; i <= 7; i++) {
    const next = hoursOn(P, (now.getDay() + i) % 7);
    if (next) return { open: false, text: `○ Closed today · opens ${i === 1 ? "tomorrow" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][(now.getDay() + i) % 7]} ${fmtClock(next.open)}` };
  }
  return { open: false, text: "○ Closed today" };
}
/** Around Christmas and New Year's the club says to check its calendar or call for holiday hours. */
const holidays = (now = cardNow()) => { const md = ymd(now).slice(5); return md >= "12-20" || md <= "01-02"; };

/** Sessions from today on (today's only until they end). */
export function upcoming(P, now = cardNow()) {
  const d = ymd(now), t = now.getHours() * 60 + now.getMinutes();
  return (P.sessions || []).filter((s) => s.date > d || (s.date === d && mins(s.end) > t));
}
const dayName = (s, now = cardNow()) => {
  const n = Math.round((at(s.date) - at(ymd(now))) / 864e5);
  return n === 0 ? (s.start >= "17:00" ? "Tonight" : "Today") : n === 1 ? "Tomorrow" : n < 7 ? DAYS[at(s.date).getDay()] : at(s.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
};
const status = (P, cls = "") => { const o = openState(P); return h("span", { class: `pk-status ${o.open ? "open" : ""} ${cls}` }, o.text); };
const KIND = { Beginner: "New players", Social: "Social", Competitive: "By level", Clinic: "Clinic" };
const chip = (s) => h("span", { class: `cp-kind k-${s.kind.toLowerCase()}` }, KIND[s.kind] || s.kind);

function sessionList(P, n, { links = false } = {}) {
  const list = upcoming(P).slice(0, n);
  if (!list.length) return h("p", { class: "tile-meta" }, "No sessions posted right now: see the club's calendar.");
  return h("ul", { class: "cp-sessions", role: "list" }, list.map((s) => h("li", {},
    h("div", { class: "cp-when" }, h("b", {}, dayName(s)), h("span", {}, span(s.start, s.end))),
    h("div", { class: "cp-what" }, links && s.url ? ext(s.url, `${s.name} ↗`) : h("span", {}, s.name), chip(s)))));
}

const bookBtn = (P, compact) => ext(P.book, "🏓 Book a court ↗", `btn-primary${compact ? " compact" : ""}`);
const pic = (p, cls = "") => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });
/** A rally at the bottom of the tile (Brad, Dec. 19, 2026: "side view of court, net in middle of widget, ball back and
 *  forth tennis style over the net"): a paddle at each end swings, the ball arcs over the net, bounces once on the far
 *  side and is hit back (style.css, .cp-court; transforms only). */
const court = (doubles) => h("div", { class: `cp-court${doubles ? " dbl" : ""}`, "aria-hidden": "true" },
  h("i", { class: "cp-net" }), h("i", { class: "cp-end l" }, h("i", { class: "cp-pad" })), h("i", { class: "cp-end r" }, h("i", { class: "cp-pad" })),
  // the window plays doubles (Brad, Dec. 20, 2026: "there should be a four player, four paddle game happening"): a partner
  // up near the net on each side, the ball going back left, back right, front left, front right (style.css, .cp-court.dbl)
  ...(doubles ? [h("i", { class: "cp-end l f" }, h("i", { class: "cp-pad" })), h("i", { class: "cp-end r f" }, h("i", { class: "cp-pad" }))] : []),
  h("i", { class: "cp-fly" }, h("i", { class: "cp-shadow" })), h("i", { class: "cp-fly" }, h("i", { class: "cp-ball" })));

export function pickleballTile(P, size, head) {
  const top = h("div", { class: "lib-tile-head" }, head("paddle", P.color, P.name), logo(P, "in-tile"));
  const facts = h("p", { class: "tile-meta" }, `${P.courts} indoor courts · a court from $${P.rates[0].price} an hour`);
  if (size === "s") return h("div", { class: "tile-body" }, top, status(P), facts);
  const next = upcoming(P)[0];
  const nextLine = next ? h("p", { class: "cp-next" }, h("span", { class: "bb-next-label" }, "Next session"), h("b", {}, next.name), h("span", { class: "tile-meta" }, `${dayName(next)}, ${span(next.start, next.end)}`)) : null;
  if (size === "m") return h("div", { class: "tile-body cp-body" }, top, status(P, "big"), nextLine, court()); // no room for the facts line and the rally both
  if (size === "l") return h("div", { class: "tile-body cp-body" }, top, h("div", { class: "cp-l" },
    h("div", { class: "cp-now" }, status(P, "big"), facts, bookBtn(P, true)), pic(P.photos[0], "cp-pic"),
    h("div", { class: "cp-up" }, h("div", { class: "bb-next-label" }, "Coming up"), sessionList(P, 3))), court());
  return h("div", { class: "tile-body cp-body" }, top, h("div", { class: "cp-xl" },
    h("div", { class: "cp-now" }, status(P, "big"), facts, h("p", { class: "cp-welcome" }, P.welcome), bookBtn(P, true)),
    pic(P.photos[0], "cp-pic"),
    h("div", { class: "cp-up" }, h("div", { class: "bb-next-label" }, "Coming up"), sessionList(P, CARD ? 4 : 5))), court());
}

export function renderPickleball(P) {
  const today = cardNow().getDay();
  fill(document.getElementById("pickleball-body"),
    h("section", { class: "card el-hero cp-hero" }, logo(P, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, P.kind), status(P, "big"),
        holidays() ? h("p", { class: "cp-holiday" }, "🎄 ", P.holiday_note) : null,
        h("p", { class: "tile-meta" }, ext(P.map, `${P.address} ↗`), " · ", h("a", { href: tel(P.phone) }, `☎ ${P.phone}`))),
      h("div", { class: "el-hero-actions" }, bookBtn(P), ext(P.programs_url, "Find a game ↗", "pill-btn"), ext(P.map, "Directions ↗", "pill-btn")),
      court(true)), // the tile's rally, as doubles, plays along the foot of the window's hero too (Brad, Dec. 20, 2026)
    h("p", { class: "cp-intro" }, P.welcome, " ", P.no_membership),
    h("div", { class: "cp-photos" }, P.photos.slice(0, 3).map((p) => pic(p))),
    h("section", { class: "card" }, h("h3", {}, "Coming up"),
      h("p", { class: "tile-meta" }, "Sessions the club has posted, soonest first. Each links to its sign-up."),
      sessionList(P, 12, { links: true }),
      h("p", { class: "tile-meta" }, ext(P.programs_url, "Every program on the club's site ↗"), " · ", ext(P.book, "The full calendar ↗"))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "A court for your group"),
        h("ul", { class: "gem-prices", role: "list" }, P.rates.map((r) => h("li", {}, h("span", {}, r.who), h("b", {}, `$${r.price}/hr`)))),
        h("p", { class: "tile-meta" }, P.rates_note)),
      h("section", { class: "card" }, h("h3", {}, "Hours"),
        h("ul", { class: "gem-prices", role: "list" }, [1, 2, 3, 4, 5, 6, 0].map((d) => { const x = hoursOn(P, d);
          return h("li", { class: d === today ? "today" : "" }, h("span", {}, DAYS[d]), h("b", {}, span(x.open, x.close))); })),
        h("p", { class: "tile-meta" }, P.hours_note))),
    h("section", { class: "card" }, h("h3", {}, "New to pickleball?"),
      h("ol", { class: "cp-path", role: "list" }, P.path.map((x, i) => h("li", {}, h("span", { class: "cp-step" }, String(i + 1)), h("div", {}, h("b", {}, x.step), h("span", {}, x.what))))),
      h("p", { class: "tile-meta" }, "Not sure where to start? Call the front desk: ", h("a", { href: tel(P.phone) }, P.phone), ".")),
    h("section", { class: "card" }, h("h3", {}, "Memberships"),
      h("div", { class: "cp-plans" }, P.plans.map((p) => h("div", { class: "cp-plan" }, h("b", {}, p.name), h("div", { class: "cp-price" }, `$${p.price}`, h("small", {}, "/month")), h("p", {}, p.for)))),
      h("p", { class: "tile-meta" }, P.plans_note, " ", ext(P.membership_url, "Compare plans ↗"))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Juniors"), h("p", {}, P.juniors), h("p", {}, ext(P.juniors_url, "Junior programs ↗"))),
      h("section", { class: "card" }, h("h3", {}, "Groups and parties"), h("p", {}, P.groups), h("p", {}, ext(P.events_url, "Plan an event ↗")))),
    h("p", { class: "el-links" }, ext(P.site, "carolinapickleball.net ↗"), " · ", ext(P.facebook, "Facebook ↗"), " · ", ext(P.instagram, "Instagram ↗"), " · ",
      h("a", { href: `mailto:${P.email}` }, P.email)),
    h("p", { class: "note" }, `${P.photo_credit}. The club's details are from its own pages; its posted sessions are read once a day. Sign-ups and court bookings are on the club's booking calendar (CourtReserve).`));
}
