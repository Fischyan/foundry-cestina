// Říše upíra – zbraně družiny: mistrovství (Graze, Sap, Slow, Vex) a osobní zbraně, které se po zásahu
// samy zeptají a samy si vezmou svou cenu. Běží u toho, kdo útočí. Potřebuje Midi QOL.
//
// Osobní zbraň = předmět s vlajkou world.osobniZbran:
//   { nazev, typ, kostky: {"1":"2d6","8":"3d6"}, cena: {druh:"zivoty"|"bezLeceni"|"stuj"|"zadna", kolik}, text, kouzla: ["eldritch-blast"] }
// Použití hlídá předmět sám (system.uses). Žádný děj tu není, vše je v datech hry.

import { zapnuto } from "./funkce.js";
import { card } from "./ui.js";

const MOD = "rise-upira-pj";
const W = "world";
const CEKA = 30000; // po téhle době se okno samo zavře a útok pokračuje bez schopnosti
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const pole = (s) => [...(s ?? [])];
const doc = (t) => t?.document ?? t;
const midi = () => globalThis.MidiQOL;
const tah = () => (game.combat?.started ? `${game.combat.id}/${game.combat.round}/${game.combat.turn}` : null);

/** Účinek na cizí figurce zapíše PJ (přes Midi), na vlastní postavě ten, kdo útočí. */
const dejUcinek = (actor, data) => (actor.isOwner ? actor.createEmbeddedDocuments("ActiveEffect", [data]) : midi().createEffects({ actorUuid: actor.uuid, effects: [data], options: {} }));

/** Účinek do začátku nebo konce tvého příštího tahu. Mimo boj zmizí s prvním posunem času. */
const ucinek = (item, name, druh, zmeny, konec, dalsi = {}) => ({
  name,
  img: item.img,
  type: "base",
  origin: item.uuid,
  transfer: false,
  disabled: false,
  description: dalsi.popis ? `<p>${dalsi.popis}</p>` : "",
  duration: { value: null, units: "seconds", expiry: konec },
  system: { changes: zmeny.map(([key, value, type]) => ({ key, value: String(value), type, phase: "initial", priority: null })) },
  flags: { [W]: { rupZbran: { druh, cil: dalsi.cil ?? null, kdo: dalsi.kdo ?? null } }, dae: dalsi.dae ? { specialDuration: dalsi.dae } : {} }
});
const moje = (actor, druh) => pole(actor?.effects).filter((e) => e.getFlag(W, "rupZbran")?.druh === druh);

/* ------------------------------ Mistrovství ------------------------------ */

/** Mistrovství, kterým se právě útočilo. Hra ho nabídne, jen když ho postava umí. */
export function mistrovstvi(w) {
  if (w?.item?.type !== "weapon" || !w.attackRoll || w.actor?.type !== "character") return null;
  const zvolene = w.attackRoll.options?.mastery;
  if (zvolene) return zvolene;
  const umi = w.actor.system.traits?.weaponProf?.mastery?.value;
  return umi?.has?.(w.item.system.type?.baseItem) ? w.item.system.mastery || null : null;
}
const oprava = (w) => {
  const a = w.attackRoll?.options?.ability ?? w.activity?.ability;
  return Number(w.actor.system.abilities?.[a]?.mod) || 0;
};
const zranen = (w, t) => {
  const d = pole(w.damageList).find((x) => [x.targetUuid, x.tokenUuid].includes(t.uuid));
  // Když Midi seznam nemá, věříme zásahu: raději zpomalit navíc než vůbec.
  return d ? (d.damageDetail ?? []).reduce((s, x) => s + Math.max(0, x.value ?? x.damage ?? 0), 0) > 0 || (d.oldHP ?? 0) > (d.newHP ?? 0) : true;
};

const MISTR = {
  /** Mine a stejně zraní o opravu vlastnosti. */
  async graze(w, { vedle }) {
    const kolik = oprava(w);
    if (!vedle.length || kolik <= 0) return;
    const typ = pole(w.item.system.damage?.base?.types)[0] ?? w.item.system.damageType ?? "slashing";
    await midi().applyTokenDamage([{ damage: kolik, value: kolik, type: typ }], kolik, new Set(vedle), w.item, new Set(), { workflow: w, forceApply: false, updateOptions: { awaitDamageApplication: true } });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: w.actor }), content: `<p>Vedle, ale čepel stejně škrábne: <strong>${kolik}</strong> zranění.</p>` });
  },
  /** Zasažený má nevýhodu na svůj příští útok. */
  async sap(w, { zasah }) {
    for (const t of zasah) if (!moje(t.actor, "sap").length) await dejUcinek(t.actor, ucinek(w.item, "Otřesený", "sap", [["flags.midi-qol.disadvantage.attack.all", 1, "override"]], "sourceStart", { dae: ["1Attack"], popis: "Příští útok má s nevýhodou." }));
  },
  /** Zasažený a zraněný je o 3 metry pomalejší. */
  async slow(w, { zasah }) {
    for (const t of zasah) {
      if (!zranen(w, t) || moje(t.actor, "slow").length) continue;
      const m = t.actor.system.attributes?.movement?.units === "ft" ? -10 : -3;
      await dejUcinek(t.actor, ucinek(w.item, "Zpomalený", "slow", [["system.attributes.movement.bonus", m, "add"]], "sourceStart", { popis: "Rychlost je o 3 metry nižší." }));
    }
  },
  /** Další útok na stejný cíl máš s výhodou. */
  async vex(w, { zasah }) {
    for (const t of zasah) {
      if (!zranen(w, t)) continue;
      const stare = moje(w.actor, "vex").filter((e) => e.getFlag(W, "rupZbran").cil === t.uuid);
      if (stare.length) await w.actor.deleteEmbeddedDocuments("ActiveEffect", stare.map((e) => e.id));
      await dejUcinek(w.actor, ucinek(w.item, "Máš ho v hledáčku", "vex", [["flags.midi-qol.advantage.attack.all", `targetUuid === "${t.uuid}"`, "override"]], "sourceEnd", { cil: t.uuid, popis: "Další útok na stejný cíl máš s výhodou." }));
    }
  }
};

async function poUtoku(w) {
  if (!zapnuto("mistrovstvi")) return;
  const fn = MISTR[mistrovstvi(w)];
  if (!fn || w.aborted) return;
  const zasah = pole(w.hitTargets).map(doc).filter((t) => t?.actor);
  const trefeni = new Set(zasah.map((t) => t.uuid));
  const vedle = pole(w.targets).map(doc).filter((t) => t?.actor && !trefeni.has(t.uuid));
  await fn(w, { zasah, vedle });
}

/** Výhoda z Vex platí na jediný útok: jakmile je kostka hozená, zmizí. */
async function poHodu(w) {
  if (!w?.attackRoll || !w.actor?.isOwner) return;
  const cile = pole(w.targets).map((t) => doc(t).uuid);
  const pryc = moje(w.actor, "vex").filter((e) => cile.includes(e.getFlag(W, "rupZbran").cil));
  if (pryc.length) await w.actor.deleteEmbeddedDocuments("ActiveEffect", pryc.map((e) => e.id));
}

/* ----------------------------- Osobní zbraně ----------------------------- */

const slug = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
/** Kostky podle úrovně: platí nejvyšší hranice, kterou postava dosáhla. */
export function kostky(tabulka, uroven) {
  const k = Object.keys(tabulka ?? {}).map(Number).filter((n) => n <= uroven).sort((a, b) => b - a)[0];
  return k === undefined ? null : tabulka[k];
}
/** Osobní zbraň, která se smí ozvat u tohohle útoku: útočí se s ní, nebo kouzlem, které přes ni jde. */
export function osobni(w) {
  if (!w?.item || !w.actor) return null;
  const f = w.item.getFlag?.(W, "osobniZbran");
  if (f) return { item: w.item, f };
  if (w.item.type !== "spell") return null;
  const jm = [w.item.system.identifier, slug(w.item.name)];
  for (const i of w.actor.items) {
    const g = i.type === "weapon" && i.getFlag(W, "osobniZbran");
    if (g && i.system.equipped && i.system.attuned !== false && g.kouzla?.some((k) => jm.includes(k))) return { item: i, f: g };
  }
  return null;
}
const pouzito = new Map(); // postava → tah, ve kterém už schopnost padla nebo ji hráč odmítl

const CENA_TEXT = {
  zivoty: (c) => `Vezme si ${c.kolik} životy.`,
  bezLeceni: () => "Do konce tvého příštího tahu tě nepůjde vyléčit.",
  stuj: () => "Do konce tvého příštího tahu se nepohneš z místa a záříš.",
  zadna: () => ""
};
async function zaplat(actor, item, c) {
  if (c?.druh === "zivoty") return actor.update({ "system.attributes.hp.value": Math.max(0, actor.system.attributes.hp.value - (Number(c.kolik) || 0)) });
  if (c?.druh === "bezLeceni") return dejUcinek(actor, ucinek(item, "Nejde vyléčit", "cena", [["system.traits.di.value", "healing", "add"]], "sourceEnd", { popis: CENA_TEXT.bezLeceni() }));
  if (c?.druh === "stuj") return dejUcinek(actor, ucinek(item, "Stojíš a záříš", "cena", [["system.attributes.movement.multiplier", 0, "override"]], "sourceEnd", { popis: CENA_TEXT.stuj() }));
}

async function zeptejSe(item, f, vzorec, zbyva) {
  const { DialogV2 } = foundry.applications.api;
  const typ = CONFIG.DND5E.damageTypes?.[f.typ]?.label ?? f.typ;
  return DialogV2.confirm({
    window: { title: `${item.name}: ${f.nazev}` },
    content: `<p>Zásah! Přidat <strong>${esc(vzorec)}</strong> (${esc(typ)})?</p><p>${esc(CENA_TEXT[f.cena?.druh]?.(f.cena) ?? "")}</p><p>Zbývá: ${zbyva}×</p>`,
    yes: { label: f.nazev, icon: "fa-solid fa-burst" },
    no: { label: "Teď ne", icon: "fa-solid fa-xmark", default: true },
    rejectClose: false,
    render: (ev, okno) => setTimeout(() => (okno ?? ev?.target)?.close?.(), CEKA)
  });
}

/** Po hodu na zranění, ještě než se zapíše: přidá kostky, odečte použití a vezme cenu. */
async function poZraneni(w) {
  if (!zapnuto("osobniZbrane") || !w.attackRoll || !pole(w.hitTargets).length || w.isFumble) return;
  const o = osobni(w);
  if (!o) return;
  const { item, f } = o;
  const zbyva = Number(item.system.uses?.value) || 0;
  if (zbyva < 1) return;
  const ted = tah();
  if (ted && pouzito.get(w.actor.uuid) === ted) return;
  const vzorec = kostky(f.kostky, Number(w.actor.system.details?.level) || 1);
  if (!vzorec) return;
  const ano = await zeptejSe(item, f, vzorec, zbyva);
  // Odmítnutí platí jen pro tenhle zásah: v tomtéž tahu může přijít lepší, třeba kritický.
  if (!ano) return;
  pouzito.set(w.actor.uuid, ted);
  const Hod = CONFIG.Dice.DamageRoll;
  const hod = new Hod(vzorec, w.actor.getRollData(), { type: f.typ, flavor: f.nazev, isCritical: !!w.isCritical });
  await hod.evaluate();
  await w.setBonusDamageRolls([...pole(w.bonusDamageRolls), hod]);
  await item.update({ "system.uses.spent": (Number(item.system.uses?.spent) || 0) + 1 });
  await zaplat(w.actor, item, f.cena);
}

/** První použití za den připomene PJ, že zbraň něco stojí i svět. Co přesně, ví jen příprava. */
async function pripomen(item, zmeny) {
  const spent = zmeny?.system?.uses?.spent;
  if (!game.users.activeGM?.isSelf || !zapnuto("osobniZbrane") || spent !== 1 || !item.getFlag(W, "osobniZbran") || item.parent?.type !== "character") return;
  await ChatMessage.create({
    whisper: ChatMessage.getWhisperRecipients("GM"),
    content: card({ kind: "auto", icon: "fa-burst", title: `${esc(item.parent.name)}: ${esc(item.getFlag(W, "osobniZbran").nazev)}`, body: "<p>Dnes poprvé. Cenu pro postavu už si zbraň vzala sama. Podívej se do přípravy, jestli to stálo něco i svět.</p>" })
  });
}

const bezpecne = (fn) => async (...a) => {
  try {
    await fn(...a);
  } catch (e) {
    // Útok musí doběhnout, i kdyby se tahle část nepovedla.
    console.error(MOD, e);
  }
};

export function initZbrane() {
  Hooks.on("midi-qol.AttackRollComplete", bezpecne(poHodu));
  Hooks.on("midi-qol.DamageRollComplete", bezpecne(poZraneni));
  Hooks.on("midi-qol.RollComplete", bezpecne(poUtoku));
  Hooks.on("updateItem", bezpecne(pripomen));
}
export const _zkouska = { poHodu, poZraneni, poUtoku, pouzito, pripomen };
