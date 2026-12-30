// Říše upíra – místa v PJ panelu, kam si ostatní soubory přidávají svůj obsah, tlačítka a zprávy mezi počítači.
// Chyba v jedné novince nikdy nesmí shodit celou záložku, proto se každá spouští zvlášť.
import { zapnuto } from "./funkce.js";

const MOD = "rise-upira-pj";
const mista = {};
const akce = {};
const zpravy = {};

/**
 * Přidá obsah na místo v panelu nebo na kartu.
 * misto: "sezeni" (nahoře pod hlavním tlačítkem), "sezeniDole" (nad Dořešit), "druzina" (pod postavami), "postava" (kartička hrdiny, dostane actor),
 *        "boj" (nahoře v Nástroje › Boj), "nastroje" (dole v Nástrojích), "svet" (Frakce › Svět), "novyDen", "zacatek", "konec", "ceka"
 * id: vypínač z funkce.js. fn: vrací html (nebo Promise), u "novyDen" a "ceka" viz ZÁVISLOSTI.md.
 */
export function pridej(misto, id, fn, poradi = 50) {
  (mista[misto] ??= []).push({ id, fn, poradi });
  mista[misto].sort((a, b) => a.poradi - b.poradi);
}
/** Všechny neprázdné výsledky z jednoho místa. */
export async function sesbirej(misto, ...co) {
  const out = [];
  for (const m of mista[misto] ?? []) {
    if (!zapnuto(m.id)) continue;
    try {
      const x = await m.fn(...co);
      if (x) out.push(x);
    } catch (e) {
      console.error(MOD, `Novinka ${m.id} (${misto}) se nepovedla:`, e);
    }
  }
  return out;
}
/** Jen část místa podle pořadí: od (včetně) do (bez). */
export async function htmlOdDo(misto, od, po, ...co) {
  const vse = mista[misto] ?? [];
  const klic = `${misto}:${od}`;
  mista[klic] = vse.filter((m) => m.poradi >= od && m.poradi < po);
  return html(klic, ...co);
}
/** Karta do chatu: spojí html a tlačítka ze všech novinek na jednom místě. */
export async function doKarty(misto, ...co) {
  const casti = (await sesbirej(misto, ...co)).map((x) => (typeof x === "string" ? { html: x } : x));
  return { html: casti.map((x) => x.html ?? "").join(""), buttons: casti.flatMap((x) => x.buttons ?? []) };
}
export const html = async (misto, ...co) => (await sesbirej(misto, ...co)).join("");

/** Tlačítko v panelu: <button type="button" data-action="misto" data-do="nazev" data-arg="…">. fn(panel, tlacitko); panel se pak překreslí, když nevrátí false. */
export function naAkci(nazev, fn) {
  akce[nazev] = fn;
}
export async function spustAkci(panel, el) {
  const fn = akce[el.dataset.do];
  if (!fn) return ui.notifications.warn("Tohle tlačítko už není k dispozici.");
  if ((await fn(panel, el)) !== false && panel.rendered) await panel.render();
}

/**
 * Zpráva mezi počítači. fn(msg, odesilatel) dostane ověřeného uživatele, kterého doplnilo Foundry.
 * kdo: "pj" = zpracuje jen hlavní PJ (žádosti hráčů), "vsichni" = každý, ale jen když ji poslal PJ (pokyny hráčům).
 */
export function naZpravu(typ, fn, kdo = "pj") {
  zpravy[typ] = { fn, kdo };
}
export function posli(typ, data = {}) {
  game.socket.emit(`module.${MOD}`, { ...data, type: typ });
}
export async function prijmi(msg, odesilatel) {
  const z = zpravy[msg?.type];
  const user = game.users.get(odesilatel);
  if (!z || !user) return;
  if (z.kdo === "pj" ? !game.users.activeGM?.isSelf : !user.isGM) return;
  try {
    await z.fn(msg, user);
  } catch (e) {
    console.error(MOD, `Zpráva ${msg.type} se nezpracovala:`, e);
  }
}
