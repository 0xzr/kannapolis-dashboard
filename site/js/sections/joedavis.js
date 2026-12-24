// The Joe Davis Band, a guitar rock power trio from Kannapolis (Brad, Dec. 24, 2026: "this rocker is from Kannapolis";
// Entertainment's Hometown Music, beside Kameron Marlowe and George Clinton). Songs to hear with Apple's 30-second
// previews, the albums (Apple Music's and the three only on Bandcamp), the band's own words and its newest videos.
// Previews, releases and videos: etl/build_joedavis.py, daily; the rest hand-kept in data/manual/joedavis.json.
import { h, fill } from "../ui.js";
import { ext, day, playBtn, video } from "./marlowe.js";

const yr = (s) => s.slice(0, 4);
/** Every album, newest first: Apple's (without the live single) and Bandcamp's own, one list. */
export const jdAlbums = (J) => [...(J.releases || []).filter((r) => !r.single).map((r) => ({ ...r, where: "Apple Music" })),
  ...(J.bandcamp_albums || []).map((r) => ({ ...r, where: "Bandcamp" }))].sort((a, b) => b.date.localeCompare(a.date));
const vtitle = (t) => t.replace(/^the joe davis band\s*[-–:]\s*/i, "").replace(/^./, (c) => c.toUpperCase());

/** Stage lights sweeping behind the tile and the window's top card: two beams swinging from the rig (Brad likes a
 *  playful touch on each music widget: Marlowe's guitar, Clinton's lava lamp). Only transforms animate, so it stays on
 *  the compositor; still for reduced motion and in the share picture. */
export const stage = () => h("div", { class: "gc-fx jd-fx", "aria-hidden": "true" }, h("i", { class: "l1" }), h("i", { class: "l2" }), h("i", { class: "l3" }));

const songRow = (s) => h("li", { class: "km-song gc-classic" }, playBtn(s),
  h("span", { class: "gc-ct" }, h("span", { class: "km-song-t" }, s.title), h("small", {}, s.album)));

export function joeDavisTile(J, size, head) {
  const all = jdAlbums(J), newest = all[0], P = J.photo;
  const top = head("guitar", J.color, "The Joe Davis Band");
  const lead = h("div", { class: "km-lead" }, P ? h("img", { class: "km-art jd-face", src: P.sq, alt: P.alt, loading: "lazy" }) : newest ? h("img", { class: "km-art", src: newest.art, alt: `${newest.title} album cover`, loading: "lazy" }) : null,
    h("div", {}, h("div", { class: "bb-next-label" }, "From Kannapolis"), h("div", { class: "km-title" }, "The Joe Davis Band"),
      h("div", { class: "km-when gc-when" }, "Guitar rock power trio")));
  const songs = (n) => [h("div", { class: "mini-head" }, "Songs to hear · tap ▶"), h("ul", { class: "km-songs", role: "list" }, (J.songs || []).slice(0, n).map(songRow))];
  if (size === "s") return h("div", { class: "tile-body gc-body jd-body" }, stage(), top, lead);
  if (size === "m") return h("div", { class: "tile-body gc-body jd-body" }, stage(), top, lead, ...songs(2));
  if (size === "l") return h("div", { class: "tile-body gc-body jd-body" }, stage(), top, lead, ...songs(4),
    h("p", { class: "tile-meta km-near" }, `🎸 ${all.length} albums, ${yr(all.at(-1).date)}–${yr(newest.date)}`));
  return h("div", { class: "tile-body gc-body jd-body" }, stage(), top, h("div", { class: "km-xl" },
    h("div", { class: "km-col" }, lead, h("p", { class: "tile-meta km-gap" }, J.about.text)),
    h("div", { class: "km-col" }, ...songs(7)),
    h("div", { class: "km-col" }, h("div", { class: "mini-head" }, "Albums"), h("ul", { class: "gc-rel", role: "list" }, all.slice(0, 4).map((r) => h("li", {},
      h("img", { src: r.art, alt: "", loading: "lazy" }), h("span", {}, h("b", {}, r.title), h("small", {}, `${yr(r.date)} · ${r.where}`))))))));
}

export function renderJoeDavis(J) {
  const all = jdAlbums(J), feat = (J.songs || []).find((s) => s.title === J.featured_song), L = J.links;
  const bc = (J.bandcamp_albums || [])[0];
  fill(document.getElementById("joedavis-body"),
    h("section", { class: "card el-hero km-hero gc-hero jd-hero" }, stage(), J.photo ? h("img", { class: "km-art lg jd-face", src: J.photo.sq, alt: J.photo.alt }) : null,
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, "Kannapolis, North Carolina"),
        h("h3", {}, "The Joe Davis Band"), h("p", { class: "km-when big" }, "Guitar rock power trio"),
        h("p", {}, `${all.length} albums of southern rock and shred, from ${yr(all.at(-1).date)} to ${yr(all[0].date)}. `,
          feat ? ["Start with ", h("b", {}, feat.title), ", the song the band's own site plays: ", playBtn(feat)] : null)),
      h("div", { class: "el-hero-actions" }, ext(L.apple, "▶ Listen on Apple Music ↗", "btn-primary"), ext(L.bandcamp, "Bandcamp ↗", "pill-btn"),
        ext(L.youtube, "YouTube ↗", "pill-btn"), ext(L.site, "thejoedavisband.com ↗", "pill-btn"))),

    h("h3", { class: "about-h" }, "In their words"),
    h("div", { class: "card" }, h("p", { class: "jd-quote" }, J.about.text), h("p", { class: "tile-meta" }, ext(J.about.url, `${J.about.source} ↗`)),
      h("p", { class: "tile-meta" }, `Bandcamp files them under ${J.tags.text}.`)),

    h("h3", { class: "about-h" }, "Songs to hear"),
    h("div", { class: "card" }, h("p", { class: "tile-meta" }, "Tap ▶ for a 30-second preview from Apple Music."),
      h("ol", { class: "km-tracks gc-tracks", role: "list" }, (J.songs || []).map((s) => h("li", { class: "out" }, playBtn(s),
        h("span", { class: "gc-ct" }, h("span", { class: "km-song-t" }, s.title), h("small", {}, s.album)))))),

    h("h3", { class: "about-h" }, "The albums"),
    h("div", { class: "card" }, h("ul", { class: "km-albums", role: "list" }, all.map((r) => h("li", {},
      ext(r.url, [h("img", { src: r.art, alt: "", loading: "lazy" }), h("b", {}, r.title), h("small", {}, `${day(r.date, { month: "short", year: "numeric" })} · ${r.tracks} songs · ${r.where}${r.with ? ` · with ${r.with}` : ""}`)])))),
      bc?.songs ? [h("div", { class: "mini-head km-gap" }, `${bc.title}, the newest (only on Bandcamp)`), h("ol", { class: "jd-list" }, bc.songs.map((t) => h("li", {}, t))),
        bc.line ? h("p", { class: "tile-meta" }, `On the album page: “${bc.line}”`) : null] : null),

    J.videos?.length ? [h("h3", { class: "about-h" }, "Watch"), h("div", { class: "card" },
      h("div", { class: "km-videos" }, J.videos.filter((v) => !/^[\d _.-]+$/.test(v.title)).slice(0, 6).map((v) => video({ ...v, title: vtitle(v.title) }))))] : null,

    h("p", { class: "note" }, "Previews, releases and links from Apple Music's public catalog, and videos from ", ext(L.youtube, "the band's YouTube channel"),
      ", read once a day. The Bandcamp-only albums from each album's Bandcamp page. Follow them on ", ext(L.facebook, "Facebook"), " and ", ext(L.instagram, "Instagram"), "."));
}
