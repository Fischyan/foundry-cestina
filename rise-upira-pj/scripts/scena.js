// Říše upíra – dramatický okamžik (otřes, zhasnutí, nápis, ticho) a hodiny, které vidí hráči.
// Tajné hodiny velkého příběhu (Fronts) s tímhle nemají nic společného, sem se nikdy nečtou.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci, naZpravu, posli } from "./mista.js";

const MOD = "rise-upira-pj";
const W = "world";
const NEJVIC_HODIN = 2;
const TMA = 0.95;
let D;

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const cti = (k, jinak) => {
  try {
    return game.settings.get(MOD, k) ?? jinak;
  } catch {
    return jinak;
  }
};
export const klidnyObraz = () => !cti("otres", true) || !!globalThis.canvas?.photosensitiveMode || !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* --- Otřes --- */
/** Zatřese obrazem jen na tomhle počítači. Kdo si otřesy vypnul nebo nemá mapu, neuvidí nic. */
export function zatres() {
  if (klidnyObraz() || !globalThis.canvas?.ready) return false;
  const Shake = foundry.canvas?.animation?.CanvasShakeEffect;
  if (!Shake) return false;
  new Shake({ duration: 900, maxDisplacement: 16, smoothness: 0.4 }).play();
  return true;
}
export function otres() {
  posli("scOtres");
  zatres();
}

/* --- Nápis --- */
/** Text se vkládá jen jako text, nikdy jako html. */
export function ukazNapis(text) {
  text = String(text ?? "").trim().slice(0, 80);
  if (!text) return null;
  document.querySelector(".rup-napis")?.remove();
  const el = document.createElement("div");
  el.className = "rup-napis";
  const s = document.createElement("span");
  s.textContent = text;
  el.append(s);
  document.body.append(el);
  setTimeout(() => el.remove(), 6000);
  return el;
}
export function napis(text) {
  text = String(text ?? "").trim().slice(0, 80);
  if (!text) return false;
  const jmeno = prozradi(text);
  if (jmeno) return ui.notifications.warn(`Tohle by hráčům prozradilo jméno, které neznají: ${jmeno}. Přepiš to.`), false;
  posli("scNapis", { text });
  ukazNapis(text);
  ui.notifications.info(`Hráči vidí: ${text}`);
  return true;
}
/** Skrytá frakce nebo neznámá postava v textu pro hráče. Kontrola nesmí nic shodit. */
function prozradi(text) {
  try {
    return D.Svet?.prozrazuje(text) ?? "";
  } catch (e) {
    console.error(MOD, e);
    return "";
  }
}

/* --- Zhasnout --- */
const zhasnuto = (sc) => sc?.getFlag(W, "rupTma") ?? null;
/** Krátké zatmění přes obraz, aby to bylo znát i na mapě, která už tmavá je. */
export function zatmeni() {
  document.querySelector(".rup-zatmeni")?.remove();
  const el = document.createElement("div");
  el.className = "rup-zatmeni";
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}
export async function zhasni() {
  const sc = game.scenes.active;
  if (!sc) return ui.notifications.warn("Žádná mapa teď není spuštěná."), false;
  if (zhasnuto(sc)) {
    const puvodni = Number(zhasnuto(sc).bylo) || 0;
    await sc.update({ "environment.darknessLevel": puvodni }, { animateDarkness: 1500 });
    await sc.unsetFlag(W, "rupTma");
    return true;
  }
  const bylo = Number(sc.environment?.darknessLevel) || 0;
  posli("scZatmeni");
  zatmeni();
  await sc.update({ "environment.darknessLevel": Math.max(bylo, TMA), [`flags.${W}.rupTma`]: { bylo } }, { animateDarkness: 1200 });
  return true;
}

/* --- Ticho --- */
const hrajici = () => (game.playlists?.filter((p) => p.playing || p.sounds.some((s) => s.playing)) ?? []);
/** Vrátit hudbu jde, jen dokud mezitím nezačalo hrát nic jiného. */
const ztiseno = () => {
  const l = cti("ticho", { hraje: [] }).hraje ?? [];
  return l.length && !hrajici().length ? l : [];
};
export async function ticho() {
  const vratit = ztiseno();
  if (vratit.length) {
    for (const { p, z } of vratit) {
      const pl = game.playlists.get(p);
      const zvuky = pl?.sounds.filter((s) => z.includes(s.id)).map((s) => ({ _id: s.id, playing: true })) ?? [];
      if (zvuky.length) await pl.update({ playing: true, sounds: zvuky });
    }
    await game.settings.set(MOD, "ticho", { hraje: [] });
    return true;
  }
  const ted = hrajici().map((p) => ({ p: p.id, z: p.sounds.filter((s) => s.playing).map((s) => s.id) })).filter((x) => x.z.length);
  if (!ted.length) return ui.notifications.info("Teď nic nehraje."), false;
  await game.settings.set(MOD, "ticho", { hraje: ted });
  for (const { p, z } of ted) {
    const pl = game.playlists.get(p);
    await pl.update({ playing: false, sounds: z.map((id) => ({ _id: id, playing: false, pausedTime: pl.sounds.get(id).sound?.currentTime ?? null })) });
  }
  return true;
}

/* --- Hodiny pro hráče --- */
const hodiny = () => (zapnuto("hodiny") ? (cti("hodiny", { l: [] }).l ?? []) : []);
const cislo = (x, a, b, jinak) => Math.min(b, Math.max(a, Math.floor(Number(x)) || jinak));
export async function ulozHodiny(l) {
  l = l.slice(0, NEJVIC_HODIN).map((h) => {
    const dilku = cislo(h.dilku, 2, 12, 4);
    return { id: h.id ?? foundry.utils.randomID(), nazev: String(h.nazev ?? "").trim().slice(0, 40), dilku, plno: cislo(h.plno, 0, dilku, 0), zle: !!h.zle };
  });
  await game.settings.set(MOD, "hodiny", { l });
}
/** Kruh rozdělený na dílky. Plné dílky mají barvu, prázdné jen obrys. */
export function kruh(h) {
  const bod = (a) => `${(20 + 17 * Math.sin(a)).toFixed(2)} ${(20 - 17 * Math.cos(a)).toFixed(2)}`;
  const dil = (i) => {
    const [a, b] = [i, i + 1].map((x) => (x / h.dilku) * 2 * Math.PI);
    return `<path class="${i < h.plno ? "plny" : ""}" d="M20 20 L${bod(a)} A17 17 0 ${b - a > Math.PI ? 1 : 0} 1 ${bod(b)} Z"/>`;
  };
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${Array.from({ length: h.dilku }, (_, i) => dil(i)).join("")}</svg>`;
}
let hlida = null;
/** Kruhy visí nahoře. Když je tam pořadí bojovníků, posunou se těsně pod portréty. */
export function posunHodiny() {
  const el = document.getElementById("rup-hodiny");
  if (!el) {
    clearInterval(hlida);
    hlida = null;
    return;
  }
  const spodky = [...document.querySelectorAll("#combat-dock .combatant-portrait")].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.height && r.top < window.innerHeight * 0.25).map((r) => r.bottom);
  const top = `${Math.round(Math.min(window.innerHeight * 0.5, Math.max(10, ...spodky.map((y) => y + 10))))}px`;
  if (el.style.top !== top) el.style.top = top;
}
export function kresliHodiny() {
  let el = document.getElementById("rup-hodiny");
  const l = hodiny();
  if (!l.length) return el?.remove();
  if (!el) {
    el = document.createElement("div");
    el.id = "rup-hodiny";
    document.body.append(el);
  }
  el.innerHTML = l.map((h) => `<div class="rup-hodiny-kus${h.zle ? " zle" : ""}${h.plno >= h.dilku ? " plne" : ""}" role="img" aria-label="${esc(h.nazev)}: ${h.plno} z ${h.dilku}">${kruh(h)}<span>${esc(h.nazev)}</span></div>`).join("");
  posunHodiny();
  hlida ??= setInterval(posunHodiny, 1000);
}

const PREDVOLBY = {
  honicka: { text: "Honička", icon: "fa-person-running", l: [{ nazev: "Utečete", dilku: 3 }, { nazev: "Dostanou vás", dilku: 3, zle: true }] },
  plizeni: { text: "Plížení", icon: "fa-user-ninja", l: [{ nazev: "Dostat se dovnitř", dilku: 4 }, { nazev: "Někdo si všimne", dilku: 3, zle: true }] }
};
async function zalozHodiny() {
  const r = (i, ph, d) => `<div class="rup-hodiny-form"><label>${i === 1 ? "Dobrý kruh" : "Zlý kruh (nemusí být)"} <input type="text" name="n${i}" maxlength="40" placeholder="${ph}"></label><label>Dílků <input type="number" name="d${i}" min="2" max="12" value="${d}"></label></div>`;
  const x = await foundry.applications.api.DialogV2.wait({
    window: { title: "Hodiny pro hráče" },
    content: `<p>Názvy hráči hned uvidí.</p>${r(1, "Dostat se dovnitř", 4)}${r(2, "Hlídka si všimne", 3)}`,
    rejectClose: false,
    buttons: [
      { action: "zaloz", label: "Ukázat hráčům", icon: "fa-solid fa-eye", default: true, callback: (ev, b) => { const e = b.form.elements; return [{ nazev: e.n1?.value, dilku: e.d1?.value }, { nazev: e.n2?.value, dilku: e.d2?.value, zle: true }].filter((h) => h.nazev?.trim()); } },
      ...Object.entries(PREDVOLBY).map(([action, p]) => ({ action, label: p.text, icon: `fa-solid ${p.icon}`, callback: () => p.l })),
      { action: "nic", label: "Zrušit", callback: () => null }
    ]
  });
  if (!Array.isArray(x)) return false;
  if (!x.length) return ui.notifications.warn("Napiš aspoň jeden název."), false;
  const jmeno = prozradi(x.map((h) => h.nazev).join(" , "));
  if (jmeno) return ui.notifications.warn(`Tohle by hráčům prozradilo jméno, které neznají: ${jmeno}. Přepiš to.`), false;
  await ulozHodiny(x);
  return true;
}

/* --- V panelu --- */
const tl = (co, icon, text, trida = "", arg = "", popis = "") => `<button type="button" class="${trida}" data-action="misto" data-do="${co}" data-arg="${esc(arg)}"${popis ? ` aria-label="${esc(popis)}"` : ""}><i class="fa-solid ${icon}"></i> ${text}</button>`;
function panelOkamzik() {
  const tma = !!zhasnuto(game.scenes.active);
  const bez = ztiseno().length > 0;
  return `<h3>Světlo, slova a ticho</h3><div class="rup-buttons rup-okamzik">${tl("scTma", tma ? "fa-lightbulb" : "fa-moon", tma ? "Rozsvítit" : "Zhasnout", tma ? "rup-primary" : "")}${tl("scNapis", "fa-heading", "Nápis")}${tl("scTicho", bez ? "fa-music" : "fa-volume-xmark", bez ? "Vrátit hudbu" : "Ticho", bez ? "rup-primary" : "")}<button type="button" data-action="obrazek"><i class="fa-solid fa-image"></i> Obrázek</button></div>`;
}
function panelHodiny() {
  const l = hodiny();
  if (!l.length) return `<h3>Hodiny pro hráče</h3><p class="rup-hint">Kruhy nahoře na obrazovce pro honičku, plížení nebo cokoli na čas.</p><div class="rup-buttons">${tl("hodNove", "fa-chart-pie", "Založit hodiny")}</div>`;
  return `<div class="rup-hodiny-pj">${l.map((h) => `<div class="rup-hodiny-radek${h.zle ? " zle" : ""}">${kruh(h)}<span><b>${esc(h.nazev)}</b><small>${h.plno} z ${h.dilku}${h.plno >= h.dilku ? " · plné!" : ""}</small></span>${tl("hodUber", "fa-minus", "", "", h.id, `Ubrat dílek: ${h.nazev}`)}${tl("hodPridej", "fa-plus", "", "rup-primary", h.id, `Přidat dílek: ${h.nazev}`)}</div>`).join("")}<div class="rup-buttons">${tl("hodPryc", "fa-xmark", "Sundat hodiny")}</div></div>`;
}
async function posun(id, o) {
  const l = foundry.utils.deepClone(hodiny());
  const h = l.find((x) => x.id === id);
  if (!h) return;
  h.plno += o;
  await ulozHodiny(l);
}

/** Tlačítka smí jen PJ. Panel hráči nemají, tohle je druhá pojistka. */
const jenPJ = (fn) => (panel, el) => (game.user.isGM ? fn(el) : false);

export function initScena(deps) {
  D = deps;
  pridej("efekty", "okamzik", panelOkamzik, 10);
  pridej("efekty", "hodiny", panelHodiny, 20);
  // Kruhy, které běží, i zhasnuté světlo nebo ticho musí být vidět rovnou v Sezení.
  pridej("lista", "hodiny", () => (hodiny().length ? panelHodiny() : ""), 30);
  pridej("lista", "okamzik", () => (zhasnuto(game.scenes.active) || ztiseno().length ? panelOkamzik().replace(/<h3>.*?<\/h3>/, "") : ""), 31);
  naAkci("scOtres", jenPJ(() => (otres(), false)));
  naAkci("scTma", jenPJ(() => zhasni()));
  naAkci("scTicho", jenPJ(() => ticho()));
  naAkci("scNapis", jenPJ(async () => {
    const text = await foundry.applications.api.DialogV2.wait({
      window: { title: "Nápis přes obraz" },
      content: `<label>Co hráči uvidí <input type="text" name="napis" maxlength="80" autofocus value="${esc(game.scenes.active?.navName ?? "")}"></label>`,
      rejectClose: false,
      buttons: [{ action: "ukaz", label: "Ukázat hráčům", icon: "fa-solid fa-eye", default: true, callback: (ev, b) => b.form.elements.napis?.value ?? "" }, { action: "nic", label: "Zrušit", callback: () => "" }]
    });
    if (typeof text === "string" && text.trim() && text !== "nic") napis(text);
    return false;
  }));
  naAkci("hodNove", jenPJ(() => zalozHodiny()));
  naAkci("hodPridej", jenPJ((el) => posun(el.dataset.arg, 1)));
  naAkci("hodUber", jenPJ((el) => posun(el.dataset.arg, -1)));
  naAkci("hodPryc", jenPJ(() => ulozHodiny([])));
  naZpravu("scOtres", () => void (zapnuto("okamzik") && zatres()), "vsichni");
  naZpravu("scNapis", (m) => void (zapnuto("okamzik") && ukazNapis(m.text)), "vsichni");
  naZpravu("scZatmeni", () => void (zapnuto("okamzik") && zatmeni()), "vsichni");
  Hooks.once("init", () => {
    game.settings.register(MOD, "hodiny", { scope: "world", config: false, type: Object, default: { l: [] }, onChange: () => kresliHodiny() });
    game.settings.register(MOD, "ticho", { scope: "world", config: false, type: Object, default: { hraje: [] } });
    game.settings.register(MOD, "otres", { name: "Otřesy obrazu", hint: "V napínavé chvíli se mapa na okamžik zachvěje. Když ti to vadí, vypni to. Platí jen na tomhle počítači.", scope: "client", config: true, type: Boolean, default: true });
  });
  Hooks.once("ready", () => kresliHodiny());
}
