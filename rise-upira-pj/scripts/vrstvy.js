// Říše upíra – na zbrani drží jen jedna vrstva (olej, runa, krev, ostří): nová setře starou.
// Vrstva se pozná vlajkou world.rupVrstva na účinku (true / false). Bez vlajky podle toho, že jde o dočasný
// přídavek ke zranění zbraní, který nevznikl z kouzla ani ze schopnosti. Podle jména se nepozná nic.

import { zapnuto } from "./funkce.js";
import { card } from "./ui.js";

const W = "world";
const KLIC = /^system\.bonuses\.[mr]wak\.damage$/;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

const zdroj = (e) => {
  try {
    const d = fromUuidSync(e.origin, { strict: false });
    return d?.documentName === "Item" ? d : (d?.item ?? (d?.parent?.documentName === "Item" ? d.parent : null));
  } catch {
    return null;
  }
};

/** Je tenhle účinek vrstva na zbrani? */
export function jeVrstva(e) {
  const vlajka = e.getFlag?.(W, "rupVrstva");
  if (vlajka !== undefined) return !!vlajka;
  if (e.parent?.documentName !== "Actor" || e.transfer || e.disabled) return false;
  if (!(e.duration?.value > 0 || e.duration?.seconds > 0)) return false;
  const zmeny = e.system?.changes ?? e.changes ?? [];
  if (!zmeny.some((c) => KLIC.test(c.key))) return false;
  const z = zdroj(e);
  return !z || z.type === "consumable" || z.type === "loot";
}

/** Po nové vrstvě smaže všechny starší na stejné bytosti. Vrací jména smazaných. */
export async function setri(e) {
  if (!jeVrstva(e)) return [];
  const actor = e.parent;
  const stare = [...actor.effects].filter((x) => x.id !== e.id && jeVrstva(x));
  if (!stare.length) return [];
  const jmena = stare.map((x) => x.name);
  await actor.deleteEmbeddedDocuments("ActiveEffect", stare.map((x) => x.id));
  const komu = game.users.filter((u) => u.isGM || actor.testUserPermission(u, "OWNER")).map((u) => u.id);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: komu,
    content: card({ kind: "info", icon: "fa-droplet", title: "Nová vrstva na zbrani", body: `<p><strong>${esc(e.name)}</strong> drží. Smazalo se: ${esc(jmena.join(", "))}. Na zbrani vydrží vždy jen jedna.</p>` })
  });
  return jmena;
}

export function initVrstvy() {
  // Dvě vrstvy těsně po sobě se zpracují popořadě, aby se nesmazaly navzájem.
  let rada = Promise.resolve();
  Hooks.on("createActiveEffect", (e) => {
    if (!game.users.activeGM?.isSelf || !zapnuto("vrstvy")) return;
    rada = rada.then(() => (e.parent?.effects?.has(e.id) ? setri(e) : null)).catch((x) => console.error("rise-upira-pj", x));
  });
}
