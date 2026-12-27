// Goldilocks (Brad, Dec. 26, 2026: "we're going to call it 'Goldilocks' because it's just the right amount of
// information and legibility and understanding and usability"): a window as parts, each a lead-in with one big fact
// and a row of glance tiles packed without gaps. First built for Greenways & Trails, then Parks & Recreation.
import { h } from "./ui.js";
import { SHAPED, watchViz, capFirst, titleCase } from "./sections/clustertiles.js";

/** Spans that fill every row: each item its weight, the last in a row stretched to the row's end (no blank spots). */
export function spans(weights, cap) {
  const out = []; let left = cap, rows = weights.length ? 1 : 0;
  weights.forEach((w, i) => {
    w = Math.min(w, cap);
    if (w > left) { out[out.length - 1] += left; left = cap; rows++; }
    out.push(w); left -= w;
    if (i === weights.length - 1 && left > 0 && left < cap) out[out.length - 1] += left;
  });
  return { out, rows };
}

/** One part of the window in Home's style: a lead-in with its big fact, then glance tiles packed without gaps.
 *  tiles: [{ el, w }] (w: how many of a row's three columns it takes on a computer; two on a phone). */
export function part({ id, name, color, big, unit, label, lede, tiles, cols = 3, open = null, more = null, extra = null, deco = null }) {
  tiles = tiles.filter(Boolean);
  tiles.forEach((t) => { t.el.dataset.w = t.w || 1; if (t.wp) t.el.dataset.wp = t.wp; }); // wp: its width on a phone, when not w
  const lead = h("article", { class: "tile-w size-tall cl-story-tile tt-lead", style: `--cl:${color}` }, deco,
    open ? h("button", { class: "tile-open", type: "button", "aria-label": open.label, onclick: open.go }) : null,
    h("div", { class: "tile-body cl-story" }, h("h2", { class: "cl-kicker" }, name),
      big ? h("div", { class: "cl-big" }, h("b", {}, titleCase(String(big))), unit ? h("span", { class: "cl-big-unit" }, titleCase(unit)) : null, h("span", { class: "cl-big-label" }, capFirst(label))) : null,
      lede ? h("p", { class: "cl-lede" }, lede) : null, more ? h("p", { class: "cl-more" }, more) : null, extra));
  const grid = h("div", { class: `tt-tiles${cols === 4 ? " c4" : ""}`, "data-cols": cols }, tiles.map((t) => t.el));
  repack(grid);
  const el = h("section", { class: "cl cl-glance tt-cl tt-part", id, style: `--cl:${color}`, "aria-label": name }, lead, grid);
  requestAnimationFrame(() => watchViz(el));
  return el;
}

/** Spans for a part's tiles that are showing (a filter can hide some), so every row stays full. */
export function repack(grid) {
  const shown = [...grid.children].filter((t) => !t.hidden), cols = +grid.dataset.cols || 3;
  const d = spans(shown.map((t) => +t.dataset.w || 1), cols), p = spans(shown.map((t) => Math.min(+t.dataset.wp || +t.dataset.w || 1, 2)), 2);
  shown.forEach((t, i) => { t.style.setProperty("--sd", d.out[i]); t.style.setProperty("--sp", p.out[i]); });
}

/** A glance tile in a part: a tap opens `to` (a link, or a function), with at most one button of its own; `extra`
 *  (the amenities) goes above the button. */
export function gTile(o, to, label, extra = null) {
  const open = typeof to === "function" ? h("button", { class: "tile-open", type: "button", "aria-label": label, onclick: to })
    : to ? h("a", { class: "tile-open", href: to, ...(/^https?:/.test(to) ? { target: "_blank", rel: "noopener" } : {}), "aria-label": label }) : null;  // the site's own pages in the same tab
  const body = SHAPED.glance({ opens: "trails", ...o });
  if (extra) body.insertBefore(extra, body.querySelector(".gl-act"));
  return h("article", { class: "tile-w size-s tt-gt" }, open, body);
}

