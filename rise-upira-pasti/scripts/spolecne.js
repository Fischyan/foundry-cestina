/** Společné drobnosti: nastavení, kdo past vyhodnocuje, zprávy mezi počítači, měření na mapě. */
import { ID, TYP, DRUHY } from "./knihovna.js";
export { ID, TYP, DRUHY };

export const STAVY = { nastrazena: "Nastražená", odhalena: "Odhalená", spustena: "Spuštěná", zneskodnena: "Zneškodněná" };
export const NASTAVENI = {
  zapnuto: ["Pasti fungují samy", "Vypnuto: figurky přes pasti projdou a nic se nestane."],
  pasivne: ["Pozorné postavy si pastí všimnou samy", "Když má postava dost vysoké pasivní Vnímání, zastaví se před pastí a past se odhalí. Vypnuto: past najde jen hod."],
  ptatSe: ["Zeptat se před odhalenou pastí", "Kdo táhne figurku přes past, o které už se ví, dostane otázku, jestli to myslí vážně."]
};
export const zapnuto = (id = "zapnuto") => { try { return game.settings.get(ID, id) !== false; } catch { return false; } };
export function registrujNastaveni() {
  for (const [id, [name, hint]] of Object.entries(NASTAVENI)) game.settings.register(ID, id, { name, hint, scope: "world", config: true, type: Boolean, default: true });
}

export const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
export const najdi = uuid => { try { return uuid ? fromUuidSync(uuid, { strict: false }) : null; } catch { return null; } };
export const bezpecne = fn => async (...a) => { try { return await fn(...a); } catch (e) { console.error(`${ID} |`, e); } };
export const spi = ms => new Promise(r => setTimeout(r, ms));

/** Past vyhodnotí jeden vypravěč: nejlíp ten, kdo má mapu otevřenou. Telefon bez mapy jen když nikdo jiný není. */
export function vyhodnocuje(scena) {
  const pj = game.users.filter(u => u.isGM && u.active);
  const vaha = u => (u.getFlag(ID, "bezMapy") ? 4 : 0) + (u.viewedScene === scena?.id ? 0 : 2) + (u.id === game.users.activeGM?.id ? 0 : 1);
  return pj.sort((a, b) => vaha(a) - vaha(b) || a.id.localeCompare(b.id))[0] ?? null;
}
export const jaVyhodnocuji = scena => vyhodnocuje(scena)?.isSelf === true;

const prace = {};
export const naPraci = (typ, fn) => { prace[typ] = fn; };
/** Hráč o něco požádá, vypravěč si to ověří a udělá. */
export function pozadej(typ, scena, data) {
  if (jaVyhodnocuji(scena)) return bezpecne(prace[typ])(data, game.user);
  game.socket.emit(`module.${ID}`, { typ, scena: scena?.id, data });
}
export function zapojSocket() {
  game.socket.on(`module.${ID}`, ({ typ, scena, data } = {}, odKoho) => {
    if (!Object.hasOwn(prace, typ) || !jaVyhodnocuji(game.scenes.get(scena))) return;
    const user = game.users.get(odKoho?.id ?? odKoho);
    if (user) bezpecne(prace[typ])(data, user);
  });
}

/* ------------------------------ pasti na mapě ------------------------------ */
export const druh = p => DRUHY[p.system.druh];
export function pastiSceny(scena) {
  const out = [];
  for (const oblast of scena?.regions ?? []) for (const p of oblast.behaviors) if (p.type === TYP && !p.disabled && DRUHY[p.system?.druh]) out.push(p);
  return out;
}
export const oblastPasti = p => p.parent;
export const ziva = p => ["nastrazena", "odhalena"].includes(p.system.stav);
export const soVsimnout = p => p.system.so ?? druh(p).so;
export const moznosti = p => druh(p).zneskodni.map(z => (p.system.soZneskodnit && !z.volne ? { ...z, so: p.system.soZneskodnit } : z));

/** Koho past chytí: hrdiny, nebo úplně každého. Mrtví, skrytí a skupinové žetony ne. */
export function tykaSe(p, token) {
  const a = token?.actor;
  if (!a || token.hidden || !["character", "npc"].includes(a.type)) return false;
  if (a.type === "npc" && !(a.system.attributes.hp?.value > 0)) return false;
  return p.system.kdo === "vsichni" || a.type === "character" || a.hasPlayerOwner;
}
/** Kde figurka doopravdy stojí. Samotné token.x je během animace jen na půli cesty (a v okně na pozadí tam i zůstane). */
export const misto = token => { const { x, y, elevation, width, height, shape, level } = token._source; return { x, y, elevation, width, height, shape, level }; };
export const uvnitr = (token, oblast) => token.testInsideRegion(oblast, misto(token));
/** Kolik polí má figurka k pasti (0 = stojí v ní, null = dál než `max` polí nebo za zdí). */
export function vzdalenost(oblast, token, max) {
  const g = token.parent.grid.size;
  const m = misto(token), { x, y, width, height } = m;
  const v = (dx, dy) => token.testInsideRegion(oblast, { ...m, x: x + dx * g, y: y + dy * g });
  const stred = (dx, dy) => ({ x: x + (dx + width / 2) * g, y: y + (dy + height / 2) * g });
  if (v(0, 0)) return 0;
  for (let n = 1; n <= max; n++) for (let dx = -n; dx <= n; dx++) for (let dy = -n; dy <= n; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== n || !v(dx, dy)) continue;
    if (!zed(stred(0, 0), stred(dx, dy), token)) return n;
  }
  return null;
}
function zed(a, b, token) {
  if (canvas?.scene?.id !== token.parent.id) return false;
  try { return !!CONFIG.Canvas.polygonBackends.move.testCollision(a, b, { type: "move", mode: "any" }); } catch { return false; }
}
export const pasivni = a => Number(a?.system?.skills?.prc?.passive) || 0;
export const muzeSiVsimnout = (p, token) => zapnuto("pasivne") && p.system.stav === "nastrazena" && !(p.system.jenHledanim ?? druh(p).jenHledanim) && (token.actor?.type === "character") && !token.actor.statuses?.has("blinded") && !token.actor.statuses?.has("unconscious") && pasivni(token.actor) >= soVsimnout(p);
/** Výška podlahy pod pastí. Neomezená oblast má ve Foundry spodek −∞, pak platí spodek podlaží. */
export function podlazi(oblast) {
  const v = [oblast.elevation?.bottom, ...[...(oblast.levels ?? [])].map(id => oblast.parent?.levels?.get?.(id)?.elevation?.bottom)];
  return v.find(n => typeof n === "number" && Number.isFinite(n)) ?? 0;
}
/** Stojí figurky nejvýš dvě pole od sebe? */
export const vedle = (a, b) => a.parent === b.parent && Math.max(Math.abs(a._source.x - b._source.x), Math.abs(a._source.y - b._source.y)) <= 2.5 * a.parent.grid.size;
/** Podlahová past nechytí toho, kdo letí. */
export const vzduchem = (p, akce, token) => !!druh(p).podlaha && (akce === "fly" || (token._source.elevation ?? 0) > podlazi(oblastPasti(p)) + 0.5);

export const hracPro = a => game.users.find(u => !u.isGM && u.active && a?.testUserPermission(u, "OWNER"));

/** Tenký led praskne pod těžkou zbrojí, nebo když už na něm někdo je. */
const tezka = a => a?.items?.some(i => i.type === "equipment" && i.system.equipped && i.system.type?.value === "heavy");
export const podminka = (p, token) => druh(p).podminka !== "led" || !!tezka(token.actor) || token.parent.tokens.some(t => t.id !== token.id && tykaSe(p, t) && uvnitr(t, oblastPasti(p)));
