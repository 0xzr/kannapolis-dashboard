// The new shapes' builders (tall and banner), shared by the New tile shapes and Clusters prototypes.
import { chip, openWindow } from "kdash/os.js";
import { h } from "kdash/ui.js";
import { items, shopStatus, shopButton, where, shopLogo, shopOpen } from "kdash/sections/shop.js";
import { nearby, birthdays } from "kdash/sections/ncmhof.js";
import { rankStories, facePic } from "kdash/sections/frontpage.js";
import { qualityBadges } from "kdash/sections/watersewer.js";
import { upcomingEvents, whenLabel, evTitle, fmtTime } from "kdash/sections/events.js";
import { nextTrains, trainRow } from "kdash/sections/train.js";

export const D = (name) => window.KDASH_DATA?.[`${name}.json`] ?? null;
export const head = (icon, color, title, extra = null) => h("div", { class: "tile-head" }, chip(icon, color), h("span", { class: "tile-title" }, title), extra);
const src = (p) => (/^(https?:|\/)/.test(p) ? p : `/${p}`);
export const short = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

// ---- the new shapes, one builder per widget ----

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hm = (t) => { const [a, b] = t.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")} ${a < 12 ? "AM" : "PM"}`; };
// a row that opens its own window (the tile's own tap opens the cluster's main one)
const opener = (id, ...kids) => h("button", { type: "button", class: "sx-open", onclick: (ev) => { ev.stopPropagation(); openWindow(id, null); } }, ...kids);

// The News front page's serif faces (main.js loads them the first time the News tab shows)
export const fpFonts = () => { if (!document.getElementById("fp-fonts")) document.head.append(Object.assign(document.createElement("link"), { id: "fp-fonts", rel: "stylesheet",
  href: "https://fonts.googleapis.com/css2?family=Jacquard+12+Charted&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Libre+Caslon+Display&display=swap" })); };
// the front page's own picks, by its rules (frontpage.js): local news, not columns or City-only releases, two weeks at most;
// the lead is the top story unless one with a picture scores at least 60% of it
export function frontPicks() {
  const all = rankStories(D("frontpage")?.stories || []);
  const local = (s) => s.here == null ? true : (s.here >= 1 && !s.elsewhere) || s.civic >= 1;
  const main = all.filter((s) => !s.column && !s.cityOnly && s.age <= 14 && !s.superseded_by && !s.pinned && !s.past && local(s));
  const top = main[0], lead = (top && !top.image && main.find((s) => s.image && s.score >= top.score * 0.6)) || top;
  return { lead, rest: main.filter((s) => s !== lead), count: all.length, outlets: new Set(all.flatMap((s) => s.links.map((l) => l.outlet))).size };
}
const extA = (s, kids) => h("a", { href: s.links[0].url, target: "_blank", rel: "noopener", onclick: (e) => e.stopPropagation() }, kids);

export const SHAPED = {
  // a shop as a banner: who and where on the left, six things it sells across
  shopBanner: (id) => {
    const s = D(id);
    if (!s?.arrivals?.length) return null;
    return h("div", { class: "tile-body sx-shop-banner" }, h("div", { class: "sx-side" },
      head(s.icon || "bag", s.color, s.short || s.name),
      h("div", { class: "bb-next-label" }, s.kind), shopStatus(s, { compact: true }), where(s),
      s.owner_photo ? h("p", { class: "sx-owner" }, h("img", { src: src(s.owner_photo), alt: "" }), h("span", {}, s.owner ? `Owned by ${s.owner}` : "Owner")) : null,
      shopButton(s, { compact: true })),
      items(s, 6, { compact: true }));
  },
  // a shop as a tall column: the details, then four things in a 2×2 grid, then its button
  shopTall: (id) => {
    const s = D(id);
    if (!s?.arrivals?.length) return null;
    return h("div", { class: "tile-body sx-shop-tall" }, head(s.icon || "bag", s.color, s.short || s.name, shopLogo(s, "el-logo sx-logo")),
      h("div", { class: "bb-next-label" }, s.kind), shopStatus(s, { compact: true }), where(s),
      items(s, 4, { compact: true }), shopButton(s, { compact: true }));
  },
  // events: a tall column of what's next, seven deep
  eventsTall: () => {
    const ev = D("events"); if (!ev) return null;
    const up = upcomingEvents(ev).slice(0, 7);
    return h("div", { class: "tile-body" }, head("events", "var(--icon-8)", "Upcoming Events"),
      h("ul", { class: "ev-mini-list sx-ev" }, up.map((e) => h("li", { class: "ev-mini" },
        h("span", { class: `ev-chip${e.count > 1 && e._onNow ? " now" : ""}` }, e.count > 1 && e._onNow ? "On now" : short(e._next)),
        h("div", {}, h("div", { class: "ev-mini-title" }, evTitle(e)),
          h("div", { class: "tile-meta" }, [whenLabel(e), fmtTime(e.time)].filter(Boolean).join(" · ")))))));
  },
  // Local Headlines: a column of the latest, six deep
  headlinesTall: () => {
    const a = D("alerts"); if (!a?.stories?.length) return null;
    return h("div", { class: "tile-body" }, head("news", "var(--icon-5)", "Local Headlines"),
      h("ul", { class: "sx-rows sx-hl" }, a.stories.slice(0, 6).map((st) => h("li", {},
        h("span", { class: "tile-meta" }, short(new Date(`${st.date}T12:00`)), " · ", (st.links || []).map((l) => l.outlet).slice(0, 2).join(" · ")),
        h("b", {}, st.title)))));
  },
  // City Council: every face, name and role, in a column
  councilTall: () => {
    const c = D("council"); if (!c?.members?.length) return null;
    return h("div", { class: "tile-body" }, head("council", "var(--icon-1)", "Your City Council"),
      h("ul", { class: "sx-rows sx-faces" }, c.members.map((m) => h("li", {},
        h("img", { src: src(m.photo), alt: "", loading: "lazy" }), h("span", {}, h("b", {}, m.name), h("small", {}, m.role))))));
  },
  // jobs: the employers with the most openings, each opening its own window
  jobsTall: () => {
    const e = (D("jobs")?.employers || []).filter((x) => x.jobs?.length).sort((a, b) => b.jobs.length - a.jobs.length).slice(0, 7);
    if (!e.length) return null;
    return h("div", { class: "tile-body" }, head("briefcase", "var(--icon-7)", "Most openings"),
      h("ul", { class: "sx-rows sx-emp" }, e.map((x) => h("li", {}, h("button", { type: "button", onclick: (ev) => { ev.stopPropagation(); openWindow(`job-${x.slug}`, null); } },
        h("span", {}, x.name), h("b", {}, x.jobs.length))))));
  },
  // a school district's calendar: what's next, six deep
  calendarTall: (id = "kcs") => {
    const k = D(id); if (!k?.events?.length) return null;
    const t = new Date().toISOString().slice(0, 10), next = k.events.filter((e) => e.date >= t).slice(0, 6);
    return h("div", { class: "tile-body" }, head("school", k.color, k.name),
      h("ul", { class: "sx-rows sx-cal" }, next.map((e) => h("li", {}, h("b", {}, short(new Date(`${e.date}T12:00`))), h("span", {}, e.title)))));
  },
  // food help in Kannapolis: the places and their hours
  foodTall: () => {
    const f = D("food"); const k = (f?.kannapolis || []).filter((p) => p.locations?.some((l) => l.hours));
    if (!k.length) return null;
    return h("div", { class: "tile-body" }, head("food", "var(--icon-8)", "Food help in Kannapolis"),
      h("ul", { class: "sx-rows sx-food" }, k.slice(0, 6).map((p) => h("li", {}, h("b", {}, p.name), h("small", {}, p.locations.find((l) => l.hours).hours)))));
  },
  // trash and recycling: what goes out, and the holiday changes in the next two weeks
  pickupsTall: () => {
    const w = D("waste"); if (!w) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0); const soon = (d) => { const x = new Date(`${d}T12:00`); return x >= t && x - t < 14 * 864e5; };
    const changes = [...(w.delay_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: pickups run a day late`]),
      ...(w.yard_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: no yard waste`])].sort();
    const leaf = w.leaf_season && ymd(t) >= w.leaf_season.start && ymd(t) <= w.leaf_season.end ? `Loose-leaf season, through ${short(new Date(`${w.leaf_season.end}T12:00`))}` : null;
    return h("div", { class: "tile-body" }, head("trash", "#1f8a8a", "Trash & recycling"),
      changes.length ? h("div", { class: "mini-head" }, "Holiday changes") : null,
      h("ul", { class: "sx-rows sx-cal" }, changes.map(([d, txt]) => h("li", {}, h("b", {}, short(new Date(`${d}T12:00`))), h("span", {}, txt)))),
      h("div", { class: "mini-head" }, "What goes out"),
      h("ul", { class: "sx-rows sx-food" }, (w.services || []).slice(0, 4).map((x) => h("li", {}, h("b", {}, `${x.emoji || ""} ${x.short_name || x.name}`), h("small", {}, x.short || x.every || "")))),
      leaf ? h("p", { class: "tile-meta" }, "🍂 ", leaf) : null);
  },
  // open now, or when: every place in a list, open ones first; a tap opens that place
  openNowTall: (ids, title, icon, color) => {
    const rows = ids.map((id) => [id, D(id)]).filter(([, s]) => s?.hours).map(([id, s]) => { let o = null; try { o = shopOpen(s); } catch { /* no hours today */ } return [id, s, o]; })
      .filter(([, , o]) => o).sort((a, b) => (b[2].open ? 1 : 0) - (a[2].open ? 1 : 0));
    if (!rows.length) return null;
    const anyOpen = rows.some(([, , o]) => o.open);
    return h("div", { class: "tile-body" }, head(icon, color, anyOpen ? title : "Hours today"),
      h("ul", { class: "sx-rows sx-now" }, rows.slice(0, 8).map(([id, s, o]) => h("li", {}, opener(id, h("span", { class: `sx-dot${o.open ? " on" : ""}`, "aria-hidden": "true" }), h("span", {}, h("b", {}, s.short || s.name), h("small", {}, o.label)))))));
  },
  // tonight's sky, in order: sunset, dark, the planets, the next space station pass
  skyTall: () => {
    const k = D("sky"); if (!k) return null;
    const pass = k.passes?.[0];
    const rows = [["🌇", "Sunset", hm(k.sunset)], ["🌌", "Dark", hm(k.dark)], ["🌕", k.moon.phase, `${k.moon.lit} lit`],
      ...(k.evening_planets || []).map((p) => ["🪐", `${p.name}, evening`, p.dir]), ...(k.morning_planets || []).slice(0, 2).map((p) => ["✨", `${p.name}, before dawn`, p.dir]),
      pass ? ["🛰️", "Space Station", `${short(new Date(pass.start))}, ${new Date(pass.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`] : null].filter(Boolean);
    return h("div", { class: "tile-body sx-night" }, head("moon", "var(--icon-6)", "Tonight's sky"),
      h("ul", { class: "sx-rows sx-sky" }, rows.slice(0, 7).map(([e, a, b]) => h("li", {}, h("span", { "aria-hidden": "true" }, e), h("b", {}, a), h("small", {}, b)))));
  },
  // out and about: the week's events, then the Cannon Ballers' next home games
  playTall: () => {
    const ev = D("events") ? upcomingEvents(D("events")).filter((e) => e._next - new Date() < 7 * 864e5).slice(0, 4) : [];
    const today = ymd(new Date()), games = (D("baseball")?.games || []).filter((g) => g.home && g.date >= today).slice(0, 3);
    return h("div", { class: "tile-body" }, head("star", "#2e7dd1", "Out and about"),
      ev.length ? h("div", { class: "mini-head" }, "This week") : null,
      h("ul", { class: "sx-rows sx-cal" }, ev.map((e) => h("li", {}, h("b", {}, e._onNow ? "On now" : short(e._next)), opener("events", h("span", {}, evTitle(e)))))),
      games.length ? h("div", { class: "mini-head" }, "Cannon Ballers at home") : null,
      h("ul", { class: "sx-rows sx-cal" }, games.map((g) => h("li", {}, h("b", {}, short(new Date(`${g.date}T12:00`))), opener("baseball", h("span", {}, `vs ${D("baseball").teams?.[g.opp] || g.opp}${g.time ? `, ${hm(g.time)}` : ""}`))))));
  },
  // Hall of Famers from right around here, and the next Hall of Fame birthday
  madeTall: () => {
    const N = D("ncmhof"); if (!N?.inductees) return null;
    const near = nearby(N).slice(0, 6), b = birthdays(N)[0];
    return h("div", { class: "tile-body" }, head("trophy", N.color, "From right around here"),
      h("ul", { class: "sx-rows sx-food" }, near.map((r) => h("li", {}, h("b", {}, r.p.name), h("small", {}, `${r.x.town}${r.p.year ? ` · inducted ${r.p.year}` : ""}`)))),
      b ? h("p", { class: "tile-meta sx-bd" }, "🎂 ", b.days ? `Next Hall of Fame birthday: ${b.name}, ${short(b.on)}` : `Happy birthday, ${b.name}`) : null);
  },
  // Hometown: its own widgets, each with one live line, a tap to each (the Hall of Fame has its own tile beside it)
  hometownTall: () => {
    const al = D("marlowe")?.album, k = D("ktown")?.episodes?.[0], r = D("romanda"), m = D("made");
    const rows = [
      ["marlowe", "Kameron Marlowe", al?.date ? `New album ${short(new Date(`${al.date}T12:00`))}` : D("marlowe") ? "Country singer from Kannapolis" : null],
      ["clinton", "George Clinton", D("clinton")?.tagline],
      ["ktown", "K-Town Connection", k ? `Ep. ${k.ep}: ${k.title}` : null],
      ["romanda", r?.name || "RomanDA Photography", r?.photographer ? `Photographs by ${r.photographer}` : null],
      ["made", "Made in Kannapolis", m?.name || null],
    ].filter(([id, , sub]) => D(id) && sub !== undefined);
    return h("div", { class: "tile-body" }, head("star", "#a0522d", "From Kannapolis"),
      h("ul", { class: "sx-rows sx-now" }, rows.map(([id, name, sub]) => h("li", {}, opener(id, h("span", {}, h("b", {}, name), sub ? h("small", {}, sub) : null))))));
  },
  // The front page, small: the News tab's newspaper in a tile (nameplate, the lead with its picture, the next headlines)
  frontTile: (size = "l") => {
    const { lead, rest } = frontPicks(); if (!lead) return null;
    fpFonts();
    const n = size === "tall" ? 1 : size === "m" ? 0 : 2; // as many as fit whole
    const outlet = (s) => s.links.map((l) => l.outlet).slice(0, 2).join(" · ");
    return h("div", { class: `tile-body fp fp-tile fp-tile-${size}` },
      h("div", { class: "fp-tile-mast" }, h("span", { class: "fp-tile-name" }, "Kannapolis Talk"),
        h("span", { class: "fp-tile-date" }, new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }))),
      h("div", { class: "fp-tile-lead" },
        lead.image && size !== "m" ? h("div", { class: "fp-tile-pic" }, facePic(lead.image, lead.focus)) : null,
        h("div", {}, lead.topic ? h("div", { class: "fp-kicker" }, lead.topic) : null,
          h("h3", { class: "fp-tile-hed" }, extA(lead, lead.title)),
          size === "l" && lead.dek ? h("p", { class: "fp-tile-dek" }, lead.dek) : null,
          h("p", { class: "fp-tile-src" }, outlet(lead)))),
      n ? h("ul", { class: "fp-tile-more" }, rest.slice(0, n).map((s) => h("li", {}, extA(s, s.title), h("small", {}, outlet(s))))) : null);
  },
  // Fun: a menu of things to do and play, each with its newest or next, a tap to each
  funTall: () => {
    const today = ymd(new Date()), al = D("marlowe")?.album, kt = D("ktown")?.episodes?.[0]; // the Entertainment tab's own (the puzzles are News's; KTV has its own tile beside it)
    const home = (D("baseball")?.games || []).find((g) => g.home && g.date >= today), adult = D("gem")?.prices?.find((p) => /adult/i.test(p.who));
    const rows = [
      ["gem", "🎬", "The Gem Theatre", adult ? `Movies, ${adult.price} for adults` : D("gem")?.tagline],
      ["baseball", "⚾", "Cannon Ballers", home ? `Next home game ${short(new Date(`${home.date}T12:00`))}` : null],
      ["marlowe", "🎸", "Kameron Marlowe", al?.date ? `New album ${short(new Date(`${al.date}T12:00`))}` : "Country singer from Kannapolis"],
      ["ncmhof", "🎵", "NC Music Hall of Fame", "Right here in Kannapolis, free to visit"],
      ["pickleball", "🏓", D("pickleball")?.name || "Pickleball", D("pickleball")?.kind],
      ["ktown", "🎙️", "K-Town Connection", kt ? `Ep. ${kt.ep}: ${kt.title.split(" | ")[0]}` : null],
    ].filter(([id]) => D(id));
    return h("div", { class: "tile-body" }, head("star", "#2e7dd1", "Things to do"),
      h("ul", { class: "sx-rows sx-now" }, rows.map(([id, e, name, sub]) => h("li", {}, opener(id, h("span", { class: "sx-emoji", "aria-hidden": "true" }, e), h("span", {}, h("b", {}, name), sub ? h("small", {}, sub) : null))))));
  },
  // A glance tile (Brad, Dec. 23, 2026: "less information per tile, leaving all the info on the accompanying page/card"):
  // its name, one fact, a few words, at most one action; everything else is in the window it opens
  glance: ({ icon, color, title, big, label, action }) => h("div", { class: "tile-body gl" }, head(icon, color, title),
    big ? h("b", { class: "gl-big" }, big) : null, label ? h("span", { class: "gl-label" }, label) : null,
    action ? h("a", { class: "gl-act", href: action.href, ...(action.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {}), onclick: (e) => e.stopPropagation() }, action.label) : null),
  // the water's one fact, in the words and source the City Water & Sewer tile uses (its badge)
  waterGlance: () => {
    const ws = D("watersewer"); if (!ws) return null;
    let big = null, label = null;
    try { const b = qualityBadges(ws, { compact: true, one: true }), first = b.querySelector(".wsw-badge"); big = first?.querySelector("b")?.textContent; label = first?.querySelector("small")?.textContent; } catch { /* the window has it */ }
    return SHAPED.glance({ icon: "waves", color: "#2a78d6", title: "Water & sewer", big, label, action: { href: `tel:${ws.phone.replace(/\D/g, "")}`, label: "Report a problem, 24/7" } });
  },
  // trains: the next six, both ways
  trainTall: () => {
    const tr = D("train"); if (!tr) return null;
    const next = nextTrains(tr, { n: 6 });
    return next.length ? h("div", { class: "tile-body" }, head("train", "var(--icon-1)", "NC By Train"),
      h("ul", { class: "sx-rows" }, next.map((t) => trainRow(tr, t, { compact: true })))) : null;
  },
};


export const PROTOS = [["pinwheel", "Modular Pinwheel"], ["hopscotch", "Modified Hopscotch"], ["versailles", "Cyprus"], ["basketweave", "Large Basketweave"],
  ["bento", "Bento grid"], ["bento2", "Bento grid 2"], ["shapes", "New tile shapes"], ["stories", "Clusters"], ["treemap", "Treemap"]];

/** The prototype bar: what this is, and the others. */
export const protoNav = (current) => h("nav", { class: "b2-protos", "aria-label": "Prototypes" },
  h("span", { class: "b2-badge" }, "Prototype · local only"),
  PROTOS.map(([slug, name]) => h("a", { href: `/prototype/${slug}/`, "aria-current": slug === current ? "page" : null }, name)));
