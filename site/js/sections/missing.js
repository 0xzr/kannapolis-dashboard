// Kannapolis Missing (Dec. 21, 2026): children the National Center for Missing & Exploited Children lists as missing
// from Kannapolis, China Grove, Landis or Concord, and the local news about missing people (Local Headlines' stories).
// Data: data/generated/missing.json (etl/build_missing.py), read with the news every 30 minutes. A case leaves when
// NCMEC takes its poster down: nothing here ever says a child was found. The photos come from NCMEC's own address.
import { h, fill } from "../ui.js";
import { facePic } from "./frontpage.js";

export const COLOR = "#2f6db5";
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls, onclick: (ev) => ev.stopPropagation() }, label);
// every number written one way, 704-920-4000 (the state's alerts write "(336) 727-2112"), as the same call button
const fmt = (phone) => { const d = phone.replace(/\D/g, ""); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d.length === 11 && d[0] === "1" ? `1-${d.slice(1, 4)}-${d.slice(4, 7)}-${d.slice(7)}` : phone; };
const call = (phone, label, cls = "mp-call") => h("a", { href: `tel:${phone.replace(/\D/g, "")}`, class: cls, onclick: (ev) => ev.stopPropagation() }, label.replace(/[\d()][\d() .-]{6,}\d/, (m) => fmt(m)));
const longDay = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const shortDay = (s) => { const d = new Date(`${s}T12:00`), now = new Date();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) }); };
const list = (xs) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`;
const photo = (c, cls = "mp-photo") => c.photo
  ? h("img", { class: cls, src: c.photo, alt: `Photo of ${c.name}`, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" })
  : h("div", { class: `${cls} mp-nophoto`, "aria-hidden": "true" });

// The lines to call, each from its own source: NCMEC's site, the NC Center for Missing Persons' site, the KPD page
export const LINES = [
  ["Emergency", "911"],
  ["Kannapolis Police (non-emergency)", "704-920-4000"],
  ["NCMEC, 1-800-THE-LOST", "1-800-843-5678"],
  ["NC Center for Missing Persons, 1-800-522-KIDS", "1-800-522-5437"],
];

// a state alert (Silver, AMBER, Missing Endangered, Ashanti, Missing Weather) from the N.C. Center for Missing Persons:
// at the top, with what to look for. Gone when the Center cancels it. Each in its own kind's color (Dec. 27, 2026:
// "amber alerts should be amber color, silver silver color; missing persons should be distinct colors from other
// alerts"): AMBER amber, Silver silver, the rest purple, none of them the weather's red or a watch's yellow.
export const kindClass = (a) => (/amber/i.test(a?.kind || "") ? "mp-k-amber" : /silver/i.test(a?.kind || "") ? "mp-k-silver" : "mp-k-other");
const alertPhoto = (a, cls) => a.photo ? h("img", { class: cls, src: a.photo, alt: `Photo of ${a.name}`, loading: "lazy", decoding: "async" }) : h("div", { class: `${cls} mp-nophoto`, "aria-hidden": "true" });
const issuedLine = (a) => a.issued ? `Issued ${longDay(a.issued)}${a.issued_time ? `, ${a.issued_time}` : ""}` : "";
function alertCard(a) {
  return h("article", { class: `mp-card mp-alert ${kindClass(a)}` },
    alertPhoto(a, "mp-photo"),
    h("div", { class: "mp-info" },
      h("p", { class: "mp-kind" }, a.kind.toUpperCase()),
      h("h3", { class: "mp-name" }, a.name),
      h("p", { class: "mp-facts" }, [a.age && `Age ${a.age}`, a.gender].filter(Boolean).join(" · ")),
      a.looks ? h("p", { class: "mp-facts" }, a.looks) : null,
      a.marks ? h("p", { class: "mp-facts" }, a.marks) : null,
      a.clothing ? h("p", { class: "mp-facts" }, h("b", {}, "Wearing: "), a.clothing) : null,
      a.last_seen ? h("p", { class: "mp-facts" }, h("b", {}, "Last seen: "), a.last_seen) : null,
      a.vehicle ? h("p", { class: "mp-facts" }, h("b", {}, "Vehicle: "), a.vehicle) : null,
      h("p", { class: "mp-ask" }, `Anyone with information: ${a.contact || a.agency}`),
      h("div", { class: "mp-actions" }, a.phone ? call(a.phone, `📞 ${a.phone}`, "mp-call mp-call-red") : null, ext(a.url, "The state's alert ↗", "mp-poster")),
      h("p", { class: "mp-when" }, issuedLine(a))));
}

function card(c) {
  return h("article", { class: "mp-card" },
    photo(c),
    h("div", { class: "mp-info" },
      h("h3", { class: "mp-name" }, c.name),
      h("p", { class: "mp-facts" }, `Age now ${c.age} · from ${c.town}`),
      h("p", { class: "mp-facts" }, `Missing since ${longDay(c.missing)}`),
      h("p", { class: "mp-ask" }, `Anyone with information: ${c.agency}`),
      h("div", { class: "mp-actions" }, call(c.phone, `📞 ${c.phone}`), ext(c.poster, "NCMEC poster ↗", "mp-poster"))));
}

// a news story about a missing person (adults come only this way): the outlet's own picture, cropped around the face
const newsPic = (s, cls) => { const img = s.image ? facePic(s.image, s.focus) : null; if (img) { img.className = `${cls} face-crop`; img.alt = ""; } return img || h("div", { class: `${cls} mp-nophoto`, "aria-hidden": "true" }); };
// the person a story names, read from the story itself (etl/build_missing.py story_facts): shown like the others, the
// newsroom credited and linked; the call line quoted as the story has it
function personCard(s) {
  const p = s.person, src = s.links[0];
  return h("article", { class: "mp-card mp-story" },
    ext(src.url, newsPic(s, "mp-photo")),
    h("div", { class: "mp-info" },
      h("h3", { class: "mp-name" }, p.name),
      p.age ? h("p", { class: "mp-facts" }, `Age ${p.age}`) : null,
      p.seen ? h("p", { class: "mp-facts" }, p.seen) : null,
      p.call ? h("p", { class: "mp-ask" }, `“${p.call}”`) : null,
      h("div", { class: "mp-actions" }, p.phone ? call(p.phone, `📞 ${p.phone}`) : null, ext(src.url, `${src.outlet}'s story ↗`, "mp-poster")),
      h("p", { class: "mp-when" }, `${src.outlet}, ${longDay(s.date)}: ${s.title}`)));
}
function story(s) {
  if (s.person?.name) return personCard(s);
  return h("article", { class: "mp-card mp-story" },
    ext(s.links[0].url, newsPic(s, "mp-photo")),
    h("div", { class: "mp-info" },
      h("p", { class: "mp-facts mp-when" }, `${longDay(s.date)} · `, h("span", { class: "al-outlets" }, s.links.map((l) => ext(l.url, l.outlet, "al-outlet")))),
      h("h3", { class: "mp-name mp-headline" }, ext(s.links[0].url, s.title)),
      s.excerpt ? h("p", { class: "mp-ask" }, s.excerpt) : null,
      h("div", { class: "mp-actions" }, ext(s.links[0].url, "Read the story ↗", "mp-poster"))));
}

const lines = (cls = "mp-lines") => h("ul", { class: cls, role: "list" }, LINES.map(([who, n]) => h("li", {}, h("span", {}, who), call(n, `📞 ${n}`, n === "911" ? "mp-call mp-call-red" : "mp-call"))));

export function renderMissing(M) {
  const towns = list(M.towns);
  const kids = M.children.length
    ? h("div", { class: "mp-grid" }, M.children.map(card))
    : h("p", { class: "mp-none" }, `No children from ${towns} are on NCMEC's list right now.`);
  const al = M.alerts || [];
  fill(document.getElementById("missing-body"),
    al.length ? h("div", { class: `mp-alerts ${kindClass(al[0])}` }, h("h3", { class: "mp-sub mp-sub-red" }, al.length > 1 ? "Active alerts" : "Active alert"), h("div", { class: "mp-grid" }, al.map(alertCard))) : null,
    h("p", { class: "mp-lede" }, `Have you seen them? Children the National Center for Missing & Exploited Children lists as missing from ${towns}, newest first.`),
    kids,
    h("h3", { class: "mp-sub" }, "In the news"),
    M.news.length ? h("div", { class: "mp-grid" }, M.news.map(story))
      : h("p", { class: "mp-none" }, "No local stories about a missing person in the last 30 days."),
    h("h3", { class: "mp-sub" }, "If you know something"),
    lines(),
    h("p", { class: "note" },
      "Alerts: the N.C. Center for Missing Persons' active Silver, AMBER, Missing Endangered, Ashanti and Missing Weather Alerts (", ext("https://nccmp.ncshp.gov", "nccmp.ncshp.gov"), "). An alert is shown when the last-seen place is in one of these towns or their ZIP codes, or one of their police departments reported it. It's gone when the Center cancels the alert. ",
      "Children: NCMEC's North Carolina feed (", ext("https://www.missingkids.org/gethelpnow/search/rss", "missingkids.org"), "), read every 30 minutes. ",
      `A case is shown when NCMEC lists the child as missing from ${towns}, with the agency NCMEC names to call. `,
      "A case leaves this list when NCMEC takes its poster down. Photos are NCMEC's. ",
      "News: Local Headlines' stories from the last 30 days whose headline says a person is missing or names a Silver, Amber, Endangered or Ashanti Alert. ",
      "Adults appear only when the news covers them. Flyers shared on social media aren't used."));
}

export function missingTile(M, size, head) {
  const hd = head("search", COLOR, "Kannapolis Missing");
  const kids = M.children, n = { s: 1, m: 2, l: 3, xl: 4 }[size] || 2;
  const newsMini = (s) => { const p = s.person; return p?.name
    ? h("div", { class: "mp-mini" }, newsPic(s, "mp-mphoto"),
      h("div", {}, h("b", {}, p.name), p.age ? h("span", { class: "tile-meta" }, `Age ${p.age}`) : null,
        p.seen ? h("span", { class: "tile-meta mp-clamp2" }, p.seen) : h("span", { class: "tile-meta" }, `${s.links[0].outlet}, ${shortDay(s.date)}`),
        size === "s" || !p.phone ? null : call(p.phone, `📞 ${p.phone}`, "mp-call mp-call-s")))
    : h("div", { class: "mp-mini" }, newsPic(s, "mp-mphoto"),
      h("div", {}, h("b", { class: "mp-clamp" }, s.title), h("span", { class: "tile-meta" }, `${s.links.map((l) => l.outlet).join(" · ")}, ${shortDay(s.date)}`))); };
  const alertMini = (a) => h("div", { class: `mp-mini mp-mini-alert ${kindClass(a)}` }, alertPhoto(a, "mp-mphoto"),
    h("div", {}, h("span", { class: "mp-kind" }, a.kind), h("b", {}, a.name), h("span", { class: "tile-meta mp-clamp2" }, a.last_seen ? `Last seen: ${a.last_seen.replace(/^LAST SEEN (?:IN|AT|ON|NEAR) (?:THE )?/i, "")}` : `Age ${a.age}`),
      size === "s" || !a.phone ? null : call(a.phone, `📞 ${a.phone}`, "mp-call mp-call-s mp-call-red")));
  const al = M.alerts || [];
  if (!al.length && !kids.length && !M.news.length) {
    return h("div", { class: "tile-body" }, hd,
      h("p", { class: "mp-none" }, `No children from ${list(M.towns)} on NCMEC's list right now.`),
      size === "s" ? null : lines("mp-lines mp-lines-tile"));
  }
  const mini = (c) => h("div", { class: "mp-mini" }, photo(c, "mp-mphoto"),
    h("div", {}, h("b", {}, c.name), h("span", { class: "tile-meta" }, `${c.age}, from ${c.town}`), h("span", { class: "tile-meta" }, `Missing since ${shortDay(c.missing)}`),
      size === "s" ? null : call(c.phone, `📞 ${c.phone}`, "mp-call mp-call-s")));
  // the news (adults like Brian Roach, Dec. 21, 2026) after the children, in the room that's left
  const minis = [...al.map(alertMini), ...kids.map(mini), ...M.news.map(newsMini)], shown = minis.slice(0, n);
  const more = minis.length > n ? h("p", { class: "tile-meta" }, `+ ${minis.length - n} more`) : null;
  return h("div", { class: "tile-body" }, hd,
    size === "s" ? null : h("p", { class: `mp-tlede${al.length ? ` mp-red ${kindClass(al[0])}` : ""}` }, al.length ? `${al[0].kind} · have you seen them?` : "Have you seen them?"),
    h("div", { class: `mp-minis mp-minis-${size}`, style: `--n:${shown.length}` }, shown), more);
}

/** The News tab's front page: the photos at the top of the right column whenever NCMEC lists a child from our towns
 *  (Dec. 21, 2026: "I really want the photos in the widget"). Opens the widget for who to call. */
export function missingBox(M, open) {
  if (!M?.alerts?.length && !M?.children?.length && !M?.news?.length) return null;
  return h("section", { class: "fp-box mp-fp" }, h("h3", { class: "fp-section" }, "Have You Seen Them?"),
    h("button", { type: "button", class: "fp-puzzle-btn", onclick: open, "aria-label": "Kannapolis Missing: who to call" },
      h("div", { class: "fp-kicker" }, "Kannapolis Missing"),
      h("div", { class: "mp-fp-row" }, [
        ...(M.alerts || []).map((a) => h("div", { class: `mp-fp-kid mp-fp-alert ${kindClass(a)}` }, alertPhoto(a, "mp-fp-photo"),
          h("span", { class: "mp-kind" }, a.kind), h("b", {}, a.name), h("span", {}, a.age ? `Age ${a.age}` : ""))),
        ...M.children.map((c) => h("div", { class: "mp-fp-kid" }, photo(c, "mp-fp-photo"),
          h("b", {}, c.name), h("span", {}, `${c.age}, from ${c.town}`), h("span", {}, `Missing since ${shortDay(c.missing)}`))),
        ...M.news.map((s) => h("div", { class: "mp-fp-kid" }, newsPic(s, "mp-fp-photo"), ...(s.person?.name
          ? [h("b", {}, s.person.name), s.person.age ? h("span", {}, `Age ${s.person.age}`) : null, s.person.seen ? h("span", { class: "mp-clamp2" }, s.person.seen) : null]
          : [h("b", { class: "mp-clamp" }, s.title), h("span", {}, `${s.links[0].outlet}, ${shortDay(s.date)}`)])))].slice(0, 3))),
    h("button", { type: "button", class: "fp-section-link", onclick: open }, "Who to call", " ›"));
}
