// Kannapolis Time: a clock drawn as the sundial in Veterans Park downtown, seen from overhead (Brad, Dec. 19,
// 2026: "a clock widget that looks like the sundial and shows the current time as a shadow … like an overhead view").
// The shadow points to the clock time on the dial's hour lines (laid out as the real one's are); it grows long and pale as the sun gets low,
// and after dark it's only a ghost. Where the sun actually is comes from the date and the park's coordinates (the
// standard low-precision solar formulas, accurate to about a minute), so sunrise, sunset and what the real sundial
// would read are computed here, with nothing to fetch. The few facts about the sundial are in data/manual/sundial.json.
import { h, fill, cardNow, CARD } from "../ui.js";

const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, kids = []) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };
const RAD = Math.PI / 180;
const ROMAN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
/** Like the real one, a horizontal sundial: its hour lines run from IIII in the morning to VIII in the evening, noon at
 *  the back (the top, from overhead), bunched near noon and spreading toward evening as the latitude sets them (the
 *  dial formula: tan(angle) = sin(latitude) x tan(15° per hour from noon)). The front, from 8 PM round to 4 AM, has
 *  no lines, so at night the shadow reads the numerals as a 12-hour clock (see refresh). Morning is on the left and afternoon on the right, as a shadow falls. */
const FIRST = 4, LAST = 20;
const lineAngle = (hours, lat) => { const H = (hours - 12) * 15 * RAD; return Math.atan2(Math.sin(lat * RAD) * Math.sin(H), Math.cos(H)) / RAD; };
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

/** The sun at a moment, seen from (lat, lon): altitude in degrees, and the equation of time in minutes. */
export function sunAt(date, lat, lon) {
  const d = date.getTime() / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD, dec = Math.asin(Math.sin(e) * Math.sin(L));
  const eot = ((((q - ra) % 360) + 540) % 360 - 180) * 4;
  const gmst = 18.697374558 + 24.06570982441908 * d, ha = ((gmst * 15 + lon - ra) % 360) * RAD;
  const alt = Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(ha)) / RAD;
  return { alt, eot };
}

/** Kannapolis Time is Kannapolis's clock (Eastern), whatever time zone the visitor's browser is in (Brad, Dec. 19,
 *  2026: "ensure the time is actually kannapolis time and not the users browser time"). */
const TZ = "America/New_York";
const ktParts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit" });
/** The hour, minute and second on Kannapolis's clock. */
export function kt(d) {
  const p = Object.fromEntries(ktParts.formatToParts(d).map((x) => [x.type, +x.value]));
  return { h: p.hour % 24, m: p.minute, s: p.second };
}
/** Midnight in Kannapolis on the day of `d`, and a given Kannapolis hour that day. */
const ktMidnight = (d) => { const { h: hh, m, s: ss } = kt(d); return new Date(d.getTime() - ((hh * 60 + m) * 60 + ss) * 1000 - d.getMilliseconds()); };
const ktAt = (d, hour) => { const t = new Date(ktMidnight(d).getTime() + hour * 36e5); return new Date(t.getTime() - (kt(t).h - hour) * 36e5); };

/** Sunrise, sunset and solar noon on the day of `now`, to the minute (the sun's upper edge, with refraction: -0.833°). */
export function sunDay(now, lat, lon) {
  const day = ktMidnight(now);
  let rise = null, set = null, noon = null, top = -90, prev = sunAt(day, lat, lon).alt;
  for (let m = 1; m <= 1440; m++) {
    const t = new Date(day.getTime() + m * 6e4), a = sunAt(t, lat, lon).alt;
    if (prev < -0.833 && a >= -0.833) rise = t;
    if (prev >= -0.833 && a < -0.833) set = t;
    if (a > top) { top = a; noon = t; }
    prev = a;
  }
  return { rise, set, noon, top };
}

const clock = (d, o = {}) => d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", ...o });
/** What the real sundial reads: apparent solar time at the park. */
export function sunTime(now, S) {
  const { eot } = sunAt(now, S.lat, S.lon);
  const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
  const m = (((utcMin + S.lon * 4 + eot) % 1440) + 1440) % 1440;
  const k = kt(now), local = k.h * 60 + k.m + k.s / 60;
  let behind = local - m; if (behind > 720) behind -= 1440; if (behind < -720) behind += 1440;
  return { hours: Math.floor(m / 60), minutes: Math.floor(m % 60), behind: Math.round(behind) };
}

/** The dial, from overhead: the brick ring, the granite face and its dark band, the inner circle, the hour lines
 *  and numerals (turned to read right side up), the shadow and the blade. */
function dial(S, now, size) {
  const id = `sd${Math.random().toString(36).slice(2, 8)}`;
  const kids = [
    svg("defs", {}, [
      svg("filter", { id: `${id}g`, x: "-10%", y: "-10%", width: "120%", height: "120%" }, [
        svg("feTurbulence", { type: "fractalNoise", baseFrequency: "1.4", numOctaves: "2", seed: "7", result: "n" }),
        svg("feColorMatrix", { in: "n", type: "matrix", values: "0 0 0 0 0.25  0 0 0 0 0.23  0 0 0 0 0.21  0 0 0 0.9 -0.35", result: "s" }),
        svg("feComposite", { in: "s", in2: "SourceGraphic", operator: "in", result: "s2" }),
        svg("feMerge", {}, [svg("feMergeNode", { in: "SourceGraphic" }), svg("feMergeNode", { in: "s2" })])]),
      svg("filter", { id: `${id}b`, x: "-50%", y: "-10%", width: "200%", height: "120%" }, [svg("feGaussianBlur", { stdDeviation: "1.2" })]),
      svg("linearGradient", { id: `${id}k`, x1: "0", y1: "0", x2: "1", y2: "0" }, [svg("stop", { offset: "0", "stop-color": "#f4f1ec" }), svg("stop", { offset: ".5", "stop-color": "#f4f1ec" }), svg("stop", { offset: ".5", "stop-color": "#bdb7ad" }), svg("stop", { offset: "1", "stop-color": "#a39d93" })])]),
    svg("circle", { r: 119, class: "sd-brick" }),
    ...Array.from({ length: 60 }, (_, i) => { const a = i * 6 * RAD; return svg("line", { x1: Math.sin(a) * 105, y1: -Math.cos(a) * 105, x2: Math.sin(a) * 119, y2: -Math.cos(a) * 119, class: "sd-mortar" }); }),
    svg("circle", { r: 112, class: "sd-mortar-ring" }),
    svg("circle", { r: 105, class: "sd-rim" }),
    svg("circle", { r: 100, class: "sd-face", filter: `url(#${id}g)` }),
    svg("circle", { r: 93, class: "sd-band" }),
    svg("circle", { r: 30, class: "sd-inner" }),
    ...Array.from({ length: LAST - FIRST + 1 }, (_, i) => { const a = lineAngle(FIRST + i, S.lat) * RAD; return svg("line", { x1: Math.sin(a) * 33, y1: -Math.cos(a) * 33, x2: Math.sin(a) * 69, y2: -Math.cos(a) * 69, class: "sd-hour" }); }),
    ...Array.from({ length: LAST - FIRST }, (_, i) => { const a = lineAngle(FIRST + i + 0.5, S.lat) * RAD; return svg("line", { x1: Math.sin(a) * 61, y1: -Math.cos(a) * 61, x2: Math.sin(a) * 69, y2: -Math.cos(a) * 69, class: "sd-half" }); }),
    // the numerals stand along the ring with their tops toward the rim, as on the stone (so the evening and early-morning ones read upside down from the front)
    // tall and narrow, like the stone's: each squeezed to the room between its neighbors (bunched near noon)
    ...Array.from({ length: LAST - FIRST + 1 }, (_, i) => { const hr = FIRST + i, a = lineAngle(hr, S.lat), n = ROMAN[hr % 12];
      const gap = Math.min(...[hr - 1, hr + 1].filter((x) => x >= FIRST && x <= LAST).map((x) => Math.abs(lineAngle(x, S.lat) - a)));
      const natural = [...n].reduce((w, c) => w + (c === "I" ? 3.4 : 7.4), 0), room = gap * RAD * 81 * 0.82;
      return svg("text", { class: "sd-num", transform: `rotate(${a.toFixed(2)}) translate(0 -81)`, "text-anchor": "middle", "dominant-baseline": "middle",
        textLength: Math.min(natural, room).toFixed(1), lengthAdjust: "spacingAndGlyphs" }, [n]); }),
    // the name cut into the blank front of the dial, in Roman capitals like a monument's, with a pale lower edge so it
    // reads as carved (Brad, Dec. 19, 2026: "write Kannapolis Time in old fashioned, but legible font")
    ...[["KANNAPOLIS", 62, 84, 11], ["TIME", 78, 36, 10]].flatMap(([t, y, w, size]) => [
      svg("text", { class: "sd-name sd-name-lit", x: 0, y: y + 0.6, "font-size": size, textLength: w, lengthAdjust: "spacing", "text-anchor": "middle" }, [t]),
      svg("text", { class: "sd-name", x: 0, y, "font-size": size, textLength: w, lengthAdjust: "spacing", "text-anchor": "middle" }, [t])]),
    svg("line", { x1: -14, x2: 14, y1: 68.5, y2: 68.5, class: "sd-name-rule" }),
    svg("g", { class: "sd-shadow", "data-sd": "shadow" }, [svg("polygon", { points: "-3.2,2 3.2,2 0.9,-80 -0.9,-80", filter: `url(#${id}b)`, "data-sd": "wedge" })]),
    svg("polygon", { points: "-2.6,5 2.6,5 0,-40", fill: `url(#${id}k)`, class: "sd-blade" })];
  const el = h("div", { class: `sd-dial sd-live ${size}`, role: "img" });
  el.append(svg("svg", { viewBox: "-120 -120 240 240", "aria-hidden": "true" }, kids));
  el.sd = S; refresh(el, now);
  return el;
}

/** Point the shadow at the time; its length and darkness follow the sun's height, and after dark it's faint. */
function refresh(el, now = cardNow()) {
  const S = el.sd, { alt } = sunAt(now, S.lat, S.lon);
  // the clock's time on the dial's own hour lines, read as a 12-hour clock: the stone's lines run from IIII in the
  // morning to VIII in the evening, so after 8 PM the shadow falls on the morning numerals (9:30 PM halfway from IX to
  // X) and after midnight on the afternoon ones (1 AM on I)
  const k = kt(now); let hr = k.h + k.m / 60 + k.s / 3600;
  if (hr > LAST) hr -= 12; else if (hr < FIRST) hr += 12;
  const angle = lineAngle(hr, S.lat);
  const up = alt > -0.833, len = up ? Math.max(30, Math.min(90, 40 / Math.tan(Math.max(alt, 2) * RAD))) : 82;
  const dark = up ? 0.55 + 0.3 * Math.min(1, alt / 35) : 0.42; // after dark still readable, a little paler
  el.querySelector('[data-sd="shadow"]').setAttribute("transform", `rotate(${angle.toFixed(2)})`);
  const w = el.querySelector('[data-sd="wedge"]');
  w.setAttribute("points", `-3.2,2 3.2,2 ${(0.6 + len / 90).toFixed(2)},${-len.toFixed(1)} ${(-0.6 - len / 90).toFixed(2)},${-len.toFixed(1)}`);
  w.setAttribute("fill", `rgb(28 22 16 / ${dark.toFixed(2)})`);
  el.setAttribute("aria-label", `Kannapolis Time: the Veterans Park sundial, its shadow pointing to ${clock(now)}${up ? "" : " (after dark)"}`);
  if (!CARD) for (const t of document.querySelectorAll("[data-sd-time]")) t.textContent = clock(now);
}
if (!CARD && typeof window !== "undefined") setInterval(() => { for (const el of document.querySelectorAll(".sd-live")) if (el.isConnected) refresh(el); }, 20000);

const timeBig = (now) => h("div", { class: "sd-time", "data-sd-time": "" }, clock(now));

/** The share picture shows the dial on a sunny afternoon (3 PM that day), not the hour the picture happens to be taken. */
const tileNow = () => { const d = cardNow(); return CARD ? ktAt(d, 15) : d; };

/** The tile is the sundial alone, filling it (Brad, Dec. 19, 2026: "remove descriptive text. make sundial take up
 *  whole widget"); the time is in its label for screen readers, and everything else is in the window. */
export function sundialTile(S, size) {
  return h("div", { class: "tile-body sd-full" }, dial(S, tileNow(), "full"));
}

export function renderSundial(S) {
  const now = new Date(), day = sunDay(now, S.lat, S.lon), st = sunTime(now, S), { alt } = sunAt(now, S.lat, S.lon);
  fill(document.getElementById("sundial-body"),
    h("section", { class: "card sd-hero" }, dial(S, now, "xl"),
      h("div", { class: "sd-side" }, h("div", { class: "bb-next-label" }, "The time, by the sundial's shadow"), timeBig(now),
        h("p", {}, alt > -0.833 ? `The sun is ${Math.round(alt)}° above the horizon, so the shadow is ${alt < 15 ? "long and pale" : alt < 30 ? "fairly long" : "short and dark"}.` : "The sun is down, so a real sundial would have no shadow at all; this one keeps the time anyway, faintly."),
        S.time_line && h("a", { class: "sd-call", href: `tel:${S.time_line.phone.replace(/\D/g, "")}` }, "📞 Call for the time and date ", h("span", {}, S.time_line.phone)),
        S.time_line && h("p", { class: "tile-meta" }, `The classic time line from ${S.time_line.provider}: a recorded voice tells the time and date. It's listed as "Time of Day Service" in `,
          h("a", { href: S.time_line.book.url, target: "_blank", rel: "noopener" }, `${S.time_line.book.label} ↗`), "."),
        h("p", { class: "tile-meta" }, S.where))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "The sun over downtown today"),
        h("ul", { class: "gem-prices", role: "list" },
          h("li", {}, h("span", {}, "Sunrise"), h("b", {}, clock(day.rise))),
          h("li", {}, h("span", {}, "Highest, at solar noon"), h("b", {}, `${clock(day.noon)} · ${Math.round(day.top)}°`)),
          h("li", {}, h("span", {}, "Sunset"), h("b", {}, clock(day.set)))),
        h("p", { class: "tile-meta" }, "Worked out from the date and the park's location, to about a minute.")),
      h("section", { class: "card" }, h("h3", {}, "Why a real sundial runs slow"),
        h("p", {}, "A sundial tells ", h("i", {}, "sun time"), `: noon is when the sun is highest. Today that's ${clock(day.noon)} by the clock, so the sundial in Veterans Park reads about `,
          h("b", {}, `${Math.abs(st.behind)} minutes ${st.behind >= 0 ? "behind" : "ahead of"}`), " your phone."),
        h("p", { class: "tile-meta" }, "Two reasons: Kannapolis sits west of the line the Eastern time zone is set by, and the earth's tilted, oval orbit makes sun time drift through the year, up to about a quarter hour either way. This widget's shadow follows Kannapolis's clock instead."))),
    h("section", { class: "card" }, h("h3", {}, "The sundial"),
      h("p", {}, S.about),
      h("p", { class: "tile-meta" }, ...S.sources.flatMap((s, i) => [i ? " · " : "Sources: ", ext(s.url, s.label)]))),
    h("p", { class: "note" }, "Drawn by hand from photos of the sundial: the face, its hour lines and numerals, the dark band and the brick around it. The hour lines are set as a real sundial's are for Kannapolis's latitude, from IIII in the morning to VIII in the evening, and the shadow points to the clock's time on them. The real dial has no lines from 8 PM to 4 AM, so at night the shadow reads its numerals as a 12-hour clock: 9:30 PM falls halfway from IX to X."));
}
