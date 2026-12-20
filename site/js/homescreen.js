// "Add to Home Screen" on iPhone and iPad (Brad, Dec. 16, 2026). Only 12% of visitors came back in the site's first
// three weeks, and 61% were on iPhones; a Home Screen icon opens the site full screen like an app (manifest.webmanifest).
// Safari has no install prompt a page can call, so this is a small banner that says how: Share, then Add to Home Screen.
//
// Shown only in Safari on iOS (in-app browsers such as Facebook's can't add to the Home Screen), never once the site is
// already running from the Home Screen, never while a widget's window is open, and not until the visitor has spent
// 30 seconds on the page or come back for a second visit. "Not now" hides it for 30 days; × for good.
import { h } from "./ui.js";
import { trackEvent } from "./analytics.js";

const KEY = "kt-homescreen"; // { visits, until } in localStorage
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } };

const ua = navigator.userAgent;
const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPadOS says "Mac"
const inApp = /FBAN|FBAV|FBIOS|Instagram|Line\/|Twitter|CriOS|FxiOS|EdgiOS|GSA\//.test(ua);
const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

// The share symbol Safari uses: a box with an arrow up out of it.
const shareGlyph = () => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "18"); s.setAttribute("height", "18"); s.setAttribute("aria-hidden", "true");
  s.innerHTML = '<path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  return s;
};

function show(state) {
  const windowOpen = () => document.getElementById("window")?.open;
  if (windowOpen()) { setTimeout(() => show(state), 5000); return; } // wait until the visitor is back on the tiles
  const close = (days, action) => {
    write({ ...state, until: days ? Date.now() + days * 864e5 : Infinity });
    trackEvent("homescreen_hint", { action });
    bar.classList.remove("in");
    setTimeout(() => bar.remove(), 300);
  };
  const bar = h("aside", { class: "a2hs", role: "dialog", "aria-label": "Add Kannapolis Talk to your Home Screen" },
    h("img", { class: "a2hs-icon", src: "/icons/apple-touch-icon.png", alt: "", width: "44", height: "44" }),
    h("div", { class: "a2hs-text" },
      h("b", {}, "Put Kannapolis Talk on your Home Screen"),
      h("span", {}, "Tap ", h("span", { class: "a2hs-share" }, shareGlyph(), "Share"),
        " (on newer iPhones, in Safari's ••• menu), then ", h("b", {}, "Add to Home Screen"), ".")),
    h("div", { class: "a2hs-buttons" },
      h("button", { type: "button", class: "a2hs-later", onclick: () => close(30, "later") }, "Not now"),
      h("button", { type: "button", class: "a2hs-close", "aria-label": "Don't show this again", onclick: () => close(0, "never") }, "×")));
  document.body.append(bar);
  requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add("in")));
  trackEvent("homescreen_hint", { action: "shown" });
}

export function initHomeScreen() {
  if (standalone) { trackEvent("homescreen_launch", {}); return; } // opened from the Home Screen icon: count it
  if (!iOS || inApp) return;
  const state = read();
  state.visits = (state.visits || 0) + 1;
  write(state);
  if (state.until && Date.now() < state.until) return;
  setTimeout(() => show(state), state.visits >= 2 ? 4000 : 30000);
}
