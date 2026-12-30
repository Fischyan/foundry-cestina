// Říše upíra – karavany přijíždějí a odjíždějí podle herního data a místní obchody se jednou týdně doplní. Bez kliknutí.
// Stav se vždy počítá z data. Dvojí spuštění, skok o několik týdnů ani vrácení času nic nezdvojí.

import { zapnuto } from "./funkce.js";
import { pridej } from "./mista.js";
import { card, CARD_ACTIONS } from "./ui.js";
import { pripoj, dep, Data, nexus, upravObchod, cisloDneOd, datum, textDne, zText, trhZacal, esc } from "./obchodnik.js";

const MOD = "rise-upira-pj";
const W = "world";
const NEXUS = "augur-nexus";
const PRYC = "location.rup-na-ceste";

const mesicDen = (s) => {
  const [m, d] = String(s).split("-").map(Number);
  return m * 100 + d;
};

export const Karavany = {
  /** Karavany z deníků obchodů: { id, nazev, kdy: [[od, do]], kde, hraci, veta, doma, sklad, sklady }. */
  seznam() {
    return game.journal.filter((j) => j.getFlag(W, "karavana")).map((j) => ({ ...foundry.utils.deepClone(j.getFlag(W, "karavana")), denik: j.id }));
  },
  /** Návštěva, která v daný čas probíhá, nebo null. Klíč nese rok, aby se příští rok poznal jako nová. */
  navsteva(k, t = game.time.worldTime) {
    const dat = datum(t);
    const md = dat % 10000;
    const rok = Math.floor(dat / 10000);
    for (const [od, po] of k.kdy ?? []) {
      const [a, b] = [mesicDen(od), mesicDen(po)];
      if (a <= b ? md >= a && md <= b : md >= a || md <= b) return { klic: `${a > b && md <= b ? rok - 1 : rok}-${od}`, od, do: po };
    }
    return null;
  },
  /** Od kterého dne přijede příště (číslo dne). Když je tu teď, hledá až další návštěvu. */
  pristi(k, t = game.time.worldTime) {
    const spd = dep().secondsPerDay();
    const ted = this.navsteva(k, t)?.klic;
    for (let i = 1; i <= 400; i++) {
      const v = this.navsteva(k, t + i * spd);
      if (v && v.klic !== ted) return cisloDneOd(t) + i;
    }
    return null;
  },
  /** Kdo mezi dvěma časy přijel a kdo odjel. */
  zmeny(od, po, karavany = this.seznam()) {
    const spd = dep().secondsPerDay();
    const dni = Math.min(400, cisloDneOd(po) - cisloDneOd(od));
    const out = { prijeli: [], minuli: [], odjeli: [] };
    for (const k of karavany) {
      const [pred, ted] = [this.navsteva(k, od), this.navsteva(k, po)];
      if (ted && ted.klic !== pred?.klic) out.prijeli.push({ k, v: ted });
      if (pred && pred.klic !== ted?.klic) out.odjeli.push({ k, v: pred });
      const mezi = new Map();
      for (let i = 1; i < dni; i++) {
        const v = this.navsteva(k, od + i * spd);
        if (v && v.klic !== pred?.klic && v.klic !== ted?.klic) mezi.set(v.klic, v);
      }
      for (const v of mezi.values()) out.minuli.push({ k, v });
    }
    return out;
  },

  /** Srovná obchody s datem. Sahá jen na karavany, kterým se od minula změnila návštěva, ruční změnu PJ nechá být. */
  async srovnej(t = game.time.worldTime) {
    if (!zapnuto("karavany")) return;
    const n = await nexus();
    if (!n) return;
    const stav = Data.cti().stav.karavany;
    for (const k of this.seznam()) {
      const v = this.navsteva(k, t);
      const s = stav[k.id];
      if ((v?.klic ?? "") === (s?.navsteva ?? "")) continue;
      const shop = n.Store.getShop(k.id);
      if (!shop) continue;
      const jeTu = shop.hierarchy?.parentLocationId === k.doma;
      const byly = s?.byly ?? [];
      // Když ji PJ ukázal ručně dřív, než se to poprvé srovnalo, zboží už má a mohlo se z něj prodávat.
      if (v) await this.ukaz(k, v, !byly.includes(v.klic) && !(jeTu && !s));
      else if (jeTu) await this.schovej(k);
      await Data.uprav((d) => void (d.stav.karavany[k.id] = { navsteva: v?.klic ?? "", byly: v && !byly.includes(v.klic) ? [...byly, v.klic].slice(-12) : byly }));
    }
  },
  async ukaz(k, v, noveZbozi = true) {
    await upravObchod(k.id, (shop) => ({
      hierarchy: { parentLocationId: k.doma },
      ...(noveZbozi ? { inventory: k.sklady?.[v?.od] ?? k.sklad, treasury: { ...shop.treasury, amount: Math.max(k.pokladna ?? 0, 30000) } } : {})
    }));
    await game.journal.get(k.denik)?.update({ "ownership.default": 2 });
    await this.znacka(k.id, true);
  },
  async schovej(k) {
    await game.journal.get(k.denik)?.update({ "ownership.default": 0 });
    await this.znacka(k.id, false);
    await upravObchod(k.id, () => ({ hierarchy: { parentLocationId: PRYC } }));
  },
  /** Značka na mapě: hráči ji vidí, jen když tu karavana je. */
  async znacka(id, ano) {
    for (const s of game.scenes) {
      const t = s.tiles.filter((x) => x.flags?.[NEXUS]?.marker?.target?.shopId === id);
      const d = s.drawings.filter((x) => x.flags?.[NEXUS]?.target?.shopId === id);
      if (t.length) await s.updateEmbeddedDocuments("Tile", t.map((x) => ({ _id: x.id, hidden: !ano, [`flags.${NEXUS}.marker.presentation.playerVisibility`]: ano ? "show" : "hide" })));
      if (d.length) await s.updateEmbeddedDocuments("Drawing", d.map((x) => ({ _id: x.id, hidden: !ano })));
    }
  },

  /** Místní obchody: jednou za herní týden zase plno běžných věcí. Nic navíc neubere ani nepřidá nad běžný stav. */
  async doplnMistni(t = game.time.worldTime) {
    if (!zapnuto("doplnovani")) return;
    const d = Data.cti();
    const tyden = Math.floor(cisloDneOd(t) / 7);
    const dnes = datum(t);
    for (const [shopId, veci] of Object.entries(d.doplnit)) {
      const minule = d.stav.tyden[shopId];
      if (minule !== undefined && minule >= tyden) continue;
      if (minule !== undefined) {
        await upravObchod(shopId, (shop) => {
          const inventory = foundry.utils.deepClone(shop.inventory);
          let zmena = false;
          for (const v of veci) {
            if (v.od && dnes < zText(v.od)) continue;
            const r = inventory.find((x) => x.productId === v.productId && x.providerId === v.providerId);
            if (r && r.quantity >= v.max) continue;
            if (r) r.quantity = v.max;
            // Vyprodanou věc Nexus ze skladu vymaže celou, proto se zakládá znovu.
            else inventory.push({ id: foundry.utils.randomID(), providerId: v.providerId, productId: v.productId, quantity: v.max, priceOverride: v.priceOverride ?? null, pinned: true, generated: false });
            zmena = true;
          }
          return zmena ? { inventory } : null;
        });
      }
      await Data.uprav((x) => void (x.stav.tyden[shopId] = tyden));
    }
  }
};

/* --- Karta nového dne a přehled pro PJ --- */

const kdy = ([m, d]) => `${Number(d)}. ${Number(m)}.`;
const den = (s) => kdy(String(s).split("-"));

function novyDen({ od, po }) {
  const radky = [];
  const buttons = [];
  if (zapnuto("karavany")) {
    const z = Karavany.zmeny(od, po);
    for (const { k, v } of z.prijeli) {
      radky.push(`<strong>${esc(k.nazev)}</strong> je tu do ${den(v.do)} ${esc(k.kde ?? "")}.${k.veta ? `<br><em>„${esc(k.veta)}“</em>` : ""}`);
      buttons.push({ label: `Říct hráčům: ${k.nazev}`, icon: "fa-bullhorn", action: "obcPrijela", arg: k.id });
    }
    for (const { k, v } of z.minuli) radky.push(`Mezitím tu byla a zase odjela: ${esc(k.nazev)} (${den(v.od)} až ${den(v.do)}).`);
    for (const { k } of z.odjeli) if (!z.prijeli.some((x) => x.k.id === k.id)) radky.push(`Odjela: ${esc(k.nazev)}.`);
  }
  if (zapnuto("trh")) for (const x of trhZacal(od, po)) radky.push(`Na trhu: ${esc(x.nazev ?? x.vzor)}${x.zakaz ? " teď místní neprodají" : ` ${x.k > 1 ? "o" : "levněji o"} ${Math.round(Math.abs(x.k - 1) * 100)} %${x.k > 1 ? " dráž" : ""}`} (do ${esc(x.do)}). Okno ceny to počítá samo.`);
  return radky.length ? { html: `<h4>Obchodníci</h4><ul>${radky.map((r) => `<li>${r}</li>`).join("")}</ul>`, buttons } : "";
}

function prehled() {
  const l = Karavany.seznam();
  if (!l.length) return "";
  const radky = l
    .map((k) => ({ k, v: Karavany.navsteva(k), dal: Karavany.pristi(k) }))
    .sort((a, b) => !a.v - !b.v || (a.dal ?? 1e9) - (b.dal ?? 1e9))
    .map(({ k, v, dal }) => `<li><strong>${esc(k.nazev)}</strong>: ${v ? `teď je tu, do ${den(v.do)}` : dal ? `přijede ${textDne(dal)}` : "už nepřijede"}</li>`);
  return `<details class="rup-more" data-keep="obc-karavany"><summary>Karavany</summary><ul>${radky.join("")}</ul><p class="rup-hint">Přijíždějí a odjíždějí samy podle herního data.</p></details>`;
}

CARD_ACTIONS.obcPrijela = async (id) => {
  const k = Karavany.seznam().find((x) => x.id === id);
  if (k) await ChatMessage.create({ content: card({ kind: "info", icon: "fa-caravan", title: esc(k.nazev), body: `<p>${esc(k.hraci)}</p>` }) });
};

/* --- Spouštění --- */

let rada = Promise.resolve();
let naposled = null;
const dalsi = [];
/** Ostatní obchodní soubory sem přidají, co se má stát při změně dne: fn(cas). */
export const priZmeneDne = (fn) => dalsi.push(fn);

/** Projede vše, co visí na dni. Jen u hlavního PJ, po jednom, a jen když se den opravdu změnil. */
export function denniKolo({ vzdy = false } = {}) {
  rada = rada.then(async () => {
    if (!game.users.activeGM?.isSelf) return;
    const t = game.time.worldTime;
    const d = cisloDneOd(t);
    if (!vzdy && d === naposled) return;
    naposled = d;
    for (const fn of [(x) => Karavany.srovnej(x), (x) => Karavany.doplnMistni(x), ...dalsi]) {
      try {
        await fn(t);
      } catch (e) {
        console.error(MOD, "Obchodní den se nedokončil:", e);
      }
    }
  });
  return rada;
}

export function initKaravany(deps) {
  pripoj(deps);
  Hooks.on("updateWorldTime", () => void denniKolo());
  Hooks.once("ready", () => void (game.user.isGM && denniKolo()));
  pridej("novyDen", "karavany", novyDen, 40);
  pridej("nastroje", "karavany", prehled, 40);
}
