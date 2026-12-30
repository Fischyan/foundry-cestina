// Říše upíra – malá pravidla věcí, která sám systém neumí. Řídí je vlajka world.rupVec na předmětu:
//   { obvaz: true }                       jen na bytost s 0 životy a každou jen jednou za den
//   { sundej: ["poisoned"] }              kdo věc použije, přestane mít tenhle stav
//   { svetlo: {jas, sero, sekund} }       u figurky vznikne světlo a po čase samo zhasne
// Co věc dělá a jak se jmenuje, je v datech hry, tady není žádný děj.

import { zapnuto } from "./funkce.js";
import { naZpravu, posli } from "./mista.js";

const MOD = "rise-upira-pj";
const W = "world";
const vlajka = (a) => a?.item?.getFlag?.(W, "rupVec") ?? null;

/** Smí se obvaz použít? Vrací větu, proč ne, jinak null. */
export function procNe(f, cile) {
  if (!f?.obvaz) return null;
  if (cile.length !== 1) return "Nejdřív zaměř jednoho raněného (najeď na něj a zmáčkni T).";
  const a = cile[0].actor;
  if ((a?.system.attributes?.hp?.value ?? 1) > 0) return "Obvaz je jen pro toho, kdo má 0 životů.";
  if ([...a.effects].some((e) => e.getFlag(W, "rupObvaz") && !e.disabled)) return "Tomuhle už dnes jeden obvaz pomohl.";
  return null;
}

export async function rozsvit({ actorId, svetlo }) {
  const sc = game.scenes.active;
  const t = sc?.tokens.find((x) => x.actorId === actorId);
  if (!t) return ui.notifications.warn("Postava není na aktivní mapě, světlo nemá kde vzniknout.");
  const g = sc.grid?.size ?? 100;
  const stopy = /ft|feet|foot|stop/i.test(sc.grid?.units ?? "") ? 10 / 3 : 1;
  const mez = (n) => Math.round(Math.min(18, Math.max(0, Number(n) || 0)) * stopy);
  const sekund = Math.min(3600, Math.max(6, Number(svetlo?.sekund) || 60));
  await sc.createEmbeddedDocuments("AmbientLight", [{ x: Math.round(t.x + ((t.width ?? 1) * g) / 2), y: Math.round(t.y + ((t.height ?? 1) * g) / 2), config: { bright: mez(svetlo?.jas), dim: mez(svetlo?.sero ?? svetlo?.jas), color: "#fff6dd", alpha: 0.25 }, flags: { [W]: { rupSvetlo: { od: game.time.worldTime, konec: game.time.worldTime + sekund } } } }]);
}
/** Zhasne, co dohořelo. Snese skok v čase i vrácení času před zapálení. */
export async function zhasni() {
  for (const sc of game.scenes) {
    const pryc = sc.lights?.filter((l) => {
      const f = l.getFlag(W, "rupSvetlo");
      return f && (game.time.worldTime >= f.konec || game.time.worldTime < f.od);
    }).map((l) => l.id);
    if (pryc?.length) await sc.deleteEmbeddedDocuments("AmbientLight", pryc);
  }
}

async function poPouziti(a) {
  const f = vlajka(a);
  if (!f || !zapnuto("veci") || !a.actor) return;
  if (f.sundej?.length) {
    const pryc = [...a.actor.effects].filter((e) => !e.transfer && f.sundej.some((s) => e.statuses?.has(s))).map((e) => e.id);
    if (pryc.length) await a.actor.deleteEmbeddedDocuments("ActiveEffect", pryc);
  }
  if (f.svetlo) {
    const msg = { actorId: a.actor.id, svetlo: f.svetlo };
    if (game.user.isGM) await rozsvit(msg);
    else posli("vecSvetlo", msg);
  }
}

export function initVeci() {
  Hooks.on("dnd5e.preUseActivity", (a) => {
    const f = vlajka(a);
    if (!f || !zapnuto("veci")) return;
    const proc = procNe(f, [...game.user.targets]);
    if (!proc) return;
    ui.notifications.warn(proc);
    return false;
  });
  Hooks.on("dnd5e.postUseActivity", (a) => void poPouziti(a).catch((e) => console.error(MOD, e)));
  naZpravu("vecSvetlo", (msg, user) => {
    const a = game.actors.get(msg.actorId);
    if (zapnuto("veci") && a?.testUserPermission(user, "OWNER")) return rozsvit(msg);
  });
  Hooks.on("updateWorldTime", () => {
    if (game.users.activeGM?.isSelf) zhasni().catch((e) => console.error(MOD, e));
  });
}
