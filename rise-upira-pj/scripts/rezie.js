// Říše upíra – režisér boje. Hlídá kola a životy a PJ nabídne, co má podle přípravy přijít. Sám nikdy nic neudělá.
// Modul neobsahuje žádný příběh: pravidla leží v deníku PJ (role „rezie-pj“, vlajka world.rezie), ten hráči nevidí.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci } from "./mista.js";
import { otres } from "./scena.js";

const MOD = "rise-upira-pj";
const W = "world";
const ROLE = "rezie-pj";
let D;

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const holy = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const varuj = (t) => (ui.notifications.warn(t), false);

/* --- Data --- */
const denik = () => D.findJournal(ROLE);
export const boje = () => denik()?.getFlag(W, "rezie")?.boje ?? [];
const bojTed = () => {
  const l = game.combats?.filter((c) => c.started) ?? [];
  return l.find((c) => c.active) ?? l[0] ?? null;
};
const PRAZDNY = { boj: null, hotovo: [], smrt: [], pocty: {}, puvodni: [], misto: null };
/** Stav běžících bojů je v deníku PJ, ne v boji samotném: ten se posílá i hráčům. Pole se ukládá vždy celé. */
function stavBoje(c) {
  const x = (denik()?.getFlag(W, "rezieStav") ?? []).find((s) => s.c === c.id);
  return { ...foundry.utils.deepClone(PRAZDNY), ...foundry.utils.deepClone(x ?? {}), c: c.id };
}
async function ulozStav(s) {
  const j = denik() ?? (await D.ensureJournal(ROLE, "PJ – Režisér boje", [], 0));
  const l = (j.getFlag(W, "rezieStav") ?? []).filter((x) => x.c !== s.c);
  await j.setFlag(W, "rezieStav", [...l, s].slice(-5));
}
/** Zápisy jdou jeden po druhém, aby si klik a hlídání smrti nepřepsaly stav. */
let fronta = Promise.resolve();
const poRade = (fn) => {
  const p = fronta.then(fn);
  fronta = p.catch((e) => console.error(MOD, e));
  return p;
};
const uprav = (c, fn) => poRade(async () => {
  const s = stavBoje(c);
  if ((await fn(s)) !== false) await ulozStav(s);
  return s;
});

/* --- Kdo je kdo --- */
/** Sedí figurka na popis? Popis je jméno, nebo { id, jmeno }. Postavy hráčů nikdy. */
export function je(t, kdo) {
  const a = t?.actor;
  if (!a || a.hasPlayerOwner) return false;
  const k = typeof kdo === "string" ? { jmeno: kdo } : (kdo ?? {});
  if (k.id && (t.actorId ?? a.id) === k.id) return true;
  const j = holy(k.jmeno);
  return !!j && [t.name, a.name, game.actors.get(t.actorId)?.name].some((n) => holy(n).includes(j));
}
const hp = (t) => t?.actor?.system?.attributes?.hp ?? { value: 0, max: 0 };
const zije = (t) => Number(hp(t).value) > 0;
const vBoji = (c) => c.combatants.map((k) => k.token).filter(Boolean);
const scenaBoje = () => game.scenes.active;
const skryte = (kdo) => (scenaBoje()?.tokens.filter((t) => t.hidden && !vypnuta(t) && je(t, kdo)) ?? []);
const vypnuta = (t) => Number(hp(t).max) > 0 && !zije(t);
const jmenoKoho = (kdo) => (typeof kdo === "string" ? kdo : kdo?.jmeno) ?? "";

/** Který připravený boj to je: napřed ruční volba, pak ten, jehož nepřátelé v boji opravdu jsou. */
export function ktery(c, s = stavBoje(c)) {
  if (s.boj === "zadny") return null;
  const l = boje();
  const rucne = l.find((b) => b.id === s.boj);
  if (rucne) return rucne;
  const t = vBoji(c);
  const sc = scenaBoje()?.id;
  return l.map((b) => ({ b, n: (b.poznej ?? []).filter((k) => t.some((x) => je(x, k))).length, m: (b.sceny ?? []).includes(sc) ? 1 : 0 })).filter((x) => x.n).sort((x, y) => y.m - x.m || y.n - x.n)[0]?.b ?? null;
}

/* --- Co má teď přijít --- */
/**
 * Pravidlo: { id, kdy, text, rekni, tlacitka: [{ text, icon, akce: [...] }], skupina, vyzaduje, naConto }
 * kdy: { kolo: 2 } | { kazdeKolo: 2, do: 5 } | { zivoty: 0.5, kdo } | { tah: true, kdo } | { smrt: 2, kdo } | { pohrbeno: 3 } | { rucne: true }
 */
export function naRade(c, b, s = stavBoje(c)) {
  const out = [];
  const t = vBoji(c);
  const hotovo = new Set(s.hotovo);
  const pridejJe = (p, klic, navic = {}) => !hotovo.has(klic) && out.push({ p, klic, ...navic });
  for (const p of b?.pravidla ?? []) {
    const k = p.kdy ?? {};
    if (p.skupina && hotovo.has(`stop:${p.skupina}`)) continue;
    if (k.kolo && c.round >= k.kolo) pridejJe(p, p.id);
    else if (k.kazdeKolo && c.round >= k.kazdeKolo && c.round <= (k.do ?? 99)) pridejJe(p, `${p.id}@${c.round}`);
    else if (k.zivoty !== undefined) {
      const x = t.find((y) => je(y, k.kdo) && zije(y) && Number(hp(y).value) <= Math.floor(Number(hp(y).max) * k.zivoty + 0.001));
      if (x) pridejJe(p, p.id, { t: x });
    } else if (k.tah) {
      const x = c.combatant?.token;
      if (x && je(x, k.kdo) && zije(x)) pridejJe(p, `${p.id}@${c.round}`, { t: x });
    } else if (k.smrt !== undefined) {
      for (const m of s.smrt) {
        const x = t.find((y) => y.id === m.t);
        if (!x || !je(x, k.kdo)) continue;
        const klic = `${p.id}@${m.t}@${m.kolo}`;
        if (hotovo.has(`hrob:${m.t}`)) continue;
        if (c.round >= m.kolo + k.smrt) pridejJe(p, klic, { t: x });
        else if (p.zabranit) out.push({ p, klic, t: x, ceka: m.kolo + k.smrt });
      }
    } else if (k.pohrbeno && s.hotovo.filter((h) => h.startsWith("hrob:")).length >= k.pohrbeno) pridejJe(p, p.id);
  }
  return out;
}

/* --- Akce, vždy jen po kliknutí --- */
const vedle = (sc, u) => {
  const g = sc.grid?.size ?? 100;
  const obs = new Set(sc.tokens.map((t) => `${Math.round(t.x / g)},${Math.round(t.y / g)}`));
  const [x, y] = [Math.round(u.x / g), Math.round(u.y / g)];
  for (let r = 1; r < 5; r += 1) for (let dx = -r; dx <= r; dx += 1) for (let dy = -r; dy <= r; dy += 1) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !obs.has(`${x + dx},${y + dy}`)) return { x: (x + dx) * g, y: (y + dy) * g };
  return { x: u.x, y: u.y };
};
async function doBoje(c, tokeny) {
  const uz = new Map(c.combatants.map((k) => [k.tokenId ?? k.token?.id, k]));
  for (const t of tokeny) if (uz.get(t.id)?.hidden) await uz.get(t.id).update({ hidden: false });
  const nove = tokeny.filter((t) => !uz.has(t.id));
  if (!nove.length) return;
  const l = await c.createEmbeddedDocuments("Combatant", nove.map((t) => ({ tokenId: t.id, sceneId: t.parent.id, actorId: t.actorId, hidden: false })));
  await c.rollInitiative(l.map((k) => k.id));
}
const AKCE = {
  /** Odkryje předem skryté figurky a dá je do boje. Když na mapě žádná skrytá není a je dovoleno doplnit, postaví novou. */
  async odkryj(a, { c, s }) {
    const sc = scenaBoje();
    if (!sc) return varuj("Žádná mapa teď není spuštěná.");
    let n = a.pocet ?? 99;
    if (a.nejvys) n = Math.min(n, a.nejvys - vBoji(c).filter((t) => je(t, a.kdo) && !t.hidden && zije(t)).length);
    if (n < 1) return varuj(`${jmenoKoho(a.kdo)}: na mapě jich je nejvíc, kolik má být. Pusť je, až některé padne.`);
    const l = skryte(a.kdo).slice(0, n);
    const prvni = l[0] ?? null;
    if (prvni) s.misto = [prvni.x, prvni.y];
    if (l.length) await sc.updateEmbeddedDocuments("Token", l.map((t) => ({ _id: t.id, hidden: false })));
    const chybi = (a.pocet ?? 0) - l.length;
    if (a.doplnit && Math.min(chybi, n - l.length) > 0) {
      const k = typeof a.kdo === "string" ? { jmeno: a.kdo } : a.kdo;
      const actor = game.actors.get(k.id) ?? game.actors.find((x) => !x.hasPlayerOwner && holy(x.name).includes(holy(k.jmeno)));
      const u = sc.tokens.find((t) => je(t, a.kdo)) ?? sc.tokens.find((t) => a.vedle && je(t, a.vedle)) ?? vBoji(c).find((t) => t.parent?.id === sc.id && !t.actor?.hasPlayerOwner);
      if (actor && u) for (let i = 0; i < Math.min(chybi, n - l.length); i += 1) {
        const data = (await actor.getTokenDocument({ ...vedle(sc, s.misto ? { x: s.misto[0], y: s.misto[1] } : u), hidden: false, flags: { [W]: { rezie: true } } })).toObject();
        l.push(...(await sc.createEmbeddedDocuments("Token", [data])));
      }
    }
    if (!l.length) return varuj(`Na mapě „${sc.navName || sc.name}“ není připravená skrytá figurka: ${jmenoKoho(a.kdo)}. Přetáhni ji z karet, nebo ji jen odehraj slovy.`);
    await doBoje(c, l);
    if (a.pocet && l.length < Math.min(a.pocet, n)) ui.notifications.info(`${jmenoKoho(a.kdo)}: připravených bylo jen ${l.length} z ${a.pocet}.`);
  },
  /** Schová figurku a vyřadí ji z boje. */
  async schovej(a, { c, t }) {
    const l = t && !a.kdo ? [t] : vBoji(c).filter((x) => je(x, a.kdo) && !x.hidden);
    if (!l.length) return varuj(`${jmenoKoho(a.kdo)}: na mapě ji nevidím.`);
    for (const x of l) await x.update({ hidden: true });
    await c.deleteEmbeddedDocuments("Combatant", c.combatants.filter((k) => l.some((x) => x.id === (k.tokenId ?? k.token?.id))).map((k) => k.id));
  },
  async podoba(a, { c, t }) {
    const x = t ?? vBoji(c).find((y) => je(y, a.kdo));
    if (!x) return varuj(`${jmenoKoho(a.kdo)}: v boji není.`);
    const z = {};
    if (a.barva) z["texture.tint"] = a.barva;
    if (a.obrazek) z["texture.src"] = a.obrazek;
    if (a.velikost) Object.assign(z, { "texture.scaleX": a.velikost, "texture.scaleY": a.velikost });
    if (a.jmeno) z.name = a.jmeno;
    await x.update(z);
  },
  /** o = kolik životů, krat = jméno počítadla, max = zvednout i maximum */
  async vylec(a, { c, s, t }) {
    const x = (a.kdo ? vBoji(c).find((y) => je(y, a.kdo) && zije(y)) : null) ?? (a.kdo ? null : t);
    if (!x) return varuj(`${jmenoKoho(a.kdo)}: v boji není nikdo živý.`);
    const o = a.o * (a.krat ? pocet(s, a.krat) : 1);
    const h = hp(x);
    const max = Number(h.max) + (a.max ? o : 0);
    await x.actor.update({ "system.attributes.hp.value": Math.min(max, Number(h.value) + o), ...(a.max ? { "system.attributes.hp.max": max } : {}) }, a.max ? { isRest: true } : {});
  },
  async vstan(a, { c, t }) {
    if (!t) return varuj("Nevím, kdo má vstát.");
    await t.actor.update({ "system.attributes.hp.value": Math.max(1, Math.floor(Number(hp(t).max) * (a.podil ?? 0.5))) });
    if (t.actor.statuses?.has("dead")) await t.actor.toggleStatusEffect?.("dead", { active: false });
    const k = c.combatants.find((y) => (y.tokenId ?? y.token?.id) === t.id);
    if (k?.defeated) await k.update({ defeated: false });
  },
  /** Skončí boj pro figurku: vzdá se nebo si lehne. Životy se nemění. */
  async konci(a, { c }) {
    const l = c.combatants.filter((k) => k.token && je(k.token, a.kdo) && !k.defeated);
    if (!l.length) return varuj(`${jmenoKoho(a.kdo)}: v boji už není.`);
    for (const k of l) await k.update({ defeated: true });
  },
  async padni(a, { c }) {
    const x = vBoji(c).find((y) => je(y, a.kdo) && zije(y));
    if (!x) return varuj(`${jmenoKoho(a.kdo)}: v boji není nikdo živý.`);
    await x.actor.update({ "system.attributes.hp.value": 0 });
  },
  async pocet(a, { s }) {
    s.pocty[a.jmeno] = Math.max(0, pocet(s, a.jmeno) + a.o);
  },
  async stop(a, { s }) {
    s.hotovo.push(`stop:${a.skupina}`);
  },
  async otres() {
    if (zapnuto("okamzik")) otres();
  }
};
let pocatky = {};
const pocet = (s, jmeno) => s.pocty[jmeno] ?? pocatky[jmeno] ?? 0;

/** Provede tlačítko pravidla. Vrací false, když se nic nestalo; pravidlo pak zůstane nabídnuté. */
async function udelej(klic, i) {
  const c = bojTed();
  if (!c) return varuj("Boj už neběží.");
  let vysledek = true;
  await uprav(c, async (s) => {
    const b = ktery(c, s);
    pocatky = b?.pocty ?? {};
    const x = naRade(c, b, s).find((y) => y.klic === klic) ?? (b?.pravidla ?? []).filter((p) => p.kdy?.rucne && p.id === klic).map((p) => ({ p, klic }))[0];
    if (!x || x.ceka) return (vysledek = false);
    for (const a of x.p.tlacitka?.[i]?.akce ?? []) {
      const [druh, data] = Object.entries(a)[0];
      if (!AKCE[druh]) return (vysledek = varuj(`Tohle režisér neumí: ${druh}.`));
      if ((await AKCE[druh](data === true ? {} : data, { c, s, t: x.t })) === false) return (vysledek = false);
    }
    if (!x.p.opakovat) s.hotovo.push(klic);
  });
  return vysledek;
}

/* --- Lehčí a druhá vlna --- */
const LEHCI = 0.75;
const nepratele = (c) => vBoji(c).filter((t) => !t.actorLink && t.actor?.type === "npc" && !t.actor.hasPlayerOwner && t.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY && zije(t));
/** Bere i maximum, aby se hráčům nezměnil ukazatel zdraví. isRest = systém kvůli změně nevypíše číslo nad figurkou. */
async function lehci() {
  const c = bojTed();
  if (!c) return varuj("Boj už neběží.");
  let n = 0;
  await uprav(c, async (s) => {
    for (const t of nepratele(c).filter((x) => !s.puvodni.some((p) => p.u === x.uuid))) {
      const max = Number(hp(t).max);
      const novy = Math.max(1, Math.round(max * LEHCI));
      s.puvodni.push({ u: t.uuid, max, na: novy });
      await t.actor.update({ "system.attributes.hp.max": novy, "system.attributes.hp.value": Math.max(1, Math.round((Number(hp(t).value) * novy) / max)) }, { isRest: true });
      n += 1;
    }
    return n > 0;
  });
  ui.notifications.info(n ? `Lehčí: ${n} nepřátel má o čtvrtinu míň životů. Hráči nic nepoznají.` : "Není komu ubrat.");
}
async function vratLehci() {
  const c = bojTed();
  if (!c) return varuj("Boj už neběží.");
  await uprav(c, async (s) => {
    for (const p of s.puvodni) {
      const t = vBoji(c).find((x) => x.uuid === p.u) ?? (await fromUuid(p.u));
      if (!t?.actor) continue;
      const h = hp(t);
      const value = zije(t) ? Math.min(p.max, Math.max(1, Math.round((Number(h.value) * p.max) / (p.na || Number(h.max) || 1)))) : 0;
      await t.actor.update({ "system.attributes.hp.max": p.max, "system.attributes.hp.value": value }, { isRest: true });
    }
    s.puvodni = [];
  });
  ui.notifications.info("Životy nepřátel jsou zpátky, jak byly. Zranění zůstala.");
}
const cekajici = () => scenaBoje()?.tokens.filter((t) => t.hidden && t.actor?.type === "npc" && !t.actor.hasPlayerOwner && t.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE && !vypnuta(t)) ?? [];
async function druhaVlna() {
  const c = bojTed();
  const l = cekajici();
  if (!c || !l.length) return varuj("Na mapě nejsou žádní skrytí nepřátelé.");
  const po = new Map();
  for (const t of l) po.set(t.name, (po.get(t.name) ?? 0) + 1);
  const vyber = await foundry.applications.api.DialogV2.wait({
    window: { title: "Druhá vlna" },
    content: `<p>Koho pustit na mapu a do boje?</p>${[...po].map(([n, k], i) => `<label class="checkbox"><input type="checkbox" name="v${i}"${i ? "" : " checked"}> ${k}× ${esc(n)}</label>`).join("")}`,
    rejectClose: false,
    buttons: [{ action: "pust", label: "Pustit", icon: "fa-solid fa-dungeon", default: true, callback: (ev, b) => [...po.keys()].filter((n, i) => b.form.elements[`v${i}`]?.checked) }, { action: "nic", label: "Zrušit", callback: () => "" }]
  });
  if (!Array.isArray(vyber) || !vyber.length) return false;
  const jdou = l.filter((t) => vyber.includes(t.name));
  await scenaBoje().updateEmbeddedDocuments("Token", jdou.map((t) => ({ _id: t.id, hidden: false })));
  await doBoje(c, jdou);
}

/* --- Karta --- */
const tl = (co, text, { arg = "", i = "", icon = "", trida = "" } = {}) => `<button type="button" class="${trida}" data-action="misto" data-do="${co}" data-arg="${esc(arg)}" data-i="${i}">${icon ? `<i class="fa-solid ${icon}"></i> ` : ""}${esc(text)}</button>`;
function polozka(x) {
  const { p, klic, t, ceka } = x;
  const kdo = t && (p.kdy.smrt !== undefined || p.kdy.zivoty !== undefined) ? `<b>${esc(t.name)}:</b> ` : "";
  if (ceka) return `<li class="rup-rezie-ted"><p>${kdo}${esc(p.zabranit.text)} <small>(kolo ${ceka})</small></p><div class="rup-buttons">${tl("rezHrob", p.zabranit.tlacitko, { arg: t.id, icon: "fa-cross" })}</div></li>`;
  const tlac = (p.tlacitka ?? []).map((b, i) => tl("rezUdelej", b.text, { arg: klic, i, icon: b.icon ?? "fa-play", trida: i ? "" : "rup-primary" })).join("");
  const hrob = p.zabranit && t ? tl("rezHrob", p.zabranit.tlacitko, { arg: t.id, icon: "fa-cross" }) : "";
  return `<li class="rup-rezie-ted"><p>${kdo}${esc(p.text)}</p>${p.rekni ? `<p class="rup-rezie-rekni">„${esc(p.rekni)}“</p>` : ""}<div class="rup-buttons">${tlac}${hrob}${tl("rezHotovo", p.tlacitka?.length ? "Nechat být" : "Hotovo", { arg: klic, icon: "fa-check" })}</div></li>`;
}
export function karta() {
  const c = bojTed();
  if (!game.user.isGM || !c) return "";
  const s = stavBoje(c);
  const b = ktery(c, s);
  pocatky = b?.pocty ?? {};
  const l = naRade(c, b, s);
  const ted = l.filter((x) => !x.ceka);
  const cekaji = l.filter((x) => x.ceka);
  const rucni = (b?.pravidla ?? []).filter((p) => p.kdy?.rucne && !s.hotovo.includes(p.id));
  const dalsi = (b?.pravidla ?? []).filter((p) => p.kdy?.kolo > c.round && !(p.skupina && s.hotovo.includes(`stop:${p.skupina}`))).sort((x, y) => x.kdy.kolo - y.kdy.kolo)[0];
  const skupiny = Object.entries(b?.skupiny ?? {}).map(([id, g]) => (s.hotovo.includes(`stop:${id}`) ? tl("rezSkupina", g.pustit, { arg: id, icon: "fa-play" }) : tl("rezSkupina", g.zastavit, { arg: id, icon: "fa-hand" }))).join("");
  const pocty = Object.keys(b?.pocty ?? {}).map((j) => `<div class="rup-inline"><span>${esc(j)}: <b>${pocet(s, j)}</b></span>${tl("rezPocet", "−", { arg: j, i: -1 })}${tl("rezPocet", "+", { arg: j, i: 1 })}</div>`).join("");
  const volba = boje();
  const lehciJde = nepratele(c).some((t) => !s.puvodni.some((p) => p.u === t.uuid));
  return `<section class="rup-rezie" data-rezie><h3>${b ? esc(b.nazev) : "Boj"} · ${c.round}. kolo</h3>
${ted.length ? `<ul>${ted.map(polozka).join("")}</ul>` : b ? `<p class="rup-hint">Teď nic nepřichází.${dalsi ? ` Další: ${dalsi.kdy.kolo}. kolo.` : ""}</p>` : ""}
${cekaji.length ? `<ul>${cekaji.map(polozka).join("")}</ul>` : ""}${pocty}
<div class="rup-buttons">${skupiny}${s.puvodni.length ? tl("rezVratLehci", "Vrátit životy", { icon: "fa-rotate-left" }) : ""}${lehciJde ? tl("rezLehci", s.puvodni.length ? "Lehčí i pro nové" : "Lehčí", { icon: "fa-feather" }) : ""}${cekajici().length ? tl("rezVlna", "Druhá vlna", { icon: "fa-dungeon" }) : ""}</div>
${rucni.length ? `<details class="rup-more" data-keep="rezie-rucne"><summary>Moc těžké, moc lehké a další</summary><ul>${rucni.map((p) => polozka({ p, klic: p.id })).join("")}</ul></details>` : ""}
${volba.length ? `<details class="rup-more" data-keep="rezie-boj"><summary>${b ? "Jiný boj" : "Vybrat připravený boj"}</summary><div class="rup-buttons">${volba.filter((x) => x !== b).map((x) => tl("rezBoj", x.nazev, { arg: x.id })).join("")}${b ? tl("rezBoj", "Bez přípravy", { arg: "zadny" }) : ""}${s.hotovo.length ? tl("rezZnovu", "Vrátit poslední odškrtnuté", { icon: "fa-rotate-left" }) : ""}</div></details>` : ""}
</section>`;
}

/* --- Hlídání --- */
/** Zapíše, kdo v kterém kole padl a kdo je zase na nohou. Píše jen hlavní PJ. */
export async function hlidej() {
  const c = bojTed();
  if (!c || !zapnuto("rezie") || !boje().length) return;
  if (game.users.activeGM?.isSelf) {
    const s = stavBoje(c);
    const t = vBoji(c).filter((x) => !x.actor?.hasPlayerOwner && Number(hp(x).max) > 0);
    const novi = t.filter((x) => !zije(x) && !s.smrt.some((m) => m.t === x.id));
    const zivi = s.smrt.filter((m) => t.some((x) => x.id === m.t && zije(x)));
    if (novi.length || zivi.length) await uprav(c, (z) => {
      z.smrt = z.smrt.filter((m) => !zivi.some((x) => x.t === m.t));
      for (const x of novi) if (!z.smrt.some((m) => m.t === x.id)) z.smrt.push({ t: x.id, kolo: c.round });
    });
  }
}
let cas;
function obnov() {
  if (!game.user.isGM) return;
  clearTimeout(cas);
  cas = setTimeout(async () => {
    await hlidej().catch((e) => console.error(MOD, e));
    const p = D.PJPanel?.instance;
    if (!p?.rendered) return;
    const stare = p.element.querySelectorAll?.("[data-rezie]") ?? [];
    const nove = zapnuto("rezie") ? karta() : "";
    // Když karta v panelu už je, vymění se jen ona, aby Yanchovi nezmizel rozepsaný text.
    if (stare.length) for (const el of stare) {
      const otevrene = [...el.querySelectorAll("details[open]")].map((d) => d.dataset.keep);
      const tmp = document.createElement("template");
      tmp.innerHTML = nove;
      for (const d of tmp.content.querySelectorAll("details")) d.open = otevrene.includes(d.dataset.keep);
      el.replaceWith(tmp.content);
    }
    else if (nove && !p.element.contains(document.activeElement?.closest?.("input, textarea, select"))) p.render();
  }, 200);
}

const jenPJ = (fn) => async (panel, el) => {
  if (!game.user.isGM) return false;
  await fn(el.dataset.arg, el.dataset.i, el);
};
const sBojem = (fn) => jenPJ(async (arg, i) => {
  const c = bojTed();
  if (!c) return varuj("Boj už neběží.");
  await uprav(c, (s) => fn(s, arg, i, c));
});

export function initRezie(deps) {
  D = deps;
  pridej("sezeni", "rezie", karta, 5);
  pridej("boj", "rezie", karta, 20);
  naAkci("rezUdelej", jenPJ((arg, i) => udelej(arg, Number(i))));
  naAkci("rezHotovo", sBojem((s, klic) => void (s.hotovo.includes(klic) || s.hotovo.push(klic))));
  naAkci("rezHrob", sBojem((s, id) => void (s.hotovo.includes(`hrob:${id}`) || s.hotovo.push(`hrob:${id}`))));
  naAkci("rezSkupina", sBojem((s, id) => {
    const k = `stop:${id}`;
    s.hotovo = s.hotovo.includes(k) ? s.hotovo.filter((x) => x !== k) : [...s.hotovo, k];
  }));
  naAkci("rezPocet", sBojem((s, jmeno, i, c) => {
    pocatky = ktery(c, s)?.pocty ?? {};
    s.pocty[jmeno] = Math.max(0, pocet(s, jmeno) + Number(i));
  }));
  naAkci("rezBoj", sBojem((s, id) => void (s.boj = id)));
  naAkci("rezZnovu", sBojem((s) => void s.hotovo.pop()));
  naAkci("rezLehci", jenPJ(lehci));
  naAkci("rezVratLehci", jenPJ(vratLehci));
  naAkci("rezVlna", jenPJ(druhaVlna));
  for (const h of ["updateCombat", "createCombatant", "deleteCombatant", "updateCombatant"]) Hooks.on(h, () => bojTed() && obnov());
  Hooks.on("deleteCombat", obnov);
  // Pohyb figurek a hrdinové režiséra nezajímají, ať se panel nepřekresluje při každém kroku.
  Hooks.on("updateActor", (a) => bojTed() && !a.hasPlayerOwner && obnov());
  Hooks.on("updateToken", (t, z) => bojTed() && ["hidden", "delta", "name"].some((k) => k in z) && obnov());
  Hooks.on("updateJournalEntry", (j) => j.getFlag(W, "rupRole") === ROLE && obnov());
}
export const _zkouska = { AKCE, udelej, lehci, vratLehci, stavBoje, bojTed };
