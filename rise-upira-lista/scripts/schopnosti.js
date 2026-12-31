/**
 * Schopnosti postav, které se samy nabídnou ve správnou chvíli. Každá má vlastní vypínač a dokud ho PJ nezapne, nic nedělá.
 * Nikdy nepřičítají zranění ani nehází za hru: jen připomenou, odečtou použití nebo spustí to, co na kartě už je.
 */
import { pouzito, stavPostavy, vBoji, ulozStav } from "./boj.js";
import { pozadej, jmenoProHrace, viditelne, spojenec, popisky, okno, moznosti, bezpecne, figurkaZ, bezvladny, karta, zprava, dalsiZadosti } from "./zasahy.js";

const ID = "rise-upira-lista";
export const SCHOPNOSTI = {
  dalsiUtok: ["Mistr velkých zbraní: útok bonusovou akcí", "Po kritickém zásahu nebo zabití zbraní na blízko se hra zeptá a další útok započítá jako bonusovou akci."],
  vymenaIniciativy: ["Bdělý ochránce: výměna pořadí", "Na začátku boje se hra zeptá, s kým si vyměnit pořadí."],
  presunMarky: ["Lovcova marka: přesun na další cíl", "Když označený cíl padne, hra nabídne přesun marky."],
  vcasnyUstup: ["Včasný ústup (Upírova hračka)", "Sprint a Odpoutání nabídne za bonusovou akci a odečte použití."],
  kletbaLeceni: ["Kletba prokleté čepele: životy po smrti cíle", "Když prokletý cíl zemře, hra nabídne životy."],
  prokletyPrizrak: ["Prokletý přízrak", "Po zabití humanoida nabídne připoutat jeho duši. Přízrak se postaví na mapu, zařadí do boje a po dlouhém odpočinku zmizí."]
};
const zapnuta = id => { try { return game.settings.get(ID, `schopnost.${id}`) === true; } catch { return false; } };

/** Věc podle stálého označení, a když ho nemá, podle českého jména. */
const vec = (postava, znacka, jmeno) => [...(postava?.items ?? [])].find(p => p.system?.identifier === znacka) ?? [...(postava?.items ?? [])].find(p => jmeno.test(p.name));
const maPouziti = p => !(Number(p.system.uses?.max) > 0) || (Number(p.system.uses.value ?? 0) > 0);
const uberPouziti = p => (Number(p.system.uses?.max) > 0 ? p.update({ "system.uses.spent": (Number(p.system.uses.spent) || 0) + 1 }) : null);
const zivoty = postava => Number(postava?.system?.attributes?.hp?.value);
const mojePostavy = () => (game.user.isGM ? [] : [...game.actors].filter(a => a.type === "character" && a.isOwner));
const figurkaPostavy = postava => postava.getActiveTokens?.(true, true)?.[0] ?? null;
const naRade = postava => !!game.combat?.started && game.combat.combatant?.actor?.uuid === postava.uuid;

const otazka = async (nadpis, text, ano) => (await okno({
  window: { title: nadpis, icon: "fa-solid fa-wand-sparkles" }, content: `<p>${text}</p>`,
  buttons: [{ action: "ano", label: ano, icon: "fa-solid fa-check", default: true }, { action: "ne", label: "Teď ne", icon: "fa-solid fa-xmark" }]
})) === "ano";

const zabiti = prubeh => (prubeh.damageList ?? []).filter(z => z.oldHP > 0 && z.newHP <= 0).map(z => fromUuidSync(z.actorUuid)).filter(Boolean);

/* Mirak: Mistr velkých zbraní */
async function dalsiUtok(prubeh) {
  const { actor: postava, item: zbran, activity } = prubeh;
  if (!zapnuta("dalsiUtok") || zbran?.type !== "weapon" || activity?.type !== "attack" || !naRade(postava)) return;
  if ((activity.actionType ?? "mwak") !== "mwak" || !vec(postava, "great-weapon-master", /^mistr velkých zbraní/i)) return;
  const s = stavPostavy(postava);
  if (s.bonus || s.utokZaBonus || s.dalsiNabidnut) return;
  if (!(prubeh.isCritical && prubeh.hitTargets?.size) && !zabiti(prubeh).length) return;
  s.dalsiNabidnut = true; // v jednom tahu se ptá jednou
  if (!await otazka("Mistr velkých zbraní", `Můžeš bonusovou akcí znovu zaútočit: <strong>${bezpecne(zbran.name)}</strong>.`, "Zaútočím")) return;
  if (!naRade(postava)) return;
  stavPostavy(postava).utokZaBonus = zbran.id;
  ulozStav();
  ui.notifications.info("Zaútoč stejnou zbraní. Započítá se jako bonusová akce.");
}

/* Mirak: Bdělý ochránce */
async function vymenaIniciativy(boj) {
  if (!zapnuta("vymenaIniciativy")) return;
  for (const postava of mojePostavy()) {
    const ja = [...boj.combatants].find(c => c.actor?.uuid === postava.uuid);
    if (!ja || !vec(postava, "alert", /^bdělý ochránce/i) || bezvladny(postava)) continue;
    const pratele = [...boj.combatants].filter(c => c !== ja && c.actor?.hasPlayerOwner && Number.isFinite(c.initiative) && !bezvladny(c.actor));
    if (!pratele.length || !Number.isFinite(ja.initiative)) continue;
    const volba = await okno({
      window: { title: "Bdělý ochránce", icon: "fa-solid fa-right-left" },
      content: `<p>Tvoje pořadí je <strong>${ja.initiative}</strong>. Chceš si ho vyměnit? Spojenec s tím musí souhlasit.</p><div class="form-group"><label>S kým</label><select name="s">${moznosti(pratele.map(c => [c.id, `${c.name} (${c.initiative})`]))}</select></div>`,
      buttons: [{ action: "ne", label: "Nechat", icon: "fa-solid fa-xmark", default: true }, { action: "ano", label: "Vyměnit", icon: "fa-solid fa-right-left", callback: (_u, t) => ({ s: t.form.elements.s.value }) }]
    });
    if (!volba?.s) continue;
    const o = await pozadej("iniciativa", { boj: boj.id, ja: ja.id, on: volba.s });
    if (!o.ok) ui.notifications.warn(o.text);
  }
}
dalsiZadosti.iniciativa = async (z, uzivatel) => {
  const boj = game.combats.get(z.boj), ja = boj?.combatants.get(z.ja), on = boj?.combatants.get(z.on);
  const ne = text => ({ ok: false, text });
  if (!zapnuta("vymenaIniciativy") || !ja?.actor || !on?.actor || ja === on) return ne("Vyměnit to nejde.");
  if (!ja.actor.testUserPermission(uzivatel, "OWNER") || !vec(ja.actor, "alert", /^bdělý ochránce/i) || !on.actor.hasPlayerOwner) return ne("Vyměnit to nejde.");
  if (boj.round !== 1 || boj.turn > 0) return ne("Boj už běží, na výměnu je pozdě.");
  if (bezvladny(ja.actor) || bezvladny(on.actor)) return ne("Neschopný se vyměnit nemůže.");
  if (boj.getFlag(ID, "vymena")?.includes(ja.id)) return ne("Pořadí jsi už měnil.");
  const [a, b] = [ja.initiative, on.initiative];
  if (!Number.isFinite(a) || !Number.isFinite(b)) return ne("Někdo ještě nemá pořadí.");
  await boj.setFlag(ID, "vymena", [...(boj.getFlag(ID, "vymena") ?? []), ja.id]);
  await boj.updateEmbeddedDocuments("Combatant", [{ _id: ja.id, initiative: b }, { _id: on.id, initiative: a }]);
  // Hra drží na tahu toho, kdo na něm byl. Boj teprve začíná, první je ten s nejvyšším pořadím.
  if (boj.turn !== 0) await boj.update({ turn: 0 });
  await zprava(ja.token, karta("fa-right-left", "Bdělý ochránce", `<p>${bezpecne(ja.name)} a ${bezpecne(on.name)} si vyměnili pořadí.</p>`));
  return { ok: true };
};

/* Saya: Lovcova marka */
const cekaMarka = new Map(); // postava -> { predmet, kdy }
const hotoveMarky = new Set();
/** Předmět kouzla, kterým moje postava označila cíl. */
function mojeMarka(ucinek, postava) {
  const o = ucinek.system?.origin ?? {};
  let zdroj = null;
  for (const u of [o.item, o.activity, ucinek.origin]) if (u && (zdroj = fromUuidSync(u, { strict: false }))) break;
  if (zdroj?.documentName === "ActiveEffect") zdroj = fromUuidSync(zdroj.flags?.dnd5e?.item?.uuid ?? zdroj.origin ?? "", { strict: false });
  const predmet = zdroj?.documentName === "Item" ? zdroj : zdroj?.item;
  if (!predmet || predmet.actor?.uuid !== postava.uuid) return null;
  return predmet.system?.identifier === "hunters-mark" || /^lovcova marka/i.test(predmet.name) ? predmet : null;
}
const presun = predmet => [...(predmet?.system?.activities ?? [])].map(a => (Array.isArray(a) ? a[1] : a))
  .find(a => a.id === "NQtVK0T5uwfMPGQL" || /přesun|move/i.test(a.name ?? ""));

async function nabidniMarku(postava) {
  const ceka = cekaMarka.get(postava.uuid), figurka = figurkaPostavy(postava);
  if (!ceka || !figurka || !zapnuta("presunMarky")) return;
  if (vBoji(postava) && (!naRade(postava) || stavPostavy(postava).bonus)) return; // počká na můj tah
  cekaMarka.delete(postava.uuid);
  if (game.time.worldTime - ceka.kdy > 3600 || ![...postava.effects].some(u => u.statuses?.has("concentrating"))) return;
  // Po znovunačtení hry leží stará marka pořád na mrtvole; když už ji má někdo živý, není co přesouvat.
  if ([...(canvas.scene?.tokens ?? [])].some(t => zivoty(t.actor) > 0 && [...(t.actor?.effects ?? [])].some(u => mojeMarka(u, postava)))) return;
  const cile = viditelne(figurka).filter(t => !spojenec(figurka, t) && zivoty(t.actor) > 0);
  if (!cile.length) return;
  const popis = popisky(figurka, cile);
  const volba = await okno({
    window: { title: "Lovcova marka", icon: "fa-solid fa-crosshairs" },
    content: `<p>Označený cíl padl. Bonusovou akcí můžeš marku přesunout.</p><div class="form-group"><label>Na koho</label><select name="cil">${moznosti(cile.map((t, i) => [t.uuid, popis[i]]))}</select></div>`,
    buttons: [{ action: "ano", label: "Přesunout", icon: "fa-solid fa-check", default: true, callback: (_u, t) => ({ cil: t.form.elements.cil.value }) }, { action: "ne", label: "Teď ne", icon: "fa-solid fa-xmark" }]
  });
  // Bonusovou akci odečte lišta sama, protože se použije činnost z karty.
  if (volba?.cil) await MidiQOL.completeActivityUse(presun(ceka.predmet), { midiOptions: { targetUuids: [volba.cil], ignoreUserTargets: true } }, { configure: false }, {});
}

/* Saya: Včasný ústup. Volá ho společná akce Sprint a Odpoutání; vrací true, když se má počítat jako bonusová akce. */
export async function vcasnyUstup(postava, akce, jakoBonus) {
  if (!zapnuta("vcasnyUstup") || !["sprint", "odpoutani"].includes(akce) || !naRade(postava)) return false;
  const s = stavPostavy(postava), predmet = vec(postava, "vampires-plaything", /^upírova hračka/i);
  if (!predmet || s.bonus || !(Number(predmet.system.uses?.value) > 0)) return false;
  if (!jakoBonus && s.akce < 1 + s.navic) return false; // akci ještě má, použije ji
  const zbyva = Number(predmet.system.uses.value);
  if (!await otazka("Včasný ústup", `Použít ${akce === "sprint" ? "Sprint" : "Odpoutání"} za bonusovou akci? Zbývá ti ${zbyva}×.`, "Použít")) return false;
  await uberPouziti(predmet);
  return true;
}

/* Zenis: Kletba prokleté čepele */
const KLIC_KLETEB = `${ID}.kletby`;
const kletby = () => { try { return JSON.parse(sessionStorage.getItem(KLIC_KLETEB)) ?? {}; } catch { return {}; } };
const ulozKletby = k => sessionStorage.setItem(KLIC_KLETEB, JSON.stringify(k));
function zapisKletbu(prubeh) {
  const { actor: postava, item } = prubeh;
  if (!zapnuta("kletbaLeceni") || !item || vec(postava, "hexblades-curse", /^kletba prokleté čepele/i) !== item) return;
  const cil = [...(prubeh.targets ?? [])][0];
  const uuid = cil?.actor?.uuid;
  if (uuid) ulozKletby({ ...kletby(), [postava.uuid]: { cil: uuid, kdy: game.time.worldTime } });
}
async function leceniZKletby(postava) {
  const k = kletby(), moje = k[postava.uuid];
  if (!moje || !zapnuta("kletbaLeceni")) return;
  const cil = fromUuidSync(moje.cil, { strict: false }), stari = game.time.worldTime - moje.kdy;
  if (!cil || stari > 60 || stari < 0) { delete k[postava.uuid]; return ulozKletby(k); }
  if (!(zivoty(cil) <= 0)) return;
  delete k[postava.uuid];
  ulozKletby(k);
  if (bezvladny(postava)) return;
  const uroven = Number(postava.classes?.warlock?.system?.levels ?? postava.system.details?.level) || 1;
  const kolik = Math.max(1, uroven + (postava.system.abilities?.cha?.mod ?? 0));
  const hp = postava.system.attributes.hp, strop = Number(hp.effectiveMax ?? hp.max), pred = Number(hp.value);
  if (pred >= strop) return;
  if (!await otazka("Kletba prokleté čepele", `Tvůj prokletý cíl zemřel. Získáš zpět <strong>${kolik}</strong> životů.`, "Přidat životy")) return;
  const ted = zivoty(postava);
  if (ted === Math.min(strop, pred + kolik)) return void ui.notifications.info("Životy už přibyly, podruhé je nepřidávám.");
  await postava.update({ "system.attributes.hp.value": Math.min(strop, ted + kolik) });
  const figurka = figurkaPostavy(postava);
  if (figurka) await zprava(figurka, karta("fa-heart", "Kletba prokleté čepele", `<p>${bezpecne(postava.name)} získává zpět ${kolik} životů.</p>`));
}

/* Zenis: Prokletý přízrak */
async function prokletyPrizrak(prubeh) {
  const postava = prubeh.actor;
  if (!zapnuta("prokletyPrizrak")) return;
  const predmet = vec(postava, "accursed-specter", /^prokletý přízrak/i);
  // Bez počítadla použití by se hra ptala po každém zabití.
  if (!predmet || !(Number(predmet.system.uses?.max) > 0) || !maPouziti(predmet)) return;
  const mrtvi = (prubeh.damageList ?? []).filter(z => z.oldHP > 0 && z.newHP <= 0 && humanoid(fromUuidSync(z.actorUuid)));
  if (!mrtvi.length || !await otazka("Prokletý přízrak", "Zabil jsi humanoida. Připoutat jeho duši jako přízrak? Jde to jednou za dlouhý odpočinek.", "Připoutat")) return;
  const figurka = figurkaPostavy(postava);
  if (!figurka) return;
  // Midi značí figurku cíle jako targetUuid.
  const telo = mrtvi[0].targetUuid ?? [...(figurka.parent?.tokens ?? [])].find(t => t.actor?.uuid === mrtvi[0].actorUuid)?.uuid;
  const o = await pozadej("prizrak", { kdo: figurka.uuid, mrtvy: telo });
  if (!o.ok) return void ui.notifications.warn(o.text);
  await uberPouziti(predmet);
}
const humanoid = a => a?.system.details?.type?.value === "humanoid" || !!a?.system.details?.race;

const PREDLOHY = ["Compendium.world.drakkenheim-bytosti-en.Actor.2PIZcCxEArpmvDXf", "Compendium.dnd5e.actors24.Actor.mmSpecter0000000"];
const CESKY = {
  "life-drain": ["Vysátí života", "<p>Útok na blízko, dosah 1,5 m, zranění 2k6 nekrotické. Bytosti se o utržené zranění sníží i nejvyšší počet životů.</p>"],
  "incorporeal-movement": ["Nehmotný pohyb", "<p>Projde skrz bytosti i předměty jako těžkým terénem. Když v předmětu skončí tah, utrží 1k10 silového zranění.</p>"],
  "sunlight-sensitivity": ["Citlivost na slunce", "<p>Na slunci má nevýhodu na útoky a ověření vlastností.</p>"]
};
const mojePrizraky = postava => [...game.actors].filter(a => a.getFlag?.(ID, "prizrak") === postava.uuid);

/** Přízrak slouží do konce dalšího dlouhého odpočinku. Dělá PJ. */
async function propustPrizrak(postava) {
  for (const a of mojePrizraky(postava)) {
    for (const mapa of game.scenes) {
      const ids = [...mapa.tokens].filter(t => t.actorId === a.id).map(t => t.id);
      if (ids.length) await mapa.deleteEmbeddedDocuments("Token", ids);
    }
    await a.delete();
  }
}

dalsiZadosti.prizrak = async (z, uzivatel) => {
  const figurka = figurkaZ(z.kdo), telo = figurkaZ(z.mrtvy), postava = figurka?.actor;
  const ne = text => ({ ok: false, text });
  if (!zapnuta("prokletyPrizrak") || !postava?.testUserPermission(uzivatel, "OWNER") || telo?.parent !== figurka.parent) return ne("Přízrak teď připoutat nejde.");
  const predmet = vec(postava, "accursed-specter", /^prokletý přízrak/i);
  if (!predmet || !maPouziti(predmet) || !(zivoty(telo.actor) <= 0) || !humanoid(telo.actor)) return ne("Přízrak teď připoutat nejde.");
  let predloha = null;
  for (const u of PREDLOHY) if ((predloha = await fromUuid(u).catch(() => null))) break;
  if (!predloha) return ne("Předloha přízraku chybí, řekni to PJ.");
  await propustPrizrak(postava);
  const uroven = Number(postava.classes?.warlock?.system?.levels ?? postava.system.details?.level) || 1;
  const cha = Math.max(0, postava.system.abilities?.cha?.mod ?? 0), docasne = Math.floor(uroven / 2);
  const d = predloha.toObject();
  delete d._id; delete d.folder;
  d.name = "Připoutaný přízrak";
  d.ownership = { default: 0 };
  for (const u of game.users.filter(u => !u.isGM && postava.testUserPermission(u, "OWNER"))) d.ownership[u.id] = 3;
  d.system.attributes.hp.temp = docasne;
  d.flags = { ...d.flags, [ID]: { prizrak: postava.uuid } };
  Object.assign(d.prototypeToken, { name: d.name, actorLink: false, disposition: 1, displayName: 50 });
  for (const i of d.items) {
    const preklad = CESKY[i.system.identifier];
    if (preklad) {
      i.name = preklad[0];
      i.system.description.value = preklad[1];
      for (const c of Object.values(i.system.activities ?? {})) (c.description ??= {}).value = ""; // jinak zpráva ukáže anglický popis
    }
    const utoky = Object.values(i.system.activities ?? {}).filter(c => c.type === "attack");
    // Vzdálenost u zbraně na blízko patří do dosahu, jinak ji hra má i za střelbu a před hodem se ptá.
    if (utoky.length && i.type === "weapon") i.system.range = { value: null, long: null, reach: 1.5, units: "m" };
    for (const c of utoky) {
      Object.assign(c.attack, { bonus: String(cha), type: { value: "melee", classification: "weapon" } });
      (c.midiProperties ??= {}).forceRollDialog = "never";
    }
  }
  const prizrak = await Actor.implementation.create(d);
  const t = await prizrak.getTokenDocument({ x: telo.x, y: telo.y, elevation: telo.elevation ?? 0, hidden: false, sort: (telo.sort ?? 0) + 1 });
  const [novy] = await figurka.parent.createEmbeddedDocuments("Token", [t.toObject()]);
  const boj = [...game.combats].find(b => b.started && [...b.combatants].some(c => c.tokenId === figurka.id));
  if (boj) {
    const [c] = await boj.createEmbeddedDocuments("Combatant", [{ tokenId: novy.id, sceneId: figurka.parent.id, actorId: prizrak.id, hidden: false }]);
    await boj.rollInitiative([c.id], { updateTurn: false });
  }
  await zprava(figurka, karta("fa-ghost", "Prokletý přízrak", `<p>${bezpecne(postava.name)} poutá duši mrtvého. Z těla vstává přízrak a poslouchá ho. Má ${docasne} dočasné životy a k útokům +${cha}.</p>`));
  return { ok: true };
};
dalsiZadosti.prizrakPryc = async (z, uzivatel) => {
  const postava = fromUuidSync(z.postava, { strict: false });
  if (!postava?.testUserPermission(uzivatel, "OWNER")) return { ok: false, text: "" };
  await propustPrizrak(postava);
  return { ok: true };
};

/* ------------------------------ napojení ------------------------------ */

let casovac = null;
function proverSmrti() {
  if (!zapnuta("presunMarky") && !zapnuta("kletbaLeceni")) return;
  clearTimeout(casovac);
  casovac = setTimeout(async () => {
    for (const postava of mojePostavy()) {
      if (zapnuta("presunMarky")) {
        for (const t of canvas.scene?.tokens ?? []) {
          if (!(zivoty(t.actor) <= 0)) continue;
          for (const u of t.actor.effects ?? []) {
            if (hotoveMarky.has(u.uuid)) continue;
            const predmet = mojeMarka(u, postava);
            if (!predmet || !presun(predmet)) continue;
            hotoveMarky.add(u.uuid);
            cekaMarka.set(postava.uuid, { predmet, kdy: game.time.worldTime });
          }
        }
        nabidniMarku(postava).catch(ohlas);
      }
      await leceniZKletby(postava).catch(ohlas);
    }
  }, 600);
}
const ohlas = chyba => console.error(`${ID} | schopnost`, chyba);

export function registrujNastaveniSchopnosti() {
  for (const [id, [name, hint]] of Object.entries(SCHOPNOSTI)) {
    game.settings.register(ID, `schopnost.${id}`, { name, hint, scope: "world", config: true, type: Boolean, default: false });
  }
}

export function registrujSchopnosti() {
  Hooks.on("midi-qol.RollComplete", prubeh => {
    if (game.user.isGM || !prubeh?.actor?.isOwner) return;
    zapisKletbu(prubeh);
    // Midi na okno nečeká, jinak by útok zůstal viset.
    dalsiUtok(prubeh).catch(ohlas);
    prokletyPrizrak(prubeh).catch(ohlas);
    proverSmrti();
  });
  for (const h of ["updateActor", "updateToken", "updateActorDelta"]) Hooks.on(h, proverSmrti);
  Hooks.on("dnd5e.restCompleted", (postava, vysledek) => {
    if (vysledek?.longRest && mojePrizraky(postava).length) pozadej("prizrakPryc", { postava: postava.uuid }).catch(ohlas);
  });
  let zacate = null;
  Hooks.on("updateCombat", (boj, zmena) => {
    if (boj !== game.combat || !boj.started || !("turn" in zmena || "round" in zmena)) return;
    if (boj.round === 1 && !(boj.turn > 0) && zacate !== boj.id) { zacate = boj.id; vymenaIniciativy(boj).catch(ohlas); }
    setTimeout(proverSmrti, 200);
  });
}
