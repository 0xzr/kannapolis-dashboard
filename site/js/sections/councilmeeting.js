// Council Meeting: the next City Council meeting, announced the way Brad's Facebook posts do once everything is
// posted: the day and time, the published agenda (and the public speaking opportunity when Speakers from the Floor
// is on it), and the City's YouTube live stream. The widget exists only while all three are posted and the meeting
// hasn't ended; then the City Council widget takes over with the recording.
//   Meeting, agenda and its items: the City's CivicClerk portal (etl/build_meetings.py, agenda_items).
//   Live stream: the City's "City Council Meetings" YouTube playlist (etl/build_videos.py), matched by start time.
import { h, fill, CARD } from "../ui.js";

const LENGTH_MIN = 180; // when CivicClerk posts no length: a meeting counts as over three hours after it starts
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const ymd = (d) => d.toLocaleDateString("en-CA");
const isCouncil = (m) => /city council/i.test(`${m.category} ${m.title}`);

/** The next council meeting with its date, agenda and live stream all posted, or null. Only the very next meeting
 *  counts: if it isn't fully posted yet, nothing shows (a later one never jumps ahead of it). */
export function nextCouncil(D, now = new Date()) {
  const next = (D.meetings?.meetings || []).filter((m) => !m.canceled && m.start && isCouncil(m))
    .map((m) => ({ m, start: new Date(m.start) })).map((x) => ({ ...x, end: new Date(x.start.getTime() + (x.m.duration_min || LENGTH_MIN) * 6e4) }))
    .filter((x) => x.end > now).sort((a, b) => a.start - b.start)[0];
  if (!next || !next.m.agenda || !next.m.agenda_items?.length) return null;
  const video = (D.videos?.videos || []).find((v) => (v.start ? v.start === next.m.start : v.date === next.m.start.slice(0, 10)));
  if (!video) return null;
  const days = Math.round((new Date(`${ymd(next.start)}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
  return { ...next, video, days, live: now >= next.start && now < next.end };
}

/** "MONDAY, NOVEMBER 23 @ 6:00 PM" */
export const whenLine = (start) => `${start.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} @ ${start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`.toUpperCase();
/** "Tonight", "Tomorrow", "Monday", or "Monday, Dec 14" */
export function dayWord(n, now = new Date()) {
  if (n.days === 0) return n.start.getHours() >= 17 ? "Tonight" : "Today";
  if (n.days === 1) return "Tomorrow";
  return n.start.toLocaleDateString("en-US", n.days < 7 && !CARD ? { weekday: "long" } : { weekday: "long", month: "short", day: "numeric" });
}
export const clockText = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");

// Where: CivicClerk leaves the Council's location blank, so the agenda's own cover is the source ("KANNAPOLIS CITY
// HALL, 401 LAUREATE WAY, KANNAPOLIS, NC", Dec. 14, 2026 agenda packet); a location the City posts on CivicClerk wins.
// (Brad, Dec. 11, 2026: "should have meeting location")
const CITY_HALL = { name: "Kannapolis City Hall", address: "401 Laureate Way" };
export const place = (n) => (n.m.location && !/^401 Laureate Way\b/i.test(n.m.location)
  ? { name: null, address: n.m.location.replace(/,\s*Kannapolis$/i, "") } : CITY_HALL);
const placeText = (n) => { const p = place(n); return [p.name, p.address].filter(Boolean).join(" · "); };
const mapUrl = (n) => { const p = place(n);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, p.address, "Kannapolis, NC"].filter(Boolean).join(", "))}`; };
const where = (n) => h("div", { class: "cm-where" }, "📍 ", placeText(n));

const speaking = (n, compact) => (n.m.speakers ? h("p", { class: `cm-speak${compact ? " compact" : ""}` }, "🔔 Public Speaking Opportunity") : null);
export const buttons = (n, { compact = false } = {}) => h("div", { class: "cm-btns" },
  ext(n.video.url, n.live ? "🔴 Watch live now ↗" : "▶ Live stream ↗", `btn-primary${compact ? " compact" : ""}`),
  ext(n.m.agenda_page || n.m.meeting_url, "📄 Official agenda ↗", `pill-btn${compact ? " compact" : ""}`));

/** The agenda's items with numbers or a heading, for tiles: the business and consent items, business first. */
export function headline(n, max) {
  const sec = (re) => n.m.agenda_items.find((x) => re.test(x.section))?.items || [];
  return [...sec(/^business/i), ...sec(/^consent/i)].slice(0, max);
}
const short = (t) => t.replace(/\s*\([^)]*\)\s*$/, "");

// Tiles and share pictures (Brad, Dec. 10, 2026: "the agenda is hard to read"): each item as a small kind label and a
// plain title, the case numbers and the clerk's long property descriptions left for the window.
const KINDS = /^(SET PUBLIC HEARING|PUBLIC HEARING|FIRST READING|SECOND READING|APPOINTMENTS?|RESOLUTION|ORDINANCE|REPORT|MINUTES|PROCLAMATION|RECOGNITION|OATH OF OFFICE|PRESENTATION|CONTRACT|AGREEMENT)\b\s*-?\s*/i;
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
export function parseItem(t) {
  const m = t.match(KINDS), kind = m ? cap1(m[1]) : null;
  let title = (m ? t.slice(m[0].length) : t)
    .replace(/^[A-Z]{1,3}-\d{4}-\d+\s*-?\s*/, "")             // "TA-2026-04 - Text Amendment", "TA-2026-05 Kannapolis…"
    .replace(/\s*\((?:[A-Z]{1,3}-\d{4}-\d+|[A-Z]{3,6})\)/g, "")    // "(A-2026-11)", "(TPO)", "(PARTF)"
    .replace(/\s+further identified as .*$/i, "").replace(/\s*\+\/-\s*/g, " ").replace(/\s+-\s+/g, ": ").trim();
  return { kind, title };
}
// Each kind its own color (Brad, Dec. 10, 2026): hearings orange (your say), appointments violet (people), resolutions
// blue, ordinances green, readings aqua, oaths gold, proclamations and recognitions magenta, reports and minutes gray.
const KIND_COLOR = { "public hearing": 2, "set public hearing": 2, appointment: 7, appointments: 7, resolution: 1, ordinance: 6,
  "first reading": 3, "second reading": 3, "oath of office": 4, proclamation: 5, recognition: 5, presentation: 5 };
const kindItem = ({ kind, title, step }) => h("li", step ? { class: "cm-step" } : {}, step ? h("span", { class: "cm-step-icon", "aria-hidden": "true" }, step) : null, kind ? h("span", { class: "cm-kind", style: `--k: ${KIND_COLOR[kind.toLowerCase()] ? `var(--series-${KIND_COLOR[kind.toLowerCase()]})` : "var(--text-muted)"}` }, kind) : null, title);
/** The tile's agenda: public hearings and the rest of the business, the appointments on one line, then the consent
 *  agenda's ordinances and resolutions (not its minutes or reports). */
export function tileAgenda(n) {
  const sec = (re) => n.m.agenda_items.find((x) => re.test(x.section))?.items || [];
  return [...business(sec(/^business/i)), ...consent(sec(/^consent/i))];
}
/** The business agenda's items, its appointments on one line where the first one was. */
function business(items) {
  const biz = items.map((t) => ({ ...parseItem(t), abbr: t.match(/\(([A-Z]{3,6})\)/)?.[1] }));
  const apps = biz.filter((x) => /^appointments?$/i.test(x.kind));
  const appLine = { kind: apps.length > 1 ? "Appointments" : "Appointment", // a board's short name when the agenda gives one (WSACC)
    title: apps.map((x) => x.abbr || x.title.replace(/\s+(board\s+)?appointments?$/i, "")).join(" · ") };
  return biz.flatMap((x) => (!apps.includes(x) ? [x] : x === apps[0] ? [appLine] : []));
}
/** The consent agenda's ordinances, resolutions and readings (not its minutes or reports). */
const consent = (items) => items.map(parseItem).filter((x) => /^(ordinance|resolution|set public hearing|first reading)$/i.test(x.kind || ""));
/** The portrait share picture's agenda (Brad, Dec. 11, 2026: "On the agenda", then the agenda in proper order, all
 *  of it): every section as the meeting takes it up, from the call to order to adjournment; a section with items
 *  lists them (the appointments on one line), one without is a plain line ("Pledge of Allegiance"). */
// The meeting's own steps each with an emoji, so they stand out among the labeled items (Brad, Dec. 11, 2026)
const STEP_ICONS = [[/call to order/i, "🏛️"], [/pledge/i, "🇺🇸"], [/adoption of agenda/i, "📋"], [/speakers from the floor/i, "🎤"],
  [/manager/i, "💼"], [/comments/i, "💬"], [/adjourn/i, "👋"], [/closed session/i, "🔒"], [/invocation|prayer/i, "💭"]];
const stepIcon = (section) => STEP_ICONS.find(([re]) => re.test(section))?.[1] || "▪️";
export function agendaInOrder(n) {
  const name = (t) => t.replace(/\s+-\s+.*$/, "").toLowerCase().replace(/(^|[\s/(])\S/g, (c) => c.toUpperCase())
    .replace(/\b(And|Of|To|From|The|For)\b/g, (w) => w.toLowerCase());
  return n.m.agenda_items.flatMap((x) => (!x.items.length ? [{ kind: null, title: name(x.section), step: stepIcon(x.section) }]
    : /^business/i.test(x.section) ? business(x.items) : x.items.map(parseItem)));
}
/** Before the business: oaths of office, proclamations and recognitions. */
export function ceremony(n) {
  return n.m.agenda_items.filter((x) => /oath|proclamation|recognition|presentation/i.test(x.section)).flatMap((x) => x.items).map(parseItem);
}

/** An agenda list that ends, when rows don't fit (fit.js) or weren't drawn, with "+ 3 more on the agenda". */
const agendaList = (items, total = items.length) => h("ul", { class: "cm-items", role: "list", "data-fit-total": total },
  items.map(kindItem), h("li", { class: "fit-more", "data-fit-more": "more on the agenda", style: "display: none" }));

// While the meeting is live, the tile plays the City's stream itself (Brad, Dec. 13, 2026: "live stream in the council
// tile when the meeting starts"): YouTube's no-cookie player, muted (browsers start only silent video by themselves;
// tap for sound). data-end tells os.js refreshNow not to redraw Home under it until the meeting ends.
// A tap on YouTube's player only pauses it; sound needs its small speaker icon (Brad, Dec. 14, 2026). So a cover over the
// muted stream, "🔊 Tap for sound", unmutes it through the player's own commands (enablejsapi, postMessage) and goes away.
const livePlayer = (n) => {
  const frame = h("iframe", { src: `https://www.youtube-nocookie.com/embed/${n.video.id}?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`, title: `${n.video.title}: live`,
    allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" });
  const cmd = (func, args = []) => frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
  const cover = h("button", { type: "button", class: "cm-sound", "aria-label": "Turn on the sound",
    onclick: (e) => { e.stopPropagation(); cmd("unMute"); cmd("setVolume", [100]); cmd("playVideo"); cover.remove(); } }, h("span", {}, "🔊 Tap for sound"));
  watchWindow(n);
  return h("div", { class: "cm-live-player", "data-end": n.end.getTime() }, frame, cover);
};

// Opening the window while the tile's stream plays (Brad, Dec. 14, 2026: "can the player magically move to the window
// while still playing?"): the player moves to a stage just under the window's title bar, outside the part that scrolls
// (following the scroll lagged: "it feels buggy"), and back to the tile the moment the window starts closing (os.js
// "closing"). Moving an iframe the usual way reloads it; moveBefore() moves it live: the same stream, still playing,
// its sound as it was, YouTube's controls working (lifting it above the window instead left it behind the modal
// window's inertness: no controls on hover). A browser without moveBefore (Safari, for now) gets the stream in the
// window as a second player while the tile's pauses, and the tile's plays on when the window closes. Opened with no
// tile player (a link, the City tab), the window's own slot plays the stream.
let watching = false;
function watchWindow(n) {
  if (watching) return;
  watching = true;
  const dlg = document.getElementById("window");
  if (!dlg) return;
  let stage = null, moved = null, mark = null, paused = null;
  const say = (player, func) => player.querySelector("iframe")?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  const undock = () => {
    if (moved && mark?.isConnected) mark.parentNode.moveBefore(moved, mark);
    mark?.remove(); mark = null; moved = null;
    if (paused) { say(paused, "playVideo"); paused = null; }
    stage?.remove(); stage = null;
  };
  const opened = () => {
    const sec = dlg.querySelector(".win-body #councilmeeting");
    if (!sec || stage) return;
    const tilePlayer = [...document.querySelectorAll(".tile-w .cm-live-player")].find((p) => p.querySelector("iframe"));
    if (!tilePlayer) { // no stream to carry over: the window plays its own (removed on close, os.js stopMedia)
      const slot = sec.querySelector(".cm-live-slot");
      if (slot && !slot.firstChild) slot.append(livePlayer(n));
      return;
    }
    sec.querySelector(".cm-live-slot")?.setAttribute("hidden", "");
    stage = h("div", { class: "cm-live-stage" }, h("div", {}));
    dlg.querySelector(".win-body").before(stage);
    if (stage.moveBefore) {
      mark = document.createComment("council stream");
      tilePlayer.before(mark);
      stage.firstChild.moveBefore(tilePlayer, null);
      moved = tilePlayer;
    } else {
      say(tilePlayer, "pauseVideo"); paused = tilePlayer;
      stage.firstChild.append(livePlayer(n));
    }
  };
  new MutationObserver(() => (dlg.open ? opened() : undock())).observe(dlg, { attributes: true, attributeFilter: ["open"] });
  dlg.addEventListener("closing", undock);
  dlg.addEventListener("close", undock);
}

// The agenda item the Facebook picture features, by meeting day, picked by hand (Brad, Dec. 13, 2026: "the eastside
// park issue"); a meeting without one gets the picture without it.
const FEATURED = { "2026-12-14": /Eastside Park/i };

export function councilTile(n, size, head) {
  const top = head("gavel", "var(--icon-1)", "Upcoming City Council Meeting");
  const when = h("div", { class: "cm-when" }, h("div", { class: `bb-next-label${n.live ? " cm-live" : ""}` }, n.live ? "● Live now" : dayWord(n)),
    h("div", { class: "cm-date" }, whenLine(n.start)));
  // Small and medium tiles have no room for a separate place line (Brad, Dec. 11, 2026: the buttons were cut off): the
  // date, then one line with the place, led by "Live now", "Tonight" or "Tomorrow" when it's that soon (the weekday
  // label would only repeat the date).
  const soon = n.live || n.days <= 1, p = place(n);
  const placeLine = (short, ...more) => h("div", { class: "cm-where cm-row" },
    h("span", {}, soon ? h("span", { class: `cm-soon${n.live ? " cm-live" : ""}` }, n.live ? "● Live now" : dayWord(n)) : null, soon ? " · " : null,
      "📍 ", short ? (p.name || p.address).replace(/^Kannapolis /, "") : p.name || p.address), ...more);
  const date = h("div", { class: "cm-when" }, h("div", { class: "cm-date" }, whenLine(n.start)));
  const speakInline = n.m.speakers ? h("span", { class: "cm-speak compact" }, "🔔 Public Speaking Opportunity") : null;
  // the small tile: a short date on one line ("MON, DEC 14 · 6 PM"), as the full one wraps to two on a phone
  const shortDate = h("div", { class: "cm-when" }, h("div", { class: "cm-date" },
    `${n.start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${clockText(n.start)}`.toUpperCase()));
  if (n.live && !CARD && size !== "s") { // the stream, with the agenda beside it when there's room
    const head = h("div", { class: "cm-live-head" }, h("span", { class: "cm-live" }, "● Live now"), h("span", { class: "tile-meta" }, " · "),
      ext(n.video.url, "Open in YouTube ↗", "cm-live-yt"));
    if (size === "m") return h("div", { class: "tile-body" }, top, head, livePlayer(n));
    const all = tileAgenda(n);
    return h("div", { class: "tile-body" }, top, h("div", { class: `tile-split top cm-${size} cm-live-split` },
      h("div", {}, head, livePlayer(n)),
      h("div", { class: "cm-agenda-block" }, h("div", { class: "mini-head bb-mh" }, "On the agenda"), agendaList(all.slice(0, size === "xl" ? 9 : 7), all.length))));
  }
  if (size === "s") return h("div", { class: "tile-body" }, top, shortDate, placeLine(true), speaking(n, true));
  if (size === "m") return h("div", { class: "tile-body" }, top, date, placeLine(false, speakInline), buttons(n, { compact: true }));
  // The Facebook picture (?card=, not the &portrait/&wide downloads): just when, where, and how to watch; no agenda
  // (Brad, Dec. 13, 2026: "too much information").
  const q = new URLSearchParams(location.search);
  if (q.has("card") && !q.has("portrait") && !q.has("wide")) {
    // beside it, the agenda item picked by hand for that meeting (FEATURED); without one, the public hearings, the
    // residents' say (Brad, Dec. 13, 2026: "highlight Public Hearings as a priority"), as many as fit
    const all = tileAgenda(n), pick = FEATURED[n.m.start?.slice(0, 10)], hit = pick && all.find((x) => pick.test(x.title));
    const hearings = all.filter((x) => /^public hearing$/i.test(x.kind || ""));
    const shown = hit ? [hit] : hearings;
    return h("div", { class: "tile-body cm-card" }, top, h("div", { class: `cm-card-main${shown.length ? " cm-card-split" : ""}` },
      h("div", {}, when, where(n), speaking(n, true), buttons(n)),
      shown.length ? h("div", { class: `cm-feature${hit ? " cm-feature-one" : ""}` },
        h("div", { class: "mini-head bb-mh" }, hit ? "On the agenda" : shown.length > 1 ? "Public hearings" : "Public hearing"),
        hit ? h("ul", { class: "cm-items", role: "list" }, kindItem(hit)) : (() => { const l = agendaList(shown.map((x) => ({ ...x, kind: null }))); l.lastChild.dataset.fitMore = "more public hearing"; return l; })()) : null));
  }
  const all = tileAgenda(n), items = all.slice(0, size === "xl" ? 9 : 7), cer = size === "xl" ? ceremony(n) : []; // fit.js drops rows that don't fit
  return h("div", { class: "tile-body" }, top, h("div", { class: `tile-split top cm-${size}` },
    h("div", {}, when, where(n), speaking(n, true), buttons(n, { compact: true }),
      cer.length ? h("div", { class: "cm-cer-wrap" }, h("div", { class: "mini-head" }, "Also on the agenda"), h("ul", { class: "cm-items cm-cer", role: "list" }, cer.map(kindItem))) : null),
    h("div", { class: "cm-agenda-block" }, h("div", { class: "mini-head bb-mh" }, "On the agenda"), agendaList(items, all.length)),
    size === "xl" ? h("div", { class: "cm-ordered-block" }, h("div", { class: "mini-head bb-mh" }, "On the agenda"), // shown only in the portrait share picture
      agendaList(agendaInOrder(n))) : null));
}

export function renderCouncilMeeting(n) {
  const root = document.getElementById("councilmeeting-body");
  fill(root,
    h("section", { class: "card cm-hero" },
      h("h3", {}, "Kannapolis City Council Meeting"),
      n.live ? h("p", { class: "cm-live-line" }, "● Live now") : null,
      n.live && !CARD ? h("div", { class: "cm-live-slot" }) : null, // the tile's player is pinned here while the window is open (watchWindow)
      h("p", { class: "cm-date big" }, "🗓 ", whenLine(n.start)),
      h("p", { class: "cm-where big" }, "📍 ", placeText(n), " · ", ext(mapUrl(n), "Map ↗")),
      speaking(n),
      n.m.speakers ? h("p", { class: "tile-meta" }, "Speakers from the Floor is on the agenda: residents can speak to the Council.") : null,
      buttons(n),
      h("p", { class: "tile-meta" }, ext(n.m.agenda_page || n.m.meeting_url, "Agenda packet on CivicClerk ↗"), " · ", ext(n.m.meeting_url, "Meeting files ↗"))),
    h("section", { class: "card" }, h("h3", {}, "Agenda"),
      h("ol", { class: "cm-agenda" }, n.m.agenda_items.map((s) => h("li", {}, h("b", {}, s.section),
        s.items.length ? h("ol", { class: "cm-sub", type: "A" }, s.items.map((t, i) => h("li", {}, s.files?.[i] ? ext(s.files[i], t) : t))) : null)))), // each item's first file on the portal (Brad, Dec. 10, 2026)
    h("p", { class: "note" }, "Shown once the City has posted the meeting, its agenda and its live stream. The agenda is read from the City's ",
      ext(n.m.agenda_page || n.m.meeting_url, "CivicClerk portal"), " as published (the agenda packet has each item's details, and its cover gives the meeting place); the live stream is the City's YouTube ",
      ext("https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX", "City Council Meetings playlist"), ". Both are checked daily."));
}
