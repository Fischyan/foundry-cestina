/** Stupně kontaminace se po neúspěchu zapíšou samy. Pravidla i denní strop má makro „Kontaminace a Opar“, tady se jen pozná, kdo ji chytil. */
import { ID, zapnuto, doc, pole, najdi, bezpecne, pozadej, naPraci, zprava, esc } from "./spolecne.js";

/** Neúspěšná záchrana = stupeň. o: o kolik musí neuspět, kolik: kostka, strop: kolik nejvýš za den. */
const HOD = {
  "contaminating-touch": {}, contaminate: {}, "conjure-the-deep-haze": { strop: 2 }, "shard-slam": {}, "death-burst": {}, "contaminating-beam": {},
  "a-10-foot-radius-cylinder-of-delerium-sludge-": {}, "contaminated-nectar": {}, "contaminated-bite": {}, "contaminated-ammunition": {}, "tentacle-hair": {},
  "radiant-gaze": {}, "contaminated-touch": {}, "necrotic-vents": { o: 5 }, "contaminating-arrow": {}, "contaminating-presence": {}, "mutate-host": {},
  "deep-haze": { strop: 2 }, "bottled-comet": {}, "ray-of-contamination": { kolik: "1d4", strop: 4 }, "Fialová boule": {}
};
const ZASAH = { "warp-bolt": {} };
const klic = item => (HOD[item?.name] ? item.name : item?.system?.identifier);
const text = item => String(item?.system?.description?.value ?? "").replace(/<[^>]*>/g, " ").replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1");
/** Co z jednoho použití plyne: [{ cil, kolik, strop }]. */
export function kdoChytil(w) {
  const item = w?.item, t = text(item), r = [];
  if (!item || !/kontaminac/i.test(t)) return r;
  const postava = x => doc(x)?.actor?.type === "character", k = klic(item), hod = HOD[k], zasah = ZASAH[k];
  if (hod && w.activity && (w.failedSaves?.size ?? 0)) for (const c of pole(w.failedSaves).map(doc).filter(postava)) {
    const so = Number(w.saveActivity?.save?.dc?.value ?? w.activity?.save?.dc?.value), hozeno = Number(w.tokenSaves?.[c.uuid]?.total);
    if (hod.o && !(so - hozeno >= hod.o)) continue;
    r.push({ cil: c.uuid, kolik: hod.kolik ?? 1, strop: hod.strop ?? 1 });
  }
  if (zasah) for (const c of pole(w.hitTargets).map(doc).filter(postava)) r.push({ cil: c.uuid, kolik: 1, strop: 1 });
  const zaplati = item.type === "spell" && /když (toto kouzlo sešleš|sešleš toto kouzlo), získáš jeden stupeň/i.test(t) && !w.activity?.isRider && !w.activity?.midiProperties?.automationOnly && !w.item.system.linkedActivity && !w.workflowOptions?.isOverTime;
  const snedl = k === "refined-delerium-dust" && w.activity?.type === "utility";
  if ((zaplati || snedl) && w.actor?.type === "character") r.push({ actor: w.actor.uuid, kolik: 1, strop: 6 });
  return r;
}
async function poPouziti(w) {
  if (!zapnuto("kontaminace") || w?.aborted) return;
  const kdo = kdoChytil(w);
  if (kdo.length) pozadej("kontaminace", { item: w.item.uuid, kdo });
  if (w.item?.system?.identifier === "purge-contamination") {
    const c = pole(w.targets).map(doc).find(t => t.actor?.type === "character");
    if (c) pozadej("ocista", { item: w.item.uuid, cil: c.uuid });
  }
}
async function zMakra() {
  const m = game.macros.find(x => x.name.includes("Kontaminace a Opar")), konec = m?.command.search(/^\/\* Makro /m) ?? -1;
  const spolecne = konec > 0 ? m.command.slice(0, konec) : "";
  if (!/async function zmenKontaminaci\(/.test(spolecne) || !/const STUPNE\b/.test(spolecne)) return null;
  const Asynchronni = Object.getPrototypeOf(async function () {}).constructor;
  return new Asynchronni(`${spolecne}\nreturn { zmenKontaminaci, STUPNE };`)();
}
const proPJ = () => ({ whisper: game.users.filter(u => u.isGM).map(u => u.id) });
/** Hráč smí hlásit jen kontaminaci ze svého vlastního předmětu, který ji opravdu umí. */
const smi = (user, item) => !!item && /kontaminac/i.test(text(item)) && (user.isGM || item.actor?.testUserPermission(user, "OWNER"));
const chranen = a => pole(a.appliedEffects ?? a.effects).some(e => !e.disabled && /expurgo|imunita vůči kontaminaci|neutralizační pole/i.test(e.name));

naPraci("kontaminace", async ({ item, kdo }, user) => {
  if (!smi(user, najdi(item))) return;
  const m = await zMakra();
  for (const x of (kdo ?? []).slice(0, 20)) {
    const a = x.actor ? najdi(x.actor) : doc(najdi(x.cil))?.actor;
    if (a?.type !== "character") continue;
    if (chranen(a)) { await zprava(a, "Kontaminace", `${esc(a.name)} má ochranu, kontaminace se nechytila.`); continue; }
    const kolik = /^\d+d\d+$/.test(x.kolik) ? (await new Roll(x.kolik).evaluate()).total : 1;
    if (!m) { await zprava(a, "Kontaminace", `${esc(a.name)} dostává stupně kontaminace: ${kolik}. Zapiš je v makru „Kontaminace a Opar“.`, proPJ()); continue; }
    const z = await m.zmenKontaminaci(a, kolik, { strop: Math.min(6, Number(x.strop) || 1) });
    if (z.strop) { await zprava(a, "Kontaminace", `${esc(a.name)}: dnes už to horší nebude.`); continue; }
    const s = m.STUPNE[z.po] ?? {};
    await zprava(a, "Kontaminace", `<strong>${esc(a.name)}</strong>: <em>${esc(s.znak)}</em> Kontaminace ${z.po}/6. ${esc(s.co)}`);
    if (z.mutace || z.po === 6) await zprava(a, "Kontaminace: jen pro tebe", `${z.mutace ? `${esc(a.name)} může dostat mutaci: ${esc(z.mutace)} Je to nabídka, do scény se hodit nemusí. ` : ""}${z.po === 6 ? `${esc(a.name)} se mění. Do příštího svítání jde zachránit očištěním.` : ""}`, proPJ());
  }
});
/** Očista: stupně zmizí a každý se změní v únavu. */
naPraci("ocista", async ({ item, cil }, user) => {
  const a = doc(najdi(cil))?.actor, m = smi(user, najdi(item)) && a?.type === "character" && (await zMakra());
  if (!m) return;
  const z = await m.zmenKontaminaci(a, -6, { rucne: true }), kolik = z.pred - z.po;
  if (!kolik) return;
  const unava = Math.min(5, (Number(a.system.attributes?.exhaustion) || 0) + kolik);
  await a.update({ "system.attributes.exhaustion": unava });
  await zprava(a, "Očista", `Z těla ${esc(a.name)} zmizela všechna kontaminace. Únava je teď ${unava}.`);
});
export function initKontaminace() { Hooks.on("midi-qol.RollComplete", bezpecne(poPouziti)); }
export const _zkouska = { zMakra };
