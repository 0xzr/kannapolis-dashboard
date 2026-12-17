// Kameron Marlowe, country singer from Kannapolis (Brad, Dec. 14, 2026: Entertainment's Hometown Music). His new
// self-titled album (Jan. 22, 2027) with a countdown, the songs already out with Apple's 30-second previews, his newest
// videos (played here, in YouTube's no-cookie player, only when tapped), the shows (the ones nearest Kannapolis marked),
// his Kannapolis story and his albums. Albums, songs, previews and videos: etl/build_marlowe.py, daily (Apple's public
// catalog, his YouTube channel's feed); shows and the hometown facts hand-kept in data/manual/marlowe.json, each sourced.
import { h, fill } from "../ui.js";
import { openWindow } from "../os.js";

const ymd = (d) => d.toLocaleDateString("en-CA");
export const noon = (s) => new Date(`${s}T12:00`);
export const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls, onclick: (ev) => ev.stopPropagation() }, label);
export const day = (s, o = { weekday: "short", month: "short", day: "numeric" }) => noon(s).toLocaleDateString("en-US", o);
export const daysTo = (s, now = new Date()) => Math.round((noon(s) - noon(ymd(now))) / 864e5);
const NEAR = /, (NC|SC)$/; // the shows closest to Kannapolis: North and South Carolina

/** The album's state: { out, days, text } — "New album Fri, Jan 22 · 39 days", "Out today", "Out now". */
export function albumState(A, now = new Date()) {
  const n = daysTo(A.date, now);
  if (n > 1) return { out: false, days: n, label: "New album", text: `${day(A.date)} · ${n} days` };
  if (n === 1) return { out: false, days: 1, label: "New album", text: "Out tomorrow" };
  if (n === 0) return { out: true, days: 0, label: "New album", text: "Out today" };
  return { out: true, days: n, label: n > -60 ? "New album" : "Latest album", text: `Out now · since ${day(A.date, { month: "short", day: "numeric" })}` };
}
/** The songs you can hear now (a preview), newest first. */
export const outNow = (A) => A.songs.filter((s) => s.preview).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
/** Shows still ahead, soonest first. */
export const upcomingShows = (M, now = new Date()) => (M.shows || []).filter((s) => s.date >= ymd(now));
export const nearShow = (M, now) => upcomingShows(M, now).find((s) => NEAR.test(s.city)) || null;

// One preview plays at a time; the button that started it shows ❚❚ until it ends or another starts.
// (The old button is reset right away when another starts: the audio's "pause" event arrives only after the new song
// has begun, so it's ignored unless the audio really is stopped. Brad, Dec. 14, 2026: buttons stuck on ❚❚.)
let audio = null, playing = null;
const off = (b) => { if (b) { b.classList.remove("on"); b.setAttribute("aria-label", b.dataset.label); } };
function play(btn, url) {
  if (playing === btn) { audio.pause(); return; }
  if (!audio) {
    audio = new Audio();
    const stopped = () => { if (audio.paused || audio.ended) { off(playing); playing = null; } };
    audio.addEventListener("pause", stopped); audio.addEventListener("ended", stopped);
  }
  off(playing);
  audio.src = url; audio.play().catch(() => { off(btn); if (playing === btn) playing = null; });
  playing = btn; btn.classList.add("on"); btn.setAttribute("aria-label", `Pause ${btn.dataset.label.replace(/^Play /, "")}`);
}
export function playBtn(s) {
  const label = `Play a 30-second preview of ${s.title}`;
  return h("button", { type: "button", class: "km-play", "data-label": label, "aria-label": label, title: "30-second preview (Apple Music)",
    onclick: (ev) => { ev.stopPropagation(); play(ev.currentTarget, s.preview); } });
}
const songRow = (s, now) => h("li", { class: "km-song" }, playBtn(s), h("span", { class: "km-song-t" }, s.title),
  s.date && daysTo(s.date, now) > -8 ? h("span", { class: "km-new" }, "New") : null);

/** A big acoustic guitar standing behind the tile and the window's top card, its strings twanging now and then (Brad,
 *  Dec. 16, 2026, from a photo of Kameron on stage with his sunburst dreadnought), zoomed in on the top of its body,
 *  filling the whole widget (his follow-up asks: zoomed, then less wide, true to a dreadnought's shape). Drawn here, not his photo. The
 *  strings are HTML lines over the drawing so only their transforms animate (compositor-only); still for reduced
 *  motion and in the share picture. */
const GUITAR_SVG = `<svg viewBox="30 298 140 232" aria-hidden="true">
  <defs><radialGradient id="kmBurst" cx="100" cy="440" r="125" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#e3a848"/><stop offset=".45" stop-color="#bf6a1f"/><stop offset=".8" stop-color="#4a1d09"/><stop offset="1" stop-color="#150804"/></radialGradient></defs>
  <g transform="translate(100 0) scale(1.06 1) translate(-100 0)">
    <path d="M100 316 C82 316 56 317 46 327 C39 334 37 352 38 375 C39 408 52 425 50 445 C48 465 18 485 18 530 C18 575 60 597 100 597 C140 597 182 575 182 530 C182 485 152 465 150 445 C148 425 161 408 162 375 C163 352 161 334 154 327 C144 317 118 316 100 316 Z" fill="url(#kmBurst)" stroke="#eadcbc" stroke-width="1.6"/>
    <path d="M117 398 C138 402 148 428 144 454 C140 476 124 484 112 471 C123 452 125 424 117 398 Z" fill="#2a1009" opacity=".85"/>
  </g>
  <circle cx="100" cy="415" r="29" fill="none" stroke="#eadcbc" stroke-width="1.4" opacity=".8"/>
  <circle cx="100" cy="415" r="25.5" fill="none" stroke="#eadcbc" stroke-width=".8" opacity=".6"/>
  <circle cx="100" cy="415" r="22" fill="#0b0604"/>
  <rect x="86" y="250" width="28" height="82" rx="2" fill="#241510"/>
  <rect x="74" y="503" width="52" height="12" rx="4" fill="#1a0c06"/>
  <rect x="82" y="506" width="36" height="2.2" rx="1" fill="#efe6d2"/>
  <g stroke="#cfc6b2" stroke-width="1.1">${[258, 272, 285, 297, 308].map((y) => `<line x1="86" x2="114" y1="${y}" y2="${y}"/>`).join("")}</g>
</svg>`;
const STRINGS = [90, 94, 98, 102, 106, 110]; // x in the drawing, low E to high E, from the top of the view down to the saddle (y 507)
export const guitar = () => {
  const box = h("div", { class: "km-guitar" });
  box.innerHTML = GUITAR_SVG;
  STRINGS.forEach((x, i) => box.append(h("i", { class: `km-str s${i + 1}`, style: `left:${(((x - 30) / 140) * 100).toFixed(1)}%` }))); // the view starts at x 30, 140 wide
  return h("div", { class: "gc-fx km-gfx", "aria-hidden": "true" }, box);
};

export function marloweTile(M, size, head) {
  const A = M.album, now = new Date(), st = albumState(A, now), songs = outNow(A), near = nearShow(M, now);
  const top = head("guitar", M.color, "Kameron Marlowe");
  const cover = h("img", { class: "km-art", src: A.art, alt: `${A.title} album cover`, loading: "lazy" });
  const lead = h("div", { class: "km-lead" }, cover, h("div", {},
    h("div", { class: `bb-next-label${st.days === 0 ? " cm-live" : ""}` }, st.label),
    h("div", { class: "km-title" }, A.title),
    h("div", { class: "km-when" }, st.text)));
  // No Listen on Apple Music button on the tile (Brad, Dec. 16, 2026: a tap should open the widget, not send people off
  // to Apple Music right away); it's in the window, like George Clinton's.
  if (size === "s") return h("div", { class: "tile-body gc-body" }, guitar(), top, lead);
  const list = (n) => h("ul", { class: "km-songs", role: "list" }, songs.slice(0, n).map((s) => songRow(s, now)));
  const show = near ? h("p", { class: "tile-meta km-near" }, "🎸 Nearest show: ", h("b", {}, `${near.city.replace(/, (NC|SC)$/, " $1")}`), ` · ${near.venue} · ${day(near.date)}`) : null;
  const outHead = h("div", { class: "mini-head" }, st.out ? "From the album" : `Out now from the album · ${songs.length} of ${A.songs.length}`);
  if (size === "m") return h("div", { class: "tile-body gc-body" }, guitar(), top, lead, list(2));
  const v = M.videos?.[0];
  // Large: his newest video beside the album and songs where the tile is wide enough (Brad, Dec. 16, 2026: "plenty of
  // room on right side"); it plays right on the tile, so people stay. A narrow Large tile (phones) hides it.
  if (size === "l") return h("div", { class: "tile-body gc-body km-lwrap" }, guitar(), top, h("div", { class: "km-l" },
    h("div", { class: "km-col" }, lead, outHead, list(4), show),
    v ? h("div", { class: "km-col km-l-vid" }, h("div", { class: "mini-head" }, "Newest video"), video(v)) : null));
  // XL: three columns: the album and his Carolina shows, the songs out now, his newest video (plays right here)
  const carolina = upcomingShows(M, now).filter((x) => NEAR.test(x.city));
  return h("div", { class: "tile-body gc-body" }, guitar(), top, h("div", { class: "km-xl" },
    h("div", { class: "km-col" }, lead,
      carolina.length ? [h("div", { class: "mini-head km-gap" }, `In the Carolinas · ${carolina.length} show${carolina.length > 1 ? "s" : ""}`),
        h("ul", { class: "km-cshows", role: "list" }, carolina.map((x) => h("li", {}, h("b", {}, day(x.date, { month: "short", day: "numeric" })),
          h("span", {}, x.city.replace(/, (NC|SC)$/, " $1")), h("small", {}, `${day(x.date, { weekday: "short" })} · ${x.venue}`))))] : show),
    h("div", { class: "km-col" }, outHead, list(7)),
    v ? h("div", { class: "km-col" }, h("div", { class: "mini-head" }, "Newest video"), video(v),
      h("p", { class: "tile-meta km-gap" }, "From Kannapolis · A.L. Brown High, Class of 2015 · ", h("i", {}, "The Voice"), " season 15")) : null));
}

/** The shows in three runs: the album release shows, the Take You Down With Me Tour (its announced span), and the rest. */
function legs(M, shows) {
  const T = M.tour_source, inTour = (s) => !s.release && s.date >= T.from && s.date <= T.to;
  return [["Album release shows", "He stays after each one to sign records", shows.filter((s) => s.release)],
    [M.tour_name, null, shows.filter(inTour)],
    ["More shows", "Festivals, Canada, Australia, the UK and Europe", shows.filter((s) => !s.release && !inTour(s))]];
}

/** A video: its thumbnail until tapped, then YouTube's no-cookie player in its place. */
export function video(v) {
  const box = h("div", { class: "km-video" });
  const start = () => fill(box, h("iframe", { src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1`, title: v.title,
    allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" }));
  fill(box, h("button", { type: "button", class: "km-thumb", onclick: (ev) => { ev.stopPropagation(); start(); }, "aria-label": `Play ${v.title}` },
    h("img", { src: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, alt: "", loading: "lazy" }), h("span", { class: "km-thumb-play", "aria-hidden": "true" }, "▶")));
  return h("figure", { class: "km-vid" }, box, h("figcaption", {}, v.title.replace(/^Kameron Marlowe\s*[-–]\s*/, ""), h("small", {}, ` · ${day(v.date, { month: "short", day: "numeric", year: "numeric" })}`)));
}

export function renderMarlowe(M) {
  const A = M.album, now = new Date(), st = albumState(A, now), shows = upcomingShows(M, now);
  const albums = (M.albums || []).filter((a) => !a.single && a.id !== A.id);
  fill(document.getElementById("marlowe-body"),
    h("section", { class: "card el-hero km-hero gc-hero" }, guitar(), h("img", { class: "km-art lg", src: A.art, alt: `${A.title} album cover` }),
      h("div", { class: "el-hero-text" }, h("div", { class: `bb-next-label${st.days === 0 ? " cm-live" : ""}` }, `${st.label} · ${day(A.date, { month: "long", day: "numeric", year: "numeric" })}`),
        h("h3", {}, A.title), h("p", { class: "km-when big" }, st.out ? st.text : `${st.days} days to go`),
        h("p", {}, `${M.album_note} ${A.songs.length} songs.`)),
      h("div", { class: "el-hero-actions" }, ext(A.url, "▶ Listen on Apple Music ↗", "btn-primary"),
        ext(M.links.youtube, "YouTube ↗", "pill-btn"), ext(M.links.site, "kameronmarlowe.com ↗", "pill-btn"))),

    h("h3", { class: "about-h" }, "The songs"),
    h("div", { class: "card" }, h("p", { class: "tile-meta" }, st.out ? "Tap ▶ for a 30-second preview; the whole album is on Apple Music." :
      `${outNow(A).length} of the ${A.songs.length} songs are out already: tap ▶ for a 30-second preview. The rest arrive ${day(A.date, { weekday: "long", month: "long", day: "numeric" })}.`),
      h("ol", { class: "km-tracks", role: "list" }, A.songs.map((s) => h("li", { class: s.preview ? "out" : "soon" }, h("span", { class: "km-n" }, String(s.n)),
        s.preview ? playBtn(s) : h("span", { class: "km-play off", "aria-hidden": "true" }), h("span", { class: "km-song-t" }, s.title),
        h("small", {}, s.preview ? (s.date && daysTo(s.date, now) > -8 ? "New" : s.ms ? `${Math.floor(s.ms / 60000)}:${String(Math.round((s.ms % 60000) / 1000)).padStart(2, "0")}` : "") : day(A.date, { month: "short", day: "numeric" })))))),

    M.videos?.length ? [h("h3", { class: "about-h" }, "Watch"), h("div", { class: "card" }, h("div", { class: "km-videos" }, M.videos.map(video)))] : null,

    shows.length ? [h("h3", { class: "about-h" }, "On the road"),
      h("div", { class: "card" }, h("p", { class: "tile-meta" }, `${shows.length} shows ahead, from the tour list on `, ext(`${M.links.site}/#tour`, "his site"), ". Tap a show for tickets."),
        legs(M, shows).map(([name, sub, list]) => list.length ? h("div", { class: "km-leg" }, h("div", { class: "mini-head" }, name, sub ? h("span", { class: "km-leg-sub" }, ` · ${sub}`) : null),
          h("ol", { class: "km-shows", role: "list" }, list.map((s) => h("li", { class: NEAR.test(s.city) ? "near" : null },
            h("a", { href: s.tickets, target: "_blank", rel: "noopener", "aria-label": `Tickets: ${s.city}, ${s.venue}, ${day(s.date, { weekday: "long", month: "long", day: "numeric" })}` },
              h("span", { class: "km-sd" }, day(s.date, { weekday: "short" })), h("span", { class: "km-sm" }, day(s.date, { month: "short", day: "numeric" })),
              h("b", { class: "km-sc" }, s.city), h("span", { class: "km-sv" }, s.venue),
              h("span", { class: "km-sn" }, [s.sold_out ? "Sold out" : null, s.note ? s.note[0].toUpperCase() + s.note.slice(1) : null, NEAR.test(s.city) ? "Closest to Kannapolis" : null].filter(Boolean).join(" · ")),
              h("span", { class: "km-st" }, "Tickets ↗")))))) : null),
        h("p", { class: "tile-meta" }, "Shows read daily from his site's tour list (Seated). Release shows: ", ext(M.release_shows.url, "That Eric Alper (Nov. 11, 2026)"), "; the tour as announced: ", ext(M.tour_source.url, M.tour_source.label), "."))] : null,

    h("h3", { class: "about-h" }, "From Kannapolis"),
    h("div", { class: "card" }, h("ul", { class: "km-home", role: "list" }, M.hometown.map((x) => h("li", {}, x.text, " ",
      h("small", {}, "(", ext(x.url, x.source), ")", x.opens ? [" · ", h("a", { href: "#", onclick: (ev) => { ev.preventDefault(); openWindow(x.opens); } }, x.opens === "kcs" ? "Kannapolis City Schools ›" : "Cannon Ballers ›")] : null))))),

    albums.length ? [h("h3", { class: "about-h" }, "Albums"), h("div", { class: "card" }, h("ul", { class: "km-albums", role: "list" }, albums.map((a) => h("li", {},
      ext(a.url, [h("img", { src: a.art, alt: "", loading: "lazy" }), h("b", {}, a.title), h("small", {}, `${a.date.slice(0, 4)} · ${a.tracks} songs`)])))))] : null,

    h("p", { class: "note" }, "Albums, songs, 30-second previews and links from Apple Music's public catalog, and videos from ", ext(M.links.youtube, "his YouTube channel"),
      ", read once a day. ", `${A.label || ""}`, " The album's description: ", ext(M.album_note_source.url, M.album_note_source.label), "."));
}
