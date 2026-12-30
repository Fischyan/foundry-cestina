/** To, co plochy samotné neumí: zranění za pohyb v trnech, odtlačení větrem a docházející šípy v Kordonu. */
import { ID, zapnuto, doc, pole, jsemPJ, najdi, bezpecne, pozadej, naPraci, smiZa } from "./spolecne.js";

const predmetPlochy = oblast => { const i = oblast.getFlag?.("dnd5e", "item"); return najdi(typeof i === "string" ? i : i?.uuid) ?? najdi(oblast.getFlag?.("dnd5e", "activity"))?.item ?? null; };

/** Kolik metrů figurka uvnitř oblasti opravdu ušla. */
export function metruUvnitr(oblast, token, body) {
  const DRUH = CONST.REGION_MOVEMENT_SEGMENTS ?? globalThis.CONFIG?.Region?.objectClass?.MOVEMENT_SEGMENT_TYPES ?? { MOVE: 0 };
  const px = token.parent.grid.size, metr = token.parent.grid.distance;
  let ujeto = 0;
  for (const u of oblast.segmentizeMovementPath(token, body)) {
    if (u.type !== DRUH.MOVE || u.teleport) continue;
    // Pohyb po mřížce: i šikmé pole se počítá jako jedno.
    ujeto += Math.max(Math.abs(u.to.x - u.from.x), Math.abs(u.to.y - u.from.y)) / px * metr;
  }
  return ujeto;
}

async function pohyb(token, movement) {
  if (!jsemPJ() || !zapnuto("plochy") || !token.actor || !(movement?.passed?.waypoints?.length)) return;
  if (["displace", "blink"].includes(movement.passed.waypoints.at(-1)?.action)) return;
  for (const oblast of token.parent.regions) {
    const item = predmetPlochy(oblast), f = item?.getFlag(ID, "pohyb");
    if (!f) continue;
    const metru = metruUvnitr(oblast, token, [movement.origin, ...movement.passed.waypoints]);
    const kolikrat = Math.floor(metru / f.za + 0.35);
    if (kolikrat < 1) continue;
    const [n, k] = f.kostky.split("d").map(Number);
    const hod = await new CONFIG.Dice.DamageRoll(`${n * kolikrat}d${k}`, {}, { type: f.typ }).evaluate();
    const figurka = token.object;
    if (!figurka) return;
    const delka = (kolikrat * f.za).toLocaleString("cs");
    new MidiQOL.DamageOnlyWorkflow(item.actor, item.actor?.getActiveTokens?.()[0] ?? figurka, hod.total, f.typ, [figurka], hod, { flavor: `${item.name}: ${delka} m v trnech`, itemCardId: "new", itemData: item.toObject() });
  }
}

/** Neúspěch proti větru: odletí od kouzelníka. */
async function odtlac(w) {
  const o = w?.item?.getFlag?.(ID, "odtlac");
  if (!o || !zapnuto("plochy") || w.aborted) return;
  const zdroj = doc(w.token) ?? doc(w.actor?.getActiveTokens?.()[0]);
  if (!zdroj) return;
  const bod = zdroj.object?.center ?? zdroj.getCenterPoint();
  for (const t of pole(w.failedSaves).map(doc)) if (t.uuid !== zdroj.uuid) await MidiQOL.moveTokenAwayFromPoint(t, o, bod, { animate: true });
}

/** Kordon: po každém šípu ubude jeden, s posledním plocha zmizí. */
async function sipVyletel(w) {
  const f = w?.item?.getFlag?.(ID, "naboje");
  if (!f || !zapnuto("plochy") || w.aborted || w.activity?.midiProperties?.identifier !== "zasah") return;
  pozadej("naboj", { item: w.item.uuid, uroven: Number(w.castData?.castLevel) || Number(w.item.system.level) || f.od });
}
naPraci("naboj", async ({ item, uroven }, user) => {
  const p = najdi(item), f = p?.getFlag?.(ID, "naboje");
  if (!f || !smiZa(user, p.actor)) return;
  for (const scena of game.scenes) for (const oblast of scena.regions) {
    if (predmetPlochy(oblast)?.uuid !== p.uuid) continue;
    const bylo = oblast.getFlag(ID, "zbyva") ?? f.zaklad + f.navic * Math.max(0, uroven - f.od);
    if (bylo <= 1) await oblast.delete();
    else await oblast.setFlag(ID, "zbyva", bylo - 1);
    return;
  }
});

export function initPlochy() {
  Hooks.on("moveToken", bezpecne(pohyb));
  Hooks.on("midi-qol.RollComplete", bezpecne(odtlac));
  Hooks.on("midi-qol.RollComplete", bezpecne(sipVyletel));
}
export const _zkouska = { pohyb, odtlac, sipVyletel };
