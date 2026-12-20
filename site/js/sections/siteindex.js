// The Index: every widget on the site in alphabetical order under big letter headings, like the index at the back of a
// book (Brad, Dec. 20, 2026: "maybe the site should have a classic, book-style table of contents"; "the point is for
// mobile users to use quickly"; "I would like it to be in alphabetical order with big letter headings, A, B, C, etc.";
// "yes, an Index"). Built from the windows the site registers, so a new widget appears on its own. A strip of letters
// at the top jumps to each one; a tap on a name opens that widget.
import { h, fill, CARD } from "../ui.js";
import { chip, windowList, openWindow } from "../os.js";
import { tabById, categoryOf } from "../tabs.js";

/** Sorting and lettering ignore a leading "The" and anything that isn't a letter or digit. */
const key = (t) => t.replace(/^the\s+/i, "").replace(/^[^A-Za-z0-9]+/, "");
const letterOf = (t) => { const c = key(t)[0]?.toUpperCase() || "#"; return /[A-Z]/.test(c) ? c : "#"; };
const ABC = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

/** The Index's tile: a few big letters, like the thumb tabs on a dictionary. */
export function indexTile(size, head) {
  const n = windowList().filter((w) => w.id !== "index").length;
  return h("div", { class: "tile-body ix-tile" }, head("book", "#8a6d3b", "Index"),
    h("div", { class: "ix-tile-abc", "aria-hidden": "true" }, (CARD ? [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"] : [..."ABCDEFG"].slice(0, size === "s" ? 4 : 7)).map((L) => h("b", {}, L))),
    h("p", { class: "tile-meta" }, `All ${n} widgets, A to Z`));
}

export function renderIndex() {
  const body = document.getElementById("index-body");
  const list = windowList().filter((w) => w.id !== "index" && document.getElementById(w.id))
    .sort((a, b) => key(a.title).localeCompare(key(b.title), "en", { sensitivity: "base" }));
  const groups = new Map();
  for (const w of list) { const L = letterOf(w.title); if (!groups.has(L)) groups.set(L, []); groups.get(L).push(w); }
  /** Scroll the window's own body so the letter lands just under the sticky strip. */
  const go = (L) => (e) => {
    e.preventDefault();
    const el = document.getElementById(`ix-${L}`), strip = el?.closest(".ix")?.querySelector(".ix-strip");
    let box = el?.parentElement; while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement;
    if (!el || !box) return;
    box.scrollBy({ top: el.getBoundingClientRect().top - strip.getBoundingClientRect().bottom - 4 });
  };
  fill(body, h("div", { class: "ix" },
    h("nav", { class: "ix-strip", "aria-label": "Jump to a letter" }, ABC.filter((L) => L !== "#" || groups.has("#")).map((L) =>
      groups.has(L) ? h("button", { type: "button", onclick: go(L), "aria-label": `Jump to ${L === "#" ? "numbers" : L}` }, L) : h("span", { "aria-hidden": "true" }, L))),
    h("p", { class: "tile-meta ix-count" }, `${list.length} widgets, A to Z.`),
    ...ABC.filter((L) => groups.has(L)).map((L) => [L, groups.get(L)]).map(([L, ws]) => h("div", { class: "ix-letter", id: `ix-${L}` },
      h("h3", { class: "ix-big" }, L),
      h("ul", { class: "ix-list", role: "list" }, ws.map((w) => h("li", {},
        h("a", { href: `#${w.id}`, class: "ix-item", onclick: (e) => { e.preventDefault(); openWindow(w.id, null, { via: "index" }); } },
          chip(w.icon, w.color, w.ink),
          h("span", { class: "ix-name" }, w.title),
          h("span", { class: "ix-dots", "aria-hidden": "true" }),
          h("span", { class: "ix-tab" }, tabById(categoryOf(w.id))?.short || tabById(categoryOf(w.id))?.name || "")))))))));
}
