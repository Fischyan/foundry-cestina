/** Obrany a stavy, které jinak musel hlídat PJ: aury nestvůr, vzdor, dvojníci, azyl, neviditelnost, tvrdý spánek, výbuch po smrti a opravdová tma. */
import { ID, zapnuto, doc, pole, jsemPJ, najdi, bezpecne, pozadej, naPraci, smiZa, zivoty, zdrojUcinku, cinnost, zprava, esc, otazka } from "./spolecne.js";
import { bezvladny, hrac, druhu } from "./odvety.js";
import { predmetPlochy } from "./plochy.js";

const sVlajkou = (actor, klic) => pole(actor?.items).filter(i => i.getFlag?.(ID, klic));
const jeKouzlo = w => w?.item?.type === "spell";
const hodZachranu = async (actor, ability, target) => {
  const r = await actor.rollSavingThrow({ ability, target }, { configure: false }, {});
  return Number([r].flat()[0]?.total) >= target;
};
/** Šance z kostky, ukázaná v hlášce. */
const kostka = async f => (await new Roll(f).evaluate()).total;

/* ------------------------------ aury nestvůr ------------------------------ */
async function spustAuru(item, cile, navic = {}) {
  const a = cinnost(item, "aura");
  if (!a || !cile.length) return null;
  return MidiQOL.completeActivityUse(a, { midiOptions: { targetUuids: cile.map(t => t.uuid), ignoreUserTargets: true, workflowOptions: { targetConfirmation: "none", allowIncapacitated: true, ...navic } } }, { configure: false }, {});
}
const naDosah = (token, dosah, koho = -1) => MidiQOL.findNearby(koho, token.object ?? token, dosah).map(doc).filter(t => zivoty(t.actor) > 0 && !t.hidden);
const figurka = c => c?.token ?? doc(c?.actor?.getActiveTokens?.()[0]);

/** Pohled: kdo odvrátí oči, nehází, ale útočí s nevýhodou. */
async function odvraciZrak(token, item) {
  const kdo = hrac(token.actor);
  if (!kdo) return false;
  const v = await otazka(kdo, "Díváš se?", '<p>Na začátku tvého tahu se na tebe upírá oslňující pohled. Když odvrátíš zrak, neházíš záchranu, ale do svého dalšího tahu útočíš s nevýhodou.</p><label style="display:block"><input type="radio" name="zrak" value="divat" checked> Dívat se dál</label><label style="display:block"><input type="radio" name="zrak" value="odvratit"> Odvrátit zrak</label>', "Potvrdit", 45000);
  if (v?.zrak !== "odvratit") return false;
  await token.actor.createEmbeddedDocuments("ActiveEffect", [{ name: "Odvrácený zrak", img: item.img, description: "<p>Do začátku svého dalšího tahu útočíš s nevýhodou.</p>", duration: { value: 6, units: "seconds", expiry: "targetStart" }, flags: { dae: { expiryMode: "delete" } }, system: { changes: [{ key: "flags.midi-qol.disadvantage.attack.all", value: "1", type: "override", phase: "initial" }] } }]);
  return true;
}
async function tabulka(item, w) {
  const t = item.getFlag(ID, "aura")?.tabulka;
  for (const x of t ? pole(w?.failedSaves).map(doc) : []) {
    const n = await kostka(t.kostka);
    await zprava(item.actor, item.name, `Padlo ${n}: zasažený ${esc(t.radky.find(r => n <= r[0])?.[1] ?? "")}.`, x.actor?.type === "character" ? {} : { whisper: game.users.filter(u => u.isGM).map(u => u.id) });
  }
}
async function tahSkoncil(boj, predchozi) {
  if (!jsemPJ() || !zapnuto("aury") || !boj.started) return;
  const konec = boj.combatants.get(predchozi?.combatantId), zacatek = boj.combatant;
  if (konec?.actor && !bezvladny(konec.actor)) for (const i of sVlajkou(konec.actor, "aura").filter(i => i.getFlag(ID, "aura").kdy === "konec")) await spustAuru(i, naDosah(figurka(konec), i.getFlag(ID, "aura").dosah));
  const kdo = zacatek && figurka(zacatek);
  if (!kdo?.actor || !(zivoty(kdo.actor) > 0)) return;
  if (!bezvladny(kdo.actor)) for (const i of sVlajkou(kdo.actor, "aura").filter(i => i.getFlag(ID, "aura").kdy === "zacatek")) await spustAuru(i, naDosah(kdo, i.getFlag(ID, "aura").dosah));
  for (const c of boj.combatants) {
    if (c.id === zacatek.id || !c.actor || c.hidden || bezvladny(c.actor)) continue;
    for (const i of sVlajkou(c.actor, "aura").filter(x => x.getFlag(ID, "aura").kdy === "kdoZacne")) {
      const f = i.getFlag(ID, "aura"), zdroj = figurka(c);
      if (!zdroj || !naDosah(zdroj, f.dosah).some(t => t.uuid === kdo.uuid)) continue;
      if (f.pohled && (kdo.actor.statuses?.has("blinded") || (await odvraciZrak(kdo, i)))) continue;
      await tabulka(i, await spustAuru(i, [kdo]));
    }
  }
}

/* ------------------------------ smrt nestvůry ------------------------------ */
const vybuchli = new Set();
async function poSmrti(actor) {
  if (!jsemPJ() || !zapnuto("aury")) return;
  if (zivoty(actor) > 0) return void vybuchli.delete(actor.uuid);
  if (vybuchli.has(actor.uuid)) return;
  const veci = sVlajkou(actor, "aura").filter(i => i.getFlag(ID, "aura").kdy === "smrt"), t = veci.length && doc(actor.token ?? actor.getActiveTokens?.()[0]);
  if (!t) return;
  vybuchli.add(actor.uuid);
  // Napřed ať doběhne útok, který ji zabil.
  await new Promise(r => setTimeout(r, 1500));
  if (zivoty(actor) > 0) return void vybuchli.delete(actor.uuid);
  for (const i of veci) await spustAuru(i, naDosah(t, i.getFlag(ID, "aura").dosah, null).filter(x => x.uuid !== t.uuid));
}

/* ------------------------------ konec účinků ------------------------------ */
async function poCinu(w) {
  if (!zapnuto("dalsi") || w?.aborted || !w?.actor?.isOwner) return;
  const zranil = pole(w.damageList).some(d => d.actorUuid !== w.actor.uuid && (d.hpDamage ?? d.totalDamage ?? 0) > 0);
  if (!(w.activity?.type === "attack" || jeKouzlo(w) || zranil) || w.workflowOptions?.isOverTime) return;
  const ids = pole(w.actor.effects).filter(u => u.getFlag(ID, "konciCinem") && !u.disabled && zdrojUcinku(u)?.uuid !== w.item?.uuid).map(u => u.id);
  if (ids.length) await w.actor.deleteEmbeddedDocuments("ActiveEffect", ids);
}
async function sejmi(w) {
  if (w?.item?.getFlag?.(ID, "sejmi") && !w.aborted) pozadej("sejmi", { item: w.item.uuid, cile: pole(w.targets).map(t => doc(t).uuid) });
}
naPraci("sejmi", async ({ item, cile }, user) => {
  const p = najdi(item), vsechny = p?.getFlag?.(ID, "sejmi");
  if (!vsechny || !smiZa(user, p.actor)) return;
  const jeden = p.getFlag(ID, "sejmiJeden");
  for (const c of cile ?? []) {
    const a = doc(najdi(c))?.actor;
    // „Ukonči jeden stav“: vezme ten nejhorší podle pořadí na kartě.
    const stavy = jeden ? vsechny.filter(s => a?.statuses?.has(s)).slice(0, 1) : vsechny, ids = pole(a?.effects).filter(e => !e.transfer && stavy.some(s => e.statuses?.has(s))).map(e => e.id);
    if (ids.length) await a.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
});
/** Spánek: druhá nevydařená záchrana a spí tvrdě, dokud ho něco nezraní. Volá Midi u PJ. */
globalThis.rubUsnul = bezpecne(async ({ actor }) => {
  for (const u of druhu(actor, "usina")) await u.update({ name: "Tvrdě spí", statuses: ["unconscious"], "system.changes": pole(u.system.changes).filter(z => !/OverTime/.test(z.key)), [`flags.${ID}.druh`]: "spi" });
});
/** Podrobený cíl hází znovu, když ho něco zraní. */
async function zranen(actor, kolik) {
  if (!(kolik > 0) || !zapnuto("dalsi") || !actor?.isOwner || !(zivoty(actor) > 0)) return;
  for (const u of pole(actor.effects).filter(e => e.getFlag(ID, "poZraneni") && !e.disabled)) {
    const item = zdrojUcinku(u), so = Number(pole(item?.system.activities?.values?.()).find(a => a.type === "save")?.save?.dc?.value);
    if (so && (await hodZachranu(actor, u.getFlag(ID, "poZraneni").vlastnost, so)) && actor.effects.has(u.id)) await u.delete();
  }
}

/** Rychlost skončila: do konce dalšího tahu přijde malátnost. */
async function poRychlosti(u) {
  if (!jsemPJ() || !zapnuto("dalsi") || u.getFlag(ID, "druh") !== "rychlost" || !(zivoty(u.parent) > 0)) return;
  const m = zdrojUcinku(u)?.effects.find(e => e.name === "Malátnost")?.toObject();
  if (!m) return;
  delete m._id;
  await u.parent.createEmbeddedDocuments("ActiveEffect", [{ ...m, transfer: false, statuses: ["incapacitated"] }]);
}

/* ------------------------------ obrany ------------------------------ */
/** Ochrana před smrtí: místo nuly zůstane jeden život. */
function neumre(actor, _kolik, zmeny) {
  const k = "system.attributes.hp.value";
  if (!zapnuto("dalsi") || !(k in (zmeny ?? {})) || !(zmeny[k] <= 0) || !(zivoty(actor) > 0)) return;
  const u = druhu(actor, "znameni")[0];
  if (!u) return;
  zmeny[k] = 1;
  bezpecne(async () => { await u.delete(); await zprava(actor, u.name, `${esc(actor.name)} měl${actor.type === "character" ? "(a)" : "a"} padnout, ale zůstává na 1 životě. Ochrana se spotřebovala.`); })();
}
async function houzevnatost(w) {
  if (!zapnuto("dalsi") || w?.aborted || w?.isCritical) return;
  for (const d of w?.damageList ?? []) {
    const t = doc(najdi(d.tokenUuid ?? d.targetUuid)), a = t?.actor;
    if (!a || zivoty(a) > 0 || !sVlajkou(a, "houzevnatost").length || pole(d.damageDetail).some(x => x?.type === "radiant" && (x.value ?? 0) > 0)) continue;
    pozadej("houzevnatost", { cil: t.uuid, zraneni: Math.abs(Number(d.totalDamage ?? d.hpDamage) || 0), utocnik: w.actor.uuid });
  }
}
naPraci("houzevnatost", async ({ cil, zraneni, utocnik }, user) => {
  const a = doc(najdi(cil))?.actor;
  if (!smiZa(user, najdi(utocnik)) || !a || zivoty(a) > 0 || !sVlajkou(a, "houzevnatost").length) return;
  if (!(await hodZachranu(a, "con", 5 + zraneni))) return;
  await a.update({ "system.attributes.hp.value": 1 });
  // Smrt mezitím mohl sundat i někdo jiný, pak už není co mazat.
  if (a.statuses?.has("dead")) await a.toggleStatusEffect("dead", { active: false }).catch(() => null);
  const c = game.combat?.combatants.find(x => x.actor === a);
  if (c?.defeated) await c.update({ defeated: false });
  await zprava(a, "Nemrtvá houževnatost", "Měla padnout, ale zůstává stát na 1 životě.");
});
const VYRADI = ["incapacitated", "paralyzed", "stunned", "unconscious", "petrified", "charmed", "frightened", "restrained", "blinded"];
/** Vzdor: nevydařenou záchranu proti kouzlu, které by ho vyřadilo, změní v úspěch. */
async function vzdor(w) {
  if (!zapnuto("dalsi")) return;
  const stavy = pole(w.activity?.effects).flatMap(e => pole((e.effect ?? w.item.effects?.get?.(e._id))?.statuses));
  if (!stavy.some(s => VYRADI.includes(s))) return;
  for (const t of pole(w.failedSaves)) {
    const a = doc(t).actor, item = sVlajkou(a, "vzdor")[0], boj = game.combat?.id ?? "";
    if (!item || !(jeKouzlo(w) || item.getFlag(ID, "legendarni"))) continue;
    const f = item.getFlag(ID, "vzdorPouzito"), pouzito = f?.boj === boj ? f.n : 0;
    // Legendární odolnost má počítadlo i na kartě: když ho PJ odškrtá ručně, platí to taky.
    const karta = item.getFlag(ID, "legendarni") ? a.system.resources?.legres : null;
    if (pouzito >= item.getFlag(ID, "vzdor") || (karta?.max > 0 && !(karta.value > 0))) continue;
    w.failedSaves.delete(t);
    w.saves.add(t);
    pozadej("vzdor", { cil: doc(t).uuid, utocnik: w.actor.uuid, boj, n: pouzito + 1 });
  }
}
naPraci("vzdor", async ({ cil, utocnik, boj, n }, user) => {
  const a = doc(najdi(cil))?.actor, item = sVlajkou(a, "vzdor")[0];
  if (!item || !smiZa(user, najdi(utocnik))) return;
  await item.update({ [`flags.${ID}.vzdorPouzito`]: { boj, n: Number(n) || 1 } });
  const karta = item.getFlag(ID, "legendarni") ? a.system.resources?.legres : null;
  if (karta?.max > 0) await a.update({ "system.resources.legres.spent": (Number(karta.spent) || 0) + 1 });
  await zprava(a, "Vzdor", "Kouzlo mělo uspět, ale nepřítel mu vzdoroval. Záchrana se počítá jako úspěšná.");
});
/** Azyl a dvojníci: rozhodne se dřív, než se počítá zranění. */
const ztraceny = new WeakMap(); // útok → cíle, které nakonec vůbec nenapadl
const ztrat = (w, t) => { w.hitTargets.delete(t); ztraceny.set(w, [...(ztraceny.get(w) ?? []), t]); };
/** Ztracený útok není „vedle“: až je jasné, že nezranil, zmizí i ze seznamu cílů, aby čepel chráněného aspoň neškrábla. */
function zapomenCile(w) {
  for (const t of ztraceny.get(w) ?? []) w.targets?.delete?.(t);
}
async function obrana(w) {
  if (!zapnuto("dalsi") || w?.activity?.type !== "attack") return;
  for (const t of pole(w.hitTargets)) {
    const a = doc(t).actor;
    const azyl = druhu(a, "azyl")[0], so = azyl && Number(pole(zdrojUcinku(azyl)?.system.activities?.values?.()).find(x => x.type === "save")?.save?.dc?.value);
    if (so && !(await hodZachranu(w.actor, "wis", so))) {
      ztrat(w, t);
      await zprava(w.actor, azyl.name, "Útočník se nedokázal přimět zaútočit na chráněný cíl. Útok je ztracený.");
      continue;
    }
    const obrazy = druhu(a, "dvojnik");
    if (!obrazy.length || !(await kostka(`${obrazy.length}d6cs>=3`))) continue;
    ztrat(w, t);
    pozadej("dvojnik", { cil: doc(t).uuid, utocnik: w.actor.uuid });
  }
}
naPraci("dvojnik", async ({ cil, utocnik }, user) => {
  const a = doc(najdi(cil))?.actor, u = druhu(a, "dvojnik")[0];
  if (!u || !smiZa(user, najdi(utocnik))) return;
  await u.delete();
  const zbylo = druhu(a, "dvojnik").length;
  await zprava(a, "Zrcadlový obraz", `Útok zasáhl jen dvojníka a ten se rozplynul. ${zbylo ? `Zbývá jich ${zbylo}.` : "Žádný další už nezbyl."}`);
});
/** Svěcená voda zraní jen nemrtvé a běsy. */
function jenNa(w) {
  const typy = w?.item?.getFlag?.(ID, "jenNa");
  if (!typy || !zapnuto("dalsi")) return;
  for (const t of pole(w.hitTargets)) if (!typy.includes(doc(t).actor?.system.details?.type?.value)) for (const s of [w.hitTargets, w.failedSaves, w.targets]) s?.delete?.(t);
}

/* ------------------------------ opravdová tma ------------------------------ */
/** Midi umí v ploše jen světlo. Tmu, přes kterou není vidět, přidá až hotové oblasti. */
async function zatemni(oblast) {
  if (!jsemPJ() || !zapnuto("tma")) return;
  const f = predmetPlochy(oblast)?.getFlag(ID, "tma");
  if (!f || oblast.behaviors.some(b => b.type === "midi-qol.regionLight" && b.system.negative)) return;
  const animace = CONFIG.Canvas.darknessAnimations?.[f.animace] ? f.animace : null;
  await oblast.createEmbeddedDocuments("RegionBehavior", [{ type: "midi-qol.regionLight", name: "Není skrz vidět", system: { negative: true, fill: true, walls: false, bright: 1, dim: 1, color: f.barva, alpha: 0.6, luminosity: 0.5, priority: 10, animationType: animace, animationSpeed: 2, animationIntensity: 3 } }]);
}

export function initDalsi() {
  const zmena = bezpecne(async (actor, z) => { if (actor && "value" in (z?.system?.attributes?.hp ?? {})) await poSmrti(actor); });
  Hooks.on("updateActor", zmena);
  Hooks.on("updateActorDelta", (delta, z) => zmena(delta.syntheticActor ?? delta.parent?.actor, z));
  Hooks.on("combatTurnChange", bezpecne(tahSkoncil));
  Hooks.on("deleteActiveEffect", bezpecne(poRychlosti));
  Hooks.on("createRegion", bezpecne(zatemni));
  Hooks.on("dnd5e.preApplyDamage", (...a) => { try { neumre(...a); } catch (e) { console.error(`${ID} |`, e); } });
  Hooks.on("dnd5e.applyDamage", bezpecne(zranen));
  Hooks.on("midi-qol.preCheckSaves", bezpecne(jenNa));
  Hooks.on("midi-qol.postCheckSaves", bezpecne(vzdor));
  Hooks.on("midi-qol.hitsChecked", bezpecne(obrana));
  Hooks.on("midi-qol.postActiveEffects", bezpecne(zapomenCile));
  for (const f of [poCinu, sejmi, houzevnatost]) Hooks.on("midi-qol.RollComplete", bezpecne(f));
}
export const _zkouska = { tahSkoncil, poSmrti, neumre, vzdor, obrana, zapomenCile, zatemni };
