// Říše upíra – běh světa: kalendář událostí, ozvěny činů družiny, pověst v obchodech a co na to soupeři.
// Modul sám žádný příběh neobsahuje. Obsah leží jen v deníku PJ (role „svet-pj“), který hráči nevidí.

import { card, CARD_ACTIONS } from "./ui.js";

const W = "world";
const ROLE = "svet-pj";
const NEJVYS_OZVEN = 3;
const VYHASNE_PO = 4;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
let D; // závislosti z main.js

const prazdny = () => ({ kalendar: [], ozveny: [], obchody: {}, vyrizeno: [] });
/** „2. 11. 682“ na číslo, které jde porovnávat. */
export const cisloDne = (text) => {
  const m = String(text ?? "").match(/(\d+)\.\s*(\d+)\.\s*(\d+)/);
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : NaN;
};
const cisloCasu = (t) => {
  const c = game.time.calendar.timeToComponents(t);
  return c.year * 10000 + (c.month + 1) * 100 + c.dayOfMonth + 1;
};

/** Co pověst dělá s cenou. Hranice jsou stejné jako stupně v Reputaci. */
export function cenaPodlePovesti(v) {
  if (v <= -6) return { k: 1, text: "Nepřátelé: normálně by neprodali nic. „Máme zavřeno.“" };
  if (v <= -2) return { k: 1.25, text: "Protivníci: o 25 % dráž. „Dneska je draho. Pro vás.“" };
  if (v >= 7) return { k: 0.8, text: "Šampioni: sleva 20 %. „Kdybych od vás vzal víc, zabili by mě.“" };
  if (v >= 3) return { k: 0.9, text: "Spojenci: sleva 10 %. „Pro vás bez přirážky.“" };
  return { k: 1, text: "Lhostejní: platí ceník." };
}

export const Svet = {
  denik() {
    return D.findJournal(ROLE);
  },
  data() {
    return { ...prazdny(), ...foundry.utils.deepClone(this.denik()?.getFlag(W, "svet") ?? {}) };
  },
  async uloz(d) {
    let j = this.denik();
    j ??= await D.ensureJournal(ROLE, "PJ – Běh světa", [], 0);
    d.vyrizeno = d.vyrizeno.slice(-50);
    // Smazané klíče by Foundry při sloučení nechal být, proto se obchod bez frakce ukládá jako prázdný text.
    await j.setFlag(W, "svet", d);
    await this.vykresli(d);
  },
  async vykresli(d = this.data()) {
    const j = this.denik();
    if (!j) return;
    const radek = (b) => `<tr>${b.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`;
    const tab = (h, r) => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${r.join("")}</tbody></table>`;
    const kal = [...d.kalendar].sort((a, b) => cisloDne(a.den) - cisloDne(b.den));
    await D.setPage(j, "Kalendář", `<h1>Kalendář světa</h1><p>Tohle se stane samo, i bez družiny. Panel ti to připomene v ten den.</p>${tab(["Den", "Co se stane", "Když se družina vložila", "Sezení"], kal.map((x) => radek([x.den, x.co, x.kdyz, x.kdy])))}`);
    const stavy = { ceka: "čeká", zaznelo: "zaznělo", vyhaslo: "vyhaslo" };
    await D.setPage(j, "Ozvěny", `<h1>Ozvěny</h1><p>Maličkosti, které si svět pamatuje. Nejvýš dvě až tři za sezení, každá na jednu větu.</p>${tab(["Ze sezení", "Kdo", "Co udělali", "Kdo si to pamatuje", "Jak se to vrátí", "Kdy", "Stav"], d.ozveny.map((o) => radek([o.sez, o.kdo, o.co, o.pamatuje, o.jak, o.kdy, `${stavy[o.stav] ?? o.stav}${o.v ? ` (S${o.v})` : ""}`])))}`);
  },

  /* --- Kalendář --- */
  /** Události, které nastaly při posunu času z jednoho okamžiku na druhý. */
  mezi(od, po) {
    const [a, b] = [cisloCasu(od), cisloCasu(po)];
    return this.data().kalendar.filter((x) => cisloDne(x.den) > a && cisloDne(x.den) <= b).sort((x, y) => cisloDne(x.den) - cisloDne(y.den));
  },
  pristi(t = game.time.worldTime) {
    const ted = cisloCasu(t);
    return this.data().kalendar.filter((x) => cisloDne(x.den) > ted).sort((x, y) => cisloDne(x.den) - cisloDne(y.den))[0] ?? null;
  },
  html(udalosti) {
    if (!udalosti.length) return "";
    return `<h4>Ve světě</h4><ul>${udalosti.map((x) => `<li><strong>${esc(x.den)}</strong> ${esc(x.co)}${x.kdyz ? `<br><em>Když se družina vložila: ${esc(x.kdyz)}</em>` : ""}</li>`).join("")}</ul>`;
  },

  /* --- Ozvěny --- */
  /** Co se hodí dnes: napřed ozvěny určené pro tohle sezení, pak nejstarší, a pokud to jde, každá jiné postavě. */
  naDnes(no, ozveny = this.data().ozveny) {
    const dnes = (o) => (new RegExp(`\\bS${no}\\b`).test(o.kdy ?? "") ? 0 : 1);
    const pozdeji = (o) => dnes(o) && [...String(o.kdy ?? "").matchAll(/\bS(\d+)\b/g)].some((m) => Number(m[1]) > no);
    const l = ozveny.filter((o) => o.stav === "ceka" && !pozdeji(o)).sort((a, b) => dnes(a) - dnes(b) || a.sez - b.sez);
    const vyber = [];
    for (const o of l) if (!vyber.some((x) => x.kdo === o.kdo)) vyber.push(o);
    for (const o of l) if (!vyber.includes(o)) vyber.push(o);
    return vyber.slice(0, NEJVYS_OZVEN);
  },
  async pridejOzveny(nove) {
    const d = this.data();
    for (const o of nove) {
      if (o.zaznelo) {
        const x = d.ozveny.find((y) => y.id === o.zaznelo || y.co === o.zaznelo);
        if (x) Object.assign(x, { stav: "zaznelo", v: Number(o.sez) || D.Session.get().no || 0 });
      } else d.ozveny.push({ id: foundry.utils.randomID(), sez: Number(o.sez) || D.Session.get().no || 0, kdo: o.kdo ?? "", co: o.co, pamatuje: o.pamatuje ?? "", jak: o.jak, kdy: o.kdy ?? "", stav: "ceka" });
    }
    await this.uloz(d);
  },
  /** Karta pro PJ na začátku sezení. */
  async zacatek(no) {
    if (!this.denik()) return;
    const d = this.data();
    const stare = d.ozveny.filter((o) => o.stav === "ceka" && Number(o.sez) + VYHASNE_PO < no);
    if (stare.length) {
      for (const o of stare) o.stav = "vyhaslo";
      await this.uloz(d);
    }
    const oz = this.naDnes(no, d.ozveny);
    const pr = this.pristi();
    if (!oz.length && !pr) return;
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: card({
        kind: "auto",
        icon: "fa-seedling",
        title: "Pro PJ: co si svět pamatuje",
        body: `${oz.length ? `<ul>${oz.map((o) => `<li><strong>${esc(o.kdo)}</strong> (S${esc(o.sez)}): ${esc(o.co)}<br><em>${esc(o.jak)}</em></li>`).join("")}</ul><p>Stačí jedna věta. Co zaznělo, odškrtni.</p>` : ""}${pr ? `<p>Příště ve světě: <strong>${esc(pr.den)}</strong> ${esc(pr.co)}</p>` : ""}`,
        buttons: oz.map((o) => ({ label: `Zaznělo: ${o.kdo}, ${o.pamatuje || "svět"}`, icon: "fa-check", action: "ozvena", arg: o.id }))
      })
    });
  },

  /* --- Obchody --- */
  obchod(shopId) {
    const fid = this.data().obchody[shopId];
    const f = fid && D.nexusFactions().find((x) => x.id === fid);
    return f ? { fid, name: f.name, ...cenaPodlePovesti(D.Renown.state().f[fid]?.value ?? 0) } : { fid: "", name: "", k: 1, text: "" };
  },
  async priradObchod(shopId, fid) {
    const d = this.data();
    d.obchody[shopId] = fid || "";
    await this.uloz(d);
    return this.obchod(shopId);
  },
  frakce() {
    return D.nexusFactions().map((f) => ({ id: f.id, name: f.name }));
  },

  /* --- Soupeři --- */
  /** Známé frakce, které mají s touhle nepřátelství −2 nebo horší a pověst ještě mají kam ztratit. */
  souperi(fid) {
    const m = game.modules.get("rise-upira-panstvi")?.api?.Frakce?.data?.().f ?? {};
    const st = D.Renown.state().f;
    return D.nexusFactions().filter((f) => f.id !== fid && st[f.id]?.known && st[f.id].value > -1 && Math.min(Number(m[f.id]?.vztahy?.[fid]) || 0, Number(m[fid]?.vztahy?.[f.id]) || 0) <= -2);
  },
  /** Po velké pomoci jedněm nabídne PJ, že si toho všimli druzí. Nic nemění samo. */
  async poPovesti(fid, posun, duvod, { tise = false } = {}) {
    if (posun < 2 || tise || !game.user.isGM || /^Vráceno/.test(duvod ?? "")) return;
    const s = this.souperi(fid).slice(0, 3);
    if (!s.length) return;
    const klic = foundry.utils.randomID(8);
    await ChatMessage.create({
      whisper: ChatMessage.getWhisperRecipients("GM"),
      content: card({
        kind: "renown",
        icon: "fa-eye",
        title: "Druzí to viděli",
        sub: "Jen návrh, rozhodni ty",
        body: `<p>Družina velmi pomohla: <strong>${esc(game.journal.get(fid)?.name)}</strong>. Komu z jejich nepřátel to vadí?</p>`,
        buttons: s.map((f) => ({ label: `${f.name} −1`, icon: "fa-hand-fist", action: "souper", arg: `${klic}|${f.id}|${fid}` }))
      })
    });
  }
};

CARD_ACTIONS.ozvena = async (id) => {
  const d = Svet.data();
  const o = d.ozveny.find((x) => x.id === id);
  if (!o || o.stav !== "ceka") return ui.notifications.info("Tahle ozvěna už je vyřízená.");
  Object.assign(o, { stav: "zaznelo", v: D.Session.get().no || 0 });
  await Svet.uloz(d);
  ui.notifications.info("Odškrtnuto.");
};
CARD_ACTIONS.souper = async (arg) => {
  const [klic, fid, komu] = String(arg).split("|");
  const d = Svet.data();
  if (d.vyrizeno.includes(`${klic}|${fid}`)) return ui.notifications.info("Tohle už je započítané.");
  if ((D.Renown.state().f[fid]?.value ?? -1) <= -1) return ui.notifications.info("Níž už to z cizí zloby nepůjde.");
  d.vyrizeno.push(`${klic}|${fid}`);
  await Svet.uloz(d);
  await D.Renown.change(fid, -1, `Vadí jim, komu družina pomohla (${game.journal.get(komu)?.name ?? "soupeř"})`, false);
};

export function initSvet(deps) {
  D = deps;
}
