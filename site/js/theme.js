// Theme handling: read CSS tokens (Plot & MapLibre need literal colors) and re-render on change.
// By the sun (Dec. 28, 2026: "build it by the sun"): light from sunrise to sunset in Kannapolis, dark at night, switching
// while the page is open; the Light/Dark button's choice holds until the next sunrise or sunset, then the sun again.
import { sunUp } from "./pixwx.js";
const KEY = "kdash-theme", UNTIL = "kdash-theme-until", HOME = [35.4874, -80.6217]; // Kannapolis city center (tiles.js RADAR_HOME)
const listeners = new Set();

const sunTheme = (t = Date.now()) => (sunUp(HOME[0], HOME[1], t) ? "light" : "dark");
/** The next sunrise or sunset after now, to the minute (a step of 5 minutes, then minute by minute back). */
function nextSunChange(t = Date.now()) {
  const now = sunUp(HOME[0], HOME[1], t);
  for (let k = 5; k <= 26 * 60; k += 5) if (sunUp(HOME[0], HOME[1], t + k * 6e4) !== now) {
    let m = k - 5; while (sunUp(HOME[0], HOME[1], t + (m + 1) * 6e4) === now) m++; return t + (m + 1) * 6e4; }
  return t + 864e5;
}
/** The visitor's choice while it holds (an older choice with no end date no longer counts: the sun decides). */
function stored() {
  try { const v = localStorage.getItem(KEY), u = Number(localStorage.getItem(UNTIL));
    if ((v === "light" || v === "dark") && u > Date.now()) return v;
    if (v) { localStorage.removeItem(KEY); localStorage.removeItem(UNTIL); }
  } catch { /* private mode */ }
  return null;
}
function store(v) {
  try { localStorage.setItem(KEY, v); localStorage.setItem(UNTIL, String(nextSunChange())); } catch { /* private mode */ }
}

export function isDark() {
  const forced = document.documentElement.dataset.theme;
  if (forced) return forced === "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function tokens() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name) => cs.getPropertyValue(name).trim();
  return {
    dark: isDark(),
    surface: v("--surface-1"),
    page: v("--page"),
    text: v("--text-primary"),
    text2: v("--text-secondary"),
    muted: v("--text-muted"),
    axis: v("--axis"),
    grid: v("--grid"),
    baseline: v("--baseline"),
    accent: v("--accent"),
    mutedFill: v("--muted-fill"),
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => v(`--series-${i}`)),
    seq: [1, 2, 3, 4, 5, 6, 7].map((i) => v(`--seq-${i}`)),
  };
}

export function onThemeChange(fn) { listeners.add(fn); }
function emit() { listeners.forEach((fn) => fn()); }

export function initTheme() {
  try { localStorage.removeItem("kdash-palette"); } catch { /* the old fall-palette setting; that palette is gone */ }
  document.documentElement.dataset.theme = stored() || sunTheme();
  const btn = document.getElementById("theme-toggle");
  const label = btn.querySelector(".theme-label");
  const sync = () => { label.textContent = isDark() ? "Light" : "Dark"; };
  sync();
  btn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store(next);
    sync();
    emit();
  });
  // each minute: at sunrise or sunset (or when a tap's hold runs out) the page turns, while it's open
  const tick = () => { const want = stored() || sunTheme();
    if (document.documentElement.dataset.theme !== want) { document.documentElement.dataset.theme = want; sync(); emit(); } };
  setInterval(tick, 60e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); }); // back to a tab left open overnight
}
