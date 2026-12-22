// The North Carolina Music Hall of Fame, in Kannapolis (Brad, Dec. 14, 2026: Entertainment, a chapter of its own after
// Hometown Music). Whether the museum is open now (its split weekday hours, closed on federal holidays), the visiting
// details, a map of North Carolina with a dot at every inductee's hometown (click a name and the map flies there), the
// inductees from right around Kannapolis, the newest class, events and news. The inductees, photos, years, events and
// news: etl/build_ncmhof.py, daily, from the Hall's site; the hometowns and visiting details hand-kept, from the Hall's
// own bios and pages (data/manual/ncmhof.json).
import { h, fill } from "../ui.js";
import { openWindow } from "../os.js";
import { makeMap, maplibregl } from "../maps.js";
import { playBtn, video } from "./marlowe.js";

// Apple's 30-second previews (Brad, Dec. 14, 2026: "tastefully integrate apple music previews"): a small ▶ beside an
// inductee's name wherever names are listed, the song named in the map's popups, with a link to Apple Music.
const play = (p) => (p?.song?.preview ? playBtn({ title: `${p.song.title} by ${p.song.artist}`, preview: p.song.preview }) : h("span", { class: "nh-noplay", "aria-hidden": "true" }));
const songLine = (p) => p.song ? h("span", { class: "nh-song" }, playBtn({ title: `${p.song.title} by ${p.song.artist}`, preview: p.song.preview }),
  h("span", {}, `“${p.song.title}”`, norm(p.song.artist) !== norm(p.name) ? h("small", {}, ` ${p.song.artist}`) : null, p.song.year ? h("small", {}, ` · ${p.song.year}`) : null)) : null;
const norm = (s) => (s || "").toLowerCase().replace(/^the /, "").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls, onclick: (ev) => ev.stopPropagation() }, label);
const ymd = (d) => d.toLocaleDateString("en-CA");
const nth = (y, m, wd, n) => { const d = new Date(y, m, 1); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
const last = (y, m, wd) => { const d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() - wd + 7) % 7)); return d; };
const observed = (d) => { const x = new Date(d); if (x.getDay() === 6) x.setDate(x.getDate() - 1); if (x.getDay() === 0) x.setDate(x.getDate() + 1); return x; };

/** The eleven federal holidays (as observed: a Saturday one on Friday, a Sunday one on Monday), { "YYYY-MM-DD": name }. */
export function federalHolidays(y) {
  const list = [[new Date(y, 0, 1), "New Year's Day"], [nth(y, 0, 1, 3), "Martin Luther King Jr. Day"], [nth(y, 1, 1, 3), "Presidents' Day"],
    [last(y, 4, 1), "Memorial Day"], [new Date(y, 5, 19), "Juneteenth"], [new Date(y, 6, 4), "Independence Day"], [nth(y, 8, 1, 1), "Labor Day"],
    [nth(y, 9, 1, 2), "Columbus Day"], [new Date(y, 10, 11), "Veterans Day"], [nth(y, 10, 4, 4), "Thanksgiving"], [new Date(y, 11, 25), "Christmas Day"]];
  return Object.fromEntries(list.map(([d, n]) => [ymd(observed(d)), n]));
}
const holidayOn = (d) => federalHolidays(d.getFullYear())[ymd(d)] || (d.getMonth() === 11 && d.getDate() === 31 ? federalHolidays(d.getFullYear() + 1)[ymd(d)] : null) || null;
const mins = (s) => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
const clock = (m) => { const hh = Math.floor(m / 60), mm = m % 60; return hh === 12 && !mm ? "noon" : `${((hh + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${hh < 12 ? "AM" : "PM"}`; };

/** Is the museum open? { open, text } — "Open now, until noon", "Closed for lunch, back at 1 PM", "Closed · opens Monday at 10 AM". */
export function hallStatus(N, now = new Date()) {
  const H = N.hours, t = now.getHours() * 60 + now.getMinutes(), hol = holidayOn(now), openDay = (d) => H.days.includes(d.getDay()) && !holidayOn(d);
  if (openDay(now)) {
    for (const [a, b] of H.open) if (t >= mins(a) && t < mins(b)) return { open: true, text: `Open now, until ${clock(mins(b))}` };
    const next = H.open.find(([a]) => mins(a) > t);
    if (next && t >= mins(H.open[0][0])) return { open: false, text: `Closed for lunch, back at ${clock(mins(next[0]))}` };
    if (next) return { open: false, text: `Opens today at ${clock(mins(next[0]))}` };
  }
  for (let i = 1; i < 10; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i);
    if (!openDay(d)) continue;
    const when = i === 1 ? "tomorrow" : d.toLocaleDateString("en-US", { weekday: "long" });
    return { open: false, text: `${hol ? `Closed today, ${hol}` : "Closed now"} · opens ${when} at ${clock(mins(H.open[0][0]))}` };
  }
  return { open: false, text: "Closed" };
}
const statusLine = (st) => h("div", { class: "lib-status tr-status nh-status" }, h("span", {}, h("i", { class: st.open ? "on" : "off", "aria-hidden": "true" }), st.text));

const km = ([a, b], [c, d]) => { const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const HOW = { born: "Born in", grew: "Grew up in", formed: "Formed in", from: "From", home: "Made a home in", college: "In college in", museum: "His museum is in", died: "Died in", listed: "From" };
/** Inductees born, raised or formed within 30 miles of the Hall, nearest first (Mike Curb's museum doesn't count). */
export function nearby(N) {
  return N.inductees.flatMap((p) => p.places.filter((x) => x.how !== "museum" && x.how !== "died").map((x) => ({ p, x, d: km(N.at, x.at) })))
    .filter((r) => r.d <= 48).sort((a, b) => a.d - b.d || a.p.name.localeCompare(b.p.name));
}
const spotPerson = (N) => N.spotlight && N.inductees.find((p) => p.slug === N.spotlight.slug);
/** Eddie Ray (Brad, Dec. 14, 2026: "we need to spotlight Eddie Ray"): Franklin-born record man, the Hall's first
 *  executive director, the namesake of its lifetime achievement award; died June 21, 2026. From the Hall's own pages. */
function spotlight(N) {
  const S = N.spotlight, p = spotPerson(N); if (!S) return null;
  return h("section", { class: "card nh-spot" },
    p?.photo ? h("figure", { class: "nh-spot-pic" }, h("img", { src: p.photo, alt: `${S.name}`, loading: "lazy" }), h("figcaption", {}, S.photo_credit)) : null,
    h("div", { class: "nh-spot-text" },
      h("div", { class: "bb-next-label" }, S.kicker), h("h3", {}, S.name, h("small", {}, ` ${S.dates}`)),
      h("p", { class: "nh-spot-lead" }, S.lead),
      S.song ? h("div", { class: "nh-song nh-spot-song" }, playBtn({ title: `${S.song.title} by ${S.song.artist}`, preview: S.song.preview }),
        h("span", {}, S.song_note || `“${S.song.title}”`, h("small", {}, ` · ${S.song.artist}`), S.song.url ? [" ", ext(S.song.url, "Apple Music ↗")] : null)) : null,
      h("ul", { class: "km-home", role: "list" }, S.facts.map((f) => h("li", {}, f))),
      h("p", { class: "nh-spot-award" }, "🏆 ", S.award.replace("George Clinton.", ""), h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); openWindow("clinton"); } }, "George Clinton ›")),
      h("p", { class: "tile-meta" }, p?.places?.length ? [h("button", { type: "button", class: "link-btn", onclick: () => { document.getElementById("ncmhof-map")?.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => document.querySelector(`.nh-name[data-slug="${S.slug}"]`)?.click(), 500); } }, `Franklin on the map ›`), " · "] : null,
        S.sources.flatMap((x, i) => [i ? " · " : null, ext(x.url, `${x.label} ↗`)]))));
}
/** Birthdays (Brad, Dec. 19, 2026): every dated person (born, from data/manual/ncmhof.json via the builder), soonest
 *  first from today: { p, name, born, on (this year's or next year's date), days, years, song, town }. A pair's entry
 *  (Lulu Belle & Scotty) names the one whose birthday it is. The song is theirs on Apple (the inductee's, or Eddie
 *  Ray's spotlight song). */
export function birthdays(N, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return N.inductees.flatMap((p) => (p.born || []).map((b) => {
    const [y, m, d] = b.born.split("-").map(Number);
    let on = new Date(today.getFullYear(), m - 1, d);
    if (on < today) on = new Date(today.getFullYear() + 1, m - 1, d);
    const song = p.song?.preview ? p.song : N.spotlight?.slug === p.slug && N.spotlight.song?.preview ? N.spotlight.song : null;
    const town = p.places.find((x) => x.how === "born")?.town?.replace(/ \(.*\)$/, "") || null;
    return { p, name: b.who || p.name, born: b.born, died: b.died || null, on, days: Math.round((on - today) / 864e5), years: on.getFullYear() - y, song, town, source: b.source };
  })).sort((a, b) => a.days - b.days || a.name.localeCompare(b.name));
}
/** Someone who has died (Brad, Dec. 19, 2026: "not apparent in the birthday card if someone has passed"): "1926–2026",
 *  "died June 21, 2026" (a year alone where that's all the source gives), "would have been 100". */
export const lifeSpan = (b) => (b.died ? `${b.born.slice(0, 4)}–${b.died.slice(0, 4)}` : null);
const diedOn = (b) => (b.died.length > 4 ? new Date(`${b.died}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : b.died);
const bdPlay = (b) => (b.song ? playBtn({ title: `${b.song.title} by ${b.song.artist}`, preview: b.song.preview }) : h("span", { class: "nh-noplay", "aria-hidden": "true" }));
const bdDate = (b, o = { month: "short", day: "numeric", year: "numeric" }) => new Date(`${b.born}T12:00`).toLocaleDateString("en-US", o);
/** The tile's birthday line: today's (🎂 Happy birthday), else the next one. */
function bdMini(N) {
  const all = birthdays(N), today = all.filter((b) => !b.days), next = today.length ? today : all.slice(0, 1);
  if (!next.length) return null;
  const yrs = (b) => lifeSpan(b) || `born ${b.born.slice(0, 4)}`;
  const when = (b) => (!b.days ? `${yrs(b)}${b.town ? ` · ${b.town}` : ""}` : `${b.days === 1 ? "Tomorrow" : b.on.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${yrs(b)}`);
  return h("div", { class: "nh-bd-mini" }, h("div", { class: "mini-head" }, today.length ? "🎂 Happy birthday" : "🎂 Next birthday"),
    h("ul", { class: "nh-near", role: "list" }, next.map((b) => h("li", { class: "nh-pl" }, bdPlay(b), h("span", { class: "nh-txt" }, h("b", {}, b.name), " ", h("small", {}, when(b)))))));
}
/** The window's Birthdays card: today's, big, with the photo; then the next six weeks. */
function bdCard(N) {
  const all = birthdays(N), today = all.filter((b) => !b.days), soon = all.filter((b) => b.days && b.days <= 42);
  return [h("h3", { class: "about-h", id: "ncmhof-birthdays" }, "Birthdays"),
    h("div", { class: "card nh-bd" },
      today.map((b) => h("div", { class: "nh-bd-today" }, b.p.photo ? h("img", { src: b.p.photo, alt: "", loading: "lazy" }) : null,
        h("div", {}, h("div", { class: "bb-next-label" }, b.died ? "🎂 Happy birthday · in memory" : "🎂 Happy birthday"), h("h4", {}, b.name, b.died ? h("small", { class: "nh-bd-span" }, ` ${lifeSpan(b)}`) : null),
          h("p", { class: "tile-meta" }, `Born ${bdDate(b, { month: "long", day: "numeric", year: "numeric" })}${b.town ? ` in ${b.town}` : ""}${b.died ? ` · died ${diedOn(b)} · would have been ${b.years} 🪽` : `: ${b.years} years ago today`}${b.p.year ? ` · inducted ${b.p.year}` : ""}`),
          b.song ? songLine({ name: b.p.name, song: b.song }) : null))),
      h("div", { class: "mini-head" }, today.length ? "Coming up" : "Coming up in the next six weeks"),
      h("ul", { class: "nh-near big nh-bd-list", role: "list" }, soon.map((b) => h("li", { class: "nh-pl" }, bdPlay(b),
        h("b", { class: "nh-bd-day" }, b.days === 1 ? "Tomorrow" : b.on.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })),
        h("span", {}, b.name, h("small", {}, ` · born ${b.born.slice(0, 4)}${b.town ? `, ${b.town}` : ""}${b.died ? ` · died ${b.died.slice(0, 4)}` : ""}${b.years % 25 === 0 ? ` · ${b.years} years` : ""}`))))),
      h("p", { class: "tile-meta" }, `${all.length} of the inductees' birthdays: from the Hall's own biographies, or Wikidata where the bio gives no date; deaths from the Hall, Wikidata (matched by birth date) or news reports. Bands and groups have none.`))];
}

const newest = (N) => { const y = Math.max(...N.inductees.map((p) => p.year || 0)); return { year: y, people: N.inductees.filter((p) => p.year === y) }; };

// A small map of North Carolina made of the inductees' hometowns, the Hall a star (for the tile and the share picture)
const BOX = { w: -84.45, e: -75.3, s: 33.7, n: 36.65 }, K = Math.cos((35.2 * Math.PI) / 180);
const xy = ([lat, lon], W) => [((lon - BOX.w) / (BOX.e - BOX.w)) * W, ((BOX.n - lat) / (BOX.n - BOX.s)) * (W * (BOX.n - BOX.s)) / ((BOX.e - BOX.w) * K)];
// Big-city labels for the small map (their places' centers, the Census Gazetteer)
const CITIES = [["Asheville", 35.57, -82.55, "middle"], ["Charlotte", 35.21, -80.83, "middle"], ["Greensboro", 36.09, -79.82, "middle"], ["Raleigh", 35.83, -78.64, "start"], ["Wilmington", 34.21, -77.89, "end"]];
function dotMap(N) {
  const W = 520, Ht = Math.round((W * (BOX.n - BOX.s)) / ((BOX.e - BOX.w) * K)), seen = new Map(), NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
  N.inductees.forEach((p) => p.places.forEach((x) => { const k = x.at.join(); seen.set(k, (seen.get(k) || 0) + 1); }));
  const svg = el("svg", { viewBox: `0 0 ${W} ${Ht}`, class: "nh-dots", role: "img", "aria-label": `Map of North Carolina: ${seen.size} inductee hometowns, the Hall in Kannapolis` });
  if (N.outline) svg.append(el("path", { class: "nh-state", d: `M${N.outline.map(([lon, lat]) => xy([lat, lon], W).map((v) => v.toFixed(1)).join(",")).join("L")}Z` }));
  for (const [k, n] of seen) { const [x, y] = xy(k.split(",").map(Number), W); svg.append(el("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: (3 + Math.min(n, 12) * 0.6).toFixed(1) })); }
  for (const [name, lat, lon, anchor] of CITIES) { const [x, y] = xy([lat, lon], W); svg.append(el("text", { x: x + (anchor === "start" ? 8 : anchor === "end" ? -8 : 0), y: y + (anchor === "middle" ? 19 : 4), class: "nh-city", "text-anchor": anchor }, name)); }
  const [hx, hy] = xy(N.at, W);
  svg.append(el("text", { x: hx, y: hy + 7, class: "nh-star" }, "★"), el("text", { x: hx + 2, y: hy - 12, class: "nh-city nh-home", "text-anchor": "middle" }, "Kannapolis"));
  return svg;
}

/** The Facebook picture on an inductee's birthday (Brad, Dec. 19, 2026): the share card (os.js cardMode draws the
 *  extra-large tile, share_shots.mjs shoots it each deploy, the file named for the day) becomes a birthday card:
 *  their photo, "Happy Birthday", the name, born when and where, the milestone, the song. Two on one day: both
 *  photos side by side. No "today" in it: the card is kept and reshared (fixedDates would make it a date). */
function birthdayCard(N, top, list) {
  const ord = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
  const pics = list.filter((b) => b.p.photo).slice(0, 2);
  return h("div", { class: "tile-body" }, top, h("div", { class: `nh-bd-card${pics.length > 1 ? " two" : ""}` },
    pics.length ? h("div", { class: "nh-bd-card-pics" }, pics.map((b) => h("img", { src: b.p.photo, alt: b.name }))) : null,
    h("div", { class: "nh-bd-card-text" },
      h("div", { class: "nh-bd-card-kick" }, "🎂 Happy Birthday", list.every((b) => b.died) ? h("span", { class: "nh-bd-card-mem" }, "In memory") : null),
      list.map((b) => h("div", { class: "nh-bd-card-who" }, h("div", { class: "nh-bd-card-name" }, b.name, b.died ? h("span", { class: "nh-bd-card-span" }, lifeSpan(b)) : null),
        h("div", { class: "nh-bd-card-born" }, b.died
          ? `Born ${bdDate(b, { month: "long", day: "numeric", year: "numeric" })}${b.town ? ` in ${b.town}` : ""} · died ${diedOn(b)} · would have been ${b.years} 🪽`
          : `Born ${bdDate(b, { month: "long", day: "numeric", year: "numeric" })}${b.town ? ` in ${b.town}` : ""} · ${ord(b.years)} birthday`),
        list.length === 1 && b.song ? h("div", { class: "nh-bd-card-song" }, "♪ ", `“${b.song.title.replace(/\s*\((Remaster(ed)?|.*Version)[^)]*\)/i, "")}”`, norm(b.song.artist) !== norm(b.name) ? ` · ${b.song.artist}` : "", b.song.year ? ` · ${b.song.year}` : "") : null)),
      h("div", { class: "nh-bd-card-foot" }, list.length === 1 && list[0].p.year ? `Inducted ${list[0].p.year} · ` : "", "NC Music Hall of Fame, right here in Kannapolis"))));
}

export function ncmhofTile(N, size, head) {
  if (size === "xl" && document.body.classList.contains("card-mode")) {
    const today = birthdays(N).filter((b) => !b.days);
    if (today.length) return birthdayCard(N, head("trophy", N.color, "NC Music Hall of Fame"), today);
  }
  const st = hallStatus(N), near = nearby(N), nw = newest(N), count = N.inductees.length;
  const top = head("trophy", N.color, "NC Music Hall of Fame");
  const lead = h("div", {}, h("div", { class: "bb-next-label" }, "Right here in Kannapolis"), h("div", { class: "km-title" }, "NC Music Hall of Fame"),
    statusLine(st), h("p", { class: "tile-meta" }, `${count} inductees · free admission`));
  const nearList = (n) => [h("div", { class: "mini-head" }, "From right around here"),
    h("ul", { class: "nh-near", role: "list" }, near.slice(0, n).map((r) => h("li", { class: "nh-pl" }, play(r.p), h("span", { class: "nh-txt" }, h("b", {}, r.p.name), " ", h("small", {}, `${r.x.town}${r.p.year ? ` · ${r.p.year}` : ""}`)))))];
  if (size === "s") return h("div", { class: "tile-body" }, top, lead);
  if (size === "m") return h("div", { class: "tile-body" }, top, lead, dotMap(N));
  const eddie = () => N.spotlight ? h("div", { class: "nh-spot-mini" }, h("div", { class: "nh-spot-row" }, spotPerson(N)?.photo ? h("img", { src: spotPerson(N).photo, alt: "" }) : null,
    h("div", {}, h("small", { class: "nh-kick" }, "In memory"), h("b", {}, N.spotlight.name), h("span", { class: "nh-yrs" }, "1926–2026"))),
    h("small", {}, "Franklin-born record man, the Hall's first director; the lifetime award in his name goes to George Clinton")) : null;
  // Large: the lead and Eddie Ray beside the birthday and the nearby inductees (fit.js trims the list to the room), the state map across the bottom
  if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "nh-l" },
    h("div", { class: "tile-split top" }, h("div", {}, lead, eddie()), h("div", {}, bdMini(N), ...nearList(10))),
    h("div", { class: "nh-mapwrap" }, dotMap(N))));
  return h("div", { class: "tile-body" }, top, h("div", { class: "km-xl nh-xl" },
    h("div", { class: "km-col nh-mapcol-t" }, h("div", { class: "nh-lead-row" }, h("div", { class: "bb-next-label" }, "Right here in Kannapolis · free admission"), statusLine(st)), h("div", { class: "nh-mapwrap" }, dotMap(N)),
      h("p", { class: "tile-meta nh-legend" }, `${count} inductees · every dot a hometown · ★ the Hall`)),
    h("div", { class: "km-col" }, ...nearList(10)),
    h("div", { class: "km-col" }, bdMini(N), h("div", { class: "mini-head" }, `The ${nw.year} class`),
      h("ul", { class: "nh-near", role: "list" }, nw.people.map((p) => h("li", { class: "nh-pl" }, play(p), h("span", { class: "nh-txt" }, h("b", {}, p.name), " ", h("small", {}, p.places[0]?.town || ""))))),
      eddie())));
}

export function renderNcmhof(N) {
  const st = hallStatus(N), near = nearby(N), nw = newest(N);
  const mapBox = h("div", { class: "map nh-map", id: "ncmhof-map", role: "region", "aria-label": "Map of North Carolina: inductees' hometowns" });
  const byPlace = new Map(); // "lat,lon" -> [{ p, x }]
  N.inductees.forEach((p) => p.places.forEach((x) => { const k = x.at.join(); if (!byPlace.has(k)) byPlace.set(k, []); byPlace.get(k).push({ p, x }); }));
  let map = null, popup = null;
  const card = (r, focus) => h("div", { class: `nh-pop${focus ? " focus" : ""}` }, r.p.photo ? h("img", { src: r.p.photo, alt: "", loading: "lazy" }) : null,
    h("div", {}, h("b", {}, r.p.name), h("small", {}, `${HOW[r.x.how] || "From"} ${r.x.town}${r.x.approx ? " (approx.)" : ""}${r.p.year ? ` · inducted ${r.p.year}` : ""}`),
      r.p.blurb ? h("span", {}, r.p.blurb) : null, songLine(r.p),
      h("span", { class: "nh-pop-links" }, ext(r.p.url, "The Hall's page ↗"), r.p.song?.url ? [" · ", ext(r.p.song.url, "Apple Music ↗")] : null, r.p.slug === "george-clinton" ? [" · ", h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); openWindow("clinton"); } }, "George Clinton ›")] : null)));
  const show = (key, who) => {
    if (!map) return;
    const at = key.split(",").map(Number), rows = byPlace.get(key) || [];
    rows.sort((a, b) => (a.p === who ? -1 : b.p === who ? 1 : 0));
    popup?.remove();
    // The dot sits near the map's bottom edge (see LIFT), so the window opens above it, centered, sized to the room left.
    const W = mapBox.clientWidth, H = mapBox.clientHeight;
    popup = new maplibregl.Popup({ offset: 10, maxWidth: `${Math.min(320, W - 24)}px`, anchor: "bottom" }).setLngLat([at[1], at[0]])
      .setDOMContent(h("div", { class: "nh-pops", style: `max-height:${Math.max(140, H - LIFT - 50)}px` },
        h("div", { class: "nh-town" }, `${rows[0]?.x.town.replace(/ \(.*\)$/, "")} · ${rows.length} inductee${rows.length > 1 ? "s" : ""}`), rows.map((r) => card(r, r.p === who)))).addTo(map);
  };
  const LIFT = 48; // px from the map's bottom edge to the dot when its window is open
  const centerOn = (at, zoom) => ({ center: [at[1], at[0]], offset: [0, mapBox.clientHeight / 2 - LIFT], ...(zoom ? { zoom } : {}) });
  const focus = (key) => { const at = key.split(",").map(Number); popup?.remove(); map.easeTo({ ...centerOn(at, Math.max(map.getZoom(), 7.2)), duration: 650 }); map.once("moveend", () => show(key)); };
  const go = (p) => {
    const x = p.places[0]; if (!x) return;
    if (window.matchMedia("(max-width: 720px)").matches) mapBox.scrollIntoView({ behavior: "smooth", block: "center" });
    popup?.remove();
    map?.flyTo({ ...centerOn(x.at, 9.5), speed: 1.4 });
    map?.once("moveend", () => show(x.at.join(), p));
  };
  const years = [...new Set(N.inductees.map((p) => p.year))].sort((a, b) => (b || 0) - (a || 0));
  const nameBtn = (p) => p.places.length ? h("button", { type: "button", class: "nh-name", "data-slug": p.slug || "", onclick: () => go(p) }, p.name, h("small", {}, p.places.map((x) => x.town.replace(/ \(.*\)$/, "")).join(" & ")))
    : h("span", { class: "nh-name off" }, p.name, h("small", {}, ext(p.url, "no NC town in the Hall's bio ↗")));

  fill(document.getElementById("ncmhof-body"),
    h("section", { class: "card el-hero nh-hero" },
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, "Right here in Kannapolis"), h("h3", {}, N.name), statusLine(st),
        h("p", {}, `${N.address} · `, h("a", { href: `tel:${N.phone.replace(/\D/g, "")}` }, N.phone)),
        h("p", { class: "tile-meta" }, "Monday–Friday, 10 AM to noon and 1 to 4 PM. ", N.hours.closed)),
      h("div", { class: "el-hero-actions" }, ext(N.map, "Directions ↗", "btn-primary"), ext(N.visit_url, "Visiting ↗", "pill-btn"), ext(N.site, "The Hall's site ↗", "pill-btn"))),
    h("div", { class: "card" }, h("ul", { class: "km-home", role: "list" }, N.visit.map((v) => h("li", {}, v)))),

    spotlight(N),

    bdCard(N),

    h("h3", { class: "about-h" }, "Their hometowns"),
    h("div", { class: "card nh-explore" }, h("div", { class: "nh-mapcol" }, mapBox, h("p", { class: "tile-meta" }, "Tap a dot, or a name, to see who's from there. ★ is the Hall.")),
      h("div", { class: "nh-list" }, years.map((y) => h("div", { class: "nh-year" }, h("div", { class: "mini-head" }, y ? `${y}` : "Year not listed"),
        h("div", { class: "nh-names" }, N.inductees.filter((p) => p.year === y).map(nameBtn)))))),

    h("h3", { class: "about-h" }, "From right around here"),
    h("div", { class: "card" }, h("ul", { class: "nh-near big", role: "list" }, near.map((r) => h("li", { class: "nh-pl" }, play(r.p), h("button", { type: "button", class: "nh-name", onclick: () => { document.getElementById("ncmhof-map")?.scrollIntoView({ behavior: "smooth", block: "center" }); go(r.p); } }, r.p.name),
      h("small", {}, `${HOW[r.x.how]} ${r.x.town}${r.p.year ? ` · inducted ${r.p.year}` : ""}`))))),

    h("h3", { class: "about-h" }, `The ${nw.year} class`),
    h("div", { class: "card" }, h("ul", { class: "nh-near big", role: "list" }, nw.people.map((p) => h("li", { class: "nh-pl" }, play(p), h("b", {}, p.name), h("small", {}, p.places[0]?.town || "")))),
      N.award_2026 ? h("p", { class: "tile-meta" }, `And the ${N.award_2026.award}: `, h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); openWindow("clinton"); } }, `${N.award_2026.name} ›`), ". ", ext(N.award_2026.url, "The Hall's announcement ↗")) : null),

    h("h3", { class: "about-h" }, "Events"),
    h("div", { class: "card" }, N.events?.length ? h("ul", { class: "nh-news", role: "list" }, N.events.map((e) => h("li", {}, h("b", {}, new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })), " ", ext(e.url, e.title), e.venue ? h("small", {}, ` · ${e.venue}${e.cost ? ` · ${e.cost}` : ""}`) : null)))
      : h("p", { class: "tile-meta" }, "Nothing on the Hall's calendar right now. ", ext(`${N.site}/events/`, "Its events page ↗"))),

    // Watch (Brad, Dec 21, 2026): the Hall's newest YouTube videos, a series in part order; tap to play here
    N.videos?.length ? [h("h3", { class: "about-h" }, "Watch"), h("div", { class: "card" }, h("div", { class: "km-videos" },
      [...N.videos].map((v, i) => ({ v, i, part: +(v.title.match(/PART\s+(\d+)/i)?.[1] || 0) }))
        .sort((a, b) => (a.v.date === b.v.date && a.part && b.part ? a.part - b.part : a.i - b.i)).slice(0, 8)
        .map(({ v }) => video({ ...v, title: v.title.replace(/\s*\|.*$/, "") }))),
      h("p", { class: "tile-meta" }, "From ", ext(N.youtube, "the Hall's YouTube channel ↗"), ". Also on KTV's Hometown Music, channel 9."))] : null,
    N.news?.length ? [h("h3", { class: "about-h" }, "News from the Hall"), h("div", { class: "card" }, h("ul", { class: "nh-news", role: "list" }, N.news.map((n) => h("li", {},
      h("b", {}, new Date(`${n.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })), " ", ext(n.url, n.title)))))] : null,

    h("p", { class: "note" }, "Inductees, photos, years, events and news from ", ext(N.site, "the Hall's site"), ", and videos from ", ext(N.youtube, "its YouTube channel"), ", read once a day; the 2024–2026 classes from its announcements until its site lists them. Each hometown is the North Carolina place the Hall's own biography gives (born, grew up, formed, or lived there); dots for unincorporated communities sit at their county's center. Places: the Census Bureau's Gazetteer. ▶ plays a 30-second preview from Apple Music, for the inductees whose recordings we could confirm on Apple are theirs (not a same-name artist), each a song picked by hand; others have none. Visiting details: ",
      N.visit_sources.flatMap((s, i) => [i ? "; " : null, ext(s.url, s.label)]), "."));

  const feats = [...byPlace].map(([k, rows]) => { const [lat, lon] = k.split(",").map(Number); return { type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { key: k, n: rows.length } }; });
  makeMap(mapBox, { bounds: [[BOX.w, BOX.s], [BOX.e, BOX.n]] }).then((m) => {
    map = m; mapBox.__map = m; // (the map, for testing its clicks)
    m.addSource("nh", { type: "geojson", data: { type: "FeatureCollection", features: feats } });
    m.addLayer({ id: "nh-dots", type: "circle", source: "nh", paint: { "circle-radius": ["+", 4, ["*", 1.1, ["min", ["get", "n"], 12]]], "circle-color": N.color, "circle-opacity": 0.8, "circle-stroke-color": "#fff", "circle-stroke-width": 1.2 } });
    m.on("click", "nh-dots", (ev) => focus(ev.features[0].properties.key));
    m.on("mouseenter", "nh-dots", () => { m.getCanvas().style.cursor = "pointer"; });
    m.on("mouseleave", "nh-dots", () => { m.getCanvas().style.cursor = ""; });
    new maplibregl.Marker({ element: h("div", { class: "nh-hall", title: "The NC Music Hall of Fame, Kannapolis" }, "★") }).setLngLat([N.at[1], N.at[0]]).addTo(m);
  });
}
