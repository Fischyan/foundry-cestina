// Říše upíra – čas, který si hlídá sám sebe.
// Při rozehraném sezení plyne herní čas po deseti minutách spolu se hrou u stolu, scéna si řekne o svou hodinu,
// po boji a dlouhém kouzlu se přičte, co trvaly. Přes půlnoc se samo nejde nikdy, tam se panel zeptá.
import { zapnuto, prepni } from "./funkce.js";
import { pridej, naAkci, naZpravu, posli } from "./mista.js";

const MOD = "rise-upira-pj";
const W = "world";
const ID = "casSam";
const KLIC = "casPosuny";
export const KROK = 600; // po deseti minutách
const PO_BOJI = 600;
const NABIDKA_PLATI = 20 * 60000;
const NEJVIC_KOUZLO = 3600;
let D;
let nastradano = 0; // vteřiny hry u stolu, které ještě nejsou zapsané
let naposled = 0;
let nabidka = null; // { text, kdy }
let scenaBezi = false;

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const den = () => D.secondsPerDay();
const vDni = (t = game.time.worldTime) => ((t % den()) + den()) % den();
const bezi = () => !!D.Session.get().active;
const jsemHlavni = () => !!game.users.activeGM?.isSelf;
const vBoji = () => game.combats.some((c) => c.started);
const seznam = () => {
  try {
    return game.settings.get(MOD, KLIC)?.l ?? [];
  } catch {
    return [];
  }
};
/** 600 → „10 minut“, 5400 → „1,5 hodiny“ */
export function slovy(s) {
  const min = Math.round(Math.abs(s) / 60);
  if (min < 60) return `${min} ${min === 1 ? "minuta" : min > 1 && min < 5 ? "minuty" : "minut"}`;
  const h = Math.round(min / 6) / 10;
  return `${String(h).replace(".", ",")} ${h === 1 ? "hodina" : !Number.isInteger(h) || h < 5 ? "hodiny" : "hodin"}`;
}
const hodina = (t = game.time.worldTime) => { const m = Math.floor(vDni(t) / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

const obnov = () => { const p = D.PJPanel.instance; if (p?.rendered && p.tab === "stul") p.render(); };

export const Cas = {
  _rada: Promise.resolve(),
  /** Posune čas a zapamatuje si proč, aby šel vrátit. Posuny jdou po jednom za sebou. */
  posun(s, proc, tise = false) {
    const ukol = this._rada.then(async () => {
      s = Math.round(Number(s) || 0);
      if (s <= 0) return false;
      const od = game.time.worldTime;
      await D.advance(s);
      const l = [...seznam()];
      const z = l.at(-1);
      // Hra u stolu se sčítá do jednoho řádku, jinak by seznam zaplnila.
      if (z && z.proc === proc && z.po === od && tise) Object.assign(z, { s: z.s + s, po: od + s });
      else l.push({ s, proc, po: od + s });
      await game.settings.set(MOD, KLIC, { l: l.slice(-6) });
      if (!tise) ui.notifications.info(`${proc}: +${slovy(s)}. Je ${hodina()}.`);
      obnov();
      return true;
    });
    this._rada = ukol.catch((e) => console.error(MOD, "Čas se neposunul:", e));
    return ukol;
  },
  /** Vrátí poslední posun. Jen v rámci jednoho dne, nový den už rozběhl události ve světě. */
  vratitelny() {
    const z = seznam().at(-1);
    if (!z) return null;
    const t = game.time.worldTime;
    return t >= z.po && t - z.po < 3600 && Math.floor((t - z.s) / den()) === Math.floor(t / den()) ? z : null;
  },
  async vrat() {
    const z = this.vratitelny();
    if (!z) return false;
    await game.time.advance(-z.s);
    await game.settings.set(MOD, KLIC, { l: seznam().slice(0, -1) });
    nastradano = 0;
    ui.notifications.info(`Vráceno o ${slovy(z.s)}. Je ${hodina()}.`);
    return true;
  },

  /** Kolik lze posunout samo: nikdy ne přes půlnoc. */
  doPulnoci: () => den() - vDni() - 60,

  /** Jednou za minutu. ted a hraci jdou podstrčit ve zkoušce. */
  tik(ted = Date.now(), hraci = game.users.some((u) => u.active && !u.isGM)) {
    const uteklo = Math.min(120, Math.max(0, (ted - (naposled || ted)) / 1000));
    naposled = ted;
    if (!zapnuto(ID) || !bezi() || !jsemHlavni() || game.paused || vBoji() || !hraci) return false;
    nastradano += uteklo;
    if (nastradano < KROK) return false;
    if (this.doPulnoci() < KROK) return false;
    nastradano -= KROK;
    return this.posun(KROK, "Hra u stolu", true);
  },

  /** Kdy scéna začíná: vlajka world.rupCas nebo věta „Čas ve hře: 10:00“ v textu scény. */
  zacatekSceny(page) {
    const t = String(page?.getFlag(W, "rupCas") || (page?.text?.content ?? "").replace(/<[^>]+>/g, " ").match(/Čas ve hře:\s*((?:další den\s*)?\d{1,2}[:.]\d{2})/i)?.[1] || "");
    const m = t.match(/(\d{1,2})[:.](\d{2})/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
    return { s: Number(m[1]) * 3600 + Number(m[2]) * 60, dalsi: /další den/i.test(t), text: `${Number(m[1])}:${m[2]}` };
  },
  /** Popis na tlačítko „Další scéna“. */
  popisSceny(page) {
    if (!zapnuto(ID)) return "";
    const z = this.zacatekSceny(page);
    return z && !z.dalsi && z.s > vDni() ? `ve hře bude ${z.text}` : "";
  },
  async predScenou() { scenaBezi = true; },
  /** Po přepnutí scény tlačítkem v Sezení. */
  async poScene(page) {
    scenaBezi = false;
    if (!zapnuto(ID) || !bezi()) return;
    const z = this.zacatekSceny(page);
    if (z && !z.dalsi) {
      nabidka = null;
      nastradano = 0;
      if (z.s > vDni()) await this.posun(z.s - vDni(), "Začátek scény");
      return;
    }
    if (z?.dalsi) { nabidka = { text: "Tahle scéna začíná až další den. Nejdřív je ulož ke spánku.", spat: true, kdy: Date.now() }; return obnov(); }
    this.nabidni();
  },
  nabidni(scena = game.scenes.active) {
    nabidka = { text: `Jak dlouho jim trvalo dostat se sem${scena ? ` (${scena.navName || scena.name})` : ""}?`, kdy: Date.now() };
    obnov();
  },
  nabidka: () => (nabidka && Date.now() - nabidka.kdy < NABIDKA_PLATI ? nabidka : (nabidka = null)),

  /** Kouzlo nebo činnost, která trvá minuty a déle. */
  async dlouhe(s, co) {
    if (!zapnuto(ID) || !bezi() || vBoji() || !(s >= 60)) return false;
    s = Math.min(s, NEJVIC_KOUZLO);
    if (s > this.doPulnoci()) return false;
    return this.posun(s, co);
  },

  poznamka() {
    const h = vDni() / 3600;
    if (h >= 22 || h < 5) return "Je noc. Půjdou spát?";
    if (h >= 16 && h < 18) return "Stmívá se. Kde budou v noci?";
    if (h >= 12 && h < 13) return "Je poledne, čas na jídlo.";
    return "";
  },

  panel() {
    const sam = zapnuto(ID), s = bezi(), v = this.vratitelny(), n = this.nabidka(), noc = vDni() >= 22 * 3600 || vDni() < 5 * 3600;
    const tl = (co, ikona, text, arg = "", trida = "", popis = "") => `<button type="button" class="${trida}" data-action="misto" data-do="${co}" data-arg="${esc(arg)}"${popis ? ` data-tooltip="${esc(popis)}"` : ""}>${ikona ? `<i class="fa-solid ${ikona}"></i> ` : ""}${text}</button>`;
    const kdy = (l) => l.map(([t, x]) => tl("casPlus", "", t, x)).join("");
    const pozn = s ? this.poznamka() : "";
    return `<div class="rup-cas">
${n ? `<div class="rup-cas-nabidka"><strong>${esc(n.text)}</strong><div class="rup-buttons">${n.spat ? tl("casSpat", "fa-moon", "Konec dne", "", "rup-primary") : kdy([["10 min", 600], ["30 min", 1800], ["1 h", 3600], ["2 h", 7200], ["4 h", 14400]])}${tl("casNic", "", "Nic")}</div></div>` : ""}
<div class="rup-cas-radek">${tl("casSam", sam ? "fa-play" : "fa-pause", sam ? "Čas plyne sám" : "Čas stojí", "", sam ? "on" : "", sam ? "Klepnutím ho zastavíš" : "Klepnutím ho pustíš")}${kdy([["+10 min", 600], ["+1 h", 3600]])}${v ? tl("casVrat", "fa-rotate-left", "Vrátit", "", "", `Vrátí ${slovy(v.s)} (${v.proc})`) : ""}</div>
<small>${pozn ? `<b>${esc(pozn)}</b> ${noc ? `<a data-action="misto" data-do="casSpat">Konec dne</a> ` : ""}` : ""}${v ? `Naposledy +${slovy(v.s)}: ${esc(v.proc)}.` : sam && !s ? "Rozběhne se, až začneš sezení." : ""}</small></div>`;
  }
};

const jenPJ = (fn) => (panel, el) => (game.user.isGM ? fn(el, panel) : false);

export function initCas(deps) {
  D = deps;
  pridej("hlava", "casPas", () => Cas.panel(), 10);
  naAkci("casSam", jenPJ(async () => { nastradano = 0; await prepni(ID, !zapnuto(ID)); }));
  naAkci("casPlus", jenPJ(async (el) => {
    const n = nabidka;
    nabidka = null;
    nastradano = 0;
    await Cas.posun(Number(el.dataset.arg), n ? "Přesun" : "Ručně", !n);
  }));
  naAkci("casNic", jenPJ(() => { nabidka = null; }));
  naAkci("casVrat", jenPJ(() => Cas.vrat()));
  naAkci("casSpat", jenPJ(async () => { nabidka = null; await D.runMacro("Konec dne – přežití"); }));
  naZpravu("casDlouhe", (m) => Cas.dlouhe(Number(m.s), `${String(m.co ?? "Kouzlo").slice(0, 60)}`), "pj");
  Hooks.once("init", () => game.settings.register(MOD, KLIC, { scope: "world", config: false, type: Object, default: { l: [] } }));
  Hooks.once("ready", () => {
    if (!game.user.isGM) return;
    naposled = Date.now();
    setInterval(() => { try { void Cas.tik(); } catch (e) { console.error(MOD, e); } }, 60000);
  });
  // Mapa přepnutá mimo tlačítko „Další scéna“.
  Hooks.on("updateScene", (sc, zmena) => {
    if (zmena.active === true && !scenaBezi && game.user.isGM && jsemHlavni() && zapnuto(ID) && bezi()) Cas.nabidni(sc);
  });
  Hooks.on("deleteCombat", (c) => {
    if (c.started && jsemHlavni() && zapnuto(ID) && bezi() && Cas.doPulnoci() > PO_BOJI) void Cas.posun(PO_BOJI, "Oddech po boji");
  });
  Hooks.on("dnd5e.postUseActivity", (a) => {
    const kolik = { minute: 60, hour: 3600 }[a?.activation?.type];
    if (!kolik || !zapnuto(ID)) return;
    const s = kolik * (Number(a.activation.value) || 1), co = a.item?.name ?? "Kouzlo";
    if (jsemHlavni()) void Cas.dlouhe(s, co); else posli("casDlouhe", { s, co });
  });
  // Obnova pruhu, když čas posune cokoli jiného (cesta po mapě, odpočinek, makro).
  let cekam = null;
  Hooks.on("updateWorldTime", () => { if (!game.user.isGM) return; clearTimeout(cekam); cekam = setTimeout(obnov, 500); });
}
