// Říše upíra – „Zatímco jste byli pryč“: po skoku v čase složí z toho, co hra už ví, krátký text k přečtení nahlas.
// Žádný příběh tu není. Věty jsou v datech PJ (kalendář: pole „nahlas“, karavany, trh, vesnice, zvěsti) a každá projde kontrolou skrytých jmen.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { cisloDne } from "./svet.js";
import { Karavany } from "./karavany.js";
import { Data, trhZacal, cisloDneOd, datum, textDne } from "./obchodnik.js";
import { Figurky } from "./figurky.js";
import { Vesnice } from "./vesnice.js";

const W = "world";
const ID = "mezitim";
export const OD_DNI = 2;
export const NEJVYS_VET = 5;
const MESICE = ["ledna", "února", "března", "dubna", "května", "června", "července", "srpna", "září", "října", "listopadu", "prosince"];
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
let D;

const SLOVY = ["", "", "dva", "tři", "čtyři", "pět", "šest", "sedm", "osm", "devět", "deset", "jedenáct", "dvanáct", "třináct"];
const kolik = (n) => {
  const x = n < 14 ? n : Math.round(n / 7), cim = n < 14 ? ["dny", "dní"] : ["týdny", "týdnů"];
  return `${x < 5 ? "Uplynuly" : "Uplynulo"} ${n < 14 ? "" : "asi "}${SLOVY[x] ?? x} ${cim[x < 5 ? 0 : 1]}.`;
};
const tecka = (s) => { const t = String(s ?? "").trim(); return !t || /[.!?…“]$/.test(t) ? t : `${t}.`; };
/** Jedna chybějící část (vypnutý modul, chybný zápis) nesmí shodit celý text. */
const zkus = (fn) => { try { return fn() ?? []; } catch (e) { console.error("rise-upira-pj", "Zatímco jste byli pryč:", e); return []; } };

export const Mezitim = {
  /** Od kdy hráči nic neslyšeli. Bez záznamu nebo po vrácení času = teď, takže se nic nenabízí. */
  od() {
    const t = Number(D.Svet.denik()?.getFlag(W, "mezitimOd"));
    return Number.isFinite(t) && t <= game.time.worldTime ? t : game.time.worldTime;
  },
  async oznac(t = game.time.worldTime) {
    await D.Svet.denik()?.setFlag(W, "mezitimOd", t);
  },
  dni: (od, po) => cisloDneOd(po) - cisloDneOd(od),

  /** Všechny věty mezi dvěma časy: { den, text, vaha, druh }. Nic neukládá, dvojí dotaz dá totéž. */
  vety(od, po) {
    const kal = zkus(() => D.Svet.mezi(od, po));
    const dnyKalendare = new Set(kal.filter((x) => x.nahlas).map((x) => cisloDne(x.den)));
    const l = kal.filter((x) => x.nahlas).map((x) => ({ den: cisloDne(x.den), text: x.nahlas, vaha: 3, druh: "kalendar" }));
    if (zapnuto("vesnice")) for (const v of zkus(() => Vesnice.zacaly(od, po))) if (v.veta && !dnyKalendare.has(v.den)) l.push({ den: v.den, text: v.veta, vaha: 2, druh: "vesnice" });
    if (zapnuto("karavany")) for (const { k, v } of zkus(() => Karavany.zmeny(od, po).prijeli)) if (k.veta) l.push({ den: datum(po), text: k.veta, vaha: 2, druh: "karavana", od: v.od });
    if (zapnuto("trh")) for (const x of zkus(() => trhZacal(od, po, Data.cti().trh))) if (x.veta) l.push({ den: cisloDne(x.od), text: `Obchodníci říkají: „${x.veta}“`, vaha: 1, druh: "trh" });
    if (zapnuto("figurky")) for (const x of zkus(() => Figurky.prichody(cisloDneOd(od), cisloDneOd(po)))) if (x.zvest && !x.tise) l.push({ den: datum(x.den * D.secondsPerDay()), text: x.zvest, vaha: 2, druh: "zvest" });
    return l;
  },
  /** { text, tajne } – text k přečtení a věty, které by prozradily skryté jméno (ty zůstanou jen PJ). */
  sestav(od, po) {
    const dni = this.dni(od, po);
    if (dni < OD_DNI) return null;
    const tajne = [], videt = [], druhy = new Map();
    for (const v of this.vety(od, po).sort((a, b) => b.vaha - a.vaha || b.den - a.den)) {
      const jmeno = D.Svet.prozrazuje(v.text);
      if (jmeno) { tajne.push({ ...v, jmeno }); continue; }
      // Ceny a karavany stačí jednou, jinak by z odstavce byl výčet.
      const max = ["trh", "karavana"].includes(v.druh) ? 1 : NEJVYS_VET;
      if ((druhy.get(v.druh) ?? 0) >= max || videt.length >= NEJVYS_VET || videt.some((x) => x.text === v.text)) continue;
      druhy.set(v.druh, (druhy.get(v.druh) ?? 0) + 1);
      videt.push(v);
    }
    const c = game.time.calendar.timeToComponents(po);
    const uvod = `${kolik(dni)} Je ${c.dayOfMonth + 1}. ${MESICE[c.month] ?? ""}`.trim() + ".";
    const zbytek = videt.sort((a, b) => a.den - b.den).map((v) => tecka(v.text));
    return { dni, text: [uvod, ...(zbytek.length ? zbytek : ["Svět šel dál a nikomu to neřekl."])].join(" "), tajne };
  },
  html(x) {
    return `<h4>Přečti nahlas</h4><blockquote class="rup-mezitim">${esc(x.text)}</blockquote>${x.tajne.length ? `<details><summary>Nečti, tohle hráči ještě nevědí (${x.tajne.length})</summary><ul>${x.tajne.map((t) => `<li>${esc(t.text)} <em>(neznají: ${esc(t.jmeno)})</em></li>`).join("")}</ul></details>` : ""}`;
  },
  karta(od, po) {
    if (!D.Svet.denik()) return "";
    const x = this.sestav(od, po);
    return x ? { html: this.html(x), buttons: [{ label: "Dát to i hráčům do kroniky", icon: "fa-book-open", action: "mezOkno", arg: `${od}|${po}` }] } : "";
  },

  /** Okno s textem, který jde před odesláním přepsat. */
  async okno(od, po) {
    const x = this.sestav(od, po);
    if (!x) return ui.notifications.info("Od minula neuplynulo dost dní."), false;
    const r = await foundry.applications.api.DialogV2.wait({
      window: { title: "Zatímco jste byli pryč", icon: "fa-solid fa-book-open" },
      position: { width: 480 },
      content: `${this.html({ ...x, text: "" }).replace(/<h4>.*?<\/blockquote>/, "")}<label>Přečti nahlas, klidně to přepiš <textarea name="text" rows="8" maxlength="1500">${esc(x.text)}</textarea></label>`,
      buttons: [
        { action: "ano", label: "Dát hráčům do kroniky", icon: "fa-solid fa-book-open", default: true, callback: (_e, b) => ({ text: b.form.elements.text.value }) },
        { action: "precteno", label: "Jen jsem to přečetl", icon: "fa-solid fa-check", callback: () => ({ text: "" }) },
        { action: "ne", label: "Zavřít", callback: () => null }
      ],
      rejectClose: false
    });
    if (!r || typeof r.text !== "string") return false;
    if (r.text.trim()) return this.posli(r.text.trim(), po);
    await this.oznac(po);
    return true;
  },
  async posli(text, po) {
    const jmeno = D.Svet.prozrazuje(text);
    if (jmeno) return ui.notifications.warn(`Tohle by hráčům prozradilo jméno, které neznají: ${jmeno}. Přepiš větu.`), false;
    const den = textDne(cisloDneOd(po));
    const j = await D.ensureJournal("kronika", "Kronika: co se mezitím stalo", [], 2);
    await D.setPage(j, den, `<h1>${esc(den)}</h1><p>${esc(text).replace(/\n+/g, "</p><p>")}</p>`);
    await ChatMessage.create({ content: card({ kind: "info", icon: "fa-book-open", title: "Zatímco jste byli pryč", sub: esc(den), body: `<p>${esc(text).replace(/\n+/g, "</p><p>")}</p>` }) });
    await this.oznac(po);
    return true;
  }
};

export function initMezitim(deps) {
  D = deps;
  pridej("novyDen", ID, ({ od, po }) => Mezitim.karta(od, po), 5);
  pridej("zacatek", ID, () => Mezitim.karta(Mezitim.od(), game.time.worldTime), 5);
  // Konec sezení: odtud se počítá, co hráči ještě neslyšeli.
  pridej("konec", ID, async () => { await Mezitim.oznac(); return ""; }, 5);
  pridej("ceka", ID, () => {
    const n = D.Svet.denik() ? Mezitim.dni(Mezitim.od(), game.time.worldTime) : 0;
    return n >= OD_DNI ? [{ text: `Zatímco jste byli pryč (${n} dní)`, icon: "fa-book-open", do: "mezOkno" }] : null;
  }, 20);
  naAkci("mezOkno", () => Mezitim.okno(Mezitim.od(), game.time.worldTime));
  CARD_ACTIONS.mezOkno = (arg) => { const [od, po] = String(arg).split("|").map(Number); return Mezitim.okno(od, po); };
}
