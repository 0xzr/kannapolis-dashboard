// NCDOT Incidents: crashes, closures and roadwork in and around Kannapolis, from NCDOT's DriveNC events feed
// (data/generated/incidents.json, refreshed with every deploy: about every half hour while timer/refresh_timer.py runs).
import { h, fill } from "../ui.js";
import { makeMap, maplibregl } from "../maps.js";
import { tokens } from "../theme.js";

export const INCIDENTS_COLOR = "#d97706"; // NCDOT work-zone orange
export const KIND = {
  incident: { label: "Crash or incident", short: "Incident", color: "#dc2626", icon: "⚠" },
  closure: { label: "Road closure", short: "Closure", color: "#ea580c", icon: "⛔" },
  roadwork: { label: "Roadwork", short: "Roadwork", color: "#ca8a04", icon: "🚧" },
};
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

/** "vehicleCrash" → "Vehicle crash"; empty → the kind's label. */
export const subtypeLabel = (e) => {
  const s = (e.subtype || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return s ? s[0].toUpperCase() + s.slice(1) : KIND[e.kind].short;
};
const DIR = { Northbound: "NB", Southbound: "SB", Eastbound: "EB", Westbound: "WB" };
/** "I-85 NB" */
export const roadLabel = (e) => {
  // DriveNC sometimes puts the direction in the road name ("I-85 Northbound") and sometimes in DirectionOfTravel
  const road = (e.road || "").replace(/\b(North|South|East|West)bound\b/g, (m) => DIR[m]);
  const dir = DIR[e.direction] && !road.includes(DIR[e.direction]) ? DIR[e.direction] : "";
  return [road, dir].filter(Boolean).join(" ") || "Kannapolis area";
};

/** A short place from DriveNC's description: "Ramp to NC 152", "Mile marker 66", "Exit 58". */
export function place(e) {
  const d = e.description || "";
  const ramp = d.match(/\bramp\b[^.]*?\bto ([^.]+?)\./i);
  if (ramp) return `Ramp to ${ramp[1].trim()}`;
  const m = d.match(/\b(?:near|at) (mile marker|exit) (\d+)/i);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`;
  const at = d.match(/\bat ([A-Z][^.]{2,40}?)(?:\.| in )/);
  return at ? at[1].trim() : "";
}

const when = (iso) => (iso ? new Date(iso) : null);
const dayTime = (d, now) => {
  const same = d.toDateString() === now.toDateString();
  const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
  return same ? t : `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}, ${t}`;
};
/** "Since 2:10 PM" · "Until Fri, Dec 4, 4 PM" · "Mon, Nov 30, 9 AM – Fri, Dec 4, 4 PM" */
export function timeLabel(e, now = new Date(), { short = false } = {}) {
  const s = when(e.start), x = when(e.end);
  if (short && s && x && s > now && s.toDateString() !== x.toDateString()) { // "Nov 30 – Dec 4"
    const d = (v) => v.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${d(s)} – ${d(x)}`;
  }
  if (s && s > now) return x ? `${dayTime(s, now)} – ${dayTime(x, now)}` : `From ${dayTime(s, now)}`;
  if (x) return `Until ${dayTime(x, now)}`;
  return s ? `Since ${dayTime(s, now)}` : "";
}

/** Events still on: { now: [...], soon: [...] }, crashes first. Anything past its planned end is gone. */
export function sortEvents(inc, now = new Date()) {
  const live = (inc?.events || []).filter((e) => !e.end || new Date(e.end) >= now);
  return { now: live.filter((e) => !e.start || new Date(e.start) <= now), soon: live.filter((e) => e.start && new Date(e.start) > now) };
}

/** More than 2 hours since the last DriveNC check (deploys are about half an hour apart by day, hours apart overnight): don't claim "All clear". */
export const stale = (inc, now = new Date()) => !inc?.fetched || now - new Date(inc.fetched) > 2 * 3600e3;

/** The headline: { tone: "bad"|"warn"|"ok", text }. */
export function status(inc, now = new Date()) {
  if (stale(inc, now)) return { tone: "unknown", text: "No recent check of DriveNC" };
  const { now: on, soon } = sortEvents(inc, now);
  const n = (k) => on.filter((e) => e.kind === k).length;
  const plural = (c, w) => `${c} ${w}${c === 1 ? "" : "s"}`;
  const winter = activeConditions(inc, now), says = (c) => [c.overall, c.interstates, c.routes, c.secondary].join(" ");
  const snow = winter.find((c) => /covered|snow|impassable|closed|\bice\b/i.test(says(c))), icy = winter.find((c) => /icy|slush|patch/i.test(says(c)));
  if (!n("incident") && !n("closure") && snow) return { tone: "bad", text: `Snow and ice on ${snow.county} roads` };
  if (!n("incident") && !n("closure") && icy) return { tone: "warn", text: `Possible icy spots on ${icy.county} roads` };
  if (n("incident")) return { tone: "bad", text: `${plural(n("incident"), "incident")} now${on.find((e) => e.kind === "incident")?.road ? ` · ${roadLabel(on.find((e) => e.kind === "incident"))}` : ""}` };
  if (n("closure")) return { tone: "bad", text: `${plural(n("closure"), "road closure")} now` };
  if (n("roadwork")) return { tone: "warn", text: `${plural(n("roadwork"), "work zone")} now` };
  return { tone: "ok", text: soon.length ? "No crashes or closures" : "All clear" };
}

/** "Updated 3:15 PM" (or a date if it's old). */
export const updated = (inc, now = new Date()) => (inc?.fetched ? `Updated ${dayTime(new Date(inc.fetched), now)}` : "");

/** Miles between two points. */
const miles = (a1, o1, a2, o2) => {
  const r = Math.PI / 180, x = (o2 - o1) * r * Math.cos(((a1 + a2) / 2) * r), y = (a2 - a1) * r;
  return 3958.8 * Math.hypot(x, y);
};
const located = (e) => typeof e.lat === "number" && typeof e.lon === "number";
/** The camera nearest an event, if one is within a mile and a half: { cam, n (its number on the camera map), mi }. */
export function nearestCamera(e, inc) {
  if (!located(e)) return null;
  let best = null;
  (inc?.cameras || []).forEach((c, i) => {
    const mi = miles(e.lat, e.lon, c.lat, c.lon);
    if (mi <= 1.5 && (!best || mi < best.mi)) best = { cam: c, n: i + 1, mi };
  });
  return best;
}
/** Lit message signs within 5 miles of an I-85 event, nearest first (the signs are all on I-85: a sign there isn't
 *  about a street in town). */
export function signsNear(e, inc) {
  if (!located(e) || !/\b(I-?|Interstate\s*)85\b/i.test(`${e.road} ${e.description}`)) return [];
  return (inc?.signs || []).filter((m) => m.phases?.length).map((m) => ({ m, mi: miles(e.lat, e.lon, m.lat, m.lon) }))
    .filter((x) => x.mi <= 5).sort((a, b) => a.mi - b.mi).map((x) => x.m);
}
/** DriveNC's camera list searched for one camera's name, so a tap opens that camera's row with its live video
 *  (Dec. 22, 2026: the plain list is "daunting", hundreds of cameras); the plain list for an old copy without names. */
const camPage = (c, page) => c?.name
  ? `https://www.drivenc.gov/cctv?start=0&length=10&order%5Bi%5D=1&order%5Bdir%5D=asc&search=${encodeURIComponent(c.name)}` : page;
const near = (mi) => (mi < 0.15 ? "at the spot" : `${mi < 1 ? mi.toFixed(1) : Math.round(mi * 10) / 10} mi away`);

/** Under an event in the window: the nearest camera's current frame, any lit signs nearby, and DriveNC's page for it. */
function eventExtras(e, inc) {
  const cam = nearestCamera(e, inc), sg = signsNear(e, inc);
  const page = inc?.cameras_page || "https://www.drivenc.gov/cctv";
  return h("div", { class: "ic-extras" },
    cam || sg.length ? h("div", { class: "ic-ex-media" },
      cam ? h("figure", { class: "ic-cam ic-ex-cam" },
        h("a", { href: camPage(cam.cam, page), target: "_blank", rel: "noopener" },
          h("img", { src: `${cam.cam.img}?t=${Math.floor(Date.now() / 60e3)}`, alt: `NCDOT camera ${cam.n} near this ${KIND[e.kind].short.toLowerCase()}, ${cameraLabel(cam.cam)}`, loading: "lazy", decoding: "async", width: 1280, height: 720 }),
          h("span", { class: "ic-cam-n", "aria-hidden": "true" }, String(cam.n))),
        h("figcaption", {}, `Camera ${cam.n} · ${cameraLabel(cam.cam)} · ${near(cam.mi)}`)) : null,
      sg.map((m) => h("figure", { class: "led-fig ic-ex-sign" }, ledSign(m, { n: Math.max(...sg.map(signLongest)) }), h("figcaption", {}, `Sign · ${cameraLabel(m)}`)))) : null,
    e.detour_how?.length ? h("div", { class: "ic-detour" }, h("b", {}, "Detour: "), e.detour_how.join(" ")) : null,
    e.url ? ext(e.url, "Details on DriveNC ↗", "ic-ex-link") : null);
}

/** One event row: colored kind dot, what and where, when (and in the window, the camera, signs and link). */
export function row(e, { compact = false, now = new Date(), inc = null } = {}) {
  const k = KIND[e.kind];
  return h("li", { class: `ic-row ${e.kind}${compact ? " compact" : ""}` },
    h("i", { class: "ic-dot", style: { background: k.color }, "aria-hidden": "true" }),
    h("div", {},
      h("div", { class: "ic-what" }, h("b", {}, roadLabel(e)), " · ", subtypeLabel(e), compact && place(e) ? ` · ${place(e)}` : null, e.full_closure ? h("span", { class: "ic-tag" }, "All lanes closed") : null),
      compact ? null : h("div", { class: "ic-desc" }, e.description.replace(/\s*Id: \d+\.?$/, "")),
      h("div", { class: "tile-meta" }, [timeLabel(e, now, { short: compact }), compact || !e.lanes || e.description.toLowerCase().includes(e.lanes.toLowerCase()) ? null : e.lanes].filter(Boolean).join(" · ")),
      compact || !inc ? null : eventExtras(e, inc)));
}
export const list = (events, n, o) => h("ul", { class: "ic-list", role: "list" }, events.slice(0, n).map((e) => row(e, o)));

/** The base maps draw main roads faintly (Dec. 17, 2026: "major roads aren't marked clearly", then "I just
 *  want the ones in the possible affected area"): inside the box (I-85 exits 52 to 65 and the city), the interstate,
 *  US and NC routes and main streets are redrawn brighter and labeled ("I-85", "US 29", "Lane St"); roads outside it
 *  stay as the base map draws them. The base map's own road lines, cut to the box, once its tiles have loaded. */
export function areaRoads(map, bbox) {
  const t = tokens(), [la0, la1, lo0, lo1] = bbox, pad = 0.004;
  const inBox = ([x, y]) => x >= lo0 - pad && x <= lo1 + pad && y >= la0 - pad && y <= la1 + pad;
  const label = ["case",
    ["all", ["==", ["get", "network"], "us-interstate"], ["has", "ref"]], ["concat", "I-", ["get", "ref"]],
    ["all", ["==", ["get", "network"], "us-highway"], ["has", "ref"]], ["concat", "US ", ["get", "ref"]],
    ["all", ["==", ["get", "network"], "us-state"], ["has", "ref"]], ["concat", "NC ", ["get", "ref"]],
    ["coalesce", ["get", "name"], ""]];
  const draw = () => {
    let feats;
    const cls = ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary"], true, false];
    try {
      feats = [...map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation", filter: cls }).map((f) => [f, "line"]),
        ...map.querySourceFeatures("openmaptiles", { sourceLayer: "transportation_name", filter: cls }).map((f) => [f, "name"])];
    } catch { return; }
    const features = [];
    for (const [f, kind] of feats) {
      // plain copies: the tile features' own objects can't be sent to the map's worker
      const q = f.properties || {}, props = { kind, class: q.class, name: q.name ?? null, ref: q.ref ?? null, network: q.network ?? null };
      const g = f.geometry, lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
      for (const ln of lines) {
        let run = [];
        const push = () => { if (run.length > 1) features.push({ type: "Feature", properties: { ...props }, geometry: { type: "LineString", coordinates: run } }); run = []; };
        for (const pt of ln) { if (inBox(pt)) run.push([+pt[0], +pt[1]]); else push(); }
        push();
      }
    }
    const data = { type: "FeatureCollection", features };
    if (map.getSource("ic-area")) { map.getSource("ic-area").setData(data); return; }
    const before = map.getLayer("highway_name_other") ? "highway_name_other" : undefined;
    map.addSource("ic-area", { type: "geojson", data });
    map.addLayer({ id: "ic-area-minor", type: "line", source: "ic-area", filter: ["all", ["==", ["get", "kind"], "line"], ["match", ["get", "class"], ["primary", "secondary"], true, false]],
      layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": t.text2, "line-opacity": t.dark ? 0.75 : 0.65, "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.2, 13, 3] } }, before);
    map.addLayer({ id: "ic-area-major", type: "line", source: "ic-area", filter: ["all", ["==", ["get", "kind"], "line"], ["match", ["get", "class"], ["motorway", "trunk"], true, false]],
      layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": t.text, "line-opacity": 0.85, "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2, 13, 4.5] } }, before);
    map.addLayer({ id: "ic-area-labels", type: "symbol", source: "ic-area", filter: ["==", ["get", "kind"], "name"],
      layout: { "symbol-placement": "line", "text-field": label, "text-font": ["Noto Sans Bold"], "text-size": 12, "symbol-spacing": 220, "text-max-angle": 30 },
      paint: { "text-color": t.text, "text-halo-color": t.page || (t.dark ? "#111" : "#fff"), "text-halo-width": 1.6 } });
    if (map.getLayer("ic-i85")) map.moveLayer("ic-i85", "ic-area-labels"); // the camera map's I-85 highlight stays on top of the roads, under the names
  };
  map.once("idle", draw);
  map.on("moveend", () => map.once("idle", draw)); // zooming loads new tiles: cut them too
  // town names, brighter, on top (the base map's are dim)
  try {
    map.addLayer({ id: "ic-towns", type: "symbol", source: "openmaptiles", "source-layer": "place",
      filter: ["match", ["get", "class"], ["city", "town", "village"], true, false],
      layout: { "text-field": ["upcase", ["coalesce", ["get", "name:en"], ["get", "name"]]], "text-font": ["Noto Sans Bold"], "text-size": ["match", ["get", "class"], "village", 10.5, 12], "text-letter-spacing": 0.08 },
      paint: { "text-color": t.text2, "text-halo-color": t.page || (t.dark ? "#111" : "#fff"), "text-halo-width": 2 } });
  } catch { /* a base map without a place layer */ }
}

/** A map of the Kannapolis area with a pin per event (and its stretch of road, when DriveNC gives one). */
/** Each event's stretch of road lit in its color (red crash, orange closure, yellow roadwork), over a dark casing, and
 *  its detour, when NCDOT gives one, dashed in the accent color. */
export function eventLines(map, events) {
  const t = tokens();
  const feats = (k) => events.filter((e) => e[k]?.length > 1).map((e) => ({ type: "Feature", properties: { color: KIND[e.kind].color },
    geometry: { type: "LineString", coordinates: e[k] } }));
  const lines = feats("line"), detours = feats("detour");
  try {
    if (detours.length) {
      map.addSource("ic-detours", { type: "geojson", data: { type: "FeatureCollection", features: detours } });
      map.addLayer({ id: "ic-detours", type: "line", source: "ic-detours", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": t.accent, "line-width": 3.5, "line-dasharray": [1.5, 1.2], "line-opacity": 0.95 } });
    }
    if (lines.length) {
      map.addSource("ic-lines", { type: "geojson", data: { type: "FeatureCollection", features: lines } });
      map.addLayer({ id: "ic-lines-case", type: "line", source: "ic-lines", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": t.dark ? "#000" : "#fff", "line-width": 10, "line-opacity": 0.75 } });
      map.addLayer({ id: "ic-lines", type: "line", source: "ic-lines", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": 6 } });
    }
  } catch { /* the pins alone */ }
}

export function incidentMap(box, inc, events, { interactive = true } = {}) {
  const [la0, la1, lo0, lo1] = inc.bbox;
  makeMap(box, { interactive, attribution: interactive, bounds: [[lo0, la0], [lo1, la1]] }).then((map) => {
    if (typeof ResizeObserver === "function") new ResizeObserver(() => map.resize()).observe(box);
    map.resize();
    areaRoads(map, inc.bbox);
    eventLines(map, events);
    for (const e of events) {
      if (typeof e.lat !== "number" || typeof e.lon !== "number") continue;
      const el = h("div", { class: `ic-pin ${e.kind}`, style: { background: KIND[e.kind].color } }, KIND[e.kind].icon);
      const m = new maplibregl.Marker({ element: el }).setLngLat([e.lon, e.lat]);
      if (interactive) m.setPopup(new maplibregl.Popup({ offset: 14 }).setText(`${roadLabel(e)} · ${subtypeLabel(e)}: ${e.description.replace(/\s*Id: \d+\.?$/, "")}`));
      m.addTo(map);
    }
  });
}

/** Tile map: no zooming, so a tap opens the window. */
export function tileMap(inc, events, id) {
  const box = h("div", { class: "map ic-tilemap", id, role: "region", "aria-roledescription": "map", "aria-label": `Map of ${events.length} traffic events around Kannapolis` });
  box.append(h("span", { class: "wl-credit" }, "© OpenFreeMap © OpenStreetMap"));
  const go = (tries) => (box.isConnected ? incidentMap(box, inc, events, { interactive: false }) : tries && requestAnimationFrame(() => go(tries - 1)));
  requestAnimationFrame(() => go(120));
  return box;
}

export const legend = (events = []) => h("div", { class: "ic-legend", "aria-hidden": "true" },
  Object.values(KIND).map((k) => h("span", {}, h("i", { style: { background: k.color } }), k.short)),
  events.some((e) => e.detour?.length > 1) ? h("span", {}, h("i", { class: "ic-leg-detour" }), "Detour") : null);

/** NCDOT's logo on a white badge: top-right on tiles, beside the status in the window. */
export const logo = (inc, cls = "ic-logo") => (inc?.logo ? h("span", { class: cls }, h("img", { src: inc.logo, alt: "NCDOT logo" })) : null);

export function statusLine(inc, now = new Date()) {
  const st = status(inc, now);
  return h("div", { class: `ic-status ${st.tone}` }, h("i", { "aria-hidden": "true" }), st.text);
}

const DIR_SHORT = { Northbound: "NB", Southbound: "SB", Eastbound: "EB", Westbound: "WB" };
/** "I-85 NB · mile 65 · Old Beatty Ford" */
/** "I-85 SB · Exit 55, NC 73" at an exit; "I-85 SB · mile 66, Pine Ridge · near Exit 65, Old Beatty Ford Rd" between */
export const exitLabel = (c) => (c.exit ? `${c.exit.off <= 0.4 ? "" : "near "}Exit ${c.exit.exit}, ${c.exit.road}` : "");
export const cameraLabel = (c) => {
  const road = [c.road, DIR_SHORT[c.direction] || c.direction].filter(Boolean).join(" ");
  if (c.exit && c.exit.off <= 0.4) return `${road} · ${exitLabel(c)}`;
  return [road, [c.mile ? `mile ${c.mile}` : "", c.near].filter(Boolean).join(", "), exitLabel(c)].filter(Boolean).join(" · ");
};

/** NCDOT's cameras in the box: each camera's current frame straight from DriveNC (it refreshes them about once a
 *  minute; the ?t= minute keeps a reopened window from showing a stale cached frame), reloaded every minute while
 *  shown; a tap opens DriveNC's camera page for the live video. */
export function cameraCard(inc) {
  const cams = inc?.cameras || [];
  if (!cams.length) return null;
  const page = inc.cameras_page || "https://www.drivenc.gov/cctv";
  const src = (c) => `${c.img}?t=${Math.floor(Date.now() / 60e3)}`;
  const figs = cams.map((c, i) => {
    const img = h("img", { src: src(c), alt: `NCDOT traffic camera ${i + 1}, ${cameraLabel(c)}`, loading: "lazy", decoding: "async", width: 1280, height: 720 });
    const fig = h("figure", { class: "ic-cam" },
      h("a", { href: camPage(c, page), target: "_blank", rel: "noopener" }, img, h("span", { class: "ic-cam-n", "aria-hidden": "true" }, String(i + 1))),
      h("figcaption", {}, cameraLabel(c)));
    img.addEventListener("error", () => fig.classList.add("off"));
    img.addEventListener("load", () => fig.classList.remove("off"));
    return { img, fig, c };
  });
  const mapBox = h("div", { class: "map ic-cam-map", role: "region", "aria-roledescription": "map", "aria-label": `Map of ${cams.length} NCDOT cameras along I-85 around Kannapolis, numbered as below` });
  const card = h("section", { class: "card" }, h("h3", {}, "Cameras"),
    h("div", { class: "ic-cam-wrap" }, mapBox, h("div", { class: "ic-cams" }, figs.map((f) => f.fig))),
    h("p", { class: "tile-meta" }, "Current pictures from NCDOT's I-85 cameras, updated about once a minute; the numbers match the map. Tap one for live video on ",
      ext(page, "DriveNC ↗"), ". Images: NCDOT / DriveNC, for general travel information; they may be delayed or unavailable."));
  mapBox.append(h("span", { class: "wl-credit" }, "© OpenFreeMap © OpenStreetMap"));
  const lats = cams.map((c) => c.lat), lons = cams.map((c) => c.lon);
  const bounds = [[Math.min(...lons) - 0.035, Math.min(...lats) - 0.03], [Math.max(...lons) + 0.035, Math.max(...lats) + 0.03]];
  const draw = (tries) => {
    if (!mapBox.isConnected) return tries && requestAnimationFrame(() => draw(tries - 1));
    makeMap(mapBox, { interactive: true, attribution: false, bounds }).then((map) => {
      if (typeof ResizeObserver === "function") new ResizeObserver(() => map.resize()).observe(mapBox);
      map.resize();
      map.fitBounds(bounds, { padding: { top: 28, bottom: 44, left: 24, right: 24 }, duration: 0 }); // room for the pins' labels and the map credit
      const z0 = map.getZoom(); // zoomed out past the opening view, the exit labels crowd each other: just the numbers
      map.on("zoom", () => mapBox.classList.toggle("ic-far", map.getZoom() < z0 - 0.4));
      areaRoads(map, inc.bbox);
      // I-85 in the site's map highlight (the accent color), from the base map's own road names: the cameras are all on it
      try {
        map.addLayer({ id: "ic-i85", type: "line", source: "openmaptiles", "source-layer": "transportation_name",
          filter: ["all", ["==", ["get", "network"], "us-interstate"], ["==", ["get", "ref"], "85"]],
          layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": tokens().accent, "line-width": 5, "line-opacity": 0.9 } }); // on top: the dark style's motorways draw over anything placed under its labels
      } catch { /* a base map without that layer: the pins alone */ }
      const midLon = (Math.min(...lons) + Math.max(...lons)) / 2, said = new Set();
      cams.forEach((c, i) => {
        // beside each pin, the exit it's at ("Exit 55 · NC 73"), or its own place between exits ("Mile 66 · Pine Ridge")
        const at = c.exit && c.exit.off <= 0.4, text = at ? `Exit ${c.exit.exit} · ${c.exit.road.split(" / ")[0]}` : `Mile ${c.mile}${c.near ? ` · ${c.near}` : ""}`;
        const show = !said.has(text); said.add(text);
        const el = h("div", { class: "ic-cam-pin-wrap" }, h("div", { class: "ic-cam-pin" }, String(i + 1)),
          show ? h("span", { class: `ic-cam-pin-label ${c.lon < midLon ? "right" : "left"}` }, text) : null);
        new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).setPopup(new maplibregl.Popup({ offset: 14 }).setText(`Camera ${i + 1}: ${cameraLabel(c)}`)).addTo(map);
      });
    });
  };
  requestAnimationFrame(() => draw(120));
  const tick = setInterval(() => {
    if (!card.isConnected) return clearInterval(tick);
    for (const f of figs) f.img.src = src(f.c);
  }, 60e3);
  return card;
}

/** One overhead sign, drawn like NCDOT's amber LED message boards: up to three lines, flipping between phases
 *  every 3 seconds the way the real ones do. A blank sign is a dark board. */
export function ledSign(m, { big = false, n = 0 } = {}) {
  const phases = m.phases?.length ? m.phases : [[]];
  const face = h("div", { class: "led-face" });
  const show = (ph) => face.replaceChildren(...[0, 1, 2].map((i) => h("div", { class: "led-line" }, ph[i] || "\u00a0")));
  show(phases[0]);
  // letters sized to fit the longest line of every phase (Dec. 23, 2026: "text cut off on overhead ncdot signs"),
  // so a long line like "ALL LANES CLOSED" fits and the size holds steady as the sign flips
  // (n: a shared longest line, so every sign in a row has the same letters; Dec. 23: "the different sized signs look odd")
  const longest = n || signLongest(m);
  const board = h("div", { class: `led${m.phases?.length ? " lit" : ""}${big ? " big" : ""}`, style: `--n:${longest}`, role: "img",
    "aria-label": m.phases?.length ? `Sign says: ${m.phases.map((ph) => ph.join(" ")).join(" / ")}` : "Sign is blank" }, face);
  if (phases.length > 1) {
    let i = 0;
    const t = setInterval(() => { if (!board.isConnected) return clearInterval(t); i = (i + 1) % phases.length; show(phases[i]); }, 3000);
  }
  return board;
}

/** A sign's longest line, across all its phases (at least 12, so short messages keep full-size letters). */
export const signLongest = (m) => Math.max(12, ...(m.phases || []).flat().map((l) => String(l || "").length));

export function signsCard(inc) {
  const signs = inc?.signs || [];
  if (!signs.length) return null;
  const lit = signs.filter((m) => m.phases?.length);
  return h("section", { class: "card" }, h("h3", {}, "Overhead signs"),
    h("p", { class: "tile-meta" }, lit.length ? `${lit.length} of ${signs.length} I-85 message signs around Kannapolis are showing a message.` : `All ${signs.length} I-85 message signs around Kannapolis are blank right now.`),
    h("div", { class: "led-grid" }, [...lit, ...signs.filter((m) => !m.phases?.length)].map((m) =>
      h("figure", { class: "led-fig" }, ledSign(m, { n: Math.max(...signs.map(signLongest)) }), h("figcaption", {}, cameraLabel(m))))),
    h("p", { class: "tile-meta" }, "What NCDOT's electronic signs on I-85, from about mile 51 to mile 70, say as of the last check (signs that flip between messages flip here too). From the ",
      ext("https://www.drivenc.gov/help/endpoint/messagesigns", "DriveNC message signs feed"), "."));
}

/** NCDOT's winter road conditions: only when NCDOT has reported on Cabarrus or Rowan in the last two days. */
const COND_TONE = (v) => (/covered|snow|ice|closed|impassable/i.test(v) ? "bad" : /icy|slush|wet|patch/i.test(v) ? "warn" : /clear/i.test(v) ? "ok" : "");
export function activeConditions(inc, now = new Date()) {
  return (inc?.conditions || []).filter((c) => c.overall && c.overall !== "No Report" && c.updated && now - new Date(c.updated) < 48 * 3600e3);
}
export function conditionsCard(inc, now = new Date()) {
  const rows = activeConditions(inc, now);
  if (!rows.length) return null;
  const cell = (v) => h("td", { class: `cond ${COND_TONE(v)}` }, v || "—");
  const kinds = [["Overall", "overall"], ["Interstates", "interstates"], ["US & NC routes", "routes"], ["Secondary roads", "secondary"]];
  return h("section", { class: "card" }, h("h3", {}, "Winter road conditions"),
    h("table", { class: "cond-table" },
      h("thead", {}, h("tr", {}, h("th", {}, ""), rows.map((c) => h("th", {}, c.county)))),
      h("tbody", {}, kinds.map(([label, k]) => h("tr", {}, h("th", {}, label), rows.map((c) => cell(c[k])))))),
    h("p", { class: "tile-meta" }, `NCDOT's reports by county, updated ${rows.map((c) => `${c.county} ${dayTime(new Date(c.updated), now)}`).join(", ")}. From the `,
      ext("https://www.drivenc.gov/help/endpoint/roadconditions", "DriveNC road conditions feed"), "."));
}

/** The I-85 rest areas at mile 59: one card, both directions side by side. */
const restOpen = (r) => !r.status || /no status|open/i.test(r.status);
export function restCard(inc) {
  const rs = inc?.rest_areas || [];
  if (!rs.length) return null;
  const dirOf = (r) => (r.name.match(/(North|South)bound/) || [])[0] || r.name;
  const amen = rs[0].amenities || [];
  return h("section", { class: "card" }, h("h3", {}, "I-85 rest area, mile 59"),
    rs.some((r) => !restOpen(r)) ? h("div", { class: "ic-status bad" }, h("i", { "aria-hidden": "true" }), rs.filter((r) => !restOpen(r)).map((r) => `${dirOf(r)}: ${r.status}`).join(" · ")) : null,
    h("div", { class: "rest-pair" }, rs.map((r) => h("div", { class: "rest-side" },
      r.img ? h("img", { src: r.img, alt: `NCDOT photo of the ${dirOf(r).toLowerCase()} rest area`, loading: "lazy", decoding: "async", width: 233, height: 181 }) : null,
      h("div", {}, h("div", { class: "rest-dir" }, dirOf(r)),
        h("ul", { class: "rest-park", role: "list" }, [[r.cars, "car spaces"], [r.trailers, "car and trailer"], [r.trucks, "truck spaces"]].filter(([n]) => n != null)
          .map(([n, w]) => h("li", {}, h("b", {}, String(n)), ` ${w}`))))))),
    amen.length ? h("p", { class: "rest-amen" }, amen.join(" · ")) : null,
    h("p", { class: "tile-meta" }, [rs[0].where, rs[0].info, rs[0].more, rs[0].phone && `Phone ${rs[0].phone}.`].filter(Boolean).join(" "),
      " Photos and details: NCDOT, from the ", ext("https://www.drivenc.gov/help/endpoint/restareas", "DriveNC rest areas feed"), "."));
}

/** For Home's tile while something is happening: the event that matters most right now (a full closure, then a
 *  crash, then a closure), or null. */
export function leadEvent(inc, now = new Date()) {
  const { now: on } = sortEvents(inc, now);
  return on.find((e) => e.full_closure && e.kind !== "roadwork") || on.find((e) => e.kind === "incident") || on.find((e) => e.kind === "closure") || null;
}
/** Tile version of an event's extras (the tile itself opens the window, so no links inside): the nearest camera's
 *  current frame and any lit I-85 signs near it. */
export function liveMedia(e, inc, { signs = 2, cams = 2 } = {}) {
  if (!e) { // nothing to center on (a snow day): the I-85 cameras themselves, to see the road
    const list = (inc?.cameras || []).slice(0, cams);
    return list.length ? h("div", { class: "ic-live-media" }, list.map((c) => h("figure", { class: "ic-cam ic-tile-cam" },
      h("div", { class: "ic-cam-box" }, h("img", { src: `${c.img}?t=${Math.floor(Date.now() / 60e3)}`, alt: `NCDOT camera, ${cameraLabel(c)}`, loading: "lazy", decoding: "async", width: 1280, height: 720 })),
      h("figcaption", {}, `Camera · ${cameraLabel(c)}`)))) : null;
  }
  const cam = nearestCamera(e, inc), sg = signsNear(e, inc).slice(0, signs);
  if (!cam && !sg.length) return null;
  return h("div", { class: "ic-live-media" },
    cam ? h("figure", { class: "ic-cam ic-tile-cam" },
      h("div", { class: "ic-cam-box" }, h("img", { src: `${cam.cam.img}?t=${Math.floor(Date.now() / 60e3)}`, alt: `NCDOT camera ${cam.n}, ${cameraLabel(cam.cam)}`, loading: "lazy", decoding: "async", width: 1280, height: 720 }),
        h("span", { class: "ic-cam-n", "aria-hidden": "true" }, String(cam.n))),
      h("figcaption", {}, `Camera · ${cameraLabel(cam.cam)} · ${near(cam.mi)}`)) : null,
    sg.map((m) => h("figure", { class: "led-fig ic-tile-sign" }, ledSign(m, { n: Math.max(...sg.map(signLongest)) }), h("figcaption", {}, `Sign · ${cameraLabel(m)}`))));
}
/** Winter conditions, one line per county, for the tile. */
export function conditionsMini(inc, now = new Date()) {
  const rows = activeConditions(inc, now);
  if (!rows.length) return null;
  return h("div", { class: "ic-cond-mini" }, h("div", { class: "mini-head" }, "Winter road conditions"),
    rows.map((c) => h("div", {}, h("b", {}, c.county), " ", h("span", { class: `cond ${COND_TONE(c.overall)}` }, c.overall),
      c.secondary && c.secondary !== c.overall ? h("span", { class: "tile-meta" }, ` · side roads: `, h("span", { class: `cond ${COND_TONE(c.secondary)}` }, c.secondary)) : null)));
}

export function renderIncidents(inc) {
  const root = document.getElementById("incidents-body");
  const now = new Date(), { now: on, soon } = sortEvents(inc, now);
  // the map shows what's happening and what starts within the week; later work waits in Coming up (Dec. 26,
  // 2026: "it shouldn't show that until the week of")
  const mapped = [...on, ...soon.filter((e) => new Date(e.start) - now <= 7 * 864e5)];
  const mapBox = h("div", { class: "map ic-live", id: "ic-live-map", role: "region", "aria-roledescription": "map", "aria-label": `Map of ${mapped.length} traffic events around Kannapolis` });
  fill(root,
    h("section", { class: "card ic-hero" }, logo(inc, "ic-logo lg"),
      h("div", { class: "ic-hero-text" }, statusLine(inc, now), h("p", { class: "tile-meta" }, updated(inc, now))),
      ext("https://www.drivenc.gov/", "Live map on DriveNC ↗", "btn-primary")),
    conditionsCard(inc, now),
    h("section", { class: "card" }, h("h3", {}, "Right now"),
      on.length ? list(on, on.length, { now, inc }) : h("p", { class: "tile-meta" }, "No crashes, closures or work zones reported around Kannapolis.")),
    h("section", { class: "card" }, h("h3", {}, "Around Kannapolis"), mapBox, legend(mapped),
      h("p", { class: "tile-meta" }, "I-85 from Poplar Tent Road (exit 52) to Old Beatty Ford Road (exit 65), and the streets in and around the city.")),
    signsCard(inc),
    cameraCard(inc),
    restCard(inc),
    soon.length ? h("section", { class: "card" }, h("h3", {}, "Coming up"), list(soon, soon.length, { now, inc })) : null,
    h("p", { class: "note" }, "From NCDOT's ", ext("https://www.drivenc.gov/developers/doc", "DriveNC events feed"),
      ", the same reports as the DriveNC.gov map: crashes, closures and roadwork. The site checks it each time it's rebuilt: usually every half hour during the day, less often overnight. The time of the last check is at the top; for a crash right now, use the live map. Call 911 for an emergency, or *HP (*47) for the Highway Patrol."));
  incidentMap(mapBox, inc, mapped);
}
