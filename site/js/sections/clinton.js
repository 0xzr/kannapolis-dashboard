// George Clinton, born in Kannapolis (Brad, Dec. 14, 2026: Entertainment's Hometown Music, after Kameron Marlowe). The
// classics with Apple's 30-second previews, his newest releases, his Kannapolis story, his honors (the NC Music Hall of
// Fame, here in Kannapolis), the Mothership at the Smithsonian, his newest videos and his shows. Previews, releases
// and videos: etl/build_clinton.py, daily; the rest hand-kept in data/manual/clinton.json, each with its source.
import { h, fill } from "../ui.js";
import { ext, day, noon, daysTo, playBtn, video } from "./marlowe.js";
import { openWindow } from "../os.js";

const ymd = (d) => d.toLocaleDateString("en-CA");
const long = (s) => day(s, { month: "long", day: "numeric", year: "numeric" });

/** His next birthday: { date, age, days }. */
export function birthday(C, now = new Date()) {
  const [y, m, d] = C.born.split("-").map(Number);
  let yr = now.getFullYear(), date = `${yr}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (daysTo(date, now) < 0) { yr += 1; date = `${yr}-${date.slice(5)}`; }
  return { date, age: yr - y, days: daysTo(date, now) };
}
/** Shows still ahead (a multi-day one until its last day), soonest first. */
export const clintonShows = (C, now = new Date()) => (C.shows || []).filter((s) => (s.end || s.date) >= ymd(now));
const showWhen = (s) => (s.end ? `${day(s.date, { month: "short", day: "numeric" })}–${noon(s.end).getDate()}` : day(s.date));

/** The P-Funk lava lamp behind the tile and the window's top card (Brad, Dec. 14, 2026, picked over a laser rig):
 *  glowing blobs drifting. Only transforms animate, so it stays on the compositor; still for reduced motion and in
 *  the share picture. */
export const funk = () => h("div", { class: "gc-fx gc-lava", "aria-hidden": "true" }, [1, 2, 3, 4, 5].map((i) => h("i", { class: `b${i}` })));

const classicRow = (c) => h("li", { class: "km-song gc-classic" }, playBtn(c),
  h("span", { class: "gc-ct" }, h("span", { class: "km-song-t" }, c.title), h("small", {}, c.artist)));

export function clintonTile(C, size, head) {
  const now = new Date(), b = birthday(C, now), next = clintonShows(C, now)[0], cover = C.visit?.photo_sq || C.classics[0]?.art;
  const top = head("ufo", C.color, "George Clinton");
  const lead = h("div", { class: "km-lead" }, cover ? (C.visit ? h("span", { class: "gc-photo" }, h("img", { class: "km-art", src: cover, alt: "George Clinton at G.W. Carver Elementary in Kannapolis, 2023", loading: "lazy" }),
      h("small", {}, "Photo: KCS")) : h("img", { class: "km-art", src: cover, alt: "Mothership Connection album cover", loading: "lazy" })) : null,
    h("div", {}, h("div", { class: `bb-next-label${b.days === 0 ? " cm-live" : ""}` }, b.days === 0 ? `Happy ${b.age}th birthday!` : "Born in Kannapolis"),
      h("div", { class: "km-title" }, "George Clinton"),
      h("div", { class: "km-when gc-when" }, b.days === 0 ? `Born here ${long(C.born)}` : `${C.tagline.replace(/, born in Kannapolis$/, "")} · ${long(C.born)}`)));
  const classics = (n) => [h("div", { class: "mini-head" }, "The classics · tap ▶ to hear"), h("ul", { class: "km-songs", role: "list" }, C.classics.slice(0, n).map(classicRow))];
  if (size === "s") return h("div", { class: "tile-body gc-body" }, funk(), top, lead);
  if (size === "m") return h("div", { class: "tile-body gc-body" }, funk(), top, lead, ...classics(2));
  if (size === "l") return h("div", { class: "tile-body gc-body" }, funk(), top, lead, ...classics(4),
    h("p", { class: "tile-meta km-near" }, "🏛 NC Music Hall of Fame, 2009, right here in Kannapolis"));
  const rel = (C.releases || []).slice(0, 2);
  return h("div", { class: "tile-body gc-body" }, funk(), top, h("div", { class: "km-xl" },
    h("div", { class: "km-col" }, lead,
      h("div", { class: "mini-head km-gap" }, "Honors"),
      h("ul", { class: "gc-honors", role: "list" }, C.honors.map((x) => h("li", { class: x.home ? "home" : null }, h("b", {}, String(x.year)), h("span", {}, x.text.replace(/, with Parliament-Funkadelic.*$/, "").replace("North Carolina", "NC").replace(/, right here in Kannapolis.*$/, ", here in Kannapolis").replace(/^The NC Music Hall of Fame's (Eddie Ray Lifetime Achievement Award).*$/, "$1"))))),
      h("p", { class: "tile-meta km-gap" }, "🛸 His Mothership is on view at the Smithsonian")),
    h("div", { class: "km-col" }, ...classics(7)),
    h("div", { class: "km-col" },
      next ? [h("div", { class: "mini-head" }, "Next show"), h("p", { class: "gc-next" }, h("b", {}, showWhen(next)), " · ", next.city, h("small", {}, next.venue))] : null,
      rel.length ? [h("div", { class: `mini-head${next ? " km-gap" : ""}` }, "New music"), h("ul", { class: "gc-rel", role: "list" }, rel.map((r) => h("li", {},
        h("img", { src: r.art, alt: "", loading: "lazy" }), h("span", {}, h("b", {}, r.title.replace(/ \(feat\..*\)$/, "")), h("small", {}, `${r.by} · ${day(r.date, { month: "short", year: "numeric" })}`)))))] : null,
      C.visit ? h("p", { class: "tile-meta km-gap" }, `🏫 Came home to G.W. Carver Elementary, ${day(C.visit.date, { month: "long", year: "numeric" })}`) : null,
      b.days <= 60 ? h("p", { class: "tile-meta" }, `🎂 Turns ${b.age} on ${day(b.date, { month: "long", day: "numeric" })}`) : null)));
}

export function renderClinton(C) {
  const now = new Date(), b = birthday(C, now), shows = clintonShows(C, now), M = C.mothership, H = C.hall;
  fill(document.getElementById("clinton-body"),
    h("section", { class: "card el-hero km-hero gc-hero" }, funk(), C.visit ? h("span", { class: "gc-photo" }, h("img", { class: "km-art lg", src: C.visit.photo_sq, alt: "George Clinton at G.W. Carver Elementary in Kannapolis, 2023" }),
      h("small", {}, "Photo: Kannapolis City Schools")) : null,
      h("div", { class: "el-hero-text" }, h("div", { class: `bb-next-label${b.days === 0 ? " cm-live" : ""}` }, `Born in Kannapolis · ${long(C.born)}`),
        h("h3", {}, "George Clinton"), h("p", { class: "km-when big" }, b.days === 0 ? `Happy ${b.age}th birthday!` : "The Godfather of Funk"),
        h("p", {}, "Parliament, Funkadelic, the Mothership: born here, grew up in New Jersey, and changed funk, rock and hip-hop. ",
          b.days ? `He turns ${b.age} on ${day(b.date, { month: "long", day: "numeric" })}.` : "")),
      h("div", { class: "el-hero-actions" }, ext(C.links.apple, "▶ Listen on Apple Music ↗", "btn-primary"),
        ext(C.links.youtube, "YouTube ↗", "pill-btn"), ext(C.links.site, "georgeclinton.com ↗", "pill-btn"))),

    h("h3", { class: "about-h" }, "From Kannapolis"),
    h("div", { class: "card" }, h("ul", { class: "km-home", role: "list" }, C.hometown.map((x) => h("li", {}, x.text, " ", h("small", {}, "(", ext(x.url, x.source), ")")))),
      h("div", { class: "gc-hall" }, h("b", {}, `🏛 See him in Kannapolis: ${H.name}`), h("span", {}, `${H.address} · ${H.note} `, ext(H.map, "Map ↗"), " · ", h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); openWindow("ncmhof"); } }, "The Hall of Fame ›")))),

    C.visit ? [h("h3", { class: "about-h" }, "He came home"), h("div", { class: "card gc-visit" },
      h("div", { class: "gc-visit-pics" }, h("img", { src: C.visit.photo, alt: "George Clinton, arms wide, in front of student art at G.W. Carver Elementary", loading: "lazy" }),
        h("img", { src: C.visit.photo2, alt: "George Clinton laughing at G.W. Carver Elementary", loading: "lazy" })),
      h("p", {}, C.visit.text, " ", h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); openWindow("kcs"); } }, "Kannapolis City Schools ›")),
      h("p", { class: "tile-meta" }, `${C.visit.credit} · `, ext(C.visit.url, `${C.visit.source} ↗`), " (more photos, with the students)"))] : null,

    h("h3", { class: "about-h" }, "The classics"),
    h("div", { class: "card" }, h("p", { class: "tile-meta" }, "Tap ▶ for a 30-second preview from Apple Music."),
      h("ol", { class: "km-tracks gc-tracks", role: "list" }, C.classics.map((c) => h("li", { class: "out" }, playBtn(c),
        h("span", { class: "gc-ct" }, h("span", { class: "km-song-t" }, c.title), h("small", {}, `${c.artist} · ${c.album}`)))))),

    C.releases?.length ? [h("h3", { class: "about-h" }, "New music"), h("div", { class: "card" }, h("ul", { class: "km-albums", role: "list" }, C.releases.map((r) => h("li", {},
      ext(r.url, [h("img", { src: r.art, alt: "", loading: "lazy" }), h("b", {}, r.title), h("small", {}, `${r.by} · ${r.kind} · ${day(r.date, { month: "short", day: "numeric", year: "numeric" })}`)])))))] : null,

    h("h3", { class: "about-h" }, "The Mothership, at the Smithsonian"),
    h("div", { class: "card gc-ship" }, h("p", {}, M.text), h("p", { class: "tile-meta" }, `${M.designed} · ${M.size}`),
      h("p", {}, h("b", {}, "🛸 "), M.on_view, ". "), h("p", { class: "tile-meta" }, ext(M.url, `${M.source}: ${M.title} ↗`))),

    h("h3", { class: "about-h" }, "Honors"),
    h("div", { class: "card" }, h("ul", { class: "gc-honors big", role: "list" }, C.honors.map((x) => h("li", { class: x.home ? "home" : null }, h("b", {}, String(x.year)), h("span", {}, x.text, " ", h("small", {}, ext(x.url, "source"))))))),

    C.featured_video || C.videos?.length ? [h("h3", { class: "about-h" }, "Watch"), h("div", { class: "card" },
      C.featured_video ? h("div", { class: "gc-feature" }, video(C.featured_video),
        h("p", {}, h("b", {}, `${C.featured_video.by} · ${C.featured_video.minutes} minutes`), " ", C.featured_video.note)) : null,
      C.videos?.length ? [h("div", { class: "mini-head km-gap" }, "Parliament Funkadelic live, from his channel"), h("div", { class: "km-videos" }, C.videos.slice(0, 6).map(video))] : null)] : null,

    shows.length ? [h("h3", { class: "about-h" }, "On the road"), h("div", { class: "card" },
      h("ul", { class: "gc-shows", role: "list" }, shows.map((s) => h("li", {},
        h("span", { class: "mk-show-date" }, h("small", {}, day(s.date, { weekday: "short" })), h("b", {}, s.end ? `${noon(s.date).getDate()}–${noon(s.end).getDate()}` : String(noon(s.date).getDate())), h("small", {}, day(s.date, { month: "short" }))),
        h("span", { class: "gc-show-t" }, h("b", {}, s.city), h("span", {}, s.venue), s.note ? h("small", {}, s.note) : null),
        ext(s.url, `${s.source} ↗`, "gc-show-src")))),
      h("p", { class: "tile-meta" }, "His full schedule: ", ext(C.links.tour, "georgeclinton.com/tour-dates"), "."))] : null,

    h("p", { class: "note" }, "Previews, releases and links from Apple Music's public catalog (George Clinton, Parliament, Funkadelic), and videos from ",
      ext(C.links.youtube, "his YouTube channel"), ", read once a day. \"The Godfather of Funk\": ", ext(C.tagline_source.url, C.tagline_source.label), ". The Mothership: the Smithsonian's open-access record."));
}
