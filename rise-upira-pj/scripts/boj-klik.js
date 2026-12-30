// Říše upíra – boj na dvě kliknutí. Začít boj: figurky z mapy, pořadí, hudba. Konec boje: úklid a jedna karta s kořistí.
// Balíček nepřátel: seznam z odhadu síly jde uložit a jedním klikem položit skrytě na mapu.

import { zapnuto } from "./funkce.js";
import { pridej, naAkci, naZpravu, posli } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";

const MOD = "rise-upira-pj";
const W = "world";
const EL = "easy-loot";
const ID = "boj";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const cs = (n) => Number(n).toLocaleString("cs-CZ", { maximumFractionDigits: 2 });
let D;

const pj = () => game.users.activeGM?.isSelf;
const scena = () => game.scenes.active ?? null;
const boj = () => game.combats.find((c) => c.getFlag(W, "rupBoj")) ?? game.combats.find((c) => c.scene?.id === scena()?.id) ?? null;
const jeTruhla = (a) => !!a?.flags?.[EL]?.pile?.episodeId || !!a?.flags?.["item-piles"]?.data?.enabled;
const hp = (a) => a?.system?.attributes?.hp ?? {};
const padl = (c) => c.isDefeated || (c.actor && Number(hp(c.actor).max) > 0 && Number(hp(c.actor).value) <= 0);
const hracZa = (a) => game.users.find((u) => u.active && !u.isGM && u.character?.id === a.id) ?? game.users.find((u) => u.active && !u.isGM && a.testUserPermission(u, "OWNER"));

/** Figurky na aktivní mapě, které umí bojovat. ano = předem zaškrtnuté. */
export function figurky(sc = scena()) {
  const H = CONST.TOKEN_DISPOSITIONS;
  const uz = new Set((boj()?.combatants ?? []).map((c) => c.tokenId));
  const out = [];
  for (const t of sc?.tokens ?? []) {
    const a = t.actor;
    if (!a || !["character", "npc"].includes(a.type) || jeTruhla(a) || uz.has(t.id)) continue;
    const mrtvy = Number(hp(a).max) > 0 && Number(hp(a).value) <= 0;
    const hrdina = a.type === "character";
    if (!hrdina && !(Number(hp(a).max) > 0)) continue; // truhly, předměty a kulisy
    if (!hrdina && mrtvy) continue;
    const druh = hrdina ? "hrdina" : t.disposition === H.HOSTILE ? "nepritel" : "ostatni";
    out.push({ id: t.id, name: hrdina ? a.name : t.name === a.name ? a.name : `${a.name}${t.name && t.name !== a.name ? ` (${t.name})` : ""}`, druh, skryta: !!t.hidden, ano: hrdina || (druh === "nepritel" && !t.hidden) });
  }
  const poradi = { hrdina: 0, nepritel: 1, ostatni: 2 };
  return out.sort((x, y) => poradi[x.druh] - poradi[y.druh] || Number(x.skryta) - Number(y.skryta) || x.name.localeCompare(y.name, "cs"));
}

/* ------------------------------- Hudba ------------------------------- */

/** Bojová hudba: vlajka world.rupBojHudba {playlist, sound} na mapě, jinak playlist s vlajkou world.rupHudba = "boj". */
function bojovaHudba(sc) {
  const f = sc?.getFlag(W, "rupBojHudba");
  if (f === "ticho") return null;
  const p = game.playlists?.get(f?.playlist) ?? game.playlists?.find((x) => x.getFlag(W, "rupHudba") === "boj") ?? null;
  return p ? { p, s: p.sounds.get(f?.sound ?? "") ?? null } : null;
}
/** Co právě hraje ze scén (ne zvuky počasí), aby šlo po boji pokračovat. */
function hraje(sc) {
  const ids = new Set([sc?.playlist?.id, D.Stul?.state?.().hudba].filter(Boolean));
  return [...ids].map((id) => game.playlists.get(id)).filter((p) => p?.playing).map((p) => ({ id: p.id, sounds: p.sounds.filter((s) => s.playing).map((s) => s.id) }));
}
async function pust({ p, s }) {
  if (s) return p.update({ playing: true, sounds: p.sounds.map((x) => ({ _id: x.id, playing: x.id === s.id })) });
  return p.playing ? null : p.playAll();
}
async function hudbaZpet(z) {
  if (!z) return;
  const b = game.playlists.get(z.boj);
  if (b?.playing) await b.stopAll();
  for (const x of z.pred ?? []) {
    const p = game.playlists.get(x.id);
    if (!p || p.playing) continue;
    if (x.sounds?.length) await p.update({ playing: true, sounds: p.sounds.map((s) => ({ _id: s.id, playing: x.sounds.includes(s.id) })) });
    else await p.playAll();
  }
}

/* ----------------------------- Začít boj ----------------------------- */

/** Pořadí hodí hráč ve svém okně. Kdo není ve hře, za toho hodí hra. */
async function hodPoradi(c, kdo) {
  const bezHrace = [];
  const cekame = [];
  for (const k of kdo) {
    const u = k.actor?.type === "character" ? hracZa(k.actor) : null;
    if (u) {
      cekame.push(k.actor.name);
      posli("bojPoradi", { userId: u.id, actorId: k.actorId });
    } else bezHrace.push(k.id);
  }
  // Hody nestvůr vidí jen PJ, jinak by v chatu stálo jejich jméno.
  if (bezHrace.length) {
    const npc = bezHrace.filter((id) => c.combatants.get(id)?.actor?.type !== "character");
    const pc = bezHrace.filter((id) => !npc.includes(id));
    if (npc.length) await c.rollInitiative(npc, { messageOptions: { messageMode: "gm", rollMode: "gmroll" } });
    if (pc.length) await c.rollInitiative(pc);
  }
  return cekame;
}

export async function zacni(ids, { odkryt = true } = {}) {
  const sc = scena();
  const vyber = ids.map((id) => sc?.tokens.get(id)).filter((t) => t?.actor);
  if (!vyber.length) return ui.notifications.warn("Zaškrtni aspoň jednu figurku.");
  if (odkryt) {
    const skryte = vyber.filter((t) => t.hidden);
    if (skryte.length) await sc.updateEmbeddedDocuments("Token", skryte.map((t) => ({ _id: t.id, hidden: false })));
  }
  let c = boj();
  const novy = !c;
  c ??= await Combat.implementation.create({ scene: sc.id, active: true });
  if (!c) throw new Error("boj se nepodařilo založit");
  if (!c.getFlag(W, "rupBoj")) {
    const h = zapnuto("bojHudba") ? bojovaHudba(sc) : null;
    const pred = h ? hraje(sc).filter((x) => x.id !== h.p.id) : [];
    await c.setFlag(W, "rupBoj", { sc: sc.id, hudba: h ? { boj: h.p.id, pred } : null, novy });
    if (h)
      try {
        for (const x of pred) await game.playlists.get(x.id)?.stopAll();
        await pust(h);
      } catch (e) {
        console.error(MOD, e);
        ui.notifications.warn("Bojová hudba se nepustila, boj běží dál.");
      }
  }
  const uz = new Set(c.combatants.map((x) => x.tokenId));
  const novi = await c.createEmbeddedDocuments("Combatant", vyber.filter((t) => !uz.has(t.id)).map((t) => ({ tokenId: t.id, sceneId: sc.id, actorId: t.actorId, hidden: t.hidden })));
  await hodPoradi(c, novi);
  await spustKdyz(c);
  return c;
}

/** Boj se rozběhne sám, jakmile mají všichni hozeno. */
const spousti = new Set();
async function spustKdyz(c) {
  if (!pj() || !c?.getFlag(W, "rupBoj") || c.started || spousti.has(c.id) || !c.combatants.size) return;
  if (c.combatants.some((k) => k.initiative === null || k.initiative === undefined)) return;
  spousti.add(c.id);
  try {
    await c.startCombat();
  } finally {
    spousti.delete(c.id);
  }
}
const cekaNa = (c) => c.combatants.filter((k) => k.initiative === null || k.initiative === undefined);

/* ----------------------------- Konec boje ----------------------------- */

export async function skonci() {
  const c = boj();
  if (!c) return ui.notifications.warn("Žádný boj neběží.");
  await c.delete(); // kartu, hudbu a úklid udělá hák níž, ať boj ukončíš odkudkoli
}

async function poBoji(c) {
  const f = c.getFlag(W, "rupBoj");
  if (!pj() || !zapnuto(ID) || !(f || c.started)) return;
  await hudbaZpet(f?.hudba).catch((e) => console.error(MOD, e));
  // Schopnosti „jednou za kolo“ se po boji vrátí, stejně jako když boj ukončí samo D&D.
  await c._recoverUses?.({ turn: true, turnEnd: true, turnStart: true })?.catch?.((e) => console.error(MOD, e));
  const sc = game.scenes.get(f?.sc) ?? c.scene ?? scena();
  const druzina = D.partyActors();
  const radky = druzina.map((a) => {
    const h = hp(a);
    const cast = h.max ? h.value / h.max : 1;
    const stav = h.value <= 0 ? "<strong>v bezvědomí</strong>" : cast < 0.5 ? "vážně zraněný" : cast < 1 ? "zraněný" : "v pořádku";
    return `<li${h.value <= 0 ? ' class="rup-err"' : ""}>${esc(a.name)}: ${h.value}/${h.max} životů, ${stav}</li>`;
  });
  const tela = c.combatants.filter((k) => k.actor?.type === "npc" && padl(k)).map((k) => k.tokenId);
  const utekli = c.combatants.filter((k) => k.actor?.type === "npc" && k.token?.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE && !padl(k)).map((k) => k.name);
  const hromadky = truhly(sc);
  const mince = hromadky.reduce((s, a) => s + mede(a), 0);
  const suroviny = skupiny(sc, tela).length;
  const veci = hromadky.filter((a) => a.items.size).length;
  await ChatMessage.create({
    whisper: ChatMessage.getWhisperRecipients("GM"),
    flags: { [W]: { rupBoj: { sc: sc?.id ?? null, tela } } },
    content: card({
      kind: "auto",
      icon: "fa-flag",
      title: "Po boji",
      sub: c.round ? `${c.round}. kolo` : "",
      body: `<ul>${radky.join("")}</ul><p>${hromadky.length ? `Kořist leží na mapě: ${hromadky.length === 1 ? "1 truhla" : `${hromadky.length}× truhla`}${veci ? "" : ", jen mince"}. Hráči ji otevřou dvojklikem.` : "Na mapě neleží žádná kořist."}</p>${utekli.length ? `<p>Na nohou zůstali: ${esc(utekli.join(", "))}.</p>` : ""}`,
      buttons: [
        ...(suroviny ? [{ label: "Sebrat suroviny z těl", icon: "fa-skull", action: "bojSuroviny" }] : []),
        ...(mince ? [{ label: "Rozdělit mince", icon: "fa-coins", action: "bojMince" }] : []),
        { label: "Krátký odpočinek", icon: "fa-mug-hot", action: "bojOdpocinek" }
      ]
    })
  });
  D.PJPanel.instance?.rendered && D.PJPanel.instance.render();
}

/* ------------------------------ Suroviny ------------------------------ */

const api = () => game.modules.get(MOD)?.api;
/** Těla podle druhu suroviny. Každý druh se hází jednou. */
function skupiny(sc, ids) {
  const H = api()?.Harvest;
  const out = new Map();
  if (!H) return [];
  for (const id of ids) {
    const t = sc?.tokens.get(id);
    if (!t?.actor || t.getFlag(W, "rupHarvested")) continue;
    const h = H.guess(t.actor);
    if (!h) continue;
    const g = out.get(h.id) ?? { h, tokeny: [], cr: 0 };
    g.tokeny.push(t);
    g.cr = Math.max(g.cr, Number(t.actor.system.details?.cr) || 0);
    out.set(h.id, g);
  }
  return [...out.values()];
}
const nejlepsi = (skill) => [...D.partyActors()].filter((a) => hp(a).value > 0).sort((a, b) => (Number(b.system.skills?.[skill]?.total) || 0) - (Number(a.system.skills?.[skill]?.total) || 0))[0];

export async function seberSuroviny(sc, ids) {
  let n = 0;
  for (const g of skupiny(sc, ids)) {
    const kdo = nejlepsi(g.h.skill);
    if (!kdo) return ui.notifications.warn("Není kdo by sbíral, všichni jsou v bezvědomí.");
    // Víc těl téhož druhu = víc surovin, ale pořád jeden hod.
    const h = { ...g.h, bezOkna: true, parts: g.h.parts.map((p) => ({ ...p, qty: g.tokeny.map(() => `max(0, ${p.qty})`).join(" + ") })) };
    const ok = await api().Harvest.run(kdo, h, g.cr, "");
    if (ok === null) continue;
    await sc.updateEmbeddedDocuments("Token", g.tokeny.map((t) => ({ _id: t.id, [`flags.${W}.rupHarvested`]: true })));
    n += 1;
  }
  if (!n) ui.notifications.info("Z těl už nic sebrat nejde.");
  return n;
}

/* ------------------------------- Mince ------------------------------- */

const KURZ = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
const mede = (a) => Object.entries(KURZ).reduce((s, [k, r]) => s + (Number(a.system.currency?.[k]) || 0) * r, 0);
/** Truhly s kořistí po padlých. Připravené truhly a sejfy z map sem schválně nepatří, ty si hráči otevírají sami. */
function truhly(sc) {
  const out = new Map();
  for (const t of sc?.tokens ?? []) if (t.actor?.flags?.[EL]?.pile?.episodeId) out.set(t.actor.uuid, t.actor);
  return [...out.values()];
}

let deli = false;
export async function rozdelMince(sc) {
  if (deli) return;
  deli = true;
  try {
    const kam = truhly(sc).filter((a) => mede(a) > 0);
    const komu = D.partyActors();
    const celkem = kam.reduce((s, a) => s + mede(a), 0);
    const dil = Math.floor(celkem / (komu.length || 1));
    if (!komu.length || !dil) return ui.notifications.info("Není co dělit.");
    let zbyva = celkem - dil * komu.length;
    // Zbytek pár měďáků zůstane v první truhle. Nejdřív se bere, potom dává, aby mince nevznikly navíc.
    const puvodni = kam.map((a) => [a, foundry.utils.deepClone(a.system.currency)]);
    const dostali = [];
    try {
      for (const a of kam) {
        await a.update({ "system.currency": { pp: 0, gp: 0, ep: 0, sp: 0, cp: zbyva } });
        zbyva = 0;
      }
      for (const a of komu) {
        await D.changeMoney(a, dil / 100);
        dostali.push(a);
      }
    } catch (e) {
      for (const a of dostali) await D.changeMoney(a, -dil / 100);
      for (const [a, c] of puvodni) await a.update({ "system.currency": c });
      throw e;
    }
    for (const a of komu) await D.Ledger?.add?.({ amt: dil / 100, cat: "Kořist", who: a.name, note: "rozdělené mince po boji" });
    await ChatMessage.create({ content: card({ kind: "ledger", icon: "fa-coins", title: "Rozdělené mince", body: `<p>${komu.map((a) => esc(a.name)).join(", ")}: každý <strong>${cs(dil / 100)} zl</strong>.</p>` }) });
    return dil;
  } finally {
    deli = false;
  }
}

/* ------------------------------ Odpočinek ------------------------------ */

async function odpocinek() {
  const druzina = D.partyActors();
  if (!druzina.length) return;
  const typ = CONFIG.DND5E.restTypes?.short;
  await ChatMessage.create({
    type: "request",
    flavor: "Krátký odpočinek",
    speaker: ChatMessage.getSpeaker({ user: game.user }),
    system: { button: { icon: typ?.icon ?? "fa-solid fa-mug-hot", label: "Krátký odpočinek" }, data: { newDay: false, recoverTemp: false, recoverTempMax: false, type: "short" }, handler: "rest", targets: druzina.map((a) => ({ actor: a.uuid })) }
  });
  await D.advance(3600);
  ui.notifications.info("Hráčům přišlo tlačítko odpočinku a čas se posunul o hodinu.");
}

/* ------------------------------- Balíčky ------------------------------- */

// Uložené boje leží v deníku jen pro PJ, ne v nastavení světa, které Foundry posílá i hráčům.
const balicky = () => {
  try {
    return JSON.parse(D.findJournal("boje")?.getFlag(W, "boje") || "{}");
  } catch (e) {
    console.error(MOD, e);
    return {};
  }
};
async function ulozBalicky(b) {
  const j = await D.ensureJournal("boje", "PJ – Připravené boje (data panelu)", [{ name: "Boje", content: "<p>Data panelu. Boje se ukládají v Nástrojích, záložka Boj.</p>", ownership: { default: 0 } }], 0);
  await j.setFlag(W, "boje", JSON.stringify(b));
}
/** Rozestaví nepřátele skrytě do řad kolem středu toho, co PJ právě vidí. */
export async function poloz(items) {
  const sc = scena();
  if (!sc) return ui.notifications.warn("Není aktivní žádná mapa.");
  const g = sc.grid?.size ?? 100;
  const kusy = items.flatMap((x) => Array(x.n).fill(game.actors.get(x.id))).filter(Boolean).slice(0, 40);
  if (!kusy.length) return ui.notifications.warn("Seznam nepřátel je prázdný.");
  const naMape = globalThis.canvas?.scene?.id === sc.id && canvas.stage?.pivot;
  const r = sc.dimensions ?? {};
  const stred = naMape ? { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y } : { x: (r.sceneX ?? 0) + (r.sceneWidth ?? sc.width) / 2, y: (r.sceneY ?? 0) + (r.sceneHeight ?? sc.height) / 2 };
  const krok = g * Math.max(1, ...kusy.map((a) => Number(a.prototypeToken?.width) || 1));
  const vRade = Math.ceil(Math.sqrt(kusy.length));
  const x0 = Math.floor((stred.x - (vRade * krok) / 2) / g) * g;
  const y0 = Math.floor((stred.y - (vRade * krok) / 2) / g) * g;
  const data = [];
  for (const [i, a] of kusy.entries()) data.push((await a.getTokenDocument({ x: x0 + (i % vRade) * krok, y: y0 + Math.floor(i / vRade) * krok, hidden: true }, { parent: sc })).toObject());
  const nove = await sc.createEmbeddedDocuments("Token", data);
  ui.notifications.info(`Na mapě ${sc.navName || sc.name} je ${nove.length} skrytých figurek. Rozestav je, kam patří.`);
  return nove;
}

/* ------------------------------- Panel ------------------------------- */

const stav = { vybira: false, volby: null, odkryt: true };

function html(panel) {
  const c = boj();
  const ceka = c ? cekaNa(c) : [];
  const tl = (dela, ikona, text, cls = "", arg = "") => `<button type="button" class="${cls}" data-action="misto" data-do="${dela}" ${arg !== "" ? `data-arg="${esc(arg)}"` : ""}><i class="fa-solid ${ikona}"></i> ${text}</button>`;
  let h = "<h2>Boj na mapě</h2>";
  if (stav.vybira) {
    const l = figurky();
    stav.volby ??= Object.fromEntries(l.map((x) => [x.id, x.ano]));
    const chybi = c ? [] : D.partyActors().filter((a) => ![...(scena()?.tokens ?? [])].some((t) => t.actorId === a.id));
    const nad = { hrdina: "Družina", nepritel: "Nepřátelé", ostatni: "Ostatní" };
    h += Object.keys(nad)
      .map((d) => {
        const x = l.filter((y) => y.druh === d);
        return x.length ? `<h3>${nad[d]}</h3><ul class="rup-checks">${x.map((y) => `<li><label><input type="checkbox" name="bojFig" value="${y.id}" ${(stav.volby[y.id] ?? y.ano) ? "checked" : ""}> ${esc(y.name)}${y.skryta ? " <small>(skrytá)</small>" : ""}</label></li>`).join("")}</ul>` : "";
      })
      .join("");
    if (!l.length) h += `<p class="rup-hint">Na aktivní mapě není nikdo, kdo by mohl bojovat.</p>`;
    if (chybi.length) h += `<p class="rup-warn">Na mapě chybí figurka: ${esc(chybi.map((a) => a.name).join(", "))}.</p>`;
    if (l.some((x) => x.skryta)) h += `<label><input type="checkbox" name="bojOdkryt" ${stav.odkryt ? "checked" : ""}> Zaškrtnuté skryté hned ukázat hráčům</label>`;
    return `${h}<div class="rup-buttons">${l.length ? tl("bojStart", "fa-hand-fist", c ? "Přidat do boje" : "Do boje!", "rup-primary") : ""}${tl("bojZrusit", "fa-xmark", "Zpět")}</div>`;
  }
  if (c) {
    const na = c.combatant;
    h += c.started ? `<p><strong>${c.round}. kolo</strong>, na tahu: ${esc(na?.actor?.type === "character" ? na.actor.name : (na?.actor?.name ?? "nikdo"))}</p>` : "<p>Boj je připravený.</p>";
    if (ceka.length) h += `<p class="rup-warn">Čeká se na pořadí: ${esc(ceka.map((k) => k.actor?.name ?? k.name).join(", "))}</p>`;
    return `${h}<div class="rup-buttons">${ceka.length ? tl("bojHodit", "fa-dice-d20", "Hodit za ně") : ""}${tl("bojKonec", "fa-flag", "Konec boje", "rup-primary")}${tl("bojVybrat", "fa-plus", "Přidat figurky")}</div>`;
  }
  const b = Object.entries(balicky());
  const items = panel?.boj?.items ?? [];
  h += `<div class="rup-buttons">${tl("bojVybrat", "fa-hand-fist", "Začít boj", "rup-primary")}${items.length ? tl("bojPolozit", "fa-map-pin", "Položit seznam níž na mapu") + tl("bojUlozit", "fa-box", "Uložit seznam jako balíček") : ""}</div>`;
  if (b.length) h += `<details class="rup-more" data-keep="boj-balicky"><summary>Připravené boje (${b.length})</summary>${b.map(([id, x]) => `<div class="rup-inline"><span><strong>${esc(x.nazev)}</strong> <small>${esc(x.items.map((i) => `${i.n}× ${game.actors.get(i.id)?.name ?? "?"}`).join(", "))}</small></span>${tl("bojBalicek", "fa-map-pin", "Na mapu", "", id)}${tl("bojBalicekPryc", "fa-trash", "Smazat", "", id)}</div>`).join("")}</details>`;
  return h;
}
const prectiVolby = (panel) => {
  const el = panel.element;
  for (const x of el?.querySelectorAll?.('input[name="bojFig"]') ?? []) (stav.volby ??= {})[x.value] = x.checked;
  const o = el?.querySelector?.('input[name="bojOdkryt"]');
  if (o) stav.odkryt = o.checked;
};

export function initBojKlik(deps) {
  D = deps;
  pridej("boj", ID, html, 10);
  naAkci("bojVybrat", () => void Object.assign(stav, { vybira: true, volby: null }));
  naAkci("bojZrusit", () => void Object.assign(stav, { vybira: false, volby: null }));
  naAkci("bojStart", async (panel) => {
    prectiVolby(panel);
    const ids = figurky().filter((x) => stav.volby[x.id] ?? x.ano).map((x) => x.id);
    if (await zacni(ids, { odkryt: stav.odkryt })) Object.assign(stav, { vybira: false, volby: null });
  });
  naAkci("bojHodit", async () => {
    const c = boj();
    if (!c) return;
    await c.rollInitiative(cekaNa(c).map((k) => k.id));
    await spustKdyz(c);
  });
  naAkci("bojKonec", () => skonci());
  naAkci("bojPolozit", (panel) => poloz(panel.boj.items).then(() => {}));
  naAkci("bojUlozit", async (panel) => {
    const nazev = await foundry.applications.api.DialogV2.prompt({ window: { title: "Uložit boj" }, content: '<label>Jméno boje <input type="text" name="nazev" autofocus></label>', ok: { label: "Uložit", callback: (ev, b) => b.form.elements.nazev.value.trim() }, rejectClose: false });
    if (nazev) await ulozBalicky({ ...balicky(), [foundry.utils.randomID()]: { nazev, items: panel.boj.items.map(({ id, n }) => ({ id, n })) } });
  });
  naAkci("bojBalicek", (panel, el) => poloz(balicky()[el.dataset.arg]?.items ?? []).then(() => {}));
  naAkci("bojBalicekPryc", async (panel, el) => {
    const x = balicky()[el.dataset.arg];
    if (!x || !(await foundry.applications.api.DialogV2.confirm({ window: { title: "Smazat připravený boj?" }, content: `<p>${esc(x.nazev)}</p>`, rejectClose: false }))) return;
    await ulozBalicky(Object.fromEntries(Object.entries(balicky()).filter(([id]) => id !== el.dataset.arg)));
  });
  const zeZpravy = (m) => {
    const f = m?.flags?.[W]?.rupBoj ?? {};
    return [game.scenes.get(f.sc) ?? scena(), f.tela ?? []];
  };
  CARD_ACTIONS.bojSuroviny = (a, m) => seberSuroviny(...zeZpravy(m));
  CARD_ACTIONS.bojMince = (a, m) => rozdelMince(zeZpravy(m)[0]);
  CARD_ACTIONS.bojOdpocinek = () => odpocinek();
  // Hráči vyskočí jeho obvyklé okno hodu na pořadí.
  naZpravu(
    "bojPoradi",
    (msg) => {
      if (msg.userId !== game.user.id) return;
      const a = game.actors.get(msg.actorId);
      if (a?.isOwner) return a.rollInitiativeDialog();
    },
    "vsichni"
  );
  // Zaškrtnutí se pamatuje hned, aby ho překreslení panelu nevrátilo.
  document.addEventListener("change", (ev) => {
    const x = ev.target;
    if (x?.name === "bojFig") (stav.volby ??= {})[x.value] = x.checked;
    else if (x?.name === "bojOdkryt") stav.odkryt = x.checked;
  });
  let cas = null;
  const obnov = () => {
    clearTimeout(cas);
    cas = setTimeout(() => {
      const p = D.PJPanel.instance;
      if (p?.rendered && p.tab === "fight" && !stav.vybira && !p.busy) p.render();
    }, 200);
  };
  for (const h of ["updateCombat", "createCombatant", "deleteCombatant"]) Hooks.on(h, () => game.user.isGM && obnov());
  Hooks.on("updateCombatant", (k, zmeny) => {
    if ("initiative" in zmeny) spustKdyz(k.combat ?? k.parent).catch((e) => console.error(MOD, e));
    if (game.user.isGM) obnov();
  });
  Hooks.on("deleteCombat", (c) => {
    if (game.user.isGM) obnov();
    poBoji(c).catch((e) => console.error(MOD, e));
  });
}
export const _zkouska = { stav, html, truhly, skupiny, mede, poBoji };
