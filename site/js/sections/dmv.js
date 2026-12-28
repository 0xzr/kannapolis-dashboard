// NCDMV near Kannapolis (Dec. 27, 2026: "we're going to need a local NCDMV widget ... There is Kannapolis and
// Concord locations"): the Cabarrus and Rowan DMV offices nearest downtown, their posted hours, phones and services,
// each driver license office's average wait by hour for the day (NCDMV's own popular-times data), the state holidays the
// offices close for, and what can be done online instead. From data/generated/dmv.json (etl/build_dmv.py, read daily
// from the API behind NCDMV's office finder). Posted hours only, never an "open now" call.
import { h, fill, cardNow } from "../ui.js";
import { openWindow } from "../os.js";
import { part, gTile } from "../goldilocks.js";
import { icon } from "../icons.js";
import { miniMap, majorRoads } from "../minimap.js";
import { VIZ } from "./clustertiles.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const at = (s) => new Date(`${s}T12:00`);
const ymd = (d) => d.toLocaleDateString("en-CA");
const clock = (hm) => { const [a, b] = hm.split(":").map(Number); return `${a % 12 || 12}${b ? `:${String(b).padStart(2, "0")}` : ""} ${a < 12 ? "AM" : "PM"}`; };
const span = (o, c) => { const x = clock(o), y = clock(c); return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)}–${y}` : `${x}–${y}`; };
const hoursText = (o) => o.hours.map((x) => `${x.days.replace("Monday - Friday", "Mon–Fri").replace(" - ", "–")} ${span(x.open, x.close)}`).join(" · ");
const KIND = { license: "Driver License", plate: "Plate & Vehicle" }; // NCDMV's own names for the two kinds of office
const WHAT = { license: "Licenses, learner permits, IDs and road tests", plate: "Registrations, plates, tags and titles" };
const short = (o) => o.name.replace(" License Plate Agency at Clear Springs Plaza", " (Clear Springs Plaza)").replace("License Plate Agency at the East Kerr Center", "Salisbury (East Kerr Center)")
  .replace(" Driver License Office", "").replace(" License Plate Agency", "");
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

/** The next holiday the offices close for, within a week (today, tomorrow, or its weekday). */
export function holidaySoon(D, now = cardNow()) {
  const d = ymd(now), next = (D.holidays || []).find((x) => x >= d);
  if (!next) return null;
  const n = Math.round((at(next) - at(d)) / 864e5);
  if (n > 7) return null;
  const when = n === 0 ? "today" : n === 1 ? "tomorrow" : at(next).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  return { date: next, days: n, text: `Offices closed ${when}${n > 1 ? "" : `, ${at(next).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}`}: a State Holiday` };
}

/** A license office's average waits within its posted hours, for a weekday's reading: { day, rows, low, high }. */
function waits(o) {
  const w = o.waits;
  if (!w?.hours?.length || !WEEKDAYS.includes(w.day)) return null;
  const hr = (lab) => { const [n, ap] = lab.split(" "); return (Number(n) % 12) + (ap === "PM" ? 12 : 0); };
  const open = Number(o.hours[0]?.open.slice(0, 2) || 0), close = Number(o.hours[0]?.close.slice(0, 2) || 24);
  const rows = w.hours.filter((x) => hr(x.hour) >= open && hr(x.hour) < close);
  if (!rows.length) return null;
  const low = rows.reduce((a, b) => (b.wait < a.wait ? b : a)), high = rows.reduce((a, b) => (b.wait > a.wait ? b : a));
  return { day: w.day, rows, low, high, max: Math.max(...rows.map((x) => x.wait), 1), yesterday: w.yesterday };
}
/** Bars by hour, the shortest wait green, the longest red; a bar grows as it appears (style.css, .dm-waits). */
const waitChart = (o, w, compact) => h("div", { class: `dm-waits${compact ? " compact" : ""}`, role: "img",
  "aria-label": `${short(o)} average wait by hour, ${w.day}: ${w.rows.map((x) => `${x.hour} ${x.wait} minutes`).join(", ")}` },
  w.rows.map((x) => h("span", { class: `dm-bar${x === w.low ? " low" : x === w.high ? " high" : ""}`, style: `--h:${Math.max(.08, x.wait / w.max)}` },
    h("i", {}), compact ? null : h("b", {}, String(x.wait)), h("small", {}, x.hour.replace(" AM", "a").replace(" PM", "p")))));

const holidayLine = (D, cls = "") => { const x = holidaySoon(D); return x ? h("p", { class: `dm-holiday ${cls}` }, "🚫 ", x.text) : null; };
/** The two that matter most (Dec. 27, 2026: "focus on kannapolis tag and concord license locations"): the
 *  Kannapolis License Plate Agency, the tag office, and the Concord Driver License Office. */
export function mainTwo(D) {
  const tag = D.offices.find((o) => o.kind === "plate" && o.city === "Kannapolis") || D.offices.find((o) => o.kind === "plate");
  const lic = D.offices.find((o) => o.kind === "license" && o.city === "Concord") || D.offices.find((o) => o.kind === "license");
  return { tag, lic, others: D.offices.filter((o) => o !== tag && o !== lic) };
}
const NICK = { plate: "Tag office", license: "License office" };
const where = (o) => `${o.city} ${NICK[o.kind].toLowerCase()}`;
/** One of the two, on the tile: what it's for, where, hours, phone. */
const spot = (o, big, pic = null, extra = null) => h("div", { class: `dm-spot k-${o.kind}${pic ? " has-pic" : ""}` }, pic,
  h("span", { class: `dm-kind k-${o.kind}` }, NICK[o.kind]), h("b", { class: "dm-town" }, o.city),
  h("span", { class: "dm-what" }, WHAT[o.kind]),
  h("span", { class: "tile-meta" }, o.street), h("span", { class: "tile-meta" }, hoursText(o)), extra,
  big && o.phone ? h("a", { class: "tile-meta", href: tel(o.phone) }, `☎ ${o.phone}`) : null);

/** A custom North Carolina tag (Dec. 27, 2026: "I'd rather have a custom tag under the tag office, remove map"):
 *  the state's plate drawn plain, white with the blue mountains along its foot, NORTH CAROLINA and FIRST IN FREEDOM in
 *  red, a bird in flight, four bolts, and a vanity tag for the hometown No. 3 on it. It swings on its top bolts as it comes into view. */
let uid = 0; // each drawing its own ids: copies on the page (the tile and the window) must not share gradients or clips
export function plate(text = "3-4EVER") { // Dec. 27, 2026: "#3-4ever", for Kannapolis' own Dale Earnhardt
  const u = `p${++uid}`;
  const el = h("span", { class: "gl-viz gl-plate", role: "img", "aria-label": `A North Carolina license plate reading ${text.replace("-", " ").replace(/(\d)(?=[A-Z])/g, "$1 ")}`, "data-viz": "plate" });
  el.innerHTML = `<svg viewBox="0 0 300 150" aria-hidden="true">
    <defs><clipPath id="pl-clip-${u}"><rect x="5" y="5" width="290" height="140" rx="13"/></clipPath></defs>
    <rect x="2" y="2" width="296" height="146" rx="16" fill="#d7dbe0"/><rect x="5" y="5" width="290" height="140" rx="13" fill="#fdfdfb"/>
    <g clip-path="url(#pl-clip-${u})">
      <path d="M5 112 L38 92 L58 102 L92 78 L120 96 L150 80 L178 98 L214 74 L246 96 L272 84 L295 98 V145 H5Z" fill="#c9dcef"/>
      <path d="M5 124 L30 108 L64 120 L98 100 L130 116 L166 102 L200 118 L236 100 L268 114 L295 106 V145 H5Z" fill="#9cbfe2"/>
      <path d="M5 136 L44 122 L84 132 L124 118 L160 130 L204 120 L244 132 L295 122 V145 H5Z" fill="#6f9fd2"/>
    </g>
    <text x="150" y="30" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="18" fill="#b3122a" letter-spacing=".5">NORTH CAROLINA</text>
    <path d="M260 13 q7 5 11 12 q4 -4 12 -4 q-6 3 -9 7 q-2 5 -6 6 q2 -5 0 -7 q-3 -4 -8 -14z" fill="#1b2f5a"/>
    <text x="150" y="103" text-anchor="middle" font-family="DIN Condensed,Arial Narrow,Roboto Condensed,Arial,sans-serif" font-weight="700" font-size="74" fill="#14254d" textLength="${Math.min(240, text.length * 46)}" lengthAdjust="spacingAndGlyphs">${text}</text>
    <text x="150" y="137" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="13" fill="#b3122a" letter-spacing=".8">FIRST IN FREEDOM</text>
    ${[[40, 19], [245, 19], [62, 133], [238, 133]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#c3c8ce" stroke="#8d949c" stroke-width="1.2"/><path d="M${x - 3} ${y}h6" stroke="#8d949c" stroke-width="1.2"/>`).join("")}
  </svg>`;
  return el;
}

/** A license for the license office, as the tag is for the tag office (Dec. 27, 2026: "refer to sample
 *  license and generate fun simpler version for concord license office"): NCDMV's look kept simple (the state's name
 *  in blue, a star, mountains, the photo and its little ghost copy, a signature), and plainly not a real card: a
 *  cartoon face, SAMPLE across it, and the holder Kay Town (K-Town), number 3-4EVER like the tag, expiring 4EVER. */
export function license() {
  const u = `k${++uid}`;
  const el = h("span", { class: "gl-viz gl-lic", role: "img", "aria-label": "A sample North Carolina driver license, for Kay Town, license number 3 4 EVER, class C, expires 4 EVER", "data-viz": "license" });
  el.innerHTML = `<svg viewBox="0 0 340 214" aria-hidden="true">
    <defs><clipPath id="dl-clip-${u}"><rect x="0" y="0" width="340" height="214" rx="16"/></clipPath>
      <linearGradient id="dl-bg-${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3f1e6"/><stop offset=".55" stop-color="#eaf1ea"/><stop offset="1" stop-color="#f4ecee"/></linearGradient></defs>
    <g clip-path="url(#dl-clip-${u})">
      <rect width="340" height="214" fill="url(#dl-bg-${u})"/>
      <path d="M0 150 L40 128 L70 140 L110 116 L150 134 L196 112 L240 132 L290 108 L340 126 V214 H0Z" fill="#dfe9f1"/>
      <path d="M0 176 L50 158 L96 170 L150 150 L204 168 L262 148 L340 162 V214 H0Z" fill="#d2e1ec"/>
      <rect x="0" y="0" width="340" height="48" fill="#fff" opacity=".55"/>
      <text x="16" y="23" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="19" fill="#2a4f9e" letter-spacing=".5">NORTH</text><text x="16" y="42" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="19" fill="#2a4f9e" letter-spacing=".5">CAROLINA</text>
      <text x="324" y="27" text-anchor="end" font-family="Arial,sans-serif" font-weight="800" font-size="14" fill="#1b1b1b">DRIVER LICENSE</text>
      <text x="324" y="40" text-anchor="end" font-family="Arial,sans-serif" font-weight="700" font-size="8" fill="#b3122a" letter-spacing=".6">K-TOWN EDITION</text>
      <path d="M28 70 l4.2 8.6 9.4 1.4 -6.8 6.6 1.6 9.4 -8.4 -4.4 -8.4 4.4 1.6 -9.4 -6.8 -6.6 9.4 -1.4z" fill="none" stroke="#2a4f9e" stroke-width="1.6"/>
      <!-- Kay, drawn like a license photo ("brunette female with long pretty hair and glasses"; then "too cartoony"):
           grayscale with soft shading, long hair in strands, thin glasses -->
      <defs>
        <linearGradient id="dl-ph-${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4e7ea"/><stop offset="1" stop-color="#c7ccd2"/></linearGradient>
        <radialGradient id="dl-skin-${u}" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#eeeae6"/><stop offset=".7" stop-color="#d6cfc9"/><stop offset="1" stop-color="#b9b0a9"/></radialGradient>
        <linearGradient id="dl-hair-${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4441"/><stop offset=".5" stop-color="#2c2725"/><stop offset="1" stop-color="#3b3532"/></linearGradient>
        <linearGradient id="dl-top-${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c6168"/><stop offset="1" stop-color="#3d4147"/></linearGradient>
        <clipPath id="dl-photo-${u}"><rect x="50" y="56" width="92" height="114" rx="7"/></clipPath>
      </defs>
      <g clip-path="url(#dl-photo-${u})">
        <rect x="50" y="56" width="92" height="114" fill="url(#dl-ph-${u})"/>
        <!-- after the woman on NCDMV's sample card ("the womans look"): head and shoulders filling the photo,
             shoulder-length hair parted on the side and swept across the forehead, a soft closed smile -->
        <path d="M70 96 C68 70 82 61 98 61 C116 61 127 73 125 98 C125 118 127 136 131 150 C123 156 113 152 111 146 L84 146 C80 154 68 156 61 150 C66 136 70 118 70 96Z" fill="url(#dl-hair-${u})"/>
        <path d="M52 172 C56 152 72 141 96 140 C120 141 136 152 140 172Z" fill="url(#dl-top-${u})"/><path d="M87 141 Q96 150 105 141" fill="none" stroke="#7a7f86" stroke-width="1"/>
        <path d="M86 118 L86 139 Q96 146 106 139 L106 118Z" fill="#d1c9c3"/><path d="M86 128 Q96 136 106 128 L106 121 L86 121Z" fill="#aca39d" opacity=".55"/>
        <ellipse cx="96" cy="99" rx="20.5" ry="25" fill="url(#dl-skin-${u})"/>
        <path d="M105 69 C90 68 77 77 74.5 95 C72.5 112 74 130 69 149 C75 151 80 147 82 140 C84 124 82 108 86 96 C90 85 98 79 108 78 C107 75 106 72 105 69Z" fill="#2c2725"/>
        <path d="M105 69 C116 70 123 80 122.5 97 C122.5 113 121.5 131 125 147 C120 149 116 146 114.5 140 C113 124 116.5 108 114.5 96 C113 87 110 81 106 78Z" fill="#332d2b"/>
        <g fill="none" stroke="#77706c" stroke-width=".8" stroke-linecap="round" opacity=".6"><path d="M103 71 C92 72 82 80 79 94"/><path d="M78 104 C77 120 76 134 72 146"/><path d="M118 92 C119 110 119 128 122 144"/><path d="M108 72 C114 75 118 82 119 90"/></g>
        <path d="M84 91.4 Q88.6 89.2 93 91 M99.6 91 Q104 89.4 108.4 91.4" fill="none" stroke="#3a3432" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M84.8 97.6 Q88.4 95.4 92 97.6 Q88.4 99.6 84.8 97.6Z M100 97.6 Q103.6 95.4 107.2 97.6 Q103.6 99.6 100 97.6Z" fill="#f6f4f2"/>
        <circle cx="88.4" cy="97.5" r="1.5" fill="#3a3432"/><circle cx="103.6" cy="97.5" r="1.5" fill="#3a3432"/>
        <path d="M96 99.5 Q95 106.5 93.4 109.2 Q96 110.4 98.6 109.2" fill="none" stroke="#a69d97" stroke-width=".9" stroke-linecap="round"/>
        <path d="M89.4 115.6 Q96 118.8 102.6 115.6 Q96 120.8 89.4 115.6Z" fill="#a98f8b"/><path d="M89.4 115.6 Q96 117.6 102.6 115.6" fill="none" stroke="#7f6b67" stroke-width=".7"/>
        <path d="M88.6 115.4 Q88 114.4 88.2 113.6 M103.4 115.4 Q104 114.4 103.8 113.6" fill="none" stroke="#b9afa9" stroke-width=".7"/>
        <circle cx="83" cy="107" r="3.6" fill="#d9a7a3" opacity=".22"/><circle cx="109" cy="107" r="3.6" fill="#d9a7a3" opacity=".22"/>
        <rect x="82.6" y="93.6" width="11.4" height="8" rx="2.8" fill="rgba(255,255,255,.1)" stroke="#2a2524" stroke-width=".9"/>
        <rect x="98" y="93.6" width="11.4" height="8" rx="2.8" fill="rgba(255,255,255,.1)" stroke="#2a2524" stroke-width=".9"/>
        <path d="M94 96.6 Q96 95.8 98 96.6 M82.6 96.4 L76.6 95.4 M109.4 96.4 L115.4 95.4" fill="none" stroke="#2a2524" stroke-width=".85"/>
      </g>
      <g font-family="Arial,sans-serif" fill="#1b1b1b">
        <text x="156" y="66" font-size="8" fill="#b3122a" font-weight="700">DLN</text><text x="176" y="67" font-size="15" font-weight="800" letter-spacing="1">3-4EVER</text>
        <text x="262" y="66" font-size="8" fill="#b3122a" font-weight="700">CLASS</text><text x="292" y="67" font-size="15" font-weight="800">C</text>
        <text x="156" y="88" font-size="13" font-weight="800">TOWN</text><text x="156" y="103" font-size="13" font-weight="800">KAY</text>
        <text x="156" y="121" font-size="9" font-weight="700">1 HOMETOWN WAY</text><text x="156" y="132" font-size="9" font-weight="700">KANNAPOLIS, NC</text>
        <text x="156" y="152" font-size="7.5" fill="#b3122a" font-weight="700">EXP</text><text x="156" y="166" font-size="14" font-weight="800" fill="#b3122a">4EVER</text>
        <text x="222" y="152" font-size="7.5" fill="#b3122a" font-weight="700">RESTR</text><text x="222" y="166" font-size="12" font-weight="800">NONE</text>
      </g>
      <rect x="276" y="118" width="40" height="50" rx="5" fill="#d9c8d4" opacity=".8"/><path d="M286 140 q-1 -18 10 -18 q11 0 10 18 l2 22 h-6 l-2 -16 h-8 l-2 16 h-6z" fill="#6f6668" opacity=".7"/><ellipse cx="296" cy="139" rx="6.4" ry="8" fill="#d9d0cd" opacity=".85"/><path d="M282 168 q14 -18 28 0z" fill="#9a8aa0" opacity=".8"/>
      <text x="58" y="196" font-family="Snell Roundhand,Brush Script MT,Segoe Script,cursive" font-size="21" fill="#1b2f5a">Kay Town</text>
      <text x="170" y="122" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="54" fill="#b3122a" opacity=".13" transform="rotate(-14 170 122)" text-anchor="middle" letter-spacing="4">SAMPLE</text>
    </g>
    <rect x="1" y="1" width="338" height="212" rx="15.5" fill="none" stroke="#cfd5db" stroke-width="2"/>
  </svg><i class="gl-lic-shine"></i>`;
  return el;
}

/** A door sign for a closing (Dec. 27, 2026: "This element does not look like a closing"): red, hanging from
 *  a nail on its string, swinging as it comes into view. Only ever shown for a dated State holiday, never as "closed now". */
export const closedSign = () => h("span", { class: "gl-viz gl-closed", "aria-hidden": "true", "data-viz": "closed" },
  h("i", { class: "gl-cs-nail" }), h("span", { class: "gl-cs-swing" }, h("i", { class: "gl-cs-string" }),
    h("span", { class: "gl-cs-board" }, h("small", {}, "Sorry, we're"), h("b", {}, "Closed"), h("small", {}, "State Holiday"))));

export function dmvTile(D, size, head) {
  const top = h("div", { class: "lib-tile-head" }, head("idcard", "#1f4e8c", "NCDMV Near Kannapolis"));
  const { tag, lic } = mainTwo(D), w = lic && waits(lic);
  const best = w ? h("p", { class: "dm-best" }, h("span", { class: "bb-next-label" }, `${where(lic)}, ${w.day}`),
    h("b", {}, `Shortest wait around ${w.low.hour}`), h("span", { class: "tile-meta" }, `${w.low.wait} min on average · ${w.high.wait} min around ${w.high.hour}`)) : null;
  // the window's pictures on the tile too (Dec. 27, 2026: "look how plain this looks now after we just finished
  // window"): the 3-4EVER tag over the tag office, Kay Town's license over the license office
  const waitLine = w ? h("span", { class: "dm-waitline" }, `Shortest wait around ${w.low.hour} (${w.low.wait} min, ${w.day}s)`) : null;
  const pair = (big, pics) => h("div", { class: "dm-pair" }, tag ? spot(tag, big, pics ? plate() : null) : null, lic ? spot(lic, big, pics ? license() : null, pics ? waitLine : null) : null);
  if (size === "s") return h("div", { class: "tile-body" }, top, holidayLine(D), pair(false));
  // medium (Home): just each picture, its town, which office and its hours
  const mini = (o, pic) => h("div", { class: `dm-mini k-${o.kind}` }, pic, h("b", {}, o.city), h("span", { class: "tile-meta" }, `${NICK[o.kind]} · ${hoursBig(o)}`));
  if (size === "m") return h("div", { class: "tile-body dm-body" }, top, h("div", { class: "dm-minis" }, tag ? mini(tag, plate()) : null, lic ? mini(lic, license()) : null));
  if (size === "l") return h("div", { class: "tile-body dm-body" }, top, holidayLine(D), pair(false, true));
  return h("div", { class: "tile-body dm-body" }, top, holidayLine(D), h("div", { class: "dm-xl" },
    pair(true, true), w ? h("div", { class: "dm-chart" }, best, waitChart(lic, w, false)) : null));
}

/** The window, Goldilocks (Dec. 27, 2026: "that window need goldilocks"): parts, each a lead-in with one big
 *  fact and glance tiles with pictures; the tag office first, the license office, the others nearby, then online. */
const nowMin = (d = cardNow()) => d.getHours() * 60 + d.getMinutes();
const mins = (hm) => { const [a, b] = hm.split(":").map(Number); return a * 60 + b; };
const daySpan = (o) => o.hours.map((x) => [mins(x.open), mins(x.close)]);
const hoursBig = (o) => o.hours[0] ? `${clock(o.hours[0].open)}–${clock(o.hours[0].close)}` : ""; // "9 AM–5 PM" ("should state 9AM-5PM")
const weekdays = (o) => o.hours.map((x) => x.days.replace("Monday - Friday", "Monday to Friday").replace(" - ", " to ")).join(", ");
const telBig = (n) => n.replace(/\D/g, "").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");
const nearName = (o) => (o.name.match(/ at (?:the )?(.+?)(?: Plaza| Center)?$/)?.[1]) || o.city;
const longDay = (d) => at(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const C = { tag: "#2a6fb0", lic: "#1f4e8c", near: "#4a6fa5", online: "#13a0a0" }; // one blue family (the page's color philosophy)

/** Where an office is from downtown (Dec. 27, 2026: "these three clocks should be maps"): the city limits and its
 *  big roads, downtown as a small dot, the office as a pin in its tile's color (NCDMV's own coordinates). */
const DOWNTOWN = { lon: -80.6217, lat: 35.4874 };
function officeMap(o, geo, color, wide) {
  const m = 0.03, pts = [[DOWNTOWN.lon, DOWNTOWN.lat], [o.lon, o.lat]];
  const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
  const box = h("span", { class: "gl-viz dm-omap", "data-viz": "map" });
  box.append(miniMap({ boundaries: geo?.boundaries, roads: majorRoads(wide?.major ? wide : geo?.roads), aspect: 0.62, pad: 0.08, cls: "dm-omap-svg", labels: true,
    fit: [[Math.min(...lons) - m, Math.min(...lats) - m], [Math.max(...lons) + m, Math.max(...lats) + m]],
    label: `Map: the ${o.name}, ${o.miles} miles from Downtown Kannapolis`,
    points: [{ ...DOWNTOWN, r: 16, fill: "var(--text-secondary)", label: "K-Town", cls: "dm-down" }, { lon: o.lon, lat: o.lat, r: 30, fill: color, cls: "dm-pin", label: NICK[o.kind] }] }));
  return box;
}

/** Which State Holiday a date is, by the rules North Carolina's holiday schedule follows (Dec. 27, 2026: "these
 *  things badly need formatting"): the fixed days and their observed weekdays, the Monday holidays, Good Friday from
 *  Easter, Thanksgiving and the day after, and the days around Christmas. Null when a date fits none. */
export function holidayName(iso) {
  const d = at(iso), y = d.getFullYear(), m = d.getMonth(), day = d.getDate(), wd = d.getDay();
  const nth = (n) => Math.ceil(day / 7) === n, last = day + 7 > new Date(y, m + 1, 0).getDate();
  const observed = (mm, dd) => { const f = new Date(y, mm, dd), w = f.getDay(); const o = w === 6 ? dd - 1 : w === 0 ? dd + 1 : dd; return m === mm && day === o; };
  // Easter by the anonymous Gregorian algorithm (Meeus)
  const A = y % 19, B = Math.floor(y / 100), Cc = y % 100, Dd = Math.floor(B / 4), Ee = B % 4, F = Math.floor((B + 8) / 25), G = Math.floor((B - F + 1) / 3),
    Hh = (19 * A + B - Dd - G + 15) % 30, I = Math.floor(Cc / 4), K = Cc % 4, L = (32 + 2 * Ee + 2 * I - Hh - K) % 7, M2 = Math.floor((A + 11 * Hh + 22 * L) / 451),
    em = Math.floor((Hh + L - 7 * M2 + 114) / 31) - 1, ed = ((Hh + L - 7 * M2 + 114) % 31) + 1, gf = new Date(y, em, ed - 2);
  if (observed(0, 1) || (m === 11 && day === 31 && wd === 5)) return "New Year's Day";
  if (m === 0 && wd === 1 && nth(3)) return "Martin Luther King Jr. Day";
  if (m === gf.getMonth() && day === gf.getDate()) return "Good Friday";
  if (m === 4 && wd === 1 && last) return "Memorial Day";
  if (observed(6, 4)) return "Independence Day";
  if (m === 8 && wd === 1 && nth(1)) return "Labor Day";
  if (observed(10, 11)) return "Veterans Day";
  if (m === 10 && wd === 4 && nth(4)) return "Thanksgiving";
  if (m === 10 && wd === 5 && day >= 23 && day <= 29) return "Day after Thanksgiving";
  if (m === 11 && day >= 23 && day <= 28) return "Christmas";
  return null;
}
/** The closings without calendar pages (Dec. 27, 2026: "all the little calendar pages get on my nerves"): the
 *  coming year as one strip with a red mark on each closing, then a plain list, days in a row under one name. */
function holidayRow(upcoming) {
  if (!upcoming.length) return h("section", { class: "dm-sec", id: "dm-hols" }, h("h3", { class: "dm-sec-h" }, "State Holiday Closings"), h("p", {}, "None listed."));
  const runs = [];
  for (const d of upcoming) {
    const name = holidayName(d) || "State Holiday", prev = runs.at(-1);
    if (prev && prev.name === name && (at(d) - at(prev.days.at(-1))) / 864e5 <= 4) prev.days.push(d); else runs.push({ name, days: [d] });
  }
  const md = (d) => at(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }), wd = (d) => at(d).toLocaleDateString("en-US", { weekday: "short" });
  const start = at(upcoming[0].slice(0, 8) + "01"), end = new Date(start.getFullYear() + 1, start.getMonth() + 1, 1), span = end - start;
  const pos = (d) => `${(((at(d) - start) / span) * 100).toFixed(2)}%`;
  const months = Array.from({ length: 13 }, (_, k) => new Date(start.getFullYear(), start.getMonth() + k, 1));
  const strip = h("div", { class: "dm-year", "aria-hidden": "true" },
    h("div", { class: "dm-year-bar" }, upcoming.map((d, k) => h("i", { class: k === 0 ? "next" : null, style: `left:${pos(d)}` }))),
    h("div", { class: "dm-year-months" }, months.map((m) => h("span", { style: `left:${pos(m.toLocaleDateString("en-CA"))}` }, m.toLocaleDateString("en-US", { month: "short" })))));
  return h("section", { class: "dm-sec", id: "dm-hols" },
    h("h3", { class: "dm-sec-h" }, "State Holiday Closings", h("span", {}, `Every DMV office closes · ${upcoming.length} days in the next year`)),
    strip,
    h("ul", { class: "dm-hols", role: "list", style: `--rows:${Math.ceil(runs.length / 3)}` }, runs.map((r, k) => h("li", { class: k === 0 ? "next" : null },
      h("b", { class: "dm-hol-when" }, when2(r.days)), h("span", { class: "dm-hol-name" }, r.name, k === 0 ? h("em", {}, "Next") : null)))));
}
/** "Mon, Dec 28"; several days of one holiday: "Dec 23, 24 & 27". */
function when2(days) {
  const mo = (d) => at(d).toLocaleDateString("en-US", { month: "short" }), dd = (d) => at(d).getDate();
  if (days.length === 1) return at(days[0]).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const same = days.every((d) => mo(d) === mo(days[0]));
  const parts = same ? days.map(dd) : days.map((d) => `${mo(d)} ${dd(d)}`);
  const list = parts.length === 2 ? parts.join(" & ") : `${parts.slice(0, -1).join(", ")} & ${parts.at(-1)}`;
  return same ? `${mo(days[0])} ${list}` : list;
}
/** NCDMV's Online Services in groups by what they're for, each a row that opens NCDMV's own page. */
const GROUPS = [["Licenses & IDs", "idcard", /license or id|teen|driving record|license office|driver license hearing/i],
  ["Vehicles & Plates", "tag", /(renew|printed|address for) registration|registration copy|property tax|plate|placard/i],
  ["Insurance", "clipboard", /insurance/i], ["And More", "events", /./]];
function errandGroups(E) {
  const left = [...E], groups = GROUPS.map(([name, ic, re]) => { const xs = left.filter((x) => re.test(x.title)); xs.forEach((x) => left.splice(left.indexOf(x), 1)); return [name, ic, xs]; }); // each errand in its first group only
  return h("section", { class: "dm-sec" }, h("h3", { class: "dm-sec-h" }, `All ${E.length} Online Services`, h("span", {}, "On NCDMV's own site")),
    h("div", { class: "dm-egroups" }, groups.filter((g) => g[2].length).map(([name, ic, xs]) => h("div", { class: "dm-egroup" },
      h("h4", {}, h("span", { class: "dm-eicon" }, icon(ic, 16)), name),
      h("ul", { role: "list" }, xs.map((x) => h("li", {}, h("a", { href: x.url, target: "_blank", rel: "noopener" }, h("span", {}, x.title.replace(/\s+with TRANS EXPRESSystem/, " (trucks)")), h("i", { "aria-hidden": "true" }, "↗")))))))));
}

export function renderDmv(D, geo) {
  const M = mainTwo(D), now = cardNow(), op = (o) => o.map;
  const upcoming = (D.holidays || []).filter((d) => d >= ymd(now));
  const closing = upcoming[0] && { el: gTile({ icon: "events", color: "#c8102e", title: "Next closing", big: longDay(upcoming[0]), viz: closedSign(), hero: true,
    label: `all DMV offices${upcoming[1] ? `; the next ones ${upcoming.slice(1, 3).map((d) => at(d).toLocaleDateString("en-US", { month: "short", day: "numeric" })).join(" and ")}` : ""}`, opens: "dmv" },
    () => document.getElementById("dm-hols")?.scrollIntoView({ behavior: "smooth", block: "center" }), "Go to the holiday closings") };
  const hoursTile = (o, color, act) => ({ el: gTile({ icon: "gauge", color, title: "Weekdays", big: hoursBig(o), viz: VIZ.hours(daySpan(o)[0]),
    label: `${weekdays(o)}${o.observes_holidays ? "; closed State Holidays" : ""}`, action: act, opens: "dmv" }, op(o), `Map: ${o.name}`) });

  const E = D.online || [], pick = (re) => E.find((x) => re.test(x.title));
  // the tag office ("focus on kannapolis tag and concord license locations")
  const T = M.tag, tag = T && part({ id: "dm-tag", name: "The Tag Office", color: C.tag, big: T.miles, unit: "miles", label: `from Downtown, at ${T.street}`,
    lede: `The ${T.name}: registrations, license plates, tags and titles.`,
    extra: h("div", { class: "dm-leadtag" }, plate(), pick(/^Order Custom Plate/) ? ext(pick(/^Order Custom Plate/).url, "Order a custom tag ↗", "dm-order") : null),
    tiles: [hoursTile(T, C.tag),
      { el: gTile({ icon: "people", color: "#2f7fd0", title: "Skip the Line", big: "Online", viz: VIZ.queue(),
        label: "renew a registration and pay the property tax at myNCDMV", action: { href: D.online?.find((x) => /^Renew Registration/.test(x.title))?.url || D.links.mydmv, label: "Renew Online" }, opens: "dmv" }, D.links.online, "NCDMV's online services") },
      closing,
    ] });

  // the license office
  const L = M.lic, w = L && waits(L);
  const lic = L && part({ id: "dm-lic", name: "The License Office", color: C.lic, big: L.miles, unit: "miles", label: `from Downtown, at ${L.street} in ${L.city}`,
    lede: `The ${L.name}: driver licenses, learner permits, IDs and road tests.`,
    extra: h("div", { class: "dm-leadtag" }, license(), pick(/^Renew Driver License/) ? ext(pick(/^Renew Driver License/).url, "Renew a license online ↗", "dm-order") : null),
    tiles: [hoursTile(L, C.lic, L.phone ? { href: tel(L.phone), label: "☎ Call" } : null),
      w ? { el: gTile({ icon: "gauge", color: "#2f9e44", title: "Shortest wait", big: w.low.hour, viz: VIZ.cols(w.rows.map((x) => x.wait)),
        label: `${w.low.wait} min on average ${w.day}s; ${w.high.wait} min around ${w.high.hour}`, opens: "dmv" }, op(L), `Map: ${L.name}`) } : null,
      L.features.some((f) => /walk-in/i.test(f)) ? { el: gTile({ icon: "people", color: "#3a6fb5", title: "Walk right in", big: "Walk-ins", viz: VIZ.people(10, 10),
        label: L.features.some((f) => /appointment/i.test(f) && !/only/i.test(f)) ? "or book an appointment ahead" : "welcome", action: { href: D.links.appointments, label: "Book a Visit" }, opens: "dmv" }, null, "Appointments") } : null,
      L.features.some((f) => /road test/i.test(f)) ? { el: gTile({ icon: "steering", color: "#2f9e44", title: "Road tests", big: "Here", viz: VIZ.steps(4, 3),
        label: `and the ${L.features.find((f) => /motorcycle/i.test(f))?.replace(/ \(Appointment only\)/, "").toLowerCase() || "motorcycle test"} by appointment; teens can test at a driving school`, opens: "dmv" },
        () => openWindow("roadready"), "Road Ready Driving School") } : null,
    ] });

  // the others in Cabarrus and Rowan
  const instant = M.others.filter((o) => /instant title/i.test(o.notes || ""));
  const near = M.others.length && part({ id: "dm-near", name: "Also Nearby", color: C.near,
    big: instant.length ? "Instant" : M.others.at(-1).miles, unit: instant.length ? "titles" : "miles",
    label: instant.length ? `at ${instant.map(nearName).join(" and ")}` : "to the farthest",
    lede: `Other DMV offices in Cabarrus and Rowan counties, within ${Math.ceil(M.others.at(-1).miles)} miles of Downtown.`,
    tiles: M.others.map((o) => ({ el: gTile({ icon: o.kind === "plate" ? "tag" : "idcard", color: o.kind === "plate" ? C.tag : C.lic, title: nearName(o),
      big: `${o.miles} mi`, viz: officeMap(o, geo, o.kind === "plate" ? C.tag : C.lic, D.roads), label: `${NICK[o.kind]} · ${hoursBig(o)} weekdays · ${o.street}${o.city !== "Concord" || o.kind === "license" ? `, ${o.city}` : ""}`,
      action: o.phone ? { href: tel(o.phone), label: "☎ Call" } : null, opens: "dmv" }, op(o), `Map: ${o.name}`) })) });

  // online instead
  const errand = (re, icon, color, title, big, viz, label) => { const x = pick(re); return x ? { el: gTile({ icon, color, title, big, viz, label, action: { href: x.url, label: "Go" }, opens: "dmv" }, x.url, x.title) } : null; };
  const online = part({ id: "dm-online", name: "Skip the Trip", color: C.online, big: E.length || null, unit: E.length ? "Online Services" : "", label: "NCDMV offers on its website",
    lede: "Renew a license, order a driving record, renew a registration: no line at all.",
    tiles: [errand(/^Renew Driver License/, "idcard", "#13a0a0", "Renew a license", "Online", VIZ.steps(3, 3), "a driver license or ID, when you're eligible"),
      errand(/^Upgrade Teen/, "steering", "#2f9e44", "Teen drivers", "Level up", VIZ.steps(3, 2), "upgrade a teen license to the next level"),
      errand(/^Order Driving Record/, "clipboard", "#1b8f8f", "Driving record", "Order", VIZ.ticks(3, 5), "an official copy of your record"),
    ] });

  fill(document.getElementById("dmv-body"),
    holidayLine(D, "big"),
    tag, lic, near, online,
    holidayRow(upcoming),
    errandGroups(E),
    h("p", { class: "note" }, "From ", ext(D.finder, "NCDMV's office finder"), " and its ", ext(D.links.online, "Online Services"), " page, read once a day. They give offices, posted hours, phones and services, the State Holidays, and each license office's average wait by hour for that day. Posted hours only: call before you go."));
}
