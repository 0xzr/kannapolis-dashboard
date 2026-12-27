// Accessibility fixes that apply site-wide (the accessibility audit, Dec. 27, 2026): charts, and spoken names.
//
// Charts: Observable Plot labels each part of a chart ("bar", "rule", "rect"), so a screen reader read a chart as
// "bar, bar, rule…" (axe: aria-prohibited-attr, 64 places in 11 windows). Each chart becomes one picture instead, named by
// its own label, else its caption, else the heading above it; the parts inside are left unnamed.

function chartName(svg) {
  const own = svg.getAttribute("aria-label");
  if (own) return own;
  const fig = svg.closest("figure");
  const cap = fig?.querySelector("figcaption, h2, h3, h4")?.textContent.trim();
  if (cap) return cap;
  let el = svg.parentElement;
  for (let i = 0; el && i < 4; i++, el = el.parentElement) { // the nearest heading before it, a few levels up
    let sib = el.previousElementSibling;
    while (sib) {
      const hd = sib.matches("h1, h2, h3, h4, .mini-head") ? sib : sib.querySelector?.("h2, h3, h4, .mini-head");
      if (hd?.textContent.trim()) return `Chart: ${hd.textContent.trim()}`;
      sib = sib.previousElementSibling;
    }
  }
  return "Chart";
}

function fixChart(svg) {
  if (svg.dataset.a11y) return;
  svg.dataset.a11y = "1";
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", chartName(svg));
  svg.querySelectorAll("g[aria-label]").forEach((g) => g.removeAttribute("aria-label"));
}

const CHART = "svg[class^='plot'], svg[class*=' plot']";

// Spoken names that start with the words on screen (WCAG 2.5.3, Label in Name; axe: label-content-name-mismatch, about 90
// places): a link that shows "Call 911" but was named "Call 911 for an emergency" didn't answer a voice-control user's
// "tap Call 911". The name is now what it shows, and its extra detail follows in hidden words ("dwilson@kannapolisnc.gov,
// Email Doug Wilson"). Emoji and parts hidden from screen readers don't count as words on screen.
const NAMED = "a[aria-label], button[aria-label]";
const norm = (t) => t.replace(/\p{Extended_Pictographic}|[\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
function shown(el) {
  let out = "";
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out += c.textContent;
      else if (c.nodeType === 1 && c.getAttribute("aria-hidden") !== "true" && !c.hidden && c.tagName !== "svg") { out += " "; walk(c); out += " "; }
    }
  };
  walk(el);
  return norm(out);
}
function fixName(el) {
  if (el.dataset.a11yName) return;
  el.dataset.a11yName = "1";
  const words = shown(el), name = el.getAttribute("aria-label") || "";
  if (!/[\p{L}\p{N}]{2}/u.test(words)) return; // an icon or a single symbol: its name stands alone
  if (norm(name).toLowerCase().includes(words.toLowerCase())) return;
  // the name comes from the words on screen, and the detail follows in words only screen readers hear
  el.removeAttribute("aria-label");
  const extra = document.createElement("span");
  extra.className = "visually-hidden";
  extra.textContent = `, ${name}`;
  el.append(extra);
}

export function startA11y() {
  document.querySelectorAll(CHART).forEach(fixChart);
  document.querySelectorAll(NAMED).forEach(fixName);
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches(CHART)) fixChart(n);
      else if (n.querySelector) n.querySelectorAll(CHART).forEach(fixChart);
      if (n.matches(NAMED)) fixName(n);
      if (n.querySelector) n.querySelectorAll(NAMED).forEach(fixName);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
