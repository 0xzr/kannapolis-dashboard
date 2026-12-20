// Eat Cakes Bakery (141 West Ave, downtown; owner Donna): open now, how to order (Bakesy online for cakes, cupcakes,
// cheesecakes and cookie cakes; a phone call for everything else; no texts or messages), starting prices and flavors,
// the policies, the cinnamon roll pan and a gallery of its cakes. From data/manual/eatcakes.json (machine-parsed from
// Explore Cabarrus and its Facebook page's hours; prices, flavors and policies read daily from its Bakesy page by
// etl/build_eatcakes.py, in the "Refresh jobs" workflow).
import { h, fill } from "../ui.js";
import { shopOpen } from "./shop.js";
import { hoursTable } from "./made.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;

function status(b) {
  const st = shopOpen(b);
  return h("span", { class: `pk-status ${st.open ? "open" : ""}` }, st.open ? "● " : "○ ", st.label.replace(/^Closed · o/, "O"));
}

const logo = (b, cls) => h("span", { class: `el-logo ${cls} ec-logo` }, h("img", { src: b.logo, alt: "Eat Cakes Bakery logo" }));

const buttons = (b, { compact = false } = {}) => h("div", { class: "el-btns" },
  h("a", { class: `btn-primary el-call${compact ? " compact" : ""}`, href: tel(b.phone) }, "📞 Call to order"),
  ext(b.order, "🎂 Order online ↗", `pill-btn el-shop-2${compact ? " compact" : ""}`));

/** The owner at the right of the header (medium and up), like the other shops. */
function headWithOwner(b, size, head) {
  const hd = head("cake", b.color, "Eat Cakes Bakery");
  if (b.owner_photo && size !== "s") {
    hd.classList.add("tile-head-chief");
    hd.append(h("div", { class: "tile-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, b.owner), h("span", {}, "Owner")),
      h("img", { src: b.owner_photo, alt: b.owner_photo_alt, loading: "lazy" })));
  }
  return hd;
}

/** "Cakes from $45 · Cheesecakes from $35 …": the lowest starting price of each. */
function fromPrices(b, n = 4) {
  return h("ul", { class: "ec-from", role: "list" }, b.menu.slice(0, n).map((m) => {
    const from = m.sizes.map((s) => s[1]).find(Boolean);
    return h("li", {}, h("span", { "aria-hidden": "true" }, m.icon), h("b", {}, m.title), h("small", {}, from || "by the dozen"));
  }));
}

const photos = (b, n, cls = "") => h("div", { class: `ec-photos ${cls}` }, b.gallery.slice(0, n).map((g) => h("img", { src: g.src, alt: g.alt, loading: "lazy" })));

export function eatCakesTile(b, size, head) {
  const top = h("div", { class: "lib-tile-head" }, headWithOwner(b, size, head), logo(b, size));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, "Bakery · downtown"), status(b),
    h("p", { class: "tile-meta el-where" }, "📍 ", b.address_short, " · ", h("a", { href: tel(b.phone) }, b.phone)));
  if (size === "s") return h("div", { class: "tile-body" }, top, info);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-m" },
    h("div", {}, info, buttons(b, { compact: true })), h("div", {}, photos(b, 2, "m"))));
  if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top ec-l" },
    h("div", {}, info, h("div", { class: "mini-head" }, "Starting prices"), fromPrices(b), buttons(b, { compact: true })), photos(b, 3, "l")));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top ec-xl" },
    h("div", { class: "el-xl-side" }, info, h("div", { class: "mini-head" }, "Starting prices"), fromPrices(b),
      h("p", { class: "tile-meta" }, "🧁 Cakes, cupcakes, cheesecakes and cookie cakes: order online or call. Everything else: call."),
      buttons(b, { compact: true })),
    photos(b, 6, "xl")));
}

function menuCard(m) {
  return h("section", { class: "card ec-menu" }, h("h3", {}, `${m.icon} ${m.title}`),
    h("ul", { class: "ec-sizes", role: "list" }, m.sizes.map(([size, price, feeds]) => h("li", {},
      h("span", {}, size), feeds ? h("small", {}, feeds) : null, price ? h("b", {}, price) : null))),
    h("p", {}, h("b", {}, "Flavors: "), m.flavors.join(", ")),
    h("p", { class: "tile-meta" }, m.note));
}

export function renderEatCakes(b) {
  const root = document.getElementById("eatcakes-body");
  const f = b.featured;
  fill(root,
    h("section", { class: "card el-hero ec-hero" }, logo(b, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, "Bakery · West Avenue, downtown"),
        status(b), h("p", { class: "el-tagline" }, b.tagline),
        h("p", { class: "tile-meta" }, ext(b.map, `${b.address} ↗`), " · ", h("a", { href: tel(b.phone) }, b.phone))),
      h("div", { class: "el-hero-actions" }, buttons(b), ext(b.map, "Directions ↗", "pill-btn"))),
    h("img", { class: "ec-banner", src: b.banner, alt: "Eat Cakes Bakery cupcakes with yellow and pink swirls, candy lemon slices and cherries", loading: "lazy" }),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "How to order"),
        h("ul", { class: "ph-games big", role: "list" }, b.how_to_order.map((o) => h("li", {}, h("span", { "aria-hidden": "true" }, o.icon),
          h("div", {}, h("b", {}, o.what), h("p", {}, o.how))))),
        buttons(b),
        h("ul", { class: "ph-rate-list ec-policies", role: "list" }, b.policies.map(([w, v]) => h("li", {}, h("span", {}, w), h("b", {}, v)))),
        h("p", { class: "tile-meta" }, b.confirm_note)),
      h("section", { class: "card" }, h("h3", {}, "Hours"), hoursTable(b), h("p", { class: "tile-meta" }, b.hours_note),
        h("figure", { class: "ec-store" }, h("img", { src: b.storefront.src, alt: b.storefront.alt, loading: "lazy" })))),
    h("p", { class: "tile-meta ec-prices-note" }, b.prices_note),
    h("div", { class: "ec-menus" }, b.menu.map(menuCard)),
    h("section", { class: `card ec-feature${f.photo ? "" : " no-photo"}` }, f.photo ? h("img", { src: f.photo, alt: `${f.name}: six cinnamon rolls in a pan`, loading: "lazy" }) : null,
      h("div", {}, h("div", { class: "bb-next-label" }, "Featured"), h("h3", {}, f.name, " · ", f.price), f.detail ? h("p", {}, f.detail) : null,
        h("p", { class: "tile-meta" }, "Order it on Bakesy or call."))),
    h("section", { class: "card" }, h("h3", {}, "From the bakery"), photos(b, b.gallery.length, "all")),
    h("section", { class: "card" }, h("h3", {}, "About Eat Cakes"),
      h("div", { class: "el-owner-card" }, h("img", { src: b.owner_photo, alt: b.owner_photo_alt, loading: "lazy" }),
        h("div", {}, h("b", {}, b.owner), h("span", {}, "Owner, Eat Cakes Bakery"))),
      h("p", {}, `“${b.bio}”`),
      h("p", { class: "el-links" }, "Follow along: ", b.social.flatMap((s, i) => [i ? " · " : null, ext(s.url, `${s.label} ↗`)]))),
    h("p", { class: "note" }, "Prices, flavors and policies are read daily from the bakery's ", ext(b.site, "Bakesy page"),
      "; hours from its Facebook page; the address from Explore Cabarrus. Prices are starting prices; call to check before you go."));
}
