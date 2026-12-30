/** Zápis knihovny na karty: nanečisto, naostro a zpátky. Původní podoba každého předmětu zůstává v deníku jen pro PJ. */
import { uprav, KNIHOVNA, VERZE } from "./knihovna.js";
import { ID, zapnuto } from "./spolecne.js";

const DENIK = "Záloha účinků před úpravou (nemazat)";
const nahrad = o => { const F = foundry.data.operators?.ForcedReplacement; return F ? (F.create?.(o) ?? new F(o)) : o; };
const denik = () => game.journal.find(j => j.getFlag(ID, "zaloha"));

/** Všichni, kdo mají něco na kartě: postavy světa a figurky s vlastní kopií karty. */
function* karty({ jen } = {}) {
  for (const a of game.actors) if (!a.flags?.["rise-upira-pasti"] && (!jen || jen.includes(a.id) || jen.includes(a.type))) yield a;
}
const poradi = c => Object.fromEntries(Object.entries(c));

export function nanecisto(moznosti = {}) {
  const kde = [];
  for (const a of karty(moznosti)) for (const i of a.items) if (uprav(i.toObject())) kde.push({ kdo: a.name, typ: a.type, co: i.name, oznaceni: i.system.identifier, uuid: i.uuid });
  if (!moznosti.jen) for (const i of game.items) if (uprav(i.toObject())) kde.push({ kdo: "(předměty světa)", co: i.name, oznaceni: i.system.identifier, uuid: i.uuid });
  return kde;
}

const poleUcinku = e => ({ _id: e._id, name: e.name, description: e.description ?? "", statuses: e.statuses ?? [], transfer: !!e.transfer, duration: { value: e.duration?.value ?? null, units: e.duration?.units ?? "seconds", expiry: e.duration?.expiry ?? null }, system: { changes: e.system?.changes ?? [] } });

async function prepis(i, novy) {
  const maUcinky = new Set(i.effects.map(e => e.id));
  const vytvor = novy.effects.filter(e => !maUcinky.has(e._id)), zmen = novy.effects.filter(e => maUcinky.has(e._id));
  // Napřed účinky, aby na ně činnosti měly co ukazovat.
  if (vytvor.length) await i.createEmbeddedDocuments("ActiveEffect", vytvor, { keepId: true });
  if (zmen.length) await i.updateEmbeddedDocuments("ActiveEffect", zmen.map(e => ({ ...poleUcinku(e), flags: e.flags ?? {} })));
  const data = { "system.activities": nahrad(poradi(novy.system.activities ?? {})), [`flags.${ID}`]: nahrad(novy.flags[ID]) };
  if (!Object.keys(novy.system.activities ?? {}).length) delete data["system.activities"];
  if (novy.system.damage) data["system.damage"] = novy.system.damage;
  if (novy.system.target?.affects?.special === "-self") data["system.target.affects"] = novy.system.target.affects;
  if (novy.system.uses && JSON.stringify(novy.system.uses) !== JSON.stringify(i.toObject().system.uses)) data["system.uses"] = novy.system.uses;
  await i.update(data);
}

export async function zapis(moznosti = {}) {
  if (!game.user.isGM) return;
  const vse = [], zaloha = {};
  for (const x of nanecisto(moznosti)) {
    const i = await fromUuid(x.uuid), pred = i.toObject(), novy = uprav(pred);
    if (!novy) continue;
    zaloha[x.uuid] = { activities: pred.system.activities, effects: pred.effects, damage: pred.system.damage, uses: pred.system.uses, affects: pred.system.target?.affects };
    vse.push([i, novy, x]);
  }
  if (!vse.length) return { zapsano: 0, chyby: [] };
  // Záloha napřed. Každý zápis má vlastní stránku, starší se nepřepíše.
  const d = denik() ?? await JournalEntry.create({ name: DENIK, ownership: { default: 0 }, flags: { [ID]: { zaloha: true } } });
  await d.createEmbeddedDocuments("JournalEntryPage", [{ name: new Date().toISOString().slice(0, 16).replace("T", " "), type: "text", text: { format: 1, content: `<pre>${foundry.utils.escapeHTML(JSON.stringify(zaloha))}</pre>` } }]);
  const chyby = [];
  let zapsano = 0;
  for (const [i, novy, x] of vse) {
    try { await prepis(i, novy); zapsano++; } catch (e) { chyby.push({ ...x, chyba: e.message }); console.error(ID, x, e); }
  }
  return { zapsano, chyby };
}

/** Vrátí karty do podoby před prvním zápisem. */
export async function vrat({ jen } = {}) {
  const d = denik();
  if (!game.user.isGM || !d) return { vraceno: 0 };
  const cti = s => { const e = document.createElement("div"); e.innerHTML = s; return JSON.parse(e.textContent); };
  const vse = {};
  for (const s of [...d.pages].sort((a, b) => b.name.localeCompare(a.name))) Object.assign(vse, cti(s.text.content));
  let vraceno = 0;
  for (const [uuid, z] of Object.entries(vse)) {
    const i = await fromUuid(uuid);
    if (!i || !i.getFlag(ID, "verze") || (jen && !jen.includes(i.actor?.id))) continue;
    const pryc = i.effects.filter(e => !z.effects.some(x => x._id === e.id)).map(e => e.id);
    if (pryc.length) await i.deleteEmbeddedDocuments("ActiveEffect", pryc);
    const maji = z.effects.filter(x => i.effects.has(x._id));
    if (maji.length) await i.updateEmbeddedDocuments("ActiveEffect", maji.map(x => ({ ...poleUcinku(x), flags: nahrad(x.flags ?? {}) })));
    const data = { "system.activities": nahrad(z.activities ?? {}), [`flags.${ID}`]: nahrad({}) };
    if (z.damage) data["system.damage"] = z.damage;
    if (z.uses) data["system.uses"] = { max: z.uses.max ?? "", recovery: z.uses.recovery ?? [] };
    if (z.affects) data["system.target.affects"] = nahrad(z.affects);
    await i.update(data);
    vraceno++;
  }
  return { vraceno };
}

/** Nové kouzlo na kartě dostane všechno rovnou při vložení. */
export function initZapis() {
  Hooks.on("preCreateItem", (i, _data, _volby, userId) => {
    if (userId !== game.user.id || !zapnuto("noveKarty") || i.pack) return;
    const novy = uprav(i.toObject());
    if (!novy) return;
    i.updateSource({ "system.activities": nahrad(novy.system.activities ?? {}), effects: novy.effects, "system.target": novy.system.target, ...(novy.system.uses ? { "system.uses": novy.system.uses } : {}), ...(novy.system.damage ? { "system.damage": novy.system.damage } : {}), [`flags.${ID}`]: novy.flags[ID] });
  });
}
export { KNIHOVNA, VERZE };
