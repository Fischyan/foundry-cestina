/** Pochodně, lampy a lucerny: klik zapálí, další zhasne, čas ve hře je spaluje a pak spotřebují kus nebo láhev oleje. */
import { ID, zapnuto, doc, pole, jsemPJ, bezpecne, zprava, esc } from "./spolecne.js";
import { bezvladny } from "./odvety.js";

const OLEJ = ["oil", "lampovy-olej-lahev"];
const ted = () => game.time.worldTime;
const ohne = actor => pole(actor?.effects).filter(u => u.getFlag(ID, "druh") === "ohen");
const vecOhne = u => u.parent?.items?.get(u.getFlag(ID, "ohen")?.item);
const zbyvaDo = u => Math.max(0, (Number(u.getFlag(ID, "ohen")?.konec) || 0) - ted());
const minut = s => { const m = Math.max(1, Math.round(s / 60)); const h = Math.round(m / 6) / 10; return m >= 120 ? `${h.toLocaleString("cs")} ${Number.isInteger(h) && h >= 5 ? "hodin" : "hodiny"}` : m >= 60 ? `${m === 60 ? "1 hodinu" : `1 hodinu a ${m - 60} min`}` : `${m} min`; };
const uber = async item => { const n = Number(item.system.quantity) || 0; return n > 1 ? item.update({ "system.quantity": n - 1 }) : item.delete(); };

async function zhasni(u, duvod) {
  const item = vecOhne(u), zbyva = zbyvaDo(u), actor = u.parent;
  await u.delete({ rubHotovo: true });
  if (item && zbyva > 0) await item.setFlag(ID, "zbyva", zbyva);
  if (duvod !== false) await zprava(actor, item?.name ?? u.name, duvod ?? `Zhasnuto. Zbývá světla na ${minut(zbyva)}.`);
}
async function zapal(item) {
  const actor = item.actor, f = item.getFlag(ID, "svetlo"), predloha = item.effects.find(e => e.getFlag(ID, "druh") === "ohen");
  if (!predloha) return;
  if (!(Number(item.system.quantity ?? 1) > 0)) return void ui.notifications.warn(`${item.name}: už žádná nezbývá.`);
  let zbyva = Number(item.getFlag(ID, "zbyva")) || 0, navic = "";
  if (zbyva <= 0 && f.olej) {
    const olej = OLEJ.map(id => actor.items.find(i => i.system.identifier === id && Number(i.system.quantity) > 0)).find(Boolean);
    if (!olej) return void ui.notifications.warn(`${item.name}: nemáš žádný olej.`);
    const zbude = Number(olej.system.quantity) - 1;
    await uber(olej);
    navic = ` Do lampy přišla jedna láhev oleje, zbývají ${zbude}.`.replace("zbývají 1.", "zbývá 1.").replace(/zbývají (0|[5-9]|\d\d+)\./, "zbývá $1.");
  }
  if (zbyva <= 0) zbyva = f.sekund;
  // V ruce svítí vždy jen jedno světlo.
  for (const u of ohne(actor)) await zhasni(u, false);
  await item.setFlag(ID, "zbyva", zbyva);
  const data = predloha.toObject();
  delete data._id;
  foundry.utils.mergeObject(data, { transfer: false, disabled: false, origin: item.uuid, duration: { value: zbyva, units: "seconds", expiry: null }, flags: { [ID]: { ohen: { item: item.id, konec: ted() + zbyva } } } });
  await actor.createEmbeddedDocuments("ActiveEffect", [data]);
  await zprava(actor, item.name, `${esc(actor.name)} rozsvěcí. Světla je na ${minut(zbyva)}.${navic}`);
}
/** Klik na věc, která svítí: o všechno se postará doplněk, Midi už nic nepočítá. */
function klik({ activity }) {
  const item = activity?.item;
  if (!zapnuto("svetla") || !item?.getFlag?.(ID, "svetlo") || activity.midiProperties?.identifier !== "svetlo") return;
  const vlastni = item.actor?.items?.get(item.id);
  if (!vlastni) return false;
  const hori = ohne(item.actor).find(u => u.getFlag(ID, "ohen")?.item === item.id);
  setTimeout(() => bezpecne(() => (hori ? zhasni(hori) : zapal(vlastni)))(), 0);
  return false;
}

/** Všechny postavy a figurky, u kterých může něco hořet. */
const svitici = () => new Set([...game.actors.filter(a => a.type === "character"), ...game.scenes.contents.flatMap(s => pole(s.tokens).filter(t => !t.actorLink && t.delta?.effects?.size).map(t => t.actor))].filter(Boolean));
let bezi = Promise.resolve();
async function cas() {
  if (!jsemPJ() || !zapnuto("svetla")) return;
  for (const a of svitici()) for (const u of ohne(a)) {
    const f = u.getFlag(ID, "ohen"), item = vecOhne(u), s = item?.getFlag(ID, "svetlo"), zbyva = f ? f.konec - ted() : null;
    if (!f || (item && !s)) continue;
    if (zbyva <= 0 || !item) {
      const jmeno = item?.name ?? u.name;
      await u.delete({ rubHotovo: true });
      if (!item) continue;
      if (s.olej) { await item.setFlag(ID, "zbyva", 0); await zprava(a, jmeno, "Došel olej a světlo zhaslo. Další kliknutí dolije novou láhev."); continue; }
      const zbude = Math.max(0, (Number(item.system.quantity) || 0) - 1);
      await item.setFlag(ID, "zbyva", 0);
      await uber(item);
      await zprava(a, jmeno, `Dohořela a zhasla. ${zbude ? `Další zbývá v batohu (${zbude}×).` : "Byla poslední."}`);
    } else if (!f.dohoriva && zbyva <= s.sekund / 6) {
      const zmeny = pole(u.system.changes).map(z => ({ ...(z.toObject?.() ?? z) })).map(z => (/light\.(bright|dim)$/.test(z.key) ? { ...z, value: String(Number(z.value) / 2) } : z));
      await u.update({ "system.changes": zmeny, [`flags.${ID}.ohen.dohoriva`]: true });
      await zprava(a, item.name, `Dohořívá a svítí už jen na polovinu. Zbývá ${minut(zbyva)}.`);
    }
  }
}
/** Účinek zrušený ručně je totéž co zhasnutí: zbylý čas zůstane. */
async function zruseno(u, volby, userId) {
  if (userId !== game.user.id || volby?.rubHotovo || u.getFlag(ID, "druh") !== "ohen") return;
  const item = vecOhne(u), z = zbyvaDo(u);
  if (item && z > 0) await item.setFlag(ID, "zbyva", z);
}
/** Dech zimy: obyčejné ohně kolem zhasnou na začátku jeho tahu. */
async function dech(boj) {
  const t = boj.combatant?.token, dosah = Math.max(0, ...pole(t?.actor?.items).map(i => Number(i.getFlag(ID, "zhasina")) || 0));
  if (!jsemPJ() || !zapnuto("svetla") || !boj.started || !dosah || bezvladny(t.actor)) return;
  for (const x of MidiQOL.findNearby(null, t.object, dosah).map(doc)) for (const u of ohne(x.actor)) await zhasni(u, "Ledový dech světlo sfoukl.");
}

export function initSvetla() {
  Hooks.on("midi-qol.preTargeting", klik);
  Hooks.on("updateWorldTime", () => { bezi = bezi.then(bezpecne(cas)); });
  Hooks.on("deleteActiveEffect", bezpecne(zruseno));
  Hooks.on("combatTurnChange", bezpecne(dech));
}
export const _zkouska = { klik, cas, zapal, zhasni };
