/** Co běží u toho, kdo hýbe figurkou nebo mačká tlačítka: všimnutí před pastí, otázka u odhalené, hledání a hody. */
import { ID, zapnuto, pastiSceny, tykaSe, ziva, vzduchem, muzeSiVsimnout, druh, moznosti, najdi, pozadej, vzdalenost, vyhodnocuje, esc } from "./spolecne.js";
import { spust, pastDveri } from "./jadro.js";

const povoleno = new Set(); // figurka a past, na kterou hráč vědomě šlápne
const klic = (t, p) => `${t.id}.${p.id}`;

/** Kde cesta poprvé vstoupí do pasti; vrací kroky před ní, nebo null. */
function predPasti(token, oblast, pohyb) {
  const body = [pohyb.origin, ...(pohyb.passed?.waypoints ?? []), ...(pohyb.pending?.waypoints ?? [])];
  if (body.length < 2 || token.testInsideRegion(oblast, body[0])) return null;
  const cesta = token.getCompleteMovementPath(body), i = cesta.findIndex((b, n) => n > 0 && token.testInsideRegion(oblast, b));
  if (i < 1) return null;
  return { kroky: cesta.slice(1, i), akce: cesta[i].action, konci: token.testInsideRegion(oblast, body.at(-1)) };
}
function predPohybem(token, pohyb) {
  if (!zapnuto() || !token.parent || !vyhodnocuje(token.parent)) return;
  const akce = pohyb.passed?.waypoints?.at(-1)?.action ?? pohyb.destination?.action;
  if (akce === "displace") return;
  let nejbliz = null;
  for (const p of pastiSceny(token.parent)) {
    if (!ziva(p) || p.system.spoustec !== "vstup" || !tykaSe(p, token) || povoleno.has(klic(token, p))) continue;
    const vsimne = muzeSiVsimnout(p, token), ptat = p.system.stav === "odhalena" && zapnuto("ptatSe");
    if (!vsimne && !ptat) continue;
    const c = predPasti(token, p.parent, pohyb);
    if (!c || vzduchem(p, c.akce, token) || (c.akce === "jump" && druh(p).podlaha && !c.konci)) continue;
    if (!nejbliz || c.kroky.length < nejbliz.kroky.length) nejbliz = { ...c, p, vsimne };
  }
  if (!nejbliz) return;
  const cil = [...(pohyb.passed?.waypoints ?? []), ...(pohyb.pending?.waypoints ?? [])];
  setTimeout(() => (nejbliz.vsimne ? zastavSe(token, nejbliz) : zeptejSe(token, nejbliz, cil)).catch(e => console.error(`${ID} |`, e)), 0);
  return false;
}
const krok = ({ x, y, elevation, width, height, shape, action, level }) => Object.fromEntries(Object.entries({ x, y, elevation, width, height, shape, action, level }).filter(([, v]) => v !== undefined));
const jdi = (token, kroky) => token.move(kroky.map(krok), { method: "api", autoRotate: false });

async function zastavSe(token, { p, kroky }) {
  pozadej("vsiml", token.parent, { past: p.uuid, token: token.uuid });
  if (kroky.length) await jdi(token, kroky);
}
async function zeptejSe(token, { p, kroky }, cil) {
  const jde = await foundry.applications.api.DialogV2.wait({
    window: { title: "Tudy vede past" }, rejectClose: false,
    content: `<p>Cesta vede přes past: <strong>${esc(druh(p).nazev.toLowerCase())}</strong>.</p>`,
    buttons: [{ action: "ne", label: "Zastavit se před ní", default: true }, { action: "ano", label: "Jít přesto" }]
  });
  if (jde !== "ano") { if (jde === "ne" && kroky.length) await jdi(token, kroky); return; }
  povoleno.add(klic(token, p));
  try { await jdi(token, cil); } finally { setTimeout(() => povoleno.delete(klic(token, p)), 3000); }
}

/** Dveře, o jejichž pasti se ví nebo si jí postava všimne. */
function predDvermi(wall, zmeny) {
  if (!zapnuto() || zmeny.ds !== CONST.WALL_DOOR_STATES.OPEN || !vyhodnocuje(wall.parent)) return;
  const p = pastDveri(wall);
  if (!p || povoleno.has(p.id)) return;
  const token = mojeFigurka(wall.parent, t => vzdalenost(p.parent, t, 3) !== null);
  if (token && muzeSiVsimnout(p, token)) { pozadej("vsiml", wall.parent, { past: p.uuid, token: token.uuid }); return false; }
  if (p.system.stav !== "odhalena" || !zapnuto("ptatSe")) return;
  foundry.applications.api.DialogV2.confirm({ window: { title: "Dveře s pastí" }, content: `<p>Na dveřích je past: <strong>${esc(druh(p).nazev.toLowerCase())}</strong>. Otevřít je přesto?</p>`, rejectClose: false })
    .then(async ano => { if (!ano) return; povoleno.add(p.id); try { await wall.update({ ds: CONST.WALL_DOOR_STATES.OPEN }); } finally { povoleno.delete(p.id); } }).catch(e => console.error(`${ID} |`, e));
  return false;
}

/** Figurka, za kterou uživatel jedná: vybraná, jinak jeho postava na mapě. */
export function mojeFigurka(scena, podminka = () => true) {
  const vybrane = canvas.scene?.id === scena?.id ? (canvas.tokens?.controlled ?? []).map(t => t.document) : [];
  const moje = scena?.tokens.filter(t => t.actor && (t.actor.id === game.user.character?.id || (!game.user.isGM && t.isOwner))) ?? [];
  return [...vybrane, ...moje].find(t => t.actor && podminka(t)) ?? null;
}

/* ------------------------------ hody ------------------------------ */
const cislo = h => Number((Array.isArray(h) ? h[0] : h)?.total);
let tichy = 0; // hod na zneškodnění není hledání
async function hod(actor, m) {
  const dov = [...m.dov].sort((a, b) => (actor.system.skills?.[b]?.total ?? 0) - (actor.system.skills?.[a]?.total ?? 0))[0];
  tichy++;
  try { return cislo(await actor.rollSkill({ skill: dov, target: m.so, ...(m.nastroj ? { tool: m.nastroj } : {}) }, { configure: false })); } finally { tichy--; }
}
function poHodu(hody, { skill, subject } = {}) {
  const celkem = cislo(hody);
  if (tichy || !zapnuto() || !skill || !Number.isFinite(celkem) || !subject) return;
  const scena = canvas.scene ?? game.scenes.get(game.user.viewedScene), token = scena?.tokens.find(t => t.actor === subject || (t.actorLink && t.actorId === subject.id));
  if (token && tokenHrdiny(token) && vyhodnocuje(scena)) pozadej("hledani", scena, { token: token.uuid, dov: skill, celkem });
}
const tokenHrdiny = t => t.actor?.type === "character" || t.actor?.hasPlayerOwner;

async function klik(ev) {
  const b = ev.currentTarget, { rupast: akce, past, i, token: cil } = b.dataset, p = najdi(past);
  if (!p) return ui.notifications.info("Tahle past už tu není.");
  const scena = p.parent.parent;
  if (akce === "spust") {
    if (!game.user.isGM) return;
    if (canvas.scene?.id !== scena.id) await scena.view();
    return spust(p, { token: najdi(cil), rucne: true });
  }
  const c = najdi(cil), kde = t => (akce === "ven" ? c && Math.max(Math.abs(t.x - c.x), Math.abs(t.y - c.y)) <= 2.5 * scena.grid.size : vzdalenost(p.parent, t, 2) !== null);
  const kdo = mojeFigurka(scena, kde) ?? (akce === "ven" && c?.isOwner ? c : null);
  if (!kdo) return ui.notifications.info(game.user.isGM ? "Vyber figurku, která stojí hned vedle." : "Musíš stát hned vedle.");
  if (akce === "zneskodni" && p.system.stav !== "odhalena") return ui.notifications.info("Tahle past už nehrozí.");
  const m = akce === "ven" ? druh(p).ven : moznosti(p)[Number(i)];
  b.disabled = true;
  try {
    const celkem = m.volne ? 99 : await hod(kdo.actor, m);
    if (Number.isFinite(celkem)) pozadej(akce, scena, { past, token: kdo.uuid, i: Number(i), cil, celkem });
  } finally { setTimeout(() => { b.disabled = false; }, 1500); }
}

export function initHrac() {
  Hooks.on("preMoveToken", (token, pohyb) => { try { return predPohybem(token, pohyb); } catch (e) { console.error(`${ID} |`, e); } });
  Hooks.on("preUpdateWall", (wall, zmeny) => { try { return predDvermi(wall, zmeny); } catch (e) { console.error(`${ID} |`, e); } });
  Hooks.on("dnd5e.rollSkillV2", (hody, data) => { try { poHodu(hody, data); } catch (e) { console.error(`${ID} |`, e); } });
}
export function initChat() {
  Hooks.on("renderChatMessageHTML", (_z, html) => { for (const b of html.querySelectorAll("[data-rupast]")) b.addEventListener("click", ev => klik(ev).catch(e => console.error(`${ID} |`, e))); });
}
