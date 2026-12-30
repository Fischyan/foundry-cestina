/** Srdce modulu, běží jen u vypravěče: spuštění, odhalení, zneškodnění a vyproštění. */
import { ID, DRUHY, esc, najdi, druh, ziva, tykaSe, pastiSceny, vzdalenost, muzeSiVsimnout, soVsimnout, moznosti, naPraci, zapnuto, jaVyhodnocuji, bezpecne, spi, hracPro } from "./spolecne.js";
import { obrazekNaMapu, idCinnosti } from "./knihovna.js";
import { pripravBytost, cinnostPasti, bytost } from "./karty.js";

const pj = () => game.users.filter(u => u.isGM).map(u => u.id);
const karta = (nadpis, text, obr, tlacitka = "") => `<div class="rupast-karta"><header><img src="${esc(obr)}" alt=""><h4>${esc(nadpis)}</h4></header>${text}${tlacitka ? `<div class="rupast-tlacitka">${tlacitka}</div>` : ""}</div>`;
const rekni = (obsah, navic = {}) => ChatMessage.create({ speaker: { alias: "Past" }, content: obsah, ...navic });
export const rekniPJ = (nadpis, text, p, tl) => rekni(karta(nadpis, `<p>${text}</p>`, druh(p).obr, tl), { whisper: pj() });
const nazevDov = k => CONFIG.DND5E.skills[k]?.label ?? k;
const naKolik = m => (m.volne ? "bez hodu" : `${m.dov.map(nazevDov).join(" nebo ")}, SO ${m.so}`);
export const tlacitko = (akce, p, popis, navic = "") => `<button type="button" data-rupast="${akce}" data-past="${p.uuid}" ${navic}>${popis}</button>`;

/* Pasti se vyhodnocují po jedné: dva zásahy naráz by Midi popletl cíle. */
let fronta = Promise.resolve();
const zaRadou = fn => (fronta = fronta.then(fn, fn).catch(e => console.error(`${ID} |`, e)));

/* ------------------------------ odhalení ------------------------------ */
function obrys(oblast) {
  const b = oblast.bounds ?? oblast.object?.bounds;
  return { x: b.x, y: b.y, width: b.width, height: b.height };
}
async function ukazNaMape(p, alpha = 0.9) {
  const oblast = p.parent, scena = oblast.parent;
  const stary = scena.tiles.get(p.system.dilek);
  if (stary) { await stary.update({ alpha }); return stary.id; }
  const b = obrys(oblast), jedno = !druh(p).jama, g = scena.grid.size;
  const s = jedno ? Math.min(b.width, b.height, 2 * g) : null;
  const data = { x: b.x, y: b.y, width: s ?? b.width, height: s ?? b.height, alpha, texture: { src: obrazekNaMapu(p.system.druh), anchorX: 0, anchorY: 0, fit: "fill" }, elevation: oblast.elevation?.bottom ?? 0, sort: 5, flags: { [ID]: { past: p.uuid } } };
  if (s) { data.x += (b.width - s) / 2; data.y += (b.height - s) / 2; }
  if (oblast.levels?.size) data.levels = [...oblast.levels];
  const [d] = await scena.createEmbeddedDocuments("Tile", [data]);
  return d?.id ?? "";
}
const odhaluje = new Set(); // všimnutí může přijít dvakrát naráz (hráč i hlídání okolí)
export async function odhal(p, volby = {}) {
  if (p.system.stav !== "nastrazena" || odhaluje.has(p.id)) return;
  odhaluje.add(p.id);
  try { await provedOdhaleni(p, volby); } finally { odhaluje.delete(p.id); }
}
async function provedOdhaleni(p, { kdo } = {}) {
  const dilek = await ukazNaMape(p);
  await p.update({ "system.stav": "odhalena", "system.dilek": dilek });
  await p.parent.update({ visibility: CONST.REGION_VISIBILITY.ALWAYS });
  const m = moznosti(p), d = druh(p);
  const kym = kdo ? `<p><strong>${esc(kdo)}</strong> si všimne: ${esc(d.nazev.toLowerCase())}.</p>` : `<p>Našli jste past: ${esc(d.nazev.toLowerCase())}.</p>`;
  await rekni(karta("Past!", `${kym}${m.length ? "<p>Kdo stojí vedle, může zkusit:</p>" : ""}`, d.obr, m.map((z, i) => tlacitko("zneskodni", p, `${esc(z.popis)} <small>${naKolik(z)}</small>`, `data-i="${i}"`)).join("")));
}

/* ------------------------------ spuštění ------------------------------ */
const tezka = a => a.items?.some(i => i.type === "equipment" && i.system.equipped && i.system.type?.value === "heavy");
function podminka(p, token) {
  if (druh(p).podminka !== "led") return true;
  return tezka(token.actor) || p.parent.parent.tokens.filter(t => tykaSe(p, t) && t.testInsideRegion(p.parent)).length > 1;
}
function cile(p, token) {
  if (druh(p).cil !== "vsichni") return token ? [token] : [];
  const scena = p.parent.parent, kam = scena.regions.get(p.system.ucinek) ?? p.parent;
  const seznam = scena.tokens.filter(t => t.actor && !t.hidden && ["character", "npc"].includes(t.actor.type) && t.testInsideRegion(kam));
  if (token && kam === p.parent && !seznam.includes(token)) seznam.push(token);
  return seznam;
}
const drzi = (a, klic) => a?.effects.filter(e => e.getFlag(ID, "druh") === klic) ?? [];

/** Spustí past. `token` = kdo ji spustil. `rucne` = spustil ji vypravěč, podmínky se neřeší. */
export function spust(p, volby = {}) { return zaRadou(() => provede(p, volby)); }
async function provede(p, { token, rucne = false, tah = false }) {
  if (!ziva(p) || (token && !rucne && !podminka(p, token))) return;
  const d = druh(p), klic = p.system.karta || p.system.druh, scena = p.parent.parent, boj = game.combat?.started ? `${game.combat.id}.${game.combat.round}.${game.combat.turn}` : null;
  if (token && drzi(token.actor, klic).length && d.ven) return; // už v ní je
  if (token && boj && p.getFlag(ID, `tahy.${token.id}`) === boj) return; // jednou za tah
  const koho = token && (tah || (d.potom === "jeden" && p.system.stav !== "nastrazena")) ? [token] : cile(p, token);
  if (!d.bezHodu && koho.length && canvas.scene?.id !== scena.id) {
    return rekniPJ(d.nazev, `${esc(token?.name ?? "Někdo")} spustil past na mapě „${esc(scena.name)}“, kterou nemáš otevřenou.`, p, tlacitko("spust", p, "Otevřít mapu a spustit", token ? `data-token="${token.uuid}"` : ""));
  }
  if (token && boj) await p.setFlag(ID, `tahy.${token.id}`, boj);
  const zbyva = p.system.zbyva === null ? null : Math.max(0, p.system.zbyva - 1), hotovo = zbyva === 0;
  if (!tah || p.system.stav === "nastrazena") {
    const dilek = await ukazNaMape(p, hotovo ? 0.6 : 0.9);
    await p.update({ "system.stav": hotovo ? "spustena" : "odhalena", "system.zbyva": zbyva, "system.dilek": dilek });
    await p.parent.update({ visibility: hotovo ? CONST.REGION_VISIBILITY.GAMEMASTER : CONST.REGION_VISIBILITY.ALWAYS });
    await rekni(karta(d.nazev, `<p><em>${esc(p.system.text || d.text)}</em></p>`, d.obr));
  }
  if (!d.bezHodu && koho.length) await zasah(p, koho);
  const vzkaz = p.system.vzkaz || d.vzkaz;
  if (vzkaz && !tah) await rekniPJ(d.nazev, esc(vzkaz), p);
  if (d.tezkyTeren && hotovo) await tezkyTeren(p);
  if (d.mlha) await mlha(p);
  const chyceni = d.ven ? koho.filter(t => drzi(t.actor, klic).length) : [];
  if (chyceni.length) await rekni(karta(d.nazev, `<p>${chyceni.map(t => `<strong>${esc(t.name)}</strong>`).join(", ")}: ${esc(d.stav.jmeno.toLowerCase())}. Ven se dá za akci, pomoct může i kdokoli vedle.</p>`, d.obr,
    chyceni.map(t => tlacitko("ven", p, `${esc(d.ven.popis)}${chyceni.length > 1 ? ` (${esc(t.name)})` : ""} <small>${naKolik(d.ven)}</small>`, `data-token="${t.uuid}"`)).join("")));
}
async function pouzij(cinnost, tokeny) {
  return MidiQOL.completeActivityUse(cinnost, { midiOptions: { targetUuids: tokeny.map(t => t.uuid), ignoreUserTargets: true, checkGMstatus: false, workflowOptions: { noProvokeReaction: true, autoRollDamage: "always", autoFastDamage: true } } }, { configure: false }, { create: true });
}
async function zasah(p, tokeny) {
  await pripravBytost();
  const c = cinnostPasti(p);
  if (!c) return rekniPJ(druh(p).nazev, "Karta pasti chybí, zranění prosím hoď ručně.", p);
  await pouzij(c, tokeny);
}
/** Co past na místě nechá: suť, nebo mlhu, přes kterou není vidět. */
const ZBYTKY = ["dnd5e.difficultTerrain", "midi-qol.regionLight"];
async function mlha(p) {
  if (p.parent.behaviors.some(b => b.type === ZBYTKY[1])) return;
  await p.parent.createEmbeddedDocuments("RegionBehavior", [{ type: ZBYTKY[1], name: "Mlha", system: { negative: true, fill: true, walls: false, bright: 1, dim: 1, color: druh(p).mlha, priority: 10, animationType: "denseSmoke" } }]);
}
async function uklidZbytky(p) {
  const ids = p.parent.behaviors.filter(b => ZBYTKY.includes(b.type)).map(b => b.id);
  if (ids.length) await p.parent.deleteEmbeddedDocuments("RegionBehavior", ids);
}
async function tezkyTeren(p) {
  if (p.parent.behaviors.some(b => b.type === "dnd5e.difficultTerrain")) return;
  await p.parent.createEmbeddedDocuments("RegionBehavior", [{ type: "dnd5e.difficultTerrain", name: "Suť", system: { types: ["rocks"] } }]);
}

/* ------------------------------ znovu nastražit, zneškodnit, smazat ------------------------------ */
async function uklidDilek(p) { await p.parent.parent.tiles.get(p.system.dilek)?.delete(); }
export async function nastraz(p) {
  await uklidDilek(p);
  await uklidZbytky(p);
  await p.update({ "system.stav": "nastrazena", "system.zbyva": druh(p).nabiti, "system.dilek": "" });
  await p.unsetFlag(ID, "tahy");
  await p.parent.update({ visibility: CONST.REGION_VISIBILITY.GAMEMASTER });
}
export async function zneskodni(p, kdo, popis) {
  if (!ziva(p)) return;
  const d = druh(p);
  await uklidZbytky(p);
  if (d.jama && p.system.dilek) await ukazNaMape(p, 0.45); else await uklidDilek(p);
  await p.update({ "system.stav": "zneskodnena", ...(d.jama ? {} : { "system.dilek": "" }) });
  await p.parent.update({ visibility: CONST.REGION_VISIBILITY.GAMEMASTER });
  if (kdo) await rekni(karta(d.nazev, `<p><strong>${esc(kdo)}</strong>: ${esc(popis.toLowerCase())}. Past už nikomu neublíží.</p>`, d.obr));
}
export async function smaz(p) {
  const oblast = p.parent, scena = oblast.parent, kam = scena.regions.get(p.system.ucinek);
  await uklidDilek(p);
  await scena.deleteEmbeddedDocuments("Region", [oblast.id, kam?.id].filter(Boolean));
}

/* ------------------------------ žádosti hráčů ------------------------------ */
const smi = (user, token) => !!token?.actor && (user.isGM || token.actor.testUserPermission(user, "OWNER"));

/** Postava si pasti všimla dřív, než na ni šlápla. */
naPraci("vsiml", async ({ past, token }, user) => {
  const p = najdi(past), t = najdi(token);
  if (p && smi(user, t) && muzeSiVsimnout(p, t)) await odhal(p, { kdo: t.name });
});
/** Hod na Vnímání, Pátrání a podobně prohledá okolí do 9 metrů. */
naPraci("hledani", async ({ token, dov, celkem }, user) => {
  const t = najdi(token);
  if (!smi(user, t)) return;
  for (const p of pastiSceny(t.parent)) {
    if (p.system.stav !== "nastrazena" || !druh(p).hledat.includes(dov) || vzdalenost(p.parent, t, 6) === null) continue;
    if (celkem >= soVsimnout(p)) await odhal(p, { kdo: t.name });
    else await rekniPJ(druh(p).nazev, `${esc(t.name)} ji nenašel: ${celkem} proti SO ${soVsimnout(p)}.`, p);
  }
});
naPraci("zneskodni", async ({ past, token, i, celkem }, user) => {
  const p = najdi(past), t = najdi(token), m = p && moznosti(p)[i];
  if (!m || !smi(user, t) || p.system.stav !== "odhalena" || vzdalenost(p.parent, t, 2) === null) return;
  if (m.volne || celkem >= m.so) return zneskodni(p, t.name, m.popis);
  const jak = druh(p).pokazi ?? "nic", spadne = jak === "vzdy" || (jak === "o5" && celkem <= m.so - 5);
  await rekni(karta(druh(p).nazev, `<p><strong>${esc(t.name)}</strong> to zkusil a nevyšlo to. ${spadne ? "Něco cvaklo." : "Past pořád drží."}</p>`, druh(p).obr));
  if (spadne) await spust(p, { token: t, rucne: true });
});
naPraci("ven", async ({ past, token, cil, celkem }, user) => {
  const p = najdi(past), t = najdi(token), c = najdi(cil);
  if (!p || !smi(user, t) || !c?.actor) return;
  const d = druh(p), klic = p.system.karta || p.system.druh, e = drzi(c.actor, klic);
  if (!e.length || t.parent.id !== c.parent.id || Math.max(Math.abs(t.x - c.x), Math.abs(t.y - c.y)) > 2.5 * t.parent.grid.size) return;
  const ok = d.ven.volne || celkem >= d.ven.so;
  if (ok) await c.actor.deleteEmbeddedDocuments("ActiveEffect", e.map(x => x.id));
  await rekni(karta(d.nazev, `<p><strong>${esc(c.name)}</strong> ${ok ? "je venku." : "zatím zůstává, kde je."}</p>`, d.obr));
});

/* ------------------------------ hlídání ------------------------------ */
/** Kdo projde blízko, může si pasti všimnout pasivně. */
async function okolo(token) {
  if (!zapnuto() || !jaVyhodnocuji(token.parent) || token.actor?.type !== "character") return;
  for (const p of pastiSceny(token.parent)) {
    if (!muzeSiVsimnout(p, token)) continue;
    const n = vzdalenost(p.parent, token, 2);
    if (n) await odhal(p, { kdo: token.name });
  }
}
/** Konec tahu v ledové vodě: další záchrana, neúspěch je stupeň únavy. */
async function konecTahu(boj, pred) {
  const token = boj.combatants.get(pred?.combatantId)?.token;
  if (!token || !zapnuto() || !jaVyhodnocuji(token.parent)) return;
  for (const e of token.actor?.effects ?? []) {
    const klic = e.getFlag(ID, "druh"), i = klic && bytost()?.items.find(x => x.getFlag(ID, "karta") === klic), c = i?.system.activities.get(idCinnosti(klic, "t"));
    if (!c) continue;
    await zaRadou(async () => {
      const w = await pouzij(c, [token]);
      const unava = Number(token.actor.system.attributes.exhaustion) || 0;
      if (w?.failedSaves?.size && unava < 6) await token.actor.update({ "system.attributes.exhaustion": unava + 1 });
    });
  }
}
/** Dveře s jehlou: zraní toho, kdo je otevřel. */
async function dvere(wall, zmeny, _v, userId) {
  if (!zapnuto() || zmeny.ds !== CONST.WALL_DOOR_STATES.OPEN || !jaVyhodnocuji(wall.parent)) return;
  const p = pastDveri(wall);
  if (!p) return;
  const user = game.users.get(userId), tokeny = wall.parent.tokens.filter(t => tykaSe(p, t));
  const blizko = tokeny.map(t => [vzdalenost(p.parent, t, 3), t]).filter(([n]) => n !== null).sort((a, b) => a[0] - b[0]).map(([, t]) => t);
  const kdo = blizko.find(t => !user?.isGM && t.actor.testUserPermission(user, "OWNER")) ?? blizko[0];
  if (kdo) await spust(p, { token: kdo });
}
export function pastDveri(wall) {
  const [x1, y1, x2, y2] = wall.c, bod = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  return pastiSceny(wall.parent).find(p => p.system.spoustec === "dvere" && ziva(p) && p.parent.testPoint({ ...bod, elevation: p.parent.elevation?.bottom ?? 0 })) ?? null;
}
export function initJadro() {
  Hooks.on("moveToken", bezpecne(token => okolo(token)));
  Hooks.on("updateWall", bezpecne(dvere));
  Hooks.on("combatTurnChange", bezpecne(konecTahu));
}
