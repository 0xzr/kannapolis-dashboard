// Schools Winter Break (Dec. 14, 2026): the three school systems that serve Kannapolis side by side: the early
// dismissal before the break, the days students are out, and the day they go back. Nothing new is read: it's worked out
// from each district's own calendar (data/manual/{kcs,ccs,rss}.json, etl/build_schools.py), the same dates the three
// School Calendar widgets show. The widget is there from two weeks before the first district's last day until the
// last district is back.
import { h, fill } from "../ui.js";
import { DISTRICTS, span, earlyAt } from "./schools.js";

const NO_SCHOOL = new Set(["holiday", "workday", "break"]);
const ymd = (d) => d.toLocaleDateString("en-CA");
const noon = (s) => new Date(`${s}T12:00`);
const add = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return ymd(d); };
const weekday = (s) => noon(s).getDay() % 6 !== 0;
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const day = (s, o = { weekday: "short", month: "short", day: "numeric" }) => noon(s).toLocaleDateString("en-US", o);
const between = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
const short = (K) => K.name.replace(/ Schools$/, "");
const clock = (min) => { const hh = Math.floor(min / 60), mm = min % 60; return `${hh % 12 || 12}:${String(mm).padStart(2, "0")}${hh < 12 ? " AM" : " PM"}`; };

/** Whether students have school that day: a weekday in the school year that no holiday, workday or break covers. */
const schoolDay = (K, s) => weekday(s) && s >= K.first_day && s <= K.last_day && !K.events.some((e) => NO_SCHOOL.has(e.kind) && e.date <= s && (e.end || e.date) >= s);

/** A district's winter break: the first run of five or more weekdays without school that starts in December.
 *  { K, last (the last school day before it), off and until (the first and last weekdays out), back (the first day
 *  back), early (an early release in the last week, or null), pieces (the calendar's entries for the days out), week
 *  (the rest of the calendar's entries in the last week: exams, the end of the quarter) } or null. */
export function winterBreak(K) {
  if (!K?.events?.length || !K.first_day) return null;
  const y = K.first_day.slice(0, 4);
  for (let s = `${y}-12-01`; s <= `${y}-12-31`; s = add(s, 1)) {
    if (!weekday(s) || schoolDay(K, s)) continue;
    let back = s, n = 0;
    while (!schoolDay(K, back) && back <= K.last_day) { if (weekday(back)) n++; back = add(back, 1); }
    if (n < 5) { s = back; continue; }
    let last = add(s, -1);
    while (!schoolDay(K, last)) last = add(last, -1);
    let until = add(back, -1);
    while (!weekday(until)) until = add(until, -1);
    const wk = add(last, -6), inWeek = (e) => e.date <= last && (e.end || e.date) >= wk;
    return { K, last, off: s, until, back,
      early: K.events.find((e) => e.kind === "early" && e.date >= wk && e.date <= last) || null,
      pieces: K.events.filter((e) => NO_SCHOOL.has(e.kind) && (e.end || e.date) > last && e.date < back).sort((a, b) => a.date.localeCompare(b.date)),
      week: K.events.filter((e) => inWeek(e) && !["early", ...NO_SCHOOL].includes(e.kind)) };
  }
  return null;
}

/** The three districts' breaks, in widget order (Kannapolis City first). */
export const winterBreaks = (D) => DISTRICTS.map((k) => winterBreak(D?.[k])).filter(Boolean);

/** Whether it's winter break season: from two weeks before the first district's last day through the last district's
 *  first day back. */
export function winterSeason(D, now = new Date()) {
  const all = winterBreaks(D), d = ymd(now);
  if (!all.length) return false;
  const from = add(all.map((b) => b.last).sort()[0], -13), to = all.map((b) => b.back).sort().at(-1);
  return d >= from && d <= to;
}

/** Where a district is, today: { state, text } */
function status(b, now) {
  const d = ymd(now);
  if (d < b.last) return { state: "school", text: `School through ${day(b.last, { weekday: "long" })}${between(d, b.last) > 6 ? `, ${day(b.last, { month: "short", day: "numeric" })}` : ""}` };
  if (d === b.last) return { state: "early", text: `Last day before the break${b.early?.date === d ? ": early dismissal" : ""}` };
  if (d < b.back) { const n = between(d, b.back); return { state: "off", text: n === 1 ? "On break: back tomorrow" : `On break: back in ${n} days` }; }
  if (d === b.back) return { state: "school", text: "Back to school today" };
  return { state: "school", text: `Back since ${day(b.back)}` };
}

/** An early release's hours, where the calendar gives both the start and end times and how much earlier school lets
 *  out (Kannapolis City: "School is dismissed 3 hours early"): each school level's dismissal time that day. */
function earlyTimes(K) {
  const rows = (K.times || []).map((t) => ({ school: t.school, e: earlyAt(K, t) })).filter((t) => t.e !== undefined);
  if (!rows.length) return null;
  return rows.map(({ school, e }) => ({ school, at: e === null ? "Not early" : clock(+e.slice(0, 2) * 60 + +e.slice(3)) }));
}
const earlyText = (b) => (b.early ? `${b.early.title}${b.K.early_release ? ` · ${b.K.early_release.replace(/^School is /, "")}` : ""}` : "No early release");
const daysOut = (b) => between(b.last, b.back) - 1; // calendar days, weekends too
const outSpan = (b, o) => `${day(b.off, o)} – ${day(b.until, o)}`;

function column(b, size, now) {
  const st = status(b, now), times = size === "xl" ? earlyTimes(b.K) : null;
  const d = ymd(now), past = (s) => s < d;
  return h("div", { class: "wb-col", style: `--wb: ${b.K.color}` },
    h("div", { class: "wb-name" }, short(b.K)),
    h("p", { class: `wb-status ${st.state}` }, st.text),
    h("dl", { class: "wb-dl" },
      h("div", { class: past(b.last) ? "past" : null }, h("dt", {}, "Early dismissal"), h("dd", {}, b.early ? day(b.early.date, { weekday: "long", month: "short", day: "numeric" }) : "None"),
        // Rowan-Salisbury publishes no early release times (each school sets its own): in the same two rows as the other
        // districts' times, the schools Kannapolis addresses go to, each with a number to call (Dec. 14, 2026)
        b.early && !times && b.K.kannapolis_schools && size === "xl" ? h("dd", { class: "wb-extra" }, h("ul", { class: "wb-times wb-call", role: "list" },
          b.K.kannapolis_schools.map((x) => h("li", {}, h("span", {}, x.name.replace(/ (Elementary|Middle|High)$/, (m, l) => (l === "Elementary" ? " Elem." : ""))),
            h("a", { href: `tel:${x.phone.replace(/\D/g, "")}`, title: `Call ${x.name}: ${x.phone}`, onclick: (ev) => ev.stopPropagation() }, x.phone.slice(4)))),
          h("li", { class: "wb-call-note" }, h("span", {}, "Each school sets its time")))) : null,
        b.early && !times && !(b.K.kannapolis_schools && size === "xl") ? h("dd", { class: "wb-extra" }, h("small", {}, earlyTimes(b.K) ? "Dismissal times in the window" : "Each school sets its time")) : null,
        times ? h("dd", { class: "wb-extra" }, h("ul", { class: "wb-times", role: "list" }, times.map((t) => h("li", {}, h("span", {}, t.school.replace(/ schools?$/i, "")), h("b", {}, t.at))))) : null),
      h("div", { class: past(b.until) ? "past" : null }, h("dt", {}, "Out of school"), h("dd", {}, outSpan(b)), h("dd", { class: "wb-extra" }, h("small", {}, `${daysOut(b)} days with the weekends`))),
      h("div", { class: "wb-back" }, h("dt", {}, "Back to school"), h("dd", {}, day(b.back, { weekday: "long", month: "short", day: "numeric" })))));
}

/** Kids out playing in the snow along the bottom of the tile (Dec. 14, 2026), drawn here: a snowman, a kid
 *  catching snowflakes, a snowball fight at a snow fort, a giant snowball being rolled, and a sled run down a hill, the
 *  coats in the three districts' colors. Falling snow, the snowball and the sled move by transform and opacity only;
 *  all still under reduced motion. */
const SNOW = "#f4f8fd", SHADE = "#c9d7e8";
function kid(x, y, { coat, hat, skin, pants = "#2d3a52", pose = "stand", cls = "" }) {
  const arm = (a, b, c, d) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${coat}" stroke-width="6" stroke-linecap="round"/><circle cx="${c}" cy="${d}" r="3.2" fill="${hat}"/>`;
  const arms = { stand: [[-9, -36, -14, -22], [9, -36, 14, -22]], up: [[-9, -37, -17, -53], [9, -37, 17, -53]],
    throw: [[-9, -36, -16, -25], [9, -37, 19, -51]], push: [[9, -35, 23, -31], [9, -30, 23, -25]] }[pose];
  return `<g class="${cls}" transform="translate(${x} ${y}) scale(.8)">
    <rect x="-7" y="-17" width="5" height="15" rx="2" fill="${pants}"/><rect x="2" y="-17" width="5" height="15" rx="2" fill="${pants}"/>
    <rect x="-8.5" y="-4" width="7" height="4" rx="2" fill="#3b2a20"/><rect x="1.5" y="-4" width="7" height="4" rx="2" fill="#3b2a20"/>
    ${pose === "push" ? arm(...arms[1]) : ""}<rect x="-11" y="-41" width="22" height="27" rx="8" fill="${coat}"/>${pose === "push" ? arm(...arms[0]) : arms.map((a) => arm(...a)).join("")}
    <circle cx="0" cy="-50" r="9" fill="${skin}"/><circle cx="-3" cy="-51" r="1.2" fill="#2a2a2a"/><circle cx="3" cy="-51" r="1.2" fill="#2a2a2a"/>
    <circle cx="-5.5" cy="-47.5" r="1.8" fill="#f08a8a" opacity=".55"/><circle cx="5.5" cy="-47.5" r="1.8" fill="#f08a8a" opacity=".55"/>
    <path d="M-2.5 -46.5 Q0 -44.3 2.5 -46.5" stroke="#2a2a2a" stroke-width="1" fill="none" stroke-linecap="round"/>
    <path d="M-9.6 -52 A9.6 9.6 0 0 1 9.6 -52 Z" fill="${hat}"/><rect x="-10" y="-54" width="20" height="4" rx="2" fill="#fff" opacity=".35"/><circle cx="0" cy="-61.5" r="3.3" fill="#fff"/>
    <rect x="-9" y="-42" width="18" height="5" rx="2.5" fill="${hat}"/><rect x="3" y="-40" width="4" height="10" rx="2" fill="${hat}"/></g>`;
}
export function snowScene() {
  const flakes = Array.from({ length: 34 }, (_, i) => {
    const x = (i * 397 + 53) % 1200, y = 40 + ((i * 61) % 80), r = 1.2 + ((i * 7) % 5) * 0.35;
    return `<circle class="wb-flake" cx="${x}" cy="${y}" r="${r.toFixed(2)}" style="animation-duration:${(6 + (i % 5) * 1.3).toFixed(1)}s;animation-delay:-${((i * 1.7) % 9).toFixed(1)}s"/>`;
  }).join("");
  const svg = `<svg viewBox="0 40 1200 80" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d="M0 106 Q150 97 300 105 T600 103 T900 105 T1200 100 V120 H0Z" fill="${SNOW}"/>
    <path d="M980 120 C1040 114 1090 88 1200 80 V120Z" fill="${SNOW}"/><path d="M980 120 C1040 114 1090 88 1200 80" fill="none" stroke="${SHADE}" stroke-width="1.5"/>
    <g transform="translate(120 108) scale(.8) translate(-120 -108)"><circle cx="120" cy="91" r="17" fill="${SNOW}" stroke="${SHADE}"/><circle cx="120" cy="68" r="12.5" fill="${SNOW}" stroke="${SHADE}"/><circle cx="120" cy="50" r="9.5" fill="${SNOW}" stroke="${SHADE}"/>
      <circle cx="116.5" cy="48" r="1.4" fill="#222"/><circle cx="123.5" cy="48" r="1.4" fill="#222"/><path d="M120 51 l11 2 l-11 2z" fill="#f08a24"/>
      <circle cx="120" cy="64" r="1.4" fill="#222"/><circle cx="120" cy="70" r="1.4" fill="#222"/>
      <path d="M109 64 L93 54 M97 56.5 l-3 -5 M131 64 L148 56" stroke="#6b4423" stroke-width="2" stroke-linecap="round" fill="none"/>
      <rect x="111" y="56.5" width="18" height="4.5" rx="2" fill="#d63c3c"/><rect x="123" y="58" width="4" height="9" rx="2" fill="#d63c3c"/>
      <rect x="113" y="30" width="14" height="11" rx="1.5" fill="#222"/><rect x="109" y="39.5" width="22" height="3" rx="1.5" fill="#222"/></g>
    ${kid(168, 104, { coat: "#13914a", hat: "#d63c3c", skin: "#f1c9a5", pose: "up" })}
    ${kid(340, 103, { coat: "#7b4fa3", hat: "#f2c230", skin: "#8d5a3b", pose: "up", cls: "wb-hop" })}
    ${kid(560, 103, { coat: "#0f5e8c", hat: "#f2c230", skin: "#c68c5a", pose: "throw" })}
    <circle class="wb-ball" cx="575" cy="62" r="3.6" fill="#fff" stroke="${SHADE}"/>
    ${kid(712, 102, { coat: "#d9622b", hat: "#2f7fb8", skin: "#f1c9a5", pose: "up" })}
    <g transform="translate(713 106) scale(.8) translate(-713 -106)"><rect x="676" y="76" width="74" height="30" rx="5" fill="${SNOW}" stroke="${SHADE}"/><path d="M676 86 H750 M676 96 H750 M700 76 V86 M726 76 V86 M688 86 V96 M714 86 V96 M738 86 V96 M700 96 V106 M726 96 V106" stroke="${SHADE}" stroke-width="1.2"/></g>
    ${kid(870, 104, { coat: "#d63c3c", hat: "#13914a", skin: "#e8b48a", pose: "push" })}
    <g transform="translate(900 104) scale(.8) translate(-900 -104)"><circle cx="906" cy="88" r="16" fill="${SNOW}" stroke="${SHADE}"/><path d="M896 80 q6 -4 12 0 M898 94 q7 4 14 -1" stroke="${SHADE}" fill="none"/></g>
    <g class="wb-sled"><g transform="translate(1170 83) rotate(-11) scale(.8)">
      <path d="M-24 0 H14 Q22 0 22 -7" stroke="#8a1f1f" stroke-width="2.5" fill="none" stroke-linecap="round"/><rect x="-22" y="-6" width="36" height="4.5" rx="2" fill="#d63c3c"/>
      <rect x="-20" y="-12.5" width="17" height="6.5" rx="3" fill="#2d3a52"/><rect x="-5" y="-31" width="17" height="23" rx="7" fill="#0f5e8c"/>
      <line x1="-1" y1="-25" x2="-17" y2="-14" stroke="#0f5e8c" stroke-width="5.5" stroke-linecap="round"/><circle cx="-17" cy="-14" r="3" fill="#f2c230"/>
      <circle cx="3" cy="-39" r="8.5" fill="#c68c5a"/><circle cx="0" cy="-40" r="1.1" fill="#2a2a2a"/><circle cx="-2" cy="-36.5" r="1.6" fill="#f08a8a" opacity=".55"/>
      <path d="M-6 -41 A9 9 0 0 1 12 -41 Z" fill="#f2c230"/><circle cx="3" cy="-50" r="3" fill="#fff"/></g></g>
    <g class="wb-flakes">${flakes}</g></svg>`;
  const el = h("div", { class: "wb-scene", role: "img", "aria-label": "Kids playing in the snow: a snowman, a snowball fight, sledding" });
  el.innerHTML = svg;
  return el;
}

export function winterTile(D, size, head) {
  const all = winterBreaks(D), now = new Date();
  const top = head("snowflake", "#2f7fb8", "Schools Winter Break");
  if (size === "s") {
    // "Back Jan 5 · Rowan-Salisbury Jan 7": the day most go back, and any district that differs
    const byBack = new Map();
    for (const b of all) byBack.set(b.back, [...(byBack.get(b.back) || []), b]);
    return h("div", { class: "tile-body" }, top, h("div", { class: "wb-s" }, [...byBack].map(([s, bs]) => h("p", {}, h("b", {}, `Back ${day(s, { weekday: "short", month: "short", day: "numeric" })}`), h("span", {}, bs.map((b) => short(b.K)).join(", "))))));
  }
  // a phone tile has a fixed height: the compact table there, a row per district
  // once every early-out day has passed, the column goes: three districts' rows then fit a phone's medium tile (Dec. 20, 2026)
  const early = all.some((b) => b.early && b.early.date >= ymd(now));
  if (size === "m" || (size !== "s" && matchMedia("(max-width: 720px)").matches)) return h("div", { class: "tile-body" }, top,
    h("table", { class: `wb-table${early ? "" : " no-early"}` }, h("thead", {}, h("tr", {}, h("th", {}), early ? h("th", {}, "Early out") : null, h("th", {}, "No school"), h("th", {}, "Back"))),
      h("tbody", {}, all.map((b) => h("tr", { style: `--wb: ${b.K.color}` }, h("th", {}, short(b.K)),
        early ? h("td", {}, b.early ? day(b.early.date) : "None") : null,
        h("td", {}, `${day(b.off, { month: "short", day: "numeric" })}–${day(b.until, { month: "short", day: "numeric" })}`),
        h("td", { class: "wb-back" }, day(b.back)))))), snowScene());
  return h("div", { class: "tile-body" }, top, h("div", { class: `wb-cols wb-${size}` }, all.map((b) => column(b, size, now))), snowScene());
}

/** A district's dismissal times on its early-dismissal day (its bell schedule, or the schools' own hours where the
 *  district publishes none). In the Early dismissal card at the top while that day is today or ahead (Dec. 18,
 *  2026: the times higher in the window), in the district's card once it has passed. */
function dismissal(b, times, tag, title = `Dismissal on ${day(b.early.date, { weekday: "long", month: "long", day: "numeric" })}`) {
  return [
        !times && b.early && b.K.kannapolis_schools ? [h(tag, {}, title),
          h("p", { class: "tile-meta" }, "The district doesn't publish early release times: each school sets its own (", ext(b.K.early_release_page, "Early Release Days"), "). Call the school. The Rowan-Salisbury schools the district's school locator gives for a Kannapolis address (104 Rice St); check yours with its Find My School:"),
          h("ul", { class: "kcs-times", role: "list" }, b.K.kannapolis_schools.map((x) => h("li", {}, h("span", {}, ext(x.site, x.name)),
            h("b", {}, `${clock(+x.start.slice(0, 2) * 60 + +x.start.slice(3))} – ${clock(+x.end.slice(0, 2) * 60 + +x.end.slice(3))}`, h("small", {}, h("a", { href: `tel:${x.phone.replace(/\D/g, "")}` }, `☎ ${x.phone}`)))))),
          h("p", { class: "tile-meta" }, b.K.kannapolis_schools_note.replace(/ \(Edulog WebQuery, https:[^)]+\)| \(https:[^)]+\)/g, ""))] : null,
        times ? [h(tag, {}, title),
          h("ul", { class: "kcs-times", role: "list" }, times.map((t) => h("li", {}, h("span", {}, t.school), h("b", {}, t.at)))),
          h("p", { class: "tile-meta" }, b.K.early_release ? `Each school's usual dismissal time, ${b.K.early_release.match(/\d+ hours?/)[0]} early, as the calendar says.` : ["From the district's ", ext(b.K.times_source.url, b.K.times_source.label), "."])] : null
  ].flat().filter(Boolean);
}

export function renderWinterBreak(D) {
  const all = winterBreaks(D), now = new Date(), d = ymd(now);
  const yr = all[0].off.slice(0, 4);
  const soon = all.filter((b) => b.early && b.early.date >= d);
  fill(document.getElementById("winterbreak-body"),
    soon.length ? h("section", { class: "card wb-early" },
      h("h3", {}, soon.every((b) => b.early.date === d) ? "🔔 Early dismissal today" : "🔔 Early dismissal"),
      soon.flatMap((b) => dismissal(b, earlyTimes(b.K), "h4", `${b.K.name} · ${b.early.date === d ? "today" : day(b.early.date, { weekday: "long", month: "short", day: "numeric" })}`))) : null,
    h("section", { class: "card wb-hero" },
      h("div", { class: "bb-next-label" }, `Winter break ${yr}–${+yr + 1}`),
      h("ul", { class: "wb-summary", role: "list" }, all.map((b) => h("li", { style: `--wb: ${b.K.color}` },
        h("b", {}, short(b.K)), h("span", {}, `Last day ${day(b.last)}${b.early ? " (early dismissal)" : ""} · out ${outSpan(b, { month: "short", day: "numeric" })} · back ${day(b.back, { weekday: "long", month: "short", day: "numeric" })}`)))),
      // the kids out in the snow here too, along the bottom of the summary (Dec. 14, 2026)
      Object.assign(snowScene(), { className: "wb-scene wb-scene-win" })),
    all.map((b) => {
      const st = status(b, now), times = earlyTimes(b.K);
      return h("section", { class: "card wb-card", style: `--wb: ${b.K.color}` },
        h("h3", {}, b.K.name), h("p", { class: `wb-status ${st.state}` }, st.text),
        h("h4", {}, "The last week"),
        h("ul", { class: "kcs-list big", role: "list" },
          [...(b.early ? [b.early] : []), ...b.week].sort((x, y) => x.date.localeCompare(y.date)).map((e) => h("li", { class: `kcs-row k-${e.kind}${(e.end || e.date) < d ? " past" : ""}` }, h("b", {}, e.end ? span(e) : day(e.date)), h("span", {}, e.title)))),
        b.early && b.K.early_release ? h("p", { class: "tile-meta" }, `${earlyText(b)}.`) : null,
        soon.includes(b) ? null : dismissal(b, times, "h4"),
        h("h4", {}, `Out of school: ${outSpan(b, { weekday: "short", month: "long", day: "numeric" })}`),
        h("p", { class: "tile-meta" }, `${daysOut(b)} days with the weekends, ${day(add(b.last, 1), { weekday: "short", month: "short", day: "numeric" })} through ${day(add(b.back, -1), { weekday: "short", month: "short", day: "numeric" })}. On the calendar:`),
        h("ul", { class: "kcs-list big", role: "list" }, b.pieces.map((e) => h("li", { class: `kcs-row k-${e.kind}` }, h("b", {}, span(e)),
          h("span", {}, `${e.title}${e.kind === "workday" ? " (no school for students)" : ""}`)))),
        h("h4", {}, "Back to school"),
        h("p", { class: "wb-back-big" }, day(b.back, { weekday: "long", month: "long", day: "numeric", year: "numeric" })),
        h("div", { class: "gem-actions" }, ext(b.K.calendar_pdf, `📅 ${b.K.year} calendar (PDF) ↗`, "pill-btn"), h("a", { class: "pill-btn", href: `#${b.K.id}` }, `${short(b.K)} calendar widget`)));
    }),
    h("p", { class: "note" }, "From each district's own ", all.flatMap((b, i) => [i ? (i === all.length - 1 ? " and " : ", ") : null, ext(b.K.calendar_pdf, `${b.K.year} ${b.K.calendar_title} (${short(b.K)})`)]),
      ". The days out are the weekdays without school for students between the last day and the first day back (holidays, breaks, annual leave and teacher workdays). Weather closings and make-up days aren't included: check the district's announcements."));
}
