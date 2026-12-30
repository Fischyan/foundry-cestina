/** Kolem boje: sbírání šípů, přeskakování mrtvých a skrytý kurzor PJ. */
import { ID, zapnuto, pole, jsemPJ, bezpecne, zprava, esc } from "./spolecne.js";

/* ------------------------------ šípy ------------------------------ */
const jeStrelivo = i => i.type === "consumable" && i.system.type?.value === "ammo" && !i.system.properties?.has?.("mgc");
const hrdinove = boj => [...new Set(pole(boj.combatants).map(c => c.actor).filter(a => a?.type === "character"))];

/** Na začátku boje si zapamatuje, kolik kdo má střeliva. */
export async function spocitej(boj) {
  if (!jsemPJ() || !zapnuto("sipy") || !boj.started || boj.getFlag(ID, "strelivo")) return;
  const s = {};
  for (const a of hrdinove(boj)) {
    const veci = a.items.filter(jeStrelivo).map(i => ({ id: i.id, kolik: Number(i.system.quantity) || 0, data: i.toObject() }));
    if (veci.length) s[a.id] = veci;
  }
  await boj.setFlag(ID, "strelivo", s);
}
/** 1 šíp, 2 šípy, 5 šípů: jméno věci neumíme skloňovat, proto jen „kusů“. */
const kusu = n => (n === 1 ? "1 kus" : n > 1 && n < 5 ? `${n} kusy` : `${n} kusů`);

export async function posbirej(boj) {
  const s = boj.getFlag(ID, "strelivo");
  if (!jsemPJ() || !zapnuto("sipy") || !s) return;
  for (const [id, veci] of Object.entries(s)) {
    const a = game.actors.get(id);
    for (const v of a ? veci : []) {
      const i = a.items.get(v.id), ted = Number(i?.system.quantity) || 0, chybi = v.kolik - ted;
      if (chybi < 1) continue;
      const hod = await new Roll(`${chybi}d2cs2`).evaluate();
      const nasel = hod.total;
      if (nasel > 0) {
        if (i) await i.update({ "system.quantity": ted + nasel });
        else await a.createEmbeddedDocuments("Item", [foundry.utils.mergeObject(v.data, { "system.quantity": nasel }, { inplace: false })], { keepId: true });
      }
      const nazev = esc(i?.name ?? v.data.name);
      await zprava(a, "Sbírání střeliva", nasel ? `${esc(a.name)} má po boji zpátky ${kusu(nasel)} z ${chybi} (${nazev}). Zbytek je zlomený nebo ztracený.` : `${nazev}: z ${chybi} vystřelených se nenašlo nic použitelného.`);
    }
  }
}

/* ------------------------------ mrtví v pořadí ------------------------------ */
async function preskakuj() {
  if (!jsemPJ() || !zapnuto("mrtvi")) return;
  const klic = CONFIG.Combat?.documentClass?.CONFIG_SETTING ?? "combatTrackerConfig";
  const ted = game.settings.get("core", klic);
  if (ted && ted.skipDefeated !== true) await game.settings.set("core", klic, { ...(ted.toObject?.() ?? ted), skipDefeated: true });
}

/* ------------------------------ kurzor PJ ------------------------------ */
function skryjKurzor() {
  if (!game.user.isGM || game.user.__rubKurzor) return;
  const puvodni = game.user.broadcastActivity;
  if (typeof puvodni !== "function") return;
  Object.defineProperty(game.user, "__rubKurzor", { value: true });
  game.user.broadcastActivity = function (data = {}, ...dalsi) {
    if (zapnuto("kurzor") && data && "cursor" in data) data = { ...data, cursor: null };
    return puvodni.call(this, data, ...dalsi);
  };
}

export function initStul() {
  Hooks.on("updateCombat", bezpecne(boj => spocitej(boj)));
  Hooks.on("deleteCombat", bezpecne(posbirej));
  Hooks.on(`${ID}.zmena`, bezpecne(async id => { if (id === "mrtvi") await preskakuj(); }));
  preskakuj().catch(e => console.error(ID, e));
  skryjKurzor();
}
export const _zkouska = { preskakuj, skryjKurzor };
