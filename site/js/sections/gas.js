// Gas Prices (Transportation tab): bradspry/kannapolis-gas's "Friday Fill-up", read daily. The cheapest regular
// and diesel near Kannapolis (GasBuddy, plus stations read from their own sites), ranked by posted price
// (like gas_prices.py --no-rewards), and aviation fuel at Concord-Padgett and Mid-Carolina Regional (AirNav).
import { shareBar } from "../share.js";
import { h, fill } from "../ui.js";
import { miniMap, majorRoads } from "../minimap.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
export const usd = (v) => `$${v.toFixed(2)}`;
const cents = (v) => `${Math.round(v * 100)}¢`;
const parseDay = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const dayText = (s, o = { month: "short", day: "numeric" }) => parseDay(s).toLocaleDateString("en-US", o);
const short = (a) => a.replace(/^\d+\s+/, "");
export const GAS_COLOR = "#e8562a";

export function ago(iso, now = Date.now()) {
  if (!iso) return null;
  const m = Math.round((now - new Date(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`;
}

export const cheapest = (g, grade = "regular") => g.grades[grade]?.stations[0];

/** "▼ 3¢ since Nov 17" (prices: down is good news, so no red/green, just the arrow and words). */
export function trendText(t) {
  if (!t) return null;
  if (t.direction === "steady") return `Steady since ${dayText(t.since)}`;
  return `${t.direction === "up" ? "▲ Up" : "▼ Down"} ${cents(Math.abs(t.delta))} since ${dayText(t.since)}`;
}

/** Big price for one station: posted price and station. */
export function bigPrice(s, { label = "Regular", compact = false } = {}) {
  return h("div", { class: `gs-big${compact ? " compact" : ""}` },
    h("div", { class: "bb-next-label" }, `Cheapest ${label.toLowerCase()}`),
    h("div", { class: "gs-price" }, h("b", {}, usd(s.price)), h("small", {}, "/gal")),
    h("div", { class: "gs-where" }, h("b", {}, s.name), " · ", short(s.address)));
}

/** Ranked list rows: posted price, station, street. */
export function list(stations, n, { from = 0, numbered = true } = {}) {
  return h("ol", { class: "gs-list", start: from + 1 }, stations.slice(from, from + n).map((s, i) =>
    h("li", {}, numbered ? h("span", { class: "gs-n" }, from + i + 1) : null, h("b", { class: "gs-p" }, usd(s.price)),
      h("span", { class: "gs-name" }, s.name, h("small", {}, short(s.address))))));
}

/** Aviation rows: price, airport, fuel and service. */
export function avList(g, n) {
  return h("ul", { class: "gs-list av", role: "list" }, g.aviation.slice(0, n).map((a) =>
    h("li", {}, h("b", { class: "gs-p" }, usd(a.price)), h("span", { class: "gs-name" }, a.fuel, h("small", {}, `${a.code} · ${a.service}`)))));
}

export function areaLine(g) {
  const nc = g.area?.["North Carolina"], us = g.area?.["United States"];
  return nc ? h("p", { class: "tile-meta" }, `NC average ${usd(nc.average_price)}${us ? ` · U.S. ${usd(us.average_price)}` : ""}`) : null;
}

/** Map of the ranked regular stations, numbered, with the city limits. */
export function stationMap(g, boundaries, { cls = "", grade = "regular", n = 10, aspect = 0.8, roads = null } = {}) {
  const st = g.grades[grade].stations.slice(0, n).filter((s) => s.lat != null);
  // Framed on the stations (with a margin), not the whole city: they sit close together along I-85.
  const lons = st.map((s) => s.lon), lats = st.map((s) => s.lat), m = 0.012;
  const fit = [[Math.min(...lons) - m, Math.min(...lats) - m], [Math.max(...lons) + m, Math.max(...lats) + m]];
  return miniMap({ boundaries, fit, aspect, pad: 0.04, cls: `gs-map ${cls}`, roads: majorRoads(roads), label: `Map of the ${st.length} cheapest ${grade} stations near Kannapolis, numbered by price`,
    points: st.map((s, i) => ({ lon: s.lon, lat: s.lat, r: i ? 30 : 38, num: i + 1, fill: i ? "var(--gs-dot)" : GAS_COLOR, cls: i ? "" : "best",
      title: `${i + 1}. ${s.name}, ${s.address}: ${usd(s.price)}` })).reverse() });
}

function table(stations, grade) {
  return h("div", { class: "table-wrap" }, h("table", { class: "gs-table" },
    h("thead", {}, h("tr", {}, ["#", "Price", "Station", "Reported"].map((x, i) => h("th", { scope: "col", class: i === 1 ? "num" : null }, x)))),
    h("tbody", {}, stations.map((s, i) => h("tr", {},
      h("td", {}, i + 1), h("td", { class: "num" }, h("b", {}, usd(s.price))),
      h("td", {}, ext(s.url, s.name), h("small", { class: "gs-addr" }, `${s.address}${s.city ? `, ${s.city}` : ""}`)),
      h("td", {}, s.updated ? ago(s.updated) : "from its own site"))))),
    h("p", { class: "tile-meta" }, `${grade} ranked by posted price.`));
}

/** A notice in force now (data/manual/gas.json notices): the NC gas tax suspension, with days left. */
export function activeNotice(g, now = new Date()) {
  const today = now.toLocaleDateString("en-CA");
  const n = (g.notices || []).find((x) => today >= (x.show_from || "") && today <= x.until);
  if (!n) return null;
  const days = Math.round((new Date(`${n.until}T12:00`) - new Date(`${today}T12:00`)) / 864e5);
  return { ...n, days, left: n.left || (days === 0 ? "ends today" : days === 1 ? "ends tomorrow" : `${days} days left`) }; // `left`: its own words, for news that isn't a countdown
}
export function noticeLine(g, { compact = false } = {}) {
  const n = activeNotice(g);
  return n ? h("p", { class: `gs-notice${compact ? " compact" : ""}` }, h("b", {}, "⚠ ", n.short), h("span", {}, ` · ${n.left}`)) : null;
}

/** Charging an electric car at home (Brad, Dec. 19, 2026): a full charge and a half charge for a few common EVs, at the
 *  average price North Carolina homes pay for electricity (EIA), from data/generated/ev.json (etl/build_ev.py). */
/** Electricity for the distance a gallon of regular takes a 30-mpg car (Brad, Dec. 20, 2026: "is there a gallon
 *  equivalent?" … "yes"): the median per-mile cost of the cars on the card × the mpg. */
function evGallon(E) {
  if (!E?.cars?.length) return null;
  const perMile = E.cars.map((c) => c.per_mile).sort((a, b) => a - b);
  return { mile: perMile[Math.floor(perMile.length / 2)], gallon: perMile[Math.floor(perMile.length / 2)] * E.mpg };
}

function evCard(E, reg) {
  if (!E?.cars?.length) return null;
  const p = E.power, cheapest = reg?.stations?.[0];
  const eg = evGallon(E), mid = eg.mile;
  const gasMile = cheapest ? cheapest.price / E.mpg : null;
  return h("section", { class: "card ev-card", id: "gs-ev" }, h("h3", {}, "⚡ ", E.title),
    h("p", { class: "tile-meta" }, `At ${p.cents.toFixed(2)}¢ a kWh, what North Carolina homes paid on average in ${p.month}.`),
    h("div", { class: "table-wrap" }, h("table", { class: "gs-table ev-table" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Car"), h("th", { scope: "col", class: "num" }, "Full charge"), h("th", { scope: "col", class: "num" }, "Half charge"))),
      h("tbody", {}, E.cars.map((c) => h("tr", {},
        h("td", {}, c.url ? ext(c.url, c.name) : c.name, h("div", { class: "tile-meta" }, `${c.year ? `${c.year} ` : ""}${c.trim} · ${c.range} miles${c.basis === "battery" ? ` · ${c.battery_kwh} kWh` : ""}`)),
        h("td", { class: "num" }, h("b", {}, usd(c.full))), h("td", { class: "num" }, usd(c.full / 2))))))),
    gasMile ? h("p", {}, `That's about ${Math.round(mid * 100)}¢ a mile. Regular at today's cheapest, ${usd(cheapest.price)}, is about ${Math.round(gasMile * 100)}¢ a mile in a ${E.mpg}-mpg car.`) : null,
    gasMile ? h("p", {}, h("b", {}, `Going ${E.mpg} miles`), `, as far as a gallon takes a ${E.mpg}-mpg car: about ${usd(eg.gallon)} in electricity, against ${usd(cheapest.price)} for the gallon.`) : null,
    h("p", { class: "tile-meta" }, E.cars.every((c) => c.basis === "wall")
      ? "A full charge is each car's EPA range at its EPA kWh per 100 miles, measured at the wall, so charging losses count. "
      : "A full charge is the battery's capacity, with the EPA-estimated range, from the carmaker's page or, where the carmaker's site turns away readers like ours, Wikipedia; charging from the wall takes a little more, since some energy is lost as heat. ",
      "Your own rate depends on your plan; the state average includes every rider and fee. Charging at public fast chargers costs more and varies by network. Sources: ",
      ext(p.url, `U.S. Energy Information Administration, Electric Power Monthly, Table 5.6.A${p.released ? ` (released ${p.released})` : ""}`), "; ",
      E.cars.every((c) => c.basis === "wall") ? ext("https://www.fueleconomy.gov/", "EPA, fueleconomy.gov") : "the carmakers' pages and Wikipedia, linked on each car's name", "."));
}

export function renderGas(g, boundaries, roads, ev) {
  const root = document.getElementById("gas-body");
  const reg = g.grades.regular, dsl = g.grades.diesel;
  const stale = Object.values(g.grades).find((x) => x.stale);
  fill(root,
    h("div", { class: "share-row" }, h("span", { class: "share-label" }, "Share today's prices"),
      shareBar("gas", { title: `Gas in Kannapolis: $${reg.stations[0].price.toFixed(2)} at ${reg.stations[0].name}`, text: "Today's cheapest gas in Kannapolis" })),
    stale ? h("p", { class: "note" }, `GasBuddy didn't answer today; these are the prices from ${dayText(stale.checked, { month: "long", day: "numeric" })}.`) : null,
    (() => { const n = activeNotice(g); return n ? h("section", { class: "card gs-notice-card" }, h("h3", {}, `⚠ ${n.title}`, h("span", { class: "gs-notice-left" }, ` · ${n.left}`)),
      h("p", {}, n.detail), h("p", { class: "tile-meta" }, n.note), h("p", {}, h("a", { href: n.url, target: "_blank", rel: "noopener" }, n.link_label))) : null; })(),
    h("section", { class: "card gs-hero" },
      h("div", { class: "gs-hero-grid" },
        h("div", {}, bigPrice(reg.stations[0]), h("p", { class: "tile-meta" }, trendText(reg.trend) || "Week-over-week trend starts after a week of readings."), areaLine(g)),
        (() => { const eg = evGallon(ev); return eg ? h("div", {}, h("div", { class: "bb-next-label" }, "Electric car, charged at home"),
          h("div", { class: "gs-price" }, h("b", {}, usd(eg.gallon)), h("small", {}, "/gal equivalent")),
          h("div", { class: "gs-where" }, `${ev.mpg} miles' worth, as far as a gallon takes a ${ev.mpg}-mpg car`),
          h("div", { class: "tile-meta" }, h("a", { href: "#gas", onclick: (e) => { e.preventDefault(); document.getElementById("gs-ev")?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, `At ${ev.power.cents.toFixed(2)}¢ a kWh · how it's figured`))) : null; })(),
        dsl?.stations.length ? h("div", {}, bigPrice(dsl.stations[0], { label: "Diesel" }), h("p", { class: "tile-meta" }, trendText(dsl.trend) || "")) : null,
        g.aviation.length ? h("div", {}, h("div", { class: "bb-next-label" }, "Cheapest aviation fuel"),
          h("div", { class: "gs-price" }, h("b", {}, usd(g.aviation[0].price)), h("small", {}, "/gal")),
          h("div", { class: "gs-where" }, h("b", {}, g.aviation[0].fuel), " · ", g.aviation[0].airport_name || g.aviation[0].airport),
          h("div", { class: "tile-meta" }, g.aviation[0].service)) : null)),
    h("section", { class: "card" }, h("h3", {}, `Regular · the ${reg.stations.length} cheapest`), h("div", { class: "gs-two" }, stationMap(g, boundaries, { roads }), table(reg.stations, "Regular"))),
    dsl?.stations.length ? h("section", { class: "card" }, h("h3", {}, "Diesel"), table(dsl.stations, "Diesel")) : null,
    evCard(ev, reg),
    g.aviation.length ? h("section", { class: "card" }, h("h3", {}, "Aviation fuel"),
      h("div", { class: "table-wrap" }, h("table", { class: "gs-table" },
        h("thead", {}, h("tr", {}, ["Price", "Fuel", "Service", "Airport"].map((x, i) => h("th", { scope: "col", class: i === 0 ? "num" : null }, x)))),
        h("tbody", {}, g.aviation.map((a) => h("tr", {}, h("td", { class: "num" }, h("b", {}, usd(a.price))), h("td", {}, a.fuel), h("td", {}, a.service),
          h("td", {}, ext(a.url, `${a.airport_name || a.airport} (${a.code})`))))))),
      h("p", { class: "tile-meta" }, "Posted by each airport's fuel business (FBO) on AirNav.")) : null,
    h("p", { class: "note" }, g.note, " Rules and stations from Brad Spry's ", ext(g.repo, "kannapolis-gas"),
      ` (gas_prices.py): ZIP ${g.zips.join(", ")}, read daily. Sources: GasBuddy, Dash In's own site, AirNav. Map roads © OpenStreetMap contributors.`));
}
