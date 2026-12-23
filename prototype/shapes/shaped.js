// The new shapes' builders (tall and banner), shared by the New tile shapes and Clusters prototypes.
import { chip } from "kdash/os.js";
import { h } from "kdash/ui.js";
import { items, shopStatus, shopButton, where, shopLogo } from "kdash/sections/shop.js";
import { upcomingEvents, whenLabel, evTitle, fmtTime } from "kdash/sections/events.js";
import { nextTrains, trainRow } from "kdash/sections/train.js";

export const D = (name) => window.KDASH_DATA?.[`${name}.json`] ?? null;
export const head = (icon, color, title, extra = null) => h("div", { class: "tile-head" }, chip(icon, color), h("span", { class: "tile-title" }, title), extra);
const src = (p) => (/^(https?:|\/)/.test(p) ? p : `/${p}`);
export const short = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

// ---- the new shapes, one builder per widget ----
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
