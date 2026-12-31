// Říše upíra – Efekty pro hráče: vlastní záložka a krátký pruh nahoře v Sezení.
// Nálady (sníh, mlha, jiskry…) kreslí na mapu modul FXMaster a drží, dokud je PJ nevypne. Okamžiky zmizí samy.
// Panel sahá jen na vlastní efekty s předponou apiMacro_rup, stálé efekty mapy nechává být.
import { zapnuto } from "./funkce.js";
import { pridej, naAkci, naZpravu, posli, sesbirej } from "./mista.js";
import { klidnyObraz, zatres } from "./scena.js";

const MOD = "rise-upira-pj";
const ID = "efekty";
const PRED = "apiMacro_rup_";
const NEJVIC = 3;
let D;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

const c = (type, options = {}) => ({ kind: "particle", type, options });
const f = (type, options = {}) => ({ kind: "filter", type, options });
const barva = (value) => ({ value, apply: true });

/** skupina: z jedné skupiny může běžet jen jedna nálada (sníh a déšť zároveň nedávají smysl). */
export const NALADY = {
  snih: { nazev: "Sněžení", ikona: "fa-snowflake", skupina: "pocasi", e: [c("snow", { direction: 100, speed: 0.3, density: 0.4 })] },
  vanice: { nazev: "Vánice", ikona: "fa-wind", skupina: "pocasi", e: [c("snowstorm", { direction: 160 }), f("color", { color: barva("#cfdcea"), saturation: 0.6, brightness: 0.9 })] },
  dest: { nazev: "Déšť", ikona: "fa-cloud-rain", skupina: "pocasi", e: [c("rain", { direction: 100 }), f("color", { color: barva("#aab6c6"), saturation: 0.7, brightness: 0.8 })] },
  bourka: { nazev: "Bouřka", ikona: "fa-cloud-bolt", skupina: "pocasi", e: [c("rain", { direction: 115 }), f("lightning", { frequency: 9000, spark_duration: 500, brightness: 1.4 }), f("color", { color: barva("#8f9db5"), saturation: 0.6, brightness: 0.7 })] },
  mlha: { nazev: "Mlha", ikona: "fa-smog", e: [c("fog", { density: 0.25, speed: 0.8 })] },
  opar: { nazev: "Fialový opar", ikona: "fa-cloud", e: [c("fog", { density: 0.08, speed: 0.5, tint: barva("#9a63e8") }), c("embers", { density: 0.2, scale: 0.8, speed: 0.5, tint: barva("#b36bff") }), f("color", { color: barva("#cdb4f0"), saturation: 0.8, brightness: 0.85 })] },
  jiskry: { nazev: "Žhavé jiskry", ikona: "fa-fire", skupina: "barva", e: [c("embers", { density: 1.4, scale: 3 }), f("color", { color: barva("#e8a878"), saturation: 0.8, brightness: 0.6 })] },
  svetlusky: { nazev: "Tichá světla", ikona: "fa-star", skupina: "barva", e: [c("stars", { density: 0.6, scale: 3, speed: 0.5 }), f("color", { color: barva("#8fa4d8"), saturation: 0.7, brightness: 0.6 })] },
  listi: { nazev: "Padající listí", ikona: "fa-leaf", e: [c("autumnleaves", { direction: 110, density: 1, scale: 2 })] },
  pavouci: { nazev: "Pavouci", ikona: "fa-spider", e: [c("spiders", { density: 0.3, scale: 2 })] },
  svit: { nazev: "Teplé světlo", ikona: "fa-sun", skupina: "barva", e: [f("color", { color: barva("#ffdca0"), saturation: 1.1, brightness: 1.05 }), f("bloom", { blur: 3, bloomScale: 0.3, threshold: 0.6 })] },
  krvava: { nazev: "Krvavá noc", ikona: "fa-moon", skupina: "barva", e: [f("color", { color: barva("#d9675f"), saturation: 0.7, brightness: 0.7 })] },
  mraz: { nazev: "Mrazivé světlo", ikona: "fa-temperature-low", skupina: "barva", e: [f("color", { color: barva("#a9cdf5"), saturation: 0.6, brightness: 0.9 })] },
  vzpominka: { nazev: "Vzpomínka", ikona: "fa-film", skupina: "barva", e: [f("oldfilm", { sepia: 0.7, noise: 0.15, scratchDensity: 0.15 })] },
  sen: { nazev: "Sen nebo horečka", ikona: "fa-water", skupina: "barva", e: [f("underwater", { speed: 0.3, scale: 2 }), f("color", { color: barva("#cbb8e6"), saturation: 0.8 })] }
};
/** Okamžiky: přes celou obrazovku (trida), nebo hejno na mapě (e) na pár vteřin. */
export const OKAMZIKY = {
  otres: { nazev: "Otřes", ikona: "fa-burst", stare: "scOtres" },
  blesk: { nazev: "Blesk", ikona: "fa-bolt", trida: "rup-ef-blesk", ms: 1600, otres: true },
  krev: { nazev: "Krev", ikona: "fa-droplet", trida: "rup-ef-krev", ms: 3500 },
  tep: { nazev: "Tlukot srdce", ikona: "fa-heart-pulse", trida: "rup-ef-tep", ms: 6000 },
  mrazik: { nazev: "Jinovatka", ikona: "fa-icicles", trida: "rup-ef-mraz", ms: 7000 },
  magie: { nazev: "Záblesk magie", ikona: "fa-wand-sparkles", trida: "rup-ef-magie", ms: 2600 },
  vrany: { nazev: "Hejno vran", ikona: "fa-crow", ms: 9000, trida: "rup-ef-hejno", hejno: { obr: "crows/crow", snimku: 4, pocet: 34, velikost: [70, 170], let: 4200, vlna: 120 } },
  netopyri: { nazev: "Netopýři", ikona: "fa-feather", ms: 8000, trida: "rup-ef-hejno", hejno: { obr: "bats/bat", snimku: 5, pocet: 38, velikost: [50, 130], let: 3200, vlna: 220 } },
  krysy: { nazev: "Krysy", ikona: "fa-paw", ms: 9000, trida: "rup-ef-hejno", hejno: { obr: "rats/rat", snimku: 5, pocet: 30, velikost: [60, 110], let: 4600, vlna: 40 } }
};
/** Co se na mapu nejspíš hodí. Rozhoduje název mapy, první shoda vyhrává. */
const HODI = [
  [/opar|drakkenheim|kráter|jizva/i, ["opar", "mlha", "blesk", "otres"]],
  [/sklep|krypt|stok|kanál|jeskyn|doup|cistern|hrob|chodb/i, ["krysy", "mlha", "netopyri", "otres"]],
  [/kovár|výheň/i, ["jiskry", "svit", "otres", "blesk"]],
  [/lokál|hostin|pokoj|kapl|dům|sklad|chatrč|salon|knihovn|panství/i, ["svit", "tep", "otres", "krev"]],
  [/./, ["snih", "mlha", "vrany", "vanice"]]
];

const fx = () => (game.modules.get("fxmaster")?.active ? (globalThis.FXMASTER?.api?.effects ?? null) : null);
const idcka = (klic, e) => e.map((x, i) => ({ ...x, id: `${PRED}${klic}_${i}_${x.kind === "particle" ? "p" : "f"}` }));
/** Naše efekty na mapě: { particles: [id], filters: [id] }, volitelně jen jedné nálady. */
function nase(sc, klic = "") {
  const jen = (o) => Object.keys(o ?? {}).filter((k) => k.startsWith(`${PRED}${klic}${klic ? "_" : ""}`));
  const x = sc?.flags?.fxmaster ?? {};
  return { particles: jen(x.effects), filters: jen(x.filters) };
}
const prazdne = (x) => !x.particles.length && !x.filters.length;

export const Efekty = {
  cil: () => game.scenes.active ?? null,
  bezi(sc = this.cil()) { return Object.keys(NALADY).filter((k) => !prazdne(nase(sc, k))); },
  doporuc(sc = this.cil()) { return HODI.find(([r]) => r.test(sc?.name ?? "x"))[1]; },
  _rada: Promise.resolve(),
  /** Zápisy na mapu jdou po jednom, dvojí klepnutí tak nic nepomíchá. */
  po(fn) {
    const u = this._rada.then(fn);
    this._rada = u.catch((e) => console.error(MOD, "Efekt se nepovedl:", e));
    return u;
  },
  async zastav(sc, klic) {
    const x = nase(sc, klic);
    if (sc && !prazdne(x)) await fx()?.stop({ ...x, scene: sc });
  },
  nalada(klic) {
    return this.po(async () => {
      const n = NALADY[klic], sc = this.cil();
      if (!n) return false;
      if (!sc) return ui.notifications.warn("Žádná mapa teď není spuštěná."), false;
      if (!fx()) return ui.notifications.warn("Efekty na mapě teď nejdou, modul FXMaster je vypnutý."), false;
      const bezi = this.bezi(sc);
      if (bezi.includes(klic)) { await this.zastav(sc, klic); return true; }
      const pryc = bezi.filter((k) => n.skupina && NALADY[k].skupina === n.skupina);
      const zbyde = bezi.filter((k) => !pryc.includes(k));
      // Víc než tři najednou by slabší počítače hráčů zpomalilo.
      if (zbyde.length >= NEJVIC) pryc.push(zbyde[0]);
      for (const k of pryc) await this.zastav(sc, k);
      await fx().play({ effects: idcka(klic, n.e), scene: sc });
      return true;
    });
  },
  async okamzik(klic) {
    const o = OKAMZIKY[klic];
    if (!o?.trida) return false;
    posli("efOkamzik", { klic });
    ukaz(klic);
    return true;
  },
  /** Vypne všechno, co pustil panel. Bez mapy projde všechny. */
  vypni(sc = null) {
    return this.po(async () => {
      for (const s of sc ? [sc] : game.scenes) if (!prazdne(nase(s))) await this.zastav(s, "");
    });
  },

  dlazdice(klic) {
    const n = NALADY[klic], o = OKAMZIKY[klic], x = n ?? o, on = n && this.bezi().includes(klic);
    return `<button type="button" class="rup-ef ${on ? "on" : ""}" data-action="misto" data-do="${n ? "efNalada" : (o.stare ?? "efOkamzik")}" data-arg="${klic}"${n ? ` aria-pressed="${!!on}"` : ""}><i class="fa-solid ${x.ikona}"></i><span>${x.nazev}</span></button>`;
  },
  /** Krátký pruh nahoře v Sezení. */
  pruh() {
    const sc = this.cil(), bezi = this.bezi();
    const l = [...bezi, ...this.doporuc(sc).filter((k) => !bezi.includes(k))].slice(0, 5);
    return `<div class="rup-ef-pruh"><div class="rup-ef-nadpis"><strong><i class="fa-solid fa-masks-theater"></i> Efekty pro hráče</strong><small>${bezi.length ? `Běží: ${bezi.map((k) => NALADY[k].nazev.toLocaleLowerCase("cs")).join(", ")}` : `hodí se na mapu ${esc(sc?.navName || sc?.name || "")}`}</small></div>
<div class="rup-ef-rada">${l.map((k) => this.dlazdice(k)).join("")}${bezi.length ? `<button type="button" class="rup-ef" data-action="misto" data-do="efVypni"><i class="fa-solid fa-ban"></i><span>Vypnout</span></button>` : ""}<button type="button" class="rup-ef vic" data-action="rupTab" data-tab="efekty"><i class="fa-solid fa-ellipsis"></i><span>Všechny</span></button></div></div>`;
  },
  async zalozka() {
    const sc = this.cil(), bezi = this.bezi(), mrizka = (l) => `<div class="rup-ef-mriz">${l.map((k) => this.dlazdice(k)).join("")}</div>`;
    const casti = (await sesbirej("efekty")).join("");
    return `<p class="rup-hint">Hráči je uvidí hned na mapě <strong>${esc(sc?.navName || sc?.name || "žádná")}</strong>.</p>
<h3>Okamžik</h3><p class="rup-hint">Stačí ťuknout, za pár vteřin zmizí samy.</p>${mrizka(Object.keys(OKAMZIKY))}
${casti}
<h3>Nálada na mapě</h3><p class="rup-hint">Drží, dokud na ni neťukneš znovu. Najednou nejvýš tři, na konci sezení se vypnou samy.</p>
${fx() ? mrizka(Object.keys(NALADY)) : `<p class="rup-warn">Modul FXMaster je vypnutý, nálady na mapě teď nejdou.</p>`}
${bezi.length ? `<div class="rup-buttons"><button type="button" class="rup-primary" data-action="misto" data-do="efVypni"><i class="fa-solid fa-ban"></i> Vypnout nálady</button></div>` : ""}`;
  }
};

/** Zvířata, která přeběhnou nebo přeletí přes celou obrazovku. Obrázky jsou z modulu FXMaster. */
function hejno(el, h) {
  const nah = (a, b) => a + Math.random() * (b - a), W = innerWidth, H = innerHeight;
  const zleva = Math.random() < 0.5, mala = Math.min(1, Math.max(0.5, W / 1400));
  const casy = [];
  for (let i = 0; i < h.pocet; i++) {
    const v = nah(...h.velikost) * mala, y = nah(-0.05, 1) * H, dy = nah(-0.25, 0.25) * H, okraj = v * 1.5;
    const img = document.createElement("img");
    img.alt = "";
    img.style.width = `${v}px`;
    const bod = (t) => {
      const x = -okraj + t * (W + 2 * okraj);
      return [zleva ? x : W - x, y + dy * t + Math.sin(t * 6 + i) * h.vlna * 0.3];
    };
    // Obrázek kouká doprava, proto se natáčí podle směru pohybu.
    const kroky = Array.from({ length: 13 }, (_, k) => {
      const t = k / 12, [x, yy] = bod(t), [x2, y2] = bod(t + 0.02);
      return { transform: `translate(${x - v / 2}px, ${yy - v / 2}px) rotate(${Math.atan2(y2 - yy, x2 - x)}rad)` };
    });
    el.append(img);
    img.animate(kroky, { duration: h.let * nah(0.8, 1.25), delay: nah(0, 2400), fill: "both" });
    casy.push([img, i]);
  }
  const obr = (n) => foundry.utils.getRoute(`modules/fxmaster/assets/particle-effects/effects/${h.obr}${n + 1}.webp`);
  const zdroj = Array.from({ length: h.snimku }, (_, n) => obr(n));
  let n = 0;
  const krok = () => { for (const [img, i] of casy) img.src = zdroj[(n + i) % h.snimku]; n++; };
  krok();
  const id = setInterval(() => (el.isConnected ? krok() : clearInterval(id)), 90);
}

/** Efekt přes celou obrazovku, jen na tomhle počítači. Komu vadí blikání, uvidí jen klidnou verzi. */
export function ukaz(klic) {
  const o = OKAMZIKY[klic];
  if (!o?.trida) return null;
  document.querySelector(".rup-ef-obraz")?.remove();
  const klid = klidnyObraz();
  const el = document.createElement("div");
  el.className = `rup-ef-obraz ${o.trida}${klid ? " klid" : ""}`;
  document.body.append(el);
  if (o.hejno) klid ? el.classList.replace("rup-ef-hejno", "rup-ef-stin") : hejno(el, o.hejno);
  if (o.otres && !klid) setTimeout(() => zatres(), 500);
  setTimeout(() => el.remove(), o.ms);
  return el;
}

const jenPJ = (fn) => (panel, el) => (game.user.isGM ? fn(el, panel) : false);

export function initEfekty(deps) {
  D = deps;
  pridej("lista", ID, () => Efekty.pruh(), 20);
  // Po sezení nemá na mapách nic zůstat.
  pridej("konec", ID, async () => { await Efekty.vypni(); return ""; }, 90);
  naAkci("efNalada", jenPJ((el) => Efekty.nalada(el.dataset.arg)));
  naAkci("efOkamzik", jenPJ(async (el) => { await Efekty.okamzik(el.dataset.arg); return false; }));
  naAkci("efVypni", jenPJ(() => Efekty.vypni(Efekty.cil())));
  naZpravu("efOkamzik", (m) => void (zapnuto(ID) && ukaz(m.klic)), "vsichni");
  const obnov = () => { const p = D.PJPanel.instance; if (p?.rendered && ["stul", "efekty"].includes(p.tab)) p.render(); };
  let cekam = null;
  Hooks.on("updateScene", (sc, z) => { if (game.user.isGM && (z.active !== undefined || z.flags?.fxmaster)) { clearTimeout(cekam); cekam = setTimeout(obnov, 300); } });
}
