// Google Analytics events (index.html loads gtag on the live site only; on the local preview gtag just queues
// into dataLayer and nothing is sent). The dashboard is one page, so opening a widget or switching tabs never
// loads a new page and GA would count everything as "/". Each widget opened is sent as its own page view at
// /<widget id>/ (the same address as its share page), plus a widget_open event saying how it was opened.
// Every event carries the layout the visitor saw, "clusters" or "tabs" (?clusters=0), so the reports can compare them
// (Brad, Dec. 23, 2026), read by GA's event-scoped Layout dimension. On each event itself: a gtag("set") of a custom
// parameter never reached GA4's events (Layout came through blank from Dec. 23; found Dec. 24, 2026). index.html's
// config sends it with the first page view too.
// (read only where there is a page: the Node tests import this module with no document)
const LAYOUT = globalThis.document?.documentElement?.classList.contains("clusters") ? "clusters" : "tabs";
const send = (kind, name, params) => { if (typeof window.gtag === "function") window.gtag(kind, name, kind === "event" ? { ...params, layout: LAYOUT } : params); };
const site = "Kannapolis Talk";

/** via: "tile" (a home tile), "link" (a button or link inside the site), "url" (a shared link or bookmark
 *  with #id), "history" (the browser's back/forward). */
export function trackWidget(id, title, { via = "link", tab = "home" } = {}) {
  send("event", "page_view", { page_location: `${location.origin}/${id}/`, page_title: `${title} | ${site}` });
  send("event", "widget_open", { widget_id: id, widget_title: title, via, tab });
}

/** A page with no tab of its own (Clusters' Today), as a page view at its address. */
export function trackPageView(name) {
  send("event", "page_view", { page_location: `${location.origin}${location.pathname}${location.search}`, page_title: `${name} | ${site}` });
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

/** Clusters: a cluster's page opened. via: "lead-in" (its lead-in tile), "list" (an Open now or Things to do tile),
 *  "front-page" (News's front page tile), "see-all" (Today's See all). The tab's own page view follows (trackTab). */
export function trackCluster(cluster, via) {
  send("event", "cluster_open", { cluster, via });
}

/** Clusters: a glance tile's one button (Call, Pay, Report 24/7), with the widget it's for. */
export function trackGlance(id, action) {
  send("event", "glance_action", { widget_id: id, action });
}

/** Clusters: a letter in the A–Z tile. */
export function trackLetter(letter) {
  send("event", "index_letter", { letter });
}
