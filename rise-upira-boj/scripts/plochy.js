/** To, co plochy samotné neumí: zranění za pohyb v trnech, odtlačení větrem a docházející šípy v Kordonu. */
import { ID, zapnuto, doc, pole, jsemPJ, najdi, bezpecne, pozadej, naPraci, smiZa } from "./spolecne.js";

export const predmetPlochy = oblast => { const i = oblast.getFlag?.("dnd5e", "item"); return najdi(typeof i === "string" ? i : i?.uuid) ?? najdi(oblast.getFlag?.("dnd5e", "activity"))?.item ?? null; };

/** Kolik polí uvnitř oblasti figurka prošla. Šikmé pole se počítá jako jedno, vyjít ven nebolí. */
export function poliUvnitr(oblast, token, body) {
  const cesta = token.getCompleteMovementPath(body);
  return cesta.slice(1).filter(b => !["displace", "blink"].includes(b.action) && token.testInsideRegion(oblast, b)).length;
}

async function pohyb(token, movement) {
  if (!jsemPJ() || !zapnuto("plochy") || !token.actor || !(movement?.passed?.waypoints?.length)) return;
  if (["displace", "blink"].includes(movement.passed.waypoints.at(-1)?.action)) return;
  for (const oblast of token.parent.regions) {
    const item = predmetPlochy(oblast), f = item?.getFlag(ID, "pohyb");
    if (!f) continue;
    const metru = poliUvnitr(oblast, token, [movement.origin, ...movement.passed.waypoints]) * token.parent.grid.distance;
    const kolikrat = Math.floor(metru / f.za + 0.01);
    if (kolikrat < 1) continue;
    const [n, k] = f.kostky.split("d").map(Number);
    const hod = await new CONFIG.Dice.DamageRoll(`${n * kolikrat}d${k}`, {}, { type: f.typ }).evaluate();
    const figurka = token.object;
    if (!figurka) return;
    const delka = (kolikrat * f.za).toLocaleString("cs");
    new MidiQOL.DamageOnlyWorkflow(item.actor, item.actor?.getActiveTokens?.()[0] ?? figurka, hod.total, f.typ, [figurka], hod, { flavor: `${item.name}: ${delka} m v trnech`, itemCardId: "new", itemData: item.toObject() });
  }
}

/** Neúspěch proti větru: odletí od kouzelníka. */
async function odtlac(w) {
  const o = w?.item?.getFlag?.(ID, "odtlac");
  if (!o || !zapnuto("plochy") || w.aborted) return;
  const zdroj = doc(w.token) ?? doc(w.actor?.getActiveTokens?.()[0]);
  if (!zdroj) return;
  const bod = zdroj.object?.center ?? zdroj.getCenterPoint();
  for (const t of pole(w.failedSaves).map(doc)) if (t.uuid !== zdroj.uuid) await MidiQOL.moveTokenAwayFromPoint(t, o, bod, { animate: true });
}

/** Kordon: po každém šípu ubude jeden, s posledním plocha zmizí. */
async function sipVyletel(w) {
  const f = w?.item?.getFlag?.(ID, "naboje");
  if (!f || !zapnuto("plochy") || w.aborted || w.activity?.midiProperties?.identifier !== "zasah") return;
  pozadej("naboj", { item: w.item.uuid, uroven: Number(w.castData?.castLevel) || Number(w.item.system.level) || f.od });
}
naPraci("naboj", async ({ item, uroven }, user) => {
  const p = najdi(item), f = p?.getFlag?.(ID, "naboje");
  if (!f || !smiZa(user, p.actor)) return;
  for (const scena of game.scenes) for (const oblast of scena.regions) {
    if (predmetPlochy(oblast)?.uuid !== p.uuid) continue;
    const bylo = oblast.getFlag(ID, "zbyva") ?? f.zaklad + f.navic * Math.max(0, uroven - f.od);
    if (bylo <= 1) await oblast.delete();
    else await oblast.setFlag(ID, "zbyva", bylo - 1);
    return;
  }
});

/** Pavučina a Kordon: kdo byl uvnitř už při seslání, toho seslání nezasáhne, jen vstup nebo tah. */
function bezZasahuPriSeslani(chovani) {
  if (chovani.type === "midi-qol.regionActivity" && predmetPlochy(chovani.parent)?.getFlag(ID, "azVstupem")) chovani.updateSource({ "system.activationEntry": false });
}

/** Poslední olej nebo ježci: karta zůstane s 0 kusy, dokud plocha trvá, protože zranění počítá z ní. */
function posledniKus(activity, _volby, _zprava, zmeny) {
  const item = activity?.item;
  if (!zapnuto("plochy") || !item?.getFlag?.(ID, "plochaZVeci") || !activity.target?.template?.type || !zmeny?.delete?.includes(item.id)) return;
  zmeny.delete = zmeny.delete.filter(id => id !== item.id);
  zmeny.item.push({ _id: item.id, "system.quantity": 0, "system.uses.spent": 0 });
}
async function uklidPrazdne(oblast) {
  if (!jsemPJ()) return;
  const item = predmetPlochy(oblast);
  if (!item?.getFlag(ID, "plochaZVeci") || Number(item.system.quantity) > 0) return;
  if (game.scenes.some(s => s.regions.some(r => r.id !== oblast.id && predmetPlochy(r)?.uuid === item.uuid))) return;
  await item.delete();
}

/** Konec tahu jednoho a začátek tahu druhého běží naráz a Midi by zranění poslalo sousedovi. Proto jdou zásahy z ploch po jednom. */
function poJednom() {
  const druh = CONFIG.RegionBehavior.dataModels["midi-qol.regionActivity"], puvodni = druh?._executeTriggerActivity;
  if (typeof puvodni !== "function" || druh[ID]) return;
  let fronta = Promise.resolve();
  druh._executeTriggerActivity = function (udaje) {
    const tento = fronta.then(() => puvodni.call(this, udaje));
    fronta = tento.catch(() => {});
    return tento;
  };
  druh[ID] = true;
}

export function initPlochy() {
  try { poJednom(); } catch (e) { console.error(`${ID} |`, e); }
  Hooks.on("dnd5e.activityConsumption", (...a) => { try { posledniKus(...a); } catch (e) { console.error(`${ID} |`, e); } });
  Hooks.on("deleteRegion", bezpecne(uklidPrazdne));
  Hooks.on("preCreateRegionBehavior", chovani => { try { bezZasahuPriSeslani(chovani); } catch (e) { console.error(`${ID} |`, e); } });
  Hooks.on("moveToken", bezpecne(pohyb));
  Hooks.on("midi-qol.RollComplete", bezpecne(odtlac));
  Hooks.on("midi-qol.RollComplete", bezpecne(sipVyletel));
}
export const _zkouska = { pohyb, odtlac, sipVyletel };
