// Říše upíra – společné rozvržení záložek Sezení a Poznámky: vlevo obsah, vpravo text.
// V úzkém okně a na telefonu je obsah pod jedním tlačítkem nad textem (řídí styl podle šířky panelu).

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
/** Nadpis „Navíc: …“ uvádí rezervu, kterou lze vynechat, „K nahlédnutí: …“ jen podklady. */
const EXTRA = /^\s*(navíc|rezerva)\s*[:–—-]\s*/i;
const INFO = /^\s*k nahlédnutí\s*:/i;

/** Očísluje nadpisy v textu a vrátí jejich seznam pro obsah vlevo. Jen dvě nejvyšší úrovně, ať je krátký. */
export function headings(html) {
  const body = new DOMParser().parseFromString(`<body>${html ?? ""}</body>`, "text/html").body;
  // Rozbalené části si panel pamatuje podle klíče. Když ho text nemá, stačí popisek.
  for (const d of body.querySelectorAll("details:not([data-keep])")) d.dataset.keep = `d-${d.querySelector("summary")?.textContent.trim().slice(0, 60) ?? ""}`;
  const all = [...body.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((h) => h.textContent.trim() && !h.closest("blockquote, table, details"));
  const level = (h) => Number(h.tagName[1]);
  const levels = [...new Set(all.map(level))].sort().slice(0, 2);
  const list = [];
  for (const h of all) {
    const extra = EXTRA.test(h.textContent);
    if (extra) h.classList.add("rup-extra");
    if (!levels.includes(level(h))) continue;
    h.dataset.rupH = list.length;
    list.push({ text: h.textContent.trim().replace(EXTRA, "").replace(INFO, "K nahlédnutí:"), sub: levels.indexOf(level(h)), extra });
  }
  return { html: body.innerHTML, list };
}

export const headingItems = (list) =>
  list.length < 2
    ? ""
    : `<div class="rup-toc-heads">${list
        .map((h, i) => `<a class="rup-toc-head ${h.sub ? "sub" : ""} ${h.extra ? "extra" : ""}" data-action="jump" data-h="${i}">${h.extra ? "Navíc: " : ""}${esc(h.text)}</a>`)
        .join("")}</div>`;

/** Skok na nadpis v otevřeném textu. Nic se nepřekresluje. */
export function jump(panel, target) {
  const el = panel.element.querySelector(`.rup-read [data-rup-h="${target.dataset.h}"]`);
  if (!el) return;
  for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
  // Část navíc je hned pod nadpisem sbalená, skokem na ni se rovnou rozbalí.
  if (el.nextElementSibling?.tagName === "DETAILS") el.nextElementSibling.open = true;
  panel.element.querySelector(".rup-toc")?.classList.add("closed");
  el.scrollIntoView({ block: "start" });
  el.classList.remove("rup-found");
  void el.offsetWidth; // spustit zvýraznění znovu
  el.classList.add("rup-found");
}

/** Na úzkém displeji rozbalí nebo sbalí obsah. */
export function toggleToc(panel) {
  panel.element.querySelector(".rup-toc")?.classList.toggle("closed");
}

/** top = co je nad obsahem, toc = položky, label = popis tlačítka na telefonu, foot = pod obsahem, read = text. */
export function layout({ top = "", toc = "", label = "Obsah", foot = "", read = "", open = false, ruka = null }) {
  return `<div class="rup-split"${ruka ? ` data-ruka="${ruka.co}"${ruka.otevreno ? " data-otevreno" : ""}` : ""}><aside class="rup-side">${top ? `<div class="rup-side-top">${top}</div>` : ""}${ruka ? ruka.html : ""}
<div class="rup-toc ${open ? "" : "closed"}"><button type="button" class="rup-toc-toggle" data-action="tocToggle"><i class="fa-solid fa-list"></i> <span>${label}</span> <i class="fa-solid fa-chevron-down"></i></button><div class="rup-toc-list">${toc}</div></div>
${foot ? `<div class="rup-side-foot">${foot}</div>` : ""}</aside><main class="rup-read">${read}</main></div>`;
}
