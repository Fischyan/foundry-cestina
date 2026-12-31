/** Příležitostné útoky: kdo ve svém tahu odejde z dosahu nepřítele, tomu smí nepřítel reakcí ublížit. Hra se jen zeptá, útok udělá sama. */
import { ID, zapnuto, doc, pole, jsemPJ, najdi, bezpecne, pozadej, naPraci, smiZa, zivoty, esc, otazka } from "./spolecne.js";
import { bezvladny, hrac } from "./odvety.js";

const NEVYVOLA = ["flyby", "agile"];
/** Po těchhle schopnostech se smí odejít bez trestu do konce tahu. */
const VOLNO_PO = { "second-wind": "tactical-shift" };
const nabidnuto = new Set(), volni = new Set();
const tah = boj => `${boj.id}.${boj.round}.${boj.turn}`;
const ma = (actor, id) => pole(actor?.items).some(i => i.system?.identifier === id);

/** Vzdálenost dvou figurek v polích: sousedé 1, o pole dál 2. */
export function poliMezi(a, b, pole) {
  const mezera = (p, d, q, e) => Math.max(0, q - (p + d), p - (q + e));
  const m = Math.max(mezera(a.x, a.w, b.x, b.w), mezera(a.y, a.h, b.y, b.h));
  return Math.floor(m / pole + 0.51) + 1;
}
/** Místa po cestě po jednom poli, aby se poznal i průchod kolem. */
export function kroky(body, pole) {
  const r = [body[0]];
  for (let i = 1; i < body.length; i++) {
    const a = body[i - 1], b = body[i], n = Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / pole));
    for (let k = 1; k <= n; k++) r.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return r;
}
/** Kolikátým krokem odešel z dosahu (poslední místo v dosahu), nebo -1. */
export const kdeOdesel = (vzdalenosti, dosah) => vzdalenosti.findIndex((v, i) => v <= dosah && vzdalenosti[i + 1] > dosah);
export const odesel = (vzdalenosti, dosah) => kdeOdesel(vzdalenosti, dosah) >= 0;

/** Zbraně na blízko, které má v ruce, i s dosahem v polích. */
function zbrane(actor) {
  const r = [];
  for (const i of pole(actor.items)) {
    if (i.type !== "weapon" || (actor.type === "character" && !i.system.equipped)) continue;
    const a = pole(i.system.activities?.values?.()).find(x => x.type === "attack" && !x.midiProperties?.automationOnly && (x.attack?.type?.value || i.system.attackType || "melee") === "melee");
    if (!a) continue;
    const { reach, units } = i.system.range ?? {}, krok = units === "ft" ? 5 : 1.5;
    r.push({ i, a, dosah: Math.max(1, Math.round((Number(reach) || (i.system.properties?.has?.("rch") ? 2 * krok : krok)) / krok)) });
  }
  // Pěst až nakonec, první je zbraň, kterou má opravdu v ruce.
  const pest = x => /unarmed|beze zbraně/i.test(`${x.i.system.identifier} ${x.i.name}`);
  return r.sort((x, y) => pest(x) - pest(y));
}
const bezReakci = a => MidiQOL.hasUsedReaction(a) || a.statuses?.has("noReactions") || pole(a.appliedEffects).some(e => /šokující sevření|bez reakc/i.test(e.name));
/** Vidí ho ve chvíli, kdy odchází z dosahu? Figurka už stojí v cíli (třeba za rohem), proto se zkoušejí body z místa odchodu. */
export function vidi(kdo, koho, misto) {
  if (kdo.parent?.tokenVision === false) return true;
  const puvodni = Object.getOwnPropertyDescriptor(koho, "getVisibilityTestPoints");
  try {
    const dx = misto.x - koho.x, dy = misto.y - koho.y, g = koho.parent.grid.size, w = koho.width * g, h = koho.height * g;
    const body = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]].map(([a, b]) => ({ x: koho.x + dx + w * a, y: koho.y + dy + h * b, elevation: misto.elevation ?? koho.elevation ?? 0 }));
    Object.defineProperty(koho, "getVisibilityTestPoints", { value: () => body, configurable: true, writable: true });
    return MidiQOL.canSee(kdo.object, koho.object) !== false;
  } catch { return true; } finally {
    if (puvodni) Object.defineProperty(koho, "getVisibilityTestPoints", puvodni); else delete koho.getVisibilityTestPoints;
  }
}

async function pohyb(token, movement) {
  if (!jsemPJ() || !zapnuto("prilezitost") || !["dragging", "keyboard"].includes(movement?.method)) return;
  const boj = game.combat, cesta = movement.passed?.waypoints ?? [];
  if (!boj?.started || !cesta.length || !token.actor || boj.combatant?.tokenId !== token.id) return;
  if (cesta.some(b => CONFIG.Token.movement?.actions?.[b.action]?.teleport || ["displace", "blink"].includes(b.action))) return;
  if (bezvladny(token.actor) || token.actor.statuses?.has("disengage") || volni.has(tah(boj)) || NEVYVOLA.some(id => ma(token.actor, id))) return;
  const g = token.parent.grid.size, obdelnik = (b, t) => ({ x: b.x, y: b.y, w: t.width * g, h: t.height * g });
  const mista = kroky([movement.origin, ...cesta], g), utoci = [];
  for (const c of boj.combatants) {
    const t = c.token, klic = `${tah(boj)}.${c.id}`;
    if (!t?.actor || t.parent !== token.parent || t.disposition * token.disposition >= 0 || t.hidden || nabidnuto.has(klic)) continue;
    if (!(zivoty(t.actor) > 0) || bezvladny(t.actor) || bezReakci(t.actor)) continue;
    const jeho = obdelnik(t, t), v = mista.map(b => poliMezi(obdelnik(b, token), jeho, g)), z = zbrane(t.actor).filter(x => { const k = kdeOdesel(v, x.dosah); return k >= 0 && vidi(t, token, mista[k]); });
    if (!z.length) continue;
    nabidnuto.add(klic);
    utoci.push({ t, z });
  }
  // Každého hráče se to ptá zvlášť, PJ dostane všechny nestvůry v jednom okně.
  const okna = new Map();
  for (const u of utoci) { const kdo = hrac(u.t.actor) ?? game.user; okna.set(kdo, [...(okna.get(kdo) ?? []), u]); }
  await Promise.all([...okna].map(([kdo, seznam]) => zeptej(kdo, seznam, token)));
}
async function zeptej(kdo, seznam, cil) {
  const radky = seznam.map((u, n) => `<fieldset><legend>${esc(u.t.name)}</legend>${[...u.z.map((x, k) => [String(k), `Zaútočit: ${esc(x.i.name)}`]), ["", "Neútočit"]].map(([v, j], k) => `<label style="display:block;margin:.2rem 0"><input type="radio" name="u${n}" value="${v}" ${k ? "" : "checked"}> ${j}</label>`).join("")}</fieldset>`).join("");
  const kohoDohani = kdo.isGM ? esc(cil.name) : "Nepřítel";
  const v = await otazka(kdo, "Příležitostný útok", `<div style="display:flex;gap:.6rem;align-items:center"><img src="${esc(cil.texture?.src ?? "")}" width="48" height="48" style="object-fit:contain;border:0"><p>${kohoDohani} odchází z dosahu. Zaútočit reakcí?</p></div>${radky}`, "Potvrdit");
  if (!v) return;
  for (const [n, u] of seznam.entries()) {
    const x = /^\d+$/.test(v[`u${n}`] ?? "") ? u.z[Number(v[`u${n}`])] : null;
    if (!x || !(zivoty(cil.actor) > 0) || bezReakci(u.t.actor)) continue;
    await MidiQOL.completeActivityUse(x.a, { midiOptions: { targetUuids: [cil.uuid], ignoreUserTargets: true, ...(kdo.isSelf ? {} : { asUser: kdo.id }) } }, { configure: false }, {});
  }
}

/** Mirak: po Druhém dechu a po kritickém zásahu smí kus cesty bez trestu. */
function volnyPohyb(w) {
  const boj = game.combat, a = w?.actor;
  if (!boj?.started || !a || w.aborted || boj.combatant?.actor?.uuid !== a.uuid) return;
  const po = VOLNO_PO[w.item?.system?.identifier];
  if ((po && ma(a, po)) || (w.isCritical && w.activity?.type === "attack" && ma(a, "remarkable-athlete"))) pozadej("volnyPohyb", { actor: a.uuid });
}
naPraci("volnyPohyb", ({ actor }, user) => {
  const boj = game.combat;
  if (boj?.started && boj.combatant?.actor?.uuid === actor && smiZa(user, najdi(actor) ?? boj.combatant.actor)) volni.add(tah(boj));
});

export function initPrilezitost() {
  Hooks.on("moveToken", bezpecne(pohyb));
  Hooks.on("midi-qol.RollComplete", bezpecne(volnyPohyb));
  Hooks.on("deleteCombat", () => { nabidnuto.clear(); volni.clear(); });
}
export const _zkouska = { pohyb, zbrane, doc };
