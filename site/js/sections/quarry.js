// Kannapolis Quarry (Dec. 19, 2026: "build it as a News widget"): the Dec. 17 Kannapolis Quarry blast, caught on the
// public seismometer in Gilead, 42 miles away (the first shake, the second shake, the boom through the air), and
// confirmed by Martin Marietta. A one-time story, told for neighbors and excited about the science.
// Data: data/manual/quarry.json (etl/build_quarry.py), the recordings reduced once from EarthScope's archive.
// The charts are drawn here from those numbers (SVG), so they follow the light and dark themes.
import { h, fill } from "../ui.js";
import { makeMap, maplibregl } from "../maps.js";

const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, kids = []) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls, onclick: (ev) => ev.stopPropagation() }, label);

/** "2:39:46 p.m." for seconds after the blast. */
export function clockAt(Q, s, secs = true) {
  const t = new Date(new Date(Q.blast).getTime() + Math.round(s) * 1000);
  const hh = t.getHours() % 12 || 12, mm = String(t.getMinutes()).padStart(2, "0"), ss = String(t.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}${secs ? `:${ss}` : ""}`;
}
// the shaded windows: when each wave should arrive at Gilead from a 2:39:35 blast (6.2 km/s, 3.6 km/s, sound)
const BANDS = { p: [10.5, 18], s: [18.5, 26], air: [198, 206] };
const LABEL = { p: "First shake", s: "Second shake", air: "The boom" };

/** One recording as an SVG: a min/max band (ground, air: six minutes) or a line (the close-up), with shaded windows.
 *  from/to: seconds after the blast shown; bands: which windows to shade; hover: a crosshair that reads the time. */
function trace(Q, which, { from, to, bands = [], ticks = [], tickSecs = false, height = 90, hover = true, label = "" } = {}) {
  const W = 600, H = height, mid = H / 2, amp = H / 2 - 3, x = (s) => ((s - from) / (to - from)) * W;
  const kids = [];
  for (const b of bands) { const [a, z] = BANDS[b]; if (z < from || a > to) continue;
    kids.push(svg("rect", { class: `qb-band qb-${b}`, x: x(Math.max(a, from)), y: 0, width: x(Math.min(z, to)) - x(Math.max(a, from)), height: H })); }
  if (which === "closeup") {
    const C = Q.wave.closeup, pts = [];
    C.values.forEach((v, i) => { const s = C.start + i * C.step; if (s >= from && s <= to) pts.push(`${x(s).toFixed(1)},${(mid - v * amp).toFixed(1)}`); });
    kids.push(svg("polyline", { class: "qb-line", points: pts.join(" ") }));
  } else {
    const E = Q.wave[which], top = [], bot = [];
    E.max.forEach((v, i) => { const s = E.start + (i + 0.5) * E.step; if (s < from || s > to) return;
      top.push(`${x(s).toFixed(1)},${(mid - v * amp).toFixed(1)}`); bot.unshift(`${x(s).toFixed(1)},${(mid - E.min[i] * amp).toFixed(1)}`); });
    kids.push(svg("polygon", { class: "qb-fill", points: [...top, ...bot].join(" ") }));
  }
  const pic = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", class: "qb-svg", "aria-hidden": "true" }, kids);
  const axis = ticks.length ? h("div", { class: "qb-ticks", "aria-hidden": "true" }, ticks.map((s) => h("span", { style: `left:${((s - from) / (to - from)) * 100}%` }, clockAt(Q, s, tickSecs)))) : null;
  const wrap = h("div", { class: "qb-trace", role: "img", "aria-label": label }, pic, axis);
  if (hover) { // a crosshair that says the time under your finger or pointer
    const line = h("div", { class: "qb-cross", hidden: "" }), tip = h("div", { class: "qb-tip", hidden: "" });
    wrap.append(line, tip);
    const move = (ev) => { const r = pic.getBoundingClientRect(), f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), s = from + f * (to - from);
      const near = Object.entries(BANDS).find(([b, [a, z]]) => bands.includes(b) && s >= a && s <= z);
      line.hidden = tip.hidden = false; line.style.left = tip.style.left = `${f * 100}%`;
      tip.classList.toggle("flip", f > 0.7);
      tip.textContent = `${clockAt(Q, s)} p.m.${near ? ` · ${LABEL[near[0]]}` : ""}`; };
    wrap.addEventListener("pointermove", move); wrap.addEventListener("pointerdown", move);
    wrap.addEventListener("pointerleave", () => { line.hidden = tip.hidden = true; });
  }
  return wrap;
}

const minuteTicks = (from, to) => { const out = []; for (let s = from; s <= to; s++) if ((35 + s) % 60 === 0) out.push(s); return out; };

/** The three panels: six minutes of ground, a 28-second close-up of the two shakes, six minutes of air. */
function chart(Q) {
  const key = (k, text) => h("span", { class: `qb-key qb-${k}` }, h("i", { "aria-hidden": "true" }), text);
  return h("figure", { class: "qb-chart" },
    h("figcaption", {}, h("b", {}, "What the Gilead seismometer recorded"), h("span", { class: "tile-meta" }, "Thursday, Dec. 17, 2026 · tap or point anywhere for the time")),
    h("div", { class: "qb-keys" }, key("p", "First shake (fast wave)"), key("s", "Second shake (slow wave)"), key("air", "The boom")),
    h("div", { class: "qb-panel" }, h("div", { class: "qb-ptitle" }, "The ground, six minutes"),
      trace(Q, "ground", { from: -60, to: 300, bands: ["p", "s"], ticks: minuteTicks(-60, 300), label: "Six minutes of ground motion at Gilead, with a small burst where the two shakes should arrive, about 2:39:46 and 2:39:54 PM" })),
    h("div", { class: "qb-panel" }, h("div", { class: "qb-ptitle" }, "The ground, zoomed in: 28 seconds"),
      trace(Q, "closeup", { from: 4, to: 32, bands: ["p", "s"], ticks: [5, 10, 15, 20, 25, 30], tickSecs: true, height: 120, label: "A 28-second close-up: the first shake from about 2:39:46 PM, the second about 8 seconds later" })),
    h("div", { class: "qb-panel" }, h("div", { class: "qb-ptitle" }, "The air, six minutes"),
      trace(Q, "air", { from: -60, to: 300, bands: ["air"], ticks: minuteTicks(-60, 300), label: "Six minutes of air pressure at Gilead, with a sharp boom at about 2:42:55 PM" })),
    h("p", { class: "qb-fine" }, "Each panel is scaled to its own biggest wiggle. Shading shows when each wave should arrive from a blast at 2:39:35 p.m. The big bursts about a minute after the blast showed up at no other station: something near Gilead, not the quarry."));
}

export function quarryTile(Q, size, head) {
  const title = h("div", { class: "km-title" }, size === "s" ? "Caught on a seismometer" : Q.headline);
  const done = h("p", { class: "qb-confirmed" }, "✓ Confirmed by Martin Marietta: ", h("b", {}, "about 2:39 p.m., Dec. 17"));
  // the close-up, never the six minutes: the bursts near Gilead a minute later would look bigger than the blast
  const mini = (h_) => trace(Q, "closeup", { from: 6, to: 30, bands: ["p", "s"], height: h_, hover: false, label: "The blast's two shakes on the Gilead seismometer" });
  const pt = (t) => h("div", { class: "qb-ptitle" }, t);
  if (size === "s") return h("div", { class: "tile-body" }, head("quake", Q.color, Q.name), title, h("p", { class: "tile-meta" }, "Thursday's blast, 42 miles away"));
  if (size === "m") return h("div", { class: "tile-body qb-tile" }, head("quake", Q.color, Q.name), title, mini(52), h("p", { class: "qb-confirmed" }, "✓ Confirmed by Martin Marietta"));
  const moments = h("ul", { class: "qb-mlist", role: "list" }, Q.moments.map((m) => h("li", {}, h("i", { class: `qb-dot qb-${m.kind}`, "aria-hidden": "true" }), h("b", {}, m.time), ` ${m.title}`)));
  if (size === "xl") return h("div", { class: "tile-body qb-tile" }, head("quake", Q.color, Q.name),
    h("div", { class: "tile-split top qb-xl" }, h("div", {}, title, h("p", { class: "tile-meta" }, Q.intro[0]), done, moments,
        h("blockquote", { class: "qb-quote qb-quote-s" }, h("p", {}, `“${Q.confirm}”`), h("cite", {}, "Martin Marietta, by email, Dec. 19, 2026"))),
      h("div", { class: "qb-xl-pics" }, pt("Gilead seismometer: the ground, 28 seconds"),
        trace(Q, "closeup", { from: 4, to: 32, bands: ["p", "s"], ticks: [5, 15, 25], tickSecs: true, height: 150, hover: false, label: "The two shakes, close up" }),
        pt("The air, six minutes"), trace(Q, "air", { from: -60, to: 300, bands: ["air"], ticks: minuteTicks(-60, 300), height: 80, hover: false, label: "The boom through the air" }))));
  return h("div", { class: "tile-body qb-tile" }, head("quake", Q.color, Q.name), title, mini(80), done, moments,
    h("blockquote", { class: "qb-quote qb-quote-s" }, h("p", {}, `“${Q.confirm}”`), h("cite", {}, "Martin Marietta, by email, Dec. 19, 2026")));
}

/** The News tab's front page (Dec. 19, 2026: "I expected the quarry blast to also show in News tab"): our own story,
 *  at the top of the right column for its first week, above the Crossword. */
export const QUARRY_FRONT_DAYS = 7;
export function quarryBox(Q, read) {
  return h("section", { class: "fp-box fp-puzzle qb-fp" }, h("h3", { class: "fp-section" }, "Dug Up Here"),
    h("button", { type: "button", class: "fp-puzzle-btn", onclick: read, "aria-label": `Read the story: ${Q.headline}` },
      h("div", { class: "fp-kicker" }, "Kannapolis Quarry"), h("span", { class: "fp-h4" }, Q.headline),
      trace(Q, "closeup", { from: 6, to: 30, bands: ["p", "s"], height: 56, hover: false, label: "The blast's two shakes on the Gilead seismometer" }),
      h("p", { class: "qb-confirmed small" }, "✓ Confirmed by Martin Marietta")),
    h("button", { type: "button", class: "fp-section-link", onclick: read }, "Read the story", " ›"));
}

const tel = (n) => `tel:${n.replace(/[^0-9]/g, "")}`;

/** The map: the quarry, and the six stations that were listening, each with a line back to the quarry. */
function stationMap(Q) {
  const box = h("div", { class: "map qb-map", id: "quarry-map", role: "region", "aria-roledescription": "map", "aria-label": "Map of the Kannapolis Quarry and the six seismometers, 42 to 61 miles away, in North and South Carolina" });
  const q = Q.quarry, all = [[q.lon, q.lat], ...Q.stations.map((s) => [s.lon, s.lat])];
  const lons = all.map((c) => c[0]), lats = all.map((c) => c[1]);
  const bounds = [[Math.min(...lons) - 0.05, Math.min(...lats) - 0.04], [Math.max(...lons) + 0.05, Math.max(...lats) + 0.04]];
  queueMicrotask(() => makeMap(box, { bounds }).then((map) => {
    // room at the sides for the station names (they sit beside their dots), and below for the map credit
    const narrow = box.clientWidth < 600; // phones: each name stacked over its miles, above its dot (below, for the one just under a neighbor)
    map.fitBounds(bounds, { padding: narrow ? { top: 48, bottom: 64, left: 44, right: 44 } : { top: 30, bottom: 50, left: 150, right: 150 }, animate: false });
    map.addSource("qb-rays", { type: "geojson", data: { type: "FeatureCollection", features: Q.stations.map((s) => ({ type: "Feature", properties: { seen: s.seen }, geometry: { type: "LineString", coordinates: [[q.lon, q.lat], [s.lon, s.lat]] } })) } });
    map.addLayer({ id: "qb-rays", type: "line", source: "qb-rays", paint: { "line-color": ["case", ["get", "seen"], "#2a78d6", "#898781"], "line-width": 2, "line-opacity": 0.8, "line-dasharray": [2, 1.6] } });
    for (const s of Q.stations) {
      const west = s.lon < q.lon; // labels point away from the quarry, so the western ones don't cover the eastern
      const down = narrow && s.code === "N4.V55A";
      const el = h("div", { class: `qb-pin${s.seen ? "" : " faint"}${narrow ? (down ? " stack down" : " stack") : west ? " west" : ""}` }, h("i", { "aria-hidden": "true" }),
        h("span", {}, h("b", {}, s.short || s.place), narrow ? h("br") : " ", `${Math.round(s.miles)} mi`));
      new maplibregl.Marker({ element: el, anchor: narrow ? (down ? "top" : "bottom") : west ? "right" : "left", offset: narrow ? [0, down ? -7 : 7] : [west ? 7 : -7, 0] }).setLngLat([s.lon, s.lat])
        .setPopup(new maplibregl.Popup({ offset: 12 }).setText(`${s.place} (${s.code}): ${s.miles.toFixed(0)} miles from the quarry. ${s.seen ? (s.air ? "Felt both shakes and heard the boom." : "Felt the shakes.") : "Too faint to pick out."}`)).addTo(map);
    }
    new maplibregl.Marker({ element: h("div", { class: "qb-pin quarry" }, h("img", { src: q.logo, alt: "" }), h("span", {}, h("b", {}, q.short))), anchor: "left", offset: [narrow ? -14 : -17, 0] })
      .setLngLat([q.lon, q.lat]).setPopup(new maplibregl.Popup({ offset: 14 }).setText(`${q.name}, ${q.address}. The blast: about 2:39 p.m., Dec. 17.`)).addTo(map);
  }));
  return box;
}

/** The quarry itself, from Martin Marietta's page: logo, address, hours, who to call, what it sells. */
function quarryCard(Q) {
  const q = Q.quarry;
  return h("section", { class: "card qb-facility" },
    h("div", { class: "qb-fac-head" }, h("img", { src: q.logo, alt: `${q.company} logo`, class: "qb-logo" }),
      h("div", {}, h("div", { class: "bb-next-label" }, "The quarry"), h("h3", {}, q.name), h("p", { class: "tile-meta" }, q.full_address))),
    h("div", { class: "qb-fac-grid" },
      h("div", {}, h("div", { class: "qb-ptitle" }, "Hours and phone"),
        h("p", {}, q.hours, h("br"), h("a", { href: tel(q.phone) }, q.phone)),
        h("div", { class: "qb-ptitle" }, "Contacts"),
        h("ul", { class: "qb-contacts", role: "list" }, q.contacts.map((c) => h("li", {}, h("small", {}, c.role), h("b", {}, c.name), " · ", h("a", { href: tel(c.phone) }, c.phone))))),
      h("div", {}, h("div", { class: "qb-ptitle" }, "What it sells"), h("p", { class: "tile-meta" }, q.products_intro),
        h("dl", { class: "qb-products" }, q.products.flatMap((g) => [h("dt", {}, g.group), h("dd", {}, g.items.join(" · "))])))),
    h("div", { class: "tr-actions qb-fac-actions" }, ext(q.directions, "Directions ↗", "pill-btn tr-btn"), ext(q.contact_url, "Contact the quarry ↗", "pill-btn tr-btn"), ext(q.url, "Their page ↗", "pill-btn tr-btn")));
}

export function renderQuarry(Q) {
  const M = (m) => h("li", { class: `qb-moment qb-${m.kind}` }, h("i", { class: `qb-dot qb-${m.kind}`, "aria-hidden": "true" }),
    h("div", {}, h("b", {}, `${m.time} ${m.title}.`), " ", m.text));
  const quote = (text) => h("blockquote", { class: "qb-quote" }, h("p", {}, `“${text}”`), h("cite", {}, "An explosives engineer with Martin Marietta, by email, Dec. 19, 2026"));
  fill(document.getElementById("quarry-body"),
    h("section", { class: "card qb-story" },
      h("div", { class: "bb-next-label" }, "News · Dec. 19, 2026"), h("h3", { class: "qb-head" }, Q.headline),
      Q.intro.map((p) => h("p", {}, p)),
      h("ul", { class: "qb-moments", role: "list" }, Q.moments.map(M)),
      chart(Q),
      h("p", {}, Q.after),
      h("p", {}, Q.confirm_intro), quote(Q.confirm), h("p", { class: "qb-yay" }, Q.confirm_after),
      h("p", {}, Q.schedule_intro), quote(Q.schedule),
      h("p", {}, Q.close),
      Q.quarry ? h("p", { class: "tile-meta" }, "The quarry: ", ext(Q.quarry.url, Q.quarry.name), `, ${Q.quarry.address}.`) : null),
    Q.quarry ? h("section", { class: "card" }, h("h3", {}, "Where the listening stations are"),
      h("p", { class: "tile-meta" }, "The quarry, and every seismometer that was recording that afternoon. Tap one for what it picked up."), stationMap(Q)) : null,
    h("section", { class: "card" }, h("h3", {}, "Every station that was listening"),
      h("p", { class: "tile-meta" }, "Farther away, later: each station's shakes should arrive a little later the farther it is from the quarry. Seconds after the blast:"),
      h("div", { class: "qb-table-wrap" }, h("table", { class: "qb-table" }, h("thead", {}, h("tr", {}, ["Station", "Miles", "First shake", "Second shake", "Picked up?"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, Q.stations.map((s) => h("tr", {}, h("td", {}, h("b", {}, s.place), h("small", {}, s.code)), h("td", {}, s.miles.toFixed(0)),
          h("td", {}, `+${Math.round(s.p)} s`), h("td", {}, `+${Math.round(s.s)} s`), h("td", {}, s.seen ? (s.air ? "Yes, and the boom" : "Yes") : "Too faint"))))))),
    Q.quarry ? quarryCard(Q) : null,
    h("p", { class: "note" }, "How we did it: the recordings are filtered (3–12 Hz for the ground, 1–8 Hz for the air) and processed with ObsPy. Expected arrival times use typical textbook speeds through rock (6.2 and 3.6 km per second) and the speed of sound, not speeds measured for this area."));
}
