// Říše upíra – figurky na velké mapě: kdo je na cestě, kam jde, kdy dorazí, zvěsti pro hráče a čas za cestu družiny.
// Modul sám žádný příběh ani místa neobsahuje. Vše leží v deníku PJ (role „figurky-pj“).
// Poloha se nikde nepřičítá: pokaždé se spočítá z herního dne (a z hodin), proto snese skok o týdny i vrácení času.
// Figurky se kreslí jen na obrazovce PJ, na mapě o nich není žádný dokument. K hráčům jde jen vyslaná zvěst (vlajka mapy rupZvesti).

import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { cisloDne } from "./svet.js";

const MOD = "rise-upira-pj";
const W = "world";
const ROLE = "figurky-pj";
const DEN_CESTY = 40; // km za den normálním tempem
const KM_ZA_HODINU = 5;
const DOHLED = 25; // km, asi půl hexu přehledu
const NEJVYS_PRICHODU = 3;
const MIMO_CESTU = 1.6; // o kolik je terén bez cesty horší než silnice
const KOLIK_TERENEM = 150; // dál než tolik km se mimo cesty nehledá
let D;

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const dny = (n) => `${n} ${n === 1 ? "den" : n >= 2 && n <= 4 ? "dny" : "dní"}`;
const hodiny = (n) => `${n} ${n === 1 ? "hodinu" : n >= 2 && n <= 4 ? "hodiny" : "hodin"}`;
const delka = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const kus = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const kolo = (p) => p.map((v) => Math.round(v * 10) / 10);

/* ------------------------------------------------------------------ */
/* Dny                                                                  */
/* ------------------------------------------------------------------ */

const spd = () => D.secondsPerDay() || 86400;
const denCasu = (t = game.time.worldTime) => Math.floor(t / spd());
const slozky = (den) => game.time.calendar.timeToComponents(den * spd());
const cislo = (den) => { const c = slozky(den); return c.year * 10000 + (c.month + 1) * 100 + c.dayOfMonth + 1; };
let pametDnu = { kal: null, spd: 0, m: new Map() };
/** „2. 11. 682“ na pořadí dne v herním čase. Hledá se podle kalendáře světa, na délce měsíců proto nezáleží. */
function denPodle(text) {
  const kal = game.time.calendar;
  if (pametDnu.kal !== kal || pametDnu.spd !== spd()) pametDnu = { kal, spd: spd(), m: new Map() };
  if (pametDnu.m.has(text)) return pametDnu.m.get(text);
  const cil = cisloDne(text);
  if (!Number.isFinite(cil)) return NaN;
  const ted = denCasu();
  let krok = 512, a = ted, b = ted;
  while (cislo(a) > cil && ted - a < 40000) { a -= krok; krok *= 2; }
  krok = 512;
  while (cislo(b) < cil && b - ted < 40000) { b += krok; krok *= 2; }
  while (a < b) { const s = Math.floor((a + b) / 2); if (cislo(s) < cil) a = s + 1; else b = s; }
  pametDnu.m.set(text, a);
  return a;
}
function datum(den) {
  const c = slozky(den);
  return `${c.dayOfMonth + 1}. ${c.month + 1}.${c.year === slozky(denCasu()).year ? "" : ` ${c.year}`}`;
}
const datumCele = (den) => { const c = slozky(den); return `${c.dayOfMonth + 1}. ${c.month + 1}. ${c.year}`; };

/* ------------------------------------------------------------------ */
/* Trasy                                                                */
/* ------------------------------------------------------------------ */

export const delkaTrasy = (t) => t.reduce((s, p, i) => (i ? s + delka(t[i - 1], p) : 0), 0);
/** Bod na trase po ujetých kilometrech. */
export function bodNaTrase(t, km) {
  for (let i = 1; i < t.length; i++) {
    const d = delka(t[i - 1], t[i]);
    if (km <= d) return d ? kus(t[i - 1], t[i], Math.max(0, km) / d) : [...t[i]];
    km -= d;
  }
  return [...t.at(-1)];
}
function zbytekTrasy(t, km) {
  const out = [bodNaTrase(t, km)];
  let s = 0;
  for (let i = 1; i < t.length; i++) { s += delka(t[i - 1], t[i]); if (s > km + 0.01) out.push(t[i]); }
  return out;
}
const uvnitr = (p, [x, y]) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [d, e] = p[j];
    if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c;
  }
  return c;
};
/** Vede přímka po souši? Okraje se nehlídají, přístavy leží na pobřeží. */
function poSousi(a, b, pevnina) {
  if (!pevnina?.length) return true;
  const n = Math.ceil(delka(a, b) / 8);
  for (let i = 2; i < n - 1; i++) if (!uvnitr(pevnina, kus(a, b, i / n))) return false;
  return true;
}
/** Bez zbytečných bodů na rovné čáře. */
const zjednodus = (t) => t.filter((p, i) => i === 0 || i === t.length - 1 || Math.abs(delka(t[i - 1], p) + delka(p, t[i + 1]) - delka(t[i - 1], t[i + 1])) > 0.05);

let pametSite = { cesty: null };
/** Silnice rozdělené na krátké kusy, ať se dá odbočit i uprostřed. */
function sit(cesty) {
  const klic = JSON.stringify(cesty ?? []);
  if (pametSite.cesty === klic) return pametSite;
  const uzly = [], hrany = [], podle = new Map();
  const uzel = (p) => {
    const k = `${Math.round(p[0] * 2)}|${Math.round(p[1] * 2)}`;
    if (!podle.has(k)) { podle.set(k, uzly.length); uzly.push(p); hrany.push([]); }
    return podle.get(k);
  };
  for (const c of cesty ?? []) {
    for (let i = 1; i < c.length; i++) {
      const n = Math.max(1, Math.ceil(delka(c[i - 1], c[i]) / 10));
      for (let k = 0; k < n; k++) {
        const a = uzel(kus(c[i - 1], c[i], k / n)), b = uzel(kus(c[i - 1], c[i], (k + 1) / n));
        if (a !== b) { hrany[a].push(b); hrany[b].push(a); }
      }
    }
  }
  return (pametSite = { cesty: klic, uzly, hrany });
}
/** Nejlepší cesty z jednoho bodu všude: po silnici, a kde žádná není, přes terén. Vrací funkci cíl → trasa. */
export function cestyZ(odkud, mapa) {
  const { uzly, hrany } = sit(mapa?.cesty);
  const cena = uzly.map(() => Infinity), pred = uzly.map(() => -1), hotovo = uzly.map(() => false);
  uzly.forEach((u, i) => { const d = delka(odkud, u); if (d < 3) cena[i] = d; else if (d <= KOLIK_TERENEM && poSousi(odkud, u, mapa?.pevnina)) cena[i] = d * MIMO_CESTU; });
  for (;;) {
    let i = -1;
    for (let k = 0; k < uzly.length; k++) if (!hotovo[k] && cena[k] < Infinity && (i < 0 || cena[k] < cena[i])) i = k;
    if (i < 0) break;
    hotovo[i] = true;
    for (const j of hrany[i]) { const c = cena[i] + delka(uzly[i], uzly[j]); if (c < cena[j]) { cena[j] = c; pred[j] = i; } }
  }
  return (kam) => {
    const primo = delka(odkud, kam);
    let nej = primo < 0.5 || poSousi(odkud, kam, mapa?.pevnina) ? primo * MIMO_CESTU : Infinity, konec = -1;
    uzly.forEach((u, i) => {
      if (cena[i] === Infinity) return;
      const d = delka(u, kam);
      if (d > KOLIK_TERENEM || cena[i] + d >= nej) return;
      const c = cena[i] + (d < 3 ? d : d * MIMO_CESTU);
      if (c < nej && (d < 3 || poSousi(u, kam, mapa?.pevnina))) { nej = c; konec = i; }
    });
    const t = [kam];
    for (let i = konec; i >= 0; i = pred[i]) t.unshift(uzly[i]);
    t.unshift(odkud);
    // Souběžné body (figurka stojí přímo na silnici) by dělaly kroky nulové délky.
    const trasa = zjednodus(t.filter((p, i) => !i || delka(p, t[i - 1]) > 0.05));
    return { trasa: (trasa.length > 1 ? trasa : [odkud, kam]).map(kolo), voda: nej === Infinity };
  };
}

/* ------------------------------------------------------------------ */
/* Kde kdo je                                                           */
/* ------------------------------------------------------------------ */

/** Poslední povel platný v ten den. Povely z budoucnosti se po vrácení času neberou v úvahu. */
const povel = (f, den) => [...(f.povely ?? [])].filter((p) => p.od <= den).sort((a, b) => a.od - b.od).at(-1) ?? null;
const kotvy = (f) => (f.ridi?.kotvy ?? []).map((k) => ({ ...k, d: denPodle(k.den) })).filter((k) => Number.isFinite(k.d)).sort((a, b) => a.d - b.d);

/**
 * Čistý výpočet, nic neukládá. Vrací null (není na mapě) nebo
 * { bod, znak, stav, trasa (zbývající), cil, prijde (den příchodu), jde, pribeh, kotva }.
 */
export function poloha(f, den, fronty = []) {
  const p = povel(f, den);
  if (p?.pryc) return null;
  if (p && !p.pribeh) {
    const km = delkaTrasy(p.trasa), v = p.kmZaDen || f.kmZaDen || DEN_CESTY;
    const prijde = p.od + Math.ceil(km / v - 1e-6);
    const ujeto = Math.min(km, (den - p.od) * v);
    const jde = km > 0 && den < prijde;
    return { bod: km ? bodNaTrase(p.trasa, ujeto) : [...p.trasa[0]], znak: f.znak, stav: jde ? "na cestě" : "stojí", cil: jde ? p.kam || "" : "", trasa: jde ? zbytekTrasy(p.trasa, ujeto) : null, prijde: jde ? prijde : null, jde, pribeh: false };
  }
  const r = f.ridi;
  if (r?.typ === "pribeh") {
    const l = kotvy(f);
    const i = l.findLastIndex((k) => k.d <= den);
    if (i < 0) return null;
    const k = l[i], dalsi = l[i + 1];
    const zaklad = { bod: [...k.bod], znak: k.znak || f.znak, stav: k.stav || "stojí", trasa: null, cil: "", prijde: null, jde: false, pribeh: true, kotva: k };
    // Další kotva jinde: na cestu vyrazí tolik dní předem, kolik má kotva zapsáno, jinak hned.
    if (!dalsi || delka(dalsi.bod, k.bod) < 1) return zaklad;
    const od = dalsi.dniCesty ? Math.max(k.d, dalsi.d - dalsi.dniCesty) : k.d;
    if (den <= od) return zaklad;
    const t = [k.bod, ...(dalsi.pres ?? []), dalsi.bod], km = (delkaTrasy(t) * (den - od)) / (dalsi.d - od);
    return { ...zaklad, bod: bodNaTrase(t, km), znak: f.znak, stav: "na cestě", trasa: zbytekTrasy(t, km), cil: dalsi.misto || "", prijde: dalsi.d, jde: true };
  }
  if (r?.typ === "hodiny") {
    const c = najdiHodiny(fronty, r.hodiny);
    let podil;
    if (c) podil = (Number(c.value) + (c.tempo && c.value < c.max ? Math.min(1, (Number(c.acc) || 0) / c.tempo) : 0)) / (c.max || 1);
    // Hodiny už nejsou v panelu: poloha podle dnů z osnovy, nikdy zpátky na začátek.
    else { const [a, b] = [denPodle(r.od), denPodle(r.do)]; podil = b > a ? (den - a) / (b - a) : 1; }
    podil = Math.max(0, Math.min(1, podil));
    const km = delkaTrasy(r.trasa), jde = podil < 1;
    let prijde = null;
    if (jde && c?.tempo) prijde = den + Math.max(1, Math.ceil((c.max - c.value) * c.tempo - (Number(c.acc) || 0)));
    else if (jde && !c) prijde = denPodle(r.do);
    return { bod: bodNaTrase(r.trasa, km * podil), znak: f.znak, stav: jde ? "na cestě" : "v cíli", trasa: jde ? zbytekTrasy(r.trasa, km * podil) : null, cil: jde ? r.kam || "" : "", prijde, jde, pribeh: true, hodiny: c ? `${c.value}/${c.max}` : "" };
  }
  return null;
}
const najdiHodiny = (l, klic) => {
  const k = String(klic ?? "").toLocaleLowerCase("cs");
  return k ? l.find((x) => x.id === klic) ?? l.find((x) => String(x.name).toLocaleLowerCase("cs") === k) ?? l.find((x) => String(x.name).toLocaleLowerCase("cs").includes(k)) : null;
};

/* ------------------------------------------------------------------ */
/* Data a povely                                                        */
/* ------------------------------------------------------------------ */

const cti = (doc, klic, kdyz) => { try { return JSON.parse(doc?.getFlag(W, klic) ?? "null") ?? kdyz; } catch { return kdyz; } };

export const Figurky = {
  denik: () => D.findJournal(ROLE),
  data() {
    return { v: 1, figury: [], zvesti: [], mapa: {}, ...cti(this.denik(), "figury", {}) };
  },
  async uloz(d) {
    const j = this.denik();
    if (!j) return;
    // Text, ne objekt: vlajka jako objekt se slučuje a smazané věci by v ní zůstaly.
    await j.setFlag(W, "figury", JSON.stringify(d));
    await srovnej();
  },
  fronty() { try { return D.Fronts.list(); } catch { return []; } },
  poloha(id, den = denCasu()) {
    const f = this.data().figury.find((x) => x.id === id);
    return f ? poloha(f, den, this.fronty()) : null;
  },
  /** Nejbližší veřejné město. */
  blizko(bod, d = this.data()) {
    let nej = null;
    for (const [jmeno, p] of Object.entries(d.mapa.mesta ?? {})) { const km = delka(p, bod); if (!nej || km < nej.km) nej = { jmeno, bod: p, km }; }
    return nej;
  },
  kde(bod, d = this.data()) {
    const m = this.blizko(bod, d);
    if (!m) return "";
    return m.km < 6 ? m.jmeno : m.km < 40 ? `poblíž: ${m.jmeno}` : `asi ${Math.round(m.km / 10) * 10} km od: ${m.jmeno}`;
  },
  /** Povel platí od dneška. Co bylo zapsané na dnešek nebo později, nahradí. */
  async zapisPovel(id, p) {
    const d = this.data(), f = d.figury.find((x) => x.id === id);
    if (!f) return false;
    const den = denCasu();
    f.povely = [...(f.povely ?? []).filter((x) => x.od < den), { ...p, od: den }].slice(-20);
    await this.uloz(d);
    return true;
  },
  /** Spočítá cestu, nic neukládá. kam = [x, y] v km. */
  navrh(id, kam, jmeno = "") {
    const d = this.data(), f = d.figury.find((x) => x.id === id), p = f && poloha(f, denCasu(), this.fronty());
    if (!p) return null;
    const { trasa, voda } = cestyZ(p.bod, d.mapa)(kam);
    const km = delkaTrasy(trasa), v = f.kmZaDen || DEN_CESTY, n = Math.ceil(km / v - 1e-6);
    return { id, trasa, voda, km, dni: n, prijde: denCasu() + n, kam: jmeno || this.kde(kam, d) };
  },
  popisNavrhu: (n) => `Dorazí ${datum(n.prijde)}, za ${dny(n.dni)}. Asi ${Math.round(n.km)} km.${n.voda ? " Trasa vede přes vodu." : ""}`,
  /** Příběhová figurka se před odchodem z osnovy jednou zeptá. */
  async smi(id) {
    const f = this.data().figury.find((x) => x.id === id);
    if (!f?.zamek || !poloha(f, denCasu(), this.fronty())?.pribeh) return true;
    const den = denCasu();
    const dalsi = f.ridi?.typ === "pribeh" ? kotvy(f).find((k) => k.d > den) : null;
    const veta = dalsi ? `Podle osnovy má být ${datum(dalsi.d)} tady: ${dalsi.misto || this.kde(dalsi.bod)} (${dalsi.stav}).` : f.ridi?.typ === "hodiny" ? `Řídí ji hodiny „${f.ridi.hodiny}“ v panelu.` : "Podle osnovy má zůstat na místě.";
    return !!(await foundry.applications.api.DialogV2.confirm({ window: { title: f.jmeno }, content: `<p>${esc(veta)} Opravdu ji poslat jinam?</p><p>Zpátky ji kdykoli vrátíš tlačítkem Zpět k příběhu.</p>`, rejectClose: false }));
  },
  async posli(id, kam, jmeno = "", { ptat = true } = {}) {
    if (ptat && !(await this.smi(id))) return false;
    const n = this.navrh(id, kam, jmeno);
    if (!n) return false;
    if (n.km < 1) return ui.notifications.info("Tam už stojí."), false;
    const f = this.data().figury.find((x) => x.id === id);
    await this.zapisPovel(id, { trasa: n.trasa, kam: n.kam, kmZaDen: f.kmZaDen || DEN_CESTY });
    ui.notifications.info(`${f.jmeno}: ${n.kam}. ${this.popisNavrhu(n)}`);
    return true;
  },
  async zastav(id) {
    const p = this.poloha(id);
    if (!p?.jde || !(await this.smi(id))) return false;
    return this.zapisPovel(id, { trasa: [kolo(p.bod)] });
  },
  zpet(id) { return this.zapisPovel(id, { pribeh: true }); },
  sundej(id) { return this.zapisPovel(id, { pryc: true }); },
  async postav(id, bod, zmeny = {}) {
    const d = this.data(), f = d.figury.find((x) => x.id === id);
    if (!f) return false;
    Object.assign(f, zmeny);
    await this.uloz(d);
    return this.zapisPovel(id, { trasa: [kolo(bod)] });
  },

  /* --- Příchod --- */
  /** Kdo mezi dvěma dny někam dorazil nebo změnil stav. Počítá se ze samotných dnů, takže dvojí dotaz dá totéž. */
  prichody(od, po) {
    const d = this.data(), out = [];
    for (const f of d.figury) {
      const pov = [...(f.povely ?? [])].sort((a, b) => a.od - b.od);
      pov.forEach((p, i) => {
        if (p.pryc || p.pribeh) return;
        const km = delkaTrasy(p.trasa);
        if (!km) return;
        const den = p.od + Math.ceil(km / (p.kmZaDen || DEN_CESTY) - 1e-6);
        if (den <= od || den > po || (pov[i + 1] && pov[i + 1].od < den)) return;
        out.push({ id: f.id, den, text: `${f.jmeno}: v cíli (${p.kam || this.kde(p.trasa.at(-1), d)})` });
      });
      if (f.ridi?.typ === "pribeh")
        for (const k of kotvy(f)) {
          const p = povel(f, k.d);
          if (k.d <= od || k.d > po || (p && !p.pribeh)) continue;
          // Co už ohlásí kalendář světa na téže kartě, se podruhé nepíše. Zůstane jen tlačítko pro zvěst.
          const tise = !!k.vKalendari && !!D.Svet?.data().kalendar.some((x) => denPodle(x.den) === k.d);
          out.push({ id: f.id, den: k.d, tise, zvest: k.zvest ?? "", text: `${f.jmeno}: ${k.stav}${k.poznamka ? ` (${k.poznamka})` : ""}` });
        }
    }
    return out.sort((a, b) => a.den - b.den);
  },
  /** Pro kartu nového dne. od a po jsou herní časy v sekundách. */
  novyDen({ od, po }) {
    const vse = this.prichody(denCasu(od), denCasu(po)), l = vse.filter((r) => !r.tise);
    if (!vse.length) return null;
    // Po dlouhém volnu jsou důležité poslední zprávy.
    const hlavni = l.slice(-NEJVYS_PRICHODU), starsi = l.slice(0, -NEJVYS_PRICHODU);
    const radky = (x) => x.map((r) => `<li><strong>${esc(datum(r.den))}</strong> ${esc(r.text)}</li>`).join("");
    const kdo = [...new Set(vse.slice(-NEJVYS_PRICHODU).map((r) => r.id))];
    const jm = new Map(this.data().figury.map((f) => [f.id, f.jmeno]));
    return {
      html: !l.length ? "" : `<h4>Na cestách</h4><ul>${radky(hlavni)}</ul>${starsi.length ? `<details><summary>Dřív se ještě stalo (${starsi.length})</summary><ul>${radky(starsi)}</ul></details>` : ""}`,
      buttons: zapnuto("figurkyZvesti") ? kdo.map((id) => ({ label: `Říct jako zvěst: ${jm.get(id)}`, icon: "fa-comment-dots", action: "figZvest", arg: id })) : []
    };
  },

  /* --- Zvěst --- */
  vetaZvesti(f, p, d = this.data()) {
    if (p.pribeh && p.kotva?.zvest && !p.jde) return p.kotva.zvest;
    // Vlastní věty figurky se střídají po dnech, {kde} se doplní.
    if (f.vety?.length) return f.vety[denCasu() % f.vety.length].replace("{kde}", `${p.jde ? "na cestě, " : ""}${this.kde(p.bod, d).replace(/^(?=\p{Lu})/u, "poblíž: ")}`);
    return `Zvěst z cest: ${f.hracum || "někdo"}, naposledy ${p.jde ? "na cestě, " : ""}${this.kde(p.bod, d).replace(/^(?=\p{Lu})/u, "poblíž: ")}.`;
  },
  /** Co by věta prozradila. Jméno, které má figurka určené pro hráče, je v pořádku. */
  prozradi(text, f) {
    try {
      const povol = f.hracum ? D.Svet?.osoby().flatMap(([, l]) => l).find((o) => o.jmeno.toLocaleLowerCase("cs") === f.hracum.toLocaleLowerCase("cs"))?.klic ?? null : null;
      return D.Svet?.prozrazuje(text, povol) ?? "";
    } catch (e) {
      console.error(MOD, e);
      return "";
    }
  },
  async zvestOkno(id) {
    const f = this.data().figury.find((x) => x.id === id), p = f && this.poloha(id);
    if (!p) return ui.notifications.warn("Tahle figurka teď není na mapě."), false;
    const r = await foundry.applications.api.DialogV2.prompt({
      window: { title: `Zvěst: ${f.jmeno}` },
      content: `<p>Hráčům přijde věta do chatu a na mapě zůstane značka s dnešním datem. S figurkou se dál nehýbe.</p>
<label class="rup-fig-pole">Věta pro hráče <textarea name="veta" rows="3" maxlength="240">${esc(this.vetaZvesti(f, p))}</textarea></label>
<label class="rup-fig-pole">Jméno na mapě <input type="text" name="jmeno" maxlength="40" value="${esc(f.hracum)}" placeholder="Neznámá výprava"></label>`,
      ok: { label: "Říct hráčům", callback: (ev, b) => ({ veta: b.form.elements.veta.value, jmeno: b.form.elements.jmeno.value }) },
      rejectClose: false
    });
    if (!r) return false;
    return this.zvest(id, r.veta, r.jmeno);
  },
  async zvest(id, veta, jmeno) {
    const d = this.data(), f = d.figury.find((x) => x.id === id), p = f && poloha(f, denCasu(), this.fronty());
    veta = String(veta ?? "").trim();
    jmeno = String(jmeno ?? "").trim() || "Neznámá výprava";
    if (!p || !veta) return false;
    const spatne = this.prozradi(`${veta} ${jmeno}`, { hracum: f.hracum });
    if (spatne) return ui.notifications.warn(`Tohle by hráčům prozradilo jméno, které neznají: ${spatne}. Přepiš větu.`), false;
    const den = denCasu();
    d.zvesti = [...d.zvesti.filter((z) => z.fig !== id || z.den < den), { id: foundry.utils.randomID(8), fig: id, den, jmeno, bod: kolo(p.bod), veta }].slice(-60);
    await this.uloz(d);
    await ChatMessage.create({ speaker: { alias: "Zvěst" }, content: card({ kind: "info", icon: "fa-comment-dots", title: "Co se povídá", sub: datumCele(den), body: `<p>${esc(veta)}</p>` }) });
    return true;
  },
  async stahniZvest(id) {
    const d = this.data(), den = denCasu(), z = this.platneZvesti(d).find((x) => x.fig === id);
    if (!z) return false;
    d.zvesti = d.zvesti.filter((x) => x.fig !== id || x.den > den);
    await this.uloz(d);
    return true;
  },
  /** Poslední zvěst o každém, kterou už družina mohla slyšet. */
  platneZvesti(d = this.data()) {
    const den = denCasu(), m = new Map();
    for (const z of d.zvesti) { const kdy = z.den ?? denPodle(z.slyseno); if (kdy <= den && (!m.has(z.fig) || m.get(z.fig).kdy <= kdy)) m.set(z.fig, { ...z, kdy }); }
    return [...m.values()];
  },
  /** Jen tohle se dostane k hráčům: jméno, místo a datum. */
  proHrace() {
    if (!zapnuto("figurky") || !zapnuto("figurkyZvesti")) return [];
    return this.platneZvesti().map((z) => ({ j: z.jmeno, x: z.bod[0], y: z.bod[1], d: datumCele(z.kdy) }));
  },

  /* --- Seznam v panelu, funguje i bez mapy --- */
  seznam() {
    if (!this.denik()) return "";
    const d = this.data(), l = this.fronty(), den = denCasu(), zv = new Map(this.platneZvesti(d).map((z) => [z.fig, z]));
    if (!d.figury.length) return "";
    const tl = (co, id, ikona, text, hl = "") => `<button type="button"${hl} data-action="misto" data-do="${co}" data-arg="${esc(id)}"><i class="fa-solid ${ikona}"></i> ${text}</button>`;
    return `<section class="rup-figurky"><h3>Kdo je na cestě</h3>${d.figury.map((f) => {
      const p = poloha(f, den, l), z = zv.get(f.id);
      if (!p) return `<div class="rup-figurky-radek"><div class="rup-figurky-kdo">${znak(f.znak)}<div><strong>${esc(f.jmeno)}</strong><br>Není na mapě.</div></div><div class="rup-buttons">${f.ridi ? tl("figZpet", f.id, "fa-book-open", "Zpět k příběhu") : tl("figPostav", f.id, "fa-location-dot", "Postavit na mapu")}</div></div>`;
      return `<div class="rup-figurky-radek"><div class="rup-figurky-kdo">${znak(p.znak)}<div><strong>${esc(f.jmeno)}</strong><br>${this.popis(p, d)}${z ? `<br><span class="rup-hint">Hráči slyšeli ${esc(datum(z.kdy))}: ${esc(this.kde(z.bod, d))}</span>` : ""}</div></div>
<div class="rup-buttons">${tl("figPosli", f.id, "fa-route", "Poslat")}${p.jde && !p.pribeh ? tl("figStop", f.id, "fa-hand", "Zastavit") : ""}${zapnuto("figurkyZvesti") ? tl("figZvest", f.id, "fa-comment-dots", "Zvěst") : ""}${z ? tl("figTicho", f.id, "fa-eraser", "Stáhnout zvěst z mapy") : ""}${f.ridi && !p.pribeh ? tl("figZpet", f.id, "fa-book-open", "Zpět k příběhu") : ""}${f.ridi ? "" : tl("figPryc", f.id, "fa-xmark", "Sundat z mapy")}</div></div>`;
    }).join("")}<p class="rup-hint">Hráči figurky nevidí. K nim jde jen zvěst.</p></section>`;
  },
  popis(p, d = this.data()) {
    const kde = this.kde(p.bod, d);
    return `${esc(p.stav)}${p.jde && p.cil ? `, jde do: ${esc(p.cil)}` : ""}${p.jde && p.prijde ? `, dorazí ${esc(datum(p.prijde))} (za ${dny(Math.max(1, p.prijde - denCasu()))})` : ""}${kde ? ` · ${esc(kde)}` : ""}`;
  },
  mestaVyber(ted = "") {
    return Object.keys(this.data().mapa.mesta ?? {}).sort((a, b) => a.localeCompare(b, "cs")).map((m) => `<option value="${esc(m)}"${m === ted ? " selected" : ""}>${esc(m)}</option>`).join("");
  },
  /** Poslat bez mapy: výběr města rovnou s datem příchodu. */
  async posliOkno(id) {
    const d = this.data(), f = d.figury.find((x) => x.id === id), p = f && this.poloha(id);
    if (!p || !(await this.smi(id))) return false;
    const kam = cestyZ(p.bod, d.mapa), v = f.kmZaDen || DEN_CESTY;
    const l = Object.entries(d.mapa.mesta ?? {}).map(([jmeno, bod]) => { const t = kam(bod), km = delkaTrasy(t.trasa); return { jmeno, km, voda: t.voda, dni: Math.ceil(km / v - 1e-6) }; }).filter((x) => x.km >= 1).sort((a, b) => a.km - b.km);
    const r = await foundry.applications.api.DialogV2.prompt({
      window: { title: `Poslat: ${f.jmeno}` },
      content: `<label class="rup-fig-pole">Kam <select name="kam">${l.map((x) => `<option value="${esc(x.jmeno)}">${esc(x.jmeno)}, dorazí ${datum(denCasu() + x.dni)} (za ${dny(x.dni)}${x.voda ? ", přes vodu" : ""})</option>`).join("")}</select></label>`,
      ok: { label: "Potvrdit", callback: (ev, b) => b.form.elements.kam.value },
      rejectClose: false
    });
    return r && d.mapa.mesta[r] ? this.posli(id, d.mapa.mesta[r], r, { ptat: false }) : false;
  },
  async postavOkno(id) {
    const f = this.data().figury.find((x) => x.id === id);
    if (!f) return false;
    const r = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Postavit figurku na mapu" },
      content: `<label class="rup-fig-pole">Jméno pro tebe <input type="text" name="jmeno" maxlength="40" value="${esc(f.jmeno)}"></label>
<label class="rup-fig-pole">Jméno ve zvěsti pro hráče <input type="text" name="hracum" maxlength="40" value="${esc(f.hracum)}" placeholder="nemusíš"></label>
<label class="rup-fig-pole">Jak rychle jde <select name="v">${[[25, "vojsko a vozy, 25 km denně"], [40, "pěší, 40 km denně"], [60, "jezdci, 60 km denně"]].map(([k, t]) => `<option value="${k}"${k === (f.kmZaDen || 40) ? " selected" : ""}>${t}</option>`).join("")}</select></label>
<label class="rup-fig-pole">Kde začíná <select name="kde">${this.mestaVyber()}</select></label>`,
      ok: { label: "Postavit", callback: (ev, b) => Object.fromEntries(["jmeno", "hracum", "v", "kde"].map((k) => [k, b.form.elements[k].value])) },
      rejectClose: false
    });
    const bod = r && this.data().mapa.mesta?.[r.kde];
    return bod ? this.postav(id, bod, { jmeno: r.jmeno.trim() || "Volná figurka", hracum: r.hracum.trim(), kmZaDen: Number(r.v) || 40 }) : false;
  }
};

/* ------------------------------------------------------------------ */
/* Zápisy, které smí jen hlavní PJ                                      */
/* ------------------------------------------------------------------ */

const mapaSceny = (s) => { const m = s?.getFlag?.(W, "rupMapa"); return m && Number(m.pxNaKm) > 0 ? m : null; };
const prehled = () => game.scenes?.find((s) => mapaSceny(s)?.id === "prehled") ?? null;
let srovnavam = Promise.resolve();
/** Vyvěsí hráčům zvěsti platné k dnešnímu dni a zkontroluje dohled. Stejný stav = žádný zápis. */
function srovnej() {
  return (srovnavam = srovnavam.then(async () => {
    kresli();
    if (!game.users.activeGM?.isSelf) return;
    const s = prehled();
    if (s) {
      const chci = JSON.stringify(Figurky.proHrace()), mam = s.getFlag(W, "rupZvesti");
      if (chci !== (mam ?? "[]")) await s.setFlag(W, "rupZvesti", chci);
    }
    await dohled();
  }).catch((e) => console.error(MOD, "Figurky:", e)));
}
let casovac = null;
const brzy = () => { clearTimeout(casovac); casovac = setTimeout(srovnej, 200); };

/* --- Družina na mapě --- */
const stred = (t, m) => {
  const s = t.parent, g = s.grid?.size ?? 100, z = t._source ?? t, dim = s.dimensions ?? {};
  return [(z.x + ((z.width ?? 1) * g) / 2 - (dim.sceneX ?? 0)) / m.pxNaKm + m.x0, (z.y + ((z.height ?? 1) * g) / 2 - (dim.sceneY ?? 0)) / m.pxNaKm + m.y0];
};
const jeDruzina = (t) => t?.name === "Skupina";
export function kdeJeDruzina() {
  const l = (game.scenes ?? []).filter((s) => mapaSceny(s)).flatMap((s) => { const t = s.tokens?.find(jeDruzina); return t ? [{ s, t }] : []; });
  const x = l.sort((a, b) => (b.s.getFlag(W, "aktualniKraj")?.cas ?? 0) - (a.s.getFlag(W, "aktualniKraj")?.cas ?? 0) || !!mapaSceny(b.s).kraj - !!mapaSceny(a.s).kraj)[0];
  return x ? stred(x.t, mapaSceny(x.s)) : null;
}
async function dohled() {
  const j = Figurky.denik();
  if (!j || !zapnuto("figurky") || !zapnuto("figurkyDohled")) return;
  const my = kdeJeDruzina();
  if (!my) return;
  const d = Figurky.data(), pred = cti(j, "figuryDohled", []), ted = [], nove = [];
  for (const f of d.figury) {
    if (f.dohled === false) continue;
    const p = poloha(f, denCasu(), Figurky.fronty());
    if (!p || (!p.jde && f.dohled === "cesta")) continue;
    const km = delka(my, p.bod), mez = f.dohledKm || DOHLED;
    // Setkání končí až o kus dál, ať se na hranici neozývá pořád dokola.
    if (km > (pred.includes(f.id) ? mez * 1.6 : mez)) continue;
    ted.push(f.id);
    if (!pred.includes(f.id)) nove.push({ f, km });
  }
  if (JSON.stringify(ted) === JSON.stringify(pred)) return;
  await j.setFlag(W, "figuryDohled", JSON.stringify(ted));
  if (!nove.length) return;
  await ChatMessage.create({
    whisper: ChatMessage.getWhisperRecipients("GM"),
    content: card({ kind: "auto", icon: "fa-binoculars", title: "Na dohled", sub: "Jen pro tebe", body: nove.map(({ f, km }) => `<p><strong>${esc(f.jmeno)}</strong>, ${km < 5 ? "přímo tady" : `asi ${Math.round(km)} km od družiny`}.${f.scena ? ` @UUID[${esc(f.scena)}]{Připravená scéna}` : ""}</p>`).join("") + "<p>Jestli se potkají, je na tobě.</p>" })
  });
}

/* --- Čas za cestu družiny (jen PJ, který figurkou pohnul) --- */
const kdeByla = new Map();
let cesta = null; // { km, dni|hod, puvod, konec }
const klicT = (t) => `${t.parent?.id}.${t.id}`;
function zapamatujDruzinu() {
  for (const s of game.scenes ?? []) { const m = mapaSceny(s); if (m) for (const t of s.tokens ?? []) if (jeDruzina(t)) kdeByla.set(klicT(t), stred(t, m)); }
}
/** 40 km = den cesty. Pod tři čtvrtě dne se počítají hodiny. */
export function casCesty(km, naDen = DEN_CESTY) {
  return km < naDen * 0.75 ? { hod: Math.max(1, Math.round(km / KM_ZA_HODINU)) } : { dni: Math.max(1, Math.round(km / naDen)) };
}
function pohybDruziny(t, zmeny, volby, userId) {
  if (!jeDruzina(t) || !("x" in zmeny || "y" in zmeny)) return;
  const m = mapaSceny(t.parent);
  if (!m) return;
  const od = kdeByla.get(klicT(t)), po = stred(t, m);
  kdeByla.set(klicT(t), po);
  brzy();
  if (!od || !game.user.isGM || userId !== game.user.id || !zapnuto("cestaDruziny")) return;
  const primo = delka(od, po);
  // Když PJ táhl přes více bodů, počítá se celá čára, ne vzdušná vzdálenost.
  const body = (t.movement?.passed?.waypoints ?? []).filter((b) => Number.isFinite(b?.x) && Number.isFinite(b?.y)).map((b) => stred({ parent: t.parent, x: b.x, y: b.y, width: t.width, height: t.height }, m));
  const pres = body.length ? delkaTrasy([od, ...body, po]) : primo;
  const km = pres >= primo && pres < primo * 4 ? pres : primo;
  if (volby?.isUndo) cesta = null;
  else {
    const puvod = cesta?.puvod ?? od;
    cesta = { puvod, km: (cesta?.km ?? 0) + km };
    // Vrácená figurka = žádná cesta.
    if (delka(puvod, po) < 1 || cesta.km < 2) cesta = null;
    else Object.assign(cesta, casCesty(cesta.km));
  }
  kresliListu();
}

/* ------------------------------------------------------------------ */
/* Kreslení nad mapou                                                   */
/* ------------------------------------------------------------------ */

// Vlastní jednoduché znaky, 24 × 24.
const TVARY = {
  vojsko: '<path d="M12 2.5 20 5.5V12c0 5-3.6 8-8 9.6C7.600 20 4 17 4 12V5.500Z"/><path class="r" d="M12 6v11M8 10h8"/>',
  stan: '<path d="M12 4 21.500 20H2.500Z"/><path class="r" d="M12 9 15.500 20h-7Z"/><path class="c" d="M12 4V1.500M12 1.700 16 3l-4 1.200"/>',
  vlajka: '<path class="c" d="M6 2.500V21.500"/><path d="M7 3.500h12l-3.500 4 3.500 4.500H7Z"/>',
  dum: '<path d="M3 11 12 4l9 7v9.500H3Z"/><path class="r" d="M10 20.500V14h4v6.500M7 14h.01M17 14h.01"/>',
  vlocka: '<path class="c" d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9.500 3.500 12 6l2.500-2.500M9.500 20.500 12 18l2.500 2.500M3.500 10.500l3.300-1-.8-3.300M20.500 13.500l-3.300 1 .8 3.300M20.500 10.500l-3.300-1 .8-3.300M3.500 13.500l3.300 1-.8 3.300"/>',
  plamen: '<path d="M12.500 1.500c.8 4.200 6.500 6.700 6.500 12.700a7 7 0 0 1-14 0c0-3 1.600-4.700 2.800-6.700.5 1.600 1.200 2.500 2.200 3C9.700 7 10.500 4 12.500 1.500Z"/><path class="r" d="M12 12c1.500 2 2.500 3 2.500 4.700a2.500 2.500 0 0 1-5 0C9.500 15 11 14 12 12Z"/>',
  most: '<path class="c" d="M2 10h20M4 10c0-4 16-4 16 0M4 10v5M20 10v5M12 7v3M2 19c2-1.500 3-1.500 5 0s3 1.500 5 0 3-1.500 5 0 3 1.500 5 0"/>',
  procesi: '<path d="M12 2.500c3.500 0 5 3 5 6.500 0 1.500 3 8 3 12H4c0-4 3-10.500 3-12 0-3.500 1.500-6.500 5-6.500Z"/><path class="r" d="M12 6c1.700 0 2.500 1.500 2.500 3.500S13.500 13 12 13s-2.500-1.500-2.500-3.500S10.300 6 12 6Z"/>',
  praporec: '<path class="c" d="M12 2v3M4 5h16"/><path d="M5.500 5.500h13V18L12 21.500 5.500 18Z"/>',
  mstitel: '<path d="M12 2.500c5 0 8 3.500 8 8 0 3-1.500 5-3.500 6v4h-9v-4C5.500 15.500 4 13.500 4 10.500c0-4.500 3-8 8-8Z"/><path class="r" d="M8.500 11h.01M15.500 11h.01M10.500 20v-2.500M13.500 20v-2.500M15 4l-4 8"/>',
  zvest: '<path d="M3 4h18v12.500H11L6.500 21v-4.500H3Z"/><path class="r" d="M7 8.500h10M7 12h7"/>'
};
const znak = (z) => `<svg class="rup-fig-znak" viewBox="0 0 24 24" aria-hidden="true">${TVARY[z] ?? TVARY.praporec}</svg>`;

let vrstva = null, lista = null, prvky = [], cary = null;
/** rezim: null | {typ:"vyber", id} | {typ:"cil", id} | {typ:"potvrd", id, navrh} */
let rezim = null;

const naMape = () => (typeof canvas !== "undefined" && canvas?.ready ? mapaSceny(canvas.scene) : null);
/** km → bod na obrazovce a zpátky, podle toho, jak je mapa právě posunutá. */
// Počítá se z posunu a zvětšení, ne z worldTransform: to se srovná až při dalším snímku a značky by se opožďovaly.
const nastav = () => { const { pivot: v, position: p, scale } = canvas.stage, a = scale.x, dim = canvas.scene.dimensions ?? {}; return { a, tx: p.x - v.x * a, ty: p.y - v.y * a, sx: dim.sceneX ?? 0, sy: dim.sceneY ?? 0, r: canvas.app?.view?.getBoundingClientRect?.() ?? { left: 0, top: 0 } }; };
const naObraz = (p, m, n = nastav()) => [((p[0] - m.x0) * m.pxNaKm + n.sx) * n.a + n.tx + n.r.left, ((p[1] - m.y0) * m.pxNaKm + n.sy) * n.a + n.ty + n.r.top];
const zObrazu = (x, y, m, n = nastav()) => [((x - n.r.left - n.tx) / n.a - n.sx) / m.pxNaKm + m.x0, ((y - n.r.top - n.ty) / n.a - n.sy) / m.pxNaKm + m.y0];

function zalozVrstvu() {
  if (vrstva?.isConnected) return;
  vrstva = document.createElement("div");
  vrstva.id = "rup-figurky";
  const hud = document.getElementById("hud");
  const z = hud ? getComputedStyle(hud).zIndex : "auto";
  if (z !== "auto") vrstva.style.zIndex = z;
  // Hned za ovládání figurek: nad mapou, ale pod lištami a okny.
  if (hud) hud.after(vrstva); else document.body.append(vrstva);
  vrstva.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    (canvas.app?.view ?? document.getElementById("board"))?.dispatchEvent(new WheelEvent("wheel", ev));
  }, { passive: false });
}
function uklid() {
  vrstva?.remove();
  vrstva = cary = null;
  prvky = [];
}

/** Znovu postaví, co je vidět. Hráč dostane jen zvěsti z vlajky mapy, k deníku PJ se u něj vůbec nesahá. */
function kresli() {
  const m = naMape();
  if (!m || !zapnuto("figurky")) { uklid(); if (rezim) { rezim = null; } return kresliListu(); }
  const veci = [];
  if (game.user.isGM && Figurky.denik()) {
    const d = Figurky.data(), l = Figurky.fronty(), den = denCasu();
    for (const f of d.figury) { const p = poloha(f, den, l); if (p) veci.push({ typ: "figurka", f, p, bod: p.bod }); }
  }
  if (zapnuto("figurkyZvesti")) for (const z of cti(canvas.scene, "rupZvesti", [])) if (Number.isFinite(z?.x) && Number.isFinite(z?.y)) veci.push({ typ: "zvest", z, bod: [z.x, z.y] });
  const w = canvas.scene.width / m.pxNaKm, h = canvas.scene.height / m.pxNaKm;
  const vidno = veci.filter(({ bod: [x, y] }) => x >= m.x0 && y >= m.y0 && x <= m.x0 + w && y <= m.y0 + h);
  if (rezim && !veci.some((v) => v.f?.id === rezim.id)) rezim = null;
  if (!vidno.length) { uklid(); return kresliListu(); }
  zalozVrstvu();
  vrstva.replaceChildren();
  cary = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  cary.classList.add("rup-fig-cary");
  vrstva.append(cary);
  prvky = vidno.map((v) => {
    const el = document.createElement(v.typ === "zvest" ? "div" : "button");
    if (v.typ === "zvest") {
      el.className = "rup-fig-zvest";
      el.innerHTML = `${znak("zvest")}<span>${esc(v.z.j)}<br><small>slyšeno ${esc(v.z.d)}</small></span>`;
    } else {
      el.type = "button";
      el.className = `rup-fig${rezim?.id === v.f.id ? " vybrana" : ""}`;
      el.dataset.id = v.f.id;
      el.innerHTML = `${znak(v.p.znak)}<span>${esc(v.f.jmeno)}</span>`;
      el.setAttribute("aria-label", `${v.f.jmeno}, ${v.p.stav}`);
      el.addEventListener("click", (ev) => { ev.stopPropagation(); if (rezim?.typ === "cil") return; rezim = rezim?.id === v.f.id ? null : { typ: "vyber", id: v.f.id }; kresli(); });
    }
    vrstva.append(el);
    return { ...v, el };
  });
  umisti();
  kresliListu();
}
/** Při posunu mapy se jen přesunou hotové prvky, nic se nepočítá ani nečte. */
function umisti() {
  const m = naMape();
  if (!vrstva || !m) return;
  const n = nastav(), obsazeno = [];
  for (const v of prvky) {
    const [x, y] = naObraz(v.bod, m, n);
    let dx = 0;
    if (v.typ === "figurka") { while (obsazeno.some(([a, b]) => Math.hypot(a - x - dx, b - y) < 30)) dx += 38; obsazeno.push([x + dx, y]); }
    v.el.style.transform = `translate(${Math.round(x + dx)}px, ${Math.round(y)}px) translate(-50%, ${v.typ === "zvest" ? "6px" : "-100%"})`;
  }
  const f = prvky.find((v) => v.f && v.f.id === rezim?.id);
  const t = rezim?.navrh?.trasa ?? f?.p.trasa;
  const b = t?.map((p) => naObraz(p, m, n).map((q) => Math.round(q)).join(",")).join(" ");
  cary.innerHTML = b ? `<polyline class="pod" points="${b}"/><polyline points="${b}"/>` : "";
}

/** Lišta dole: vybraná figurka a nabídka času za cestu družiny. */
function kresliListu() {
  const casti = [];
  if (rezim) {
    const d = Figurky.data(), f = d.figury.find((x) => x.id === rezim.id), p = f && Figurky.poloha(f.id);
    if (p) {
      const jm = `${znak(p.znak)}<strong>${esc(f.jmeno)}</strong>`;
      if (rezim.typ === "cil") casti.push(`<div>${jm}<span>Klikni na mapě, kam má jít.</span><button type="button" data-l="zrus">Zrušit</button></div>`);
      else if (rezim.typ === "potvrd") casti.push(`<div>${jm}<span>${esc(rezim.navrh.kam)}. ${esc(Figurky.popisNavrhu(rezim.navrh))}</span><button type="button" class="hlavni" data-l="potvrd">Potvrdit</button><button type="button" data-l="posli">Jiný cíl</button><button type="button" data-l="zrus">Zrušit</button></div>`);
      else casti.push(`<div>${jm}<span>${Figurky.popis(p, d)}</span><button type="button" class="hlavni" data-l="posli">Poslat</button>${p.jde && !p.pribeh ? '<button type="button" data-l="stop">Zastavit</button>' : ""}${zapnuto("figurkyZvesti") ? '<button type="button" data-l="zvest">Zvěst</button>' : ""}${f.ridi && !p.pribeh ? '<button type="button" data-l="zpet">Zpět k příběhu</button>' : ""}<button type="button" data-l="zrus" aria-label="Zavřít">✕</button></div>`);
    }
  }
  if (cesta && game.user.isGM && zapnuto("cestaDruziny")) {
    const kolik = cesta.dni ? dny(cesta.dni) : hodiny(cesta.hod);
    casti.push(`<div class="druzina"><strong>Družina</strong><span>${Math.round(cesta.km)} km, asi ${kolik}. Posunout čas?</span><button type="button" data-l="min" aria-label="Méně">−</button><button type="button" data-l="vic" aria-label="Více">+</button><button type="button" class="hlavni" data-l="cas">Posunout o ${kolik}</button><button type="button" data-l="necas">Ne</button></div>`);
  }
  if (!casti.length) { lista?.remove(); lista = null; return; }
  if (!lista?.isConnected) {
    lista = document.createElement("div");
    lista.id = "rup-figurky-lista";
    lista.addEventListener("click", (ev) => { const b = ev.target.closest("[data-l]"); if (b && !b.disabled) klik(b.dataset.l, b).catch((e) => { console.error(MOD, e); ui.notifications.error(`Nepovedlo se: ${e.message}`); }); });
    document.body.append(lista);
  }
  lista.innerHTML = casti.join("");
}
async function klik(co, b) {
  const id = rezim?.id;
  if (co === "zrus") { rezim = null; return kresli(); }
  if (co === "min" || co === "vic") { const k = cesta.dni ? "dni" : "hod"; cesta[k] = Math.max(1, cesta[k] + (co === "vic" ? 1 : -1)); return kresliListu(); }
  if (co === "necas") { cesta = null; return kresliListu(); }
  b.disabled = true; // dvojklik neposune čas dvakrát
  if (co === "cas") { const c = cesta; cesta = null; kresliListu(); return D.advance(c.dni ? c.dni * spd() : c.hod * 3600); }
  if (co === "posli") { if (rezim.typ === "potvrd" || (await Figurky.smi(id))) rezim = { typ: "cil", id }; return kresli(); }
  if (co === "potvrd") { const n = rezim.navrh; rezim = { typ: "vyber", id }; return Figurky.posli(id, n.trasa.at(-1), n.kam, { ptat: false }); }
  if (co === "stop") await Figurky.zastav(id);
  if (co === "zpet") await Figurky.zpet(id);
  if (co === "zvest") await Figurky.zvestOkno(id);
  kresli();
}

/* --- Výběr cíle na mapě: levé tlačítko patří nám, tažení pravým dál posouvá mapu --- */
let stisk = null;
const jeMapa = (t) => t && (t === canvas.app?.view || t.id === "board");
function naStisk(ev) {
  if (rezim?.typ !== "cil" || !naMape() || ev.button !== 0 || !jeMapa(ev.target)) return;
  ev.stopImmediatePropagation();
  ev.preventDefault();
  if (ev.type === "pointerdown") stisk = [ev.clientX, ev.clientY];
  else if (ev.type === "pointerup" && stisk) {
    const blizko = Math.hypot(ev.clientX - stisk[0], ev.clientY - stisk[1]) < 8;
    stisk = null;
    if (blizko) vyberCil(ev.clientX, ev.clientY);
  }
}
function vyberCil(x, y) {
  const m = naMape(), n = nastav();
  let bod = zObrazu(x, y, m, n), jmeno = "";
  const mesto = Figurky.blizko(bod);
  if (mesto) { const [a, b] = naObraz(mesto.bod, m, n); if (Math.hypot(a - x, b - y) < 28) [bod, jmeno] = [mesto.bod, mesto.jmeno]; }
  const navrh = Figurky.navrh(rezim.id, bod, jmeno);
  if (!navrh || navrh.km < 1) return ui.notifications.info("Tam už stojí. Vyber jiné místo.");
  rezim = { typ: "potvrd", id: rezim.id, navrh };
  kresli();
}

/* ------------------------------------------------------------------ */
/* Napojení                                                             */
/* ------------------------------------------------------------------ */

export function initFigurky(deps) {
  D = deps;
  const kdyz = (fn) => (panel, el) => (zapnuto("figurky") ? fn(el.dataset.arg) : ui.notifications.warn("Figurky jsou vypnuté."));
  pridej("svet", "figurky", () => Figurky.seznam(), 20);
  pridej("novyDen", "figurky", (x) => Figurky.novyDen(x), 60);
  naAkci("figPosli", kdyz((id) => Figurky.posliOkno(id)));
  naAkci("figPostav", kdyz((id) => Figurky.postavOkno(id)));
  naAkci("figStop", kdyz((id) => Figurky.zastav(id)));
  naAkci("figZpet", kdyz((id) => Figurky.zpet(id)));
  naAkci("figPryc", kdyz((id) => Figurky.sundej(id)));
  naAkci("figZvest", kdyz((id) => Figurky.zvestOkno(id)));
  naAkci("figTicho", kdyz((id) => Figurky.stahniZvest(id)));
  CARD_ACTIONS.figZvest = (id) => (zapnuto("figurky") && zapnuto("figurkyZvesti") ? Figurky.zvestOkno(id) : ui.notifications.warn("Zvěsti jsou vypnuté."));

  Hooks.on("canvasReady", () => { zapamatujDruzinu(); kresli(); if (game.user.isGM) brzy(); });
  Hooks.on("canvasTearDown", () => { rezim = null; uklid(); kresliListu(); });
  Hooks.on("canvasPan", umisti);
  Hooks.on("updateWorldTime", () => { if (game.user.isGM) brzy(); });
  Hooks.on("updateJournalEntry", (j, zmeny) => {
    if (!game.user.isGM || ![ROLE, "fronts"].includes(j.getFlag(W, "rupRole"))) return;
    // Náš vlastní zápis dohledu nic nemění na mapě.
    const f = zmeny?.flags?.[W];
    if (f && Object.keys(f).length === 1 && "figuryDohled" in f) return;
    brzy();
    const p = D.PJPanel?.instance;
    if (p?.rendered && !p.busy && p.tab === "frakce") p.render();
  });
  Hooks.on("updateScene", (s, zmeny) => { if (canvas?.scene?.id === s.id && zmeny?.flags?.[W] && Object.keys(zmeny.flags[W]).some((k) => k.includes("rupZvesti") || k.includes("rupMapa"))) kresli(); });
  Hooks.on("updateToken", pohybDruziny);
  Hooks.on("createToken", (t) => { const m = jeDruzina(t) && mapaSceny(t.parent); if (m) { kdeByla.set(klicT(t), stred(t, m)); if (game.user.isGM) brzy(); } });
  for (const h of ["updateSetting", "createSetting"]) Hooks.on(h, (s) => { if (s.key === `${MOD}.funkce`) { kresli(); if (game.user.isGM) brzy(); } });
  Hooks.once("ready", () => {
    zapamatujDruzinu();
    kresli();
    if (!game.user.isGM) return;
    brzy();
    for (const t of ["pointerdown", "pointerup", "click", "mousedown", "mouseup"]) window.addEventListener(t, naStisk, true);
    window.addEventListener("resize", () => setTimeout(umisti, 150));
    window.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || !rezim || !naMape()) return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
      rezim = null;
      kresli();
    }, true);
  });
}
