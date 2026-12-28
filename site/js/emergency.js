// Emergency banner (Dec. 27, 2026: "if there was anything close to an emergency, I would not want it hiding in
// Today... Let's consider an emergency-grade widget"). The National Weather Service's own alerts for Kannapolis' city
// center, which the page checks live as it opens and every 15 minutes (weather.js): when one is a danger now (a warning,
// or an emergency message like an AMBER Alert or Shelter in Place) or may soon be (a watch), it goes above everything on
// every page, in the weather service's words, with when we checked. Nothing at all shows on a normal day, and it never
// says "all clear": it doesn't replace phone alerts or 911.
//
// Each name is from the weather service's list of alert types (api.weather.gov/alerts/types, checked Dec. 27, 2026).
// Advisories and statements (a Wind Advisory, a Special Weather Statement) and minor warnings (a Freeze Warning) stay in
// the Weather widget as before.
import { h } from "./ui.js";
import { weather, onWeather } from "./weather.js";
import { openWindow } from "./os.js";
import { kindClass } from "./sections/missing.js";

const DANGER = [ // a danger now, the order they go in when there's more than one
  "Child Abduction Emergency", "Evacuation Immediate", "Shelter In Place Warning", "Civil Danger Warning", "Civil Emergency Message",
  "Nuclear Power Plant Warning", "Radiological Hazard Warning", "Hazardous Materials Warning", "Law Enforcement Warning",
  "Local Area Emergency", "Blue Alert", "Tornado Warning", "Extreme Wind Warning", "Flash Flood Warning", "Severe Thunderstorm Warning",
  "Snow Squall Warning", "Hurricane Warning", "Tropical Storm Warning", "Ice Storm Warning", "Blizzard Warning", "Winter Storm Warning",
  "Flood Warning", "High Wind Warning", "Extreme Heat Warning", "Extreme Cold Warning", "Dust Storm Warning", "Earthquake Warning",
  "Fire Warning", "911 Telephone Outage"];
const WATCH = ["Tornado Watch", "Severe Thunderstorm Watch", "Flash Flood Watch", "Hurricane Watch", "Tropical Storm Watch",
  "Winter Storm Watch", "Flood Watch", "High Wind Watch", "Extreme Heat Watch", "Extreme Cold Watch"];
const rank = (a) => { const d = DANGER.indexOf(a.event); return d >= 0 ? d : WATCH.indexOf(a.event) >= 0 ? 100 + WATCH.indexOf(a.event) : -1; };

/** The alerts that go in the banner, most serious first: real ones only (not a test), not yet over. */
export function emergencies(w = weather(), now = new Date()) {
  return (w?.alerts || []).filter((a) => rank(a) >= 0 && (!a.status || a.status === "Actual") && !(a.ends && a.ends < now))
    .sort((a, b) => rank(a) - rank(b));
}

const time = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const until = (d, now) => {
  const day = d.toDateString() === now.toDateString() ? "" : `${d.toLocaleDateString("en-US", { weekday: "short" })} `;
  return `Until ${day}${time(d)}`;
};
// What to do, in the weather service's words: its instruction (or, for an emergency message, its description), the
// first two sentences
const todo = (a) => {
  let t = (a.instruction || a.description || "").replace(/\s+/g, " ").trim();
  // a watch's text often comes in all capitals: in sentence case, so it reads rather than shouts
  const caps = (t.match(/[A-Z]/g) || []).length, lower = (t.match(/[a-z]/g) || []).length;
  if (caps > 20 && lower < caps / 10) t = t.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase())
    .replace(/\b(national weather service|nws)\b/g, (m) => m === "nws" ? "NWS" : "National Weather Service")
    .replace(/\b(am|pm)\b/g, (m) => m.toUpperCase()).replace(/\b(est|edt)\b/g, (m) => m.toUpperCase());
  const s = t.match(/[^.!?]+[.!?]+/g) || (t ? [t] : []);
  return s.slice(0, 2).join(" ").replace(/\s+(in|for) the following (areas|counties)[.:]?$/i, ".").trim(); // the list of counties isn't sent here
};

function banner(list, w) {
  const now = new Date(), a = list[0], danger = DANGER.includes(a.event), more = list.slice(1).map((x) => x.event);
  const checked = w.fetched ? `Checked ${time(w.fetched)}` : "From the saved forecast; the live check isn't answering";
  return h("section", { id: "emergency", class: `em ${danger ? "em-danger" : "em-watch"}`, role: "alert", "aria-label": a.event },
    h("div", { class: "em-head" },
      h("span", { class: "em-mark", "aria-hidden": "true" }, danger ? "⚠" : "!"),
      h("h2", { class: "em-event" }, a.event),
      a.ends ? h("span", { class: "em-until" }, until(a.ends, now)) : null),
    todo(a) ? h("p", { class: "em-do" }, todo(a)) : null,
    more.length ? h("p", { class: "em-more" }, `Also: ${[...new Set(more)].join(", ")}`) : null,
    h("div", { class: "em-foot" },
      h("button", { type: "button", class: "em-btn", onclick: (e) => openWindow("weather", e.currentTarget) }, "Details →"),
      h("a", { class: "em-src", href: "https://forecast.weather.gov/MapClick.php?lat=35.4874&lon=-80.6217", target: "_blank", rel: "noopener" }, "National Weather Service"),
      h("span", { class: "em-when" }, `${checked}. Not a replacement for phone alerts or 911.`)));
}

/** A state missing-person alert (Dec. 27, 2026: "All banners should appear on every page"): the N.C. Center for
 *  Missing Persons' active alerts for our four towns (missing.json, read with the news every 30 minutes), each in its
 *  kind's color (AMBER amber, Silver silver, the rest purple: missing.js kindClass), under any weather banner. The
 *  photo, who they are, where they were last seen and who to call; gone when the Center cancels it. */
let MISSING = null;
const missingBanner = (a, M) => h("section", { class: `em em-missing ${kindClass(a)}`, role: "alert", "aria-label": `${a.kind}: ${a.name}` },
  h("div", { class: "em-mrow" },
    a.photo ? h("img", { class: "em-photo", src: a.photo, alt: `Photo of ${a.name}`, decoding: "async" }) : null,
    h("div", { class: "em-mtext" },
      h("div", { class: "em-head" }, h("h2", { class: "em-event" }, `${a.kind}: have you seen them?`)),
      h("p", { class: "em-do" }, [a.name, a.age && `${a.age}`, a.last_seen && `last seen ${a.last_seen}`].filter(Boolean).join(", ")),
      a.vehicle ? h("p", { class: "em-more" }, `Vehicle: ${a.vehicle}`) : null)),
  h("div", { class: "em-foot" },
    a.phone ? h("a", { class: "em-btn", href: `tel:${a.phone.replace(/[^\d+]/g, "")}` }, `Call ${a.phone}`) : null,
    h("button", { type: "button", class: "em-btn", onclick: (e) => openWindow("missing", e.currentTarget) }, "Details →"),
    h("a", { class: "em-src", href: a.url, target: "_blank", rel: "noopener" }, "N.C. Center for Missing Persons"),
    h("span", { class: "em-when" }, `${/T\d/.test(M.generated || "") ? `Checked ${time(new Date(M.generated))}. ` : "Read every 30 minutes. "}Not a replacement for 911.`)));

/** Put the banners above the page (Home or any page), or take them away; again each time the weather is checked. */
export function showEmergency() {
  const w = weather(), list = emergencies(w);
  document.querySelectorAll("#emergency, .em-missing").forEach((x) => x.remove());
  const els = [list.length ? banner(list, w) : null, ...(MISSING?.alerts || []).map((a) => missingBanner(a, MISSING))].filter(Boolean);
  if (!els.length) return;
  const at = document.getElementById("stories") || document.getElementById("main");
  if (at?.id === "stories") at.before(...els); else at?.prepend(...els);
}

export function startEmergency(missing = null) {
  MISSING = missing;
  showEmergency();
  onWeather(showEmergency);
  setInterval(showEmergency, 60e3); // an alert that ends between checks goes away on time
}
