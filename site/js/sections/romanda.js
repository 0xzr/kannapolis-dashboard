// RomanDA Photography: David's photos of Kannapolis (romandaphotography.com), featured with his blessing (Dec. 13, 2026).
// The newest gallery leads (the Christmas Parade the morning after), then his other portfolio galleries. Every photo is
// the watermarked preview his own site shows, linked to its page there, where it can be ordered or downloaded without
// the logo. From data/generated/romanda.json (etl/build_romanda.py: his Zenfolio galleries, read daily) and
// data/manual/romanda.json (his About page).
import { h, fill } from "../ui.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const day = (iso, opts = { month: "short", day: "numeric", year: "numeric" }) => new Date(`${iso}T12:00`).toLocaleDateString("en-US", opts);
const titled = (t) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t); // "BIRDS" -> "Birds"
// a gallery in one of his folders says which ("Kannapolis: Misc Shots"), unless its title already does ("2026 Kannapolis Christmas Parade")
const named = (g) => (g.folder && !g.title.toLowerCase().includes(g.folder.toLowerCase()) ? `${g.folder}: ${titled(g.title)}` : titled(g.title));
const portrait = (r, cls) => h("span", { class: `rd-portrait ${cls}` }, h("img", { src: r.portrait, alt: "David of RomanDA Photography" }));
const img = (p, alt, cls = "") => h("img", { class: cls, src: p.src, alt, loading: "lazy", width: p.w > p.h ? 480 : Math.round(480 * p.w / p.h), height: p.w > p.h ? Math.round(480 * p.h / p.w) : 480 });

/** "410 photos, taken Dec. 12, 2026" */
const about = (g) => `${g.count.toLocaleString()} photos${g.date ? `, taken ${day(g.date)}` : ""}`;

/** The newest gallery, if it's from the last two weeks: "New" on the tile. */
export const freshGallery = (r, now = new Date()) => {
  const g = r?.galleries?.[0];
  return g?.date && (now - new Date(`${g.date}T12:00`)) / 864e5 <= 14 ? g : null;
};

export function romandaTile(r, size, head) {
  const g = r.galleries[0], picks = g.picks?.length ? g.picks : g.covers;
  // David's name beside his face, like a department chief's on the City tiles (Brad, Dec. 13, 2026)
  const top = head("camera", r.color, r.name);
  top.classList.add("tile-head-chief");
  top.append(h("div", { class: "tile-chief rd-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, r.full_name), h("span", {}, "Photographer")),
    h("img", { src: r.portrait, alt: `${r.full_name}, RomanDA Photography` })));
  const n = { s: 1, m: 2, l: 4, xl: 6 }[size] || 4;
  const shots = picks.filter((p) => p.w >= p.h).slice(0, n); // landscape ones fill the strip evenly
  const caption = h("div", { class: "rd-caption" },
    h("div", { class: "bb-next-label" }, freshGallery(r) ? "New photos" : "Latest gallery"),
    h("b", {}, named(g)), h("span", { class: "tile-meta" }, about(g)));
  return h("div", { class: "tile-body rd-body" }, top,
    h("div", { class: `rd-strip n${shots.length}` }, shots.map((p, i) => img(p, i ? "" : `${named(g)}, by RomanDA Photography`))),
    caption, size === "s" ? null : h("p", { class: "tile-meta rd-by" }, `${r.full_name}'s photos of Kannapolis: prints and downloads`));
}

export function renderRomanda(r) {
  const [g, ...rest] = r.galleries;
  const picks = g.picks?.length ? g.picks : g.covers;
  fill(document.getElementById("romanda-body"),
    h("section", { class: "card el-hero rd-hero", style: `--el-color:${r.color}` }, portrait(r, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, "Kannapolis-area photographer"),
        h("h3", { class: "rd-name" }, r.name), h("p", {}, r.bio),
        h("p", { class: "el-links" }, ext(r.facebook, "Facebook ↗"), " · ", ext(r.instagram, "Instagram ↗"), " · ", ext(r.site, "romandaphotography.com ↗"))),
      h("div", { class: "el-hero-actions" }, ext(g.url, `📸 See all ${g.count.toLocaleString()} photos ↗`, "btn-primary"), ext(r.portfolio, "All galleries ↗", "pill-btn"))),

    h("h3", { class: "about-h" }, named(g)),
    h("p", { class: "rd-sub" }, `${about(g)}. Tap a photo to see it full size on David's site, and to order a print or download it without the logo.`),
    h("div", { class: "rd-grid" }, picks.map((p, i) => h("a", { href: p.url, target: "_blank", rel: "noopener", "aria-label": `${named(g)}: photo ${i + 1} on RomanDA Photography` },
      img(p, "")))),
    h("p", { class: "rd-more" }, ext(g.url, `See all ${g.count.toLocaleString()} photos ↗`)),
    h("div", { class: "card rd-buy" }, h("b", {}, "🖼️ Prints & downloads"), h("p", {}, r.buy)),

    rest.length ? h("h3", { class: "about-h" }, "More galleries") : null,
    rest.length ? h("div", { class: "rd-galleries" }, rest.map((x) => h("a", { class: "card rd-gallery", href: x.url, target: "_blank", rel: "noopener" },
      h("div", { class: "rd-cover" }, x.covers.slice(0, 4).map((p) => img(p, ""))),
      h("b", {}, `${named(x)} ↗`), h("span", { class: "tile-meta" }, `${x.count.toLocaleString()} photos${x.date ? ` · ${day(x.date, { month: "short", year: "numeric" })}` : ""}`)))) : null,

    h("p", { class: "note" }, "Photos © RomanDA Photography, shown with David's permission. They're the watermarked previews from ",
      ext(r.portfolio, "his portfolio galleries"), ", read once a day through Zenfolio's public API, and each one links to its page on his site. About David: ",
      ext(r.about_page, "his About page"), ". Prints and downloads: David, Dec. 13, 2026."));
}
