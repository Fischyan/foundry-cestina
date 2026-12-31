/** Legendární akce a doupě: po cizím tahu se hra PJ zeptá, co nestvůra udělá, a rovnou to provede i s odečtením. */
import { ID, zapnuto, pole, jsemPJ, bezpecne, zivoty, esc } from "./spolecne.js";
import { bezvladny } from "./odvety.js";

const druh = a => a?.activation?.type;
const cinnosti = (actor, typ) => pole(actor.items).flatMap(i => pole(i.system?.activities?.values?.()).filter(a => druh(a) === typ && !a.midiProperties?.automationOnly).map(a => ({ i, a })));
const bojova = i => pole(i.system?.activities?.values?.()).find(a => ["attack", "save", "damage"].includes(a.type) && !a.midiProperties?.automationOnly && !["legendary", "lair", "reaction"].includes(druh(a)));
const zbran = r => i => i.type === "weapon" && r.test(`${i.system.identifier} ${i.name}`);
const vec = r => i => i.type !== "spell" && r.test(`${i.system.identifier} ${i.name}`);
const kouzlo = f => i => i.type === "spell" && f(Number(i.system.level) || 0, i.system.identifier);
/** Akce, které jen říkají „zaútočí“ nebo „sešle“: čím se to provede. */
const CIM = {
  attack: zbran(/./), arrow: zbran(/arrow|šíp/i), slam: zbran(/slam|úder/i), "tail-attack": zbran(/tail|ocas/i), pounce: zbran(/rend|rvání/i), onslaught: zbran(/claw|tail|dráp|ocas/i), lash: zbran(/tentacle|chapad/i),
  "tentacle-attack-or-fling": vec(/^(tentacle|fling) /i), "lantern-blast": vec(/^lantern-blast /), "a-torch-or-lantern-hanging-in-the-room-emits-one-": vec(/^lantern-blast /), "pacifying-touch": zbran(/pacifying/), "psychic-drain": vec(/consume-memories/),
  "guiding-light": kouzlo((_u, id) => id === "guiding-bolt"), "holy-bolt": kouzlo((_u, id) => id === "guiding-bolt"), cantrip: kouzlo(u => u === 0), "cast-a-spell": kouzlo(u => u > 0)
};
/** Tady se bojovat nedá, i když mají záchranu. */
const NEBOJOVA = ["counterspell", "scrying", "detect-thoughts", "polymorph", "shield"];
const SPOJENEC = ["command"]; // útočí spojenec, zranění navíc se jen hodí
const ZDARMA = ["guiding-light", "holy-bolt"];
const hole = j => String(j ?? "").replace(/\s*\(legendární\)/i, "").replace(/^(Zranění|Útok|Záchrana):\s*/i, "");
/** Nabídka pro jednu nestvůru: každá možnost je jedna řádka. */
export function nabidka(actor, typ, zbyva = Infinity) {
  const r = [];
  for (const { i, a } of cinnosti(actor, typ)) {
    const cena = typ === "legendary" ? Number(a.activation.value) || 1 : 0, id = i.system.identifier;
    if (cena > zbyva) continue;
    const f = a.type === "utility" && CIM[id], cim = f ? pole(actor.items).filter(x => x !== i && f(x) && !NEBOJOVA.includes(x.system.identifier) && bojova(x)).sort((x, y) => (y.system.level ?? 0) - (x.system.level ?? 0)).slice(0, 10) : [];
    if (!cim.length) r.push({ jm: hole(i.name), cena, a, terc: ["attack", "save", "damage"].includes(a.type) && !SPOJENEC.includes(id) });
    for (const x of cim) {
      // Věc s víc druhy výboje dá na výběr každý zvlášť.
      const vse = x.type === "feat" ? pole(x.system.activities.values()).filter(q => ["attack", "save", "damage"].includes(q.type) && !q.midiProperties?.automationOnly) : [bojova(x)];
      for (const b of vse.length > 1 && x.system.identifier === "lantern-blast" ? vse : [vse[0]]) r.push({ jm: `${hole(i.name)}${hole(i.name) === x.name ? "" : `: ${x.name}`}${b.name && vse.length > 1 && x.system.identifier === "lantern-blast" ? `, ${hole(b.name)}` : ""}`, cena, a, pak: b, zdarma: ZDARMA.includes(id), terc: true });
    }
  }
  return r;
}
/** Živí nepřátelé nestvůry, nejbližší první. */
function cile(token) {
  const m = t => { try { return MidiQOL.computeDistance(token.object, t.object, { wallsBlock: false }); } catch { return 999; } };
  return pole(token.parent?.tokens).filter(t => t.actor && t.id !== token.id && t.disposition * token.disposition < 0 && !t.hidden && zivoty(t.actor) > 0).map(t => ({ t, m: m(t) })).sort((a, b) => a.m - b.m);
}
let okno = null, posledni = 0;
async function zeptej(c, typ, text) {
  const token = c.token, actor = c.actor, zbyva = Number(actor.system.resources?.legact?.value) || 0;
  const volby = nabidka(actor, typ, typ === "legendary" ? zbyva : Infinity);
  if (!volby.length) return;
  const koho = cile(token), moje = ++posledni;
  const v = await foundry.applications.api.DialogV2.wait({
    window: { title: typ === "legendary" ? `${actor.name}: legendární akce` : `${actor.name}: doupě` }, position: { width: 420 }, rejectClose: false,
    content: `<p>${text}</p>${volby.map((o, n) => `<label style="display:block;margin:.2rem 0"><input type="radio" name="co" value="${n}" ${n ? "" : "checked"}> ${esc(o.jm)}${o.cena > 1 ? ` (stojí ${o.cena})` : ""}</label>`).join("")}
      ${koho.length ? `<label style="display:block;margin-top:.5rem">Na koho: <select name="cil">${koho.map(({ t, m }) => `<option value="${t.uuid}">${esc(t.name)} (${m.toLocaleString("cs", { maximumFractionDigits: 1 })} m)</option>`).join("")}</select></label>` : ""}`,
    buttons: [{ action: "ano", label: "Provést", callback: (_e, tl) => ({ n: Number(tl.form.elements.co.value), cil: tl.form.elements.cil?.value }) }, { action: "ne", label: "Teď nic", default: true, callback: () => null }],
    render: (_e, d) => { okno = d; }
  }).catch(() => null);
  if (moje === posledni) okno = null;
  const o = v && volby[v.n];
  if (o) await proved(o, v.cil);
}
async function proved(o, cil) {
  const mid = { targetUuids: o.terc && cil ? [cil] : [], ignoreUserTargets: true, workflowOptions: { notReaction: true, targetConfirmation: "none" } };
  const plocha = x => !!x.target?.template?.type;
  const pouzij = (x, volby = {}) => MidiQOL.completeActivityUse(x, { ...volby, midiOptions: plocha(x) ? { workflowOptions: { notReaction: true } } : mid }, { configure: false }, {});
  // Napřed samotná akce: ukáže se na kartě a odečte se cena.
  await pouzij(o.a);
  if (o.pak) await pouzij(o.pak, o.zdarma ? { consume: { spellSlot: false } } : {});
}
async function tahSkoncil(boj, pred) {
  if (!jsemPJ() || !boj.started || !zapnuto("legendy")) return;
  // Otevřené okno z minulého tahu už neplatí.
  const stare = okno; okno = null; stare?.close?.();
  if (!pred?.combatantId || pred.round > boj.round || (pred.round === boj.round && pred.turn >= boj.turn)) return;
  const klic = `${boj.round}.${boj.turn}`, plati = () => boj.started && `${boj.round}.${boj.turn}` === klic;
  const zije = c => c.actor && c.token && !c.hidden && c.actor.type === "npc" && zivoty(c.actor) > 0 && !bezvladny(c.actor);
  const pred20 = pred.round < boj.round || Number(boj.combatants.get(pred.combatantId)?.initiative) >= 20;
  if (pred20 && Number(boj.combatant?.initiative) < 20) for (const c of boj.combatants) if (plati() && zije(c)) await zeptej(c, "lair", "Je iniciativa 20. Co udělá doupě?");
  for (const c of boj.combatants) {
    const zbyva = Number(c.actor?.system.resources?.legact?.value) || 0;
    if (!plati() || !zije(c) || c.id === pred.combatantId || !(zbyva > 0)) continue;
    await zeptej(c, "legendary", `Skončil cizí tah. Zbývá legendárních akcí: ${zbyva}.`);
  }
}
export function initLegendy() { Hooks.on("combatTurnChange", bezpecne(tahSkoncil)); }
export const _zkouska = { cile, proved, tahSkoncil };
