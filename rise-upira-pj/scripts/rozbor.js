// Říše upíra – čtení přípravy: tajemství, tabulky osob, místa a nápovědy. Jen čte text, nic neukládá.

const parse = (html) => new DOMParser().parseFromString(`<body>${html ?? ""}</body>`, "text/html").body;
export const clean = (s) =>
  String(s ?? "")
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/^\s*(?:\[[ xX]?\]|☐|☑|☒|✓|✔|○)\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** Krátký stálý klíč z textu (bez teček, aby ho Foundry nerozdělilo na podvlajky). */
export const keyOf = (s) => {
  let h = 5381;
  for (const c of clean(s).toLocaleLowerCase("cs")) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return `t${h.toString(36)}`;
};
const BOX = /^\s*(\[[ xX]?\]|☐)/;
const DOVETEK = /^\s*(kdy|řekni|kde|kdo|až)\s*:\s*/i;

/** Jedno tajemství: „☐ Text. <em>Kdy: …</em> <em>Řekni: …</em>“. Dovětky do klíče nepatří, jinak by se ztratilo odškrtnutí. */
export function tajemstvi(li) {
  const x = li.cloneNode(true);
  const out = {};
  for (const em of [...x.querySelectorAll("em, small, i")]) {
    const m = em.textContent.match(DOVETEK);
    if (!m) continue;
    out[norm(m[1])] = clean(em.textContent.replace(DOVETEK, ""));
    em.remove();
  }
  const text = clean(x.textContent);
  return { id: keyOf(text), text, kdy: out.kdy ?? "", rekni: out.rekni ?? "", kde: [out.kdo, out.kde].filter(Boolean).join(", "), az: out.az ?? "" };
}

/** Skupina podle věty nad seznamem: dnes = řekni určitě, otazka = jen když si o to řeknou, drz = ještě neprozradit. */
const skupina = (t) => (/je[sš]t[eě] dr[zž]|^dr[zž]/i.test(t) ? "drz" : /[rř]eknou|ot[aá]zk|zeptaj/i.test(t) ? "otazka" : /dnes/i.test(t) ? "dnes" : "");

/** Seznamy tajemství na listu a zbytek listu bez nich. */
export function rozdelList(html) {
  const body = parse(html);
  const lists = [...body.querySelectorAll("ul, ol")].filter((l) => !l.parentElement.closest("ul, ol"));
  // Nadpis nebo věta o tajemstvích těsně nad seznamem (mezi nimi může být jeden odstavec).
  const nad = (l) => {
    const one = l.previousElementSibling;
    const two = one?.tagName === "P" ? one.previousElementSibling : null;
    return [one, two].some((x) => x && /^(P|H[1-6])$/.test(x.tagName) && /tajemstv/i.test(x.textContent));
  };
  const prvni = lists.find((l) => BOX.test(l.querySelector("li")?.textContent ?? "") || nad(l));
  if (!prvni) return { secrets: [], drz: [], html: body.innerHTML };
  const vse = [prvni, ...lists.filter((l) => l !== prvni && BOX.test(l.querySelector("li")?.textContent ?? "") && skupina(l.previousElementSibling?.textContent ?? ""))];
  const secrets = [];
  const drz = [];
  for (const l of vse) {
    const kam = skupina(l.previousElementSibling?.textContent ?? "");
    for (const li of l.children) {
      if (li.tagName !== "LI") continue;
      const t = tajemstvi(li);
      if (t.text) (kam === "drz" ? drz : secrets).push(kam ? { ...t, skupina: kam } : t);
    }
  }
  for (const l of vse) {
    let before = l.previousElementSibling;
    l.remove();
    while (before && /^(P|H[1-6])$/.test(before.tagName) && (/tajemstv|odškrtni|zazn/i.test(before.textContent) || (vse.length > 1 && skupina(before.textContent) && before.textContent.length < 160))) {
      const prev = before.previousElementSibling;
      before.remove();
      before = prev;
    }
  }
  return { secrets, drz, html: body.innerHTML };
}
/** Čísla scén, na které se tajemství odvolává: „Kdy: scéna 2, …“. */
export const sceny = (s) => [...`${s.kdy} ${s.kde}`.matchAll(/scén[aěyu]\s+(\d+)/gi)].map((m) => Number(m[1]));

/** Tabulky v textu jako řádky {hlavička: html}. Hlavička se bere z prvního řádku. */
function tabulky(html) {
  return [...parse(html).querySelectorAll("table")].map((t) => {
    const head = [...(t.rows[0]?.cells ?? [])].map((c) => clean(c.textContent));
    return { head, klice: head.map(norm), rows: [...t.rows].slice(1).map((r) => [...r.cells].map((c) => c.innerHTML.trim())) };
  });
}
const holy = (html) => clean(parse(html).textContent);

/** Osoby: tabulka se sloupcem „Kdo“ a k tomu „Chce“ nebo hlasem. Tabulky boje (OČ, životy) sem nepatří. */
export function osoby(html) {
  const out = [];
  for (const t of tabulky(html)) {
    if (t.klice[0] !== "kdo" || t.klice.some((k) => /^(oc|zivoty)$/.test(k)) || !t.klice.some((k) => /^(chce|hlas|jak mluvi|vzhled a hlas)$/.test(k))) continue;
    for (const r of t.rows) {
      const jmeno = holy(r[0]);
      if (!jmeno) continue;
      const pole = t.head.slice(1).map((h, i) => ({ h, html: r[i + 1] ?? "" })).filter((x) => holy(x.html));
      out.push({ jmeno, klic: norm(jmeno), nazev: r[0], pole });
    }
  }
  return out;
}
const slova = (k) => k.split(" ").filter((x) => x.length > 2);
/** Kratší a delší podoba jména patří témuž člověku: všechna slova kratší jsou v delší. */
const stejny = (a, b) => {
  const [m, v] = [slova(a), slova(b)].sort((x, y) => x.length - y.length);
  return a === b || (m.length > 0 && m.every((x) => v.includes(x)));
};
/** Spojí stejné osoby z víc míst. Dřívější zdroj má přednost, pozdější jen doplní chybějící údaje. */
export function spojOsoby(...seznamy) {
  const out = [];
  for (const o of seznamy.flat()) {
    const byl = out.find((x) => stejny(x.klic, o.klic));
    if (!byl) {
      out.push({ ...o, pole: [...o.pole], zdroje: [o.klic] });
      continue;
    }
    byl.zdroje.push(o.klic);
    if (o.sceny) byl.sceny = [...new Set([...(byl.sceny ?? []), ...o.sceny])];
    if (!/@UUID/.test(byl.nazev)) byl.nazev = o.nazev;
    for (const p of o.pole) if (!byl.pole.some((x) => norm(x.h) === norm(p.h))) byl.pole.push(p);
  }
  return out;
}
export const hlas = (o) => holy(o.pole.find((p) => /^(hlas|jak mluvi)$/.test(norm(p.h)))?.html ?? o.pole.find((p) => norm(p.h) === "vzhled a hlas")?.html ?? "");

/** Místa: buď oddíly podle nadpisů, nebo tabulka se sloupcem „Místo“. */
export function mista(html) {
  const body = parse(html);
  const nadpisy = [...body.querySelectorAll("h2, h3")].filter((h) => !h.closest("details, table, blockquote"));
  const uroven = nadpisy.some((h) => h.tagName === "H3") ? "H3" : "H2";
  const out = [];
  for (const h of nadpisy.filter((x) => x.tagName === uroven)) {
    const kusy = [];
    for (let e = h.nextElementSibling; e && !/^H[1-3]$/.test(e.tagName); e = e.nextElementSibling) kusy.push(e.outerHTML);
    if (kusy.length) out.push({ nazev: clean(h.textContent), html: kusy.join("") });
  }
  if (out.length) return out;
  for (const t of tabulky(html))
    if (t.klice[0] === "misto") for (const r of t.rows) out.push({ nazev: holy(r[0]), html: t.head.slice(1).map((n, i) => (holy(r[i + 1] ?? "") ? `<p><strong>${n}:</strong> ${r[i + 1]}</p>` : "")).join("") });
  return out.filter((x) => x.nazev);
}
/** Nápovědy: tabulka „Cíl / Jemná / Zřetelná / Přímá“. */
export function napovedy(html) {
  const out = [];
  for (const t of tabulky(html)) if (t.klice[0] === "cil" && t.klice.includes("jemna")) for (const r of t.rows) out.push({ cil: holy(r[0]), stupne: t.head.slice(1).map((h, i) => ({ h, html: r[i + 1] ?? "" })).filter((x) => holy(x.html)) });
  return out;
}
/** Tlačítka „Dát hráčům“ v textu: odkazy na makra v odstavcích data-rup-veci a data-rup-ukoly. */
export function rozdat(html) {
  const out = [];
  for (const e of parse(html).querySelectorAll("[data-rup-veci], [data-rup-ukoly]")) for (const m of e.innerHTML.matchAll(/@UUID\[Macro\.[^\]]+\]\{[^}]*\}/g)) if (!out.includes(m[0])) out.push(m[0]);
  return out;
}
