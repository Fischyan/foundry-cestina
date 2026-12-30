// Říše upíra – běh světa: kalendář událostí, paměť postav a frakcí (ozvěny) s hláškou pro hráče, otázka u ohně, pověst v obchodech a co na to soupeři.
// Modul sám žádný příběh neobsahuje. Obsah leží jen v deníku PJ (role „svet-pj“), který hráči nevidí.

import { card, CARD_ACTIONS } from "./ui.js";
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";

const MOD = "rise-upira-pj";
const W = "world";
const ROLE = "svet-pj";
const NEJVYS_OZVEN = 3;
const VYHASNE_PO = 4;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
let D; // závislosti z main.js

const prazdny = () => ({ kalendar: [], ozveny: [], obchody: {}, vyrizeno: [], otazky: [] });
/** „2. 11. 682“ na číslo, které jde porovnávat. */
export const cisloDne = (text) => {
  const m = String(text ?? "").match(/(\d+)\.\s*(\d+)\.\s*(\d+)/);
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : NaN;
};
const cisloCasu = (t) => {
  const c = game.time.calendar.timeToComponents(t);
  return c.year * 10000 + (c.month + 1) * 100 + c.dayOfMonth + 1;
};

/** „si to bude“, nebo „si to budou“: podle jména frakce, ať věta zní česky. PJ ji může přepsat. */
const mnozne = (jmeno) => String(jmeno).split(/\s+[–-]\s+/).some((c) => { const s = c.trim().split(/\s+/); return s.slice(0, 2).some((x) => /[iy]$/.test(x)) || (s.length === 1 && /í$/.test(s[0])); });
export const veta = (jmeno, frakce = false) => `${jmeno || "Někdo"} si to ${jmeno && frakce && mnozne(jmeno) ? "budou" : "bude"} pamatovat.`;
const NIKDO = { klic: "", kdo: "družina", co: "", text: "", zna: false, vlastni: false };
/** Rozepsaný řádek v záložce Sezení, aby přežil překreslení panelu. */
let form = { ...NIKDO };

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
    const podle = new Map();
    for (const o of d.ozveny) for (const jm of String(o.pamatuje || "svět").split(",").map((x) => x.trim()).filter(Boolean)) podle.set(jm, [...(podle.get(jm) ?? []), o]);
    await D.setPage(j, "Kdo si co pamatuje", `<h1>Kdo si co pamatuje</h1>${[...podle].sort(([a], [b]) => a.localeCompare(b, "cs")).map(([jm, l]) => `<h2>${esc(jm)}</h2><ul>${l.map((o) => `<li>${this.radek(o)}</li>`).join("")}</ul>`).join("") || "<p>Zatím nikdo nic.</p>"}`);
    if (d.otazky.length) await D.setPage(j, "Otázky u ohně", `<h1>Otázky u ohně</h1><p>Když jde družina spát, panel nabídne jednu. Žádná se neopakuje.</p>${tab(["Pro koho", "Otázka", "Kdo ji dostal"], d.otazky.map((o) => radek([o.komu || "kdokoli", o.text, o.dostal ?? ""])))}`);
  },

  radek(o) {
    return `<strong>${esc(o.kdo || "družina")}</strong> (S${esc(o.sez)}): ${esc(o.co || "doplní se z nahrávky")}${o.jak ? `<br><em>${esc(o.jak)}</em>` : ""}`;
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
    const pozdeji = (o) => o.sez >= no || dnes(o) && [...String(o.kdy ?? "").matchAll(/\bS(\d+)\b/g)].some((m) => Number(m[1]) > no);
    const l = ozveny.filter((o) => o.stav === "ceka" && !pozdeji(o)).sort((a, b) => dnes(a) - dnes(b) || !a.jak - !b.jak || a.sez - b.sez);
    const vyber = [];
    for (const o of l) if (!vyber.some((x) => x.kdo === o.kdo)) vyber.push(o);
    for (const o of l) if (!vyber.includes(o)) vyber.push(o);
    return vyber.slice(0, NEJVYS_OZVEN);
  },
  /** Ozvěny, které v přípravě patří právě k tomuhle sezení. */
  dnesni(no) {
    return this.denik() ? this.naDnes(no).filter((o) => o.jak && new RegExp(`\\bS${no}\\b`).test(o.kdy ?? "")) : [];
  },
  async pridejOzveny(nove) {
    const d = this.data();
    for (const o of nove) {
      if (o.doplnit) {
        const x = d.ozveny.find((y) => y.id === o.doplnit);
        if (x) for (const k of ["kdo", "co", "pamatuje", "jak", "kdy", "trvale", "hlaska"]) if (o[k] !== undefined) x[k] = o[k];
      } else if (o.zaznelo) {
        const x = d.ozveny.find((y) => y.id === o.zaznelo || y.co === o.zaznelo);
        if (x) Object.assign(x, { stav: "zaznelo", v: Number(o.sez) || D.Session.get().no || 0 });
      } else d.ozveny.push({ id: foundry.utils.randomID(), sez: Number(o.sez) || D.Session.get().no || 0, kdo: o.kdo ?? "", co: o.co, pamatuje: o.pamatuje ?? "", jak: o.jak, kdy: o.kdy ?? "", stav: "ceka", ...(o.trvale ? { trvale: true } : {}), ...(o.hlaska ? { hlaska: String(o.hlaska) } : {}) });
    }
    await this.uloz(d);
  },

  /* --- „Bude si to pamatovat“ --- */
  /** Komu to jde zapsat: lidé na mapě, známé i skryté frakce a zbylí lidé z Nexusu. zname = jméno smí k hráčům. */
  osoby() {
    const povolene = this.data().zname ?? {};
    const st = D.Renown.state().f;
    const nahore = new Map();
    for (const t of game.scenes.active?.tokens ?? []) {
      const a = t.actor;
      if (!a || a.type !== "npc" || a.hasPlayerOwner || nahore.has(a.id)) continue;
      nahore.set(a.id, { klic: `actor:${a.id}`, jmeno: a.name, zname: !!povolene[`actor-${a.id}`] || [30, 50].includes(t.displayName) });
    }
    const lide = game.journal
      .filter((j) => ["npc", "character"].includes(j.flags?.["augur-nexus"]?.campaignEntity?.type))
      .map((j) => ({ j, a: String(j.flags["augur-nexus"].campaignEntity.projections?.actorUuid ?? "").match(/^Actor\.(\w+)$/)?.[1] }))
      .filter(({ a }) => !a || (!nahore.has(a) && !game.actors.get(a)?.hasPlayerOwner))
      .map(({ j, a }) => ({ klic: a ? `actor:${a}` : `osoba:${j.id}`, jmeno: j.name, zname: !!povolene[a ? `actor-${a}` : `osoba-${j.id}`] }));
    const razeni = (l) => l.sort((x, y) => x.jmeno.localeCompare(y.jmeno, "cs"));
    return [
      ["Na téhle mapě", razeni([...nahore.values()])],
      ["Frakce", D.nexusFactions().map((f) => ({ klic: `frakce:${f.id}`, jmeno: f.name, frakce: true, zname: !!st[f.id]?.known }))],
      ["Ostatní lidé", razeni(lide)]
    ].filter(([, l]) => l.length);
  },
  osoba(klic) {
    return this.osoby().flatMap(([, l]) => l).find((x) => x.klic === klic) ?? null;
  },
  /** Řádek v záložce Sezení. Hráčům se nic neukáže, dokud PJ neklepne. */
  formular() {
    const o = this.osoba(form.klic);
    const zna = !!o && (o.zname || (!o.frakce && form.zna));
    const text = form.vlastni ? form.text : veta(zna ? o.jmeno : "", o?.frakce);
    const volba = (h, t, on) => `<option value="${esc(h)}"${on ? " selected" : ""}>${esc(t)}</option>`;
    return `<details class="rup-more rup-pamet" data-keep="pamet"><summary>Bude si to pamatovat…</summary>
<label>Kdo <select name="pmKlic">${volba("", "vyber postavu nebo frakci", !o)}${this.osoby().map(([n, l]) => `<optgroup label="${n}">${l.map((x) => volba(x.klic, x.jmeno, x.klic === form.klic)).join("")}</optgroup>`).join("")}</select></label>
<label>Čí čin <select name="pmKdo">${["družina", ...D.partyActors().map((a) => a.name)].map((x) => volba(x, x, x === form.kdo)).join("")}</select></label>
<label>Co udělali, jen pro tebe <input type="text" name="pmCo" value="${esc(form.co)}" placeholder="nemusíš, doplní se z nahrávky"></label>
${o && !o.zname ? (o.frakce ? `<p class="rup-hint">Tuhle frakci hráči ještě neznají, proto „Někdo“.</p>` : `<label class="rup-pamet-zna"><input type="checkbox" name="pmZna"${form.zna ? " checked" : ""}> Hráči už jméno znají</label>`) : ""}
<label>Hráči uvidí <input type="text" name="pmText" maxlength="90" value="${esc(text)}"></label>
<div class="rup-buttons"><button type="button" class="rup-primary" data-action="stul" data-do="pametUkazat"${o ? "" : " disabled"}><i class="fa-solid fa-eye"></i> Zapsat a ukázat hráčům</button><button type="button" data-action="stul" data-do="pametZapsat"${o ? "" : " disabled"}>Jen zapsat</button></div></details>`;
  },
  pripojFormular(el, prekresli) {
    const q = (n) => el.querySelector(`.rup-pamet [name="${n}"]`);
    if (!q("pmKlic")) return;
    q("pmKlic").addEventListener("change", (ev) => { form = { ...form, klic: ev.target.value, zna: false, vlastni: false }; prekresli(); });
    q("pmZna")?.addEventListener("change", (ev) => { form = { ...form, zna: ev.target.checked, vlastni: false }; prekresli(); });
    q("pmKdo").addEventListener("change", (ev) => (form.kdo = ev.target.value));
    q("pmCo").addEventListener("input", (ev) => (form.co = ev.target.value));
    q("pmText").addEventListener("input", (ev) => Object.assign(form, { text: ev.target.value, vlastni: true }));
  },
  /** Zapíše vzpomínku a na přání ukáže hráčům větu. Vrací false, když by věta prozradila skryté jméno. */
  async zapamatuj(ukazat) {
    const o = this.osoba(form.klic);
    if (!o) return false;
    const zna = o.zname || (!o.frakce && form.zna);
    const text = (form.vlastni ? form.text : veta(zna ? o.jmeno : "", o.frakce)).trim();
    if (ukazat && !text) return ui.notifications.warn("Napiš, co mají hráči vidět."), false;
    const prozradi = ukazat && this.prozrazuje(text, zna ? o.klic : null);
    if (prozradi) return ui.notifications.warn(`Tohle by hráčům prozradilo jméno, které neznají: ${prozradi}. Přepiš větu.`), false;
    const d = this.data();
    if (!o.zname && !o.frakce && form.zna) d.zname = { ...d.zname, [o.klic.replace(":", "-")]: true };
    d.ozveny.push({ id: foundry.utils.randomID(), sez: D.Session.get().no || 0, kdo: form.kdo, co: form.co.trim(), pamatuje: o.jmeno, klic: o.klic, jak: "", kdy: "", stav: "ceka", ...(ukazat ? { hlaska: text, ukazano: true } : {}) });
    await this.uloz(d);
    form = { ...NIKDO };
    if (ukazat) await this.ukaz(text);
    else ui.notifications.info(`Zapsáno: ${o.jmeno}.`);
    return true;
  },
  /** Jméno skryté frakce nebo neznámé postavy, které by věta hráčům řekla. */
  prozrazuje(text, povoleno = null, jenFrakce = false) {
    const t = ` ${text.toLocaleLowerCase("cs").replace(/[^\p{L}\p{N}]+/gu, " ")} `;
    const x = this.osoby().flatMap(([, l]) => l).find((o) => !o.zname && (o.frakce || !jenFrakce) && o.klic !== povoleno && t.includes(` ${o.jmeno.toLocaleLowerCase("cs").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `));
    return x?.jmeno ?? "";
  },
  /** Hráčům jde jen hotová věta. Zůstane i v chatu, aby o ni nikdo nepřišel. */
  async ukaz(text) {
    await ChatMessage.create({ content: `<p class="rup-pamatuje-chat"><i class="fa-solid fa-feather"></i> ${esc(text)}</p>`, flags: { [MOD]: { pamatuje: text } } });
    ui.notifications.info(`Hráči vidí: ${text}`);
  },
  /** Vzpomínky jedné postavy (id karty) nebo frakce. Starší zápisy mají jen jména, i zkrácená. */
  vzpominky(klic, jmeno) {
    const j = String(jmeno ?? "").toLocaleLowerCase("cs");
    return this.data().ozveny.filter((o) => (o.klic ? o.klic === klic : String(o.pamatuje ?? "").split(",").map((x) => x.trim().toLocaleLowerCase("cs")).some((x) => x && (j === x || j.startsWith(`${x} `)))));
  },
  /** Frakce v panelu: co si o družině pamatují, jen pro PJ. */
  doplnFrakce(el) {
    for (const f of el?.querySelectorAll("[data-frakce]") ?? []) {
      const l = this.vzpominky(`frakce:${f.dataset.frakce}`, game.journal.get(f.dataset.frakce)?.name);
      if (l.length) f.insertAdjacentHTML("beforeend", `<div class="rup-pamet-frakce"><h4>Pamatují si</h4><ul>${l.map((o) => `<li>${this.radek(o)}</li>`).join("")}</ul></div>`);
    }
  },

  /** Karta pro PJ na začátku sezení. */
  async zacatek(no) {
    if (!this.denik()) return;
    const d = this.data();
    const stare = d.ozveny.filter((o) => o.stav === "ceka" && !o.trvale && Number(o.sez) + VYHASNE_PO < no);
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
        body: `${oz.length ? `<ul>${oz.map((o) => `<li><strong>${esc(o.kdo)}</strong> (S${esc(o.sez)}): ${esc(o.co || "neví se co")}<br><em>${esc(o.jak || "Jak se to vrátí, je na tobě.")}</em></li>`).join("")}</ul><p>Stačí jedna věta. Co zaznělo, odškrtni.</p>` : ""}${pr ? `<p>Příště ve světě: <strong>${esc(pr.den)}</strong> ${esc(pr.co)}</p>` : ""}`,
        buttons: [
          ...d.ozveny.filter((o) => o.hlaska && !o.ukazano && o.stav === "ceka").slice(0, 3).map((o) => ({ label: `Ukázat hráčům: ${o.hlaska}`, icon: "fa-eye", action: "pamatuje", arg: o.id })),
          ...oz.map((o) => ({ label: `Zaznělo: ${o.kdo}, ${o.pamatuje || "svět"}`, icon: "fa-check", action: "ozvena", arg: o.id }))
        ]
      })
    });
  },

  /* --- Otázka u ohně --- */
  /** Vybere postavu, která dostala otázek nejmíň, a k ní otázku. Osobní se střídají s těmi pro kohokoli. */
  otazka({ krome = [], d = this.data() } = {}) {
    const pocet = (a) => d.otazky.filter((o) => o.dostal === a.name).length;
    const naposled = (a) => d.otazky.reduce((m, o) => (o.dostal === a.name ? Math.max(m, Number(o.poradi) || 0) : m), 0);
    const lide = D.partyActors().filter((a) => hraciPostavy(a).length).sort((a, b) => pocet(a) - pocet(b) || naposled(a) - naposled(b) || a.name.localeCompare(b.name, "cs"));
    for (const a of lide) {
      const volne = d.otazky.filter((o) => !o.dostal && !krome.includes(o.id) && (!o.komu || a.name.startsWith(o.komu)));
      const osobni = volne.filter((o) => o.komu);
      const spolecne = volne.filter((o) => !o.komu);
      const o = (pocet(a) % 2 ? spolecne[0] ?? osobni[0] : osobni[0] ?? spolecne[0]);
      if (o) return { a, o };
    }
    return null;
  },
  kartaOhne({ a, o }, krome = []) {
    return card({
      kind: "auto",
      icon: "fa-fire",
      title: "Otázka u ohně",
      sub: `Pro postavu ${esc(a.name)}`,
      body: `<p>${esc(o.text)}</p><p>Pošle se jen tomuhle hráči. Odpovědět může nahlas, hned, nebo vůbec.</p>`,
      buttons: [
        { label: `Poslat: ${a.name}`, icon: "fa-paper-plane", action: "ohenPoslat", arg: `${o.id}|${a.id}` },
        { label: "Jiná otázka", icon: "fa-rotate", action: "ohenJina", arg: [...krome, o.id].join("|") }
      ]
    });
  },
  /** Nabídne PJ jednu otázku. Podruhé tutéž noc mlčí, pokud o ni PJ sám neřekne. */
  async nabidniOtazku({ vynutit = false } = {}) {
    if (!game.user.isGM || !zapnuto("ohen") || !this.denik()) return false;
    const d = this.data();
    if (!vynutit && d.ohenCas !== undefined && Math.abs(game.time.worldTime - d.ohenCas) < 12 * 3600) return false;
    const x = this.otazka({ d });
    if (!x) return vynutit ? (ui.notifications.info("Všechny otázky už zazněly, nebo žádný hráč nemá postavu."), false) : false;
    await ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients("GM"), content: this.kartaOhne(x) });
    return true;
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

CARD_ACTIONS.pamatuje = async (id) => {
  const d = Svet.data();
  const o = d.ozveny.find((x) => x.id === id);
  if (!o?.hlaska || o.ukazano) return ui.notifications.info("Tohle už hráči viděli.");
  // Větu má PJ napsanou přímo na tlačítku. Skrytou frakci přesto nepustíme.
  const prozradi = Svet.prozrazuje(o.hlaska, null, true);
  if (prozradi) return ui.notifications.warn(`Tuhle frakci hráči ještě neznají: ${prozradi}. Řekni to vlastními slovy.`);
  o.ukazano = true;
  await Svet.uloz(d);
  await Svet.ukaz(o.hlaska);
};
/** Hráči, kterým postava patří. */
function hraciPostavy(a) {
  return game.users.filter((u) => !u.isGM && a.testUserPermission(u, "OWNER"));
}
CARD_ACTIONS.ohenPoslat = async (arg) => {
  const [id, komu] = String(arg).split("|");
  const d = Svet.data();
  const o = d.otazky.find((x) => x.id === id);
  const a = game.actors.get(komu);
  if (!o || !a) return ui.notifications.warn("Tahle otázka už v seznamu není.");
  if (o.dostal) return ui.notifications.info(`Tuhle otázku už dostal hráč postavy ${o.dostal}.`);
  const lide = hraciPostavy(a);
  if (!lide.length) return ui.notifications.warn(`${a.name} nemá žádného hráče.`);
  Object.assign(o, { dostal: a.name, poradi: d.otazky.filter((x) => x.dostal).length + 1 });
  d.ohenCas = game.time.worldTime;
  await Svet.uloz(d);
  await ChatMessage.create({
    whisper: lide.map((u) => u.id),
    content: card({ kind: "auto", icon: "fa-fire", title: "U ohně", sub: esc(a.name), body: `<p>${esc(o.text)}</p><p><em>Odpověz nahlas, jestli chceš. Nemusíš.</em></p>` })
  });
  ui.notifications.info(`Otázku vidí jen ${lide.map((u) => u.name).join(", ")}.`);
};
CARD_ACTIONS.ohenJina = async (arg, message) => {
  const krome = String(arg).split("|");
  const x = Svet.otazka({ krome });
  if (!x) return ui.notifications.info("Jiná otázka už nezbývá.");
  const content = Svet.kartaOhne(x, krome);
  if (message?.update) await message.update({ content });
  else await ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients("GM"), content });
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

/** Tichá věta nahoře na obrazovce hráče. Nic nezakrývá natrvalo a nejde do ní klepnout. */
function hlaska(text) {
  document.querySelector(".rup-pamatuje")?.remove();
  const el = document.createElement("div");
  el.className = "rup-pamatuje";
  el.setAttribute("role", "status");
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 7000);
}

export function initSvet(deps) {
  D = deps;
  // Volá makro Konec dne, když jde družina spát mimo Opar.
  Hooks.on("riseUpira.noc", () => void Svet.nabidniOtazku().catch((x) => console.error(MOD, x)));
  naAkci("svetOhen", () => Svet.nabidniOtazku({ vynutit: true }).then(() => false));
  pridej("druzina", "ohen", () => (Svet.data().otazky.some((o) => !o.dostal) ? `<div class="rup-buttons"><button type="button" data-action="misto" data-do="svetOhen"><i class="fa-solid fa-fire"></i> Otázka u ohně</button></div>` : ""), 80);
  Hooks.on("createChatMessage", (m) => {
    const text = m.flags?.[MOD]?.pamatuje;
    // Větu smí poslat jen PJ a na jeho obrazovce by jen překážela.
    if (text && m.author?.isGM && !game.user.isGM) hlaska(String(text).slice(0, 120));
  });
  // Karta postavy: PJ v záhlaví vidí, kolik si toho pamatuje. Klepnutí otevře seznam.
  Hooks.on("renderActorSheetV2", (app) => {
    if (!game.user.isGM || app.document?.type !== "npc") return;
    const hlava = app.element?.querySelector(".window-header");
    hlava?.querySelector(".rup-pamet-karta")?.remove();
    const l = hlava ? Svet.vzpominky(`actor:${app.document.id}`, app.document.name) : [];
    if (!l.length) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "header-control icon fa-solid fa-feather rup-pamet-karta";
    b.dataset.tooltip = `<strong>Pamatuje si</strong><ul>${l.map((o) => `<li>${Svet.radek(o)}</li>`).join("")}</ul>`;
    b.setAttribute("aria-label", "Co si pamatuje");
    b.addEventListener("click", () => Svet.denik()?.sheet.render(true));
    hlava.insertBefore(b, hlava.querySelector('[data-action="close"]'));
  });
}
