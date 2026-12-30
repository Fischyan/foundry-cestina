/** Životy z kletby, odveta Zbroje Agathysu, vysávání, jediné světlo a aury na začátku tahu. */
import { ID, zapnuto, doc, pole, jsemPJ, najdi, bezpecne, pozadej, naPraci, smiZa, zivoty, zdrojUcinku, urovenUcinku, cinnost, zprava, esc } from "./spolecne.js";

const druhu = (actor, druh) => pole(actor?.effects).filter(u => u.getFlag(ID, "druh") === druh && !u.disabled);
const bezvladny = a => ["dead", "unconscious", "incapacitated", "paralyzed", "petrified", "stunned"].some(s => a?.statuses?.has(s));
const hrac = actor => game.users.find(u => u.active && !u.isGM && actor.testUserPermission(u, "OWNER"));
/** Dělá to hráč, kterému postava patří, a když tu není, tak PJ. */
const mojeVec = actor => (hrac(actor) ? hrac(actor).isSelf : jsemPJ());

/* Kletba prokleté čepele: cíl zemřel */
const vyrizene = new Set();
async function smrt(actor) {
  if (!jsemPJ() || !actor || !(zivoty(actor) <= 0)) return;
  for (const u of druhu(actor, "kletba")) {
    if (vyrizene.has(u.uuid)) continue;
    vyrizene.add(u.uuid);
    const cernoknez = zdrojUcinku(u)?.actor, data = u.toObject(), zbyva = Math.floor(Number(u.duration?.remaining ?? 0)) || 0;
    await u.delete();
    if (!zapnuto("odvety") || !cernoknez || bezvladny(cernoknez) || actor.type === "character") continue;
    const uroven = Number(cernoknez.classes?.warlock?.system?.levels ?? cernoknez.system.details?.level ?? cernoknez.system.details?.cr) || 1;
    const kolik = Math.max(1, uroven + (cernoknez.system.abilities?.cha?.mod ?? 0));
    const pred = zivoty(cernoknez);
    await cernoknez.applyDamage([{ value: kolik, type: "healing" }]);
    const pribylo = zivoty(cernoknez) - pred;
    await zprava(cernoknez, "Kletba prokleté čepele", pribylo > 0 ? `Prokletý cíl zemřel. ${esc(cernoknez.name)} získává zpět <strong>${pribylo}</strong> životů.` : `Prokletý cíl zemřel. ${esc(cernoknez.name)} má životy plné.`);
    // Domácí pravidlo: zbylý čas kletby přejde sám na dalšího nepřítele (vypínač kletbaDal).
    if (zapnuto("kletbaDal") && zbyva > 0) await kletbaDal(cernoknez, data, game.time.worldTime + zbyva, actor);
  }
}

const SMERY = ["vpravo", "vpravo dole", "dole", "vlevo dole", "vlevo", "vlevo nahoře", "nahoře", "vpravo nahoře"];
const vidiNa = (a, b) => { try { return !CONFIG.Canvas.polygonBackends.sight.testCollision(a.object.center, b.object.center, { type: "sight", mode: "any" }); } catch { return true; } };
/** Koho lze prokleté čepeli nabídnout: živí a viditelní nepřátelé do 9 metrů, nejbližší první. */
function naKoho(cernoknez, krome) {
  const ja = doc(cernoknez.getActiveTokens?.()[0]);
  if (!ja) return [];
  const metru = t => MidiQOL.computeDistance(ja.object, t.object, { wallsBlock: false });
  return MidiQOL.findNearby(-1, ja.object, 9).map(doc)
    .filter(t => t.actor && t.actor !== krome && zivoty(t.actor) > 0 && !t.hidden && !t.actor.statuses?.has("invisible") && !druhu(t.actor, "kletba").length && vidiNa(ja, t))
    .map(t => { const dx = t.object.center.x - ja.object.center.x, dy = t.object.center.y - ja.object.center.y; return { t, m: metru(t), smer: SMERY[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8] }; })
    .sort((a, b) => a.m - b.m);
}
async function vyberCil(cernoknez, cile) {
  const kdo = hrac(cernoknez) ?? game.users.activeGM;
  // Jména nestvůr hráč nezná, proto obrázek, směr a vzdálenost.
  const volby = cile.slice(0, 8).map((c, n) => `<label style="display:flex;align-items:center;gap:.5rem;margin:.25rem 0"><input type="radio" name="cil" value="${n}" ${n ? "" : "checked"}><img src="${esc(c.t.texture?.src ?? "")}" width="40" height="40" style="object-fit:contain;border:0"> ${c.smer}, ${c.m.toLocaleString("cs", { maximumFractionDigits: 1 })} m</label>`).join("");
  try {
    const v = await foundry.applications.api.DialogV2.query(kdo, "prompt", { window: { title: "Kam přejde kletba?" }, content: `<p>Prokletý cíl zemřel. Na koho kletba přejde?</p>${volby}`, ok: { label: "Přenést kletbu", callback: (_e, tl) => tl.form.elements.cil.value }, rejectClose: false }, { timeout: 45000 });
    return cile[Number(v)] ?? cile[0];
  } catch { return cile[0]; }
}
async function kletbaDal(cernoknez, data, konec, mrtvy) {
  const zbyva = konec - game.time.worldTime;
  if (zbyva <= 0) return void (await cernoknez.unsetFlag(ID, "kletba"));
  const cile = naKoho(cernoknez, mrtvy);
  // Nikdo není na dosah: zkusí se to znovu na začátku každého dalšího tahu.
  if (!cile.length) return void (await cernoknez.setFlag(ID, "kletba", { data, konec }));
  const c = cile.length === 1 ? cile[0] : await vyberCil(cernoknez, cile);
  const u = foundry.utils.deepClone(data);
  delete u._id; delete u.start;
  u.duration = { ...u.duration, value: zbyva, units: "seconds" };
  await c.t.actor.createEmbeddedDocuments("ActiveEffect", [u]);
  if (cernoknez.getFlag?.(ID, "kletba")) await cernoknez.unsetFlag(ID, "kletba");
  await zprava(cernoknez, "Kletba prokleté čepele", `Kletba přešla na dalšího nepřítele (${c.smer}, ${c.m.toLocaleString("cs", { maximumFractionDigits: 1 })} m).`);
}
async function cekajiciKletba(boj) {
  const a = boj.combatant?.actor, f = jsemPJ() && a?.getFlag?.(ID, "kletba");
  if (!f) return;
  if (!zapnuto("kletbaDal") || bezvladny(a)) return void (await a.unsetFlag(ID, "kletba"));
  await kletbaDal(a, f.data, f.konec);
}

/* Zbroj Agathysu */
const chraneni = new WeakMap();
function predZranenim(w) {
  if (!zapnuto("odvety") || !w?.activity || w.activity.type !== "attack") return;
  if (!/^m/.test(w.activity.actionType ?? "")) return;
  const maji = pole(w.hitTargets).map(doc).filter(t => Number(t.actor?.system.attributes?.hp?.temp) > 0 && druhu(t.actor, "agathys").length).map(t => t.uuid);
  if (maji.length) chraneni.set(w, maji);
}
async function poZraneni(w) {
  const maji = chraneni.get(w), utocnik = doc(w?.token);
  if (!maji || !utocnik) return;
  chraneni.delete(w);
  for (const uuid of maji) pozadej("agathys", { obrance: uuid, utocnik: utocnik.uuid });
}
naPraci("agathys", async ({ obrance, utocnik }, user) => {
  const kdo = doc(najdi(obrance)), komu = doc(najdi(utocnik));
  if (!smiZa(user, komu?.actor)) return;
  const u = druhu(kdo?.actor, "agathys")[0], item = u && zdrojUcinku(u), a = cinnost(item, "odveta");
  if (!a) return;
  await MidiQOL.completeActivityUse(a, { midiOptions: { targetUuids: [komu.uuid], ignoreUserTargets: true, spellLevel: urovenUcinku(u) || undefined, checkGMstatus: false, workflowOptions: { targetConfirmation: "none", noProvokeReaction: true } } }, { configure: false }, {});
});
/** Bez dočasných životů kouzlo končí. */
async function docasneZivoty(actor) {
  if (!jsemPJ() || !actor || Number(actor.system.attributes?.hp?.temp) > 0) return;
  const ids = druhu(actor, "agathys").map(u => u.id);
  // Chvíli počkat: při seslání může účinek přijít dřív než životy a odveta ještě potřebuje účinek přečíst.
  if (ids.length) setTimeout(bezpecne(async () => {
    if (Number(actor.system.attributes.hp.temp) > 0) return;
    const jeste = ids.filter(id => actor.effects.has(id));
    if (jeste.length) await actor.deleteEmbeddedDocuments("ActiveEffect", jeste);
  }), 4000);
}

/* Upíří dotyk */
async function vysaj(w) {
  const f = w?.item?.getFlag?.(ID, "vysaj");
  if (!f || !zapnuto("odvety") || w.aborted || !w.actor?.isOwner) return;
  let zraneni = 0;
  for (const z of w.damageList ?? []) zraneni += (z.damageDetail ?? []).reduce((s, d) => s + (d.type === "necrotic" ? Math.max(0, Number(d.value ?? d.damage) || 0) : 0), 0);
  const kolik = Math.floor(zraneni * f);
  if (kolik < 1) return;
  await w.actor.applyDamage([{ value: kolik, type: "healing" }]);
  await zprava(w.actor, w.item.name, `${esc(w.actor.name)} vysává <strong>${kolik}</strong> životů.`);
}
/** Dokud se na Upíří dotyk soustředíš, další klik už jen znovu udeří a pozici nestojí. */
function znovu({ activity, config }) {
  const item = activity?.item, id = item?.getFlag?.(ID, "znovu");
  if (!id || activity.id === id || config?.midiOptions?.rubNoveSeslani) return;
  const actor = item.actor, vlastni = actor?.items?.get(item.id);
  const drzi = pole(actor?.concentration?.items).some(i => i.id === item.id);
  if (!drzi || !vlastni) return;
  const a = vlastni.system.activities.get(id), dane = config?.midiOptions?.targetUuids, targetUuids = dane?.length ? pole(dane) : pole(game.user.targets).map(t => t.document.uuid);
  setTimeout(() => bezpecne(() => MidiQOL.completeActivityUse(a, { midiOptions: { targetUuids, ignoreUserTargets: true } }, { configure: false }, {}))(), 0);
  return false;
}

/* Světlo: nové seslání zhasne staré */
async function jenJedno(w) {
  if (!w?.item?.getFlag?.(ID, "jenJedno") || w.aborted) return;
  pozadej("jedno", { item: w.item.uuid, cile: pole(w.targets).map(t => doc(t).actor?.uuid) });
}
naPraci("jedno", async ({ item, cile }, user) => {
  const p = najdi(item);
  if (!smiZa(user, p?.actor)) return;
  const postavy = new Set([...game.actors, ...pole(canvas.scene?.tokens).map(t => t.actor)].filter(Boolean));
  for (const a of postavy) {
    if (cile?.includes(a.uuid)) continue;
    const ids = druhu(a, "svetlo").filter(u => zdrojUcinku(u)?.uuid === p.uuid).map(u => u.id);
    if (ids.length) await a.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
});

/* Aura na začátku tahu a hned po proměně */
// Proměna přidá na kartu použitelnou kopii aury, předloha sama použít nejde. Najít tedy tu, která jde.
const cinnaAura = item => pole(item.system.activities?.values?.() ?? []).map(a => (Array.isArray(a) ? a[1] : a)).find(a => a.midiProperties?.identifier === "aura" && a.canUse !== false) ?? null;
async function aura(item) {
  const f = item.getFlag(ID, "auraNaZacatku"), a = cinnaAura(item), token = item.actor.getActiveTokens()[0];
  if (!f || !a || !token || bezvladny(item.actor)) return;
  const cile = MidiQOL.findNearby(-1, token, f.dosah).map(doc).filter(t => zivoty(t.actor) > 0 && !t.hidden);
  if (!cile.length) return;
  await MidiQOL.completeActivityUse(a, { midiOptions: { targetUuids: cile.map(t => t.uuid), ignoreUserTargets: true, workflowOptions: { targetConfirmation: "none" } } }, { configure: false }, {});
}
async function novyTah(boj, zmena) {
  if (!zapnuto("aury") || !boj.started || !("turn" in zmena || "round" in zmena)) return;
  const actor = boj.combatant?.actor;
  await cekajiciKletba(boj);
  if (!actor || !mojeVec(actor)) return;
  for (const item of actor.items) if (item.getFlag(ID, "auraNaZacatku") && cinnaAura(item)) await aura(item);
}
async function poPromene(activity) {
  const item = activity?.item;
  if (activity?.type !== "enchant" || !item?.getFlag(ID, "auraNaZacatku") || !zapnuto("aury")) return;
  const vlastni = item.actor.items.get(item.id);
  setTimeout(bezpecne(() => vlastni && aura(vlastni)), 800);
}

export function initOdvety() {
  const zmenaPostavy = bezpecne(async (actor, zmena) => {
    const hp = zmena?.system?.attributes?.hp;
    if (!hp) return;
    if ("value" in hp) await smrt(actor);
    if ("temp" in hp) await docasneZivoty(actor);
  });
  Hooks.on("updateActor", zmenaPostavy);
  Hooks.on("updateActorDelta", (delta, zmena) => zmenaPostavy(delta.syntheticActor ?? delta.parent?.actor, zmena));
  Hooks.on("midi-qol.hitsChecked", predZranenim);
  Hooks.on("midi-qol.RollComplete", bezpecne(poZraneni));
  Hooks.on("midi-qol.RollComplete", bezpecne(vysaj));
  Hooks.on("midi-qol.RollComplete", bezpecne(jenJedno));
  Hooks.on("midi-qol.preTargeting", znovu);
  Hooks.on("updateCombat", bezpecne(novyTah));
  Hooks.on("dnd5e.postUseActivity", a => void poPromene(a));
}
export { bezvladny, hrac, druhu };
export const _zkouska = { smrt, kletbaDal, predZranenim, poZraneni, vysaj, znovu, novyTah };
