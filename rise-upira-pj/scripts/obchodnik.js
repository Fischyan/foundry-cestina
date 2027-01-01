// Říše upíra – společný základ obchodů: data v deníku PJ, dny a ceny podle dění. Žádný obsah kampaně tu není, ten leží jen ve hře.

const W = "world";
export const ROLE = "obchod-pj";
const DEL_RE = /^(Zrnko|Úlomek|Střep|Krystal|Geoda) delerium/i;
let D;
export const pripoj = (deps) => (D = deps);
export const dep = () => D;

/* --- Data --- */

const prazdno = () => ({
  delerium: {}, // id obchodu -> díl z hodnoty, který dá za delerium
  trh: [], // { id, nazev, od, do, k, vzor, typy, krome, veta, zakaz, jidlo }
  slevy: {}, // id obchodu -> vlastní sleva PJ v procentech, 0 = původní cena
  mistni: [], // jména věcí, které se nenásobí krajem
  koupit: [], // suroviny, které řemeslník sežene sám
  doplnit: {}, // id obchodu -> [{ providerId, productId, nazev, max, od, priceOverride }]
  remesla: {}, // id obchodu -> { kdo, nastroje, dovednosti, krome, kromeKat, zbozi: [{ uuid, nazev, zl, dni }] }
  objednat: [], // { karavana, uuid, nazev, zl }
  poptavky: [], // { karavana, vec, kolik, veta, zl, odmena: { uuid, nazev }, laskavost }
  drazby: [], // { id, nazev, kdo, uvod, kusy: [{ uuid, nazev, od, laskavost }] }
  zakazky: [],
  dluhy: [],
  neobvykle: 0,
  stav: { karavany: {}, tyden: {} }
});

export const Data = {
  denik: () => D?.findJournal(ROLE),
  cti() {
    return { ...prazdno(), ...foundry.utils.deepClone(this.denik()?.getFlag(W, "obchod") ?? {}) };
  },
  _rada: Promise.resolve(),
  /** Změny jdou po jedné, aby si dva zápisy navzájem nic nepřepsaly. fn data upraví a může něco vrátit. */
  uprav(fn) {
    const beh = this._rada.then(async () => {
      const j = this.denik() ?? (await D.ensureJournal(ROLE, "PJ – Obchod a zakázky (data)", [], 0));
      const d = this.cti();
      const v = await fn(d);
      await j.setFlag(W, "obchod", d);
      return v;
    });
    this._rada = beh.catch(() => {});
    return beh;
  }
};

/* --- Dny --- */

const slozky = (t) => game.time.calendar.timeToComponents(t);
/** Pořadí herního dne od počátku. Nic se nepřičítá, vždy se počítá z času. */
export const cisloDneOd = (t = game.time.worldTime) => Math.floor(t / D.secondsPerDay());
/** 15. 10. 682 jako 6821015. */
export const datum = (t) => {
  const c = slozky(t);
  return c.year * 10000 + (c.month + 1) * 100 + c.dayOfMonth + 1;
};
export const textDne = (den) => {
  const c = slozky(den * D.secondsPerDay());
  return `${c.dayOfMonth + 1}. ${c.month + 1}. ${c.year}`;
};
export const zText = (s) => {
  const m = String(s ?? "").match(/(\d+)\.\s*(\d+)\.\s*(\d+)/);
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : NaN;
};
/** Kolikátý den je dané datum. Hledá do roka dozadu a dva roky dopředu, jinak null. */
export function denPodleData(s, t = game.time.worldTime) {
  const cil = zText(s);
  if (!cil) return null;
  const spd = D.secondsPerDay();
  const ted = cisloDneOd(t);
  let [a, b] = [ted - 400, ted + 800];
  while (a < b) {
    const m = Math.floor((a + b) / 2);
    if (datum(m * spd) < cil) a = m + 1;
    else b = m;
  }
  return datum(a * spd) === cil ? a : null;
}

/* --- Ceny --- */

export const jeDelerium = (nazev) => DEL_RE.test(nazev ?? "");
const plati = (x, dnes) => dnes >= zText(x.od) && dnes <= zText(x.do);
const sedi = (x, z) => !(z.shop && (x.krome ?? []).includes(z.shop)) && ((x.vzor && new RegExp(x.vzor, "i").test(z.name)) || (!!z.type && (x.typy ?? []).includes(z.type)));

/** Co se dnes děje s cenou věci: nejvyšší přirážka, nejvyšší sleva a jestli ji místní vůbec prodají. */
export function trhPro(z, trh = Data.cti().trh, t = game.time.worldTime) {
  const dnes = datum(t);
  const l = trh.filter((x) => plati(x, dnes) && sedi(x, z));
  const nahoru = l.filter((x) => x.k > 1).sort((a, b) => b.k - a.k)[0] ?? null;
  const dolu = l.filter((x) => x.k < 1 && !x.zakaz).sort((a, b) => a.k - b.k)[0] ?? null;
  return { nahoru, dolu, zakaz: l.find((x) => x.zakaz) ?? null };
}
export const jeJidlo = (nazev, trh = Data.cti().trh) => trh.some((x) => x.jidlo && new RegExp(x.vzor, "i").test(nazev));

/** Cena za kus při nákupu. Platí jedna přirážka a jedna sleva, nic se nesčítá a pod 80 % ceníku se nejde. */
export function cenaNakup(cenik, { k = 1, trh = {}, jidlo = false, rezim = "" } = {}) {
  if (rezim === "cenik") return cenik;
  const nahoru = Math.max(1, k, trh.nahoru?.k ?? 1, rezim === "nouze" && jidlo ? 1.5 : 1);
  const dolu = Math.min(1, k, trh.dolu?.k ?? 1);
  return Math.round(cenik * nahoru * Math.max(0.8, dolu));
}
/** Vlastní sleva PJ v procentech. Počítá se z ceny, kterou by hráč viděl bez ní. */
export const procenta = (v) => Math.min(100, Math.max(0, Number(String(v ?? "").replace(",", ".")) || 0));
export const poSleve = (cena, sleva) => Math.round(cena * (1 - procenta(sleva) / 100));
/** Cena za kus při výkupu. zaklad = plná hodnota věci, nabidka = co dá obchod běžně. */
export function cenaVykup({ zaklad, nabidka, k = 1, delerium = null, sleva = false, zaplaceno = 0, rezim = "" }) {
  if (delerium != null) return Math.round(zaklad * delerium);
  let c = nabidka * (rezim !== "cenik" && k < 1 ? 2 - k : 1);
  c = Math.min(c, zaklad * (sleva ? 0.5 : 0.6));
  if (zaplaceno > 0) c = Math.min(c, zaplaceno);
  return Math.floor(c);
}

/** Co dnes hýbe trhem, pro kartu nového dne: jen to, co právě začalo. */
export function trhZacal(od, po, trh = Data.cti().trh) {
  const [a, b] = [datum(od), datum(po)];
  return trh.filter((x) => zText(x.od) > a && zText(x.od) <= b && zText(x.do) >= b);
}

export const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
export const cislo = (v) => (Number(v) || 0).toLocaleString("cs-CZ", { maximumFractionDigits: 2 });

/* --- Nexus --- */

let nx = null;
/** Obchodní část Nexusu ze stejné adresy, ze které ji načetla hra (jinak by vznikla druhá kopie). null = nejde to. */
export function nexus() {
  nx ??= (async () => {
    const modul = game.modules.get("augur-nexus");
    const main = [...(modul?.esmodules ?? [])][0];
    if (!modul?.active || !main) return null;
    const base = new URL(main, `${window.location.origin}${foundry.utils.getRoute("/")}`).href.replace(/[^/]+$/, "");
    const svc = (f) => import(`${base}features/shops/services/${f}.js`);
    const [q, t, a, p, s] = await Promise.all(["ShopQuoteService", "ShopTransactionService", "ShopSystemAdapterRegistry", "ShopProductProviderRegistry", "ShopStore"].map(svc));
    const n = { Quote: q.ShopQuoteService, Trade: t.ShopTransactionService, Adapters: a.ShopSystemAdapterRegistry, Products: p.ShopProductProviderRegistry, Store: s.ShopStore, okno: async () => (await import(`${base}features/shops/applications/ShopApplication.js`)).ShopApplication };
    const ok =
      typeof n.Quote?.quoteCustomerPurchase === "function" &&
      typeof n.Quote?.quoteCustomerSale === "function" &&
      typeof n.Trade?.withShopLock === "function" &&
      typeof n.Adapters?.getActive === "function" &&
      typeof n.Products?.resolve === "function" &&
      typeof n.Store?.getShop === "function";
    return ok ? n : null;
  })();
  return nx;
}
/** Úprava skladu ve frontě obchodu, aby se nepotkala s rozdělaným nákupem. */
export async function upravObchod(shopId, fn) {
  const n = await nexus();
  if (!n) return false;
  return n.Trade.withShopLock(shopId, async () => {
    const shop = n.Store.getShop(shopId);
    const zmena = shop && (await fn(shop, n));
    if (zmena) await n.Store.updateShop(shopId, zmena);
    return !!zmena;
  });
}
