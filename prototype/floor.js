"use strict";
// ---------- tiny helpers ----------
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "style" && typeof v === "object") { for (const [p, x] of Object.entries(v)) if (x != null) p.startsWith("--") ? el.style.setProperty(p, x) : (el.style[p] = x); }
    else if (k === "class") el.className = v;
    else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
};
const asset = (p) => (p ? (/^https?:/.test(p) ? p : "/" + p.replace(/^\//, "")) : "");
const now = new Date();
const dayKey = (d) => d.toLocaleDateString("en-CA");
const todayKey = dayKey(now);
const fmtTime = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const fmtHM = (hm) => { const [H, M] = hm.split(":").map(Number); return fmtTime(new Date(2000, 0, 1, H, M)); };
const shortDay = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const daysUntil = (iso) => Math.ceil((new Date(iso + "T00:00:00") - new Date(todayKey + "T00:00:00")) / 864e5);

// ---------- the pattern (window.PATTERN, set by each page) ----------
// A pattern is one repeat's pieces [x, y, w, h] and the two vectors it repeats along. A piece's kind comes from its
// shape: 1x1 a dot ("d"), 1xN a strip ("n"), square ("q"), wider ("h"), taller ("v"). Pieces crossing the window's
// edge are cut (left plain, like a floor trimmed at the walls).
const kindOf = (w, hh) => (w === 1 && hh === 1 ? "d" : w === 1 || hh === 1 ? "n" : w === hh ? "q" : w > hh ? "h" : "v");
function weave(P, W, H, off = [P.x0 || 0, P.y0 || 0]) {
  const out = [], [v1, v2] = P.vectors;
  const K = Math.ceil((W + H) / Math.min(Math.hypot(...v1), Math.hypot(...v2))) + 4;
  for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) {
    const ox = i * v1[0] + j * v2[0] - off[0], oy = i * v1[1] + j * v2[1] - off[1];
    if (ox < -10 || ox > W + 10 || oy < -10 || oy > H + 10) continue;
    for (const [px, py, w, hh] of P.pieces) {
      const x = ox + px, y = oy + py;
      const x0 = Math.max(x, 0), y0 = Math.max(y, 0), x1 = Math.min(x + w, W), y1 = Math.min(y + hh, H);
      if (x1 <= x0 || y1 <= y0) continue;
      out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, t: kindOf(w, hh), full: x0 === x && y0 === y && x1 === x + w && y1 === y + hh });
    }
  }
  return out.sort((p, q) => p.y - q.y || p.x - q.x);
}

// ---------- the data ----------
async function loadData() {
  const html = await (await fetch("/", { cache: "no-store" })).text();
  const src = (html.match(/\/assets\/data-[a-f0-9]+\.js/) || [])[0];
  if (!src) throw new Error("no data asset on the local build");
  await new Promise((ok, bad) => { const s = h("script", { src }); s.onload = ok; s.onerror = () => bad(new Error("data didn't load")); document.head.append(s); });
  return window.KDASH_DATA;
}

// ---------- the tiles: [kind, priority-ordered builders]; a builder returns {href, c, el} or null ----------
function builders(D) {
  const g = (k) => D[k + ".json"];
  const wx = g("weather")?.snapshot, sky = g("sky"), gas = g("gas"), council = g("council"), meetings = g("meetings");
  const events = g("events"), inc = g("incidents"), jobs = g("jobs"), lib = g("library"), fp = g("frontpage");
  const news = g("news"), missing = g("missing"), xw = g("crossword"), drought = g("drought"), hof = g("ncmhof"), quarry = g("quarry");
  const hourly = (wx?.hourly || []).filter((p) => new Date(p.endTime) > now);
  const nowWx = hourly[0] || wx?.forecast?.[0];
  const rainMax = Math.max(0, ...hourly.slice(0, 12).map((p) => p.probabilityOfPrecipitation?.value || 0));
  const nextMtg = (meetings?.meetings || []).map((m) => ({ ...m, d: new Date(m.start) })).filter((m) => m.d > now && !m.canceled).sort((a, b) => a.d - b.d)[0];
  const openings = (jobs?.employers || []).reduce((n, e) => n + (e.jobs?.length || 0), 0);
  const employers = (jobs?.employers || []).filter((e) => e.jobs?.length).length;
  const weekAgo = new Date(now - 7 * 864e5).toISOString().slice(0, 10);
  const newJobs = (jobs?.employers || []).reduce((n, e) => n + (e.jobs || []).filter((j) => (j.first_seen || "") >= weekAgo).length, 0);
  const live = (inc?.events || []).filter((e) => (!e.start || new Date(e.start) <= now) && (!e.end || new Date(e.end) > now));
  const crashes = live.filter((e) => e.kind !== "roadwork");
  const reg = gas?.grades?.regular;
  const cheapest = [...(reg?.stations || [])].sort((a, b) => a.price - b.price)[0];
  const upcomingEv = (events?.events || []).filter((e) => !e.canceled && new Date(e.end || e.start) >= new Date(todayKey)).sort((a, b) => a.start.localeCompare(b.start));
  const libEv = (lib?.events || []).filter((e) => ["KAN", "KANB"].includes(e.branch) || /kannapolis/i.test(e.venue || "")).filter((e) => new Date(e.end || e.start) > now && !e.closure);
  const people = [...(missing?.children || []).map((c) => ({ name: c.name, sub: `${c.age} · ${c.town}`, photo: c.photo })),
    ...(missing?.news || []).filter((n) => n.person?.name).map((n) => ({ name: n.person.name, sub: n.person.age || "", photo: asset(n.image) }))];
  const story = (fp?.stories || []).find((s) => s.image) || fp?.stories?.[0];
  const cityNews = news?.items?.[0];
  const shops = ["eatcakes", "surcee", "girlgrind", "ellestique", "sweetest", "spicetea"].map((k) => [k, g(k)]).filter(([, s]) => s?.owner_photo);
  const xmas = daysUntil(`${now.getFullYear()}-12-25`);

  const lbl = (text, c) => h("div", { class: "lbl", style: c ? { "--c": c } : null }, h("i"), text);
  const T = (href, c, ...kids) => ({ href, c, el: h("div", { class: "in" }, ...kids) });

  const H = [
    nowWx && (() => {
      const bars = hourly.slice(0, 12), lo = Math.min(...bars.map((p) => p.temperature)), hi = Math.max(...bars.map((p) => p.temperature));
      return T("/#weather", "#f2a65a", lbl("Weather", "#f2a65a"),
        h("div", { class: "row grow", style: { alignItems: "stretch", marginTop: "8px" } },
          h("div", { style: { flex: "none", display: "flex", flexDirection: "column", justifyContent: "center" } },
            h("div", { class: "big" }, `${nowWx.temperature}°`), h("div", { class: "s ell", style: { maxWidth: "11em" } }, nowWx.shortForecast),
            h("div", { class: "m" }, rainMax ? `Rain ${rainMax}% next 12 hrs` : "Dry next 12 hrs")),
          h("div", { style: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 } },
            h("div", { class: "wx-bars grow" }, bars.map((p) => h("div", { style: { height: `${20 + 80 * (p.temperature - lo) / Math.max(1, hi - lo)}%` }, title: `${p.temperature}°` }))),
            h("div", { class: "wx-hours" }, [0, 6, 11].map((i) => bars[i] && h("span", {}, new Date(bars[i].startTime).toLocaleTimeString("en-US", { hour: "numeric" })))))));
    })(),
    story && { href: "/news/", c: "#3987e5", el: h("div", {},
      story.image ? h("div", { class: "pic", style: { backgroundImage: `url("${asset(story.image)}")`, backgroundPosition: story.focus ? `${story.focus[0]}% ${story.focus[1]}%` : "center" } }) : null,
      h("div", { class: "scrim" }),
      h("div", { class: "over" }, lbl("Top story"), h("div", { class: "t clamp2", style: { marginTop: "4px" } }, story.title),
        h("div", { class: "m", style: { color: "#ddd" } }, [story.byline, story.date && shortDay(new Date(story.date + "T12:00"))].filter(Boolean).join(" · ")))) },
    sky && T("/#sky", "#6c7bd9", lbl("Tonight's sky", "#6c7bd9"),
      h("div", { class: "row grow", style: { marginTop: "6px" } }, moonSvg(parseInt(sky.moon?.lit) || 0, /wan/i.test(sky.moon?.phase || "")),
        h("div", { style: { minWidth: 0 } }, h("div", { class: "t" }, `${sky.moon?.phase} · ${sky.moon?.lit}`),
          h("div", { class: "s" }, `Dark by ${fmtHM(sky.dark)}${sky.clouds ? ` · ${sky.clouds.label.toLowerCase()}` : ""}`),
          h("div", { class: "m ell" }, [...(sky.evening_planets || []).map((p) => p.name), ...(sky.meteors || []).map((m) => `${m.name} peak ${m.peak_label}`)].join(" · "))))),
    nextMtg && T("/#meetings", "#e8a23a", lbl("Next public meeting", "#e8a23a"),
      h("div", { class: "row grow", style: { marginTop: "6px" } },
        h("div", { class: "date-blk" }, h("span", {}, nextMtg.d.toLocaleDateString("en-US", { month: "short" }).toUpperCase()), h("b", {}, nextMtg.d.getDate())),
        h("div", { style: { minWidth: 0 } }, h("div", { class: "t clamp2" }, nextMtg.title.replace(/ Meeting$/, "")),
          h("div", { class: "s" }, `${nextMtg.d.toLocaleDateString("en-US", { weekday: "long" })} · ${fmtTime(nextMtg.d)}`),
          h("div", { class: "m" }, nextMtg.has_agenda ? "Agenda posted" : "Agenda not posted yet")))),
    reg && T("/#gas", "#2fbf5b", lbl("Gas · regular", "#2fbf5b"),
      h("div", { class: "row grow" },
        h("div", {}, h("div", { class: "big" }, `$${reg.average.toFixed(2)}`),
          reg.trend && h("div", { class: "s", style: { color: reg.trend.direction === "down" ? "#5fd37f" : "#f07c62" } },
            `${reg.trend.direction === "down" ? "▼" : "▲"} ${Math.round(Math.abs(reg.trend.delta) * 100)}¢ since ${new Date(reg.trend.since + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`)),
        cheapest && h("div", { style: { marginLeft: "auto", textAlign: "right", minWidth: 0 } }, h("div", { class: "m" }, "Lowest"),
          h("div", { class: "t" }, `$${cheapest.price.toFixed(2)}`), h("div", { class: "s ell" }, cheapest.name)))),
    upcomingEv.length && T("/#events", "#d9468f", lbl("Coming up in town", "#d9468f"),
      h("ul", { class: "evs" }, upcomingEv.slice(0, 3).map((e) => {
        const d = new Date(e.start);
        return h("li", {}, h("b", {}, dayKey(d) === todayKey ? (e.time ? fmtTime(d) : "Today") : d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })), h("span", {}, e.title));
      }))),
    inc && { href: "/#incidents", c: "#e8733a", el: h("div", {},
      inc.cameras?.length ? h("div", { class: "cam", style: { backgroundImage: `url("${inc.cameras[Math.min(5, inc.cameras.length - 1)].img}?t=${Math.floor(Date.now() / 6e4)}")` } }) : null,
      h("div", { class: "in inc-in" }, lbl("I-85 & roads", "#e8733a"),
        h("div", { class: "grow", style: { display: "flex", flexDirection: "column", justifyContent: "center" } },
          h("div", { class: `t ok ${crashes.length ? "warn" : ""}` }, crashes.length ? `${crashes.length} crash${crashes.length > 1 ? "es" : ""} or closure${crashes.length > 1 ? "s" : ""}` : "All clear"),
          h("div", { class: "s" }, `${inc.cameras?.length || 0} NCDOT cameras, Poplar Tent to Old Beatty Ford`)))) },
    openings && T("/jobs/", "#2a9d8f", lbl("Jobs", "#2a9d8f"),
      h("div", { class: "row grow" }, h("div", { class: "big" }, openings.toLocaleString()),
        h("div", { style: { minWidth: 0 } }, h("div", { class: "t" }, `openings at ${employers} employers`), newJobs ? h("div", { class: "s" }, `${newJobs} new this week`) : null))),
    libEv.length && T("/#library", "#7a5cc9", lbl("Kannapolis library", "#7a5cc9"),
      h("ul", { class: "evs" }, libEv.slice(0, 3).map((e) => {
        const d = new Date(e.start);
        return h("li", {}, h("b", {}, dayKey(d) === todayKey ? fmtTime(d) : d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })), h("span", {}, e.title));
      }))),
    cityNews && T("/#news", "#c9463d", lbl("From City Hall", "#c9463d"),
      h("div", { class: "t clamp3", style: { marginTop: "8px" } }, cityNews.title),
      h("div", { class: "m", style: { marginTop: "auto" } }, new Date(cityNews.date + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }))),
    quarry && T("/#quarry", quarry.color, lbl("Dug up here", quarry.color),
      h("div", { class: "t clamp3", style: { marginTop: "8px" } }, quarry.headline)),
  ].filter(Boolean);

  const V = [
    council && T("/#council", "#3987e5", lbl("City Council", "#3987e5"),
      h("div", { class: "faces" }, council.members.map((m) => h("div", {}, h("img", { src: asset(m.photo), alt: m.name, loading: "lazy" }), h("div", { class: "ell" }, m.name.split(" ").slice(-1)[0]))))),
    people.length && { href: "/#missing", c: "#e8533b", el: h("div", {},
      people[0].photo ? h("div", { class: "pic", style: { backgroundImage: `url("${people[0].photo}")`, backgroundPosition: "center 25%" } }) : null,
      h("div", { class: "scrim" }),
      h("div", { class: "over" }, lbl("Have you seen them?", "#e8533b"), h("div", { class: "t", style: { marginTop: "4px" } }, people[0].name),
        h("div", { class: "m", style: { color: "#ddd" } }, people[0].sub), people.length > 1 ? h("div", { class: "m", style: { color: "#ddd" } }, `+ ${people.length - 1} more`) : null)) },
    xw?.puzzles?.[0] && (() => {
      const p = xw.puzzles[0], cells = new Set();
      for (const e of p.entries) for (let i = 0; i < e.answer.length; i++) cells.add(e.down ? `${e.row + i},${e.col}` : `${e.row},${e.col + i}`);
      const grid = h("div", { class: "xw", style: { gridTemplateColumns: `repeat(${p.cols}, 1fr)`, "--ar": `${p.cols} / ${p.rows}`, "--arn": p.cols / p.rows } });
      for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) grid.append(h("i", { class: cells.has(`${r},${c}`) ? "w" : "" }));
      return T("/#crossword", xw.color, lbl("Crossword", xw.color), h("div", { class: "t", style: { marginTop: "6px" } }, p.title), h("div", { class: "m clamp2" }, p.tagline), h("div", { class: "fit" }, grid));
    })(),
    ...shops.slice(0, 1).map(([k, s]) => shopTile(k, s)),
    drought?.city && T("/#drought", "#2a78d6", lbl("Water rules", "#2a78d6"),
      h("div", { class: "t", style: { marginTop: "6px" } }, drought.city.name),
      h("div", { class: "m" }, `Level ${drought.city.level} of 4 since ${new Date(drought.city.effective + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`),
      h("div", { class: "grow" }), drought.city.news?.[0] && h("div", { class: "s clamp3" }, drought.city.news[0].title),
      h("div", { class: "go" }, "Rules and tips ›")),
    g("ktv") && T("/#ktv", "#c08a3e", lbl("KTV", "#c08a3e"), h("div", { class: "s", style: { marginTop: "6px" } }, "Channel 13, Local Weather"),
      h("div", { class: "fit" }, h("div", { class: "tv" }, h("div", {}, h("b", {}, "13"), h("span", {}, "LOCAL WX")))), h("div", { class: "go" }, "Tune in ›")),
    ...shops.slice(1, 3).map(([k, s]) => shopTile(k, s)),
    ...shops.slice(3).map(([k, s]) => shopTile(k, s)),
    hof?.spotlight && T("/#ncmhof", hof.color, lbl("Music Hall of Fame", hof.color),
      h("div", { class: "t", style: { marginTop: "6px" } }, hof.spotlight.name), h("div", { class: "m" }, hof.spotlight.dates),
      h("div", { class: "m", style: { marginTop: "8px" } }, hof.spotlight.kicker),
      h("div", { class: "s", style: { marginTop: "6px", overflow: "hidden", flex: 1, minHeight: 0 } }, hof.spotlight.lead || "")),
  ].filter(Boolean);
  function shopTile(k, s) {
    return { href: `/#${k}`, c: s.color, el: h("div", {},
      h("div", { class: "pic", style: { backgroundImage: `url("${asset(s.owner_photo)}")` } }), h("div", { class: "scrim" }),
      h("div", { class: "over" }, lbl("Shop local", s.accent || s.color), h("div", { class: "t", style: { marginTop: "4px" } }, s.owner),
        h("div", { class: "m", style: { color: "#ddd" } }, s.short || s.name))) };
  }

  const dot = (href, c, top, bottom, emoji) => ({ href, c, el: h("div", { class: "in" }, emoji ? h("div", { class: "e" }, emoji) : null, h("b", {}, top), bottom ? h("span", {}, bottom) : null) });
  const S = [
    nowWx && dot("/#weather", "#d9822b", `${nowWx.temperature}°`, "now"),
    xmas >= 0 && xmas <= 40 && dot("/#sky", "#b8322c", xmas === 0 ? "Today" : String(xmas), xmas === 1 ? "day" : "days", "🎄"),
    reg && dot("/#gas", "#2b9e55", `$${reg.average.toFixed(2)}`, "gas"),
    rainMax >= 20 && dot("/#weather", "#2f6db5", `${rainMax}%`, "rain"),
    sky && dot("/#sky", "#4b4fa6", fmtHM(sky.sunset).replace(/ [AP]M/, ""), "sunset", "🌇"),
    nextMtg && dot("/#meetings", "#b07d1f", nextMtg.d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), "council"),
    openings && dot("/jobs/", "#21837a", openings.toLocaleString(), "jobs"),
    dot("/#index", "#8a6d2f", "A–Z", "index"),
    people.length && dot("/#missing", "#b53b2c", String(people.length), "missing"),
    inc?.cameras?.length && dot("/#incidents", "#c45d25", String(inc.cameras.length), "cameras", "📷"),
    sky?.passes?.[0] && dot("/#sky", "#3d4a8f", new Date(sky.passes[0].start).toLocaleDateString("en-US", { weekday: "short" }), "space station", "🛰️"),
    drought?.city && dot("/#drought", "#2361b0", "Lv " + drought.city.level, "water", "💧"),
  ].filter(Boolean);
  // one list, wide and tall content alternating by priority; each says which shapes it suits
  const big = [];
  for (let i = 0; i < Math.max(H.length, V.length); i++) {
    if (H[i]) big.push({ ...H[i], kinds: ["h", "q"] });
    if (V[i]) big.push({ ...V[i], kinds: ["v", "q"] });
  }
  return [...big, ...S.map((x) => ({ ...x, kinds: ["d", "n"] }))];
}

function moonSvg(lit, waning) {
  // the lit part of the disc: an ellipse terminator; lit fraction 0..100
  const r = 40, k = 1 - 2 * (lit / 100), rx = Math.abs(k) * r, side = waning ? -1 : 1;
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-44 -44 88 88"); svg.setAttribute("class", "moon"); svg.setAttribute("aria-hidden", "true");
  const sweepOuter = side > 0 ? 1 : 0, sweepInner = (k > 0) === (side > 0) ? 0 : 1;
  svg.innerHTML = `<circle r="${r}" fill="#2a2c3a"/>` +
    `<path d="M0,-${r} A${r},${r} 0 0 ${sweepOuter} 0,${r} A${rx},${r} 0 0 ${sweepInner} 0,-${r}Z" fill="#f4efd9"/>` +
    `<circle r="${r}" fill="none" stroke="rgba(255,255,255,.15)"/>`;
  return svg;
}

// Patterns that don't repeat along a row at a usable width (P.search = [across, down]): start where the edges cut the
// least tile area, over a tall test window.
const offsets = {};
function bestOffset(P, W) {
  if (!P.search) return [P.x0 || 0, P.y0 || 0];
  if (offsets[W]) return offsets[W];
  let best = null;
  for (let sx = 0; sx < P.search[0]; sx++) for (let sy = 0; sy < P.search[1]; sy++) {
    const waste = weave(P, W, 30, [sx, sy]).reduce((n, p) => n + (p.full ? 0 : p.w * p.h), 0);
    if (!best || waste < best[0]) best = [waste, sx, sy];
  }
  return (offsets[W] = [best[1], best[2]]);
}

// ---------- other layouts: a bento grid and a treemap (Brad, Dec. 22, 2026) ----------
const tileLink = (item, cls, style) => {
  const small = item.kinds.includes("d");
  const a = h("a", { class: `pc ${small ? "dot" : ""} ${cls || ""}`, href: item.href, style: { ...style, "--c": item.c || "#3987e5" } }, item.el);
  if (!small && item.el.className !== "in") item.el.style.cssText += ";position:absolute;inset:0";
  return a;
};
const LAYOUTS = {
  // Bento: a regular grid of rounded cards (12 columns, 8 on tablets, 4 on phones); the top story and the Council span
  // 4x4, wide content 4x2, tall content 2x4, the one-number glances 1x1; the browser packs them densely in priority order.
  bento(P) {
    const floor = document.getElementById("floor"), avail = Math.min(1296, document.documentElement.clientWidth - 24);
    const cols = avail < 700 ? 4 : avail < 1000 ? 8 : 12, gap = avail < 700 ? 8 : 12, cell = Math.floor((avail - gap * (cols - 1)) / cols);
    if (lastKey === `b${cols},${cell}`) return;
    lastKey = `b${cols},${cell}`;
    floor.className = "floor bento";
    Object.assign(floor.style, { width: avail + "px", height: "auto" });
    floor.style.setProperty("--cols", cols); floor.style.setProperty("--cell", cell + "px"); floor.style.setProperty("--gap", gap + "px");
    floor.style.setProperty("--u", cell + "px");
    const hero = new Set(["/news/", "/#council"]);
    floor.replaceChildren(...builders(D).map((it) => {
      const [c, r] = hero.has(it.href) ? [4, 4] : it.kinds.includes("d") ? [1, 1] : it.kinds.includes("h") ? [4, 2] : [2, 4];
      return tileLink(it, "", { gridColumn: `span ${Math.min(c, cols)}`, gridRow: `span ${r}` });
    }));
    floor.setAttribute("aria-label", "Home widgets laid out as a bento grid");
    document.getElementById("foot").textContent = P.foot(cell, cols) + ` Data from the local build (${D["weather.json"]?.generated || "today"}).`;
  },
  // Treemap: one rectangle, each widget's area its weight today (P.weight), laid out squarified (big ones first,
  // shapes kept as square as the weights allow).
  treemap(P) {
    const floor = document.getElementById("floor"), W = Math.min(1296, document.documentElement.clientWidth - 24);
    if (lastKey === `t${W}`) return;
    lastKey = `t${W}`;
    const items = builders(D).map((it, i) => ({ it, v: P.weight(it, i, D) })).filter((e) => e.v > 0).sort((a, b) => b.v - a.v);
    const per = W < 700 ? 72 * 72 : 112 * 112, total = items.reduce((n, e) => n + e.v, 0), H = Math.round(total * per / W);
    const scale = (W * H) / total;
    const rects = squarify(items.map((e) => ({ v: e.v * scale, item: e })), 0, 0, W, H);
    floor.className = "floor treemap";
    Object.assign(floor.style, { width: W + "px", height: H + "px" });
    floor.style.setProperty("--u", (W < 700 ? 56 : 92) + "px");
    const g = W < 700 ? 4 : 5;
    floor.replaceChildren(...rects.map((r) => {
      return tileLink(r.item.it, "", { left: r.x + g / 2 + "px", top: r.y + g / 2 + "px", width: r.w - g + "px", height: r.h - g + "px" });
    }));
    floor.setAttribute("aria-label", "Home widgets laid out as a treemap, sized by what matters today");
    document.getElementById("foot").textContent = P.foot() + ` Data from the local build (${D["weather.json"]?.generated || "today"}).`;
  },
};
function squarify(vals, x, y, w, h) {
  const out = [];
  let rest = vals.slice();
  while (rest.length) {
    const short = Math.min(w, h);
    const worst = (row) => {
      const s = row.reduce((n, e) => n + e.v, 0), mx = Math.max(...row.map((e) => e.v)), mn = Math.min(...row.map((e) => e.v));
      return Math.max((short * short * mx) / (s * s), (s * s) / (short * short * mn));
    };
    const row = [rest[0]];
    let i = 1;
    while (i < rest.length && worst([...row, rest[i]]) <= worst(row)) row.push(rest[i++]);
    const s = row.reduce((n, e) => n + e.v, 0);
    if (w >= h) {
      const cw = s / h; let yy = y;
      for (const e of row) { const eh = e.v / cw; out.push({ x, y: yy, w: cw, h: eh, item: e.item }); yy += eh; }
      x += cw; w -= cw;
    } else {
      const rh = s / w; let xx = x;
      for (const e of row) { const ew = e.v / rh; out.push({ x: xx, y, w: ew, h: rh, item: e.item }); xx += ew; }
      y += rh; h -= rh;
    }
    rest = rest.slice(i);
  }
  return out;
}

// ---------- lay the floor ----------
function assign(pieces, items) {
  const left = [...items], placed = [];
  for (const p of pieces) {
    if (!p.full) { placed.push([p, null]); continue; }
    const i = left.findIndex((it) => it.kinds.includes(p.t));
    placed.push([p, i < 0 ? null : left.splice(i, 1)[0]]);
  }
  return { placed, left };
}
let D = null, lastKey = "";
function lay() {
  if (window.PATTERN.layout) return LAYOUTS[window.PATTERN.layout](window.PATTERN);
  const P = window.PATTERN, floor = document.getElementById("floor"), avail = Math.min(P.maxWidth || 1296, document.documentElement.clientWidth - 24);
  const W = avail < 700 ? P.phoneW : P.deskW, u = Math.floor(avail / W);
  if (lastKey === `${W},${u}`) return;
  lastKey = `${W},${u}`;
  floor.style.setProperty("--u", u + "px");
  const off = bestOffset(P, W);
  const items = builders(D), bigCount = items.filter((it) => !it.kinds.includes("d")).length;
  const round = (n) => Math.max(P.base + P.step, P.base + Math.ceil((n - P.base) / P.step) * P.step);
  // tall enough for every tile's content, then trimmed to just past the last one, on the pattern's own step
  let H = round(P.step), r;
  for (;;) {
    r = assign(weave(P, W, H, off), items);
    if (!r.left.some((it) => !it.kinds.includes("d")) || H > 300) break;
    H += P.step;
  }
  const last = Math.max(0, ...r.placed.filter(([p, it]) => it && !it.kinds.includes("d")).map(([p]) => p.y + p.h));
  H = P.trim ? Math.max(P.step, Math.ceil(last)) : round(last);
  r = assign(weave(P, W, H, off), items);
  floor.replaceChildren();
  floor.style.width = W * u + "px"; floor.style.height = H * u + "px";
  const g = 6;
  for (const [p, item] of r.placed) {
    const box = { left: p.x * u + g / 2 + "px", top: p.y * u + g / 2 + "px", width: p.w * u - g + "px", height: p.h * u - g + "px" };
    if (!item) {
      floor.append(h("div", { class: `pc ${p.full ? "blank" : "sliver"} ${p.t}`, style: box, "aria-hidden": "true" }));
      continue;
    }
    const small = p.t === "d" || p.t === "n";
    const a = h("a", { class: `pc ${small ? "dot" : ""} k-${p.t}`, href: item.href, style: { ...box, "--c": item.c || "#3987e5" } }, item.el);
    if (!small && item.el.className !== "in") item.el.style.cssText += ";position:absolute;inset:0";
    floor.append(a);
  }
  floor.setAttribute("aria-label", `Home widgets laid out as a ${P.name} tile floor`);
  document.getElementById("foot").textContent = P.foot(u, W) +
    ` Data from the local build (${D["weather.json"]?.generated || "today"}). Plain tiles are spare floor; the thin ones are where the floor meets the walls.`;
}

// the prototypes, side by side
{
  const here = location.pathname.split("/").filter(Boolean)[1];
  document.querySelector("header.top").after(h("nav", { class: "protos", "aria-label": "Prototypes" },
    [["pinwheel", "Modular Pinwheel"], ["hopscotch", "Modified Hopscotch"], ["versailles", "Cyprus"], ["basketweave", "Large Basketweave"], ["bento", "Bento grid"], ["bento2", "Bento grid 2"], ["shapes", "New tile shapes"], ["stories", "Clusters"], ["treemap", "Treemap"]]
      .map(([slug, name]) => h("a", { href: `/prototype/${slug}/`, "aria-current": slug === here ? "page" : null }, name))));
}
loadData().then((data) => {
  D = data;
  lay();
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(lay, 120); });
}).catch((e) => { document.getElementById("floor").textContent = "Couldn't load the local data: " + e.message; });
