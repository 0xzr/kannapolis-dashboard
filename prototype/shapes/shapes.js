// New tile shapes: Home's 4-column grid has small 1×1, medium 2×1, large 2×2 and extra large 4×2. This adds the two
// it lacks: tall (1 column × 2 rows) and banner (the full row, 1 row high), built (shaped.js) from the real data with
// the site's own helpers; a tap opens the real window.
import { tileDefList, buildTile } from "kdash/os.js";
import { h } from "kdash/ui.js";
import { SHAPED, protoNav } from "/prototype/shapes/shaped.js";

// the layout: [tile id, size] for real tiles; [id, "tall" | "banner", builder, opens] for the new shapes
const PLAN = [
  // today: weather beside a tall column of events and a tall train board
  ["weather", "l"], ["eventsTall", "tall", SHAPED.eventsTall, "events"], ["trainTall", "tall", SHAPED.trainTall, "train"],
  ["gas", "m"], ["meetings", "m"], ["incidents", "m"], ["news", "m"],
  ["missing", "l"], ["library", "m"], ["rider", "s"], ["alerts", "s"],
  // local shops: full-row banners with six things each, tall cards between them
  ["ellestique", "banner", () => SHAPED.shopBanner("ellestique"), "ellestique"],
  ["eatcakes", "l"], ["surcee", "tall", () => SHAPED.shopTall("surcee"), "surcee"], ["spicetea", "tall", () => SHAPED.shopTall("spicetea"), "spicetea"],
  ["sweetest", "banner", () => SHAPED.shopBanner("sweetest"), "sweetest"],
  ["jems", "tall", () => SHAPED.shopTall("jems"), "jems"], ["ktownmerch", "tall", () => SHAPED.shopTall("ktownmerch"), "ktownmerch"], ["girlgrind", "l"],
  ["cookcattle", "banner", () => SHAPED.shopBanner("cookcattle"), "cookcattle"],
  ["falls", "banner", () => SHAPED.shopBanner("falls"), "falls"],
  ["cardiacs", "tall", () => SHAPED.shopTall("cardiacs"), "cardiacs"], ["lennon", "tall", () => SHAPED.shopTall("lennon"), "lennon"],
  ["oldarmormerch", "tall", () => SHAPED.shopTall("oldarmormerch"), "oldarmormerch"], ["halfmoon", "tall", () => SHAPED.shopTall("halfmoon"), "halfmoon"],
  // the rest, as on Home
  ["council", "l"], ["sky", "l"], ["ktv", "l"], ["crossword", "s"], ["slide", "s"], ["quarry", "m"],
  ["compass", "l"], ["parks", "m"], ["ncmhof", "m"], ["ccm", "m"], ["drought", "m"], ["water", "m"],
  ["dixie", "l"], ["pickleball", "m"], ["sundial", "m"], ["job-uncc", "l"], ["job-federal", "s"], ["job-ccs", "s"],
  ["job-rss", "s"], ["job-statejobs", "s"], ["romanda", "xl"], ["winterbreak", "l"], ["commissioners", "m"], ["rowan", "m"],
  ["debt-service", "s"], ["g-debt-policy", "s"], ["growth", "m"], ["land", "m"], ["about", "m"],
];

function draw() {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  let grid = document.getElementById("shapes");
  if (!grid) document.getElementById("home").after(grid = h("div", { id: "shapes", class: "home-grid sx", "aria-label": "Widgets" }));
  grid.replaceChildren(...PLAN.map(([id, size, build, opens]) => {
    if (!build) return defs.has(id) ? buildTile(defs.get(id), size) : null;
    const real = defs.get(opens);
    const el = buildTile({ id, opens, label: real?.label, build }, size);
    if (el && real) el.dataset.tile = opens; // its ear color and category follow the real widget
    return el;
  }).filter(Boolean));
  document.body.classList.add("proto-sx");
}

document.querySelector("#main")?.prepend(protoNav("shapes"));
draw();
setInterval(draw, 10 * 60e3);
