// Works Cited's controls (Brad, Dec. 26, 2026: the About the Data page as "an useful Works Cited page, which people could
// download"): the style tabs (MLA, APA, Chicago), Show (a kind), search, a Copy on each citation, the A–Z strip and the
// downloads, which follow the style and the kind. The sheet itself is written by etl/build_workscited.py, every
// citation formatted there; this only shows, hides, copies and points the download links. No imports: the same file
// runs in the dashboard (About the Data) and on its own page (/works-cited/, where it's copied beside the page).

const KEY = "kdash-wc"; // the style and kind last picked, remembered like the A–Z Index's letter
const KIND_WORD = { web: "web pages", api: "APIs", maps: "maps & GIS", feeds: "RSS feeds", files: "data files", books: "books & papers", docs: "documents", news: "news & posts", media: "video & audio", code: "code", pictures: "pictures & logos" };
const STYLE_NAME = { mla: "MLA", apa: "APA", chicago: "Chicago" };

const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

export function initSheet(root) {
  if (!root || root.dataset.ready) return;
  root.dataset.ready = "1";
  const body = root.querySelector(".wc-body"), kindSel = root.querySelector(".wc-kind"), search = root.querySelector(".wc-search");
  const none = root.querySelector(".wc-none"), az = root.querySelector(".wc-az");
  const allText = root.querySelector(".wc-count").textContent, total = Number(root.dataset.total) || 0, standalone = location.pathname.startsWith("/works-cited");
  // keep MLA too, for coming back to it
  const mla = document.createElement("template"); mla.dataset.style = "mla"; mla.innerHTML = body.innerHTML; root.append(mla);
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { /* private mode */ }
  let style = STYLE_NAME[saved.style] ? saved.style : "mla", kind = "all", q = "";
  if (saved.kind && kindSel.querySelector(`option[value="${saved.kind}"]`)) kind = kindSel.value = saved.kind;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ style, kind })); } catch { /* private mode */ } };

  const setStyle = (s) => {
    style = s; root.dataset.style = s;
    root.querySelectorAll(".wc-tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.style === s)));
    const tpl = root.querySelector(`template[data-style="${s}"]`);
    if (tpl) body.replaceChildren(tpl.content.cloneNode(true));
    apply(); save();
  };

  function apply() {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const list of body.querySelectorAll(".wc-list")) {
      let marker = null, markerHas = false, listHas = false;
      const close = () => { if (marker) marker.hidden = !markerHas; };
      for (const li of list.children) {
        if (li.classList.contains("wc-letter")) { close(); marker = li; markerHas = false; continue; }
        const text = li.dataset.t || (li.dataset.t = li.querySelector(".wc-cite").textContent.toLowerCase());
        const ok = (kind === "all" || li.dataset.kind === kind) && words.every((w) => text.includes(w));
        li.hidden = !ok;
        if (ok) { shown++; markerHas = listHas = true; }
      }
      close();
      list.hidden = !listHas;
      if (list.dataset.part === "pictures") body.querySelector('.wc-sub[data-part="pictures"]').hidden = !listHas;
    }
    none.hidden = shown > 0;
    // the heading and count belong to each style's sheet (Works Cited, References, Bibliography)
    const count = body.querySelector(".wc-count");
    if (count) count.textContent = shown === total ? allText : `${shown.toLocaleString()} of ${total.toLocaleString()} works`;
    // the A–Z strip: a letter for each that has works showing
    const letters = [...body.querySelectorAll(".wc-letter:not([hidden])")];
    az.replaceChildren(...letters.filter((m, i) => letters.findIndex((x) => x.dataset.letter === m.dataset.letter) === i).map((m) => {
      const a = document.createElement("button"); a.type = "button"; a.textContent = m.dataset.letter;
      a.setAttribute("aria-label", `Jump to ${m.dataset.letter === "#" ? "numbers" : m.dataset.letter}`);
      a.onclick = () => m.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      return a;
    }));
    // the downloads follow the kind and the style
    const what = root.querySelector(".wc-dl-what");
    if (what) what.textContent = `${kind === "all" ? `all ${total.toLocaleString()}` : `${root.querySelectorAll(`.wc-body .wc-item[data-kind="${kind}"]`).length} ${KIND_WORD[kind]}`}, ${STYLE_NAME[style]}`;
    root.querySelectorAll("a.wc-dl").forEach((a) => {
      a.href = `/works-cited/files/${kind}${a.dataset.styled === "1" ? `-${style}` : ""}.${a.dataset.ext}`;
    });
  }

  root.querySelectorAll(".wc-tab").forEach((t) => (t.onclick = () => setStyle(t.dataset.style)));
  kindSel.onchange = () => { kind = kindSel.value; apply(); save(); };
  let timer = 0;
  search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value; apply(); }, 120); };
  // Copy: the citation with its italics for Word and Docs, plain text for everything else
  body.addEventListener("click", async (ev) => {
    const btn = ev.target.closest(".wc-copy"); if (!btn) return;
    const c = btn.parentElement.querySelector(".wc-cite"), html = c.innerHTML, text = c.textContent;
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
      else await navigator.clipboard.writeText(text);
      btn.textContent = "Copied";
    } catch { btn.textContent = "Select and copy"; }
    setTimeout(() => (btn.textContent = "Copy"), 1600);
  });
  // a footnote number jumps to its note on the paper (in the dashboard a "#wc-note-3" would reach the window router)
  root.addEventListener("click", (ev) => {
    const a = ev.target.closest(".wc-fn a"); if (!a) return;
    ev.preventDefault();
    const n = root.querySelector(a.getAttribute("href"));
    n?.scrollIntoView({ behavior: smooth(), block: "center" });
    root.querySelectorAll(".wc-lit").forEach((x) => x.classList.remove("wc-lit"));
    if (!n) return;
    void n.offsetWidth; n.classList.add("wc-lit");
    // the way back (Brad, Dec. 26, 2026: "give them a way back"): to the citation you came from, since a footnote can
    // belong to several
    const from = a.closest(".wc-item");
    let back = n.querySelector(".wc-back");
    if (!back) { back = document.createElement("button"); back.type = "button"; back.className = "wc-back"; n.append(" ", back); }
    back.textContent = "↩ Back"; back.setAttribute("aria-label", "Back to the citation");
    back.hidden = false;
    back.onclick = () => {
      back.hidden = true;
      if (!from?.isConnected) return;
      from.scrollIntoView({ behavior: smooth(), block: "center" });
      root.querySelectorAll(".wc-lit").forEach((x) => x.classList.remove("wc-lit"));
      void from.offsetWidth; from.classList.add("wc-lit");
      a.focus({ preventScroll: true });
    };
    back.focus({ preventScroll: true });
  });
  // Print or PDF: the page prints itself; the dashboard opens the page to print it
  root.querySelector(".wc-print")?.addEventListener("click", () => {
    if (standalone) window.print();
    else window.open(`/works-cited/?print=1`, "_blank", "noopener");
  });
  setStyle(style);
  if (standalone && new URLSearchParams(location.search).get("print") === "1") setTimeout(() => window.print(), 400);
}
