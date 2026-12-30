/** Skrytá bytost „Pasti“ a její karty. Z nich jde hod, zranění i stav přes Midi. */
import { ID, DRUHY } from "./spolecne.js";
import { VERZE, predmet, idCinnosti } from "./knihovna.js";

const ZNACKA = "bytost";
export const bytost = () => game.actors.find(a => a.getFlag(ID, ZNACKA));

let zaklada = null;
/** Najde bytost, případně ji založí, a doplní karty, které chybí nebo jsou ze starší verze. */
export async function pripravBytost() {
  return zaklada ??= (async () => {
    try {
      let a = bytost();
      a ??= await Actor.implementation.create({
        name: "Pasti", type: "npc", img: "icons/environment/traps/trap-jaw-steel.webp", ownership: { default: 0 },
        prototypeToken: { name: "Past", disposition: -1, displayName: 0 }, system: { attributes: { hp: { value: 1, max: 1 } } }, flags: { [ID]: { [ZNACKA]: true } }
      });
      const chybi = [], stare = [];
      for (const klic of Object.keys(DRUHY)) {
        const i = a.items.get(predmet(klic)._id);
        if (!i) chybi.push(klic);
        else if ((i.getFlag(ID, "verze") ?? 0) < VERZE && !i.getFlag(ID, "upraveno")) { stare.push(i.id); chybi.push(klic); }
      }
      if (stare.length) await a.deleteEmbeddedDocuments("Item", stare);
      if (chybi.length) await a.createEmbeddedDocuments("Item", chybi.map(k => predmet(k)), { keepId: true, keepEmbeddedIds: true });
      return a;
    } finally { zaklada = null; }
  })();
}
/** Karta s vlastními čísly pro jednu past z příběhu. */
export async function vlastniKarta(klic, druh, uprava) {
  const a = await pripravBytost(), data = predmet(druh, uprava, klic);
  if (a.items.get(data._id)) await a.deleteEmbeddedDocuments("Item", [data._id]);
  await a.createEmbeddedDocuments("Item", [data], { keepId: true, keepEmbeddedIds: true });
  return klic;
}
export function cinnostPasti(p, co = "z") {
  const klic = p.system.karta || p.system.druh, i = bytost()?.items.find(x => x.getFlag(ID, "karta") === klic);
  return i?.system.activities?.get(idCinnosti(klic, co)) ?? null;
}
