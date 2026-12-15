// The Kannapolis Slide Puzzle (Brad, Dec. 15, 2026: "make me sliding tile puzzle", David Roman's picture): a series of
// sliding-tile puzzles made from photographs of Kannapolis, newest first. The first: the Dale Earnhardt statue downtown
// in the snow, by David Roman of RomanDA Photography, credited with a link to buy the print and to his widget.
// Play in the window: 3×3, 4×4 or 5×5; tap a tile in the blank's row or column to slide it (and any between), or use
// the arrow keys; Peek shows the whole photo; moves, time and each size's best are kept in this browser, per puzzle.
// Puzzles: data/manual/slide.json (etl/build_slide.py). Tiles move by transform only (compositor-friendly).
import { h, fill, CARD } from "../ui.js";
import { openWindow } from "../os.js";

const SIZES = [[3, "Easy"], [4, "Medium"], [5, "Hard"]];
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls, onclick: (ev) => ev.stopPropagation() }, label);
const keyOf = (P) => `kdash-slide-${P.slug}`;
const saved = (P) => { if (CARD) return {}; try { return JSON.parse(localStorage.getItem(keyOf(P))) || {}; } catch { return {}; } };
const save = (P, s) => { try { localStorage.setItem(keyOf(P), JSON.stringify(s)); } catch { /* private mode: play without saving */ } };
const newest = (S) => S.puzzles[0];
// the puzzle a tile or box shows: the newest, or in a share picture for one puzzle (?card=slide&puzzle=…), that one
const featured = (S) => { const q = CARD && new URLSearchParams(location.search).get("puzzle"); return (q && S.puzzles.find((p) => p.slug === q)) || newest(S); };
let showing = null; // the puzzle the window shows, for its Share button (its own page)
export const shownSlide = () => showing;
const clock = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** A shuffled board: random slides from the solved one (so it can always be solved), never ending solved. */
function shuffled(n, seed = null) {
  let r = seed ?? Math.random() * 2 ** 31; // a seed gives the same board every time (tiles, share pictures)
  const rnd = () => ((r = (r * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const order = [...Array(n * n).keys()];
  let blank = n * n - 1, prev = -1;
  for (let i = 0; i < n * n * 30 || solved(order); i++) {
    const br = Math.floor(blank / n), bc = blank % n;
    const next = [[br - 1, bc], [br + 1, bc], [br, bc - 1], [br, bc + 1]].filter(([a, b]) => a >= 0 && a < n && b >= 0 && b < n).map(([a, b]) => a * n + b).filter((p) => p !== prev);
    const p = next[Math.floor(rnd() * next.length)];
    [order[blank], order[p]] = [order[p], order[blank]];
    prev = blank; blank = p;
  }
  return order;
}
const solved = (order) => order.every((t, i) => t === i);

/** A board drawn still (tiles, the front page, share pictures): order[pos] = which piece of the photo sits there. */
function stillBoard(P, n, order, cls = "", nums = false) {
  const blank = n * n - 1;
  return h("div", { class: `sl-board still ${cls}`, style: `--n:${n}`, role: "img", "aria-label": `${P.title}: a sliding puzzle of ${P.alt || "a photo"}` },
    order.map((t, pos) => t === blank ? null : h("div", { class: "sl-tile", style: piece(P, n, t, pos) }, nums ? h("span", { class: "sl-num" }, String(t + 1)) : null)));
}
function piece(P, n, t, pos) {
  const x = (t % n) / (n - 1) * 100, y = Math.floor(t / n) / (n - 1) * 100;
  return `background-image:url(${P.photo}); background-size:${n * 100}% ${n * 100}%; background-position:${x}% ${y}%; transform:translate(${(pos % n) * 100}%, ${Math.floor(pos / n) * 100}%)`;
}
// what the tile and the box show: this browser's game as it stands, or a fixed scramble
const boardNow = (P) => { const s = saved(P); return s.order && s.n ? [s.n, s.order] : [3, shuffled(3, 1225)]; };
const statusOf = (P) => {
  const s = saved(P), best = s.best || {};
  const wins = SIZES.filter(([n]) => best[n]).map(([n]) => `${n}×${n} in ${best[n]}`);
  return wins.length ? `Solved: ${wins.join(", ")} moves` : s.moves ? `${s.moves} moves so far` : P.tagline;
};

/** The News front page's box, under the Crossword. */
export function slideBox(S, play) {
  const P = newest(S), [n, order] = boardNow(P);
  return h("section", { class: "fp-box fp-puzzle" }, h("h3", { class: "fp-section" }, "Slide Puzzle"),
    h("button", { type: "button", class: "fp-puzzle-btn", onclick: play, "aria-label": `Play the slide puzzle: ${P.title}` },
      h("div", { class: "fp-kicker" }, P.title), h("span", { class: "fp-h4" }, P.tagline),
      stillBoard(P, n, order, "fp-sl"),
      h("p", { class: "fp-credit small" }, `Photo: ${P.photographer}, ${P.studio}`)),
    h("button", { type: "button", class: "fp-section-link", onclick: play }, saved(P).moves ? "Keep going" : "Play", " ›"));
}

export function slideTile(S, size, head) {
  const P = featured(S), [n, order] = CARD ? [3, shuffled(3, 1225)] : boardNow(P);
  // the share picture numbers its tiles, so it reads as a puzzle at a glance (Brad, Dec. 15, 2026)
  const board = h("div", { class: "sl-tile-board" }, stillBoard(P, n, order, CARD ? "nums" : "", CARD));
  const lead = h("div", {}, h("div", { class: "bb-next-label" }, P === newest(S) ? "Newest puzzle" : S.name), h("div", { class: "km-title" }, P.title),
    h("p", { class: "tile-meta" }, CARD ? P.tagline : statusOf(P)));
  if (size === "s") return h("div", { class: "tile-body" }, head("puzzle", S.color, S.name), lead);
  if (size === "m") return h("div", { class: "tile-body sl-tile-m" }, head("puzzle", S.color, S.name), h("div", { class: "cw-tile-row" }, lead, board));
  if (size === "xl") { // the puzzle's name large, the scrambled photo, the credit (and the share picture)
    return h("div", { class: "tile-body" }, head("puzzle", S.color, h("span", { class: "cw-xl-name" }, h("b", {}, P.title), h("span", {}, S.name))),
      h("div", { class: "tile-split top sl-tile-xl" },
        h("div", { class: "sl-tile-left" }, h("p", { class: "sl-tile-about" }, P.tagline), // short: the share description says the rest (Brad, Dec. 15, 2026: "the paragraph is too much")
          h("p", { class: "sl-tile-credit" }, "Photo: ", h("b", {}, P.photographer), `, ${P.studio}`),
          h("div", { class: "sl-goal" }, h("img", { src: P.photo, alt: "" }), h("p", { class: "tile-meta" }, "Put it back together: slide the tiles until it looks like this. 3×3, 4×4 or 5×5, with a move counter and a timer.")),
          CARD ? null : h("p", { class: "tile-meta" }, statusOf(P))), board));
  }
  return h("div", { class: "tile-body" }, head("puzzle", S.color, S.name), h("div", { class: "tile-split top sl-tile-l" },
    h("div", {}, lead, h("p", { class: "tile-meta" }, `Photo: ${P.photographer}, ${P.studio}`)), board));
}

export function renderSlide(S, slug = null) {
  const P = S.puzzles.find((p) => p.slug === slug) || newest(S);
  showing = P;
  const st = saved(P);
  let n = st.n || 3, order = st.order || shuffled(n), moves = st.moves || 0, ms = st.ms || 0, best = st.best || {}, started = null, peek = false;
  const store = () => save(P, { n, order, moves, ms: elapsed(), best });
  const elapsed = () => ms + (started ? Date.now() - started : 0);

  const board = h("div", { class: "sl-board live", style: `--n:${n}`, role: "grid", "aria-label": `${P.title}, a sliding puzzle` });
  const whole = h("img", { class: "sl-whole", src: P.photo, alt: P.alt || "", hidden: "" });
  const banner = h("div", { class: "cw-banner", hidden: "" });
  const count = h("span", { class: "sl-count" }), timer = h("span", { class: "sl-time" }), bestEl = h("span", { class: "sl-best" });
  const tiles = new Map();
  let tick = null;

  const draw = () => {
    const blank = n * n - 1, done = solved(order);
    for (const [t, el] of tiles) {
      const pos = order.indexOf(t);
      el.style.transform = `translate(${(pos % n) * 100}%, ${Math.floor(pos / n) * 100}%)`;
      el.hidden = t === blank && !done;
    }
    board.classList.toggle("done", done);
    count.textContent = `${moves} ${moves === 1 ? "move" : "moves"}`;
    timer.textContent = clock(elapsed());
    bestEl.textContent = best[n] ? `Best ${n}×${n}: ${best[n]} moves` : "";
    banner.hidden = !done || !moves;
    if (done && moves) banner.textContent = `🏁 Solved in ${moves} moves, ${clock(elapsed())}!${best[n] === moves ? " Your best yet." : ""}`;
    sizeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(SIZES[i][0] === n)));
  };
  const build = () => {
    board.style.setProperty("--n", n); board.replaceChildren(whole); tiles.clear();
    for (let t = 0; t < n * n; t++) {
      const el = h("button", { type: "button", class: "sl-tile", style: piece(P, n, t, order.indexOf(t)), "aria-label": `Piece ${t + 1}`, onclick: () => tap(order.indexOf(t)) },
        h("span", { class: "sl-num" }, String(t + 1)));
      tiles.set(t, el); board.append(el);
    }
    draw();
  };
  const tap = (pos) => { // slide the tile at pos, and any between it and the blank, into the blank
    if (solved(order)) return;
    const blank = order.indexOf(n * n - 1), [r, c, br, bc] = [Math.floor(pos / n), pos % n, Math.floor(blank / n), blank % n];
    if (r !== br && c !== bc || pos === blank) return;
    const step = r === br ? (c < bc ? -1 : 1) : (r < br ? -n : n);
    for (let b = blank; b !== pos; b += step) { [order[b], order[b + step]] = [order[b + step], order[b]]; moves++; }
    if (!started) { started = Date.now(); tick = setInterval(() => { // the clock stops while the window is closed, until the next move
      if (!board.offsetParent) { ms = elapsed(); started = null; clearInterval(tick); store(); return; }
      timer.textContent = clock(elapsed()); }, 1000); }
    if (solved(order)) { ms = elapsed(); started = null; clearInterval(tick); if (!best[n] || moves < best[n]) best[n] = moves; }
    store(); draw();
  };
  const restart = (size = n) => { n = size; order = shuffled(n); moves = 0; ms = 0; started = null; clearInterval(tick); store(); build(); };
  board.addEventListener("keydown", (ev) => { // an arrow slides the tile on that side of the blank toward it
    const blank = order.indexOf(n * n - 1), r = Math.floor(blank / n), c = blank % n;
    const from = { ArrowLeft: [r, c + 1], ArrowRight: [r, c - 1], ArrowUp: [r + 1, c], ArrowDown: [r - 1, c] }[ev.key];
    if (!from) return;
    ev.preventDefault();
    if (from[0] >= 0 && from[0] < n && from[1] >= 0 && from[1] < n) tap(from[0] * n + from[1]);
  });
  board.tabIndex = 0;

  const sizeBtns = SIZES.map(([size, label]) => h("button", { type: "button", class: "chip", "aria-pressed": "false",
    onclick: () => { if (size !== n && (!moves || solved(order) || confirm("Start a new puzzle at this size?"))) restart(size); } }, `${size}×${size} ${label}`));
  const peekBtn = h("button", { type: "button", class: "pill-btn", "aria-pressed": "false", onclick: () => {
    peek = !peek; whole.hidden = !peek; board.classList.toggle("peek", peek); peekBtn.setAttribute("aria-pressed", String(peek)); peekBtn.textContent = peek ? "Hide photo" : "Peek";
  } }, "Peek");
  const numBtn = h("button", { type: "button", class: "pill-btn", "aria-pressed": "false", onclick: () => {
    const on = !board.classList.contains("nums"); board.classList.toggle("nums", on); numBtn.setAttribute("aria-pressed", String(on));
  } }, "Numbers");

  const others = S.puzzles.filter((p) => p !== P);
  const body = document.getElementById("slide-body");
  fill(body,
    h("section", { class: "card cw-hero" }, h("div", { class: "bb-next-label" }, P === newest(S) ? `${S.name} · newest puzzle` : S.name), h("h3", {}, P.title),
      h("p", {}, P.about), h("p", { class: "tile-meta" }, "Tap a tile in the empty square's row or column to slide it (or use the arrow keys). Put the photo back together.")),
    h("section", { class: "card sl-play" },
      h("div", { class: "sl-left" }, banner, board),
      h("div", { class: "sl-side" },
        h("div", { class: "sl-sizes", role: "group", "aria-label": "Puzzle size" }, sizeBtns),
        h("div", { class: "sl-stats" }, count, " · ", timer, h("br"), bestEl),
        h("div", { class: "cw-tools" }, peekBtn, numBtn, h("button", { type: "button", class: "pill-btn", onclick: () => { if (!moves || solved(order) || confirm("Shuffle and start over?")) restart(); } }, "Shuffle")),
        h("div", { class: "sl-credit" },
          h("img", { src: P.photo, alt: "", class: "sl-credit-pic" }),
          h("div", {}, h("div", { class: "bb-next-label" }, "The photo"), h("b", {}, P.photographer), h("div", { class: "tile-meta" }, P.studio),
            h("div", { class: "sl-credit-links" }, ext(P.buy, "Buy this photo ›", "btn-primary sl-buy"),
              P.studio === "RomanDA Photography" ? h("button", { type: "button", class: "pill-btn", onclick: () => openWindow("romanda") }, `More of ${P.photographer.split(" ")[0]}'s photos`) : null))))),
    others.length ? [h("h3", { class: "about-h" }, P === newest(S) ? "Earlier puzzles" : "More puzzles"),
      h("ul", { class: "cw-more", role: "list" }, others.map((p) => h("li", {}, h("button", { type: "button", onclick: () => { clearInterval(tick); renderSlide(S, p.slug); body.closest(".win-body")?.scrollTo({ top: 0 }); } },
        h("img", { src: p.photo, alt: "", class: "sl-more-pic" }), h("span", {}, h("b", {}, p.title), h("small", {}, statusOf(p)))))))] : null,
    h("p", { class: "note" }, "Photo © ", P.photographer, ", ", P.studio, ", shown with the photographer's blessing; ", ext(P.buy, "buy the print"), ". ",
      ...(P.sources || []).flatMap((s, i) => [i ? " · " : "About the subject: ", ext(s.url, s.label)]), "."));
  build();
}
