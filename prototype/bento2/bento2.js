// Bento grid 2: Home's real tiles (the site's own builders, sizes and styles) in one continuous bento grid, ordered and
// sized for usefulness, with no chapter headings. Shops are large so their new arrivals show. A tap opens the real
// widget window. Runs after main.js (see index.html); draws into its own grid, so the app's own Home redraws don't touch it.
import { tileDefList, buildTile } from "kdash/os.js";
import { h } from "kdash/ui.js";

// what helps most, first: today's conditions and safety, then what's happening, then local shops and the rest
const PLAN = [
  ["weather", "l"], ["missing", "l"], ["incidents", "m"], ["gas", "l"], ["events", "l"], ["meetings", "m"],
  ["alerts", "l"], ["news", "m"], ["library", "m"], ["train", "s"], ["rider", "s"], ["council", "l"],
  ["sky", "l"], ["ktv", "l"], ["crossword", "s"], ["slide", "s"], ["quarry", "l"], ["compass", "l"],
  ["eatcakes", "l"], ["surcee", "l"], ["ellestique", "l"], ["girlgrind", "l"], ["spicetea", "l"], ["sweetest", "l"],
  ["parks", "m"], ["ncmhof", "m"], ["ccm", "m"], ["drought", "m"], ["water", "m"], ["dixie", "l"], ["pickleball", "l"],
  ["romanda", "xl"], ["sundial", "m"], ["job-uncc", "l"], ["job-federal", "s"], ["job-ccs", "s"], ["job-rss", "s"],
  ["job-statejobs", "s"], ["winterbreak", "l"], ["commissioners", "m"], ["rowan", "m"], ["debt-service", "s"],
  ["g-debt-policy", "s"], ["growth", "m"], ["land", "m"], ["about", "l"],
];

const PROTOS = [["pinwheel", "Modular Pinwheel"], ["hopscotch", "Modified Hopscotch"], ["versailles", "Cyprus"], ["basketweave", "Large Basketweave"],
  ["bento", "Bento grid"], ["bento2", "Bento grid 2"], ["shapes", "New tile shapes"], ["stories", "Clusters"], ["treemap", "Treemap"]];

function draw() {
  const home = document.getElementById("home");
  const onHome = [...home.querySelectorAll(".tile-w")].map((t) => [t.dataset.tile, t.dataset.size]);
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  const planned = new Set(PLAN.map(([id]) => id));
  const order = [...PLAN, ...onHome.filter(([id]) => !planned.has(id))].filter(([id]) => defs.has(id));
  let grid = document.getElementById("bento2");
  if (!grid) {
    grid = h("div", { id: "bento2", class: "home-grid b2", "aria-label": "Widgets, as a bento grid" });
    home.after(grid);
  }
  grid.replaceChildren(...order.map(([id, size]) => buildTile(defs.get(id), size)).filter(Boolean));
  document.body.classList.add("proto-b2");
}

// the prototype bar: what this is, and the others
document.querySelector("#main")?.prepend(h("nav", { class: "b2-protos", "aria-label": "Prototypes" },
  h("span", { class: "b2-badge" }, "Prototype · local only"),
  PROTOS.map(([slug, name]) => h("a", { href: `/prototype/${slug}/`, "aria-current": slug === "bento2" ? "page" : null }, name))));
draw();
setInterval(draw, 10 * 60e3); // the tiles follow the clock, like Home
