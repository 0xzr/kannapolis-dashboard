// Google Analytics events (index.html loads gtag on the live site only; on the local preview gtag just queues
// into dataLayer and nothing is sent). The dashboard is one page, so opening a widget or switching tabs never
// loads a new page and GA would count everything as "/". Each widget opened is sent as its own page view at
// /<widget id>/ (the same address as its share page), plus a widget_open event saying how it was opened.
const send = (...args) => { if (typeof window.gtag === "function") window.gtag(...args); };
const site = "Kannapolis Talk";

/** via: "tile" (a home tile), "link" (a button or link inside the site), "url" (a shared link or bookmark
 *  with #id), "history" (the browser's back/forward). */
export function trackWidget(id, title, { via = "link", tab = "home" } = {}) {
  send("event", "page_view", { page_location: `${location.origin}/${id}/`, page_title: `${title} | ${site}` });
  send("event", "widget_open", { widget_id: id, widget_title: title, via, tab });
}

export function trackTab(id, name) {
  send("event", "page_view", { page_location: `${location.origin}${location.pathname}${location.search}`, page_title: `${name} | ${site}` });
}

/** A tile seen: at least half of it on screen for a full second, sent once per tile per tab per page load, so opens
 *  can be measured against showings (Brad, Dec. 16, 2026: "opens per showing", not raw opens, which mostly follow
 *  where Home puts a tile). widget_view carries the window it opens, the tab, the tile's size and whether it was lit
 *  as timely. Watching costs one IntersectionObserver for every tile; nothing runs while scrolling. */
const seen = new Set(), pending = new Map(), info = new WeakMap();
const seenIO = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => es.forEach((e) => {
  const d = info.get(e.target);
  if (!d) return;
  const key = `${d.tab}:${d.id}`;
  if (e.isIntersecting && !seen.has(key) && !pending.has(e.target)) {
    pending.set(e.target, setTimeout(() => {
      pending.delete(e.target);
      if (seen.has(key) || !e.target.isConnected) return;
      seen.add(key);
      seenIO.unobserve(e.target);
      send("event", "widget_view", { widget_id: d.id, tab: d.tab, widget_size: d.size, timely: d.timely ? "yes" : "no" });
    }, 1000));
  } else if (!e.isIntersecting && pending.has(e.target)) {
    clearTimeout(pending.get(e.target));
    pending.delete(e.target);
  }
}), { threshold: 0.5 }) : null;

export function watchSeen(tile, { id, tab, size, timely = false }) {
  if (!seenIO || !id || seen.has(`${tab}:${id}`) || document.body.classList.contains("card-mode")) return; // share-card pictures: no visitor
  info.set(tile, { id, tab, size, timely });
  seenIO.observe(tile);
}

/** Any other event, by name: the Home Screen banner (homescreen.js) uses it. */
export function trackEvent(name, params = {}) {
  send("event", name, params);
}

/** method: "native" (the phone's share sheet), "facebook", "copy". GA's standard share event. */
export function trackShare(id, method) {
  send("event", "share", { method, content_type: "widget", item_id: id });
}
