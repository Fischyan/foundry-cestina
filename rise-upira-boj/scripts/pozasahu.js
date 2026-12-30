/**
 * Údery, které se sesílají hned po zásahu (Polapující úder, Krupobití trnů, Úder zloby…).
 * Klikne na ně hráč dřív, než zasáhl: úder se jen připraví a nic nestojí. Spustí se sám s prvním zásahem.
 * Klikne po zásahu: míří na toho, koho právě zasáhl. Běží u toho, kdo útočí.
 */
import { ID, zapnuto, doc, pole, zivoty, bezpecne, najdi } from "./spolecne.js";

const zasahy = new Map(); // postava -> { cil, tah, kriticky, druh }
const tah = () => (game.combat?.started ? `${game.combat.id}/${game.combat.round}/${game.combat.turn}` : `c${Math.floor(game.time.worldTime / 6)}`);
const udaj = item => item?.getFlag?.(ID, "poZasahu") ?? null;
const pripravene = actor => pole(actor?.effects).filter(u => u.getFlag(ID, "druh") === "pripraveno");

/** Čím se útočilo: "blizko", "dalka", nebo null, když to nebyla zbraň ani úder beze zbraně. */
export function druhUtoku(w) {
  if (w?.item?.type !== "weapon" || !w.attackRoll) return null;
  const mod = w.attackRoll.options?.attackMode ?? "";
  if (/thrown/.test(mod)) return "dalka";
  return (w.activity?.actionType ?? "mwak") === "rwak" ? "dalka" : "blizko";
}
const sedi = (f, druh) => f.cim === "zbran" || f.cim === druh;

function cileOkolo(cil, metru) {
  const objekt = doc(cil)?.object ?? cil;
  const okolo = MidiQOL.findNearby(null, objekt, metru, { includeIncapacitated: true }) ?? [];
  return [doc(cil).uuid, ...okolo.map(doc).filter(t => zivoty(t.actor) > 0).map(t => t.uuid)];
}
const hlavniCinnost = item => pole(item.system.activities.values?.() ?? item.system.activities).map(a => (Array.isArray(a) ? a[1] : a)).find(a => !a.midiProperties?.automationOnly && a.canUse !== false);

export function volnePozice(actor, uroven) {
  return Object.values(actor.system.spells ?? {}).filter(s => (Number(s.value) || 0) > 0 && (Number(s.level) || 0) >= uroven);
}
function muze(item) {
  if (item.system.uses?.max && Number(item.system.uses.value) > 0) return true;
  return volnePozice(item.actor, Number(item.system.level) || 1).length > 0;
}

async function spust(item, cil) {
  const f = udaj(item), a = hlavniCinnost(item);
  const token = doc(najdi(cil));
  if (!f || !a || !token) return;
  const targetUuids = f.okoli ? cileOkolo(token, f.okoli) : [token.uuid];
  // Na výběr pozice se hra zeptá jen tehdy, když je z čeho vybírat.
  const vybirat = new Set(volnePozice(item.actor, Number(item.system.level) || 1).map(s => s.level)).size > 1;
  return MidiQOL.completeActivityUse(a, { midiOptions: { targetUuids, ignoreUserTargets: true, rubPoZasahu: true, workflowOptions: { targetConfirmation: "none" } } }, vybirat ? {} : { configure: false }, {});
}

async function priprav(item) {
  const actor = item.actor;
  const stare = pripravene(actor), stejny = stare.some(u => u.getFlag(ID, "item") === item.id);
  if (stare.length) await actor.deleteEmbeddedDocuments("ActiveEffect", stare.map(u => u.id));
  if (stejny) return void ui.notifications.info(`${item.name} už připravený není.`);
  const cim = { zbran: "zbraní", blizko: "zbraní na blízko", dalka: "zbraní na dálku" }[udaj(item).cim];
  await actor.createEmbeddedDocuments("ActiveEffect", [{
    name: `Připraveno: ${item.name}`, img: item.img, type: "base", origin: item.uuid, transfer: false, disabled: false,
    description: `<p>Spustí se samo, až zasáhneš ${cim}. Pozice i bonusová akce se utratí až potom. Druhým kliknutím na kouzlo to zrušíš.</p>`,
    duration: { value: 60, units: "seconds", expiry: null }, system: { changes: [] }, flags: { [ID]: { druh: "pripraveno", item: item.id }, dae: { stackable: "noneName" } }
  }]);
  ui.notifications.info(`${item.name} je připravený. Spustí se sám, až zasáhneš ${cim}. Zatím nic nestojí.`);
}

/** Zastaví seslání dřív, než cokoli stojí, a pošle ho správným směrem. */
function predSeslanim({ activity, config }) {
  if (!zapnuto("poZasahu")) return;
  const item = activity?.item, f = udaj(item);
  if (!f || activity.midiProperties?.automationOnly || config?.midiOptions?.rubPoZasahu) return;
  const vlastni = item.actor?.items?.get(item.id) ?? item; // Midi pracuje s kopií
  const posledni = zasahy.get(vlastni.actor.uuid), cil = posledni && posledni.tah === tah() && sedi(f, posledni.druh) ? doc(najdi(posledni.cil)) : null;
  const dal = cil && zivoty(cil.actor) > 0 ? () => spust(vlastni, cil.uuid) : () => priprav(vlastni);
  setTimeout(() => bezpecne(dal)(), 0);
  return false;
}

async function poUtoku(w) {
  if (!zapnuto("poZasahu") || w?.aborted || !w?.actor?.isOwner) return;
  const druh = druhUtoku(w), cil = pole(w.hitTargets).map(doc)[0];
  if (!druh || !cil?.actor) return;
  const actor = game.actors.get(w.actor.id) && !w.actor.isToken ? game.actors.get(w.actor.id) : w.actor;
  zasahy.set(actor.uuid, { cil: cil.uuid, tah: tah(), druh });
  const ceka = pripravene(actor)[0], item = actor.items.get(ceka?.getFlag(ID, "item"));
  if (ceka && !item) return void ceka.delete();
  if (item && sedi(udaj(item) ?? {}, druh)) {
    if (!(zivoty(cil.actor) > 0) && !udaj(item).okoli) return; // cíl padl, úder počká na dalšího
    await ceka.delete();
    if (!muze(item)) return void ui.notifications.warn(`${item.name}: nemáš volnou pozici kouzel.`);
    setTimeout(() => bezpecne(spust)(item, cil.uuid), 50); // napřed ať doběhne útok
    return;
  }
  if (actor.type !== "character" || !(zivoty(cil.actor) > 0) || MidiQOL.hasUsedBonusAction?.(actor)) return;
  for (const p of actor.items) {
    const f = udaj(p);
    if (!f || !sedi(f, druh) || !muze(p) || (p.system.method === "spell" && p.system.prepared === 0)) continue;
    const a = hlavniCinnost(p);
    if (a) await MidiQOL.addFollowUp(w, a, { label: p.name, targets: [cil] });
  }
}

/** Kdo uspěl hned při seslání, na toho kouzlo nepůsobí a soustředění už nemá co držet. */
async function konecPriUspechu(w) {
  if (!w?.item?.getFlag?.(ID, "konciUspechem") || w.activity?.midiProperties?.automationOnly || !w.actor?.isOwner || w.aborted) return;
  if (!pole(w.targets).length || pole(w.failedSaves).length) return;
  const s = [...(w.actor.concentration?.effects ?? [])].find(u => { const z = u.getFlag("dnd5e", "item") ?? {}; return z.id === w.item.id || z.uuid === w.item.uuid || z.data === w.item.id || z.data?._id === w.item.id; });
  if (s) await w.actor.endConcentration(s);
}

/** Velká a větší bytost má na záchranu proti Polapujícímu úderu výhodu. */
function predZachranou(cil, w, detaily) {
  if (!w?.item?.getFlag?.(ID, "velkyMaVyhodu") || !detaily) return;
  if (["lg", "huge", "grg"].includes(doc(cil)?.actor?.system?.traits?.size)) detaily.advantage = true;
}

export function initPoZasahu() {
  Hooks.on("midi-qol.preTargeting", predSeslanim);
  Hooks.on("midi-qol.RollComplete", bezpecne(poUtoku));
  Hooks.on("midi-qol.RollComplete", bezpecne(konecPriUspechu));
  Hooks.on("midi-qol.preTargetSave", predZachranou);
}
export const _zkouska = { predSeslanim, poUtoku, zasahy, predZachranou, konecPriUspechu };
